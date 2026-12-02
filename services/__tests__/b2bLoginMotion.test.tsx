// B2BLogin — regresi transisi mode.
//
// Layar masuk B2B memakai satu kartu yang berganti isi (LOGIN → FORGOT →
// FORGOT_SENT). Pass motion v2.9.20 membungkus isi kartu dengan host yang
// menganimasikan tinggi (`.b2b-view-host`) dan me-remount isi lewat
// `key={mode}`. Remount itu adalah risiko nyata: kalau salah tempat, form
// bisa hilang, nilai email bisa ter-reset, atau tombol submit ikut lepas.
//
// Uji ini mengunci perilaku yang harus tetap benar apa pun animasinya:
//   1. ketiga mode bisa dicapai dan kembali;
//   2. nilai email bertahan saat pengguna menengok halaman lupa password;
//   3. pengukuran tinggi yang gagal (offsetHeight 0, mis. jsdom) tidak
//      boleh membuat kartu setinggi nol.
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import B2BLogin from '../../components/b2b/B2BLogin';

const EMAIL = 'klien@perusahaan.co.id';

const renderLogin = () => render(<B2BLogin onLoginSuccess={vi.fn()} />);

describe('B2BLogin — transisi mode', () => {
  it('LOGIN → FORGOT → LOGIN tetap menampilkan form yang benar', () => {
    renderLogin();

    expect(screen.getByRole('button', { name: /masuk ke portal/i })).not.toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /^lupa\?$/i }));

    expect(screen.getByRole('button', { name: /kirim link reset/i })).not.toBeNull();
    expect(screen.queryByRole('button', { name: /masuk ke portal/i })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /^batal$/i }));

    expect(screen.getByRole('button', { name: /masuk ke portal/i })).not.toBeNull();
    expect(screen.queryByRole('button', { name: /kirim link reset/i })).toBeNull();
  });

  it('mempertahankan email yang sudah diketik saat pindah ke lupa password', () => {
    renderLogin();

    fireEvent.change(screen.getByPlaceholderText('nama@perusahaan.co.id'), {
      target: { value: EMAIL },
    });
    fireEvent.click(screen.getByRole('button', { name: /^lupa\?$/i }));

    const input = screen.getByPlaceholderText('nama@perusahaan.co.id');
    expect((input as HTMLInputElement).value).toBe(EMAIL);
  });

  it('tidak meruntuhkan kartu ketika pengukuran tinggi tidak tersedia', () => {
    renderLogin();

    // jsdom tidak punya layout: offsetHeight = 0. Host harus tetap `auto`,
    // bukan 0px, supaya layar tidak pernah tampil kosong.
    const host = document.querySelector('.b2b-view-host') as HTMLElement;
    expect(host).not.toBeNull();
    expect(host.style.height).not.toBe('0px');
  });
});
