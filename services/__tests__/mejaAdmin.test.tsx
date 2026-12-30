// v2.94.0 — Meja kerja Admin: setiap keputusan melewati satu langkah kepastian,
// uang keluar menyebut nominal dan penerimanya, dan daftarnya tidak pernah
// menampilkan nomor rekening atau KTP.
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { SumberAdmin } from '../berkasAdmin';

const layanan = vi.hoisted(() => ({
  putuskanOrder: vi.fn(), terbitkanOrder: vi.fn(), putuskanKlaim: vi.fn(), setujuiPenarikan: vi.fn(), cairkanPenarikan: vi.fn(), tolakPenarikan: vi.fn(),
  putuskanMitra: vi.fn(), daftarAsuransi: vi.fn(), tugaskanBatch: vi.fn(), kontakAsuransi: vi.fn(), pembayaranOrder: vi.fn(), profilMitra: vi.fn(),
}));
vi.mock('../adminBerkas', async (asli) => ({ ...(await asli<typeof import('../adminBerkas')>()), ...layanan }));

import { ToastProvider } from '../../components/ui/Toast';
import BerandaAdmin from '../../components/admin/meja/BerandaAdmin';
import MenuAdmin from '../../components/admin/meja/MenuAdmin';
import { PenyediaAdmin, lupakanAsuransi } from '../../components/admin/meja/PanelAdmin';
import { gagalDiMenu, kalimatGagal, type GagalMuat } from '../../components/admin/meja/useBerkasAdmin';
import AppSwitcher from '../../components/shared/AppSwitcher';
import { Language } from '../../types';
import type { KunciSumber } from '../../services/adminBerkas';
import type { MenuBerkasAdmin } from '../../components/admin/meja/alamatAdmin';
import PortalFrame from '../../components/shared/meja/PortalFrame';
import { ALASAN_TOLAK_ORDER, susunBerkasAdmin } from '../berkasAdmin';

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const lalu = (hari: number) => new Date(Date.now() - hari * 86_400_000).toISOString();
const order = (p = {}) => ({ id: id(1), order_number: 'SP-0001', client_name: 'Budi Santoso', client_ktp: '3171000000000001', agent_id: id(90), client_id: id(91), status: 'SUBMITTED', coverage_type: 'COMPREHENSIVE', sum_insured: 200_000_000, total_premium: 5_000_000, insurer_name: 'OONA', vehicle_details: { make: 'Toyota', model: 'Avanza', year: 2024, plate: 'B 1234 KXA' }, created_at: lalu(0.2), ...p });
const tarik = (p = {}) => ({ id: id(2), agent_id: id(90), agent_name: 'Tari Lestari', amount: 3_000_000, net_amount: 2_995_000, status: 'PENDING_L1', bank_code: 'BCA', account_number: '1234567890', account_holder_name: 'Tari Lestari', created_at: lalu(0.5), ...p });
const batch = (p = {}) => ({ id: id(3), batch_number: 'B2B-0001', company_name: 'PT Contoh', item_count: 24, total_amount: 89_000_000, status: 'PAID', insurer_id: null, insurer_name: null, created_at: lalu(2), updated_at: lalu(2), ...p });
const susun = (d: Record<string, unknown>) => susunBerkasAdmin(d as unknown as SumberAdmin);

const Meja: React.FC<{ data: Record<string, unknown>; menu?: MenuBerkasAdmin; peran?: string; awal?: string | null; onUlang?: () => void; gagal?: GagalMuat | null; belum?: KunciSumber[] }> = ({ data, menu, peran = 'MASTER_ADMIN', awal = null, onUlang = () => {}, gagal = null, belum = [] }) => {
  const [buka, setBuka] = React.useState<string | null>(awal);
  const berkas = React.useMemo(() => susun(data), [data]);
  const isi = { nama: 'Raka', berkas, buka, onBuka: setBuka, memuat: false, menyegarkan: false, gagal, diperbarui: null, onUlang };
  return (
    <ToastProvider>
      <PenyediaAdmin value={{ peran, bukaMenu: () => {}, bolehMenu: () => true }}>
        {menu ? <MenuAdmin {...isi} menu={menu} /> : <BerandaAdmin {...isi} belum={new Set(belum)} onAngka={() => {}} />}
      </PenyediaAdmin>
    </ToastProvider>
  );
};

beforeEach(() => {
  vi.clearAllMocks();
  lupakanAsuransi();
  layanan.pembayaranOrder.mockResolvedValue(null);
  layanan.profilMitra.mockResolvedValue(null);
  layanan.kontakAsuransi.mockResolvedValue(null);
  layanan.daftarAsuransi.mockResolvedValue([{ id: 'i1', name: 'OONA' }, { id: 'i2', name: 'Intra Asia' }]);
});

describe('Beranda Admin', () => {
  it('menyatukan semua pekerjaan dan tidak menampilkan rekening atau KTP di daftarnya', () => {
    const { container } = render(<Meja data={{ orders: [order()], penarikan: [tarik()], batches: [batch()] }} />);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toMatch(/3/);
    const teks = container.textContent ?? '';
    expect(teks).toContain('Budi Santoso');
    expect(teks).toContain('PT Contoh');
    expect(teks).not.toContain('1234567890');
    expect(teks).not.toContain('3171000000000001');
  });

  it('menyetujui order butuh dua langkah, lalu daftarnya dimuat ulang', async () => {
    layanan.putuskanOrder.mockResolvedValue(undefined);
    const onUlang = vi.fn();
    render(<Meja data={{ orders: [order()] }} awal={`order-${id(1)}`} onUlang={onUlang} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Setujui' }));
    expect(layanan.putuskanOrder).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Ya, setujui' }));
    await waitFor(() => expect(layanan.putuskanOrder).toHaveBeenCalledWith(id(1), 'APPROVED', undefined));
    expect(await screen.findByText('Order disetujui')).toBeTruthy();
    expect(onUlang).toHaveBeenCalled();
  });

  it('penolakan butuh alasan, dan isiannya tetap ada bila server gagal', async () => {
    layanan.putuskanOrder.mockRejectedValue(new Error('Keputusan belum tersimpan. Periksa koneksi Anda, lalu coba lagi.'));
    render(<Meja data={{ orders: [order()] }} awal={`order-${id(1)}`} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Tolak' }));
    const kirim = screen.getByRole('button', { name: 'Ya, tolak order' }) as HTMLButtonElement;
    expect(kirim.disabled).toBe(true);
    const kolom = screen.getByLabelText(/Alasan penolakan/) as HTMLTextAreaElement;
    fireEvent.change(kolom, { target: { value: 'Umur kendaraan di atas batas' } });
    fireEvent.click(kirim);
    expect((await screen.findByRole('alert')).textContent).toContain('belum tersimpan');
    expect((screen.getByLabelText(/Alasan penolakan/) as HTMLTextAreaElement).value).toBe('Umur kendaraan di atas batas');
  });

  it('penolakan menyebut bahwa mitra membaca kalimat yang sama dan bisa mengirim ulang', async () => {
    layanan.putuskanOrder.mockResolvedValue(undefined);
    render(<Meja data={{ orders: [order()] }} awal={`order-${id(1)}`} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Tolak' }));
    const panel = screen.getByRole('region', { name: 'Tolak order ini?' });
    expect(panel.textContent).toContain('Mitra membaca kalimat yang sama, lalu bisa memperbaiki order ini dan mengirimnya lagi.');
    fireEvent.click(within(within(panel).getByRole('group', { name: 'Kalimat siap pakai' })).getAllByRole('button')[0]);
    fireEvent.click(within(panel).getByRole('button', { name: 'Ya, tolak order' }));
    await waitFor(() => expect(layanan.putuskanOrder).toHaveBeenCalledWith(id(1), 'REJECTED', ALASAN_TOLAK_ORDER[0]));
    expect(await screen.findByText(/kembali ke sini sebagai Pending/)).toBeTruthy();
  });

  it('order yang sudah diperbaiki tampil Pending, lengkap dengan alasan lama dan isi perbaikannya', async () => {
    const revisions = [{ no: 1, at: lalu(0.1), after: 'REQUEST_INFO', reason: 'Pelat belum terbaca', decided_at: lalu(1), request: { kind: 'RETAKE_PHOTO', slots: ['front'], at: lalu(1) }, changed: ['Nomor rangka'], documents: 2, note: 'Difoto ulang siang hari' }];
    const o = order({ status: 'UNDER_REVIEW', created_at: lalu(6), vehicle_details: { make: 'Toyota', model: 'Avanza', year: 2024, plate: 'B 1234 KXA', revisions } });
    const { container } = render(<Meja data={{ orders: [o] }} awal={`order-${id(1)}`} />);
    expect(container.querySelector('.mj-brs')?.textContent).toMatch(/Sudah diperbaiki.*Pending/);
    const panel = await screen.findByRole('region', { name: 'Putuskan lagi order Budi Santoso' });
    for (const isi of ['OONA meminta', 'Foto ulang: Depan', 'Pelat belum terbaca', 'Diperbaiki: Nomor rangka. 2 foto atau dokumen baru.', 'Difoto ulang siang hari']) expect(panel.textContent).toContain(isi);
    fireEvent.click(screen.getByRole('tab', { name: 'Riwayat' }));
    expect(await screen.findByText(/Memperbaiki dan mengirim ulang \(ke-1\)\./)).toBeTruthy();
  });

  it('order yang ditolak menyebut giliran mitra dan alasan yang dibacanya', async () => {
    const o = order({ status: 'REJECTED', insurer_decision: 'DECLINED', insurer_decision_notes: 'Usia mobil lewat batas', insurer_decision_at: lalu(1), reviewer_notes: 'Insurer DECLINED: Usia mobil lewat batas', reviewed_at: lalu(1) });
    render(<Meja data={{ orders: [o] }} awal={`order-${id(1)}`} />);
    const panel = await screen.findByRole('region', { name: 'Ditolak, sekarang giliran mitra' });
    expect(panel.textContent).toContain('OONA menolak order ini');
    expect(panel.textContent).toContain('Usia mobil lewat batas');
    expect(panel.textContent).not.toContain('Insurer DECLINED');
  });

  it('bagian yang gagal dimuat disebut namanya', () => {
    expect(kalimatGagal(['klaim', 'penarikan'], 7)).toBe('Bagian klaim dan penarikan belum bisa dimuat. Yang lain tetap bisa dikerjakan.');
    expect(kalimatGagal(['klaim'], 1)).toContain('koneksi internet');
    expect(kalimatGagal([], 7)).toBeNull();
    const semua: KunciSumber[] = ['order', 'klaim', 'penarikan'];
    expect(gagalDiMenu('dashboard', semua, ['klaim'])).toEqual({ isi: 'Bagian klaim belum bisa dimuat. Yang lain tetap bisa dikerjakan.', sebagian: true });
    expect(gagalDiMenu('claims_admin', semua, ['klaim'])?.sebagian).toBe(false);
    expect(gagalDiMenu('policy_orders', semua, ['klaim'])).toBeNull();
  });

  it('jumlah uang tidak ditulis nol selama klaim atau penarikan belum termuat', () => {
    const { rerender } = render(<Meja data={{ orders: [order()] }} gagal={gagalDiMenu('dashboard', ['order', 'penarikan'], ['penarikan'])} belum={['penarikan']} />);
    expect(screen.getByRole('button', { name: /Perlu dibayar/ }).textContent).toContain('Belum lengkap');
    expect(screen.getByText(/Bagian penarikan belum bisa dimuat/)).toBeTruthy();
    rerender(<Meja data={{ orders: [order()] }} />);
    expect(screen.getByRole('button', { name: /Perlu dibayar/ }).textContent).toMatch(/Rp\s0/);
  });

  it('tombol pindah aplikasi tidak menutupi layar Admin, tetapi tetap ada di aplikasi lain', () => {
    const { container, rerender } = render(<AppSwitcher pathname="/admin/klaim" navigate={() => {}} lang={Language.ID} />);
    expect(container.innerHTML).toBe('');
    rerender(<AppSwitcher pathname="/agapps" navigate={() => {}} lang={Language.ID} />);
    expect(screen.getByRole('button', { name: 'Pindah aplikasi' })).toBeTruthy();
  });
});

describe('uang keluar', () => {
  it('menyebut nominal dan penerima, lalu jujur soal tahap berikutnya', async () => {
    layanan.setujuiPenarikan.mockResolvedValue({ langkah: 'tahap', berikut: 2 });
    render(<Meja data={{ penarikan: [tarik({ amount: 12_000_000 })] }} menu="withdrawals" awal={`penarikan-${id(2)}`} />);
    const panel = await screen.findByRole('region', { name: /Setujui penarikan Rp 12\.000\.000/ });
    expect(within(panel).getByText('BCA 1234567890')).toBeTruthy();
    fireEvent.click(within(panel).getByRole('button', { name: 'Setujui' }));
    expect(layanan.setujuiPenarikan).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Ya, setujui' }));
    expect(await screen.findByText(/giliran manajer keuangan/)).toBeTruthy();
  });

  it('peran di luar keuangan tidak mendapat tombol mencatat pembayaran klaim', async () => {
    const klaim = { id: id(4), claim_number: 'CLM-1', client_name: 'Sari', claim_type: 'TABRAKAN', status: 'APPROVED', amount_approved: 4_000_000, created_at: lalu(3), updated_at: lalu(1) };
    render(<Meja data={{ klaim: [klaim] }} menu="claims_admin" peran="OPERATOR" awal={`klaim-${id(4)}`} />);
    expect(await screen.findByText('Menunggu tim keuangan')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Uangnya sudah dikirim' })).toBeNull();
  });
});

describe('order armada', () => {
  it('menugaskan asuransi menyebut namanya di tombol dan meneruskan peringatan unitnya', async () => {
    layanan.tugaskanBatch.mockResolvedValue({ nama: 'Intra Asia', peringatan: '2 unit di atas 10 tahun.' });
    render(<Meja data={{ batches: [batch()] }} menu="b2b" awal={`batch-${id(3)}`} />);
    fireEvent.click(await screen.findByRole('radio', { name: /Intra Asia/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Tugaskan Intra Asia' }));
    await waitFor(() => expect(layanan.tugaskanBatch).toHaveBeenCalledWith(id(3), 'i2'));
    expect(await screen.findByText(/2 unit di atas 10 tahun/)).toBeTruthy();
  });
});

describe('rel menu berupa tautan', () => {
  const Ikon = () => <svg />;
  const rangka = (tutup: Record<string, boolean>, onPilih = vi.fn(), onGanti = vi.fn()) => render(
    <PortalFrame
      portal="Admin" aktif="home" onPilih={onPilih} tabs={[]} onAkun={() => {}} onCari={() => {}} onKabar={() => {}} kabarBaru={0} gelap={false}
      menu={[{ id: 'home', label: 'Beranda', icon: Ikon }, { id: 'produk', label: 'Produk', icon: Ikon, groupLabel: 'Katalog', badge: 2 }]}
      labelTab={{ nav: 'Bawah', menuTitle: '', close: '', search: '', searchPlaceholder: '', empty: '', hint: '', openPalette: '', shortcutsTitle: () => '' }}
      label={{ menu: 'Menu admin', beranda: 'Beranda', cari: '', cariPendek: '', kabar: () => 'Notifikasi', temaTerang: '', temaGelap: '', akun: 'Akun', tanya: '', keluar: '' }}
      akun={{ nama: 'Raka', ket: '', inisial: 'R' }} alamatMenu={(x) => `/admin/${x}`} lipat={{ tutup, onGanti }}
    >isi</PortalFrame>,
  );
  it('klik biasa pindah di tempat, Ctrl-klik diserahkan ke browser', () => {
    const onPilih = vi.fn();
    rangka({}, onPilih);
    const tautan = within(screen.getByRole('navigation', { name: 'Menu admin' })).getByRole('link', { name: /Produk/ });
    expect(tautan.getAttribute('href')).toBe('/admin/produk');
    fireEvent.click(tautan, { ctrlKey: true });
    expect(onPilih).not.toHaveBeenCalled();
    fireEvent.click(tautan);
    expect(onPilih).toHaveBeenCalledWith('produk');
  });
  it('grup terlipat menyembunyikan isinya tetapi tetap menyebut jumlah yang menunggu', () => {
    const onGanti = vi.fn();
    rangka({ Katalog: true }, vi.fn(), onGanti);
    const rel = within(screen.getByRole('navigation', { name: 'Menu admin' }));
    expect(rel.queryByRole('link', { name: /Produk/ })).toBeNull();
    const grup = rel.getByRole('button', { name: /Katalog/ });
    expect(grup.getAttribute('aria-expanded')).toBe('false');
    expect(grup.textContent).toContain('2');
    fireEvent.click(grup);
    expect(onGanti).toHaveBeenCalledWith('Katalog');
  });
});
