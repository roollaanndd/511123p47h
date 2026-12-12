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
   Badan = perisai hijau hutan (dua belahan untuk kedalaman), tunas daun di
   kepala, wajah sederhana. Kanvas 160×160, pusat badan (80, 88).          */

const BODY = 'M80 34L118 48V82C118 108 101 126 80 134C59 126 42 108 42 82V48Z';
const BODY_HALF = 'M80 34L118 48V82C118 108 101 126 80 134Z';

const sprout = () =>
  `<path d="M80 36C80 28 79 22 76 16" stroke="${P.forest700}" stroke-width="3" stroke-linecap="round"/>` +
  leafShape(77, 20, -150, 0.9, P.leaf400) + leafShape(78, 24, -35, 0.75, P.leaf500);

const face = (mood) => {
  const eyes = {
    happy: `<path d="M64 80q4-5 8 0M88 80q4-5 8 0" stroke="${P.paper}" stroke-width="3.2" stroke-linecap="round"/>`,
    open: `<ellipse cx="68" cy="80" rx="4.2" ry="5.2" fill="${P.paper}"/><ellipse cx="92" cy="80" rx="4.2" ry="5.2" fill="${P.paper}"/>` +
      `<circle cx="69.5" cy="81" r="2.2" fill="${P.ink}"/><circle cx="93.5" cy="81" r="2.2" fill="${P.ink}"/>`,
    up: `<ellipse cx="68" cy="79" rx="4.2" ry="5.2" fill="${P.paper}"/><ellipse cx="92" cy="79" rx="4.2" ry="5.2" fill="${P.paper}"/>` +
      `<circle cx="70" cy="76.5" r="2.2" fill="${P.ink}"/><circle cx="94" cy="76.5" r="2.2" fill="${P.ink}"/>`,
  }[mood === 'think' ? 'up' : mood === 'celebrate' || mood === 'wave' ? 'happy' : 'open'];
  const mouth = {
    wave: `<path d="M72 92q8 8 16 0" stroke="${P.paper}" stroke-width="3" stroke-linecap="round"/>`,
    celebrate: `<path d="M71 90h18q-1 11-9 11t-9-11Z" fill="${P.paper}"/><path d="M75 96q5 3 10 0" stroke="${P.clay}" stroke-width="2.4" stroke-linecap="round"/>`,
    think: `<path d="M74 95q6-3 12 0" stroke="${P.paper}" stroke-width="3" stroke-linecap="round"/>`,
    search: `<path d="M74 93q6 5 12 0" stroke="${P.paper}" stroke-width="3" stroke-linecap="round"/>`,
    oops: `<path d="M73 97q7-7 14 0" stroke="${P.paper}" stroke-width="3" stroke-linecap="round"/>`,
  }[mood];
  const cheeks = `<ellipse cx="60" cy="90" rx="4.5" ry="2.6" fill="${P.clayLight}" opacity=".55"/><ellipse cx="100" cy="90" rx="4.5" ry="2.6" fill="${P.clayLight}" opacity=".55"/>`;
  return eyes + mouth + (mood === 'oops' ? '' : cheeks);
};

// Lengan: kapsul daun dari sisi badan. `a` = sudut dalam derajat.
const arm = (side, a) => {
  const x = side < 0 ? 46 : 114, y = 92;
  return `<g transform="translate(${x} ${y}) rotate(${a})"><rect x="-5" y="-24" width="10" height="26" rx="5" fill="${P.forest700}"/><circle cx="0" cy="-24" r="6.5" fill="${P.leaf400}"/></g>`;
};

const pathy = (mood) => {
  let pre = '', post = '';
  if (mood === 'wave') { pre += arm(-1, -28); post += arm(1, 40) + `<path d="M132 48q6 4 6 11M138 42q9 6 9 17" stroke="${P.leaf400}" stroke-width="2.4" stroke-linecap="round"/>`; }
  if (mood === 'celebrate') {
    pre += arm(-1, -40) + arm(1, 40);
    post += sparkle(26, 40, 7) + sparkle(136, 34, 6, P.leaf400) + sparkle(140, 92, 4, P.sun) + sparkle(20, 98, 4, P.leaf300) +
      `<rect x="34" y="20" width="6" height="10" rx="2" fill="${P.clay}" transform="rotate(-24 37 25)"/><rect x="118" y="16" width="6" height="10" rx="2" fill="${P.sun}" transform="rotate(28 121 21)"/><circle cx="112" cy="60" r="3" fill="${P.jade}"/>`;
  }
  if (mood === 'think') {
    pre += arm(-1, 200);
    post += `<g transform="translate(116 100) rotate(-150)"><rect x="-5" y="-20" width="10" height="22" rx="5" fill="${P.forest700}"/><circle cx="0" cy="-20" r="6.5" fill="${P.leaf400}"/></g>` +
      `<circle cx="126" cy="58" r="4" fill="${P.leaf100}" stroke="${P.leaf400}" stroke-width="2"/><circle cx="136" cy="44" r="6" fill="${P.leaf100}" stroke="${P.leaf400}" stroke-width="2"/>` +
      `<rect x="122" y="10" width="34" height="24" rx="12" fill="${P.paper}" stroke="${P.leaf400}" stroke-width="2"/>` +
      [131, 139, 147].map((cx) => `<circle cx="${cx}" cy="22" r="2.4" fill="${P.forest700}"/>`).join('');
  }
  if (mood === 'search') {
    pre += arm(-1, 200);
    post += `<g transform="translate(114 96) rotate(-60)"><rect x="-5" y="-22" width="10" height="24" rx="5" fill="${P.forest700}"/></g>` +
      `<path d="M128 92l14 14" stroke="${P.inkSoft}" stroke-width="6" stroke-linecap="round"/>` +
      `<circle cx="122" cy="84" r="14" fill="${P.paper}" fill-opacity=".55" stroke="${P.sunDeep}" stroke-width="5"/>` +
      `<path d="M114 80a9 9 0 0 1 8-6" stroke="${P.paper}" stroke-width="2.4" stroke-linecap="round"/><circle cx="133" cy="91" r="6.5" fill="${P.leaf400}"/>`;
  }
  if (mood === 'oops') {
    pre += arm(-1, 210) + arm(1, 150);
    post += `<path d="M114 52c-4 6-4 10 0 11 4-1 4-5 0-11Z" fill="${P.jadeLight}"/>` +
      `<path d="M30 42l8 8M38 42l-8 8" stroke="${P.clay}" stroke-width="3" stroke-linecap="round"/>`;
  }
  const body = `<path d="${BODY}" fill="url(#pb)"/><path d="${BODY_HALF}" fill="${P.forest800}" opacity=".45"/>` +
    `<path d="${BODY}" stroke="${P.paper}" stroke-opacity=".45" stroke-width="2"/>` +
    `<path d="M50 54 76 44" stroke="${P.paper}" stroke-width="3" stroke-linecap="round" opacity=".35"/>`;
  return svg(160, 160, ground(80, 146, 40) + pre + sprout() + body + face(mood) + post,
    lin('pb', P.forest600, P.forest900), `Pathy, maskot SurePath (${mood})`);
};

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
  `<g transform="translate(-4 34) scale(.8)">${pathy('wave').replace(/<\/?svg[^>]*>|<title>.*?<\/title>|<defs>.*?<\/defs>/g, '')}</g>` +
  sparkle(286, 40, 7) + sparkle(270, 160, 4, P.leaf400),
  lin('pb', P.forest600, P.forest900), 'Nasabah dengan polis aktif');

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
