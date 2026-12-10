// Ilustrasi Apps Mitra (v2.15.0) — sumber tunggal untuk public/art/agent/*.svg.
//
// Jalankan: `node scripts/art/build-agent-art.mjs` lalu commit hasil SVG-nya.
// Semua aset digambar dari primitif yang sama (bayangan tanah, daun, koin,
// perisai, kilau) supaya satu keluarga: bentuk membulat, tiga nada per objek
// untuk kedalaman, satu aksen hangat (sun). Tanpa biru — lihat
// docs/design/AGENT_VISUAL_REFRESH.md.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '../../public/art/agent');

export const P = {
  forest900: '#0F4724', forest800: '#135A2D', forest700: '#187038', forest600: '#2B8040',
  leaf500: '#7DB843', leaf400: '#8DC63F', leaf300: '#B9DD8A', leaf100: '#E1F0D6',
  sun: '#F5B335', sunDeep: '#D98E0B', sunLight: '#FFE3A3',
  clay: '#E2704A', clayDeep: '#B5502E', clayLight: '#F7B59A',
  jade: '#149080', jadeDeep: '#0B6B5F', jadeLight: '#9ED9CD',
  plum: '#7A4EA3', plumDeep: '#553178', plumLight: '#C9AEE3',
  ink: '#1F2A24', inkSoft: '#3B4A41', paper: '#FFFFFF', paper2: '#F1F5F0', line: '#D5E2D6',
  skin: '#F1C7A1', skinDeep: '#C98D62', glass: '#E6F2EA',
};

const svg = (w, h, body, defs = '') =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" fill="none">` +
  (defs ? `<defs>${defs}</defs>` : '') + body + '</svg>\n';

const lin = (id, a, b, x2 = 0, y2 = 1) =>
  `<linearGradient id="${id}" x1="0" y1="0" x2="${x2}" y2="${y2}"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`;

const ground = (cx, cy, rx, o = 0.16) => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${Math.max(3, rx * 0.12)}" fill="${P.forest900}" opacity="${o}"/>`;

const leaf = (x, y, rot, s = 1, fill = P.leaf500, rib = P.forest600) =>
  `<g transform="translate(${x} ${y}) rotate(${rot}) scale(${s})"><path d="M0 0C5-8 15-9 22 0C15 6 5 6 0 0Z" fill="${fill}"/><path d="M2 0H18" stroke="${rib}" stroke-width="1.2" stroke-linecap="round" opacity=".55"/></g>`;

const sprig = (x, y, s = 1, flip = false) =>
  `<g transform="translate(${x} ${y}) scale(${flip ? -s : s} ${s})"><path d="M0 0C2-10 2-20-2-30" stroke="${P.forest600}" stroke-width="2" stroke-linecap="round"/>` +
  leaf(0, -9, -40, 0.8) + leaf(0, -18, -140, 0.75, P.leaf400) + leaf(-1, -26, -60, 0.65, P.leaf300) + '</g>';

const coin = (x, y, r = 9) =>
  `<g><circle cx="${x}" cy="${y + r * 0.18}" r="${r}" fill="${P.sunDeep}"/><circle cx="${x}" cy="${y}" r="${r}" fill="${P.sun}"/>` +
  `<circle cx="${x}" cy="${y}" r="${r * 0.62}" stroke="${P.sunDeep}" stroke-width="${r * 0.14}" opacity=".55"/>` +
  `<path d="M${x - r * 0.45} ${y - r * 0.5}a${r * 0.7} ${r * 0.7} 0 0 1 ${r * 0.6}-${r * 0.3}" stroke="#fff" stroke-width="${r * 0.16}" stroke-linecap="round" opacity=".75"/></g>`;

const sparkle = (x, y, s = 6, fill = P.sun) =>
  `<path d="M${x} ${y - s}C${x + s * 0.18} ${y - s * 0.18} ${x + s * 0.18} ${y - s * 0.18} ${x + s} ${y}C${x + s * 0.18} ${y + s * 0.18} ${x + s * 0.18} ${y + s * 0.18} ${x} ${y + s}C${x - s * 0.18} ${y + s * 0.18} ${x - s * 0.18} ${y + s * 0.18} ${x - s} ${y}C${x - s * 0.18} ${y - s * 0.18} ${x - s * 0.18} ${y - s * 0.18} ${x} ${y - s}Z" fill="${fill}"/>`;

// Perisai berukuran tinggi `h`, sudut kiri-atas di (x,y). Dua belahan untuk kesan 3D.
const shield = (x, y, h, light, dark, mark = 'check') => {
  const w = h * 0.84, cx = x + w / 2;
  const outline = `M${cx} ${y}L${x + w} ${y + h * 0.17}V${y + h * 0.46}C${x + w} ${y + h * 0.74} ${cx + w * 0.22} ${y + h * 0.92} ${cx} ${y + h}C${cx - w * 0.22} ${y + h * 0.92} ${x} ${y + h * 0.74} ${x} ${y + h * 0.46}V${y + h * 0.17}Z`;
  const half = `M${cx} ${y}L${x + w} ${y + h * 0.17}V${y + h * 0.46}C${x + w} ${y + h * 0.74} ${cx + w * 0.22} ${y + h * 0.92} ${cx} ${y + h}Z`;
  const k = h / 40;
  const marks = {
    check: `<path d="M${cx - 7 * k} ${y + h * 0.5}l${5 * k} ${5 * k} ${9 * k}-${10 * k}" stroke="#fff" stroke-width="${3.2 * k}" stroke-linecap="round" stroke-linejoin="round"/>`,
    heart: `<path d="M${cx} ${y + h * 0.68}C${cx - 10 * k} ${y + h * 0.6} ${cx - 11 * k} ${y + h * 0.38} ${cx - 5 * k} ${y + h * 0.34}C${cx - 2.5 * k} ${y + h * 0.32} ${cx - 0.5 * k} ${y + h * 0.36} ${cx} ${y + h * 0.4}C${cx + 0.5 * k} ${y + h * 0.36} ${cx + 2.5 * k} ${y + h * 0.32} ${cx + 5 * k} ${y + h * 0.34}C${cx + 11 * k} ${y + h * 0.38} ${cx + 10 * k} ${y + h * 0.6} ${cx} ${y + h * 0.68}Z" fill="#fff"/>`,
    plus: `<path d="M${cx} ${y + h * 0.32}v${h * 0.32}M${cx - h * 0.16} ${y + h * 0.48}h${h * 0.32}" stroke="#fff" stroke-width="${3.4 * k}" stroke-linecap="round"/>`,
  };
  return `<path d="${outline}" fill="${light}"/><path d="${half}" fill="${dark}" opacity=".9"/>` +
    `<path d="${outline}" stroke="#fff" stroke-opacity=".55" stroke-width="${1.4 * k}"/>` + marks[mark];
};

const textLines = (x, y, widths, gap = 7, color = P.line, h = 3.4) =>
  widths.map((w, i) => `<rect x="${x}" y="${y + i * gap}" width="${w}" height="${h}" rx="${h / 2}" fill="${color}"/>`).join('');

/* ═══ PRODUK (120×120) — untuk rel "Jual sekarang" ═══════════════════════ */

const productCar = () => svg(120, 120,
  ground(60, 100, 44) +
  `<path d="M28 63 39 45c1.6-2.6 3.7-4 6.8-4h26c3.1 0 5.4 1.4 7 4l11.6 18Z" fill="${P.forest800}"/>` +
  `<path d="M36 62 44.6 48c.8-1.3 1.8-1.9 3.2-1.9H58V62Z" fill="url(#win)"/>` +
  `<path d="M62 46.1h10.6c1.5 0 2.7.6 3.5 1.9L85 62H62Z" fill="url(#win)"/>` +
  `<path d="M42 58 52 46.5h3.5L45.6 58Z" fill="#fff" opacity=".7"/>` +
  `<rect x="13" y="60" width="94" height="28" rx="12" fill="url(#body)"/>` +
  `<rect x="18" y="64" width="84" height="4" rx="2" fill="#fff" opacity=".28"/>` +
  `<path d="M17 78h86" stroke="${P.forest900}" stroke-width="2" stroke-linecap="round" opacity=".35"/>` +
  `<rect x="100" y="68" width="7" height="6" rx="3" fill="${P.sunLight}"/><rect x="13" y="68" width="5" height="7" rx="2.5" fill="${P.clay}"/>` +
  `<rect x="54" y="70" width="9" height="2.6" rx="1.3" fill="${P.forest900}" opacity=".45"/>` +
  [36, 84].map(cx => `<circle cx="${cx}" cy="88" r="12" fill="${P.ink}"/><circle cx="${cx}" cy="88" r="6" fill="#C9D3CC"/><circle cx="${cx}" cy="88" r="2.2" fill="${P.inkSoft}"/>`).join('') +
  shield(84, 14, 28, P.leaf400, P.leaf500) + sparkle(24, 34, 6) + sparkle(14, 48, 3.2, P.leaf300),
  lin('body', P.forest600, P.forest700) + lin('win', '#F4FAF5', '#D8EADB'));

const productMotor = () => svg(120, 120,
  ground(60, 101, 46) +
  `<path d="M74 40h17" stroke="${P.ink}" stroke-width="4.5" stroke-linecap="round"/><path d="M82 41 86 30h5" stroke="${P.inkSoft}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>` +
  `<path d="M70 44h14l6 44H74Z" fill="url(#shieldf)"/>` +
  `<path d="M24 80c0-12 9-20 22-20h16c6 0 9 4 10 9l2 13H28c-2.3 0-4-.8-4-2Z" fill="url(#bodyb)"/>` +
  `<rect x="30" y="52" width="30" height="9" rx="4.5" fill="${P.ink}"/><rect x="33" y="53.5" width="20" height="2.4" rx="1.2" fill="#fff" opacity=".25"/>` +
  `<rect x="50" y="80" width="30" height="7" rx="3.5" fill="${P.sunDeep}"/>` +
  `<circle cx="88" cy="50" r="5" fill="${P.sunLight}" stroke="${P.sunDeep}" stroke-width="2"/>` +
  `<path d="M30 66c6-4 14-5 22-4" stroke="#fff" stroke-width="2.4" stroke-linecap="round" opacity=".45"/>` +
  [34, 86].map(cx => `<circle cx="${cx}" cy="89" r="12" fill="${P.ink}"/><circle cx="${cx}" cy="89" r="5.6" fill="#C9D3CC"/><circle cx="${cx}" cy="89" r="2" fill="${P.inkSoft}"/>`).join('') +
  `<path d="M74 78a14 14 0 0 1 24 4" stroke="${P.sunDeep}" stroke-width="5" stroke-linecap="round"/>` +
  shield(14, 16, 28, P.forest600, P.forest700) + sparkle(100, 24, 6, P.leaf400) + sparkle(56, 28, 3.4),
  lin('bodyb', P.sun, P.sunDeep) + lin('shieldf', P.sun, P.sunDeep));

const productTravel = () => svg(120, 120,
  ground(58, 101, 36) +
  `<path d="M24 40C38 22 64 16 84 22" stroke="${P.jadeLight}" stroke-width="2.4" stroke-dasharray="4 5" stroke-linecap="round"/>` +
  `<path d="M48 46v-9a5 5 0 0 1 5-5h12a5 5 0 0 1 5 5v9" stroke="${P.jadeDeep}" stroke-width="4.5" stroke-linecap="round"/>` +
  `<rect x="32" y="44" width="54" height="52" rx="10" fill="url(#case)"/>` +
  `<rect x="32" y="44" width="12" height="52" rx="6" fill="${P.jadeDeep}" opacity=".35"/>` +
  `<rect x="51" y="44" width="5" height="52" fill="${P.jadeDeep}" opacity=".55"/><rect x="68" y="44" width="5" height="52" fill="${P.jadeDeep}" opacity=".55"/>` +
  `<rect x="36" y="48" width="46" height="4" rx="2" fill="#fff" opacity=".3"/>` +
  `<circle cx="78" cy="62" r="7" fill="${P.sun}"/><path d="m75 62 2 2 4-4" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>` +
  `<rect x="58" y="76" width="16" height="10" rx="2" fill="${P.clayLight}" transform="rotate(-10 66 81)"/>` +
  `<circle cx="42" cy="98" r="3.6" fill="${P.ink}"/><circle cx="76" cy="98" r="3.6" fill="${P.ink}"/>` +
  `<g transform="translate(78 10) rotate(12)"><path d="M0 14 34 0 22 30 15 19Z" fill="#fff"/><path d="M15 19 34 0 10 16Z" fill="${P.glass}"/><path d="M0 14 34 0 22 30 15 19Z" stroke="${P.jadeDeep}" stroke-width="1.8" stroke-linejoin="round"/><path d="M15 19 34 0" stroke="${P.jadeDeep}" stroke-width="1.6"/></g>` +
  sparkle(20, 64, 5, P.leaf400) + sprig(98, 100, 0.8),
  lin('case', P.jade, P.jadeDeep));

const productPA = () => svg(120, 120,
  ground(60, 102, 34) +
  `<circle cx="60" cy="58" r="40" fill="${P.clayLight}" opacity=".35"/>` +
  shield(36, 20, 74, P.clay, P.clayDeep, 'heart') +
  `<g transform="translate(70 70) rotate(-38)"><rect x="0" y="0" width="38" height="14" rx="7" fill="${P.sunLight}"/><rect x="13" y="0" width="12" height="14" fill="${P.sun}"/>` +
  [0, 1, 2, 3].map(i => `<circle cx="${16 + (i % 2) * 6}" cy="${4.5 + Math.floor(i / 2) * 5}" r="1" fill="${P.sunDeep}"/>`).join('') + '</g>' +
  sparkle(24, 28, 6) + sparkle(98, 26, 3.6, P.leaf400) + sprig(22, 100, 0.75, true),
  '');

const productGadget = () => svg(120, 120,
  ground(60, 103, 30) +
  `<rect x="38" y="16" width="44" height="82" rx="10" fill="${P.plumDeep}"/>` +
  `<rect x="42" y="16" width="40" height="82" rx="10" fill="${P.plum}"/>` +
  `<rect x="46" y="23" width="32" height="66" rx="6" fill="url(#scr)"/>` +
  `<rect x="56" y="26" width="12" height="3" rx="1.5" fill="${P.plumDeep}"/>` +
  shield(52, 38, 22, 'rgba(255,255,255,.95)', 'rgba(255,255,255,.75)') +
  `<path d="M57.5 50l3.5 3.5 6-6.5" stroke="${P.plum}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>` +
  textLines(52, 68, [20, 14], 6, 'rgba(255,255,255,.55)', 3) +
  `<path d="M48 26 64 26 52 86 48 86Z" fill="#fff" opacity=".08"/>` +
  `<rect x="84" y="60" width="18" height="24" rx="6" fill="${P.ink}"/><rect x="86.5" y="63" width="13" height="18" rx="4" fill="${P.sunLight}"/><path d="M90 72h6" stroke="${P.sunDeep}" stroke-width="2" stroke-linecap="round"/>` +
  `<rect x="89" y="54" width="8" height="7" rx="2" fill="${P.inkSoft}"/><rect x="89" y="83" width="8" height="7" rx="2" fill="${P.inkSoft}"/>` +
  sparkle(26, 30, 6) + sparkle(24, 58, 3.2, P.plumLight) + coin(26, 86, 8),
  lin('scr', P.plumLight, P.plum));

const productLife = () => svg(120, 120,
  ground(60, 102, 38) +
  `<circle cx="60" cy="64" r="40" fill="${P.leaf300}" opacity=".35"/>` +
  `<path d="M58.6 6h2.8v6h-2.8Z" fill="${P.ink}"/>` +
  `<path d="M20 44C20 22 40 10 60 10s40 12 40 34Q90 38 80 44 70 38 60 44 50 38 40 44 30 38 20 44Z" fill="url(#umb)"/>` +
  `<path d="M60 10C50 18 46 30 40 44M60 10c10 8 14 20 20 34" stroke="${P.forest700}" stroke-opacity=".35" stroke-width="1.6"/>` +
  `<path d="M28 34c4-10 12-16 22-19" stroke="#fff" stroke-width="2.4" stroke-linecap="round" opacity=".45"/>` +
  person(50, 46, 0.82, P.forest600, P.forest800) +
  person(78, 62, 0.56, P.sun, P.sunDeep, P.inkSoft) +
  `<path d="M96 70c-5-2.8-6.6-6-5-8.4 1.3-1.9 3.8-1.7 5 .4 1.2-2.1 3.7-2.3 5-.4 1.6 2.4 0 5.6-5 8.4Z" fill="${P.clay}"/>` +
  sparkle(16, 62, 5) + sprig(22, 102, 0.75, true),
  lin('umb', P.leaf400, P.leaf500));

/* ═══ HERO LAYAR (160×128) — kartu kepala tiap layar ══════════════════════ */

const doc = (x, y, w, h, fill = '#fff', fold = true) =>
  `<path d="M${x + 6} ${y}H${x + w - (fold ? 12 : 6)}L${x + w} ${y + (fold ? 12 : 0)}V${y + h - 6}a6 6 0 0 1-6 6H${x + 6}a6 6 0 0 1-6-6V${y + 6}a6 6 0 0 1 6-6Z" fill="${fill}"/>` +
  (fold ? `<path d="M${x + w - 12} ${y}V${y + 7}a5 5 0 0 0 5 5H${x + w}Z" fill="${P.line}"/>` : '');

const heroPolicy = () => svg(160, 128,
  ground(80, 116, 52, 0.18) +
  `<g transform="rotate(-9 64 64)">${doc(36, 22, 58, 76, P.leaf100, false)}</g>` +
  doc(52, 18, 60, 82) +
  `<rect x="60" y="30" width="22" height="5" rx="2.5" fill="${P.forest700}"/>` +
  textLines(60, 44, [40, 34, 40, 26], 8) +
  `<rect x="60" y="80" width="18" height="6" rx="3" fill="${P.sunLight}"/>` +
  shield(96, 58, 44, P.leaf400, P.forest600) +
  coin(30, 34, 9) + sparkle(130, 28, 6) + sprig(30, 114, 0.9, true) + sparkle(146, 54, 3.4, '#fff'),
  '');

const person = (cx, top, s, shirt, shirtDark, hair = P.ink, skin = P.skin) =>
  `<g transform="translate(${cx} ${top}) scale(${s})"><path d="M-26 62c0-18 12-28 26-28s26 10 26 28v4h-52Z" fill="${shirt}"/>` +
  `<path d="M0 34c14 0 26 10 26 28v4H0Z" fill="${shirtDark}" opacity=".55"/>` +
  `<path d="M-7 33 0 44 7 33Z" fill="#fff" opacity=".9"/>` +
  `<rect x="-6" y="22" width="12" height="13" rx="5" fill="${P.skinDeep}"/>` +
  `<circle cx="0" cy="14" r="14" fill="${skin}"/><path d="M-14 13C-14 2-7-3 1-3s14 6 13 15C10 6 4 4-3 6c-5 1.6-8 4.5-11 7Z" fill="${hair}"/></g>`;

const heroClients = () => svg(160, 128,
  ground(80, 118, 54, 0.18) +
  person(98, 30, 1.05, P.sun, P.sunDeep, P.inkSoft) +
  person(62, 44, 1.15, P.forest600, P.forest800, P.ink, '#E9B98F') +
  `<g transform="translate(112 10)"><path d="M0 8a8 8 0 0 1 8-8h20a8 8 0 0 1 8 8v12a8 8 0 0 1-8 8H14l-8 7v-7.6A8 8 0 0 1 0 20Z" fill="#fff"/>` +
  `<path d="M18 22c-6-3.4-8-7-6-10 1.6-2.3 4.6-2 6 .5 1.4-2.5 4.4-2.8 6-.5 2 3 0 6.6-6 10Z" fill="${P.clay}"/></g>` +
  `<g transform="translate(18 76) rotate(-8)"><rect width="40" height="26" rx="6" fill="#fff"/><circle cx="11" cy="11" r="5.4" fill="${P.leaf300}"/>${textLines(20, 8, [14, 10], 6)}<rect x="6" y="19" width="28" height="3" rx="1.5" fill="${P.line}"/></g>` +
  sparkle(28, 26, 6) + sparkle(146, 62, 3.6, '#fff'),
  '');

const heroClaims = () => svg(160, 128,
  ground(80, 117, 50, 0.18) +
  `<rect x="40" y="18" width="62" height="88" rx="10" fill="#fff"/>` +
  `<rect x="58" y="12" width="26" height="12" rx="5" fill="${P.ink}"/><circle cx="71" cy="14.5" r="2.2" fill="${P.inkSoft}"/>` +
  [0, 1, 2].map(i => `<circle cx="52" cy="${40 + i * 17}" r="5.5" fill="${i < 2 ? P.leaf400 : P.line}"/>` +
    (i < 2 ? `<path d="m49.6 ${40 + i * 17}1.8 1.8 3.4-3.6" stroke="#fff" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>` : '') +
    textLines(62, 38 + i * 17, [30], 0)).join('') +
  shield(90, 54, 50, P.clay, P.clayDeep, 'plus') +
  sparkle(28, 30, 6) + sprig(28, 114, 0.85, true) + sparkle(140, 34, 4, '#fff'),
  '');

const heroRenewals = () => svg(160, 128,
  ground(80, 117, 50, 0.18) +
  `<path d="M38 64a42 42 0 0 1 70-31" stroke="${P.leaf400}" stroke-width="6" stroke-linecap="round"/><path d="m108 22 1 13-13 1" stroke="${P.leaf400}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>` +
  `<path d="M122 64a42 42 0 0 1-70 31" stroke="${P.forest600}" stroke-width="6" stroke-linecap="round"/><path d="m52 106-1-13 13-1" stroke="${P.forest600}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>` +
  `<rect x="50" y="36" width="60" height="56" rx="10" fill="#fff"/>` +
  `<path d="M50 46a10 10 0 0 1 10-10h40a10 10 0 0 1 10 10v6H50Z" fill="${P.sun}"/>` +
  `<rect x="62" y="30" width="5" height="12" rx="2.5" fill="${P.ink}"/><rect x="93" y="30" width="5" height="12" rx="2.5" fill="${P.ink}"/>` +
  [0, 1, 2, 3].flatMap(c => [0, 1, 2].map(r => `<rect x="${58 + c * 12}" y="${58 + r * 10}" width="7" height="6" rx="2" fill="${c === 2 && r === 1 ? P.clay : P.line}"/>`)).join('') +
  coin(124, 96, 10) + sparkle(30, 30, 6) + sparkle(134, 46, 3.4, '#fff'),
  '');

const avatar = (cx, cy, r, bg, shirt) =>
  `<circle cx="${cx}" cy="${cy}" r="${r + 3}" fill="#fff"/><circle cx="${cx}" cy="${cy}" r="${r}" fill="${bg}"/>` +
  `<circle cx="${cx}" cy="${cy - r * 0.2}" r="${r * 0.36}" fill="${P.skin}"/><path d="M${cx - r * 0.6} ${cy + r * 0.72}c0-${r * 0.5} ${r * 0.3}-${r * 0.6} ${r * 0.6}-${r * 0.6}s${r * 0.6} ${r * 0.1} ${r * 0.6} ${r * 0.6}" fill="${shirt}"/>`;

const heroNetwork = () => svg(160, 128,
  `<path d="M0 112C30 92 60 90 84 98s52 6 76-8v38H0Z" fill="${P.leaf300}" opacity=".55"/>` +
  `<path d="M0 120c34-14 66-14 96-6s46 4 64-4v18H0Z" fill="${P.leaf400}" opacity=".7"/>` +
  `<path d="M80 50 40 84M80 50l42 34M40 84h82" stroke="#fff" stroke-width="3" stroke-dasharray="5 5" stroke-linecap="round" opacity=".9"/>` +
  avatar(80, 46, 20, P.forest600, '#fff') + avatar(40, 84, 14, P.jade, '#fff') + avatar(122, 84, 14, P.sun, '#fff') +
  coin(120, 30, 8) + sparkle(36, 36, 6) + sparkle(142, 58, 3.4, '#fff'),
  '');

const heroEndorse = () => svg(160, 128,
  ground(78, 117, 48, 0.18) +
  doc(42, 16, 62, 90) +
  `<rect x="51" y="30" width="26" height="5" rx="2.5" fill="${P.plum}"/>` + textLines(51, 44, [44, 38, 44, 30], 8) +
  `<path d="M51 86c6-6 10 4 15-2s9 2 13-1" stroke="${P.plum}" stroke-width="2.4" stroke-linecap="round"/>` +
  `<g transform="translate(116 30) rotate(38)"><rect x="-6" y="0" width="12" height="60" rx="4" fill="${P.sun}"/><rect x="-6" y="0" width="5" height="60" rx="2.5" fill="${P.sunDeep}" opacity=".5"/>` +
  `<rect x="-6" y="-4" width="12" height="10" rx="3" fill="${P.ink}"/><path d="M-6 60h12L0 74Z" fill="${P.sunLight}"/><path d="M-2 68h4L0 74Z" fill="${P.ink}"/></g>` +
  sparkle(30, 34, 6, P.plumLight) + sparkle(136, 96, 4, P.sun) + sprig(30, 114, 0.85, true),
  '');

const heroRank = () => svg(160, 128,
  ground(80, 118, 56, 0.2) +
  `<rect x="30" y="76" width="34" height="38" rx="6" fill="#E9EFEA"/><rect x="63" y="60" width="34" height="54" rx="6" fill="#fff"/><rect x="96" y="86" width="34" height="28" rx="6" fill="#DCE6DE"/>` +
  `<text x="47" y="100" text-anchor="middle" font-family="Inter,Arial,sans-serif" font-weight="800" font-size="16" fill="${P.forest600}">2</text>` +
  `<text x="80" y="92" text-anchor="middle" font-family="Inter,Arial,sans-serif" font-weight="800" font-size="20" fill="${P.forest700}">1</text>` +
  `<text x="113" y="106" text-anchor="middle" font-family="Inter,Arial,sans-serif" font-weight="800" font-size="14" fill="${P.forest600}">3</text>` +
  `<path d="M66 18h28v10c0 9-6 16-14 16s-14-7-14-16Z" fill="url(#cup)"/>` +
  `<path d="M66 22h-6a6 6 0 0 0 6 10M94 22h6a6 6 0 0 1-6 10" stroke="${P.sunDeep}" stroke-width="3" stroke-linecap="round"/>` +
  `<rect x="76" y="44" width="8" height="8" fill="${P.sunDeep}"/><rect x="70" y="51" width="20" height="7" rx="3" fill="${P.forest700}"/>` +
  `<path d="M72 22c0 6 1 10 4 13" stroke="#fff" stroke-width="2.4" stroke-linecap="round" opacity=".6"/>` +
  sparkle(48, 30, 7) + sparkle(116, 40, 5, P.sunLight) + sparkle(128, 18, 3.4, '#fff') + sparkle(36, 56, 3.4, '#fff'),
  lin('cup', P.sunLight, P.sun));

const heroWallet = () => svg(160, 128,
  ground(78, 117, 52, 0.18) +
  `<rect x="50" y="26" width="58" height="38" rx="6" fill="${P.leaf400}" transform="rotate(-10 79 45)"/>` +
  `<rect x="54" y="34" width="54" height="5" fill="${P.forest600}" opacity=".5" transform="rotate(-10 79 45)"/>` +
  `<rect x="30" y="44" width="92" height="62" rx="14" fill="url(#wal)"/>` +
  `<rect x="34" y="48" width="84" height="4" rx="2" fill="#fff" opacity=".22"/>` +
  `<path d="M90 64h32v24H90a12 12 0 0 1 0-24Z" fill="${P.forest800}"/><circle cx="93" cy="76" r="5" fill="${P.sun}"/>` +
  coin(130, 40, 11) + coin(118, 18, 7) + coin(28, 98, 8) + sparkle(36, 30, 6, P.leaf300) + sparkle(146, 72, 3.4, '#fff'),
  lin('wal', P.forest600, P.forest800));

const heroQuote = () => svg(160, 128,
  ground(74, 117, 46, 0.18) +
  doc(36, 22, 62, 86) +
  `<rect x="45" y="36" width="24" height="5" rx="2.5" fill="${P.jade}"/>` + textLines(45, 50, [44, 36, 44], 8) +
  `<g transform="translate(44 76)"><rect width="40" height="18" rx="9" fill="${P.sunLight}"/><text x="20" y="13" text-anchor="middle" font-family="Inter,Arial,sans-serif" font-weight="800" font-size="10" fill="${P.sunDeep}">Rp</text></g>` +
  `<path d="M100 76C116 72 124 60 128 44" stroke="#fff" stroke-width="2.4" stroke-dasharray="4 5" stroke-linecap="round" opacity=".9"/>` +
  `<g transform="translate(110 8) rotate(14)"><path d="M0 18 42 0 28 38 19 24Z" fill="#fff"/><path d="M19 24 42 0 12 20Z" fill="${P.glass}"/><path d="M0 18 42 0 28 38 19 24Z" stroke="${P.jadeDeep}" stroke-width="2" stroke-linejoin="round"/></g>` +
  sparkle(26, 40, 6) + sprig(24, 114, 0.8, true),
  '');

const heroScan = () => svg(160, 128,
  ground(80, 118, 46, 0.18) +
  `<rect x="50" y="8" width="60" height="106" rx="12" fill="${P.ink}"/><rect x="55" y="15" width="50" height="92" rx="8" fill="url(#vf)"/>` +
  `<rect x="72" y="18" width="16" height="3.4" rx="1.7" fill="${P.ink}"/>` +
  `<g transform="translate(60 48) scale(.34)">` +
  `<path d="M28 63 39 45c1.6-2.6 3.7-4 6.8-4h26c3.1 0 5.4 1.4 7 4l11.6 18Z" fill="${P.forest800}"/><rect x="13" y="60" width="94" height="28" rx="12" fill="${P.forest600}"/>` +
  `<circle cx="36" cy="88" r="12" fill="${P.ink}"/><circle cx="84" cy="88" r="12" fill="${P.ink}"/></g>` +
  `<path d="M61 40v-8h8M99 40v-8h-8M61 86v8h8M99 86v8h-8" stroke="${P.sun}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>` +
  `<rect x="61" y="62" width="38" height="2" rx="1" fill="${P.leaf400}" opacity=".9"/>` +
  `<g transform="translate(98 70)"><rect width="40" height="22" rx="11" fill="#fff"/><circle cx="11" cy="11" r="6" fill="${P.leaf400}"/><path d="m8.4 11 1.8 1.8 3.4-3.6" stroke="#fff" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/><rect x="20" y="9" width="14" height="4" rx="2" fill="${P.forest700}"/></g>` +
  sparkle(34, 30, 7) + sparkle(130, 34, 4.5, P.leaf300) + sparkle(28, 74, 3.4, '#fff') + sprig(30, 116, 0.8, true),
  lin('vf', '#F4FAF5', '#DDEEDF'));

/* ═══ BANNER (320×150) — kartu "Cara kerja komisi" di Beranda ════════════ */

const bannerSell = () => svg(320, 150,
  `<path d="M120 150C150 118 196 104 240 110s64 0 80-14v54Z" fill="${P.leaf300}" opacity=".6"/>` +
  `<path d="M150 150c34-22 76-28 112-20s46 2 58-6v26Z" fill="${P.leaf400}" opacity=".8"/>` +
  `<circle cx="276" cy="34" r="22" fill="${P.sunLight}" opacity=".9"/><circle cx="276" cy="34" r="14" fill="${P.sun}"/>` +
  `<g transform="translate(176 22)"><rect width="60" height="108" rx="12" fill="${P.ink}"/><rect x="5" y="6" width="50" height="96" rx="8" fill="#fff"/>` +
  `<rect x="11" y="14" width="38" height="24" rx="6" fill="${P.forest700}"/><rect x="16" y="20" width="16" height="3" rx="1.5" fill="#fff" opacity=".7"/><rect x="16" y="27" width="24" height="5" rx="2.5" fill="#fff"/>` +
  [0, 1, 2].map(i => `<rect x="${11 + i * 13}" y="46" width="10" height="10" rx="3" fill="${[P.leaf100, '#FFF1CC', '#DDF3EE'][i]}"/>`).join('') +
  textLines(11, 64, [38, 28, 34], 8, P.line, 3.4) + '</g>' +
  shield(226, 78, 46, P.leaf400, P.forest600) +
  coin(160, 64, 10) + coin(146, 92, 8) + coin(296, 104, 9) +
  `<path d="M150 84c-8 10-2 22 12 26" stroke="${P.sunDeep}" stroke-width="2" stroke-dasharray="3 4" stroke-linecap="round" opacity=".7"/>` +
  sparkle(254, 68, 5, '#fff') + sparkle(168, 30, 4, P.sun) + sprig(300, 146, 0.9),
  '');

/* ═══ POLA LATAR — garis kontur undakan untuk pita kepala ═══════════════ */

const terraceBand = () => svg(420, 320,
  Array.from({ length: 9 }, (_, i) => {
    const y = 40 + i * 30;
    return `<path d="M${-20 + i * 6} ${y + 60}C${80 + i * 4} ${y - 10} ${200 - i * 6} ${y + 50} ${300 + i * 3} ${y - 6}S${420} ${y - 40} ${460} ${y - 30}" stroke="#fff" stroke-opacity="${(0.05 + (i % 3) * 0.025).toFixed(3)}" stroke-width="${i % 3 === 0 ? 2 : 1.2}"/>`;
  }).join('') +
  Array.from({ length: 6 }, (_, i) => `<circle cx="${300 + (i % 3) * 22}" cy="${40 + Math.floor(i / 3) * 22}" r="1.6" fill="#fff" fill-opacity=".18"/>`).join(''),
  '');


/* ═══ ONBOARDING (320×240) — adegan pengenalan Apps Mitra (v2.17.0) ══════
 * Digambar untuk duduk DI ATAS pita hutan (latar gelap), jadi objek utama
 * berwarna terang (kertas, leaf, sun) dan bayangan tanah lebih pekat. */

const halo = (cx, cy, r) =>
  `<circle cx="${cx}" cy="${cy}" r="${r}" fill="#fff" opacity=".07"/>` +
  `<circle cx="${cx}" cy="${cy}" r="${r * 0.72}" fill="#fff" opacity=".07"/>`;

// Ponsel: sudut kiri-atas (x,y), lebar w, tinggi h. `screen` digambar di dalam
// koordinat layar (0,0 = pojok kiri-atas layar).
const phone = (x, y, w, h, screen) =>
  `<g transform="translate(${x} ${y})"><rect width="${w}" height="${h}" rx="${w * 0.2}" fill="${P.ink}"/>` +
  `<rect x="${w * 0.06}" y="${w * 0.07}" width="${w * 0.88}" height="${h - w * 0.14}" rx="${w * 0.15}" fill="#fff"/>` +
  `<rect x="${w * 0.38}" y="${w * 0.1}" width="${w * 0.24}" height="${w * 0.06}" rx="${w * 0.03}" fill="${P.ink}"/>` +
  `<g transform="translate(${w * 0.06} ${w * 0.07})">${screen(w * 0.88, h - w * 0.14)}</g></g>`;

const onbWelcome = () => svg(320, 240,
  halo(160, 116, 104) +
  ground(160, 222, 118, 0.32) +
  phone(116, 18, 88, 196, (w, h) =>
    `<path d="M0 ${w * 0.17}a${w * 0.17} ${w * 0.17} 0 0 1 ${w * 0.17}-${w * 0.17}H${w * 0.83}a${w * 0.17} ${w * 0.17} 0 0 1 ${w * 0.17} ${w * 0.17}V58H0Z" fill="${P.forest700}"/>` +
    `<circle cx="16" cy="26" r="7" fill="${P.sunLight}"/><rect x="28" y="21" width="26" height="4" rx="2" fill="#fff" opacity=".75"/><rect x="28" y="29" width="18" height="3.4" rx="1.7" fill="#fff" opacity=".45"/>` +
    `<rect x="7" y="44" width="${w - 14}" height="34" rx="9" fill="#fff" stroke="${P.line}"/>` +
    `<rect x="14" y="52" width="24" height="3.4" rx="1.7" fill="${P.line}"/><rect x="14" y="60" width="38" height="7" rx="3.5" fill="${P.ink}"/>` +
    `<circle cx="${w - 18}" cy="60" r="7" fill="${P.leaf100}"/><path d="m${w - 21} 60 2.2 2.2 4-4.4" stroke="${P.forest700}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>` +
    [P.leaf100, '#FFF1CC', '#DDF3EE'].map((c, i) => `<rect x="${7 + i * 23}" y="86" width="19" height="19" rx="6" fill="${c}"/><circle cx="${16.5 + i * 23}" cy="95.5" r="4" fill="${[P.forest600, P.sunDeep, P.jade][i]}"/>`).join('') +
    [0, 1, 2].map(i => `<rect x="7" y="${114 + i * 16}" width="${w - 14}" height="12" rx="4" fill="${P.paper2}"/><rect x="11" y="${118 + i * 16}" width="${[30, 22, 26][i]}" height="3.4" rx="1.7" fill="${P.line}"/><rect x="${w - 26}" y="${118 + i * 16}" width="14" height="3.4" rx="1.7" fill="${P.leaf500}"/>`).join('')) +
  person(76, 112, 1.42, P.sun, P.sunDeep, P.ink, '#E9B98F') +
  `<g transform="translate(40 92) rotate(-8)"><path d="M0 8a8 8 0 0 1 8-8h26a8 8 0 0 1 8 8v10a8 8 0 0 1-8 8H16l-7 6v-6.4A8 8 0 0 1 0 18Z" fill="#fff"/><text x="21" y="17" text-anchor="middle" font-family="Inter,Arial,sans-serif" font-weight="800" font-size="10" fill="${P.forest700}">Hai!</text></g>` +
  shield(206, 112, 78, P.leaf400, P.forest600) +
  coin(258, 66, 13) + coin(282, 100, 8) + coin(52, 40, 7) +
  sparkle(236, 36, 7, P.sunLight) + sparkle(96, 30, 4.4, '#fff') + sparkle(296, 150, 4, '#fff') +
  sprig(30, 218, 1.2, true) + sprig(298, 218, 1.1),
  '');

const onbValue = () => svg(320, 240,
  halo(160, 118, 104) +
  ground(160, 222, 120, 0.32) +
  // Kiri: penawaran (jade)
  `<g transform="rotate(-11 86 132)">${doc(40, 72, 92, 118)}` +
  `<rect x="50" y="86" width="34" height="6" rx="3" fill="${P.jade}"/>` + textLines(50, 100, [70, 56, 66], 9) +
  `<g transform="translate(50 134)"><rect width="46" height="18" rx="9" fill="${P.sunLight}"/><text x="23" y="13" text-anchor="middle" font-family="Inter,Arial,sans-serif" font-weight="800" font-size="10" fill="${P.sunDeep}">Rp</text></g>` +
  `<rect x="50" y="162" width="70" height="16" rx="8" fill="${P.jade}"/></g>` +
  // Kanan: pengingat perpanjangan (sun)
  `<g transform="rotate(11 234 132)"><rect x="188" y="76" width="92" height="104" rx="14" fill="#fff"/>` +
  `<path d="M188 90a14 14 0 0 1 14-14h64a14 14 0 0 1 14 14v8h-92Z" fill="${P.sun}"/>` +
  `<rect x="206" y="68" width="6" height="16" rx="3" fill="${P.ink}"/><rect x="256" y="68" width="6" height="16" rx="3" fill="${P.ink}"/>` +
  [0, 1, 2, 3].flatMap(c => [0, 1, 2].map(r => `<rect x="${198 + c * 19}" y="${110 + r * 20}" width="13" height="12" rx="3.4" fill="${c === 2 && r === 1 ? P.clay : P.line}"/>`)).join('') + '</g>' +
  // Tengah: komisi/dompet (forest) — paling depan
  `<rect x="108" y="40" width="104" height="150" rx="16" fill="#fff"/>` +
  `<path d="M108 56a16 16 0 0 1 16-16h72a16 16 0 0 1 16 16v38H108Z" fill="${P.forest700}"/>` +
  `<rect x="120" y="54" width="34" height="4" rx="2" fill="#fff" opacity=".6"/><rect x="120" y="64" width="58" height="10" rx="5" fill="#fff"/>` +
  coin(196, 62, 9) +
  [22, 34, 28, 46, 40, 58].map((bh, i) => `<rect x="${122 + i * 13}" y="${164 - bh}" width="9" height="${bh}" rx="3" fill="${i === 5 ? P.leaf400 : P.leaf100}"/>`).join('') +
  `<path d="M126 ${130}C146 120 160 126 172 112s26-12 36-20" stroke="${P.forest600}" stroke-width="2.4" stroke-linecap="round" fill="none"/>` +
  `<rect x="120" y="172" width="80" height="8" rx="4" fill="${P.paper2}"/>` +
  sparkle(64, 46, 7, P.sunLight) + sparkle(270, 44, 5, '#fff') + sparkle(30, 150, 3.6, '#fff') +
  sprig(24, 218, 1.1, true) + sprig(300, 218, 1.05),
  '');

const onbInstall = () => svg(320, 240,
  halo(170, 116, 104) +
  ground(170, 222, 112, 0.32) +
  phone(122, 14, 100, 204, (w, h) => {
    const icons = [];
    const cols = 4, size = 15, gap = (w - 12 - cols * size) / (cols - 1);
    const tones = [P.line, '#F6DCCF', '#DDF3EE', '#FFF1CC', '#EDE3F6', P.line, P.leaf100, '#F6DCCF', '#DDF3EE', P.line, '#FFF1CC', P.line];
    for (let i = 0; i < 12; i++) {
      const cx = 6 + (i % cols) * (size + gap), cy = 34 + Math.floor(i / cols) * 26;
      if (i === 6) continue; // slot SurePath digambar terpisah
      icons.push(`<rect x="${cx}" y="${cy}" width="${size}" height="${size}" rx="4.6" fill="${tones[i]}"/><rect x="${cx + 2}" y="${cy + size + 3}" width="${size - 4}" height="2.4" rx="1.2" fill="${P.line}"/>`);
    }
    const sx = 6 + 2 * (size + gap) - 4, sy = 34 + 26 - 4, ss = size + 8;
    return `<rect width="${w}" height="${h}" rx="${w * 0.17}" fill="url(#onbHome)"/>` +
      `<rect x="8" y="12" width="20" height="3.4" rx="1.7" fill="${P.inkSoft}" opacity=".5"/><rect x="${w - 26}" y="12" width="18" height="3.4" rx="1.7" fill="${P.inkSoft}" opacity=".5"/>` +
      icons.join('') +
      `<circle cx="${sx + ss / 2}" cy="${sy + ss / 2}" r="${ss * 0.9}" fill="${P.sunLight}" opacity=".55"/>` +
      `<rect x="${sx}" y="${sy}" width="${ss}" height="${ss}" rx="7" fill="${P.forest700}"/>` +
      `<g transform="translate(${sx + ss / 2 - 7.5} ${sy + 4})">${shield(0, 0, 15, P.leaf400, P.forest600)}</g>` +
      `<circle cx="${sx + ss}" cy="${sy}" r="5.5" fill="${P.clay}"/><path d="M${sx + ss - 2.6} ${sy}h5.2M${sx + ss} ${sy - 2.6}v5.2" stroke="#fff" stroke-width="1.6" stroke-linecap="round"/>` +
      `<rect x="${sx - 1}" y="${sy + ss + 3}" width="${ss + 2}" height="3" rx="1.5" fill="${P.forest700}"/>` +
      `<rect x="6" y="${h - 30}" width="${w - 12}" height="22" rx="9" fill="#fff" opacity=".85"/>` +
      [0, 1, 2, 3].map(i => `<rect x="${12 + i * ((w - 24 - 14) / 3)}" y="${h - 26}" width="14" height="14" rx="4.4" fill="${[P.leaf100, '#DDF3EE', '#FFF1CC', P.line][i]}"/>`).join('');
  }) +
  // Pil "Tambah ke Layar Utama" dari menu browser, panah ke ikon
  `<g transform="translate(20 132)"><rect width="104" height="34" rx="12" fill="#fff"/>` +
  `<rect x="9" y="9" width="16" height="16" rx="4.4" stroke="${P.forest700}" stroke-width="2"/><path d="M17 13v8M13 17h8" stroke="${P.forest700}" stroke-width="2" stroke-linecap="round"/>` +
  textLines(32, 11, [60, 44], 8, P.line, 3.6) + '</g>' +
  `<path d="M96 130C104 106 132 94 166 90" stroke="#fff" stroke-width="2.4" stroke-dasharray="4 5" stroke-linecap="round" opacity=".9"/>` +
  `<path d="m158 84 9 6-8 7" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" opacity=".9"/>` +
  coin(268, 60, 11) + sparkle(256, 26, 6, P.sunLight) + sparkle(48, 60, 5, '#fff') + sparkle(290, 160, 4, '#fff') +
  sprig(34, 218, 1.1, true) + sprig(300, 218, 1.05),
  lin('onbHome', P.leaf100, '#FFFFFF'));

const onbStart = () => svg(320, 240,
  halo(160, 118, 104) +
  ground(150, 222, 116, 0.32) +
  `<g transform="rotate(-6 118 130)">${doc(70, 46, 104, 150)}` +
  `<rect x="82" y="62" width="40" height="7" rx="3.5" fill="${P.forest700}"/>` +
  `<g transform="translate(82 80)">${productCarMini()}</g>` +
  textLines(82, 132, [78, 60, 70], 9) +
  `<g transform="translate(82 162)"><rect width="56" height="20" rx="10" fill="${P.sunLight}"/><text x="28" y="14" text-anchor="middle" font-family="Inter,Arial,sans-serif" font-weight="800" font-size="10.5" fill="${P.sunDeep}">Rp</text></g></g>` +
  `<circle cx="172" cy="190" r="17" fill="${P.leaf400}"/><circle cx="172" cy="190" r="17" stroke="#fff" stroke-width="3"/><path d="m164 190 5.6 5.6 10-11" stroke="#fff" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/>` +
  `<path d="M186 104C214 96 230 78 238 56" stroke="#fff" stroke-width="2.4" stroke-dasharray="4 5" stroke-linecap="round" opacity=".9"/>` +
  `<g transform="translate(228 22) rotate(14)"><path d="M0 22 52 0 34 46 23 29Z" fill="#fff"/><path d="M23 29 52 0 14 24Z" fill="${P.glass}"/><path d="M0 22 52 0 34 46 23 29Z" stroke="${P.jadeDeep}" stroke-width="2.2" stroke-linejoin="round"/></g>` +
  `<g transform="translate(232 120)">${avatar(26, 26, 22, P.jade, '#fff')}</g>` +
  `<g transform="translate(222 172)"><rect width="70" height="26" rx="10" fill="#fff"/><circle cx="13" cy="13" r="5" fill="${P.leaf400}"/>${textLines(24, 8, [36, 26], 7, P.line, 3.2)}</g>` +
  coin(54, 70, 10) + sparkle(42, 120, 6, P.sunLight) + sparkle(292, 92, 4, '#fff') +
  sprig(30, 218, 1.1, true),
  lin('mcar', P.leaf400, P.forest600));

// Mobil kecil 72×40 untuk slip penawaran.
const productCarMini = () =>
  `<rect width="80" height="44" rx="10" fill="${P.paper2}"/>` +
  `<path d="M20 22 26 13c.8-1.3 1.9-2 3.4-2h17c1.5 0 2.7.7 3.5 2l5.8 9Z" fill="${P.forest800}"/>` +
  `<rect x="12" y="21" width="56" height="14" rx="6" fill="url(#mcar)"/>` +
  `<circle cx="25" cy="35" r="5.4" fill="${P.ink}"/><circle cx="55" cy="35" r="5.4" fill="${P.ink}"/><circle cx="25" cy="35" r="2.2" fill="#C9D3CC"/><circle cx="55" cy="35" r="2.2" fill="#C9D3CC"/>`;

const onbVerify = () => svg(320, 240,
  halo(160, 118, 104) +
  ground(160, 222, 116, 0.32) +
  `<g transform="rotate(-7 130 126)"><rect x="52" y="70" width="150" height="96" rx="14" fill="#fff"/>` +
  `<path d="M52 84a14 14 0 0 1 14-14h122a14 14 0 0 1 14 14v8H52Z" fill="${P.forest700}"/>` +
  `<rect x="64" y="76" width="40" height="4" rx="2" fill="#fff" opacity=".7"/>` +
  `<rect x="64" y="104" width="38" height="46" rx="8" fill="${P.leaf100}"/>` +
  `<circle cx="83" cy="120" r="9" fill="#E9B98F"/><path d="M70 150c0-10 6-15 13-15s13 5 13 15Z" fill="${P.forest600}"/>` +
  textLines(112, 108, [70, 54, 62, 40], 10) + '</g>' +
  shield(186, 92, 92, P.leaf400, P.forest600, 'check') +
  `<g transform="translate(248 82)"><circle r="22" fill="#fff"/><circle r="17" fill="${P.sunLight}"/><path d="M0-10V0l7 5" stroke="${P.sunDeep}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></g>` +
  coin(52, 54, 9) + sparkle(110, 36, 6, P.sunLight) + sparkle(292, 168, 4, '#fff') + sparkle(34, 172, 4, '#fff') +
  sprig(30, 218, 1.1, true) + sprig(300, 218, 1),
  '');

const ASSETS = {
  'product-car': productCar, 'product-motor': productMotor, 'product-travel': productTravel,
  'product-pa': productPA, 'product-gadget': productGadget, 'product-life': productLife,
  'hero-policy': heroPolicy, 'hero-clients': heroClients, 'hero-claims': heroClaims,
  'hero-renewals': heroRenewals, 'hero-network': heroNetwork, 'hero-endorse': heroEndorse,
  'hero-rank': heroRank, 'hero-wallet': heroWallet, 'hero-quote': heroQuote, 'hero-scan': heroScan,
  'banner-sell': bannerSell, 'terrace-band': terraceBand,
  'onb-welcome': onbWelcome, 'onb-value': onbValue, 'onb-install': onbInstall,
  'onb-start': onbStart, 'onb-verify': onbVerify,
};

mkdirSync(OUT, { recursive: true });
for (const [name, fn] of Object.entries(ASSETS)) {
  writeFileSync(join(OUT, `${name}.svg`), fn());
}
console.log(`${Object.keys(ASSETS).length} aset ditulis ke ${OUT}`);
