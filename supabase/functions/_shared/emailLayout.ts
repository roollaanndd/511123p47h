// emailLayout.ts — satu susunan kartu untuk semua email SurePath.
//
// Susunannya sama untuk setiap email: ilustrasi kertas, judul di bingkai
// berwarna, lalu surat putih berisi teks, rincian, kode, dan tombol. Yang
// berbeda antarjenis hanya ilustrasi dan warnanya, dari emailDesigns.ts.
//
// Kontrak modul ini:
//   - tidak ada gradient, <script>, pelacak, atau gambar dari luar domain
//     SurePath; paling banyak dua gambar (ilustrasi dan Pathy);
//   - semua hal penting berupa teks, jadi email tetap terbaca lengkap saat
//     gambar diblokir: judul berada di warna latar, bukan di dalam gambar;
//   - lebar 600 px, tabel + inline CSS, satu kolom, aman di Gmail/Outlook;
//     <style> hanya merapikan layar HP dan boleh dibuang aplikasi email;
//   - SEMUA nilai teks dari pemanggil sudah di-escape (`escapeHtml` di
//     _shared/email.ts). Modul ini tidak meng-escape ulang supaya tidak
//     mengubah entitas yang sengaja dikirim.
//
// Modul ini murni. Enam surat bawaan Supabase Auth (supabase/templates/email)
// dan template Resend dibuat dari modul yang sama: scripts/build-email-templates.ts.

import { EMAIL_DESIGNS, designArt, pathyArt, type EmailDesign, type EmailDesignKey } from './emailDesigns.ts';

const BRAND = '#187038';
const PAPER = '#F3F0EA';
const CREAM = '#FFF9EE';
const INK = '#1C1A17';
const BODY = '#47423A';
const MUTED = '#6B6458';

const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const MONO = 'ui-monospace,SFMono-Regular,Menlo,Consolas,monospace';

const designOf = (key?: EmailDesignKey): EmailDesign => EMAIL_DESIGNS[key ?? 'kabar'] ?? EMAIL_DESIGNS.kabar;

export interface EmailLayoutOptions {
  title: string;
  preheader: string;
  eyebrow: string;
  heading: string;
  intro: string;
  blocks?: string[];
  note?: string;
  /** Salam penutup. Default menyala; matikan untuk email kode/keamanan yang singkat. */
  signoff?: boolean;
  /** Jenis kartunya. Tanpa ini: "kabar". */
  design?: EmailDesignKey;
}

/** Kerangka email: ilustrasi, judul di bingkai, surat putih, keterangan perusahaan. */
export function renderEmail(o: EmailLayoutOptions): string {
  const d = designOf(o.design);
  const signoff = o.signoff === false ? '' : signoffBlock(d);
  const note = o.note
    ? `<p style="margin:24px 0 0;padding:16px 0 0;border-top:1px dashed ${d.line};font-size:13px;line-height:1.6;color:${MUTED};">${o.note}</p>`
    : '';

  return `<!doctype html>
<html lang="id" dir="ltr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light only">
<meta name="supported-color-schemes" content="light only">
<meta name="format-detection" content="telephone=no,date=no,address=no,email=no">
<title>${o.title}</title>
<style>
@media (max-width:620px){
.luar{padding:0!important}
.kartu,.gambar{border-radius:0!important}
.judul{padding:4px 22px 22px!important}
.judul h1{font-size:25px!important}
.tepi{padding:0 10px!important}
.surat{padding:24px 18px!important}
.kaki{padding:18px 22px 28px!important}
.tiket{padding:6px 14px!important}
.lebar{width:100%!important}
.lebar a{display:block!important;text-align:center!important}
}
</style>
</head>
<body style="margin:0;padding:0;background:${PAPER};-webkit-text-size-adjust:100%;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${o.preheader}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${PAPER}" style="background:${PAPER};">
  <tr>
    <td class="luar" align="center" style="padding:28px 12px;">
      <table role="presentation" class="kartu" width="600" cellpadding="0" cellspacing="0" border="0" bgcolor="${d.frame}" style="width:100%;max-width:600px;background:${d.frame};border-radius:24px;overflow:hidden;font-family:${FONT};">
        <tr>
          <td style="font-size:0;line-height:0;">
            <img class="gambar" src="${designArt(d.key)}" width="600" alt="SurePath" style="display:block;width:100%;height:auto;border:0;border-radius:24px 24px 0 0;font-size:22px;line-height:72px;font-weight:800;color:${CREAM};text-align:center;">
          </td>
        </tr>
        <tr>
          <td class="judul" style="padding:4px 34px 26px;">
            <p style="margin:0 0 8px;font-size:14px;line-height:1.4;font-weight:700;color:${d.label};">${o.eyebrow}</p>
            <h1 style="margin:0;font-size:30px;line-height:1.2;font-weight:800;letter-spacing:-0.5px;color:${CREAM};">${o.heading}</h1>
          </td>
        </tr>
        <tr>
          <td class="tepi" style="padding:0 14px;">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#FFFFFF" style="background:#FFFFFF;border-radius:18px;">
              <tr>
                <td class="surat" style="padding:30px 28px;">
            <p style="margin:0 0 22px;font-size:16px;line-height:1.6;color:${INK};">${o.intro}</p>
${(o.blocks ?? []).join('')}${signoff}${note}
                </td>
              </tr>
            </table>
          </td>
        </tr>
        <tr>
          <td class="kaki" style="padding:20px 34px 28px;font-size:12px;line-height:1.6;color:${CREAM};">
            PT Ruang Proteksi Indonesia · <a href="https://myinsurepath.com" style="color:${CREAM};text-decoration:none;">myinsurepath.com</a><br>
            Email ini dikirim otomatis. Butuh bantuan? Buka menu Bantuan di aplikasi SurePath.
          </td>
        </tr>
      </table>
    </td>
  </tr>
</table>
</body>
</html>`;
}

function signoffBlock(d: EmailDesign): string {
  const words = `<p style="margin:0;font-size:15px;line-height:1.5;color:${BODY};">Salam hangat,<br><strong style="color:${INK};">Tim SurePath</strong></p>`;
  if (!d.pathy) return words;
  return `            <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:6px 0 0;">
              <tr>
                <td width="66" valign="middle"><img src="${pathyArt(d.pathy)}" width="54" height="54" alt="" style="display:block;width:54px;height:54px;border:0;"></td>
                <td valign="middle">${words}</td>
              </tr>
            </table>
`;
}

/** Satu ajakan bertindak. `url` dan `label` sudah di-escape pemanggil. */
export function buttonBlock(url: string, label: string): string {
  return `            <table role="presentation" class="lebar" cellpadding="0" cellspacing="0" border="0" style="margin:4px 0 24px;">
              <tr>
                <td bgcolor="${BRAND}" style="border-radius:999px;background:${BRAND};">
                  <a href="${url}" style="display:inline-block;padding:17px 32px;font-size:16px;font-weight:700;line-height:1;color:#FFFFFF;text-decoration:none;border-radius:999px;">${label}</a>
                </td>
              </tr>
            </table>
`;
}

/** Tautan di dalam teks. `url` dan `label` sudah di-escape pemanggil. */
export function linkHtml(url: string, label: string): string {
  return `<a href="${url}" style="color:${BRAND};font-weight:700;text-decoration:underline;">${label}</a>`;
}

/** Kode besar dan mudah dibaca, tetap satu baris di HP. */
export function tokenBlock(token: string, design?: EmailDesignKey): string {
  const d = designOf(design);
  const long = token.length > 8 && !token.includes('{');
  return `            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 22px;">
              <tr>
                <td align="center" bgcolor="${d.tint}" style="padding:22px 8px 22px 14px;background:${d.tint};border:2px dashed ${d.line};border-radius:16px;font-family:${MONO};font-size:${long ? 28 : 34}px;line-height:1.1;letter-spacing:${long ? 3 : 6}px;font-weight:700;color:${d.accent};">${token}</td>
              </tr>
            </table>
`;
}

/** Catatan penting di kotak berwarna lembut. */
export function calloutBlock(html: string, design?: EmailDesignKey): string {
  const d = designOf(design);
  return `            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 22px;">
              <tr>
                <td bgcolor="${d.tint}" style="padding:15px 18px;background:${d.tint};border-radius:14px;font-size:14px;line-height:1.6;color:${BODY};">${html}</td>
              </tr>
            </table>
`;
}

/** Paragraf. "<strong>1. Judul.</strong> isi" menjadi langkah bernomor. */
export function paragraphBlock(html: string, design?: EmailDesignKey): string {
  const step = /^<strong>(\d)\. (.+?)<\/strong>\s*(.*)$/s.exec(html);
  if (step) {
    const d = designOf(design);
    return `            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 18px;">
              <tr>
                <td width="46" valign="top">
                  <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td width="32" height="32" align="center" bgcolor="${d.frame}" style="width:32px;height:32px;border-radius:16px;background:${d.frame};font-size:15px;line-height:32px;font-weight:800;color:${CREAM};">${step[1]}</td></tr></table>
                </td>
                <td valign="top" style="font-size:15px;line-height:1.6;color:${BODY};"><strong style="color:${INK};">${step[2]}</strong><br>${step[3]}</td>
              </tr>
            </table>
`;
  }
  return `            <p style="margin:0 0 18px;font-size:15px;line-height:1.65;color:${BODY};">${html}</p>
`;
}

/** Nilai yang lebih panjang tidak muat di samping labelnya di HP, jadi turun ke bawahnya. */
const LONG_VALUE = 30;
const LONG_EMPHASIS = 18;

/**
 * Rincian seperti tiket: label di kiri, nilai di kanan, garis putus-putus di
 * antaranya. `emphasis` untuk angka utama, mis. total premi.
 */
export function dataTableBlock(
  rows: Array<{ label: string; value: string; emphasis?: boolean }>,
  design?: EmailDesignKey,
): string {
  const d = designOf(design);
  const body = rows.map((r, i) => {
    const line = i === 0 ? '' : `border-top:1px dashed ${d.line};`;
    const label = `font-size:14px;line-height:1.5;color:${MUTED};`;
    const length = r.value.replace(/&#?\w+;/g, '_').length;
    // Nilai pendek seperti "Rp 0" tidak boleh terpotong menjadi dua baris.
    const wrap = length <= LONG_EMPHASIS ? 'white-space:nowrap;' : 'word-break:break-word;';
    const value = r.emphasis
      ? `font-size:19px;line-height:1.35;font-weight:800;color:${d.accent};${wrap}`
      : `font-size:15px;line-height:1.5;font-weight:700;color:${INK};${wrap}`;
    if (length > (r.emphasis ? LONG_EMPHASIS : LONG_VALUE)) {
      return `                    <tr><td colspan="2" style="padding:11px 0;${line}"><span style="${label}">${r.label}</span><br><span style="${value}">${r.value}</span></td></tr>`;
    }
    return `                    <tr>
                      <td valign="middle" style="padding:11px 12px 11px 0;${label}${line}">${r.label}</td>
                      <td align="right" valign="middle" style="padding:11px 0;${value}${line}">${r.value}</td>
                    </tr>`;
  }).join('\n');

  return `            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${d.tint}" style="background:${d.tint};border:1px solid ${d.line};border-radius:16px;margin:0 0 24px;">
              <tr>
                <td class="tiket" style="padding:8px 20px;">
                  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
${body}
                  </table>
                </td>
              </tr>
            </table>
`;
}

/**
 * Cadangan terakhir: kalau kartu gagal dirakit, email tetap berangkat dengan
 * isi yang sama. `text` adalah versi teks yang BELUM di-escape.
 */
export function plainEmail(text: string): string {
  const safe = text.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] ?? c));
  return `<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0;padding:24px;background:#FFFFFF;font-family:${FONT};font-size:16px;line-height:1.6;color:${INK};">${safe.replace(/\n/g, '<br>')}</body></html>`;
}
