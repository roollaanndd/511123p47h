import React from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import PopupGame from '../../components/shared/iklan/PopupGame';
import PopupTahunBaru from '../../components/shared/iklan/PopupTahunBaru';
import { LAMA_TAMPIL } from '../popupIklan';

const lama = LAMA_TAMPIL['tahun-baru'] * 1000;
const maju = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });

describe('kartu pop-up', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { cleanup(); vi.useRealTimers(); });

  const tampil = (props: Partial<React.ComponentProps<typeof PopupTahunBaru>> = {}) => {
    const onTutup = vi.fn();
    render(<PopupTahunBaru en={false} tempat="app" onTutup={onTutup} {...props} />);
    return { onTutup, kartu: screen.getByRole('dialog', { name: 'Selamat Tahun Baru 2027' }) };
  };

  it('menutup sendiri setelah hitungannya habis', () => {
    const { onTutup, kartu } = tampil();
    expect(kartu.querySelector('.pi-sisa')?.textContent).toBe(String(LAMA_TAMPIL['tahun-baru']));
    maju(lama - 1000);
    expect(kartu.querySelector('.pi-sisa')?.textContent).toBe('1');
    expect(onTutup).not.toHaveBeenCalled();
    maju(1000); maju(400);
    expect(onTutup).toHaveBeenCalledExactlyOnceWith('otomatis');
  });

  it('bisa ditutup lewat tombol, Escape, dan area di luar kartu', () => {
    const a = tampil();
    fireEvent.click(screen.getByRole('button', { name: 'Tutup' })); maju(400);
    expect(a.onTutup).toHaveBeenCalledExactlyOnceWith('tombol'); cleanup();
    const b = tampil();
    fireEvent.keyDown(window, { key: 'Escape' }); maju(400);
    expect(b.onTutup).toHaveBeenCalledExactlyOnceWith('escape'); cleanup();
    const c = tampil();
    fireEvent.click(document.querySelector('.pi-tirai')!); maju(400);
    expect(c.onTutup).toHaveBeenCalledExactlyOnceWith('luar');
  });

  it('hitungannya berhenti selama ditahan, dan seterusnya setelah Tab dipakai', () => {
    const { onTutup, kartu } = tampil();
    fireEvent.pointerDown(kartu); maju(lama * 2);
    expect(onTutup).not.toHaveBeenCalled();
    fireEvent.pointerUp(kartu);
    fireEvent.keyDown(window, { key: 'Tab' });
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Tutup' }));
    maju(lama * 2);
    expect(onTutup).not.toHaveBeenCalled();
    expect(kartu.querySelector('.pi-sisa')).toBeNull();
  });

  it('di website HP, tombolnya membuka pemasangan setelah kartunya tertutup', () => {
    const onPasang = vi.fn();
    const { onTutup } = tampil({ tempat: 'web', onPasang });
    fireEvent.click(screen.getByRole('button', { name: 'Pasang SurePath Apps' })); maju(400);
    expect(onTutup).toHaveBeenCalledExactlyOnceWith('aksi');
    expect(onPasang).toHaveBeenCalledOnce();
  });

  it('ajakan main: tombolnya membuka menu Game, tanpa menjanjikan hadiah', () => {
    const onMain = vi.fn(), onTutup = vi.fn();
    render(<PopupGame en={false} onMain={onMain} onTutup={onTutup} />);
    const kartu = screen.getByRole('dialog', { name: 'Main dulu' });
    expect(kartu.textContent).not.toMatch(/hadiah|koin|uang|rupiah|menang/i);
    fireEvent.click(screen.getByRole('button', { name: 'Buka Game' })); maju(400);
    expect(onTutup).toHaveBeenCalledExactlyOnceWith('aksi');
    expect(onMain).toHaveBeenCalledOnce();
  });

  it('mengembalikan fokus dan gulir halaman saat ditutup', () => {
    const tombol = document.createElement('button'); document.body.append(tombol); tombol.focus();
    tampil();
    expect(document.documentElement.style.overflow).toBe('hidden');
    cleanup();
    expect(document.activeElement).toBe(tombol);
    expect(document.documentElement.style.overflow).toBe('');
    tombol.remove();
  });
});
