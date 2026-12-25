// v2.81.1: akun Admin Perusahaan Asuransi yang masuk lewat /admin dibawa ke
// Portal Asuransi, dan tidak satu pun action admin dipanggil. Backend ditiru,
// jadi yang dibuktikan di sini hanya sisi klien.
import { test, expect } from '@playwright/test';
import { existsSync, mkdirSync } from 'node:fs';
import { APP_VERSION } from '../src/version';

const LOCAL_CHROME = [
  '/opt/pw-browsers/chromium',
  '/opt/pw-browsers/chromium-1194/chrome-linux/chrome',
].find(p => existsSync(p));
test.use({ launchOptions: LOCAL_CHROME ? { executablePath: LOCAL_CHROME } : {} });

const INSURER = {
  id: 'e2e-insurer-0001', supabaseId: 'e2e-insurer-0001', name: 'Sari Asuransi',
  email: 'sari@asuransi.e2e.local', role: 'INSURANCE_ADMIN', verified: true,
  allowed_apps: ['ADMIN'], __appVersion: APP_VERSION, // sesi versi lain dibuang saat aplikasi dibuka
};

const CASES = [
  { path: '/admin', savedSession: true },
  { path: '/admin/mitra/perjanjian', savedSession: true },
  { path: '/agapps', savedSession: true },
  // Baru masuk: belum ada sesi aplikasi, profil dibaca dari gateway.
  { path: '/admin', savedSession: false },
];

for (const { path, savedSession } of CASES) {
  test(`akun Admin Asuransi di ${path} (${savedSession ? 'sesi tersimpan' : 'baru masuk'}) dibawa ke Portal Asuransi`, async ({ page }) => {
    test.setTimeout(90_000);
    const called: string[] = [];
    await page.route('**/rest/v1/**', route => route.fulfill({
      status: 200, contentType: 'application/json',
      body: JSON.stringify((route.request().headers().accept ?? '').includes('pgrst.object') ? INSURER : [INSURER]),
    }));
    await page.route('**/auth/v1/**', route => route.fulfill({
      status: 200, contentType: 'application/json',
      body: JSON.stringify({ id: INSURER.id, aud: 'authenticated', email: INSURER.email, app_metadata: {}, user_metadata: {} }),
    }));
    await page.route('**/functions/v1/**', async route => {
      let action = '';
      try { action = JSON.parse(route.request().postData() ?? '{}').action ?? ''; } catch { /* bukan JSON */ }
      called.push(action);
      const data = action === 'get_my_profile' ? INSURER : null;
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data }) });
    });
    await page.addInitScript(([user, id, email]) => {
      if (user) localStorage.setItem('SUREPATH_SESSION', user);
      sessionStorage.setItem('sp_splash_done_v2', '1');
      const session = JSON.stringify({
        access_token: 'e2e-fake-jwt', token_type: 'bearer', expires_in: 86400,
        expires_at: Math.floor(Date.now() / 1000) + 86400, refresh_token: 'e2e-fake-refresh',
        user: { id, aud: 'authenticated', role: 'authenticated', email, app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() },
      });
      for (const ref of ['your-dev-project-id', 'placeholder']) localStorage.setItem(`sb-${ref}-auth-token`, session);
    }, [savedSession ? JSON.stringify(INSURER) : '', INSURER.id, INSURER.email] as const);

    await page.goto(path, { waitUntil: 'domcontentloaded' });
    await expect(page).toHaveURL(/\/insurerapp$/, { timeout: 30_000 });
    await expect(page.getByText('Akun Admin Asuransi bekerja di portal ini')).toBeVisible({ timeout: 25_000 });
    await expect(page.getByPlaceholder('nama@asuransi.co.id')).toHaveValue(INSURER.email);
    if (path === '/admin' && savedSession) {
      mkdirSync('screenshots/agent-screens', { recursive: true });
      await page.screenshot({ path: 'screenshots/agent-screens/insurer-dibawa-ke-portal.png' });
    }
    expect(called.filter(a => a.startsWith('admin_')), 'action admin yang terpanggil').toEqual([]);
  });
}
