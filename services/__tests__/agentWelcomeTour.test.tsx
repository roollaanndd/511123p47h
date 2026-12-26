// Agent welcome tour (v2.17.0): step list, install step behaviour, the first
// action hand-off to AgentPortal, and the completion key the install nudge
// waits on.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act, cleanup } from '@testing-library/react';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const pwa = vi.hoisted(() => ({
  state: { installed: false, canPrompt: true, method: 'native' as string },
  promptInstall: vi.fn(async () => 'accepted' as const),
  snoozeInstallOffer: vi.fn(),
  appMode: false,
}));

vi.mock('../supabaseService', () => ({ fetchWebsiteSection: vi.fn(async () => null) }));
vi.mock('../pwaInstall', () => ({
  usePwaInstall: () => pwa.state,
  promptInstall: pwa.promptInstall,
  snoozeInstallOffer: pwa.snoozeInstallOffer,
}));
vi.mock('../appViewport', () => ({ isAppMode: () => pwa.appMode }));
vi.mock('../../components/shared/InstallAppSheet', () => ({
  default: () => <div data-testid="install-sheet" />,
}));

import AgentWelcomeTour from '../../components/agent/AgentWelcomeTour';
import { WELCOME_SEEN_KEY } from '../../components/agent/welcomeState';

const ROOT = join(__dirname, '..', '..');
const SOURCE = readFileSync(join(ROOT, 'components', 'agent', 'AgentWelcomeTour.tsx'), 'utf8');

const next = () => fireEvent.click(screen.getByRole('button', { name: /^Lanjut/ }));

beforeEach(() => {
  localStorage.clear();
  pwa.state = { installed: false, canPrompt: true, method: 'native' };
  pwa.appMode = false;
  pwa.promptInstall.mockClear();
  pwa.snoozeInstallOffer.mockClear();
  vi.useFakeTimers();
});
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe('AgentWelcomeTour', () => {
  it('greets the partner by first name and shows four steps when the browser can install', () => {
    render(<AgentWelcomeTour lang="ID" agentName="Rina Saputri" onComplete={vi.fn()} />);
    expect(screen.getByRole('heading', { name: 'Selamat datang, Rina' })).toBeTruthy();
    expect(screen.getByRole('progressbar').getAttribute('aria-label')).toBe('Langkah 1 dari 4');
  });

  it('leaves out the install step inside the APK or an installed PWA', () => {
    pwa.appMode = true;
    render(<AgentWelcomeTour lang="ID" onComplete={vi.fn()} />);
    expect(screen.getByRole('progressbar').getAttribute('aria-label')).toBe('Langkah 1 dari 3');
    next(); next();
    expect(screen.getByRole('heading', { name: 'Kirim penawaran pertama Anda' })).toBeTruthy();
  });

  it('leaves out the install step where the browser cannot install at all', () => {
    pwa.state = { installed: false, canPrompt: false, method: 'unsupported' };
    render(<AgentWelcomeTour lang="ID" onComplete={vi.fn()} />);
    expect(screen.getByRole('progressbar').getAttribute('aria-label')).toBe('Langkah 1 dari 3');
  });

  it('uses the native prompt when the browser offers one', async () => {
    render(<AgentWelcomeTour lang="ID" onComplete={vi.fn()} />);
    next(); next();
    expect(screen.getByRole('heading', { name: 'Pasang SurePath di HP Anda' })).toBeTruthy();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /Pasang aplikasi/ })); });
    expect(pwa.promptInstall).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('status').textContent).toMatch(/Terpasang/);
    await act(async () => { vi.advanceTimersByTime(800); });
    expect(screen.getByRole('heading', { name: 'Kirim penawaran pertama Anda' })).toBeTruthy();
  });

  it('does not push a partner forward after they went back during the install hand-off', async () => {
    render(<AgentWelcomeTour lang="ID" onComplete={vi.fn()} />);
    next(); next();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /Pasang aplikasi/ })); });
    fireEvent.click(screen.getByRole('button', { name: 'Kembali' }));
    await act(async () => { vi.advanceTimersByTime(800); });
    expect(screen.getByRole('heading', { name: 'Semua untuk berjualan, di satu tempat' })).toBeTruthy();
  });

  it('completes only once on a double tap', () => {
    const onComplete = vi.fn();
    render(<AgentWelcomeTour lang="ID" onComplete={onComplete} />);
    const skip = screen.getByRole('button', { name: 'Lewati' });
    fireEvent.click(skip);
    fireEvent.keyDown(window, { key: 'Escape' });
    act(() => { vi.advanceTimersByTime(300); });
    expect(onComplete).toHaveBeenCalledTimes(1);
  });

  it('opens the guided sheet on iPhone instead of pretending to install', () => {
    pwa.state = { installed: false, canPrompt: false, method: 'ios-safari' };
    render(<AgentWelcomeTour lang="ID" onComplete={vi.fn()} />);
    next(); next();
    fireEvent.click(screen.getByRole('button', { name: /Lihat caranya/ }));
    expect(screen.getByTestId('install-sheet')).toBeTruthy();
    expect(pwa.promptInstall).not.toHaveBeenCalled();
  });

  it('"Nanti saja" snoozes every install offer and moves on', () => {
    render(<AgentWelcomeTour lang="ID" onComplete={vi.fn()} />);
    next(); next();
    fireEvent.click(screen.getByRole('button', { name: 'Nanti saja' }));
    expect(pwa.snoozeInstallOffer).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('heading', { name: 'Kirim penawaran pertama Anda' })).toBeTruthy();
  });

  it('hands a verified partner straight to a new quote and records completion', () => {
    const onComplete = vi.fn();
    pwa.appMode = true;
    render(<AgentWelcomeTour lang="ID" onComplete={onComplete} />);
    next(); next();
    expect(localStorage.getItem('SP_ONBOARDED_AGENT')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Buat penawaran/ }));
    expect(localStorage.getItem('SP_ONBOARDED_AGENT')).toBe('1');
    act(() => { vi.advanceTimersByTime(300); });
    expect(onComplete).toHaveBeenCalledWith('quotes:quote');
  });

  it('invites an unverified partner to calculate a premium, which needs no paperwork', () => {
    const onComplete = vi.fn();
    pwa.appMode = true;
    render(<AgentWelcomeTour lang="ID" pendingVerification onComplete={onComplete} />);
    next(); next();
    expect(screen.getByRole('heading', { name: 'Hitung premi pertama Anda' })).toBeTruthy();
    expect(screen.getByText(/KTP dan perjanjian baru diminta sebelum order pertama/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Mulai hitung/ }));
    act(() => { vi.advanceTimersByTime(300); });
    expect(onComplete).toHaveBeenCalledWith('quick');
  });

  it('starts with what the app can do for a partner who already saw the welcome before signing in', () => {
    localStorage.setItem(WELCOME_SEEN_KEY, '1');
    pwa.appMode = true;
    render(<AgentWelcomeTour lang="ID" agentName="Rina Wijaya" onComplete={vi.fn()} />);
    expect(screen.queryByRole('heading', { name: /Selamat datang/ })).toBeNull();
    expect(screen.getByRole('heading', { name: 'Semua untuk berjualan, di satu tempat' })).toBeTruthy();
    expect(screen.getByRole('progressbar').getAttribute('aria-label')).toBe('Langkah 1 dari 2');
    next();
    expect(screen.getByRole('heading', { name: 'Kirim penawaran pertama Anda' })).toBeTruthy();
  });

  it('"Lewati" finishes without a target', () => {
    const onComplete = vi.fn();
    render(<AgentWelcomeTour lang="ID" onComplete={onComplete} />);
    fireEvent.click(screen.getByRole('button', { name: 'Lewati' }));
    act(() => { vi.advanceTimersByTime(300); });
    expect(localStorage.getItem('SP_ONBOARDED_AGENT')).toBe('1');
    expect(onComplete).toHaveBeenCalledWith(undefined);
  });

  it('ships its own art, no remote hosts, and asks for no OS permission it cannot use', () => {
    const code = SOURCE.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
    expect(code).not.toMatch(/https?:\/\//);
    expect(code).not.toMatch(/Notification\.requestPermission/);
    for (const name of ['jual', 'komisi', 'pasang', 'penawaran']) {
      expect(SOURCE).toContain(`art: '${name}'`);
      for (const size of [840, 1680]) {
        expect(existsSync(join(ROOT, 'public', 'art', 'kertas', `${name}-${size}.webp`))).toBe(true);
      }
    }
  });
});
