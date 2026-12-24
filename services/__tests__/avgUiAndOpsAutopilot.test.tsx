import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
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

const ROOT = path.resolve(__dirname, '..', '..');
const readRepo = (rel: string) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

describe('Pillar A — AVG-Style Polished White UI Revamp', () => {
  beforeEach(() => {
    cleanup();
    try { localStorage.removeItem('sp_agent_hide_balance'); } catch { /* ignore */ }
  });

  afterEach(() => {
    cleanup();
  });

  // M-21: lencana "Mitra aktif" dulu tertulis tetap.
  it.each([
    ['akun belum diverifikasi', { verified: false }, false],
    ['portal masih menunggu verifikasi', {}, true],
  ])('%s: lencana Beranda bukan "Mitra aktif"', (_n, agent, pending) => {
    render(<AgentHome agent={agent} agentId="a" stats={{ policiesCount: 0, clientsCount: 0, earned: 0, pendingCount: 0 }}
      recentCommissions={[]} onNavigate={vi.fn()} lang={Language.ID} walletBalance={0} pendingVerification={pending} />);
    expect(screen.queryByText(/Mitra aktif/)).toBeNull();
    expect(screen.getByText(/Menunggu verifikasi/)).toBeTruthy();
  });

  it('renders AgentHome (SurePath Clear) with partner chip, conversion ring, primary CTA, privacy toggle and quick shortcuts', () => {
    const onNavigate = vi.fn();
    const { container } = render(
      <AgentHome
        agent={{ name: 'Raka Pratama', verified: true }}
        agentId="agent-123"
        stats={{ policiesCount: 12, clientsCount: 20, earned: 4_500_000, pendingCount: 2 }}
        recentCommissions={[]}
        onNavigate={onNavigate}
        lang={Language.ID}
        walletBalance={1_750_000}
      />,
    );

    expect(screen.getByText(/Mitra aktif/)).toBeTruthy();
    // Conversion ring is drawn in the accent token (logo green), not a hex
    expect(container.querySelector('svg circle[stroke="var(--spc-accent)"]')).toBeTruthy();

    // Primary CTA goes straight to the purchase flow
    fireEvent.click(screen.getByRole('button', { name: /Jual polis/i }));
    expect(onNavigate).toHaveBeenCalledWith('quotes:buy');

    // Privacy toggle masks & restores wallet balance
    fireEvent.click(screen.getByRole('button', { name: /Sembunyikan saldo/i }));
    expect(screen.getByText('Rp •••••••')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Tampilkan saldo/i }));
    expect(screen.queryByText('Rp •••••••')).toBeNull();

    // Round shortcuts
    fireEvent.click(screen.getByRole('button', { name: /^Kalkulator$/i }));
    expect(onNavigate).toHaveBeenCalledWith('quotes:calc');
    fireEvent.click(screen.getByRole('button', { name: /^Kutipan PDF$/i }));
    expect(onNavigate).toHaveBeenCalledWith('quotes:quote');

    // Promo banner keeps onNavigate contract intact
    expect(screen.getByTestId('mock-promo-banner').getAttribute('data-has-nav')).toBe('true');
  });

  it('agent-glass.css maps legacy --ag-* tokens onto SurePath Clear roles; Customer and StepFlowShell keep their current look until migrated', () => {
    const css = readRepo('src/styles/agent-glass.css');
    expect(css).toContain('--ag-canvas: var(--spc-canvas);');
    expect(css).toContain('--ag-glass-strong: var(--spc-glass-strong);');
    expect(css).toContain('.ag-hero__pill-cta');
    expect(css).toContain('--ag-surface2:');
    expect(css).toContain('.ag-ripple');

    const customerPortal = readRepo('components/customer/CustomerPortal.tsx');
    expect(customerPortal).toContain('bg-[#F7F9FB]');
    expect(customerPortal).not.toContain('bg-[#092E2A]');

    const stepShell = readRepo('components/shared/StepFlowShell.tsx');
    expect(stepShell).toContain('from-[#00C46C] to-[#2B8040]');
  });
});

describe('Pillar B — Operations Autopilot Phase 2 (doku-webhook & daily-report)', () => {
  it('keeps B2B PAID and EXPIRED branches at top-level (not trapped inside PAID && order_id) and wires WA autopilot in doku-webhook', () => {
    const webhook = readRepo('supabase/functions/doku-webhook/index.ts');

    // Critical regression guard: B2B PAID + EXPIRED branches must be 4-space top-level inside try { ... }
    expect(webhook).toMatch(/\n {4}if \(status === 'PAID' && payment\.order_id\)/);
    expect(webhook).toMatch(/\n {4}if \(status === 'PAID' && payment\.batch_id\)/);
    expect(webhook).toMatch(/\n {4}if \(status === 'EXPIRED' && payment\.order_id\)/);
    expect(webhook).toMatch(/\n {4}if \(status === 'EXPIRED' && payment\.batch_id\)/);

    // Automated WhatsApp notifications aligned with Admin WA Automation rule keys
    expect(webhook).toContain("import { dispatchAutomatedWhatsApp } from '../_shared/waNotify.ts';");
    expect(webhook).toContain("event_type: 'PAYMENT_CONFIRMED'");
    expect(webhook).toContain("event_type: 'INSURER_FOLLOWUP'");
    expect(webhook).toContain("action: 'AUTO_DISPATCHED_AFTER_PAYMENT'");
  });

  it('adds finance/SLA reconciliation telemetry and WhatsApp Executive Morning Brief to daily-report', () => {
    const daily = readRepo('supabase/functions/daily-report/index.ts');
    expect(daily).toContain("import { dispatchAutomatedWhatsApp } from '../_shared/waNotify.ts';");
    expect(daily).toContain("Deno.env.get('ADMIN_DIGEST_WHATSAPP')");
    expect(daily).toContain(".eq('status', 'AMOUNT_MISMATCH')");
    expect(daily).toContain(".is('policy_number', null)");
    expect(daily).toContain(".from('sp_review_tokens')");
    expect(daily).toContain("event_type: 'DAILY_DIGEST'");
    expect(daily).toContain('channels.whatsapp');
  });
});

describe('Pillar C — Automated Renewal Engine (renewal-reminder-cron)', () => {
  it('enforces fail-closed constant-time x-cron-secret auth, H-30/H-14/H-7 dedup, dual WA outreach, and edge-function registration', () => {
    const cron = readRepo('supabase/functions/renewal-reminder-cron/index.ts');
    const configToml = readRepo('supabase/config.toml');
    const checkScript = readRepo('scripts/check-edge-functions.mjs');

    // Fail-closed constant-time secret verification
    expect(cron).toContain("import { timingSafeEqualStr } from '../_shared/timingSafe.ts';");
    expect(cron).toContain("req.headers.get('x-cron-secret')");
    expect(cron).toContain('timingSafeEqualStr(providedSecret, cronSecret)');
    expect(cron).toContain('status: 401');

    // Stages + deduplication + dual WhatsApp + in-app alert
    expect(cron).toContain("'H-30'");
    expect(cron).toContain("'H-14'");
    expect(cron).toContain("'H-7'");
    expect(cron).toContain(".eq('status', 'ISSUED')");
    expect(cron).toContain(".eq('metadata->>renewal_stage', stage)");
    expect(cron).toContain("event_type: 'RENEWAL_REMINDER'");
    expect(cron).toContain("type: 'RENEWAL_ALERT'");

    // Declared in config.toml and allowlisted in check-edge-functions.mjs
    expect(configToml).toMatch(/\[functions\.renewal-reminder-cron\]\s+verify_jwt = false/);
    expect(checkScript).toContain("'renewal-reminder-cron'");
  });
});
