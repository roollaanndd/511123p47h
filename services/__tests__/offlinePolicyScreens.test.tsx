/**
 * offlinePolicyScreens.test.tsx: layar Polis manual.
 *
 * Mengunci: tombol keputusan hanya tampil bila server mengizinkan, angka komisi
 * tidak punya kotak isian, mitra melihat tanda "Dicatat SurePath" tanpa tombol
 * bayar, dan tanggal komisi ditarik ada di linimasa yang sama.
 */
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { gateway } = vi.hoisted(() => ({ gateway: vi.fn() }));
vi.mock('../db', async (asli) => ({ ...(await asli<object>()), callGateway: gateway }));
vi.mock('../supabaseService', async (asli) => ({ ...(await asli<object>()), getAllAgents: vi.fn(async () => [{ id: 'a1', name: 'Mitra Contoh', role: 'AGENT', email: 'm@contoh.test', agent_code: 'SP001', tier: 'SILVER' }, { id: 'x', name: 'Bukan Mitra', role: 'ADMIN', email: 'x@contoh.test' }]) }));

import PolisManualAdmin from '../../components/admin/meja/polismanual/PolisManualAdmin';
import { OfflinePending, OfflinePolicySheet } from '../../components/agent/AgentOfflinePolicy';
import { ToastProvider } from '../../components/ui/Toast';
import { Language } from '../../types';

const dasar = {
  id: 'k1', case_number: 'PM-26-000001', source: 'ADMIN', status: 'SUBMITTED', version: 2, order_id: null, client_name: 'PT Contoh Sejahtera', client_phone: null, client_email: null, product_line: 'PROPERTY', product_name: 'Property All Risk',
  insurer_id: 'i1', insurer_name: 'Asuransi Contoh', policy_number: 'PAR-1', object_name: 'Gudang contoh', object_address: 'Jl. Contoh 1', sum_insured: 5_000_000_000, start_date: '2026-12-01', end_date: '2027-12-01', issued_date: '2026-12-02',
  base_premium: 10_000_000, addon_premium: 0, policy_cost: 50_000, stamp_duty: 10_000, other_fees: 0, discount_amount: 0, payee: 'SUREPATH', total_premium: 10_060_000, commission_rate: 0.1, commission_rate_source: 'PRODUCT', commission_rate_reason: null, commission_amount: 1_000_000,
  coin_rate: 0.02, coin_reward: 20_000, insurer_commission_rate: 0.15, hold_until_insurer_pays: false, submitted_at: '2026-12-03T00:00:00Z', decided_at: null, decision_note: null, cancel_reason: null, created_at: '2026-12-02T00:00:00Z', updated_at: '2026-12-03T00:00:00Z',
  agent: { id: 'a1', name: 'Mitra Contoh', agent_code: 'SP001' }, documents: [{ id: 'd1', kind: 'POLICY', file_name: 'polis.pdf', mime: 'application/pdf', size_bytes: 1000, created_at: '2026-12-02T00:00:00Z', by: 'Staf' }],
  payments: [], paid_total: 0, pending_total: 0, events: [{ id: 1, at: '2026-12-03T00:00:00Z', occurred_on: null, kind: 'SUBMITTED', visibility: 'ALL', channel: null, note: null, document_id: null, data: {}, by: 'Staf' }],
  order: null, drawn: { parts: [], left: 0 }, warnings: [], missing: [], people: { created: 'Staf', submitted: 'Staf', decided: null, cancel_requested: null, cancelled: null },
  can: { edit: false, decide: true, decide_blocked: null, pay: true, release: false, cancel: false, decide_cancel: false },
};
const selesai = {
  ...dasar, status: 'APPROVED', order_id: 'o1', paid_total: 10_060_000, order: { id: 'o1', order_number: 'SP-26-1', status: 'ISSUED', payment_status: 'PAID', paid_at: '2026-12-10', issued_at: '2026-12-02', commission_credited_at: '2026-12-11T00:00:00Z', earnings_hold: false, policy_document_url: null },
  payments: [{ id: 'p1', amount: 10_060_000, status: 'PAID', paid_at: '2026-12-10', payee: 'SUREPATH', payer_kind: 'NASABAH', payer_name: 'PT Contoh', by: 'Staf', approved_by: 'Bos', approved_at: '2026-12-11', decision_note: null }],
  drawn: { parts: [{ withdrawal_id: 'w1', amount: 600_000, requested_at: '2026-12-20T03:00:00Z', disbursed_at: '2026-12-21T03:00:00Z', status: 'DISBURSED' }], left: 400_000 },
  can: { ...dasar.can, decide: false, pay: false, cancel: true },
};
const baris = (c: typeof dasar | typeof selesai, x: object = {}) => ({ id: c.id, case_number: c.case_number, source: c.source, status: c.status, client_name: c.client_name, product_line: c.product_line, policy_number: c.policy_number, insurer_name: c.insurer_name, agent: c.agent, total_premium: c.total_premium, paid_total: c.paid_total, commission_amount: c.commission_amount, coin_reward: c.coin_reward, payments_waiting: 0, payments_waiting_me: 0, mine: false, issued_date: c.issued_date, created_at: c.created_at, updated_at: c.updated_at, order: c.order, ...x });
let jawab: Record<string, unknown>;
beforeEach(() => {
  jawab = {};
  gateway.mockReset();
  gateway.mockImplementation(async (aksi: string, isi: unknown) => { const j = jawab[aksi]; const h = typeof j === 'function' ? (j as (x: unknown) => unknown)(isi) : j; return h && typeof h === 'object' && 'error' in h ? h : { data: h ?? null, error: null }; });
});
afterEach(cleanup);
const admin = (peran = 'MASTER_ADMIN') => render(<ToastProvider><div className="mj"><PolisManualAdmin peran={peran} /></div></ToastProvider>);

describe('daftar', () => {
  it('kosong mengajak mencatat, gagal memberi jalan mencoba lagi', async () => {
    jawab.admin_list_offline_policies = [];
    admin();
    expect(await screen.findByText('Belum ada polis manual')).toBeTruthy();
    cleanup();
    jawab.admin_list_offline_policies = { error: 'Failed to fetch' };
    admin();
    expect(await screen.findByText('Polis manual belum bisa dimuat')).toBeTruthy();
    expect(screen.queryByText(/failed to fetch/i)).toBeNull();
  });
  it('giliran penyetuju di atas, bukan milik yang ia catat sendiri', async () => {
    jawab.admin_list_offline_policies = [baris(dasar), baris(dasar, { id: 'k2', client_name: 'PT Catatan Saya', mine: true })];
    admin();
    const atas = (await screen.findByRole('heading', { name: /Menunggu Anda/ })).closest('section')!;
    expect(within(atas).getByText('PT Contoh Sejahtera')).toBeTruthy();
    expect(within(atas).queryByText('PT Catatan Saya')).toBeNull();
  });
});

describe('rincian', () => {
  const buka = async (c: object, peran?: string) => {
    jawab.admin_list_offline_policies = [baris(c as typeof dasar)];
    jawab.admin_get_offline_policy = c;
    admin(peran);
    fireEvent.click(await screen.findByRole('button', { name: /PT Contoh Sejahtera/ }));
    await screen.findByRole('heading', { name: 'Yang sudah terjadi' });
  };
  it('penyetuju melihat angka lalu menyetujui dengan versi yang dilihatnya', async () => {
    jawab.admin_decide_offline_policy = selesai;
    await buka(dasar);
    fireEvent.click(screen.getByRole('button', { name: 'Setujui dan masukkan ke produksi' }));
    await waitFor(() => expect(gateway).toHaveBeenCalledWith('admin_decide_offline_policy', { id: 'k1', version: 2, decision: 'APPROVE', note: '', payment_ids: [] }));
    expect(await screen.findByText('Komisi sudah masuk dompet mitra')).toBeTruthy();
  });
  it('pencatatnya sendiri tidak mendapat tombol setuju', async () => {
    await buka({ ...dasar, can: { ...dasar.can, decide: false, decide_blocked: 'SELF' } });
    expect(screen.queryByRole('button', { name: /Setujui/ })).toBeNull();
    expect(screen.getByText(/orang lain yang menyetujui/)).toBeTruthy();
  });
  it('linimasa memuat pembayaran dan kapan komisinya ditarik', async () => {
    await buka(selesai);
    expect(screen.getByText('Komisi Rp 600.000 ditarik')).toBeTruthy();
    expect(screen.getByText('Rp 600.000 sampai di rekening')).toBeTruthy();
    expect(screen.getByText(/masih di dompet/)).toBeTruthy();
  });
  it('penolakan selalu meminta alasan', async () => {
    await buka(dasar);
    fireEvent.click(screen.getByRole('button', { name: 'Tolak' }));
    const lembar = await screen.findByRole('dialog');
    expect((within(lembar).getByRole('button', { name: 'Tolak' }) as HTMLButtonElement).disabled).toBe(true);
  });
});

describe('isian', () => {
  it('komisi dan koin tampil dari server dan tidak punya kotak isian', async () => {
    jawab.admin_list_offline_policies = [];
    jawab.list_active_insurers = [{ id: 'i1', name: 'Asuransi Contoh' }];
    jawab.admin_quote_offline_policy = { total_premium: 10_000_000, commission_rate: 0.1, commission_rate_source: 'PRODUCT', commission_amount: 1_000_000, coin_rate: 0.02, coin_reward: 20_000, suggested: { rate: 0.1, source: 'PRODUCT', reason: null }, errors: {} };
    admin();
    fireEvent.click(await screen.findByRole('button', { name: 'Catat polis' }));
    const cari = await screen.findByPlaceholderText('Cari nama atau kode mitra');
    fireEvent.change(cari, { target: { value: 'mitra' } });
    expect(screen.queryByText('Bukan Mitra')).toBeNull();
    fireEvent.click(await screen.findByRole('button', { name: /Mitra Contoh/ }));
    fireEvent.change(screen.getByLabelText(/Premi pokok/), { target: { value: '10.000.000' } });
    const hitung = screen.getByRole('complementary', { name: 'Hasil hitungan' });
    expect(await within(hitung).findByText('Rp 1.000.000', undefined, { timeout: 3000 })).toBeTruthy();
    expect(within(hitung).queryByRole('textbox')).toBeNull();
    const kirim = gateway.mock.calls.filter(([a]) => a === 'admin_quote_offline_policy').at(-1)![1] as Record<string, unknown>;
    expect(kirim).toMatchObject({ agent_id: 'a1', base_premium: 10_000_000, use_exception: false });
    expect(kirim).not.toHaveProperty('commission_amount');
  });
  it('kolom yang salah ditandai dan kalimatnya terbaca', async () => {
    jawab.admin_list_offline_policies = [];
    jawab.list_active_insurers = [];
    jawab.admin_save_offline_policy = { error: 'Periksa lagi isian yang ditandai.', code: 'OFFLINE_FIELDS', fields: { client_name: 'Isi nama tertanggung.' } };
    admin();
    fireEvent.click(await screen.findByRole('button', { name: 'Catat polis' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Simpan dulu' }));
    expect(await screen.findByText('Isi nama tertanggung.')).toBeTruthy();
    expect(screen.getByLabelText(/Nama tertanggung/).getAttribute('aria-invalid')).toBe('true');
  });
});

describe('Apps Mitra', () => {
  const lembar = async (c: object) => { jawab.agent_get_offline_policy = c; render(<OfflinePolicySheet sumber={{ order_id: 'o1', judul: 'PT Contoh Sejahtera' }} lang={Language.ID} onClose={() => {}} />); await screen.findByText('Yang sudah terjadi'); };
  it('menampilkan komisi, koin, premi, dan penarikan tanpa tombol bayar', async () => {
    await lembar(selesai);
    expect(screen.getByText('Dicatat SurePath')).toBeTruthy();
    expect(screen.getByText('Sudah masuk dompet')).toBeTruthy();
    expect(screen.getByText('Komisi Rp 600.000 ditarik')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /bayar/i })).toBeNull();
  });
  it('kejadian yang berjam sama diurutkan menurut nomornya', async () => {
    const at = '2026-12-11T00:00:00Z';
    const e = (id: number, kind: string) => ({ ...dasar.events[0], id, kind, at, data: { amount: 1_000, commission: 1_000_000, coins: 20 } });
    await lembar({ ...selesai, events: [e(7, 'PAYMENT_APPROVED'), e(8, 'PREMIUM_PAID'), e(9, 'EARNINGS_CREDITED')], drawn: { parts: [], left: 1_000_000 } });
    expect(screen.getAllByRole('listitem').map((x) => x.querySelector('p')!.textContent)).toEqual(['Komisi Rp 1.000.000 dan 20 koin masuk dompet', 'Premi lunas', 'Pembayaran Rp 1.000 dipastikan masuk']);
  });
  it('premi yang belum lunas menyebut sisanya', async () => {
    await lembar({ ...selesai, paid_total: 4_060_000, order: { ...selesai.order, payment_status: 'UNPAID', commission_credited_at: null }, drawn: { parts: [], left: 0 } });
    expect(screen.getByText('Menunggu premi lunas')).toBeTruthy();
    expect(screen.getByText(/6\.000\.000 lagi/)).toBeTruthy();
  });
  it('tombol lapor hanya ada bila server membukanya, dan gagal muat tidak mengganggu', async () => {
    jawab.agent_list_offline_policies = { rows: [], can_report: false };
    const { container } = render(<OfflinePending lang={Language.ID} />);
    await act(async () => { await Promise.resolve(); });
    expect(container.innerHTML).toBe('');
    cleanup();
    jawab.agent_list_offline_policies = { rows: [], can_report: true };
    render(<OfflinePending lang={Language.ID} />);
    expect(await screen.findByRole('button', { name: /Laporkan penutupan/ })).toBeTruthy();
    cleanup();
    // Layar Polis tidak boleh ikut mati bila server lama, kosong, atau berbentuk lain.
    for (const aneh of [{ error: 'Unknown action' }, null, [], {}, { rows: null, can_report: 'ya' }]) {
      cleanup();
      jawab.agent_list_offline_policies = aneh;
      const lagi = render(<OfflinePending lang={Language.ID} />);
      await act(async () => { await Promise.resolve(); await Promise.resolve(); });
      expect(lagi.container.innerHTML, JSON.stringify(aneh)).toBe('');
    }
  });
});

describe('mitra melapor', () => {
  const PDF = () => new File(['%PDF-1.7'], 'polis.pdf', { type: 'application/pdf' });
  const laporan = { ...dasar, source: 'AGENT', status: 'REPORTED', order: null, commission_rate: null, commission_amount: null, coin_reward: null, insurer_name: null, total_premium: 0, documents: [], can: undefined };
  const isiLaporan = async () => {
    render(<OfflinePending lang={Language.ID} />);
    fireEvent.click(await screen.findByRole('button', { name: /Laporkan penutupan/ }));
    const lembar = await screen.findByRole('dialog');
    fireEvent.change(within(lembar).getByLabelText('Nama tertanggung'), { target: { value: 'PT Contoh Sejahtera' } });
    fireEvent.change(within(lembar).getByLabelText('Nomor polis'), { target: { value: 'PAR-1' } });
    fireEvent.change(lembar.querySelector('input[type=file]')!, { target: { files: [PDF()] } });
    return lembar;
  };
  it('tidak menanyakan premi atau komisi', async () => {
    jawab.agent_list_offline_policies = { rows: [], can_report: true };
    const lembar = await isiLaporan();
    expect(within(lembar).queryByLabelText(/premi|komisi|koin/i)).toBeNull();
  });
  it('berkas yang gagal terkirim diulang tanpa membuat laporan kedua', async () => {
    jawab.agent_list_offline_policies = { rows: [], can_report: true };
    jawab.agent_report_offline_policy = laporan; jawab.agent_get_offline_policy = laporan;
    jawab.offline_policy_upload = { error: 'Berkas belum tersimpan. Coba lagi.' };
    const lembar = await isiLaporan();
    fireEvent.click(within(lembar).getByRole('button', { name: 'Kirim ke SurePath' }));
    expect(await screen.findByText(/Laporan Anda sudah masuk, berkasnya belum/)).toBeTruthy();
    jawab.offline_policy_upload = { id: 'd9' };
    fireEvent.click(within(lembar).getByRole('button', { name: 'Kirim ke SurePath' }));
    await waitFor(() => expect(gateway.mock.calls.filter(([a]) => a === 'offline_policy_upload')).toHaveLength(2));
    expect(gateway.mock.calls.filter(([a]) => a === 'agent_report_offline_policy')).toHaveLength(1);
  });
  it('permintaan SurePath tampil dan bisa dijawab', async () => {
    jawab.agent_get_offline_policy = { ...laporan, status: 'NEEDS_AGENT', events: [{ ...dasar.events[0], kind: 'ASKED_AGENT', note: 'Mohon kirim bukti bayar premi' }] };
    jawab.agent_answer_offline_policy = laporan;
    render(<OfflinePolicySheet sumber={{ id: 'k1', judul: 'PT Contoh Sejahtera' }} lang={Language.ID} onClose={() => {}} />);
    expect((await screen.findAllByText('Mohon kirim bukti bayar premi')).length).toBeGreaterThan(0);
    const kirim = screen.getByRole('button', { name: 'Kirim ke SurePath' }) as HTMLButtonElement;
    expect(kirim.disabled).toBe(true);
    fireEvent.change(screen.getByRole('textbox', { name: 'Jawaban Anda' }), { target: { value: 'Sudah dibayar kemarin' } });
    fireEvent.click(kirim);
    await waitFor(() => expect(gateway).toHaveBeenCalledWith('agent_answer_offline_policy', { id: 'k1', note: 'Sudah dibayar kemarin', document_id: null }));
    expect(await screen.findByText('Tim SurePath sedang memeriksa polis ini')).toBeTruthy();
  });
  it('admin menolak laporan dengan alasan', async () => {
    const c = { ...dasar, source: 'AGENT', status: 'REPORTED', missing: [{ key: 'insurer_id', label: 'Asuransi' }], can: { ...dasar.can, edit: true, decide: false } };
    jawab.admin_list_offline_policies = [baris(c as unknown as typeof dasar)]; jawab.admin_get_offline_policy = c; jawab.admin_close_offline_policy = { ...c, status: 'REJECTED', decision_note: 'Polis ini sudah tercatat', can: { ...c.can, edit: false } };
    admin('ADMIN');
    fireEvent.click(await screen.findByRole('button', { name: /PT Contoh Sejahtera/ }));
    fireEvent.click(await screen.findByRole('button', { name: /Tolak laporan ini/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Polis ini sudah tercatat' }));
    fireEvent.click(screen.getByRole('button', { name: 'Tolak laporan' }));
    await waitFor(() => expect(gateway).toHaveBeenCalledWith('admin_close_offline_policy', { id: 'k1', version: 2, note: 'Polis ini sudah tercatat' }));
    expect(await screen.findByText('Laporan mitra ditolak')).toBeTruthy();
  });
});
