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

async function installMocks(page: Page, overrides: Record<string, unknown> = {}) {
  const responses: Record<string, unknown> = { ...RESPONSES, ...overrides };
  await page.route('**/auth/v1/**', route =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ user: null, session: null }) }),
  );
  await page.route('**/functions/v1/**', async route => {
    let action = '';
    try { action = JSON.parse(route.request().postData() ?? '{}').action ?? ''; } catch { /* bukan JSON */ }
    const data = route.request().url().includes('data-gateway') && action in responses ? responses[action] : null;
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
  ['endorsements', 'Polis', 'Bagian Polis', 'Ubah polis'],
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
      // Tarik dana: formulir penuh dari Dompet, kembali lewat tombol kembali.
      screen = 'wallet';
      await page.evaluate(() => { window.location.hash = 'tarik-dana'; });
      await expect(page.locator('[data-screen="wallet"]').first()).toBeVisible();
      await expect(dock).toHaveCount(0);
      await expect(page.getByText('Saldo belum cukup untuk ditarik')).toBeVisible({ timeout: 15_000 });
      await page.screenshot({ path: `${SHOT_DIR}/${vp.name}-wallet.png`, fullPage: true });
      await page.getByRole('button', { name: 'Buka Dompet' }).click();
      await expect(page.locator('[data-screen="commission"]').first()).toBeVisible();
      await expect(dock).toBeVisible();
      // Alur buat penawaran: tanpa dock, keluar lewat tombol tutup.
      screen = 'quotes';
      await dock.getByText('Jual', { exact: true }).click();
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

// ── v2.73.0 "Bersih" ────────────────────────────────────────────────────────
// Layar yang tidak terfoto di atas: sebelum masuk, layar berisi data, dan
// sheet/laci/dialog yang harus dibuka di atas latar terang yang hanya kabur.
const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString();
const sampleOrder = (i: number, client: string, status: string, premium: number) => ({
  id: `o-${i}`, order_number: `SP-E2E-${1000 + i}`, agent_id: AGENT.id, client_name: client,
  product_code: 'CAR', product_name: 'Asuransi Mobil', coverage_type: 'COMPREHENSIVE',
  sum_insured: 250_000_000, zone: 2, vehicle_category: 3, addons: {},
  vehicle_details: { brand: 'Toyota', model: 'Avanza 1.5 G', year: 2021 },
  base_premium: premium, addon_premium: 0, admin_fee: 0, stamp_duty: 10_000, total_premium: premium + 10_000,
  commission_amount: Math.round(premium * 0.1), status, created_at: daysAgo(i * 3), updated_at: daysAgo(i),
});
const FILLED: Record<string, unknown> = {
  get_my_orders: [
    sampleOrder(1, 'Contoh Nasabah Satu', 'ISSUED', 4_125_000),
    sampleOrder(2, 'Contoh Nasabah Dua', 'SUBMITTED', 3_480_000),
    sampleOrder(3, 'Contoh Nasabah Tiga', 'APPROVED', 5_260_000),
  ],
  get_my_wallet: { balance: 1_250_000, pending: 300_000 },
  get_my_commissions: [
    { id: 'c1', order_id: 'o-1', commission_amount: 412_500, status: 'PAID', product_code: 'CAR', created_at: daysAgo(2) },
    { id: 'c2', order_id: 'o-3', commission_amount: 526_000, status: 'PENDING', product_code: 'CAR', created_at: daysAgo(5) },
  ],
  get_my_notifications: [
    { id: 'n1', title: 'Order disetujui', body: 'SP-E2E-1003 disetujui asuransi.', read: false, created_at: daysAgo(1), type: 'ORDER_UPDATE' },
    { id: 'n2', title: 'Komisi masuk', body: 'Komisi SP-E2E-1001 sudah masuk ke dompet.', read: true, created_at: daysAgo(2), type: 'COMMISSION' },
  ],
  get_my_coins: { balance: 1200 },
};

test.describe('Apps Mitra bersih · hp', () => {
  test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  test.beforeAll(() => mkdirSync(SHOT_DIR, { recursive: true }));

  const shot = (page: Page, name: string) => page.screenshot({ path: `${SHOT_DIR}/hp-${name}.png`, fullPage: false });

  /** Layar masuk, daftar, dan lembarnya: tidak melebar, dan kolom serta tombolnya cukup besar untuk jempol. */
  async function expectPartnerFits(page: Page) {
    const problems = await page.evaluate(() => {
      const width = document.documentElement.clientWidth;
      const found = document.documentElement.scrollWidth > width ? [`halaman melebar ${document.documentElement.scrollWidth}/${width}`] : [];
      document.querySelectorAll<HTMLElement>('.pa .pa__btn, .pa input:not([type="checkbox"]), .pa-lay__sheet').forEach((el) => {
        const box = el.getBoundingClientRect();
        const name = el.textContent?.trim().slice(0, 40) || el.getAttribute('name') || el.tagName;
        if (!box.width || !box.height) return;
        if (box.left < -0.5 || box.right > width + 0.5) found.push(`${name}: keluar layar`);
        if (box.height < 44) found.push(`${name}: tinggi ${box.height}`);
      });
      return found;
    });
    expect(problems).toEqual([]);
  }

  /** Latar di balik sheet: terang (bukan hitam) dan dikaburkan. */
  async function expectBrightScrim(page: Page) {
    const seen = await page.locator('.sp-scrim, .ag-dock-scrim').first().evaluate((el) => {
      const s = getComputedStyle(el);
      return { bg: s.backgroundColor, blur: s.backdropFilter || (s as unknown as Record<string, string>).webkitBackdropFilter || '' };
    });
    const [r, g, b] = (seen.bg.match(/[\d.]+/g) ?? []).map(Number);
    expect(Math.min(r, g, b), seen.bg).toBeGreaterThanOrEqual(240);
    expect(seen.blur).toContain('blur(');
  }

  /** Server kosong tanpa sesi: seperti HP yang baru memasang aplikasi. */
  async function installSignedOut(page: Page) {
    await page.route('**/auth/v1/**', route =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ user: null, session: null }) }));
    await page.route('**/functions/v1/**', route =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: null }) }));
    await page.route('**/rest/v1/**', route =>
      route.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));
  }

  test('layar depan berfoto, pengenalan, lalu formulir masuk', async ({ page }) => {
    test.setTimeout(90_000);
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(e.message));
    await installSignedOut(page);

    await page.goto('/agapps', { waitUntil: 'domcontentloaded' });
    const splash = page.locator('.sp-splash');
    if (await splash.isVisible({ timeout: 8_000 }).catch(() => false)) await shot(page, 'pembuka');
    const cover = page.getByTestId('agent-cover');
    await expect(cover).toBeVisible({ timeout: 25_000 });
    await expectCoverFits(page);
    await page.waitForTimeout(2_800);
    await shot(page, 'depan');

    // HP baru bisa melihat tiga layar pengenalan dari sini.
    await cover.getByRole('button', { name: 'Cara kerjanya' }).click();
    const welcome = page.getByTestId('agent-welcome');
    await expect(welcome).toBeVisible({ timeout: 15_000 });
    await page.waitForTimeout(1_200);
    for (const n of [1, 2, 3]) {
      await welcome.getByRole('button', { name: `Layar ${n} dari 3` }).click();
      await page.waitForTimeout(900);
      await expectSeamlessArt(page, n - 1);
      await shot(page, `sambutan-${n}`);
    }
    await welcome.getByRole('button', { name: 'Masuk' }).click();
    await expect(page.locator('input[type="email"]').first()).toBeVisible({ timeout: 15_000 });

    // Kunjungan berikutnya: layar depan tanpa pengenalan, lalu formulirnya di atas foto yang sama.
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(cover).toBeVisible({ timeout: 25_000 });
    await expect(cover.getByRole('button', { name: 'Cara kerjanya' })).toHaveCount(0);
    await cover.getByRole('button', { name: 'Masuk' }).click();
    await expect(page.locator('input[type="email"]').first()).toBeVisible({ timeout: 15_000 });
    await expect(cover).toHaveCount(0);
    await page.waitForTimeout(1_200);
    await expectPartnerFits(page);
    await expectCarInView(page);
    await shot(page, 'masuk');
    expect(errors, errors.join('\n')).toEqual([]);
  });

  /** Fotonya termuat dan menutup layar; tulisan dan tombolnya utuh tanpa menggulir. */
  async function expectCoverFits(page: Page) {
    const photo = page.locator('.pa-stage__cam img');
    await expect.poll(() => photo.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0), { timeout: 15_000 }).toBe(true);
    const seen = await photo.evaluate((el) => {
      const box = el.getBoundingClientRect();
      return { left: box.left, top: box.top, right: box.right - window.innerWidth, bottom: box.bottom - window.innerHeight, wide: document.documentElement.scrollWidth - window.innerWidth };
    });
    expect(seen.left).toBeLessThanOrEqual(0.5);
    expect(seen.top).toBeLessThanOrEqual(0.5);
    expect(seen.right).toBeGreaterThanOrEqual(-0.5);
    expect(seen.bottom).toBeGreaterThanOrEqual(-0.5);
    expect(seen.wide).toBeLessThanOrEqual(0);
    const cover = page.getByTestId('agent-cover');
    await expect(cover.getByRole('heading', { level: 1 })).toBeInViewport({ ratio: 1 });
    for (const name of ['Daftar jadi mitra', 'Masuk']) await expect(cover.getByRole('button', { name })).toBeInViewport({ ratio: 1 });
  }

  /** Mobilnya terlihat utuh di antara baris logo dan tepi lembar formulir. */
  async function expectCarInView(page: Page) {
    const seen = await page.evaluate(() => {
      const car = (document.querySelector('.pa-stage__car') as HTMLElement).getBoundingClientRect();
      const sheet = (document.querySelector('.pa__sheet') as HTMLElement).getBoundingClientRect();
      return { left: car.left, right: car.right - window.innerWidth, top: car.top, gap: sheet.top - car.bottom };
    });
    expect(seen.left).toBeGreaterThanOrEqual(-8);
    expect(seen.right).toBeLessThanOrEqual(8);
    expect(seen.top).toBeGreaterThanOrEqual(36);
    expect(seen.gap).toBeGreaterThanOrEqual(-20);
  }

  /** Gambar termuat, menutup lebar layar, dan diteruskan ke balik panel putih;
   *  tombol tetap terlihat tanpa menggulir. */
  async function expectSeamlessArt(page: Page, i: number) {
    const slide = page.locator('.agx__slide').nth(i);
    const seen = await slide.evaluate((el) => {
      const img = el.querySelector('img') as HTMLImageElement;
      const art = img.getBoundingClientRect();
      const panel = (el.querySelector('.agx__copy') as HTMLElement).getBoundingClientRect();
      const box = el.getBoundingClientRect();
      return { loaded: img.complete && img.naturalWidth > 0, under: art.bottom - panel.top, left: art.left - box.left, right: box.right - art.right, line: panel.top - art.top };
    });
    expect(seen.loaded).toBe(true);
    expect(seen.under).toBeGreaterThanOrEqual(20);
    expect(seen.left).toBeLessThanOrEqual(0.5);
    expect(seen.right).toBeLessThanOrEqual(0.5);
    const welcome = page.getByTestId('agent-welcome');
    await expect(welcome.getByRole('button', { name: 'Daftar jadi mitra' })).toBeInViewport({ ratio: 1 });
    await expect(welcome.getByRole('button', { name: 'Masuk' })).toBeInViewport({ ratio: 1 });
  }

  for (const [w, h] of [[320, 568], [360, 640], [375, 667], [412, 915], [430, 932]] as const) {
    test(`layar depan dan pengenalan utuh di ${w}x${h}`, async ({ page }) => {
      test.setTimeout(60_000);
      await page.setViewportSize({ width: w, height: h });
      await installSignedOut(page);
      await page.goto('/agapps', { waitUntil: 'domcontentloaded' });
      const cover = page.getByTestId('agent-cover');
      await expect(cover).toBeVisible({ timeout: 25_000 });
      await expectCoverFits(page);
      await page.waitForTimeout(2_600);
      await shot(page, `depan-${w}x${h}`);
      await cover.getByRole('button', { name: 'Cara kerjanya' }).click();
      const welcome = page.getByTestId('agent-welcome');
      await expect(welcome).toBeVisible({ timeout: 25_000 });
      await page.waitForTimeout(1_200);
      const lines: number[] = [];
      for (const n of [1, 2, 3]) {
        await welcome.getByRole('button', { name: `Layar ${n} dari 3` }).click();
        await page.waitForTimeout(800);
        await expectSeamlessArt(page, n - 1);
        lines.push(await page.locator('.agx__slide').nth(n - 1).locator('.agx__copy').evaluate(el => Math.round(el.getBoundingClientRect().top)));
        await shot(page, `sambutan-${w}x${h}-${n}`);
      }
      // Panel setinggi di ketiga layar, jadi garis hijaunya menyambung.
      expect(Math.max(...lines) - Math.min(...lines)).toBeLessThanOrEqual(1);
    });
  }

  test('layar berisi data, sheet, laci, dan PIN di latar terang', async ({ page }) => {
    test.setTimeout(150_000);
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(e.message));
    await installMocks(page, FILLED);
    await page.goto('/agapps', { waitUntil: 'domcontentloaded' });
    const dock = page.getByRole('navigation', { name: 'Navigasi utama' });
    await expect(dock.getByText('Beranda', { exact: true })).toBeVisible({ timeout: 25_000 });
    await page.waitForTimeout(1_200);
    await shot(page, 'isi-beranda');

    // Laci notifikasi.
    await page.locator('.ag-topbar').getByRole('button', { name: /^Notifikasi/ }).click();
    await expect(page.locator('.sp-notif-head')).toBeVisible();
    await page.waitForTimeout(600);
    await expectBrightScrim(page);
    await shot(page, 'laci-notifikasi');
    await page.locator('.sp-notif-close').click();
    await expect(page.locator('.sp-notif-head')).toHaveCount(0);

    // Laci akun dari foto profil.
    await page.locator('.ag-topbar').getByRole('button', { name: 'Menu akun' }).click();
    await expect(page.getByRole('dialog').getByText('Profil saya')).toBeVisible();
    await page.waitForTimeout(700);
    await expectBrightScrim(page);
    await shot(page, 'laci-akun');
    await page.getByRole('dialog').getByRole('button', { name: 'Tutup' }).first().click();
    await expect(page.locator('.sp-scrim')).toHaveCount(0);

    for (const [name, label] of [['isi-polis', 'Polis'], ['isi-dompet', 'Dompet'], ['isi-profil', 'Profil']] as const) {
      await dock.getByText(label, { exact: true }).click();
      await page.waitForTimeout(900);
      await shot(page, name);
    }

    // Saklar tema ada di Profil, dan mengubah tampilan saat itu juga.
    const theme = page.getByRole('switch', { name: 'Mode gelap' });
    await expect(theme).toHaveAttribute('aria-checked', 'false');
    await theme.click();
    await expect(page.locator('html')).toHaveClass(/dark/);
    await theme.click();
    await expect(page.locator('html')).not.toHaveClass(/dark/);

    // Sheet dari bawah: tambah klien.
    await page.evaluate(() => { window.location.hash = 'klien'; });
    await expect(page.locator('[data-screen="clients"]').first()).toBeVisible();
    await page.getByRole('button', { name: 'Tambah klien' }).first().click();
    await expect(page.locator('.ag-sheet')).toBeVisible();
    await page.waitForTimeout(600);
    await expectBrightScrim(page);
    await shot(page, 'sheet-klien');
    await page.locator('.ag-sheet').getByRole('button', { name: 'Tutup' }).click();
    await expect(page.locator('.ag-sheet')).toHaveCount(0);

    // PIN setelah lama tidak dipakai.
    await page.evaluate(() => {
      localStorage.setItem('sp_pin_last_activity:e2e-agent-0001', String(Date.now() - 31 * 60 * 1000));
      window.dispatchEvent(new Event('focus'));
    });
    await expect(page.getByText('Masukkan PIN')).toBeVisible({ timeout: 10_000 });
    await page.waitForTimeout(600);
    await shot(page, 'pin');
    expect(errors, errors.join('\n')).toEqual([]);
  });

  // v2.93.0 "Masuk dulu": daftar singkat, lalu data diminta saat dipakai.
  test('daftar mitra: email, kode, dan akun yang belum diverifikasi', async ({ page }) => {
    test.setTimeout(90_000);
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(e.message));
    await installSignedOut(page);
    await page.addInitScript(() => localStorage.setItem('SP_AGENT_WELCOME_SEEN', '1'));
    await page.goto('/agapps', { waitUntil: 'domcontentloaded' });
    await page.getByTestId('agent-cover').getByRole('button', { name: 'Masuk' }).click({ timeout: 25_000 });
    await expect(page.getByLabel('Alamat email')).toBeVisible({ timeout: 15_000 });

    // Kata sandi salah: jalan lain langsung terlihat.
    let refusal = { code: 'invalid_credentials', msg: 'Invalid login credentials' };
    await page.route('**/auth/v1/token**', route => route.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify(refusal) }));
    await page.getByLabel('Alamat email').fill('rina@contoh.id');
    await page.getByLabel('Kata sandi', { exact: true }).fill('salahsandi1');
    await page.getByRole('button', { name: 'Masuk', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Dulu daftar lewat Google?' })).toBeVisible({ timeout: 10_000 });
    await expectPartnerFits(page);
    await shot(page, 'masuk-ditolak');

    // Kata sandi benar tetapi emailnya belum diverifikasi: langsung ke kodenya.
    refusal = { code: 'email_not_confirmed', msg: 'Email not confirmed' };
    await page.getByRole('button', { name: 'Masuk', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Tinggal verifikasi email' })).toBeVisible({ timeout: 10_000 });
    await page.waitForTimeout(500);
    await expectPartnerFits(page);
    await shot(page, 'masuk-belum-verifikasi');

    await page.evaluate(() => localStorage.removeItem('sp_partner_signup'));
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: 'Daftar jadi mitra' }).click({ timeout: 25_000 });
    await expect(page.getByRole('heading', { name: 'Daftar dengan email' })).toBeVisible();
    await expect(page.locator('form input:not([type="checkbox"])')).toHaveCount(2);
    await page.waitForTimeout(500);
    await expectPartnerFits(page);
    await shot(page, 'daftar-email');
    await page.getByLabel('Email', { exact: true }).fill('rina.baru@contoh.id');
    await page.getByLabel('Kata sandi', { exact: true }).fill('jualan2026');
    await page.getByRole('checkbox').check();
    await page.getByRole('button', { name: 'Kirim kode' }).click();
    await expect(page.getByRole('heading', { name: 'Cek email Anda dulu' })).toBeVisible({ timeout: 10_000 });
    await page.waitForTimeout(500);
    await expectPartnerFits(page);
    await shot(page, 'daftar-kode');
    expect(errors, errors.join('\n')).toEqual([]);
  });

  test('mitra baru: Beranda, kirim penawaran, lalu sebelum order', async ({ page }) => {
    test.setTimeout(120_000);
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(e.message));
    await installMocks(page, {
      get_my_agreement: null,
      get_my_profile: { ...AGENT, verified: false, pin_configured: false, tc_accepted: false, phone: null, trust_tier: 1, trust_can_order: false },
      save_quote: { id: 'q-baru', created_at: new Date().toISOString() },
      update_my_profile: { ok: true },
    });
    await page.goto('/agapps', { waitUntil: 'domcontentloaded' });
    const start = page.getByRole('button', { name: 'Mulai hitung' });
    await expect(start).toBeVisible({ timeout: 25_000 });
    await page.waitForTimeout(1_200);
    await page.screenshot({ path: `${SHOT_DIR}/hp-baru-beranda.png`, fullPage: true });

    await start.click();
    await page.getByRole('button', { name: /Tanpa STNK/ }).click();
    await page.getByLabel('Merek', { exact: true }).selectOption('Toyota');
    await page.getByLabel('Tipe', { exact: true }).selectOption({ index: 1 });
    await page.getByLabel('Tahun', { exact: true }).fill(String(new Date().getFullYear() - 3));
    await page.getByLabel('Nomor polisi', { exact: true }).fill('B 1234 KJT');
    await page.getByLabel('Harga pertanggungan', { exact: true }).fill('250000000');
    await page.getByRole('button', { name: 'Pilih jaminan' }).click();
    await page.getByRole('button', { name: 'Lihat asuransi' }).click();
    await page.getByRole('button', { name: /OONA Insurance, total/ }).click({ timeout: 15_000 });
    await page.getByRole('button', { name: 'Simpan hitungan' }).click();
    const send = page.getByRole('link', { name: 'Kirim ke WhatsApp' });
    await expect(send).toBeVisible({ timeout: 15_000 });

    // Penawaran pertama: nama dan nomor mitra ditanya sekali.
    await send.click();
    const contact = page.getByRole('dialog', { name: 'Nasabah menghubungi Anda ke mana?' });
    await expect(contact).toBeVisible();
    await page.waitForTimeout(600);
    await expectBrightScrim(page);
    await expectPartnerFits(page);
    await shot(page, 'baru-kontak');
    await contact.getByRole('button', { name: 'Tutup' }).click();
    await expect(contact).toHaveCount(0);

    // Pembelian: satu lembar berisi perjanjian, KTP, dan nomor yang belum ada.
    await page.getByRole('button', { name: 'Lanjutkan ke pembelian' }).click();
    const order = page.getByRole('dialog', { name: 'Satu langkah sebelum order' });
    await expect(order).toBeVisible({ timeout: 15_000 });
    await page.waitForTimeout(600);
    await expectPartnerFits(page);
    await shot(page, 'baru-sebelum-order');
    await order.locator('.pa-lay__sheet').evaluate(el => { el.scrollTop = el.scrollHeight; });
    await page.waitForTimeout(300);
    await shot(page, 'baru-sebelum-order-bawah');
    await order.getByRole('button', { name: 'Nanti saja' }).last().click();
    await expect(order).toHaveCount(0);
    await expect(send).toBeVisible();

    // Lembarnya muat di HP kecil dan di layar gelap.
    await page.setViewportSize({ width: 320, height: 568 });
    await page.evaluate(() => document.documentElement.classList.add('dark'));
    await send.click();
    await expect(contact.getByRole('button', { name: 'Simpan dan kirim' })).toBeInViewport({ ratio: 1 });
    await page.waitForTimeout(600);
    await expectPartnerFits(page);
    await shot(page, 'baru-kontak-320-gelap');
    expect(errors, errors.join('\n')).toEqual([]);
  });

  test('PIN diminta saat Dompet pertama dibuka', async ({ page }) => {
    test.setTimeout(60_000);
    await installMocks(page, { get_my_profile: { ...AGENT, pin_configured: false, trust_tier: 2, phone: '081234567890' } });
    await page.goto('/agapps', { waitUntil: 'domcontentloaded' });
    const dock = page.getByRole('navigation', { name: 'Navigasi utama' });
    await expect(dock).toBeVisible({ timeout: 25_000 });
    await dock.getByText('Dompet', { exact: true }).click();
    await expect(page.getByText('Buat PIN Agen')).toBeVisible({ timeout: 10_000 });
    await page.waitForTimeout(600);
    await shot(page, 'pin-dari-dompet');
  });

  test('tur dari kartu Beranda memakai gambar kertas yang sama', async ({ page }) => {
    test.setTimeout(60_000);
    await installMocks(page);
    await page.addInitScript(() => localStorage.removeItem('SP_ONBOARDED_AGENT'));
    await page.goto('/agapps', { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: /Kenali aplikasi/ }).click({ timeout: 25_000 });
    const tour = page.locator('.agw');
    await expect(tour.getByRole('heading', { name: /Selamat datang/ })).toBeVisible({ timeout: 25_000 });
    for (let n = 1; n <= 4; n += 1) {
      await page.waitForTimeout(900);
      const art = tour.locator('.agw-stage img');
      expect(await art.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0)).toBe(true);
      await shot(page, `tur-${n}`);
      const next = tour.getByRole('button', { name: /^(Lanjut|Nanti saja)$/ });
      if (!(await next.count())) break;
      await next.first().click();
    }
  });

  test('tur lebih singkat bagi yang sudah melihat sambutan', async ({ page }) => {
    test.setTimeout(60_000);
    await installMocks(page);
    await page.addInitScript(() => {
      localStorage.removeItem('SP_ONBOARDED_AGENT');
      localStorage.setItem('SP_AGENT_WELCOME_SEEN', '1');
    });
    await page.goto('/agapps', { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: /Kenali aplikasi/ }).click({ timeout: 25_000 });
    const tour = page.locator('.agw');
    await expect(tour.getByRole('heading', { name: /Semua untuk berjualan/ })).toBeVisible({ timeout: 25_000 });
    await expect(tour.getByRole('heading', { name: /Selamat datang/ })).toHaveCount(0);
  });

  // v2.82.1: di HP berponi, body dan layarnya sama-sama menambah jarak poni,
  // jadi ada celah kosong setinggi poni di bawah bar atas.
  test('jarak poni dihitung sekali di Beranda dan Polis', async ({ page, context }) => {
    test.setTimeout(60_000);
    const NOTCH = 59;
    const cdp = await context.newCDPSession(page);
    const notch = (top: number) => cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top, topMax: top, bottom: 0, bottomMax: 0, left: 0, right: 0 } });
    const layout = () => page.evaluate(() => {
      const bar = document.querySelector('.ag-topbar')!.getBoundingClientRect();
      const screen = document.querySelector('.ag-screen')!.getBoundingClientRect();
      return { bar: Math.round(bar.height), gap: Math.round(screen.top + window.scrollY - bar.bottom) };
    });
    await installMocks(page);
    await page.goto('/agapps', { waitUntil: 'domcontentloaded' });
    const dock = page.getByRole('navigation', { name: 'Navigasi utama' });
    await expect(dock).toBeVisible({ timeout: 25_000 });
    for (const tab of ['Beranda', 'Polis']) {
      await dock.getByText(tab, { exact: true }).click();
      await page.waitForTimeout(900);
      await notch(0);
      const flat = await layout();
      await notch(NOTCH);
      await expect.poll(async () => (await layout()).bar, { message: `${tab}: bar atas turun setinggi poni` }).toBe(flat.bar + NOTCH);
      expect((await layout()).gap, `${tab}: celah di bawah bar atas`).toBe(flat.gap);
    }
    await shot(page, 'poni-polis');
  });
});
