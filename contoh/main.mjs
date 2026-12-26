// Memainkan halaman contoh di WebKit seukuran iPhone.
import { webkit, chromium } from 'playwright';
import { execSync } from 'child_process';
import { readFileSync } from 'fs';
const T = await import(process.env.ISI.replace('isi.json', 'tegel.mjs'));
const ISI = JSON.parse(readFileSync(process.env.ISI, 'utf8'));
const K = g => `surepath:agent-game:${g}:contoh`;
const papan = (text, level = 'sedang') => ({ [K('catur')]: { version: 1, matches: [{ id: 'contoh01', mode: 'bot', level, me: 0, text }] } });
const JENDELA = '.agg button, .agg b, .agg small, .agg p, .agg h2, [role=dialog] button, [role=dialog] b, [role=dialog] small, [role=dialog] p';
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
  const luar = [...document.querySelectorAll('.agg button, .agg h2, .agg p, .agj-box, .agj-board, .agm-board, .agm-tools')].map(e => [e, e.getBoundingClientRect()]).filter(([, r]) => r.width > 0 && (r.right > innerWidth + 1 || r.left < -1 || r.bottom > innerHeight + 1)).map(([e, r]) => `${(e.textContent || '').slice(0, 14)} ${Math.round(r.left)},${Math.round(r.right)},${Math.round(r.bottom)}`);
  const potong = [...document.querySelectorAll('.agg button, .agg h2, .agg p, .agg small, .agm-tile *, .agn-rank *, .agt-pick *')].filter(e => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline').map(e => (e.textContent || '').slice(0, 20));
  const box = s => { const r = document.querySelector(s)?.getBoundingClientRect(); return r ? [r.left, r.top, r.right, r.bottom].map(Math.round) : null; };
  return { gulirY: d.scrollHeight - innerHeight, gulirX: d.scrollWidth - innerWidth, kecil, luar, potong, bukit: box('.agr-kuis__hill'), gambar: box('.agr-beda__pic'), kisi: box('.agr-kata__grid'), kunci: box('.agr-kata__keys') };
})));
const adegan = {
  async caturmain() {
    // Anda makan menteri lawan: lawannya kaget, lalu berpikir, lalu jalan.
    let p = await buka('#catur', { simpan: papan('GGEI') }); await shot(p, 'x1-mulai');
    await p.getByRole('button', { name: /^f3,/ }).click(); await p.waitForTimeout(250); await shot(p, 'x2-pilih'); await p.getByRole('button', { name: /^g5,/ }).click(); await p.waitForTimeout(500); await shot(p, 'x3-makan'); const t = Date.now();
    for (let i = 0; i < 60; i += 1) { if (await p.getByText('Giliran Anda').count()) break; await p.waitForTimeout(150); } console.log('  komputer berpikir', Date.now() - t + 500); await p.waitForTimeout(400); await shot(p, 'x4-balas');
    await p.getByRole('button', { name: 'Colek Kancil' }).click(); await p.waitForTimeout(500); await shot(p, 'x5-colek');
    await p.getByRole('button', { name: /^Waktu/ }).last().click(); await p.waitForTimeout(600); await shot(p, 'x6-waktu'); await ukur(p, 'lembar waktu'); await p.getByRole('button', { name: '30 detik' }).click(); await p.getByRole('button', { name: 'Kembali ke papan' }).click(); await p.waitForTimeout(24000); await shot(p, 'x7-mepet'); await p.waitForTimeout(8000); await shot(p, 'x8-habis'); await p.context().close();
    // Lawan makan menteri Anda: tertawa.
    p = await buka('#catur', { simpan: papan('GG2C', 'serius') }); await p.getByRole('button', { name: /^a2,/ }).click(); await p.getByRole('button', { name: /^a3/ }).click();
    for (let i = 0; i < 60; i += 1) { if (await p.locator('[data-mood="tertawa"]').count()) break; await p.waitForTimeout(150); } await p.waitForTimeout(450); await shot(p, 'x9-tertawa'); await p.context().close();
    // Skakmat lalu hasil dan lencana.
    p = await buka('#catur', { simpan: papan('GG276C', 'santai') }); await p.getByRole('button', { name: /^h5,/ }).click(); await p.getByRole('button', { name: /^f7,/ }).click(); await p.waitForTimeout(900); await shot(p, 'x10-menang'); await p.waitForTimeout(2600); await shot(p, 'x11-hasil'); await ukur(p, 'hasil catur');
    await p.getByRole('button', { name: 'Ganti lawan' }).click(); await p.waitForTimeout(700); await shot(p, 'x12-pilih'); await ukur(p, 'pilih lawan'); console.log('  simpanan', await p.evaluate(() => JSON.stringify([localStorage.getItem('surepath:agent-game:naik:contoh'), localStorage.getItem('surepath:agent-game:catur:contoh')])));
  },
  async tegelmain() {
    const p = await buka('#tegel', { simpan: { [K('tegel')]: ISI.tegel } }); await shot(p, 'j1-lanjut'); await ukur(p, 'tegel');
    const act = a => p.locator(`.agj-key[data-act="${a}"]`); await act('kiri').click(); await p.waitForTimeout(3200); await shot(p, 'j2-jatuh'); await act('putar').click(); await act('kanan').click(); await act('kanan').click(); await p.waitForTimeout(300); await shot(p, 'j3-geser');
    await act('palu').click(); await p.waitForTimeout(250); await shot(p, 'j4-palu');
    const papan_ = p.locator('.agj-screen'); const r = await papan_.boundingBox(); await p.touchscreen.tap(r.x + 100, r.y + 100); await p.waitForTimeout(200);
    // Bermain sungguhan: tempat terbaik tiap tegel dihitung dengan aturan yang sama, lalu dijalankan lewat tombol.
    const nilai = g => { let lubang = 0, tinggi = 0, kasar = 0, lalu = -1; for (let x = 0; x < 8; x += 1) { let puncak = 14; for (let y = 0; y < 14; y += 1) { if (g[y * 8 + x] > 0) { if (puncak === 14) puncak = y; } else if (puncak < 14) lubang += 1; } const t = 14 - puncak; tinggi += t * t; if (lalu >= 0) kasar += Math.abs(t - lalu); lalu = t; } return lubang * 14 + tinggi * 0.35 + kasar * 1.6; };
    let baris = 0, foto = false; const batas = Date.now() + 150000; for (let n = 0; n < 400 && Date.now() < batas; n += 1) {
      const b = await p.evaluate(() => { let f = document.querySelector('.agj-tegel'); f = f[Object.keys(f).find(x => x.startsWith('__reactFiber'))]; let b; while (f && !b) { let h = f.memoizedState; while (h) { if (h.memoizedState?.grid && h.memoizedState?.piece) { b = h.memoizedState; break; } h = h.next; } f = f.return; } return b; });
      if (!b) break; baris = b.rows; let baik = null;
      for (let putar = 0, q = b; putar < 4 && q; putar += 1, q = T.spin(q)) for (const arah of [-1, 1]) for (let k = 0, w = q; w && k < 9; k += 1, w = T.shift(w, arah, 0)) { const d = T.settle({ ...w, piece: T.landing(w) }); const v = d.over ? 1e6 : nilai(d.board.grid) - d.full.length * 22; if (!baik || v < baik.v) baik = { v, putar, geser: arah * k }; }
      await p.evaluate(async ({ putar, geser }) => { const tekan = a => { const e = document.querySelector(`.agj-key[data-act="${a}"]`); e.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); e.dispatchEvent(new PointerEvent('pointerup', { bubbles: true })); }; const jeda = () => new Promise(ok => setTimeout(ok, 30)); for (let i = 0; i < putar; i += 1) { tekan('putar'); await jeda(); } for (let i = 0; i < Math.abs(geser); i += 1) { tekan(geser < 0 ? 'kiri' : 'kanan'); await jeda(); } tekan('jatuh'); }, baik);
      if (!foto && await p.locator('[data-full]').count()) { foto = true; await shot(p, 'j5-baris'); } await p.waitForTimeout(foto ? 320 : 120); if (n === 20) await shot(p, 'j6-tengah'); if (await p.locator('[data-over]').count()) break;
    }
    console.log('  baris', baris, 'selesai', await p.locator('[data-over]').count()); await shot(p, 'j6-akhir');
    for (let i = 0; i < 40 && !(await p.locator('[data-over]').count()); i += 1) { await act('jatuh').click({ timeout: 1500 }).catch(() => {}); await p.waitForTimeout(350); }
    await p.waitForTimeout(1700); await shot(p, 'j7-selesai'); await ukur(p, 'tegel selesai');
    if (await p.getByRole('button', { name: 'Main lagi' }).count()) { await p.getByRole('button', { name: 'Main lagi' }).click(); await p.waitForTimeout(900); }
    await p.getByRole('button', { name: 'Tanpa waktu' }).click(); await p.waitForTimeout(300); await shot(p, 'j8-tanpa'); await p.reload(); await p.waitForTimeout(900); await shot(p, 'j9-muat');
    const f = await p.evaluate(() => new Promise(ok => { const s = []; const go = n => { s.push(n); if (s.length < 60) requestAnimationFrame(go); else ok(s.slice(1).map((x, i) => x - s[i]).sort((a, b) => a - b)); }; requestAnimationFrame(go); })); console.log('  bingkai', f[30].toFixed(1), f[56].toFixed(1));
  },
  async ularmain() {
    let p = await buka('#ular', { simpan: { [K('ular')]: ISI.ular } }); await shot(p, 'l1-lanjut'); await ukur(p, 'ular'); await p.keyboard.press('ArrowRight'); await p.waitForTimeout(420); await shot(p, 'l2-makan'); await p.waitForTimeout(900); await shot(p, 'l3-tembus');
    const f = await p.evaluate(() => new Promise(ok => { const s = []; const go = n => { s.push(n); if (s.length < 60) requestAnimationFrame(go); else ok(s.slice(1).map((x, i) => x - s[i]).sort((a, b) => a - b)); }; requestAnimationFrame(go); })); console.log('  bingkai', f[30].toFixed(1), f[56].toFixed(1));
    for (let i = 0; i < 24; i += 1) { await p.keyboard.press(['ArrowDown', 'ArrowLeft', 'ArrowUp', 'ArrowRight'][i % 4]); await p.waitForTimeout(260); if (await p.locator('[data-over]').count()) break; } await p.waitForTimeout(400); await shot(p, 'l4-tabrak'); await p.waitForTimeout(1500); await shot(p, 'l5-hasil'); await ukur(p, 'ular hasil'); await p.context().close();
    p = await buka('#ular'); const r = await p.locator('.agj-garden').boundingBox(); const geser = async (dx, dy) => { const x = r.x + r.width / 2, y = r.y + r.height / 2; await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(x + dx, y + dy, { steps: 4 }); await p.mouse.up(); };
    await geser(0, 60); await p.waitForTimeout(700); await geser(-60, 0); await p.waitForTimeout(700); await shot(p, 'l6-geser'); await p.getByRole('button', { name: 'Atas' }).click(); await p.waitForTimeout(500); await p.getByRole('button', { name: 'Santai' }).click(); await p.waitForTimeout(300); await shot(p, 'l7-santai');
  },
  async ularukur() {
    for (const [n, simpan] of [['lanjut', { [K('ular')]: ISI.ular }], ['baru', undefined], ['lanjut lagi', { [K('ular')]: ISI.ular }]]) {
      const ctx = await b.newContext({ viewport: IP, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
      await ctx.addInitScript(s => { for (const [k, v] of Object.entries(s ?? {})) localStorage.setItem(k, JSON.stringify(v)); window.__f = []; const go = t => { window.__f.push(Math.round(t)); requestAnimationFrame(go); }; requestAnimationFrame(go); }, simpan);
      const p = await ctx.newPage(); await p.goto(URL_ + '#ular'); await p.waitForTimeout(1500); await p.keyboard.press('ArrowRight'); await p.waitForTimeout(1500);
      console.log('  ', n, await p.evaluate(() => { const f = window.__f; const besar = f.slice(1).map((x, i) => [x, x - f[i]]).filter(([, d]) => d > 60); const g = performance.getEntriesByType('resource').filter(r => /buah|ular|batu/.test(r.name)).map(r => r.name.split('/').pop().slice(0, 12) + ':' + Math.round(r.responseEnd)); return JSON.stringify({ bingkai: f.length, akhir: f[f.length - 1], besar, g }); }));
      await shot(p, `lu-${n.replace(' ', '-')}`); await ctx.close();
    }
  },
  async congklakmain() {
    const p = await buka('#congklak'); await p.waitForTimeout(500); await shot(p, 'o1-pilih'); await p.getByRole('button', { name: /Lihat caranya/ }).click(); await p.waitForTimeout(600); await shot(p, 'o2-cara'); await ukur(p, 'cara main'); await p.getByRole('button', { name: 'Mengerti' }).click(); await p.waitForTimeout(500); await p.getByRole('button', { name: /^Kancil/ }).click(); await p.waitForTimeout(900); await shot(p, 'o3-mulai'); await ukur(p, 'congklak');
    await p.getByRole('button', { name: /^Lubang Anda ke-3/ }).click(); await p.waitForTimeout(700); await shot(p, 'o4-sebar'); let giliran = 1;
    for (let i = 0; i < 700; i += 1) {
      if (await p.getByRole('button', { name: 'Hasil' }).count()) break;
      const bisa = p.locator('.agj-hole[data-can]'); if (await bisa.count()) { giliran += 1; if (giliran === 5) { await p.getByRole('button', { name: 'Petunjuk' }).click(); await p.waitForTimeout(500); await shot(p, 'o5-petunjuk'); } await bisa.nth(giliran % (await bisa.count())).click({ timeout: 2000 }).catch(() => {}); await p.waitForTimeout(200); await p.locator('.agj-board').dispatchEvent('pointerdown'); }
      else { await p.waitForTimeout(250); await p.locator('.agj-board').dispatchEvent('pointerdown'); if (i === 40) await shot(p, 'o6-tengah'); }
    }
    console.log('  giliran', giliran); await p.waitForTimeout(600); await shot(p, 'o7-selesai'); await p.waitForTimeout(3200); await shot(p, 'o8-hasil'); await ukur(p, 'hasil congklak'); console.log('  biji', await p.locator('.agj-seed').count(), await p.locator('[role=dialog] strong').first().textContent().catch(() => '?'));
  },
  async katamain() {
    const main = async (word, level, n, guesses = []) => { const p = await buka('#kata', { simpan: { [K('kata')]: { version: 1, day: 2, guesses: ['GAJAH'], hints: [], lastWin: 2, streak: 2, level, seen: [word], run: { word, guesses, hints: [] } } } }); await shot(p, `w-${n}-mulai`); await ukur(p, `kata ${n}`); return p; };
    const isi = async (p, word) => { const kosong = await p.evaluate(() => [...document.querySelectorAll('[data-current] > span')].map(e => !e.dataset.fixed)); for (let i = 0; i < word.length; i += 1) if (kosong[i]) await p.locator('.agr-kata__keys').getByRole('button', { name: word[i], exact: true }).click(); await p.getByRole('button', { name: 'Tebak', exact: true }).click(); await p.waitForTimeout(1300); };
    let p = await main('API', 1, 3); await isi(p, 'ADU'); await isi(p, 'API'); await shot(p, 'w-3-ketemu'); await ukur(p, 'kata 3 ketemu'); await p.context().close();
    p = await main('PELABUHAN', 12, 9, ['PENUMPANG']); await p.getByRole('button', { name: /^Beri satu huruf/ }).click(); await p.waitForTimeout(300); await shot(p, 'w-9-bantu'); await p.context().close();
    p = await main('PERTANYAAN', 14, 10); await isi(p, 'PENGALAMAN'); await shot(p, 'w-10-satu'); await isi(p, 'PERTANYAAN'); await p.waitForTimeout(500); await shot(p, 'w-10-ketemu'); await ukur(p, 'kata 10 ketemu'); await p.getByRole('button', { name: 'Kata hari ini' }).click(); await p.waitForTimeout(500); await shot(p, 'w-hari'); await p.context().close();
    const q = await buka('#kata', { vp: { width: 320, height: 568 }, simpan: { [K('kata')]: { version: 1, day: 2, guesses: ['GAJAH'], hints: [], lastWin: 2, streak: 2, level: 14, seen: [], run: { word: 'PERTANYAAN', guesses: ['PENGALAMAN'], hints: [] } } } }); await shot(q, 'w-320-10'); await ukur(q, 'kata 10 di 320');
  },
  async lencana() {
    const simpan = { [K('naik')]: { version: 1, stars: 87, played: ['kuis', 'kata', 'catur', 'tegel'], badges: ['puncak', 'jeli', 'kura', 'lantai', 'lumbung', 'sekali'] } };
    for (const [n, vp, gelap] of [['390', IP, false], ['320', { width: 320, height: 568 }, false], ['gelap', IP, true]]) { const p = await buka('', { vp, gelap, simpan }); await shot(p, `y-${n}-daftar`); await p.locator('.agn-rank').click(); await p.waitForTimeout(700); await shot(p, `y-${n}-lencana`); await ukur(p, `lencana ${n}`); if (n === '390') { await p.locator('.agn-shelf li').last().scrollIntoViewIfNeeded(); await p.waitForTimeout(300); await shot(p, 'y-390-bawah'); } await p.context().close(); }
    const p = await buka('', { simpan }); await p.screenshot({ path: `${OUT}/y-penuh.png`, fullPage: true });
  },
  async bedamain() {
    // Tiap tempat, siang sampai malam: gambar acak dari ronde 1, 4, 8, 12.
    const p = await buka('#beda'); const titik = () => p.evaluate(() => { let n = document.querySelector('.agr-beda'); n = n[Object.keys(n).find(x => x.startsWith('__reactFiber'))]; while (n) { let h = n.memoizedState; while (h) { if (h.memoizedState?.spots) return { spots: h.memoizedState.spots, theme: h.memoizedState.theme, light: h.memoizedState.light }; h = h.next; } n = n.return; } return null; });
    const ketuk = async (x, y, i = 0) => { const r = await p.locator('.agr-beda__pic').nth(i).boundingBox(); await p.touchscreen.tap(r.x + r.width * x / 100, r.y + r.height * y / 100); };
    for (let r = 1; r <= 20; r += 1) { const s = await titik(); await shot(p, `n-${String(r).padStart(2, '0')}-${s.theme}-${s.light}`); for (const q of s.spots) await ketuk(q.x, q.y, r % 2); await p.waitForTimeout(500); if (r === 1) await shot(p, 'n-ketemu'); await p.waitForTimeout(1750); }
    await ukur(p, 'beda ronde 21');
  },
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
      for (const g of ['', '#kuis', '#beda', '#kata', '#tumpuk', '#catur', '#tegel', '#ular', '#congklak']) { const p = await buka(g, { vp, simpan: g === '#catur' ? { 'surepath:agent-game:catur:contoh': { version: 1, matches: [{ id: 'contoh01', mode: 'bot', level: 'sedang', me: 0, text: '' }] } } : undefined }); await shot(p, `u-${n}-${g.slice(1) || 'daftar'}`); await ukur(p, `${n} ${g || 'daftar'}`); await p.context().close(); }
  },
  async catur() {
    for (const [n, vp] of [['320', { width: 320, height: 568 }], ['360', { width: 360, height: 740 }], ['390', IP]]) {
      const p = await buka('#catur', { vp, simpan: { 'surepath:agent-game:catur:contoh': { version: 1, matches: [{ id: 'contoh01', mode: 'link', level: 'sedang', me: 0, text: 'G', reaction: null, sent: false }] } } }); await shot(p, `c-${n}`);
      console.log('  petak', n, await p.evaluate(() => { const b = document.querySelector('.agm-board').getBoundingClientRect(); const q = [...document.querySelectorAll('.agm-square')].map(e => e.getBoundingClientRect()); return [b.width / 8, Math.min(...q.map(r => r.height)), Math.max(...q.map(r => r.height)), q.length].join(' '); })); await p.context().close();
    }
  },
  async lain() {
    for (const g of ['', '#kuis', '#beda', '#kata', '#tumpuk', '#catur', '#tegel', '#ular', '#congklak']) { const p = await buka(g, { gelap: true, simpan: g === '#catur' ? { 'surepath:agent-game:catur:contoh': { version: 1, matches: [{ id: 'contoh01', mode: 'bot', level: 'sedang', me: 0, text: '' }] } } : undefined }); await shot(p, `g-${g.slice(1) || 'daftar'}`); await p.context().close(); }
    const p = await buka(''); await shot(p, 'd-daftar'); await ukur(p, 'daftar'); await p.screenshot({ path: `${OUT}/d-daftar-penuh.png`, fullPage: true });
    const q = await buka('#kuis', { tenang: true }); await shot(q, 'r-kuis');
  },
};
const t0 = Date.now();
try { await adegan[A](); console.log('OK', A, Math.round((Date.now() - t0) / 1000) + 's'); } catch (e) { console.log('GAGAL', A, e.message.slice(0, 700)); for (const c of b.contexts()) for (const p of c.pages()) await shot(p, `galat-${A}`).catch(() => {}); }
await b.close();
