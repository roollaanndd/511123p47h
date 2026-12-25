// Memeriksa dan memotret halaman contoh (data karangan) di beberapa ukuran.
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const { chromium } = createRequire(`${process.cwd()}/package.json`)('playwright');
const OUT = process.env.OUT; mkdirSync(OUT, { recursive: true });
const B = await chromium.launch(); const URL_ = 'http://127.0.0.1:4173/';
const UK = { pc: { width: 1440, height: 900 }, lap: { width: 1180, height: 800 }, pane: { width: 720, height: 900 }, hp: { width: 390, height: 844 } };
let gagal = 0;
async function buka(uk, hash = '') {
  const ctx = await B.newContext({ viewport: UK[uk], deviceScaleFactor: uk === 'hp' ? 2 : 1, hasTouch: uk === 'hp', isMobile: uk === 'hp', locale: 'id-ID' });
  const p = await ctx.newPage(); p.on('pageerror', e => { gagal++; console.log('GALAT', uk, String(e).slice(0, 300)); });
  await p.goto(URL_ + hash); await p.waitForTimeout(700); return p;
}
const foto = async (p, n) => { await p.waitForTimeout(650); await p.screenshot({ path: `${OUT}/${n}.jpg`, type: 'jpeg', quality: 80 });
  const m = await p.evaluate(() => { const L = []; const vw = innerWidth; if (document.documentElement.scrollWidth > vw + 1) L.push('halaman melebar ' + document.documentElement.scrollWidth);
    const a = document.querySelector('#app'); for (const e of a.querySelectorAll('main,.berkas,.kertas,.lembar-i,.peta')) if (e.scrollWidth > e.clientWidth + 2) L.push('isi melebar ' + e.className + ' ' + e.scrollWidth + '>' + e.clientWidth);
    for (const e of document.querySelectorAll('button')) { const r = e.getBoundingClientRect(); if (r.width && r.height && (r.height < 32)) L.push('tombol pendek ' + e.textContent.trim().slice(0, 25) + ' ' + Math.round(r.height)); if (!e.textContent.trim() && !e.getAttribute('aria-label')) L.push('tombol tanpa nama ' + e.dataset.a); }
    return [...new Set(L)]; }); if (m.length) console.log(n, m.slice(0, 8).join(' | ')); };
const ketuk = async (p, t, o = {}) => { await p.locator('button:visible', { hasText: t }).first().click({ timeout: 4000, ...o }); await p.waitForTimeout(350); };
const uji = async (n, f) => { try { await f(); console.log('ok', n); } catch (e) { gagal++; console.log('GAGAL', n, String(e.message).slice(0, 260)); } };
await Promise.all([
  uji('alur A pc', async () => { const p = await buka('pc'); await foto(p, 'a-pc-b2b');
    await p.locator('.brs', { hasText: 'Tambah 6 truk' }).click(); await foto(p, 'a-pc-tawaran'); await ketuk(p, 'Terima penawaran'); await foto(p, 'a-pc-diterima');
    await ketuk(p, 'Lihat di Portal Asuransi'); await foto(p, 'a-pc-asuransi-seberang');
    await p.locator('.brs', { hasText: 'Armada 24 unit' }).click(); await foto(p, 'a-pc-asuransi-armada'); await ketuk(p, 'Minta STNK 2 unit'); await foto(p, 'a-pc-minta'); await ketuk(p, 'Kirim permintaan'); await ketuk(p, 'Lihat di Portal B2B'); await foto(p, 'a-pc-jawab');
    await ketuk(p, 'Unggah'); await ketuk(p, 'Unggah'); await ketuk(p, 'Kirim jawaban'); await ketuk(p, 'Lihat di Portal Asuransi'); await ketuk(p, 'Buat penawaran'); await foto(p, 'a-pc-tawar'); await p.fill('#f-premi', '90000000'); await ketuk(p, 'Kirim penawaran'); await ketuk(p, 'Urungkan'); await ketuk(p, 'Buat penawaran'); await ketuk(p, 'Kirim penawaran'); await ketuk(p, 'Lihat di Portal B2B'); await ketuk(p, 'Terima penawaran'); await ketuk(p, 'Bayar tagihan'); await ketuk(p, 'Bayar sekarang'); await ketuk(p, 'Lihat di Portal Asuransi'); await ketuk(p, 'Unggah polis induk'); await foto(p, 'a-pc-terbit'); }),
  uji('B pc', async () => { const p = await buka('pc', '#arah-b'); await foto(p, 'b-pc-b2b'); await p.locator('.kt', { hasText: 'Tambah 6 truk' }).click(); await foto(p, 'b-pc-laci'); await p.keyboard.press('Escape'); await ketuk(p, 'Portal Asuransi'); await foto(p, 'b-pc-asuransi'); await p.locator('.peta .srg button').nth(1).click(); await foto(p, 'b-pc-klaim'); }),
  uji('C pc', async () => { const p = await buka('pc', '#arah-c'); await foto(p, 'c-pc-b2b'); await p.fill('#f-pesan', 'Apakah bisa mulai 1 Januari?'); await p.keyboard.press('Enter'); await foto(p, 'c-pc-pesan'); await ketuk(p, 'Portal Asuransi'); await foto(p, 'c-pc-asuransi'); }),
  uji('lembar pc', async () => { const p = await buka('pc'); await p.keyboard.press('Control+k'); await p.fill('#f-cari', '1048'); await foto(p, 'x-pc-cari'); await p.keyboard.press('Escape'); await ketuk(p, 'Atur'); await foto(p, 'x-pc-atur'); await ketuk(p, 'Penjelasan'); await foto(p, 'x-pc-jelas'); await p.keyboard.press('Escape');
    for (const k of ['Memuat', 'Kosong', 'Gagal', 'Tanpa akses']) { await ketuk(p, 'Atur'); await ketuk(p, k); await foto(p, 'x-pc-' + k.split(' ')[0].toLowerCase()); } }),
  uji('hp A', async () => { const p = await buka('hp'); await foto(p, 'a-hp-b2b'); await p.locator('main').evaluate(e => e.scrollTo(0, 420)); await foto(p, 'a-hp-b2b-bawah'); await p.locator('.brs', { hasText: 'Klaim B 1048' }).click(); await foto(p, 'a-hp-klaim'); await ketuk(p, 'Unggah'); await ketuk(p, 'Unggah'); await ketuk(p, 'Kirim jawaban'); await foto(p, 'a-hp-terkirim'); await ketuk(p, 'Lihat di Portal Asuransi'); await foto(p, 'a-hp-asuransi-klaim'); await p.locator('.kbl').click(); await foto(p, 'a-hp-asuransi');
    await p.locator('.brs', { hasText: 'Armada 24 unit' }).click(); await foto(p, 'a-hp-armada'); await p.locator('main').evaluate(e => e.scrollTo(0, 620)); await foto(p, 'a-hp-unit'); }),
  uji('hp B', async () => { const p = await buka('hp', '#arah-b'); await foto(p, 'b-hp-b2b'); await p.locator('.kt:visible').first().click(); await foto(p, 'b-hp-laci'); }),
  uji('hp C', async () => { const p = await buka('hp', '#arah-c'); await foto(p, 'c-hp-b2b'); await p.locator('.brs').first().click(); await foto(p, 'c-hp-ruang'); await p.locator('.kbl').click(); await ketuk(p, 'Lainnya'); await foto(p, 'x-hp-lainnya'); }),
  uji('hp agen', async () => { const p = await buka('hp'); await ketuk(p, 'Portal Asuransi'); await p.locator('.brs', { hasText: 'Toyota Avanza' }).click(); await foto(p, 'a-hp-mitra'); await ketuk(p, 'Setujui'); await ketuk(p, 'Lihat di Agent App'); await foto(p, 'x-hp-agen'); await ketuk(p, 'Nasabah sudah bayar'); await foto(p, 'x-hp-agen-2'); }),
  uji('pane', async () => { for (const h of ['a', 'b', 'c']) { const p = await buka('pane', '#arah-' + h); await foto(p, `${h}-pane`); await p.context().close(); } }),
  uji('laptop', async () => { for (const h of ['a', 'b', 'c']) { const p = await buka('lap', '#arah-' + h); await foto(p, `${h}-lap`); await p.context().close(); } }),
  uji('layar', async () => { const p = await buka('hp'); await p.locator('.atur').click(); await ketuk(p, 'Komputer'); await foto(p, 'x-hp-modekomputer'); const q = await buka('pc'); await ketuk(q, 'Atur'); await q.locator('.lembar button', { hasText: /^HP$/ }).click(); await foto(q, 'x-pc-modehp'); }),
]);
console.log(gagal ? `ADA ${gagal} MASALAH` : 'SEMUA ALUR LULUS');
await B.close();
