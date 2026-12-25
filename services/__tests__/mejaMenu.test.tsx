// v2.87.0 — menu yang isinya berkas (Order, Pengajuan, Penawaran, Polis, Klaim):
// cari, saring, urutkan, buka di tempat, dan alamatnya. Juga perbandingan
// penawaran dan daftar unit di berkas order.
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { Language } from '../../types';

const rincian = vi.fn();
vi.mock('../supabaseService', async (asli) => ({
  ...(await asli<typeof import('../supabaseService')>()),
  getB2BBulkBatch: (...a: unknown[]) => rincian(...a),
}));

import MenuAsuransi from '../../components/insurer/meja/MenuAsuransi';
import MenuB2B from '../../components/b2b/meja/MenuB2B';
import { palingHemat } from '../../components/b2b/meja/BandingPenawaran';
import { bacaAlamatAsuransi, tulisAlamatAsuransi } from '../../components/insurer/insurerRoutes';
import { b2bAlamat, b2bBerkasFromLocation } from '../../components/b2b/b2bRoutes';
import { susunBerkasAsuransi, susunBerkasB2B } from '../berkas';
import type { InsurerOrder } from '../insurerService';
import type { SpB2BBatch, SpB2BBatchItem, SpB2BQuote, SpB2BSubmission } from '../supabaseService';

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const jamLalu = (n: number) => new Date(Date.now() - n * 3_600_000).toISOString();
const hariLagi = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString();

const order = (n: number, p: Partial<InsurerOrder> = {}) => ({
  id: id(n), order_number: `SP-${n}`, client_name: `Klien ${n}`, product_name: 'Mobil', coverage_type: 'COMPREHENSIVE', sum_insured: 200_000_000,
  total_premium: n * 1_000_000, status: 'SUBMITTED', insurer_decision: null, created_at: jamLalu(n), agent_code: null, order_source: 'LANGSUNG', ...p,
}) as unknown as InsurerOrder;

beforeEach(() => { vi.clearAllMocks(); sessionStorage.clear(); });

const Polis: React.FC<{ orders: InsurerOrder[]; onBuka?: (x: string | null) => void }> = ({ orders, onBuka }) => {
  const [buka, setBuka] = React.useState<string | null>(null);
  const berkas = React.useMemo(() => susunBerkasAsuransi({ orders, tugas: [], batches: [], klaim: [] }), [orders]);
  return (
    <MenuAsuransi
      menu="orders" authToken="tok" nama="Asuransi Contoh" berkas={berkas} buka={buka} onBuka={(x) => { setBuka(x); onBuka?.(x); }}
      memuat={false} menyegarkan={false} gagal={null} onUlang={() => {}}
    />
  );
};
const baris = () => Array.from(document.querySelectorAll('.mj-brs')).map((b) => b.getAttribute('data-berkas'));

describe('Menu Polis di Portal Asuransi', () => {
  const orders = [
    order(2, { agent_code: 'SP-7KQ2', order_source: 'MITRA' } as Partial<InsurerOrder>),
    order(5),
    order(9, { status: 'ISSUED', policy_number: 'POL-998', issued_at: jamLalu(1) } as Partial<InsurerOrder>),
  ];

  it('mencari dari kode mitra dan nomor polis, dan kata yang tidak ada bisa dibersihkan', () => {
    render(<Polis orders={orders} />);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Polis');
    const cari = screen.getByRole('searchbox');
    fireEvent.change(cari, { target: { value: 'sp-7kq' } });
    expect(baris()).toEqual([`order-${id(2)}`]);
    fireEvent.change(cari, { target: { value: 'pol-998' } });
    expect(baris()).toEqual([`order-${id(9)}`]);
    fireEvent.change(cari, { target: { value: 'zzz' } });
    expect(screen.getByText('Tidak ada yang cocok dengan "zzz"')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Tampilkan semua' }));
    expect(baris()).toHaveLength(3);
  });

  it('menyaring menurut pekerjaan dan sumber; saringan kosong tidak ditawarkan', () => {
    render(<Polis orders={orders} />);
    const saring = screen.getByRole('group', { name: 'Saring berkas' });
    expect(within(saring).getAllByRole('button').map((b) => b.textContent)).toEqual(['Semua', 'Perlu keputusan2', 'Terbit1']);
    fireEvent.click(within(saring).getByRole('button', { name: /^Perlu keputusan/ }));
    expect(baris()).toHaveLength(2);
    fireEvent.change(screen.getByRole('combobox', { name: 'Semua sumber' }), { target: { value: 'MITRA' } });
    expect(baris()).toEqual([`order-${id(2)}`]);
  });

  it('mengurutkan dari nilai terbesar', () => {
    render(<Polis orders={orders} />);
    fireEvent.change(screen.getByRole('combobox', { name: 'Urutkan' }), { target: { value: 'nilai' } });
    expect(baris()).toEqual([9, 5, 2].map((n) => `order-${id(n)}`));
  });

  it('daftar panjang tampil bertahap', () => {
    render(<Polis orders={Array.from({ length: 55 }, (_, i) => order(i + 1))} />);
    expect(baris()).toHaveLength(40);
    fireEvent.click(screen.getByRole('button', { name: 'Tampilkan lagi (15 tersisa)' }));
    expect(baris()).toHaveLength(55);
  });

  it('memilih baris membuka berkasnya di menu yang sama', () => {
    const buka = vi.fn();
    render(<Polis orders={orders} onBuka={buka} />);
    fireEvent.click(document.querySelector<HTMLButtonElement>(`[data-berkas="order-${id(5)}"]`)!);
    expect(buka).toHaveBeenCalledWith(`order-${id(5)}`);
    expect(screen.getByRole('article').getAttribute('aria-label')).toContain('SP-5');
    expect(screen.getByRole('button', { name: 'Setujui' })).toBeTruthy();
  });

  it('belum ada order: menjelaskan apa yang akan muncul', () => {
    render(<Polis orders={[]} />);
    expect(screen.getByText('Belum ada order polis')).toBeTruthy();
    expect(screen.queryByRole('searchbox')).toBeNull();
  });
});

const pengajuan = { id: id(20), client_id: id(9), company_name: 'PT Contoh', product_type: 'FLEET_MV', submission_data: { num_vehicles: 5 }, status: 'QUOTED', created_at: jamLalu(50), updated_at: jamLalu(5) } as unknown as SpB2BSubmission;
const tawaran = (n: number, p: Partial<SpB2BQuote> = {}) => ({
  id: id(n), submission_id: id(20), client_id: id(9), insurer_name: `Asuransi ${n}`, premium_amount: n * 1_000_000, status: 'PENDING', valid_until: hariLagi(5), created_at: jamLalu(5), ...p,
}) as unknown as SpB2BQuote;

const Klien: React.FC<{ menu: 'batches' | 'submissions' | 'quotes'; batches?: SpB2BBatch[]; submissions?: SpB2BSubmission[]; quotes?: SpB2BQuote[]; awal?: string; onNavigate?: (s: string) => void }> = ({ menu, batches = [], submissions = [], quotes = [], awal, onNavigate = () => {} }) => {
  const [buka, setBuka] = React.useState<string | null>(awal ?? null);
  return (
    <MenuB2B
      menu={menu} pantau={false} clientId={id(9)} perusahaan="PT Contoh" notifikasi={[]} buka={buka} onBuka={setBuka} onNavigate={onNavigate} lang={Language.ID}
      berkas={susunBerkasB2B({ batches, submissions, quotes, dokumen: [], notifikasi: [] }, 'b2b')} memuat={false} menyegarkan={false} gagal={null} onUlang={() => {}}
    />
  );
};

describe('Menu Penawaran di Portal B2B', () => {
  it('membandingkan penawaran berdampingan dan menandai yang paling hemat', () => {
    render(<Klien menu="quotes" submissions={[pengajuan]} quotes={[tawaran(41), tawaran(38), tawaran(30, { status: 'REJECTED' })]} awal={`pengajuan-${id(20)}`} />);
    const tabel = screen.getByRole('region', { name: 'Perbandingan penawaran' });
    expect(within(tabel).getAllByRole('columnheader').map((h) => h.textContent)).toEqual(expect.arrayContaining(['Asuransi 41', 'Asuransi 38', 'Asuransi 30']));
    expect(within(tabel).getAllByText('Paling hemat')).toHaveLength(1);
    expect(within(tabel).getByText('Paling hemat').closest('td')?.textContent).toContain('38.000.000');
  });

  it('pengajuan tanpa penawaran tidak ikut di menu ini, dan ada langkah berikutnya', () => {
    const pergi = vi.fn();
    render(<Klien menu="quotes" submissions={[pengajuan]} onNavigate={pergi} />);
    expect(screen.getByText('Belum ada penawaran')).toBeTruthy();
    fireEvent.click(screen.getAllByRole('button', { name: 'Ajuan baru' })[0]);
    expect(pergi).toHaveBeenCalledWith('new-single');
  });

  it('paling hemat hanya dari yang masih bisa dipilih, dan butuh pembanding', () => {
    expect(palingHemat([tawaran(41), tawaran(38), tawaran(10, { valid_until: hariLagi(-3) })])).toBe(id(38));
    expect(palingHemat([tawaran(41)])).toBeNull();
    expect(palingHemat([tawaran(41, { status: 'ACCEPTED' }), tawaran(38, { status: 'REJECTED' })])).toBe(id(38));
  });
});

describe('Daftar unit di berkas order', () => {
  const batch = { id: id(60), batch_number: 'B2B-60', client_id: id(9), company_name: 'PT Contoh', status: 'SUBMITTED', item_count: 8, total_amount: 40_000_000, created_at: jamLalu(3), updated_at: jamLalu(3) } as unknown as SpB2BBatch;
  const unit = (n: number, p: Partial<SpB2BBatchItem> = {}) => ({
    id: id(100 + n), row_no: n, nasabah_name: 'PT Contoh', make: 'Isuzu', model: 'Traga', model_year: 2022, plate_no: `B ${1000 + n} KXU`, coverage_type: 'COMPREHENSIVE', zone: 2,
    total_premium: 5_000_000, tenor_months: 12, depreciation_rate: 0, discount_amount: 0, vehicle_condition: 'BEKAS', flags: [], vehicle_photos: [], ...p,
  }) as unknown as SpB2BBatchItem;

  it('mencari pelat tanpa spasi dan menyaring unit yang bercatatan', async () => {
    rincian.mockResolvedValue({ batch, items: Array.from({ length: 8 }, (_, i) => unit(i + 1, i === 2 ? { flags: ['Umur kendaraan perlu diperiksa'] } : {})) });
    render(<Klien menu="batches" batches={[batch]} awal={`batch-${id(60)}`} />);
    fireEvent.change(await screen.findByRole('searchbox', { name: 'Cari unit' }), { target: { value: 'b1005' } });
    expect(document.querySelectorAll('.mj-unit')).toHaveLength(1);
    fireEvent.change(screen.getByRole('searchbox', { name: 'Cari unit' }), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: /^Ada catatan/ }));
    expect(document.querySelectorAll('.mj-unit')).toHaveLength(1);
    expect(screen.getByText('Umur kendaraan perlu diperiksa')).toBeTruthy();
  });
});

describe('Alamat berkas di dalam menu', () => {
  const b = `batch-${id(60)}`;
  it('Portal B2B', () => {
    expect(b2bAlamat('batches', b)).toBe(`/b2bapps/batches?berkas=${b}`);
    expect(b2bAlamat('dashboard', b)).toBe(`/b2bapps/berkas/${b}`);
    expect(b2bAlamat('payments', b)).toBe('/b2bapps/payments');
    expect(b2bAlamat('batches', '../admin')).toBe('/b2bapps/batches');
    expect(b2bBerkasFromLocation({ pathname: '/b2bapps/batches', search: `?berkas=${b}` })).toBe(b);
    expect(b2bBerkasFromLocation({ pathname: '/b2bapps/payments', search: `?berkas=${b}` })).toBeNull();
    expect(b2bBerkasFromLocation({ pathname: '/b2bapps/batches', search: '?berkas=<b>' })).toBeNull();
  });
  it('Portal Asuransi', () => {
    const berkas = `klaim-${id(4)}`;
    const url = tulisAlamatAsuransi({ hal: 'claims', berkas });
    expect(url).toBe(`/insurerapp?hal=klaim&berkas=${berkas}`);
    expect(bacaAlamatAsuransi(url.split('?')[1])).toEqual({ hal: 'claims', berkas });
    expect(tulisAlamatAsuransi({ hal: 'profile', berkas })).toBe('/insurerapp?hal=profil');
  });
});
