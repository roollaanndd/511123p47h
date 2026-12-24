#!/usr/bin/env node
// Guard for docs/DESIGN_SYSTEM.md §12 (aturan polish).
//
// Two kinds of rule:
//   - "zero" rules must have no hits at all (blue hex values, missing meta tags).
//   - "ratchet" rules may not grow past the count in
//     scripts/design-polish-baseline.json. Old debt is allowed to shrink, never
//     to grow. After you pay debt down, run with --update to lower the baseline.
//
// Usage: node scripts/check-design-polish.mjs [--update] [--verbose]
import { readFileSync, writeFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, relative, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(fileURLToPath(import.meta.url), '../..');
const BASELINE = join(ROOT, 'scripts/design-polish-baseline.json');
const args = new Set(process.argv.slice(2));

const SCAN_DIRS = ['components', 'src', 'App.tsx', 'styles.css'];
const SKIP = /(__tests__|\.test\.|\.spec\.|node_modules|\/dist\/)/;
// Third-party brand marks keep the insurer's own colours (their logo, not ours).
const BRAND_EXEMPT = new Set(['components/shared/InsurerLogos.tsx']);

function walk(p, out = []) {
  const abs = join(ROOT, p);
  if (!existsSync(abs)) return out;
  const st = statSync(abs);
  if (st.isFile()) { out.push(p); return out; }
  for (const name of readdirSync(abs)) walk(join(p, name), out);
  return out;
}
const files = SCAN_DIRS.flatMap((d) => walk(d))
  .filter((f) => ['.tsx', '.ts', '.css'].includes(extname(f)) && !SKIP.test(f) && !BRAND_EXEMPT.has(f));

// Tailwind blue palette 50..900, sky, cyan, indigo. Values only, so a name in a
// comment ("no blue") is fine.
const BLUE_HEX = [
  'eff6ff', 'dbeafe', 'bfdbfe', '93c5fd', '60a5fa', '3b82f6', '2563eb', '1d4ed8', '1e40af', '1e3a8a',
  'f0f9ff', 'e0f2fe', 'bae6fd', '7dd3fc', '38bdf8', '0ea5e9', '0284c7', '0369a1', '075985', '0c4a6e',
  'ecfeff', 'cffafe', 'a5f3fc', '67e8f9', '22d3ee', '06b6d4', '0891b2', '0e7490', '155e75', '164e63',
  'eef2ff', 'e0e7ff', 'c7d2fe', 'a5b4fc', '818cf8', '6366f1', '4f46e5', '4338ca', '3730a3', '312e81',
];

const RULES = {
  // zero
  'blue-hex': { kind: 'zero', re: new RegExp(`#(?:${BLUE_HEX.join('|')})\\b`, 'gi'), why: '§12 #3: no blue. Use jade-*/brand-* tokens.' },
  // ratchet
  'blue-class': { kind: 'ratchet', re: /\b(?:[a-z-]+:)*(?:bg|text|border|ring|from|via|to|fill|stroke|shadow|outline|divide|accent|decoration|placeholder)-(?:blue|sky|cyan|indigo|sp-blue)-\d{2,3}\b/g, why: '§12.2: these names are aliased to jade/plum; new code uses jade-*/plum-*.' },
  'grey-class': { kind: 'ratchet', re: /\b(?:[a-z-]+:)*(?:bg|text|border|ring|from|via|to|fill|stroke|divide|placeholder)-(?:slate|gray|zinc)-\d{2,3}\b/g, why: '§12 #3: new code uses neutral-* or ds tokens.' },
  'tiny-text': { kind: 'ratchet', re: /\btext-\[(?:(?:[0-9]|10)(?:\.\d+)?px|0?\.(?:[0-5]\d*|6(?:[0-7]\d*|8[0-6]\d*|87[0-4]\d*|87?)?)rem)\]/g, why: '§12 #18: minimum 11px (text-2xs), also written in rem (0.6875rem).' },
  'raw-vh': { kind: 'ratchet', re: /\b100vh\b|\bh-\[100vh\]|min-h-\[100vh\]/g, why: '§12 #20: full screens use svh (h-screen is already 100svh).' },
  'bare-toLocaleString': { kind: 'ratchet', re: /\.toLocaleString\(\s*\)/g, why: '§12 #5: use formatIDR() or pass id-ID.' },
  'heavy-shadow': { kind: 'ratchet', re: /rgba\(0,\s*0,\s*0,\s*0?\.(?:[3-9]\d*)\)/g, why: '§12 #1: soft, spread shadows with rgb(28 28 28 / ≤.22).' },
  'emoji': { kind: 'ratchet', re: /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, why: '§12 #4: lucide icons in UI, no emoji (WhatsApp text may keep them).' },
};

const counts = Object.fromEntries(Object.keys(RULES).map((k) => [k, 0]));
const hits = Object.fromEntries(Object.keys(RULES).map((k) => [k, []]));
for (const f of files) {
  const text = readFileSync(join(ROOT, f), 'utf8');
  for (const [name, rule] of Object.entries(RULES)) {
    const m = text.match(rule.re);
    if (m) { counts[name] += m.length; hits[name].push(`${f} (${m.length})`); }
  }
}

// HTML entries must carry the share preview tags (§12 #7).
const HTML = ['index.html', 'customer.html', 'agent.html', 'operator.html', 'admin.html'];
const NEED = [/<title>[^<]+<\/title>/, /name="description"/, /property="og:title"/, /property="og:description"/, /property="og:image"/, /name="twitter:card"/, /name="theme-color"/];
const metaProblems = [];
for (const h of HTML) {
  const t = readFileSync(join(ROOT, h), 'utf8');
  for (const re of NEED) if (!re.test(t)) metaProblems.push(`${h}: missing ${re.source}`);
  const blue = t.match(RULES['blue-hex'].re);
  if (blue) metaProblems.push(`${h}: blue value ${blue.join(', ')}`);
}

const baseline = existsSync(BASELINE) ? JSON.parse(readFileSync(BASELINE, 'utf8')) : {};
if (args.has('--update')) {
  const next = Object.fromEntries(Object.entries(RULES).filter(([, r]) => r.kind === 'ratchet').map(([k]) => [k, counts[k]]));
  writeFileSync(BASELINE, JSON.stringify(next, null, 2) + '\n');
  console.log('design-polish baseline updated:', next);
}

let failed = false;
const report = [];
for (const [name, rule] of Object.entries(RULES)) {
  const n = counts[name];
  if (rule.kind === 'zero' && n > 0) { failed = true; report.push(`✗ ${name}: ${n} (must be 0). ${rule.why}\n    ${hits[name].join('\n    ')}`); }
  if (rule.kind === 'ratchet') {
    const max = baseline[name] ?? Infinity;
    if (n > max) { failed = true; report.push(`✗ ${name}: ${n} > baseline ${max}. ${rule.why}\n    ${hits[name].slice(0, 15).join('\n    ')}`); }
    else report.push(`✓ ${name}: ${n}${Number.isFinite(max) ? ` (baseline ${max}${n < max ? ', lower it with --update' : ''})` : ''}`);
  }
}
if (metaProblems.length) { failed = true; report.push(`✗ html-meta:\n    ${metaProblems.join('\n    ')}`); } else report.push('✓ html-meta');
if (counts['blue-hex'] === 0) report.push('✓ blue-hex: 0');

if (failed || args.has('--verbose')) console.log(report.join('\n'));
if (failed) {
  console.error('\ncheck-design-polish failed. Rules: docs/DESIGN_SYSTEM.md §12');
  process.exit(1);
}
console.log(`check-design-polish ok (${files.length} files)`);
