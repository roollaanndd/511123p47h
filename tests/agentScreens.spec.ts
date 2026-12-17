// Foto layar tiap layar Apps Mitra (/agapps) di lebar ponsel dan desktop,
// dengan backend ditiru. Dipakai untuk memeriksa ikon, gerak dan tata letak
// sebelum/sesudah perubahan tampilan; hasil di screenshots/agent-screens/.
// Tidak membuktikan data server, hanya bahwa tiap layar tampil tanpa error.

import { test, expect, type Page } from '@playwright/test';
import { existsSync, mkdirSync } from 'node:fs';

const LOCAL_CHROME = [
  '/opt/pw-browsers/chromium',
  '/opt/pw-browsers/chromium-1194/chrome-linux/chrome',
].find(p => existsSync(p));



const AGENT = {
  id: 'e2e-agent-0001',
  supabaseId: 'e2e-agent-0001',
  name: 'Mitra Uji',
  email: 'mitra.uji@e2e.local',
  role: 'AGENT',
  verified: true,
  allowed_apps: null,
};

const insurer = (id: string, name: string, code: string, sort: number) => ({
  id: `prod-${id}`,
  insurer_id: `ins-${id}`,
  product_type: 'CAR',
  vehicle_coverage: 'COMPREHENSIVE',
  max_vehicle_age_years: 15,
  base_commission_rate: 0.25,
  max_discount_rate: 0.25,
  coin_rate: 0,
  stamp_duty: 10_000,
  policy_cost: 50_000,
  authorized_garage_rate: 0,
  authorized_garage_max_age_years: 5,
  is_active: true,
  uw_rules: null,
  sp_insurers: { id: `ins-${id}`, name, code, logo_url: null, is_active: true, sort_order: sort },
});

const RESPONSES: Record<string, unknown> = {
  get_my_profile: { ...AGENT, pin_configured: true },
  get_my_agreement: { id: 'agr-1', agent_id: AGENT.id, doc_version: 'V2.0-2026', accepted_at: new Date().toISOString() },
  get_user_profile: { ...AGENT },
  get_my_orders: [],
  get_my_payments: [],
  get_my_notifications: [],
  get_my_wallet: { balance: 0, pending: 0 },
  get_my_wallet_transactions: [],
  get_my_commissions: [],
  get_my_withdrawals: [],
  get_my_claims: [],
  get_my_clients: [],
  get_my_quotes: [],
  get_my_coins: { balance: 0 },
  get_my_tier_progress: {
    currentTier: { id: 't1', code: 'STANDARD', name: 'Standard', rank: 0, color: '#6b7280', emoji: null, coin_bonus_rate: 0.05, l1_override_rate: 0, l2_override_rate: 0, benefits: {}, is_default: true, is_active: true },
    nextTier: null,
    policiesCount: 0,
    totalPremium: 0,
  },
  get_tier_definitions: [],
  list_purchasable_insurer_products: [
    insurer('oona', 'OONA Insurance', 'OONA', 1),
    insurer('tugu', 'Asuransi Tugu Pratama', 'TUGU', 2),
    insurer('zai', 'Zurich Asuransi Indonesia', 'ZAI', 3),
  ],
  get_product_config: {
    id: 'cfg-car', product_code: 'MRKB4-COMP', vehicle_type: 'CAR', coverage_type: 'COMPREHENSIVE',
    base_commission_rate: 0.25, max_discount_rate: 0.25, coin_rate: 0, is_active: true,
  },
};

async function installMocks(page: Page) {
  await page.route('**/auth/v1/**', route =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ user: null, session: null }) }),
  );
  await page.route('**/functions/v1/**', async route => {
    let action = '';
    try { action = JSON.parse(route.request().postData() ?? '{}').action ?? ''; } catch { /* bukan JSON */ }
    const data = route.request().url().includes('data-gateway') && action in RESPONSES ? RESPONSES[action] : null;
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data }) });
  });
  await page.route('**/rest/v1/**', route => {
    // PostgREST hanya mengembalikan objek tunggal untuk .single()/.maybeSingle()
    // (header Accept vnd.pgrst.object); daftar selalu larik.
    const single = (route.request().headers()['accept'] ?? '').includes('vnd.pgrst.object');
    const body = single
      ? JSON.stringify(route.request().url().includes('sp_users') ? { tc_accepted: true } : null)
      : '[]';
    return route.fulfill({ status: 200, contentType: 'application/json', body });
  });
  await page.addInitScript(([key, user]) => {
    localStorage.setItem(key as string, user as string);
    localStorage.setItem('sp_dark_mode', 'false');
    localStorage.setItem('sp_tc_accepted_ids', JSON.stringify(['e2e-agent-0001']));
    localStorage.setItem('SP_ONBOARDED_AGENT', '1');
    // Tawaran pasang aplikasi menutupi layar di lebar ponsel; anggap sudah terpasang.
    localStorage.setItem('sp_pwa_installed', '1');
    localStorage.setItem('sp_pin_unlocked:e2e-agent-0001', '1');
    localStorage.setItem('sp_pin_last_activity:e2e-agent-0001', String(Date.now()));
    const far = Math.floor(Date.now() / 1000) + 86_400;
    const session = JSON.stringify({
      access_token: 'e2e-fake-jwt', token_type: 'bearer', expires_in: 86_400, expires_at: far,
      refresh_token: 'e2e-fake-refresh',
      user: { id: 'e2e-agent-0001', aud: 'authenticated', role: 'authenticated', email: 'mitra.uji@e2e.local',
              app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() },
    });
    for (const ref of ['your-dev-project-id', 'placeholder', 'uyjgeteelnswphyzkjwi']) {
      localStorage.setItem(`sb-${ref}-auth-token`, session);
    }
  }, ['SUREPATH_SESSION', JSON.stringify(AGENT)] as const);
}


const SHOT_DIR = 'screenshots/agent-screens';

test.use({ launchOptions: LOCAL_CHROME ? { executablePath: LOCAL_CHROME } : {} });

// v2.47.0 "Rapi penuh": tanpa rel menu atas. Layar sekelompok dengan Polis
// dan Dompet dibuka lewat pilihan bagian di bawah judul; Klien dan Jaringan
// lewat alamatnya, lalu kembali lewat tombol kembali di kiri atas.
const SEGMENT_SCREENS: Array<[string, string, string, string]> = [
  ['claims', 'Polis', 'Bagian Polis', 'Klaim'],
  ['renewals', 'Polis', 'Bagian Polis', 'Perpanjangan'],
  ['endorsements', 'Polis', 'Bagian Polis', 'Endorsemen'],
  ['wallet', 'Dompet', 'Bagian Dompet', 'Tarik dana'],
  ['leaderboard', 'Dompet', 'Bagian Dompet', 'Peringkat'],
];
const HASH_SCREENS: Array<[string, string]> = [['clients', 'klien'], ['network', 'jaringan']];
const DOCK_SCREENS: Array<[string, string]> = [
  ['home', 'Beranda'], ['policy', 'Polis'], ['commission', 'Dompet'], ['profile', 'Profil'],
];

for (const vp of [
  { name: 'hp', width: 390, height: 844, mobile: true },
  { name: 'desktop', width: 1280, height: 860, mobile: false },
]) {
  test.describe(`layar mitra · ${vp.name}`, () => {
    test.use({
      viewport: { width: vp.width, height: vp.height },
      deviceScaleFactor: vp.mobile ? 2 : 1,
      isMobile: vp.mobile,
      hasTouch: vp.mobile,
    });

    test(`semua layar tampil (${vp.name})`, async ({ page }) => {
      test.setTimeout(150_000);
      const errors: string[] = [];
      let screen = 'start';
      page.on('pageerror', e => errors.push(`[${screen}] ${e.message}\n${(e.stack ?? '').split('\n').slice(0, 4).join('\n')}`));
      await installMocks(page);
      await page.goto('/agapps', { waitUntil: 'domcontentloaded' });
      await expect(page.getByText('Beranda', { exact: true })).toBeVisible({ timeout: 25_000 });
      const installSheet = page.getByRole('dialog', { name: /Pasang aplikasi/ });
      if (await installSheet.isVisible().catch(() => false)) await page.keyboard.press('Escape');
      mkdirSync(SHOT_DIR, { recursive: true });
      const dock = page.getByRole('navigation', { name: 'Navigasi utama' });
      for (const [id, label] of DOCK_SCREENS) {
        screen = id;
        await dock.getByText(label, { exact: true }).click();
        await page.waitForTimeout(900);
        await page.screenshot({ path: `${SHOT_DIR}/${vp.name}-${id}.png`, fullPage: true });
      }
      for (const [id, tab, group, label] of SEGMENT_SCREENS) {
        screen = id;
        await dock.getByText(tab, { exact: true }).click();
        await page.waitForTimeout(500);
        await page.getByRole('navigation', { name: group }).getByText(label, { exact: true }).click();
        await expect(page.locator(`[data-screen="${id}"]`).first()).toBeVisible();
        await page.waitForTimeout(700);
        await page.screenshot({ path: `${SHOT_DIR}/${vp.name}-${id}.png`, fullPage: true });
      }
      for (const [id, slug] of HASH_SCREENS) {
        screen = id;
        await page.evaluate((h) => { window.location.hash = h; }, slug);
        await expect(page.locator(`[data-screen="${id}"]`).first()).toBeVisible();
        await page.waitForTimeout(700);
        await page.screenshot({ path: `${SHOT_DIR}/${vp.name}-${id}.png`, fullPage: true });
        await page.locator('.ag-topbar [data-leading="back"]').click();
        await expect(page.locator(`[data-screen="${id}"]`)).toHaveCount(0);
      }
      // Alur buat penawaran: tanpa dock, keluar lewat tombol tutup.
      screen = 'quotes';
      await dock.getByText('Buat', { exact: true }).click();
      await expect(page.locator('[data-screen="quotes"]').first()).toBeVisible();
      await expect(dock).toHaveCount(0);
      await page.waitForTimeout(600);
      await page.screenshot({ path: `${SHOT_DIR}/${vp.name}-quotes.png`, fullPage: false });
      await page.locator('.ag-topbar [data-leading="close"]').click();
      await expect(dock).toBeVisible();
      // Rel menu lama tidak boleh kembali.
      await expect(page.getByRole('navigation', { name: 'Menu fitur' })).toHaveCount(0);
      expect(errors, errors.join('\n')).toEqual([]);
    });

    // v2.25.1 — setiap layar punya alamat; kembali di browser berpindah layar.
    test(`alamat layar dan tombol kembali (${vp.name})`, async ({ page }) => {
      test.setTimeout(90_000);
      await installMocks(page);
      await page.goto('/agapps', { waitUntil: 'domcontentloaded' });
      const dock = page.getByRole('navigation', { name: 'Navigasi utama' });
      await expect(dock.getByText('Beranda', { exact: true })).toBeVisible({ timeout: 25_000 });
      const installSheet = page.getByRole('dialog', { name: /Pasang aplikasi/ });
      if (await installSheet.isVisible().catch(() => false)) await page.keyboard.press('Escape');
      await dock.getByText('Polis', { exact: true }).click();
      await expect(page).toHaveURL(/\/agapps#polis$/);
      await dock.getByText('Profil', { exact: true }).click();
      await expect(page).toHaveURL(/\/agapps#profil$/);
      await page.goBack();
      await expect(page).toHaveURL(/\/agapps#polis$/);
      await expect(page.locator('[data-screen="policy"]').first()).toBeVisible();
      await page.goBack();
      await expect(page).toHaveURL(/\/agapps$/);
      await expect(page.locator('[data-screen="home"]').first()).toBeVisible();
      await page.goto('/agapps#komisi', { waitUntil: 'domcontentloaded' });
      await expect(page.locator('[data-screen="commission"]').first()).toBeVisible({ timeout: 25_000 });
    });
  });
}
