// moneyActionPin.test.ts: penarikan dan penukaran koin wajib PIN di server (SEC-05).
import { beforeAll, describe, expect, it, vi } from 'vitest';

// emailNotify mengimpor `npm:` yang hanya dikenal Deno.
vi.mock('../../supabase/functions/_shared/emailNotify.ts', () => ({ sendCatalogEmail: vi.fn(), firstName: (n: string) => n }));

import { hashPin, makePinRecord, newPinSalt } from '../../supabase/functions/_shared/pin.ts';
import { protectLegacyPinHash } from '../../supabase/functions/_shared/pinServer.ts';
import { fakeCtx, fakeDb, loadAction } from './helpers/fakeDb';

vi.stubGlobal('Deno', { env: { get: (k: string) => (k === 'SUPABASE_SERVICE_ROLE_KEY' ? KEY : undefined) } });
const KEY = 'secret-server-uji';
const { handleWalletAction } = await loadAction('wallet.ts');
const { handleAgentPinAction } = await loadAction('agentPin.ts');

const PIN = '482915';
let pin: { hash: string; salt: string };
beforeAll(async () => { pin = await makePinRecord(PIN, KEY); });

const agent = (over = {}) => ({
  id: 'agen-1', role: 'AGENT', verified: true, tc_accepted: true,
  kyc_docs: { ktp: { path: 'a' }, selfie_ktp: { path: 'b' }, buku_tabungan: { path: 'c' } },
  ktp_document_url: 'x', pin_hash: pin.hash, pin_salt: pin.salt, pin_failed_attempts: 0, pin_locked_until: null,
  pin_set_at: '2026-01-01T00:00:00.000Z', ...over,
});
const WD = { amount: 100_000, bank_code: 'BCA', account_number: '1234567890', account_holder_name: 'Budi' };

const cases = [
  ['agent_request_withdrawal', WD, 'request_withdrawal_deduct'],
  ['redeem_coins', { coins: 10 }, 'redeem_agent_coins'],
] as const;

describe.each(cases)('%s', (action, params, moneyRpc) => {
  const setup = (over = {}, resets: Record<string, unknown>[] = []) => {
    const user = agent(over);
    const db = fakeDb({ sp_users: [user], sp_withdrawals: [], sp_pin_resets: resets }, { redeem_agent_coins: () => ({ ok: true }) });
    const call = (extra = {}) => handleWalletAction(action, fakeCtx(db, db.tables.sp_users[0], { ...params, ...extra }));
    const noMoney = () => {
      expect(db.rpcCalls).toEqual([]);
      expect(db.tables.sp_withdrawals).toEqual([]);
    };
    return { db, call, noMoney };
  };

  it('aplikasi lama tanpa PIN mendapat PIN_REQUIRED dengan pesan yang bisa dibaca', async () => {
    const { call, noMoney } = setup();
    for (const extra of [{}, { pin: '' }, { pin: null }]) {
      const res = await call(extra);
      expect(res!.status).toBe(403);
      expect(res!.body).toMatchObject({ code: 'PIN_REQUIRED' });
      expect((res!.body as { error: string }).error).toMatch(/PIN 6 digit.*perbarui aplikasi/i);
    }
    noMoney();
  });

  it('PIN benar menjalankan aksi sekali dan mengosongkan hitungan salah', async () => {
    const { db, call } = setup({ pin_failed_attempts: 3 });
    const res = await call({ pin: PIN });
    expect(res!.status).toBe(200);
    expect(db.rpcCalls.map((r) => r.fn)).toEqual([moneyRpc]);
    expect(db.tables.sp_users[0].pin_failed_attempts).toBe(0);
  });

  it('PIN salah ditolak, lalu terkunci setelah 5 kali memakai hitungan yang sama dengan verify_pin', async () => {
    const { db, call, noMoney } = setup();
    for (let i = 1; i <= 2; i++) {
      const res = await call({ pin: '111222' });
      expect(res!.status).toBe(401);
      expect(res!.body).toMatchObject({ code: 'PIN_INVALID', remaining: 5 - i });
    }
    // Dua percobaan berikutnya lewat layar kunci: hitungannya satu.
    for (let i = 0; i < 2; i++) await handleAgentPinAction('verify_pin', fakeCtx(db, db.tables.sp_users[0], { pin: '111222' }));
    const fifth = await call({ pin: '111222' });
    expect(fifth!.status).toBe(423);
    expect(fifth!.body).toMatchObject({ code: 'PIN_LOCKED' });
    // Terkunci: PIN yang benar pun ditolak.
    expect((await call({ pin: PIN }))!.status).toBe(423);
    noMoney();
  });

  it('agen yang belum punya PIN diarahkan membuat PIN', async () => {
    const { call, noMoney } = setup({ pin_hash: null, pin_salt: null });
    const res = await call({ pin: PIN });
    expect(res!.status).toBe(409);
    expect(res!.body).toMatchObject({ code: 'PIN_NOT_SET' });
    noMoney();
  });

  const HOUR = 3_600_000;
  const ago = (ms: number) => new Date(Date.now() - ms).toISOString();

  it('PIN pertama yang dibuat hanya dengan sesi menahan aksi uang 24 jam', async () => {
    const held = setup({ pin_set_at: ago(HOUR) });
    const res = await held.call({ pin: PIN });
    expect(res).toMatchObject({ status: 403, body: { code: 'PIN_HOLD' } });
    expect(res!.body.error).toMatch(/baru bisa mulai .+ WIB/);
    expect(Date.parse(res!.body.opens_at) - Date.now()).toBeGreaterThan(22 * HOUR);
    held.noMoney();
    expect((await held.call({ pin: '111222' }))!.body.code).toBe('PIN_INVALID');
    expect((await setup({ pin_set_at: ago(25 * HOUR) }).call({ pin: PIN }))!.status).toBe(200);
  });

  it('PIN yang dibuat lewat kode email tidak ditahan; kode lain tidak dihitung', async () => {
    const at = ago(HOUR);
    expect((await setup({ pin_set_at: at }, [{ id: 'r', user_id: 'agen-1', used_at: at }]).call({ pin: PIN }))!.status).toBe(200);
    for (const row of [{ user_id: 'agen-1', used_at: ago(HOUR - 5) }, { user_id: 'agen-1', used_at: null }, { user_id: 'lain', used_at: at }]) {
      expect((await setup({ pin_set_at: at }, [{ id: 'r', ...row }]).call({ pin: PIN }))!.status).toBe(403);
    }
  });

  it('riwayat kode email gagal dibaca: uang tidak bergerak', async () => {
    const { db, call, noMoney } = setup({ pin_set_at: ago(HOUR) });
    db.errors.sp_pin_resets = { message: 'down' };
    expect((await call({ pin: PIN }))!.status).toBeGreaterThanOrEqual(500);
    noMoney();
  });

  it('hash format lama tetap diterima dan dinaikkan tanpa mengubah pin_set_at', async () => {
    const salt = newPinSalt();
    const { db, call } = setup({ pin_hash: await hashPin(PIN, salt), pin_salt: salt });
    expect((await call({ pin: PIN }))!.status).toBe(200);
    expect(db.tables.sp_users[0].pin_hash).toMatch(/^2.{43}$/);
    expect(db.tables.sp_users[0].pin_set_at).toBe('2026-01-01T00:00:00.000Z');
    expect((await call({ pin: PIN }))!.status).toBe(200);
  });

  it('respons tidak pernah memuat PIN atau hash-nya', async () => {
    const { call } = setup();
    for (const p of [PIN, '111222']) {
      const s = JSON.stringify(await call({ pin: p }));
      expect(s).not.toContain(p);
      expect(s).not.toContain(pin.hash);
    }
  });
});

describe('alur PIN dari ujung ke ujung', () => {
  const start = () => {
    const db = fakeDb({ sp_users: [agent({ pin_hash: null, pin_salt: null, pin_set_at: null })], sp_pin_resets: [], sp_withdrawals: [] });
    const pinAction = (action: string, params = {}) => handleAgentPinAction(action, fakeCtx(db, db.tables.sp_users[0], params));
    const withdraw = () => handleWalletAction('agent_request_withdrawal', fakeCtx(db, db.tables.sp_users[0], { ...WD, pin: PIN }));
    return { db, pinAction, withdraw };
  };

  it('set_pin menahan, reset lewat email membuka, dan kodenya sekali pakai', async () => {
    const { db, pinAction, withdraw } = start();
    expect((await pinAction('set_pin', { pin: PIN }))!.status).toBe(200);
    expect((await withdraw())!.body.code).toBe('PIN_HOLD');
    const salt = newPinSalt();
    db.tables.sp_pin_resets.push({ id: 'r1', user_id: 'agen-1', salt, code_hash: await hashPin('654321', salt), attempts: 0, used_at: null, expires_at: new Date(Date.now() + 60_000).toISOString(), created_at: new Date().toISOString() });
    const gt = db.from;
    db.from = (t) => { const q = gt(t); q.gt ??= (c: string, v: string) => q.gte(c, v); return q; };
    expect((await pinAction('reset_pin', { pin: PIN, code: '654321' }))!.status).toBe(200);
    expect(db.tables.sp_pin_resets[0].used_at).toBe(db.tables.sp_users[0].pin_set_at);
    expect((await withdraw())!.status).toBe(200);
    expect((await pinAction('reset_pin', { pin: '583920', code: '654321' }))!.status).toBe(400);
  });

  it('membuka profil menaikkan hash lama tanpa PIN, dan PIN-nya tetap berlaku', async () => {
    const salt = newPinSalt();
    const db = fakeDb({ sp_users: [agent({ pin_hash: await hashPin(PIN, salt), pin_salt: salt })], sp_withdrawals: [] });
    await protectLegacyPinHash(db, { ...db.tables.sp_users[0] });
    expect(db.tables.sp_users[0].pin_hash).toMatch(/^2.{43}$/);
    expect((await handleAgentPinAction('verify_pin', fakeCtx(db, db.tables.sp_users[0], { pin: PIN })))!.status).toBe(200);
  });
});
