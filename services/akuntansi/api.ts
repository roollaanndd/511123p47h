// Penghubung layar pembukuan ke fungsi server accounting-api. Server memeriksa
// peran, masuk ulang, dan batas; di sini hanya kalimat galat yang bisa dibaca orang.
import { ensureFreshSession, supabase } from '../db';
import type {
  ArusKas, AturanAsuransi, BarisBulanan, BerkasMutasi, BukuBesar, ButirTerbuka, HasilCek, Jejak, JenisPermintaan, Jurnal, Kejadian, MutasiBaris, OrangBuku, PerNama, Permintaan, Pratinjau, Ringkasan, SaldoAkun, Umur,
} from './tipe';
import type { HasilMutasi } from '../../supabase/functions/_shared/accounting/mutasi';

export class GalatKeuangan extends Error {
  constructor(public kode: string, pesan: string, public rinci?: string) { super(pesan); this.name = 'GalatKeuangan'; }
}
/** Kode server menjadi kalimat. Yang tidak dikenal tidak pernah ditampilkan mentah. */
const KALIMAT: Record<string, string> = {
  REAUTH_REQUIRED: 'Masukkan kata sandi Anda lagi untuk langkah ini.',
  ACC_FORBIDDEN: 'Akun Anda tidak boleh melakukan langkah ini.',
  ACC_NOT_APPOINTED: 'Akun Anda belum ditunjuk untuk pembukuan. Minta Master Admin menambahkan Anda di Pengaturan pembukuan.',
  ACC_SELF_APPROVAL: 'Permintaan yang Anda buat harus disetujui orang lain.',
  ACC_CHANGED: 'Isinya berubah sejak Anda membukanya. Muat ulang, lalu periksa lagi.',
  ACC_STATE: 'Ini sudah diproses orang lain. Muat ulang untuk melihat keadaan terbaru.',
  ACC_ALREADY_DECIDED: 'Anda sudah memutuskan permintaan ini.',
  ACC_NO_APPROVER: 'Belum ada orang lain yang bisa menyetujui permintaan ini. Master Admin bisa menunjuk penyetuju di Pengaturan pembukuan.',
  ACC_REASON_REQUIRED: 'Tulis alasannya dulu.',
  ACC_UNBALANCED: 'Jumlah debit dan kredit belum sama.',
  ACC_DETAIL_REQUIRED: 'Utang premi dan piutang komisi harus menyebut asuransinya dan nomor ordernya.',
  ACC_DOCUMENT_REQUIRED: 'Mulai Rp1 juta, buktinya wajib dilampirkan.',
  ACC_OVER_BALANCE: 'Nilainya lebih besar dari utang yang tercatat.',
  ACC_LINES_INVALID: 'Isi setiap baris dengan satu akun dan satu nilai, di debit atau di kredit.',
  ACC_ACCOUNT_LOCKED: 'Akun ini bergerak otomatis, jadi tidak bisa diisi lewat jurnal manual.',
  ACC_ACCOUNT_INVALID: 'Pilih akun yang sesuai.',
  ACC_AMOUNT_INVALID: 'Periksa lagi nilainya.',
  ACC_AMOUNT_MISMATCH: 'Jumlah yang dipilih tidak sama dengan nilai mutasinya.',
  ACC_DATE_INVALID: 'Tanggalnya di luar masa pembukuan.',
  ACC_BEFORE_BOOKS: 'Tanggalnya sebelum pembukuan dimulai.',
  ACC_PERIOD_CLOSED: 'Bulan itu sudah ditutup.',
  ACC_ORDER_PENDING: 'Sudah ada permintaan lain untuk hal ini yang menunggu persetujuan.',
  ACC_ORDER_NOT_OPEN: 'Ada polis yang sudah disetor. Muat ulang daftarnya.',
  ACC_ALREADY_REVERSED: 'Jurnal ini sudah pernah dibalik.',
  ACC_REVERSE_AT_SOURCE: 'Jurnal ini mengikuti dompet mitra atau mutasi bank. Koreksi di sumbernya.',
  ACC_MATCHED_TO_BANK: 'Batalkan dulu pencocokannya dengan mutasi bank.',
  ACC_ALREADY_MATCHED: 'Mutasi ini sudah dicocokkan.',
  ACC_ITEM_NOT_OPEN: 'Catatan itu sudah dicocokkan dengan mutasi lain.',
  ACC_DIRECTION: 'Uang masuk dan uang keluar tidak bisa dipasangkan.',
  ACC_NEEDS_REQUEST: 'Nilainya melewati batas biaya kecil. Catat di Catat dan setujui, lalu cocokkan mutasinya ke sana.',
  ACC_FEE_NEEDS_APPROVER: 'Potongannya lebih besar dari biasanya, jadi harus dicocokkan oleh penyetuju.',
  ACC_STATEMENT_DUPLICATE: 'Mutasi ini sudah pernah diunggah.',
  ACC_STATEMENT_BALANCE: 'Saldo di berkas ini tidak cocok dengan isinya, jadi tidak disimpan.',
  ACC_STATEMENT_GAP: 'Ada hari yang terlewat. Unggah mutasi yang menyambung dari unggahan terakhir.',
  ACC_OPEN_FIRST: 'Buka berkas aslinya dulu, lalu pastikan isinya.',
  ACC_NOT_LAST: 'Hanya berkas terakhir yang bisa dibatalkan.',
  ACC_UNDO_FIRST: 'Batalkan dulu pencocokan mutasi dari berkas ini.',
  ACC_STATEMENT_OLDER: 'Mutasi ini lebih lama dari unggahan pertama rekening ini.',
  ACC_STATEMENT_CONFLICT: 'Isi hari yang sama berbeda dengan mutasi yang sudah tersimpan. Periksa berkasnya.',
  ACC_BANK_MISMATCH: 'Nomor rekening di berkas ini bukan rekening yang dipilih.',
  ACC_BANK_EXISTS: 'Rekening ini sudah terdaftar.',
  ACC_FILE_INVALID: 'Berkas ini bukan PDF atau CSV yang bisa dibaca.',
  ACC_FILE_CHANGED: 'Berkas ini tidak lagi sama dengan saat diunggah. Jangan dipakai, dan beri tahu Master Admin.',
  ACC_FILE_TOO_LARGE: 'Berkas paling besar 10 MB.',
  ACC_OPENING_EXISTS: 'Saldo awal sudah dibukukan. Balik dulu bila ingin menggantinya.',
  ACC_BOOKS_STARTED: 'Tanggal mulai tidak bisa diubah setelah ada jurnal.',
  RATE_LIMITED: 'Terlalu banyak permintaan. Tunggu sebentar, lalu coba lagi.',
  NOT_READY: 'Pembukuan belum dipasang di server.',
};
const UMUM = 'Belum berhasil. Periksa koneksi Anda, lalu coba lagi.';

async function kirim(token: string, action: string, params: Record<string, unknown>, batas: number) {
  const henti = new AbortController();
  const jam = setTimeout(() => henti.abort(), batas);
  try {
    return await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/accounting-api`, {
      method: 'POST', signal: henti.signal, body: JSON.stringify({ action, params }),
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}`, apikey: import.meta.env.VITE_SUPABASE_ANON_KEY },
    });
  } finally { clearTimeout(jam); }
}

export async function panggil<T>(action: string, params: Record<string, unknown> = {}, batas = 25_000): Promise<T> {
  const { data: { session } } = await supabase.auth.getSession();
  let token = session?.access_token;
  if (!token || (session?.expires_at ?? 0) * 1000 < Date.now() + 30_000) token = (await ensureFreshSession()) ?? token;
  if (!token) throw new GalatKeuangan('UNAUTHENTICATED', 'Sesi Anda berakhir. Silakan masuk lagi.');
  let res: Response;
  try { res = await kirim(token, action, params, batas); } catch { throw new GalatKeuangan('JARINGAN', UMUM); }
  if (res.status === 401) {
    const baru = await ensureFreshSession();
    if (baru && baru !== token) { try { res = await kirim(baru, action, params, batas); } catch { throw new GalatKeuangan('JARINGAN', UMUM); } }
  }
  const isi = await res.json().catch(() => null) as { data?: T; error?: string; detail?: string } | null;
  if (!res.ok || !isi || isi.error) {
    const kode = isi?.error ?? (res.status === 404 ? 'NOT_READY' : 'GAGAL');
    throw new GalatKeuangan(kode, KALIMAT[kode] ?? UMUM, isi?.detail);
  }
  return isi.data as T;
}

const rentang = (from: string, to: string) => ({ from, to });
export const mintaRingkasan = () => panggil<Ringkasan>('overview');
export const jalankanCek = () => panggil<{ ok: boolean; results: HasilCek[] }>('run_checks', {}, 60_000);
export const mintaKejadian = () => panggil<Kejadian[]>('events');

export const mintaSaldo = (from: string, to: string) => panggil<SaldoAkun[]>('balances', rentang(from, to));
export const mintaBulanan = (from: string, to: string) => panggil<BarisBulanan[]>('monthly', rentang(from, to));
export const mintaArusKas = (from: string, to: string) => panggil<ArusKas>('cashflow', rentang(from, to));
export const mintaPer = (from: string, to: string, dim: 'ASURANSI' | 'PRODUK' | 'MITRA') => panggil<PerNama[]>('by', { ...rentang(from, to), dim });
export const mintaUmur = (what: 'UTANG_PREMI' | 'PIUTANG_KOMISI', at?: string) => panggil<Umur[]>('aging', { what, at });
export const mintaBukuBesar = (code: string, from: string, to: string, limit = 200, offset = 0) => panggil<BukuBesar>('ledger', { code, ...rentang(from, to), limit, offset });
export const mintaJurnal = (p: { from: string; to: string; kind?: string; search?: string; limit?: number; offset?: number }) => panggil<{ total: number; rows: Jurnal[]; my_level: number }>('journals', p);
export const catatUnduhan = (laporan: string, from: string, to: string, bentuk: 'XLSX' | 'PDF') => panggil<null>('log_export', { laporan, ...rentang(from, to), bentuk }).catch(() => null);

export const mintaPermintaan = (status: 'MENUNGGU' | 'SEMUA') => panggil<Permintaan[]>('requests', { status });
export const pratinjauPermintaan = (kind: JenisPermintaan, date: string, payload: Record<string, unknown>) => panggil<Pratinjau>('request_preview', { kind, date, payload });
export const buatPermintaan = (p: { kind: JenisPermintaan; date: string; memo: string; payload: Record<string, unknown>; client_key: string; document?: string | null }) => panggil<{ id: string }>('request_create', p);
export const putuskanPermintaan = (id: string, decision: 'SETUJU' | 'TOLAK', hash: string, note?: string) => panggil<{ status: string; approvals?: number; need?: number; need_senior?: boolean }>('request_decide', { id, decision, hash, note });
export const batalkanPermintaan = (id: string) => panggil<null>('request_cancel', { id });
export const bukaBukti = (id: string) => panggil<{ url: string }>('document_url', { request_id: id });

export const mintaMutasi = (p: { bank?: string; status: 'TERBUKA' | 'SELESAI'; limit?: number; offset?: number }) => panggil<{ total: number; rows: MutasiBaris[] }>('bank_lines', p);
export const mintaBerkas = (bank?: string) => panggil<BerkasMutasi[]>('statements', { bank });
export const bukaBerkas = (id: string) => panggil<{ url: string }>('statement_url', { id });
export const pastikanBerkas = (id: string) => panggil<null>('confirm_statement', { id });
export const mintaButir = () => panggil<ButirTerbuka[]>('open_items');
export const cocokkanMutasi = (line: string, aksi: string, items: Array<{ id: string; amount: number }> = [], score?: number) => panggil<{ id: string }>('match', { line, aksi, items, score });
export const batalkanCocok = (line: string, reason: string) => panggil<null>('undo_match', { line, reason });
export const cariUlang = () => panggil<{ updated: number }>('rematch', {}, 60_000);

/** Berkas naik langsung ke penyimpanan tertutup lewat tautan sekali pakai dari server. */
async function unggah(purpose: 'MUTASI' | 'BUKTI', file: File): Promise<string> {
  const t = await panggil<{ path: string; token: string }>('upload_ticket', { purpose, size: file.size, type: file.type || (/\.csv$/i.test(file.name) ? 'text/csv' : '') });
  const { error } = await supabase.storage.from('accounting-documents').uploadToSignedUrl(t.path, t.token, file, { contentType: file.type || 'text/csv' });
  if (error) throw new GalatKeuangan('UNGGAH', 'Berkas belum terunggah. Periksa koneksi Anda, lalu coba lagi.');
  return t.path;
}
export const unggahBukti = (file: File) => unggah('BUKTI', file);
export async function simpanMutasi(bank: string, file: File, terbaca: HasilMutasi, rentangnya?: { from: string; to: string }): Promise<{ id: string; lines: number; new: number; skipped: number; suggested: number }> {
  const path = await unggah('MUTASI', file);
  return panggil('import_statement', { bank, path, file_name: file.name, statement: rentangnya ? { ...terbaca, ...rentangnya } : terbaca, ...rentangnya }, 60_000);
}

export const mintaPengaturan = () => panggil<{ my_level: number; insurers: AturanAsuransi[]; periods: Array<{ month: string; status: string; changed_at: string; by: string | null }>; people: OrangBuku[] }>('settings');
export const mintaJejak = (limit = 50, offset = 0) => panggil<{ total: number; rows: Jejak[] }>('audit', { limit, offset });
export const aturOrang = (user_id: string, level: OrangBuku['level'], active: boolean) => panggil<null>('set_person', { user_id, level, active });
export const tambahRekening = (p: { name: string; bank_code: string; number: string; purpose: 'TITIPAN' | 'OPERASIONAL' }) => panggil<{ id: string }>('add_bank_account', p);
export const tutupBulan = (month: string, reason?: string) => panggil<{ closed: boolean; blockers?: Record<string, unknown> }>('close_period', { month, reason });
