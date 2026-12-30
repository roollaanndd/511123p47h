import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import LembarPasang from '../../src/pages/site/pasang/LembarPasang';
import type { JalurPasang } from '../ajakanPasang';

// Lembar pasang di website: tiap jalur menawarkan langkah yang benar-benar ada
// di browser itu, dan jalan keluarnya selalu terlihat.

beforeEach(() => {
  window.matchMedia = ((q: string) => ({ matches: /reduce/.test(q), media: q, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia;
  window.history.replaceState(null, '', '/agents?x=1');
});
afterEach(cleanup);

const buka = (jalur: JalurPasang, mulai: 'awal' | 'panduan' = 'panduan', onPasang = vi.fn().mockResolvedValue('accepted')) => {
  const onTutup = vi.fn();
  const r = render(<LembarPasang en={false} jalur={jalur} mulai={mulai} onTutup={onTutup} onPasang={onPasang} />);
  return { ...r, onTutup, onPasang };
};
const jeda = () => act(async () => { await new Promise(r => setTimeout(r, 5)); });

describe('LembarPasang', () => {
  it('satu tombol memasang bila browser siap, lalu merayakannya', async () => {
    const { onPasang } = buka('langsung', 'awal');
    fireEvent.click(screen.getByRole('button', { name: 'Pasang sekarang' }));
    await jeda();
    expect(onPasang).toHaveBeenCalledOnce();
    expect(screen.getByRole('heading', { name: 'SurePath Mitra masuk ke HP Anda' })).toBeTruthy();
  });

  it('menutup bila pemasangan ditolak di jendela browser', async () => {
    const { onTutup } = buka('langsung', 'awal', vi.fn().mockResolvedValue('dismissed'));
    fireEvent.click(screen.getByRole('button', { name: 'Pasang sekarang' }));
    // Lembar menutup lewat timer setelah jawabannya datang: tunggu hasilnya, bukan lama waktunya.
    await waitFor(() => expect(onTutup).toHaveBeenCalledOnce());
  });

  it.each([
    ['menu-chrome', 'Pasang lewat menu Chrome', 3],
    ['safari-titik', 'Cara pasang di iPhone', 3],
    ['safari-bagikan', 'Cara pasang di iPhone', 3],
    ['ios-bagikan', 'Cara pasang di iPhone', 3],
    ['pindah-safari', 'Buka di Safari dulu', 2],
  ] as const)('%s: panduannya sesuai', (jalur, judul, jumlah) => {
    buka(jalur, 'awal');
    fireEvent.click(screen.getByRole('button', { name: 'Pasang sekarang' }));
    expect(screen.getByRole('heading', { name: judul })).toBeTruthy();
    expect(screen.getAllByRole('listitem')).toHaveLength(jumlah);
  });

  it('memindahkan browser di dalam aplikasi Android ke Chrome', () => {
    buka('pindah-chrome');
    expect(screen.getByRole('link', { name: 'Buka di Chrome' }).getAttribute('href')).toMatch(/^intent:\/\/.*package=com\.android\.chrome/);
  });

  it('prompt yang datang saat panduan terbuka langsung menjadi satu tombol', () => {
    const { rerender } = buka('menu-chrome');
    rerender(<LembarPasang en={false} jalur="langsung" mulai="panduan" onTutup={vi.fn()} onPasang={vi.fn()} />);
    expect(screen.getByRole('heading', { name: 'Siap, tinggal satu tombol' })).toBeTruthy();
  });

  it('iPhone: alamat menunjuk Apps Mitra selama panduan, lalu kembali', () => {
    const { unmount } = buka('safari-titik');
    expect(window.location.pathname).toBe('/agapps');
    unmount();
    expect(window.location.pathname + window.location.search).toBe('/agents?x=1');
  });

  it('bisa ditutup dari tombol silang, teks, latar dan Escape', async () => {
    const cara = [
      () => fireEvent.click(screen.getByRole('button', { name: 'Tutup' })),
      () => fireEvent.click(screen.getByRole('button', { name: 'Lihat website dulu' })),
      () => fireEvent.click(document.querySelector('.ps-tirai')!),
      () => fireEvent.keyDown(window, { key: 'Escape' }),
    ];
    for (const tutup of cara) {
      const { onTutup, unmount } = buka('menu-chrome', 'awal');
      tutup();
      await jeda();
      expect(onTutup).toHaveBeenCalledOnce();
      unmount();
    }
  });

  it('ikon di HP kertas membuka pratinjau aplikasi', () => {
    buka('menu-chrome', 'awal');
    const ikon = screen.getByRole('button', { name: 'Lihat isi aplikasi SurePath Mitra' });
    expect(document.querySelectorAll('.ps-app img')).toHaveLength(0);
    fireEvent.click(ikon);
    expect(ikon.getAttribute('aria-pressed')).toBe('true');
    expect(document.querySelectorAll('.ps-app img')).toHaveLength(3);
  });
});
