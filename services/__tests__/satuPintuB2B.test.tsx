// v2.110.0 — Portal B2B: satu pintu "Buat pengajuan", rel menu sepuluh baris,
// dan draf order satu kendaraan yang tidak pernah memuat data pribadi.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Language } from '../../types';

vi.mock('../supabaseService', async (asli) => ({
  ...(await asli<typeof import('../supabaseService')>()),
  listActiveInsurers: vi.fn().mockResolvedValue([]),
  listActiveB2BPlans: vi.fn().mockResolvedValue([]),
  listPurchasableInsurerProducts: vi.fn().mockResolvedValue([]),
  getActiveOjkRateSet: vi.fn().mockResolvedValue(null),
}));

import B2BBuat from '../../components/b2b/B2BBuat';
import B2BNewSubmission from '../../components/b2b/B2BNewSubmission';
import B2BUnitOrder from '../../components/b2b/B2BUnitOrder';
import { ToastProvider } from '../../components/ui/Toast';
import { B2B_SECTIONS, b2bPathForSection, b2bSectionFromPath } from '../../components/b2b/b2bRoutes';
import { indukMenuB2B, PILIHAN_BUAT, produkDariTujuan, serumpunB2B, SERUMPUN_B2B, tujuanAjukanLagi } from '../../components/b2b/menuB2B';
import { B2B_ORDER_DRAFT_DAYS, clearB2BOrderDraft, loadB2BOrderDraft, saveB2BOrderDraft } from '../b2bOrderDraft';
import type { Berkas } from '../berkas';

const ROOT = join(__dirname, '..', '..');
const portal = readFileSync(join(ROOT, 'components/b2b/B2BPortal.tsx'), 'utf8');
const KLIEN = 'klien-contoh';
const HARI = 86_400_000;
const nanti = (hari: number) => new Date(Date.now() + 7 * 3600_000 + hari * HARI).toISOString().slice(0, 10);

beforeEach(() => { localStorage.clear(); sessionStorage.clear(); });
afterEach(cleanup);

describe('Susunan menu Portal B2B', () => {
  // Baris rel dibaca dari sumbernya: yang dijaga adalah jumlah dan jangkauannya.
  const blok = portal.slice(portal.indexOf('const nav: B2BNavItem[]'), portal.indexOf('const mobileTabs'));
  const rel = [...blok.matchAll(/\{ id: '([a-z-]+)'/g)].map((m) => m[1]);

  it('rel menu tinggal sepuluh baris, dengan satu pintu untuk membuat pengajuan', () => {
    expect(rel).toEqual(['dashboard', 'fleet', 'analytics', 'new', 'batches', 'claims', 'payments', 'documents', 'faq', 'profile']);
    expect(rel.filter((id) => id.startsWith('new'))).toEqual(['new']);
  });

  it('setiap halaman tetap beralamat, punya baris rel yang menyala, dan bisa dicari', () => {
    const lewatPintu = PILIHAN_BUAT.map((x) => x.tuju.split(':')[0]);
    const lewatSerumpun = SERUMPUN_B2B.flatMap((s) => s.isi.map((a) => a.id as string));
    for (const s of B2B_SECTIONS) {
      expect(b2bSectionFromPath(b2bPathForSection(s)), s).toBe(s);
      expect(rel, s).toContain(indukMenuB2B(s));
      expect(rel.includes(s) || lewatPintu.includes(s) || lewatSerumpun.includes(s), s).toBe(true);
    }
    // Daftar pencarian memuat rel, pintu, dan halaman serumpun.
    expect(portal).toMatch(/const menuCari[\s\S]{0,700}nav\.map[\s\S]{0,300}PILIHAN_BUAT\.map[\s\S]{0,300}SERUMPUN_B2B\.flatMap/);
  });

  it('halaman serumpun berbagi satu baris, dan yang pertama adalah baris relnya', () => {
    expect(serumpunB2B('quotes')?.isi.map((a) => a.id)).toEqual(['batches', 'submissions', 'quotes']);
    expect(serumpunB2B('workshops')?.isi.map((a) => a.id)).toEqual(['claims', 'workshops']);
    expect(serumpunB2B('audit')?.isi.map((a) => a.id)).toEqual(['profile', 'audit']);
    expect(serumpunB2B('payments')).toBeNull();
    for (const s of SERUMPUN_B2B) expect(rel).toContain(s.isi[0].id);
  });

  it('formulir pengajuan hanya mengenal tiga produknya', () => {
    expect(produkDariTujuan('new-single:BONDING')).toBe('BONDING');
    expect(produkDariTujuan('new-single:<script>')).toBeNull();
    expect(produkDariTujuan('new-single')).toBeNull();
    const berkas = (product_type?: string) => ({ sumber: { pengajuan: { product_type } } }) as unknown as Berkas;
    expect(tujuanAjukanLagi(berkas('GROUP_HEALTH'))).toBe('new-single:GROUP_HEALTH');
    expect(tujuanAjukanLagi(berkas('LAIN'))).toBe('new');
    expect(tujuanAjukanLagi({ sumber: {} } as unknown as Berkas)).toBe('new');
  });
});

describe('Halaman Buat pengajuan', () => {
  const buka = () => {
    const onNavigate = vi.fn(); const onLanjutkan = vi.fn();
    render(<B2BBuat clientId={KLIEN} lang={Language.ID} onNavigate={onNavigate} onLanjutkan={onLanjutkan} />);
    return { onNavigate, onLanjutkan };
  };

  it('enam pilihan, masing-masing membuka formulirnya sendiri', () => {
    const { onNavigate } = buka();
    expect(screen.getByRole('heading', { name: 'Buat pengajuan' })).toBeTruthy();
    const tujuan: Array<[RegExp, string]> = [
      [/Satu kendaraan/, 'new-unit'], [/Banyak kendaraan/, 'new-bulk'], [/Armada dengan syarat khusus/, 'new-single:FLEET_MV'],
      [/Hitung premi dulu/, 'new-quote'], [/Jaminan proyek/, 'new-single:BONDING'], [/Kesehatan karyawan/, 'new-single:GROUP_HEALTH'],
    ];
    expect(tujuan).toHaveLength(PILIHAN_BUAT.length);
    for (const [nama, tuju] of tujuan) {
      fireEvent.click(screen.getByRole('button', { name: nama }));
      expect(onNavigate).toHaveBeenLastCalledWith(tuju);
    }
    expect(screen.queryByText('Lanjutkan yang tersimpan')).toBeNull();
  });

  it('order yang tersimpan bisa dilanjutkan atau dihapus', () => {
    saveB2BOrderDraft(KLIEN, { make: 'Toyota', model: 'Avanza', modelYear: '2024' });
    const { onLanjutkan } = buka();
    fireEvent.click(screen.getByRole('button', { name: /Toyota Avanza 2024/ }));
    expect(onLanjutkan).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Hapus order tersimpan' }));
    expect(screen.queryByText('Lanjutkan yang tersimpan')).toBeNull();
    expect(loadB2BOrderDraft(KLIEN)).toBeNull();
  });
});

describe('Draf order di perangkat', () => {
  it('tidak pernah menulis nama, nomor polisi, atau wilayah ke penyimpanan perangkat', () => {
    expect(saveB2BOrderDraft(KLIEN, { make: 'Honda', plateNo: 'B 1234 XYZ', regionText: 'Jakarta Selatan', nasabahName: 'Budi Contoh', otr: '200000000' })).toBe(true);
    const mentah = JSON.stringify(Object.entries(localStorage));
    expect(mentah).toContain('Honda');
    expect(mentah).not.toMatch(/Budi Contoh|B 1234 XYZ|Jakarta Selatan|nasabahName|plateNo|regionText/);
  });

  it('data pribadi yang diselipkan ke penyimpanan tidak ikut dibaca', () => {
    localStorage.setItem(`surepath:b2b-order-draft:${KLIEN}`, JSON.stringify({ version: 1, updatedAt: new Date().toISOString(), values: { make: 'Honda', nasabahName: 'Budi Contoh' } }));
    expect(loadB2BOrderDraft(KLIEN)?.values).toEqual({ make: 'Honda' });
  });

  it('hanya milik akunnya, berumur 7 hari, dan yang rusak diabaikan', () => {
    const kini = Date.now();
    saveB2BOrderDraft(KLIEN, { make: 'Honda' }, kini);
    expect(loadB2BOrderDraft('klien-lain')).toBeNull();
    expect(loadB2BOrderDraft(undefined)).toBeNull();
    expect(loadB2BOrderDraft(KLIEN, kini + (B2B_ORDER_DRAFT_DAYS * HARI) - 1000)).not.toBeNull();
    expect(loadB2BOrderDraft(KLIEN, kini + (B2B_ORDER_DRAFT_DAYS * HARI) + 1000)).toBeNull();
    expect(Object.keys(localStorage)).toHaveLength(0);
    localStorage.setItem(`surepath:b2b-order-draft:${KLIEN}`, '{rusak');
    expect(loadB2BOrderDraft(KLIEN)).toBeNull();
  });

  it('formulir kosong tidak disimpan, dan tanggal yang sudah lewat tidak dipakai lagi', () => {
    expect(saveB2BOrderDraft(KLIEN, { startDate: nanti(1), tenorMonths: 12 })).toBe(false);
    saveB2BOrderDraft(KLIEN, { make: 'Honda', startDate: nanti(-3) });
    expect(loadB2BOrderDraft(KLIEN)?.values.startDate).toBeUndefined();
    saveB2BOrderDraft(KLIEN, { make: 'Honda', startDate: nanti(5) });
    expect(loadB2BOrderDraft(KLIEN)?.values.startDate).toBe(nanti(5));
    clearB2BOrderDraft(KLIEN);
    expect(loadB2BOrderDraft(KLIEN)).toBeNull();
  });

  it('perangkat yang menolak menyimpan tidak menghalangi order', () => {
    const tolak = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('penuh'); });
    expect(saveB2BOrderDraft(KLIEN, { make: 'Honda' })).toBe(false);
    tolak.mockRestore();
  });

  it('keluar akun menghapus drafnya, sesi yang terkunci sendiri tidak', () => {
    expect(portal).toMatch(/onKeluar=\{\(\) => \{ clearB2BOrderDraft\(client\?\.id\); onLogout\(\); \}\}/);
    const terkunci = portal.slice(portal.indexOf('idleMs >= IDLE_LOGOUT_MS'), portal.indexOf('idleMs >= IDLE_WARN_MS'));
    expect(terkunci).toContain('onLogout()');
    expect(terkunci).not.toContain('clearB2BOrderDraft');
  });
});

describe('Formulir yang dibuka dari pintunya', () => {
  const klien = { id: KLIEN, company_name: 'PT Contoh' };

  it('order satu kendaraan: isian tersimpan sendiri, dan tombol kembali menuju pintunya', async () => {
    const onBack = vi.fn();
    const onDone = vi.fn();
    render(<ToastProvider><B2BUnitOrder clientId={KLIEN} client={klien} onDone={onDone} onBack={onBack} lang={Language.ID} mode="order" initialDraft={{ make: 'Toyota', model: 'Avanza', modelYear: '2024' }} /></ToastProvider>);
    await waitFor(() => expect(loadB2BOrderDraft(KLIEN)?.values).toMatchObject({ make: 'Toyota', model: 'Avanza', modelYear: '2024' }), { timeout: 4000 });
    fireEvent.click(screen.getAllByRole('button', { name: /Kembali|Batal/ })[0]);
    expect(onBack).toHaveBeenCalledTimes(1);
    expect(onDone).not.toHaveBeenCalled();
  });

  it('hitung premi tidak meninggalkan draf order', async () => {
    render(<ToastProvider><B2BUnitOrder clientId={KLIEN} client={klien} onDone={vi.fn()} lang={Language.ID} mode="quote" initialDraft={{ make: 'Toyota', model: 'Avanza', modelYear: '2024' }} /></ToastProvider>);
    await new Promise((beres) => { setTimeout(beres, 700); });
    expect(loadB2BOrderDraft(KLIEN)).toBeNull();
  });

  it('permintaan penawaran langsung mulai di produk yang dipilih', () => {
    const { unmount } = render(<ToastProvider><B2BNewSubmission clientId={KLIEN} client={klien} onDone={vi.fn()} lang={Language.ID} produkAwal="BONDING" /></ToastProvider>);
    expect(screen.getByRole('heading', { name: 'Penawaran jaminan proyek' })).toBeTruthy();
    unmount();
    render(<ToastProvider><B2BNewSubmission clientId={KLIEN} client={klien} onDone={vi.fn()} lang={Language.ID} /></ToastProvider>);
    expect(screen.getByRole('heading', { name: 'Minta penawaran' })).toBeTruthy();
    expect(within(document.body).queryByRole('heading', { name: 'Penawaran jaminan proyek' })).toBeNull();
  });
});
