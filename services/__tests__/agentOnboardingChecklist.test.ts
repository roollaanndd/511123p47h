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
  it('starts a brand-new partner at the agreement step', () => {
    const c = buildOnboardingChecklist({}, { agreementOk: false });
    expect(state(c, 'email')).toBe('done');
    expect(state(c, 'agreement')).toBe('todo');
    expect(state(c, 'review')).toBe('waiting');
    expect(c.next).toBe('agreement');
    expect(c.requiredDone).toBe(1);
    expect(c.requiredTotal).toBe(4);
  });

  it('moves on to phone then the NIK step', () => {
    expect(buildOnboardingChecklist({}, { agreementOk: true }).next).toBe('phone');
    expect(buildOnboardingChecklist({ phone: '0812' }, { agreementOk: true }).next).toBe('ktp');
  });

  it('a full 16-digit NIK completes the step without a photo (v2.45.0)', () => {
    const c = buildOnboardingChecklist({ phone: '0812', ktp: '3171' }, { agreementOk: true });
    expect(state(c, 'ktp')).toBe('todo');
    const n = buildOnboardingChecklist({ phone: '0812', ktp: '3171012345678901' }, { agreementOk: true });
    expect(state(n, 'ktp')).toBe('done');
    expect(n.next).toBe('photo');
    // A photo uploaded before v2.45.0 still counts.
    const d = buildOnboardingChecklist({ phone: '0812', ktp_document_url: 'x/ktp.jpg' }, { agreementOk: true });
    expect(state(d, 'ktp')).toBe('done');
  });

  it('suggests the optional photo once required steps are done', () => {
    const c = buildOnboardingChecklist({ phone: '0812', ktp_document_url: 'k' }, { agreementOk: true });
    expect(c.requiredDone).toBe(4);
    expect(c.next).toBe('photo');
    const d = buildOnboardingChecklist({ phone: '0812', ktp_document_url: 'k', profile_photo_url: 'p' }, { agreementOk: true });
    expect(d.next).toBe(null);
  });

  it('shows a rejected KTP with the operator reason', () => {
    const c = buildOnboardingChecklist(
      { phone: '0812', ktp_document_url: 'k', identity_status: 'rejected', identity_reject_reason: ' Foto buram ' },
      { agreementOk: true },
    );
    const ktp = c.steps.find(s => s.id === 'ktp');
    expect(ktp?.state).toBe('rejected');
    expect(ktp?.note).toBe('Foto buram');
    expect(c.next).toBe('ktp');
  });

  it('accepts tc_accepted from the profile when the agreement status is unknown', () => {
    expect(state(buildOnboardingChecklist({ tc_accepted: true }), 'agreement')).toBe('done');
  });

  it('marks review done once verified', () => {
    expect(state(buildOnboardingChecklist({ verified: true }), 'review')).toBe('done');
    expect(state(buildOnboardingChecklist({ verified: true }), 'ktp')).toBe('done');
  });

  it('copes with a missing profile', () => {
    expect(buildOnboardingChecklist(null).steps.length).toBe(6);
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
    expect(portal).toContain('buildOnboardingChecklist(trustProfile');
    expect(portal).toContain('<AgentActivated');
    expect(portal).toContain('markActivationSeen(');
  });

  it('activation screen respects reduced motion and is a labelled dialog', () => {
    expect(activated).toContain('useReducedMotion');
    expect(activated).toContain('role="dialog"');
    expect(activated).toContain('aria-labelledby="agent-activated-title"');
  });
});
