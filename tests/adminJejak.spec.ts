// v2.108.0: layar Jejak aktivitas di dashboard Admin, di HP dan di layar lebar.
// Backend ditiru dengan data karangan, jadi yang dibuktikan di sini tampilannya:
// mencari, menelusuri satu order, dan membuka rincian.
import { test, expect } from '@playwright/test';
import { existsSync, mkdirSync } from 'node:fs';
import { APP_VERSION } from '../src/version';
import { KINI, PILIHAN, SATU_ORDER, SEMUA } from './adminJejak.contoh';

const LOCAL_CHROME = [
  '/opt/pw-browsers/chromium',
  '/opt/pw-browsers/chromium-1194/chrome-linux/chrome',
].find(p => existsSync(p));
test.use({ launchOptions: LOCAL_CHROME ? { executablePath: LOCAL_CHROME } : {}, timezoneId: 'Asia/Jakarta' });

const ADMIN = {
  id: 'e2e-admin-0001', supabaseId: 'e2e-admin-0001', name: 'Admin Uji', email: 'admin@surepath.e2e.local',
  role: 'MASTER_ADMIN', verified: true, allowed_apps: ['ADMIN'], __appVersion: APP_VERSION,
};

for (const [nama, width, height] of [['hp', 390, 844], ['lebar', 1280, 900]] as const) {
  test(`Jejak aktivitas terbaca dan muat di layar ${nama}`, async ({ page }) => {
    test.setTimeout(90_000);
    await page.setViewportSize({ width, height });
    await page.clock.setFixedTime(new Date(KINI));
    const diminta: Array<Record<string, unknown>> = [];
    await page.route('**/rest/v1/**', route => route.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));
    await page.route('**/auth/v1/**', route => route.fulfill({
      status: 200, contentType: 'application/json',
      body: JSON.stringify({ id: ADMIN.id, aud: 'authenticated', email: ADMIN.email, app_metadata: {}, user_metadata: {} }),
    }));
    await page.route('**/functions/v1/**', async route => {
      let badan: { action?: string; params?: Record<string, unknown> } = {};
      try { badan = JSON.parse(route.request().postData() ?? '{}'); } catch { /* bukan JSON */ }
      const p = badan.params ?? {};
      let data: unknown = badan.action === 'get_my_profile' ? ADMIN : null;
      if (badan.action === 'admin_trail') {
        diminta.push(p);
        const isi = p.focus_id || /ORD-7/i.test(String(p.q ?? '')) ? SATU_ORDER : p.q ? PILIHAN : SEMUA;
        data = p.kind ? { ...isi, rows: isi.rows.filter((r) => r.kind === p.kind) } : isi;
      }
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data }) });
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

    await page.goto('/admin/audit', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: 'Jejak aktivitas', level: 1 })).toBeVisible({ timeout: 40_000 });
    await expect(page.getByRole('group', { name: 'Ringkasan jejak' })).toContainText('Keutuhan catatan', { timeout: 20_000 });
    const muat = async () => page.evaluate(() => {
      const lebar = document.documentElement.clientWidth;
      const ada = document.documentElement.scrollWidth > lebar ? [`halaman melebar ${document.documentElement.scrollWidth}/${lebar}`] : [];
      document.querySelectorAll<HTMLElement>('.mj-hal .mj-ringkas > *, .mj-hal .mj-lbr, .mj-hal .mj-brs').forEach((el) => {
        const k = el.getBoundingClientRect();
        if (k.width && (k.left < -0.5 || k.right > lebar + 0.5)) ada.push(`${el.textContent?.trim().slice(0, 40)}: tidak muat`);
      });
      return ada;
    });
    await page.waitForTimeout(500);
    expect(await muat()).toEqual([]);
    mkdirSync('screenshots/agent-screens', { recursive: true });
    await page.screenshot({ path: `screenshots/agent-screens/admin-jejak-${nama}.png`, fullPage: true });

    // Nomor order langsung membuka ceritanya.
    await page.getByRole('searchbox', { name: 'Nomor order, mitra, asuransi, atau email' }).fill('ORD-7C41A9E2');
    await expect(page.getByRole('heading', { name: 'ORD-7C41A9E2' })).toBeVisible();
    expect(await muat()).toEqual([]);
    expect(diminta.at(-1)).toMatchObject({ q: 'ORD-7C41A9E2' });

    await page.getByRole('button', { name: /^Menolak order/ }).click();
    const lembar = page.getByRole('dialog', { name: 'Menolak order' });
    await expect(lembar.getByText('Pelaku')).toBeVisible();
    await expect(lembar.getByText(/Catatan nomor/)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(lembar).toBeHidden();

    // Saringan jenis dikirim ke server, bukan disaring di layar.
    await page.getByRole('button', { name: 'Email', exact: true }).click();
    await expect.poll(() => diminta.at(-1)?.kind).toBe('EMAIL');
  });
}
