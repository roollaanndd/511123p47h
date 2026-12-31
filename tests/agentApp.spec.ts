// Apps Mitra (/agapps) — uji UI/UX end-to-end dengan backend ditiru.
//
// KENAPA DITIRU, bukan backend sungguhan: dari lingkungan ini `myinsurepath.com`
// dan `*.supabase.co` dua-duanya menjawab HTTP 000 (ditolak kebijakan proxy).
// Jadi login sungguhan tidak mungkin. Yang diuji di sini karena itu adalah
// SISI KLIEN: apakah layarnya render, apakah tiap tab hidup, dan — yang paling
// berharga — ACTION GATEWAY APA yang sebenarnya dipanggil apps mitra.
//
// Yang TIDAK dibuktikan berkas ini: bahwa gateway produksi memulangkan bentuk
// yang sama. Itu batas yang jujur, dan sengaja ditulis di sini supaya hijaunya
// uji ini tidak disalahartikan sebagai "produksi sehat".
//
// Gateway tiruannya punya PENANGKAP: setiap action yang belum ditiru dicatat
// dan dilaporkan di akhir, jadi uji ini menemukan sendiri apa yang dibutuhkan
// apps mitra ketimbang saya menebaknya.

// CATATAN RUTE — ini memakan waktu paling lama saat harness ini dibuat:
// CLAUDE.md menulis "Routing uses HashRouter, so URLs are actually /#/admin".
// Itu TIDAK berlaku untuk kode sekarang: App.tsx memakai
// `useState(() => window.location.pathname)`, jadi membuka /#/agapps memberi
// pathname "/" dan jatuh ke catch-all `if (currentUser) return <CustomerPortal>`.
// Akibatnya mitra mendarat di aplikasi NASABAH tanpa satu pun pesan error.
// Pakai /agapps (path sungguhan).

import { test, expect, type Page } from '@playwright/test';
import { existsSync } from 'node:fs';

// Playwright 1.61 mencari Chromium build 1228; container pengembangan ini
// hanya punya 1194, dan aturan lingkungannya melarang `playwright install`.
// KONDISIONAL dengan sengaja: kalau path itu di-hardcode, CI (yang punya
// browser Playwright sendiri) akan gagal meluncur — uji ini jadi mematahkan
// pipeline alih-alih menjaganya.
// Nomor build di path berubah setiap image container diperbarui (1194 → 1243),
// jadi tautan stabil `/opt/pw-browsers/chromium` dicoba lebih dulu.
const LOCAL_CHROME = [
  '/opt/pw-browsers/chromium',
  '/opt/pw-browsers/chromium-1194/chrome-linux/chrome',
].find(p => existsSync(p));
test.use({
  launchOptions: LOCAL_CHROME ? { executablePath: LOCAL_CHROME } : {},
});

const APP_VERSION = '2.7.17';

const AGENT = {
  id: 'e2e-agent-0001',
  supabaseId: 'e2e-agent-0001',
  name: 'Mitra Uji',
  email: 'mitra.uji@e2e.local',
  role: 'AGENT',
  verified: true,
  allowed_apps: null,
  __appVersion: APP_VERSION,
};

/** Action yang dipanggil tapi belum ditiru — diisi oleh gateway tiruan. */
const unmocked = new Set<string>();
/** Semua action yang benar-benar dipanggil apps mitra. */
const called = new Set<string>();

const iso = (daysAgo: number) => new Date(Date.now() - daysAgo * 86_400_000).toISOString();

const order = (i: number, status: string) => ({
  id: `o-${i}`,
  order_number: `SP-E2E-${1000 + i}`,
  agent_id: AGENT.id,
  client_name: `Nasabah ${i}`,
  product_code: 'CAR',
  product_name: 'Asuransi Mobil',
  coverage_type: 'COMPREHENSIVE',
  sum_insured: 250_000_000,
  zone: 2,
  vehicle_category: 3,
  addons: {},
  vehicle_details: { brand: 'Toyota', model: 'Avanza', year: 2021 },
  base_premium: 5_000_000,
  addon_premium: 0,
  admin_fee: 0,
  stamp_duty: 10_000,
  total_premium: 5_010_000,
  commission_amount: 500_000,
  status,
  created_at: iso(i * 3),
  updated_at: iso(i),
});

/** Jawaban per action, dibentuk mengikuti data-gateway di repo. */
const RESPONSES: Record<string, unknown> = {
  // v2.9.16: pin_configured ikut dikembalikan get_my_profile. Tanpa ini,
  // Dompet meminta mitra membuat PIN.
  get_my_profile: { ...AGENT, allowed_apps: null, pin_configured: true },
  set_pin: { pin_configured: true },
  verify_pin: { verified: true, pin_configured: true },
  request_pin_reset: { sent: true, email: AGENT.email, expires_at: new Date(Date.now() + 600_000).toISOString() },
  reset_pin: { pin_configured: true, verified: true },
  mark_app_downloaded: { app_downloaded_at: new Date().toISOString() },
  // Tanpa rekaman ini mitra dianggap belum menyetujui perjanjian versi aktif.
  get_my_agreement: { id: 'agr-1', agent_id: AGENT.id, doc_version: 'V2.0-2026', accepted_at: iso(30) },
  get_user_profile: { ...AGENT },
  get_my_orders: [order(1, 'ISSUED'), order(2, 'SUBMITTED'), order(3, 'APPROVED')],
  get_my_payments: [],
  get_my_notifications: [
    { id: 'n1', title: 'Order disetujui', body: 'SP-E2E-1001 disetujui.', read: false, created_at: iso(1), type: 'ORDER_UPDATE' },
  ],
  get_my_wallet: { balance: 1_250_000, pending: 300_000 },
  get_my_wallet_transactions: [],
  get_my_commissions: [{ id: 'c1', commission_amount: 500_000, status: 'PAID', created_at: iso(2) }],
  get_my_withdrawals: [],
  get_my_claims: [],
  // v2.7.12 — mocks now mirror the REAL sp_agent_tiers rows (the migration
  // seed): STANDARD is the default baseline that admin summaries exclude;
  // the two upgradeable tiers show in apps exactly as in admin.
  get_my_tier_progress: {
    currentTier: { id: 't1', code: 'STANDARD', name: 'Standard', rank: 0, color: '#6b7280', emoji: null, min_policies_count: null, min_premium_amount: null, coin_bonus_rate: 0, l1_override_rate: 0, l2_override_rate: 0, benefits: {}, requires_approval: false, approval_roles: [], is_default: true, is_active: true },
    nextTier: { id: 't2', code: 'STAR', name: 'Mitra Bintang', rank: 1, color: '#f59e0b', emoji: '⭐', min_policies_count: 10, min_premium_amount: 150_000_000, coin_bonus_rate: 0.10, l1_override_rate: 0.03, l2_override_rate: 0.01, benefits: {}, requires_approval: false, approval_roles: [], is_default: false, is_active: true },
    policiesCount: 4,
    totalPremium: 95_000_000,
  },
  get_tier_definitions: [
    { id: 't1', code: 'STANDARD', name: 'Standard', rank: 0, color: '#6b7280', emoji: null, min_policies_count: null, min_premium_amount: null, coin_bonus_rate: 0, l1_override_rate: 0, l2_override_rate: 0, benefits: {}, requires_approval: false, approval_roles: [], is_default: true, is_active: true },
    { id: 't2', code: 'STAR', name: 'Mitra Bintang', rank: 1, color: '#f59e0b', emoji: '⭐', min_policies_count: 10, min_premium_amount: 150_000_000, coin_bonus_rate: 0.10, l1_override_rate: 0.03, l2_override_rate: 0.01, benefits: {}, requires_approval: false, approval_roles: [], is_default: false, is_active: true },
    { id: 't3', code: 'ELITE', name: 'Mitra Elite', rank: 2, color: '#8b5cf6', emoji: '💎', min_policies_count: 25, min_premium_amount: 400_000_000, coin_bonus_rate: 0.15, l1_override_rate: 0.04, l2_override_rate: 0.02, benefits: {}, requires_approval: false, approval_roles: ['MASTER_ADMIN'], is_default: false, is_active: true },
  ],
  get_leaderboard: [{ agent_id: AGENT.id, agent_name: AGENT.name, agent_code: 'SP-E2E-0001', tier: 'SILVER', total_commission: 500_000 }],
  get_my_clients: [],
  get_my_quotes: [],
  get_my_coins: { balance: 1200 },
  mark_my_notification_read: { success: true },
  mark_all_my_notifications_read: { success: true },
};

async function installMocks(page: Page) {
  // Supabase Auth: tidak boleh menggantung. Sesi datang dari localStorage.
  await page.route('**/auth/v1/**', route =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ user: null, session: null }) }),
  );

  await page.route('**/functions/v1/**', async route => {
    const url = route.request().url();
    let action = '(tidak diketahui)';
    try {
      action = JSON.parse(route.request().postData() ?? '{}').action ?? '(tanpa action)';
    } catch { /* body bukan JSON */ }
    called.add(action);

    if (!url.includes('data-gateway')) {
      // pathy-agent dan fungsi lain: jawab kosong, bukan urusan uji ini.
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: null }) });
    }
    if (!(action in RESPONSES)) unmocked.add(action);
    const data = action in RESPONSES ? RESPONSES[action] : null;
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data }) });
  });

  // Tabel non-sensitif dibaca langsung lewat anon key — jangan sampai menggantung.
  await page.route('**/rest/v1/**', route => {
    const url = route.request().url();
    const body = url.includes('sp_users')
      ? JSON.stringify({ tc_accepted: true })   // .single() menuntut objek, bukan larik
      : '[]';
    return route.fulfill({ status: 200, contentType: 'application/json', body });
  });

  await page.addInitScript(
    ([key, user]) => {
      localStorage.setItem(key as string, user as string);
      localStorage.setItem('sp_dark_mode', 'false');
      // Mitra yang KEMBALI sudah menyetujui S&K. Tanpa ini, gerbang S&K
      // menutupi seluruh layar dan tidak ada tab yang bisa diuji — perilaku
      // fail-closed yang benar, dan diuji sendiri di bawah.
      localStorage.setItem('sp_tc_accepted_ids', JSON.stringify(['e2e-agent-0001']));
      // callGateway() berhenti sebelum fetch kalau supabase-js tidak punya sesi
      // (`if (!token) return { error: 'Not authenticated' }`), jadi TANPA ini
      // nol action gateway pernah terpanggil dan uji ini tidak menguji apa pun.
      // supabase-js v2 membaca sesi dari localStorage `sb-<ref>-auth-token`;
      // ref-nya diambil dari VITE_SUPABASE_URL di .env.development.
      // Mitra yang KEMBALI sudah melewati carousel onboarding. Tanpa ini
      // overlay-nya menutupi tab bar: "Beranda" tetap terbaca di DOM tapi
      // kliknya kehabisan waktu — persis kegagalan yang muncul saat uji ini
      // pertama dijalankan. Carousel-nya diuji sendiri di bawah.
      localStorage.setItem('SP_ONBOARDED_AGENT', '1');
      // v2.9.16: agen uji sudah punya PIN dan sesinya masih terbuka. Tanpa
      // dua kunci ini, gate PIN menutupi portal sebelum tab apa pun bisa diuji.
      localStorage.setItem('sp_pin_unlocked:e2e-agent-0001', '1');
      localStorage.setItem('sp_pin_last_activity:e2e-agent-0001', String(Date.now()));
      // supabase-js v2 menyimpan sesi di `sb-<ref>-auth-token`, dan <ref>
      // diambil dari VITE_SUPABASE_URL — yang BERBEDA antar lingkungan:
      //   lokal (.env.development) -> your-dev-project-id
      //   CI (ci.yml)              -> placeholder
      // Satu kunci di-hardcode berarti uji ini hijau di laptop dan merah di CI.
      // Jadi disemai untuk semua ref yang mungkin.
      const far = Math.floor(Date.now() / 1000) + 60 * 60 * 24;
      const session = JSON.stringify({
        access_token: 'e2e-fake-jwt',
        token_type: 'bearer',
        expires_in: 86400,
        expires_at: far,
        refresh_token: 'e2e-fake-refresh',
        user: { id: 'e2e-agent-0001', aud: 'authenticated', role: 'authenticated',
                email: 'mitra.uji@e2e.local', app_metadata: {}, user_metadata: {},
                created_at: new Date().toISOString() },
      });
      for (const ref of ['your-dev-project-id', 'placeholder', 'uyjgeteelnswphyzkjwi']) {
        localStorage.setItem(`sb-${ref}-auth-token`, session);
      }
    },
    ['SUREPATH_SESSION', JSON.stringify(AGENT)] as const,
  );
}

/** Error konsol yang benar-benar penting (buang derau pihak ketiga). */
const realErrors = (errs: string[]) =>
  errs.filter(e =>
    !/favicon|analytics|sentry|Failed to load resource|net::ERR_|ResizeObserver|z-ai-web-dev-sdk/i.test(e));

test.describe('Apps Mitra — UI/UX', () => {
  test('masuk ke /agapps dan kelima tab berpindah tanpa layar mati', async ({ page }, testInfo) => {
    // Dev server dingin harus mengubah-ubah chunk lazy AgentHome/TabBar lebih
    // dulu; budget default 30 detik terlalu ketat dan flap di langkah screenshot.
    test.setTimeout(90_000);
    const consoleErrors: string[] = [];
    page.on('console', m => { if (m.type() === 'error') consoleErrors.push(m.text()); });
    page.on('pageerror', e => consoleErrors.push(`pageerror: ${e.message}`));

    await installMocks(page);
    await page.goto('/agapps', { waitUntil: 'domcontentloaded' });

    // Portal termuat lazy — tunggu tab bar-nya, bukan sekadar body.
    await expect(page.getByText('Beranda', { exact: true })).toBeVisible({ timeout: 25_000 });
    await testInfo.attach('01-beranda.png', { body: await page.screenshot({ fullPage: false }), contentType: 'image/png' });

    for (const tab of ['Polis', 'Dompet', 'Profil']) {
      // Patokkan klik ke tab bar bawah — home sah punya tile berlabel sama
      // (Dompet/Polis/Profil ada di grid "Lainnya"), jadi getByText global
      // bisa kena tile alih-alih tab.
      await page.getByRole('navigation', { name: 'Navigasi utama' }).getByText(tab, { exact: true }).click();
      // Layar mati = tidak ada teks sama sekali di area konten.
      await expect(page.locator('body')).not.toHaveText('', { timeout: 10_000 });
      await page.waitForTimeout(700);
      const shot = await page.screenshot({ fullPage: false });
      await testInfo.attach(`tab-${tab}.png`, { body: shot, contentType: 'image/png' });
      expect(shot.byteLength, `tab ${tab} menghasilkan layar kosong`).toBeGreaterThan(5000);
    }

    const errs = realErrors(consoleErrors);
    expect(errs, `error konsol nyata di apps mitra:\n${errs.join('\n')}`).toHaveLength(0);
  });

  test('tab Jual membuka kamera STNK, dan penawaran ada di bawahnya', async ({ page }, testInfo) => {
    await installMocks(page);
    await page.goto('/agapps', { waitUntil: 'domcontentloaded' });
    await expect(page.getByText('Beranda', { exact: true })).toBeVisible({ timeout: 25_000 });

    await page.getByRole('navigation', { name: 'Navigasi utama' }).getByText('Jual', { exact: true }).click();
    await page.waitForTimeout(1200);
    await testInfo.attach('tab-Jual.png', { body: await page.screenshot(), contentType: 'image/png' });
    // v2.110.0 — satu pintu: menjual lebih dulu, menghitung dan menawarkan di bawahnya.
    await expect(page.getByRole('button', { name: 'Buka kamera untuk memotret STNK' })).toBeVisible({ timeout: 15_000 });
    const pintu = page.getByRole('region', { name: 'Klien baru tanya harga?' });
    await pintu.getByRole('button', { name: /Kalkulator tarif OJK/ }).click();
    await expect(page.getByRole('tab', { name: 'Kalkulator', exact: true })).toBeVisible({ timeout: 15_000 });
    // Mundur kembali ke pintunya, bukan ke Beranda.
    await page.locator('.ag-topbar [data-leading="back"]').click();
    await expect(page.getByRole('button', { name: 'Buka kamera untuk memotret STNK' })).toBeVisible({ timeout: 15_000 });
  });

  test('mitra BARU langsung di Beranda; perjanjian baru diminta sebelum order — fail-closed', async ({ page }, testInfo) => {
    test.setTimeout(60_000);
    await installMocks(page);
    // Belum setuju S&K maupun Perjanjian Kemitraan, tanpa nomor HP dan tanpa PIN.
    await page.addInitScript(() => localStorage.removeItem('sp_tc_accepted_ids'));
    await page.route('**/functions/v1/data-gateway', async route => {
      let action = '';
      try { action = JSON.parse(route.request().postData() ?? '{}').action ?? ''; } catch { /* ignore */ }
      const answer: Record<string, unknown> = {
        get_my_agreement: { data: null, required: true, active_version: 'v1.0-2026' },
        get_my_profile: { data: { ...AGENT, verified: false, pin_configured: false, tc_accepted: false, phone: null, trust_tier: 1, trust_can_order: false } },
        get_my_commissions: { data: [] }, get_my_orders: { data: [] }, get_my_wallet: { data: { balance: 0, pending: 0 } },
        // Belum pernah menjual: jumlah polisnya datang dari progres tier.
        get_my_tier_progress: { data: { currentTier: null, nextTier: null, policiesCount: 0, totalPremium: 0 } },
      };
      if (action in answer) return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(answer[action]) });
      return route.fallback();
    });

    await page.goto('/agapps', { waitUntil: 'domcontentloaded' });
    // v2.93.0: tidak ada perjanjian, NIK, atau PIN di antara masuk dan Beranda.
    await expect(page.getByRole('heading', { name: 'Hitung premi pertama Anda' })).toBeVisible({ timeout: 25_000 });
    await expect(page.getByText('1 dari 3', { exact: true })).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await testInfo.attach('beranda-mitra-baru.png', { body: await page.screenshot(), contentType: 'image/png' });

    // Dompet memindahkan uang, jadi tetap terkunci sampai operator menyetujui.
    const dock = page.getByRole('navigation', { name: 'Navigasi utama' });
    await dock.getByText('Dompet', { exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Dompet terbuka setelah verifikasi' })).toBeVisible();
    await dock.getByText('Beranda', { exact: true }).click();

    // Dilengkapi lebih awal dari Beranda: lembar yang sama dengan sebelum order.
    await page.getByRole('button', { name: /KTP dan perjanjian/ }).click();
    const lembar = page.getByRole('dialog', { name: 'Satu langkah sebelum order' });
    await expect(lembar).toBeVisible({ timeout: 15_000 });
    const setuju = lembar.getByRole('button', { name: 'SAYA SETUJU' });
    const kotak = lembar.getByRole('checkbox');
    await expect(setuju).toBeDisabled();
    await expect(kotak).toHaveCount(2);
    await expect(kotak.nth(0)).toBeDisabled();
    await expect(kotak.nth(1)).toBeDisabled();
    await testInfo.attach('sebelum-order.png', { body: await page.screenshot(), contentType: 'image/png' });

    // Kotaknya baru bisa dicentang setelah perjanjian dibaca sampai akhir.
    await lembar.getByRole('button', { name: /Baca perjanjian lengkap/ }).click();
    await expect(page.getByRole('button', { name: 'Gulir sampai akhir dulu' })).toBeDisabled();
    const isi = page.locator('.pa-doc__scroll');
    await expect(isi).toContainText('PASAL 11');
    await isi.evaluate(el => { el.scrollTop = el.scrollHeight; });
    await page.getByRole('button', { name: 'Selesai membaca' }).click();
    await lembar.getByRole('textbox', { name: 'Nama lengkap sesuai KTP' }).fill('Mitra Uji');
    await lembar.getByRole('textbox', { name: 'Nomor KTP' }).fill('3174010101900001');
    await lembar.getByRole('textbox', { name: 'Nomor WhatsApp' }).fill('0812 3456 7890');
    await kotak.nth(0).check();
    // Satu centang saja belum cukup.
    await expect(setuju).toBeDisabled();
    await kotak.nth(1).check();
    await expect(setuju).toBeEnabled();
    // Persetujuannya sukarela: menutup lembar tidak mencatat apa pun.
    called.clear();
    await lembar.getByRole('button', { name: 'Nanti saja' }).last().click();
    await expect(lembar).toHaveCount(0);
    expect(called.has('accept_agreement')).toBe(false);
    expect(called.has('record_tc_acceptance')).toBe(false);
  });

  test('layar aplikasi tidak bisa di-zoom, halaman situs bisa', async ({ page }) => {
    test.setTimeout(90_000);
    await page.route(/\/(auth|functions|rest)\/v1\//, route =>
      route.fulfill({ status: 200, contentType: 'application/json', body: route.request().url().includes('/rest/') ? '[]' : '{"data":null}' }));
    const viewport = page.locator('meta[name="viewport"]');
    for (const path of ['/login', '/agapps', '/b2bapps', '/insurerapp']) {
      await page.goto(path, { waitUntil: 'domcontentloaded' });
      await expect(viewport, path).toHaveAttribute('content', /user-scalable=no/, { timeout: 15_000 });
    }
    await page.goto('/about', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1_000);
    await expect(viewport).not.toHaveAttribute('content', /user-scalable=no/);
  });

  test('mitra BARU melewati pengenalan sampai masuk portal', async ({ page }, testInfo) => {
    // Tur mitra (AgentWelcomeTour): Sambutan → Manfaat → [Pasang di HP] → Langkah pertama.
    // v2.81.0: tidak terbuka sendiri lagi, dibuka dari kartu di Beranda.
    // Langkah Pasang hanya ada bila browser bisa memasang; di Chromium headless biasanya ada.
    await installMocks(page);
    await page.route('**/functions/v1/data-gateway', async route => {
      let action = '';
      try { action = JSON.parse(route.request().postData() ?? '{}').action ?? ''; } catch { /* ignore */ }
      if (action === 'get_my_agreement') {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            data: { id: 'agr-new', agent_id: AGENT.id, doc_version: 'v1.0-2026', accepted_at: new Date().toISOString() },
            required: true,
            active_version: 'v1.0-2026',
          }),
        });
      }
      return route.fallback();
    });
    await page.addInitScript(() => localStorage.removeItem('SP_ONBOARDED_AGENT'));
    await page.goto('/agapps', { waitUntil: 'domcontentloaded' });
    const kartu = page.getByRole('button', { name: /Kenali aplikasi/ });
    await expect(kartu).toBeVisible({ timeout: 25_000 });
    await expect(page.locator('.agw')).toHaveCount(0);
    await kartu.click();

    const tour = page.getByRole('dialog');
    await expect(tour.getByRole('heading', { name: /Selamat datang/ })).toBeVisible({ timeout: 25_000 });
    await testInfo.attach('onboarding-sambutan.png', { body: await page.screenshot(), contentType: 'image/png' });

    await tour.getByRole('button', { name: /^Lanjut/ }).click();
    await expect(tour.getByRole('heading', { name: /Semua untuk berjualan/ })).toBeVisible();
    await tour.getByRole('button', { name: /^Lanjut/ }).click();

    const later = tour.getByRole('button', { name: 'Nanti saja' });
    if (await later.isVisible().catch(() => false)) await later.click();

    await expect(tour.getByRole('heading', { name: /Kirim penawaran pertama|Hitung premi pertama/ })).toBeVisible();
    await testInfo.attach('onboarding-langkah-pertama.png', { body: await page.screenshot(), contentType: 'image/png' });
    await tour.getByRole('button', { name: 'Lihat Beranda dulu' }).click();

    await expect(page.locator('.agw')).toHaveCount(0, { timeout: 5_000 });
    await expect(kartu).toHaveCount(0);
    expect(await page.evaluate(() => localStorage.getItem('SP_ONBOARDED_AGENT'))).toBe('1');
    await expect(page.getByText('Beranda', { exact: true }).first()).toBeVisible({ timeout: 15_000 });
  });

  test('tile Pathy membuka asisten: greet card 3 ketukan + briefing pagi', async ({ page }, testInfo) => {
    test.setTimeout(90_000);
    const consoleErrors: string[] = [];
    page.on('console', m => { if (m.type() === 'error') consoleErrors.push(m.text()); });
    page.on('pageerror', e => consoleErrors.push(`pageerror: ${e.message}`));

    await installMocks(page);
    // pathy-agent-proxy/pathy-agent: jawaban tiruan pertanyaan komisi.
    await page.route('**/functions/v1/pathy-agent*', route =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ data: { reply: 'Komisimu bulan ini tertunda tiga transaksi.', cards: [], toolsUsed: [] } }),
      }));

    await page.goto('/agapps', { waitUntil: 'domcontentloaded' });
    await expect(page.getByText('Beranda', { exact: true })).toBeVisible({ timeout: 25_000 });

    // Tile Pathy di Beranda membuka panel (PATHY_OPEN_EVENT).
    await page.getByRole('button', { name: 'Pathy' }).first().click();
    await expect(page.getByRole('dialog', { name: 'Asisten Pathy' })).toBeVisible({ timeout: 15_000 });

    // Greet card: 3 ketukan kontekstual mitra, bukan kalimat sapa.
    await expect(page.getByText('Mau mulai dari mana?', { exact: true })).toBeVisible({ timeout: 10_000 });
    for (const tap of ['Buat kutipan', 'Tulis balasan', 'Cek komisi']) {
      await expect(page.getByText(tap, { exact: true }).first()).toBeVisible();
    }

    // Briefing pagi (deterministik): get_my_orders memuat satu SUBMITTED.
    await expect(page.getByText('Briefing pagi', { exact: false }).first()).toBeVisible({ timeout: 15_000 });

    // TTS: default MATI sampai user menyalakannya sendiri.
    await expect(page.getByRole('button', { name: /suara Pathy/i })).toHaveAttribute('aria-pressed', 'false');

    const shot = await page.screenshot();
    await testInfo.attach('pathy-open.png', { body: shot, contentType: 'image/png' });
    const errs = realErrors(consoleErrors);
    expect(errs, `error konsol saat membuka Pathy:\n${errs.join('\n')}`).toHaveLength(0);
  });

  test('penawaran 3 langkah: produk → kartu foto STNK memakai kamera', async ({ page }, testInfo) => {
    await installMocks(page);
    await page.route('**/functions/v1/pathy-agent*', route =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ data: { reply: 'Oke.', cards: [], toolsUsed: [] } }),
      }));

    await page.goto('/agapps', { waitUntil: 'domcontentloaded' });
    await expect(page.getByText('Beranda', { exact: true })).toBeVisible({ timeout: 25_000 });
    await page.getByRole('button', { name: 'Pathy' }).first().click();
    await expect(page.getByRole('dialog', { name: 'Asisten Pathy' })).toBeVisible({ timeout: 15_000 });

    // Langkah 1: buka alur kutipan → pilih kartu produk.
    await page.getByText('Buat kutipan', { exact: true }).first().click();
    await expect(page.getByText('pilih produknya', { exact: false })).toBeVisible({ timeout: 10_000 });
    // Dibatasi ke dalam dialog Pathy. Lokator ini sebelumnya mencari ke
    // seluruh halaman, dan itu hanya bekerja selama tidak ada apa pun
    // bertuliskan "Mobil" di beranda di belakang dialog — yang memang hanya
    // kebetulan: dialognya overlay, berandanya tetap terpasang. Sejak beranda
    // Mitra punya kartu "Mobil & Motor" (v2.7.35), lokator lama cocok dengan
    // dua tombol dan gagal karena strict mode. Elemen yang diklik sama.
    await page.getByRole('dialog', { name: 'Asisten Pathy' })
      .getByRole('button', { name: /Mobil/ }).click();

    // Langkah 2: kartu foto STNK dengan tombol kamera nyata.
    await expect(page.getByText('Langkah 2: foto STNK', { exact: false })).toBeVisible({ timeout: 10_000 });
    await expect(page.getByRole('button', { name: /Buka kamera/i })).toBeVisible();

    await testInfo.attach('pathy-penawaran-3-langkah.png', { body: await page.screenshot(), contentType: 'image/png' });
  });

  test('mitra tanpa PIN langsung masuk, dan membuat PIN saat membuka Dompet', async ({ page }, testInfo) => {
    test.setTimeout(60_000);
    await installMocks(page);
    // Agen baru: gateway bilang pin_configured = false.
    await page.route('**/functions/v1/**', async route => {
      let action = '';
      try { action = JSON.parse(route.request().postData() ?? '{}').action ?? ''; } catch { /* abai */ }
      called.add(action);
      const data = action === 'get_my_profile'
        ? { ...AGENT, allowed_apps: null, pin_configured: false }
        : RESPONSES[action] ?? null;
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data }) });
    });

    await page.goto('/agapps', { waitUntil: 'domcontentloaded' });
    const dock = page.getByRole('navigation', { name: 'Navigasi utama' });
    await expect(dock.getByText('Beranda', { exact: true })).toBeVisible({ timeout: 25_000 });
    await expect(page.getByText('Buat PIN Agen')).toHaveCount(0);

    // "Nanti saja" boleh, tetapi Dompet tetap tertutup.
    await dock.getByText('Dompet', { exact: true }).click();
    await expect(page.getByText('Buat PIN Agen')).toBeVisible({ timeout: 10_000 });
    await testInfo.attach('pin-dari-dompet.png', { body: await page.screenshot(), contentType: 'image/png' });
    await page.getByRole('button', { name: 'Nanti saja' }).click();
    await expect(page.locator('[data-screen="home"]').first()).toBeVisible();
    await dock.getByText('Dompet', { exact: true }).click();
    await expect(page.getByText('Buat PIN Agen')).toBeVisible({ timeout: 10_000 });

    // v2.25.0: PIN yang mudah ditebak ditolak di layar, tanpa memanggil server.
    await page.getByLabel('PIN baru 6 digit').fill('123456');
    await expect(page.getByText('terlalu mudah ditebak', { exact: false })).toBeVisible();

    // Enam digit → otomatis lanjut ke "Ulangi PIN", lalu tersimpan tanpa tombol.
    await page.getByLabel('PIN baru 6 digit').fill('482913');
    await expect(page.getByText('Ulangi PIN')).toBeVisible();
    await testInfo.attach('pin-setup.png', { body: await page.screenshot(), contentType: 'image/png' });
    await page.getByLabel('Ulangi PIN 6 digit').fill('482913');
    await expect(page.getByRole('dialog', { name: 'Ulangi PIN' })).toHaveCount(0, { timeout: 15_000 });
    await expect(page.locator('[data-screen="commission"]').first()).toBeVisible();
    expect(called.has('set_pin'), 'set_pin harus dipanggil saat PIN dibuat').toBe(true);
  });

  test('idle 30 menit mengunci portal, PIN membuka lagi', async ({ page }, testInfo) => {
    await installMocks(page);
    await page.goto('/agapps', { waitUntil: 'domcontentloaded' });
    await expect(page.getByText('Beranda', { exact: true })).toBeVisible({ timeout: 25_000 });

    // Cap waktu disetel 31 menit lalu satu event "bangun" — urutan yang sama
    // seperti agen meninggalkan perangkat lalu kembali.
    await page.evaluate(() => {
      localStorage.setItem('sp_pin_last_activity:e2e-agent-0001', String(Date.now() - 31 * 60 * 1000));
      window.dispatchEvent(new Event('focus'));
    });
    await expect(page.getByText('Masukkan PIN')).toBeVisible({ timeout: 10_000 });
    await testInfo.attach('pin-idle-lock.png', { body: await page.screenshot(), contentType: 'image/png' });

    // v2.25.0: diisi lewat papan angka; portal terbuka otomatis di digit ke-6.
    for (const d of '582914') {
      await page.getByRole('button', { name: d, exact: true }).click();
    }
    await expect(page.getByText('Beranda', { exact: true })).toBeVisible({ timeout: 25_000 });
    expect(called.has('verify_pin'), 'verify_pin harus dipanggil saat membuka kunci').toBe(true);
  });

  test('PIN salah memunculkan pesan dan sisa percobaan, lalu terkunci', async ({ page }, testInfo) => {
    await installMocks(page);
    let attempts = 0;
    await page.route('**/functions/v1/**', async route => {
      let action = '';
      try { action = JSON.parse(route.request().postData() ?? '{}').action ?? ''; } catch { /* abai */ }
      called.add(action);
      if (action === 'verify_pin') {
        attempts += 1;
        const locked = attempts >= 2;
        return route.fulfill({
          status: locked ? 423 : 401,
          contentType: 'application/json',
          body: JSON.stringify(locked
            ? { error: 'Terlalu banyak PIN salah. Coba lagi dalam 15 menit.', remaining: 0, locked_until: new Date(Date.now() + 15 * 60 * 1000).toISOString() }
            : { error: 'PIN salah. Sisa 4 percobaan.', remaining: 4, locked_until: null }),
        });
      }
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: RESPONSES[action] ?? null }) });
    });
    await page.goto('/agapps', { waitUntil: 'domcontentloaded' });
    await expect(page.getByText('Beranda', { exact: true })).toBeVisible({ timeout: 25_000 });
    await page.evaluate(() => {
      localStorage.setItem('sp_pin_last_activity:e2e-agent-0001', String(Date.now() - 31 * 60 * 1000));
      window.dispatchEvent(new Event('focus'));
    });
    await expect(page.getByText('Masukkan PIN')).toBeVisible({ timeout: 10_000 });

    await page.getByLabel('PIN 6 digit').fill('111222');
    await expect(page.getByText('PIN salah. Sisa 4 percobaan.')).toBeVisible();
    // PIN salah satu kali = satu percobaan (tidak diulang setelah refresh token).
    expect(attempts).toBe(1);

    await page.getByLabel('PIN 6 digit').fill('333444');
    await expect(page.getByText('Terlalu banyak PIN salah. Coba lagi dalam', { exact: false })).toBeVisible();
    // v2.41.0: saat terkunci, papan angka diganti kartu hitung mundur.
    await expect(page.getByRole('button', { name: '5', exact: true })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Reset PIN lewat email' })).toBeVisible();
    await testInfo.attach('pin-locked.png', { body: await page.screenshot(), contentType: 'image/png' });
  });

  test.afterAll(() => {
    // Inilah temuan utamanya: apa yang sebenarnya dipanggil apps mitra.
    console.warn('\n=== ACTION GATEWAY YANG DIPANGGIL APPS MITRA ===');
    [...called].sort().forEach(a => console.warn(`  ${a}${unmocked.has(a) ? '   <-- BELUM DITIRU' : ''}`));
    console.warn(`\ntotal: ${called.size} action, ${unmocked.size} belum ditiru\n`);
  });
});
