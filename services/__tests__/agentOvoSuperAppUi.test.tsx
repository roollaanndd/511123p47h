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
  it('agent-glass.css defines curved OVO stage backdrop, per-screen background variations, ambient aurora, multi-tone squircles, and reduced-motion guards', () => {
    const css = read('src/styles/agent-glass.css');

    // Curved OVO backdrop stage + 6 screen background variations
    expect(css).toContain('.ag-stage-backdrop');
    expect(css).toContain('.ag-app[data-screen="home"]');
    expect(css).toContain('.ag-app[data-screen="commission"]');
    expect(css).toContain('.ag-app[data-screen="policy"]');
    expect(css).toContain('.ag-app[data-screen="clients"]');
    expect(css).toContain('.ag-app[data-screen="claims"]');
    expect(css).toContain('.ag-app[data-screen="profile"]');

    // Ambient aurora orbs + adaptive topbar over hero canopy
    expect(css).toContain('@keyframes ag-orb-float-a');
    expect(css).toContain('.ag-topbar[data-hero-stage="true"]');

    // Multi-tone OVO squircle tiles + floating grid card + shimmer CTA + FAB halo
    expect(css).toContain('.ag-tile--sky');
    expect(css).toContain('.ag-tile--amber');
    expect(css).toContain('.ag-tile--teal');
    expect(css).toContain('.ag-tile--rose');
    expect(css).toContain('.ag-tile--gold');
    expect(css).toContain('.ag-ovo-grid-card');
    expect(css).toContain('.ag-hero__pill-cta::before');
    expect(css).toContain('.ag-dock__create::before');

    // Reduced-motion guard disables ambient/shimmer/halo/ripple animations
    const reducedBlock = css.slice(css.indexOf('@media (prefers-reduced-motion: reduce)'));
    expect(reducedBlock).toContain('.ag-hero__pill-cta::before');
    expect(reducedBlock).toContain('.ag-dock__create::before');
    expect(reducedBlock).toContain('.ag-ripple.is-rippling::after');
  });

  it('AgentPortal wires per-screen data-screen backdrop stage and AnimatePresence directional spring transitions', () => {
    const portal = read('components/agent/AgentPortal.tsx');
    expect(portal).toContain('data-screen={activeTab}');
    expect(portal).toContain('className="ag-stage-backdrop"');
    expect(portal).toContain('heroStage');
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
    expect(claims).toContain('ag-btn ag-btn--primary ag-btn--sm ag-press ag-ripple');
  });
});

describe('Agent App OVO Home, Shell & Tactile Click Ripple Interactions', () => {
  beforeEach(() => {
    try { localStorage.removeItem('sp_agent_hide_balance'); } catch { /* ignore */ }
  });

  it('AgentHome renders OVO floating balance + komisi card, multi-tone 8-icon service card, and fires click ripple on tap', () => {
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

    // Floating OVO hero + 8-icon multi-tone service card
    expect(container.querySelector('.ag-hero--ovo')).toBeTruthy();
    expect(container.querySelector('.ag-ovo-grid-card')).toBeTruthy();
    expect(container.querySelector('.ag-tile--sky')).toBeTruthy();
    expect(container.querySelector('.ag-tile--rose')).toBeTruthy();
    expect(container.querySelector('.ag-tile--gold')).toBeTruthy();

    // Secondary komisi pill navigates to commission
    const komisiPill = screen.getByRole('button', { name: /Komisi bulan ini:/i });
    fireEvent.click(komisiPill);
    expect(komisiPill.classList.contains('is-rippling')).toBe(true);
    expect(onNavigate).toHaveBeenCalledWith('commission');

    // Service card button triggers pointer ripple & navigates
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
