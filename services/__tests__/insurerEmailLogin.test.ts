// Login Insurer lewat email terdaftar (v2.10.2): aturan murni + kontrak gateway.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  normalizeEmail, normalizeCode, newLoginCode, newSalt, hashLoginCode, checkLoginCode,
  timingSafeHexEqual, LOGIN_CODE_MAX_ATTEMPTS, LOGIN_CODE_TTL_MS, type LoginCodeRow,
} from '../../supabase/functions/_shared/insurerLogin';

const read = (p: string) => readFileSync(resolve(__dirname, '../..', p), 'utf8');

describe('insurer email login — pure rules', () => {
  it('normalises emails and rejects junk / filter-injection characters', () => {
    expect(normalizeEmail('  PIC@Asuransi.CO.ID ')).toBe('pic@asuransi.co.id');
    for (const bad of ['', 'a@b', 'no-at.example.com', 'x@y.c', 'a,b@c.com', 'a@b.com)', 'a@b.com"', '<a@b.com>', 'a b@c.com', 1, null]) {
      expect(normalizeEmail(bad as unknown)).toBeNull();
    }
    expect(normalizeEmail('a'.repeat(250) + '@b.com')).toBeNull();
  });

  it('accepts 6-digit codes including pasted "123 456" and rejects the rest', () => {
    expect(normalizeCode('123456')).toBe('123456');
    expect(normalizeCode('123 456')).toBe('123456');
    expect(normalizeCode('123-456')).toBe('123456');
    for (const bad of ['12345', '1234567', 'abcdef', '', null, '12 34 5']) expect(normalizeCode(bad as unknown)).toBeNull();
  });

  it('generates 6-digit codes and 32-hex salts from a CSPRNG', () => {
    const codes = new Set(Array.from({ length: 200 }, newLoginCode));
    for (const c of codes) expect(c).toMatch(/^\d{6}$/);
    expect(codes.size).toBeGreaterThan(190);
    expect(newSalt()).toMatch(/^[0-9a-f]{32}$/);
    expect(newSalt()).not.toBe(newSalt());
  });

  it('never stores the raw code: hash depends on salt', async () => {
    const a = await hashLoginCode('123456', 'a'.repeat(32));
    const b = await hashLoginCode('123456', 'b'.repeat(32));
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(a).not.toBe(b);
    expect(a).not.toContain('123456');
  });

  it('timing-safe compare only matches identical hex of equal length', () => {
    expect(timingSafeHexEqual('abcd', 'abcd')).toBe(true);
    expect(timingSafeHexEqual('abcd', 'abce')).toBe(false);
    expect(timingSafeHexEqual('abcd', 'abc')).toBe(false);
  });

  it('checks a code row: ok, wrong, expired, locked, consumed', async () => {
    const salt = newSalt();
    const row = (over: Partial<LoginCodeRow> = {}): LoginCodeRow => ({
      id: 'r1', salt, code_hash: '', expires_at: new Date(Date.now() + LOGIN_CODE_TTL_MS).toISOString(),
      attempts: 0, consumed_at: null, ...over,
    });
    const good = row({ code_hash: await hashLoginCode('482913', salt) });
    expect(await checkLoginCode(good, '482913')).toBe('ok');
    expect(await checkLoginCode(good, '000000')).toBe('invalid');
    expect(await checkLoginCode(null, '482913')).toBe('invalid');
    expect(await checkLoginCode({ ...good, consumed_at: new Date().toISOString() }, '482913')).toBe('invalid');
    expect(await checkLoginCode({ ...good, expires_at: new Date(Date.now() - 1).toISOString() }, '482913')).toBe('expired');
    expect(await checkLoginCode({ ...good, attempts: LOGIN_CODE_MAX_ATTEMPTS }, '482913')).toBe('locked');
  });
});

describe('insurer email login — gateway contract', () => {
  const gw = read('supabase/functions/data-gateway/index.ts');
  const action = read('supabase/functions/data-gateway/actions/insurerLogin.ts');
  const insurers = read('supabase/functions/data-gateway/actions/insurers.ts');
  const migration = read('supabase/migrations/20261210_insurer_email_login.sql');

  it('both actions are public, IP-rate-limited (insurer_ prefix) and dispatched', () => {
    expect(gw).toMatch(/PUBLIC_ACTIONS = new Set\(\[[^\]]*'insurer_request_login_code', 'insurer_verify_login_code'/);
    expect(gw).toContain("action.startsWith('insurer_')");
    expect(gw).toContain('await handleInsurerLoginAction(action, ctx) ??');
  });

  it('does not reveal whether an email is registered', () => {
    // one generic success, padded to a fixed minimum response time
    expect(action).toContain("const generic = json({ data: { sent: true } });");
    expect(action).toMatch(/MIN_RESPONSE_MS = \d{3,}/);
    // matching happens in code, never via a PostgREST ilike/or filter
    expect(action).not.toMatch(/\.ilike\(|\.or\(`/);
  });

  it('enforces per-email limits, single use, attempts and hash-only sessions', () => {
    expect(action).toContain('insurer-login-email:');
    expect(action).toContain('insurer-login-verify:');
    expect(action).toMatch(/\.is\('consumed_at', null\)\s*\n\s*\.select\('id'\)/); // atomic claim
    expect(action).toContain('token: null,');
    expect(action).not.toMatch(/console\.(log|error)\([^)]*code[,)]/);
  });

  it('admin token flows no longer store, list or broadcast plaintext tokens', () => {
    expect(insurers).not.toContain(".select('id, insurer_id, token, email, expires_at, used_at, created_at')");
    expect(insurers).not.toMatch(/body: `Token akses baru untuk \$\{ins\.name\}\. Link:/);
    expect(insurers).toContain('token: null,');
  });

  it('migration: deny-all RLS table, nullable plaintext, plaintext cleared', () => {
    expect(migration).toMatch(/ENABLE ROW LEVEL SECURITY/);
    expect(migration).toMatch(/REVOKE ALL ON public\.sp_insurer_login_codes FROM anon, authenticated/);
    expect(migration).not.toMatch(/CREATE POLICY/);
    expect(migration).toMatch(/ALTER COLUMN token DROP NOT NULL/);
    expect(migration).toMatch(/SET token = NULL/);
  });
});
