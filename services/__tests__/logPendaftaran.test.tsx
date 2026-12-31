// Log pendaftaran di dashboard Admin (v2.99.0).
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';

const server = vi.hoisted(() => ({ mintaLogPendaftaran: vi.fn() }));
vi.mock('../adminBerkas', async (asli) => ({ ...(await asli<typeof import('../adminBerkas')>()), mintaLogPendaftaran: server.mintaLogPendaftaran }));

import LogPendaftaranAdmin from '../../components/admin/meja/LogPendaftaranAdmin';
import {
  alasanDitolak, corongPendaftaran, kalimatKejadian, susunKunjungan, tahapTersendat, type KejadianLog, type LogPendaftaran, type OrangLog,
} from '../logPendaftaran';

const KINI = Date.now();
const menit = (n: number) => new Date(KINI - n * 60_000).toISOString();
/** "open", "choose google", atau "refused password password_google". */
const kunjungan = (visit: string, mulai: number, langkah: string[], user?: string): KejadianLog[] => langkah.map((l, i) => {
  const [step, way, reason] = l.split(' ');
  return { at: menit(mulai - i), visit, step, way: way ?? null, reason: reason ?? null, device: 'android', version: '2.99.0', user: user && i === langkah.length - 1 ? user : null } as KejadianLog;
});
const orang = (p: Partial<OrangLog> = {}): OrangLog => ({ name: 'Rina Contoh', since: menit(299), quoted: false, ordered: false, ...p });
const LOG: LogPendaftaran = {
  full: true,
  events: [
    ...kunjungan('aaaa11112222', 300, ['open', 'choose google', 'home google'], 'u1'),
    ...kunjungan('bbbb11112222', 200, ['open', 'choose email', 'code email']),
    ...kunjungan('cccc11112222', 150, ['open', 'choose google', 'refused google google_failed']),
    ...kunjungan('dddd11112222', 100, ['open', 'choose password', 'refused password password_google', 'refused password password_google']),
    ...kunjungan('eeee11112222', 80, ['open', 'choose password', 'home password'], 'u2'),
    ...kunjungan('ffff11112222', 3, ['open', 'choose email']),
  ],
  people: { u1: orang({ quoted: true }), u2: orang({ name: 'Budi Lama', since: '2026-05-01T00:00:00Z', ordered: true }) },
};
const semua = () => susunKunjungan(LOG, KINI);
const satu = (id: string) => semua().find((k) => k.id.startsWith(id))!;

describe('susun kunjungan', () => {
  it('satu baris per kunjungan, yang terbaru di atas', () => {
    expect(semua().map((k) => k.id.slice(0, 1)).join('')).toBe('fedcba');
  });
  it('hasil dan tahapnya', () => {
    expect(satu('a')).toMatchObject({ nama: 'Rina Contoh', lama: false, tahap: 4, hasil: 'sampai', kalimat: 'Sampai di Beranda', cara: 'google' });
    expect(satu('b')).toMatchObject({ nama: 'Pengunjung BBBB', dikenal: false, tahap: 1, hasil: 'berhenti', kalimat: 'Berhenti di kode email' });
    expect(satu('c')).toMatchObject({ hasil: 'tolak', kalimat: 'Ditolak: Login Google gagal' });
    expect(satu('d')).toMatchObject({ lama: true, hasil: 'tolak', kalimat: 'Ditolak: memakai kata sandi, padahal biasanya lewat Google' });
    expect(satu('e')).toMatchObject({ lama: true, tahap: 5, hasil: 'sampai' });
    expect(satu('f')).toMatchObject({ hasil: 'jalan', kalimat: 'Sedang berjalan' });
  });
  it('mitra lama tidak masuk hitungan pendaftar baru', () => {
    expect(corongPendaftaran(semua()).map((c) => c.jumlah)).toEqual([4, 4, 1, 1, 1, 0]);
    expect(corongPendaftaran([]).every((c) => c.jumlah === 0 && c.persen === 0)).toBe(true);
  });
  it('satu orang dihitung sekali per alasan', () => {
    expect(alasanDitolak(semua()).map((a) => [a.id, a.jumlah])).toEqual(expect.arrayContaining([['password_google', 1], ['google_failed', 1]]));
  });
  it('tahap tersendat hanya disebut bila datanya cukup', () => {
    const c = (...n: number[]) => n.map((jumlah, i) => ({ nama: ['Buka', 'Pilih', 'Verifikasi', 'Beranda', 'Penawaran', 'Order'][i], jumlah, persen: 0 }));
    expect(tahapTersendat(c(4, 4, 1, 1, 0, 0))).toBe('');
    expect(tahapTersendat(c(20, 15, 6, 5, 0, 0))).toBe('Paling banyak berhenti sebelum "Verifikasi": 9 orang.');
    expect(tahapTersendat(c(6, 6, 6, 6, 1, 0))).toBe('Semua yang membuka halaman masuk sampai di Beranda.');
  });
  it('catatan tanpa cara atau alasan tetap terbaca', () => {
    expect(kalimatKejadian({ step: 'choose', way: null, reason: null })).toBe('Memilih cara masuk');
    expect(kalimatKejadian({ step: 'refused', way: null, reason: null })).toBe('Ditolak: sebab lain');
  });
});

describe('halaman Log pendaftaran', () => {
  beforeEach(() => { vi.clearAllMocks(); server.mintaLogPendaftaran.mockResolvedValue(LOG); });

  it('menampilkan ringkasan, menyaring, dan membuka langkah satu orang', async () => {
    render(<LogPendaftaranAdmin />);
    const ringkas = await screen.findByRole('group', { name: 'Ringkasan log pendaftaran' });
    expect(ringkas.textContent).toContain('Calon mitra baru4');
    expect(ringkas.textContent).toContain('25% dari calon mitra baru');
    fireEvent.click(within(screen.getByRole('group', { name: 'Saring kunjungan' })).getByRole('button', { name: /Ditolak/ }));
    expect(screen.queryByText('Rina Contoh')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Pengunjung DDDD/ }));
    const lembar = await screen.findByRole('dialog', { name: 'Pengunjung DDDD' });
    expect(within(lembar).getAllByText('Ditolak: memakai kata sandi, padahal biasanya lewat Google').length).toBe(3);
    expect(within(lembar).getByText('Masuk dengan kata sandi')).toBeTruthy();
  });

  it('rentang lain diminta ke server', async () => {
    render(<LogPendaftaranAdmin />);
    await screen.findByRole('group', { name: 'Ringkasan log pendaftaran' });
    fireEvent.click(screen.getByRole('button', { name: '90 hari' }));
    expect(server.mintaLogPendaftaran).toHaveBeenLastCalledWith(90);
  });

  it('kosong bukan gagal, dan gagal bukan kosong', async () => {
    server.mintaLogPendaftaran.mockResolvedValue({ events: [], people: {}, full: true });
    const { unmount } = render(<LogPendaftaranAdmin />);
    expect(await screen.findByText('Belum ada catatan dalam 30 hari terakhir')).toBeTruthy();
    unmount();
    server.mintaLogPendaftaran.mockRejectedValue(new Error('Failed to fetch'));
    render(<LogPendaftaranAdmin />);
    expect((await screen.findByRole('alert')).textContent).toContain('Log pendaftaran belum bisa dimuat');
  });
});
