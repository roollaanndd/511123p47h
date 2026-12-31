// Portal nasabah ditutup sementara (services/customerPortal.ts).
// Kedua keadaan diuji lewat susunan route yang asli, jadi berkas ini tetap
// lulus saat setelannya dibuka lagi: yang dijaga adalah perilakunya.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, configure, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Language, UserRole } from '../../types';

const portal = vi.hoisted(() => ({ open: false, native: false }));
const api = vi.hoisted(() => ({
  ensureProfile: vi.fn(), fetchMyProfileForLogin: vi.fn(), createB2BClientProfile: vi.fn(), applyReferralCode: vi.fn(),
  supabase: {
    auth: {
      getSession: vi.fn(), updateUser: vi.fn(), signOut: vi.fn(), signInWithPassword: vi.fn(),
      onAuthStateChange: vi.fn(() => ({ data: { subscription: { unsubscribe: vi.fn() } } })),
    },
  },
}));

vi.mock('../customerPortal', async (orig) => ({
  ...(await orig<typeof import('../customerPortal')>()),
  isCustomerPortalOpen: () => portal.open,
}));
vi.mock('../appViewport', async (orig) => ({
  ...(await orig<typeof import('../appViewport')>()),
  isNativeShell: () => portal.native,
}));
vi.mock('../supabaseService', () => api);
vi.mock('../googleAuth', () => ({
  initializeGoogleButton: vi.fn(() => () => {}), isGoogleSignInConfigured: vi.fn(() => false), googleAuthErrorMessage: String,
}));
vi.mock('../../src/routes/RevampedPortalLoader', () => ({ RevampedPortalLoader: () => <p>memuat</p> }));
vi.mock('../../components/InstallPrompt', () => ({ InstallPrompt: () => null, default: () => null }));
vi.mock('../../components/agent/AgentInstallBanner', () => ({ AgentInstallBanner: () => null }));

// Portal dan halaman lain cukup ditandai namanya: yang diuji siapa mengklaim alamat mana.
const stub = vi.hoisted(() => (name: string) => ({ default: () => name }));
vi.mock('../../components/customer/CustomerPortal', () => stub('PORTAL NASABAH'));
vi.mock('../../components/agent/AgentPortal', () => stub('PORTAL MITRA'));
vi.mock('../../components/agent/AgentWelcome', () => stub('SAMBUTAN MITRA'));
vi.mock('../../components/b2b/B2BPortal', () => stub('PORTAL B2B'));
vi.mock('../../components/b2b/B2BLogin', () => stub('MASUK B2B'));
vi.mock('../../components/admin/AdminPortal', () => stub('CMS ADMIN'));
vi.mock('../../components/admin/AdminLogin', () => stub('MASUK ADMIN'));
vi.mock('../../components/marketing/MarketingPortal', () => stub('PORTAL MARKETING'));
vi.mock('../../components/insurer/InsurerPortal', () => stub('PORTAL ASURANSI'));
vi.mock('../../components/PaymentRedirect', () => stub('PEMBAYARAN'));
vi.mock('../../components/InsuranceReviewPage', () => stub('REVIEW ASURANSI'));
vi.mock('../../components/public/EQuotationPage', () => stub('PENAWARAN'));
vi.mock('../../components/public/PublicPolicyPage', () => stub('E-POLIS'));
vi.mock('../../components/public/PublicSppaPage', () => stub('PERSETUJUAN SPPA'));
vi.mock('../../src/pages/HomePage', () => stub('BERANDA SITUS'));

import { AppRoutes } from '../../src/app/routes/index';
import { nativeRouteDecision } from '../../src/app/routes/native';
import { effectiveAppsFor } from '../../src/app/routeHelpers';
import { isCustomerPortalPath } from '../customerPortal';
import { loadSignInProfile } from '../signInProfile';
import RoleSelectionScreen from '../../components/RoleSelectionScreen';

// Halamannya dimuat malas; di mesin CI yang sibuk satu detik bawaan tidak cukup.
configure({ asyncUtilTimeout: 5000 });

const CLOSED = /aplikasi nasabah ditutup sementara/i;
const HOME: Record<string, string> = {
  AGENT: '/agapps', B2B_CLIENT: '/b2bapps', OPERATOR: '/admin', MARKETING: '/marketingapp',
  MASTER_ADMIN: '/admin', ADMIN: '/admin', INSURANCE_ADMIN: '/insurerapp',
};

function open(path: string, currentUser: any = null, over: Record<string, unknown> = {}) {
  window.history.replaceState({}, '', path);
  const props: any = {
    pathname: path.split('?')[0], lang: Language.ID, setLang: vi.fn(), darkMode: false, setDarkMode: vi.fn(),
    navigate: vi.fn(), currentUser, appMode: !!currentUser, isPasswordRecovery: false, loginError: null,
    onDismissLoginError: vi.fn(), onNeedsRoleSelection: vi.fn(), onAuthSuccess: vi.fn(), onLogout: vi.fn(),
    resolvePortalPath: (u: any) => HOME[u?.role] ?? '/custapp', products: [], setProducts: vi.fn(), ...over,
  };
  return { props, ...render(<AppRoutes {...props} />) };
}

beforeEach(() => {
  vi.clearAllMocks();
  portal.open = false;
  portal.native = false;
  localStorage.clear();
  api.supabase.auth.getSession.mockResolvedValue({ data: { session: null } });
  api.supabase.auth.signOut.mockResolvedValue({});
  api.supabase.auth.onAuthStateChange.mockReturnValue({ data: { subscription: { unsubscribe: vi.fn() } } });
});
afterEach(() => { cleanup(); window.history.replaceState({}, '', '/'); });

describe('portal nasabah ditutup: tidak ada jalan masuk, daftar, atau beli', () => {
  it.each(['/custapp', '/custapp/polis'])('%s menampilkan keterangan, bukan formulir', async (path) => {
    open(path);
    expect(await screen.findByRole('heading', { name: CLOSED })).toBeTruthy();
    expect(document.querySelector('input')).toBeNull();
    // WhatsApp SurePath dimatikan sampai ada nomor resmi; email jadi jalannya.
    expect(screen.queryByRole('link', { name: /whatsapp/i })).toBeNull();
    expect(screen.getByRole('link', { name: /halo@myinsurepath\.com/ })).toBeTruthy();
  });

  it('pemilih aplikasi tidak menawarkan nasabah, dan menjelaskan sebabnya', async () => {
    open('/login');
    expect(await screen.findByRole('link', { name: /^Mitra/ })).toBeTruthy();
    const links = screen.getAllByRole('link').filter(a => a.getAttribute('href') === '/custapp');
    expect(links).toHaveLength(1);
    expect(links[0].textContent).toMatch(/ditutup sementara/i);
  });

  it('aplikasi yang dipasang dari website dibuka di pemilih aplikasi, bukan di layar buntu', async () => {
    open('/custapp?source=pwa', null, { appMode: true });
    expect(await screen.findByRole('link', { name: /^Mitra/ })).toBeTruthy();
  });

  it.each(['/custapp', '/choose-app', '/alamat-lain'])('akun nasabah yang masih masuk melihat keterangan di %s', async (path) => {
    const { props } = open(path, { role: 'CUSTOMER', name: 'Citra Dewi' });
    expect(await screen.findByRole('heading', { name: CLOSED })).toBeTruthy();
    expect(screen.queryByText('PORTAL NASABAH')).toBeNull();
    expect(screen.getByText('Halo Citra')).toBeTruthy();
    fireEvent.click(screen.getByRole('link', { name: /hapus akun saya/i }));
    expect(props.navigate).toHaveBeenCalledWith('/hapus-akun');
    fireEvent.click(screen.getByRole('button', { name: /keluar/i }));
    expect(props.onLogout).toHaveBeenCalledTimes(1);
  });

  it('akun lain yang tersasar mendapat jalan ke portalnya, bukan tombol hapus akun', async () => {
    const { props } = open('/alamat-lain', { role: 'MARKETING', name: 'Mira' });
    fireEvent.click(await screen.findByRole('button', { name: /buka portal anda/i }));
    expect(props.navigate).toHaveBeenCalledWith('/marketingapp');
    expect(screen.queryByRole('link', { name: /hapus akun/i })).toBeNull();
  });

  it('halaman produk mengarahkan pembeli ke tim, bukan ke formulir masuk', async () => {
    open('/product/car');
    const buy = await screen.findAllByRole('link', { name: 'Hubungi tim lewat email' });
    expect(buy).toHaveLength(2);
    buy.forEach((link) => expect(link.getAttribute('href')).toMatch(/^mailto:halo@myinsurepath\.com\?subject=/));
    expect(screen.queryByRole('link', { name: /WhatsApp/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /Beli sekarang|Mulai sekarang/ })).toBeNull();
  });

  it('formulir umum hanya mendaftarkan mitra', async () => {
    open('/', null, { appMode: true });
    fireEvent.click(await screen.findByRole('tab', { name: /daftar/i }));
    expect(screen.queryByRole('button', { name: /^nasabah$/i })).toBeNull();
    expect(screen.getByText(/akan dibuat sebagai mitra/i)).toBeTruthy();
    expect(screen.getByRole('button', { name: /lanjut ke setup mitra/i })).toBeTruthy();
  });

  it('layar pilihan akun baru tidak memuat kartu nasabah', () => {
    render(<RoleSelectionScreen authUser={{ id: 'u', name: 'Rina', email: 'rina@contoh.id' }} onComplete={vi.fn()} onCancel={vi.fn()} />);
    expect(screen.queryByText('Nasabah')).toBeNull();
    expect(screen.getByText('Mitra')).toBeTruthy();
    expect(screen.getByText('Klien Korporat')).toBeTruthy();
  });
});

describe('profil nasabah baru tidak dibuat selama ditutup', () => {
  const user = { id: 'u1', email: 'rina@contoh.id', user_metadata: { role: 'CUSTOMER' } };

  it('konfirmasi email atau Google baru berhenti sebelum membuat akun', async () => {
    api.fetchMyProfileForLogin.mockResolvedValue({ noProfile: true });
    expect(await loadSignInProfile(user, null)).toEqual({ kind: 'customer-closed' });
    expect(await loadSignInProfile({ ...user, user_metadata: {} }, 'CUSTOMER')).toEqual({ kind: 'customer-closed' });
    expect(api.ensureProfile).not.toHaveBeenCalled();
  });

  it('yang membuka Apps Mitra ditanya dulu, dan pendaftaran mitra tidak berubah', async () => {
    api.fetchMyProfileForLogin.mockResolvedValue({ noProfile: true });
    expect(await loadSignInProfile(user, 'AGENT')).toEqual({ kind: 'choose-role' });
    expect(api.ensureProfile).not.toHaveBeenCalled();
    api.ensureProfile.mockResolvedValue({ id: 'u2', role: 'AGENT', __existed: false });
    expect(await loadSignInProfile({ id: 'u2', email: 'm@contoh.id', user_metadata: {} }, 'AGENT')).toMatchObject({ kind: 'ready', created: true });
  });

  it('akun nasabah yang sudah ada tetap terbaca, supaya bisa dihapus pemiliknya', async () => {
    api.fetchMyProfileForLogin.mockResolvedValue({ profile: { id: 'u1', role: 'CUSTOMER' } });
    expect(await loadSignInProfile(user, 'CUSTOMER')).toMatchObject({ kind: 'ready', created: false });
  });
});

describe('hapus akun tetap berfungsi', () => {
  it('nasabah masuk di halaman itu sendiri, tanpa jalan mendaftar', async () => {
    const { props, rerender } = open('/hapus-akun');
    fireEvent.click(await screen.findByRole('button', { name: /masuk sebagai nasabah/i }));
    expect(props.navigate).not.toHaveBeenCalled();
    expect(await screen.findByLabelText('Alamat email')).toBeTruthy();
    expect(screen.queryByRole('tab')).toBeNull();

    api.supabase.auth.signInWithPassword.mockResolvedValue({ data: { user: { id: 'u1', email: 'citra@contoh.id', user_metadata: {} } }, error: null });
    api.fetchMyProfileForLogin.mockResolvedValue({ profile: { id: 'u1', role: 'CUSTOMER', name: 'Citra', email: 'citra@contoh.id' } });
    fireEvent.change(screen.getByLabelText('Alamat email'), { target: { value: 'citra@contoh.id' } });
    fireEvent.change(screen.getByLabelText('Kata sandi'), { target: { value: 'rahasia123' } });
    fireEvent.click(screen.getByRole('button', { name: /^masuk$/i }));
    await waitFor(() => expect(props.onAuthSuccess).toHaveBeenCalledWith(expect.objectContaining({ id: 'u1', role: 'CUSTOMER' })));

    rerender(<AppRoutes {...props} currentUser={{ role: 'CUSTOMER', name: 'Citra' }} />);
    expect(await screen.findByRole('button', { name: /hapus akun saya/i })).toBeTruthy();
  });

  it('dari formulir masuknya bisa kembali ke halaman hapus akun', async () => {
    open('/hapus-akun');
    fireEvent.click(await screen.findByRole('button', { name: /masuk sebagai nasabah/i }));
    fireEvent.click(await screen.findByRole('button', { name: 'Kembali' }));
    expect(await screen.findByRole('heading', { name: /hapus akun surepath/i })).toBeTruthy();
  });

  it('email tanpa akun diberi tahu, tidak dibuatkan akun', async () => {
    open('/hapus-akun');
    fireEvent.click(await screen.findByRole('button', { name: /masuk sebagai nasabah/i }));
    api.supabase.auth.signInWithPassword.mockResolvedValue({ data: { user: { id: 'u9', email: 'baru@contoh.id', user_metadata: {} } }, error: null });
    api.fetchMyProfileForLogin.mockResolvedValue({ noProfile: true });
    fireEvent.change(await screen.findByLabelText('Alamat email'), { target: { value: 'baru@contoh.id' } });
    fireEvent.change(screen.getByLabelText('Kata sandi'), { target: { value: 'rahasia123' } });
    fireEvent.click(screen.getByRole('button', { name: /^masuk$/i }));
    expect((await screen.findByRole('alert')).textContent).toMatch(/belum punya akun SurePath/i);
    expect(api.ensureProfile).not.toHaveBeenCalled();
    expect(api.supabase.auth.signOut).toHaveBeenCalled();
  });

  it('di dalam app toko halamannya juga terbuka', async () => {
    portal.native = true;
    open('/hapus-akun');
    expect(await screen.findByRole('heading', { name: /hapus akun surepath/i })).toBeTruthy();
  });
});

describe('tautan yang diterima klien tetap terbuka, apa pun setelannya', () => {
  const token = 'a'.repeat(64);
  const LINKS: [string, string][] = [
    ['/q/SPabc12345', 'PENAWARAN'], [`/sppa/${token}`, 'PERSETUJUAN SPPA'], [`/polis/${token}`, 'E-POLIS'],
    ['/payment/success', 'PEMBAYARAN'], ['/payment/failed', 'PEMBAYARAN'],
    ['/review/123e4567-e89b-12d3-a456-426614174000', 'REVIEW ASURANSI'],
  ];
  for (const isOpen of [false, true]) {
    for (const native of [false, true]) {
      it.each(LINKS)(`${isOpen ? 'terbuka' : 'tertutup'}, ${native ? 'app toko' : 'web'}: %s`, async (path, page) => {
        portal.open = isOpen;
        portal.native = native;
        const first = open(path);
        expect(await screen.findByText(page)).toBeTruthy();
        first.unmount();
        open(path, { role: 'CUSTOMER', name: 'Citra' });
        expect(await screen.findByText(page)).toBeTruthy();
      });
    }
  }
});

describe('portal lain tidak berubah', () => {
  it.each([
    ['/agapps', { role: 'AGENT', name: 'Budi' }, 'PORTAL MITRA'],
    ['/b2bapps', { role: 'B2B_CLIENT', name: 'PT Contoh' }, 'PORTAL B2B'],
    ['/admin', { role: 'OPERATOR', name: 'Oki' }, 'CMS ADMIN'],
    ['/marketingapp', { role: 'MARKETING', name: 'Mira' }, 'PORTAL MARKETING'],
    ['/admin', { role: 'ADMIN', name: 'Ani' }, 'CMS ADMIN'],
    ['/admin', { role: 'MASTER_ADMIN', name: 'Rol' }, 'CMS ADMIN'],
    ['/b2bapps', null, 'MASUK B2B'],
    ['/admin', null, 'MASUK ADMIN'],
  ])('%s', async (path, user, page) => {
    open(path, user);
    expect(await screen.findByText(page)).toBeTruthy();
  });

  it.each([['sudah masuk', { role: 'OPERATOR', name: 'Oki' }], ['belum masuk', null]])('alamat Operator yang lama diteruskan ke Admin: %s', async (_keadaan, user) => {
    const { props } = open('/operatorapp', user);
    await waitFor(() => expect(props.navigate).toHaveBeenCalledWith('/admin'));
    expect(screen.queryByText('PORTAL NASABAH')).toBeNull();
  });

  it('agen di /custapp tetap dipantulkan ke app-nya', async () => {
    const { props } = open('/custapp', { role: 'AGENT', name: 'Budi' });
    await waitFor(() => expect(props.navigate).toHaveBeenCalledWith('/agapps'));
  });

  it('akun dengan beberapa aplikasi langsung ke yang masih terbuka', () => {
    expect(effectiveAppsFor({ role: UserRole.OPERATOR, allowed_apps: ['CUSTOMER', 'OPERATOR'] })).toEqual(['ADMIN']);
    expect(effectiveAppsFor({ role: UserRole.MASTER_ADMIN, allowed_apps: ['ADMIN', 'AGENT', 'CUSTOMER'] })).toEqual(['ADMIN', 'AGENT']);
    expect(effectiveAppsFor({ role: UserRole.CUSTOMER, allowed_apps: ['CUSTOMER'] })).toEqual(['CUSTOMER']);
    expect(effectiveAppsFor({ role: UserRole.AGENT, allowed_apps: ['AGENT'] })).toEqual(['AGENT']);
  });
});

describe('app toko selama ditutup', () => {
  it('langsung ke Apps Mitra, dan /custapp menampilkan keterangannya', async () => {
    for (const p of ['/', '/login', '/choose-app', '/products']) {
      expect(nativeRouteDecision(p, null, '', false), p).toEqual({ kind: 'redirect', to: '/agapps' });
    }
    expect(nativeRouteDecision('/custapp', null, '', false)).toEqual({ kind: 'pass' });
    expect(nativeRouteDecision('/agapps', null, '', false)).toEqual({ kind: 'pass' });
    portal.native = true;
    open('/custapp');
    expect(await screen.findByRole('heading', { name: CLOSED })).toBeTruthy();
    expect(screen.queryByRole('link', { name: /kembali ke website/i })).toBeNull();
  });
});

describe('dibuka lagi dengan satu setelan', () => {
  beforeEach(() => { portal.open = true; });

  it('formulir, pilihan aplikasi, dan portalnya kembali', async () => {
    const a = open('/custapp');
    expect(await screen.findByRole('tab', { name: /daftar/i })).toBeTruthy();
    a.unmount();
    const b = open('/login');
    expect((await screen.findByRole('link', { name: /^Nasabah/ })).textContent).not.toMatch(/ditutup/i);
    b.unmount();
    open('/custapp', { role: 'CUSTOMER', name: 'Citra' });
    expect(await screen.findByText('PORTAL NASABAH')).toBeTruthy();
  });

  it('halaman produk kembali menawarkan beli sendiri', async () => {
    const { props } = open('/product/car');
    fireEvent.click(await screen.findByRole('button', { name: /Beli sekarang/ }));
    expect(props.navigate).toHaveBeenCalledWith('/choose-app');
    expect(screen.queryByRole('link', { name: 'Beli lewat WhatsApp' })).toBeNull();
  });

  it('halaman hapus akun kembali memakai formulir di /custapp', async () => {
    const { props } = open('/hapus-akun');
    fireEvent.click(await screen.findByRole('button', { name: /masuk sebagai nasabah/i }));
    expect(props.navigate).toHaveBeenCalledWith('/custapp');
  });
});

it('hanya alamat portal nasabah yang ditutup', () => {
  expect(['/custapp', '/custapp/klaim'].every(isCustomerPortalPath)).toBe(true);
  expect(['/', '/custapplain', '/agapps', '/hapus-akun', '/q/abc'].some(isCustomerPortalPath)).toBe(false);
});
