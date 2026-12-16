// ─── WACRM Collection — pesan pengingat, jam kirim, dan tag balasan ─────────
//
// Fungsi murni untuk modul penagihan /wacrm. Tidak mengirim apa pun; yang
// mengirim nanti tetap lewat wacrm-proxy (WhatsApp Cloud API) setelah ada
// persetujuan owner. Lihat docs/WACRM_COLLECTION_DEMO.md.

import type { DebtorRecord } from './wacrmCollectionImport';

export type ReminderStage = 'H-7' | 'H-3' | 'H-1' | 'H0' | 'H+1' | 'H+3' | 'H+7';

/** Selisih hari relatif ke jatuh tempo: negatif = sebelum jatuh tempo. */
export const STAGE_OFFSET: Record<ReminderStage, number> = {
  'H-7': -7, 'H-3': -3, 'H-1': -1, H0: 0, 'H+1': 1, 'H+3': 3, 'H+7': 7,
};

export const STAGES: ReminderStage[] = ['H-7', 'H-3', 'H-1', 'H0', 'H+1', 'H+3', 'H+7'];

export interface MessageTemplate {
  id: string;
  stage: ReminderStage;
  name: string;
  /** Kategori template Meta WhatsApp: pengingat tagihan = utility. */
  category: 'utility';
  body: string;
}

export const DEFAULT_TEMPLATES: MessageTemplate[] = [
  { id: 'tpl_h7', stage: 'H-7', name: 'Info tagihan H-7', category: 'utility',
    body: 'Halo {nama}, angsuran ke-{angsuran_ke} kontrak {no_kontrak} sebesar {angsuran} jatuh tempo pada {jatuh_tempo}. Bayar lebih awal lewat {link_bayar}. Abaikan pesan ini bila sudah membayar.' },
  { id: 'tpl_h3', stage: 'H-3', name: 'Pengingat H-3', category: 'utility',
    body: 'Halo {nama}, pengingat: angsuran kontrak {no_kontrak} sebesar {angsuran} jatuh tempo {jatuh_tempo}, 3 hari lagi. Pembayaran: {link_bayar}' },
  { id: 'tpl_h1', stage: 'H-1', name: 'Pengingat H-1', category: 'utility',
    body: 'Halo {nama}, besok ({jatuh_tempo}) adalah jatuh tempo angsuran kontrak {no_kontrak} sebesar {angsuran}. Bayar sekarang: {link_bayar}' },
  { id: 'tpl_h0', stage: 'H0', name: 'Hari jatuh tempo', category: 'utility',
    body: 'Halo {nama}, hari ini jatuh tempo angsuran kontrak {no_kontrak} sebesar {angsuran}. Bila sudah membayar, terima kasih. Balas pesan ini bila butuh bantuan.' },
  { id: 'tpl_p1', stage: 'H+1', name: 'Lewat 1 hari', category: 'utility',
    body: 'Halo {nama}, angsuran kontrak {no_kontrak} sebesar {angsuran} belum kami terima (jatuh tempo {jatuh_tempo}). Mohon dibayar agar tidak dikenai denda. Bayar: {link_bayar}' },
  { id: 'tpl_p3', stage: 'H+3', name: 'Lewat 3 hari', category: 'utility',
    body: 'Halo {nama}, tagihan kontrak {no_kontrak} sudah lewat {hari_telat} hari. Total yang perlu dibayar {total_tagihan}. Balas JANJI untuk menyampaikan tanggal pembayaran.' },
  { id: 'tpl_p7', stage: 'H+7', name: 'Lewat 7 hari', category: 'utility',
    body: 'Halo {nama}, tagihan kontrak {no_kontrak} sudah lewat {hari_telat} hari, total {total_tagihan}. Petugas kami siap membantu bila Anda butuh solusi pembayaran. Balas pesan ini atau hubungi cabang {cabang}.' },
];

export const TEMPLATE_VARIABLES = [
  '{nama}', '{no_kontrak}', '{angsuran}', '{angsuran_ke}', '{jatuh_tempo}', '{hari_telat}',
  '{denda}', '{total_tagihan}', '{cabang}', '{nopol}', '{link_bayar}',
] as const;

const rupiah = (n: number) => `Rp${Math.round(n).toLocaleString('id-ID')}`;

const ID_MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

export function formatDueDateId(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return isoDate;
  return `${d} ${ID_MONTH_SHORT[m - 1]} ${y}`;
}

/** Isi variabel template. Variabel yang tidak dikenal dibiarkan apa adanya. */
export function renderTemplate(body: string, d: DebtorRecord, payLink = 'https://bayar.contoh.id/xxxx'): string {
  const firstName = d.debtorName.split(' ')[0] ?? d.debtorName;
  const values: Record<string, string> = {
    nama: d.debtorName ? `Bapak/Ibu ${firstName}` : 'Bapak/Ibu',
    no_kontrak: d.contractNo,
    angsuran: rupiah(d.installmentAmount),
    angsuran_ke: d.installmentNo !== null ? String(d.installmentNo) : '-',
    jatuh_tempo: formatDueDateId(d.dueDate),
    hari_telat: String(d.dpd),
    denda: rupiah(d.penaltyAmount),
    total_tagihan: rupiah(d.installmentAmount + d.penaltyAmount),
    cabang: d.branch || 'terdekat',
    nopol: d.plateNo || '-',
    link_bayar: payLink,
  };
  return body.replace(/\{([a-z_]+)\}/g, (all, key: string) => values[key] ?? all);
}

/** Kata yang tidak boleh ada di pesan penagihan (ancaman/mempermalukan). */
const FORBIDDEN_WORDS = [
  'polisi', 'penjara', 'pidana', 'sita paksa', 'tarik paksa', 'viral', 'sebar', 'malu', 'ancam',
  'keluarga anda', 'kantor anda', 'bodoh', 'penipu', 'maling',
];

export function lintCollectionMessage(body: string): string[] {
  const lower = body.toLowerCase();
  const issues: string[] = [];
  for (const w of FORBIDDEN_WORDS) {
    if (lower.includes(w)) issues.push(`Hindari kata "${w}": pesan penagihan tidak boleh mengancam atau mempermalukan.`);
  }
  if (body.length > 1024) issues.push('Pesan lebih dari 1.024 karakter, batas isi template WhatsApp.');
  return issues;
}

/** Hari relatif jatuh tempo: hari ini − jatuh tempo (negatif = belum jatuh tempo). */
export function daysFromDue(dueIso: string, today: Date): number {
  const due = Date.parse(`${dueIso}T00:00:00Z`);
  // Tanggal kalender today menurut zona perangkat (WIB untuk tim di Indonesia).
  const t = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.round((t - due) / 86_400_000);
}

export function stageForToday(dueIso: string, today: Date): ReminderStage | null {
  const diff = daysFromDue(dueIso, today);
  return STAGES.find((s) => STAGE_OFFSET[s] === diff) ?? null;
}

/** Kelompokkan debitur menurut tahap pengingat yang jatuh hari ini. */
export function planTodaysReminders<T extends DebtorRecord>(records: T[], today: Date): Record<ReminderStage, T[]> {
  const out = Object.fromEntries(STAGES.map((s) => [s, [] as T[]])) as Record<ReminderStage, T[]>;
  for (const r of records) {
    const stage = stageForToday(r.dueDate, today);
    if (stage) out[stage].push(r);
  }
  return out;
}

/**
 * Jam kirim penagihan: Senin–Sabtu 08.00–20.00 waktu setempat, bukan hari
 * libur nasional (POJK 22/2023). `localHour` dan `weekday` dalam zona debitur.
 */
export function isWithinCollectionHours(localHour: number, weekday: number, isHoliday = false): boolean {
  if (isHoliday) return false;
  if (weekday === 0) return false; // Minggu
  return localHour >= 8 && localHour < 20;
}

export type ReplyIntent =
  | 'sudah_bayar'
  | 'janji_bayar'
  | 'minta_keringanan'
  | 'salah_nomor'
  | 'berhenti'
  | 'tanya'
  | 'lainnya';

export const INTENT_LABEL: Record<ReplyIntent, string> = {
  sudah_bayar: 'Sudah bayar',
  janji_bayar: 'Janji bayar',
  minta_keringanan: 'Minta keringanan',
  salah_nomor: 'Salah nomor',
  berhenti: 'Minta berhenti',
  tanya: 'Bertanya',
  lainnya: 'Lainnya',
};

const INTENT_RULES: Array<[ReplyIntent, RegExp]> = [
  ['salah_nomor', /\b(salah (sambung|nomor|orang)|bukan saya|tidak kenal|gak kenal|ga kenal)\b/i],
  ['berhenti', /\b(stop|berhenti|jangan (kirim|hubungi)|unsubscribe)\b/i],
  ['sudah_bayar', /\b(sudah|udah|sdh|udh) (bayar|transfer|tf|lunas|setor)|\bbukti (bayar|transfer)\b/i],
  ['minta_keringanan', /\b(keringanan|restruktur|tidak (bisa|sanggup|mampu)|belum (bisa|sanggup|mampu)|kesulitan|di-?phk|sakit|musibah)\b/i],
  ['janji_bayar', /\b(janji|nanti|besok|lusa|minggu depan|tanggal \d{1,2}|tgl \d{1,2}|gajian|akhir bulan|awal bulan|segera)\b/i],
  ['tanya', /\?|\b(berapa|kapan|bagaimana|gimana|caranya|rekening|va|virtual account)\b/i],
];

/**
 * Tag balasan debitur dengan aturan kata kunci (deterministik, bisa diaudit).
 * Tahap berikutnya bisa ditambah AI untuk kalimat yang lolos aturan, tetapi
 * keputusan status (mis. tandai lunas) tetap menunggu data pembayaran.
 */
export function classifyReply(text: string): ReplyIntent {
  for (const [intent, re] of INTENT_RULES) if (re.test(text)) return intent;
  return 'lainnya';
}
