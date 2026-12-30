// verify-survey-photos — verifikasi foto survei kendaraan dengan skor tetap.
//
// Arahan pemilik (13 Des 2026): skor terukur dan tidak berubah-ubah, ada dasar
// setiap nilai, di bawah 80 ditolak otomatis. Rancangan lengkap, tabel nilai,
// dan batasannya: docs/SURVEY_PHOTO_SCORING.md.
//
// Dua mode, satu penilai:
//   - mode "preflight": wizard mengirim foto (sudah dikompres) + data berkas
//     asli sebelum order dibuat. Tidak menyimpan apa pun selain cache baca AI.
//     Hasilnya menentukan apakah pengguna bisa lanjut.
//   - mode order (default, { order_number }): dijalankan setelah foto
//     diarsipkan. Memakai foto tersimpan, menyimpan hasil di
//     vehicle_details.photo_verification, dan memberi temuan DECLINE di
//     uw_server bila DITOLAK. Ini hasil resmi.
//
// Konsistensi: model dipanggil dengan suhu 0 dan hanya mengisi temuan pilihan
// tetap (pathyPhotoPrompt.ts). Hasil bacanya di-cache per SHA-256 isi foto +
// versi panduan (bucket privat agent-docs, folder _pathy-cache, hanya service
// role). Foto yang sama selalu memberi temuan yang sama, dan kode
// (scoring.ts) selalu memberi skor yang sama dari temuan yang sama.

import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders } from '../_shared/cors.ts';
import { verifyAuth } from '../_shared/auth.ts';
import { resolveAiProvider, type AiProviderConfig } from '../_shared/aiProvider.ts';
import { VISION_MAX_TOKENS, callVision, parseJsonContent } from './vision.ts';
import { sanitizeUwRules } from '../_shared/underwriting.ts';
import {
  ALL_SLOTS, B2B_REQUIRED_SLOTS, EXACT_HASH_SOURCE, SLOT_LABEL, SURVEY_SLOTS,
  cacheFolder, exactHashFromSha, mergeSetReads, normalizeIdText, setReadGroups, normalizeSlot, photoReadCacheKey, sanitizePhotoMeta, setReadCacheMaterial, slotFromDoc,
  type PhotoMeta, type SurveySlot,
} from './logic.ts';
import {
  PROMPT_VERSION, buildPhotoPrompt, buildSetPrompt, normalizePhotoRead, normalizeSetRead,
  type PhotoRead, type SetRead,
} from './pathyPhotoPrompt.ts';
import { computeScore, type DuplicateKind, type ScoreResult, type ScoringPhoto } from './scoring.ts';
import { sharePhotoDetail } from '../_shared/surveyPhotoForensics.ts';
import { RATING_VERSION, damageNotesFrom, ratingFor } from '../_shared/surveyPhotoRules.ts';

const ORDER_BUCKET = 'order-documents';
const CACHE_BUCKET = 'agent-docs';
const CACHE_PREFIX = cacheFolder(PROMPT_VERSION);
const MAX_PHOTO_BYTES = 8 * 1024 * 1024;
const MAX_PREFLIGHT_PHOTOS = 7;
const MAX_DATA_URL_CHARS = 6_000_000;
const HAMMING_DUPLICATE_THRESHOLD = 6;
const VERSION = 2;

function json(body: unknown, status: number, cors: Record<string, string>): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
}

// ── Bytes ────────────────────────────────────────────────────────────────────

async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new Uint8Array(bytes));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function bytesToBase64(bytes: Uint8Array): string {
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  return btoa(bin);
}

function sniffMime(bytes: Uint8Array): 'image/jpeg' | 'image/png' | 'image/webp' | null {
  if (bytes[0] === 0xff && bytes[1] === 0xd8) return 'image/jpeg';
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return 'image/png';
  if (bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50) return 'image/webp';
  return null;
}

function dataUrlToBytes(dataUrl: string): Uint8Array | null {
  const m = /^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
  if (!m) return null;
  try {
    const bin = atob(m[2]);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  } catch {
    return null;
  }
}

async function computeAverageHash(bytes: Uint8Array): Promise<bigint | null> {
  try {
    const { Image } = await import('npm:imagescript@1.3.0');
    const img = await Image.decode(bytes);
    img.resize(8, 8);
    img.saturation(0);
    const values: number[] = [];
    let sum = 0;
    for (let y = 0; y < 8; y++) {
      for (let x = 0; x < 8; x++) {
        const [r, g, b] = Image.colorToRGBA(img.getPixelAt(x + 1, y + 1));
        const grey = (r + g + b) / 3;
        values.push(grey);
        sum += grey;
      }
    }
    const avg = sum / values.length;
    let hash = 0n;
    for (const v of values) hash = (hash << 1n) | (v >= avg ? 1n : 0n);
    // bigint kolom Postgres bertanda: geser ke rentang signed 64-bit.
    return BigInt.asIntN(64, hash);
  } catch (e) {
    console.error('verify-survey-photos hash failed:', e);
    return null;
  }
}

function hammingDistance(a: bigint, b: bigint): number {
  let x = BigInt.asUintN(64, a ^ b);
  let count = 0;
  while (x > 0n) { count += Number(x & 1n); x >>= 1n; }
  return count;
}

// ── Rate limit ───────────────────────────────────────────────────────────────

async function checkRateLimit(db: any, identifier: string, action: string, perHour: number): Promise<boolean> {
  const now = new Date();
  const hourBucket = now.toISOString().slice(0, 13).replace('T', '-');
  try {
    const { error: insErr } = await db.from('sp_rate_limits').insert({
      identifier, action, hour_bucket: hourBucket, request_count: 1, last_request: now.toISOString(),
    });
    if (!insErr) return true;
    const { data, error } = await db.rpc('increment_rate_limit', {
      p_identifier: identifier, p_action: action, p_hour_bucket: hourBucket,
    });
    return !error && (data ?? 1) <= perHour;
  } catch {
    return false;
  }
}

// ── Model (suhu 0) + cache ───────────────────────────────────────────────────


/**
 * Baca dari cache; bila belum ada, panggil model lalu simpan. Bila dua
 * permintaan menulis bersamaan, yang tersimpan pertama dipakai keduanya.
 * Hanya hasil yang lolos normalisasi yang disimpan, agar jawaban rusak tidak
 * terkunci di cache.
 */
async function cachedRead<T>(
  db: any,
  key: string,
  compute: () => Promise<Record<string, unknown> | null>,
  normalize: (raw: Record<string, unknown> | null) => T | null,
): Promise<T | null> {
  const path = `${CACHE_PREFIX}/${key}.json`;
  const readStored = async (): Promise<T | null> => {
    try {
      const { data, error } = await db.storage.from(CACHE_BUCKET).download(path);
      if (error || !data) return null;
      return normalize(parseJsonContent(await data.text()));
    } catch {
      return null;
    }
  };
  const stored = await readStored();
  if (stored) return stored;
  const raw = await compute();
  const fresh = normalize(raw);
  if (!fresh || !raw) return null;
  const { error } = await db.storage.from(CACHE_BUCKET).upload(
    path,
    new Blob([JSON.stringify(raw)], { type: 'application/json' }),
    { upsert: false, contentType: 'application/json' },
  );
  if (error) return (await readStored()) ?? fresh;
  return fresh;
}

// ── Penilaian ────────────────────────────────────────────────────────────────

interface PhotoInput {
  slot: SurveySlot;
  bytes: Uint8Array;
  meta: PhotoMeta;
  path?: string;
}

interface Expected { plate: string | null; chassis: string | null; color: string | null; make: string | null }

interface EvaluateOptions {
  requiredSlots: SurveySlot[];
  expected: Expected;
  referenceTime: string;
  excludeOrderId: string | null;
}

interface PhotoDetail {
  slot: SurveySlot;
  label: string;
  path: string | null;
  sha256: string;
  read: PhotoRead | null;
  meta: PhotoMeta;
  duplicate: ScoringPhoto['duplicate'];
  same_as_slot: SurveySlot | null;
  hash: string | null;
}

async function evaluate(
  db: any,
  cfg: AiProviderConfig | null,
  items: PhotoInput[],
  opts: EvaluateOptions,
): Promise<{ result: ScoreResult; photos: PhotoDetail[]; setRead: SetRead | null }> {
  const sorted = [...items].sort((a, b) => ALL_SLOTS.indexOf(a.slot) - ALL_SLOTS.indexOf(b.slot));
  const prepared = await Promise.all(sorted.map(async (it) => {
    const sha = await sha256Hex(it.bytes);
    const mime = sniffMime(it.bytes) ?? 'image/jpeg';
    const dataUrl = `data:${mime};base64,${bytesToBase64(it.bytes)}`;
    const hash = await computeAverageHash(it.bytes);
    return { ...it, sha, dataUrl, hash };
  }));

  // Baca AI per foto (paralel) + baca konsistensi antar foto luar (maks. 3,
  // batas gambar per permintaan model).
  const readsPromise = Promise.all(prepared.map((p) => (cfg
    ? cachedRead(db, photoReadCacheKey(p.slot, p.sha), () => callVision(cfg, buildPhotoPrompt(p.slot), [p.dataUrl], VISION_MAX_TOKENS.photo), normalizePhotoRead)
    : Promise.resolve(null))));
  // v2.105.0 — kelompok kedua (kiri + depan + belakang) bila foto kiri ada,
  // supaya keempat sisi dibandingkan; kelompok pertama dan kuncinya tetap.
  const setPromise: Promise<SetRead | null> = (async () => {
    const groups = setReadGroups(prepared);
    if (!cfg || groups.length === 0) return null;
    const readsOf = await Promise.all(groups.map(async (ext) => {
      const key = `set-${await sha256Hex(new TextEncoder().encode(setReadCacheMaterial(ext)))}`;
      return cachedRead(db, key, () => callVision(cfg, buildSetPrompt(ext.map((p) => p.slot)), ext.map((p) => p.dataUrl), VISION_MAX_TOKENS.set), normalizeSetRead);
    }));
    // Kelompok pertama wajib terbaca; kelompok kedua hanya menambah temuan.
    if (!readsOf[0]) return null;
    return mergeSetReads(readsOf);
  })();

  // Duplikat dengan foto lain di SurePath (order lain atau klaim).
  // Sidik berkas persis (SHA) tidak boleh dibandingkan dengan hash visual.
  const { data: hashRows } = await db.from('sp_photo_hashes')
    .select('photo_hash, source_type, source_id')
    .neq('source_type', EXACT_HASH_SOURCE)
    .order('created_at', { ascending: false })
    .limit(5000);
  // v2.105.0 — berkas yang persis sama di order lain, dicari dengan SHA-256.
  // Tetap jalan walau hash visual (pustaka gambar) gagal di server.
  const exactList = prepared.map((p) => exactHashFromSha(p.sha)).filter((h): h is bigint => h !== null);
  const { data: exactRows } = exactList.length > 0
    ? await db.from('sp_photo_hashes').select('photo_hash, source_id')
      .eq('source_type', EXACT_HASH_SOURCE).in('photo_hash', exactList.map(String)).limit(200)
    : { data: [] as any[] };
  const plateCache = new Map<string, string>();
  const plateOfOrder = async (orderId: string): Promise<string> => {
    if (plateCache.has(orderId)) return plateCache.get(orderId)!;
    const { data } = await db.from('sp_policy_orders').select('vehicle_details').eq('id', orderId).maybeSingle();
    const plate = normalizeIdText((data?.vehicle_details as any)?.plate ?? '');
    plateCache.set(orderId, plate);
    return plate;
  };
  const expectedPlate = normalizeIdText(opts.expected.plate);

  const duplicates: { kind: DuplicateKind; similarity?: number }[] = [];
  const sameAs: (SurveySlot | null)[] = [];
  for (let i = 0; i < prepared.length; i++) {
    const p = prepared[i];
    let duplicate: { kind: DuplicateKind; similarity?: number } = { kind: 'NONE' };
    const exact = exactHashFromSha(p.sha);
    const exactRow = exact === null ? null : (exactRows ?? []).find((r: any) =>
      String(r.photo_hash) === exact.toString() && (!opts.excludeOrderId || String(r.source_id) !== opts.excludeOrderId));
    if (exactRow) {
      const otherPlate = await plateOfOrder(String(exactRow.source_id));
      duplicate = { kind: otherPlate && expectedPlate && otherPlate === expectedPlate ? 'SAME_VEHICLE' : 'OTHER_VEHICLE', similarity: 100 };
    } else if (p.hash !== null) {
      let best: { row: any; dist: number } | null = null;
      for (const row of hashRows ?? []) {
        if (opts.excludeOrderId && String(row.source_id) === opts.excludeOrderId) continue;
        try {
          const dist = hammingDistance(p.hash, BigInt(row.photo_hash));
          if (dist <= HAMMING_DUPLICATE_THRESHOLD && (!best || dist < best.dist)) best = { row, dist };
        } catch { /* baris rusak dilewati */ }
      }
      if (best) {
        const similarity = Math.round(((64 - best.dist) / 64) * 100);
        if (best.row.source_type === 'CLAIM') duplicate = { kind: 'CLAIM', similarity };
        else {
          const otherPlate = await plateOfOrder(String(best.row.source_id));
          duplicate = { kind: otherPlate && expectedPlate && otherPlate === expectedPlate ? 'SAME_VEHICLE' : 'OTHER_VEHICLE', similarity };
        }
      }
    }
    duplicates.push(duplicate);
    // Foto identik dipakai untuk dua slot di pengajuan yang sama.
    let same: SurveySlot | null = null;
    for (let j = 0; j < i; j++) {
      const q = prepared[j];
      if (q.sha === p.sha || (p.hash !== null && q.hash !== null && hammingDistance(p.hash, q.hash) <= HAMMING_DUPLICATE_THRESHOLD)) {
        same = q.slot;
        break;
      }
    }
    sameAs.push(same);
  }

  const [reads, setRead] = await Promise.all([readsPromise, setPromise]);

  const photos: PhotoDetail[] = prepared.map((p, i) => ({
    slot: p.slot, label: SLOT_LABEL[p.slot], path: p.path ?? null, sha256: p.sha, read: reads[i], meta: p.meta,
    duplicate: duplicates[i], same_as_slot: sameAs[i], hash: p.hash !== null ? p.hash.toString() : null,
  }));

  const result = computeScore({
    photos: photos.map((p) => ({ slot: p.slot, read: p.read, meta: p.meta, duplicate: p.duplicate, sameAsSlot: p.same_as_slot })),
    requiredSlots: opts.requiredSlots,
    expected: opts.expected,
    setRead,
    referenceTime: opts.referenceTime,
  });
  return { result, photos, setRead };
}

/** Temuan underwriting dari hasil foto: DITOLAK = DECLINE, belum dinilai = REFER. */
function withPhotoFinding(uw: unknown, result: ScoreResult): Record<string, unknown> | null {
  if (!uw || typeof uw !== 'object') return null;
  const u = uw as Record<string, unknown>;
  const findings = (Array.isArray(u.findings) ? u.findings : [])
    .filter((f: any) => f?.code !== 'PHOTO_AI_REVIEW' && f?.code !== 'PHOTO_AI_REJECT');
  if (result.status === 'DITOLAK') {
    findings.push({ code: 'PHOTO_AI_REJECT', severity: 'DECLINE', message: `Verifikasi foto survei: ${result.summary}`.slice(0, 240) });
  } else if (result.status === 'BELUM_DAPAT_DINILAI') {
    findings.push({ code: 'PHOTO_AI_REVIEW', severity: 'REFER', message: 'Verifikasi foto survei belum selesai: AI belum bisa membaca semua foto.' });
  }
  const decision = findings.some((f: any) => f?.severity === 'DECLINE')
    ? 'DECLINE'
    : findings.some((f: any) => f?.severity === 'REFER') ? 'REFER' : 'ACCEPT';
  return { ...u, findings, decision };
}

/** Bentuk yang dikirim ke pemilik order dan wizard: skor dan dasar potongan. */
function publicResult(result: ScoreResult) {
  return {
    status: result.status,
    score: result.score,
    threshold: result.threshold,
    summary: result.summary,
    version: result.version,
    prompt_version: PROMPT_VERSION,
    reference_time: result.referenceTime,
    missing_slots: result.missingSlots,
    unread_slots: result.unreadSlots,
    deductions: result.deductions,
    // v2.105.0 — peringkat A sampai E dan kondisi awal kendaraan (kerusakan
    // yang terlihat), dihitung dari skor dan potongan di atas.
    rating: ratingFor(result.status, result.score, result.deductions.some((d) => d.hard))?.rating ?? null,
    rating_version: RATING_VERSION,
    damage_notes: damageNotesFrom(result.deductions),
  };
}

function cleanExpected(v: any): Expected {
  const s = (x: unknown, max: number) => {
    if (typeof x !== 'string') return null;
    const t = x.trim();
    return t && t !== '-' && t.toUpperCase() !== 'N/A' ? t.slice(0, max) : null;
  };
  return { plate: s(v?.plate, 20), chassis: s(v?.chassis, 30), color: s(v?.color, 40), make: s(v?.make ?? v?.brand, 40) };
}

// ── Handler ──────────────────────────────────────────────────────────────────

Deno.serve(async (req) => {
  const CORS = corsHeaders(req.headers.get('origin'));
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ success: false, error: 'Method not allowed' }, 405, CORS);

  const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
  const ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
  const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

  const { caller, errorResponse } = await verifyAuth(req, SUPABASE_URL, ANON_KEY, SERVICE_KEY, CORS);
  if (errorResponse) return errorResponse;
  if (!caller) return json({ success: false, error: 'Unauthorized' }, 401, CORS);

  const db = createClient(SUPABASE_URL, SERVICE_KEY);

  let body: Record<string, any> = {};
  try { body = await req.json(); } catch { /* ditangani di bawah */ }

  // ── Mode preflight (sebelum order dibuat) ────────────────────────────────
  if (body.mode === 'preflight') {
    const list = Array.isArray(body.photos) ? body.photos : [];
    if (list.length === 0 || list.length > MAX_PREFLIGHT_PHOTOS) {
      return json({ success: false, error: `Kirim 1 sampai ${MAX_PREFLIGHT_PHOTOS} foto.` }, 400, CORS);
    }
    if (!(await checkRateLimit(db, `user:${caller.authId}`, 'verify_survey_preflight', 40))) {
      return json({ success: false, error: 'Terlalu banyak pemeriksaan foto. Coba lagi dalam 1 jam.' }, 429, CORS);
    }
    const items: PhotoInput[] = [];
    const seenSlots = new Set<SurveySlot>();
    for (const p of list) {
      const slot = normalizeSlot(p?.slot);
      if (!slot || seenSlots.has(slot)) continue;
      const data = typeof p?.data === 'string' ? p.data : '';
      if (!data || data.length > MAX_DATA_URL_CHARS) continue;
      const bytes = dataUrlToBytes(data);
      if (!bytes || bytes.length > MAX_PHOTO_BYTES || !sniffMime(bytes)) continue;
      seenSlots.add(slot);
      items.push({ slot, bytes, meta: sanitizePhotoMeta(p?.meta) });
    }
    if (items.length === 0) return json({ success: false, error: 'Foto tidak terbaca. Kirim JPEG, PNG, atau WEBP.' }, 400, CORS);

    const providerCfg = await resolveAiProvider(db);
    if (!providerCfg) console.error('verify-survey-photos: AI provider not configured');
    const { result, photos, setRead } = await evaluate(db, providerCfg, items, {
      requiredSlots: body.profile === 'B2B' ? B2B_REQUIRED_SLOTS : SURVEY_SLOTS,
      expected: cleanExpected(body.vehicle),
      referenceTime: new Date().toISOString(),
      excludeOrderId: null,
    });
    // v2.35: temuan per foto ikut dikirim agar wizard bisa menampilkan analisa
    // lengkap. Isinya hanya foto milik pengirim sendiri (tanpa path, tanpa
    // hash visual, tanpa sumber duplikat), lihat sharePhotoDetail.
    return json({
      success: true,
      data: {
        ...publicResult(result),
        ai_available: Boolean(providerCfg),
        set_read: setRead,
        photos: photos.map((p) => sharePhotoDetail(p, 'OWNER')),
      },
    }, 200, CORS);
  }

  // ── Mode order (hasil resmi) ─────────────────────────────────────────────
  const orderNumber = String(body.order_number ?? '').trim();
  if (!orderNumber || orderNumber.length > 60 || !/^[A-Za-z0-9_-]+$/.test(orderNumber)) {
    return json({ success: false, error: 'order_number tidak valid' }, 400, CORS);
  }

  const { data: order, error: ordErr } = await db.from('sp_policy_orders')
    .select('id, order_number, agent_id, client_id, client_name, insurer_id, coverage_type, vehicle_type, vehicle_details, created_at, status')
    .eq('order_number', orderNumber)
    .maybeSingle();
  if (ordErr) {
    console.error('verify-survey-photos order lookup:', ordErr.code);
    return json({ success: false, error: 'Gagal membaca order' }, 500, CORS);
  }
  if (!order) return json({ success: false, error: 'Order tidak ditemukan' }, 404, CORS);

  if (!caller.isAdmin) {
    // id profil (sp_users.id) bisa berbeda dari auth id pada akun lama.
    const ownerIds = new Set<string>([caller.authId]);
    const { data: byId } = await db.from('sp_users').select('id').eq('id', caller.authId).maybeSingle();
    if (byId?.id) ownerIds.add(String(byId.id));
    if (!byId && caller.email) {
      const { data: authUser } = await db.auth.admin.getUserById(caller.authId);
      if (authUser?.user?.email_confirmed_at) {
        const { data: byEmail } = await db.from('sp_users').select('id').eq('email', caller.email).maybeSingle();
        if (byEmail?.id) ownerIds.add(String(byEmail.id));
      }
    }
    const isOwner = ownerIds.has(String(order.agent_id)) || (order.client_id != null && ownerIds.has(String(order.client_id)));
    if (!isOwner) return json({ success: false, error: 'Forbidden: bukan pemilik order ini' }, 403, CORS);
  }

  if (!(await checkRateLimit(db, `user:${caller.authId}`, 'verify_survey_photos', 20))) {
    return json({ success: false, error: 'Terlalu banyak permintaan verifikasi. Coba lagi dalam 1 jam.' }, 429, CORS);
  }

  const { data: docs, error: docErr } = await db.from('sp_documents')
    .select('path, meta, created_at')
    .eq('entity_type', 'policy_order')
    .eq('entity_id', order.order_number)
    .eq('bucket', ORDER_BUCKET)
    .in('doc_type', ['SURVEY_PHOTO', 'VEHICLE_PHOTO'])
    .order('created_at', { ascending: false });
  if (docErr) {
    console.error('verify-survey-photos docs lookup:', docErr.code);
    return json({ success: false, error: 'Gagal membaca dokumen order' }, 500, CORS);
  }

  // Satu foto per slot (yang terbaru), path wajib di folder order ini.
  const bySlot = new Map<SurveySlot, { path: string; meta: unknown; createdAt: string | null }>();
  for (const d of docs ?? []) {
    const path = String(d.path ?? '');
    if (!path.startsWith(`${order.order_number}/`) || path.includes('..')) continue;
    const slot = slotFromDoc(d.meta, path);
    if (slot && !bySlot.has(slot)) bySlot.set(slot, { path, meta: d.meta, createdAt: d.created_at ?? null });
  }

  const vd = (order.vehicle_details ?? {}) as Record<string, any>;
  const nonSurvey = vd.uw_server?.survey === 'NON_SURVEY' || vd.uw?.survey === 'NON_SURVEY';
  if (bySlot.size === 0 && nonSurvey) {
    return json({ success: true, skipped: 'NON_SURVEY', message: 'Mobil baru tanpa survei foto (BSTK).' }, 200, CORS);
  }

  // Slot wajib: B2B memakai depan/belakang/rangka; lainnya mengikuti
  // min_photos produk (bila diatur), dari 5 slot standar.
  const isB2B = bySlot.has('chassis');
  let requiredSlots: SurveySlot[] = isB2B ? B2B_REQUIRED_SLOTS : SURVEY_SLOTS;
  if (!isB2B && order.insurer_id && order.vehicle_type === 'CAR') {
    const { data: prodRows } = await db.from('sp_insurer_products')
      .select('vehicle_coverage, uw_rules')
      .eq('insurer_id', order.insurer_id)
      .eq('product_type', 'CAR')
      .eq('is_active', true);
    const row = (prodRows ?? []).find((r: any) => r.vehicle_coverage === order.coverage_type) ?? (prodRows ?? [])[0];
    const rules = row?.uw_rules ? sanitizeUwRules(row.uw_rules) : null;
    if (rules?.min_photos && rules.min_photos > 0) requiredSlots = SURVEY_SLOTS.slice(0, Math.min(SURVEY_SLOTS.length, rules.min_photos));
  }

  const items: PhotoInput[] = [];
  for (const [slot, doc] of bySlot.entries()) {
    try {
      const { data: blob, error } = await db.storage.from(ORDER_BUCKET).download(doc.path);
      if (error) throw error;
      if (blob && blob.size <= MAX_PHOTO_BYTES) {
        items.push({ slot, bytes: new Uint8Array(await blob.arrayBuffer()), meta: sanitizePhotoMeta(doc.meta), path: doc.path });
      }
    } catch (e) {
      console.error('verify-survey-photos download failed:', slot, e);
    }
  }

  const providerCfg = await resolveAiProvider(db);
  if (!providerCfg) console.error('verify-survey-photos: AI provider not configured');

  // Patokan 5 hari: saat foto diunggah ke SurePath (dokumen terbaru), bukan
  // saat pemeriksaan dijalankan ulang, agar skor tidak berubah seiring waktu.
  const uploadTimes = [...bySlot.values()].map((d) => d.createdAt).filter((t): t is string => Boolean(t) && Number.isFinite(Date.parse(t!)));
  const referenceTime = uploadTimes.length > 0
    ? uploadTimes.reduce((a, b) => (Date.parse(a) >= Date.parse(b) ? a : b))
    : (order.created_at ?? new Date().toISOString());

  const { result, photos, setRead } = await evaluate(db, providerCfg, items, {
    requiredSlots,
    expected: cleanExpected(vd),
    referenceTime,
    excludeOrderId: String(order.id),
  });

  // Simpan hash survei order ini (idempoten: ganti yang lama).
  try {
    await db.from('sp_photo_hashes').delete().eq('source_type', 'SURVEY').eq('source_id', order.id);
    const rows = photos.filter((p) => p.hash && p.path).map((p) => ({
      photo_hash: p.hash, source_type: 'SURVEY', source_id: order.id, photo_url: `/storage/v1/object/${ORDER_BUCKET}/${p.path}`,
    }));
    if (rows.length > 0) await db.from('sp_photo_hashes').insert(rows);
  } catch (e) {
    console.error('verify-survey-photos hash persist failed:', e);
  }
  // v2.105.0 — sidik berkas persis (SHA), disimpan terpisah supaya hash visual
  // di atas tetap tersimpan walau nilai 'SURVEY_SHA' belum diizinkan database
  // (migrasi 20261230192737). Gagalnya dicatat, tidak menghentikan penilaian.
  try {
    const shaRows = photos.filter((p) => p.path && exactHashFromSha(p.sha256) !== null).map((p) => ({
      photo_hash: exactHashFromSha(p.sha256)!.toString(), source_type: EXACT_HASH_SOURCE, source_id: order.id,
      photo_url: `/storage/v1/object/${ORDER_BUCKET}/${p.path}`,
    }));
    await db.from('sp_photo_hashes').delete().eq('source_type', EXACT_HASH_SOURCE).eq('source_id', order.id);
    if (shaRows.length > 0) {
      const { error } = await db.from('sp_photo_hashes').insert(shaRows);
      if (error) console.error('verify-survey-photos exact hash persist failed:', error.message);
    }
  } catch (e) {
    console.error('verify-survey-photos exact hash persist failed:', e);
  }

  const stored = {
    // `version` datang dari publicResult (versi tabel skor); ini versi format rekaman.
    record_version: VERSION,
    checked_at: new Date().toISOString(),
    checked_by_role: caller.isAdmin ? 'ADMIN' : 'OWNER',
    ai_available: Boolean(providerCfg),
    ...publicResult(result),
    set_read: setRead,
    photos: photos.map((p) => ({
      slot: p.slot, label: p.label, path: p.path, sha256: p.sha256,
      read: p.read, meta: p.meta, duplicate: p.duplicate, same_as_slot: p.same_as_slot,
    })),
  };

  // Order bisa diperbaiki mitra selama foto dinilai. Hasil ditulis hanya di atas
  // isi terbaru (kunci `updated_at`), jadi perbaikan itu tidak tertimpa.
  let prevStatus: string | null = null;
  let saved = false;
  for (let attempt = 0; attempt < 4 && !saved; attempt++) {
    const { data: fresh, error: readErr } = await db.from('sp_policy_orders')
      .select('vehicle_details, updated_at').eq('id', order.id).maybeSingle();
    if (readErr || !fresh) break;
    const freshVd = (fresh.vehicle_details ?? {}) as Record<string, unknown>;
    prevStatus = (freshVd.photo_verification as any)?.status ?? null;
    const nextVd: Record<string, unknown> = { ...freshVd, photo_verification: stored };
    const uwNext = withPhotoFinding(freshVd.uw_server, result);
    if (uwNext) nextVd.uw_server = uwNext;
    const write = db.from('sp_policy_orders')
      .update({ vehicle_details: nextVd, updated_at: new Date().toISOString() })
      .eq('id', order.id);
    const { data: done, error: updErr } = await (fresh.updated_at ? write.eq('updated_at', fresh.updated_at) : write.is('updated_at', null))
      .select('id').maybeSingle();
    if (updErr) { console.error('verify-survey-photos persist failed:', updErr.code); break; }
    saved = Boolean(done);
  }
  if (!saved) return json({ success: false, error: 'Gagal menyimpan hasil verifikasi' }, 500, CORS);

  if (result.status !== 'LOLOS' && prevStatus !== result.status) {
    const first = result.deductions.find((d) => d.hard) ?? result.deductions.find((d) => (d.points ?? 0) < 0);
    db.from('sp_admin_notifications').insert({
      type: 'SURVEY_PHOTO_REVIEW',
      title: result.status === 'DITOLAK' ? `Foto survei ditolak otomatis (skor ${result.score})` : 'Foto survei belum dapat dinilai AI',
      body: `${order.order_number} (${order.client_name ?? '-'}): ${first ? `${first.label}. ${first.detail}` : result.summary}`.slice(0, 300),
      order_id: order.id,
      read: false,
      metadata: { order_id: order.id, order_number: order.order_number, score: result.score, status: result.status },
    }).then(() => {}, () => {});
  }

  // Pemilik order menerima skor dan seluruh dasar potongan; bacaan AI per
  // foto dan hash hanya untuk admin/underwriter.
  if (!caller.isAdmin) return json({ success: true, data: publicResult(result) }, 200, CORS);
  return json({ success: true, data: stored }, 200, CORS);
});
