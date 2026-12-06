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

  it('renders AgentHome with AVG Polished White protection hero, pill CTA, privacy toggle, and 2×2 quick launch cards', () => {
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

    // AVG-style active shield pill + animated emerald circular ring
    expect(screen.getByText(/Mitra Aktif/)).toBeTruthy();
    expect(container.querySelector('svg circle[stroke="#00c16a"]')).toBeTruthy();

    // Primary full-pill CTA navigates directly to 5-step purchase flow
    const primaryCta = screen.getByRole('button', { name: /Mulai Beli Polis Cepat/i });
    fireEvent.click(primaryCta);
    expect(onNavigate).toHaveBeenCalledWith('quotes:buy');

    // Privacy toggle masks & restores wallet balance
    const hideBtn = screen.getByRole('button', { name: /Sembunyikan saldo/i });
    fireEvent.click(hideBtn);
    expect(screen.getByText('Rp •••••••')).toBeTruthy();
    const showBtn = screen.getByRole('button', { name: /Tampilkan saldo/i });
    fireEvent.click(showBtn);
    expect(screen.queryByText('Rp •••••••')).toBeNull();

    // 2×2 crisp white Quick Launch cards
    fireEvent.click(screen.getByRole('button', { name: /Kalkulator OJK/i }));
    expect(onNavigate).toHaveBeenCalledWith('quotes:calc');

    fireEvent.click(screen.getByRole('button', { name: /Penawaran PDF/i }));
    expect(onNavigate).toHaveBeenCalledWith('quotes:quote');

    fireEvent.click(screen.getByRole('button', { name: /Bantuan Klaim/i }));
    expect(onNavigate).toHaveBeenCalledWith('claims');

    // Promo banner keeps onNavigate contract intact
    expect(screen.getByTestId('mock-promo-banner').getAttribute('data-has-nav')).toBe('true');
  });

  it('enforces Polished White tokens in agent-glass.css, CustomerPortal, and StepFlowShell without dark light-mode hero slabs', () => {
    const css = readRepo('src/styles/agent-glass.css');
    expect(css).toContain('--ag-canvas: #f7f9fb;');
    expect(css).toContain('--ag-glass-strong: #ffffff;');
    expect(css).toContain('.ag-hero__pill-cta');
    expect(css).toContain('--ag-surface2:');
    expect(css).toContain('.ag-ripple');
    expect(css).toContain('.dark .ag-app');

    const customerPortal = readRepo('components/customer/CustomerPortal.tsx');
    expect(customerPortal).toContain('bg-[#F7F9FB]');
    expect(customerPortal).toContain('#00C16A');
    expect(customerPortal).toContain('rounded-full bg-gradient-to-r from-[#00C46C] to-[#059669]');
    expect(customerPortal).not.toContain('bg-[#092E2A]');

    const stepShell = readRepo('components/shared/StepFlowShell.tsx');
    expect(stepShell).toContain('from-[#00C46C] to-[#059669]');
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
