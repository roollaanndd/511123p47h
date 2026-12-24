// _shared/surveyPhotoC2pa.ts — ringkasan Content Credentials (C2PA) foto survei.
//
// Murni (tanpa impor): dipakai aplikasi (services/c2paReader.ts membaca
// manifest dengan @contentauth/c2pa-web di HP), edge function
// verify-survey-photos (sanitasi meta dari klien), panel temuan, dan PDF.
//
// C2PA adalah catatan asal-usul bertanda tangan digital yang ditulis kamera,
// aplikasi edit, dan generator gambar AI (OpenAI, Google, Adobe Firefly,
// Samsung Galaxy AI, dll.) ke dalam berkas.
//
// Batasan yang harus selalu diingat:
//   - Tidak ada manifest TIDAK membuktikan foto asli. Kebanyakan foto tidak
//     punya C2PA, dan manifest hilang bila foto dikirim lewat WhatsApp atau
//     dikompres.
//   - Ringkasan ini dibaca di perangkat pengguna, jadi "dilaporkan perangkat":
//     hanya boleh MENAMBAH potongan lewat aturan yang ada, tidak pernah
//     menaikkan skor. Manifest kamera yang sah tidak memberi poin tambahan.
//
// Masuk ke skor HANYA lewat aturan AI_METADATA yang sudah ada (tabel
// _shared/surveyPhotoRules.ts tidak berubah): bila manifest mencatat sumber
// digital "trainedAlgorithmicMedia" atau "compositeWithTrainedAlgorithmicMedia",
// c2paAiMarkers() menambah penanda ke meta.ai_markers. Itu istilah IPTC yang
// sama yang sudah dicari scanAiMarkers() di teks berkas. Sinyal lain (tanda
// tangan rusak, riwayat edit, sumber tangkapan layar) hanya catatan 0 poin
// sampai pemilik menyetujui aturan baru.

export const C2PA_SUMMARY_VERSION = 1;

/** NONE = tidak ada manifest; FOUND = terbaca; UNREAD = ada tanda manifest tetapi gagal dibaca. */
export type C2paStatus = 'NONE' | 'FOUND' | 'UNREAD';
export type C2paValidation = 'Valid' | 'Trusted' | 'Invalid';
/** GENERATED = dibuat AI; COMPOSITE = foto yang diubah atau digabung dengan AI. */
export type C2paAiSource = 'GENERATED' | 'COMPOSITE';
/** Sumber selain AI yang tercatat. */
export type C2paSource = 'CAPTURE' | 'SCREEN' | 'DIGITAL_ART';
export type C2paError = 'TIMEOUT' | 'LOAD_FAILED' | 'READ_FAILED';

export interface C2paSummary {
  v: number;
  status: C2paStatus;
  validation: C2paValidation | null;
  ai: C2paAiSource | null;
  source: C2paSource | null;
  /** Aksi edit yang tercatat (kode pendek, mis. "edited", "removed"). Maks. 5. */
  editActions: string[];
  /** Nama aplikasi atau generator yang tercatat. Maks. 3. */
  tools: string[];
  /** Penerbit sertifikat tanda tangan (mis. "OpenAI", "Google LLC"). */
  signer: string | null;
  error: C2paError | null;
}

export const EMPTY_C2PA: C2paSummary = {
  v: C2PA_SUMMARY_VERSION, status: 'NONE', validation: null, ai: null, source: null,
  editActions: [], tools: [], signer: null, error: null,
};

const IPTC = 'http://cv.iptc.org/newscodes/digitalsourcetype/';
const AI_GENERATED = new Set([`${IPTC}trainedAlgorithmicMedia`, 'http://c2pa.org/digitalsourcetype/trainedAlgorithmicData']);
const AI_COMPOSITE = new Set([`${IPTC}compositeWithTrainedAlgorithmicMedia`]);
const SRC_CAPTURE = new Set([`${IPTC}digitalCapture`, `${IPTC}computationalCapture`, `${IPTC}compositeCapture`]);
const SRC_SCREEN = new Set([`${IPTC}screenCapture`]);
const SRC_DIGITAL_ART = new Set([
  `${IPTC}digitalCreation`, `${IPTC}algorithmicMedia`, `${IPTC}virtualRecording`, `${IPTC}compositeSynthetic`,
]);

/**
 * Aksi C2PA yang mengubah isi gambar dan relevan untuk survei. Aksi teknis
 * (resized, orientation, converted, transcoded, metadata) tidak dicatat.
 */
const EDIT_ACTIONS = new Set([
  'c2pa.edited', 'c2pa.drawing', 'c2pa.filtered', 'c2pa.removed', 'c2pa.placed',
  'c2pa.color_adjustments', 'c2pa.cropped',
]);

const VALIDATIONS: C2paValidation[] = ['Valid', 'Trusted', 'Invalid'];
const STATUSES: C2paStatus[] = ['NONE', 'FOUND', 'UNREAD'];
const AIS: C2paAiSource[] = ['GENERATED', 'COMPOSITE'];
const SOURCES: C2paSource[] = ['CAPTURE', 'SCREEN', 'DIGITAL_ART'];
const ERRORS: C2paError[] = ['TIMEOUT', 'LOAD_FAILED', 'READ_FAILED'];

const str = (v: unknown, max: number): string =>
  (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max) : '');

// ── Deteksi cepat tanpa WASM ────────────────────────────────────────────────

function indexOfAscii(bytes: Uint8Array, needle: string, from = 0): number {
  const n = needle.length;
  const first = needle.charCodeAt(0);
  outer: for (let i = bytes.indexOf(first, from); i !== -1 && i <= bytes.length - n; i = bytes.indexOf(first, i + 1)) {
    for (let j = 1; j < n; j++) if (bytes[i + j] !== needle.charCodeAt(j)) continue outer;
    return i;
  }
  return -1;
}

/**
 * Apakah berkas kemungkinan berisi manifest C2PA (kotak JUMBF "jumb" dengan
 * label "c2pa")? Dipakai supaya WASM (±3,4 MB) hanya diunduh bila perlu.
 * Positif palsu hanya berarti WASM dimuat; negatif berarti tidak ada manifest
 * yang tertanam.
 */
export function hasC2paMarker(bytes: Uint8Array | null | undefined): boolean {
  try {
    if (!bytes || bytes.length < 16) return false;
    return indexOfAscii(bytes, 'jumb') !== -1 && indexOfAscii(bytes, 'c2pa') !== -1;
  } catch {
    return false;
  }
}

// ── Ringkas manifest store dari c2pa-web ────────────────────────────────────

interface LooseAction { action?: unknown; digitalSourceType?: unknown; softwareAgent?: unknown; softwareAgentIndex?: unknown }

function agentName(agent: unknown): string {
  if (typeof agent === 'string') return str(agent, 60);
  if (agent && typeof agent === 'object') return str((agent as Record<string, unknown>).name, 60);
  return '';
}

function actionsOf(manifest: Record<string, unknown>): Array<{ action: string; dst: string; tool: string }> {
  const out: Array<{ action: string; dst: string; tool: string }> = [];
  const assertions = Array.isArray(manifest.assertions) ? manifest.assertions : [];
  for (const a of assertions) {
    if (!a || typeof a !== 'object') continue;
    const label = str((a as Record<string, unknown>).label, 80);
    if (!/^c2pa\.actions(\.v2)?(__\d+)?$/.test(label)) continue;
    const data = (a as Record<string, unknown>).data as Record<string, unknown> | undefined;
    const list = data && Array.isArray(data.actions) ? (data.actions as LooseAction[]) : [];
    const agents = data && Array.isArray(data.softwareAgents) ? (data.softwareAgents as unknown[]) : [];
    for (const act of list) {
      if (!act || typeof act !== 'object') continue;
      const idx = typeof act.softwareAgentIndex === 'number' ? act.softwareAgentIndex : -1;
      out.push({
        action: str(act.action, 60),
        dst: str(act.digitalSourceType, 120),
        tool: agentName(act.softwareAgent) || (idx >= 0 ? agentName(agents[idx]) : ''),
      });
    }
  }
  return out;
}

function pushUnique(list: string[], value: string, max: number): void {
  if (value && !list.includes(value) && list.length < max) list.push(value);
}

/**
 * Ringkas hasil Reader.manifestStore(). Semua manifest di store dibaca
 * (bukan hanya yang aktif), karena gambar AI yang lalu diedit menyimpan
 * sumber AI-nya di manifest bahan (ingredient).
 */
export function summarizeC2paStore(store: unknown): C2paSummary {
  if (!store || typeof store !== 'object') return { ...EMPTY_C2PA, editActions: [], tools: [] };
  const s = store as Record<string, unknown>;
  const manifests = s.manifests && typeof s.manifests === 'object' ? (s.manifests as Record<string, unknown>) : {};
  const labels = Object.keys(manifests).sort();
  if (labels.length === 0) return { ...EMPTY_C2PA, editActions: [], tools: [] };

  const activeLabel = typeof s.active_manifest === 'string' && manifests[s.active_manifest] ? s.active_manifest : labels[labels.length - 1];
  // Manifest aktif dulu, lalu sisanya berurutan, supaya hasil selalu sama.
  const order = [activeLabel, ...labels.filter((l) => l !== activeLabel)];

  let ai: C2paAiSource | null = null;
  let source: C2paSource | null = null;
  const editActions: string[] = [];
  const tools: string[] = [];

  for (const label of order) {
    const m = manifests[label];
    if (!m || typeof m !== 'object') continue;
    const manifest = m as Record<string, unknown>;
    for (const act of actionsOf(manifest)) {
      if (AI_GENERATED.has(act.dst)) ai = 'GENERATED';
      else if (AI_COMPOSITE.has(act.dst) && ai !== 'GENERATED') ai = 'COMPOSITE';
      else if (!source && label === activeLabel) {
        if (SRC_SCREEN.has(act.dst)) source = 'SCREEN';
        else if (SRC_DIGITAL_ART.has(act.dst)) source = 'DIGITAL_ART';
        else if (SRC_CAPTURE.has(act.dst)) source = 'CAPTURE';
      }
      if (EDIT_ACTIONS.has(act.action)) pushUnique(editActions, act.action.replace(/^c2pa\./, ''), 5);
      pushUnique(tools, act.tool, 3);
    }
    const gens = Array.isArray(manifest.claim_generator_info) ? manifest.claim_generator_info : [];
    for (const g of gens) pushUnique(tools, agentName(g), 3);
  }

  const active = manifests[activeLabel] as Record<string, unknown>;
  const sig = active.signature_info && typeof active.signature_info === 'object' ? (active.signature_info as Record<string, unknown>) : {};
  const validation = VALIDATIONS.includes(s.validation_state as C2paValidation) ? (s.validation_state as C2paValidation) : null;

  return {
    v: C2PA_SUMMARY_VERSION,
    status: 'FOUND',
    validation,
    ai,
    source,
    editActions,
    tools,
    signer: str(sig.issuer, 80) || null,
    error: null,
  };
}

/** Ringkasan untuk berkas yang punya tanda manifest tetapi gagal dibaca. */
export function unreadC2pa(error: C2paError): C2paSummary {
  return { ...EMPTY_C2PA, editActions: [], tools: [], status: 'UNREAD', error };
}

/**
 * Penanda untuk meta.ai_markers (aturan AI_METADATA yang sudah ada).
 * Hanya sumber digital AI yang dihitung; tanda tangan rusak dan riwayat edit
 * tidak, sampai pemilik menyetujui aturan sendiri.
 */
export function c2paAiMarkers(summary: C2paSummary | null | undefined): string[] {
  if (!summary || summary.status !== 'FOUND' || !summary.ai) return [];
  const who = summary.signer ? ` (${summary.signer})` : '';
  const base = summary.ai === 'GENERATED' ? 'C2PA: gambar dibuat AI' : 'C2PA: gambar diubah dengan AI';
  return [`${base}${who}`.slice(0, 60)];
}

/**
 * Sanitasi ringkasan dari klien (tidak dipercaya). Bentuk yang tidak dikenal
 * menjadi null. Ukurannya kecil supaya muat di batas meta dokumen 4 KB.
 */
export function sanitizeC2paSummary(raw: unknown): C2paSummary | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const o = raw as Record<string, unknown>;
  if (!STATUSES.includes(o.status as C2paStatus)) return null;
  const list = (v: unknown, max: number, len: number): string[] => {
    const out: string[] = [];
    if (Array.isArray(v)) for (const x of v) pushUnique(out, str(x, len), max);
    return out;
  };
  return {
    v: C2PA_SUMMARY_VERSION,
    status: o.status as C2paStatus,
    validation: VALIDATIONS.includes(o.validation as C2paValidation) ? (o.validation as C2paValidation) : null,
    ai: AIS.includes(o.ai as C2paAiSource) ? (o.ai as C2paAiSource) : null,
    source: SOURCES.includes(o.source as C2paSource) ? (o.source as C2paSource) : null,
    editActions: list(o.editActions, 5, 30).map((x) => x.replace(/[^a-z_.]/g, '')).filter(Boolean),
    tools: list(o.tools, 3, 60),
    signer: str(o.signer, 80) || null,
    error: ERRORS.includes(o.error as C2paError) ? (o.error as C2paError) : null,
  };
}

/**
 * Versi untuk portal asuransi: tanpa penerbit tanda tangan dan tanpa nama
 * aplikasi pada foto kamera biasa, karena keduanya bisa menunjukkan merek
 * perangkat agen (aturan v2.35.0: asuransi hanya tahu kode agen).
 */
export function c2paForInsurer(summary: C2paSummary | null): C2paSummary | null {
  if (!summary) return null;
  const relevant = Boolean(summary.ai) || summary.editActions.length > 0;
  return { ...summary, signer: summary.ai ? summary.signer : null, tools: relevant ? summary.tools : [] };
}

const EDIT_LABEL: Record<string, string> = {
  edited: 'diedit', drawing: 'digambar', filtered: 'diberi filter', removed: 'bagian dihapus',
  placed: 'ditempel objek', color_adjustments: 'warna diubah', cropped: 'dipotong',
};

/** Kalimat catatan untuk panel temuan dan PDF. null = tidak ada catatan. */
export function c2paNoteText(summary: C2paSummary | null | undefined): { text: string; tone: 'info' | 'warn' } | null {
  if (!summary || summary.status === 'NONE') return null;
  if (summary.status === 'UNREAD') {
    return { tone: 'info', text: 'Berkas tampaknya punya Content Credentials (C2PA), tetapi gagal dibaca di perangkat.' };
  }
  const parts: string[] = [];
  if (summary.ai === 'GENERATED') parts.push('mencatat gambar dibuat AI');
  else if (summary.ai === 'COMPOSITE') parts.push('mencatat foto diubah atau digabung dengan AI');
  else if (summary.source === 'SCREEN') parts.push('mencatat sumber tangkapan layar');
  else if (summary.source === 'DIGITAL_ART') parts.push('mencatat gambar buatan perangkat lunak, bukan foto kamera');
  else if (summary.source === 'CAPTURE') parts.push('mencatat foto kamera');
  if (summary.editActions.length > 0) {
    parts.push(`riwayat edit: ${summary.editActions.map((a) => EDIT_LABEL[a] ?? a).join(', ')}`);
  }
  if (summary.tools.length > 0) parts.push(`aplikasi: ${summary.tools.join(', ')}`);
  if (summary.signer) parts.push(`ditandatangani ${summary.signer}`);
  if (summary.validation === 'Invalid') parts.push('tanda tangan TIDAK sah (berkas berubah setelah ditandatangani)');
  const body = parts.length > 0 ? parts.join('; ') : 'ada, tanpa catatan sumber';
  // warn = ikut memotong poin (lewat AI_METADATA). Tanda tangan rusak, riwayat
  // edit dan tangkapan layar masih catatan 0 poin sampai ada aturan sendiri.
  return { tone: summary.ai ? 'warn' : 'info', text: `Content Credentials (C2PA): ${body}.` };
}
