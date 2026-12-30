// @vitest-environment node
// Persetujuan SPPA nasabah: validasi payload, sidik isi SPPA, catatan
// persetujuan, gerbang invoice, tautan /sppa/:token, dan S&K versi draf.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it, expect, vi } from 'vitest';

vi.mock('../db', () => ({ callGateway: vi.fn(), callPublicGateway: vi.fn(), supabase: {} }));

import {
  AGENT_ATTESTATION_ITEMS,
  CUSTOMER_CONSENT_ITEMS,
  SPPA_LINK_LABEL,
  SPPA_LINK_TTL_SEC,
  buildConsentRecord,
  buildSppaContent,
  canonicalJson,
  checkAgentAttestation,
  checkCustomerConsent,
  evaluateConsentGate,
  fingerprintHash,
  maskEmail,
  maskNik,
  maskPhone,
  readConsentRecord,
  reconsentMissing,
  requiresSppaConsent,
  sppaContentHash,
  stripSppaServerFields,
  typedNameMatches,
  type SppaOrderRow,
} from '../../supabase/functions/_shared/sppaConsent';
import {
  PURCHASE_TERMS_DRAFT_NOTICE,
  PURCHASE_TERMS_SECTIONS,
  PURCHASE_TERMS_VERSION,
  purchaseTermsPlainText,
} from '../../supabase/functions/_shared/purchaseTerms';
import {
  signPolicyLinkToken,
  verifyPolicyLinkToken,
  sppaLinkUrl,
} from '../../supabase/functions/_shared/policyLink';
import { buildSppaModel, readSppaConsent } from '../sppaPdf';
import { buildConsentPayload, buildSppaShareMessage, consentStatusLabel, safeHttpsUrl } from '../sppaConsent';

const ORDER: SppaOrderRow = {
  order_number: 'SP-ORD-0002',
  product_code: 'AUTO_COMP',
  product_name: 'Auto Comprehensive',
  insurer_id: 'ins-1',
  insurer_name: 'Asuransi Contoh',
  coverage_type: 'COMPREHENSIVE',
  vehicle_type: 'CAR',
  sum_insured: 250_000_000,
  zone: 2,
  start_date: '2026-12-20',
  end_date: '2027-12-20',
  client_name: 'Siti Rahma',
  base_premium: 6_000_000,
  addon_premium: 250_000,
  admin_fee: 50_000,
  stamp_duty: 10_000,
  application_fee: 25_000,
  delivery_fee: 0,
  discount_amount: 100_000,
  total_premium: 6_235_000,
  addons: { flood: true, earthquake: false, tpl: 10_000_000 },
  vehicle_details: {
    make: 'Honda', model: 'HR-V', year: 2025, color: 'Hitam', plate: 'B 9 ABC',
    chassis_number: 'MRHNEW1', engine_number: 'L15NEW1',
    uw: { use_category: 'PRIVATE', is_brand_new: false },
    insured: { name: 'Siti Rahma', nik: '3171000000000002', phone: '081299999999', email: 'siti@example.com' },
    declarations: {
      private_use: true, not_ride_hailing_or_rental: true, no_existing_damage: true,
      no_running_claims: true, info_true: true, accepted_at: '2026-12-16T08:00:00Z',
    },
  },
};

const ALL_CUSTOMER = Object.fromEntries(CUSTOMER_CONSENT_ITEMS.map((i) => [i.key, true]));
const ALL_AGENT = Object.fromEntries(AGENT_ATTESTATION_ITEMS.map((i) => [i.key, true]));
const withVd = (patch: Record<string, unknown>): SppaOrderRow => ({
  ...ORDER,
  vehicle_details: { ...(ORDER.vehicle_details as Record<string, unknown>), ...patch },
});

describe('consent payload validation', () => {
  it('accepts only when every customer item is exactly true', () => {
    const ok = checkCustomerConsent(ALL_CUSTOMER);
    expect(ok.ok).toBe(true);
    if (ok.ok) expect(Object.keys(ok.items).sort()).toEqual(CUSTOMER_CONSENT_ITEMS.map((i) => i.key).sort());

    const partial = checkCustomerConsent({ ...ALL_CUSTOMER, terms: false });
    expect(partial.ok).toBe(false);
    if (!partial.ok) expect((partial as { missing: string[] }).missing).toEqual(['terms']);

    // "true" string, 1, dan nilai truthy lain bukan persetujuan eksplisit.
    expect(checkCustomerConsent({ ...ALL_CUSTOMER, data_processing: 'true' }).ok).toBe(false);
    expect(checkCustomerConsent({ ...ALL_CUSTOMER, ai_photo_indicative: 1 }).ok).toBe(false);
    expect(checkCustomerConsent(null).ok).toBe(false);
    expect(checkCustomerConsent([true, true, true, true]).ok).toBe(false);
  });

  it('drops unknown keys from the stored items', () => {
    const r = checkCustomerConsent({ ...ALL_CUSTOMER, evil: true, __proto__: { x: true } });
    expect(r.ok).toBe(true);
    if (r.ok) expect(Object.keys(r.items)).not.toContain('evil');
  });

  it('requires all three agent attestations', () => {
    expect(checkAgentAttestation(ALL_AGENT).ok).toBe(true);
    expect(checkAgentAttestation({ ...ALL_AGENT, paying_on_request: false }).ok).toBe(false);
    // Butir nasabah tidak bisa dipakai sebagai atestasi agen.
    expect(checkAgentAttestation(ALL_CUSTOMER).ok).toBe(false);
  });

  it('client payload keeps only ticked items', () => {
    expect(buildConsentPayload({ terms: true, sppa_read_true: false })).toEqual({ terms: true });
  });

  it('typed name must match the policyholder, ignoring case and punctuation', () => {
    expect(typedNameMatches('siti  rahma', 'Siti Rahma')).toBe(true);
    expect(typedNameMatches('SITI RAHMA.', 'Siti Rahma')).toBe(true);
    expect(typedNameMatches('Siti', 'Siti Rahma')).toBe(false);
    expect(typedNameMatches('', '')).toBe(false);
    expect(typedNameMatches('a', 'a')).toBe(false);
  });
});

describe('SPPA content hash', () => {
  it('canonical JSON sorts keys at every level', () => {
    expect(canonicalJson({ b: 1, a: { d: [2, { z: 1, y: 2 }], c: null } }))
      .toBe('{"a":{"c":null,"d":[2,{"y":2,"z":1}]},"b":1}');
  });

  it('is deterministic and independent of key order', async () => {
    const reordered: SppaOrderRow = Object.fromEntries(Object.entries(ORDER).reverse());
    const a = await sppaContentHash(ORDER);
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(await sppaContentHash(ORDER)).toBe(a);
    expect(await sppaContentHash(reordered)).toBe(a);
  });

  it('ignores fields outside the SPPA (status, consent records, photos)', async () => {
    const a = await sppaContentHash(ORDER);
    const b = await sppaContentHash(withVd({
      sppa_consent: { any: 1 }, sppa_submit_fp: { ip_hash: 'x' }, photo_verification: { score: 90 },
    }));
    expect(b).toBe(a);
  });

  it('changes when anything the customer agreed to changes', async () => {
    const base = await sppaContentHash(ORDER);
    expect(await sppaContentHash({ ...ORDER, total_premium: 6_235_001 })).not.toBe(base);
    expect(await sppaContentHash(withVd({ plate: 'B 9 ABD' }))).not.toBe(base);
    expect(await sppaContentHash(withVd({ insured: { name: 'Siti Rahma', nik: '3171000000000003' } }))).not.toBe(base);
    expect(await sppaContentHash({ ...ORDER, addons: { flood: true, earthquake: true, tpl: 10_000_000 } })).not.toBe(base);
    expect(await sppaContentHash(ORDER, 'terms-v-other')).not.toBe(base);
  });

  it('normalises whitespace and keeps only active add-ons, sorted', () => {
    const c = buildSppaContent({ ...ORDER, product_name: '  Auto   Comprehensive ' });
    expect((c.product as { name: string }).name).toBe('Auto Comprehensive');
    expect((c.premium as { addons: string[] }).addons).toEqual(['flood', 'tpl']);
  });
});

describe('consent record and invoice gate', () => {
  it('builds a customer record with device match against the agent submit', async () => {
    const ipHash = await fingerprintHash('secret', '203.0.113.5');
    const uaHash = await fingerprintHash('secret', 'Mozilla/5.0 Android');
    const rec = buildConsentRecord({
      method: 'CUSTOMER_LINK',
      items: { sppa_read_true: true, terms: true, data_processing: true, ai_photo_indicative: true },
      contentHash: await sppaContentHash(ORDER),
      nowIso: '2026-12-16T09:00:00.000Z',
      ipHash, uaHash,
      typedName: '  Siti   Rahma ',
      submitFp: { ip_hash: ipHash, ua_hash: 'different' },
    });
    expect(rec.terms_version).toBe(PURCHASE_TERMS_VERSION);
    expect(rec.typed_name).toBe('Siti Rahma');
    expect(rec.agent_device_match).toEqual({ ip: true, ua: false });
    expect(rec.agent_code).toBeUndefined();
    expect(readConsentRecord(rec)).not.toBeNull();
  });

  it('agent attestation stores only the agent code', () => {
    const rec = buildConsentRecord({
      method: 'AGENT_ATTESTED', items: { customer_read_agreed: true }, contentHash: 'a'.repeat(64),
      nowIso: '2026-12-16T09:00:00.000Z', ipHash: null, uaHash: null, agentCode: 'AGT-0042',
    });
    expect(rec.agent_code).toBe('AGT-0042');
    expect(rec).not.toHaveProperty('typed_name');
    expect(rec).not.toHaveProperty('agent_device_match');
  });

  it('rejects malformed stored records', () => {
    const good = {
      version: 'sppa-consent-v1', method: 'CUSTOMER_LINK', content_hash: 'a'.repeat(64),
      consented_at: '2026-12-16T09:00:00Z', terms_version: PURCHASE_TERMS_VERSION, items: {},
    };
    expect(readConsentRecord(good)).not.toBeNull();
    expect(readConsentRecord({ ...good, version: 'v0' })).toBeNull();
    expect(readConsentRecord({ ...good, method: 'ADMIN' })).toBeNull();
    expect(readConsentRecord({ ...good, content_hash: 'xyz' })).toBeNull();
    expect(readConsentRecord({ ...good, consented_at: 'kemarin' })).toBeNull();
    expect(readConsentRecord('string')).toBeNull();
  });

  it('gate: non-SPPA orders pass, SPPA orders need a matching record', async () => {
    const legacy = { ...ORDER, vehicle_details: { make: 'Toyota' } };
    expect(requiresSppaConsent(legacy.vehicle_details)).toBe(false);
    expect(await evaluateConsentGate(legacy)).toEqual({ ok: true, record: null });

    const missing = await evaluateConsentGate(ORDER);
    expect(missing.ok).toBe(false);
    if (!missing.ok) expect((missing as { code: string }).code).toBe('SPPA_CONSENT_REQUIRED');

    const rec = buildConsentRecord({
      method: 'CUSTOMER_LINK', items: { terms: true }, contentHash: await sppaContentHash(ORDER),
      nowIso: '2026-12-16T09:00:00.000Z', ipHash: null, uaHash: null, typedName: 'Siti Rahma',
    });
    const consented = withVd({ sppa_consent: rec });
    expect((await evaluateConsentGate(consented)).ok).toBe(true);

    const changed = await evaluateConsentGate({ ...consented, total_premium: 7_000_000 });
    expect(changed.ok).toBe(false);
    if (!changed.ok) expect((changed as { code: string }).code).toBe('SPPA_CONTENT_CHANGED');
  });

  it('client cannot smuggle server-only fields', () => {
    const vd = stripSppaServerFields({
      make: 'Honda', sppa_consent: { method: 'CUSTOMER_LINK' }, sppa_agent_attestation: {}, sppa_submit_fp: {},
    });
    expect(vd).toEqual({ make: 'Honda' });
  });

  it('fingerprints are keyed, short and empty-safe', async () => {
    const a = await fingerprintHash('k1', '203.0.113.5');
    expect(a).toMatch(/^[0-9a-f]{32}$/);
    expect(await fingerprintHash('k2', '203.0.113.5')).not.toBe(a);
    expect(await fingerprintHash('k1', '')).toBeNull();
    expect(await fingerprintHash('k1', null)).toBeNull();
  });

  it('masks personal data for the public page', () => {
    expect(maskNik('3171000000000002')).toBe('3171********0002');
    expect(maskPhone('081299999999')).toBe('0812*****999');
    expect(maskEmail('siti@example.com')).toBe('si**@example.com');
    expect(maskNik('')).toBe('-');
  });
});

describe('SPPA link token', () => {
  it('is domain-separated from e-policy links', async () => {
    const now = Date.UTC(2026, 11, 16, 8, 0, 0);
    const order = '3f1c2a9e-8b7d-4c6e-9a1b-2c3d4e5f6a7b';
    const { token } = await signPolicyLinkToken('secret', order, { nowMs: now, ttlSec: SPPA_LINK_TTL_SEC, label: SPPA_LINK_LABEL });
    const ok = await verifyPolicyLinkToken('secret', token, now, SPPA_LINK_LABEL);
    expect(ok.ok).toBe(true);
    // Token SPPA tidak bisa dipakai sebagai tautan e-polis, dan sebaliknya.
    expect((await verifyPolicyLinkToken('secret', token, now)).ok).toBe(false);
    const policy = await signPolicyLinkToken('secret', order, { nowMs: now });
    expect((await verifyPolicyLinkToken('secret', policy.token, now, SPPA_LINK_LABEL)).ok).toBe(false);
    // Kedaluwarsa setelah 7 hari.
    expect((await verifyPolicyLinkToken('secret', token, now + (SPPA_LINK_TTL_SEC + 1) * 1000, SPPA_LINK_LABEL)).ok).toBe(false);
    expect(sppaLinkUrl('https://myinsurepath.com/', token)).toBe(`https://myinsurepath.com/sppa/${token}`);
  });
});

describe('SPPA model and print', () => {
  it('reports consent state for print and export', async () => {
    expect(readSppaConsent({ vehicle_details: { make: 'Toyota' } } as any).status).toBe('LEGACY');
    expect(readSppaConsent(ORDER as any).status).toBe('NONE');

    const rec = buildConsentRecord({
      method: 'CUSTOMER_LINK', items: { ...ALL_CUSTOMER } as Record<string, true>, contentHash: await sppaContentHash(ORDER),
      nowIso: '2026-12-16T09:00:00.000Z', ipHash: 'a'.repeat(32), uaHash: 'b'.repeat(32), typedName: 'Siti Rahma',
      submitFp: { ip_hash: 'a'.repeat(32), ua_hash: 'c'.repeat(32) },
    });
    const view = readSppaConsent(withVd({ sppa_consent: rec }) as any);
    expect(view.status).toBe('CUSTOMER');
    expect(view.summary).toContain('16 Des 2026');
    expect(view.summary).toContain('WIB');
    expect(view.items).toHaveLength(CUSTOMER_CONSENT_ITEMS.length);
    expect(view.rows.find((r) => r.label === 'Versi Syarat & Ketentuan')?.value).toBe(PURCHASE_TERMS_VERSION);
    expect(view.warning).toMatch(/jaringan/);

    const agentRec = buildConsentRecord({
      method: 'AGENT_ATTESTED', items: { ...ALL_AGENT } as Record<string, true>, contentHash: rec.content_hash,
      nowIso: '2026-12-16T09:00:00.000Z', ipHash: null, uaHash: null, agentCode: 'AGT-0042',
    });
    const agentView = readSppaConsent(withVd({ sppa_consent: agentRec }) as any);
    expect(agentView.status).toBe('AGENT');
    expect(agentView.rows.find((r) => r.label === 'Kode agen')?.value).toBe('AGT-0042');
    expect(agentView.warning).toMatch(/agen/);
  });

  it('model is titled as a request letter and carries the consent', async () => {
    const model = buildSppaModel(ORDER as any);
    expect(model.title).toBe('SURAT PERMINTAAN PENUTUPAN ASURANSI (SPPA)');
    expect(model.consent.status).toBe('NONE');
  });

  it('agent screen label follows the stored record', () => {
    expect(consentStatusLabel({ make: 'Toyota' })).toBeNull();
    expect(consentStatusLabel(ORDER.vehicle_details)?.tone).toBe('warn');
  });
});

describe('persetujuan setelah data diperbaiki', () => {
  const rec = (contentHash: string) => buildConsentRecord({
    method: 'CUSTOMER_LINK', items: Object.fromEntries(CUSTOMER_CONSENT_ITEMS.map((i) => [i.key, true as const])), contentHash, nowIso: '2026-12-30T00:00:00Z', ipHash: null, uaHash: null,
  });
  const lama = rec('a'.repeat(64));

  it('menahan polis hanya bila persetujuan lama sudah gugur dan belum ada yang baru', () => {
    expect(reconsentMissing({ declarations: {}, sppa_consent_history: [lama] })).toBe(true);
    expect(reconsentMissing({ declarations: {}, sppa_consent_history: [lama], sppa_consent: rec('b'.repeat(64)) })).toBe(false);
    expect(reconsentMissing({ declarations: {}, sppa_consent: lama })).toBe(false);
    expect(reconsentMissing({ declarations: {} })).toBe(false);
    expect(reconsentMissing({ sppa_consent_history: [lama] })).toBe(false);
  });

  it('dijaga di semua jalan penerbitan', () => {
    const src = (f: string) => readFileSync(resolve(__dirname, '../../supabase/functions', f), 'utf8');
    const jumlah = (f: string) => src(f).split('reconsentMissing(').length - 1;
    expect(jumlah('data-gateway/actions/insurers.ts')).toBe(2);
    expect(jumlah('data-gateway/actions/orders.ts')).toBe(1);
    expect(jumlah('insurer-partner-api/index.ts')).toBe(1);
  });
});

describe('client helpers', () => {
  it('share message carries the link and the official-link warning', () => {
    const msg = buildSppaShareMessage({ clientName: 'Siti', orderNumber: 'SP-1', vehicle: 'Honda HR-V', url: 'https://myinsurepath.com/sppa/x' });
    expect(msg).toContain('https://myinsurepath.com/sppa/x');
    expect(msg).toContain('Surat Permintaan Penutupan Asuransi');
    expect(msg).toContain('Saya setuju dan lanjut bayar');
  });

  it('only https invoice URLs are opened', () => {
    expect(safeHttpsUrl('https://checkout.xendit.co/web/abc')).toBe('https://checkout.xendit.co/web/abc');
    expect(safeHttpsUrl('javascript:alert(1)')).toBeNull();
    expect(safeHttpsUrl('http://x.y')).toBeNull();
    expect(safeHttpsUrl(42)).toBeNull();
  });
});

describe('purchase terms', () => {
  it('is a marked draft with a stable version', () => {
    expect(PURCHASE_TERMS_VERSION).toBe('2026-12-draft-1');
    expect(PURCHASE_TERMS_DRAFT_NOTICE).toMatch(/^DRAF/);
    expect(PURCHASE_TERMS_SECTIONS.length).toBeGreaterThanOrEqual(10);
    const text = purchaseTermsPlainText();
    for (const must of ['bukan perusahaan asuransi', 'Xendit', 'indikatif', 'Undang-Undang Nomor 27 Tahun 2022', 'OJK', 'e-polis']) {
      expect(text).toContain(must);
    }
  });

  it('review copy in docs matches the module', () => {
    const doc = readFileSync(resolve(__dirname, '../../docs/SYARAT_KETENTUAN_PEMBELIAN.md'), 'utf8');
    expect(doc).toContain(PURCHASE_TERMS_VERSION);
    expect(doc).toContain(PURCHASE_TERMS_DRAFT_NOTICE);
    for (const s of PURCHASE_TERMS_SECTIONS) {
      expect(doc).toContain(`## ${s.heading}`);
      for (const p of s.paragraphs) expect(doc).toContain(p);
    }
  });
});
