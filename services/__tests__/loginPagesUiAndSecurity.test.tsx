import { describe, it, expect, vi, beforeEach } from 'vitest';
import { readFileSync } from 'fs';
import { join } from 'path';
import { render, screen, fireEvent } from '@testing-library/react';
import { Language, UserRole } from '../../types';

// Mock Google GIS & Supabase auth so login components render deterministically in jsdom
vi.mock('../googleAuth', () => ({
  initializeGoogleButton: vi.fn(() => () => {}),
  googleAuthErrorMessage: vi.fn((e: unknown) => String(e)),
  isGoogleSignInConfigured: vi.fn(() => false),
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
  it('AuthGate and OperatorLogin share LoginSplitShell; B2B, insurer and admin have their own photo stage', () => {
    expect(read('components/AuthGate.tsx')).toMatch(/LoginSplitShell/);
    expect(read('components/operator/OperatorLogin.tsx')).toMatch(/LoginSplitShell/);
    for (const [file, scene] of [
      ['components/b2b/B2BLogin.tsx', 'armada'],
      ['components/insurer/InsurerLogin.tsx', 'meja'],
      ['components/admin/AdminLogin.tsx', 'kabut'],
    ]) {
      expect(read(file)).toContain(`<PortalStage scene="${scene}"`);
      expect(read(file)).not.toMatch(/LoginSplitShell/);
    }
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
    expect(screen.getByLabelText(/^Kata sandi$/i)).toBeTruthy();
    expect(screen.getByRole('button', { name: /show password|tampilkan kata sandi/i })).toBeTruthy();
  });

  it('OperatorLogin preserves required E2E selectors', () => {
    render(<OperatorLogin onLoginSuccess={vi.fn()} onBack={vi.fn()} />);

    expect(screen.getByRole('heading', { name: /Operator App/i })).toBeTruthy();
    expect(screen.getByLabelText('Email')).toBeTruthy();
    expect(screen.getByLabelText('Operator password')).toBeTruthy();
    expect(screen.getByRole('button', { name: /show password/i })).toBeTruthy();
  });

  it('InsurerLogin is email-first, with the invite link as a secondary path', () => {
    render(<InsurerLogin onLoginSuccess={vi.fn()} onBack={vi.fn()} />);

    expect(screen.getByRole('heading', { name: /Insurer Portal/i })).toBeTruthy();
    const email = screen.getByLabelText(/^Email kantor$/i) as HTMLInputElement;
    expect(email.type).toBe('email');
    expect(email.autocomplete).toBe('email');
    fireEvent.click(screen.getByRole('button', { name: /punya link undangan/i }));
    const token = screen.getByLabelText(/link atau token undangan/i) as HTMLInputElement;
    fireEvent.change(token, { target: { value: 'tok-abc-123' } });
    expect(token.value).toBe('tok-abc-123');
    fireEvent.click(screen.getByRole('button', { name: /masuk dengan email/i }));
    expect(screen.getByLabelText(/^Email kantor$/i)).toBeTruthy();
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
