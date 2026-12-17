import { describe, expect, it } from 'vitest';
import {
  cleanInsurerList,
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
  it('OONA products accept only an OONA prior policy', () => {
    const c = resolvePriorPolicyWaiver({ ...oona, uw_rules: null });
    expect(c).toEqual({ enabled: true, acceptedInsurers: ['OONA Insurance'], source: 'DEFAULT' });
  });
  it('falls back to "OONA Insurance" when only the code identifies OONA', () => {
    expect(resolvePriorPolicyWaiver({ insurer_code: 'OONA', insurer_name: 'PT Asuransi Bina Dana Arta' }).acceptedInsurers)
      .toEqual(['OONA Insurance']);
  });
  it('other insurers do not accept a prior policy by default', () => {
    expect(resolvePriorPolicyWaiver({ ...sompo, uw_rules: null }).enabled).toBe(false);
    expect(resolvePriorPolicyWaiver(null).enabled).toBe(false);
  });
  it('the OONA binder presets carry no setting, so the default applies', () => {
    const rules = sanitizeUwRules(OONA_BINDER_PRESETS.COMPREHENSIVE);
    expect(rules?.prior_policy_waiver).toBeUndefined();
    expect(resolvePriorPolicyWaiver({ ...oona, uw_rules: rules }).acceptedInsurers).toEqual(['OONA Insurance']);
  });
});

describe('resolvePriorPolicyWaiver: admin setting wins', () => {
  it('an admin can open another insurer product and add more prior insurers', () => {
    const c = resolvePriorPolicyWaiver({
      ...sompo,
      uw_rules: { prior_policy_waiver: { enabled: true, accepted_insurers: ['Sompo Insurance Indonesia', 'OONA Insurance'] } },
    });
    expect(c).toEqual({ enabled: true, acceptedInsurers: ['Sompo Insurance Indonesia', 'OONA Insurance'], source: 'ADMIN' });
  });
  it('an admin can switch OONA off', () => {
    expect(resolvePriorPolicyWaiver({ ...oona, uw_rules: { prior_policy_waiver: { enabled: false, accepted_insurers: ['OONA Insurance'] } } }).enabled)
      .toBe(false);
  });
  it('enabled with an empty list means not accepted', () => {
    expect(resolvePriorPolicyWaiver({ ...oona, uw_rules: { prior_policy_waiver: { enabled: true, accepted_insurers: [] } } }).enabled)
      .toBe(false);
  });
});

describe('matching the prior insurer', () => {
  const two = resolvePriorPolicyWaiver({ ...sompo, uw_rules: { prior_policy_waiver: { enabled: true, accepted_insurers: ['OONA Insurance', 'Sompo Insurance Indonesia'] } } });
  const one = resolvePriorPolicyWaiver({ ...oona });
  it('matches case- and space-insensitively and returns the admin spelling', () => {
    expect(matchAcceptedPriorInsurer(two, '  oona   insurance ')).toBe('OONA Insurance');
    expect(matchAcceptedPriorInsurer(two, 'Zurich')).toBeNull();
    expect(matchAcceptedPriorInsurer(two, '')).toBeNull();
  });
  it('picks the only accepted insurer automatically, otherwise needs a valid choice', () => {
    expect(effectivePriorInsurer(one, '')).toBe('OONA Insurance');
    expect(effectivePriorInsurer(two, '')).toBeNull();
    expect(effectivePriorInsurer(two, 'Sompo Insurance Indonesia')).toBe('Sompo Insurance Indonesia');
  });
});

describe('priorPolicySkipsPhotos', () => {
  const config = resolvePriorPolicyWaiver(oona);
  it('skips photos with an accepted insurer, a policy copy and zero photos', () => {
    expect(priorPolicySkipsPhotos({ config, priorInsurer: '', hasPriorPolicy: true, photoCount: 0 })).toBe(true);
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
  const raw = { enabled: true, accepted_insurers: [' OONA  Insurance ', 'oona insurance', '', 'Sompo\u0007 Insurance', 42] };
  it('trims, drops blanks and duplicates', () => {
    expect(sanitizePriorPolicyWaiver(raw)).toEqual({ enabled: true, accepted_insurers: ['OONA Insurance', 'Sompo Insurance', '42'] });
    expect(sanitizePriorPolicyWaiver({ enabled: 'yes', accepted_insurers: 'OONA' })).toEqual({ enabled: false, accepted_insurers: [] });
    expect(sanitizePriorPolicyWaiver(null)).toBeNull();
    expect(cleanInsurerList('x')).toEqual([]);
  });
  it('sanitizeUwRules keeps the setting exactly like sanitizePriorPolicyWaiver', () => {
    expect(sanitizeUwRules({ version: 1, prior_policy_waiver: raw })?.prior_policy_waiver)
      .toEqual(sanitizePriorPolicyWaiver(raw));
    expect(sanitizeUwRules({ version: 1 })?.prior_policy_waiver).toBeUndefined();
  });
});
