// Layar pembukuan: siapa yang bisa menyetujui, apa yang boleh disetujui
// sekaligus, dan masuk ulang untuk langkah penting. Data karangan.
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';

const api = vi.hoisted(() => ({
  mintaPermintaan: vi.fn(), mintaRingkasan: vi.fn(), mintaSaldo: vi.fn(), putuskanPermintaan: vi.fn(), mintaMutasi: vi.fn(), mintaButir: vi.fn(), cocokkanMutasi: vi.fn(),
  mintaUmur: vi.fn(), mintaPengaturan: vi.fn(), pratinjauPermintaan: vi.fn(), buatPermintaan: vi.fn(), mintaBerkas: vi.fn(), bukaBerkas: vi.fn(), pastikanBerkas: vi.fn(), aturOrang: vi.fn(), mintaJejak: vi.fn(),
}));
const auth = vi.hoisted(() => ({ getUser: vi.fn(), signInWithPassword: vi.fn() }));
vi.mock('../akuntansi/api', async (asli) => ({ ...(await asli<typeof import('../akuntansi/api')>()), ...api }));
vi.mock('../db', async (asli) => { const m = await asli<typeof import('../db')>(); return { ...m, supabase: { ...m.supabase, auth } }; });

import { ToastProvider } from '../../components/ui/Toast';
import CatatSetujui from '../../components/admin/keuangan/CatatSetujui';
import MutasiBank from '../../components/admin/keuangan/MutasiBank';
import SetoranAsuransi from '../../components/admin/keuangan/SetoranAsuransi';
import RingkasanKeuangan from '../../components/admin/keuangan/RingkasanKeuangan';
import PengaturanPembukuan from '../../components/admin/keuangan/PengaturanPembukuan';
import { GalatKeuangan } from '../akuntansi/api';

const SAYA = 'saya', HASH = 'b'.repeat(64);
const ringkasan = (p = {}) => ({ role: 'MASTER_ADMIN', level: 4, me: SAYA, today: '2027-03-10', settings: { direct_bank_limit: 100_000, direct_bank_monthly: 1_000_000, books_start: '2027-01-01' }, balances: { '1210': 500_000, '2120': -900_000 }, cash: 1_000_000, client_money: 900_000, todo: { requests: 0, bank_lines: 0, events: 0, overdue: { count: 0, amount: 0 } },
  banks: [{ id: 'bank', name: 'Titipan', bank_code: 'CTH', last4: '4821', purpose: 'TITIPAN', account_code: '1111', active: true, balance: 1_000_000, until: '2027-03-09', open_lines: 2 }],
  months: [{ month: '2027-02', section: 'PENDAPATAN_USAHA', net: -400_000 }, { month: '2027-03', section: 'PENDAPATAN_USAHA', net: -100_000 }, { month: '2027-03', section: 'BEBAN_OPERASIONAL', net: 150_000 }], last_check: null, closed_until: null, ...p });
const permintaan = (p = {}) => ({ id: 'r1', no: 1, kind: 'BEBAN', status: 'MENUNGGU', event_date: '2027-03-01', memo: 'Sewa kantor', amount: 5_000_000, payload: {}, lines: [{ a: '6210', d: 5_000_000 }, { a: '1190', c: 5_000_000 }], content_hash: HASH, need_approvals: 1, need_senior: false, has_document: false, created_by: 'lain', created_by_name: 'Tono', created_at: '2027-03-01T02:00:00Z', decided_at: null, journal_id: null, approvals: [], ...p });
const pasang = (el: React.ReactElement) => render(<ToastProvider>{el}</ToastProvider>);

beforeEach(() => {
  vi.clearAllMocks();
  api.mintaRingkasan.mockResolvedValue(ringkasan());
  api.mintaSaldo.mockResolvedValue([{ code: '6210', name: 'Sewa kantor', kind: 'BEBAN', section: 'BEBAN_OPERASIONAL', opening: 0, debit: 0, credit: 0, active: true, allow_manual: true }]);
  auth.getUser.mockResolvedValue({ data: { user: { email: 'admin@contoh.test' } } });
});

describe('Catat dan setujui', () => {
  it('menyetujui mengirim sidik isi yang dilihat, bukan hanya nomornya', async () => {
    api.mintaPermintaan.mockResolvedValue([permintaan()]); api.putuskanPermintaan.mockResolvedValue({ status: 'SELESAI' });
    pasang(<CatatSetujui />);
    fireEvent.click(await screen.findByRole('button', { name: /Sewa kantor/ }));
    fireEvent.click(await screen.findByRole('button', { name: /Setujui Rp/ }));
    await waitFor(() => expect(api.putuskanPermintaan).toHaveBeenCalledWith('r1', 'SETUJU', HASH, undefined));
  });
  it('catatan sendiri tidak punya tombol setuju', async () => {
    api.mintaPermintaan.mockResolvedValue([permintaan({ created_by: SAYA })]);
    pasang(<CatatSetujui />);
    fireEvent.click(await screen.findByRole('button', { name: /Sewa kantor/ }));
    expect(await screen.findByText(/orang lain yang menyetujuinya/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Setujui/ })).toBeNull();
  });
  it('staf keuangan melihat, tetapi tidak menyetujui', async () => {
    api.mintaRingkasan.mockResolvedValue(ringkasan({ role: 'FINANCE', level: 2 })); api.mintaPermintaan.mockResolvedValue([permintaan()]);
    pasang(<CatatSetujui />);
    fireEvent.click(await screen.findByRole('button', { name: /Sewa kantor/ }));
    await screen.findByRole('dialog', { name: 'Sewa kantor' });
    expect(screen.queryByRole('button', { name: /Setujui/ })).toBeNull();
  });
  it('langkah penting meminta kata sandi, lalu diulang sekali', async () => {
    api.mintaPermintaan.mockResolvedValue([permintaan()]);
    api.putuskanPermintaan.mockRejectedValueOnce(new GalatKeuangan('REAUTH_REQUIRED', 'Masuk ulang dulu.')).mockResolvedValueOnce({ status: 'SELESAI' });
    auth.signInWithPassword.mockResolvedValueOnce({ error: { message: 'x' } }).mockResolvedValueOnce({ error: null });
    pasang(<CatatSetujui />);
    fireEvent.click(await screen.findByRole('button', { name: /Sewa kantor/ }));
    fireEvent.click(await screen.findByRole('button', { name: /Setujui Rp/ }));
    const lembar = await screen.findByRole('dialog', { name: 'Pastikan ini Anda' });
    const lanjut = within(lembar).getByRole('button', { name: 'Lanjutkan' });
    fireEvent.change(within(lembar).getByLabelText('Kata sandi'), { target: { value: 'salah' } }); fireEvent.click(lanjut);
    expect(await within(lembar).findByText('Kata sandinya belum cocok.')).toBeTruthy();
    expect(api.putuskanPermintaan).toHaveBeenCalledTimes(1);
    fireEvent.change(within(lembar).getByLabelText('Kata sandi'), { target: { value: 'benar' } }); fireEvent.click(lanjut);
    await waitFor(() => expect(api.putuskanPermintaan).toHaveBeenCalledTimes(2));
  });
});

describe('Mutasi bank', () => {
  const baris = (id: string, skor: number | null, p = {}) => ({ id, bank_account_id: 'bank', date: '2027-03-05', description: `MUTASI ${id}`, reference: null, amount: 100_000, category: 'PREMI', status: skor ? 'SARAN' : 'BARU', suggestion: skor ? { aksi: 'PASANGKAN', skor, alasan: ['Nilainya sama persis'], butir: [{ id: `b-${id}`, amount: 100_000 }] } : null, ...p });
  const butir = (id: string) => ({ id: `b-${id}`, akun: '1140', arah: 'MASUK', nilai: 100_000, tanggal: '2027-03-05', memo: 'Premi diterima', nomor: 'ORD-1', nama: [`Nasabah ${id}`], asuransi: null });
  it('hanya yang yakin yang bisa disetujui sekaligus, setelah jumlahnya diperlihatkan', async () => {
    api.mintaMutasi.mockResolvedValue({ total: 4, rows: [baris('A', 95), baris('B', 92), baris('C', 70), baris('D', null)] }); api.mintaButir.mockResolvedValue(['A', 'B', 'C'].map(butir)); api.cocokkanMutasi.mockResolvedValue({ id: 'm' });
    pasang(<MutasiBank onMenu={() => {}} />);
    expect((await screen.findByRole('heading', { name: /Pathy yakin/ })).textContent).toContain('2');
    expect(screen.getByRole('heading', { name: /Perlu Anda pastikan/ }).textContent).toContain('1');
    expect(screen.getByText('Pathy tidak menebak bila tidak yakin.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Setujui semuanya/ }));
    expect(api.cocokkanMutasi).not.toHaveBeenCalled();
    fireEvent.click(await screen.findByRole('button', { name: 'Ya, bukukan 2 mutasi' }));
    await waitFor(() => expect(api.cocokkanMutasi).toHaveBeenCalledTimes(2));
    expect(api.cocokkanMutasi.mock.calls.map((c) => c[0])).toEqual(['A', 'B']);
  });
  it('saran yang pasangannya sudah dipakai tidak bisa disetujui', async () => {
    api.mintaMutasi.mockResolvedValue({ total: 1, rows: [baris('A', 95)] }); api.mintaButir.mockResolvedValue([]);
    pasang(<MutasiBank onMenu={() => {}} />);
    await screen.findByRole('heading', { name: /Belum ada pasangannya/ });
    expect(screen.queryByRole('button', { name: 'Setujui' })).toBeNull();
  });
});

describe('Berkas mutasi', () => {
  const berkas = (p = {}) => ({ id: 's1', bank_account_id: 'bank', file_name: 'mutasi.pdf', format: 'BCA_PDF', period_from: '2027-03-01', period_to: '2027-03-09', opening: 1, closing: 2, line_count: 3, uploaded_at: '2027-03-09T02:00:00Z', uploaded_by: 'lain', uploaded_by_name: 'Tono', confirmed_at: null, confirmed_by: null, confirmed_by_name: null, voided_at: null, last: true, booked: false, ...p });
  const buka = async (b: unknown, r = {}) => { api.mintaRingkasan.mockResolvedValue(ringkasan(r)); api.mintaMutasi.mockResolvedValue({ total: 0, rows: [] }); api.mintaButir.mockResolvedValue([]); api.mintaBerkas.mockResolvedValue([b]); pasang(<MutasiBank onMenu={() => {}} />); fireEvent.click(await screen.findByRole('button', { name: /^Berkas/ })); return await screen.findByRole('dialog', { name: 'Berkas mutasi' }); };
  it('baru bisa dipastikan setelah berkas aslinya dibuka', async () => {
    const jendela = vi.spyOn(window, 'open').mockReturnValue(null); api.bukaBerkas.mockResolvedValue({ url: 'https://contoh.test/x' }); api.pastikanBerkas.mockResolvedValue({ id: 's1' });
    const l = await buka(berkas()), pasti = () => within(l).getByRole('button', { name: 'Isinya sama' }) as HTMLButtonElement;
    await within(l).findByText('mutasi.pdf'); expect(pasti().disabled).toBe(true);
    fireEvent.click(within(l).getByRole('button', { name: /Unduh berkas aslinya/ }));
    await waitFor(() => expect(pasti().disabled).toBe(false)); expect(jendela).toHaveBeenCalledWith('https://contoh.test/x', '_blank', 'noopener,noreferrer');
    fireEvent.click(pasti()); await waitFor(() => expect(api.pastikanBerkas).toHaveBeenCalledWith('s1'));
  });
  it.each([['pengunggahnya sendiri', { uploaded_by: SAYA }, {}], ['pencatat biasa', {}, { role: 'FINANCE', level: 2 }], ['yang sudah dipastikan', { confirmed_at: '2027-03-10T02:00:00Z', confirmed_by_name: 'Lina' }, {}]] as const)('tidak menawarkan pemastian: %s', async (_n, b, r) => {
    const l = await buka(berkas(b), r); await within(l).findByText('mutasi.pdf'); expect(within(l).queryByRole('button', { name: 'Isinya sama' })).toBeNull();
  });
});

describe('Pengaturan pembukuan', () => {
  const pengaturan = { my_level: 4, insurers: [{ insurer_id: 'ins', insurer_name: 'Asuransi Contoh', premium_to: null, commission_mode: null, remit_days: null, commission_days: null, pph23_rate: 0, vat_rate: 0 }], periods: [{ month: '2027-01-01', status: 'DITUTUP' }], people: [{ user_id: 'u2', name: 'Tono', role: 'FINANCE', level: 'BUAT', active: true, effective: 2 }, { user_id: SAYA, name: 'Pemilik', role: 'MASTER_ADMIN', level: null, active: true, effective: 4 }] };
  beforeEach(() => { api.mintaPengaturan.mockResolvedValue(pengaturan); });
  it('peran FINANCE tidak pernah ditawari hak menyetujui', async () => {
    api.aturOrang.mockResolvedValue({}); pasang(<PengaturanPembukuan />);
    fireEvent.click(await screen.findByRole('button', { name: /Tono/ }));
    const l = await screen.findByRole('dialog', { name: 'Tono' }), keping = within(l).getByRole('group', { name: 'Yang boleh dilakukan' });
    expect(within(keping).getAllByRole('button')).toHaveLength(2);
    fireEvent.click(within(l).getByRole('button', { name: 'Cabut aksesnya' })); await waitFor(() => expect(api.aturOrang).toHaveBeenCalledWith('u2', 'BUAT', false));
  });
  it('hanya Master Admin yang mengubah daftar orangnya, dan jejak hanya untuk penyetuju', async () => {
    api.mintaRingkasan.mockResolvedValue(ringkasan({ role: 'FINANCE', level: 2 })); pasang(<PengaturanPembukuan />);
    await screen.findByText('Yang boleh menyentuh buku');
    expect(screen.queryByRole('button', { name: /Tono/ })).toBeNull(); expect(screen.queryByText('Jejak')).toBeNull();
  });
});

describe('Setoran dan komisi', () => {
  it('memilih yang lewat tenggat, melihat hitungannya, baru mengirim', async () => {
    const u = (n: number, overdue: boolean) => ({ order_id: `o${n}`, order_number: `ORD-${n}`, client_name: `Nasabah ${n}`, policy_number: null, insurer_id: 'ins', insurer_name: 'Asuransi Contoh', amount: 1_000_000, since: '2027-02-01', days: overdue ? 30 : 2, due: null, overdue, pending: false });
    api.mintaUmur.mockImplementation(async (w: string) => (w === 'UTANG_PREMI' ? [u(1, true), u(2, false)] : []));
    api.mintaPengaturan.mockResolvedValue({ my_level: 4, insurers: [{ insurer_id: 'ins', insurer_name: 'Asuransi Contoh', premium_to: 'SUREPATH', commission_mode: 'TERPISAH', remit_days: 14, commission_days: 30, pph23_rate: 0, vat_rate: 0 }], periods: [], people: [] });
    api.pratinjauPermintaan.mockResolvedValue({ lines: [], amount: 1_000_000, need_approvals: 2, need_senior: true }); api.buatPermintaan.mockResolvedValue({ id: 'r' });
    pasang(<SetoranAsuransi />);
    fireEvent.click(await screen.findByRole('button', { name: 'Pilih 1 yang lewat tenggat' }));
    fireEvent.click(screen.getByRole('button', { name: /^Setor Rp/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Lanjutkan' }));
    expect(await screen.findByText(/Butuh 2 orang untuk menyetujui/)).toBeTruthy();
    expect(api.buatPermintaan).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Kirim untuk disetujui' }));
    await waitFor(() => expect(api.buatPermintaan).toHaveBeenCalledWith(expect.objectContaining({ kind: 'SETORAN', payload: { insurer_id: 'ins', order_ids: ['o1'], offset_commission: false } })));
  });
});

describe('Ringkasan keuangan', () => {
  it('menyebut titipan yang tidak tertutup kas dengan jelas', async () => {
    api.mintaRingkasan.mockResolvedValue(ringkasan({ cash: 700_000 }));
    pasang(<RingkasanKeuangan onMenu={() => {}} />);
    expect(await screen.findByText('Titipan yang tidak tertutup')).toBeTruthy();
    expect(screen.queryByText('Milik SurePath')).toBeNull();
  });
  it('rugi disebut rugi, dan grafiknya paling sedikit enam bulan', async () => {
    pasang(<RingkasanKeuangan onMenu={() => {}} />);
    expect(await screen.findByText('Rugi Maret')).toBeTruthy();
    expect(within(screen.getByRole('group', { name: 'Pendapatan dan laba per bulan' })).getAllByRole('button')).toHaveLength(6);
  });
});
