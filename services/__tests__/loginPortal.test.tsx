// Layar masuk B2B, asuransi, dan admin (v2.106.0): tiap portal punya layarnya
// sendiri, fotonya hiasan, dan cara masuknya sama seperti sebelumnya.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';

const h = vi.hoisted(() => {
  const signIn = vi.fn();
  return {
    signIn, gateway: vi.fn(), google: vi.fn(() => () => {}),
    sendCode: vi.fn(), verify: vi.fn(), dashboard: vi.fn(),
    supabase: { auth: {
      signInWithPassword: signIn,
      signOut: vi.fn().mockResolvedValue({}),
      getSession: vi.fn().mockResolvedValue({ data: { session: null } }),
      onAuthStateChange: vi.fn(() => ({ data: { subscription: { unsubscribe: vi.fn() } } })),
    } },
  };
});

vi.mock('../googleAuth', () => ({
  initializeGoogleButton: h.google,
  googleAuthErrorMessage: vi.fn((e: unknown) => String(e)),
  isGoogleSignInConfigured: vi.fn(() => true),
}));
vi.mock('../supabaseService', async (orig) => ({ ...(await orig<object>()), supabase: h.supabase, callPublicGateway: h.gateway }));
vi.mock('../db', async (orig) => ({ ...(await orig<object>()), supabase: h.supabase, callPublicGateway: h.gateway }));
vi.mock('../insurerService', () => ({
  requestInsurerLoginCode: h.sendCode, verifyInsurerLoginCode: h.verify, getInsurerDashboard: h.dashboard,
}));

import AdminLogin from '../../components/admin/AdminLogin';
import B2BLogin from '../../components/b2b/B2BLogin';
import InsurerLogin from '../../components/insurer/InsurerLogin';
import { PORTAL_PHOTOS, warmPortalPhoto, type PortalScene } from '../../components/shared/masuk/photos';

const ROOT = join(__dirname, '../..');
const read = (rel: string) => readFileSync(join(ROOT, rel), 'utf8');
const css = read('src/styles/portal-masuk.css');
const stage = () => document.querySelector<HTMLElement>('.pm')!;

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  h.signIn.mockResolvedValue({ data: { user: null, session: null }, error: { message: 'Invalid login credentials' } });
  h.gateway.mockResolvedValue({ data: { ok: true } });
});

describe('Tiap portal punya layarnya sendiri', () => {
  it('B2B, asuransi, dan admin memakai pemandangan yang berbeda', () => {
    const seen = [
      <B2BLogin key="b" onLoginSuccess={vi.fn()} onBack={vi.fn()} />,
      <InsurerLogin key="i" onLoginSuccess={vi.fn()} onBack={vi.fn()} />,
      <AdminLogin key="a" onLoginSuccess={vi.fn()} onBack={vi.fn()} />,
    ].map(ui => {
      const view = render(ui);
      const scene = stage().dataset.portal;
      // Fotonya hiasan: pembaca layar dan papan ketik langsung ke formulir.
      expect(document.querySelector('.pm__scene')!.getAttribute('aria-hidden')).toBe('true');
      expect(document.querySelectorAll('.pm__scene :is(a, button, input, [tabindex])')).toHaveLength(0);
      expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
      view.unmount();
      return scene;
    });
    expect(seen).toEqual(['armada', 'meja', 'kabut']);
  });

  it('layar admin tidak menyebut isi portalnya', () => {
    render(<AdminLogin onLoginSuccess={vi.fn()} onBack={vi.fn()} />);
    expect(stage().textContent).not.toMatch(/dashboard|laporan|polis|komisi|pengguna|kelola|pantau|audit/i);
  });

  it('warna bilah status kembali seperti semula setelah layarnya ditutup', () => {
    const meta = document.createElement('meta');
    meta.name = 'theme-color';
    meta.content = '#0F4724';
    document.head.append(meta);
    const view = render(<AdminLogin onLoginSuccess={vi.fn()} onBack={vi.fn()} />);
    expect(meta.content).toBe('#1B2B22');
    view.unmount();
    expect(meta.content).toBe('#0F4724');
    meta.remove();
  });
});

describe('Pemandangannya mengikuti keadaan formulir', () => {
  it('B2B: menunggu, lalu ditolak dengan pesan yang tertulis', async () => {
    let answer!: (v: unknown) => void;
    h.signIn.mockReturnValue(new Promise(r => { answer = r; }));
    render(<B2BLogin onLoginSuccess={vi.fn()} onBack={vi.fn()} />);
    expect(stage().dataset.mood).toBe('idle');
    fireEvent.change(screen.getByLabelText('Email perusahaan'), { target: { value: 'ops@contoh.co.id' } });
    fireEvent.change(screen.getByLabelText('Kata sandi'), { target: { value: 'salah' } });
    fireEvent.click(screen.getByRole('button', { name: /masuk ke portal/i }));
    expect(stage().dataset.mood).toBe('busy');
    expect(screen.getByRole('button', { name: /memeriksa/i })).toHaveProperty('disabled', true);
    await act(async () => { answer({ data: { user: null }, error: { message: 'Invalid login credentials' } }); });
    expect(stage().dataset.mood).toBe('bad');
    expect(screen.getByRole('alert').textContent).toMatch(/email atau kata sandi salah/i);
  });

  it('asuransi: cap baru turun setelah kodenya diterima server', async () => {
    h.sendCode.mockResolvedValue(undefined);
    h.verify.mockRejectedValueOnce(new Error('Kode salah atau sudah kedaluwarsa.'));
    h.verify.mockResolvedValueOnce({ token: 'sesi' });
    h.dashboard.mockReturnValue(new Promise(() => {}));
    render(<InsurerLogin onLoginSuccess={vi.fn()} onBack={vi.fn()} />);
    fireEvent.change(screen.getByLabelText('Email kantor'), { target: { value: 'uw@contoh.co.id' } });
    fireEvent.click(screen.getByRole('button', { name: 'Kirim kode' }));
    const code = await screen.findByLabelText('Kode 6 digit');
    fireEvent.change(code, { target: { value: '111111' } });
    await waitFor(() => expect(stage().dataset.mood).toBe('bad'));
    expect(document.querySelector('.pm-desk__stamp')).toBeNull();
    expect(document.querySelector('.pm-desk__ring')).toBeTruthy();
    await waitFor(() => expect((screen.getByLabelText('Kode 6 digit') as HTMLInputElement).value).toBe(''));
    fireEvent.change(screen.getByLabelText('Kode 6 digit'), { target: { value: '482913' } });
    await waitFor(() => expect(stage().dataset.mood).toBe('done'));
    expect(document.querySelector('.pm-desk__stamp')).toBeTruthy();
  });

  it('admin: tombol Google terpasang lagi setelah kembali dari lupa kata sandi', () => {
    render(<AdminLogin onLoginSuccess={vi.fn()} onBack={vi.fn()} />);
    expect(h.google).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: /lupa kata sandi/i }));
    fireEvent.click(screen.getByRole('button', { name: /kembali ke halaman masuk/i }));
    expect(h.google).toHaveBeenCalledTimes(2);
  });
});

describe('Foto dan gayanya', () => {
  it.each(Object.keys(PORTAL_PHOTOS) as PortalScene[])('%s: berkasnya ada, ringan, dan tercatat lisensinya', scene => {
    const photo = PORTAL_PHOTOS[scene];
    const files = [...photo.avif.split(', ').map(s => s.split(' ')[0]), photo.webp];
    expect(files).toHaveLength(4);
    for (const file of files) {
      const path = join(ROOT, 'public', file);
      expect(existsSync(path), file).toBe(true);
      expect(statSync(path).size, file).toBeLessThan(220 * 1024);
    }
    expect(read('public/art/LICENSE.md')).toContain(`masuk/${scene}-`);
  });

  it('foto diunduh sekali saja, hanya untuk portal yang dibuka', () => {
    warmPortalPhoto('meja');
    warmPortalPhoto('meja');
    const links = document.querySelectorAll('link[rel="preload"][as="image"]');
    expect(links).toHaveLength(1);
    expect(links[0].getAttribute('imagesrcset')).toContain('/art/masuk/meja-1600.avif');
    links[0].remove();
  });

  it('geraknya mati bila perangkat meminta, dan formulirnya tidak ikut tema gelap', () => {
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\)/);
    expect(css).not.toMatch(/\.dark\b/);
    expect(css).not.toMatch(/100vh/);
  });
});
