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

/** Kelompok produk sebuah klaim, untuk ikon dan daftar dokumennya. */
export function claimGroupOf(claim: Pick<SpClaim, 'product_type' | 'claim_type'>): ClaimProductGroup {
  const p = String(claim.product_type ?? '').toUpperCase();
  if (/MOTOR|CAR|MOBIL|COMPREHENSIVE|TLO/.test(p)) return 'VEHICLE';
  if (p.includes('TRAVEL')) return 'TRAVEL';
  if (p.includes('MPAR') || p.includes('GADGET')) return 'MPAR';
  if (p.includes('LIFE')) return 'LIFE';
  if (p === 'PA' || p.startsWith('PA_') || p.startsWith('PA-')) return 'PA';
  const type = String(claim.claim_type ?? '').toUpperCase();
  if (CLAIM_TYPES.VEHICLE.some(o => o.code === type)) return 'VEHICLE';
  return 'OTHER';
}

/* ── Giliran siapa (v2.77.0) ────────────────────────────────────────────────
 * Status saja tidak menjawab yang ditanyakan mitra dan nasabahnya: siapa yang
 * harus bergerak sekarang. Semuanya dibaca dari kolom yang sudah ada; layar ini
 * tidak mengubah status klaim. */

export type ClaimTurnWho = 'agent' | 'team' | 'insurer' | 'done';
export interface ClaimTurn {
  who: ClaimTurnWho;
  /** "Giliran Anda", "Giliran tim klaim", … */
  label: string;
  title: string;
  body: string;
}

/** Catatan pemeriksa. Kolomnya `adjuster_notes`; `admin_notes` dari baris lama.
 *  Catatan mesin ("AI Admin … fraud: 12/100") bukan untuk mitra. */
export function claimNote(claim: Pick<SpClaim, 'adjuster_notes' | 'admin_notes'>): string | null {
  const note = String(claim.adjuster_notes ?? '').trim() || String(claim.admin_notes ?? '').trim();
  return note && !/^AI Admin\b/i.test(note) ? note : null;
}

export const isClaimOpen = (claim: Pick<SpClaim, 'status'>) =>
  claim.status === 'SUBMITTED' || claim.status === 'UNDER_REVIEW' || claim.status === 'APPROVED';

/** Penolakan menjadi giliran mitra selama dua minggu, sesudah itu riwayat biasa. */
const REJECTED_TURN_DAYS = 14;

export function claimTurn(
  claim: Pick<SpClaim, 'status' | 'adjuster_notes' | 'admin_notes' | 'created_at' | 'updated_at'>,
  now: number = Date.now(),
): ClaimTurn {
  const note = claimNote(claim);
  switch (claim.status) {
    case 'SUBMITTED':
    case 'UNDER_REVIEW':
      if (note) {
        return {
          who: 'agent', label: 'Giliran Anda', title: 'Ada catatan dari pemeriksa klaim',
          body: 'Bila ada yang diminta, siapkan bersama nasabah, lalu kirim ke tim SurePath.',
        };
      }
      return claim.status === 'SUBMITTED'
        ? { who: 'team', label: 'Giliran tim klaim', title: 'Data dan foto sedang diperiksa', body: 'Belum ada yang perlu Anda kirim. Minta nasabah menyiapkan dokumen asli.' }
        : { who: 'insurer', label: 'Giliran asuransi', title: 'Klaim sedang diverifikasi', body: 'Tim klaim memeriksanya bersama perusahaan asuransi. Dokumen asli bisa diminta sewaktu-waktu.' };
    case 'APPROVED':
      return { who: 'insurer', label: 'Giliran asuransi', title: 'Disetujui, menunggu dibayar', body: 'Pembayaran atau perbaikan sedang diproses.' };
    case 'PAID':
      return { who: 'done', label: 'Selesai', title: 'Klaim sudah dibayar', body: 'Tidak ada langkah lanjutan.' };
    case 'REJECTED': {
      const at = new Date(claim.updated_at ?? claim.created_at ?? NaN).getTime();
      const recent = Number.isFinite(at) && now - at <= REJECTED_TURN_DAYS * 86_400_000;
      const body = note ? 'Alasannya ada di catatan pemeriksa.' : 'Tanyakan alasannya ke tim SurePath sebelum mengabari nasabah.';
      return recent
        ? { who: 'agent', label: 'Giliran Anda', title: 'Klaim ditolak, kabari nasabah', body }
        : { who: 'done', label: 'Selesai', title: 'Klaim ditolak', body };
    }
    default:
      return { who: 'done', label: 'Selesai', title: 'Klaim sudah ditutup', body: 'Tidak ada langkah lanjutan.' };
  }
}

export interface ClaimStop { id: string; title: string; hint?: string; state: 'done' | 'now' | 'todo' | 'off' }

/** Perjalanan klaim. Server hanya menyimpan dua tanggal, jadi hanya dua itu yang ditulis. */
export function claimJourney(claim: Pick<SpClaim, 'status' | 'created_at' | 'updated_at'>): ClaimStop[] {
  const sent = claim.created_at ? formatDateId(claim.created_at) : undefined;
  const moved = claim.updated_at && String(claim.updated_at).slice(0, 10) !== String(claim.created_at ?? '').slice(0, 10)
    ? `Diperbarui ${formatDateId(claim.updated_at)}` : undefined;
  if (claim.status === 'REJECTED') {
    return [
      { id: 'sent', title: 'Dilaporkan', hint: sent, state: 'done' },
      { id: 'check', title: 'Diperiksa', state: 'done' },
      { id: 'off', title: 'Ditolak', hint: moved, state: 'off' },
    ];
  }
  const names = [
    { id: 'sent', title: 'Dilaporkan' }, { id: 'check', title: 'Diperiksa' },
    { id: 'ok', title: 'Disetujui' }, { id: 'paid', title: 'Dibayar' },
  ];
  // Jumlah tahap yang sudah lewat. Yang berikutnya adalah tahap yang berjalan.
  const passed = { SUBMITTED: 1, UNDER_REVIEW: 1, APPROVED: 3, PAID: 4, CLOSED: 4 }[claim.status as string] ?? 1;
  return names.map((n, i) => ({
    ...n,
    hint: i === 0 ? sent : i === Math.min(passed, 3) ? moved : undefined,
    state: i < passed ? 'done' : i === passed ? 'now' : 'todo',
  }));
}

/** Dokumen yang umum diminta. Hanya pengingat; permintaan resminya dari asuransi. */
export const CLAIM_DOCUMENTS: Record<ClaimProductGroup, readonly string[]> = {
  VEHICLE: ['Polis dan STNK', 'SIM pengemudi saat kejadian', 'KTP pemegang polis', 'Surat keterangan polisi, bila ada pihak lain atau kendaraan hilang'],
  TRAVEL: ['Paspor dan tiket perjalanan', 'Surat dari maskapai, hotel, atau rumah sakit', 'Kuitansi asli'],
  PA: ['KTP nasabah', 'Surat keterangan dokter atau rumah sakit', 'Kuitansi asli'],
  MPAR: ['Bukti pembelian', 'Foto kerusakan', 'Surat keterangan polisi, bila barang hilang'],
  LIFE: ['KTP nasabah dan ahli waris', 'Surat keterangan dokter atau rumah sakit'],
  OTHER: ['Polis dan KTP nasabah', 'Bukti kejadian'],
};

/** Kabar status untuk nasabah, siap dikirim lewat WhatsApp. */
export function claimClientMessage(claim: Pick<SpClaim, 'status' | 'client_name' | 'claim_number'>): string {
  const no = claim.claim_number ? ` nomor ${claim.claim_number}` : '';
  const line = {
    SUBMITTED: `Laporan klaim${no} sudah masuk dan sedang diperiksa tim klaim. Mohon siapkan dokumen aslinya, karena bisa diminta berikutnya.`,
    UNDER_REVIEW: `Klaim${no} sedang diverifikasi bersama perusahaan asuransi. Mohon siapkan dokumen aslinya bila diminta.`,
    APPROVED: `Klaim${no} sudah disetujui. Pembayaran atau perbaikannya sedang diproses.`,
    PAID: `Klaim${no} sudah dibayarkan.`,
    REJECTED: `Klaim${no} belum bisa disetujui. Saya akan jelaskan alasan dan pilihan berikutnya.`,
  }[claim.status as string] ?? `Klaim${no} sudah ditutup.`;
  return `Halo ${String(claim.client_name ?? '').trim() || 'Bapak/Ibu'}, saya ingin mengabarkan klaim Anda. ${line}`;
}
