import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const { webkit, chromium } = createRequire(process.env.NODE_PATH + '/x.js')('playwright');
const OUT = process.env.OUT, U = 'http://127.0.0.1:4173/'; mkdirSync(OUT, { recursive: true });
const HANYA = (process.env.HANYA || '').split(',').filter(Boolean);
const catat = (n, ...a) => console.log(`[${n}]`, ...a);
const jeda = ms => new Promise(r => setTimeout(r, ms));

async function periksa(p, n) {
  const m = await p.evaluate(() => {
    const o = [], app = document.querySelector('#app'), r = app.hidden ? document.body : document.querySelector('.hp'), R = r.getBoundingClientRect();
    if (document.documentElement.scrollWidth > innerWidth + 1) o.push(`halaman melebar ${document.documentElement.scrollWidth}>${innerWidth}`);
    const atasLembar = document.querySelector('.lembar-latar:not([hidden]) .lembar'), root = atasLembar || r;
    for (const e of root.querySelectorAll('*')) {
      if (e.closest('[hidden]') || e.closest('.dunia .lap')) continue; const b = e.getBoundingClientRect(); if (!b.width || !b.height) continue; const s = getComputedStyle(e); if (s.visibility === 'hidden' || s.opacity === '0') continue;
      const teks = [...e.childNodes].some(c => c.nodeType === 3 && c.textContent.trim());
      if (teks && !e.closest('[aria-hidden=true]')) { if (parseFloat(s.fontSize) < 11 && !e.closest('.papan')) o.push(`huruf ${s.fontSize}: ${e.textContent.trim().slice(0, 24)}`); if ((b.left < R.left - 1 || b.right > R.right + 1) && !e.closest('.naikan')) o.push(`keluar layar: ${e.className} ${e.textContent.trim().slice(0, 24)} ${Math.round(b.left)}..${Math.round(b.right)}`); if (e.scrollWidth > e.clientWidth + 1 && s.overflow !== 'visible' && s.display !== 'inline') o.push(`terpotong: ${e.textContent.trim().slice(0, 30)}`); }
      if (e.tagName === 'BUTTON' && !e.closest('.papan') && !e.closest('.peta') && !e.classList.contains('tautan') && !e.classList.contains('saklar') && (b.height < 40 || b.width < 40)) o.push(`tombol kecil ${Math.round(b.width)}x${Math.round(b.height)}: ${e.textContent.trim().slice(0, 20) || e.getAttribute('aria-label')}`);
      if (e.tagName === 'IMG' && e.complete && !e.naturalWidth) o.push(`gambar rusak ${e.getAttribute('src')}`);
      if (e.tagName === 'BUTTON' && !e.textContent.trim() && !e.getAttribute('aria-label') && !e.closest('[aria-hidden=true]') && e.getAttribute('aria-hidden') !== 'true') o.push(`tombol tanpa nama ${e.className}`);
    }
    return [...new Set(o)].slice(0, 12);
  });
  if (m.length) catat(n, 'MASALAH', JSON.stringify(m)); else catat(n, 'rapi');
}
async function baru(b, n, o = {}) {
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: b.browserType().name() === 'webkit' ? true : undefined, locale: 'id-ID', ...o });
  const p = await c.newPage(); p.on('pageerror', e => catat(n, 'GALAT', e.message)); p.on('console', m => m.type() === 'error' && catat(n, 'console', m.text())); p.on('requestfailed', r => catat(n, 'gagal muat', r.url()));
  await p.goto(U, { waitUntil: 'load' }); await p.evaluate(() => document.fonts.ready); p.setDefaultTimeout(9000);
  p.foto = async (k, x = {}) => { await p.screenshot({ path: `${OUT}/${n}-${k}.png`, ...x }); await periksa(p, `${n}-${k}`); };
  return p;
}
const tekan = (p, s) => p.locator(s).first().tap();
const teks = (p, t) => p.locator('.hp').getByRole('button', { name: t }).first().tap();

const jawabBenar = p => p.evaluate(() => { const t = document.querySelector('.tj .kasus p').textContent, c = Tameng.KASUS.find(k => k.teks === t); return c?.jawab; });
const kotakQ = q => `.papan [data-q="${(8 - +q[1]) * 16 + q.charCodeAt(0) - 97}"]`;
async function langkahCatur(p, ls) { for (const l of ls) { await tekan(p, kotakQ(l.slice(0, 2))); await jeda(60); await tekan(p, kotakQ(l.slice(2, 4))); await jeda(420); } }

const UJI = {
  async usulan(b) {
    for (const [k, w, h, x] of [['390', 390, 844, {}], ['320', 320, 640, {}], ['gelap', 390, 844, { colorScheme: 'dark' }], ['lebar', 1280, 860, {}]]) { const p = await baru(b, `usulan-${k}`, { viewport: { width: w, height: h }, ...x }); await p.evaluate(() => { document.querySelectorAll('img[loading]').forEach(i => { i.loading = 'eager'; }); }); await jeda(400); await p.foto('penuh', { fullPage: true }); if (k === 'lebar') { await p.evaluate(() => { App.simpan('juragan.aturan', 1); App.buka('juragan'); }); await jeda(700); await p.evaluate(() => document.querySelector('[data-j=berdua]').click()); await jeda(700); await p.foto('bingkai'); } await p.context().close(); }
  },
  async menu(b) {
    for (const [k, x] of [['terang', {}], ['gelap', { colorScheme: 'dark' }], ['kecil', { viewport: { width: 360, height: 640 } }]]) {
      const p = await baru(b, `menu-${k}`, x); await tekan(p, '[data-buka=beranda]'); await jeda(2500); const f = p.frameLocator('iframe'); await f.locator('.sm-kartu').waitFor(); await p.foto('1-beranda');
      await f.locator('.sm-kartu').evaluate(e => e.scrollIntoView({ block: 'center' })); await jeda(500); if (k === 'terang') { await f.locator('.sm-kartu').evaluate(() => { scrollTo(0, scrollY - 60); }); await jeda(1200); } await p.foto('2-kartu'); await f.locator('.sm-kartu').tap(); await jeda(700); await p.foto('3-ruang');
      await p.locator('.ruang').evaluate(e => e.scrollTo(0, 9999)); await jeda(200); await p.foto('4-ruang-bawah'); await tekan(p, '[data-a=ajak]'); await tekan(p, '[data-a=nama]'); await jeda(350); catat('menu', await p.locator('.nm').textContent(), await p.locator('.saklar').getAttribute('aria-checked')); await p.context().close();
    }
  },
  async tameng(b) {
    const p = await baru(b, 'tameng'); await tekan(p, '[data-buka=tameng]'); await jeda(600); await p.foto('1-mula'); await teks(p, 'Mulai dari Jakarta'); await jeda(1600); await p.foto('2-jalan');
    let kota = 0, n = 0;
    while (n < 60) { n++;
      if (await p.locator('.lembar').count()) { const t = await p.locator('.lembar h2').textContent(); if (t.startsWith('Berikutnya')) { kota++; if (kota === 1 || kota === 3) await p.foto(`3-kota-${kota}`); if (kota === 5) break; await tekan(p, '.lembar .btn'); await jeda(500); if (kota === 3) { await jeda(900); await p.foto('4-enam-tameng'); } continue; } }
      const j = await jawabBenar(p); if (!j) { await jeda(200); continue; } const h = await p.locator(`[data-t=${j}]`).isDisabled().catch(() => true); if (h) { await jeda(120); continue; }
      await p.locator(`[data-t=${j}]`).tap(); if (n === 3) { await jeda(230); await p.foto('5-benar'); } await jeda(900);
    }
    catat('tameng', 'sampai kota', kota, 'skor', await p.locator('.skor').textContent());
    await tekan(p, '.lembar .btn'); await jeda(700); const j = await jawabBenar(p); await p.locator(`.pilihan button:not([data-t=${j}])`).first().tap(); await jeda(300); await p.foto('6-salah'); await jeda(800); await p.foto('7-sebab'); await teks(p, 'Lanjut jalan'); await jeda(500);
    await tekan(p, '[data-a=jeda]'); await jeda(500); await p.foto('8-jeda'); const s1 = await p.locator('.waktu').evaluate(e => e.style.transform); await jeda(900); const s2 = await p.locator('.waktu').evaluate(e => e.style.transform); catat('tameng', 'waktu berhenti saat jeda', s1 === s2); await teks(p, 'Lanjut jalan');
    await p.reload(); await jeda(500); await tekan(p, '[data-buka=tameng]'); await jeda(500); await p.foto('9-lanjut'); await teks(p, 'Lanjut jalan');
    for (let i = 0; i < 2; i++) { await p.locator('.lembar').waitFor({ timeout: 12000 }); await jeda(200); await tekan(p, '.lembar .btn'); await jeda(500); }
    await jeda(300); await p.foto('10-hasil'); await p.context().close();
  },
  async kecil(b) {
    for (const [k, x] of [['se', { viewport: { width: 375, height: 600 } }], ['320', { viewport: { width: 320, height: 568 } }], ['gelap', { colorScheme: 'dark' }]]) {
      const p = await baru(b, `kecil-${k}`, x); await p.evaluate(() => { const s = new Set(); const q = Tameng.susun(3, s); App.simpan('tameng', { main: true, label: 'x', st: { kota: 3, no: 0, nyawa: 2, skor: 2310, runtun: 2, benar: 14, jumlah: 15, luput: [15], sudah: [], antre: q.map(c => c.id) } }); App.simpan('juragan.aturan', 1); });
      await p.evaluate(() => App.buka('tameng')); await jeda(500); await teks(p, 'Lanjut jalan'); await jeda(1500); await p.foto('tameng'); await p.evaluate(() => App.keluar());
      await p.evaluate(() => App.buka('catur')); await jeda(300); await p.foto('catur-lawan'); await tekan(p, '[data-j=berdua]'); await jeda(400); await langkahCatur(p, ['e2e4', 'd7d5', 'e4d5']); await tekan(p, kotakQ('d8')); await jeda(300); await p.foto('catur'); await p.evaluate(() => App.keluar());
      await p.evaluate(() => App.buka('juragan')); await jeda(400); await tekan(p, '[data-j=berdua]'); await jeda(700); await p.foto('juragan'); await p.context().close();
    }
  },
  async catur(b) {
    const p = await baru(b, 'catur'); await tekan(p, '[data-buka=catur]'); await jeda(600); await p.foto('1-lawan'); await tekan(p, '[data-j=robot]'); await jeda(500); await p.foto('2-tingkat'); await tekan(p, '[data-j=sedang]'); await jeda(500);
    await tekan(p, kotakQ('e2')); await jeda(250); await p.foto('3-pilih'); await tekan(p, kotakQ('e4')); await jeda(200); await p.foto('4-berpikir'); await p.waitForFunction(() => App.kini.coba.ms.length === 2, null, { timeout: 9000 }); await jeda(400); await p.foto('5-balas');
    // geser dengan jari (tetikus)
    const a = await p.locator(kotakQ('g1')).boundingBox(), z = await p.locator(kotakQ('f3')).boundingBox(); await p.mouse.move(a.x + 20, a.y + 20); await p.mouse.down(); await p.mouse.move(a.x, a.y - 30, { steps: 4 }); await p.foto('6-geser'); await p.mouse.move(z.x + 20, z.y + 20, { steps: 5 }); await p.mouse.up(); await p.waitForFunction(() => App.kini.coba.ms.length >= 3, null, { timeout: 5000 }); await p.waitForFunction(() => App.kini.coba.ms.length === 4, null, { timeout: 9000 }); await jeda(300);
    for (let i = 0; i < 8; i++) { const n = await p.evaluate(() => App.kini.coba.ms.length); const m = await p.evaluate(() => { const { s } = App.kini.coba; const m = Catur.pilih({ ...s, b: s.b.slice(), raja: [...s.raja] }, 'santai'); return m ? [Catur.dari(m), Catur.ke(m)] : null; }); if (!m) break; await tekan(p, `.papan [data-q="${m[0]}"]`); await tekan(p, `.papan [data-q="${m[1]}"]`); if (await p.locator('.promosi').count()) await tekan(p, '.promosi button'); await p.waitForFunction(k => App.kini.coba.ms.length >= k || document.querySelector('.lembar'), n + 2, { timeout: 9000 }); await jeda(320); }
    await p.foto('7-tengah'); const n = await p.evaluate(() => App.kini.coba.ms.length); await tekan(p, '[data-a=undo]'); await jeda(300); catat('catur', 'urungkan', n, await p.evaluate(() => App.kini.coba.ms.length));
    // berdua: skakmat empat langkah
    await tekan(p, '[data-a=menu]'); await jeda(400); await p.foto('8-menu'); await tekan(p, '[data-j=baru]'); await jeda(400); await tekan(p, '[data-j=berdua]'); await jeda(400); await langkahCatur(p, ['e2e4', 'e7e5', 'f1c4', 'b8c6', 'd1h5', 'g8f6', 'h5f7']); await jeda(900); await p.foto('9-mat'); await tekan(p, '[data-j=lihat]'); await jeda(300); await p.foto('10-papan-mat');
    // promosi
    await p.evaluate(() => { App.simpan('catur', { main: true, label: 'x', g: { mode: 'berdua', saya: 0 }, teks: (() => { let s = Catur.baca(), t = []; for (const l of ['a2a4', 'b7b5', 'a4b5', 'a7a6', 'b5a6', 'c8b7', 'a6b7', 'b8c6']) { const q = x => (8 - +x[1]) * 16 + x.charCodeAt(0) - 97; const m = Catur.langkah(s).find(m => Catur.dari(m) === q(l.slice(0, 2)) && Catur.ke(m) === q(l.slice(2))); if (!m) throw new Error(l); Catur.jalan(s, m); t.push(m); } return Catur.tulis(t); })() }); App.keluar(); App.buka('catur'); }); await jeda(500);
    await langkahCatur(p, ['b7a8']); await jeda(300); await p.foto('11-promosi'); await tekan(p, '.promosi [data-j="5"]'); await jeda(500); await p.foto('12-menteri');
    // lewat WhatsApp
    await tekan(p, '[data-a=menu]'); await jeda(300); await tekan(p, '[data-j=baru]'); await jeda(300); await tekan(p, '[data-j=wa]'); await jeda(500); await langkahCatur(p, ['d2d4']); await p.foto('13-wa-kirim'); await teks(p, 'Kirim giliran'); await jeda(500); await p.foto('14-wa-pesan'); await tekan(p, '.lembar .btn'); await jeda(300); await teks(p, 'Lihat HP lawan'); await jeda(700); await p.foto('15-wa-lawan'); await langkahCatur(p, ['g8f6']); await tekan(p, '.tunggu [data-a=diam]'); await jeda(500); await p.foto('16-diam'); await tekan(p, '[data-j=robot]'); await p.waitForFunction(() => App.kini.coba.ms.length === 3, null, { timeout: 9000 }); await jeda(300); await p.foto('17-digantikan');
    await p.context().close();
  },
  async juragan(b) {
    const p = await baru(b, 'juragan'); await tekan(p, '[data-buka=juragan]'); await jeda(600); await p.foto('1-aturan'); await teks(p, 'Mengerti'); await jeda(500); await p.foto('2-lawan'); await tekan(p, '[data-j=robot]'); await jeda(300); await tekan(p, '[data-j=sedang]'); await jeda(900); await p.foto('3-mula');
    let foto = 4, badai = 0, giliran = 0; const mulai = Date.now();
    while (Date.now() - mulai < 200000) {
      const st = await p.evaluate(() => { const c = App.kini?.coba; return c ? { t: c.s.tahap, g: c.s.giliran, p: c.s.putaran, x: c.s.selesai } : null; }); if (!st) break;
      if (await p.locator('.lembar').count()) break;
      if (await p.locator('.badai').count() && badai < 2) { badai++; await jeda(350); await p.foto(`${foto++}-badai`); }
      if (st.g !== 0 || st.x) { await jeda(120); continue; }
      const k = p.locator('.krt button'); if (st.t === 'kartu' && await k.count()) { giliran++; const ix = await p.evaluate(() => Juragan.pilih(App.kini.coba.s).kartu); await k.nth(ix).tap(); if (giliran === 2) { await jeda(260); await p.foto(`${foto++}-jalan`); } await jeda(150); continue; }
      const a = p.locator('.aks button:not(.tutup)'); if (st.t === 'bangun' && await p.locator('.aks').count()) {
        if (giliran === 1 || giliran === 5) await p.foto(`${foto++}-bangun`);
        const r = await p.evaluate(() => { const s = Juragan.salin(App.kini.coba.s); const kode = ['r', 'b', 't', 'n']; for (const k of kode) { const a = Juragan.boleh(s).find(x => x[0] === k); if (a) return a; } return null; });
        if (r && await p.locator(`.aks [data-b=${r[0]}]`).count()) { await p.locator(`.aks [data-b=${r[0]}]`).tap(); await jeda(260); if (await p.locator('[data-b=batal]').count()) { if (!p.sudahBidik) { p.sudahBidik = 1; await p.foto(`${foto++}-bidik`); } await p.locator('.ptk.tuju').first().tap(); await jeda(260); } continue; }
        await p.locator('.aks .tutup').tap(); await jeda(200); continue;
      }
      await jeda(100);
    }
    await jeda(500); await p.foto(`${foto++}-hasil`); catat('juragan', 'giliran', giliran, 'detik', Math.round((Date.now() - mulai) / 1000)); if (await p.locator('[data-j=lihat]').count()) { await tekan(p, '[data-j=lihat]'); await jeda(300); await p.foto(`${foto++}-papan-akhir`); }
    await p.evaluate(() => { App.simpan('juragan', null); App.keluar(); App.buka('juragan'); }); await jeda(400); await tekan(p, '[data-j=wa]'); await jeda(500); await p.locator('.krt button').first().tap(); await jeda(1800); if (await p.locator('.aks').count()) await p.locator('.aks .tutup').tap(); await jeda(1500); await p.foto(`${foto++}-wa`); await teks(p, 'Lihat HP lawan'); await jeda(600); await p.foto(`${foto++}-wa-lawan`); await tekan(p, '[data-a=cuaca]'); await jeda(500); await p.foto(`${foto++}-ramalan`); await p.context().close();
  },
  async pertama(b) {
    for (const g of ['catur', 'beranda']) for (const [k, tunda] of [['dingin', 0]]) {
      const p = await baru(b, `pertama-${g}-${k}`); await jeda(tunda); await p.evaluate(() => { window.F = []; const t0 = performance.now(); const f = t => { F.push(Math.round(t - t0)); if (F.length < 90) requestAnimationFrame(f); }; document.addEventListener('click', () => { window.K = performance.now() - t0; }, { once: true, capture: true }); requestAnimationFrame(f); });
      await tekan(p, `[data-buka=${g}]`); const t0 = Date.now(); for (const ms of [400, 3000]) { await jeda(Math.max(0, ms - (Date.now() - t0))); await p.screenshot({ path: `${OUT}/pertama-${g}-${k}-${ms}.png` }); }
      const f = await p.evaluate(() => { const a = F.filter(x => x > K), d = a.slice(1).map((x, i) => x - a[i]); return { klik: Math.round(K), pertama: a[0], terlama: Math.max(...d) }; }); catat('pertama', g, k, JSON.stringify(f)); await p.context().close();
    }
  },
  async selidik(b) {
    const p = await baru(b, 'selidik'); await tekan(p, '[data-buka=beranda]'); await jeda(2500); const f = p.frames().find(x => x.url().includes('beranda.html'));
    const ukur = async n => { const l = await p.evaluate(() => { const r = q => { const e = document.querySelector(q); if (!e) return null; const b = e.getBoundingClientRect(); return [b.top, b.height, e.scrollTop].map(Math.round); }; return { if: r('iframe'), lyr: r('.lyr'), layar: r('.layar'), hp: r('.hp'), app: r('#app'), y: scrollY }; }); const d = await f.evaluate(() => { const r = q => { const e = document.querySelector(q); const b = e.getBoundingClientRect(), s = getComputedStyle(e); return [Math.round(b.top), Math.round(b.height), s.overflowY, s.marginTop, s.paddingTop, s.position, s.top]; }; return { html: r('html'), body: r('body'), app: r('.ag-app'), bar: r('.ag-topbar'), av: r('.ag-avatar'), y: scrollY, ih: innerHeight, sh: document.documentElement.scrollHeight }; }); catat('selidik', n, JSON.stringify(l), JSON.stringify(d)); };
    await ukur('A'); await p.evaluate(() => document.querySelector('.kerangka').remove()); await jeda(200); await ukur('tanpa kerangka');
    await f.evaluate(() => { for (const s of document.styleSheets) for (let i = s.cssRules.length - 1; i >= 0; i--) if (/scrollbar/.test(s.cssRules[i].selectorText + s.cssRules[i].cssText.slice(0, 60)) && !/ag-/.test(s.cssRules[i].selectorText)) s.deleteRule(i); }); await jeda(200); await ukur('tanpa scrollbar');
    await f.evaluate(() => document.querySelector('.sm-kartu').scrollIntoView({ block: 'center' })); await jeda(300); await ukur('gulir'); await p.foto('gulir');
  },
  async kerja(b) {
    const p = await baru(b, 'kerja'); await tekan(p, '[data-buka=kerja]'); await jeda(3400); await p.foto('1-order'); const s1 = await p.locator('.waktu').evaluate(e => e.style.transform); await jeda(700); catat('kerja', 'game berhenti', s1 === await p.locator('.waktu').evaluate(e => e.style.transform)); await tekan(p, '.kerja .btn'); await jeda(500); await p.foto('2-pindah'); await tekan(p, '.lembar .btn'); await jeda(600); catat('kerja', 'jalan lagi', s1 !== await p.locator('.waktu').evaluate(e => e.style.transform)); await p.context().close();
    const q = await baru(b, 'tenang', { reducedMotion: 'reduce' }); await tekan(q, '[data-buka=kerja]'); await jeda(900); await q.foto('tameng'); await q.context().close();
  },
  async lambat() {
    const b = await chromium.launch(), c = await b.newContext({ viewport: { width: 360, height: 740 }, deviceScaleFactor: 2, hasTouch: true }), p = await c.newPage(); await p.goto(U); const d = await c.newCDPSession(p); await d.send('Emulation.setCPUThrottlingRate', { rate: 6 });
    await p.evaluate(() => App.buka('tameng', { contoh: true })); await jeda(800); const f = await p.evaluate(() => new Promise(r => { const a = []; let l = performance.now(); const t = n => { a.push(n - l); l = n; a.length < 180 ? requestAnimationFrame(t) : r(a); }; requestAnimationFrame(t); })); f.sort((x, y) => x - y); catat('lambat', 'CPU 6x, bingkai tengah', f[90].toFixed(1), 'p95', f[171].toFixed(1), 'ms');
    const t = await p.evaluate(() => { const k = Catur.baca(); const m = performance.now(); Catur.pilih(k, 'serius'); return Math.round(performance.now() - m); }); catat('lambat', 'catur serius ms', t); await b.close();
  },
};
const b = await webkit.launch();
await Promise.all(Object.entries(UJI).filter(([k]) => !HANYA.length || HANYA.includes(k)).map(async ([k, f]) => { try { await f(b); catat(k, 'SELESAI'); } catch (e) { catat(k, 'GAGAL', e.message.split('\n').slice(0, 4).join(' | ')); } }));
await b.close();
