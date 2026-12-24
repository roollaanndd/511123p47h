// moneyActionPin.test.ts: penarikan dan penukaran koin wajib PIN di server (SEC-05).
import { beforeAll, describe, expect, it, vi } from 'vitest';

// emailNotify mengimpor `npm:` yang hanya dikenal Deno.
vi.mock('../../supabase/functions/_shared/emailNotify.ts', () => ({ sendCatalogEmail: vi.fn(), firstName: (n: string) => n }));

import { makePinRecord } from '../../supabase/functions/_shared/pin.ts';
import { fakeCtx, fakeDb, loadAction } from './helpers/fakeDb';

const { handleWalletAction } = await loadAction('wallet.ts');
const { handleAgentPinAction } = await loadAction('agentPin.ts');

const PIN = '482915';
let pin: { hash: string; salt: string };
beforeAll(async () => { pin = await makePinRecord(PIN); });

const agent = (over = {}) => ({
  id: 'agen-1', role: 'AGENT', verified: true, tc_accepted: true,
  kyc_docs: { ktp: { path: 'a' }, selfie_ktp: { path: 'b' }, buku_tabungan: { path: 'c' } },
  ktp_document_url: 'x', pin_hash: pin.hash, pin_salt: pin.salt, pin_failed_attempts: 0, pin_locked_until: null, ...over,
});
const WD = { amount: 100_000, bank_code: 'BCA', account_number: '1234567890', account_holder_name: 'Budi' };

const cases = [
  ['agent_request_withdrawal', WD, 'request_withdrawal_deduct'],
  ['redeem_coins', { coins: 10 }, 'redeem_agent_coins'],
] as const;

describe.each(cases)('%s', (action, params, moneyRpc) => {
  const setup = (over = {}) => {
    const user = agent(over);
    const db = fakeDb({ sp_users: [user], sp_withdrawals: [] }, { redeem_agent_coins: () => ({ ok: true }) });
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

  it('respons tidak pernah memuat PIN atau hash-nya', async () => {
    const { call } = setup();
    for (const p of [PIN, '111222']) {
      const s = JSON.stringify(await call({ pin: p }));
      expect(s).not.toContain(p);
      expect(s).not.toContain(pin.hash);
    }
  });
});
