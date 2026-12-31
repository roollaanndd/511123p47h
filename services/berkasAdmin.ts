// berkasAdmin.ts — semua pekerjaan Admin SurePath dalam bentuk "berkas"
// (v2.94.0, arah "Meja kerja" yang sama dengan Portal B2B dan Portal Asuransi).
//
// Dulu order, klaim, penarikan, perubahan polis, tier, mitra baru, order B2B dan
// pengajuan korporat tersebar di delapan menu dengan hitungan sendiri-sendiri.
// Di sini semuanya menjawab pertanyaan yang sama: giliran siapa, sudah berapa
// lama, dan apa yang harus dikerjakan SurePath.
//
// Aturan bisnisnya tidak berubah: order dan klaim yang belum diputus tetap masuk
// antrean Admin walaupun asuransi juga bisa memutus dari portalnya. Yang memutus
// boleh tidaknya sebuah tindakan tetap server (data-gateway).
import type { SpB2BSubmission, SpClaim, SpEndorsement, SpNotification, SpPolicyOrder, SpTierChangeRequest, Withdrawal } from './dbTypes';
import type { SpB2BBatch, SpB2BSubmissionInsurerAssignment } from './b2bBulk';
import {
  BATAS_JAM, berkasBatch, berkasPengajuan, idBerkas, kelompokBerkas, namaJenisKlaim, telatBerkas,
  type Berkas, type PihakBerkas, type SumberPengajuan,
} from './berkas';
import { insurerStage } from './insurerWorkflow';
import { describeRequest } from './insurerOrderQueue';
import { jawabanTerakhir } from '../supabase/functions/_shared/b2bClaim';
import {
  MAX_REVISIONS, isResubmitted, lastRevision, readInsurerRequest, readRevisions, reasonOf, revisionNeeded,
  type InsurerRequest, type RevisableOrder,
} from '../supabase/functions/_shared/orderRevision';

export type OrderAdmin = SpPolicyOrder & {
  insurer_decision?: 'APPROVED' | 'REQUEST_INFO' | 'DECLINED' | null;
  insurer_decision_at?: string | null;
  insurer_decision_notes?: string | null;
  order_source?: string | null;
};
export type KlaimAdmin = SpClaim & { b2b_batch_id?: string | null; b2b_item_id?: string | null; order_id?: string | null };
export type PenarikanAdmin = Withdrawal & { agent_name?: string; agent_email?: string; agent_phone?: string };
export type EndorsemenAdmin = SpEndorsement & {
  sp_policy_orders?: { order_number?: string; client_name?: string } | null;
  sp_users?: { name?: string; agent_code?: string } | null;
};
export interface MitraBaru {
  id: string;
  name: string;
  email?: string | null;
  phone?: string | null;
  agent_code?: string | null;
  ktp?: string | null;
  address?: string | null;
  ktp_document_url?: string | null;
  profile_photo_url?: string | null;
  trust_score?: number | null;
  created_at: string;
  agreement?: { agreement_no?: string | null; full_name?: string | null; ktp_number?: string | null; accepted_at?: string | null } | null;
}
/** Satu baris di daftar mitra: pendaftarannya, dan apakah sudah disetujui. */
export type MitraDaftar = MitraBaru & { verified?: boolean | null };
export type PengajuanAdmin = SumberPengajuan & { tugas: SpB2BSubmissionInsurerAssignment[] };

export type BerkasAdmin =
  | Berkas<OrderAdmin> | Berkas<KlaimAdmin> | Berkas<PenarikanAdmin> | Berkas<EndorsemenAdmin>
  | Berkas<SpTierChangeRequest> | Berkas<MitraBaru> | Berkas<SpB2BBatch> | Berkas<PengajuanAdmin>;

const angka = (v: unknown): number | null => {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};
const low = (...v: Array<string | number | false | null | undefined>) =>
  v.filter((x) => x !== null && x !== undefined && x !== '' && x !== false).join(' ').toLowerCase();
const waktu = (iso?: string | null) => (iso ? Date.parse(iso) || 0 : 0);

const kendaraan = (vd: Record<string, any> | null | undefined) => ({
  nama: [vd?.make ?? vd?.brand, vd?.model, vd?.year].filter(Boolean).join(' '),
  pelat: String(vd?.plate_number ?? vd?.plate ?? `${vd?.plateCode ?? ''} ${vd?.plateNum ?? ''} ${vd?.plateSuffix ?? ''}`).trim(),
});

/* ── Order yang ditolak, diminta tambahan, lalu diperbaiki ───────────────── */
//
// Aturannya di supabase/functions/_shared/orderRevision.ts: order yang ditolak
// atau diminta tambahan diperbaiki pengirimnya, dikirim ulang, lalu menunggu
// keputusan baru ("Pending"). Di sini hanya cara membacanya untuk tim SurePath,
// dipakai Meja kerja Admin dan aplikasi Operator.

/** Order di mata tim SurePath; kolom yang tidak dikirim server boleh kosong. */
export type OrderDiperiksa = RevisableOrder & {
  agent_id?: string | null;
  client_id?: string | null;
  created_at?: string | null;
  insurer_name?: string | null;
  /** Hanya ada bila server menyembunyikan akun mitranya (akun admin milik asuransi). */
  order_source?: string | null;
};

/** Alasan siap pakai saat SurePath menolak order. Mitra memperbaiki order dari kalimat ini. */
export const ALASAN_TOLAK_ORDER: string[] = [
  'Foto kendaraan kurang jelas, mohon kirim ulang dengan pencahayaan cukup.',
  'Mohon lengkapi foto STNK yang masih berlaku.',
  'Nomor rangka atau nomor mesin berbeda dengan STNK.',
  'Kendaraan di luar ketentuan usia pertanggungan.',
];

/** Order yang dibuat nasabah sendiri menyimpan akunnya di kedua kolom. */
export const orderMitra = (o: OrderDiperiksa): boolean =>
  (o.order_source ? o.order_source === 'MITRA' : !!o.agent_id && o.agent_id !== o.client_id);

/** Sejak kapan order menunggu keputusan: waktu kirim ulang bila sudah diperbaiki. */
export const menungguSejak = (o: OrderDiperiksa): string =>
  (isResubmitted(o) ? lastRevision(o.vehicle_details)?.at : null) ?? o.created_at ?? '';

/** "Foto ulang: Depan, Nomor rangka"; null bila asuransi hanya menulis catatan. */
export const kalimatPermintaan = (r: InsurerRequest | null | undefined): string | null => (r && r.kind !== 'NOTE' ? describeRequest(r) : null);

export interface PerluPerbaikan {
  /** Siapa yang harus bergerak sekarang. */
  pihak: 'mitra' | 'nasabah';
  /** true = ditolak; false = asuransi meminta tambahan. */
  ditolak: boolean;
  /** Yang menolak atau meminta: nama asuransinya, atau SurePath. */
  pemutus: string;
  /** Permintaan terstruktur dari asuransi, bila ada. */
  diminta: string | null;
  /** Kalimat yang dibaca pengirimnya. */
  alasan: string;
  sejak: string | null;
  /** Batas kirim ulang sudah habis: mitra tidak bisa mengirim lagi dari aplikasi. */
  habis: boolean;
}

/** Order yang sedang menunggu diperbaiki, beserta alasannya; null bila tidak. */
export function perluPerbaikan(o: OrderDiperiksa): PerluPerbaikan | null {
  const sebab = revisionNeeded(o);
  if (!sebab) return null;
  const surepath = sebab === 'REJECTED_BY_SUREPATH';
  return {
    pihak: orderMitra(o) ? 'mitra' : 'nasabah',
    ditolak: sebab !== 'REQUEST_INFO',
    pemutus: surepath ? 'SurePath' : o.insurer_name || 'Asuransi',
    diminta: sebab === 'REQUEST_INFO' ? kalimatPermintaan(readInsurerRequest(o.vehicle_details)) : null,
    alasan: reasonOf(o),
    sejak: (surepath ? null : o.insurer_decision_at) ?? o.reviewed_at ?? null,
    habis: readRevisions(o.vehicle_details).length >= MAX_REVISIONS,
  };
}

export interface CatatanPerbaikan {
  no: number;
  /** Kapan dikirim ulang. */
  pada: string;
  pemutus: string;
  ditolak: boolean;
  /** Kapan ditolak atau diminta. */
  diputus: string | null;
  diminta: string | null;
  alasan: string;
  diubah: string[];
  dokumen: number;
  catatan: string;
}

/** Semua perbaikan order ini, dari yang terbaru. */
export function riwayatPerbaikan(o: OrderDiperiksa): CatatanPerbaikan[] {
  return readRevisions(o.vehicle_details).map((r, i): CatatanPerbaikan => ({
    no: Number(r.no) || i + 1,
    pada: r.at,
    pemutus: r.after === 'REJECTED_BY_SUREPATH' ? 'SurePath' : o.insurer_name || 'Asuransi',
    ditolak: r.after !== 'REQUEST_INFO',
    diputus: r.decided_at ?? null,
    diminta: r.after === 'REQUEST_INFO' ? kalimatPermintaan(r.request) : null,
    alasan: String(r.reason ?? '').trim(),
    diubah: Array.isArray(r.changed) ? r.changed.map(String) : [],
    dokumen: Number(r.documents) || 0,
    catatan: String(r.note ?? '').trim(),
  })).reverse();
}

/** "Diperbaiki: Nomor rangka, Warna. 2 foto atau dokumen baru." */
export function isiPerbaikan(c: Pick<CatatanPerbaikan, 'diubah' | 'dokumen'>): string {
  return [c.diubah.length ? `Diperbaiki: ${c.diubah.join(', ')}.` : '', c.dokumen > 0 ? `${c.dokumen} foto atau dokumen baru.` : ''].filter(Boolean).join(' ')
    || 'Tidak ada data atau foto yang diubah, hanya penjelasan.';
}

/* ── Order polis ─────────────────────────────────────────────────────────── */

export function berkasOrderAdmin(o: OrderAdmin): Berkas<OrderAdmin> {
  const { nama, pelat } = kendaraan(o.vehicle_details);
  const pengirim: PihakBerkas = orderMitra(o) ? 'mitra' : 'nasabah';
  const diperbaiki = isResubmitted(o);
  const perbaikan = perluPerbaikan(o);
  const dibuat = o.created_at ?? '';
  const dasar = {
    id: idBerkas('order', o.id), jenis: 'order' as const, nomor: o.order_number ?? o.id.slice(0, 8),
    judul: nama || o.product_name || 'Order polis',
    ket: [o.client_name, pelat].filter(Boolean).join(' · ') || (o.order_number ?? ''),
    ikon: (nama || pelat ? 'car' : 'policy') as Berkas['ikon'],
    nilai: angka(o.total_premium), unit: null,
    tahapan: ['Diajukan', 'Ditinjau', 'Disetujui', 'Polis terbit'],
    batal: false, baru: null as string | null, batasJam: BATAS_JAM,
    // KTP ikut dicari seperti di daftar lama, tetapi tidak pernah tampil di baris.
    cari: low(o.order_number, o.client_name, o.client_ktp, o.product_name, o.policy_number, o.insurer_name, nama, pelat, 'order polis', diperbaiki && 'pending sudah diperbaiki'),
    sumber: o,
  };
  switch (insurerStage({ ...o, created_at: dibuat })) {
    case 'ISSUED':
      return { ...dasar, tahap: 4, giliran: null, perlu: null, status: 'Polis terbit', sejak: o.issued_at ?? o.updated_at ?? dibuat };
    case 'EPOLICY':
      return { ...dasar, tahap: 2, giliran: 'sp', perlu: 'terbitkan', status: 'Terbitkan polis', sejak: o.reviewed_at ?? o.insurer_decision_at ?? o.updated_at ?? dibuat };
    case 'CLOSED': {
      // Yang ditolak tetap di kelompok selesai (mitra boleh saja tidak melanjutkan),
      // tetapi barisnya menyebut siapa yang bisa bergerak berikutnya.
      const status = o.status === 'CANCELLED' ? 'Dibatalkan' : perbaikan?.pihak === 'mitra' && !perbaikan.habis ? 'Ditolak, menunggu mitra' : 'Ditolak';
      return { ...dasar, tahap: 1, giliran: null, perlu: null, batal: true, status, sejak: o.reviewed_at ?? o.updated_at ?? dibuat };
    }
    case 'INFO':
      return { ...dasar, tahap: 1, giliran: pengirim, perlu: null, status: `Menunggu ${pengirim}`, sejak: o.insurer_decision_at ?? o.updated_at ?? dibuat };
    default:
      return {
        ...dasar, tahap: o.status === 'UNDER_REVIEW' ? 1 : 0, giliran: 'sp', perlu: 'tinjau',
        status: diperbaiki ? 'Pending' : 'Tinjau order', baru: diperbaiki ? 'Sudah diperbaiki' : null, sejak: menungguSejak(o),
      };
  }
}

/* ── Klaim ───────────────────────────────────────────────────────────────── */

export function berkasKlaimAdmin(c: KlaimAdmin): Berkas<KlaimAdmin> {
  const armada = !!c.b2b_batch_id;
  const pelapor: PihakBerkas = armada ? 'b2b' : 'nasabah';
  const dibuat = c.created_at ?? c.updated_at ?? '';
  const diubah = c.updated_at ?? dibuat;
  const dijawab = jawabanTerakhir(c.chronology ?? null);
  const dasar = {
    id: idBerkas('klaim', c.id), jenis: 'klaim' as const, nomor: c.claim_number ?? c.id.slice(0, 8),
    judul: `${namaJenisKlaim(c.claim_type)}, ${c.client_name || 'tanpa nama'}`,
    ket: [c.policy_number, c.location].filter(Boolean).join(' · ') || (c.claim_number ?? ''),
    ikon: 'claims' as const, nilai: angka(c.amount_approved ?? c.amount_estimated), unit: null,
    tahapan: ['Dilaporkan', 'Diperiksa', 'Disetujui', 'Dibayar'],
    batal: false, baru: null as string | null, batasJam: BATAS_JAM,
    cari: low(c.claim_number, c.client_name, c.claim_type, c.policy_number, c.location, c.product_type, armada ? 'armada b2b' : '', 'klaim'),
    sumber: c,
  };
  switch (c.status) {
    case 'APPROVED':
      return { ...dasar, tahap: 2, giliran: 'sp', perlu: 'bayar-klaim', status: 'Bayar klaim', sejak: diubah };
    case 'PAID':
    case 'CLOSED':
      return { ...dasar, tahap: 4, giliran: null, perlu: null, status: 'Dibayar', sejak: diubah };
    case 'REJECTED':
      return { ...dasar, tahap: 1, giliran: null, perlu: null, batal: true, status: 'Ditolak', sejak: diubah };
    case 'UNDER_REVIEW':
      return (c.adjuster_notes ?? '').trim()
        ? { ...dasar, tahap: 1, giliran: pelapor, perlu: null, status: `Menunggu ${armada ? 'klien' : 'nasabah'}`, sejak: diubah }
        : { ...dasar, tahap: 1, giliran: 'sp', perlu: 'klaim', status: 'Putuskan klaim', baru: dijawab ? 'Jawaban baru' : null, sejak: dijawab ?? dibuat };
    default:
      return { ...dasar, tahap: 0, giliran: 'sp', perlu: 'klaim', status: 'Periksa klaim', sejak: dibuat };
  }
}

/* ── Penarikan saldo mitra ───────────────────────────────────────────────── */

/** Tingkat persetujuan tertinggi yang dipegang peran ini; null = bukan penyetuju. */
export function tingkatPenyetuju(peran: string | null | undefined): 1 | 2 | 3 | null {
  if (peran === 'MASTER_ADMIN' || peran === 'FINANCE_DIRECTOR') return 3;
  if (peran === 'FINANCE_MANAGER') return 2;
  if (peran === 'FINANCE' || peran === 'ADMIN') return 1;
  return null;
}
/** Tahap persetujuan yang sedang ditunggu, 1 sampai 3; null bila tidak menunggu persetujuan. */
export const tahapPenarikan = (w: Pick<Withdrawal, 'status'>): 1 | 2 | 3 | null => {
  const n = /^PENDING_L([123])$/.exec(w.status)?.[1];
  return n ? (Number(n) as 1 | 2 | 3) : null;
};
export function bolehSetujuiPenarikan(w: Pick<Withdrawal, 'status'>, peran: string | null | undefined): boolean {
  const tahap = tahapPenarikan(w);
  const tingkat = tingkatPenyetuju(peran);
  return tahap !== null && tingkat !== null && tingkat >= tahap;
}
/** Disetujui, tetapi jadwal cairnya (24 jam untuk nominal besar) belum lewat. */
export const terjadwal = (w: Pick<Withdrawal, 'status' | 'scheduled_disburse_at'>, now = Date.now()): boolean =>
  w.status === 'APPROVED' && waktu(w.scheduled_disburse_at) > now;

const jamCair = (iso: string | null) => (iso
  ? new Date(iso).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
  : '');

export function berkasPenarikan(w: PenarikanAdmin, now = Date.now()): Berkas<PenarikanAdmin> {
  const dasar = {
    id: idBerkas('penarikan', w.id), jenis: 'penarikan' as const, nomor: w.id.slice(0, 8).toUpperCase(),
    judul: `Penarikan ${w.agent_name ?? 'mitra'}`, ket: [w.bank_code, w.account_holder_name].filter(Boolean).join(' · '),
    ikon: 'withdraw' as const, nilai: angka(w.amount), unit: null,
    tahapan: ['Diajukan', 'Disetujui', 'Dikirim', 'Cair'],
    batal: false, baru: null, batasJam: BATAS_JAM,
    cari: low(w.agent_name, w.agent_email, w.account_holder_name, w.bank_code, 'penarikan tarik saldo cair'),
    sumber: w,
  };
  const tahap = tahapPenarikan(w);
  if (tahap) {
    const sejak = (tahap === 3 ? w.l2_approved_at : tahap === 2 ? w.l1_approved_at : null) ?? w.created_at;
    return { ...dasar, tahap: 0, giliran: 'sp', perlu: 'setujui-tarik', status: tahap === 1 ? 'Setujui penarikan' : `Setujui tahap ${tahap}`, sejak };
  }
  const disetujui = w.l3_approved_at ?? w.l2_approved_at ?? w.l1_approved_at ?? w.updated_at;
  switch (w.status) {
    case 'APPROVED':
      return terjadwal(w, now)
        ? { ...dasar, tahap: 1, giliran: 'bank', perlu: null, status: `Bisa cair ${jamCair(w.scheduled_disburse_at)}`, sejak: disetujui }
        : { ...dasar, tahap: 1, giliran: 'sp', perlu: 'cairkan', status: 'Kirim ke bank', sejak: disetujui };
    case 'PROCESSING':
      return w.failure_reason
        ? { ...dasar, tahap: 2, giliran: 'sp', perlu: null, status: 'Cek di Xendit', sejak: w.updated_at }
        : { ...dasar, tahap: 2, giliran: 'bank', perlu: null, status: 'Bank memproses', sejak: w.updated_at };
    case 'DISBURSED':
      return { ...dasar, tahap: 4, giliran: null, perlu: null, status: 'Sudah cair', sejak: w.disbursed_at ?? w.updated_at };
    default:
      return {
        ...dasar, tahap: 1, giliran: null, perlu: null, batal: true,
        status: w.status === 'FAILED' ? 'Gagal, saldo kembali' : w.status === 'CANCELLED' ? 'Dibatalkan' : 'Ditolak',
        sejak: w.rejected_at ?? w.updated_at,
      };
  }
}

/* ── Perubahan polis, tier, dan mitra baru ───────────────────────────────── */

export const JENIS_ENDORSEMEN: Record<SpEndorsement['type'], string> = {
  ADDRESS: 'Ganti alamat', PLATE: 'Ganti pelat', SUM_INSURED: 'Ubah nilai pertanggungan',
  ADDON: 'Tambah perluasan', DRIVER: 'Ganti pengemudi', OTHER: 'Perubahan lain',
};

export function berkasEndorsemen(e: EndorsemenAdmin): Berkas<EndorsemenAdmin> {
  const order = e.sp_policy_orders?.order_number ?? '';
  const klien = e.sp_policy_orders?.client_name ?? '';
  const dibuat = e.created_at ?? '';
  const dasar = {
    id: idBerkas('endorsemen', e.id), jenis: 'endorsemen' as const, nomor: order || e.id.slice(0, 8),
    judul: `${JENIS_ENDORSEMEN[e.type] ?? 'Perubahan polis'}${klien ? `, ${klien}` : ''}`,
    ket: [e.sp_users?.name, order].filter(Boolean).join(' · '),
    ikon: 'endorsements' as const, nilai: angka(e.fee), unit: null, tahapan: ['Diajukan', 'Diputuskan'],
    batal: false, baru: null, batasJam: BATAS_JAM,
    cari: low(order, klien, e.sp_users?.name, e.sp_users?.agent_code, e.description, e.old_value, e.new_value, JENIS_ENDORSEMEN[e.type], 'perubahan polis endorsemen'),
    sumber: e,
  };
  if (e.status === 'PENDING') return { ...dasar, tahap: 0, giliran: 'sp', perlu: 'endorsemen', status: 'Putuskan perubahan', sejak: dibuat };
  const selesai = e.reviewed_at ?? dibuat;
  return e.status === 'APPROVED'
    ? { ...dasar, tahap: 2, giliran: null, perlu: null, status: 'Disetujui', sejak: selesai }
    : { ...dasar, tahap: 1, giliran: null, perlu: null, batal: true, status: 'Ditolak', sejak: selesai };
}

const namaTier = (kode: string | null | undefined) => (kode ? kode.charAt(0) + kode.slice(1).toLowerCase() : '');

export function berkasTier(r: SpTierChangeRequest): Berkas<SpTierChangeRequest> {
  const nama = r.sp_users?.name ?? 'Mitra';
  const dasar = {
    id: idBerkas('tier', r.id), jenis: 'tier' as const, nomor: r.sp_users?.agent_code ?? r.id.slice(0, 8),
    judul: `${nama} ke ${namaTier(r.requested_tier_code)}`,
    ket: r.current_tier_code ? `Sekarang ${namaTier(r.current_tier_code)}` : 'Belum punya tier',
    ikon: 'rank' as const, nilai: null, unit: null, tahapan: ['Diajukan', 'Diputuskan'],
    batal: false, baru: null, batasJam: BATAS_JAM,
    cari: low(nama, r.sp_users?.email, r.sp_users?.agent_code, r.requested_tier_code, 'tier naik mitra'),
    sumber: r,
  };
  if (r.status === 'PENDING') return { ...dasar, tahap: 0, giliran: 'sp', perlu: 'tier', status: 'Putuskan tier', sejak: r.requested_at };
  return r.status === 'APPROVED'
    ? { ...dasar, tahap: 2, giliran: null, perlu: null, status: 'Disetujui', sejak: r.approved_at ?? r.updated_at }
    : { ...dasar, tahap: 1, giliran: null, perlu: null, batal: true, status: 'Ditolak', sejak: r.rejected_at ?? r.updated_at };
}

/**
 * Penolakan tidak punya kolom sendiri: server hanya menurunkan nilai kepercayaan
 * ke 50 (admin_verify_agent). Pendaftar baru selalu mulai dari 80.
 */
export const mitraDitolak = (m: Pick<MitraBaru, 'trust_score'>) => m.trust_score === 50;

/** Mitra yang mendaftar dan belum disetujui. Tanpa perjanjian, gilirannya masih di mitra. */
export function berkasMitra(m: MitraBaru): Berkas<MitraBaru> {
  const lengkap = !!m.agreement?.accepted_at;
  const isi: Berkas<MitraBaru> = {
    id: idBerkas('mitra', m.id), jenis: 'mitra', nomor: m.agent_code || m.id.slice(0, 8),
    judul: `Mitra baru, ${m.name || 'tanpa nama'}`, ket: [m.agent_code, m.phone].filter(Boolean).join(' · ') || (m.email ?? ''),
    ikon: 'profile', nilai: null, unit: null, tahapan: ['Mendaftar', 'Perjanjian', 'Disetujui'],
    tahap: lengkap ? 1 : 0, giliran: lengkap ? 'sp' : 'mitra', perlu: lengkap ? 'verifikasi' : null,
    status: lengkap ? 'Setujui mitra' : 'Menunggu perjanjian', batal: false, baru: null, batasJam: BATAS_JAM,
    sejak: m.agreement?.accepted_at ?? m.created_at,
    cari: low(m.name, m.email, m.phone, m.agent_code, m.ktp, 'mitra baru agen verifikasi'),
    sumber: m,
  };
  return mitraDitolak(m) ? { ...isi, giliran: null, perlu: null, batal: true, status: 'Ditolak' } : isi;
}

/* ── B2B ─────────────────────────────────────────────────────────────────── */

export function berkasBatchAdmin(b: SpB2BBatch): Berkas<SpB2BBatch> {
  const dasar = berkasBatch(b, 'sp');
  const isi = { ...dasar, judul: `${dasar.judul}, ${b.company_name}`, ket: b.batch_number, batasJam: BATAS_JAM };
  if (dasar.giliran === 'sp') return { ...isi, perlu: 'tugaskan', status: 'Pilih asuransi' };
  return isi;
}

/** Permintaan dokumen dari asuransi, dibentuk seperti notifikasi klien supaya aturannya satu. */
function kabarPermintaan(tugas: SpB2BSubmissionInsurerAssignment[]): SpNotification[] {
  return tugas.filter((a) => a.status === 'REQUEST_INFO' || a.status === 'DECLINED').map((a) => ({
    id: `tugas-${a.id}`, agent_id: '', type: 'B2B_UPDATE', title: '',
    body: `${a.insurer?.name ?? 'Asuransi'}: ${a.decision_notes ?? ''}`, read: true, created_at: a.updated_at,
    metadata: { submission_id: a.submission_id, assignment_id: a.id, decision: a.status === 'DECLINED' ? 'DECLINE' : 'REQUEST_INFO' },
  } as unknown as SpNotification));
}

export function berkasPengajuanAdmin(s: SpB2BSubmission, tugas: SpB2BSubmissionInsurerAssignment[], now = Date.now()): Berkas<PengajuanAdmin> {
  const quotes = tugas.filter((a) => a.quote).map((a) => ({
    ...a.quote!, submission_id: s.id, client_id: s.client_id, updated_at: a.updated_at,
  }));
  const dasar = berkasPengajuan(s, { quotes: quotes as never, dokumen: [], notifikasi: kabarPermintaan(tugas) }, 'sp', 'ID', now);
  const isi = {
    ...dasar, judul: `${dasar.judul}, ${s.company_name}`, ket: `Diajukan ${dasar.nomor}`, batasJam: BATAS_JAM,
    sumber: { ...dasar.sumber, tugas },
  };
  if (dasar.giliran !== 'sp') {
    return dasar.giliran === 'b2b' ? { ...isi, perlu: null, status: dasar.perlu === 'tawaran' ? 'Klien memilih penawaran' : 'Menunggu klien' } : { ...isi, perlu: null };
  }
  if (s.status === 'ACCEPTED' || quotes.some((q) => q.status === 'ACCEPTED')) return { ...isi, perlu: null, status: 'Siapkan penerbitan' };
  return { ...isi, perlu: 'teruskan', status: tugas.length ? 'Cari asuransi lain' : 'Teruskan ke asuransi' };
}

/* ── Semuanya ────────────────────────────────────────────────────────────── */

export interface SumberAdmin {
  orders?: OrderAdmin[] | null;
  klaim?: KlaimAdmin[] | null;
  penarikan?: PenarikanAdmin[] | null;
  endorsemen?: EndorsemenAdmin[] | null;
  tier?: SpTierChangeRequest[] | null;
  mitra?: MitraBaru[] | null;
  batches?: SpB2BBatch[] | null;
  pengajuan?: Array<{ s: SpB2BSubmission; tugas: SpB2BSubmissionInsurerAssignment[] }> | null;
}

/** Sumber yang belum dimuat atau gagal cukup dilewati: berkas lain tetap tampil. */
export function susunBerkasAdmin(d: SumberAdmin, now = Date.now()): BerkasAdmin[] {
  const semua: BerkasAdmin[] = [
    ...(d.orders ?? []).map(berkasOrderAdmin),
    ...(d.klaim ?? []).map(berkasKlaimAdmin),
    ...(d.penarikan ?? []).map((w) => berkasPenarikan(w, now)),
    ...(d.endorsemen ?? []).map(berkasEndorsemen),
    ...(d.tier ?? []).map(berkasTier),
    ...(d.mitra ?? []).map(berkasMitra),
    ...(d.batches ?? []).map(berkasBatchAdmin),
    ...(d.pengajuan ?? []).map(({ s, tugas }) => berkasPengajuanAdmin(s, tugas, now)),
  ];
  // Asuransi yang lewat 24 jam menjadi pekerjaan SurePath: menindaklanjutinya.
  return semua.map((b) => (b.giliran === 'ins' && telatBerkas(b, now) ? { ...b, perlu: 'kejar' as const, status: 'Hubungi asuransi' } : b)) as BerkasAdmin[];
}

/** Uang yang menunggu dikirim SurePath: penarikan yang harus diputuskan atau dikirim, dan klaim yang disetujui. */
export const perluDibayar = (b: Pick<Berkas, 'perlu'>): boolean => b.perlu === 'setujui-tarik' || b.perlu === 'cairkan' || b.perlu === 'bayar-klaim';

export const menungguAdmin = (list: Berkas[], now = Date.now()) => list.filter((b) => kelompokBerkas(b, 'sp', now) === 'anda');

/* ── Operator ────────────────────────────────────────────────────────────── */

export const PERAN_OPERATOR = 'OPERATOR';

/**
 * Berkas yang sama dari sisi Operator. Operator meninjau order, memeriksa klaim,
 * dan memeriksa mitra. Menerbitkan polis, memutus klaim, dan membayarnya milik
 * Admin, jadi gilirannya bukan "Anda" lagi. Batasnya dijaga server:
 * supabase/functions/_shared/operatorScope.ts.
 */
export function untukOperator(list: BerkasAdmin[]): BerkasAdmin[] {
  return list.map((b) => {
    const keAdmin = (status: string) => ({ ...b, giliran: 'admin' as const, perlu: null, status, batasJam: undefined }) as BerkasAdmin;
    if (b.perlu === 'terbitkan') return keAdmin('Menunggu polis terbit');
    if (b.perlu === 'bayar-klaim') return keAdmin('Menunggu pembayaran');
    if (b.perlu === 'klaim' && (b.sumber as KlaimAdmin).status === 'UNDER_REVIEW') return keAdmin('Menunggu keputusan Admin');
    return b;
  });
}
