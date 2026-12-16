// Membangun components/shared/dna/spGlyphPaths.ts dari ikon duotone Phosphor (MIT).
//
// Phosphor tidak dipasang sebagai dependensi: hanya jalur SVG yang dipakai,
// disalin ke satu modul TS agar warnanya bisa diatur penuh oleh DNA SurePath
// (lapisan transparan → daun atau emas, garis → hutan).
//
// Cara pakai:
//   npm pack @phosphor-icons/core@2.1.1 && tar xzf phosphor-icons-core-2.1.1.tgz
//   node scripts/art/build-sp-glyphs.mjs ./package
//
// Lisensi: public/art/licenses/phosphor-icons-MIT.txt, dicatat di public/art/LICENSE.md.

import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const root = process.argv[2];
if (!root) {
  console.error('Pakai: node scripts/art/build-sp-glyphs.mjs <folder paket @phosphor-icons/core>');
  process.exit(1);
}

/** Nama glyph SurePath → ikon Phosphor. Urutan = urutan di modul. */
const MAP = {
  // Produk dan alat jual
  mobil: 'car-profile',
  motor: 'motorcycle',
  jalan: 'airplane-tilt',
  sehat: 'first-aid-kit',
  gadget: 'device-mobile',
  hitung: 'calculator',
  pdf: 'file-pdf',
  lain: 'squares-four',
  // Layanan
  polis: 'shield-check',
  klien: 'users-three',
  klaim: 'clipboard-text',
  ulang: 'arrows-clockwise',
  ubah: 'note-pencil',
  jaringan: 'tree-structure',
  penawaran: 'file-text',
  peringkat: 'trophy',
  // Uang
  tarik: 'bank',
  komisi: 'coins',
  bagi: 'share-network',
  // Portal Insurer, B2B dan Admin (tahap 3)
  tinjau: 'seal-check',
  batch: 'stack',
  korporat: 'buildings',
  bayar: 'credit-card',
  keuangan: 'chart-line-up',
  audit: 'list-magnifying-glass',
  armada: 'truck',
  unggah: 'upload-simple',
};

const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const out = {};
for (const [name, icon] of Object.entries(MAP)) {
  const svg = readFileSync(join(root, 'assets', 'duotone', `${icon}-duotone.svg`), 'utf8');
  const paths = [...svg.matchAll(/<path d="([^"]+)"( opacity="0\.2")?\/>/g)];
  const duo = paths.filter((p) => p[2]).map((p) => p[1]);
  const ink = paths.filter((p) => !p[2]).map((p) => p[1]);
  if (!duo.length || !ink.length || paths.length !== (svg.match(/<path/g) || []).length) {
    throw new Error(`Bentuk SVG tak terduga untuk ${icon}`);
  }
  out[name] = { icon, duo, ink };
}

const body = Object.entries(out)
  .map(([name, { icon, duo, ink }]) =>
    `  // ${icon}\n  ${name}: {\n    duo: ${JSON.stringify(duo)},\n    ink: ${JSON.stringify(ink)},\n  },`)
  .join('\n');

const file = `// DIHASILKAN oleh scripts/art/build-sp-glyphs.mjs. Jangan diedit manual.
// Sumber: ${pkg.name}@${pkg.version} (gaya duotone), https://phosphoricons.com
// Lisensi MIT, Copyright (c) 2023 Phosphor Icons. Teks lengkap:
// public/art/licenses/phosphor-icons-MIT.txt
//
// viewBox 0 0 256 256. \`duo\` = lapisan latar (daun atau emas), \`ink\` = garis (hutan).

export const SP_GLYPH_PATHS = {
${body}
} as const satisfies Record<string, { duo: readonly string[]; ink: readonly string[] }>;
`;

writeFileSync(new URL('../../components/shared/dna/spGlyphPaths.ts', import.meta.url), file);
console.log(`spGlyphPaths.ts: ${Object.keys(out).length} glyph dari ${pkg.name}@${pkg.version}`);
