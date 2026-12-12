// Maskot Pathy + ilustrasi brand lintas apps (v2.21.0).
//
// Jalankan: `node scripts/art/build-brand-art.mjs` lalu commit hasil SVG-nya.
// Karya orisinal SurePath (lihat public/art/LICENSE.md). Palet sama dengan
// scripts/art/build-agent-art.mjs: hanya warna logo (hijau hutan, hijau daun)
// plus aksen hangat; tanpa biru. Panduan: docs/DESIGN_SYSTEM.md §13.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../../public/art');

const P = {
  forest900: '#0F4724', forest800: '#135A2D', forest700: '#187038', forest600: '#2B8040',
  leaf500: '#7DB843', leaf400: '#8DC63F', leaf300: '#B9DD8A', leaf100: '#E1F0D6',
  sun: '#F5B335', sunDeep: '#D98E0B', sunLight: '#FFE3A3',
  clay: '#E2704A', clayLight: '#F7B59A',
  jade: '#149080', jadeLight: '#9ED9CD',
  ink: '#1F2A24', inkSoft: '#3B4A41', paper: '#FFFFFF', line: '#D9D9D9', mist: '#F6F6F6',
};

const svg = (w, h, body, defs = '', title = '') =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" fill="none" role="img"${title ? ` aria-label="${title}"` : ''}>` +
  (title ? `<title>${title}</title>` : '') + (defs ? `<defs>${defs}</defs>` : '') + body + '</svg>\n';

// Gradien tiga stop (aturan polish #11: tidak ada pita abu di tengah).
const lin = (id, a, b, x2 = 0, y2 = 1) =>
  `<linearGradient id="${id}" x1="0" y1="0" x2="${x2}" y2="${y2}"><stop offset="0" stop-color="${a}"/><stop offset=".55" stop-color="${mix(a, b)}"/><stop offset="1" stop-color="${b}"/></linearGradient>`;

function mix(a, b) {
  const h = (s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16));
  const [x, y] = [h(a), h(b)];
  return '#' + x.map((v, i) => Math.round(v * 0.45 + y[i] * 0.55).toString(16).padStart(2, '0')).join('');
}

const ground = (cx, cy, rx, o = 0.14) => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${Math.max(3, rx * 0.12)}" fill="${P.forest900}" opacity="${o}"/>`;

const sparkle = (x, y, s = 6, fill = P.sun) =>
  `<path d="M${x} ${y - s}C${x + s * 0.18} ${y - s * 0.18} ${x + s * 0.18} ${y - s * 0.18} ${x + s} ${y}C${x + s * 0.18} ${y + s * 0.18} ${x + s * 0.18} ${y + s * 0.18} ${x} ${y + s}C${x - s * 0.18} ${y + s * 0.18} ${x - s * 0.18} ${y + s * 0.18} ${x - s} ${y}C${x - s * 0.18} ${y - s * 0.18} ${x - s * 0.18} ${y - s * 0.18} ${x} ${y - s}Z" fill="${fill}"/>`;

const leafShape = (x, y, rot, s, fill, rib = P.forest600) =>
  `<g transform="translate(${x} ${y}) rotate(${rot}) scale(${s})"><path d="M0 0C6-10 18-11 26 0C18 7 6 7 0 0Z" fill="${fill}"/><path d="M3 0H21" stroke="${rib}" stroke-width="1.4" stroke-linecap="round" opacity=".5"/></g>`;

/* ═══ PATHY ═══════════════════════════════════════════════════════════════
   v2.23.0, digambar ulang. Badan = perisai lembut (bahu bulat, ujung bawah
   membulat), wajah di panel terang supaya tetap terbaca di 32px, tunas dua
   daun di kepala, kaki kecil. Semua pose memakai badan, wajah dasar, lengan
   dan ketebalan garis yang sama; hanya posisi tangan, mata, mulut dan properti
   yang berubah. Kanvas 160×160.

   Konstanta garis: lengan 10, garis wajah 3, garis properti 3.5.           */

const PW = { arm: 10, face: 3, prop: 3.5 };
const BODY = 'M80 37C102 37 119 42 122 52C125 66 125 86 119 101C112 117 97 128 80 134C63 128 48 117 41 101C35 86 35 66 38 52C41 42 58 37 80 37Z';
const FACE_PANEL = 'M80 60C97 60 109 68 109 83C109 98 96 108 80 108C64 108 51 98 51 83C51 68 63 60 80 60Z';
const SHOULDER = { l: [44, 90], r: [116, 90] };

const pathyDefs = () =>
  `<linearGradient id="pb" x1="0.2" y1="0" x2="0.8" y2="1"><stop offset="0" stop-color="${P.forest600}"/><stop offset=".55" stop-color="${P.forest700}"/><stop offset="1" stop-color="${P.forest800}"/></linearGradient>` +
  `<linearGradient id="pf" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F4FAEE"/><stop offset=".55" stop-color="#EAF5E0"/><stop offset="1" stop-color="${P.leaf100}"/></linearGradient>`;

const sprout = () =>
  `<path d="M80 39C80 32 81 27 84 22" stroke="${P.forest700}" stroke-width="3.5" stroke-linecap="round"/>` +
  `<path d="M83 23C78 12 66 7 55 10C59 21 71 26 83 23Z" fill="${P.leaf400}"/><path d="M81 21C74 17 67 14 60 12" stroke="${P.forest600}" stroke-width="1.6" stroke-linecap="round" opacity=".45"/>` +
  `<path d="M84 23C89 15 98 12 106 14C102 22 93 26 84 23Z" fill="${P.leaf500}"/><path d="M86 21C92 18 97 16 102 15" stroke="${P.forest600}" stroke-width="1.6" stroke-linecap="round" opacity=".45"/>`;

// Lengan: kurva dari bahu ke tangan, ujung tangan bulat hijau daun.
const arm = (side, hx, hy, bend = 0) => {
  const [sx, sy] = SHOULDER[side];
  const cx = (sx + hx) / 2 + (side === 'l' ? -bend : bend), cy = (sy + hy) / 2 + Math.abs(bend) * 0.4;
  return `<path d="M${sx} ${sy}Q${cx} ${cy} ${hx} ${hy}" stroke="${P.forest700}" stroke-width="${PW.arm}" stroke-linecap="round"/>` +
    `<circle cx="${hx}" cy="${hy}" r="7" fill="${P.leaf400}"/><circle cx="${hx - 2}" cy="${hy - 2}" r="2.2" fill="${P.paper}" opacity=".45"/>`;
};

const eyes = (kind) => {
  const L = 69, R = 91, Y = 82;
  if (kind === 'closed') return `<path d="M${L - 6} ${Y + 1}q6-7 12 0M${R - 6} ${Y + 1}q6-7 12 0" stroke="${P.ink}" stroke-width="${PW.face}" stroke-linecap="round"/>`;
  const [dx, dy] = { open: [0, 0], up: [1.6, -2], right: [2.2, 0] }[kind];
  const one = (x) => `<ellipse cx="${x + dx * 0.4}" cy="${Y + dy * 0.4}" rx="5.4" ry="6.8" fill="${P.ink}"/>` +
    `<circle cx="${x + 1.8 + dx}" cy="${Y - 2.4 + dy}" r="2.1" fill="${P.paper}"/><circle cx="${x - 1.6 + dx * 0.5}" cy="${Y + 2.6}" r="1" fill="${P.paper}" opacity=".7"/>`;
  return one(L) + one(R);
};

const brows = (kind) => ({
  worried: `<path d="M63 71q5-3 10 0M87 71q5-3 10 0" stroke="${P.forest800}" stroke-width="2.6" stroke-linecap="round" transform="rotate(0)"/>`.replace('M63 71q5-3 10 0', 'M63 72q5-4 10-1').replace('M87 71q5-3 10 0', 'M87 71q5-3 10 1'),
  think: `<path d="M63 71q5-3 10-1M87 69q5-2 10 1" stroke="${P.forest800}" stroke-width="2.6" stroke-linecap="round"/>`,
}[kind] ?? '');

const mouth = (kind) => ({
  smile: `<path d="M73 94q7 7 14 0" stroke="${P.ink}" stroke-width="${PW.face}" stroke-linecap="round"/>`,
  grin: `<path d="M71 92h18q-1.5 11-9 11t-9-11Z" fill="${P.ink}"/><path d="M75.5 99.5q4.5-3.5 9 0q-4.5 3-9 0Z" fill="${P.clay}"/>`,
  hmm: `<path d="M75 96q5-2 10 0" stroke="${P.ink}" stroke-width="${PW.face}" stroke-linecap="round"/>`,
  o: `<ellipse cx="80" cy="96" rx="3.6" ry="4.2" fill="${P.ink}"/>`,
  wobble: `<path d="M72 97q2-3 4 0t4 0 4 0 4 0" stroke="${P.ink}" stroke-width="${PW.face}" stroke-linecap="round" stroke-linejoin="round"/>`,
}[kind]);

const cheeks = `<ellipse cx="59" cy="93" rx="5.2" ry="3.2" fill="${P.clayLight}" opacity=".8"/><ellipse cx="101" cy="93" rx="5.2" ry="3.2" fill="${P.clayLight}" opacity=".8"/>`;

const POSES = {
  wave: { pre: arm('l', 30, 114, 4), post: '', postBody: arm('r', 134, 56, -10) +
      `<path d="M142 40q7 5 7 13M149 33q11 8 10 22" stroke="${P.leaf400}" stroke-width="${PW.prop}" stroke-linecap="round"/>`,
    eyes: 'open', mouth: 'grin', cheeks: true },
  think: { pre: arm('l', 30, 114, 4), postBody: `<path d="M116 90Q110 110 95 108" stroke="${P.forest700}" stroke-width="${PW.arm}" stroke-linecap="round"/><circle cx="94" cy="107" r="7" fill="${P.leaf400}"/>` +
      `<circle cx="127" cy="54" r="3.4" fill="${P.paper}" stroke="${P.leaf400}" stroke-width="2.4"/><circle cx="134" cy="42" r="5" fill="${P.paper}" stroke="${P.leaf400}" stroke-width="2.4"/>` +
      `<rect x="118" y="8" width="36" height="24" rx="12" fill="${P.paper}" stroke="${P.leaf400}" stroke-width="2.4"/>` +
      [128, 136, 144].map((cx) => `<circle cx="${cx}" cy="20" r="2.4" fill="${P.forest700}"/>`).join(''),
    eyes: 'up', brows: 'think', mouth: 'hmm', cheeks: true },
  celebrate: { pre: arm('l', 26, 52, 8) + arm('r', 134, 52, 8),
    postBody: sparkle(22, 32, 7) + sparkle(140, 28, 6, P.leaf400) + sparkle(146, 96, 4.5) + sparkle(16, 96, 4.5, P.leaf300) +
      `<rect x="40" y="16" width="6" height="11" rx="2.5" fill="${P.clay}" transform="rotate(-24 43 21)"/><rect x="112" y="10" width="6" height="11" rx="2.5" fill="${P.sun}" transform="rotate(28 115 15)"/>` +
      `<circle cx="126" cy="74" r="3" fill="${P.jade}"/><circle cx="32" cy="72" r="2.6" fill="${P.sun}"/>`,
    eyes: 'closed', mouth: 'grin', cheeks: true },
  search: { pre: arm('l', 30, 114, 4),
    postBody: `<path d="M116 92Q120 104 128 104" stroke="${P.forest700}" stroke-width="${PW.arm}" stroke-linecap="round"/>` +
      `<path d="M129 103l7-8" stroke="${P.inkSoft}" stroke-width="7" stroke-linecap="round"/>` +
      `<circle cx="129" cy="104" r="7" fill="${P.leaf400}"/>` +
      `<circle cx="143" cy="82" r="13" fill="${P.paper}" fill-opacity=".75" stroke="${P.sunDeep}" stroke-width="5"/>` +
      `<path d="M136 78a8 8 0 0 1 6-5" stroke="${P.paper}" stroke-width="2.6" stroke-linecap="round"/>`,
    eyes: 'right', mouth: 'o', cheeks: true },
  oops: { pre: arm('l', 24, 80, -6) + arm('r', 136, 80, -6),
    postBody: `<path d="M118 50c-4.5 6.5-4.5 11 0 12 4.5-1 4.5-5.5 0-12Z" fill="${P.jadeLight}"/><path d="M116.6 56.5q-.6 2 .6 3" stroke="${P.paper}" stroke-width="1.4" stroke-linecap="round"/>` +
      `<path d="M28 40l9 9M37 40l-9 9" stroke="${P.clay}" stroke-width="${PW.prop}" stroke-linecap="round"/>`,
    eyes: 'open', brows: 'worried', mouth: 'wobble', cheeks: false },
};

// Isi SVG Pathy tanpa pembungkus, dipakai juga oleh ilustrasi hero.
const pathyBody = (mood) => {
  const m = POSES[mood];
  const feet = `<ellipse cx="67" cy="134" rx="10" ry="5.5" fill="${P.forest800}"/><ellipse cx="93" cy="134" rx="10" ry="5.5" fill="${P.forest800}"/>`;
  const body = `<path d="${BODY}" fill="url(#pb)"/>` +
    `<path d="M46 56C50 47 62 43 74 42" stroke="${P.paper}" stroke-width="3.2" stroke-linecap="round" opacity=".3"/>` +
    `<path d="${FACE_PANEL}" fill="url(#pf)"/>` +
    `<path d="M72 118l5 5 10-10" stroke="${P.leaf300}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" opacity=".9"/>`;
  return ground(80, 146, 38) + feet + (m.pre ?? '') + sprout() + body +
    brows(m.brows) + eyes(m.eyes) + mouth(m.mouth) + (m.cheeks ? cheeks : '') + (m.postBody ?? '');
};

const pathy = (mood) => svg(160, 160, pathyBody(mood), pathyDefs(), `Pathy, maskot SurePath (${mood})`);

/* ═══ ILUSTRASI HERO PORTAL (320×200) ═════════════════════════════════════ */

const card = (x, y, w, h, rot = 0, fill = P.paper) =>
  `<g transform="rotate(${rot} ${x + w / 2} ${y + h / 2})"><rect x="${x}" y="${y + 3}" width="${w}" height="${h}" rx="14" fill="${P.forest900}" opacity=".08"/><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="14" fill="${fill}"/></g>`;
const lines = (x, y, ws, c = P.line, gap = 9) => ws.map((w, i) => `<rect x="${x}" y="${y + i * gap}" width="${w}" height="4" rx="2" fill="${c}"/>`).join('');
const miniShield = (x, y, s, fill = P.leaf400) =>
  `<g transform="translate(${x} ${y}) scale(${s})"><path d="M0-14 12-9v9C12 8 7 13 0 16-7 13-12 8-12 0v-9Z" fill="${fill}"/><path d="m-5 1 3.5 3.5L5-2.5" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></g>`;

const heroCustomer = () => svg(320, 200,
  `<circle cx="210" cy="96" r="84" fill="${P.leaf100}"/>` + ground(170, 178, 120, 0.1) +
  card(118, 44, 132, 120, -6) + lines(138, 70, [60, 86, 70]) + miniShield(224, 66, 1.3) +
  `<rect x="138" y="112" width="92" height="30" rx="10" fill="${P.forest700}"/><rect x="148" y="123" width="40" height="5" rx="2.5" fill="${P.leaf300}"/>` +
  `<g transform="translate(-4 34) scale(.8)">${pathyBody('wave')}</g>` +
  sparkle(286, 40, 7) + sparkle(270, 160, 4, P.leaf400),
  pathyDefs(), 'Nasabah dengan polis aktif');

const heroOperator = () => svg(320, 200,
  ground(160, 180, 130, 0.1) + card(36, 30, 248, 140, 0, P.mist) +
  [0, 1, 2].map((i) => `<rect x="56" y="${52 + i * 36}" width="148" height="26" rx="9" fill="${P.paper}"/>` + lines(68, 61 + i * 36, [70 - i * 14], P.line) +
    `<rect x="${160 - i * 6}" y="${59 + i * 36}" width="${34 + i * 6}" height="12" rx="6" fill="${[P.leaf100, P.sunLight, P.leaf100][i]}"/>`).join('') +
  `<rect x="214" y="52" width="52" height="98" rx="12" fill="${P.forest700}"/>` +
  [0, 1, 2].map((i) => `<rect x="${224 + i * 12}" y="${126 - [26, 44, 34][i]}" width="8" height="${[26, 44, 34][i]}" rx="4" fill="${[P.leaf300, P.leaf400, P.sun][i]}"/>`).join('') +
  miniShield(240, 68, 0.9, P.leaf300) + sparkle(296, 30, 6) + sparkle(24, 150, 4, P.leaf400),
  '', 'Operator memproses antrean pesanan');

const heroAdmin = () => svg(320, 200,
  `<circle cx="160" cy="98" r="80" fill="${P.leaf100}"/>` + ground(160, 180, 110, 0.1) +
  card(70, 40, 180, 120) +
  `<path d="M92 132 124 104 150 118 186 80 228 96" stroke="${P.forest700}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>` +
  `<path d="M92 132 124 104 150 118 186 80 228 96V146H92Z" fill="${P.leaf400}" opacity=".22"/>` +
  [[124, 104], [150, 118], [186, 80]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="5" fill="${P.paper}" stroke="${P.forest700}" stroke-width="3"/>`).join('') +
  lines(92, 56, [54, 34], P.line) + miniShield(226, 62, 1.1) +
  `<circle cx="262" cy="132" r="18" fill="${P.sun}"/><path d="M256 132h12M262 126v12" stroke="${P.paper}" stroke-width="3.6" stroke-linecap="round"/>` +
  sparkle(52, 52, 6) + sparkle(276, 46, 4, P.leaf400),
  '', 'Admin memantau kinerja platform');

const write = (rel, content) => {
  const p = join(ROOT, rel);
  mkdirSync(dirname(p), { recursive: true });
  writeFileSync(p, content);
  return rel;
};

const out = [
  ...['wave', 'think', 'celebrate', 'search', 'oops'].map((m) => write(`mascot/pathy-${m}.svg`, pathy(m))),
  write('brand/customer-hero.svg', heroCustomer()),
  write('brand/operator-hero.svg', heroOperator()),
  write('brand/admin-hero.svg', heroAdmin()),
];
console.log(`wrote ${out.length} files:\n  ${out.join('\n  ')}`);
