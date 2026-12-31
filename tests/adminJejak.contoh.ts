// Data contoh untuk layar Jejak aktivitas. Semua nama, nomor, dan alamat rekaan.
import type { HalamanJejak, KejadianJejak, SasaranJejak } from '../services/jejak';

export const KINI = Date.parse('2026-12-31T14:20:00+07:00');
const O = { order_id: '00000000-0000-4000-8000-0000000000a1', order_number: 'ORD-7C41A9E2' };
const RINA = { id: 'u-rina', role: 'AGENT', name: 'Rina Contoh' };
const DIMAS = { id: 'u-dimas', role: 'ADMIN', name: 'Dimas Contoh' };
const ASURANSI = { id: 'u-asu', role: 'INSURANCE_ADMIN', name: 'Admin Asuransi Contoh' };
const FIN = { id: 'u-fin', role: 'FINANCE', name: 'Sari Contoh' };
const SISTEM = { id: null, role: null, name: null };
let id = 18240;
const k = (at: string, x: Partial<KejadianJejak> & Pick<KejadianJejak, 'kind' | 'event'>): KejadianJejak => ({
  id: id--, at: `${at}+07:00`, actor: SISTEM, order_id: null, order_number: null, batch_id: null, agent_id: null, insurer_id: null, email: null,
  before: null, after: null, detail: null, source: 'gateway', sealed: true, ...x,
});

/** Satu order dari diajukan sampai komisi, terbaru dulu. */
export const ORDER: KejadianJejak[] = [
  k('2026-12-31T14:12:08', { ...O, kind: 'EMAIL', event: 'email_delivered', email: 'rina@contoh.id', source: 'resend', after: { resend_id: 'r-1', design: 'polis', subject: 'Polis terbit: ORD-7C41A9E2, Budi Contoh' }, sealed: false }),
  k('2026-12-31T14:12:03', { ...O, kind: 'EMAIL', event: 'email_requested', email: 'rina@contoh.id', after: { resend_id: 'r-1', design: 'polis', subject: 'Polis terbit: ORD-7C41A9E2, Budi Contoh' }, sealed: false }),
  k('2026-12-31T14:12:02', { ...O, kind: 'UANG', event: 'commission_created', after: { amount: 412500, status: 'PENDING' }, sealed: false }),
  k('2026-12-31T14:12:02', { ...O, kind: 'UANG', event: 'policy_issued', actor: ASURANSI, source: 'app:insurer', after: { policy_number: 'POL-CONTOH-7731', premium: 2750000 }, sealed: false }),
  k('2026-12-31T14:11:40', { ...O, kind: 'PENGAJUAN', event: 'document_added', actor: ASURANSI, source: 'app:insurer', after: { type: 'POLICY' } }),
  k('2026-12-31T11:05:19', { ...O, kind: 'UANG', event: 'premium_received', after: { amount: 2750000, method: 'virtual account' } }),
  k('2026-12-31T10:41:55', { ...O, kind: 'PENGAJUAN', event: 'order_status', actor: ASURANSI, source: 'app:insurer', before: { status: 'UNDER_REVIEW' }, after: { status: 'APPROVED' } }),
  k('2026-12-31T10:02:31', { ...O, kind: 'BACA', event: 'data_viewed', actor: ASURANSI, source: 'app:insurer', after: { what: 'data dan foto pengajuan' } }),
  k('2026-12-31T09:20:14', { ...O, kind: 'PENGAJUAN', event: 'order_status', actor: RINA, source: 'app:agent', before: { status: 'REJECTED' }, after: { status: 'PENDING' }, detail: 'Yang diperbaiki: foto sisi kanan, nomor rangka.' }),
  k('2026-12-30T19:44:52', { ...O, kind: 'EMAIL', event: 'email_delivered', email: 'rina@contoh.id', source: 'resend', after: { resend_id: 'r-2', design: 'perbaikan', subject: 'Perlu diperbaiki: ORD-7C41A9E2, Budi Contoh' } }),
  k('2026-12-30T19:44:40', { ...O, kind: 'PENGAJUAN', event: 'order_status', actor: ASURANSI, source: 'app:insurer', before: { status: 'UNDER_REVIEW' }, after: { status: 'REJECTED' }, detail: 'Foto sisi kanan buram dan nomor rangka tidak terbaca.' }),
  k('2026-12-30T16:31:07', { ...O, kind: 'PENGAJUAN', event: 'order_sent_to_insurer', actor: DIMAS, source: 'app:admin', after: { insurer: 'Asuransi Contoh' } }),
  k('2026-12-30T16:12:44', { ...O, kind: 'EMAIL', event: 'email_bounced', email: 'pengajuan@asuransi-contoh.id', source: 'resend', after: { resend_id: 'r-3', design: 'pengajuan', subject: 'Pengajuan baru: ORD-7C41A9E2, Budi Contoh' }, detail: 'Kotak surat penerima penuh.' }),
  k('2026-12-30T16:12:30', { ...O, kind: 'PENGAJUAN', event: 'document_added', actor: RINA, source: 'app:agent', after: { type: 'STNK' } }),
  k('2026-12-30T16:12:29', { ...O, kind: 'PENGAJUAN', event: 'order_created', actor: RINA, source: 'app:agent', after: { status: 'PENDING', premium: 2750000, insurer: 'Asuransi Contoh' } }),
];
id = 18244;
const LAIN: KejadianJejak[] = [
  k('2026-12-31T14:18:20', { kind: 'PENGATURAN', event: 'setting_changed', actor: DIMAS, source: 'app:admin', before: { object: 'sp_insurer_products', commission_rate: '12,5%' }, after: { object: 'sp_insurer_products', object_name: 'Mobil All Risk', commission_rate: '15%' }, sealed: false }),
  k('2026-12-31T14:16:02', { kind: 'AKSES', event: 'login_failed', email: 'admin@asuransi-contoh.id', source: 'auth', after: { reason_code: 'Kode masuk salah' }, sealed: false }),
  k('2026-12-31T14:15:11', { kind: 'EKSPOR', event: 'data_exported', actor: FIN, source: 'app:admin', after: { what: 'laporan komisi', rows: 213 }, sealed: false }),
];
const LAMA: KejadianJejak[] = [
  k('2026-12-30T18:06:00', { kind: 'UANG', event: 'withdrawal_status', actor: FIN, source: 'app:admin', before: { status: 'PENDING_L2' }, after: { status: 'APPROVED', amount: 1200000 } }),
  k('2026-12-30T15:20:41', { kind: 'AKSES', event: 'role_changed', source: 'db:postgres', before: { role: 'AGENT' }, after: { role: 'FINANCE' } }),
];
const urut = (r: KejadianJejak[]) => [...r].sort((a, b) => Date.parse(b.at) - Date.parse(a.at));

export const SASARAN_ORDER: SasaranJejak = { type: 'order', id: O.order_id, title: O.order_number, note: 'Budi Contoh, Asuransi Contoh, mitra Rina Contoh' };
const SEGEL = { intact: true, sealed_to: 18238, sealed_at: '2026-12-31T14:00:00+07:00', checked_at: '2026-12-31T14:00:02+07:00' };
export const SEMUA: HalamanJejak = {
  rows: urut([...LAIN, ...ORDER, ...LAMA]), more: true, focus: null, choices: [], summary: { today: 38, email_failed: 1, denied: 2, seal: SEGEL },
};
export const SATU_ORDER: HalamanJejak = { rows: ORDER, more: false, focus: SASARAN_ORDER, choices: [], summary: null };
export const PILIHAN: HalamanJejak = {
  rows: [], more: false, focus: null, summary: null,
  choices: [
    { type: 'mitra', id: 'u-rina', title: 'Rina Contoh', note: 'Kode SP00041, 6 order' },
    { type: 'email', id: 'rina@contoh.id', title: 'rina@contoh.id', note: '14 email, terakhir hari ini' },
  ],
};
