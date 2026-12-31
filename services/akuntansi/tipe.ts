// Bentuk data dari accounting-api. Angka uang selalu number rupiah dari server;
// layar tidak pernah menghitung ulang isi jurnal.
import type { Kelompok, Saran } from '../../supabase/functions/_shared/accounting/cocok';

export type JenisAkun = 'ASET' | 'KEWAJIBAN' | 'EKUITAS' | 'PENDAPATAN' | 'BEBAN';
export type Bagian = 'KAS' | 'PIUTANG' | 'ASET_LAIN' | 'ASET_TETAP' | 'TITIPAN' | 'UTANG_MITRA' | 'UTANG_LAIN' | 'UTANG_PAJAK' | 'UTANG_PANJANG' | 'EKUITAS' | 'PENDAPATAN_USAHA' | 'BEBAN_LANGSUNG' | 'BEBAN_OPERASIONAL' | 'PENDAPATAN_LAIN' | 'BEBAN_LAIN' | 'PAJAK';
export interface SaldoAkun { code: string; name: string; kind: JenisAkun; section: Bagian; opening: number; debit: number; credit: number; active: boolean; allow_manual: boolean; note?: string | null }
export interface BarisBulanan { month: string; section: Bagian; net: number }
export interface BarisKas { code: string; name: string; section: Bagian; kind: JenisAkun; in: number; out: number }
export interface ArusKas { opening: number; closing: number; rows: BarisKas[] }
export interface PerNama { key: string | null; name: string | null; income: number; cost: number; policies: number }
export interface Umur { order_id: string; order_number: string | null; client_name: string | null; policy_number: string | null; insurer_id: string; insurer_name: string | null; amount: number; since: string; days: number; due: string | null; overdue: boolean; pending: boolean }

export interface BarisJurnal { code: string; name: string; debit: number; credit: number }
export interface Jurnal {
  id: string; journal_no: string; entry_date: string; event_date: string; kind: 'OTOMATIS' | 'MANUAL' | 'PEMBALIK' | 'SALDO_AWAL' | 'BANK'; source_type: string; memo: string; total: number;
  reversal_of: string | null; reversed_by: string | null; created_by: string | null; approved_by: string[]; posted_at: string; row_hash: string; lines: BarisJurnal[];
}
export interface BukuBesar { opening: number; total: number; rows: Array<{ n: number; journal_id: string; journal_no: string; date: string; memo: string; kind: string; debit: number; credit: number; balance: number }> }

export type JenisPermintaan = 'JURNAL' | 'SALDO_AWAL' | 'BEBAN' | 'BAYAR' | 'PENDAPATAN_LAIN' | 'SETORAN' | 'KOMISI_MASUK' | 'PEMBALIK' | 'BUKA_PERIODE' | 'SETELAN' | 'ATURAN_ASURANSI' | 'KEJADIAN' | 'BATAL_MUTASI';
export interface BarisSusunan { a: string; d?: number; c?: number }
export interface Permintaan {
  id: string; no: number; kind: JenisPermintaan; status: 'MENUNGGU' | 'DITOLAK' | 'DIBATALKAN' | 'SELESAI'; event_date: string; memo: string; amount: number; payload: Record<string, unknown>; lines: BarisSusunan[]; content_hash: string;
  need_approvals: number; need_senior: boolean; has_document: boolean; created_by: string; created_by_name: string; created_at: string; decided_at: string | null; journal_id: string | null;
  /** Nilai yang berlaku sekarang, untuk dibandingkan dengan yang diminta. */
  current?: Record<string, unknown> | null; insurer_name?: string | null; order_count?: number | null; document_reused?: number;
  approvals: Array<{ actor: string; name: string; role: string; counts?: boolean; senior?: boolean; decision: 'SETUJU' | 'TOLAK'; note: string | null; at: string }>;
}
export interface Pratinjau { lines: BarisSusunan[]; amount: number; need_approvals: number; need_senior: boolean; need_document?: boolean }

export interface Rekening { id: string; name: string; bank_code: string; last4: string; purpose: 'TITIPAN' | 'OPERASIONAL'; account_code: string; active: boolean; balance: number | null; until: string | null; next_from?: string | null; unconfirmed?: number; open_lines: number }
export interface BerkasMutasi {
  id: string; bank_account_id: string; file_name: string; format: string; period_from: string; period_to: string; opening: number; closing: number; line_count: number; new_count: number; booked: number; last: boolean;
  uploaded_by: string; uploaded_by_name: string | null; uploaded_at: string; confirmed_by_name: string | null; confirmed_at: string | null; voided_at: string | null;
}
export interface OrangBuku { user_id: string; name: string; role: string; level: 'LIHAT' | 'BUAT' | 'SETUJU' | 'SENIOR' | null; active: boolean; effective: number }
export interface Jejak { no: number; at: string; name: string | null; action: string; target: string | null }
export interface MutasiBaris { id: string; bank_account_id: string; date: string; description: string; reference: string | null; amount: number; category: Kelompok; suggestion: Saran | null; status: 'BARU' | 'SARAN' | 'DITAHAN' | 'COCOK' }
export interface ButirTerbuka { id: string; akun: string; arah: 'MASUK' | 'KELUAR'; nilai: number; tanggal: string; memo: string; nomor: string | null; nama: string[]; asuransi: string | null; mitra?: boolean }
export interface Kejadian { id: string; event_type: string; event_date: string; status: string; issue: string | null; label: string | null; amount: number | null; order_number: string | null; pending?: boolean }

export interface HasilCek { key: string; ok: boolean; level: 'KRITIS' | 'PERLU_DILIHAT'; diff?: number | null; count?: number | null; ref?: string | null }
export interface Setelan { books_start: string; second_approval_from: number; direct_bank_limit: number; direct_bank_monthly: number; clearing_alert_days: number; ai_grouping: boolean; updated_at: string }
export interface AturanAsuransi { insurer_id: string; insurer_name: string; premium_to: 'SUREPATH' | 'INSURER'; commission_mode: 'DIPOTONG' | 'TERPISAH'; remit_days: number | null; commission_days: number | null; pph23_rate: number; vat_rate: number }
export interface Ringkasan {
  role: string; level: number; me: string; today: string; settings: Setelan; balances: Record<string, number>; cash: number; client_money: number; banks: Rekening[];
  todo: { requests: number; bank_lines: number; events: number; statements?: number; overdue: { count: number; amount: number } };
  months: BarisBulanan[]; last_check: { at: string; ok: boolean; results: HasilCek[] } | null; closed_until: string | null;
}
