// renewalOrder.test.ts: perpanjangan order wizard diterima server (F8) dan
// tidak pernah membawa persetujuan lama. Payload diuji ke create_policy_order asli.
import { describe, expect, it, vi } from 'vitest';
import { SPPA_DECLARATIONS } from '../../supabase/functions/_shared/insuredKyc';
import type { SpPolicyOrder } from '../dbTypes';
import { buildRenewalOrder, recalculateRenewal, renewalBlocker, renewalMissing, renewalPeriod } from '../renewalUnderwriting';
import { fakeCtx, fakeDb, loadAction } from './helpers/fakeDb';

vi.mock('../../supabase/functions/_shared/emailNotify.ts', () => ({ sendCatalogEmail: vi.fn(), firstName: (n: string) => n, dispatchOrderOutcomeEmails: vi.fn(), sendOrderCreatedEmails: vi.fn() }));
vi.mock('../../supabase/functions/_shared/waNotify.ts', () => ({ dispatchAutomatedWhatsApp: vi.fn() }));
vi.stubGlobal('Deno', { env: { get: () => 'rahasia-uji' } });
const { handleOrdersAction } = await loadAction('orders.ts');

const ALL = Object.fromEntries(SPPA_DECLARATIONS.map(d => [d.key, true]));
const old = (over = {}) => ({
  id: 'o1', order_number: 'SP-1', agent_id: 'a1', client_name: 'Nasabah Contoh', client_phone: '081200000001', client_email: 'nasabah@contoh.id',
  client_ktp: '3171010101900001', product_code: 'CAR_INSURANCE', product_name: 'Mobil', vehicle_type: 'CAR', coverage_type: 'TLO',
  sum_insured: 200_000_000, base_premium: 1_000_000, addon_premium: 0, admin_fee: 50_000, stamp_duty: 10_000, total_premium: 1_060_000,
  net_premium: 1_060_000, status: 'ISSUED', end_date: '2020-01-10',
  vehicle_details: {
    make: 'Toyota', year: 2022, insured: { name: 'Nasabah Contoh', nik: '3171010101900001', birth_date: '1990-01-01' },
    declarations: { ...ALL, accepted_at: '2020-01-01T00:00:00.000Z' }, sppa_consent: { method: 'CUSTOMER_LINK' },
    photo_verification: { score: 95 }, prior_policy_attached: true, prior_policy_insurer: 'LAMA',
  }, ...over,
}) as unknown as SpPolicyOrder;
const confirm = (over = {}) => ({ email: 'nasabah@contoh.id', nik: '3171010101900001', phone: '081200000001', declarations: ALL, ...over });

const submit = async (payload: object) => {
  const db = fakeDb({ sp_policy_orders: [], sp_users: [] });
  const agent = { id: 'a1', role: 'AGENT', verified: true, name: 'Agen', phone: '081299999999', email: 'agen@contoh.id' };
  const res = await handleOrdersAction('create_policy_order', fakeCtx(db, agent, structuredClone(payload)));
  return { res, saved: db.tables.sp_policy_orders[0] };
};

describe('perpanjangan order wizard', () => {
  it('payload lama (tanpa email, pernyataan disalin) memang ditolak server', async () => {
    const o = old();
    const { res } = await submit({ ...o, client_email: undefined, status: 'SUBMITTED' });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/Email pemegang polis/);
  });

  it('payload baru diterima, dengan pernyataan baru dan tanpa bukti lama', async () => {
    const before = Date.now();
    const { res, saved } = await submit(buildRenewalOrder(old(), 'a1', confirm(), null));
    expect(res.body.error).toBeUndefined();
    expect(res.status).toBe(200);
    const vd = saved.vehicle_details;
    expect(Date.parse(vd.declarations.accepted_at)).toBeGreaterThanOrEqual(before);
    for (const k of ['sppa_consent', 'photo_verification', 'prior_policy_attached']) expect(vd[k], k).toBeUndefined();
    expect(saved.client_email).toBe('nasabah@contoh.id');
  });

  it('total yang disimpan server sama dengan total di layar, termasuk biaya aplikasi dan ongkos kirim', async () => {
    const o = old({ application_fee: 6_000, delivery_fee: 20_000, total_premium: 1_086_000 });
    const payload = buildRenewalOrder(o, 'a1', confirm(), null);
    const { res, saved } = await submit(payload);
    expect(res.status).toBe(200);
    expect(payload.total_premium).toBe(1_086_000);
    expect(saved.total_premium).toBe(1_086_000);
    expect(saved).toMatchObject({ application_fee: 6_000, delivery_fee: 20_000 });
  });

  it('data nasabah yang dikoreksi dipakai di order dan data pemegang polis', async () => {
    const { res, saved } = await submit(buildRenewalOrder(old({ client_ktp: '123' }), 'a1', confirm({ nik: '3171010101900002' }), null));
    expect(res.status).toBe(200);
    expect(saved.client_ktp).toBe('3171010101900002');
    expect(saved.vehicle_details.insured).toMatchObject({ nik: '3171010101900002', birth_date: '1990-01-01' });
  });

  it('pernyataan lama tidak pernah dianggap persetujuan baru', () => {
    expect(renewalMissing(old(), confirm({ declarations: {} }))).toMatch(/pernyataan/);
    expect(renewalMissing(old(), confirm({ email: '' }))).toMatch(/email/i);
    expect(renewalMissing(old(), confirm())).toBeNull();
  });

  it('periode mulai sehari setelah polis lama, atau hari ini bila sudah lewat', () => {
    expect(renewalPeriod({ end_date: '2027-01-10' }, '2026-12-24')).toEqual({ start: '2027-01-11', end: '2028-01-11' });
    expect(renewalPeriod({ end_date: '2026-12-01' }, '2026-12-24').start).toBe('2026-12-24');
  });

  it('produk tanpa kendaraan tidak diminta pernyataan kendaraan', () => {
    const travel = old({ vehicle_type: undefined, vehicle_details: { sppa_consent: {}, trip: 'x' } });
    expect(renewalMissing(travel, confirm({ declarations: {}, nik: '' }))).toBeNull();
    expect(buildRenewalOrder(travel, 'a1', confirm(), null).vehicle_details).toEqual({ trip: 'x' });
  });

  it('polis multi-tahun ditolak dengan jalan keluar; polis setahun tidak', () => {
    expect(renewalBlocker(old({ vehicle_details: { policy_term_years: 3 } }))).toMatch(/penawaran baru/);
    expect(renewalBlocker(old({ start_date: '2026-01-01', end_date: '2029-01-01' }))).toMatch(/penawaran baru/);
    expect(renewalBlocker(old({ start_date: '2026-01-01', end_date: '2027-01-01', vehicle_details: { policy_term_years: 1 } }))).toBeNull();
    expect(renewalMissing(old({ vehicle_details: { policy_term_years: 2 } }), confirm())).toMatch(/lebih dari 1 tahun/);
  });

  it('premi lama di bawah tarif: hitungan ulang diterima server tanpa tanda', async () => {
    const o = old({ base_premium: 100_000, total_premium: 160_000, zone: 2, vehicle_details: { ...old().vehicle_details as object, province: 'DKI Jakarta' } });
    const repriced = recalculateRenewal(o, null);
    const { res, saved } = await submit(buildRenewalOrder(o, 'a1', confirm(), null, undefined, repriced));
    expect(res.status).toBe(200);
    expect(saved.base_premium).toBe(repriced!.base_premium);
    expect(saved.vehicle_details.premium_check).toBeUndefined();
  });
});
