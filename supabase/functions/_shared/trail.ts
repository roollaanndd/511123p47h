// trail.ts — menyebut pelaku dan mencatat kejadian yang tidak lewat perubahan data.
//
// Perubahan order, uang, akun, dan pengaturan dicatat pemicu database (tabel
// sp_trail, docs/JEJAK.md). Pemicu tidak tahu siapa di balik kunci server, jadi
// setiap permintaan ke database membawa header pelaku. Database hanya percaya
// header itu bila pemanggilnya kunci server.
//
// Modul ini murni (tanpa impor `npm:`), jadi bisa diuji di vitest.

export interface TrailWho {
  actor?: string | null;
  role?: string | null;
  /** Untuk staf dan admin asuransi: email. Mitra dikenali dari kodenya di database. */
  label?: string | null;
  insurer?: string | null;
  /** Dari mana: app:admin, app:agent, app:insurer, app:b2b, fn:<nama>, cron:<nama>. */
  source: string;
  request?: string | null;
}

const clean = (v: unknown, max: number): string => String(v ?? '').replace(/[^\x20-\x7E]/g, '').trim().slice(0, max);

/** Nomor order sebagai tag Resend, supaya kabar terkirimnya kembali ke order yang sama. */
export const orderTag = (v: unknown): string => String(v ?? '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 60);

export function trailHeaders(w: TrailWho): Record<string, string> {
  const out: Record<string, string> = { 'x-sp-source': clean(w.source, 60) || 'server' };
  if (w.actor) out['x-sp-actor'] = clean(w.actor, 40);
  if (w.role) out['x-sp-role'] = clean(w.role, 40);
  if (w.label) out['x-sp-label'] = clean(w.label, 120);
  if (w.insurer) out['x-sp-insurer'] = clean(w.insurer, 40);
  if (w.request) out['x-sp-request'] = clean(w.request, 40);
  return out;
}

/** Untuk fungsi yang sudah memeriksa pemanggilnya lewat verifyAuth. */
export const trailCaller = (source: string, c?: { authId?: string; profileId?: string | null; role?: string | null; insurerId?: string | null } | null) =>
  ({ global: { headers: trailHeaders({ source, actor: c?.profileId ?? c?.authId, role: c?.role, insurer: c?.insurerId }) } });

/** `fetch` untuk klien database: header pelaku dibaca saat permintaan dikirim. */
export function trailFetch(who: () => TrailWho, base: typeof fetch = fetch): typeof fetch {
  return ((input: RequestInfo | URL, init?: RequestInit) => {
    const headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined));
    for (const [k, v] of Object.entries(trailHeaders(who()))) headers.set(k, v);
    return base(input, { ...init, headers });
  }) as typeof fetch;
}

// Pelaku per klien database. Gateway membuat klien sebelum pemanggilnya dikenal,
// dan token asuransi baru dikenal di dalam modul aksinya.
const WHO = new WeakMap<object, TrailWho>();
export function bindTrailWho(db: object, who: TrailWho): void { WHO.set(db, who); }
export function setTrailWho(db: unknown, patch: Partial<TrailWho>): void {
  const who = db && typeof db === 'object' ? WHO.get(db) : undefined;
  if (who) Object.assign(who, patch);
}

const APP: Record<string, string> = { AGENT: 'app:agent', B2B_CLIENT: 'app:b2b', CUSTOMER: 'app:customer', INSURANCE_ADMIN: 'app:insurer', OPERATOR: 'app:operator', MARKETING: 'app:marketing' };
export const sourceForRole = (role: string | null | undefined): string => (role ? APP[role] ?? 'app:admin' : 'gateway');

/** Edge runtime menghentikan promise yang menggantung setelah jawaban dikirim. */
export function keepAlive(p: PromiseLike<unknown>): void {
  const job = Promise.resolve(p).then(() => {}, () => {});
  (globalThis as { EdgeRuntime?: { waitUntil?: (p: Promise<unknown>) => void } }).EdgeRuntime?.waitUntil?.(job);
}

export interface TrailNote {
  kind: 'EMAIL' | 'AKSES' | 'EKSPOR' | 'BACA' | 'SISTEM';
  event: string;
  key?: string;
  once?: boolean;
  order_id?: string | null;
  order_number?: string | null;
  batch_id?: string | null;
  agent_id?: string | null;
  insurer_id?: string | null;
  email?: string | null;
  after?: Record<string, unknown>;
  detail?: string | null;
}
/** Tidak pernah melempar dan tidak pernah ditunggu pemanggilnya. */
// deno-lint-ignore no-explicit-any
export function noteTrail(db: any, e: TrailNote): void {
  try { keepAlive(db.rpc('sp_trail_note', { e })); } catch { /* jejak tidak boleh menggagalkan pekerjaannya */ }
}

/* ── Data yang dibuka dan diunduh ────────────────────────────────────────── */

interface ReadRule { event: 'data_viewed' | 'document_viewed' | 'data_exported'; what: string }
/**
 * Aksi yang mengembalikan data pribadi. Membuka hal yang sama berulang kali
 * dalam satu jam dicatat sekali; mengunduh selalu dicatat.
 */
export const TRAIL_READS: Readonly<Record<string, ReadRule>> = {
  admin_backup_export: { event: 'data_exported', what: 'salinan data lengkap' },
  admin_financial_reports: { event: 'data_viewed', what: 'laporan keuangan' },
  admin_financial_detail: { event: 'data_viewed', what: 'rincian keuangan' },
  admin_policy_revenue_report: { event: 'data_viewed', what: 'laporan pendapatan polis' },
  admin_get_order: { event: 'data_viewed', what: 'data order' },
  admin_get_user: { event: 'data_viewed', what: 'data pengguna' },
  admin_get_b2b_user: { event: 'data_viewed', what: 'data klien korporat' },
  admin_get_agent_detail: { event: 'data_viewed', what: 'data mitra' },
  admin_get_kyc_doc_url: { event: 'document_viewed', what: 'dokumen identitas' },
  staff_get_agent_kyc: { event: 'document_viewed', what: 'dokumen identitas' },
  admin_get_insurer_api_config: { event: 'data_viewed', what: 'sambungan server asuransi' },
  admin_b2b_bulk_source_url: { event: 'document_viewed', what: 'berkas asal order korporat' },
  admin_list_orders: { event: 'data_viewed', what: 'daftar order' },
  admin_list_users: { event: 'data_viewed', what: 'daftar pengguna' },
  admin_list_agents: { event: 'data_viewed', what: 'daftar mitra' },
  admin_list_clients: { event: 'data_viewed', what: 'daftar nasabah' },
  admin_list_policies: { event: 'data_viewed', what: 'daftar polis' },
  admin_list_claims: { event: 'data_viewed', what: 'daftar klaim' },
  admin_list_payments: { event: 'data_viewed', what: 'daftar pembayaran' },
  admin_list_withdrawals: { event: 'data_viewed', what: 'daftar penarikan' },
  admin_list_commissions: { event: 'data_viewed', what: 'daftar komisi' },
  admin_list_offline_policies: { event: 'data_viewed', what: 'daftar polis manual' },
  admin_get_offline_policy: { event: 'data_viewed', what: 'polis manual' },
  offline_policy_document_url: { event: 'document_viewed', what: 'berkas polis manual' },
  admin_activity_log: { event: 'data_viewed', what: 'aktivitas per pengguna' },
  admin_trail: { event: 'data_viewed', what: 'jejak aktivitas' },
  documents_signed_url: { event: 'document_viewed', what: 'dokumen' },
  r2_download_url: { event: 'document_viewed', what: 'dokumen' },
  get_insurer_dashboard: { event: 'data_viewed', what: 'pengajuan di Portal Asuransi' },
  get_insurer_review: { event: 'data_viewed', what: 'data dan foto pengajuan' },
  insurer_list_order_documents: { event: 'document_viewed', what: 'dokumen pengajuan' },
  insurer_claim_photos: { event: 'document_viewed', what: 'foto klaim' },
  insurer_list_batch_units: { event: 'data_viewed', what: 'unit order korporat' },
  insurer_list_claims: { event: 'data_viewed', what: 'daftar klaim' },
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const uuid = (v: unknown): string | null => (typeof v === 'string' && UUID.test(v) ? v.toLowerCase() : null);

/** Berapa baris yang keluar, kalau jawabannya berupa daftar. */
export function rowsIn(body: unknown): number | null {
  const d = body && typeof body === 'object' && 'data' in body ? (body as { data: unknown }).data : body;
  if (Array.isArray(d)) return d.length;
  if (d && typeof d === 'object') {
    const n = Object.values(d).filter(Array.isArray).map((x) => (x as unknown[]).length);
    return n.length ? Math.max(...n) : null;
  }
  return null;
}

/** Catatan untuk satu aksi baca, atau null bila aksinya tidak perlu dicatat. */
export function readNote(action: string, params: Record<string, unknown>, body: unknown, who: TrailWho, now = Date.now()): TrailNote | null {
  const r = TRAIL_READS[action];
  if (!r) return null;
  const order = uuid(params.order_id) ?? uuid(params.policy_id);
  const batch = uuid(params.batch_id) ?? uuid(params.submission_id);
  const agent = uuid(params.agent_id) ?? uuid(params.user_id);
  const target = order ?? batch ?? agent ?? uuid(params.claim_id) ?? uuid(params.document_id) ?? uuid(params.focus_id) ?? uuid(params.case_id) ?? '';
  const rows = rowsIn(body);
  const note: TrailNote = {
    kind: r.event === 'data_exported' ? 'EKSPOR' : 'BACA', event: r.event, order_id: order, batch_id: batch, agent_id: agent,
    after: { what: r.what, ...(rows !== null ? { rows } : {}) },
  };
  if (r.event !== 'data_exported') {
    note.key = `baca:${who.actor ?? who.insurer ?? who.label ?? 'umum'}:${action}:${target}:${Math.floor(now / 3_600_000)}`;
    note.once = true;
  }
  return note;
}

/** Permintaan yang ditolak atau gagal: sekali per pelaku, aksi, dan jam. */
export function refusalNote(action: string, status: number, who: TrailWho, now = Date.now()): TrailNote | null {
  const siapa = who.actor ?? who.insurer ?? who.label;
  if (status >= 500) return { kind: 'SISTEM', event: 'server_error', key: `galat:${action}:${Math.floor(now / 3_600_000)}`, once: true, after: { action } };
  if ((status !== 403 && status !== 429) || !siapa) return null;
  return { kind: 'AKSES', event: 'request_denied', key: `tolak:${siapa}:${action}:${Math.floor(now / 3_600_000)}`, once: true, after: { action, reason_code: status === 429 ? 'Terlalu sering mencoba' : 'Tidak berhak' } };
}
