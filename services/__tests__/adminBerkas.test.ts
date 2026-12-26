// Memuat dan memutus berkas Admin (v2.94.0): urutan uang dan kabar, dan kalimat
// yang sampai ke layar saat server menolak.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const m = vi.hoisted(() => ({
  gateway: vi.fn(), unggah: vi.fn(), komisi: vi.fn(), koin: vi.fn(), kabar: vi.fn(), cairkan: vi.fn(), penanggung: vi.fn(), ajuan: vi.fn(), ubah: vi.fn(),
}));
vi.mock('../db', () => {
  const rantai: Record<string, unknown> = {};
  for (const k of ['select', 'eq', 'order', 'limit']) rantai[k] = () => rantai;
  rantai.update = (isi: unknown) => { m.ubah(isi); return rantai; };
  rantai.maybeSingle = () => m.gateway('maybeSingle', {});
  return { callGateway: (aksi: string, p: unknown) => m.gateway(aksi, p), supabase: { from: () => rantai, storage: { from: () => ({}) } } };
});
vi.mock('../storage', () => ({ uploadPolicyDocument: m.unggah }));
vi.mock('../commissions', () => ({ addCommission: m.komisi }));
vi.mock('../wallet', () => ({ awardCoins: m.koin, triggerDisbursement: m.cairkan }));
vi.mock('../notifications', () => ({ addNotification: m.kabar }));
vi.mock('../insurerApiService', () => ({ submitPolicyToInsurer: m.penanggung }));
vi.mock('../website', () => ({ getAllB2BSubmissions: m.ajuan }));

import {
  cairkanPenarikan, kalimatGalat, muatSumber, putuskanEndorsemen, putuskanOrder, setujuiPenarikan, sumberUntuk, tautanB2B, terbitkanOrder, teruskanPengajuan,
} from '../adminBerkas';
import type { EndorsemenAdmin, PenarikanAdmin } from '../berkasAdmin';
import type { SpPolicyOrder } from '../dbTypes';

const order = { id: 'o1', order_number: 'SP-1', client_name: 'Budi', agent_id: 'a1', total_premium: 5_000_000, commission_amount: 750_000.4, coin_reward: 12, discount_rate: 5, vehicle_type: 'CAR', product_code: 'MRKB' } as unknown as SpPolicyOrder;
const pdf = {} as File;
const tarik = { id: 'w1', status: 'PENDING_L1', amount: 1_000_000 } as unknown as PenarikanAdmin;
const jam = (n: number) => new Date(Date.now() + n * 3_600_000).toISOString();

beforeEach(() => {
  for (const f of Object.values(m)) f.mockReset();
  m.gateway.mockResolvedValue({ data: null, error: null });
  m.unggah.mockResolvedValue('https://x/policy.pdf');
  m.komisi.mockResolvedValue(true);
  m.penanggung.mockResolvedValue({ success: true, method: 'API' });
});

describe('menerbitkan polis', () => {
  it('mencatat komisi dan koin yang dikunci server, lalu mengabari mitra', async () => {
    const hasil = await terbitkanOrder(order, pdf, { nomorPolis: ' POL-9 ' });
    expect(m.gateway).toHaveBeenCalledWith('admin_update_order', { order_id: 'o1', status: 'ISSUED', policy_number: 'POL-9', policy_document_url: 'https://x/policy.pdf' });
    expect(m.komisi).toHaveBeenCalledWith(expect.objectContaining({ agent_id: 'a1', commission_amount: 750_000, coin_reward: 12, product_type: 'CAR', status: 'PENDING' }));
    expect(m.koin).toHaveBeenCalledWith('a1', 12, 'o1', expect.stringContaining('SP-1'));
    expect(m.kabar).toHaveBeenCalledTimes(2);
    expect(hasil).toMatchObject({ nomor: 'POL-9', kirim: { ok: true }, periksa: [] });
  });

  it('berhenti tanpa komisi, koin, atau kabar bila server menolak', async () => {
    m.gateway.mockResolvedValue({ data: null, error: 'Order not found' });
    await expect(terbitkanOrder(order, pdf)).rejects.toThrow('tidak ditemukan lagi');
    await expect(terbitkanOrder(order, pdf, { simpan: async () => false })).rejects.toThrow('server menolaknya');
    m.unggah.mockResolvedValue(null);
    await expect(terbitkanOrder(order, pdf)).rejects.toThrow('belum terunggah');
    for (const f of [m.komisi, m.koin, m.kabar, m.penanggung]) expect(f).not.toHaveBeenCalled();
  });

  it('komisi yang gagal dicatat dan kiriman yang gagal disebutkan, bukan didiamkan', async () => {
    m.komisi.mockResolvedValue(null);
    m.penanggung.mockResolvedValue({ success: false, method: 'API', message: 'fetch failed' });
    const hasil = await terbitkanOrder(order, pdf);
    expect(hasil.periksa).toHaveLength(1);
    expect(hasil.kirim).toEqual({ ok: false, pesan: 'Gagal mengirim ke penanggung.' });
  });

  it('order tanpa komisi hanya mengirim kabar polis terbit', async () => {
    await terbitkanOrder({ ...order, commission_amount: 0, coin_reward: 0 } as SpPolicyOrder, pdf);
    expect(m.komisi).not.toHaveBeenCalled();
    expect(m.koin).not.toHaveBeenCalled();
    expect(m.kabar).toHaveBeenCalledTimes(1);
  });
});

describe('penarikan mitra', () => {
  it('tidak mengirim uang selama masih ada tahap persetujuan', async () => {
    m.gateway.mockResolvedValue({ data: { status: 'PENDING_L2' }, error: null });
    await expect(setujuiPenarikan(tarik, 1)).resolves.toEqual({ langkah: 'tahap', berikut: 2 });
    expect(m.gateway).toHaveBeenCalledWith('admin_approve_withdrawal', { withdrawal_id: 'w1', level: 1 });
    expect(m.cairkan).not.toHaveBeenCalled();
  });
  it('tidak mengirim uang sebelum masa tunggunya lewat', async () => {
    m.gateway.mockResolvedValue({ data: { status: 'APPROVED', scheduled_disburse_at: jam(20) }, error: null });
    await expect(setujuiPenarikan(tarik, 1)).resolves.toEqual({ langkah: 'terjadwal' });
    expect(m.cairkan).not.toHaveBeenCalled();
  });
  it('tidak mengirim uang bila jawaban server tidak jelas atau ditolak', async () => {
    await expect(setujuiPenarikan(tarik, 1)).rejects.toThrow('statusnya belum jelas');
    m.gateway.mockResolvedValue({ data: null, error: 'This level requires a different approver' });
    await expect(setujuiPenarikan(tarik, 2)).rejects.toThrow('orang lain');
    expect(m.cairkan).not.toHaveBeenCalled();
  });
  it('mengirim sekali setelah disetujui penuh, dan jujur bila gagal', async () => {
    m.gateway.mockResolvedValue({ data: { status: 'APPROVED', scheduled_disburse_at: jam(-1) }, error: null });
    m.cairkan.mockResolvedValueOnce({ success: true });
    await expect(setujuiPenarikan(tarik, 1)).resolves.toEqual({ langkah: 'dikirim' });
    m.cairkan.mockResolvedValueOnce({ success: false, error: 'x' });
    await expect(setujuiPenarikan(tarik, 1)).resolves.toEqual({ langkah: 'gagal-kirim' });
    expect(m.cairkan).toHaveBeenCalledTimes(2);
    m.cairkan.mockResolvedValueOnce({ success: false, error: 'x' });
    await expect(cairkanPenarikan('w1')).rejects.toThrow('belum terkirim');
  });
});

describe('keputusan lain', () => {
  it('catatan hanya dikirim bila ada isinya', async () => {
    await putuskanOrder('o1', 'APPROVED');
    expect(m.gateway).toHaveBeenCalledWith('admin_update_order', { order_id: 'o1', status: 'APPROVED' });
    await putuskanOrder('o1', 'REJECTED', 'Foto buram');
    expect(m.gateway).toHaveBeenCalledWith('admin_update_order', { order_id: 'o1', status: 'REJECTED', reviewer_notes: 'Foto buram' });
  });
  it('perubahan polis yang sudah diputuskan orang lain tidak mengabari mitra dua kali', async () => {
    const e = { id: 'e1', agent_id: 'a1', order_id: 'o1', type: 'ADDRESS_CHANGE' } as unknown as EndorsemenAdmin;
    await expect(putuskanEndorsemen(e, 'APPROVED', '')).rejects.toThrow('sudah diputuskan orang lain');
    expect(m.kabar).not.toHaveBeenCalled();
    m.gateway.mockResolvedValue({ data: { id: 'e1' }, error: null });
    await putuskanEndorsemen(e, 'REJECTED', 'Alamat belum lengkap');
    expect(m.kabar).toHaveBeenCalledWith(expect.objectContaining({ agent_id: 'a1', title: 'Perubahan polis ditolak', body: expect.stringContaining('Alamat belum lengkap') }));
  });
  it('centang izin asuransi diteruskan apa adanya ke server', async () => {
    await teruskanPengajuan('p1', 'i1', false);
    expect(m.gateway).toHaveBeenCalledWith('admin_b2b_assign_submission_insurer', { submission_id: 'p1', insurer_id: 'i1', authorization_confirmed: false });
  });
  it('tautan dokumen klien menolak alamat yang keluar dari foldernya', async () => {
    await expect(tautanB2B('../lain/ktp.jpg')).resolves.toBeNull();
    await expect(tautanB2B(null)).resolves.toBeNull();
  });
});

describe('memuat pekerjaan', () => {
  it('hanya meminta sumber yang menunya diizinkan', () => {
    expect(sumberUntuk(new Set(['claims_admin', 'settings']))).toEqual(['klaim']);
    expect(sumberUntuk(new Set(['approvals']))).toEqual(['order']);
    expect(sumberUntuk(new Set(['website_editor']))).toEqual([]);
  });
  it('kegagalan dilempar, tidak menjadi daftar kosong', async () => {
    m.gateway.mockResolvedValue({ data: null, error: 'boom failed' });
    await expect(muatSumber('klaim')).rejects.toThrow('Klaim belum bisa dimuat.');
    m.ajuan.mockRejectedValue(new Error('x'));
    await expect(muatSumber('b2b')).rejects.toThrow();
  });
  it('order dimuat per halaman sampai habis', async () => {
    m.gateway.mockImplementation(async (_a: string, p: { offset: number; limit: number }) => ({ data: Array.from({ length: p.offset === 0 ? p.limit : 3 }, (_, i) => ({ id: `${p.offset}-${i}` })), error: null }));
    const { orders } = await muatSumber('order');
    expect(m.gateway).toHaveBeenCalledTimes(2);
    expect(orders).toHaveLength(253);
  });
});

describe('kalimat galat', () => {
  it.each([
    ['Forbidden: admin only', 'Peran Anda belum boleh melakukan ini.'],
    ['Unauthorized: missing bearer token', 'Sesi Anda sudah berakhir. Masuk lagi, lalu ulangi.'],
    ['TypeError: failed to fetch', 'umum'], ['column "x_y" does not exist', 'umum'], ['', 'umum'],
    ['Nomor polis sudah dipakai order lain.', 'Nomor polis sudah dipakai order lain.'],
  ])('%s', (masuk, keluar) => {
    expect(kalimatGalat(masuk, 'umum')).toBe(keluar);
  });
});
