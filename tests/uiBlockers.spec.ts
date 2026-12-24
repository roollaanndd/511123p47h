// Uji tata letak untuk cacat yang lolos dari uji unit: isi ada di DOM tetapi
// tertutup lapisan lain. Setiap uji menanyakan ke browser elemen apa yang
// sebenarnya ada di titik itu (elementFromPoint). Backend ditiru.
import { test, expect, type Locator, type Page } from '@playwright/test';
import { existsSync } from 'node:fs';

const LOCAL_CHROME = [
  '/opt/pw-browsers/chromium',
  '/opt/pw-browsers/chromium-1194/chrome-linux/chrome',
].find(p => existsSync(p));
test.use({ launchOptions: LOCAL_CHROME ? { executablePath: LOCAL_CHROME } : {}, video: 'off' });

const now = Date.now();
const iso = (days: number) => new Date(now - days * 864e5).toISOString();
const person = (role: string) => ({
  id: `e2e-${role}`, supabaseId: `e2e-${role}`, name: 'Rina Prasetyawati', email: 'uji@e2e.local',
  role, verified: true, allowed_apps: null, agent_code: role === 'AGENT' ? 'SP-AGT-0021' : undefined,
});
const order = {
  id: 'o-1', order_number: 'SP-UJI-0001', agent_code: 'SP-AGT-0021', client_name: 'Klien Uji', client_phone: '081200000000',
  product_code: 'MRKB4-COMP', product_name: 'Asuransi Mobil All Risk', vehicle_type: 'CAR', coverage_type: 'COMPREHENSIVE',
  vehicle_details: { make: 'Toyota', model: 'Avanza', year: 2022, plate: 'B 1 UJI' }, addons: {}, sum_insured: 250e6,
  base_premium: 4_663_386, addon_premium: 0, admin_fee: 50_000, stamp_duty: 10_000, total_premium: 4_723_386,
  status: 'SUBMITTED', payment_status: 'UNPAID', insurer_id: 'ins-1', insurer_decision: null,
  start_date: iso(-3).slice(0, 10), end_date: iso(-368).slice(0, 10), created_at: iso(1), updated_at: iso(1),
};
const DATA: Record<string, unknown> = {
  get_my_agreement: { id: 'a', agent_id: 'e2e-AGENT', doc_version: 'V2.0-2026', accepted_at: iso(30) },
  get_my_wallet: { balance: 0, pending: 0 }, get_my_coins: { balance: 0 },
  get_my_orders: [], get_my_commissions: [], get_my_clients: [], get_my_notifications: [], get_my_claims: [],
  get_my_quotes: [], get_my_payments: [], get_my_withdrawals: [], get_my_wallet_transactions: [],
  get_tier_definitions: [], get_leaderboard: [], list_purchasable_insurer_products: [],
  admin_queue_summary: { pendingOrders: 1, pendingClaims: 0, pendingWithdrawals: 0, pendingAgents: 0 },
  admin_list_orders: [order], admin_list_pending_agents: [], admin_list_agents: [], admin_list_notifications: [],
  get_insurer_dashboard: {
    insurer: { id: 'ins-1', name: 'Asuransi Uji' }, orders: [order],
    kpi: { total: 1, pending: 1, approved: 0, request_info: 0, declined: 0, issued: 0 },
    b2b: { pendingBatches: 0, pendingSubmissions: 0 },
  },
  insurer_list_order_documents: [],
};

interface Opts { role?: string; profile?: Record<string, unknown>; dark?: boolean; failRest?: boolean; failActions?: string[] }

async function open(page: Page, path: string, { role, profile = {}, dark = false, failRest = false, failActions = [] }: Opts = {}) {
  const user = role ? person(role) : null;
  const sent: { action: string; params: Record<string, unknown> }[] = [];
  const json = (status: number, body: unknown) => ({ status, contentType: 'application/json', body: JSON.stringify(body) });
  await page.route(u => !/^(127\.0\.0\.1|localhost)$/.test(u.hostname), r => r.abort());
  await page.routeWebSocket(/supabase/, () => {});
  await page.route('**/auth/v1/**', r => r.fulfill(json(200, { user: null, session: null })));
  await page.route('**/functions/v1/**', r => {
    let body: { action?: string; params?: Record<string, unknown> } = {};
    try { body = JSON.parse(r.request().postData() ?? '{}'); } catch { /* bukan JSON */ }
    const action = body.action ?? '';
    sent.push({ action, params: body.params ?? {} });
    if (failActions.includes(action)) return r.fulfill(json(500, { error: 'Gateway error 500' }));
    if (action === 'get_my_profile' || action === 'get_user_profile') return r.fulfill(json(200, { data: { ...user, pin_configured: true, trust_tier: 3, ...profile } }));
    return r.fulfill(json(200, { data: DATA[action] ?? null }));
  });
  await page.route('**/rest/v1/**', r => {
    const users = r.request().url().includes('sp_users');
    if (failRest && !users) return r.fulfill(json(500, { message: 'uji' }));
    const single = (r.request().headers()['accept'] ?? '').includes('vnd.pgrst.object');
    return r.fulfill(json(200, single ? (users ? { tc_accepted: true } : null) : []));
  });
  await page.addInitScript(([u, isDark]) => {
    const set = (k: string, v: string) => localStorage.setItem(k, v);
    set('sp_dark_mode', String(isDark)); set('sp_pwa_installed', '1'); set('sp_cookie_consent', 'denied');
    for (const r of ['AGENT', 'CUSTOMER', 'OPERATOR', 'INSURER']) set(`SP_ONBOARDED_${r}`, '1');
    sessionStorage.setItem('sp_splash_done_v2', '1');
    if (!u) { sessionStorage.setItem('SUREPATH_INSURER_TOKEN', 'e2e-token'); return; }
    const id = (u as { id: string }).id;
    set('SUREPATH_SESSION', JSON.stringify(u)); set('sp_tc_accepted_ids', JSON.stringify([id]));
    set(`sp_pin_unlocked:${id}`, '1'); set(`sp_pin_last_activity:${id}`, String(Date.now()));
    const session = JSON.stringify({
      access_token: 'e2e', token_type: 'bearer', expires_in: 86400, expires_at: Math.floor(Date.now() / 1000) + 86400, refresh_token: 'e2e',
      user: { id, aud: 'authenticated', role: 'authenticated', email: 'uji@e2e.local', app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() },
    });
    for (const ref of ['your-dev-project-id', 'placeholder', 'uyjgeteelnswphyzkjwi']) set(`sb-${ref}-auth-token`, session);
  }, [user, dark] as const);
  await page.goto(path, { waitUntil: 'domcontentloaded' });
  return sent;
}

/** Elemen benar-benar terlihat di titik tengahnya, tidak tertutup lapisan lain. */
async function expectOnTop(target: Locator) {
  await expect(target).toBeVisible({ timeout: 25_000 });
  await target.scrollIntoViewIfNeeded();
  await expect.poll(() => target.evaluate(el => {
    const r = el.getBoundingClientRect();
    const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    if (el.contains(top)) return 'terlihat';
    return `tertutup ${top?.tagName}.${String(top?.className).slice(0, 60)}`;
  }), { timeout: 10_000 }).toBe('terlihat');
}

/**
 * Latar Beranda memakai pointer-events none, jadi elementFromPoint tidak
 * melihatnya. Cat teksnya magenta lalu hitung piksel magenta di foto layar.
 */
async function expectPainted(page: Page, target: Locator) {
  await expect(target).toBeVisible({ timeout: 25_000 });
  await page.waitForTimeout(1_200);
  await target.evaluate(el => { (el as HTMLElement).style.setProperty('color', 'rgb(255, 0, 255)', 'important'); });
  await page.waitForTimeout(400);
  const png = (await target.screenshot()).toString('base64');
  const magenta = await page.evaluate(async b64 => {
    const img = new Image();
    img.src = `data:image/png;base64,${b64}`;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = img.width; c.height = img.height;
    const g = c.getContext('2d')!;
    g.drawImage(img, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height).data;
    let n = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i] > 230 && d[i + 1] < 40 && d[i + 2] > 230) n += 1;
    return n;
  }, png);
  expect(magenta, 'teks tidak tergambar: tertutup latar').toBeGreaterThan(50);
}

const phone = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };

test.describe('Beranda mitra di ponsel (M-01, M-10)', () => {
  test.use(phone);
  for (const dark of [false, true]) {
    const mode = dark ? 'gelap' : 'terang';
    test(`mitra belum aktif melihat daftar langkah (${mode})`, async ({ page }) => {
      await open(page, '/agapps', { role: 'AGENT', dark, profile: { verified: false, trust_tier: 1 } });
      await expectPainted(page, page.getByText(/Beberapa langkah lagi/).first());
      // Dasar kartu pekat: tanpa ini teks gelap duduk di atas latar hutan.
      await expect(page.getByTestId('agent-onboarding-checklist')).toHaveCSS('background-color', /^rgb\(/);
    });
    test(`kartu gagal muat terlihat (${mode})`, async ({ page }) => {
      await open(page, '/agapps', { role: 'AGENT', dark, failRest: true, failActions: ['get_my_wallet', 'get_my_commissions', 'get_my_clients', 'get_my_notifications'] });
      await expectPainted(page, page.getByText('Sebagian data dashboard belum berhasil dimuat.'));
    });
  }

  test('label tab aktif di dock tidak putih di atas putih', async ({ page }) => {
    await open(page, '/agapps', { role: 'AGENT' });
    const label = page.getByRole('navigation', { name: 'Navigasi utama' }).locator('[aria-current] .ag-dock__label');
    await expect(label).toHaveText('Beranda', { timeout: 25_000 });
    await expect(label).toHaveCSS('color', 'rgb(24, 112, 56)');
  });
});

test.describe('Operator di ponsel (M-04, M-11, M-16)', () => {
  test.use(phone);
  test('Setujui dan Tolak di lembar detail menerima tap', async ({ page }) => {
    await open(page, '/operatorapp', { role: 'OPERATOR' });
    await page.getByRole('navigation', { name: 'Navigasi utama' }).getByText('Polis', { exact: true }).click();
    await page.getByRole('button', { name: 'Detail', exact: true }).first().click();
    const sheet = page.locator('[data-overlay-layer="sheet"]');
    await expectOnTop(sheet.getByRole('button', { name: 'Setujui' }));
    await expectOnTop(sheet.getByRole('button', { name: 'Tolak' }));
  });
  test('kepala portal tidak bertumpuk dan mode gelap berlatar gelap', async ({ page }) => {
    await open(page, '/operatorapp', { role: 'OPERATOR', dark: true });
    const header = page.locator('header').first();
    await expect(header).toBeVisible({ timeout: 25_000 });
    for (const width of [360, 390, 480, 640]) {
      await page.setViewportSize({ width, height: 800 });
      const gap = await header.evaluate(h => {
        const [left, right] = [...h.firstElementChild!.children].map(c => c.getBoundingClientRect());
        return right.left - left.right;
      });
      expect(gap, `lebar ${width}`).toBeGreaterThanOrEqual(0);
      expect(await header.evaluate(h => h.scrollWidth <= h.clientWidth), `lebar ${width}`).toBe(true);
    }
    await expect(page.locator('.sp-operator-premium').first()).toHaveCSS('background-image', 'none');
  });
});

// Lembar langkah (StepFlowShell) menempel di dasar layar, tempat yang sama
// dengan dock. Dulu "Lanjut" dan "Kirim Order" tertutup dock seluruhnya.
test.describe('Tombol langkah di ponsel (C1)', () => {
  test.use(phone);
  for (const menu of ['new-unit', 'new-quote']) {
    test(`Lanjut bisa ditekan di seluruh permukaannya (${menu})`, async ({ page }) => {
      test.setTimeout(60_000);
      await open(page, `/b2bapps/${menu}`, { role: 'B2B_CLIENT' });
      const next = page.getByRole('button', { name: /^Lanjut/ }).last();
      await expect(next).toBeVisible({ timeout: 40_000 });
      const covered = () => next.evaluate(el => {
        const r = el.getBoundingClientRect();
        let n = 0;
        for (let i = 1; i < 10; i++) for (let j = 1; j < 8; j++) {
          if (!el.contains(document.elementFromPoint(r.x + (r.width * i) / 10, r.y + (r.height * j) / 8))) n += 1;
        }
        return n;
      });
      for (const [width, height] of [[360, 640], [390, 844], [430, 932]]) {
        await page.setViewportSize({ width, height });
        for (const y of [0, 9e6]) {
          await page.evaluate(top => window.scrollTo(0, top), y);
          await expect.poll(covered, { message: `lebar ${width}, gulir ${y}`, timeout: 8_000 }).toBe(0);
        }
      }
    });
  }
  for (const role of ['AGENT', 'CUSTOMER']) {
    test(`tombol langkah beli polis menempel di dasar layar (${role})`, async ({ page }) => {
      test.setTimeout(60_000);
      await open(page, role === 'AGENT' ? '/agapps' : '/custapp', { role });
      const nav = page.getByRole('navigation', { name: 'Navigasi utama' });
      if (role === 'AGENT') {
        await nav.getByText('Buat', { exact: true }).click({ timeout: 25_000 });
        await page.getByRole('tab', { name: /Beli Polis/ }).first().click();
        await page.getByText('Kendaraan Roda 4', { exact: true }).first().click();
      } else {
        await nav.getByRole('button').nth(1).click({ timeout: 25_000 });
        await page.getByText('Car Protection').first().click();
      }
      const next = page.getByRole('button', { name: role === 'AGENT' ? /^Pilih Asuransi/ : /^Lanjut/ }).last();
      await expect(next).toBeVisible({ timeout: 25_000 });
      await expect.poll(() => next.evaluate(el => {
        const r = el.getBoundingClientRect();
        return window.scrollY === 0 && r.bottom <= window.innerHeight && el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
      }), { timeout: 8_000 }).toBe(true);
    });
  }
  test('di menu lain dock tetap ada', async ({ page }) => {
    test.setTimeout(60_000);
    await open(page, '/b2bapps/new-unit', { role: 'B2B_CLIENT' });
    await expect(page.getByRole('button', { name: /^Lanjut/ }).last()).toBeVisible({ timeout: 40_000 });
    await expect(page.locator('.b2b-mnav')).toHaveCount(0);
    await page.goto('/b2bapps/dashboard', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.b2b-mnav')).toBeVisible({ timeout: 25_000 });
  });
});

for (const width of [1024, 1440, 1920, 390]) {
  test(`asuransi bisa menyetujui order dengan mouse di ${width}px (DSK-01)`, async ({ page }) => {
    test.setTimeout(60_000);
    await page.setViewportSize({ width, height: 900 });
    const sent = await open(page, '/insurerapp');
    await page.locator('nav button:visible').filter({ hasText: /^Polis/ }).first().click({ timeout: 25_000 });
    await page.getByRole('button', { name: 'Review', exact: true }).first().click();
    if (width >= 1024) {
      const approve = page.getByRole('button', { name: 'Setujui pengajuan' });
      await expectOnTop(approve);
      await approve.click();
      expect(sent.some(s => s.action === 'insurer_submit_decision_authed')).toBe(false);
      await page.getByRole('button', { name: 'Ya, setujui' }).click();
    } else {
      const knob = page.getByRole('slider');
      await expectOnTop(knob);
      const box = (await knob.boundingBox())!;
      const y = box.y + box.height / 2;
      await page.mouse.move(box.x + box.width / 2, y);
      await page.mouse.down();
      await page.mouse.move(width - 30, y, { steps: 20 });
      await page.mouse.up();
    }
    await expect.poll(() => sent.find(s => s.action === 'insurer_submit_decision_authed')?.params)
      .toMatchObject({ order_id: 'o-1', action: 'APPROVED' });
  });
}
