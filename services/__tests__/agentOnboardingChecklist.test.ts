import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  buildOnboardingChecklist, shouldShowActivation, notePendingSeen, markActivationSeen,
  pendingSeenKey, activationSeenKey, referralLink, pickTrustProfile, type KeyValueStore,
} from '../agentOnboardingChecklist';

const memStore = (): KeyValueStore & { data: Record<string, string> } => {
  const data: Record<string, string> = {};
  return { data, getItem: k => (k in data ? data[k] : null), setItem: (k, v) => { data[k] = v; } };
};

const state = (c: ReturnType<typeof buildOnboardingChecklist>, id: string) => c.steps.find(s => s.id === id)?.state;

describe('buildOnboardingChecklist', () => {
  const signed = { agreementOk: true };
  const step = (c: ReturnType<typeof buildOnboardingChecklist>, id: string) => c.steps.find(s => s.id === id);

  it('shows a new partner three things, one of them already done', () => {
    const c = buildOnboardingChecklist({}, { agreementOk: false });
    expect(c.steps.map(s => [s.id, s.state])).toEqual([['email', 'done'], ['phone', 'todo'], ['identity', 'todo']]);
    expect([c.done, c.next]).toEqual([1, 'phone']);
  });

  it('opens each step where it can be finished', () => {
    const c = buildOnboardingChecklist({}, { agreementOk: false });
    expect([step(c, 'phone')?.opens, step(c, 'identity')?.opens]).toEqual(['phone', 'agreement']);
    // Sudah menandatangani tetapi NIK-nya kosong: tidak menandatangani dua kali.
    expect(step(buildOnboardingChecklist({}, signed), 'identity')?.opens).toBe('profile');
  });

  it('needs both the agreement and the KTP, and never a photo', () => {
    const nik = '3171012345678901';
    expect(state(buildOnboardingChecklist({ ktp: '3171' }, signed), 'identity')).toBe('todo');
    expect(state(buildOnboardingChecklist({ ktp: nik }, { agreementOk: false }), 'identity')).toBe('todo');
    expect(state(buildOnboardingChecklist({ ktp: nik }, signed), 'identity')).toBe('done');
    // A photo uploaded before v2.45.0 still counts.
    expect(state(buildOnboardingChecklist({ ktp_document_url: 'x/ktp.jpg' }, signed), 'identity')).toBe('done');
    expect(buildOnboardingChecklist({ phone: '0812', ktp: nik }, signed)).toMatchObject({ done: 3, next: null });
  });

  it('shows a rejected KTP with the operator reason, and sends the partner to the profile', () => {
    const c = buildOnboardingChecklist(
      { phone: '0812', ktp_document_url: 'k', identity_status: 'rejected', identity_reject_reason: ' Foto buram ' }, signed,
    );
    expect(step(c, 'identity')).toMatchObject({ state: 'rejected', note: 'Foto buram', opens: 'profile' });
    expect(c.next).toBe('identity');
  });

  it('trusts the server about the current agreement over an older acceptance', () => {
    const p = { tc_accepted: true, ktp: '3171012345678901' };
    expect(state(buildOnboardingChecklist(p), 'identity')).toBe('done');
    expect(state(buildOnboardingChecklist(p, { agreementOk: false }), 'identity')).toBe('todo');
  });

  it('copes with a missing profile', () => {
    expect(buildOnboardingChecklist(null).steps).toHaveLength(3);
  });
});

describe('activation screen', () => {
  it('only shows for a partner who was seen waiting, once', () => {
    const s = memStore();
    expect(shouldShowActivation(s, 'a1', 2)).toBe(false);
    notePendingSeen(s, 'a1');
    expect(s.data[pendingSeenKey('a1')]).toBe('1');
    expect(shouldShowActivation(s, 'a1', 1)).toBe(false);
    expect(shouldShowActivation(s, 'a1', 2)).toBe(true);
    markActivationSeen(s, 'a1');
    expect(s.data[activationSeenKey('a1')]).toBe('1');
    expect(shouldShowActivation(s, 'a1', 2)).toBe(false);
  });

  it('never shows for long-active partners or without storage', () => {
    expect(shouldShowActivation(memStore(), 'old', 2)).toBe(false);
    expect(shouldShowActivation(null, 'a1', 2)).toBe(false);
    expect(shouldShowActivation(memStore(), null, 2)).toBe(false);
  });

  it('survives a storage that throws', () => {
    const broken: KeyValueStore = { getItem: () => { throw new Error('x'); }, setItem: () => { throw new Error('x'); } };
    notePendingSeen(broken, 'a1');
    markActivationSeen(broken, 'a1');
    expect(shouldShowActivation(broken, 'a1', 2)).toBe(false);
  });

  it('builds the same referral link as Profil and Jaringan', () => {
    expect(referralLink('AGT01')).toBe('https://myinsurepath.com?ref=AGT01');
    expect(referralLink('  ')).toBe(null);
    expect(referralLink(null)).toBe(null);
  });
});

describe('profile snapshot from get_my_profile', () => {
  it('keeps only the checklist fields', () => {
    const p = pickTrustProfile({ phone: '0812', agent_code: 'A1', pin_hash: 'secret', email: 'x@y', bank: 'z' });
    expect(p).toEqual({ phone: '0812', agent_code: 'A1' });
  });

  it('copes with junk', () => {
    expect(pickTrustProfile(null)).toEqual({});
  });
});

describe('portal wiring', () => {
  const root = join(__dirname, '..', '..');
  const portal = readFileSync(join(root, 'components/agent/AgentPortal.tsx'), 'utf8');
  const activated = readFileSync(join(root, 'components/agent/AgentActivated.tsx'), 'utf8');

  it('shows the checklist while pending and the activation screen once', () => {
    expect(portal).toContain('<AgentOnboardingChecklistCard');
    expect(portal).toContain('buildOnboardingChecklist(trustProfile, { agreementOk })');
    expect(portal).toContain('<AgentActivated');
    expect(portal).toContain('markActivationSeen(');
  });

  it('activation screen respects reduced motion and is a labelled dialog', () => {
    expect(activated).toContain('useReducedMotion');
    expect(activated).toContain('role="dialog"');
    expect(activated).toContain('aria-labelledby="agent-activated-title"');
  });
});
