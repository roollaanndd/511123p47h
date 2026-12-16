// Aturan alur "Lapor Klaim" di Apps Mitra (/agapps), dipisah dari tampilan
// supaya bisa diuji tanpa DOM (lib/__tests__/agentClaimFlow.test.ts).
//
// Sumber polis: pesanan polis yang sudah TERBIT (sp_policy_orders status
// ISSUED, lewat gateway get_my_orders). Tabel lama sp_policies tidak lagi
// diisi oleh alur mana pun, jadi pemilih polis lama tidak pernah
// menampilkan polis sungguhan milik nasabah.

import type { SpPolicyOrder, SpClaim } from '../services/dbTypes';

export type ClaimProductGroup = 'VEHICLE' | 'TRAVEL' | 'PA' | 'MPAR' | 'LIFE' | 'OTHER';

export interface ClaimTypeOption { code: string; label: string }

/** Panjang minimal kronologi: cukup untuk "apa, di mana, bagaimana". */
export const MIN_CHRONOLOGY = 30;
export const MAX_CHRONOLOGY = 2000;
export const MAX_CLAIM_PHOTOS = 5;
export const MAX_CLAIM_PHOTO_BYTES = 12 * 1024 * 1024;
export const MAX_ESTIMATE = 10_000_000_000;

/** Panduan foto bukti klaim kendaraan, satu per slot. */
export const VEHICLE_CLAIM_PHOTO_GUIDE: ReadonlyArray<{ label: string; hint: string }> = [
  { label: 'Kerusakan dari dekat', hint: 'Bagian yang rusak memenuhi bingkai' },
  { label: 'Kerusakan dari jauh', hint: 'Terlihat posisinya pada kendaraan' },
  { label: 'Pelat nomor', hint: 'Pelat terbaca jelas' },
  { label: 'Lokasi kejadian', hint: 'Jika masih di lokasi' },
  { label: 'Foto tambahan', hint: 'Opsional' },
];

export const CLAIM_TYPES: Record<ClaimProductGroup, ClaimTypeOption[]> = {
  VEHICLE: [
    { code: 'TABRAKAN', label: 'Tabrakan' },
    { code: 'PENCURIAN', label: 'Pencurian' },
    { code: 'BENCANA', label: 'Banjir / bencana' },
    { code: 'KERUSAKAN_LAIN', label: 'Kerusakan lain' },
  ],
  TRAVEL: [
    { code: 'BAGASI', label: 'Bagasi hilang / rusak' },
    { code: 'PENUNDAAN', label: 'Penundaan perjalanan' },
    { code: 'MEDIS', label: 'Sakit / kecelakaan' },
    { code: 'LAINNYA', label: 'Lainnya' },
  ],
  PA: [
    { code: 'KECELAKAAN', label: 'Kecelakaan' },
    { code: 'RAWAT_INAP', label: 'Rawat inap' },
    { code: 'LAINNYA', label: 'Lainnya' },
  ],
  MPAR: [
    { code: 'RUSAK', label: 'Barang rusak' },
    { code: 'HILANG', label: 'Hilang / dicuri' },
    { code: 'LAINNYA', label: 'Lainnya' },
  ],
  LIFE: [{ code: 'LAINNYA', label: 'Lainnya' }],
  OTHER: [{ code: 'LAINNYA', label: 'Lainnya' }],
};

export function productGroupOf(order: Pick<SpPolicyOrder, 'vehicle_type' | 'coverage_type' | 'product_code'>): ClaimProductGroup {
  if (order.vehicle_type === 'CAR' || order.vehicle_type === 'MOTORCYCLE') return 'VEHICLE';
  const cov = String(order.coverage_type ?? '').toUpperCase();
  if (cov === 'COMPREHENSIVE' || cov === 'TLO') return 'VEHICLE';
  if (cov === 'TRAVEL' || cov === 'PA' || cov === 'MPAR' || cov === 'LIFE') return cov;
  const code = String(order.product_code ?? '').toUpperCase();
  if (code.startsWith('TRAVEL')) return 'TRAVEL';
  if (code.startsWith('PA')) return 'PA';
  if (code.startsWith('MPAR')) return 'MPAR';
  return 'OTHER';
}

/** Hanya kendaraan yang meminta foto bukti; analisa AI dibuat untuk kerusakan kendaraan. */
export const needsPhotos = (group: ClaimProductGroup) => group === 'VEHICLE';

/** Polis yang bisa diklaim: sudah terbit dan bernomor polis. Terbaru di atas. */
export function claimableOrders(orders: SpPolicyOrder[]): SpPolicyOrder[] {
  return orders
    .filter(o => o.status === 'ISSUED' && !!o.policy_number)
    .sort((a, b) => String(b.issued_at ?? b.created_at ?? '').localeCompare(String(a.issued_at ?? a.created_at ?? '')));
}

export function plateOf(order: Pick<SpPolicyOrder, 'vehicle_details'>): string | null {
  const v = order.vehicle_details;
  if (!v || typeof v !== 'object') return null;
  const plate = v.plateNumber ?? v.plate_number ?? v.plate ?? v.nopol ?? null;
  return plate ? String(plate) : null;
}

export function matchesOrderQuery(order: SpPolicyOrder, q: string): boolean {
  const needle = q.trim().toLowerCase();
  if (!needle) return true;
  return [order.client_name, order.policy_number, order.order_number, order.product_name, plateOf(order)]
    .some(v => String(v ?? '').toLowerCase().includes(needle));
}

/** Tanggal hari ini (zona perangkat) dalam bentuk yyyy-mm-dd. */
export function todayLocalIso(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

const dayPart = (iso?: string | null) => (iso ? String(iso).slice(0, 10) : null);

export interface IncidentInput {
  claimType: string;
  date: string;
  location: string;
  chronology: string;
  estimate: string;
}

export type IncidentErrors = Partial<Record<keyof IncidentInput, string>>;

export function validateIncident(
  input: IncidentInput,
  order: Pick<SpPolicyOrder, 'start_date' | 'end_date'> | null,
  today: string = todayLocalIso(),
): IncidentErrors {
  const errors: IncidentErrors = {};
  if (!input.claimType) errors.claimType = 'Pilih jenis kejadian.';
  if (!input.date) {
    errors.date = 'Isi tanggal kejadian.';
  } else if (input.date > today) {
    errors.date = 'Tanggal kejadian tidak boleh setelah hari ini.';
  } else {
    const start = dayPart(order?.start_date);
    const end = dayPart(order?.end_date);
    if (start && input.date < start) errors.date = `Tanggal kejadian sebelum polis berlaku (${formatDateId(start)}).`;
    else if (end && input.date > end) errors.date = `Tanggal kejadian setelah polis berakhir (${formatDateId(end)}).`;
  }
  if (input.location.trim().length < 3) errors.location = 'Isi lokasi kejadian.';
  const chrono = input.chronology.trim();
  if (chrono.length < MIN_CHRONOLOGY) errors.chronology = `Ceritakan kejadiannya minimal ${MIN_CHRONOLOGY} karakter.`;
  else if (chrono.length > MAX_CHRONOLOGY) errors.chronology = `Kronologi maksimal ${MAX_CHRONOLOGY} karakter.`;
  const est = parseRupiah(input.estimate);
  if (input.estimate.trim() && (est === null || est > MAX_ESTIMATE)) errors.estimate = 'Estimasi kerugian tidak valid.';
  return errors;
}

/** "1.500.000" / "Rp 1.500.000" → 1500000. Kosong → null. */
export function parseRupiah(raw: string): number | null {
  const digits = String(raw ?? '').replace(/[^\d]/g, '');
  if (!digits) return null;
  const n = Number(digits);
  return Number.isFinite(n) ? n : null;
}

export function formatRupiahInput(raw: string): string {
  const n = parseRupiah(raw);
  return n === null ? '' : n.toLocaleString('id-ID');
}

const BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

export function formatDateId(iso?: string | null): string {
  const d = dayPart(iso);
  if (!d) return '-';
  const [y, m, day] = d.split('-').map(Number);
  if (!y || !m || !day) return '-';
  return `${day} ${BULAN[m - 1]} ${y}`;
}

/** Waktu relatif berbahasa Indonesia untuk daftar klaim. */
export function timeAgoId(iso?: string | null, now: number = Date.now()): string {
  if (!iso) return '-';
  const t = new Date(iso).getTime();
  if (!Number.isFinite(t)) return '-';
  const mins = Math.max(0, Math.floor((now - t) / 60000));
  if (mins < 1) return 'Baru saja';
  if (mins < 60) return `${mins} menit lalu`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} jam lalu`;
  const days = Math.floor(hours / 24);
  if (days === 1) return 'Kemarin';
  if (days < 30) return `${days} hari lalu`;
  return formatDateId(iso);
}

/** Kronologi yang dikirim: jam kejadian (bila diisi) di baris pertama. */
export function composeChronology(chronology: string, time: string): string {
  const body = chronology.trim();
  return time ? `Jam kejadian sekitar ${time} (waktu setempat).\n${body}` : body;
}

/** Skor keaslian yang ditampilkan = 100 − skor risiko penipuan, dibatasi 0–100. */
export function authenticityScore(fraudScore: number | null | undefined): number | null {
  if (fraudScore === null || fraudScore === undefined || !Number.isFinite(fraudScore)) return null;
  return Math.max(0, Math.min(100, Math.round(100 - fraudScore)));
}

export type ClaimVerdict = NonNullable<SpClaim['ai_fraud_verdict']>;

export const VERDICT_COPY: Record<ClaimVerdict, { label: string; body: string; tone: 'green' | 'spark' | 'danger' }> = {
  CLEAN: { label: 'Foto lolos pemeriksaan', body: 'Tidak ditemukan tanda suntingan atau foto daur ulang.', tone: 'green' },
  REVIEW_REQUIRED: { label: 'Perlu dicek manual', body: 'Ada tanda yang perlu dilihat langsung oleh tim klaim.', tone: 'spark' },
  REJECTED: { label: 'Foto berisiko tinggi', body: 'Ada tanda kuat foto disunting, dibuat AI, atau pernah dipakai. Klaim tetap bisa dikirim, tim klaim yang memutuskan.', tone: 'danger' },
};

export const AI_DISCLAIMER =
  'Hasil analisa AI bisa keliru. Keputusan akhir tetap oleh tim klaim SurePath dan perusahaan asuransi.';

/** Langkah berikutnya yang dijelaskan ke mitra, per status klaim. */
export function nextStepCopy(status: SpClaim['status']): string {
  switch (status) {
    case 'SUBMITTED': return 'Klaim sudah diterima. Tim klaim akan memeriksa data dan foto, lalu menghubungi nasabah bila ada yang kurang.';
    case 'UNDER_REVIEW': return 'Klaim sedang diverifikasi bersama perusahaan asuransi. Siapkan dokumen asli bila diminta.';
    case 'APPROVED': return 'Klaim disetujui. Pembayaran atau perbaikan sedang diproses.';
    case 'PAID': return 'Klaim sudah dibayar. Tidak ada langkah lanjutan.';
    case 'REJECTED': return 'Klaim ditolak. Lihat catatan tim klaim untuk alasannya.';
    default: return 'Klaim sudah ditutup.';
  }
}
