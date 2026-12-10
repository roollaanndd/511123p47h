import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';

const pwa = { installed: false, canPrompt: false, method: 'ios-safari' as string, standalone: false, mobile: true };

vi.mock('../supabaseService', () => ({ fetchWebsiteSection: vi.fn(async () => null) }));
vi.mock('../pwaInstall', () => ({
  usePwaInstall: () => ({ installed: pwa.installed, canPrompt: pwa.canPrompt, method: pwa.method }),
  promptInstall: vi.fn(async () => 'accepted'),
  isStandalone: () => pwa.standalone,
  isMobileView: () => pwa.mobile,
  isAndroid: () => false,
}));
vi.mock('../appViewport', () => ({ isAppMode: () => false }));
vi.mock('../../components/shared/InstallAppSheet', () => ({
  default: () => <div data-testid="install-sheet" />,
}));

import AgentOnboardingTour from '../../components/agent/AgentOnboardingTour';
import AgentInstallCard from '../../components/agent/AgentInstallCard';
import { promptInstall } from '../pwaInstall';

beforeEach(() => {
  localStorage.clear();
  Object.assign(pwa, { installed: false, canPrompt: false, method: 'ios-safari', standalone: false, mobile: true });
  window.matchMedia = window.matchMedia || ((() => ({ matches: true, addEventListener() {}, removeEventListener() {} })) as never);
});
afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe('AgentOnboardingTour', () => {
  it('walks four intro slides then the install step, and Nanti saja completes', async () => {
    const done = vi.fn();
    const { container } = render(<AgentOnboardingTour lang="ID" onComplete={done} />);
    expect(container.querySelectorAll('section.ag-onb__slide')).toHaveLength(5);
    for (let i = 0; i < 4; i++) fireEvent.click(screen.getByRole('button', { name: /Lanjut/ }));
    expect(screen.getByRole('heading', { name: 'Pasang Apps Mitra di HP Anda' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Lihat cara pasang/ }));
    expect(screen.getByTestId('install-sheet')).toBeTruthy();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Nanti saja' })); await new Promise(r => setTimeout(r, 300)); });
    expect(done).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem('SP_ONBOARDED_AGENT')).toBe('1');
  });

  it('skips the install step when already running as an installed app', () => {
    pwa.standalone = true;
    const { container } = render(<AgentOnboardingTour lang="ID" onComplete={() => {}} />);
    expect(container.querySelectorAll('section.ag-onb__slide')).toHaveLength(4);
    expect(container.textContent).not.toContain('Pasang Apps Mitra di HP Anda');
  });

  it('Lewati finishes and remembers the agent has onboarded', async () => {
    const done = vi.fn();
    render(<AgentOnboardingTour lang="ID" onComplete={done} />);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Lewati' })); await new Promise(r => setTimeout(r, 300)); });
    expect(done).toHaveBeenCalled();
    expect(localStorage.getItem('SP_ONBOARDED_AGENT')).toBe('1');
  });

  it('uses the native install prompt when the browser offers one', async () => {
    pwa.method = 'native';
    const done = vi.fn();
    render(<AgentOnboardingTour lang="ID" onComplete={done} />);
    for (let i = 0; i < 4; i++) fireEvent.click(screen.getByRole('button', { name: /Lanjut/ }));
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /Pasang aplikasi/ })); await new Promise(r => setTimeout(r, 300)); });
    expect(promptInstall).toHaveBeenCalled();
    expect(done).toHaveBeenCalled();
  });
});

describe('AgentInstallCard', () => {
  it('shows on a phone browser and snoozes on Nanti', () => {
    const { container } = render(<AgentInstallCard lang="ID" />);
    expect(screen.getByTestId('agent-install-card')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Nanti saja' }));
    expect(container.querySelector('[data-testid="agent-install-card"]')).toBeNull();
    cleanup();
    render(<AgentInstallCard lang="ID" />);
    expect(screen.queryByTestId('agent-install-card')).toBeNull();
  });

  it('stays hidden once installed or on desktop', () => {
    pwa.installed = true;
    render(<AgentInstallCard lang="ID" />);
    expect(screen.queryByTestId('agent-install-card')).toBeNull();
    cleanup();
    pwa.installed = false; pwa.mobile = false;
    render(<AgentInstallCard lang="ID" />);
    expect(screen.queryByTestId('agent-install-card')).toBeNull();
  });
});
