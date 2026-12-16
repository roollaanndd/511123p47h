// Regression & interaction tests for the OVO-inspired SurePath Agent Super-App UI
// (per-screen curved background variations, smooth AnimatePresence spring screen
// transitions, multi-tone squircle service card, and pointer-origin click ripples).
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { readFileSync } from 'fs';
import { join } from 'path';
import { Language } from '../../types';

vi.mock('../../components/agent/AgentPromoBanner', () => ({
  default: ({ onNavigate }: { onNavigate?: (tab: string) => void }) => (
    <div data-testid="mock-promo-banner" data-has-nav={String(Boolean(onNavigate))} />
  ),
}));

vi.mock('../../components/agent/RenewalAlerts', () => ({
  default: () => <div data-testid="mock-renewal-alerts" />,
}));

import AgentHome from '../../components/agent/AgentHome';
import { AgTopBar, AgDock } from '../../components/agent/ui/shell';

const ROOT = join(__dirname, '..', '..');
const read = (rel: string) => readFileSync(join(ROOT, rel), 'utf8');

describe('Agent App OVO Super-App Design System & Screen Transitions', () => {
  it('agent-glass.css renders the SurePath Clear skin: white canvas, neutral glass, monochrome tiles, reduced-motion guards (v2.10.0)', () => {
    const css = read('src/styles/agent-glass.css');
    const tokens = read('src/styles/sp-clear.css');

    // Design system v3: --ag-* tokens alias the --spc-* roles, canvas is white
    expect(css).toContain('--ag-canvas: var(--spc-canvas);');
    expect(tokens).toContain('--spc-canvas: var(--spc-ink-0);');
    expect(tokens).toMatch(/--spc-atmo-a: transparent;/);
    // The OVO canopy and aurora are retired, not merely hidden by screen
    expect(css).toMatch(/\.ag-stage-backdrop,\s*\n\.ag-aurora \{ display: none !important; \}/);

    // Accent and primary come from the logo green, never blue
    expect(tokens).toContain('--spc-primary: rgb(var(--spc-brand-700));');
    expect(tokens).not.toMatch(/azure/);

    // Every legacy tile tone collapses to one neutral capsule
    expect(css).toMatch(/\.ag-tile--sky, \.ag-tile--amber, \.ag-tile--teal, \.ag-tile--rose,/);
    expect(css).toContain('.ag-ovo-grid-card');
    expect(css).toContain('.ag-hero__pill-cta::before { content: none; }');

    // Reduced-motion guard still covers ripple and press transitions
    const reducedBlock = css.slice(css.indexOf('@media (prefers-reduced-motion: reduce)'));
    expect(reducedBlock).toContain('.ag-ripple.is-rippling::after');
    expect(reducedBlock).toContain('.ag-press');
  });

  it('AgentPortal keeps data-screen and AnimatePresence directional transitions, without the canopy hero stage', () => {
    const portal = read('components/agent/AgentPortal.tsx');
    expect(portal).toContain('data-screen={activeTab}');
    expect(portal).not.toMatch(/^\s*heroStage\s*$/m);
    expect(portal).toContain('<AnimatePresence mode="wait" initial={false}>');
    expect(portal).toContain('<motion.div');
    expect(portal).toContain('useReducedMotion');
  });

  it('Design Director audit guards: prevents white-on-white hero cards in Wallet/Commission and opaque bg-ds-bg backdrop seams', () => {
    const wallet = read('components/agent/AgentWallet.tsx');
    const commission = read('components/agent/AgentCommission.tsx');
    const crm = read('components/agent/AgentCRM.tsx');
    const leaderboard = read('components/agent/AgentLeaderboard.tsx');
    const claims = read('components/agent/AgentClaims.tsx');

    // No white-on-white .ag-hero cards
    expect(wallet).not.toContain('ag-hero p-5 text-white');
    expect(wallet).toContain('ag-hero ag-hero--ovo');
    expect(commission).not.toContain('ag-hero p-5 text-white');
    expect(commission).toContain('ag-hero ag-hero--ovo');

    // No opaque bg-ds-bg wrappers slicing through .ag-stage-backdrop
    expect(commission).not.toContain('sp-agent-commission bg-ds-bg');
    expect(crm).not.toContain('sp-agent-crm bg-ds-bg');
    expect(leaderboard).not.toContain('<div className="bg-ds-bg min-h-screen');

    // Primary emerald CTA instead of low-contrast white-on-white button in AgentClaims
    // (v2.36.0: the shared AgButton renders the same ag-btn--primary classes).
    expect(claims).toContain('<AgButton variant="primary" size="sm" icon="plus"');
  });
});

describe('Agent App OVO Home, Shell & Tactile Click Ripple Interactions', () => {
  beforeEach(() => {
    try { localStorage.removeItem('sp_agent_hide_balance'); } catch { /* ignore */ }
  });

  it('AgentHome renders the Clear balance card, monochrome feature grid, and fires click ripple on tap', () => {
    const onNavigate = vi.fn();
    const { container } = render(
      <AgentHome
        agent={{ name: 'Nadia Putri', agent_code: 'SP-AGT-09' }}
        agentId="agent-ovo-1"
        stats={{ policiesCount: 14, clientsCount: 20, totalCommissionMonth: 3_250_000 }}
        recentCommissions={[]}
        onNavigate={onNavigate}
        lang={Language.ID}
        walletBalance={2_400_000}
      />,
    );

    expect(container.querySelector('.ag-hero')).toBeTruthy();
    expect(container.querySelector('.ag-ovo-grid-card')).toBeTruthy();
    // Monochrome: no multi-tone tiles are rendered any more
    expect(container.querySelector('[class*="ag-tile--"]')).toBeNull();

    // Opening the wallet from the balance
    fireEvent.click(screen.getByRole('button', { name: /Buka dompet/i }));
    expect(onNavigate).toHaveBeenCalledWith('wallet');

    // Feature grid button triggers pointer ripple & navigates.
    // Tahap 2 DNA: Klaim ada di tab kedua (v2.41.0: "Menu cepat").
    fireEvent.click(screen.getByRole('tab', { name: /^Menu cepat$/i }));
    const klaimBtn = screen.getByRole('button', { name: /^Klaim$/i });
    fireEvent.click(klaimBtn);
    expect(klaimBtn.classList.contains('is-rippling')).toBe(true);
    expect(onNavigate).toHaveBeenCalledWith('claims');
  });

  it('AgTopBar enables heroStage transparency at scroll top and AgDock triggers ripple & active dot indicator', () => {
    const onSelect = vi.fn();
    const { container } = render(
      <>
        <AgTopBar
          eyebrow="Selamat pagi,"
          title="Nadia"
          initial="N"
          heroStage
          unreadCount={2}
          darkMode={false}
          onBellClick={vi.fn()}
          onToggleDark={vi.fn()}
          onAvatarClick={vi.fn()}
          labels={{ notifications: 'Notifikasi', theme: 'Tema', profile: 'Profil', menu: 'Menu fitur' }}
          menu={[{ id: 'home', label: 'Ringkasan', icon: 'spark' }]}
          activeId="home"
          onSelect={onSelect}
        />
        <AgDock
          tabs={[
            { id: 'home', label: 'Beranda', icon: 'home' },
            { id: 'policy', label: 'Polis', icon: 'policy' },
            { id: 'quotes', label: 'Buat', icon: 'plus', create: true },
            { id: 'commission', label: 'Dompet', icon: 'wallet' },
            { id: 'profile', label: 'Profil', icon: 'profile' },
          ]}
          activeId="home"
          onSelect={onSelect}
        />
      </>,
    );

    const topbar = container.querySelector('.ag-topbar');
    expect(topbar?.getAttribute('data-hero-stage')).toBe('true');
    expect(container.querySelector('.ag-dock__dot')).toBeTruthy();

    const polisTab = screen.getByRole('button', { name: 'Polis' });
    fireEvent.click(polisTab);
    expect(polisTab.classList.contains('is-rippling')).toBe(true);
    expect(onSelect).toHaveBeenCalledWith('policy');
  });
});
