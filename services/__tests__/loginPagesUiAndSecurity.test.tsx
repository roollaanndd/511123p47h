import { describe, it, expect, vi, beforeEach } from 'vitest';
import { readFileSync } from 'fs';
import { join } from 'path';
import { render, screen, fireEvent } from '@testing-library/react';
import { Language, UserRole } from '../../types';

// Mock Google GIS & Supabase auth so login components render deterministically in jsdom
vi.mock('../googleAuth', () => ({
  initializeGoogleButton: vi.fn(() => () => {}),
  googleAuthErrorMessage: vi.fn((e: unknown) => String(e)),
}));

vi.mock('../supabaseService', () => ({
  supabase: {
    auth: {
      getSession: vi.fn().mockResolvedValue({ data: { session: null } }),
      onAuthStateChange: vi.fn(() => ({ data: { subscription: { unsubscribe: vi.fn() } } })),
      signInWithPassword: vi.fn().mockResolvedValue({ data: { user: null, session: null }, error: { message: 'Invalid login credentials' } }),
      signOut: vi.fn().mockResolvedValue({}),
      resetPasswordForEmail: vi.fn().mockResolvedValue({ error: null }),
    },
  },
  ensureProfile: vi.fn(),
  fetchMyProfileForLogin: vi.fn(),
}));

import AuthGate from '../../components/AuthGate';
import AdminLogin from '../../components/admin/AdminLogin';
import OperatorLogin from '../../components/operator/OperatorLogin';
import InsurerLogin from '../../components/insurer/InsurerLogin';
import PublicAppChooser from '../../components/PublicAppChooser';
import AppSelector from '../../components/AppSelector';

const ROOT = join(__dirname, '../..');
const read = (rel: string) => readFileSync(join(ROOT, rel), 'utf8');

describe('Login pages shared split-shell & Admin visual alignment contracts', () => {
  it('AuthGate, AdminLogin, OperatorLogin, and InsurerLogin adopt LoginSplitShell', () => {
    expect(read('components/AuthGate.tsx')).toMatch(/LoginSplitShell/);
    expect(read('components/admin/AdminLogin.tsx')).toMatch(/LoginSplitShell/);
    expect(read('components/operator/OperatorLogin.tsx')).toMatch(/LoginSplitShell/);
    expect(read('components/insurer/InsurerLogin.tsx')).toMatch(/LoginSplitShell/);
  });

  it('non-B2B login screens have no legacy orange-tail gradient CTA or sub-11px text-[10px]', () => {
    expect(read('components/admin/AdminLogin.tsx')).not.toMatch(/#f97316/);
    expect(read('components/AuthGate.tsx')).not.toMatch(/#f59e0b 140%/);
    expect(read('components/AppSelector.tsx')).not.toMatch(/text-\[10px\]/);
  });
});

describe('AuthGate role-aware UI (Agent Apps vs Customer App)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders dedicated Agent / Mitra portal identity when intendedRole is AGENT (/agapps)', () => {
    render(
      <AuthGate
        onAuthSuccess={vi.fn()}
        initialLang={Language.ID}
        intendedRole={UserRole.AGENT}
      />,
    );

    expect(screen.getAllByText(/Mitra/i).length).toBeGreaterThan(0);
    expect(screen.getByLabelText(/^Alamat email$/i)).toBeTruthy();
    expect(screen.getByLabelText(/^Kata sandi$/i)).toBeTruthy();
    expect(screen.getByRole('button', { name: /tampilkan kata sandi/i })).toBeTruthy();
  });

  it('renders Customer identity when intendedRole is CUSTOMER (/custapp) and switches to Forgot Password', () => {
    render(
      <AuthGate
        onAuthSuccess={vi.fn()}
        initialLang={Language.ID}
        intendedRole={UserRole.CUSTOMER}
      />,
    );

    expect(screen.getAllByText(/Nasabah/i).length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('button', { name: /lupa password/i }));
    expect(screen.getByRole('heading', { name: /atur ulang password/i })).toBeTruthy();
  });
});

describe('AdminLogin, OperatorLogin, InsurerLogin, PublicAppChooser & AppSelector accessibility', () => {
  it('AdminLogin provides accessible Email, Password, and show-password controls', () => {
    render(<AdminLogin onLoginSuccess={vi.fn()} onBack={vi.fn()} />);

    expect(screen.getByRole('heading', { name: /Admin Portal/i })).toBeTruthy();
    expect(screen.getByLabelText(/^Email$/i)).toBeTruthy();
    expect(screen.getByLabelText(/^Password$/i)).toBeTruthy();
    expect(screen.getByRole('button', { name: /show password|tampilkan kata sandi/i })).toBeTruthy();
  });

  it('OperatorLogin preserves required E2E selectors', () => {
    render(<OperatorLogin onLoginSuccess={vi.fn()} onBack={vi.fn()} />);

    expect(screen.getByRole('heading', { name: /Operator App/i })).toBeTruthy();
    expect(screen.getByLabelText('Email')).toBeTruthy();
    expect(screen.getByLabelText('Operator password')).toBeTruthy();
    expect(screen.getByRole('button', { name: /show password/i })).toBeTruthy();
  });

  it('InsurerLogin supports clearing pasted token and renders Insurer Portal heading', () => {
    render(<InsurerLogin onLoginSuccess={vi.fn()} onBack={vi.fn()} />);

    expect(screen.getByRole('heading', { name: /Insurer/i })).toBeTruthy();
    const input = screen.getByPlaceholderText(/paste token/i) as HTMLInputElement;
    fireEvent.change(input, { target: { value: 'tok-abc-123' } });
    expect(input.value).toBe('tok-abc-123');
    fireEvent.click(screen.getByRole('button', { name: /hapus token/i }));
    expect(input.value).toBe('');
  });

  it('PublicAppChooser & AppSelector render expected headings and workspace entries', () => {
    render(<PublicAppChooser />);
    expect(screen.getByRole('heading', { name: /pilih aplikasi/i })).toBeTruthy();
    expect(screen.getByRole('link', { name: /^Nasabah/i })).toBeTruthy();

    render(
      <AppSelector
        user={{ name: 'Rina', allowed_apps: ['AGENT', 'OPERATOR', 'ADMIN'] }}
        onSelect={vi.fn()}
        onLogout={vi.fn()}
      />,
    );
    expect(screen.getByText(/Agent App/i)).toBeTruthy();
    expect(screen.getByText(/Admin CMS/i)).toBeTruthy();
  });
});
