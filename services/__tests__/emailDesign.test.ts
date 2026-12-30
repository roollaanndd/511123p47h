// @vitest-environment node
/**
 * emailDesign.test.ts — satu tata letak untuk semua email transaksional.
 *
 * Sebelum ini setiap email menulis HTML sendiri: header oranye, ungu, hijau,
 * dan satu tanpa header. Gradient juga masih dipakai, padahal arahan desain
 * 19 Nov melarangnya. Tes ini mengunci bahwa kelima jalur memakai layout
 * bersama, dan welcome email tetap idempoten.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { buttonBlock, dataTableBlock, renderEmail, tokenBlock } from '../../supabase/functions/_shared/emailLayout';

const ROOT = process.cwd();
const FN = join(ROOT, 'supabase/functions');

const readFn = (rel: string) => readFileSync(join(FN, rel), 'utf8');

// Pengirim yang langsung memakai layout bersama.
const EMAIL_FILES = ['daily-report/index.ts', 'send-insurer-email/index.ts'];

// v2.11.0: pengirim lain mengambil isi dari katalog Email CRM (yang sendiri
// memakai layout bersama), bukan HTML tulisan tangan.
const CATALOG_SENDERS = [
  'data-gateway/actions/agentPin.ts',
  'data-gateway/actions/insurerLogin.ts',
  // Semua kabar order: pengajuan baru, review asuransi, keputusan, polis terbit.
  '_shared/emailNotify.ts',
  'data-gateway/actions/signupEmail.ts',
  'data-gateway/actions/welcome.ts',
  'insurer-reminder-cron/index.ts',
];

describe('layout email bersama', () => {
  const layout = readFn('_shared/emailLayout.ts');

  it('memakai merek dan lebar yang sama dengan template Auth', () => {
    expect(layout).toContain('#187038');
    expect(layout).toContain('max-width:600px');
    expect(layout).toContain('PT Ruang Proteksi Indonesia');
  });

  it('hasil render bersih dari gradient dan script, gambarnya hanya dari domain SurePath', () => {
    const html = renderEmail({
      title: 'Uji', preheader: 'Uji', eyebrow: 'Uji', heading: 'Uji', intro: 'Uji',
      blocks: [buttonBlock('https://myinsurepath.com', 'Buka'), tokenBlock('123456'), dataTableBlock([{ label: 'Total', value: 'Rp1', emphasis: true }])],
      note: 'Catatan',
    });
    expect(html).not.toMatch(/gradient/i);
    expect(html).not.toMatch(/<script\b/i);
    for (const [, src] of html.matchAll(/<img\b[^>]*\ssrc="([^"]*)"/g)) expect(src).toMatch(/^https:\/\/surepath-two\.vercel\.app\/email\//);
    expect(html).toContain('max-width:600px');
    expect(html).toContain('PT Ruang Proteksi Indonesia');
  });

  it.each(EMAIL_FILES)('%s memakai layout bersama, bukan HTML sendiri', (rel) => {
    const src = readFn(rel);
    expect(src).toContain('emailLayout.ts');
    expect(src).toContain('renderEmail(');
    // Tidak ada lagi dokumen HTML utuh yang ditulis tangan di modul email.
    expect(src).not.toMatch(/<!DOCTYPE html>/i);
  });
});

describe('pengirim memakai katalog Email CRM', () => {
  it.each(CATALOG_SENDERS)('%s mengirim lewat sendCatalogEmail', (rel) => {
    const src = readFn(rel);
    expect(src).toContain('sendCatalogEmail(');
    expect(src).not.toMatch(/<!DOCTYPE html>/i);
    expect(src).not.toContain('renderEmail(');
  });

  it('katalog merender lewat layout bersama', () => {
    const src = readFn('_shared/emailCatalog.ts');
    expect(src).toContain('emailLayout.ts');
    expect(src).toContain('renderEmail(');
  });
});

describe('welcome email', () => {
  const src = readFn('data-gateway/actions/welcome.ts');
  const index = readFn('data-gateway/index.ts');
  const authGate = readFileSync(join(ROOT, 'components/AuthGate.tsx'), 'utf8');

  it('terdaftar di dispatcher gateway', () => {
    expect(index).toContain("import { handleWelcomeAction } from './actions/welcome.ts';");
    expect(index).toContain('await handleWelcomeAction(action, ctx) ??');
  });

  it('butuh profil dan email, dan menghormati rate limit', () => {
    expect(src).toContain("if (!caller.spUser) return json({ error: 'No profile' }, 403);");
    expect(src).toContain("if (!caller.email) return json({ error: 'Akun tidak punya email' }, 400);");
    expect(src).toContain('checkRateLimit(`welcome:${caller.ownerId}`, 3)');
  });

  it('idempoten lewat jejak aktivitas, bukan tabel baru', () => {
    expect(src).toContain(".from('sp_activity_log')");
    expect(src).toContain(".eq('action', ACTION_KEY)");
    expect(src).toContain(".eq('status', 'OK')");
    expect(src).toContain("skipped: 'already_sent'");
    // Idempotency-Key Resend menutup balapan dua permintaan bersamaan.
    expect(src).toContain('idempotencyKey: `welcome:${caller.ownerId}`');
  });

  it('kegagalan email tercatat ERROR supaya dicoba lagi, bukan OK', () => {
    // 503 saat email belum dikonfigurasi, 502 saat Resend menolak.
    expect(src).toContain('}, 503)');
    expect(src).toContain('}, 502)');
  });

  it('hanya untuk peran yang memakai aplikasi', () => {
    expect(src).toContain("role !== 'CUSTOMER' && role !== 'AGENT'");
    expect(src).toContain("skipped: 'role'");
  });

  it('dipicu klien sekali, tanpa menahan login', () => {
    expect(authGate).toContain("void callGateway('send_welcome_email').catch(() => {});");
    expect(authGate).toMatch(/import \{ callGateway(, callPublicGateway)? \} from '\.\.\/services\/db';/);
  });
});

describe('reset kata sandi lewat Resend (v2.18.3)', () => {
  // SMTP Supabase Auth tidak mengirimkan surat reset dengan andal (audit
  // 11 Des 2026). Semua halaman login wajib lewat gateway request_password_reset.
  it('tidak ada halaman login yang memanggil resetPasswordForEmail', () => {
    for (const f of ['components/AuthGate.tsx', 'components/b2b/B2BLogin.tsx', 'components/admin/AdminLogin.tsx']) {
      const src = readFileSync(join(process.cwd(), f), 'utf8');
      expect(src, f).not.toMatch(/resetPasswordForEmail\(/);
    }
    const admin = readFileSync(join(process.cwd(), 'components/admin/AdminLogin.tsx'), 'utf8');
    expect(admin).toContain("callPublicGateway('request_password_reset'");
    expect(admin).toContain('must_change_password');
  });
});

describe('email daftar dan undangan lewat Resend (v2.18.6)', () => {
  // Surat konfirmasi dan undangan bawaan Supabase memakai SMTP bawaan (tanpa
  // SMTP kustom) dan tidak sampai. Semua jalur kini lewat gateway + Resend.
  it('halaman daftar tidak memanggil signUp / resend Supabase', () => {
    for (const f of ['components/AuthGate.tsx', 'components/agent/AgentOnboarding.tsx']) {
      const src = readFileSync(join(process.cwd(), f), 'utf8');
      expect(src, f).not.toMatch(/auth\s*\.signUp\(/);
      expect(src, f).not.toMatch(/auth\s*\.resend\(/);
      expect(src, f).toContain("callPublicGateway('register_with_email'");
      expect(src, f).toContain("callPublicGateway('resend_signup_verification'");
    }
  });

  it('tidak ada aksi gateway yang memakai inviteUserByEmail', () => {
    for (const f of ['data-gateway/actions/admin.ts', 'data-gateway/actions/mitraAccounts.ts']) {
      expect(readFn(f), f).not.toMatch(/inviteUserByEmail\(/);
      expect(readFn(f), f).toContain('sendAccountInvite(');
    }
  });

  it('aksi daftar publik terdaftar di gateway', () => {
    const index = readFn('data-gateway/index.ts');
    expect(index).toContain("'register_with_email'");
    expect(index).toContain("'resend_signup_verification'");
    expect(index).toContain('await handleSignupEmailAction(action, ctx) ??');
  });
});
