// Alur "Beli Polis · Kendaraan Roda 4" di Apps Mitra (/agapps), lebar ponsel.
//
// Uji ini berjalan dengan backend ditiru (pola yang sama dengan
// agentApp.spec.ts) dan menyimpan foto layar tiap langkah ke
// screenshots/car-buy/ sehingga CI bisa mengunggahnya sebagai artefak untuk
// perbandingan sebelum/sesudah perubahan tampilan.
//
// Yang dibuktikan: agen bisa sampai ke pilihan asuransi dan ringkasan nasabah
// tanpa layar mati. Yang TIDAK dibuktikan: hitungan premi server (diuji di
// unit test) dan pembayaran (langkah 5 membuat order sungguhan, sengaja tidak
// disentuh di sini).

import { test, expect, type Page } from '@playwright/test';
import { existsSync, mkdirSync } from 'node:fs';

const LOCAL_CHROME = [
  '/opt/pw-browsers/chromium',
  '/opt/pw-browsers/chromium-1194/chrome-linux/chrome',
].find(p => existsSync(p));

test.use({
  launchOptions: LOCAL_CHROME ? { executablePath: LOCAL_CHROME } : {},
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
});

const SHOT_DIR = 'screenshots/car-buy';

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
  // v2.105.0 — server mendukung pemegang polis perusahaan (NPWP).
  get_order_capabilities: { company_holder_npwp: true, brand_new_has_stnk_photos: true },
  get_product_config: {
    id: 'cfg-car', product_code: 'MRKB4-COMP', vehicle_type: 'CAR', coverage_type: 'COMPREHENSIVE',
    base_commission_rate: 0.25, max_discount_rate: 0.25, coin_rate: 0, is_active: true,
  },
};

async function installMocks(page: Page, overrides: Record<string, unknown> = {}, opts: { coach?: boolean } = {}) {
  const responses = { ...RESPONSES, ...overrides };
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
    const body = route.request().url().includes('sp_users') ? JSON.stringify({ tc_accepted: true }) : '[]';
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
  // v2.107.0 — panduan penunjuk mitra baru: uji lain melewatinya supaya
  // gelembungnya tidak menutupi tombol yang mereka tekan.
  if (!opts.coach) {
    await page.addInitScript(() => {
      localStorage.setItem('SP_AGENT_COACH_V1:e2e-agent-0001', JSON.stringify({ eligible: true, done: [], skipped: true }));
    });
  }
}

/** Layar yang terlihat saja: panduan memakai posisi tetap, jadi tangkapan sepanjang halaman menggeser letaknya. */
async function shotView(page: Page, name: string) {
  mkdirSync(SHOT_DIR, { recursive: true });
  await page.waitForTimeout(700);
  await page.screenshot({ path: `${SHOT_DIR}/${name}.png` });
}

async function shot(page: Page, name: string) {
  mkdirSync(SHOT_DIR, { recursive: true });
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${SHOT_DIR}/${name}.png`, fullPage: true });
}

/**
 * SearchableSelect: buka pemicu, cari, lalu pilih. `exact` memilih opsi yang
 * namanya persis sama (kode plat); tanpa itu dipilih hasil pertama (model
 * kendaraan punya nama panjang seperti "ALL NEW AVANZA 1.3 E CVT").
 */
async function pick(page: Page, trigger: string, option: string, exact = false) {
  await page.getByRole('button', { name: trigger, exact: true }).first().click();
  await page.getByPlaceholder('Cari...').fill(option);
  const list = page.locator('div.max-h-56');
  const target = exact
    ? list.getByRole('button', { name: option, exact: true }).first()
    : list.getByRole('button').first();
  await target.click();
}

/** Data STNK; boleh ada di langkah mana pun — isi kalau kolomnya tampil. */
async function fillIdentityIfShown(page: Page) {
  const chassis = page.getByPlaceholder('MHF...');
  if (!(await chassis.isVisible().catch(() => false))) return false;
  await pick(page, 'Kode', 'B', true);
  await page.getByPlaceholder('1234').fill('1234');
  await page.getByPlaceholder('XYZ').fill('SPT');
  await chassis.fill('MHFAB8GS0M0123456');
  await page.getByPlaceholder('Hitam, Putih, dll').fill('Putih');
  // Nomor mesin: placeholder "..." pada versi lama, "Contoh 1NR..." pada versi baru.
  const engine = page.locator('input[data-field="engine"], input[placeholder="..."]').first();
  await engine.fill('1NRF123456');
  return true;
}

test('beli polis roda 4: kendaraan → asuransi → STNK & foto → nasabah', async ({ page }) => {
  test.setTimeout(120_000);
  await installMocks(page);
  await page.goto('/agapps', { waitUntil: 'domcontentloaded' });
  await expect(page.getByText('Beranda', { exact: true })).toBeVisible({ timeout: 25_000 });

  const installSheet = page.getByRole('dialog', { name: /Pasang aplikasi/ });
  if (await installSheet.isVisible().catch(() => false)) await page.keyboard.press('Escape');
  await page.getByRole('navigation', { name: 'Navigasi utama' }).getByText('Jual', { exact: true }).click();
  await page.getByRole('tab', { name: /Beli Polis/ }).first().click();
  await page.getByText('Kendaraan Roda 4', { exact: true }).first().click();
  // v2.76.0: jual polis dibuka dengan kartu Foto STNK. Tes ini mengisi sendiri.
  await expect(page.getByRole('button', { name: 'Buka kamera untuk memotret STNK' })).toBeVisible({ timeout: 15_000 });
  await shot(page, '00-foto-stnk');
  await page.getByRole('button', { name: /isi data kendaraan sendiri/ }).click();
  await expect(page.getByText('Merek', { exact: false }).first()).toBeVisible({ timeout: 15_000 });
  await shot(page, '01-langkah1-kosong');

  await pick(page, 'Pilih merek...', 'Toyota', true);
  await pick(page, 'Cari model...', 'Avanza');
  // v2.79.0: tahun tidak lagi terisi diam-diam. Tombol tetap mati sampai dipilih.
  await expect(page.getByRole('button', { name: /Pilih Asuransi/ }).last()).toBeDisabled();
  await page.locator('select').filter({ hasText: 'Pilih tahun...' }).first().selectOption(String(new Date().getFullYear() - 3));
  await page.locator('select').filter({ hasText: 'Pilih provinsi...' }).selectOption('DKI Jakarta');
  const up = page.getByPlaceholder('0').first();
  if (!(await up.inputValue())) await up.fill('250000000');
  await fillIdentityIfShown(page);
  await shot(page, '02-langkah1-terisi');
  // v2.107.0 — perlindungan tambahan dilipat ke satu baris; pilihannya di lembar.
  await page.getByRole('button', { name: /Perlindungan tambahan/ }).click();
  const sheet = page.getByRole('dialog', { name: /Perlindungan tambahan/ });
  await expect(sheet.getByText('Banjir & Angin Topan')).toBeVisible({ timeout: 10_000 });
  await sheet.getByText('Banjir & Angin Topan').click();
  await shotView(page, '02b-perlindungan-tambahan');
  await sheet.getByRole('button', { name: 'Selesai' }).click();
  await expect(page.getByRole('button', { name: /Perlindungan tambahan/ })).toContainText('Banjir');

  await page.getByRole('button', { name: /Pilih Asuransi/ }).last().click();
  await expect(page.getByText('OONA Insurance').first()).toBeVisible({ timeout: 15_000 });
  await shot(page, '03-langkah2-asuransi');

  await page.getByText('OONA Insurance').first().click();
  const next2 = page.getByRole('button', { name: /Lanjut ke Foto/ }).last();
  await expect(next2).toBeEnabled({ timeout: 10_000 });
  await next2.click();
  await page.waitForTimeout(400);
  await fillIdentityIfShown(page);
  await shot(page, '04-langkah3-stnk-foto');

  // v2.26.0: kelima foto wajib diunggah sebelum dinilai (satu foto tidak lagi
  // cukup). Penilaian AI tiruan tidak menjawab → order lewat review manual.
  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
    'base64',
  );
  for (const name of ['depan', 'belakang', 'kiri', 'kanan', 'dashboard']) {
    // Slot yang sudah terisi tidak lagi punya input berkas, jadi .first() selalu slot kosong berikutnya.
    await page.locator('input[type="file"][accept="image/*"]').first().setInputFiles({ name: `${name}.png`, mimeType: 'image/png', buffer: png });
    await page.waitForTimeout(400);
  }
  await page.waitForTimeout(1500);
  const next3 = page.getByRole('button', { name: /Isi Data Nasabah|Review Manual/ }).last();
  await expect(next3).toBeEnabled({ timeout: 15_000 });
  await next3.click();
  await expect(page.getByText(/Nasabah/).first()).toBeVisible({ timeout: 15_000 });
  await shot(page, '05-langkah4-nasabah');
});

// v2.105.0 — mobil baru tanpa STNK: cukup BAST/BSTK (OONA, batas 7 hari kerja),
// tanpa plat dan tanpa 5 foto; nasabah perusahaan memakai NPWP.
// Aturan OONA yang relevan (dari binder): mobil baru tanpa survei bila BSTK
// paling lama 7 hari kerja. Ditulis langsung karena uji browser tidak memuat
// modul server.
const OONA_UW_RULES = {
  brand_new_bstk_max_working_days: 7,
  min_photos: 4,
  max_age: { PASSENGER: 12, COMMERCIAL_VEHICLE: 10 },
};

test('mobil baru tanpa STNK: BAST saja, lalu nasabah perusahaan dengan NPWP', async ({ page }) => {
  test.setTimeout(120_000);
  const oona = { ...insurer('oona', 'OONA Insurance', 'OONA', 1), uw_rules: OONA_UW_RULES };
  await installMocks(page, { list_purchasable_insurer_products: [oona] });
  await page.goto('/agapps', { waitUntil: 'domcontentloaded' });
  await expect(page.getByText('Beranda', { exact: true })).toBeVisible({ timeout: 25_000 });
  const installSheet = page.getByRole('dialog', { name: /Pasang aplikasi/ });
  if (await installSheet.isVisible().catch(() => false)) await page.keyboard.press('Escape');
  await page.getByRole('navigation', { name: 'Navigasi utama' }).getByText('Jual', { exact: true }).click();
  await page.getByRole('tab', { name: /Beli Polis/ }).first().click();
  await page.getByText('Kendaraan Roda 4', { exact: true }).first().click();

  await expect(page.getByText('Mobil baru, belum ada STNK?')).toBeVisible({ timeout: 15_000 });
  await shot(page, '10-mobil-baru-pilihan');
  await page.getByRole('button', { name: 'Pakai BAST' }).click();
  await expect(page.getByText('Mobil baru tanpa STNK').first()).toBeVisible({ timeout: 15_000 });

  await pick(page, 'Pilih merek...', 'Toyota', true);
  await pick(page, 'Cari model...', 'Avanza');
  await page.locator('select').filter({ hasText: 'Pilih tahun...' }).first().selectOption(String(new Date().getFullYear()));
  await page.locator('select').filter({ hasText: 'Pilih provinsi...' }).selectOption('DKI Jakarta');
  const up = page.getByPlaceholder('0').first();
  if (!(await up.inputValue())) await up.fill('250000000');
  const today = new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10);
  await page.getByLabel(/Tanggal BSTK/).fill(today);
  await shot(page, '11-mobil-baru-langkah1');

  await page.getByRole('button', { name: /Pilih Asuransi/ }).last().click();
  await expect(page.getByText('OONA Insurance').first()).toBeVisible({ timeout: 15_000 });
  await page.getByText('OONA Insurance').first().click();
  const next2 = page.getByRole('button', { name: /Lanjut ke Foto/ }).last();
  await expect(next2).toBeEnabled({ timeout: 10_000 });
  await next2.click();

  await expect(page.getByText('Mobil baru tanpa STNK: cukup BAST atau BSTK').first()).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText('Foto mobil tidak perlu', { exact: true })).toBeVisible();
  const pdf = Buffer.from('%PDF-1.4\n% contoh BAST\n%%EOF\n');
  await page.locator('input[type="file"][accept="image/*,application/pdf"]').first()
    .setInputFiles({ name: 'bast-contoh.pdf', mimeType: 'application/pdf', buffer: pdf });
  const chassis = page.getByPlaceholder('MHF...');
  if (await chassis.isVisible().catch(() => false)) {
    await chassis.fill('MHFAB8GS0M0654321');
    await page.locator('input[data-field="engine"]').first().fill('1NRF654321');
    await page.getByPlaceholder('Hitam, Putih, dll').fill('Putih');
  }
  await shot(page, '12-mobil-baru-bast');

  const next3 = page.getByRole('button', { name: /Isi Data Nasabah|Review Manual/ }).last();
  await expect(next3).toBeEnabled({ timeout: 15_000 });
  await next3.click();
  await page.getByRole('button', { name: /Perusahaan \(PT\/CV\)/ }).click();
  await expect(page.getByLabel('NPWP perusahaan')).toBeVisible({ timeout: 10_000 });
  await expect(page.getByLabel('Tanggal lahir')).toHaveCount(0);
  await page.getByLabel('NPWP perusahaan').fill('012345678901000');
  await shot(page, '13-nasabah-perusahaan-npwp');
});

// v2.107.0 — panduan penunjuk untuk mitra yang baru pertama menjual.
test('panduan mitra baru: menunjuk tombol asli, pindah sendiri, bisa dilewati, ingat setelah dimuat ulang', async ({ page }) => {
  test.setTimeout(120_000);
  await installMocks(page, {}, { coach: true });
  await page.goto('/agapps', { waitUntil: 'domcontentloaded' });
  await expect(page.getByText('Beranda', { exact: true })).toBeVisible({ timeout: 25_000 });
  const installSheet = page.getByRole('dialog', { name: /Pasang aplikasi/ });
  if (await installSheet.isVisible().catch(() => false)) await page.keyboard.press('Escape');

  const bubble = page.locator('[data-coach-bubble]');
  await expect(bubble).toContainText('Mulai di sini', { timeout: 15_000 });
  await expect(bubble).toContainText('1 dari 6');
  // Tombol yang dijelaskan tetap bisa ditekan dan tidak tertutup gelembung.
  const cta = page.locator('[data-coach="home-start"]');
  const [b, c] = await Promise.all([bubble.boundingBox(), cta.boundingBox()]);
  expect(b && c && (b.y >= c.y + c.height || b.y + b.height <= c.y)).toBeTruthy();
  await shotView(page, '20-panduan-beranda');
  await cta.click();

  await expect(bubble).toContainText('memotret STNK', { timeout: 15_000 });
  await shotView(page, '21-panduan-stnk');

  // Dimuat ulang di tengah jalan: titik yang sudah dilewati tidak muncul lagi.
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2500);
  await expect(page.locator('[data-coach-bubble]', { hasText: 'Mulai di sini' })).toHaveCount(0);

  // Kembali ke alur jual: titik STNK yang belum dikerjakan muncul lagi.
  if (!(await page.getByRole('button', { name: /isi data kendaraan sendiri/ }).isVisible().catch(() => false))) {
    const buyTab = page.getByRole('tab', { name: /Beli Polis/ }).first();
    if (!(await buyTab.isVisible().catch(() => false))) {
      await page.getByRole('navigation', { name: 'Navigasi utama' }).getByText('Jual', { exact: true }).click();
    }
    await buyTab.click();
    await page.getByText('Kendaraan Roda 4', { exact: true }).first().click();
  }
  await expect(bubble).toContainText('memotret STNK', { timeout: 15_000 });
  await page.getByRole('button', { name: /isi data kendaraan sendiri/ }).click();
  // Selama isian belum lengkap, tombol lanjut belum disorot dan isian tidak tertutup.
  await page.waitForTimeout(1200);
  await expect(bubble).toHaveCount(0);
  await pick(page, 'Pilih merek...', 'Toyota', true);
  await pick(page, 'Cari model...', 'Avanza');
  await page.locator('select').filter({ hasText: 'Pilih tahun...' }).first().selectOption(String(new Date().getFullYear() - 3));
  await page.locator('select').filter({ hasText: 'Pilih provinsi...' }).selectOption('DKI Jakarta');
  const up = page.getByPlaceholder('0').first();
  if (!(await up.inputValue())) await up.fill('250000000');
  await fillIdentityIfShown(page);
  await expect(bubble).toContainText('lihat asuransi', { timeout: 15_000 });
  await shotView(page, '22-panduan-pilih-asuransi');

  await bubble.getByRole('button', { name: 'Lewati panduan' }).click();
  await expect(bubble).toHaveCount(0);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2500);
  await expect(page.locator('[data-coach-bubble]')).toHaveCount(0);
});

