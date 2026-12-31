// adminBerkas.ts — memuat dan memutus berkas Admin SurePath (v2.94.0).
//
// Aturan gilirannya ada di berkasAdmin.ts (murni, tanpa jaringan). File ini
// hanya bicara dengan server: memuat tiap sumber sesuai izin menu, dan
// menjalankan keputusan. Bedanya dengan fungsi lama: kegagalan selalu dilempar
// dengan kalimat yang bisa ditampilkan, tidak pernah menjadi daftar kosong atau
// `false` tanpa sebab. Yang memutus boleh tidaknya tetap server.
import { callGateway, supabase } from './db';
import type { AdminStats, SpClaim, SpCommission, SpInsurer, SpPayment, SpPolicyOrder, SpTierChangeRequest } from './dbTypes';
import type { DokumenBerkas } from './berkas';
import type { LogPendaftaran } from './logPendaftaran';
import type { HalamanJejak, SaringJejak, SasaranJejak } from './jejak';
import type { SpB2BBatch, SpB2BSubmissionInsurerAssignment } from './b2bBulk';
import { addCommission } from './commissions';
import { addNotification } from './notifications';
import { awardCoins, triggerDisbursement } from './wallet';
import { uploadPolicyDocument } from './storage';
import { submitPolicyToInsurer } from './insurerApiService';
import { getAllB2BSubmissions } from './website';
import {
  JENIS_ENDORSEMEN, terjadwal,
  type EndorsemenAdmin, type KlaimAdmin, type MitraBaru, type MitraDaftar, type OrderAdmin, type PenarikanAdmin, type SumberAdmin,
} from './berkasAdmin';

/* ── Kalimat galat ───────────────────────────────────────────────────────── */

/** Jawaban server yang masih berbahasa Inggris, dalam kalimat yang bisa ditindaklanjuti. */
const TERJEMAH: Array<[RegExp, string]> = [
  [/requires a different approver/i, 'Anda sudah menyetujui tahap sebelumnya. Tahap ini harus disetujui orang lain.'],
  [/requires a finance admin/i, 'Hanya tim keuangan yang bisa menyetujui penarikan.'],
  [/state changed|not awaiting approval|already processed|sudah diproses/i, 'Berkas ini baru saja berubah. Muat ulang, lalu periksa lagi.'],
  [/cannot reject a withdrawal/i, 'Penarikan yang sudah disetujui tidak bisa ditolak lagi dari sini.'],
  [/already completed its response/i, 'Asuransi ini sudah menjawab pengajuan ini. Pilih asuransi lain.'],
  [/already terminal/i, 'Pengajuan ini sudah selesai, jadi tidak bisa diteruskan lagi.'],
  [/insurer not found/i, 'Asuransi ini tidak aktif. Pilih yang lain.'],
  [/not found/i, 'Berkas ini tidak ditemukan lagi. Muat ulang daftarnya.'],
  [/forbidden|not permitted|core admin only|admin only/i, 'Peran Anda belum boleh melakukan ini.'],
  [/not authenticated|unauthorized|invalid token|jwt/i, 'Sesi Anda sudah berakhir. Masuk lagi, lalu ulangi.'],
];
export function kalimatGalat(e: unknown, umum: string): string {
  const m = (typeof e === 'string' ? e : e instanceof Error ? e.message : '').trim();
  if (!m) return umum;
  const ada = TERJEMAH.find(([pola]) => pola.test(m));
  if (ada) return ada[1];
  return /[_{}]|\b(error|failed|invalid|null|undefined|required|fetch|function|status code)\b/i.test(m) ? umum : m;
}

async function minta<T>(aksi: string, params: Record<string, unknown>, umum: string): Promise<T> {
  const { data, error } = await callGateway(aksi, params);
  if (error) {
    console.error(`${aksi}:`, error);
    throw new Error(kalimatGalat(error, umum));
  }
  return data as T;
}

/* ── Memuat ──────────────────────────────────────────────────────────────── */

export type KunciSumber = 'order' | 'klaim' | 'penarikan' | 'endorsemen' | 'tier' | 'mitra' | 'b2b';
/** Menu yang memberi izin melihat sebuah sumber; satu saja cukup. */
export const IZIN_SUMBER: Record<KunciSumber, string[]> = {
  order: ['policy_orders', 'approvals'], klaim: ['claims_admin'], penarikan: ['withdrawals'], endorsemen: ['endorsements'],
  tier: ['tier_promo'], mitra: ['agents'], b2b: ['b2b'],
};
export const NAMA_SUMBER: Record<KunciSumber, string> = {
  order: 'order polis', klaim: 'klaim', penarikan: 'penarikan', endorsemen: 'perubahan polis', tier: 'tier mitra', mitra: 'mitra baru', b2b: 'B2B',
};
export const sumberUntuk = (izin: ReadonlySet<string>): KunciSumber[] =>
  (Object.keys(IZIN_SUMBER) as KunciSumber[]).filter((k) => IZIN_SUMBER[k].some((m) => izin.has(m)));

// Di bawah ambang pembacaan massal server (bulkReadWatch.ts), supaya membuka
// Beranda tidak terbaca sebagai penyedotan data.
const HALAMAN_ORDER = 250;
/** Batas aman satu kali muat; order yang lebih lama tetap ada di server. */
export const BATAS_ORDER = 2000;
async function muatOrder(): Promise<OrderAdmin[]> {
  const semua: OrderAdmin[] = [];
  for (let mulai = 0; mulai < BATAS_ORDER; mulai += HALAMAN_ORDER) {
    const hal = (await minta<OrderAdmin[] | null>('admin_list_orders', { limit: HALAMAN_ORDER, offset: mulai }, 'Order belum bisa dimuat.')) ?? [];
    semua.push(...hal);
    if (hal.length < HALAMAN_ORDER) break;
  }
  return semua;
}

async function muatPenarikan(): Promise<PenarikanAdmin[]> {
  const baris = await minta<any[] | null>('admin_list_withdrawals', { limit: 500 }, 'Penarikan belum bisa dimuat.');
  return (baris ?? []).map((w) => ({ ...w, agent_name: w.sp_users?.name, agent_email: w.sp_users?.email, agent_phone: w.sp_users?.phone }));
}

async function muatEndorsemen(): Promise<EndorsemenAdmin[]> {
  const { data, error } = await supabase
    .from('sp_endorsements')
    .select('*, sp_policy_orders!order_id(order_number, client_name), sp_users!agent_id(name, agent_code)')
    .order('created_at', { ascending: false })
    .limit(500);
  if (error) { console.error('muatEndorsemen:', error); throw new Error('Perubahan polis belum bisa dimuat.'); }
  return (data ?? []) as EndorsemenAdmin[];
}

/** Berapa pengajuan terbaru yang penugasannya ikut diperiksa, enam sekaligus. */
const BATAS_PENGAJUAN = 60;
async function muatB2B(): Promise<Pick<SumberAdmin, 'batches' | 'pengajuan'>> {
  const [batches, pengajuan] = await Promise.all([
    minta<SpB2BBatch[] | null>('admin_b2b_bulk_list_batches', {}, 'Order B2B belum bisa dimuat.'),
    getAllB2BSubmissions(),
  ]);
  const tugas = new Map<string, SpB2BSubmissionInsurerAssignment[]>();
  const perlu = pengajuan.filter((s) => s.status !== 'REJECTED').slice(0, BATAS_PENGAJUAN);
  for (let i = 0; i < perlu.length; i += 6) {
    const isi = await Promise.all(perlu.slice(i, i + 6).map((s) =>
      minta<SpB2BSubmissionInsurerAssignment[] | null>('admin_b2b_list_submission_insurers', { submission_id: s.id }, 'Penugasan asuransi belum bisa dimuat.')));
    perlu.slice(i, i + 6).forEach((s, n) => tugas.set(s.id, isi[n] ?? []));
  }
  return { batches: batches ?? [], pengajuan: pengajuan.map((s) => ({ s, tugas: tugas.get(s.id) ?? [] })) };
}

export async function muatSumber(kunci: KunciSumber): Promise<Partial<SumberAdmin>> {
  switch (kunci) {
    case 'order': return { orders: await muatOrder() };
    case 'klaim': return { klaim: (await minta<KlaimAdmin[] | null>('admin_list_claims', { limit: 500 }, 'Klaim belum bisa dimuat.')) ?? [] };
    case 'penarikan': return { penarikan: await muatPenarikan() };
    case 'endorsemen': return { endorsemen: await muatEndorsemen() };
    case 'tier': return { tier: (await minta<SpTierChangeRequest[] | null>('admin_list_tier_requests', { limit: 200 }, 'Permintaan tier belum bisa dimuat.')) ?? [] };
    case 'mitra': return { mitra: (await minta<MitraBaru[] | null>('admin_list_pending_agents', { limit: 200 }, 'Mitra baru belum bisa dimuat.')) ?? [] };
    case 'b2b': return muatB2B();
  }
}

/* ── Tambahan untuk Angka bisnis ─────────────────────────────────────────── */

/** Ringkasan yang hanya bisa dihitung server: komisi, dan premi bagi peran tanpa akses order. */
export type StatistikAdmin = Pick<AdminStats, 'totalPremiumIssued' | 'totalPremiumPaid' | 'pendingCommissions' | 'activeAgents' | 'topAgents'>;
/** Melempar bila gagal. getAdminStats() lama mengembalikan nol, sehingga gangguan terbaca sebagai "tidak ada premi". */
export const mintaStatistik = () => minta<StatistikAdmin>('admin_stats', {}, 'Ringkasan belum bisa dimuat.');

export interface KeamananServer {
  /** Orang yang aktif dalam lima menit terakhir. */
  aktif: number;
  terakhir: string | null;
  sesi: Array<{ last_seen: string | null }>;
}
export async function mintaKeamanan(): Promise<KeamananServer> {
  const d = await minta<{ activeSessionsCount?: number; lastLoginAt?: string | null; sessionsByHour?: Array<{ last_seen: string | null }> } | null>('admin_security_stats', {}, 'Data keamanan belum bisa dimuat.');
  return { aktif: Number(d?.activeSessionsCount) || 0, terakhir: d?.lastLoginAt ?? null, sesi: d?.sessionsByHour ?? [] };
}

/**
 * Log pendaftaran Apps Mitra. Dibaca langsung dari fungsi database, yang
 * memeriksa sendiri bahwa pemanggilnya admin.
 */
export async function mintaLogPendaftaran(hari: number): Promise<LogPendaftaran> {
  const { data, error } = await supabase.rpc('admin_signup_log', { p_days: hari });
  if (error) {
    console.error('admin_signup_log:', error.message);
    throw new Error(kalimatGalat(error.message, 'Log pendaftaran belum bisa dimuat.'));
  }
  const isi = data as Partial<LogPendaftaran> | null;
  return { events: isi?.events ?? [], people: isi?.people ?? {}, full: isi?.full !== false };
}

/** Satu halaman jejak aktivitas. Server yang menyaring sesuai peran pemanggilnya. */
export async function mintaJejak(p: { q?: string; sasaran?: SasaranJejak | null; jenis?: SaringJejak; sebelum?: number }): Promise<HalamanJejak> {
  const d = await minta<Partial<HalamanJejak> | null>('admin_trail', {
    ...(p.q ? { q: p.q } : {}), ...(p.sasaran ? { focus_type: p.sasaran.type, focus_id: p.sasaran.id } : {}),
    ...(p.jenis && p.jenis !== 'SEMUA' ? { kind: p.jenis } : {}), ...(p.sebelum ? { before: p.sebelum } : {}),
  }, 'Jejak aktivitas belum bisa dimuat.');
  return { rows: d?.rows ?? [], more: d?.more === true, focus: d?.focus ?? null, choices: d?.choices ?? [], summary: d?.summary ?? null };
}

export interface TimMarketing { id: string; name: string; jumlah_agen: number; agen_produktif: number }
export const mintaTimMarketing = async (): Promise<TimMarketing[]> =>
  ((await minta<any[] | null>('admin_marketing_overview', {}, 'Tim marketing belum bisa dimuat.')) ?? [])
    .map((m) => ({ id: m.id, name: m.name ?? 'Tanpa nama', jumlah_agen: Number(m.jumlah_agen) || 0, agen_produktif: Number(m.agen_produktif) || 0 }));

/* ── Order polis ─────────────────────────────────────────────────────────── */

export async function putuskanOrder(id: string, status: Extract<SpPolicyOrder['status'], 'UNDER_REVIEW' | 'APPROVED' | 'REJECTED'>, catatan?: string): Promise<void> {
  await minta('admin_update_order', { order_id: id, status, ...(catatan ? { reviewer_notes: catatan } : {}) }, 'Keputusan belum tersimpan. Periksa koneksi Anda, lalu coba lagi.');
}

type SimpanTerbit = (id: string, status: 'ISSUED', isi: { policy_number: string; policy_document_url: string }) => Promise<boolean>;
export interface HasilTerbit {
  nomor: string;
  url: string;
  /** Hasil kiriman ke sistem penanggung. */
  kirim: { ok: boolean; pesan: string };
  /** Hal yang perlu dicek manual walaupun polisnya sudah terbit. */
  periksa: string[];
}

export const nomorPolisOtomatis = (o: Pick<SpPolicyOrder, 'product_code'>, kini = Date.now()) =>
  `SP-${(o.product_code ?? 'MRKB').replace(/_/g, '-')}-${kini.toString(36).toUpperCase()}`;

const jenisKomisi = (o: SpPolicyOrder): SpCommission['product_type'] =>
  (o.coverage_type === 'TRAVEL' || o.coverage_type === 'PA' || o.coverage_type === 'MPAR' || o.coverage_type === 'LIFE'
    ? o.coverage_type : (o.vehicle_type ?? 'CAR')) as SpCommission['product_type'];

/**
 * Menerbitkan polis: unggah PDF, ubah status, catat komisi dan koin, kabari
 * mitra, lalu kirim ke penanggung. Satu-satunya tempat urutan ini ditulis;
 * dipakai panel berkas dan layar Pesanan Polis lama.
 *
 * Bila server menolak statusnya, fungsi berhenti di situ: tidak ada komisi,
 * koin, kabar, atau kiriman ke penanggung. Komisi dan koin memakai angka yang
 * dikunci server saat order dibuat, tidak dihitung ulang di sini.
 */
export async function terbitkanOrder(o: SpPolicyOrder, file: File, opsi: { nomorPolis?: string; simpan?: SimpanTerbit } = {}): Promise<HasilTerbit> {
  const url = await uploadPolicyDocument(file, o.order_number ?? o.id);
  if (!url) throw new Error('PDF polis belum terunggah. Coba lagi.');
  const nomor = opsi.nomorPolis?.trim() || o.policy_number || nomorPolisOtomatis(o);
  const isi = { policy_number: nomor, policy_document_url: url };
  if (opsi.simpan) {
    if (!(await opsi.simpan(o.id, 'ISSUED', isi))) throw new Error('Polis belum terbit karena server menolaknya. Periksa order ini, lalu coba lagi.');
  } else {
    await minta('admin_update_order', { order_id: o.id, status: 'ISSUED', ...isi }, 'Polis belum terbit. Periksa koneksi Anda, lalu coba lagi.');
  }

  const periksa: string[] = [];
  const komisi = Math.max(0, Math.round(Number(o.commission_amount ?? 0)));
  const koin = Math.max(0, Math.floor(Number(o.coin_reward ?? 0)));
  if (komisi > 0) {
    const catat = await addCommission({
      agent_id: o.agent_id, client_name: o.client_name, product_type: jenisKomisi(o), premium_amount: o.total_premium,
      commission_amount: komisi, discount_rate: Number(o.discount_rate ?? 0), coin_reward: koin,
      order_id: o.id, order_number: o.order_number, status: 'PENDING',
    });
    if (!catat) periksa.push('Komisi mitra belum tercatat. Catat lewat menu Tambah komisi manual.');
  }
  if (koin > 0) await awardCoins(o.agent_id, koin, o.id, `Koin dari order ${o.order_number} – ${o.client_name}`);
  await addNotification({
    agent_id: o.agent_id, type: 'SYSTEM', title: `Polis ${nomor} Telah Diterbitkan!`,
    body: `Order ${o.order_number} untuk ${o.client_name} telah disetujui dan polis dapat diunduh.`,
    metadata: { link: `policy:order:${o.id}`, order_id: o.id, policy_document_url: url },
  });
  if (komisi > 0 || koin > 0) {
    await addNotification({
      agent_id: o.agent_id, type: 'COMMISSION_EARNED', title: 'Komisi & Koin Diperoleh!',
      body: `Komisi Rp ${komisi.toLocaleString('id-ID')} + ${koin} koin (Rp ${(koin * 1000).toLocaleString('id-ID')}) dari order ${o.order_number}.`,
      metadata: { link: 'wallet' },
    });
  }
  const kirim = await submitPolicyToInsurer(o.id);
  return {
    nomor, url, periksa,
    kirim: kirim.success
      ? { ok: true, pesan: kirim.method === 'API' ? 'Polis berhasil dikirim ke sistem penanggung.' : 'Dokumen perlu dikirim manual ke penanggung. Notifikasi admin telah dibuat.' }
      : { ok: false, pesan: kalimatGalat(kirim.message, 'Gagal mengirim ke penanggung.') },
  };
}

/* ── Klaim, penarikan, perubahan polis, tier, mitra ──────────────────────── */

export async function putuskanKlaim(id: string, status: Extract<SpClaim['status'], 'UNDER_REVIEW' | 'APPROVED' | 'REJECTED' | 'PAID'>, catatan?: string): Promise<void> {
  await minta('admin_update_claim', { claim_id: id, status, ...(catatan ? { adjuster_notes: catatan } : {}) }, 'Keputusan klaim belum tersimpan. Coba lagi.');
}

export type HasilSetuju = { langkah: 'tahap'; berikut: number } | { langkah: 'dikirim' } | { langkah: 'terjadwal' } | { langkah: 'gagal-kirim' };
/**
 * Menyetujui satu tahap. Tahap berikutnya dibaca dari jawaban server, tidak
 * pernah ditebak: uang baru dikirim bila server menyatakan APPROVED dan
 * jadwalnya sudah lewat.
 */
export async function setujuiPenarikan(w: PenarikanAdmin, tahap: number): Promise<HasilSetuju> {
  const jawab = await minta<{ status?: string; scheduled_disburse_at?: string | null } | null>(
    'admin_approve_withdrawal', { withdrawal_id: w.id, level: tahap }, 'Penarikan belum disetujui. Coba lagi.');
  const status = String(jawab?.status ?? '');
  const lanjut = /^PENDING_L([23])$/.exec(status);
  if (lanjut) return { langkah: 'tahap', berikut: Number(lanjut[1]) };
  if (status !== 'APPROVED') throw new Error('Persetujuan tercatat, tetapi statusnya belum jelas. Muat ulang untuk melihat hasilnya.');
  if (terjadwal({ status: 'APPROVED', scheduled_disburse_at: jawab?.scheduled_disburse_at ?? w.scheduled_disburse_at })) return { langkah: 'terjadwal' };
  const kirim = await triggerDisbursement(w.id);
  if (!kirim.success) { console.error('setujuiPenarikan kirim:', kirim.error); return { langkah: 'gagal-kirim' }; }
  return { langkah: 'dikirim' };
}
export async function cairkanPenarikan(id: string): Promise<void> {
  const r = await triggerDisbursement(id);
  if (!r.success) { console.error('cairkanPenarikan:', r.error); throw new Error('Uang belum terkirim ke bank. Muat ulang untuk melihat status terakhirnya sebelum mencoba lagi.'); }
}
export async function tolakPenarikan(id: string, alasan: string): Promise<void> {
  await minta('admin_reject_withdrawal', { withdrawal_id: id, reason: alasan }, 'Penarikan belum ditolak. Coba lagi.');
}

export async function putuskanEndorsemen(e: EndorsemenAdmin, status: 'APPROVED' | 'REJECTED', catatan: string): Promise<void> {
  const { data, error } = await supabase
    .from('sp_endorsements')
    .update({ status, reviewer_notes: catatan || null, reviewed_at: new Date().toISOString() })
    .eq('id', e.id).eq('status', 'PENDING')
    .select('id').maybeSingle();
  if (error) { console.error('putuskanEndorsemen:', error); throw new Error('Keputusan belum tersimpan. Coba lagi.'); }
  if (!data) throw new Error('Permintaan ini sudah diputuskan orang lain, atau peran Anda belum boleh memutusnya. Muat ulang daftarnya.');
  const nomor = e.sp_policy_orders?.order_number ?? '';
  if (e.agent_id) {
    await addNotification({
      agent_id: e.agent_id, type: 'SYSTEM',
      title: status === 'APPROVED' ? 'Perubahan polis disetujui' : 'Perubahan polis ditolak',
      body: [`${JENIS_ENDORSEMEN[e.type] ?? 'Perubahan'}${nomor ? ` untuk order ${nomor}` : ''} ${status === 'APPROVED' ? 'sudah disetujui' : 'belum bisa disetujui'}.`, catatan ? `Catatan: ${catatan}` : ''].filter(Boolean).join(' '),
      metadata: e.order_id ? { link: `policy:order:${e.order_id}`, order_id: e.order_id, endorsement_id: e.id } : { endorsement_id: e.id },
    });
  }
}

export async function putuskanTier(id: string, setuju: boolean, alasan?: string): Promise<void> {
  if (setuju) await minta('admin_approve_tier_request', { request_id: id }, 'Tier belum disetujui. Coba lagi.');
  else await minta('admin_reject_tier_request', { request_id: id, reason: alasan ?? '' }, 'Permintaan tier belum ditolak. Coba lagi.');
}
export async function putuskanMitra(id: string, setuju: boolean): Promise<void> {
  await minta('admin_verify_agent', { agent_id: id, approve: setuju }, setuju ? 'Mitra belum disetujui. Coba lagi.' : 'Mitra belum ditolak. Coba lagi.');
}

/** Semua mitra, untuk diperiksa Operator. Tarif komisi dan saldonya tidak dikirim server ke peran itu. */
export async function daftarMitra(): Promise<MitraDaftar[]> {
  return (await minta<MitraDaftar[] | null>('admin_list_agents', { limit: 500 }, 'Daftar mitra belum bisa dimuat.')) ?? [];
}
/** Mengirim atau mengirim ulang tautan tinjau ke email dan WhatsApp asuransi order ini. */
export async function kirimKeAsuransi(orderId: string): Promise<void> {
  await minta('admin_send_insurer_review_link', { order_id: orderId }, 'Order belum terkirim ke asuransi. Coba lagi.');
}

/* ── B2B ─────────────────────────────────────────────────────────────────── */

export async function daftarAsuransi(): Promise<SpInsurer[]> {
  return ((await minta<SpInsurer[] | null>('list_active_insurers', {}, 'Daftar asuransi belum bisa dimuat.')) ?? []).filter((i) => i.is_active !== false);
}

/** Kontak asuransi untuk ditindaklanjuti; null bila peran ini tidak boleh melihatnya. */
export interface KontakAsuransi { nama: string; pic: string | null; telepon: string | null; email: string | null }
export async function kontakAsuransi(cari: { id?: string | null; nama?: string | null }): Promise<KontakAsuransi | null> {
  if (!cari.id && !cari.nama) return null;
  const dasar = supabase.from('sp_insurers').select('id, name, pic_name, pic_phone, pic_email, contact_whatsapp');
  const { data, error } = await (cari.id ? dasar.eq('id', cari.id) : dasar.eq('name', cari.nama!)).limit(1).maybeSingle();
  if (error || !data) { if (error) console.error('kontakAsuransi:', error); return null; }
  const i = data as { name: string; pic_name?: string | null; pic_phone?: string | null; pic_email?: string | null; contact_whatsapp?: string | null };
  return { nama: i.name, pic: i.pic_name ?? null, telepon: i.contact_whatsapp || i.pic_phone || null, email: i.pic_email ?? null };
}

/** Peringatan underwriting tidak membatalkan penugasan; admin perlu membacanya. */
export async function tugaskanBatch(batchId: string, asuransiId: string): Promise<{ nama: string; peringatan: string | null }> {
  const r = await minta<(SpB2BBatch & { uw_declined_message?: unknown }) | null>(
    'admin_b2b_bulk_assign_insurer', { batch_id: batchId, insurer_id: asuransiId }, 'Asuransi belum ditugaskan. Coba lagi.');
  const p = r?.uw_declined_message;
  return { nama: r?.insurer_name ?? 'Asuransi', peringatan: typeof p === 'string' && p.trim() ? p.trim() : null };
}

/** `yakin` harus datang dari centang admin sendiri; server menolak bila tidak ada. */
export async function teruskanPengajuan(pengajuanId: string, asuransiId: string, yakin: boolean): Promise<{ nama: string }> {
  const r = await minta<SpB2BSubmissionInsurerAssignment | null>(
    'admin_b2b_assign_submission_insurer', { submission_id: pengajuanId, insurer_id: asuransiId, authorization_confirmed: yakin }, 'Pengajuan belum diteruskan. Coba lagi.');
  return { nama: r?.insurer?.name ?? 'Asuransi' };
}

/* ── Isi berkas yang baru dimuat saat dibuka ─────────────────────────────── */

export async function pembayaranOrder(orderId: string): Promise<SpPayment | null> {
  const baris = await minta<SpPayment[] | null>('get_my_payments', { order_ids: [orderId] }, 'Pembayaran belum bisa dimuat.');
  return baris?.[0] ?? null;
}

export interface ProfilMitra { name: string | null; agent_code: string | null; phone: string | null }
/** Nama mitra pengirim order; null bila pengirimnya nasabah atau tidak boleh dibaca. */
export async function profilMitra(id: string | null | undefined): Promise<ProfilMitra | null> {
  if (!id) return null;
  const { data, error } = await supabase.from('sp_users').select('name, agent_code, phone').eq('id', id).maybeSingle();
  if (error) { console.error('profilMitra:', error); return null; }
  return (data as ProfilMitra | null) ?? null;
}

/** Dokumen yang dikirim klien korporat untuk satu pengajuan, terbaru dulu. */
export async function dokumenPengajuan(pengajuanId: string): Promise<DokumenBerkas[]> {
  const { data, error } = await supabase
    .from('sp_b2b_documents')
    .select('id, submission_id, doc_type, file_name, file_path, file_size, mime_type, uploaded_at')
    .eq('submission_id', pengajuanId).order('uploaded_at', { ascending: false }).limit(200);
  if (error) { console.error('dokumenPengajuan:', error); throw new Error('Dokumen belum bisa dimuat.'); }
  return (data ?? []) as DokumenBerkas[];
}
/** Bucket klien korporat tertutup: tautannya dibuat per buka dan berlaku lima menit. */
export async function tautanB2B(path: string | null | undefined): Promise<string | null> {
  if (!path || path.includes('..')) return null;
  const { data, error } = await supabase.storage.from('b2b-documents').createSignedUrl(path, 300);
  if (error) { console.error('tautanB2B:', error); return null; }
  return data.signedUrl;
}
