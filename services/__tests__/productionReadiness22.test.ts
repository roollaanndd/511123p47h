/**
 * services/__tests__/productionReadiness22.test.ts
 *
 * Automated regression suite covering the 22-point SurePath production
 * readiness & security baseline (see .claude/skills/surepath-production-readiness-22/SKILL.md).
 *
 * Combines runtime unit tests (uploadGuard, pagination, fetchWithTimeout/redactSecretUrl,
 * background runner) with static architecture/config contract assertions across
 * frontend, Express server, Vercel config, Supabase Edge Functions, and SQL migrations.
 */

import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { UPLOAD_RULES, validateUpload } from '../uploadGuard';
import { redactSecretUrl } from '../../supabase/functions/_shared/fetchWithTimeout';
import { clampLimit, clampRange } from '../../supabase/functions/_shared/pagination';
import { runInBackground } from '../../supabase/functions/_shared/background';

const ROOT = resolve(__dirname, '../..');
const read = (rel: string) => readFileSync(resolve(ROOT, rel), 'utf8');

function makeFile(name: string, size: number, type: string): File {
  const f = new File([new Uint8Array(Math.min(size, 64))], name, { type });
  Object.defineProperty(f, 'size', { value: size });
  return f;
}

describe('SurePath 22-Point Production Readiness & Security Checks', () => {
  // #1 Keep API keys on the server, not in the browser
  it('#1: dist cleanliness scanner blocks server-side payment, AI, WA, and insurer secrets', () => {
    const scanner = read('scripts/check-dist-clean.mjs');
    for (const marker of ['DOKU_SECRET_KEY', 'DOKU_WEBHOOK_TOKEN', 'FONNTE_TOKEN', 'gsk_', 'sk-ant-', 'wacrm_live_', 'sp_ins_live_']) {
      expect(scanner).toContain(marker);
    }
    const pkg = read('package.json');
    expect(pkg).toContain('check-dist-clean.mjs');
  });

  // #2 Let a signed-in user see only their own data
  it('#2: hardening migration locks down public.backups and users.ts strips pin_hash/pin_salt', () => {
    const migration = read('supabase/migrations/20261207100000_production_readiness_22_hardening.sql');
    expect(migration).toMatch(/DROP POLICY IF EXISTS "backups_auth_select" ON public\.backups/i);
    expect(migration).toMatch(/DROP POLICY IF EXISTS "backups_auth_insert" ON public\.backups/i);
    expect(migration).toMatch(/REVOKE ALL PRIVILEGES ON TABLE public\.backups FROM PUBLIC, anon, authenticated/i);
    expect(migration).toMatch(/DROP POLICY IF EXISTS "sp_quotes_anon_insert" ON public\.sp_quotes/i);

    const usersAction = read('supabase/functions/data-gateway/actions/users.ts');
    expect(usersAction).toContain('delete safeProfile.pin_hash');
    expect(usersAction).toContain('delete safeProfile.pin_salt');
    expect(usersAction).toContain('stripPinSecrets');
    expect(usersAction).toContain('const { pin_hash, pin_salt: _pinSalt, ...safe } = data');
  });

  // #3 Never trust the price the browser sends
  it('#3: create_policy_order derives total, discount, commission, and coins server-side; doku-webhook caps commission at 30%', () => {
    const ordersAction = read('supabase/functions/data-gateway/actions/orders.ts');
    const serverTotalIdx = ordersAction.indexOf('const serverTotal =');
    const commissionIdx = ordersAction.indexOf('const computedCommission =');
    const coinIdx = ordersAction.indexOf('const computedCoinReward =');
    expect(serverTotalIdx).toBeGreaterThan(-1);
    expect(commissionIdx).toBeGreaterThan(serverTotalIdx);
    expect(coinIdx).toBeGreaterThan(serverTotalIdx);
    // Commission must be capped at 30% of serverTotal, never derived from untrusted client total_premium
    expect(ordersAction).toMatch(/Math\.round\(serverTotal \* 0\.30\)/);
    expect(ordersAction).not.toMatch(/Number\(p\.total_premium\s*\?\?\s*0\)\s*\*\s*commissionRate/);

    const webhook = read('supabase/functions/doku-webhook/index.ts');
    expect(webhook).toContain('safeCommissionAmount');
    expect(webhook).toMatch(/Math\.round\(actualPaid \* 0\.30\)/);
  });

  // #4 Turn off debug mode before going live
  it('#4: Vite disables production sourcemaps and server.ts disables /api/ai-gateway in production', () => {
    const viteCfg = read('vite.config.ts');
    expect(viteCfg).toContain('sourcemap: false');

    const serverTs = read('server.ts');
    expect(serverTs).toContain("const isProduction = process.env.NODE_ENV === 'production'");
    const gatewayBlock = serverTs.slice(serverTs.indexOf('app.post("/api/ai-gateway"'), serverTs.indexOf('app.post("/api/ai-gateway"') + 250);
    expect(gatewayBlock).toContain('if (isProduction)');
    expect(gatewayBlock).toContain('404');
  });

  // #5 Validate every form on the server
  it('#5: server actions validate profile fields, HTTPS URLs, and SSRF endpoints', () => {
    const usersAction = read('supabase/functions/data-gateway/actions/users.ts');
    expect(usersAction).toMatch(/update_my_profile/);
    expect(usersAction).toMatch(/https:\/\//);

    const submitInsurer = read('supabase/functions/submit-policy-insurer/index.ts');
    expect(submitInsurer).toContain('isAllowedEndpoint');
    expect(submitInsurer).toMatch(/\.local|\.internal/);
  });

  // #6 Hide .env and secret files from the web
  it('#6: .gitignore blocks .env.* and vercel.json + server.ts block dotfile exposure', () => {
    const gitignore = read('.gitignore');
    expect(gitignore).toContain('.env.*');
    expect(gitignore).toContain('!.env.example');

    const vercel = read('vercel.json');
    expect(vercel).toContain('well-known/');
    expect(vercel).toMatch(/\\\\\.\(\?!well-known\/\)/);

    const serverTs = read('server.ts');
    expect(serverTs).toContain("dotfiles: 'deny'");
  });

  // #7 Hash passwords; don't store them in plain text
  it('#7: PINs use PBKDF2-SHA256 hashing and insurer API keys are SHA-256 hashed', () => {
    const pinHelper = read('supabase/functions/_shared/pin.ts');
    expect(pinHelper).toMatch(/PBKDF2|SHA-256/i);

    const insurerApi = read('supabase/functions/insurer-partner-api/index.ts');
    expect(insurerApi).toMatch(/SHA-256/);
  });

  // #8 Serve the whole app over HTTPS
  it('#8: HSTS is configured in vercel.json and public/_headers, and server.ts redirects HTTP to HTTPS in production', () => {
    const vercel = read('vercel.json');
    expect(vercel).toContain('Strict-Transport-Security');
    expect(vercel).toContain('includeSubDomains');

    const headers = read('public/_headers');
    expect(headers).toContain('Strict-Transport-Security');

    const serverTs = read('server.ts');
    expect(serverTs).toContain('x-forwarded-proto');
    expect(serverTs).toContain('res.redirect(301');
  });

  // #9 Rate limit sign-in and password reset
  it('#9: OTP sending/verification and PIN auth enforce rate limiting', () => {
    const sendOtp = read('supabase/functions/send-otp/index.ts');
    expect(sendOtp).toContain('OTP_PHONE_RATE_LIMIT');
    expect(sendOtp).toContain('OTP_IP_RATE_LIMIT');

    const verifyOtp = read('supabase/functions/verify-otp/index.ts');
    expect(verifyOtp).toMatch(/attempts|429|rate/i);

    const pinAction = read('supabase/functions/data-gateway/actions/agentPin.ts');
    expect(pinAction).toMatch(/lock|attempt|429/i);
  });

  // #10 Lock CORS to your own site
  it('#10: Express server and Edge Functions restrict CORS to explicit SurePath origins (no wildcard)', () => {
    const serverTs = read('server.ts');
    expect(serverTs).not.toMatch(/app\.use\(\s*cors\(\s*\)\s*\)/);
    expect(serverTs).toContain('https://myinsurepath.com');

    const corsTs = read('supabase/functions/_shared/cors.ts');
    expect(corsTs).toContain('https://myinsurepath.com');
    expect(corsTs).not.toMatch(/['"]Access-Control-Allow-Origin['"]\s*:\s*['"]\*['"]/);
  });

  // #11 Set timeouts on external API calls
  it('#11: external API callers use fetchWithTimeout / AbortSignal.timeout', () => {
    for (const rel of [
      'supabase/functions/_shared/aiProvider.ts',
      'supabase/functions/_shared/waNotify.ts',
      'supabase/functions/ocr-scan/index.ts',
      'supabase/functions/submit-policy-insurer/index.ts',
      'supabase/functions/daily-report/index.ts',
      'supabase/functions/create-doku-invoice/index.ts',
      'supabase/functions/create-b2b-bulk-invoice/index.ts',
      'supabase/functions/doku-disburse/index.ts',
      'supabase/functions/send-whatsapp/index.ts',
      'supabase/functions/send-otp/index.ts',
    ]) {
      const src = read(rel);
      expect(src, `${rel} must bound external fetch calls with timeout`).toMatch(/fetchWithTimeout|AbortSignal\.timeout/);
    }
  });

  // #12 Never log tokens or passwords
  it('#12: redactSecretUrl strips Telegram tokens, query keys, and Bearer tokens; ocr-scan uses header key; insurers.ts does not persist magicLink in notifications', () => {
    expect(redactSecretUrl('https://api.telegram.org/bot12345678:AAH_secretToken99/sendMessage'))
      .toBe('https://api.telegram.org/bot[REDACTED]/sendMessage');
    expect(redactSecretUrl('https://vision.googleapis.com/v1/images:annotate?key=AIzaSySecret123&alt=json'))
      .toBe('https://vision.googleapis.com/v1/images:annotate?key=[REDACTED]&alt=json');
    expect(redactSecretUrl('Authorization: Bearer eyJhbGciOi.payload.sig'))
      .toBe('Authorization: Bearer [REDACTED]');

    const ocr = read('supabase/functions/ocr-scan/index.ts');
    expect(ocr).toContain('X-Goog-Api-Key');
    expect(ocr).not.toMatch(/images:annotate\?key=\$\{/);

    const insurers = read('supabase/functions/data-gateway/actions/insurers.ts');
    const notifStart = insurers.indexOf("db.from('sp_admin_notifications').insert({");
    const notifBlock = insurers.slice(notifStart, notifStart + 500);
    expect(notifStart).toBeGreaterThan(-1);
    expect(notifBlock).not.toContain('magicLink');
    expect(notifBlock).not.toContain('newToken');
  });

  // #13 Show a skeleton screen while content loads
  it('#13: core portals include skeleton loading states', () => {
    const adminDash = read('components/admin/AdminDashboard.tsx');
    expect(adminDash).toMatch(/animate-pulse|Skeleton/i);
    const b2bPortal = read('components/b2b/B2BDashboard.tsx');
    expect(b2bPortal).toMatch(/animate-pulse|Skeleton/i);
  });

  // #14 Serve images in a modern format, not huge PNGs
  it('#14: dead 366KB public/logo.jpg is removed and vercel.json caches modern .webp/.avif assets', () => {
    expect(existsSync(resolve(ROOT, 'public/logo.jpg'))).toBe(false);
    const vercel = read('vercel.json');
    expect(vercel).toMatch(/webp/);
    expect(vercel).toMatch(/avif/);
  });

  // #15 Paginate long lists
  it('#15: clampLimit & clampRange enforce safe upper bounds and gateway list actions bound limits', () => {
    expect(clampLimit(undefined, 50, 200)).toBe(50);
    expect(clampLimit(-10, 50, 200)).toBe(50);
    expect(clampLimit('not-a-number', 50, 200)).toBe(50);
    expect(clampLimit(999999, 50, 200)).toBe(200);
    expect(clampLimit(25, 50, 200)).toBe(25);

    expect(clampRange({ limit: 5000, offset: 40 }, 50, 200)).toEqual({
      limit: 200,
      offset: 40,
      from: 40,
      to: 239,
    });
    expect(clampRange({ limit: 10, offset: -5 }, 50, 200)).toEqual({
      limit: 10,
      offset: 0,
      from: 0,
      to: 9,
    });

    expect(read('supabase/functions/data-gateway/actions/orders.ts')).toContain('clampLimit');
    expect(read('supabase/functions/data-gateway/actions/insurers.ts')).toMatch(/Math\.min\(Math\.max\(1,\s*Math\.floor\(Number\(params\.limit\)\s*\|\|\s*200\)\),\s*500\)/);
    expect(read('supabase/functions/data-gateway/actions/users.ts')).toMatch(/Math\.min\(Math\.max\(1,\s*Math\.floor\(Number\(params\.limit\)\s*\|\|\s*200\)\),\s*500\)/);
  });

  // #16 Move slow work off the request
  it('#16: runInBackground registers tasks with EdgeRuntime.waitUntil and waNotify uses it', () => {
    let captured: Promise<unknown> | null = null;
    const prev = (globalThis as Record<string, unknown>).EdgeRuntime;
    (globalThis as Record<string, unknown>).EdgeRuntime = {
      waitUntil: (p: Promise<unknown>) => { captured = p; },
    };
    try {
      runInBackground(Promise.resolve('ok'), 'test-task');
      expect(captured).not.toBeNull();
    } finally {
      if (prev === undefined) delete (globalThis as Record<string, unknown>).EdgeRuntime;
      else (globalThis as Record<string, unknown>).EdgeRuntime = prev;
    }

    const waNotify = read('supabase/functions/_shared/waNotify.ts');
    expect(waNotify).toContain('runInBackground');
  });

  // #17 Lazy load images below the fold
  it('#17: marketing website applies loading="lazy" on below-the-fold imagery', () => {
    const partners = read('src/pages/site/InsurerPartners.tsx');
    expect(partners).toContain('loading="lazy"');
    const siteKit = read('src/pages/site/siteKit.tsx');
    expect(siteKit).toContain('loading="lazy"');
  });

  // #18 Strip test accounts and debug flags
  it('#18: FinancingPage does not expose hardcoded personal Gmail demo addresses', () => {
    const financing = read('src/pages/FinancingPage.tsx');
    expect(financing).not.toContain('angkouw84+admindemo@gmail.com');
  });

  // #19 Hide stack traces on error pages
  it('#19: PortalErrorBoundary, server.ts, and Edge Functions hide internal stack traces/errors in production', () => {
    const boundary = read('src/routes/PortalErrorBoundary.tsx');
    expect(boundary).toContain('import.meta.env.DEV');
    expect(boundary).toContain('Terjadi kesalahan sistem');

    const serverTs = read('server.ts');
    expect(serverTs).toContain("app.use((err: unknown, _req: any, res: any, _next: any) =>");
    expect(serverTs).toContain("res.status(500).json({ error: 'Internal server error' })");

    for (const rel of [
      'supabase/functions/ocr-scan/index.ts',
      'supabase/functions/quotations-gateway/index.ts',
      'supabase/functions/submit-policy-insurer/index.ts',
      'supabase/functions/daily-report/index.ts',
    ]) {
      const src = read(rel);
      expect(src, `${rel} must not echo String(err) in HTTP 500 JSON`).not.toMatch(/error:\s*String\(err\)/);
      expect(src, `${rel} must not echo String(e) in HTTP 500 JSON`).not.toMatch(/error:\s*String\(e\)/);
    }
  });

  // #20 Cap upload size and file type
  it('#20: uploadGuard enforces size/MIME/extension rules (blocking SVG/HTML XSS), storage.ts wires it, and SQL migration enforces bucket caps', () => {
    // Rejects null, empty, oversized, SVG XSS, HTML, and unknown executable
    expect(validateUpload(null, UPLOAD_RULES.avatar).ok).toBe(false);
    expect(validateUpload(makeFile('empty.jpg', 0, 'image/jpeg'), UPLOAD_RULES.avatar).ok).toBe(false);
    expect(validateUpload(makeFile('huge.jpg', 10 * 1024 * 1024, 'image/jpeg'), UPLOAD_RULES.avatar).ok).toBe(false);
    expect(validateUpload(makeFile('xss.svg', 1024, 'image/svg+xml'), UPLOAD_RULES.avatar).ok).toBe(false);
    expect(validateUpload(makeFile('xss.svg', 1024, 'image/svg+xml'), UPLOAD_RULES.siteLogo).ok).toBe(false);
    expect(validateUpload(makeFile('payload.html', 1024, 'text/html'), UPLOAD_RULES.policyDocument).ok).toBe(false);
    expect(validateUpload(makeFile('evil.exe', 1024, ''), UPLOAD_RULES.ktp).ok).toBe(false);

    // Accepts valid raster / PDF & falls back to allowedExtensions when browser sends empty MIME
    expect(validateUpload(makeFile('photo.webp', 500_000, 'image/webp'), UPLOAD_RULES.vehicleImage).ok).toBe(true);
    expect(validateUpload(makeFile('policy.pdf', 1_000_000, 'application/pdf'), UPLOAD_RULES.policyDocument).ok).toBe(true);
    expect(validateUpload(makeFile('scan.jpg', 500_000, ''), UPLOAD_RULES.ktp).ok).toBe(true);

    // storage.ts uses validateUpload
    const storageTs = read('services/storage.ts');
    expect(storageTs).toContain('validateUpload');

    // SQL migration enforces server-side bucket file_size_limit and excludes SVG
    const migration = read('supabase/migrations/20261207100000_production_readiness_22_hardening.sql');
    expect(migration).toContain('file_size_limit');
    expect(migration).toContain('allowed_mime_types');
    expect(migration).not.toContain("'image/svg+xml'");
  });

  // #21 Turn off directory listing
  it('#21: server.ts disables directory listing/redirects on express.static and does not use serve-index', () => {
    const serverTs = read('server.ts');
    expect(serverTs).toContain('redirect: false');
    expect(serverTs).not.toContain('serve-index');
  });

  // #22 Reusable project skill exists on repo
  it('#22: surepath-production-readiness-22 project skill is saved in-repo with all 22 checks', () => {
    const skillPath = '.claude/skills/surepath-production-readiness-22/SKILL.md';
    expect(existsSync(resolve(ROOT, skillPath))).toBe(true);
    const skill = read(skillPath);
    expect(skill).toContain('name: surepath-production-readiness-22');
    expect(skill).toContain('Still Open');
    expect(skill).toContain('starting baseline');
  });
});
