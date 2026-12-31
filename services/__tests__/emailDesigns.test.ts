// @vitest-environment node
/**
 * emailDesigns.test.ts — desain kartu email per jenis (lihat docs/EMAIL_DESIGN.md).
 *
 * Mengunci: setiap email otomatis punya desain, email yang belum didaftarkan
 * tetap mendapat desain dari subjeknya, ilustrasinya ada dan sewarna dengan
 * bingkainya, teksnya terbaca, dan tidak ada salinan desain yang berbeda.
 */
import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  DESIGN_BY_TEMPLATE, designArt, designFromSubject, EMAIL_ART_VERSION, EMAIL_DESIGN_KEYS, EMAIL_DESIGNS, pathyArt, pickDesign,
} from '../../supabase/functions/_shared/emailDesigns';
import {
  EMAIL_CATALOG, EMAIL_CATALOG_BY_KEY, renderCatalogEmail, sampleVars, sanitizeOverride, TEXT_LIMITS,
} from '../../supabase/functions/_shared/emailCatalog';
import { dataTableBlock, plainEmail, renderEmail } from '../../supabase/functions/_shared/emailLayout';
import { authTemplates, letter, resendTemplates } from '../../scripts/build-email-templates';

const ROOT = process.cwd();
const read = (rel: string) => readFileSync(join(ROOT, rel), 'utf8');
const publicFile = (url: string) => join(ROOT, 'public', new URL(url).pathname);
const render = (key: string, override?: Parameters<typeof renderCatalogEmail>[1], vars = {}) => {
  const def = EMAIL_CATALOG_BY_KEY[key];
  return renderCatalogEmail(def, override, { ...sampleVars(def), ...vars });
};

describe('jenis email ke desain', () => {
  it('setiap email di katalog terdaftar, dan tidak ada pendaftaran tanpa email', () => {
    expect(Object.keys(DESIGN_BY_TEMPLATE).sort()).toEqual(EMAIL_CATALOG.map((t) => t.key).sort());
  });

  it.each([
    ['welcome-customer', 'sambutan'], ['welcome-agent', 'sambutan'], ['pin-reset', 'keamanan'], ['insurer-login-code', 'keamanan'],
    ['insurer-new-order', 'pengajuan'], ['policy-issued', 'polis'], ['policy-approved', 'polis'], ['order-rejected', 'perbaikan'],
    ['agent-order-fix', 'perbaikan'], ['payment-received', 'pembayaran'], ['renewal-reminder', 'pengingat'], ['campaign', 'kabar'],
  ])('%s memakai desain %s', (key, design) => expect(render(key).design).toBe(design));

  it.each([
    ['Disetujui oleh asuransi', 'polis'], ['Polis terbit oleh asuransi', 'polis'], ['Ditolak oleh asuransi', 'perbaikan'],
    ['Perlu dilengkapi oleh asuransi', 'perbaikan'], ['Pending, dikirim ulang mitra', 'pengajuan'],
  ])('kabar Admin "%s" memakai desain %s', (status, design) => expect(render('admin-order-update', undefined, { status }).design).toBe(design));

  it('nama nasabah di subjek tidak ikut menentukan desain', () => {
    expect(render('admin-order-update', undefined, { status: 'Disetujui oleh asuransi', nasabah: 'Klaim Ditolak Password' }).design).toBe('polis');
  });
});

describe('desain dari subjek, untuk email yang belum didaftarkan', () => {
  it.each([
    ['Polis Anda sudah terbit', 'polis'], ['Polis Anda akan berakhir pada 30 Des 2026', 'pengingat'], ['Kode verifikasi SurePath', 'keamanan'],
    ['Atur ulang kata sandi', 'keamanan'], ['Klaim Anda sedang diperiksa', 'klaim'], ['Pembayaran klaim Anda', 'klaim'],
    ['Pengajuan perlu dilengkapi', 'perbaikan'], ['Pencairan komisi disetujui', 'pembayaran'], ['Rekap mingguan', 'laporan'],
    ['Selamat datang di SurePath', 'sambutan'], ['Pengajuan baru', 'pengajuan'], ['Jadwal layanan libur Natal', 'kabar'], ['', 'kabar'],
  ])('"%s" menjadi %s', (subject, design) => expect(designFromSubject(subject)).toBe(design));

  it('template yang tidak dikenal mengikuti subjeknya, pilihan yang salah diabaikan', () => {
    expect(pickDesign('email-baru', 'Klaim Anda disetujui')).toBe('klaim');
    expect(pickDesign('constructor', 'Selamat datang')).toBe('sambutan');
    expect(pickDesign('policy-issued', 'x', 'tidak-ada')).toBe('polis');
    expect(pickDesign('policy-issued', 'x', 'kabar')).toBe('kabar');
  });
});

describe('pilihan Admin', () => {
  it('desain bisa diganti dan dikembalikan ke otomatis', () => {
    expect(sanitizeOverride({ design: 'klaim' })).toEqual({ design: 'klaim' });
    expect(sanitizeOverride({ design: '' })).toEqual({ design: '' });
    expect(sanitizeOverride({ design: '"><script>' })).toEqual({});
    expect(render('policy-issued', { design: 'sambutan' }).html).toContain('/email/kartu-sambutan-');
    expect(render('policy-issued', { design: '' }).design).toBe('polis');
  });
  it('mengganti isi tidak mengubah desain email yang jenisnya sudah pasti', () => {
    const r = render('policy-issued', { subject: 'Klaim dan pembayaran', heading: 'Judul baru', intro: 'Isi baru.' });
    expect(r.design).toBe('polis');
    expect(r.html).toContain('Judul baru');
  });
});

describe('gambar', () => {
  it.each(EMAIL_DESIGN_KEYS.map((k) => [k]))('ilustrasi %s ada, ringan, dan sewarna bingkainya', (key) => {
    const size = statSync(publicFile(designArt(key))).size;
    expect(size).toBeGreaterThan(20_000);
    expect(size).toBeLessThan(150_000);
    // Warna bingkai di pembuat gambar harus sama, supaya tepinya menyatu dengan kartu.
    const art = read('scripts/art/email/adegan.py');
    expect(new RegExp(`"${key}":\\s*"(#[0-9A-F]{6})"`).exec(art)?.[1]).toBe(EMAIL_DESIGNS[key].frame);
    expect(art).toMatch(new RegExp(`^VERSI = ${EMAIL_ART_VERSION}$`, 'm'));
  });
  it('gambar Pathy untuk email ada', () => {
    for (const p of ['sapa', 'senang'] as const) expect(statSync(publicFile(pathyArt(p))).size).toBeGreaterThan(1000);
  });
});

describe('terbaca', () => {
  const lum = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const contrast = (a: string, b: string) => {
    const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
    return (x + 0.05) / (y + 0.05);
  };
  it.each(EMAIL_DESIGN_KEYS.map((k) => [k]))('kontras warna %s cukup', (key) => {
    const d = EMAIL_DESIGNS[key];
    expect(contrast('#FFF9EE', d.frame)).toBeGreaterThan(5.5);
    expect(contrast(d.label, d.frame)).toBeGreaterThan(4.5);
    expect(contrast(d.accent, d.tint)).toBeGreaterThan(4.5);
    expect(contrast('#6B6458', d.tint)).toBeGreaterThan(4.5);
    // Bukan warna biru.
    for (const hex of [d.frame, d.accent, d.tint, d.line]) {
      const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
      expect(b, hex).toBeLessThanOrEqual(Math.max(r, g));
    }
  });
  it('judul, rincian, kode dan tombol berupa teks, jadi tetap ada saat gambar diblokir', () => {
    const bare = (html: string) => html.replace(/<img\b[^>]*>/g, '');
    expect(bare(render('policy-issued').html)).toContain('POL/2026/000123');
    expect(bare(render('pin-reset').html)).toContain('482915');
    expect(bare(render('insurer-review').html)).toContain('Tinjau pengajuan');
  });
  it('nilai panjang turun ke bawah labelnya', () => {
    expect(dataTableBlock([{ label: 'Produk', value: 'Asuransi Kendaraan Comprehensive' }])).toContain('colspan="2"');
    expect(dataTableBlock([{ label: 'Plat', value: 'B 1234 XYZ' }])).not.toContain('colspan="2"');
  });
});

describe('aman', () => {
  it('teks terpanjang pun jauh di bawah batas potong Gmail (102 KB)', () => {
    for (const def of EMAIL_CATALOG) {
      const long = (n: number) => '&'.repeat(n);
      const r = renderCatalogEmail(def, {
        subject: long(TEXT_LIMITS.subject), heading: long(TEXT_LIMITS.heading), intro: long(TEXT_LIMITS.intro),
        body: Array.from({ length: 6 }, () => long(TEXT_LIMITS.body)), callout: long(TEXT_LIMITS.callout), note: long(TEXT_LIMITS.note),
      }, sampleVars(def));
      expect(Buffer.byteLength(r.html), def.key).toBeLessThan(100_000);
      expect(Buffer.byteLength(render(def.key).html), def.key).toBeLessThan(12_000);
    }
  });
  it('tidak ada pelacak, skrip, gradient, atau alamat gambar dari isi', () => {
    for (const key of EMAIL_DESIGN_KEYS) {
      const html = renderEmail({ design: key, title: 'x', preheader: 'x', eyebrow: 'x', heading: 'x', intro: 'x' });
      expect(html).not.toMatch(/<script|gradient|background-image|url\(|width="1"/i);
      for (const [, src] of html.matchAll(/\ssrc="([^"]*)"/g)) expect(src).toMatch(/^https:\/\/surepath-two\.vercel\.app\/email\/[a-z0-9-]+\.(png|jpg)$/);
    }
  });
  it('cadangan tanpa desain tetap membawa isi dan meng-escape', () => {
    const html = plainEmail('Kode: 482915\n<script>x</script>');
    expect(html).toContain('482915<br>&lt;script&gt;');
  });
  it('kabar penolakan dan kode memakai kartu yang tenang', () => {
    for (const key of ['order-rejected', 'agent-order-fix', 'pin-reset']) expect(['perbaikan', 'keamanan']).toContain(render(key).design);
  });
});

describe('email di luar katalog', () => {
  it('surat Auth sama dengan sumbernya', () => {
    for (const [file, html] of Object.entries(authTemplates())) {
      expect(read(`supabase/templates/email/${file}`), `${file}: jalankan npx tsx scripts/build-email-templates.ts`).toBe(`${html}\n`);
    }
  });
  it('laporan harian dan kabar ke asuransi memakai desain bersama dan versi teks', () => {
    for (const [file, design] of [['daily-report', 'laporan'], ['send-insurer-email', 'pengajuan']]) {
      const src = read(`supabase/functions/${file}/index.ts`);
      expect(src).toContain(`design: '${design}'`);
      expect(src).toMatch(/^\s+text,$/m);
    }
  });
  it('template Resend mendaftarkan semua variabelnya', () => {
    const all = resendTemplates();
    expect(all.map((t) => t.alias)).toEqual(EMAIL_DESIGN_KEYS.map((k) => `surepath-${k}`));
    for (const t of all) {
      const used = new Set([...(t.html + t.text).matchAll(/\{\{\{([A-Z_]+)\}\}\}/g)].map((m) => m[1]));
      expect([...used].sort()).toEqual(t.variables.map((x) => x.key).sort());
      expect(t.text).not.toContain('{{{RINCIAN}}}');
    }
  });
  it('surat manual: desain dari subjek, isi di-escape, tautan wajib https', () => {
    const base = { subjek: 'Klaim Anda disetujui', label: 'Klaim', judul: 'Kabar <b>baik</b>', pembuka: 'Halo **Rina**' };
    const r = letter({ ...base, rincian: [{ label: 'No. klaim', nilai: '<i>1</i>' }], isi: ['Isi.'], tombol: { teks: 'Buka', tautan: 'https://myinsurepath.com' } });
    expect(r.design).toBe('klaim');
    expect(r.html).toContain('Kabar &lt;b&gt;baik&lt;/b&gt;');
    expect(r.html).toContain('<strong>Rina</strong>');
    expect(r.html).not.toContain('<i>1</i>');
    expect(r.text).toContain('Buka: https://myinsurepath.com');
    expect(() => letter({ ...base, tombol: { teks: 'x', tautan: 'javascript:alert(1)' } })).toThrow();
  });
});
