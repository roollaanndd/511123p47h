/**
 * offlinePolicy.test.ts: polis yang ditutup di luar aplikasi (v2.105.0).
 *
 * Mengunci: komisi dan koin memakai hitungan yang sama dengan order biasa,
 * angka uang dari browser diabaikan, tarif di luar menu Produk wajib beralasan,
 * peran dan kepemilikan diperiksa di server, dan mitra tidak pernah menerima
 * catatan internal, nama staf, bukti bayar, atau komisi SurePath.
 */
import { describe, expect, it } from 'vitest';
import {
  OFFLINE_ERRORS, OFFLINE_POLICY_AGENT_ENTRY, cleanReading, drawnFor, exceptionRate, missingForSubmit, offlineEarnings, offlineError, policyKey, productRate,
  readOfflineFields, reviewWarnings, totalPremium,
} from '../../supabase/functions/_shared/offlinePolicy.ts';
import { computeAgentEarnings } from '../../supabase/functions/_shared/agentEarnings.ts';
import { handleOfflinePolicyAction } from '../../supabase/functions/data-gateway/actions/offlinePolicies.ts';

const AGEN = '11111111-1111-4111-8111-111111111111', LAIN = '22222222-2222-4222-8222-222222222222', STAF = '33333333-3333-4333-8333-333333333333', BOS = '44444444-4444-4444-8444-444444444444';
const INS = '55555555-5555-4555-8555-555555555555', KASUS = '66666666-6666-4666-8666-666666666666', ORDER = '77777777-7777-4777-8777-777777777777', KUNCI = '88888888-8888-4888-8888-888888888888';
const HARI = '2026-12-30';
const ISIAN = {
  agent_id: AGEN, client_name: 'PT Contoh Sejahtera', product_line: 'PROPERTY', insurer_id: INS, policy_number: 'PAR/2026/0001', object_name: 'Gudang contoh', object_address: 'Jl. Contoh 1',
  sum_insured: 5_000_000_000, start_date: '2026-12-01', end_date: '2027-12-01', issued_date: '2026-12-02', base_premium: 10_000_000, addon_premium: 2_000_000, policy_cost: 50_000, stamp_duty: 10_000, other_fees: 0, discount_amount: 500_000, payee: 'SUREPATH',
};

describe('isian', () => {
  it('menerima isian lengkap dan menjumlahkan premi', () => {
    const { fields, errors } = readOfflineFields(ISIAN, HARI);
    expect(errors).toEqual({});
    expect(totalPremium(fields)).toBe(11_560_000);
  });
  it('menunjuk kolom yang salah tanpa menebak', () => {
    const { errors } = readOfflineFields({ ...ISIAN, client_email: 'bukan', base_premium: 10.5, end_date: '2026-11-01', issued_date: '2027-01-02', product_line: 'X', agent_id: '1' }, HARI);
    expect(Object.keys(errors).sort()).toEqual(['agent_id', 'base_premium', 'client_email', 'end_date', 'issued_date', 'product_line']);
    expect(readOfflineFields({ ...ISIAN, discount_amount: 12_000_000 }, HARI).errors.discount_amount).toBeTruthy();
    expect(readOfflineFields({ ...ISIAN, start_date: '2026-02-30' }, HARI).errors.start_date).toBeTruthy();
  });
  it('membuang tanda kurung sudut dan karakter kendali', () => {
    expect(readOfflineFields({ ...ISIAN, client_name: 'PT <b>Contoh</b>\u0000 Baru' }, HARI).fields.client_name).toBe('PT b Contoh /b Baru');
  });
  it('nomor polis yang sama dikenali walau spasi, garis, dan hurufnya beda', () => {
    expect(policyKey('par 2026-0001')).toBe(policyKey('PAR/2026/0001'));
  });
  it('menyebut yang masih kurang, termasuk berkas polis', () => {
    const { fields } = readOfflineFields({ ...ISIAN, policy_number: '', payee: '' }, HARI);
    expect(missingForSubmit({ ...fields, commission_rate: 0.1, insurer_commission_rate: 0.15 }, []).map((x) => x.field)).toEqual(['policy_number', 'payee', 'POLICY']);
    expect(missingForSubmit({ ...readOfflineFields(ISIAN, HARI).fields, commission_rate: 0.1, insurer_commission_rate: 0.15 }, [{ kind: 'POLICY', status: 'READY' }])).toEqual([]);
  });
});

describe('komisi dan koin', () => {
  it('sama persis dengan hitungan order di aplikasi', () => {
    const { fields } = readOfflineFields(ISIAN, HARI);
    const biasa = computeAgentEarnings({ premiumBase: 12_000_000, commissionRate: 0.1, discountAmount: 500_000, tierCoinRate: 0.02, isAgent: true });
    expect(offlineEarnings(fields, 0.1, 0.02)).toEqual(biasa);
  });
  it('biaya polis dan materai tidak ikut dihitung', () => {
    const { fields } = readOfflineFields(ISIAN, HARI);
    expect(offlineEarnings({ ...fields, policy_cost: 9_000_000, stamp_duty: 9_000_000 } as typeof fields, 0.1, 0.02)).toEqual(offlineEarnings(fields, 0.1, 0.02));
  });
  it('memakai tarif produk asuransi itu dulu, lalu tarif umum', () => {
    const produk = [{ insurer_id: INS, product_type: 'PROPERTY', base_commission_rate: 0.12 }, { insurer_id: LAIN, product_type: 'PROPERTY', base_commission_rate: 0.2 }];
    const umum = [{ product_code: 'PROPERTY', base_commission_rate: 0.08 }];
    expect(productRate('PROPERTY', INS, produk, umum)).toMatchObject({ rate: 0.12, source: 'PRODUCT' });
    expect(productRate('PROPERTY', KASUS, produk, umum)).toMatchObject({ rate: 0.08, source: 'CONFIG' });
    expect(productRate('PROPERTY', INS, [{ ...produk[0], is_active: false }], [])).toBeNull();
    expect(productRate('PROPERTY', INS, [{ ...produk[0], base_commission_rate: 0.9 }], [])).toBeNull();
  });
  it('tarif lain wajib beralasan dan dibatasi 30%', () => {
    expect(exceptionRate(0.1, '').error?.field).toBe('commission_rate_reason');
    expect(exceptionRate(0.31, 'sesuai surat kesepakatan').error?.field).toBe('commission_rate');
    expect(exceptionRate(0.1, 'sesuai surat kesepakatan').rate).toMatchObject({ rate: 0.1, source: 'EXCEPTION' });
  });
  it('mengingatkan penyetuju pada angka yang janggal', () => {
    const c = { ...ISIAN, commission_rate: 0.2, commission_rate_source: 'EXCEPTION', insurer_commission_rate: 0.15, insurer_income_rate: 0 };
    expect(reviewWarnings(c, { today: HARI }).length).toBe(2);
    expect(reviewWarnings({ ...c, commission_rate: 0.1, commission_rate_source: 'PRODUCT' }, { today: HARI })).toEqual([]);
    expect(reviewWarnings({ ...c, commission_rate: 0.1, commission_rate_source: 'PRODUCT', base_premium: 900_000_000, sum_insured: 1_000_000_000 }, { today: HARI, proofReused: true }).length).toBe(2);
  });
});

describe('komisi ditarik kapan', () => {
  const masuk = (id: string, n: number, at: string) => ({ type: 'COMMISSION_CREDIT', amount: n, reference_id: id, created_at: at });
  it('penarikan memakai komisi yang masuk lebih dulu dan bisa terbagi', () => {
    const dompet = [masuk('lama', 100, '2026-12-01T00:00:00Z'), masuk(ORDER, 300, '2026-12-02T00:00:00Z'), { type: 'WITHDRAWAL_DEBIT', amount: -250, reference_id: 'w1', created_at: '2026-12-03T00:00:00Z' }, { type: 'WITHDRAWAL_DEBIT', amount: -100, reference_id: 'w2', created_at: '2026-12-05T00:00:00Z' }];
    const h = drawnFor(ORDER, dompet, [{ id: 'w1', status: 'DISBURSED', created_at: '2026-12-03T00:00:00Z', disbursed_at: '2026-12-04T00:00:00Z' }, { id: 'w2', status: 'PENDING_L1', created_at: '2026-12-05T00:00:00Z' }]);
    expect(h.parts.map((p) => [p.withdrawal_id, p.amount, p.disbursed_at])).toEqual([['w1', 150, '2026-12-04T00:00:00Z'], ['w2', 100, null]]);
    expect(h.left).toBe(50);
  });
  it('penarikan yang dibatalkan tidak dihitung', () => {
    const h = drawnFor(ORDER, [masuk(ORDER, 300, '2026-12-02T00:00:00Z'), { type: 'WITHDRAWAL_DEBIT', amount: -300, reference_id: 'w1', created_at: '2026-12-03T00:00:00Z' }, { type: 'WITHDRAWAL_REVERSAL', amount: 300, reference_id: 'w1', created_at: '2026-12-04T00:00:00Z' }], []);
    expect(h).toEqual({ parts: [], left: 300 });
  });
  it('komisi yang dibalik tidak lagi tersisa', () => {
    expect(drawnFor(ORDER, [masuk(ORDER, 300, '2026-12-02T00:00:00Z'), { type: 'COMMISSION_REVERSAL', amount: -300, reference_id: ORDER, created_at: '2026-12-03T00:00:00Z' }], []).left).toBe(0);
  });
});

describe('Pathy membaca polis', () => {
  it('menyaring jawaban AI dan tidak pernah mengisi mitra, asuransi, atau komisi', () => {
    const h = cleanReading({ client_name: 'PT Contoh', policy_number: 'PAR 1234', base_premium: 'Rp 10.000.000', stamp_duty: 10000, total_premium: 10_020_000, start_date: '1 Des 2026', end_date: '2027-12-01', product_line: 'property', commission_rate: 0.3, agent_id: AGEN, insurer_name: 'Asuransi Contoh' }, HARI);
    expect(h.fields).toEqual({ client_name: 'PT Contoh', policy_number: 'PAR 1234', base_premium: 10_000_000, stamp_duty: 10_000, end_date: '2027-12-01', product_line: 'PROPERTY' });
    expect(h).toMatchObject({ insurer_name: 'Asuransi Contoh', mismatch: true });
  });
  it('jawaban kosong atau aneh tidak mengisi apa pun', () => {
    for (const x of [null, 'halo', [], { product_line: 'X' }]) expect(cleanReading(x, HARI).fields).toEqual({});
  });
});

it('galat database dibaca sebagai kalimat', () => {
  expect(offlineError('ERROR: OFFLINE_SELF_APPROVAL')).toMatchObject({ status: 403, code: 'OFFLINE_SELF_APPROVAL' });
  expect(offlineError('duplicate key value violates unique constraint "sp_offline_policies_policy_unique"')?.message).toMatch(/sudah tercatat/);
  expect(offlineError('entah apa')).toBeNull();
  for (const e of Object.values(OFFLINE_ERRORS)) expect(e.message).not.toMatch(/klik|ketuk|[_{}]/i);
});

// ── Gateway ──────────────────────────────────────────────────────────────────
type Baris = Record<string, any>;
/** Tabel di memori, cukup untuk rantai yang dipakai modul ini. */
function dbPalsu(tabel: Record<string, Baris[]>, rpc: (fn: string, a: Baris) => { data?: unknown; error?: { message: string } } = () => ({ data: null })) {
  const log: Baris[] = [];
  const dari = (nama: string) => {
    let rows = [...(tabel[nama] ??= [])]; let ubah: Baris | null = null; let sisip: Baris[] | null = null; let satu = false; let kolom: string[] | null = null;
    const pilih = (r: Baris) => (kolom ? Object.fromEntries(kolom.map((k) => [k, r[k]])) : r);
    const hasil = () => {
      if (sisip) { tabel[nama].push(...sisip); rows = sisip; }
      if (ubah) rows.forEach((r) => Object.assign(r, ubah));
      return { data: satu ? (rows[0] ? pilih(rows[0]) : null) : rows.map(pilih), error: null };
    };
    const q: Baris = {
      select: (s?: string) => { kolom = !s || s.trim() === '*' ? null : s.split(',').map((x) => x.trim()); return q; },
      eq: (k: string, v: unknown) => { rows = rows.filter((r) => r[k] === v); return q; }, neq: (k: string, v: unknown) => { rows = rows.filter((r) => r[k] !== v); return q; },
      in: (k: string, v: unknown[]) => { rows = rows.filter((r) => v.includes(r[k])); return q; }, is: (k: string, v: unknown) => { rows = rows.filter((r) => (r[k] ?? null) === v); return q; },
      not: (k: string, _op: string, v: string) => { rows = rows.filter((r) => !v.includes(`"${r[k]}"`)); return q; }, order: () => q, limit: () => q,
      maybeSingle: () => { satu = true; return q; }, single: () => { satu = true; return q; },
      insert: (x: Baris | Baris[]) => { sisip = (Array.isArray(x) ? x : [x]).map((r) => ({ id: crypto.randomUUID(), version: 1, status: 'DRAFT', ...r })); log.push({ nama, insert: sisip }); return q; },
      update: (x: Baris) => { ubah = x; log.push({ nama, update: x }); return q; },
      then: (ok: (v: unknown) => unknown, no?: (e: unknown) => unknown) => Promise.resolve(hasil()).then(ok, no),
    };
    return q;
  };
  return { log, db: { from: dari, rpc: async (fn: string, a: Baris) => { log.push({ rpc: fn, a }); const r = rpc(fn, a); return { data: r.data ?? null, error: r.error ?? null }; }, storage: { from: (b: string) => ({ upload: async (path: string) => { log.push({ upload: b, path }); return { error: null }; }, createSignedUrl: async (path: string, ttl: number) => ({ data: { signedUrl: `https://contoh.test/${path}?ttl=${ttl}` }, error: null }), download: async () => ({ data: null, error: { message: 'x' } }), remove: async () => ({}), getPublicUrl: (p: string) => ({ data: { publicUrl: p } }) }) } } };
}
const kasus = (x: Baris = {}): Baris => ({
  ...ISIAN, id: KASUS, case_number: 'PM-26-000001', source: 'ADMIN', status: 'APPROVED', version: 3, total_premium: 11_560_000, commission_rate: 0.1, commission_rate_source: 'PRODUCT', commission_amount: 700_000, coin_rate: 0.02, coin_reward: 24_000,
  insurer_commission_rate: 0.15, insurer_income_rate: 0.02, created_by: STAF, edited_by: STAF, submitted_by: STAF, decided_by: BOS, order_id: ORDER, decision_note: 'catatan dalam', cancel_reason: null, ...x,
});
const isiDb = (c = kasus()): Record<string, Baris[]> => ({
  sp_offline_policies: [c],
  sp_offline_policy_documents: [
    { id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', case_id: KASUS, kind: 'POLICY', status: 'READY', path: 'p/polis.pdf', mime: 'application/pdf', file_name: 'polis.pdf', uploaded_by: STAF, sha256: 'x' },
    { id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', case_id: KASUS, kind: 'PAYMENT_PROOF', status: 'READY', path: 'p/bukti.pdf', mime: 'application/pdf', file_name: 'bukti.pdf', uploaded_by: STAF, sha256: 'y' },
  ],
  sp_payments: [{ id: 'pay1', offline_case_id: KASUS, amount: 11_560_000, paid_amount: 11_560_000, status: 'PAID', paid_at: '2026-12-10', payee: 'SUREPATH', payer_kind: 'NASABAH', payer_name: 'PT Contoh', bank_reference: 'RUJUKAN-RAHASIA', recorded_by: STAF, approved_by: BOS, decision_note: 'catatan kasir', deleted_at: null }],
  sp_offline_policy_events: [
    { id: 1, case_id: KASUS, actor_id: STAF, kind: 'APPROVED', visibility: 'ALL', at: '2026-12-05T00:00:00Z' },
    { id: 2, case_id: KASUS, actor_id: STAF, kind: 'NOTE', visibility: 'INTERNAL', note: 'RAHASIA DALAM', at: '2026-12-06T00:00:00Z' },
  ],
  sp_policy_orders: [{ id: ORDER, order_number: 'SP-1', status: 'ISSUED', payment_status: 'PAID', commission_credited_at: '2026-12-11T00:00:00Z', earnings_hold: false, policy_document_url: 'x' }],
  sp_users: [{ id: AGEN, name: 'Mitra Contoh', role: 'AGENT', tier: 'SILVER' }, { id: LAIN, name: 'Mitra Lain', role: 'AGENT' }, { id: STAF, name: 'Nama Staf', role: 'ADMIN' }, { id: BOS, name: 'Nama Bos', role: 'MASTER_ADMIN' }],
  sp_insurers: [{ id: INS, name: 'Asuransi Contoh' }],
  sp_insurer_products: [{ insurer_id: INS, product_type: 'PROPERTY', base_commission_rate: 0.1, is_active: true }], sp_product_configs: [], sp_insurer_finance_terms: [],
  sp_agent_tiers: [{ code: 'SILVER', coin_bonus_rate: 0.02, is_default: true, is_active: true }], sp_wallet_transactions: [], sp_withdrawals: [],
});
const panggil = async (action: string, peran: string, params: Baris = {}, db = dbPalsu(isiDb()), uid = peran === 'AGENT' ? AGEN : peran === 'MASTER_ADMIN' ? BOS : STAF) => {
  const r = await handleOfflinePolicyAction(action, { db: db.db, params, caller: { spUser: { id: uid }, role: peran }, checkRateLimit: async () => true } as never);
  return { ...(r as { status: number; body: Baris }), log: db.log };
};

describe('gateway: siapa boleh apa', () => {
  it('aksi lain diteruskan', async () => {
    expect(await handleOfflinePolicyAction('get_my_orders', {} as never)).toBeNull();
  });
  it('operator, akun asuransi, nasabah, dan mitra tidak bisa memakai aksi admin', async () => {
    for (const peran of ['OPERATOR', 'INSURANCE_ADMIN', 'CUSTOMER', 'B2B_ADMIN', 'AGENT']) {
      for (const aksi of ['admin_list_offline_policies', 'admin_get_offline_policy', 'admin_save_offline_policy', 'admin_decide_offline_policy', 'admin_decide_offline_payment', 'admin_release_offline_commission', 'admin_decide_cancel_offline_policy']) {
        const r = await panggil(aksi, peran, { id: KASUS });
        expect(r.status, `${peran} ${aksi}`).toBe(403);
        expect(r.log).toEqual([]);
      }
    }
    for (const peran of ['OPERATOR', 'INSURANCE_ADMIN']) expect((await panggil('offline_policy_document_url', peran, { document_id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' })).status).toBe(403);
  });
  it('mitra hanya membuka polisnya sendiri, dan draf belum terlihat', async () => {
    expect((await panggil('agent_get_offline_policy', 'AGENT', { id: KASUS })).status).toBe(200);
    expect((await panggil('agent_get_offline_policy', 'AGENT', { order_id: ORDER })).status).toBe(200);
    expect((await panggil('agent_get_offline_policy', 'AGENT', { id: KASUS }, undefined, LAIN)).status).toBe(404);
    expect((await panggil('agent_get_offline_policy', 'AGENT', { order_id: ORDER }, undefined, LAIN)).status).toBe(404);
    expect((await panggil('agent_get_offline_policy', 'AGENT', { id: KASUS }, dbPalsu(isiDb(kasus({ status: 'DRAFT', order_id: null }))))).status).toBe(404);
  });
  it('mitra tidak menerima catatan internal, nama staf, bukti bayar, atau komisi SurePath', async () => {
    const { body } = await panggil('agent_get_offline_policy', 'AGENT', { id: KASUS });
    const isi = JSON.stringify(body);
    for (const rahasia of ['RAHASIA', 'Nama Staf', 'Nama Bos', 'insurer_commission_rate', 'insurer_income_rate', 'catatan dalam', 'catatan kasir', 'bukti.pdf', STAF, BOS]) expect(isi, rahasia).not.toContain(rahasia);
    expect(body.data.commission_amount).toBe(700_000);
    expect(body.data.events).toHaveLength(1);
    expect(body.data.can).toBeUndefined();
  });
  it('bukti bayar tidak bisa dibuka mitra, polisnya bisa selama 5 menit', async () => {
    expect((await panggil('offline_policy_document_url', 'AGENT', { document_id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb' })).status).toBe(403);
    expect((await panggil('offline_policy_document_url', 'AGENT', { document_id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' })).body.data.url).toContain('ttl=300');
    expect((await panggil('offline_policy_document_url', 'AGENT', { document_id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' }, undefined, LAIN)).status).toBe(404);
  });
  it('yang mencatat tidak bisa memutuskan, dan layar tahu alasannya', async () => {
    const diajukan = () => dbPalsu(isiDb(kasus({ status: 'SUBMITTED', order_id: null })));
    expect((await panggil('admin_get_offline_policy', 'MASTER_ADMIN', { id: KASUS }, diajukan(), STAF)).body.data.can).toMatchObject({ decide: false, decide_blocked: 'SELF' });
    expect((await panggil('admin_get_offline_policy', 'MASTER_ADMIN', { id: KASUS }, diajukan())).body.data.can).toMatchObject({ decide: true, decide_blocked: null });
    expect((await panggil('admin_get_offline_policy', 'FINANCE', { id: KASUS }, diajukan(), LAIN)).body.data.can).toMatchObject({ decide: false, decide_blocked: 'ROLE' });
    const khusus = dbPalsu(isiDb(kasus({ status: 'SUBMITTED', order_id: null, commission_rate_source: 'EXCEPTION' })));
    expect((await panggil('admin_get_offline_policy', 'FINANCE_MANAGER', { id: KASUS }, khusus, LAIN)).body.data.can.decide_blocked).toBe('EXCEPTION');
  });
});

describe('gateway: uang dan berkas', () => {
  it('komisi, koin, dan status dari browser diabaikan', async () => {
    const db = dbPalsu({ ...isiDb(), sp_offline_policies: [] });
    const r = await panggil('admin_save_offline_policy', 'ADMIN', { ...ISIAN, request_key: KUNCI, commission_amount: 99_000_000, coin_reward: 1_000_000, commission_rate: 0.3, status: 'APPROVED', order_id: ORDER, submitted_by: LAIN, insurer_commission_rate: 0.15 }, db);
    expect(r.status).toBe(200);
    const baris = r.log.find((x) => x.nama === 'sp_offline_policies' && x.insert)!.insert[0];
    expect(baris).toMatchObject({ commission_rate: 0.1, commission_rate_source: 'PRODUCT', status: 'DRAFT', created_by: STAF, edited_by: STAF });
    expect(baris.commission_amount).toBe(offlineEarnings(readOfflineFields(ISIAN, HARI).fields, 0.1, 0.02).commissionAmount);
    expect(baris).not.toHaveProperty('order_id');
    expect(baris).not.toHaveProperty('submitted_by');
  });
  it('menyimpan dua kali dengan kunci yang sama hanya membuat satu catatan', async () => {
    const isi = { ...isiDb(), sp_offline_policies: [] as Baris[] };
    const db = dbPalsu(isi);
    await panggil('admin_save_offline_policy', 'ADMIN', { ...ISIAN, request_key: KUNCI }, db);
    await panggil('admin_save_offline_policy', 'ADMIN', { ...ISIAN, request_key: KUNCI }, db);
    expect(isi.sp_offline_policies).toHaveLength(1);
  });
  it('tarif lain tanpa alasan ditolak di kolomnya', async () => {
    const r = await panggil('admin_save_offline_policy', 'ADMIN', { ...ISIAN, request_key: KUNCI, use_exception: true, commission_rate: 0.2 }, dbPalsu({ ...isiDb(), sp_offline_policies: [] }));
    expect(r.status).toBe(400);
    expect(r.body.fields).toHaveProperty('commission_rate_reason');
  });
  it('perubahan di atas versi lama dan perubahan setelah diajukan ditolak', async () => {
    expect((await panggil('admin_save_offline_policy', 'ADMIN', { ...ISIAN, id: KASUS, version: 1 }, dbPalsu(isiDb(kasus({ status: 'DRAFT', version: 2, order_id: null }))))).body.code).toBe('OFFLINE_CHANGED');
    expect((await panggil('admin_save_offline_policy', 'ADMIN', { ...ISIAN, id: KASUS, version: 3 }, dbPalsu(isiDb(kasus({ status: 'SUBMITTED', order_id: null }))))).body.code).toBe('OFFLINE_LOCKED');
  });
  it('persetujuan berhenti bila tarif berubah sejak diajukan', async () => {
    const r = await panggil('admin_decide_offline_policy', 'MASTER_ADMIN', { id: KASUS, version: 3, decision: 'APPROVE' }, dbPalsu(isiDb(kasus({ status: 'SUBMITTED', order_id: null, commission_amount: 1 }))));
    expect(r.body.code).toBe('OFFLINE_RATE_CHANGED');
    expect(r.log.some((x) => x.rpc)).toBe(false);
  });
  it('galat dua orang dan polis ganda dari database sampai sebagai kalimat', async () => {
    for (const [kode, status] of [['OFFLINE_SELF_APPROVAL', 403], ['POLICY_DUPLICATE', 409]] as const) {
      const r = await panggil('admin_decide_offline_policy', 'MASTER_ADMIN', { id: KASUS, version: 3, decision: 'REJECT', note: 'bukan polis kami' }, dbPalsu(isiDb(kasus({ status: 'SUBMITTED', order_id: null })), () => ({ error: { message: kode } })));
      expect(r).toMatchObject({ status, body: { code: kode, error: OFFLINE_ERRORS[kode].message } });
    }
  });
  it('pembayaran butuh bukti dan jumlah bulat', async () => {
    const dasar = { id: KASUS, request_key: KUNCI, amount: 1_000_000, paid_on: '2026-12-10', payee: 'SUREPATH', payer_kind: 'NASABAH' };
    expect((await panggil('admin_add_offline_payment', 'FINANCE', dasar)).body.code).toBe('OFFLINE_PROOF_REQUIRED');
    for (const x of [{ amount: 10.5 }, { amount: 'abc' }, { payee: 'SAYA' }, { payer_kind: 'X' }, { paid_on: 'kemarin' }]) expect((await panggil('admin_add_offline_payment', 'FINANCE', { ...dasar, document_id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', ...x })).body.code).toBe('OFFLINE_PAYMENT_INVALID');
  });
  it('berkas yang isinya tidak cocok dengan jenisnya ditolak', async () => {
    const db = () => dbPalsu(isiDb(kasus({ status: 'DRAFT', order_id: null })));
    const kirim = (isi: string, mime = 'application/pdf', d = db()) => panggil('offline_policy_upload', 'ADMIN', { id: KASUS, kind: 'POLICY', mime_type: mime, file_name: '../../polis<x>.pdf', file_b64: btoa(isi) }, d);
    expect((await kirim('<script>alert(1)</script>')).status).toBe(400);
    expect((await kirim('GIF89a', 'image/png')).status).toBe(400);
    expect((await kirim('MZ', 'application/x-msdownload')).status).toBe(400);
    const benar = await kirim('%PDF-1.7\n1 0 obj\n<<>>\nendobj\n%%EOF\n');
    expect(benar.status).toBe(200);
    expect(benar.log.find((x) => x.upload)).toMatchObject({ upload: 'offline-policy-docs' });
    expect(benar.log.find((x) => x.nama === 'sp_offline_policy_documents' && x.insert)!.insert[0].file_name).not.toMatch(/[<>/\\]/);
  });
  it('berkas polis terkunci setelah diajukan', async () => {
    const r = await panggil('offline_policy_upload', 'ADMIN', { id: KASUS, kind: 'POLICY', mime_type: 'application/pdf', file_b64: btoa('%PDF-1.7\n%%EOF') });
    expect(r.body.code).toBe('OFFLINE_LOCKED');
  });
});

describe('gateway: mitra melapor sendiri', () => {
  const kosong = (): Record<string, Baris[]> => ({ ...isiDb(), sp_offline_policies: [] as Baris[], sp_offline_policy_documents: [] as Baris[], sp_offline_policy_events: [] as Baris[] });
  const LAPORAN = { client_name: 'PT Contoh', product_line: 'PROPERTY', policy_number: 'PAR-77', object_name: 'Toko', start_date: '2026-12-01', request_key: KUNCI };
  const lapor = (x: Baris = {}) => kasus({ source: 'AGENT', status: 'REPORTED', created_by: AGEN, edited_by: null, submitted_by: null, order_id: null, version: 1, ...x });
  it('terbuka untuk mitra, tetap tertutup untuk peran lain', async () => {
    expect(OFFLINE_POLICY_AGENT_ENTRY).toBe(true);
    expect((await panggil('agent_list_offline_policies', 'AGENT')).body.data.can_report).toBe(true);
    for (const peran of ['ADMIN', 'OPERATOR', 'INSURANCE_ADMIN', 'CUSTOMER']) expect((await panggil('agent_report_offline_policy', peran, LAPORAN)).status, peran).toBe(403);
  });
  it('laporan selalu atas nama mitra itu sendiri, tanpa komisi atau status kiriman browser', async () => {
    const isi = kosong(); const db = dbPalsu(isi);
    const r = await panggil('agent_report_offline_policy', 'AGENT', { ...LAPORAN, agent_id: LAIN, status: 'APPROVED', source: 'ADMIN', commission_rate: 0.3, commission_amount: 9_000_000, coin_reward: 99_999, base_premium: 1_000_000_000 }, db);
    expect(r.status).toBe(200);
    expect(isi.sp_offline_policies[0]).toMatchObject({ agent_id: AGEN, created_by: AGEN, source: 'AGENT', status: 'REPORTED', policy_number: 'PAR-77' });
    for (const k of ['commission_rate', 'commission_amount', 'coin_reward', 'order_id']) expect(isi.sp_offline_policies[0][k] ?? null, k).toBeNull();
    expect(Number(isi.sp_offline_policies[0].base_premium ?? 0)).toBe(0);
    expect(r.log.some((x) => x.rpc)).toBe(false);
    expect(isi.sp_admin_notifications).toHaveLength(1);
    await panggil('agent_report_offline_policy', 'AGENT', LAPORAN, db);
    expect(isi.sp_offline_policies).toHaveLength(1);
  });
  it('nomor yang sudah ia laporkan ditolak, nomor milik mitra lain tidak dibocorkan', async () => {
    const isi = { ...kosong(), sp_offline_policies: [lapor({ policy_number: 'PAR 77' })] };
    expect((await panggil('agent_report_offline_policy', 'AGENT', LAPORAN, dbPalsu(isi))).body.code).toBe('POLICY_DUPLICATE');
    expect((await panggil('agent_report_offline_policy', 'AGENT', LAPORAN, dbPalsu({ ...kosong(), sp_offline_policies: [lapor({ policy_number: 'PAR 77', agent_id: LAIN, created_by: LAIN })] }))).status).toBe(200);
  });
  it('komisi dan koin tidak dijanjikan sebelum disetujui', async () => {
    for (const status of ['REPORTED', 'NEEDS_AGENT', 'SUBMITTED', 'RETURNED']) {
      const isi = () => dbPalsu(isiDb(lapor({ status })));
      const satu = (await panggil('agent_get_offline_policy', 'AGENT', { id: KASUS }, isi())).body.data;
      const daftar = (await panggil('agent_list_offline_policies', 'AGENT', {}, isi())).body.data.rows[0];
      for (const c of [satu, daftar]) for (const k of ['commission_rate', 'commission_amount', 'coin_reward']) expect(c[k], `${status} ${k}`).toBeNull();
    }
  });
  it('menjawab permintaan SurePath mengembalikan laporan ke admin', async () => {
    const isi = isiDb(lapor({ status: 'NEEDS_AGENT' })); const db = dbPalsu(isi);
    expect((await panggil('agent_answer_offline_policy', 'AGENT', { id: KASUS, note: ' ' }, db)).body.code).toBe('OFFLINE_ANSWER_EMPTY');
    expect((await panggil('agent_answer_offline_policy', 'AGENT', { id: KASUS, note: 'Bukan punya saya' }, db, LAIN)).status).toBe(404);
    expect((await panggil('agent_answer_offline_policy', 'AGENT', { id: KASUS, note: 'Teleponnya 0812 contoh' }, db)).status).toBe(200);
    expect(isi.sp_offline_policies[0]).toMatchObject({ status: 'REPORTED', version: 2 });
    expect(isi.sp_offline_policy_events.at(-1)).toMatchObject({ kind: 'ANSWERED', actor_id: AGEN });
    expect((await panggil('agent_answer_offline_policy', 'AGENT', { id: KASUS, note: 'Sekali lagi' }, db)).body.code).toBe('OFFLINE_WRONG_STATUS');
  });
  it('mitra hanya mengunggah berkas laporannya, dan terkunci setelah diajukan', async () => {
    const f = (x: Baris) => ({ id: KASUS, kind: 'POLICY', mime_type: 'application/pdf', file_b64: btoa('%PDF-1.7\n%%EOF'), ...x });
    const db = (x: Baris = {}) => dbPalsu(isiDb(lapor(x)));
    expect((await panggil('offline_policy_upload', 'AGENT', f({}), db())).status).toBe(200);
    expect((await panggil('offline_policy_upload', 'AGENT', f({ kind: 'PAYMENT_PROOF' }), db())).status).toBe(200);
    expect((await panggil('offline_policy_upload', 'AGENT', f({ kind: 'INVOICE' }), db())).status).toBe(400);
    expect((await panggil('offline_policy_upload', 'AGENT', f({}), db(), LAIN)).status).toBe(404);
    expect((await panggil('offline_policy_upload', 'AGENT', f({}), db({ status: 'SUBMITTED' }))).body.code).toBe('OFFLINE_LOCKED');
  });
  it('catatan admin yang ditutup tidak muncul di aplikasi mitra', async () => {
    const isi = () => dbPalsu(isiDb(kasus({ status: 'REJECTED', order_id: null })));
    expect((await panggil('agent_list_offline_policies', 'AGENT', {}, isi())).body.data.rows).toEqual([]);
    expect((await panggil('agent_get_offline_policy', 'AGENT', { id: KASUS }, isi())).status).toBe(404);
    expect((await panggil('agent_list_offline_policies', 'AGENT', {}, dbPalsu(isiDb(lapor({ status: 'REJECTED' }))))).body.data.rows).toHaveLength(1);
  });
  it('menutup laporan lewat fungsi database, dengan versi dan alasan', async () => {
    const r = await panggil('admin_close_offline_policy', 'ADMIN', { id: KASUS, version: 1, note: 'Bukan polis SurePath' }, dbPalsu(isiDb(lapor())));
    expect(r.log.find((x) => x.rpc)).toMatchObject({ rpc: 'sp_offline_close', a: { p_case: KASUS, p_actor: STAF, p_version: 1, p_note: 'Bukan polis SurePath' } });
    expect((await panggil('admin_close_offline_policy', 'AGENT', { id: KASUS, version: 1, note: 'coba' }, dbPalsu(isiDb(lapor())))).status).toBe(403);
  });
});
