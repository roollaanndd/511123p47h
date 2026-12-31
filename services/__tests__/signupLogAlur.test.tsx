// Layar masuk dan daftar mitra mencatat langkah yang benar (v2.99.0), dan
// aplikasi nasabah tidak mencatat apa pun.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Language, UserRole } from '../../types';

const auth = vi.hoisted(() => ({ signInWithPassword: vi.fn(), verifyOtp: vi.fn() }));
const net = vi.hoisted(() => ({ callPublicGateway: vi.fn(), callGateway: vi.fn() }));
const log = vi.hoisted(() => ({ noteSignup: vi.fn() }));
const google = vi.hoisted(() => ({ handlers: null as null | { onChosen?: () => void; onCredential: (r: unknown) => Promise<void>; onError?: (e: Error) => void } }));

vi.mock('../googleAuth', () => ({
  initializeGoogleButton: vi.fn((_host: unknown, handlers: typeof google.handlers) => { google.handlers = handlers; return () => {}; }),
  googleAuthErrorMessage: vi.fn(String),
  isGoogleSignInConfigured: vi.fn(() => true),
}));
vi.mock('../supabaseService', () => ({
  supabase: {
    auth: {
      getSession: vi.fn().mockResolvedValue({ data: { session: null } }),
      onAuthStateChange: vi.fn(() => ({ data: { subscription: { unsubscribe: vi.fn() } } })),
      ...auth, signOut: vi.fn().mockResolvedValue({}),
    },
  },
}));
vi.mock('../db', () => ({ ...net, supabase: { auth } }));
vi.mock('../signupLog', async (asli) => ({ ...(await asli<typeof import('../signupLog')>()), noteSignup: log.noteSignup }));

import AuthGate from '../../components/AuthGate';
import AgentOnboarding from '../../components/agent/AgentOnboarding';
import { rememberPartner } from '../../components/agent/auth/partnerDevice';

const notes = () => log.noteSignup.mock.calls.map(([step, d]) => [step, d?.way, d?.reason].filter(Boolean).join(' '));
const gate = (role: UserRole.AGENT | UserRole.CUSTOMER = UserRole.AGENT) => render(<AuthGate onAuthSuccess={vi.fn()} initialLang={Language.ID} intendedRole={role} />);
const signIn = () => {
  fireEvent.change(screen.getByLabelText(/^Alamat email$/i), { target: { value: 'rina@contoh.id' } });
  fireEvent.change(screen.getByLabelText(/^Kata sandi$/i), { target: { value: 'rahasia2026' } });
  fireEvent.submit(document.querySelector('form')!);
};

beforeEach(() => {
  vi.clearAllMocks(); localStorage.clear();
  auth.signInWithPassword.mockResolvedValue({ data: { user: null }, error: { message: 'Invalid login credentials' } });
  net.callPublicGateway.mockResolvedValue({ data: {} });
});

describe('layar masuk', () => {
  it('membuka, mencoba kata sandi, lalu ditolak', async () => {
    gate(); signIn();
    await waitFor(() => expect(notes()).toEqual(['open', 'choose password', 'refused password password']));
    expect(JSON.stringify(log.noteSignup.mock.calls)).not.toMatch(/rina|rahasia/);
  });

  it('kata sandi dari HP yang biasanya lewat Google disebut begitu', async () => {
    rememberPartner({ name: 'Rina', email: 'rina@contoh.id', via: 'google' });
    gate();
    // Layar "Halo lagi" menawarkan Google; akun lain membuka formulir kata sandi.
    const ganti = screen.queryByRole('button', { name: /akun lain|bukan/i });
    if (ganti && !screen.queryByLabelText(/^Kata sandi$/i)) fireEvent.click(ganti);
    rememberPartner({ name: 'Rina', email: 'rina@contoh.id', via: 'google' });
    signIn();
    await waitFor(() => expect(notes().at(-1)).toBe('refused password password_google'));
  });

  it('email yang belum diverifikasi, koneksi putus, dan Google yang gagal punya alasannya sendiri', async () => {
    auth.signInWithPassword.mockResolvedValueOnce({ data: { user: null }, error: { message: 'Email not confirmed' } });
    const { unmount } = gate(); signIn();
    await waitFor(() => expect(notes()).toContain('refused password unverified'));
    unmount(); localStorage.clear(); log.noteSignup.mockClear();
    auth.signInWithPassword.mockRejectedValueOnce(new Error('Failed to fetch'));
    gate(); signIn();
    await waitFor(() => expect(notes()).toContain('refused password network'));
    google.handlers!.onChosen?.();
    await google.handlers!.onCredential({ error: { message: 'x' } });
    expect(notes().slice(-2)).toEqual(['choose google', 'refused google google_failed']);
  });

  it('aplikasi nasabah tidak dicatat', async () => {
    gate(UserRole.CUSTOMER);
    google.handlers!.onChosen?.();
    await google.handlers!.onCredential({ error: { message: 'x' } });
    expect(log.noteSignup).not.toHaveBeenCalled();
  });
});

describe('layar daftar', () => {
  const send = async () => {
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'rina@contoh.id' } });
    fireEvent.change(screen.getByLabelText('Kata sandi'), { target: { value: 'jualan2026' } });
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: 'Kirim kode' }));
  };
  it('daftar dengan email, kode salah, lalu benar', async () => {
    render(<AgentOnboarding lang={Language.ID} onBack={vi.fn()} />);
    await send();
    await waitFor(() => expect(notes()).toEqual(['choose email', 'code email']));
    auth.verifyOtp.mockResolvedValueOnce({ data: {}, error: { message: 'Token has expired or is invalid' } }).mockResolvedValue({ data: { session: {} }, error: null });
    // Kotaknya dipasang ulang setelah kode salah, jadi dicari lagi setiap kali.
    const code = () => document.querySelector<HTMLInputElement>('input[autocomplete="one-time-code"]')!;
    fireEvent.change(code(), { target: { value: '12345678' } });
    await waitFor(() => expect(notes().at(-1)).toBe('refused email code_wrong'));
    await waitFor(() => expect(code().value).toBe(''));
    fireEvent.change(code(), { target: { value: '87654321' } });
    await waitFor(() => expect(notes().at(-1)).toBe('verified email'));
  });
  it('server menolak karena terlalu sering', async () => {
    net.callPublicGateway.mockResolvedValue({ error: 'Terlalu banyak permintaan. Coba lagi dalam 1 jam.' });
    render(<AgentOnboarding lang={Language.ID} onBack={vi.fn()} />);
    await send();
    await waitFor(() => expect(notes().at(-1)).toBe('refused email limited'));
  });
});
