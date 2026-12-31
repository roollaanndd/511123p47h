// Pop-up bergaya iklan di website dan Apps Mitra, di browser sungguhan. Jamnya
// dipasang ke 1 Januari 2027 supaya ujinya tetap berlaku setelah masanya lewat.
// Backend Apps Mitra ditiru, seperti agentApp.spec.ts.

import { test, expect, type Page } from '@playwright/test';
import { existsSync } from 'node:fs';

const LOCAL_CHROME = [process.env.PLAYWRIGHT_CHROME_PATH ?? '', '/opt/pw-browsers/chromium', '/opt/pw-browsers/chromium-1194/chrome-linux/chrome'].find(p => existsSync(p));
const ANDROID = 'Mozilla/5.0 (Linux; Android 14; SM-A155F) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36';
test.use({
  launchOptions: LOCAL_CHROME ? { executablePath: LOCAL_CHROME } : {},
  viewport: { width: 390, height: 780 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, userAgent: ANDROID,
});

const kartu = (page: Page) => page.locator('.pi-kartu');
const pengunjung = async (page: Page, saat = '2027-01-01T09:00:00+07:00') => {
  await page.clock.install({ time: new Date(saat) });
  await page.route(/supabase\.co|googletagmanager|google-analytics|fonts\.g/, r => r.abort());
  // Pop-up sengaja diam di browser uji; di sini kita berpura-pura jadi pengunjung.
  await page.addInitScript(() => {
    Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false });
    localStorage.setItem('sp_cookie_consent', 'denied');
  });
};

test('Website: ucapan tampil sekali, menahan lembar pasang, dan menutup sendiri', async ({ page }) => {
  test.setTimeout(60_000);
  await pengunjung(page);
  await page.goto('/', { waitUntil: 'load' });
  await expect(kartu(page)).toBeVisible({ timeout: 25_000 });
  await expect(page.getByRole('dialog', { name: 'Selamat Tahun Baru 2027' })).toBeVisible();
  await expect(page.locator('.ps-lembar')).toHaveCount(0);
  const kotak = (await kartu(page).boundingBox())!;
  expect(kotak.y).toBeGreaterThanOrEqual(0);
  expect(kotak.y + kotak.height).toBeLessThanOrEqual(780);
  await page.clock.runFor(13_500);
  await expect(kartu(page)).toHaveCount(0);
  await page.clock.runFor(4_000);
  await expect(page.locator('.ps-lembar')).toHaveCount(0);
  // Kunjungan berikutnya: ucapannya tidak berulang, ajakan pasang kembali seperti biasa.
  await page.reload({ waitUntil: 'load' });
  await expect(page.locator('.ps-lembar')).toBeVisible({ timeout: 25_000 });
  await expect(kartu(page)).toHaveCount(0);
});

test('Website: tombolnya membuka pemasangan aplikasi', async ({ page }) => {
  test.setTimeout(60_000);
  await pengunjung(page);
  await page.goto('/', { waitUntil: 'load' });
  await page.getByRole('button', { name: 'Pasang SurePath Apps' }).click({ timeout: 25_000 });
  await expect(kartu(page)).toHaveCount(0);
  await expect(page.locator('.ps-lembar')).toBeVisible({ timeout: 15_000 });
});

test('Website: tidak tampil di halaman kontak dan sesudah 7 Januari', async ({ page }) => {
  test.setTimeout(60_000);
  await pengunjung(page);
  await page.goto('/contact', { waitUntil: 'load' });
  await page.waitForTimeout(3_000);
  await expect(kartu(page)).toHaveCount(0);
  await page.clock.setSystemTime(new Date('2027-01-08T08:00:00+07:00'));
  await page.goto('/about', { waitUntil: 'load' });
  await page.clock.setSystemTime(new Date('2027-01-08T08:00:00+07:00'));
  await page.waitForTimeout(3_000);
  await expect(page.locator('.pi-tirai')).toHaveCount(0);
});

const MITRA = { id: 'e2e-agent-0001', supabaseId: 'e2e-agent-0001', name: 'Mitra Uji', email: 'mitra.uji@e2e.local', role: 'AGENT', verified: true, allowed_apps: null, __appVersion: '2.7.17' };
const mitra = async (page: Page) => {
  await pengunjung(page);
  await page.route('**/auth/v1/**', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"user":null,"session":null}' }));
  await page.route('**/rest/v1/**', r => r.fulfill({ status: 200, contentType: 'application/json', body: r.request().url().includes('sp_users') ? '{"tc_accepted":true}' : '[]' }));
  await page.route('**/functions/v1/**', r => {
    let action = '';
    try { action = JSON.parse(r.request().postData() ?? '{}').action; } catch { /* bukan JSON */ }
    const data = action === 'get_my_profile' ? { ...MITRA, pin_configured: true, trust_tier: 2, tc_accepted: true }
      : action === 'get_my_agreement' ? { id: 'a', agent_id: MITRA.id, doc_version: 'V2.0-2026', accepted_at: '2026-10-01T00:00:00Z' }
        : action === 'get_my_wallet' ? { balance: 1_250_000, pending: 0 } : action.startsWith('get_') ? [] : null;
    return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data }) });
  });
  await page.addInitScript(u => {
    const isi: Record<string, string> = {
      SUREPATH_SESSION: u, sp_dark_mode: 'false', sp_tc_accepted_ids: '["e2e-agent-0001"]', SP_ONBOARDED_AGENT: '1',
      'sp_pin_unlocked:e2e-agent-0001': '1', 'sp_pin_last_activity:e2e-agent-0001': String(Date.now()),
    };
    const sesi = JSON.stringify({ access_token: 'e2e', token_type: 'bearer', expires_in: 86400, expires_at: Math.floor(Date.now() / 1000) + 86400, refresh_token: 'e2e', user: { id: 'e2e-agent-0001', aud: 'authenticated', role: 'authenticated', email: 'mitra.uji@e2e.local', app_metadata: {}, user_metadata: {}, created_at: '2026-10-01T00:00:00Z' } });
    for (const ref of ['your-dev-project-id', 'placeholder', 'uyjgeteelnswphyzkjwi']) isi[`sb-${ref}-auth-token`] = sesi;
    for (const [a, b] of Object.entries(isi)) localStorage.setItem(a, b);
  }, JSON.stringify(MITRA));
};

test('Apps Mitra: ucapan tampil di Beranda, bukan di layar jual, dan bisa ditutup', async ({ page }) => {
  test.setTimeout(75_000);
  await mitra(page);
  await page.goto('/agapps#buat-penawaran', { waitUntil: 'load' });
  await page.waitForTimeout(5_000);
  await expect(kartu(page)).toHaveCount(0);
  await page.goto('/agapps#', { waitUntil: 'load' });
  await page.reload({ waitUntil: 'load' });
  await expect(kartu(page)).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('[role=dialog][aria-modal=true]')).toHaveCount(1);
  await page.getByRole('button', { name: 'Mulai 2027' }).click();
  await expect(kartu(page)).toHaveCount(0);
  await page.reload({ waitUntil: 'load' });
  await page.waitForTimeout(5_000);
  await expect(kartu(page)).toHaveCount(0);
});

test('Apps Mitra: ajakan main tampil di pembukaan berikutnya dan membuka menu Game', async ({ page }) => {
  test.setTimeout(75_000);
  await mitra(page);
  // Ucapan Tahun Baru sudah dilihat lima jam sebelumnya.
  await page.addInitScript(() => {
    if (!localStorage.getItem('sp_popup_iklan')) localStorage.setItem('sp_popup_iklan', JSON.stringify({ 'tahun-baru-2027:app': { n: 1, at: Date.parse('2027-01-01T04:00:00+07:00') } }));
  });
  await page.goto('/agapps', { waitUntil: 'load' });
  await expect(page.getByRole('dialog', { name: 'Main dulu' })).toBeVisible({ timeout: 30_000 });
  await page.getByRole('button', { name: 'Buka Game' }).click();
  await expect(kartu(page)).toHaveCount(0);
  await expect(page).toHaveURL(/#.*game/);
  await page.goto('/agapps#', { waitUntil: 'load' });
  await page.reload({ waitUntil: 'load' });
  await page.waitForTimeout(4_000);
  await expect(kartu(page)).toHaveCount(0);
});

test('Apps Mitra: layar masuk tidak menampilkan pop-up', async ({ page }) => {
  await pengunjung(page);
  await page.goto('/agapps', { waitUntil: 'load' });
  await page.waitForTimeout(4_000);
  await expect(kartu(page)).toHaveCount(0);
});
