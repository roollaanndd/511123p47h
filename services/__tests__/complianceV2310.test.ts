// v2.31.0 — 20 hal hukum + 20 hal keamanan (docs/COMPLIANCE_SECURITY.md).
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  unsubscribeToken, verifyUnsubscribeToken, unsubscribeSecret, unsubscribeUrl, maskEmail,
} from '../../supabase/functions/_shared/unsubscribe.ts';
import { handleEmailUnsubscribeAction } from '../../supabase/functions/data-gateway/actions/emailUnsubscribe.ts';
import { renderCatalogEmail, EMAIL_CATALOG_BY_KEY } from '../../supabase/functions/_shared/emailCatalog.ts';
import {
  COOKIE_CONSENT_KEY, getCookieConsent, setCookieConsent, clearAnalyticsCookies,
} from '../cookieConsent';
import { signupConsentFields, PRIVACY_VERSION, MIN_ACCOUNT_AGE } from '../signupConsent';
import { STATIC_CONTENT } from '../../src/pages/staticPagesContent';
import { nativeRouteDecision } from '../../src/app/routes/native';
import { readUnsubscribeToken } from '../../src/pages/UnsubscribePage';

const read = (p: string) => readFileSync(resolve(__dirname, '../..', p), 'utf8');
const SECRET = 'x'.repeat(40);

describe('token berhenti berlangganan', () => {
  it('bolak-balik untuk email pemiliknya', async () => {
    const tok = await unsubscribeToken('Budi@Contoh.co.id', SECRET);
    expect(await verifyUnsubscribeToken(tok, SECRET)).toBe('budi@contoh.co.id');
    expect(tok).not.toContain('@');
  });

  it('menolak token yang diubah atau kunci lain', async () => {
    const tok = await unsubscribeToken('budi@contoh.co.id', SECRET);
    const [, sig] = tok.split('.');
    const forged = `${Buffer.from('lain@contoh.co.id').toString('base64url')}.${sig}`;
    expect(await verifyUnsubscribeToken(forged, SECRET)).toBeNull();
    expect(await verifyUnsubscribeToken(tok, 'y'.repeat(40))).toBeNull();
    for (const bad of ['', 'abc', 'a.b.c', '!!!.???', null, 42]) {
      expect(await verifyUnsubscribeToken(bad, SECRET)).toBeNull();
    }
  });

  it('kunci: rahasia sendiri bila panjang, kalau tidak diturunkan dari service role', async () => {
    expect(await unsubscribeSecret((k) => (k === 'EMAIL_UNSUBSCRIBE_SECRET' ? SECRET : undefined))).toBe(SECRET);
    const derived = await unsubscribeSecret((k) => (k === 'SUPABASE_SERVICE_ROLE_KEY' ? 'sr-key' : undefined));
    expect(derived).toBeTruthy();
    expect(derived).not.toContain('sr-key');
    expect(await unsubscribeSecret(() => undefined)).toBeNull();
  });

  it('URL hanya membawa ?token= (disamarkan sebelum masuk analitik)', async () => {
    const url = await unsubscribeUrl('a@b.co', SECRET);
    expect(url.startsWith('https://myinsurepath.com/berhenti-langganan?token=')).toBe(true);
    expect(new URL(url).searchParams.has('email')).toBe(false);
    expect(read('index.html')).toMatch(/token\|t\|code/);
    expect(readUnsubscribeToken(new URL(url).search)).toBe(new URL(url).searchParams.get('token'));
  });

  it('menyamarkan email di halaman konfirmasi', () => {
    expect(maskEmail('budi@contoh.co.id')).toBe('b***@contoh.co.id');
    expect(maskEmail('a@b.co')).toBe('a*@b.co');
  });
});

describe('aksi publik email_unsubscribe', () => {
  const env = (k: string) => (k === 'EMAIL_UNSUBSCRIBE_SECRET' ? SECRET : undefined);
  const makeCtx = (token: unknown, opts: { rateOk?: boolean; dbError?: boolean } = {}) => {
    const upsert = vi.fn(async () => ({ error: opts.dbError ? { code: 'XX' } : null }));
    const ctx = {
      params: { token }, reqIp: '1.2.3.4',
      checkRateLimit: vi.fn(async () => opts.rateOk !== false),
      db: { from: vi.fn(() => ({ upsert })) },
    } as any;
    return { ctx, upsert };
  };

  it('token sah menyimpan email dan menjawab dengan email tersamar', async () => {
    const tok = await unsubscribeToken('budi@contoh.co.id', SECRET);
    const { ctx, upsert } = makeCtx(tok);
    const res = await handleEmailUnsubscribeAction('email_unsubscribe', ctx, env);
    expect(res?.status).toBe(200);
    expect(upsert).toHaveBeenCalledWith({ email: 'budi@contoh.co.id', source: 'LINK' }, expect.anything());
    expect(JSON.stringify(res?.body)).not.toContain('budi@');
  });

  it('token salah ditolak tanpa menyentuh database', async () => {
    const { ctx, upsert } = makeCtx('palsu.token');
    expect((await handleEmailUnsubscribeAction('email_unsubscribe', ctx, env))?.status).toBe(400);
    expect(upsert).not.toHaveBeenCalled();
  });

  it('batas laju dan aksi lain', async () => {
    const tok = await unsubscribeToken('budi@contoh.co.id', SECRET);
    expect((await handleEmailUnsubscribeAction('email_unsubscribe', makeCtx(tok, { rateOk: false }).ctx, env))?.status).toBe(429);
    expect((await handleEmailUnsubscribeAction('email_unsubscribe', makeCtx(tok, { dbError: true }).ctx, env))?.status).toBe(503);
    expect(await handleEmailUnsubscribeAction('lain', makeCtx(tok).ctx, env)).toBeNull();
  });

  it('terdaftar sebagai aksi publik di gateway', () => {
    const gw = read('supabase/functions/data-gateway/index.ts');
    expect(gw.match(/const PUBLIC_ACTIONS = new Set\(\[([^\]]+)\]\)/)![1]).toContain("'email_unsubscribe'");
    expect(gw).toContain('handleEmailUnsubscribeAction(action, ctx)');
  });
});

describe('email kampanye', () => {
  it('memuat tautan berhenti berlangganan di HTML dan teks', () => {
    const def = EMAIL_CATALOG_BY_KEY.campaign;
    const url = 'https://myinsurepath.com/berhenti-langganan?token=abc.def';
    const r = renderCatalogEmail(def, undefined, { nama: 'Rina', cta_url: '', unsub_url: url });
    expect(r.html).toContain('Berhenti berlangganan');
    expect(r.html).toContain(url);
    expect(r.text).toContain(url);
  });

  it('kampanye membaca daftar berhenti dan menahan kiriman bila tidak terbaca', () => {
    const src = read('supabase/functions/data-gateway/actions/emailCrm.ts');
    expect(src).toContain("from('sp_email_unsubscribes')");
    expect(src).toContain('if (!aud.unsubscribeReady)');
    expect(src).toContain("'List-Unsubscribe'");
    const mig = read('supabase/migrations/20261219_email_unsubscribes.sql');
    expect(mig).toContain('ENABLE ROW LEVEL SECURITY');
    expect(mig).toContain('REVOKE ALL ON public.sp_email_unsubscribes FROM anon, authenticated');
  });
});

describe('persetujuan cookie', () => {
  beforeEach(() => {
    localStorage.clear();
    (window as any).gtag = vi.fn();
    (window as any).spLoadGtag = vi.fn();
  });

  it('belum memilih → null; Izinkan memuat GA; Tolak menghapus cookie _ga', () => {
    expect(getCookieConsent()).toBeNull();
    setCookieConsent('granted');
    expect(localStorage.getItem(COOKIE_CONSENT_KEY)).toBe('granted');
    expect((window as any).gtag).toHaveBeenCalledWith('consent', 'update', expect.objectContaining({ analytics_storage: 'granted' }));
    expect((window as any).spLoadGtag).toHaveBeenCalled();

    document.cookie = '_ga=GA1.1.123; path=/';
    setCookieConsent('denied');
    expect(getCookieConsent()).toBe('denied');
    expect(document.cookie).not.toContain('_ga=');
  });

  it('clearAnalyticsCookies hanya menyentuh cookie analitik', () => {
    document.cookie = 'keep=1; path=/';
    document.cookie = '_ga_ABC=1; path=/';
    clearAnalyticsCookies(document);
    expect(document.cookie).toContain('keep=1');
    expect(document.cookie).not.toContain('_ga_ABC');
  });

  it('kelima shell HTML: default ditolak dan skrip GA tidak dimuat sebelum izin', () => {
    for (const f of ['index.html', 'customer.html', 'agent.html', 'admin.html', 'operator.html']) {
      const html = read(f);
      expect(html).toContain("analytics_storage: spConsent === 'granted' ? 'granted' : 'denied'");
      expect(html).not.toMatch(/<script async src="https:\/\/www\.googletagmanager\.com/);
      expect(html).toContain('window.spLoadGtag');
    }
  });
});

describe('dokumen hukum dan halaman', () => {
  it('halaman refund ada, dan dokumen tidak memakai klaim lama', () => {
    expect(STATIC_CONTENT.refund).toBeTruthy();
    const all = JSON.stringify(STATIC_CONTENT);
    for (const bad of ['surepath.id', '12.000+', 'BMAI', 'PBKDF2', 'bug bounty', 'AES-256', 'insurtech berlisensi']) {
      expect(all).not.toContain(bad);
    }
    expect(JSON.stringify(STATIC_CONTENT.privacy)).toContain('UU PDP');
    expect(JSON.stringify(STATIC_CONTENT.privacy)).toContain('3 x 24 jam');
    expect(JSON.stringify(STATIC_CONTENT.terms)).toContain('LAPS SJK');
  });

  it('halaman legal dan berhenti berlangganan terbuka di app toko', () => {
    for (const p of ['/refund', '/cookie', '/berhenti-langganan']) {
      expect(nativeRouteDecision(p, null, '/choose-app')).toEqual({ kind: 'pass' });
    }
  });

  it('/refund masuk sitemap, /berhenti-langganan tidak diindeks', () => {
    expect(read('public/sitemap.xml')).toContain('https://myinsurepath.com/refund');
    expect(read('src/seo/seo.ts')).toContain("'/berhenti-langganan'");
  });

  it('halaman demo tidak ikut terbit', () => {
    expect(existsSync(resolve(__dirname, '../..', 'public/hero-concept.html'))).toBe(false);
  });
});

describe('pendaftaran', () => {
  it('membawa versi S&K, versi privasi, dan konfirmasi usia', () => {
    expect(signupConsentFields()).toEqual({ terms_version: expect.any(String), privacy_version: PRIVACY_VERSION, age_confirmed: 'yes' });
    expect(MIN_ACCOUNT_AGE).toBe(17);
    expect(read('components/AuthGate.tsx')).toContain('...signupConsentFields()');
    expect(read('components/agent/AgentOnboarding.tsx')).toContain('...signupConsentFields()');
  });
});
