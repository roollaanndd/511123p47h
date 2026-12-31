// v2.88.0 — menu tanpa berkas (Pembayaran, Dokumen, Kalender Armada, Analitik,
// Profil, Bantuan): keadaan gagal tidak menyamar sebagai kosong, saringannya
// bekerja, dan tiap barisnya membuka berkas yang benar.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { Language } from '../../types';

const m = vi.hoisted(() => ({
  bayar: vi.fn(), dokumen: vi.fn(), aktivitas: vi.fn(), perpanjangan: vi.fn(), order: vi.fn(),
  profil: vi.fn(), simpanProfil: vi.fn(), bayarAsuransi: vi.fn(), dasbor: vi.fn(), simpanAsuransi: vi.fn(),
}));
vi.mock('../b2bBulk', async (asli) => ({
  ...(await asli<typeof import('../b2bBulk')>()),
  getMyB2BPayments: m.bayar, getMyB2BBatchesWithDocuments: m.dokumen, getMyB2BActivity: m.aktivitas, getMyB2BFleetRenewals: m.perpanjangan,
}));
vi.mock('../supabaseService', async (asli) => ({
  ...(await asli<typeof import('../supabaseService')>()),
  getMyB2BFleetRenewals: m.perpanjangan, getCustomerOrders: m.order, getB2BProfile: m.profil, updateB2BProfile: m.simpanProfil,
}));
vi.mock('../insurerService', async (asli) => ({
  ...(await asli<typeof import('../insurerService')>()),
  listInsurerPayments: m.bayarAsuransi, getInsurerDashboard: m.dasbor, updateInsurerProfile: m.simpanAsuransi,
}));

import B2BAnalytics from '../../components/b2b/B2BAnalytics';
import B2BAuditLog from '../../components/b2b/B2BAuditLog';
import B2BDocuments from '../../components/b2b/B2BDocuments';
import B2BFaq from '../../components/b2b/B2BFaq';
import B2BFleetCalendar from '../../components/b2b/B2BFleetCalendar';
import B2BPayments from '../../components/b2b/B2BPayments';
import B2BProfile from '../../components/b2b/B2BProfile';
import InsurerPayments from '../../components/insurer/InsurerPayments';
import InsurerProfile from '../../components/insurer/InsurerProfile';
import { coverageValue } from '../../components/b2b/meja/labelPengajuan';
import { susunBerkasAsuransi } from '../berkas';
import type { InsurerBulkBatch, InsurerOrder } from '../insurerService';
import type { SpB2BBatch } from '../b2bBulk';

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const hari = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString();
const judulBaris = () => Array.from(document.querySelectorAll('.mj-brs b')).map((b) => b.textContent);

beforeEach(() => {
  vi.clearAllMocks(); sessionStorage.clear();
  m.order.mockResolvedValue([]); m.perpanjangan.mockResolvedValue([]);
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe('Portal B2B: Pembayaran', () => {
  const tagihan = (n: number, status: string, p: Record<string, unknown> = {}) => ({
    id: id(n), batch_id: id(100 + n), order_id: null, invoice_url: `https://bayar.contoh.id/${n}`, status, paid_amount: n * 1_000_000,
    created_at: hari(-n), paid_at: status === 'PAID' ? hari(-n) : null, expired_at: null, _kind: 'batch', _title: `ORD-${n}`, _subtitle: `${n} unit`, ...p,
  });

  it('tagihan yang harus dibayar di atas, dan barisnya membuka order-nya', async () => {
    m.bayar.mockResolvedValue([tagihan(3, 'PAID'), tagihan(5, 'PENDING'), tagihan(7, 'PENDING', { invoice_url: 'javascript:alert(1)' })]);
    const buka = vi.fn();
    render(<B2BPayments lang={Language.ID} onBerkas={buka} />);
    await screen.findByText('ORD-5');
    expect(judulBaris().slice(0, 2).sort()).toEqual(['ORD-5', 'ORD-7']);
    // Tautan yang bukan https tidak pernah menjadi tombol bayar.
    expect(screen.getAllByRole('link', { name: /Bayar/ }).map((a) => a.getAttribute('href'))).toEqual(['https://bayar.contoh.id/5']);
    fireEvent.click(screen.getByText('ORD-3'));
    expect(buka).toHaveBeenCalledWith(`batch-${id(103)}`);
    const ringkas = screen.getByRole('group', { name: 'Ringkasan pembayaran' });
    fireEvent.click(within(ringkas).getByRole('button', { name: /Sudah dibayar/ }));
    expect(judulBaris()).toEqual(['ORD-3']);
  });

  it('gagal memuat tidak ditulis sebagai belum ada tagihan, dan bisa dicoba lagi', async () => {
    m.bayar.mockRejectedValueOnce(new Error('x')).mockResolvedValue([]);
    render(<B2BPayments lang={Language.ID} />);
    expect(await screen.findByText('Pembayaran belum bisa dimuat')).toBeTruthy();
    expect(screen.queryByText('Belum ada tagihan')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Coba lagi' }));
    expect(await screen.findByText('Belum ada tagihan')).toBeTruthy();
  });
});

describe('Portal B2B: Dokumen, Riwayat, dan Kalender Armada', () => {
  const batch = (n: number, p: Partial<SpB2BBatch>) => ({
    id: id(n), batch_number: `ORD-${n}`, status: 'PAID', item_count: 4, total_amount: 9_000_000, insurer_name: 'Asuransi Contoh', master_policy_number: null,
    master_policy_document_url: null, created_at: hari(-9), updated_at: hari(-2), issued_at: null, ...p,
  }) as unknown as SpB2BBatch;

  it('hanya polis yang sudah terbit yang bisa diunduh', async () => {
    m.dokumen.mockResolvedValue([batch(1, {}), batch(2, { status: 'ISSUED', master_policy_number: 'POL-2', master_policy_document_url: 'polis/2.pdf', issued_at: hari(-1) }), batch(3, { status: 'CANCELLED' })]);
    render(<B2BDocuments lang={Language.ID} />);
    expect(await screen.findByRole('button', { name: 'Unduh polis POL-2' })).toBeTruthy();
    expect(screen.getAllByRole('button', { name: /^Unduh polis/ })).toHaveLength(1);
    expect(screen.getByText('Polis sedang diterbitkan')).toBeTruthy();
    expect(screen.queryByText('ORD-3')).toBeNull();
  });

  it('riwayat menyebut pelaku tanpa nama staf dan membuka order-nya', async () => {
    m.aktivitas.mockResolvedValue([{ id: 'a', created_at: hari(0), client_id: null, actor_role: 'ADMIN', actor_email: 'staf@contoh.id', batch_id: id(4), batch_number: 'ORD-4', action: 'bulk_paid', summary: 'Pembayaran ORD-4 masuk', detail: null, ip: null, user_agent: null }]);
    const buka = vi.fn();
    render(<B2BAuditLog lang={Language.ID} onBerkas={buka} />);
    fireEvent.click(await screen.findByText('Pembayaran diterima'));
    expect(buka).toHaveBeenCalledWith(`batch-${id(4)}`);
    expect(screen.getByText('SurePath')).toBeTruthy();
    expect(document.body.textContent).not.toContain('staf@contoh.id');
  });

  it('kalender mengurutkan dari yang paling dekat dan menyaring 30 hari ke depan', async () => {
    const unit = (n: number, sisa: number) => ({ id: id(n), batch_id: id(50), batch_number: 'ORD-50', row_no: n, nasabah_name: 'PT Contoh', plate_no: `B ${n} CD`, make: 'Isuzu', model: 'Traga', coverage_end_date: hari(sisa), days_remaining: sisa, urgency: sisa <= 7 ? 'CRITICAL' : sisa <= 30 ? 'SOON' : 'PLANNED' });
    m.perpanjangan.mockResolvedValue([unit(1, 80), unit(2, 5), unit(3, 25)]);
    const buka = vi.fn();
    render(<B2BFleetCalendar lang={Language.ID} clientId={id(9)} unitArmada={24} onBerkas={buka} />);
    await screen.findByText('B 2 CD');
    expect(judulBaris()).toEqual(['B 2 CD', 'B 3 CD', 'B 1 CD']);
    fireEvent.click(within(screen.getByRole('group', { name: 'Ringkasan armada' })).getByRole('button', { name: /Berakhir dalam 30 hari/ }));
    expect(judulBaris()).toEqual(['B 2 CD', 'B 3 CD']);
    fireEvent.click(screen.getByText('B 2 CD'));
    expect(buka).toHaveBeenCalledWith(`batch-${id(50)}`);
  });

  it('analitik: memilih bulan menampilkan order bulan itu', () => {
    const kini = new Date();
    const bulanLalu = new Date(kini.getFullYear(), kini.getMonth() - 1, 12).toISOString();
    const buka = vi.fn();
    render(
      <B2BAnalytics
        lang={Language.ID} submissions={[]} quotes={[]} onBerkas={buka}
        bulkBatches={[batch(1, { status: 'ISSUED', issued_at: kini.toISOString() }), batch(2, { status: 'ISSUED', issued_at: bulanLalu, total_amount: 3_000_000 }), batch(3, { status: 'INVOICED' })]}
      />,
    );
    const grafik = screen.getByRole('group', { name: 'Premi per bulan' });
    const tombol = within(grafik).getAllByRole('button');
    expect(tombol).toHaveLength(12);
    expect(tombol[11].getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(tombol[10]);
    expect(document.querySelectorAll('.mj-brs')).toHaveLength(1);
    fireEvent.click(document.querySelector('.mj-brs') as HTMLElement);
    expect(buka).toHaveBeenCalledWith(`batch-${id(2)}`);
  });
});

describe('Portal B2B: Profil dan Bantuan', () => {
  const klien = { name: 'Dina', email: 'dina@contoh.id', company_name: 'PT Contoh', role: 'B2B_CLIENT' };

  it('formulir tidak tampil bila profil gagal dimuat, supaya isinya tidak tertimpa kosong', async () => {
    m.profil.mockRejectedValue(new Error('x'));
    render(<B2BProfile client={klien} clientId={id(1)} lang={Language.ID} onLogout={() => {}} />);
    expect(await screen.findByText('Profil belum bisa dimuat')).toBeTruthy();
    expect(screen.queryByLabelText('Nama perusahaan')).toBeNull();
  });

  it('simpan baru bisa dipilih setelah ada yang berubah', async () => {
    m.profil.mockResolvedValue({ id: id(1), ...klien, phone: '0812', company_reg_no: 'NIB-1', company_industry: 'Logistik' });
    m.simpanProfil.mockResolvedValue(true);
    render(<B2BProfile client={klien} clientId={id(1)} lang={Language.ID} onLogout={() => {}} />);
    const nama = await screen.findByLabelText('Nama perusahaan');
    const simpan = screen.getByRole('button', { name: 'Simpan perubahan' }) as HTMLButtonElement;
    expect(simpan.disabled).toBe(true);
    fireEvent.change(nama, { target: { value: 'PT Contoh Baru' } });
    expect(screen.getByText('Ada perubahan yang belum disimpan')).toBeTruthy();
    fireEvent.click(simpan);
    await waitFor(() => expect(m.simpanProfil).toHaveBeenCalledWith(id(1), { name: 'Dina', phone: '0812', company_name: 'PT Contoh Baru', company_reg_no: 'NIB-1', company_industry: 'Logistik' }));
    await waitFor(() => expect(simpan.disabled).toBe(true));
  });

  it('bantuan bisa dicari, dan jawabannya membuka menunya', () => {
    const pindah = vi.fn();
    render(<B2BFaq lang={Language.ID} onNavigate={pindah} />);
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'excel' } });
    fireEvent.click(screen.getByRole('button', { name: 'Bagaimana memasukkan banyak kendaraan sekaligus?' }));
    fireEvent.click(screen.getByRole('button', { name: 'Unggah banyak kendaraan' }));
    expect(pindah).toHaveBeenCalledWith('new-bulk');
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'zzz' } });
    expect(screen.getByText('Tidak ada jawaban dengan kata itu')).toBeTruthy();
  });

  it('jaminan ya atau tidak dibaca sebagai kalimat', () => {
    expect(coverageValue('melahirkan', true)).toBe('Termasuk');
    expect(coverageValue('melahirkan', false, Language.EN)).toBe('Not included');
  });
});

describe('Portal Asuransi: Pembayaran dan Profil', () => {
  const order = { id: id(1), order_number: 'SP-1', client_name: 'Budi', product_name: 'Mobil', status: 'APPROVED', insurer_decision: 'APPROVED', created_at: hari(-3) } as unknown as InsurerOrder;
  const armada = { id: id(2), batch_number: 'B2B-2', company_name: 'PT Contoh', item_count: 11, total_amount: 40_000_000, status: 'PAID', master_policy_number: null, master_policy_signed_url: null, created_at: hari(-2) } as InsurerBulkBatch;
  const bayaran = [
    { id: 'p1', order_id: id(1), order_number: 'SP-1', client_name: 'Budi', product_name: 'Mobil', total_premium: 6_000_000, amount: 6_000_000, currency: 'IDR', status: 'PAID', payment_method: 'VIRTUAL_ACCOUNT', payment_channel: 'BCA', paid_amount: 6_000_000, paid_at: hari(-1), created_at: hari(-3), updated_at: null },
    { id: 'p2', order_id: id(8), order_number: 'SP-8', client_name: 'Sari', product_name: 'Mobil', total_premium: 5_000_000, amount: 5_000_000, currency: 'IDR', status: 'PENDING', payment_method: null, payment_channel: null, paid_amount: null, paid_at: null, created_at: hari(-1), updated_at: null },
  ];
  const berkas = susunBerkasAsuransi({ orders: [order], tugas: [], batches: [armada], klaim: [] });

  it('armada B2B yang sudah dibayar ikut tampil, dan barisnya membuka berkasnya', async () => {
    m.bayarAsuransi.mockResolvedValue(bayaran);
    const buka = vi.fn();
    render(<InsurerPayments authToken="tok" refreshTick={0} batches={[armada]} berkas={berkas} onBerkas={buka} />);
    fireEvent.click(await screen.findByText('Budi'));
    expect(buka).toHaveBeenCalledWith(`order-${id(1)}`);
    fireEvent.click(screen.getByText('PT Contoh'));
    expect(buka).toHaveBeenCalledWith(`batch-${id(2)}`);
    // Order yang berkasnya tidak ada di portal ini tidak pura-pura bisa dibuka.
    expect(screen.getByText('Sari').closest('button')).toBeNull();
    expect(document.body.textContent).toContain('Virtual account BCA');
    expect(document.body.textContent).not.toMatch(/PENDING|VIRTUAL_ACCOUNT/);
  });

  it('nominal bisa disembunyikan di seluruh halaman', async () => {
    m.bayarAsuransi.mockResolvedValue(bayaran);
    render(<InsurerPayments authToken="tok" refreshTick={0} batches={[armada]} berkas={berkas} onBerkas={() => {}} />);
    await screen.findByText('Budi');
    fireEvent.click(screen.getByRole('button', { name: 'Sembunyikan nominal' }));
    expect(document.body.textContent).not.toMatch(/Rp \d/);
  });

  it('profil gagal dimuat tidak menampilkan formulir kosong', async () => {
    m.dasbor.mockRejectedValue(new Error('x'));
    render(<InsurerProfile authToken="tok" onLogout={() => {}} insurerName="Asuransi Contoh" darkMode={false} onToggleDark={() => {}} />);
    expect(await screen.findByText('Profil belum bisa dimuat')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Simpan perubahan' })).toBeNull();
  });

  it('menyimpan profil merapikan keunggulan yang kosong', async () => {
    const profil = { id: id(3), name: 'Asuransi Contoh', description: 'Lama', highlight_bullets: ['Derek 24 jam'], logo_url: null, pic_name: 'Rina', pic_email: 'rina@contoh.id', pic_phone: '0813' };
    m.dasbor.mockResolvedValue({ insurer: profil, orders: [], token_expires_at: hari(7) });
    m.simpanAsuransi.mockImplementation(async (_t: string, x: Record<string, unknown>) => ({ ...profil, ...x }));
    render(<InsurerProfile authToken="tok" onLogout={() => {}} insurerName="Asuransi Contoh" darkMode={false} onToggleDark={() => {}} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Tambah keunggulan' }));
    fireEvent.change(screen.getByRole('textbox', { name: /Info singkat/ }), { target: { value: '  Bengkel di 34 provinsi ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Simpan perubahan' }));
    await waitFor(() => expect(m.simpanAsuransi).toHaveBeenCalledWith('tok', {
      description: 'Bengkel di 34 provinsi', highlight_bullets: ['Derek 24 jam'], pic_name: 'Rina', pic_email: 'rina@contoh.id', pic_phone: '0813',
    }));
  });
});
