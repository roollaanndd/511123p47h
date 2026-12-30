// v2.99.0: tab Log pendaftaran di dashboard Admin, di HP dan di layar lebar.
// Backend ditiru, jadi yang dibuktikan di sini hanya tampilannya.
import { test, expect } from '@playwright/test';
import { existsSync, mkdirSync } from 'node:fs';
import { APP_VERSION } from '../src/version';

const LOCAL_CHROME = [
  '/opt/pw-browsers/chromium',
  '/opt/pw-browsers/chromium-1194/chrome-linux/chrome',
].find(p => existsSync(p));
test.use({ launchOptions: LOCAL_CHROME ? { executablePath: LOCAL_CHROME } : {} });

const ADMIN = {
  id: 'e2e-admin-0001', supabaseId: 'e2e-admin-0001', name: 'Admin Uji', email: 'admin@surepath.e2e.local',
  role: 'MASTER_ADMIN', verified: true, allowed_apps: ['ADMIN'], __appVersion: APP_VERSION,
};
const lalu = (menit: number) => new Date(Date.now() - menit * 60_000).toISOString();
const kunjungan = (visit: string, mulai: number, langkah: string[], user: string | null = null) => langkah.map((l, i) => {
  const [step, way = null, reason = null] = l.split(' ');
  return { at: lalu(mulai - i), visit, step, way, reason, device: 'android', version: APP_VERSION, user: i === langkah.length - 1 ? user : null };
});
const LOG = {
  full: true,
  events: [
    ...kunjungan('aaaa11112222', 3000, ['open', 'choose google', 'home google'], 'u1'),
    ...kunjungan('b7k211112222', 2000, ['open', 'choose email', 'code email']),
    ...kunjungan('c4x911112222', 900, ['open', 'choose password', 'refused password password_google', 'refused password password_google']),
    ...kunjungan('d9q111112222', 300, ['open']),
  ],
  people: { u1: { name: 'Mitra Uji Dengan Nama Yang Cukup Panjang', since: lalu(2999), quoted: true, ordered: false } },
};

for (const [nama, width, height] of [['hp', 390, 844], ['lebar', 1280, 900]] as const) {
  test(`Log pendaftaran terbaca dan muat di layar ${nama}`, async ({ page }) => {
    test.setTimeout(90_000);
    await page.setViewportSize({ width, height });
    await page.route('**/rest/v1/**', route => route.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));
    await page.route('**/rest/v1/rpc/admin_signup_log', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(LOG) }));
    await page.route('**/auth/v1/**', route => route.fulfill({
      status: 200, contentType: 'application/json',
      body: JSON.stringify({ id: ADMIN.id, aud: 'authenticated', email: ADMIN.email, app_metadata: {}, user_metadata: {} }),
    }));
    await page.route('**/functions/v1/**', async route => {
      let action = '';
      try { action = JSON.parse(route.request().postData() ?? '{}').action ?? ''; } catch { /* bukan JSON */ }
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: action === 'get_my_profile' ? ADMIN : null }) });
    });
    await page.addInitScript(([user, id, email]) => {
      localStorage.setItem('SUREPATH_SESSION', user);
      sessionStorage.setItem('sp_splash_done_v2', '1');
      const session = JSON.stringify({
        access_token: 'e2e-fake-jwt', token_type: 'bearer', expires_in: 86400,
        expires_at: Math.floor(Date.now() / 1000) + 86400, refresh_token: 'e2e-fake-refresh',
        user: { id, aud: 'authenticated', role: 'authenticated', email, app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() },
      });
      for (const ref of ['your-dev-project-id', 'placeholder']) localStorage.setItem(`sb-${ref}-auth-token`, session);
    }, [JSON.stringify(ADMIN), ADMIN.id, ADMIN.email] as const);

    await page.goto('/admin/audit/pendaftaran', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: 'Log pendaftaran', level: 1 })).toBeVisible({ timeout: 40_000 });
    await expect(page.getByRole('group', { name: 'Ringkasan log pendaftaran' })).toContainText('Calon mitra baru', { timeout: 20_000 });
    await expect(page.getByRole('heading', { name: 'Kenapa ditolak' })).toBeVisible();
    await page.waitForTimeout(700);
    const masalah = await page.evaluate(() => {
      const lebar = document.documentElement.clientWidth;
      const ada = document.documentElement.scrollWidth > lebar ? [`halaman melebar ${document.documentElement.scrollWidth}/${lebar}`] : [];
      document.querySelectorAll<HTMLElement>('.mj-hal .mj-ringkas > *, .mj-hal .mj-lbr, .mj-hal .mj-brs, .mj-hal .mj-rentang button').forEach((el) => {
        const k = el.getBoundingClientRect();
        if (k.left < -0.5 || k.right > lebar + 0.5 || el.scrollWidth > el.clientWidth + 1) ada.push(`${el.textContent?.trim().slice(0, 40)}: tidak muat`);
      });
      return ada;
    });
    expect(masalah).toEqual([]);
    mkdirSync('screenshots/agent-screens', { recursive: true });
    await page.screenshot({ path: `screenshots/agent-screens/admin-log-pendaftaran-${nama}.png`, fullPage: true });

    await page.getByRole('button', { name: /Pengunjung C4X9/ }).click();
    const lembar = page.getByRole('dialog', { name: 'Pengunjung C4X9' });
    await expect(lembar.getByText('Masuk dengan kata sandi')).toBeVisible();
    await expect(lembar.getByText('Belum masuk')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(lembar).toBeHidden();
  });
}
