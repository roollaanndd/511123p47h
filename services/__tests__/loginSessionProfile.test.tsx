// Sesi yang disimpan setelah login harus membawa nilai profil dari server.
//
// Dulu tiap jalur login menyusun sesinya sendiri dan tidak ada yang menyertakan
// `verified`, `tier`, atau `agent_code`. Nilai itu baru ada setelah halaman
// dimuat ulang, jadi nasabah yang baru masuk ditahan di pembelian mobil.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';

const h = vi.hoisted(() => ({
  session: null as null | { user: any },
  fetchProfile: vi.fn(),
  ensureProfile: vi.fn(),
  signIn: vi.fn(),
  callGateway: vi.fn(),
  routes: { current: null as any },
}));

vi.mock('../googleAuth', () => ({
  initializeGoogleButton: () => () => {},
  googleAuthErrorMessage: String,
  isGoogleSignInConfigured: () => false,
}));
vi.mock('../db', async (orig) => ({
  ...(await orig() as object),
  callGateway: h.callGateway,
  callPublicGateway: vi.fn().mockResolvedValue({}),
}));
vi.mock('../supabaseService', async (orig) => ({
  ...(await orig() as object),
  supabase: {
    auth: {
      getSession: () => Promise.resolve({ data: { session: h.session } }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
      signInWithPassword: h.signIn,
      signOut: () => Promise.resolve({}),
    },
  },
  callGateway: h.callGateway,
  fetchMyProfileForLogin: h.fetchProfile,
  ensureProfile: h.ensureProfile,
  getActiveOjkRateSet: () => Promise.resolve(null),
  getActiveB2BFleetRateConfig: () => Promise.resolve(null),
  recordUserHeartbeat: () => Promise.resolve(),
  recordPageView: () => Promise.resolve(),
  getUserTcStatus: () => Promise.resolve(true),
}));
vi.mock('../vehicleOverrides', async (orig) => ({ ...(await orig() as object), initVehicleOverrides: () => Promise.resolve() }));
vi.mock('../../db', () => ({
  db: { customProducts: { filter: () => ({ toArray: () => Promise.resolve([]) }) } },
  seedDatabase: () => Promise.resolve(),
}));
vi.mock('../../src/app/routes/index', () => ({
  AppRoutes: (props: any) => { h.routes.current = props; return null; },
}));
vi.mock('../../src/routes/RevampedSplashScreen', () => ({
  RevampedSplashScreen: () => null,
  RevampedAppEntryScreen: () => null,
}));

import App from '../../App';
import AuthGate from '../../components/AuthGate';
import RoleSelectionScreen from '../../components/RoleSelectionScreen';
import { Language, UserRole } from '../../types';

const SESSION_KEY = 'SUREPATH_SESSION';
const authUser = { id: 'auth-1', email: 'nasabah@contoh.co.id', user_metadata: { name: 'Budi' } };
const profile = {
  id: 'auth-1', name: 'Budi Contoh', email: 'nasabah@contoh.co.id', role: 'CUSTOMER',
  verified: true, tier: 'STANDARD', agent_code: 'SP-C-77', commission_rate: null,
  trust_score: null, allowed_apps: ['CUSTOMER'], profile_photo_url: null, tc_accepted: true,
  ktp: '3174011203900001', phone: '081200000000', address: 'Jalan Contoh 1',
};
const expected = {
  id: 'auth-1', supabaseId: 'auth-1', name: 'Budi Contoh', email: 'nasabah@contoh.co.id', role: 'CUSTOMER',
  verified: true, tier: 'STANDARD', agent_code: 'SP-C-77', nodeId: 'SP-C-77', allowed_apps: ['CUSTOMER'],
};

/** Nilai server apa adanya, tanpa angka karangan dan tanpa data pribadi di localStorage. */
const expectServerValues = (user: any) => {
  expect(user).toMatchObject(expected);
  expect(user.trustScore ?? null).toBeNull();
  for (const secret of ['ktp', 'phone', 'address']) expect(user).not.toHaveProperty(secret);
};
const storedSession = () => JSON.parse(localStorage.getItem(SESSION_KEY) ?? 'null');

beforeEach(() => {
  window.matchMedia ??= ((query: string) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false, onchange: null })) as never;
  localStorage.clear();
  sessionStorage.clear();
  sessionStorage.setItem('sp_splash_done_v2', '1');
  window.history.replaceState({}, '', '/custapp');
  h.session = null;
  h.routes.current = null;
  h.fetchProfile.mockReset().mockResolvedValue({ profile });
  h.ensureProfile.mockReset().mockResolvedValue({ ...profile, __existed: false });
  h.signIn.mockReset().mockResolvedValue({ data: { user: authUser }, error: null });
  h.callGateway.mockReset().mockResolvedValue({ data: null });
});

describe('AuthGate', () => {
  const mount = () => {
    const onAuthSuccess = vi.fn();
    render(<AuthGate onAuthSuccess={onAuthSuccess} initialLang={Language.ID} intendedRole={UserRole.CUSTOMER} />);
    return onAuthSuccess;
  };

  it('login dengan email dan kata sandi', async () => {
    const done = mount();
    fireEvent.change(screen.getByLabelText(/^Alamat email$/i), { target: { value: authUser.email } });
    const pass = screen.getByLabelText(/^Kata sandi$/i);
    fireEvent.change(pass, { target: { value: 'x' } });
    fireEvent.submit(pass.closest('form')!);
    await waitFor(() => expect(done).toHaveBeenCalledTimes(1));
    expectServerValues(done.mock.calls[0][0]);
  });

  it('sesi yang sudah ada (Google, kode email, tautan masuk)', async () => {
    h.session = { user: authUser };
    const done = mount();
    await waitFor(() => expect(done).toHaveBeenCalledTimes(1));
    expectServerValues(done.mock.calls[0][0]);
  });

  it('akun baru yang profilnya dibuat saat masuk', async () => {
    h.session = { user: authUser };
    h.fetchProfile.mockResolvedValue({ noProfile: true });
    const done = mount();
    await waitFor(() => expect(done).toHaveBeenCalledTimes(1));
    expect(h.ensureProfile).toHaveBeenCalled();
    expectServerValues(done.mock.calls[0][0]);
  });

  it('mitra yang belum disetujui tetap tercatat belum disetujui', async () => {
    h.session = { user: authUser };
    h.fetchProfile.mockResolvedValue({ profile: { ...profile, role: 'AGENT', verified: false } });
    const done = mount();
    await waitFor(() => expect(done).toHaveBeenCalledTimes(1));
    expect(done.mock.calls[0][0].verified).toBe(false);
  });
});

describe('RoleSelectionScreen', () => {
  it('akun baru setelah memilih tipe akun', async () => {
    const onComplete = vi.fn();
    render(<RoleSelectionScreen authUser={{ id: 'auth-1', name: 'Budi', email: authUser.email }} intendedRole="CUSTOMER" onComplete={onComplete} onCancel={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: 'Daftar Sekarang' }));
    await waitFor(() => expect(onComplete).toHaveBeenCalledTimes(1));
    expectServerValues(onComplete.mock.calls[0][0]);
  });
});

describe('App: yang tersimpan di SUREPATH_SESSION', () => {
  const waitForStored = () => waitFor(() => expect(storedSession()).toBeTruthy(), { timeout: 4000 });

  it('kembali dari Google dengan profil yang sudah ada', async () => {
    h.session = { user: authUser };
    render(<App />);
    await waitForStored();
    expectServerValues(storedSession());
  });

  it('kembali dari Google sebagai akun baru', async () => {
    h.session = { user: authUser };
    h.fetchProfile.mockResolvedValue({ noProfile: true });
    render(<App />);
    await waitForStored();
    expect(h.ensureProfile).toHaveBeenCalled();
    expectServerValues(storedSession());
  });

  it('akun tanpa peran yang masuk dari /custapp', async () => {
    render(<App />);
    await waitFor(() => expect(h.routes.current).toBeTruthy());
    act(() => h.routes.current.onNeedsRoleSelection({ id: 'auth-1', name: 'Budi', email: authUser.email }));
    await waitForStored();
    expectServerValues(storedSession());
  });

  it('sesi tersimpan yang dimuat ulang memakai nilai server yang sama', async () => {
    localStorage.setItem(SESSION_KEY, JSON.stringify({ id: 'auth-1', supabaseId: 'auth-1', name: 'Lama', email: authUser.email, role: 'CUSTOMER', nodeId: 'SP-C-77' }));
    h.callGateway.mockResolvedValue({ data: profile });
    render(<App />);
    await waitFor(() => expect(storedSession().verified).toBe(true));
    expectServerValues(storedSession());
  });
});
