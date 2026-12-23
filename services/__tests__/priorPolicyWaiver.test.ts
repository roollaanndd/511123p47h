import { describe, expect, it } from 'vitest';
import {
  cleanInsurerList,
  cleanPriorInsurerName,
  effectivePriorInsurer,
  isDefaultPriorPolicyInsurer,
  matchAcceptedPriorInsurer,
  priorPolicySkipsPhotos,
  resolvePriorPolicyWaiver,
  sanitizePriorPolicyWaiver,
} from '../priorPolicyWaiver';
import { OONA_BINDER_PRESETS, sanitizeUwRules } from '../../supabase/functions/_shared/underwriting';

const oona = { insurer_code: 'OONA', insurer_name: 'OONA Insurance' };
const sompo = { insurer_code: 'SOMPO', insurer_name: 'Sompo Insurance Indonesia' };

describe('isDefaultPriorPolicyInsurer', () => {
  it('matches OONA by code (any case) or by whole word in the name', () => {
    expect(isDefaultPriorPolicyInsurer({ insurer_code: ' oona ' })).toBe(true);
    expect(isDefaultPriorPolicyInsurer({ insurer_name: 'OONA Insurance' })).toBe(true);
  });
  it('rejects other insurers and partial word matches', () => {
    expect(isDefaultPriorPolicyInsurer(sompo)).toBe(false);
    expect(isDefaultPriorPolicyInsurer({ insurer_name: 'Moonart Insurance' })).toBe(false);
    expect(isDefaultPriorPolicyInsurer(null)).toBe(false);
  });
});

describe('resolvePriorPolicyWaiver: default when the admin has not set it', () => {
  it('OONA products accept a prior policy from any insurer', () => {
    const c = resolvePriorPolicyWaiver({ ...oona, uw_rules: null });
    expect(c).toEqual({ enabled: true, anyInsurer: true, acceptedInsurers: [], source: 'DEFAULT' });
  });
  it('OONA is recognised by code alone', () => {
    expect(resolvePriorPolicyWaiver({ insurer_code: 'OONA', insurer_name: 'PT Asuransi Bina Dana Arta' }).anyInsurer).toBe(true);
  });
  it('other insurers do not accept a prior policy by default', () => {
    expect(resolvePriorPolicyWaiver({ ...sompo, uw_rules: null }).enabled).toBe(false);
    expect(resolvePriorPolicyWaiver(null).enabled).toBe(false);
  });
  it('the OONA binder presets carry no setting, so the default applies', () => {
    const rules = sanitizeUwRules(OONA_BINDER_PRESETS.COMPREHENSIVE);
    expect(rules?.prior_policy_waiver).toBeUndefined();
    expect(resolvePriorPolicyWaiver({ ...oona, uw_rules: rules }).anyInsurer).toBe(true);
  });
});

describe('resolvePriorPolicyWaiver: admin setting wins', () => {
  it('an admin can open another insurer product for a list of prior insurers', () => {
    const c = resolvePriorPolicyWaiver({
      ...sompo,
      uw_rules: { prior_policy_waiver: { enabled: true, accepted_insurers: ['Sompo Insurance Indonesia', 'OONA Insurance'] } },
    });
    expect(c).toEqual({ enabled: true, anyInsurer: false, acceptedInsurers: ['Sompo Insurance Indonesia', 'OONA Insurance'], source: 'ADMIN' });
  });
  it('an admin can open another insurer product for any prior insurer', () => {
    const c = resolvePriorPolicyWaiver({ ...sompo, uw_rules: { prior_policy_waiver: { enabled: true, any_insurer: true, accepted_insurers: [] } } });
    expect(c).toEqual({ enabled: true, anyInsurer: true, acceptedInsurers: [], source: 'ADMIN' });
  });
  it('an admin can restrict OONA to a list', () => {
    const c = resolvePriorPolicyWaiver({ ...oona, uw_rules: { prior_policy_waiver: { enabled: true, any_insurer: false, accepted_insurers: ['OONA Insurance'] } } });
    expect(c.anyInsurer).toBe(false);
    expect(c.acceptedInsurers).toEqual(['OONA Insurance']);
  });
  it('an admin can switch OONA off', () => {
    expect(resolvePriorPolicyWaiver({ ...oona, uw_rules: { prior_policy_waiver: { enabled: false, any_insurer: true, accepted_insurers: [] } } }).enabled)
      .toBe(false);
  });
  it('list mode with an empty list means not accepted', () => {
    expect(resolvePriorPolicyWaiver({ ...oona, uw_rules: { prior_policy_waiver: { enabled: true, accepted_insurers: [] } } }).enabled)
      .toBe(false);
  });
});

describe('matching the prior insurer', () => {
  const two = resolvePriorPolicyWaiver({ ...sompo, uw_rules: { prior_policy_waiver: { enabled: true, accepted_insurers: ['OONA Insurance', 'Sompo Insurance Indonesia'] } } });
  const one = resolvePriorPolicyWaiver({ ...sompo, uw_rules: { prior_policy_waiver: { enabled: true, accepted_insurers: ['OONA Insurance'] } } });
  const any = resolvePriorPolicyWaiver(oona);
  it('list mode matches case- and space-insensitively and returns the admin spelling', () => {
    expect(matchAcceptedPriorInsurer(two, '  oona   insurance ')).toBe('OONA Insurance');
    expect(matchAcceptedPriorInsurer(two, 'Zurich')).toBeNull();
    expect(matchAcceptedPriorInsurer(two, '')).toBeNull();
  });
  it('list mode picks the only accepted insurer automatically, otherwise needs a valid choice', () => {
    expect(effectivePriorInsurer(one, '')).toBe('OONA Insurance');
    expect(effectivePriorInsurer(two, '')).toBeNull();
    expect(effectivePriorInsurer(two, 'Sompo Insurance Indonesia')).toBe('Sompo Insurance Indonesia');
  });
  it('any mode accepts any name, or none, and cleans it', () => {
    expect(matchAcceptedPriorInsurer(any, 'Zurich  Asuransi')).toBe('Zurich Asuransi');
    expect(effectivePriorInsurer(any, '')).toBe('');
    expect(effectivePriorInsurer(any, 'ACA\u0007')).toBe('ACA');
  });
  it('a product that does not accept it never matches', () => {
    expect(effectivePriorInsurer(resolvePriorPolicyWaiver(sompo), 'OONA Insurance')).toBeNull();
  });
  it('cleanPriorInsurerName caps the length', () => {
    expect(cleanPriorInsurerName('x'.repeat(300))).toHaveLength(120);
    expect(cleanPriorInsurerName(42 as unknown as string)).toBe('');
  });
});

describe('priorPolicySkipsPhotos', () => {
  const config = resolvePriorPolicyWaiver(oona);
  it('skips photos with a policy copy and zero photos, whatever the prior insurer', () => {
    expect(priorPolicySkipsPhotos({ config, priorInsurer: '', hasPriorPolicy: true, photoCount: 0 })).toBe(true);
    expect(priorPolicySkipsPhotos({ config, priorInsurer: 'Zurich', hasPriorPolicy: true, photoCount: 0 })).toBe(true);
  });
  it('still scores photos when any photo is uploaded', () => {
    expect(priorPolicySkipsPhotos({ config, priorInsurer: '', hasPriorPolicy: true, photoCount: 2 })).toBe(false);
  });
  it('needs the policy copy', () => {
    expect(priorPolicySkipsPhotos({ config, priorInsurer: '', hasPriorPolicy: false, photoCount: 0 })).toBe(false);
  });
  it('never applies to products that do not accept it', () => {
    expect(priorPolicySkipsPhotos({ config: resolvePriorPolicyWaiver(sompo), priorInsurer: 'OONA Insurance', hasPriorPolicy: true, photoCount: 0 })).toBe(false);
  });
});

describe('sanitizing the setting', () => {
  const raw = { enabled: true, any_insurer: true, accepted_insurers: [' OONA  Insurance ', 'oona insurance', '', 'Sompo\u0007 Insurance', 42] };
  it('trims, drops blanks and duplicates', () => {
    expect(sanitizePriorPolicyWaiver(raw)).toEqual({ enabled: true, any_insurer: true, accepted_insurers: ['OONA Insurance', 'Sompo Insurance', '42'] });
    expect(sanitizePriorPolicyWaiver({ enabled: 'yes', any_insurer: 'yes', accepted_insurers: 'OONA' }))
      .toEqual({ enabled: false, any_insurer: false, accepted_insurers: [] });
    expect(sanitizePriorPolicyWaiver(null)).toBeNull();
    expect(cleanInsurerList('x')).toEqual([]);
  });
  it('sanitizeUwRules keeps the setting exactly like sanitizePriorPolicyWaiver', () => {
    expect(sanitizeUwRules({ version: 1, prior_policy_waiver: raw })?.prior_policy_waiver)
      .toEqual(sanitizePriorPolicyWaiver(raw));
    const listOnly = { enabled: true, accepted_insurers: ['OONA Insurance'] };
    expect(sanitizeUwRules({ version: 1, prior_policy_waiver: listOnly })?.prior_policy_waiver)
      .toEqual(sanitizePriorPolicyWaiver(listOnly));
    expect(sanitizeUwRules({ version: 1 })?.prior_policy_waiver).toBeUndefined();
  });
});
