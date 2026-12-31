// v2.90.0 — menu Klaim di Portal B2B: lapor klaim empat langkah, jawab
// permintaan asuransi di tempat, dan keadaan saat server belum mendukungnya.
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { Language } from '../../types';
import type { B2BClaim, B2BClaimUnit } from '../b2bClaims';

const layanan = vi.hoisted(() => ({
  getB2BClaimUnits: vi.fn(), submitB2BClaim: vi.fn(), answerB2BClaim: vi.fn(), getB2BClaimPhotos: vi.fn(), unggahFotoKlaim: vi.fn(), periksaFotoKlaim: vi.fn(),
}));
vi.mock('../b2bClaims', async (asli) => ({ ...(await asli<typeof import('../b2bClaims')>()), ...layanan }));

import LaporKlaim from '../../components/b2b/meja/LaporKlaim';
import MenuB2B from '../../components/b2b/meja/MenuB2B';
import { KonteksLapor } from '../../components/b2b/meja/konteksKlaim';
import { b2bAlamat, b2bBerkasFromLocation } from '../../components/b2b/b2bRoutes';
import { susunBerkasB2B } from '../berkas';

const ID = '00000000-0000-4000-8000-0000000000c1';
const unit = (n: number, p: Partial<B2BClaimUnit> = {}): B2BClaimUnit => ({
  id: `u${n}`, batch_id: 'x1', batch_number: 'B2B-0001', insurer_name: 'OONA', policy_number: 'MP-9', row_no: n, nama: `Nama ${n}`,
  pelat: `B ${9000 + n} KXA`, kendaraan: 'Toyota Avanza 2024', mulai: '2026-01-01', akhir: '2099-01-01', ...p,
});
const klaim = (p: Partial<B2BClaim> = {}): B2BClaim => ({
  id: ID, claim_number: 'CLM-1', claim_type: 'TABRAKAN', status: 'UNDER_REVIEW', incident_date: '2026-12-20', location: 'Tol Cikampek', chronology: 'Mobil ditabrak dari belakang.',
  amount_estimated: 5_000_000, amount_approved: null, adjuster_notes: 'Kirim foto STNK', photo_count: 1, created_at: '2026-12-21T00:00:00Z', updated_at: '2026-12-22T00:00:00Z',
  batch_id: 'x1', batch_number: 'B2B-0001', company_name: 'PT Contoh', insurer_name: 'OONA', di_asuransi: true, policy_number: 'MP-9', unit: unit(1), ...p,
});

const Menu: React.FC<{ daftar?: B2BClaim[]; aktif?: boolean; lapor?: () => void; onUlang?: () => void }> = ({ daftar = [], aktif = true, lapor, onUlang = () => {} }) => {
  const [buka, setBuka] = React.useState<string | null>(null);
  const berkas = React.useMemo(() => susunBerkasB2B({ batches: [], submissions: [], quotes: [], dokumen: [], notifikasi: [], klaim: daftar }, 'b2b'), [daftar]);
  return (
    <KonteksLapor.Provider value={lapor ?? null}>
      <MenuB2B
        menu="claims" pantau={false} clientId="c1" perusahaan="PT Contoh" berkas={berkas} notifikasi={[]} buka={buka} onBuka={setBuka}
        onNavigate={() => {}} lang={Language.ID} memuat={false} menyegarkan={false} gagal={null} onUlang={onUlang} klaimAktif={aktif}
      />
    </KonteksLapor.Provider>
  );
};

beforeEach(() => {
  vi.clearAllMocks();
  layanan.getB2BClaimUnits.mockResolvedValue({ units: [unit(1), unit(2)], lengkap: true });
  layanan.getB2BClaimPhotos.mockResolvedValue([]);
  layanan.periksaFotoKlaim.mockResolvedValue(null);
});

describe('menu Klaim', () => {
  it('server lama: tidak ada tombol lapor, dan jalannya lewat email selama WhatsApp SurePath dimatikan', () => {
    render(<Menu aktif={false} />);
    expect(screen.queryByRole('button', { name: 'Lapor klaim' })).toBeNull();
    expect(screen.queryByRole('link', { name: /WhatsApp/ })).toBeNull();
    const email = screen.getByRole('link', { name: 'Lapor lewat email' }).getAttribute('href') ?? '';
    expect(email).toMatch(/^mailto:halo@myinsurepath\.com\?subject=Lapor%20klaim/);
  });

  it('server baru dan masih kosong: tombolnya membuka formulir', () => {
    const lapor = vi.fn();
    render(<Menu lapor={lapor} />);
    expect(screen.getByRole('heading', { name: 'Belum ada klaim' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Lapor klaim' }));
    expect(lapor).toHaveBeenCalledWith({});
  });

  it('permintaan asuransi dijawab di tempat', async () => {
    layanan.answerB2BClaim.mockResolvedValue(klaim({ adjuster_notes: null }));
    const daftar = [klaim()];
    const onUlang = vi.fn();
    render(<Menu daftar={daftar} lapor={() => {}} onUlang={onUlang} />);
    fireEvent.click(document.querySelector('.mj-brs')!);
    expect(screen.getByRole('heading', { name: 'OONA butuh jawaban Anda' })).toBeTruthy();
    const kirim = screen.getByRole('button', { name: 'Kirim jawaban' }) as HTMLButtonElement;
    expect(kirim.disabled).toBe(true);
    fireEvent.change(screen.getByRole('textbox', { name: /^Jawaban Anda/ }), { target: { value: 'STNK menyusul besok' } });
    fireEvent.click(kirim);
    await waitFor(() => expect(layanan.answerB2BClaim).toHaveBeenCalledWith(ID, 'STNK menyusul besok', []));
    await waitFor(() => expect(onUlang).toHaveBeenCalled());
  });

  it('alamat klaim yang terbuka bisa dibagikan', () => {
    expect(b2bAlamat('claims', `klaim-${ID}`)).toBe(`/b2bapps/claims?berkas=klaim-${ID}`);
    expect(b2bBerkasFromLocation({ pathname: '/b2bapps/claims', search: `?berkas=klaim-${ID}` })).toBe(`klaim-${ID}`);
  });
});

describe('lapor klaim', () => {
  const lanjut = () => fireEvent.click(screen.getByRole('button', { name: /^(Lanjut|Lewati foto)$/ }));

  it('pilih unit, isi kejadian, lewati foto untuk pencurian, periksa, lalu kirim', async () => {
    const terkirim = vi.fn();
    layanan.submitB2BClaim.mockResolvedValue(klaim({ status: 'SUBMITTED' }));
    render(<LaporKlaim buka tujuan={{}} bahasa={Language.ID} onTutup={() => {}} onTerkirim={terkirim} />);
    const pilihan = await screen.findByRole('radio', { name: /B 9002 KXA/ });
    expect((screen.getByRole('button', { name: 'Lanjut' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(pilihan);
    lanjut();

    // Lanjut tanpa mengisi: setiap kolom memberi tahu apa yang kurang.
    lanjut();
    expect(screen.getAllByRole('alert').length).toBe(4);
    fireEvent.click(screen.getByRole('button', { name: 'Pencurian' }));
    fireEvent.change(screen.getByLabelText('Tanggal kejadian'), { target: { value: '2026-02-01' } });
    fireEvent.change(screen.getByLabelText(/^Lokasi kejadian/), { target: { value: 'Parkiran kantor' } });
    fireEvent.change(screen.getByLabelText(/^Ceritakan kejadiannya/), { target: { value: 'Mobil hilang dari parkiran kantor pada malam hari.' } });
    expect(screen.queryAllByRole('alert')).toHaveLength(0);
    lanjut();
    lanjut();

    const lembar = screen.getByRole('dialog', { name: 'Lapor klaim' });
    expect(within(lembar).getByText('B 9002 KXA, Toyota Avanza 2024')).toBeTruthy();
    fireEvent.click(within(lembar).getByRole('button', { name: 'Kirim klaim' }));
    await waitFor(() => expect(terkirim).toHaveBeenCalled());
    const [u, isian, foto] = layanan.submitB2BClaim.mock.calls[0];
    expect(u.id).toBe('u2');
    expect(isian).toMatchObject({ jenis: 'PENCURIAN', tanggal: '2026-02-01', lokasi: 'Parkiran kantor', perkiraan: null });
    expect(foto).toEqual([]);
  });

  it('dari satu unit di order: unitnya sudah terpilih', async () => {
    render(<LaporKlaim buka tujuan={{ batchId: 'x1', itemId: 'u1', nomor: 'B2B-0001' }} bahasa={Language.ID} onTutup={() => {}} onTerkirim={() => {}} />);
    expect(await screen.findByText('Apa yang terjadi?')).toBeTruthy();
    expect(screen.getByText('B 9001 KXA')).toBeTruthy();
    expect(layanan.getB2BClaimUnits).toHaveBeenCalledWith({ batchId: 'x1' });
  });

  it('armada tanpa polis terbit mendapat penjelasan, bukan daftar kosong', async () => {
    layanan.getB2BClaimUnits.mockResolvedValue({ units: [], lengkap: true });
    render(<LaporKlaim buka tujuan={{}} bahasa={Language.ID} onTutup={() => {}} onTerkirim={() => {}} />);
    expect(await screen.findByText('Belum ada unit yang polisnya terbit')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Mengerti' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Lanjut' })).toBeNull();
  });
});
