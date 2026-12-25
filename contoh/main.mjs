// Memainkan halaman contoh di WebKit seukuran iPhone.
import { webkit, chromium } from 'playwright';
import { execSync } from 'child_process';
const OUT = process.env.OUT, A = process.env.ADEGAN, URL_ = 'http://127.0.0.1:4173/';
const IP = { width: 390, height: 844 };
const b = await (A === 'chromium' ? chromium : webkit).launch();
const memori = () => { try { return execSync("ps -eo rss,comm | awk '/WebKit|chrome|headless/{s+=$1} END{print int(s/1024)}'").toString().trim() + 'MB shm ' + execSync("df -m /dev/shm | awk 'END{print $3\"/\"$2}'").toString().trim(); } catch { return '?'; } };
b.on('disconnected', () => console.log('  browser putus', memori()));
const buka = async (hash = '', { vp = IP, gelap = false, tenang = false, simpan } = {}) => {
  const ctx = await b.newContext({ viewport: vp, deviceScaleFactor: 2, isMobile: true, hasTouch: true, reducedMotion: tenang ? 'reduce' : 'no-preference' });
  if (simpan) await ctx.addInitScript(s => { if (!localStorage.getItem('x')) { localStorage.setItem('x', '1'); for (const [k, v] of Object.entries(s)) localStorage.setItem(k, JSON.stringify(v)); } }, simpan);
  const page = await ctx.newPage(); page.on('crash', () => console.log('  RUSAK', memori())); page.on('close', () => console.log('  tutup')); page.on('pageerror', e => console.log('  GALAT', e.message)); page.on('console', m => m.type() === 'error' && console.log('  konsol', m.text().slice(0, 200)));
  await page.goto(URL_ + (gelap ? '?gelap' : '') + hash); await page.waitForTimeout(900); return page;
};
const shot = (p, n) => p.screenshot({ path: `${OUT}/${n}.png` });
const ukur = async (p, n) => console.log('  ukur', n, JSON.stringify(await p.evaluate(() => {
  const d = document.scrollingElement; const kecil = [...document.querySelectorAll('button:not(:disabled)')].map(e => [e, e.getBoundingClientRect()]).filter(([, r]) => r.width > 0 && (r.width < 28 || r.height < 40)).map(([e, r]) => `${(e.textContent || e.ariaLabel || '').slice(0, 14)} ${Math.round(r.width)}x${Math.round(r.height)}`);
  const luar = [...document.querySelectorAll('.agr button, .agr h2, .agr__pic, .agr p')].map(e => [e, e.getBoundingClientRect()]).filter(([, r]) => r.width > 0 && (r.right > innerWidth + 1 || r.left < -1 || r.bottom > innerHeight + 1)).map(([e, r]) => `${(e.textContent || '').slice(0, 14)} ${Math.round(r.left)},${Math.round(r.right)},${Math.round(r.bottom)}`);
  const potong = [...document.querySelectorAll('.agr button, .agr h2, .agr p, .agm-tile *')].filter(e => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline').map(e => (e.textContent || '').slice(0, 20));
  const box = s => { const r = document.querySelector(s)?.getBoundingClientRect(); return r ? [r.left, r.top, r.right, r.bottom].map(Math.round) : null; };
  return { gulirY: d.scrollHeight - innerHeight, gulirX: d.scrollWidth - innerWidth, kecil, luar, potong, bukit: box('.agr-kuis__hill'), gambar: box('.agr-beda__pic'), kisi: box('.agr-kata__grid'), kunci: box('.agr-kata__keys') };
})));
const adegan = {
  async kuis() {
    const p = await buka('#kuis'); await shot(p, 'k1-mulai'); await ukur(p, 'kuis');
    const benar = async ok => { const { opsi } = await p.evaluate(() => { const h = document.querySelector('.agr-kuis__ask h2').textContent; const f = document.querySelector('.agr-kuis__answers button'); const k = Object.keys(f).find(x => x.startsWith('__reactFiber')); let n = f[k]; while (n && !n.memoizedState?.queue && n.type?.name !== 'KuisPuncak') n = n.return; const urut = [...document.querySelectorAll('.agr-kuis__answers button')].map(e => { let q = e[Object.keys(e).find(x => x.startsWith('__reactFiber'))]; return Number(String(q.key).split('-').pop()); }); return { h, opsi: urut }; });
      const i = ok ? opsi.indexOf(0) : opsi.findIndex((o, j) => o !== 0 && !document_gone[j]); await p.locator('.agr-kuis__answers button').nth(i).click(); };
    let document_gone = {};
    await benar(true); await p.waitForTimeout(300); await shot(p, 'k2-benar'); await p.waitForTimeout(1500); await shot(p, 'k3-soal2');
    for (let i = 0; i < 4; i += 1) { await benar(true); await p.waitForTimeout(1700); }
    await shot(p, 'k4-tengah'); await p.getByRole('button', { name: /^Buang dua/ }).click(); await p.waitForTimeout(400); await shot(p, 'k5-buang');
    await p.getByRole('button', { name: /^Ganti soal/ }).click(); await p.waitForTimeout(600); await p.getByRole('button', { name: /^Boleh salah/ }).click(); await p.waitForTimeout(300); await shot(p, 'k6-boleh');
    await benar(false); await p.waitForTimeout(400); await shot(p, 'k7-selamat'); await benar(true); await p.waitForTimeout(1700);
    await benar(false); await p.waitForTimeout(400); await shot(p, 'k8-salah'); await p.waitForTimeout(3000); await shot(p, 'k9-tenda');
    for (let i = 0; i < 9; i += 1) { if (await p.locator('.agr-result').count()) break; await benar(true); await p.waitForTimeout(1700); }
    await p.waitForTimeout(700); await shot(p, 'k10-puncak'); console.log('  simpanan', await p.evaluate(() => localStorage.getItem('surepath:agent-game:kuis:contoh')?.slice(0, 80)));
    await p.getByRole('button', { name: 'Main lagi' }).click(); await p.waitForTimeout(700);
    for (let i = 0; i < 3; i += 1) { await benar(false); await p.waitForTimeout(2900); }
    await p.waitForTimeout(500); await shot(p, 'k11-habis'); await p.getByRole('button', { name: 'Pilih game lain' }).click(); await p.waitForTimeout(700); await shot(p, 'k12-daftar');
  },
  async beda() {
    const p = await buka('#beda'); await shot(p, 'b1-mulai'); await ukur(p, 'beda');
    const titik = () => p.evaluate(() => { let n = document.querySelector('.agr-beda'); n = n[Object.keys(n).find(x => x.startsWith('__reactFiber'))]; while (n) { let h = n.memoizedState; while (h) { if (h.memoizedState?.spots) return h.memoizedState.spots; h = h.next; } n = n.return; } return null; });
    const ketuk = async (x, y, i = 0) => { const r = await p.locator('.agr-beda__pic').nth(i).boundingBox(); await p.touchscreen.tap(r.x + r.width * x / 100, r.y + r.height * y / 100); };
    for (let r = 1; r <= 7; r += 1) {
      const s = await titik();
      if (r === 1) { await ketuk(s[0].x, s[0].y); await ketuk(s[1].x, s[1].y, 1); await p.waitForTimeout(500); await ketuk(50, 3); await p.waitForTimeout(250); await shot(p, 'b2-dua'); await p.getByRole('button', { name: /^Petunjuk/ }).click(); await p.waitForTimeout(500); await shot(p, 'b3-petunjuk'); for (const q of s.slice(2)) await ketuk(q.x, q.y); }
      else { await shot(p, `b4-ronde${r}`); for (const q of s) await ketuk(q.x, q.y, r % 2); }
      await p.waitForTimeout(700); if (r === 1 || r === 6) await shot(p, `b5-selesai${r}`); await p.waitForTimeout(1500);
    }
    await p.getByRole('button', { name: 'Tanpa waktu' }).click(); await p.waitForTimeout(300); await shot(p, 'b6-tanpa'); await p.getByRole('button', { name: 'Tanpa waktu' }).click();
    for (let i = 0; i < 14; i += 1) { await ketuk(99, 1); await p.waitForTimeout(60); } await p.waitForTimeout(500); await shot(p, 'b7-habis'); await p.waitForTimeout(2600); await shot(p, 'b8-hasil');
    await p.getByRole('button', { name: 'Main lagi' }).click(); await p.waitForTimeout(2200); await shot(p, 'b9-lagi'); console.log('  lagi', await p.evaluate(() => [document.querySelectorAll('.agr-beda__art img').length, getComputedStyle(document.querySelector('.agr-beda__pair')).opacity, document.querySelector('.agr-beda__status em i').style.transform].join(' ')));
  },
  async kata() {
    const p = await buka('#kata'); await shot(p, 't1-mulai'); await ukur(p, 'kata');
    const ketik = async w => { for (const c of w) await p.locator('.agr-kata__keys').getByRole('button', { name: c, exact: true }).click(); };
    const awal = (await p.locator('.agr-kata__grid span').first().textContent()).trim(); console.log('  huruf', awal);
    await ketik('AR'); await p.getByRole('button', { name: 'Tebak' }).click(); await p.waitForTimeout(250); await shot(p, 't2-kurang');
    await ketik('AN'.slice(0, 2)); await p.getByRole('button', { name: 'Tebak' }).click(); await p.waitForTimeout(1200); await shot(p, 't3-satu'); await p.getByRole('button', { name: 'Beri satu huruf' }).click(); await p.waitForTimeout(300); await shot(p, 't4-huruf');
    for (const w of ['ELAS', 'UNGI', 'OTOR', 'IMPI', 'ESAN']) { await ketik(w); await p.getByRole('button', { name: 'Tebak' }).click(); await p.waitForTimeout(400); }
    await p.waitForTimeout(1500); await shot(p, 't5-habis'); await ukur(p, 'kata habis');
    await p.getByRole('button', { name: 'Latihan kata lain' }).click(); await p.waitForTimeout(600); await shot(p, 't6-latihan');
    const w = await p.evaluate(() => { let n = document.querySelector('.agr-kata'); n = n[Object.keys(n).find(x => x.startsWith('__reactFiber'))]; while (n) { let h = n.memoizedState; while (h) { if (h.memoizedState?.word) return h.memoizedState.word; h = h.next; } n = n.return; } });
    console.log('  latihan', w); await ketik('AIAN'); await p.getByRole('button', { name: 'Tebak' }).click(); await p.waitForTimeout(900); await ketik(w.slice(1)); await p.getByRole('button', { name: 'Tebak' }).click(); await p.waitForTimeout(1600); await shot(p, 't7-ketemu');
    await p.reload(); await p.waitForTimeout(900); await shot(p, 't8-muat');
  },
  async tumpuk() {
    const p = await buka('#tumpuk', A === 'tanpagetar' ? { simpan: { sp_haptics_off: true } } : {}); await shot(p, 'm1-mulai'); await ukur(p, 'tumpuk');
    // Hitung saat yang pas dari jam permainan: balok berada di tengah tumpuan setiap seperempat putaran.
    const taruh = async () => p.evaluate(async () => {
      let n = document.querySelector('.agr-tumpuk'); n = n[Object.keys(n).find(x => x.startsWith('__reactFiber'))]; let tower, clock; while (n && !clock) { let h = n.memoizedState; while (h) { const v = h.memoizedState?.current; if (v?.slabs) tower = h.memoizedState; else if (tower && typeof v === 'number' && !clock) clock = h.memoizedState; h = h.next; } n = n.return; }
      const lv = tower.current.slabs.length - 1, top = tower.current.slabs[lv], sp = Math.min(1.15, .42 + lv * .016), reach = .5 + top.w / 2 - .06, per = 4 * reach / sp;
      const at = t => { const q = ((t / per) % 1 + 1) % 1; const w = q < .5 ? -1 + 4 * q : 3 - 4 * q; return .5 + (lv % 2 ? -w : w) * reach; };
      for (let i = 0; i < 600; i += 1) { await new Promise(requestAnimationFrame); if (Math.abs(at(clock.current) - top.x) < .012 + (window.__meleset ?? 0)) break; }
      document.querySelector('.agr-tumpuk__field').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); return tower.current.slabs.length - 1;
    });
    await taruh(); await p.waitForTimeout(150); await shot(p, 'm2-pas'); await p.evaluate(() => { window.__meleset = .035; });
    for (let i = 0; i < 5; i += 1) await taruh(); await p.waitForTimeout(180); await shot(p, 'm3-enam'); await p.evaluate(() => { window.__meleset = 0; });
    let t = 0; for (let i = 0; i < 36; i += 1) { t = await taruh(); if (i % 6 === 0) console.log('  memori', t, memori()); if (i === 8 || i === 18 || i === 26 || i === 35) { await p.waitForTimeout(500); await shot(p, `m4-${A === 'chromium' ? 'c' : ''}${t}`); } } console.log('  lantai', t); for (let i = 0; i < 24; i += 1) t = await taruh(); console.log('  lantai', t); await shot(p, 'm4-malam');
    const f = await p.evaluate(() => new Promise(ok => { const s = []; const go = n => { s.push(n); if (s.length < 90) requestAnimationFrame(go); else ok(s.slice(1).map((x, i) => x - s[i]).sort((a, b) => a - b)); }; requestAnimationFrame(go); })); console.log('  bingkai', f[44].toFixed(1), f[84].toFixed(1));
    await p.waitForTimeout(200); for (let i = 0; i < 12; i += 1) { await p.touchscreen.tap(200, 500); await p.waitForTimeout(90); if (await p.locator('.agr-result').count()) break; } await p.waitForTimeout(1600); await shot(p, 'm5-hasil');
    await p.getByRole('button', { name: 'Main lagi' }).click(); await p.waitForTimeout(700); await shot(p, 'm6-lagi');
  },
  async diam() { const p = await buka('#tumpuk'); for (let i = 0; i < 24; i += 1) { await p.waitForTimeout(4000); console.log('  diam', i * 4, memori(), await p.evaluate(() => document.querySelector('.agr-tumpuk__score strong')?.textContent).catch(() => 'mati')); } },
  async chromium() { await adegan.tumpuk(); },
  async tanpagetar() { await adegan.tumpuk(); },
  // Banyak ketukan tanpa balok baru: hanya getar dan React.
  async getar() { const p = await buka('#kata'); for (let i = 0; i < 120; i += 1) { await p.locator('.agr-kata__keys').getByRole('button', { name: i % 2 ? 'Hapus' : 'A', exact: true }).click(); await p.waitForTimeout(120); if (i % 20 === 0) console.log('  getar', i); } },
  async ukuran() {
    for (const [n, vp] of [['320', { width: 320, height: 568 }], ['375', { width: 375, height: 667 }], ['360', { width: 360, height: 740 }], ['430', { width: 430, height: 932 }], ['safari', { width: 390, height: 664 }], ['tablet', { width: 820, height: 1180 }]])
      for (const g of ['', '#kuis', '#beda', '#kata', '#tumpuk']) { const p = await buka(g, { vp }); await shot(p, `u-${n}-${g.slice(1) || 'daftar'}`); await ukur(p, `${n} ${g || 'daftar'}`); await p.context().close(); }
  },
  async catur() {
    for (const [n, vp] of [['320', { width: 320, height: 568 }], ['360', { width: 360, height: 740 }], ['390', IP]]) {
      const p = await buka('#catur', { vp, simpan: { 'surepath:agent-game:catur:contoh': { version: 1, matches: [{ id: 'contoh01', mode: 'link', level: 'sedang', me: 0, text: 'G', reaction: null, sent: false }] } } }); await shot(p, `c-${n}`);
      console.log('  petak', n, await p.evaluate(() => { const b = document.querySelector('.agm-board').getBoundingClientRect(); const q = [...document.querySelectorAll('.agm-square')].map(e => e.getBoundingClientRect()); return [b.width / 8, Math.min(...q.map(r => r.height)), Math.max(...q.map(r => r.height)), q.length].join(' '); })); await p.context().close();
    }
  },
  async lain() {
    for (const g of ['', '#kuis', '#beda', '#kata', '#tumpuk']) { const p = await buka(g, { gelap: true }); await shot(p, `g-${g.slice(1) || 'daftar'}`); await p.context().close(); }
    const p = await buka(''); await shot(p, 'd-daftar'); await ukur(p, 'daftar'); await p.screenshot({ path: `${OUT}/d-daftar-penuh.png`, fullPage: true });
    for (const n of ['Kuis Puncak', 'Cari Beda', 'Tebak Kata', 'Tumpuk Balok', 'Catur']) { await p.getByRole('button', { name: new RegExp(`^${n}`) }).click(); await p.waitForTimeout(700); console.log('  buka', n, await p.locator('.agg').getAttribute('aria-label')); if (n === 'Catur') { await shot(p, 'd-catur'); await p.getByRole('button', { name: /^Santai/ }).click(); await p.waitForTimeout(800); await p.getByRole('button', { name: /^e2,/ }).click(); await p.getByRole('button', { name: /^e4/ }).click(); await p.waitForTimeout(3500); await shot(p, 'd-catur-main'); } await p.getByRole('button', { name: 'Kembali', exact: true }).or(p.getByRole('button', { name: 'Langkah sebelumnya' })).first().click(); await p.waitForTimeout(500); }
    const q = await buka('#kuis', { tenang: true }); await shot(q, 'r-kuis');
  },
};
const t0 = Date.now();
try { await adegan[A](); console.log('OK', A, Math.round((Date.now() - t0) / 1000) + 's'); } catch (e) { console.log('GAGAL', A, e.message.slice(0, 700)); for (const c of b.contexts()) for (const p of c.pages()) await shot(p, `galat-${A}`).catch(() => {}); }
await b.close();
