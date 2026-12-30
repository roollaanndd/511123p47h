// Layar masuk B2B, asuransi, dan admin di ukuran laptop dan ponsel, dengan
// server ditiru. Memastikan formulirnya utuh terlihat tanpa menggulir di laptop
// yang pendek, dan tidak ada yang melebar keluar layar di ponsel kecil.
import { test, expect } from '@playwright/test';
import { existsSync } from 'node:fs';

const LOCAL_CHROME = ['/opt/pw-browsers/chromium', '/opt/pw-browsers/chromium-1194/chrome-linux/chrome'].find(p => existsSync(p));
test.use({ launchOptions: LOCAL_CHROME ? { executablePath: LOCAL_CHROME } : {} });

const PORTALS = [
  { path: '/b2bapps', scene: 'armada', fields: ['Email perusahaan', 'Kata sandi'], button: 'Masuk ke portal' },
  { path: '/insurerapp', scene: 'meja', fields: ['Email kantor'], button: 'Kirim kode' },
  { path: '/admin', scene: 'kabut', fields: ['Email', 'Kata sandi'], button: 'Masuk' },
];
const SCREENS = [
  { width: 1280, height: 600, laptop: true },
  { width: 1440, height: 900, laptop: true },
  { width: 1920, height: 1080, laptop: true },
  { width: 820, height: 1180, laptop: false },
  { width: 390, height: 844, laptop: false },
  { width: 320, height: 568, laptop: false },
];

for (const portal of PORTALS) {
  test(`masuk ${portal.path}: rapi di laptop, tablet, dan ponsel`, async ({ page }) => {
    test.setTimeout(90_000);
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.route('**/auth/v1/**', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"user":null,"session":null}' }));
    await page.route('**/functions/v1/**', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"data":null}' }));
    await page.setViewportSize(SCREENS[0]);
    await page.goto(portal.path, { waitUntil: 'domcontentloaded' });
    await expect(page.locator(`.pm[data-portal="${portal.scene}"]`)).toBeVisible({ timeout: 25_000 });
    // Fotonya benar-benar termuat, bukan hanya warna penggantinya.
    await expect.poll(() => page.locator('.pm-photo img').evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(800);
    for (const size of SCREENS) {
      await page.setViewportSize(size);
      const button = page.getByRole('button', { name: portal.button, exact: true });
      if (size.laptop) {
        for (const label of portal.fields) await expect(page.getByLabel(label, { exact: true })).toBeInViewport({ ratio: 1 });
        await expect(button).toBeInViewport({ ratio: 1 });
        await expect.poll(() => page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight)).toBeLessThanOrEqual(1);
      } else {
        await button.scrollIntoViewIfNeeded();
        await expect(button).toBeInViewport({ ratio: 1 });
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), `${size.width}px`).toBeLessThanOrEqual(0);
    }
    expect(errors).toEqual([]);
  });
}
