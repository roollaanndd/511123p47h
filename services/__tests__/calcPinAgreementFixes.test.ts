/**
 * Regression tests for:
 *   1. Premium calculator: no "Batas Bawah" / "Batas Atas" bounds shown.
 *   2. Agent PIN gate: existing agents who never configured a PIN are never
 *      trapped on "Masukkan PIN" (unknown cache -> setup, idle guard waits
 *      for pinChecking, and HTTP 409 on verify_pin auto-switches to setup).
 *   3. Agent T&C / agreement: getUserTcStatus & recordTcAcceptance route
 *      through data-gateway (service_role) so existing approved agents with
 *      a signed sp_agent_agreements row or Google OAuth dual-ID are never
 *      re-prompted to approve the agreement.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../db', () => ({
  supabase: {
    auth: { getSession: vi.fn(async () => ({ data: { session: null } })) },
    from: vi.fn(() => ({
      select: vi.fn(() => ({
        eq: vi.fn(() => ({
          maybeSingle: vi.fn(async () => ({ data: null, error: null })),
          limit: vi.fn(() => ({
            maybeSingle: vi.fn(async () => ({ data: null, error: null })),
          })),
        })),
      })),
    })),
  },
  callGateway: vi.fn(),
}));

import { callGateway } from '../db';
import { getUserTcStatus, recordTcAcceptance } from '../agreements';

const gw = vi.mocked(callGateway);
const ROOT = process.cwd();
const read = (rel: string) => readFileSync(join(ROOT, rel), 'utf8');

describe('1. Premium calculator removes Batas Bawah / Batas Atas', () => {
  it('PremiumCalcWidget does not render Batas Bawah or Batas Atas labels', () => {
    const src = read('src/pages/site/PremiumCalcWidget.tsx');
    expect(src).not.toContain('Batas Bawah');
    expect(src).not.toContain('Batas Atas');
    expect(src).not.toContain('Lower Limit');
    expect(src).not.toContain('Upper Limit');
    expect(src).toContain('bands.mid.annual');
  });

  it('PremiumCalculatorPage does not show batas bawah wording', () => {
    const src = read('src/pages/PremiumCalculatorPage.tsx');
    expect(src).not.toContain('(batas bawah OJK)');
    expect(src).not.toContain('OJK lower limit');
  });
});

describe('2. Agent PIN gate never traps unconfigured existing agents', () => {
  it('App.tsx only locks accounts that have a PIN, and guards the idle lock during pinChecking', () => {
    const src = read('App.tsx');
    // v2.93.0: akun tanpa PIN tidak pernah dikunci; PIN-nya dibuat saat Dompet pertama dibuka.
    expect(src).toContain('if (status.configured && !isAgentPinUnlocked(agentUserId)) setPinGate({ userId: agentUserId });');
    expect(src).toContain('if (cachedPinConfigured(agentUserId) !== true) return false;');
    expect(src).toContain('if (!agentUserId || pinChecking) return;');
  });

  it('the portal asks for a new PIN only when it knows there is none, and only at the wallet', () => {
    const src = read('components/agent/AgentPortal.tsx');
    expect(src).toContain("if (known === false) setPinSetup('dompet');");
    expect(src).toMatch(/if \(!cancelled && !s\.configured\) setPinSetup\('dompet'\)/);
    // Tanpa PIN, Dompet tetap tertutup.
    expect(src).toContain("if (pinSetup === 'dompet') handleTabChange('home');");
  });

  it('AgentPinGate auto-switches to setup on verify_pin 409 and to unlock on set_pin 409', () => {
    const src = read('components/agent/AgentPinGate.tsx');
    expect(src).toContain('e instanceof AgentPinError && e.status === 409');
    expect(src).toContain("setEffectiveMode('setup')");
    expect(src).toContain("setEffectiveMode('unlock')");
  });
});

describe('3. Agent T&C / agreement does not re-prompt existing approved agents', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  it('getUserTcStatus returns true via gateway get_my_profile even when direct RLS select returns null', async () => {
    gw.mockResolvedValueOnce({ data: { id: 'agent-1', tc_accepted: true } });

    await expect(getUserTcStatus('agent-1')).resolves.toBe(true);
    expect(gw).toHaveBeenCalledWith('get_my_profile');
  });

  it('getUserTcStatus returns true when agent already signed sp_agent_agreements even if tc_accepted is false', async () => {
    gw.mockResolvedValueOnce({ data: { id: 'agent-2', tc_accepted: false } });
    gw.mockResolvedValueOnce({
      data: { id: 'agr-2', agent_id: 'agent-2', agreement_no: 'SP-AGR-2', doc_version: 'v1.0-2026' },
      required: true,
      active_version: 'v1.0-2026',
    });

    await expect(getUserTcStatus('agent-2')).resolves.toBe(true);
  });

  it('recordTcAcceptance persists through data-gateway record_tc_acceptance', async () => {
    gw.mockResolvedValueOnce({ data: { reference_number: 'TC-2026-123456' } });

    const ref = await recordTcAcceptance('agent-3');
    expect(ref).toBe('TC-2026-123456');
    expect(gw).toHaveBeenCalledWith('record_tc_acceptance', expect.objectContaining({ tnc_version: expect.any(String) }));
  });
});
