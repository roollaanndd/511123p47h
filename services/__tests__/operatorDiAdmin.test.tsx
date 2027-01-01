// Operator bekerja di Admin dengan menu terbatas. Di layar: tidak ada angka
// uang, penerbitan polis, keputusan klaim, atau pembayaran. Batas sebenarnya ada
// di server (operatorScope.test.ts); uji ini menjaga layarnya mengatakan hal yang sama.
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';

const layanan = vi.hoisted(() => ({
  putuskanOrder: vi.fn(), putuskanKlaim: vi.fn(), putuskanMitra: vi.fn(), daftarAsuransi: vi.fn(), kontakAsuransi: vi.fn(),
  pembayaranOrder: vi.fn(), profilMitra: vi.fn(), kirimKeAsuransi: vi.fn(), daftarMitra: vi.fn(),
}));
const kyc = vi.hoisted(() => ({ getStaffAgentKyc: vi.fn(), reviewAgentKycDoc: vi.fn() }));
const gateway = vi.hoisted(() => vi.fn());
vi.mock('../db', async (asli) => ({ ...(await asli<typeof import('../db')>()), callGateway: gateway }));
vi.mock('../adminBerkas', async (asli) => ({ ...(await asli<typeof import('../adminBerkas')>()), ...layanan }));
vi.mock('../agentKyc', async (asli) => ({ ...(await asli<typeof import('../agentKyc')>()), ...kyc }));

import { ToastProvider } from '../../components/ui/Toast';
import BerandaAdmin from '../../components/admin/meja/BerandaAdmin';
import MenuAdmin from '../../components/admin/meja/MenuAdmin';
import AdminPortal from '../../components/admin/AdminPortal';
import MitraOperator from '../../components/admin/meja/MitraOperator';
import { PenyediaAdmin, lupakanAsuransi } from '../../components/admin/meja/PanelAdmin';
import type { MenuBerkasAdmin } from '../../components/admin/meja/alamatAdmin';
import { defaultPermissionsFor } from '../../components/admin/navigation';
import { pathForLeaf } from '../../components/admin/adminRoutes';
import { susunBerkasAdmin, untukOperator, type SumberAdmin } from '../berkasAdmin';
import { UserRole } from '../../types';
import { OPERATOR_ACTIONS } from '../../supabase/functions/_shared/operatorScope';

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const lalu = (hari: number) => new Date(Date.now() - hari * 86_400_000).toISOString();
const order = (p = {}) => ({ id: id(1), order_number: 'SP-0001', client_name: 'Budi Santoso', agent_id: id(90), client_id: id(91), status: 'SUBMITTED', coverage_type: 'COMPREHENSIVE', sum_insured: 200_000_000, total_premium: 5_000_000, insurer_id: 'i1', insurer_name: 'OONA', vehicle_details: { make: 'Toyota', model: 'Avanza', year: 2024 }, created_at: lalu(0.2), ...p });
const klaim = (p = {}) => ({ id: id(4), claim_number: 'CLM-1', client_name: 'Sari Dewi', claim_type: 'TABRAKAN', status: 'SUBMITTED', amount_estimated: 4_000_000, created_at: lalu(0.5), updated_at: lalu(0.5), ...p });
const mitra = (p = {}) => ({ id: id(5), name: 'Tari Lestari', agent_code: 'SP-TARI', phone: '081200000001', email: 'tari@contoh.id', verified: false, created_at: lalu(1), agreement: null, ...p });
const berkasOperator = (d: Record<string, unknown>) => untukOperator(susunBerkasAdmin(d as unknown as SumberAdmin));

const Layar: React.FC<{ data: Record<string, unknown>; menu?: MenuBerkasAdmin; awal?: string | null; onUlang?: () => void }> = ({ data, menu, awal = null, onUlang = () => {} }) => {
  const [buka, setBuka] = React.useState<string | null>(awal);
  const berkas = React.useMemo(() => berkasOperator(data), [data]);
  const isi = { nama: 'Oki', berkas, buka, onBuka: setBuka, memuat: false, menyegarkan: false, gagal: null, diperbarui: null, onUlang };
  return (
    <ToastProvider>
      <PenyediaAdmin value={{ peran: 'OPERATOR', bukaMenu: () => {}, bolehMenu: () => true }}>
        {menu ? <MenuAdmin {...isi} menu={menu} /> : <BerandaAdmin {...isi} belum={new Set()} onAngka={() => {}} />}
      </PenyediaAdmin>
    </ToastProvider>
  );
};

const DOK = { docs: [
  { type: 'ktp', label: 'Foto KTP', status: 'SUBMITTED', uploaded_at: lalu(1) },
  { type: 'selfie_ktp', label: 'Selfie dengan KTP', status: null, uploaded_at: null },
  { type: 'bank_book', label: 'Buku tabungan', status: null, uploaded_at: null },
], missing: ['selfie_ktp', 'bank_book'], complete: false, urls: { ktp: 'https://contoh.id/ktp.jpg' }, legacy_ktp: false, can_review: true };

beforeEach(() => {
  vi.clearAllMocks();
  lupakanAsuransi();
  layanan.pembayaranOrder.mockResolvedValue(null);
  layanan.profilMitra.mockResolvedValue(null);
  layanan.kontakAsuransi.mockResolvedValue(null);
  layanan.daftarAsuransi.mockResolvedValue([{ id: 'i1', name: 'OONA' }]);
  layanan.daftarMitra.mockResolvedValue([mitra(), mitra({ id: id(6), name: 'Bima Putra', agent_code: 'SP-BIMA', phone: '081200000002', verified: true })]);
  kyc.getStaffAgentKyc.mockResolvedValue(DOK);
  kyc.reviewAgentKycDoc.mockResolvedValue({ ok: true });
  gateway.mockImplementation(async (aksi: string) => ({ data: aksi.startsWith('admin_list') ? [] : null, error: null }));
});

describe('menu Operator di Admin', () => {
  it('hanya pekerjaan operasional, tanpa satu pun menu uang', () => {
    expect([...defaultPermissionsFor(UserRole.OPERATOR)].sort()).toEqual(['agents', 'approvals', 'claims_admin', 'contact_leads', 'dashboard', 'policy_orders']);
  });
});

describe('alamat Admin yang diketik Operator', () => {
  const buka = (alamat: string) => {
    window.history.replaceState({}, '', alamat);
    return render(
      <ToastProvider>
        <AdminPortal userRole={UserRole.OPERATOR} currentUser={{ id: id(80), name: 'Oki Contoh', email: 'oki@contoh.id', role: UserRole.OPERATOR }} onLogout={() => {}} navigate={() => {}} />
      </ToastProvider>,
    );
  };
  it.each(['payments', 'withdrawals', 'commission_ledger', 'financial', 'analytics', 'settings', 'user_mgmt'])('%s kembali ke Beranda tanpa sempat meminta datanya', async (menu) => {
    buka(pathForLeaf(menu));
    expect(await screen.findByRole('heading', { level: 1 })).toBeTruthy();
    await waitFor(() => expect(window.location.pathname).toBe(pathForLeaf('dashboard')));
    const diminta = [...new Set(gateway.mock.calls.map(([aksi]) => String(aksi)))];
    expect(diminta.filter((aksi) => !OPERATOR_ACTIONS.has(aksi))).toEqual([]);
  });
});

describe('Beranda Operator', () => {
  it('tidak menampilkan angka bisnis atau jumlah uang di kotak ringkasannya', () => {
    render(<Layar data={{ orders: [order(), order({ id: id(2), order_number: 'SP-0002', client_name: 'Rina', status: 'APPROVED' })], klaim: [klaim()] }} />);
    expect(screen.queryByRole('button', { name: /angka bisnis/i })).toBeNull();
    for (const kotak of ['Lewat 24 jam', 'Mitra perlu diperiksa', 'Menunggu Admin', 'Menunggu pihak lain']) expect(screen.getAllByText(kotak).length, kotak).toBeGreaterThan(0);
    for (const uang of [/perlu dibayar/i, /penarikan/i, /komisi/i]) expect(screen.queryByText(uang), String(uang)).toBeNull();
  });

  it('order yang sudah disetujui menjadi giliran Admin, bukan tugas Operator', async () => {
    const d = { orders: [order({ status: 'APPROVED' })] };
    expect(berkasOperator(d)[0]).toMatchObject({ giliran: 'admin', perlu: null, status: 'Menunggu polis terbit' });
    render(<Layar data={d} awal={`order-${id(1)}`} />);
    expect(await screen.findByRole('region', { name: 'Disetujui, menunggu polis terbit' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /terbitkan|unggah polis/i })).toBeNull();
  });

  it('meninjau order tetap bisa, tanpa tab Pembayaran', async () => {
    layanan.putuskanOrder.mockResolvedValue(undefined);
    render(<Layar data={{ orders: [order()] }} awal={`order-${id(1)}`} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Setujui' }));
    fireEvent.click(screen.getByRole('button', { name: 'Ya, setujui' }));
    await waitFor(() => expect(layanan.putuskanOrder).toHaveBeenCalledWith(id(1), 'APPROVED', undefined));
    expect(await screen.findByText(/Admin yang menerbitkan polisnya/)).toBeTruthy();
    expect(screen.queryByRole('tab', { name: /pembayaran/i })).toBeNull();
    expect(layanan.pembayaranOrder).not.toHaveBeenCalled();
  });

  it('mengirim order ke asuransi lewat server, tanpa menyalin tautan ulasannya', async () => {
    layanan.kirimKeAsuransi.mockResolvedValue(undefined);
    render(<Layar data={{ orders: [order()] }} awal={`order-${id(1)}`} />);
    fireEvent.click(await screen.findByRole('tab', { name: /dokumen/i }));
    const kirim = await screen.findByRole('button', { name: 'Kirim ke asuransi' });
    for (const nama of [/tautan ulasan/i, /unduh penawaran/i]) expect(screen.queryByRole('button', { name: nama }), String(nama)).toBeNull();
    fireEvent.click(kirim);
    await waitFor(() => expect(layanan.kirimKeAsuransi).toHaveBeenCalledWith(id(1)));
    expect(await screen.findByText('Order terkirim ke OONA.')).toBeTruthy();
  });
});

describe('klaim di tangan Operator', () => {
  it('diteruskan ke Admin, tidak diputuskan', async () => {
    layanan.putuskanKlaim.mockResolvedValue(undefined);
    render(<Layar menu="claims_admin" data={{ klaim: [klaim()] }} awal={`klaim-${id(4)}`} />);
    const teruskan = await screen.findByRole('button', { name: 'Teruskan ke Admin' });
    for (const nama of [/^setujui/i, /^tolak/i, /bayar/i]) expect(screen.queryByRole('button', { name: nama }), String(nama)).toBeNull();
    fireEvent.click(teruskan);
    await waitFor(() => expect(layanan.putuskanKlaim).toHaveBeenCalledWith(id(4), 'UNDER_REVIEW'));
    expect(await screen.findByText('Klaim diteruskan ke Admin')).toBeTruthy();
  });

  it('meminta dokumen butuh kalimatnya, dan tetap bisa saat klaim di tangan Admin', async () => {
    layanan.putuskanKlaim.mockResolvedValue(undefined);
    render(<Layar menu="claims_admin" data={{ klaim: [klaim({ status: 'UNDER_REVIEW' })] }} awal={`klaim-${id(4)}`} />);
    expect(await screen.findByRole('region', { name: 'Menunggu keputusan Admin' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Teruskan ke Admin' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Minta dokumen' }));
    const kirim = screen.getByRole('button', { name: 'Kirim permintaan' }) as HTMLButtonElement;
    expect(kirim.disabled).toBe(true);
    fireEvent.change(screen.getByRole('textbox', { name: /permintaan anda/i }), { target: { value: 'Foto plat nomor belum terlihat' } });
    fireEvent.click(kirim);
    await waitFor(() => expect(layanan.putuskanKlaim).toHaveBeenCalledWith(id(4), 'UNDER_REVIEW', 'Foto plat nomor belum terlihat'));
  });

  it('klaim yang disetujui menunggu pembayaran dari Admin', () => {
    expect(berkasOperator({ klaim: [klaim({ status: 'APPROVED', amount_approved: 4_000_000 })] })[0]).toMatchObject({ giliran: 'admin', perlu: null, status: 'Menunggu pembayaran' });
  });
});

describe('menu Mitra untuk Operator', () => {
  it('mencari mitra dan memeriksa foto verifikasinya', async () => {
    const onBerkas = vi.fn();
    render(<ToastProvider><MitraOperator onBerkas={onBerkas} /></ToastProvider>);
    fireEvent.click(await screen.findByText('Tari Lestari'));
    const lembar = await screen.findByRole('dialog', { name: 'Tari Lestari' });
    expect(await within(lembar).findByText(/2 dari 3 foto belum lengkap/)).toBeTruthy();
    fireEvent.click(within(lembar).getByRole('button', { name: 'Terima Foto KTP' }));
    await waitFor(() => expect(kyc.reviewAgentKycDoc).toHaveBeenCalledWith({ agent_id: id(5), doc_type: 'ktp', decision: 'APPROVED', reason: undefined }));
    for (const uang of [/saldo mitra/i, /tarif/i, /tier/i]) expect(within(lembar).queryByText(uang), String(uang)).toBeNull();
    fireEvent.click(within(lembar).getByRole('button', { name: 'Buka pendaftarannya' }));
    expect(onBerkas).toHaveBeenCalledWith(`mitra-${id(5)}`);
  });

  it('menolak foto butuh alasan yang dibaca mitra', async () => {
    render(<ToastProvider><MitraOperator onBerkas={() => {}} /></ToastProvider>);
    fireEvent.click(await screen.findByText('Tari Lestari'));
    fireEvent.click(await screen.findByRole('button', { name: 'Tolak Foto KTP' }));
    const tolak = screen.getByRole('button', { name: 'Ya, tolak foto' }) as HTMLButtonElement;
    expect(tolak.disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Fotonya buram' }));
    fireEvent.click(tolak);
    await waitFor(() => expect(kyc.reviewAgentKycDoc).toHaveBeenCalledWith({ agent_id: id(5), doc_type: 'ktp', decision: 'REJECTED', reason: 'Fotonya buram' }));
  });

  it('daftar yang gagal dimuat bisa dicoba lagi', async () => {
    layanan.daftarMitra.mockRejectedValueOnce(new Error('putus'));
    render(<ToastProvider><MitraOperator onBerkas={() => {}} /></ToastProvider>);
    fireEvent.click(await screen.findByRole('button', { name: 'Coba lagi' }));
    expect(await screen.findByText('Bima Putra')).toBeTruthy();
  });
});
