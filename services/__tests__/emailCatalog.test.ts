// @vitest-environment node
/**
 * emailCatalog.test.ts — katalog template Email CRM (v2.11.0).
 * Mengunci: setiap template dapat dirender, teks admin tidak bisa menyuntik
 * HTML, variabel di-escape, subjek bebas CR/LF, tombol hanya https, dan
 * template keamanan tidak bisa dimatikan lewat sanitizer.
 */
import { describe, expect, it } from 'vitest';
import {
  EMAIL_CATALOG, EMAIL_CATALOG_BY_KEY, mergeText, renderCatalogEmail, sampleVars, sanitizeOverride, TEXT_LIMITS,
} from '../../supabase/functions/_shared/emailCatalog';

const get = (k: string) => EMAIL_CATALOG_BY_KEY[k];

describe('katalog', () => {
  it('kunci unik dan lengkap untuk alur utama', () => {
    const keys = EMAIL_CATALOG.map((t) => t.key);
    expect(new Set(keys).size).toBe(keys.length);
    for (const k of ['welcome-customer', 'welcome-agent', 'pin-reset', 'insurer-login-code', 'insurer-review',
      'insurer-reminder', 'payment-received', 'policy-approved', 'policy-issued', 'order-rejected',
      'agent-order-update', 'agent-payment-received', 'agent-verified', 'withdrawal-approved', 'renewal-reminder', 'campaign']) {
      expect(keys).toContain(k);
    }
  });

  it('kode keamanan terkunci', () => {
    expect(get('pin-reset').locked).toBe(true);
    expect(get('insurer-login-code').locked).toBe(true);
    expect(get('welcome-customer').locked).toBe(false);
  });

  it.each(EMAIL_CATALOG.map((t) => [t.key]))('%s dapat dirender dengan data contoh', (key) => {
    const def = get(key);
    const r = renderCatalogEmail(def, undefined, sampleVars(def));
    expect(r.subject.length).toBeGreaterThan(5);
    expect(r.html).toContain('PT Ruang Proteksi Indonesia');
    expect(r.html).not.toMatch(/\{\{|\}\}/);      // tidak ada variabel tersisa
    expect(r.html).not.toMatch(/gradient|<script/i);
    // Gambar hanya dari domain SurePath sendiri: satu ilustrasi, dan paling banyak satu Pathy.
    const imgs = r.html.match(/<img\b[^>]*>/gi) ?? [];
    expect(imgs[0]).toContain(`/email/kartu-${r.design}-`);
    expect(imgs.length).toBeLessThanOrEqual(2);
    for (const tag of imgs) {
      expect(tag).toMatch(/src="https:\/\/surepath-two\.vercel\.app\/email\/(?:kartu-[a-z]+-\d+\.jpg|pathy-(?:sapa|senang)\.png)"/);
    }
    expect(r.text).not.toMatch(/\{\{|\}\}/);
    expect(r.text).toContain('Tim SurePath');
  });

  it('subjek memakai "Anda", bukan "kamu"', () => {
    for (const t of EMAIL_CATALOG) {
      const all = JSON.stringify(t.defaults).toLowerCase();
      expect(all).not.toMatch(/\bkamu\b/);
    }
  });
});

describe('keamanan render', () => {
  it('teks admin di-escape, hanya **tebal** yang jadi <strong>', () => {
    const def = get('campaign');
    const r = renderCatalogEmail(def, { intro: '<img src=x onerror=alert(1)> **penting**' }, { nama: 'A', cta_url: '' });
    expect(r.html).not.toContain('<img src=x');
    expect(r.html).toContain('&lt;img src=x onerror=alert(1)&gt;');
    expect(r.html).toContain('<strong>penting</strong>');
  });

  it('nilai variabel di-escape', () => {
    const def = get('welcome-customer');
    const r = renderCatalogEmail(def, undefined, { nama: '<script>x</script>', app_url: 'https://myinsurepath.com' });
    expect(r.html).not.toContain('<script>x');
    expect(r.html).toContain('&lt;script&gt;');
  });

  it('subjek tidak memuat CR/LF (header injection)', () => {
    const def = get('welcome-customer');
    const r = renderCatalogEmail(def, { subject: 'Halo\r\nBcc: x@y.z {{nama}}' }, { nama: 'A\nB', app_url: '' });
    expect(r.subject).not.toMatch(/[\r\n]/);
  });

  it('tombol hanya dirender untuk URL https', () => {
    const def = get('welcome-customer');
    const bad = renderCatalogEmail(def, undefined, { nama: 'A', app_url: 'javascript:alert(1)' });
    expect(bad.html).not.toContain('javascript:');
    expect(bad.html).not.toContain('Buka SurePath');
    const http = renderCatalogEmail(def, undefined, { nama: 'A', app_url: 'http://myinsurepath.com' });
    expect(http.html).not.toContain('Buka SurePath');
    const good = renderCatalogEmail(def, undefined, { nama: 'A', app_url: 'https://myinsurepath.com' });
    expect(good.html).toContain('Buka SurePath');
  });

  it('kode OTP tampil besar dan email keamanan tanpa salam penutup', () => {
    const def = get('pin-reset');
    const r = renderCatalogEmail(def, undefined, { nama: 'Rina', kode: '482915', menit: '10' });
    expect(r.html).toContain('482915');
    expect(r.html).not.toContain('Salam hangat');
    expect(get('welcome-customer') && renderCatalogEmail(get('welcome-customer'), undefined, sampleVars(get('welcome-customer'))).html).toContain('Salam hangat');
  });
});

describe('kode cadangan (v2.22.0)', () => {
  it('kode tampil sesudah tombol, di HTML dan teks', () => {
    const def = get('signup-verify');
    const r = renderCatalogEmail(def, undefined, { nama: 'Rina', email: 'r@contoh.co.id', verify_url: 'https://auth.example/v', kode: '482915' });
    expect(r.html).toContain('482915');
    expect(r.html.indexOf('482915')).toBeGreaterThan(r.html.indexOf('Aktifkan akun</'));
    expect(r.text).toContain('Kode: 482915');
  });

  it('tanpa kode, kode bukan angka, atau tanpa tombol: blok kode tidak tampil', () => {
    const def = get('password-reset');
    const none = renderCatalogEmail(def, undefined, { nama: 'A', reset_url: 'https://auth.example/r' });
    expect(none.text).not.toContain('Kode:');
    const bad = renderCatalogEmail(def, undefined, { nama: 'A', reset_url: 'https://auth.example/r', kode: '<script>' });
    expect(bad.html).not.toContain('&lt;script&gt;');
    expect(bad.text).not.toContain('Kode:');
    const noCta = renderCatalogEmail(def, undefined, { nama: 'A', reset_url: 'javascript:x', kode: '482915' });
    expect(noCta.html).not.toContain('482915');
    // Kode 8 angka (setelan produksi) tampil; di atas 10 angka tidak.
    const eight = renderCatalogEmail(def, undefined, { nama: 'A', reset_url: 'https://auth.example/r', kode: '12345678' });
    expect(eight.text).toContain('Kode: 12345678');
    const long = renderCatalogEmail(def, undefined, { nama: 'A', reset_url: 'https://auth.example/r', kode: '12345678901' });
    expect(long.html).not.toContain('12345678901');
    expect(long.text).not.toContain('Kode:');
  });

  it('dipasang di email verifikasi, tautan masuk dan atur ulang kata sandi', () => {
    for (const k of ['signup-verify', 'login-magic-link', 'password-reset']) expect(get(k).codeVar).toBe('kode');
  });
});

describe('override', () => {
  it('sanitizeOverride membuang kunci asing, memotong, dan menjaga tipe', () => {
    const o = sanitizeOverride({
      subject: 'x'.repeat(999), evil: '<b>', body: ['a', '', 'b'], enabled: 'ya', heading: 'Hai\u0000',
    });
    expect(o.subject!.length).toBe(TEXT_LIMITS.subject);
    expect((o as Record<string, unknown>).evil).toBeUndefined();
    expect(o.body).toEqual(['a', 'b']);
    expect(o.enabled).toBeUndefined();
    expect(o.heading).toBe('Hai');
  });

  it('mergeText: kosong pada kolom wajib jatuh ke bawaan, kolom opsional bisa dikosongkan', () => {
    const def = get('welcome-customer');
    const m = mergeText(def, { subject: '', callout: '' });
    expect(m.subject).toBe(def.defaults.subject);
    expect(m.callout).toBe('');
  });
});
