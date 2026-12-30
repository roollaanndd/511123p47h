// v2.86.0 — Meja kerja Portal B2B dan Portal Asuransi: daftar, berkas, aksi di
// tempat, kabar sesudahnya, keadaan kosong/gagal, dan alamat halaman.
import React from 'react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { Language } from '../../types';

const kirimKeputusan = vi.fn();
const kirimTawaran = vi.fn();
const dasbor = vi.fn();
vi.mock('../insurerService', async (asli) => ({
  ...(await asli<typeof import('../insurerService')>()),
  submitInsurerDecisionAuthed: (...a: unknown[]) => kirimKeputusan(...a),
  submitInsurerB2BDecision: (...a: unknown[]) => kirimTawaran(...a),
  listInsurerOrderDocuments: vi.fn().mockResolvedValue({ documents: [], policySignedUrl: null }),
  getInsurerDashboard: (...a: unknown[]) => dasbor(...a),
  listInsurerB2BSubmissions: vi.fn().mockResolvedValue([]),
  listInsurerBulkBatches: vi.fn().mockResolvedValue([]),
}));
vi.mock('../insurerClaims', async (asli) => ({ ...(await asli<typeof import('../insurerClaims')>()), listInsurerClaims: vi.fn().mockResolvedValue([]) }));
vi.mock('../../components/shared/PlatformBroadcastBanner', () => ({ default: () => null }));
const putusPenawaran = vi.fn();
vi.mock('../supabaseService', async (asli) => ({
  ...(await asli<typeof import('../supabaseService')>()),
  updateB2BQuoteStatus: (...a: unknown[]) => putusPenawaran(...a),
}));

import InsurerDashboard from '../../components/insurer/InsurerDashboard';
import InsurerPortal from '../../components/insurer/InsurerPortal';
import B2BDashboard from '../../components/b2b/B2BDashboard';
import { alamatTanpaToken, bacaAlamatAsuransi, tulisAlamatAsuransi } from '../../components/insurer/insurerRoutes';
import { susunBerkasAsuransi, susunBerkasB2B } from '../berkas';
import { listInsurerOrderDocuments, type InsurerB2BSubmissionAssignment, type InsurerOrder, type InsurerOrderDocument } from '../insurerService';
import type { SpB2BQuote, SpB2BSubmission } from '../supabaseService';

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const jamLalu = (n: number) => new Date(Date.now() - n * 3_600_000).toISOString();

const order = (n: number, p: Partial<InsurerOrder> = {}) => ({
  id: id(n), order_number: `SP-${n}`, client_name: `Klien ${n}`, product_name: 'Mobil', coverage_type: 'COMPREHENSIVE', sum_insured: 200_000_000,
  total_premium: 5_000_000, status: 'SUBMITTED', insurer_decision: null, created_at: jamLalu(n), ...p,
}) as unknown as InsurerOrder;

const Asuransi: React.FC<{ orders?: InsurerOrder[]; tugas?: InsurerB2BSubmissionAssignment[]; awal?: string | null; gagal?: string | null; onUlang?: () => void }> = ({ orders = [], tugas = [], awal = null, gagal = null, onUlang = () => {} }) => {
  const [buka, setBuka] = React.useState<string | null>(awal);
  const berkas = React.useMemo(() => susunBerkasAsuransi({ orders, tugas, batches: [], klaim: [] }), [orders, tugas]);
  return (
    <InsurerDashboard
      authToken="tok" nama="Asuransi Contoh" berkas={berkas} orders={orders} batches={[]} buka={buka} onBuka={setBuka}
      memuat={false} menyegarkan={false} gagal={gagal} diperbarui={null} onUlang={onUlang}
    />
  );
};

beforeEach(() => { vi.clearAllMocks(); sessionStorage.clear(); });

describe('Meja kerja: daftar dan berkas', () => {
  const orders = [order(30), order(2), order(3, { status: 'ISSUED', policy_number: 'POL-3', issued_at: jamLalu(1) })];

  it('mengelompokkan menurut giliran dan menghitung di satu tempat', () => {
    render(<Asuransi orders={orders} />);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('2 hal menunggu Anda');
    const anda = screen.getByRole('region', { name: 'Giliran Anda' });
    expect(within(anda).getAllByRole('button').map((b) => b.textContent)).toEqual([expect.stringContaining('Klien 30'), expect.stringContaining('Klien 2')]);
    expect(within(screen.getByRole('region', { name: 'Selesai' })).getAllByRole('button')).toHaveLength(1);
  });

  it('angka di kepala menyaring daftar, dan saringannya bisa dihapus', () => {
    render(<Asuransi orders={orders} />);
    fireEvent.click(screen.getByRole('button', { name: /^Lewat 24 jam/ }));
    expect(within(screen.getByRole('region', { name: 'Giliran Anda' })).getAllByRole('button')).toHaveLength(1);
    expect(screen.queryByRole('region', { name: 'Selesai' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Hapus saringan Lewat 24 jam' }));
    expect(screen.getByRole('region', { name: 'Selesai' })).toBeTruthy();
  });

  it('alamat berkas yang bukan milik akun ini memberi jalan kembali', () => {
    render(<Asuransi orders={orders} awal={`order-${id(99)}`} />);
    expect(screen.getByRole('alert').textContent).toContain('Berkas ini tidak bisa dibuka');
    fireEvent.click(screen.getByRole('button', { name: 'Kembali ke daftar' }));
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('keadaan kosong dan gagal punya tombol yang bekerja', () => {
    const ulang = vi.fn();
    const { unmount } = render(<Asuransi onUlang={ulang} />);
    fireEvent.click(screen.getByRole('button', { name: 'Periksa lagi' }));
    unmount();
    render(<Asuransi gagal="Periksa koneksi internet Anda, lalu coba lagi." onUlang={ulang} />);
    expect(screen.getByRole('alert').textContent).toContain('Periksa koneksi');
    fireEvent.click(screen.getByRole('button', { name: 'Coba lagi' }));
    expect(ulang).toHaveBeenCalledTimes(2);
  });
});

describe('Portal Asuransi: keputusan di dalam berkas', () => {
  it('menyetujui order butuh satu kepastian, lalu memberi kabar dan tugas berikutnya', async () => {
    kirimKeputusan.mockResolvedValue({});
    const ulang = vi.fn();
    render(<Asuransi orders={[order(1), order(2)]} awal={`order-${id(1)}`} onUlang={ulang} />);
    fireEvent.click(screen.getByRole('button', { name: 'Setujui' }));
    expect(kirimKeputusan).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Ya, setujui' }));
    await screen.findByText('Order disetujui');
    expect(kirimKeputusan).toHaveBeenCalledWith('tok', id(1), 'APPROVED', '');
    expect(ulang).toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: /^Berikutnya/ }));
    expect(screen.getByRole('article').getAttribute('aria-label')).toContain('SP-2');
  });

  it('menolak wajib beralasan, dan galat server tidak menghapus isian', async () => {
    kirimKeputusan.mockRejectedValue(new Error('order_decision_failed'));
    render(<Asuransi orders={[order(1)]} awal={`order-${id(1)}`} />);
    fireEvent.click(screen.getByRole('button', { name: 'Tolak' }));
    const tolak = screen.getByRole('button', { name: 'Ya, tolak order' }) as HTMLButtonElement;
    expect(tolak.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('Alasan penolakan'), { target: { value: 'Umur kendaraan di atas batas' } });
    fireEvent.click(tolak);
    expect((await screen.findByRole('alert')).textContent).toContain('Keputusan belum tersimpan');
    expect(screen.queryByText(/order_decision_failed/)).toBeNull();
    expect((screen.getByLabelText('Alasan penolakan') as HTMLTextAreaElement).value).toBe('Umur kendaraan di atas batas');
  });

  it('penawaran korporat diperiksa dulu sebelum terkirim', async () => {
    kirimTawaran.mockResolvedValue({});
    const tugas = {
      id: id(7), status: 'ASSIGNED', created_at: jamLalu(3), updated_at: jamLalu(3),
      submission: { id: id(8), company_name: 'PT Rantai Dingin', product_type: 'FLEET_MV', submission_data: { num_vehicles: 10 }, status: 'UNDER_REVIEW', created_at: jamLalu(5) },
    } as unknown as InsurerB2BSubmissionAssignment;
    render(<Asuransi tugas={[tugas]} awal={`pengajuan-${id(7)}`} />);
    fireEvent.click(screen.getByRole('button', { name: 'Buat penawaran' }));
    fireEvent.change(screen.getByLabelText(/Premi setahun/), { target: { value: '125000000' } });
    fireEvent.click(screen.getByRole('button', { name: 'Periksa lalu kirim' }));
    expect(kirimTawaran).not.toHaveBeenCalled();
    expect(screen.getByText(/12\.500\.000/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Kirim penawaran' }));
    await waitFor(() => expect(kirimTawaran).toHaveBeenCalledWith('tok', id(7), expect.objectContaining({ decision: 'QUOTE', premiumAmount: 125_000_000 })));
    expect(await screen.findByText(/Penawaran Rp.*terkirim/)).toBeTruthy();
  });
});

describe('Portal Asuransi: minta tambahan, dan order yang kembali setelah diperbaiki', () => {
  const mobil = { make: 'Toyota', model: 'Avanza', year: 2024 };
  const mitra = { agent_code: 'SP-7KQ2', order_source: 'MITRA' } as const;

  it('memilih jenis dan bagian yang difoto, lalu menulis catatannya', async () => {
    kirimKeputusan.mockResolvedValue({});
    render(<Asuransi orders={[order(1, { ...mitra, vehicle_details: mobil })]} awal={`order-${id(1)}`} />);
    fireEvent.click(screen.getByRole('button', { name: 'Minta tambahan' }));
    const kirim = screen.getByRole('button', { name: 'Kirim permintaan' }) as HTMLButtonElement;
    expect(kirim.disabled).toBe(true);
    expect(screen.queryByLabelText('Catatan untuk mitra')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Foto ulang' }));
    expect(screen.getByRole('button', { name: 'Foto ulang' }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'Nomor rangka' }));
    fireEvent.click(screen.getByRole('button', { name: 'Depan' }));
    fireEvent.change(screen.getByLabelText('Catatan untuk mitra'), { target: { value: 'abc' } });
    expect(kirim.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('Catatan untuk mitra'), { target: { value: 'Pelatnya belum terbaca' } });
    fireEvent.click(kirim);
    expect((await screen.findByText('Permintaan terkirim')).parentElement?.textContent).toContain('Hanya mitra dan SurePath');
    expect(kirimKeputusan).toHaveBeenCalledWith('tok', id(1), 'REQUEST_INFO', 'Pelatnya belum terbaca', { kind: 'RETAKE_PHOTO', slots: ['front', 'chassis'] });
  });

  it('permintaan dokumen tidak menanyakan bagian foto', async () => {
    kirimKeputusan.mockResolvedValue({});
    render(<Asuransi orders={[order(1, { ...mitra, vehicle_details: mobil })]} awal={`order-${id(1)}`} />);
    fireEvent.click(screen.getByRole('button', { name: 'Minta tambahan' }));
    fireEvent.click(screen.getByRole('button', { name: 'Foto tambahan' }));
    expect(screen.getByRole('button', { name: 'Depan' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Dokumen' }));
    expect(screen.queryByRole('button', { name: 'Depan' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Mohon lengkapi foto STNK yang masih berlaku.' }));
    fireEvent.click(screen.getByRole('button', { name: 'Kirim permintaan' }));
    await screen.findByText('Permintaan terkirim');
    expect(kirimKeputusan).toHaveBeenCalledWith('tok', id(1), 'REQUEST_INFO', 'Mohon lengkapi foto STNK yang masih berlaku.', { kind: 'DOCUMENT', slots: [] });
  });

  it('selagi menunggu, jenis, bagian dan catatannya tetap terbaca', () => {
    render(<Asuransi
      awal={`order-${id(1)}`}
      orders={[order(1, {
        ...mitra, status: 'UNDER_REVIEW', insurer_decision: 'REQUEST_INFO', insurer_decision_notes: 'Pelatnya belum terbaca', insurer_decision_at: jamLalu(1),
        vehicle_details: { ...mobil, insurer_request: { kind: 'RETAKE_PHOTO', slots: ['front', 'chassis'], at: jamLalu(1) } },
      })]}
    />);
    const panel = screen.getByRole('region', { name: 'Sekarang giliran mitra' });
    expect(panel.textContent).toContain('Foto ulang: Depan, Nomor rangka');
    expect(panel.textContent).toContain('Pelatnya belum terbaca');
    expect(within(panel).getByRole('button', { name: 'Putuskan sekarang' })).toBeTruthy();
  });

  it('order yang diperbaiki menunjukkan alasannya, yang berubah, dokumen barunya dan riwayatnya', async () => {
    const dok = (n: number, slot: string, created_at: string) => ({
      id: `dok-${n}`, doc_type: 'SURVEY_PHOTO', bucket: 'b', path: 'p', mime_type: 'image/jpeg', size_bytes: 1, meta: { slot }, created_at, signed_url: `https://contoh.test/${n}.jpg`,
    }) as InsurerOrderDocument;
    vi.mocked(listInsurerOrderDocuments).mockResolvedValueOnce({ documents: [dok(1, 'back', jamLalu(80)), dok(2, 'front', jamLalu(3))], policySignedUrl: null });
    render(<Asuransi
      awal={`order-${id(41)}`}
      orders={[order(41, {
        ...mitra, created_at: jamLalu(90), status: 'SUBMITTED',
        vehicle_details: {
          ...mobil,
          revisions: [{ no: 1, at: jamLalu(2), after: 'DECLINED', reason: 'Foto depan buram', decided_at: jamLalu(20), changed: ['Nomor rangka'], documents: 1, note: 'Sudah difoto ulang' }],
        },
      })]}
    />);
    expect(document.querySelector('.mj-brs')?.textContent).toContain('Sudah diperbaiki');
    const panel = screen.getByRole('region', { name: 'Order Klien 41 sudah diperbaiki' });
    for (const isi of ['Alasan Anda menolak', 'Foto depan buram', 'Nomor rangka', '1 foto atau dokumen', 'Catatan mitra', 'Sudah difoto ulang']) expect(panel.textContent).toContain(isi);
    fireEvent.click(screen.getByRole('tab', { name: 'Dokumen' }));
    await screen.findByText('Foto survei depan');
    const baris = Array.from(document.querySelectorAll('.mj-dok li')).map((li) => li.textContent ?? '');
    expect(baris[0]).toContain('Foto survei depan');
    expect(baris[0]).toContain('Baru, dikirim');
    expect(baris[1]).toContain('Foto survei belakang');
    expect(baris[1]).not.toContain('Baru, dikirim');
    fireEvent.click(screen.getByRole('tab', { name: 'Riwayat' }));
    expect(Array.from(document.querySelectorAll('.mj-wkt li')).map((li) => li.textContent)).toEqual([
      expect.stringContaining('Mitra SP-7KQ2Memperbaiki order dan mengirimnya lagi. Data: Nomor rangka. Kiriman baru: 1 foto atau dokumen. Catatan: Sudah difoto ulang'),
      expect.stringContaining('AndaMenolak order. Foto depan buram'),
      expect.stringContaining('Mitra SP-7KQ2Order dikirim.'),
    ]);
  });

  it('menolak memberi tahu bahwa order bisa diperbaiki, bukan bahwa keputusannya tidak bisa ditarik', async () => {
    kirimKeputusan.mockResolvedValue({});
    render(<Asuransi orders={[order(1, mitra)]} awal={`order-${id(1)}`} />);
    fireEvent.click(screen.getByRole('button', { name: 'Tolak' }));
    const panel = screen.getByRole('region', { name: 'Tolak order ini?' });
    expect(panel.textContent).toContain('bisa memperbaiki order ini dan mengirimnya lagi');
    expect(panel.textContent).not.toContain('tidak bisa ditarik');
    fireEvent.change(screen.getByLabelText('Alasan penolakan'), { target: { value: 'Umur kendaraan di atas batas' } });
    fireEvent.click(screen.getByRole('button', { name: 'Ya, tolak order' }));
    expect((await screen.findByText('Order ditolak')).parentElement?.textContent).toContain('hanya sampai ke mitra dan SurePath');
    expect(kirimKeputusan).toHaveBeenCalledWith('tok', id(1), 'DECLINED', 'Umur kendaraan di atas batas');
  });
});

describe('Portal B2B: penawaran diputuskan di dalam berkas', () => {
  const pengajuan = { id: id(20), client_id: id(9), company_name: 'PT Contoh', product_type: 'FLEET_MV', submission_data: { num_vehicles: 5 }, status: 'QUOTED', created_at: jamLalu(50), updated_at: jamLalu(5) } as unknown as SpB2BSubmission;
  const tawaran = { id: id(21), submission_id: id(20), client_id: id(9), insurer_name: 'Asuransi Contoh', premium_amount: 40_000_000, status: 'PENDING', valid_until: new Date(Date.now() + 5 * 86_400_000).toISOString(), created_at: jamLalu(5) } as unknown as SpB2BQuote;

  it('menerima penawaran butuh satu kepastian dan memuat ulang data', async () => {
    putusPenawaran.mockResolvedValue(true);
    const segarkan = vi.fn();
    const berkas = susunBerkasB2B({ batches: [], submissions: [pengajuan], quotes: [tawaran], dokumen: [], notifikasi: [] }, 'b2b');
    render(
      <B2BDashboard
        client={{ id: id(9), company_name: 'PT Contoh' }} berkas={berkas} bulkBatches={[]} notifikasi={[]} buka={berkas[0].id}
        onBuka={() => {}} onNavigate={() => {}} onRefresh={segarkan} lang={Language.ID}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Terima' }));
    expect(putusPenawaran).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Ya, terima' }));
    await screen.findByText('Penawaran diterima');
    expect(putusPenawaran).toHaveBeenCalledWith(id(21), 'ACCEPTED');
    expect(segarkan).toHaveBeenCalled();
  });
});

describe('Portal Asuransi: rangka', () => {
  beforeEach(() => {
    localStorage.setItem('SP_ONBOARDED_INSURER', '1');
    window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
  });

  it('membuka berkas dari alamat, dan menu mengganti alamatnya', async () => {
    dasbor.mockResolvedValue({ insurer: { id: 'i', name: 'Asuransi Contoh' }, orders: [order(1)], kpi: {}, b2b: { pendingBatches: 0, pendingSubmissions: 0 } });
    window.history.replaceState(null, '', `/insurerapp?berkas=order-${id(1)}`);
    render(<InsurerPortal authToken="tok" onLogout={() => {}} lang={Language.ID} />);
    expect((await screen.findByRole('article')).getAttribute('aria-label')).toContain('SP-1');
    fireEvent.click(screen.getAllByRole('button', { name: /^Profil/ })[0]);
    await waitFor(() => expect(window.location.search).toBe('?hal=profil'));
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    fireEvent.change(await screen.findByRole('combobox'), { target: { value: 'klien 1' } });
    fireEvent.keyDown(screen.getByRole('combobox'), { key: 'Enter' });
    await waitFor(() => expect(window.location.search).toBe(`?berkas=order-${id(1)}`));
  });

  it('sesi yang berakhir meminta masuk lagi, bukan sekadar "coba lagi"', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    dasbor.mockRejectedValue(new Error('Token expired'));
    window.history.replaceState(null, '', '/insurerapp?hal=klaim');
    render(<InsurerPortal authToken="tok" onLogout={() => {}} lang={Language.ID} />);
    expect((await screen.findByText('Sesi Anda sudah berakhir'))).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Masuk lagi' })).toBeTruthy();
    expect(window.location.search).toBe('?hal=klaim');
  });
});

describe('Alamat Portal Asuransi', () => {
  it('menu dan berkas bolak-balik ke alamatnya, tanpa token', () => {
    for (const hal of ['home', 'orders', 'batch', 'tawaran', 'claims', 'payments', 'profile'] as const) {
      const url = tulisAlamatAsuransi({ hal, berkas: null });
      expect(bacaAlamatAsuransi(url.split('?')[1] ?? '')).toEqual({ hal, berkas: null });
    }
    const berkas = `klaim-${id(4)}`;
    expect(tulisAlamatAsuransi({ hal: 'home', berkas })).toBe(`/insurerapp?berkas=${berkas}`);
    expect(alamatTanpaToken(`?token=rahasia&berkas=${berkas}`)).toBe(`/insurerapp?berkas=${berkas}`);
    expect(alamatTanpaToken('?token=rahasia&hal=klaim')).toBe('/insurerapp?hal=klaim');
    expect(alamatTanpaToken('?token=rahasia&berkas=../../admin')).toBe('/insurerapp');
  });

  it('gerbang masuk membuang token dari alamat tetapi tidak dari tujuannya', () => {
    const src = readFileSync(join(process.cwd(), 'src/app/routes/insurer.tsx'), 'utf8');
    expect(src).toContain("window.history.replaceState(null, '', alamatTanpaToken(window.location.search))");
  });
});
