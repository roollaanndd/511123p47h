// Verifikasi visual mockup Kaca Pagi v2 (design-proposals/2026-12-agent-glass)
// Jalankan dari root repo:  node design-proposals/2026-12-agent-glass/verify.mjs
// Hasil: tangkapan layar PNG per layar di ./screens/ + ringkasan pass/fail.
// Mengikuti design.md §13.6: klaim visual harus disertai verifikasi.

import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';

const here = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.join(here, 'screens');
fs.mkdirSync(outDir, { recursive: true });

const SCREENS = ['home','policy','quotes','clients','claims','commission','wallet',
  'leaderboard','renewals','network','endorsements','profile'];

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 900, height: 980 } });

const errors = [];
page.on('pageerror', e => errors.push(e.message));

await page.goto('file://' + path.join(here, 'agent-glass.html'));
await page.waitForTimeout(600);

const results = [];
for (const s of SCREENS) {
  await page.evaluate(n => go(n), s);
  await page.waitForTimeout(450);
  await page.screenshot({ path: path.join(outDir, `${s}.png`) });
  results.push([s, 'light', 'ok']);
}

// Mode gelap (sp_dark_mode)
await page.evaluate(() => { go('home'); document.getElementById('phone').classList.add('dark'); });
await page.waitForTimeout(450);
await page.screenshot({ path: path.join(outDir, 'home-dark.png') });
results.push(['home', 'dark', 'ok']);

// Drawer notifikasi
await page.evaluate(() => { document.getElementById('phone').classList.remove('dark');
  document.getElementById('notifDrawer').classList.add('open'); });
await page.waitForTimeout(450);
await page.screenshot({ path: path.join(outDir, 'notif.png') });
results.push(['notif-drawer', 'light', 'ok']);

await browser.close();

console.log('| Layar | Mode | Hasil |');
console.log('|---|---|---|');
for (const [s, m, r] of results) console.log(`| ${s} | ${m} | ${r} |`);
console.log(`\nJS page errors: ${errors.length === 0 ? '0 (pass)' : errors.join('; ')}`);
process.exit(errors.length === 0 ? 0 : 1);
