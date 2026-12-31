// Ajakan memasang SurePath Mitra di website (v2.101.0), di browser sungguhan
// dengan lebar, sentuhan dan user agent ponsel. Foto layarnya masuk ke
// screenshots/pasang-web/. Yang TIDAK terbukti di sini: jendela pemasangan milik
// Chrome dan menu Safari, karena keduanya milik HP, bukan halaman.

import { test, expect, type Page } from '@playwright/test';
import { existsSync, mkdirSync } from 'node:fs';

const LOCAL_CHROME = [process.env.PLAYWRIGHT_CHROME_PATH ?? '', '/opt/pw-browsers/chromium', '/opt/pw-browsers/chromium-1194/chrome-linux/chrome'].find(p => existsSync(p));
const DIR = 'screenshots/pasang-web';

const UA = {
  komputer: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36',
  android: 'Mozilla/5.0 (Linux; Android 14; SM-A155F) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36',
  instagram: 'Mozilla/5.0 (Linux; Android 14; SM-A155F Build/UP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/143.0.0.0 Mobile Safari/537.36 Instagram 360.0.0.30.109 Android',
  iphone26: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Mobile/15E148 Safari/604.1',
  iphone18: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1',
  iphoneInstagram: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 360.0.0.30.109',
};
const HP = { viewport: { width: 390, height: 780 }, deviceScaleFactor: 1.5, isMobile: true, hasTouch: true };

test.use({ launchOptions: LOCAL_CHROME ? { executablePath: LOCAL_CHROME } : {}, ...HP, userAgent: UA.android });
test.beforeAll(() => mkdirSync(DIR, { recursive: true }));
test.beforeEach(async ({ page }) => {
  // Backend tidak dibutuhkan website; jangan menunggu jaringan luar.
  await page.route(/supabase\.co|googletagmanager|google-analytics|fonts\.g/, r => r.abort());
});

const lembar = (page: Page) => page.locator('.ps-lembar');
const foto = (page: Page, nama: string) => page.screenshot({ path: `${DIR}/${nama}.jpg`, type: 'jpeg', quality: 62 });
async function kunjungi(page: Page, alamat = '/') {
  await page.goto(alamat, { waitUntil: 'load' });
  await expect(lembar(page)).toBeVisible({ timeout: 20_000 });
  await page.waitForTimeout(2600); // gerak masuknya selesai
}
/** HP kertasnya melayang terus, jadi ikonnya tidak pernah "diam" menurut Playwright. */
const bukaIkon = async (page: Page) => {
  const kotak = (await page.getByRole('button', { name: 'Lihat isi aplikasi SurePath Mitra' }).boundingBox())!;
  await page.touchscreen.tap(kotak.x + kotak.width / 2, kotak.y + kotak.height / 2);
};
/** Tiruan prompt Chrome: yang nyata hanya datang di HP, setelah sekitar 30 detik. */
const promptSiap = (page: Page, outcome: 'accepted' | 'dismissed') => page.evaluate(hasil => {
  const e = new Event('beforeinstallprompt', { cancelable: true });
  Object.assign(e, { prompt: async () => {}, userChoice: Promise.resolve({ outcome: hasil, platform: 'web' }) });
  window.dispatchEvent(e);
}, outcome);
const tanpaGeserSamping = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);

test('Android: lembar terbuka sendiri, bisa dimainkan, dan memandu lewat menu Chrome', async ({ page }) => {
  test.setTimeout(60_000);
  await kunjungi(page);
  await foto(page, '01-android-lembar');
  await bukaIkon(page);
  await page.waitForTimeout(900);
  await expect(page.locator('.ps-panggung')).toHaveClass(/is-buka/);
  await foto(page, '02-android-pratinjau');
  await page.getByRole('button', { name: 'Pasang sekarang' }).click();
  await expect(page.getByRole('heading', { name: 'Pasang lewat menu Chrome' })).toBeVisible();
  await page.waitForTimeout(900);
  await foto(page, '03-android-panduan');
  // Prompt datang selagi panduannya dibaca: langsung menjadi satu tombol.
  await promptSiap(page, 'accepted');
  await expect(page.getByRole('heading', { name: 'Siap, tinggal satu tombol' })).toBeVisible();
  await page.getByRole('button', { name: 'Pasang sekarang' }).click();
  await expect(page.getByRole('heading', { name: 'SurePath Mitra masuk ke HP Anda' })).toBeVisible();
  await page.waitForTimeout(1300);
  await foto(page, '04-android-berhasil');
});

test('sesudah ditutup: bilah dan tombol di header tetap ada, lembarnya tidak mengejar', async ({ page }) => {
  await kunjungi(page);
  await page.getByRole('button', { name: 'Lihat website dulu' }).click();
  await expect(lembar(page)).toBeHidden();
  const bilah = page.getByRole('region', { name: 'Pasang SurePath Apps' });
  await expect(bilah).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Navigasi utama' }).getByRole('button', { name: 'Pasang' })).toBeVisible();
  await page.waitForTimeout(900);
  await foto(page, '05-bilah-beranda');
  await tanpaGeserSamping(page);

  await page.evaluate(() => window.scrollTo(0, 900));
  await expect(page.locator('.sk-bilah')).toHaveAttribute('data-turun', 'ya');
  await page.evaluate(() => window.scrollTo(0, 500));
  await expect(page.locator('.sk-bilah')).toHaveAttribute('data-turun', 'tidak');

  await page.reload({ waitUntil: 'load' });
  await expect(bilah).toBeVisible({ timeout: 20_000 });
  await page.waitForTimeout(2500);
  await expect(lembar(page)).toHaveCount(0);

  // Tombol Pasang di menu dulu tidak melakukan apa-apa di HP.
  await page.getByRole('navigation', { name: 'Navigasi utama' }).getByRole('button', { name: 'Pasang' }).click();
  await expect(page.getByRole('heading', { name: 'Pasang lewat menu Chrome' })).toBeVisible();
});

test('kunjungan pertama: pilihan cookie tidak tertutup selamanya', async ({ browser, baseURL }) => {
  const ctx = await browser.newContext({ ...HP, userAgent: UA.android, baseURL, storageState: { cookies: [], origins: [] } });
  const page = await ctx.newPage();
  await kunjungi(page);
  await foto(page, '06-kunjungan-pertama');
  await page.getByRole('button', { name: 'Lihat website dulu' }).click();
  await expect(lembar(page)).toBeHidden();
  await expect(page.locator('.sk-bilah')).toHaveCount(0); // menunggu pilihan cookie
  await page.waitForTimeout(500);
  await foto(page, '07-pilihan-cookie');
  await ctx.close();
});

test('halaman mitra dan halaman hukum', async ({ page }) => {
  await kunjungi(page, '/agents');
  await page.keyboard.press('Escape');
  await expect(lembar(page)).toBeHidden();
  await page.waitForTimeout(700);
  await foto(page, '08-halaman-mitra');
  await tanpaGeserSamping(page);
  await page.evaluate(() => localStorage.removeItem('sp_web_pasang'));
  await page.goto('/privacy', { waitUntil: 'load' });
  await expect(page.locator('.sk-bilah')).toBeVisible({ timeout: 20_000 });
  await page.waitForTimeout(2500);
  await expect(lembar(page)).toHaveCount(0);
});

for (const [nama, ua, judul] of [
  ['09-iphone-26', UA.iphone26, 'Cara pasang di iPhone'],
  ['10-iphone-18', UA.iphone18, 'Cara pasang di iPhone'],
  ['11-iphone-instagram', UA.iphoneInstagram, 'Buka di Safari dulu'],
  ['12-android-instagram', UA.instagram, 'Satu langkah lagi, buka di Chrome'],
] as const) {
  test.describe(nama, () => {
    test.use({ userAgent: ua });
    test('panduan yang tepat', async ({ page }) => {
      await kunjungi(page, '/?pasang=1');
      expect(new URL(page.url()).search).toBe('');
      await page.getByRole('button', { name: 'Pasang sekarang' }).click();
      await expect(page.getByRole('heading', { name: judul })).toBeVisible();
      await page.waitForTimeout(900);
      await foto(page, nama);
      if (nama.startsWith('09') || nama.startsWith('10')) {
        expect(new URL(page.url()).pathname).toBe('/agapps');
        await page.getByRole('button', { name: 'Nanti saja' }).click();
        await expect(lembar(page)).toBeHidden();
        expect(new URL(page.url()).pathname).toBe('/');
      }
      if (nama.startsWith('12')) {
        await expect(page.getByRole('link', { name: 'Buka di Chrome' })).toHaveAttribute('href', /^intent:\/\/.*package=com\.android\.chrome/);
      }
    });
  });
}

for (const [lebar, tinggi] of [[320, 568], [360, 640], [412, 915]] as const) {
  test(`muat di layar ${lebar}x${tinggi}`, async ({ page }) => {
    await page.setViewportSize({ width: lebar, height: tinggi });
    await kunjungi(page);
    await expect(page.getByRole('button', { name: 'Pasang sekarang' })).toBeInViewport({ ratio: 1 });
    await expect(page.getByRole('button', { name: 'Lihat website dulu' })).toBeInViewport({ ratio: 1 });
    await expect(page.getByRole('button', { name: 'Tutup', exact: true })).toBeInViewport({ ratio: 1 });
    await foto(page, `13-layar-${lebar}`);
    await page.getByRole('button', { name: 'Pasang sekarang' }).click();
    await expect(page.getByRole('button', { name: 'Nanti saja' })).toBeInViewport({ ratio: 1 });
    await page.getByRole('button', { name: 'Nanti saja' }).click();
    await expect(lembar(page)).toBeHidden();
    await tanpaGeserSamping(page);
    await foto(page, `14-beranda-${lebar}`);
  });
}

test.describe('gerak dikurangi', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } });
  test('lembarnya diam', async ({ page }) => {
    await kunjungi(page);
    const bergerak = await page.evaluate(() => document.querySelector('.ps-tirai')!.getAnimations({ subtree: true }).filter(a => a.playState === 'running').length);
    expect(bergerak).toBe(0);
  });
});

test('tautan untuk klien tidak pernah tertutup ajakan', async ({ page }) => {
  for (const alamat of ['/q/UJI123', '/sppa/uji', '/payment/success', '/payment/failed', '/review/uji', '/polis/uji']) {
    await page.goto(alamat, { waitUntil: 'load' });
    await page.waitForTimeout(2200);
    // Halamannya benar-benar tampil: layar kosong juga tidak punya ajakan.
    expect((await page.locator('body').innerText()).trim().length, alamat).toBeGreaterThan(20);
    await expect(page.locator('.ps-tirai, .sk-bilah'), alamat).toHaveCount(0);
  }
});

test('komputer tidak diajak', async ({ browser, baseURL }) => {
  const page = await browser.newPage({ baseURL, viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false, userAgent: UA.komputer });
  await page.goto('/', { waitUntil: 'load' });
  await expect(page.locator('.sk-nav')).toBeVisible({ timeout: 20_000 });
  await page.waitForTimeout(3000);
  await expect(page.locator('.ps-tirai, .sk-bilah')).toHaveCount(0);
  await page.close();
});

test('website menautkan manifest SurePath Mitra', async ({ page }) => {
  await page.goto('/', { waitUntil: 'load' });
  await expect(page.locator('.sk-nav')).toBeVisible({ timeout: 20_000 });
  const cdp = await page.context().newCDPSession(page);
  const manifest = await cdp.send('Page.getAppManifest');
  expect(manifest.url).toMatch(/\/manifest-agent\.webmanifest$/);
  expect(manifest.errors).toEqual([]);
  expect(JSON.parse(manifest.data ?? '{}').start_url).toBe('/agapps');
  // Page.getInstallabilityErrors sengaja tidak dipakai: browser uji tanpa layar
  // selalu menjawab "tidak ada masalah", juga untuk halaman tanpa manifest.
});

test('rekaman singkat', async ({ browser, baseURL }) => {
  test.setTimeout(90_000);
  const ctx = await browser.newContext({
    ...HP, deviceScaleFactor: 1, userAgent: UA.android, baseURL, recordVideo: { dir: `${DIR}/video`, size: HP.viewport },
    storageState: { cookies: [], origins: [{ origin: new URL(baseURL!).origin, localStorage: [{ name: 'sp_cookie_consent', value: 'denied' }] }] },
  });
  const page = await ctx.newPage();
  await kunjungi(page);
  await bukaIkon(page);
  await page.waitForTimeout(5200);
  await page.getByRole('button', { name: 'Pasang sekarang' }).click();
  await page.waitForTimeout(4200);
  await promptSiap(page, 'accepted');
  await page.waitForTimeout(1500);
  await page.getByRole('button', { name: 'Pasang sekarang' }).click();
  await page.waitForTimeout(2600);
  await ctx.close();
});
