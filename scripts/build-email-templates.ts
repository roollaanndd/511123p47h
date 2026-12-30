// build-email-templates.ts — satu sumber desain untuk email yang TIDAK dirakit
// oleh server SurePath. Semuanya keluar dari _shared/emailLayout.ts, jadi tidak
// ada salinan desain yang bisa berbeda sendiri.
//
//   npx tsx scripts/build-email-templates.ts            tulis ulang supabase/templates/email/*.html
//   npx tsx scripts/build-email-templates.ts --check    gagal bila berkas itu tidak sama dengan sumbernya
//   npx tsx scripts/build-email-templates.ts resend <folder>
//                                                       template Resend per desain, untuk email yang dikirim manual
//   npx tsx scripts/build-email-templates.ts surat <isi.json> <folder>
//                                                       satu surat jadi (HTML + teks), untuk isi yang tidak biasa
//
// Contoh isi.json ada di docs/EMAIL_DESIGN.md.

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  buttonBlock, calloutBlock, dataTableBlock, linkHtml, paragraphBlock, renderEmail, tokenBlock,
} from '../supabase/functions/_shared/emailLayout';
import {
  designFromSubject, EMAIL_ASSET_BASE, EMAIL_DESIGN_KEYS, EMAIL_DESIGNS, isDesignKey, type EmailDesignKey,
} from '../supabase/functions/_shared/emailDesigns';

const TOKEN = '{{ .Token }}';
const LINK = '{{ .ConfirmationURL }}';

/** Enam surat bawaan Supabase Auth. Variabelnya diisi Supabase saat mengirim. */
export function authTemplates(): Record<string, string> {
  const s: EmailDesignKey = 'sambutan';
  const k: EmailDesignKey = 'keamanan';
  return {
    'confirmation.html': renderEmail({
      design: s, title: 'Konfirmasi email SurePath', preheader: 'Satu langkah lagi untuk mengaktifkan akun SurePath Anda.',
      eyebrow: 'Konfirmasi akun', heading: 'Konfirmasi email Anda',
      intro: 'Halo, terima kasih sudah mendaftar di SurePath. Tekan tombol di bawah untuk mengaktifkan akun Anda.',
      blocks: [
        buttonBlock(LINK, 'Konfirmasi email'),
        calloutBlock('Tautan ini hanya bisa dipakai sekali. Kalau Anda tidak mendaftar di SurePath, abaikan email ini. Akun tidak akan aktif.', s),
      ],
    }),
    'recovery.html': renderEmail({
      design: k, title: 'Buat kata sandi baru SurePath', preheader: 'Tautan untuk membuat kata sandi baru, berlaku terbatas.',
      eyebrow: 'Keamanan akun', heading: 'Buat kata sandi baru',
      intro: 'Kami menerima permintaan untuk mengatur ulang kata sandi akun SurePath Anda. Tombol di bawah membuka halaman pembuatan kata sandi baru.',
      blocks: [
        buttonBlock(LINK, 'Buat kata sandi baru'),
        calloutBlock('Kalau Anda tidak meminta reset, abaikan email ini. Kata sandi lama tetap berlaku sampai Anda membuat yang baru.', k),
      ],
    }),
    'magic-link.html': renderEmail({
      design: k, title: 'Kode masuk SurePath', preheader: 'Kode masuk Anda berlaku sebentar. Jangan bagikan.',
      eyebrow: 'Masuk tanpa kata sandi', heading: 'Kode masuk Anda',
      intro: 'Masukkan kode berikut di halaman masuk SurePath. Kode ini berlaku terbatas dan hanya bisa dipakai sekali.',
      blocks: [
        tokenBlock(TOKEN, k),
        paragraphBlock(linkHtml(LINK, 'Atau masuk lewat tautan ini')),
        calloutBlock('Kalau Anda tidak mencoba masuk, abaikan email ini dan pertimbangkan mengganti kata sandi. Jangan pernah membagikan kode ini ke siapa pun.', k),
      ],
    }),
    'email-change.html': renderEmail({
      design: k, title: 'Konfirmasi email baru SurePath', preheader: 'Konfirmasi perubahan alamat email akun Anda.',
      eyebrow: 'Keamanan akun', heading: 'Konfirmasi alamat email baru',
      intro: 'Ada permintaan untuk mengganti alamat email akun SurePath Anda. Konfirmasi lewat tombol di bawah supaya perubahan berlaku.',
      blocks: [
        dataTableBlock([{ label: 'Alamat saat ini', value: '{{ .Email }}' }], k),
        buttonBlock(LINK, 'Konfirmasi perubahan'),
        calloutBlock('Kalau Anda tidak meminta perubahan ini, jangan tekan tombol di atas dan segera hubungi tim SurePath. Akses ke akun Anda mungkin sedang dicoba diambil alih.', k),
      ],
    }),
    'invite.html': renderEmail({
      design: s, title: 'Undangan SurePath', preheader: 'Anda diundang bergabung ke SurePath.',
      eyebrow: 'Undangan', heading: 'Anda diundang ke SurePath',
      intro: 'Akun SurePath sudah disiapkan untuk Anda. Tekan tombol di bawah untuk mengaktifkannya dan membuat kata sandi.',
      blocks: [
        buttonBlock(LINK, 'Terima undangan'),
        calloutBlock('Tautan undangan hanya bisa dipakai sekali. Kalau Anda tidak merasa diundang, abaikan email ini.', s),
      ],
    }),
    'reauthentication.html': renderEmail({
      design: k, title: 'Kode verifikasi SurePath', preheader: 'Kode untuk memastikan bahwa ini benar Anda.',
      eyebrow: 'Verifikasi', heading: 'Kode verifikasi',
      intro: 'Gunakan kode berikut untuk melanjutkan. Kami memintanya karena tindakan ini mengubah keamanan akun Anda.',
      blocks: [
        tokenBlock(TOKEN, k),
        calloutBlock('Kode berlaku terbatas. Kalau Anda tidak memulai tindakan ini, abaikan email dan periksa perangkat yang masuk ke akun Anda.', k),
      ],
    }),
  };
}

export interface ResendTemplate {
  name: string; alias: string; subject: string; html: string; text: string;
  variables: Array<{ key: string; type: 'string'; fallbackValue: string }>;
}

/**
 * Versi teks template Resend. Ditulis sendiri karena versi otomatis Resend
 * menampilkan tag HTML milik RINCIAN apa adanya.
 */
const RESEND_TEXT = [
  '{{{JUDUL}}}', '{{{PEMBUKA}}}', '{{{RINCIAN_TEKS}}}', '{{{ISI}}}', '{{{TOMBOL}}}: {{{TAUTAN}}}', '{{{CATATAN}}}',
  'Salam hangat,\nTim SurePath\nPT Ruang Proteksi Indonesia · myinsurepath.com',
].join('\n\n');

/**
 * Template Resend per desain. Isinya variabel: teks biasa untuk judul dan
 * kalimat, HTML dari `dataTableBlock` untuk RINCIAN dan teksnya di RINCIAN_TEKS.
 */
export function resendTemplates(): ResendTemplate[] {
  return EMAIL_DESIGN_KEYS.map((key) => {
    const d = EMAIL_DESIGNS[key];
    const html = renderEmail({
      design: key, title: '{{{JUDUL}}}', preheader: '{{{PRATINJAU}}}', eyebrow: '{{{LABEL}}}', heading: '{{{JUDUL}}}', intro: '{{{PEMBUKA}}}',
      blocks: ['{{{RINCIAN}}}', paragraphBlock('{{{ISI}}}'), buttonBlock('{{{TAUTAN}}}', '{{{TOMBOL}}}')],
      note: '{{{CATATAN}}}',
    }).replaceAll(EMAIL_ASSET_BASE, '{{{ALAMAT_GAMBAR}}}');
    const v = (name: string, fallbackValue: string) => ({ key: name, type: 'string' as const, fallbackValue });
    return {
      name: `SurePath ${d.name}`, alias: `surepath-${key}`, subject: `SurePath: ${d.name}`,
      html: compact(html), text: RESEND_TEXT,
      variables: [
        v('PRATINJAU', 'Kabar dari SurePath'), v('LABEL', d.name), v('JUDUL', 'Halo'), v('PEMBUKA', 'Ada kabar dari SurePath untuk Anda.'),
        v('RINCIAN', ' '), v('RINCIAN_TEKS', ' '), v('ISI', ' '), v('TOMBOL', 'Buka SurePath'), v('TAUTAN', 'https://myinsurepath.com'),
        v('CATATAN', 'Anda menerima email ini dari tim SurePath.'), v('ALAMAT_GAMBAR', EMAIL_ASSET_BASE),
      ],
    };
  });
}

/** Spasi antartag dibuang; isi teks tidak berubah. */
export const compact = (html: string): string => html.replace(/>\s*\n\s*</g, '><').replace(/\s+/g, ' ').replace(/\}\}\} </g, '}}}<');

export interface Letter {
  subjek: string; desain?: string; pratinjau?: string; label: string; judul: string; pembuka: string;
  rincian?: Array<{ label: string; nilai: string; utama?: boolean }>;
  isi?: string[]; sorotan?: string; tombol?: { teks: string; tautan: string }; catatan?: string;
}

const esc = (s: string) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] ?? c));
const bold = (s: string) => esc(s).replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>');

/** Satu surat manual. Semua teksnya di-escape; hanya **tebal** yang berlaku. */
export function letter(x: Letter): { subject: string; design: EmailDesignKey; html: string; text: string } {
  const design = isDesignKey(x.desain) ? x.desain : designFromSubject(x.subjek);
  if (x.tombol && !/^https:\/\/[^\s"'<>]+$/.test(x.tombol.tautan)) throw new Error('Tautan tombol harus https://');
  const html = renderEmail({
    design, title: esc(x.subjek), preheader: esc(x.pratinjau ?? x.pembuka), eyebrow: esc(x.label), heading: esc(x.judul), intro: bold(x.pembuka),
    blocks: [
      ...(x.rincian?.length ? [dataTableBlock(x.rincian.map((r) => ({ label: esc(r.label), value: esc(r.nilai), emphasis: r.utama })), design)] : []),
      ...(x.isi ?? []).map((p) => paragraphBlock(bold(p), design)),
      ...(x.tombol ? [buttonBlock(esc(x.tombol.tautan), esc(x.tombol.teks))] : []),
      ...(x.sorotan ? [calloutBlock(bold(x.sorotan), design)] : []),
    ],
    note: x.catatan ? bold(x.catatan) : undefined,
  });
  const text = [
    x.judul, '', x.pembuka, '', ...(x.rincian ?? []).map((r) => `${r.label}: ${r.nilai}`), '', ...(x.isi ?? []).flatMap((p) => [p, '']),
    x.tombol ? `${x.tombol.teks}: ${x.tombol.tautan}` : '', '', x.sorotan ?? '', '', x.catatan ?? '', '',
    'Salam hangat,', 'Tim SurePath', 'PT Ruang Proteksi Indonesia · myinsurepath.com',
  ].join('\n').replace(/\*\*/g, '').replace(/\n{3,}/g, '\n\n').trim();
  return { subject: x.subjek, design, html, text };
}

const DIR = join(process.cwd(), 'supabase/templates/email');

function main(args: string[]): void {
  if (args[0] === 'resend' || args[0] === 'surat') {
    const out = args[args.length - 1];
    mkdirSync(out, { recursive: true });
    if (args[0] === 'resend') {
      for (const t of resendTemplates()) writeFileSync(join(out, `${t.alias}.json`), JSON.stringify(t, null, 2));
      console.log(`✓ ${EMAIL_DESIGN_KEYS.length} template Resend di ${out}`);
    } else {
      const r = letter(JSON.parse(readFileSync(args[1], 'utf8')) as Letter);
      writeFileSync(join(out, 'surat.html'), r.html);
      writeFileSync(join(out, 'surat.txt'), r.text);
      console.log(`✓ "${r.subject}" memakai desain ${r.design}, ada di ${out}`);
    }
    return;
  }
  const stale: string[] = [];
  for (const [file, html] of Object.entries(authTemplates())) {
    const next = `${html}\n`;
    if (args.includes('--check')) {
      if (readFileSync(join(DIR, file), 'utf8') !== next) stale.push(file);
    } else writeFileSync(join(DIR, file), next);
  }
  if (stale.length) {
    console.error(`✗ Tidak sama dengan sumbernya: ${stale.join(', ')}. Jalankan npx tsx scripts/build-email-templates.ts`);
    process.exit(1);
  }
  console.log('✓ Enam surat Auth sama dengan sumbernya');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main(process.argv.slice(2));
