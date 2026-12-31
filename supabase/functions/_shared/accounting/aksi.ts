// Inti accounting-api: memeriksa masukan, meneruskan ke fungsi database, dan
// menyusun saran pencocokan. Tidak bergantung pada Deno supaya bisa diuji di
// Node dengan Postgres lokal (supabase/tests/accounting).
//
// Lapisannya: peran diperiksa di sini DAN di database (sp_acc_require). Tabel
// pembukuan tidak bisa ditulis langsung, bahkan oleh kunci server.
import { bacaCsv, bacaMutasi, GalatMutasi, type BarisMutasi, type HasilMutasi } from './mutasi.ts';
import { cocokkan, SKOR_YAKIN, type Butir, type BarisBank } from './cocok.ts';

export const PERAN_BUKU = new Set(['MASTER_ADMIN', 'ADMIN', 'FINANCE', 'FINANCE_MANAGER', 'FINANCE_DIRECTOR']);
export class Tolak extends Error { constructor(public kode: string, public status = 400, public rinci?: string) { super(kode); this.name = 'Tolak'; } }

export interface Konteks {
  actor: string;
  /** Detik sejak orangnya benar-benar masuk (kata sandi atau Google), bukan sejak token disegarkan. */
  umurMasuk: number;
  rpc: <T>(nama: string, arg: Record<string, unknown>) => Promise<T>;
  berkas: {
    tiketUnggah: (path: string) => Promise<string>;
    unduh: (path: string) => Promise<Uint8Array>;
    tautan: (path: string, detik: number) => Promise<string>;
    /** Menyimpan persis byte yang sudah diperiksa dan disidik, lalu membuang unggahan sementaranya. */
    simpan: (path: string, isi: Uint8Array, jenis: string) => Promise<void>;
    hapus: (path: string) => Promise<void>;
  };
  sidik: (isi: Uint8Array) => Promise<string>;
  /** Sidik berkunci rahasia server: nomor rekening terlalu pendek untuk disidik biasa. */
  sidikRahasia: (teks: string) => Promise<string>;
  uuid: () => string;
}
type P = Record<string, unknown>;

/** Langkah yang mengubah pembukuan secara berarti menuntut masuk ulang bila sudah lebih dari 15 menit. */
export const PERLU_MASUK_ULANG = new Set(['request_decide', 'close_period', 'add_bank_account', 'undo_match', 'confirm_statement', 'set_person']);
export const BATAS_UMUR_MASUK = 15 * 60;
/** Langkah yang menulis catatan: sesi lama yang tertinggal terbuka di laptop tidak cukup. */
export const PERLU_MASUK_HARI_INI = new Set(['import_statement', 'match', 'request_create', 'upload_ticket']);
export const BATAS_UMUR_HARIAN = 12 * 60 * 60;
export const BATAS_BERKAS = 10 * 1024 * 1024;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const id = (v: unknown) => { if (typeof v !== 'string' || !UUID.test(v)) throw new Tolak('ACC_INPUT_INVALID'); return v.toLowerCase(); };
const teks = (v: unknown, max: number, min = 0) => { const s = typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, ' ').trim() : ''; if (s.length < min) throw new Tolak('ACC_INPUT_INVALID'); return s.slice(0, max); };
const tgl = (v: unknown) => {
  const t = typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? Date.parse(`${v}T00:00:00Z`) : NaN;
  if (Number.isNaN(t) || new Date(t).toISOString().slice(0, 10) !== v) throw new Tolak('ACC_DATE_INVALID');
  return v as string;
};
const bulat = (v: unknown, dasar: number, max: number) => { const n = Number(v); return Number.isInteger(n) && n >= 0 ? Math.min(n, max) : dasar; };
const uang = (v: unknown) => { const n = Number(v); if (typeof v !== 'number' || !Number.isFinite(n) || Math.abs(n) > 1e13) throw new Tolak('ACC_AMOUNT_INVALID'); return Math.round(n * 100) / 100; };
const pilih = <T extends string>(v: unknown, isi: readonly T[]) => { if (!isi.includes(v as T)) throw new Tolak('ACC_INPUT_INVALID'); return v as T; };
const objek = (v: unknown): P => { if (!v || typeof v !== 'object' || Array.isArray(v)) throw new Tolak('ACC_INPUT_INVALID'); return v as P; };
const KINDS = ['JURNAL', 'SALDO_AWAL', 'BEBAN', 'BAYAR', 'PENDAPATAN_LAIN', 'SETORAN', 'KOMISI_MASUK', 'PEMBALIK', 'BUKA_PERIODE', 'SETELAN', 'ATURAN_ASURANSI', 'KEJADIAN', 'BATAL_MUTASI'] as const;

/** Tipe berkas dari byte pertamanya, bukan dari nama atau tajuk yang dikirim browser. */
export function jenisBerkas(b: Uint8Array): 'pdf' | 'jpg' | 'png' | 'webp' | 'csv' | null {
  const awal = String.fromCharCode(...b.slice(0, 12));
  if (awal.startsWith('%PDF-')) return 'pdf';
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpg';
  if (awal.startsWith('\x89PNG\r\n')) return 'png';
  if (awal.startsWith('RIFF') && awal.slice(8, 12) === 'WEBP') return 'webp';
  const contoh = b.slice(0, 4000);
  return contoh.length && !contoh.some((x) => x === 0 || (x < 9)) && !/^\s*</.test(new TextDecoder().decode(contoh.slice(0, 200))) ? 'csv' : null;
}

/** Baris dari browser diperiksa ulang satu per satu; database memeriksa saldonya sekali lagi. */
function mutasiDariKlien(v: unknown): HasilMutasi {
  const s = objek(v);
  if (!Array.isArray(s.lines) || s.lines.length > 5000) throw new Tolak('ACC_LINES_INVALID');
  const lines = s.lines.map((x): BarisMutasi => { const l = objek(x); return { date: tgl(l.date), desc: teks(l.desc, 500) || 'Tanpa keterangan', ...(l.ref ? { ref: teks(l.ref, 120) } : {}), amount: uang(l.amount), balance: l.balance === null || l.balance === undefined ? null : uang(l.balance) }; });
  return { bank: typeof s.bank === 'string' && /^[A-Z]{3,12}$/.test(s.bank) ? s.bank : null, format: typeof s.format === 'string' && /^[A-Z0-9_]{3,40}$/.test(s.format) ? s.format : 'UMUM_PDF', accountDigits: typeof s.accountDigits === 'string' && /^\d{6,24}$/.test(s.accountDigits) ? s.accountDigits : null, from: tgl(s.from), to: tgl(s.to), opening: uang(s.opening), closing: uang(s.closing), lines, rentangTertulis: s.rentangTertulis === true };
}

/** Mengambil unggahan, memeriksa jenis aslinya, dan menyimpannya dengan nama dari sidik jarinya sendiri. */
async function terimaBerkas(k: Konteks, v: unknown, boleh: readonly string[], tempat: (sidik: string, jenis: string) => string): Promise<{ isi: Uint8Array; sidik: string; jenis: string; path: string; asal: string }> {
  const m = typeof v === 'string' ? /^masuk\/[a-z0-9-]{36}\.([a-z]{3,4})$/.exec(v) : null;
  if (!m || !boleh.includes(m[1])) throw new Tolak('ACC_FILE_INVALID');
  const isi = await k.berkas.unduh(v as string);
  if (isi.length > BATAS_BERKAS) throw new Tolak('ACC_FILE_TOO_LARGE');
  const jenis = jenisBerkas(isi);
  if (jenis !== m[1]) throw new Tolak('ACC_FILE_INVALID');
  const sidik = await k.sidik(isi), path = tempat(sidik, jenis);
  return { isi, sidik, jenis, path, asal: v as string };
}
/** Tautan hanya keluar bila isi berkasnya masih sama dengan yang dulu disidik. */
async function tautanUtuh(k: Konteks, path: string): Promise<{ url: string }> {
  const sidik = /([a-f0-9]{64})\.[a-z]{3,4}$/.exec(path)?.[1];
  if (!sidik || (await k.sidik(await k.berkas.unduh(path))) !== sidik) throw new Tolak('ACC_FILE_CHANGED', 409);
  return { url: await k.berkas.tautan(path, 60) };
}

interface RingkasRekening { id: string; name: string; last4: string; bank_code: string; active: boolean }
async function sarankan(k: Konteks, hanya?: { bank: string; from: string; to: string }): Promise<{ updated: number; yakin: number }> {
  const [buka, butir, r, atur] = await Promise.all([
    k.rpc<{ rows: Array<{ id: string; bank_account_id: string; date: string; description: string; reference: string | null; amount: number; status: string }> }>('sp_acc_api_bank_lines', { p_actor: k.actor, p_status: 'TERBUKA', p_limit: 1000 }),
    k.rpc<Butir[]>('sp_acc_api_open_items', { p_actor: k.actor }),
    k.rpc<{ banks: RingkasRekening[]; settings: { direct_bank_limit: number } }>('sp_acc_api_overview', { p_actor: k.actor }),
    k.rpc<{ insurers: Array<{ insurer_name: string }> }>('sp_acc_api_settings', { p_actor: k.actor }),
  ]);
  const baris: BarisBank[] = buka.rows.filter((l) => l.status !== 'DITAHAN').map((l) => ({ id: l.id, date: l.date, desc: l.description, ref: l.reference, amount: Number(l.amount) }));
  const hasil = cocokkan(baris, butir.map((b) => ({ ...b, nilai: Number(b.nilai) })), { batasBiaya: Number(r.settings.direct_bank_limit), rekeningLain: r.banks.map((b) => ({ last4: b.last4 })), asuransi: atur.insurers.map((i) => i.insurer_name) });
  const updated = await k.rpc<number>('sp_acc_api_save_suggestions', { p_actor: k.actor, p: hasil });
  // Angka yang dilaporkan setelah unggah hanya menghitung baris dari berkas itu.
  const punya = new Set(buka.rows.filter((l) => !hanya || (l.bank_account_id === hanya.bank && l.date >= hanya.from && l.date <= hanya.to)).map((l) => l.id));
  return { updated, yakin: hasil.filter((h) => punya.has(h.id) && (h.suggestion?.skor ?? 0) >= SKOR_YAKIN).length };
}

const AKSI: Record<string, (k: Konteks, p: P) => Promise<unknown>> = {
  overview: (k) => k.rpc('sp_acc_api_overview', { p_actor: k.actor }),
  events: (k) => k.rpc('sp_acc_api_events', { p_actor: k.actor }),
  run_checks: (k) => k.rpc('sp_acc_api_run_checks', { p_actor: k.actor }),

  balances: (k, p) => k.rpc('sp_acc_api_balances', { p_actor: k.actor, p_from: tgl(p.from), p_to: tgl(p.to) }),
  monthly: (k, p) => k.rpc('sp_acc_api_monthly', { p_actor: k.actor, p_from: tgl(p.from), p_to: tgl(p.to) }),
  cashflow: (k, p) => k.rpc('sp_acc_api_cashflow', { p_actor: k.actor, p_from: tgl(p.from), p_to: tgl(p.to) }),
  by: (k, p) => k.rpc('sp_acc_api_by', { p_actor: k.actor, p_from: tgl(p.from), p_to: tgl(p.to), p_dim: pilih(p.dim, ['ASURANSI', 'PRODUK', 'MITRA']) }),
  aging: (k, p) => k.rpc('sp_acc_api_aging', { p_actor: k.actor, p_what: pilih(p.what, ['UTANG_PREMI', 'PIUTANG_KOMISI']), p_at: p.at ? tgl(p.at) : null }),
  ledger: (k, p) => { if (typeof p.code !== 'string' || !/^[1-9]\d{3}$/.test(p.code)) throw new Tolak('ACC_ACCOUNT_INVALID'); return k.rpc('sp_acc_api_ledger', { p_actor: k.actor, p_code: p.code, p_from: tgl(p.from), p_to: tgl(p.to), p_limit: bulat(p.limit, 200, 5000), p_offset: bulat(p.offset, 0, 1e6) }); },
  journals: (k, p) => k.rpc('sp_acc_api_journals', { p_actor: k.actor, p_from: tgl(p.from), p_to: tgl(p.to), p_kind: p.kind ? pilih(p.kind, ['OTOMATIS', 'MANUAL', 'PEMBALIK', 'SALDO_AWAL', 'BANK']) : null, p_search: p.search ? teks(p.search, 60) : null, p_limit: bulat(p.limit, 50, 500), p_offset: bulat(p.offset, 0, 1e6) }),
  log_export: (k, p) => k.rpc('sp_acc_api_log', { p_actor: k.actor, p_action: 'LAPORAN_DIUNDUH', p_entity: 'laporan', p_entity_id: teks(p.laporan, 20), p_detail: { from: tgl(p.from), to: tgl(p.to), bentuk: pilih(p.bentuk, ['XLSX', 'PDF']) } }),

  requests: (k, p) => k.rpc('sp_acc_api_requests', { p_actor: k.actor, p_status: p.status === 'MENUNGGU' ? 'MENUNGGU' : null }),
  request_preview: (k, p) => k.rpc('sp_acc_api_preview', { p_actor: k.actor, p_kind: pilih(p.kind, KINDS), p_date: tgl(p.date), p_payload: objek(p.payload) }),
  request_create: async (k, p) => {
    const kind = pilih(p.kind, KINDS), date = tgl(p.date), memo = teks(p.memo, 300, 3), payload = objek(p.payload), kunci = teks(p.client_key, 64, 8);
    if (JSON.stringify(payload).length > 45_000) throw new Tolak('ACC_INPUT_INVALID');
    // Bukti disimpan dengan nama dari sidik jarinya. Namanya ikut terkunci dalam isi yang disetujui, jadi buktinya tidak bisa ditukar.
    const b = p.document ? await terimaBerkas(k, p.document, ['pdf', 'jpg', 'png', 'webp'], (x, j) => `dokumen/${x}.${j}`) : null;
    if (b) await k.berkas.simpan(b.path, b.isi, b.jenis);
    const r = { id: await k.rpc<string>('sp_acc_api_request', { p_actor: k.actor, p_kind: kind, p_date: date, p_memo: memo, p_payload: payload, p_client_key: kunci, p_document_path: b?.path ?? null }) };
    if (b) await k.berkas.hapus(b.asal);
    return r;
  },
  request_decide: (k, p) => { if (typeof p.hash !== 'string' || !/^[a-f0-9]{64}$/.test(p.hash)) throw new Tolak('ACC_CHANGED', 409); return k.rpc('sp_acc_api_decide', { p_actor: k.actor, p_request: id(p.id), p_decision: pilih(p.decision, ['SETUJU', 'TOLAK']), p_note: p.note ? teks(p.note, 300) : null, p_hash: p.hash }); },
  request_cancel: (k, p) => k.rpc('sp_acc_api_cancel_request', { p_actor: k.actor, p_request: id(p.id) }),
  document_url: async (k, p) => {
    const r = id(p.request_id), path = await k.rpc<string | null>('sp_acc_api_request_document', { p_actor: k.actor, p_request: r });
    if (!path) throw new Tolak('ACC_NOT_FOUND', 404);
    await k.rpc('sp_acc_api_log', { p_actor: k.actor, p_action: 'BERKAS_DIBUKA', p_entity: 'permintaan', p_entity_id: r, p_detail: {} });
    return tautanUtuh(k, path);
  },

  upload_ticket: async (k, p) => {
    if (bulat(p.size, 0, 1e12) > BATAS_BERKAS || bulat(p.size, 0, 1e12) < 1) throw new Tolak('ACC_FILE_TOO_LARGE');
    const akhir = ({ 'application/pdf': 'pdf', 'text/csv': 'csv', 'application/vnd.ms-excel': 'csv', 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' } as Record<string, string>)[String(p.type)];
    const boleh = pilih(p.purpose, ['MUTASI', 'BUKTI']) === 'MUTASI' ? ['pdf', 'csv'] : ['pdf', 'jpg', 'png', 'webp'];
    if (!akhir || !boleh.includes(akhir)) throw new Tolak('ACC_FILE_INVALID');
    await k.rpc('sp_acc_api_log', { p_actor: k.actor, p_action: 'BERKAS_DIUNGGAH', p_entity: 'berkas', p_entity_id: String(p.purpose), p_detail: {} });
    const path = `masuk/${k.uuid()}.${akhir}`;
    return { path, token: await k.berkas.tiketUnggah(path) };
  },
  import_statement: async (k, p) => {
    const bank = id(p.bank), nama = teks(p.file_name, 160, 3);
    const r = await k.rpc<{ banks: RingkasRekening[] }>('sp_acc_api_overview', { p_actor: k.actor });
    const rek = r.banks.find((b) => b.id === bank);
    if (!rek) throw new Tolak('ACC_NOT_FOUND', 404);
    const b = await terimaBerkas(k, p.path, ['pdf', 'csv'], (x, j) => `mutasi/${bank}/${x}.${j}`);
    let m: HasilMutasi;
    try {
      // CSV dibaca ulang di server. PDF bersandi hanya bisa dibuka di perangkat pengunggah: barisnya
      // datang dari sana, berkas aslinya disimpan, dan orang kedua harus membukanya lalu memastikan isinya.
      m = b.jenis === 'csv' ? bacaMutasi(bacaCsv(new TextDecoder().decode(b.isi))) : mutasiDariKlien(p.statement);
    } catch (e) {
      if (!(e instanceof GalatMutasi)) throw e;
      await k.rpc('sp_acc_api_log', { p_actor: k.actor, p_action: 'MUTASI_DITOLAK', p_entity: 'mutasi', p_entity_id: bank, p_detail: { sebab: e.kode } });
      throw new Tolak(e.kode === 'TIDAK_SEIMBANG' ? 'ACC_STATEMENT_BALANCE' : 'ACC_FILE_INVALID', 422);
    }
    if (m.accountDigits && !m.accountDigits.endsWith(rek.last4)) throw new Tolak('ACC_BANK_MISMATCH', 422);
    if (!m.rentangTertulis && p.from && p.to) {
      // Berkas tanpa tulisan periode: pengunggah menyebut rentang yang diunduhnya, dan rentang itu harus memuat semua barisnya.
      const from = tgl(p.from), to = tgl(p.to);
      if (from > m.from || to < m.to) throw new Tolak('ACC_DATE_INVALID', 422);
      m = { ...m, from, to };
    }
    // Berkas asli disimpan SEBELUM barisnya masuk buku: tidak pernah ada baris tanpa buktinya.
    await k.berkas.simpan(b.path, b.isi, b.jenis);
    const hasil = await k.rpc<{ statement_id: string; lines: number; new: number; skipped: number }>('sp_acc_api_import_statement', {
      p_actor: k.actor, p_bank_account: bank, p_file_name: nama, p_file_path: b.path, p_sha256: b.sidik, p_format: m.format, p_from: m.from, p_to: m.to, p_opening: m.opening, p_closing: m.closing, p_lines: m.lines,
    });
    await k.berkas.hapus(b.asal);
    await k.rpc('sp_acc_api_sync', { p_actor: k.actor });
    const s = await sarankan(k, { bank, from: m.from, to: m.to });
    return { id: hasil.statement_id, lines: hasil.lines, new: hasil.new, skipped: hasil.skipped, suggested: s.yakin };
  },
  statements: (k, p) => k.rpc('sp_acc_api_statements', { p_actor: k.actor, p_bank: p.bank ? id(p.bank) : null }),
  statement_url: async (k, p) => tautanUtuh(k, await k.rpc<string>('sp_acc_api_statement_file', { p_actor: k.actor, p_statement: id(p.id) })),
  confirm_statement: (k, p) => k.rpc('sp_acc_api_confirm_statement', { p_actor: k.actor, p_statement: id(p.id) }),
  bank_lines: (k, p) => k.rpc('sp_acc_api_bank_lines', { p_actor: k.actor, p_status: pilih(p.status, ['TERBUKA', 'SELESAI']), p_bank: p.bank ? id(p.bank) : null, p_limit: bulat(p.limit, 200, 1000), p_offset: bulat(p.offset, 0, 1e6) }),
  open_items: (k) => k.rpc('sp_acc_api_open_items', { p_actor: k.actor }),
  rematch: async (k) => { await k.rpc('sp_acc_api_sync', { p_actor: k.actor }); return sarankan(k); },
  match: async (k, p) => {
    const items = Array.isArray(p.items) ? p.items : [];
    if (items.length > 500) throw new Tolak('ACC_INPUT_INVALID');
    return { id: await k.rpc<string>('sp_acc_api_match', { p_actor: k.actor, p_line: id(p.line), p_action: pilih(p.aksi, ['PASANGKAN', 'BIAYA_BANK', 'BUNGA', 'PAJAK_BUNGA', 'PINDAH', 'TAHAN']), p_items: items.map((x) => { const i = objek(x); return { id: id(i.id), amount: uang(i.amount) }; }), p_score: p.score === undefined ? null : bulat(p.score, 0, 100) }) };
  },
  undo_match: (k, p) => k.rpc('sp_acc_api_undo_match', { p_actor: k.actor, p_line: id(p.line), p_reason: teks(p.reason, 300, 5) }),

  settings: (k) => k.rpc('sp_acc_api_settings', { p_actor: k.actor }),
  audit: (k, p) => k.rpc('sp_acc_api_audit', { p_actor: k.actor, p_limit: bulat(p.limit, 50, 500), p_offset: bulat(p.offset, 0, 1e7) }),
  set_person: (k, p) => { if (typeof p.active !== 'boolean') throw new Tolak('ACC_INPUT_INVALID'); return k.rpc('sp_acc_api_set_person', { p_actor: k.actor, p_user: id(p.user_id), p_level: pilih(p.level, ['LIHAT', 'BUAT', 'SETUJU', 'SENIOR']), p_active: p.active }); },
  add_bank_account: async (k, p) => {
    const nomor = typeof p.number === 'string' ? p.number.replace(/\D/g, '') : '';
    if (nomor.length < 8 || nomor.length > 20) throw new Tolak('ACC_INPUT_INVALID');
    const bank = teks(p.bank_code, 12, 3).toUpperCase();
    // Nomor penuhnya tidak pernah disimpan atau dicatat: hanya empat angka terakhir dan sidiknya.
    return { id: await k.rpc<string>('sp_acc_api_add_bank_account', { p_actor: k.actor, p_name: teks(p.name, 60, 3), p_bank_code: bank, p_last4: nomor.slice(-4), p_number_hash: await k.sidikRahasia(`surepath-rekening|${bank}|${nomor}`), p_purpose: pilih(p.purpose, ['TITIPAN', 'OPERASIONAL']) }) };
  },
  close_period: (k, p) => k.rpc('sp_acc_api_close_period', { p_actor: k.actor, p_month: tgl(p.month), p_reason: p.reason ? teks(p.reason, 300) : null }),
};
export const NAMA_AKSI = Object.keys(AKSI);

export async function jalankan(k: Konteks, action: string, params: unknown): Promise<unknown> {
  const f = Object.prototype.hasOwnProperty.call(AKSI, action) ? AKSI[action] : null;
  if (!f) throw new Tolak('UNKNOWN_ACTION', 404);
  if (PERLU_MASUK_ULANG.has(action) && !(k.umurMasuk >= 0 && k.umurMasuk <= BATAS_UMUR_MASUK)) throw new Tolak('REAUTH_REQUIRED', 403);
  if (PERLU_MASUK_HARI_INI.has(action) && !(k.umurMasuk >= 0 && k.umurMasuk <= BATAS_UMUR_HARIAN)) throw new Tolak('REAUTH_REQUIRED', 403);
  return f(k, objek(params ?? {}));
}

const STATUS: Record<string, number> = { ACC_FORBIDDEN: 403, ACC_NOT_APPOINTED: 403, ACC_FEE_NEEDS_APPROVER: 403, ACC_SELF_APPROVAL: 403, ACC_NOT_FOUND: 404, ACC_CHANGED: 409, ACC_STATE: 409, ACC_ALREADY_DECIDED: 409, ACC_ALREADY_MATCHED: 409, ACC_ITEM_NOT_OPEN: 409, ACC_ORDER_PENDING: 409, ACC_ORDER_NOT_OPEN: 409, ACC_EVENT_CONFLICT: 409 };
/** Hanya kode kita sendiri yang keluar. Pesan database yang lain tidak pernah sampai ke browser. */
export function kodeGalat(e: unknown): { kode: string; status: number; dikenal: boolean } {
  if (e instanceof Tolak) return { kode: e.kode, status: e.status, dikenal: true };
  const pesan = e instanceof Error ? e.message : typeof (e as { message?: unknown })?.message === 'string' ? (e as { message: string }).message : '';
  const m = /^(ACC_[A-Z_]{3,40})\b/.exec(pesan);
  return m ? { kode: m[1], status: STATUS[m[1]] ?? 400, dikenal: true } : { kode: 'GAGAL', status: 500, dikenal: false };
}
