// Foto layar satu versi aplikasi dengan data contoh. Semua permintaan ke luar
// localhost dijawab di sini atau diputus; tidak ada backend sungguhan.
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
const { chromium } = createRequire(`${process.cwd()}/package.json`)('playwright');
const OUT = process.env.OUT;
const BASE = 'http://127.0.0.1:3000';
const only = (process.env.ONLY ?? '').split(',').filter(Boolean);
mkdirSync(OUT, { recursive: true });

const now = Date.now();
const iso = d => new Date(now - d * 864e5).toISOString();
const person = role => ({
  id: `uji-${role}`, supabaseId: `uji-${role}`, name: 'Rina Prasetyawati', email: 'rina@contoh.id', phone: '081200000000',
  role, verified: true, allowed_apps: null, agent_code: role === 'AGENT' ? 'SP-AGT-0021' : undefined,
});
const insurer = (id, name, code, sort, extra = {}) => ({
  id: `prod-${id}`, insurer_id: `ins-${id}`, product_type: 'CAR', vehicle_coverage: 'COMPREHENSIVE',
  max_vehicle_age_years: 15, base_commission_rate: 0.25, max_discount_rate: 0.25, coin_rate: 0,
  stamp_duty: 10000, policy_cost: 50000, authorized_garage_rate: 0, authorized_garage_max_age_years: 5,
  is_active: true, uw_rules: null,
  sp_insurers: { id: `ins-${id}`, name, code, logo_url: null, is_active: true, sort_order: sort }, ...extra,
});
const mkOrder = (n, o = {}) => ({
  id: `o-${n}`, order_number: `SP-UJI-000${n}`, agent_code: 'SP-AGT-0021', client_name: 'Klien Uji', client_phone: '081200000000',
  product_code: 'MRKB4-COMP', product_name: 'Asuransi Mobil All Risk', vehicle_type: 'CAR', coverage_type: 'COMPREHENSIVE',
  vehicle_details: { make: 'Toyota', model: 'Avanza 1.3 E CVT', year: 2023, plate: 'B 1234 SPT', color: 'Putih', chassis: 'MHFAB8GS0M0123456', engine: '1NRF123456' },
  addons: {}, sum_insured: 212800000, base_premium: 6320160, addon_premium: 0, admin_fee: 50000, stamp_duty: 10000, total_premium: 6406160,
  status: 'SUBMITTED', payment_status: 'UNPAID', insurer_id: 'ins-1', insurer_decision: null,
  start_date: iso(-3).slice(0, 10), end_date: iso(-368).slice(0, 10), created_at: iso(1), updated_at: iso(1), ...o,
});
const order = mkOrder(1);
const DATA = {
  get_my_agreement: { id: 'a', agent_id: 'uji-AGENT', doc_version: 'V2.0-2026', accepted_at: iso(30) },
  get_my_wallet: { balance: 2500000, pending: 350000 }, get_my_coins: { balance: 0 },
  get_my_orders: [], get_my_commissions: [], get_my_clients: [], get_my_notifications: [], get_my_claims: [],
  get_my_quotes: [], get_my_payments: [], get_my_withdrawals: [], get_my_wallet_transactions: [],
  get_tier_definitions: [], get_leaderboard: [],
  get_my_account_trust: { canOrder: true, reasons: [], tier: 3 },
  list_purchasable_insurer_products: [
    insurer('oona', 'OONA Insurance', 'OONA', 1), insurer('tugu', 'Asuransi Tugu Pratama', 'TUGU', 2),
    insurer('zai', 'Zurich Asuransi Indonesia', 'ZAI', 3),
    insurer('baru', 'Asuransi Contoh', 'CTH', 4, { max_vehicle_age_years: 1 }),
  ],
  get_product_config: { id: 'cfg', product_code: 'MRKB4-COMP', vehicle_type: 'CAR', coverage_type: 'COMPREHENSIVE', base_commission_rate: 0.25, max_discount_rate: 0.25, coin_rate: 0, is_active: true },
  admin_queue_summary: { pendingOrders: 1, pendingClaims: 0, pendingWithdrawals: 0, pendingAgents: 0 },
  admin_list_orders: [order, mkOrder(2, { status: 'UNDER_REVIEW', client_name: 'Klien Contoh' })],
  admin_list_pending_agents: [], admin_list_agents: [], admin_list_notifications: [], admin_list_claims: [],
  get_insurer_dashboard: {
    insurer: { id: 'ins-1', name: 'Asuransi Uji' }, orders: [order],
    kpi: { total: 1, pending: 1, approved: 0, request_info: 0, declined: 0, issued: 0 }, b2b: { pendingBatches: 0, pendingSubmissions: 0 },
  },
  insurer_list_order_documents: [],
  create_policy_order: mkOrder(9, { order_number: 'SP-CONTOH-0009' }),
  create_order: mkOrder(9, { order_number: 'SP-CONTOH-0009' }),
};

const browser = await chromium.launch();
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const DESK = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1.5 };

async function open(path, { role, device = PHONE, profile = {}, dark = false } = {}) {
  const ctx = await browser.newContext({ ...device, locale: 'id-ID', timezoneId: 'Asia/Jakarta', serviceWorkers: 'block' });
  const page = await ctx.newPage();
  const sent = new Set();
  const user = role ? { ...person(role), ...profile } : null;
  const json = (status, body) => ({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(body) });
  await page.route(u => !/^(127\.0\.0\.1|localhost)$/.test(u.hostname), r => r.abort());
  await page.routeWebSocket(/supabase/, () => {});
  await page.route('**/auth/v1/**', r => r.fulfill(json(200, { user: null, session: null })));
  await page.route('**/functions/v1/**', r => {
    let body = {};
    try { body = JSON.parse(r.request().postData() ?? '{}'); } catch { /* bukan JSON */ }
    const action = body.action ?? '';
    sent.add(`${new URL(r.request().url()).pathname.split('/').pop()}:${action}`);
    if (action === 'get_my_profile' || action === 'get_user_profile') return r.fulfill(json(200, { data: { ...user, pin_configured: true, trust_tier: 3, ...profile } }));
    return r.fulfill(json(200, { data: DATA[action] ?? null }));
  });
  await page.route('**/rest/v1/**', r => {
    const url = r.request().url();
    const users = url.includes('sp_users');
    const single = (r.request().headers()['accept'] ?? '').includes('vnd.pgrst.object');
    if (url.includes('sp_vehicle_overrides')) return r.fulfill(json(200, [{ brand: 'Toyota', model: 'ALL NEW AVANZA 1.3 E CVT', market_value_rp: 212800000, list_price_m: 212.8, ref_year: 2023, discount_rate: 0.1, is_active: true }]));
    return r.fulfill(json(200, single ? (users ? { tc_accepted: true } : null) : []));
  });
  await page.addInitScript(([u, isDark]) => {
    const set = (k, v) => localStorage.setItem(k, v);
    set('sp_dark_mode', String(isDark)); set('sp_pwa_installed', '1'); set('sp_cookie_consent', 'denied');
    for (const r of ['AGENT', 'CUSTOMER', 'OPERATOR', 'INSURER', 'ADMIN']) set(`SP_ONBOARDED_${r}`, '1');
    sessionStorage.setItem('sp_splash_done_v2', '1');
    if (!u) { sessionStorage.setItem('SUREPATH_INSURER_TOKEN', 'uji-token'); return; }
    const id = u.id;
    set('SUREPATH_SESSION', JSON.stringify(u)); set('sp_tc_accepted_ids', JSON.stringify([id]));
    set(`sp_pin_unlocked:${id}`, '1'); set(`sp_pin_last_activity:${id}`, String(Date.now()));
    const session = JSON.stringify({
      access_token: 'uji', token_type: 'bearer', expires_in: 86400, expires_at: Math.floor(Date.now() / 1000) + 86400, refresh_token: 'uji',
      user: { id, aud: 'authenticated', role: 'authenticated', email: u.email, app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() },
    });
    for (const ref of ['your-dev-project-id', 'placeholder', 'uyjgeteelnswphyzkjwi']) set(`sb-${ref}-auth-token`, session);
    // Isi state komponen langsung, supaya kedua versi memakai data yang persis sama.
    window.__patch = (keys, patch) => {
      const host = [...document.querySelectorAll('*')].find(e => Object.keys(e).some(k => k.startsWith('__reactContainer$')));
      const key = Object.keys(host).find(k => k.startsWith('__reactContainer$'));
      let hits = 0;
      const walk = f => {
        for (; f; f = f.sibling) {
          for (let h = f.memoizedState; h && typeof h === 'object' && 'next' in h; h = h.next) {
            const s = h.memoizedState;
            if (h.queue?.dispatch && s && typeof s === 'object' && !Array.isArray(s) && keys.every(k => k in s)) { h.queue.dispatch(prev => ({ ...prev, ...patch })); hits += 1; }
          }
          walk(f.child);
        }
      };
      walk(host[key].stateNode.current);
      return hits;
    };
  }, [user, dark]);
  page.on('pageerror', e => console.log('  pageerror:', String(e).slice(0, 200)));
  await page.goto(BASE + path, { waitUntil: 'domcontentloaded' });
  return { page, ctx, sent };
}

/** `view`: yang terlihat di satu layar. `tall`: seluruh isi langkah. */
async function shot(page, name, { tall = false } = {}) {
  await page.waitForTimeout(900);
  await page.screenshot({ path: `${OUT}/${name}.png` });
  writeFileSync(`${OUT}/${name}.txt`, await page.evaluate(() => document.body.innerText).catch(() => ''));
  console.log('shot', name);
  if (!tall) return;
  const size = page.viewportSize();
  const extra = await page.evaluate(() => Math.max(0, ...[document.scrollingElement, ...document.querySelectorAll('*')].map(e => {
    const o = getComputedStyle(e).overflowY;
    return e === document.scrollingElement || /auto|scroll/.test(o) ? e.scrollHeight - e.clientHeight : 0;
  })));
  if (extra > 20) {
    await page.setViewportSize({ width: size.width, height: Math.min(size.height + extra, 4200) });
    await page.waitForTimeout(700);
  }
  await page.screenshot({ path: `${OUT}/${name}-tall.png` });
  await page.setViewportSize(size);
  await page.waitForTimeout(200);
}

const jsClick = async loc => { await loc.waitFor({ state: 'attached', timeout: 12000 }); await loc.evaluate(e => e.click()); };
const scenes = {
  async customer() {
    const { page, ctx, sent } = await open('/custapp', { role: 'CUSTOMER' });
    const nav = page.getByRole('navigation', { name: 'Navigasi utama' });
    await nav.getByRole('button').nth(1).click({ timeout: 40000 });
    await shot(page, 'c-produk');
    await page.getByText(/Car Protection|Asuransi Mobil/).first().click();
    await page.getByRole('button', { name: /^Lanjut/ }).last().waitFor({ timeout: 25000 });
    await shot(page, 'c1-kosong', { tall: true });
    const set = async (keys, patch) => console.log('  patch', keys.join(), await page.evaluate(([k, p]) => window.__patch(k, p), [keys, patch]));
    const next = async () => { await jsClick(page.getByRole('button', { name: /^Lanjut/ }).last()); await page.waitForTimeout(700); };
    await set(['brand', 'model', 'price', 'plate'], {
      brand: 'Toyota', model: 'ALL NEW AVANZA 1.3 E CVT', year: 2023, plate: 'B 1234 SPT', vin: 'MHFAB8GS0M0123456', engine: '1NRF123456', color: 'Putih',
      region: '2', regionName: 'DKI Jakarta (Region 2)', province: 'DKI Jakarta', price: 212800000, basePrice: 212800000, condition: 'USED',
    });
    await shot(page, 'c1-terisi', { tall: true });
    await next();
    await set(['flood', 'earthquake', 'tpl'], { flood: true, tpl: 25000000 });
    await shot(page, 'c2-perlindungan', { tall: true });
    await next(); await page.waitForTimeout(1200);
    await shot(page, 'c3-asuransi-kosong', { tall: true });
    await page.getByText('OONA Insurance').first().click();
    await shot(page, 'c3-asuransi', { tall: true });
    await next();
    await set(['ktp', 'address', 'photo'], { name: 'Rina Prasetyawati', ktp: '3171000000000001', address: 'Jl. Contoh No. 1, Jakarta Selatan', email: 'rina@contoh.id', phone: '081200000000' });
    await shot(page, 'c4-data-diri', { tall: true });
    await next();
    await shot(page, 'c5-biaya', { tall: true });
    await next();
    await shot(page, 'c6-foto-kosong', { tall: true });
    const svg = t => `data:image/svg+xml;base64,${Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 240"><rect width="320" height="240" fill="#cfd8d3"/><rect y="170" width="320" height="70" fill="#9aa7a0"/><path d="M50 165v-30l45-12 32-36h84l34 38 30 10v30z" fill="#f4f6f5" stroke="#5b6b63" stroke-width="4"/><circle cx="105" cy="168" r="19" fill="#39443f"/><circle cx="220" cy="168" r="19" fill="#39443f"/><text x="160" y="222" font-family="sans-serif" font-size="18" text-anchor="middle" fill="#26302b">${t}</text></svg>`).toString('base64')}`;
    await set(['photos', 'verdict', 'detailedIssues'], {
      stnk: svg('STNK contoh'), photos: { front: svg('Foto contoh'), back: svg('Foto contoh'), right: svg('Foto contoh'), left: svg('Foto contoh') },
      score: 92, verdict: 'CLEAN', summary: 'Foto jelas dan sesuai data mobil.', underwritingReport: 'Foto jelas dan sesuai data mobil.',
    });
    await set(['ownerName', 'vin', 'status'], { ownerName: 'Rina Prasetyawati', plate: 'B 1234 SPT', vin: 'MHFAB8GS0M0123456', engine: '1NRF123456', color: 'Putih', year: '2023', status: 'OK' });
    await shot(page, 'c6-foto-dinilai', { tall: true });
    await next();
    await shot(page, 'c7-periksa', { tall: true });
    await next();
    await shot(page, 'c8-kirim', { tall: true });
    // Kirim ke backend tiruan saja (semua permintaan dijawab di skrip ini).
    const pick = page.getByText(/Transfer.*BCA|BCA/).first();
    if (await pick.isVisible().catch(() => false)) { await jsClick(pick); await shot(page, 'c8-kirim-dipilih', { tall: true }); }
    await jsClick(page.getByRole('button', { name: /^(Kirim pengajuan|Kirim dan lanjut|Bayar|Konfirmasi|Lanjut|Buat)/ }).last());
    await page.waitForTimeout(700);
    await shot(page, 'c9-animasi');
    await page.waitForTimeout(4000);
    await shot(page, 'c9-selesai', { tall: true });
    console.log('  aksi:', [...sent].join(' '));
    await ctx.close();
  },
  async customerNew() {
    const { page, ctx } = await open('/custapp', { role: 'CUSTOMER', profile: { verified: false } });
    await page.getByRole('navigation', { name: 'Navigasi utama' }).getByRole('button').nth(1).click({ timeout: 40000 });
    await page.getByText(/Car Protection|Asuransi Mobil/).first().click();
    await page.getByRole('button', { name: /^Lanjut/ }).last().waitFor({ timeout: 25000 });
    await page.evaluate(() => window.__patch(['brand', 'model', 'price', 'plate'], { brand: 'Toyota', model: 'ALL NEW AVANZA 1.3 E CVT', year: 2023, plate: 'B 1234 SPT', region: '2', price: 212800000, basePrice: 212800000 }));
    for (let i = 0; i < 2; i += 1) { await page.waitForTimeout(600); await jsClick(page.getByRole('button', { name: /^Lanjut/ }).last()); }
    await page.waitForTimeout(1500);
    await shot(page, 'cn-asuransi', { tall: true });
    await ctx.close();
  },
  async b2b() {
    for (const menu of ['new-unit', 'new-quote']) {
      const { page, ctx } = await open(`/b2bapps/${menu}`, { role: 'B2B_CLIENT' });
      await page.getByRole('button', { name: /^Lanjut/ }).last().waitFor({ state: 'attached', timeout: 40000 });
      await shot(page, `b2b-${menu}`);
      await ctx.close();
    }
  },
  async agentNew() {
    const { page, ctx } = await open('/agapps', { role: 'AGENT', profile: { verified: false, trust_tier: 1 } });
    await page.getByText(/Beberapa langkah lagi/).first().waitFor({ state: 'attached', timeout: 40000 });
    await shot(page, 'agen-baru', { tall: true });
    await ctx.close();
  },
  async agentBuy() {
    const { page, ctx } = await open('/agapps', { role: 'AGENT' });
    const nav = page.getByRole('navigation', { name: 'Navigasi utama' });
    await nav.getByText('Beranda', { exact: true }).waitFor({ timeout: 40000 });
    await shot(page, 'agen-beranda');
    await nav.getByText('Buat', { exact: true }).click();
    await page.getByRole('tab', { name: /Beli Polis/ }).first().click();
    await page.getByText('Kendaraan Roda 4', { exact: true }).first().click();
    await page.getByRole('button', { name: /^Pilih Asuransi/ }).last().waitFor({ state: 'attached', timeout: 25000 });
    await shot(page, 'agen-beli-mobil');
    await ctx.close();
  },
  async agentSheet() {
    const { page, ctx } = await open('/agapps#klaim', { role: 'AGENT' });
    await page.getByRole('navigation', { name: 'Navigasi utama' }).waitFor({ timeout: 40000 });
    await shot(page, 'agen-klaim');
    await jsClick(page.getByRole('button', { name: /Lapor|klaim baru|Ajukan/i }).first());
    await shot(page, 'agen-klaim-lembar');
    await ctx.close();
  },
  async agentWallet() {
    const { page, ctx } = await open('/agapps', { role: 'AGENT' });
    await page.getByRole('navigation', { name: 'Navigasi utama' }).getByText(/Dompet|Komisi/).first().click({ timeout: 40000 });
    await shot(page, 'agen-dompet', { tall: true });
    await jsClick(page.getByRole('button', { name: /Tarik/ }).first());
    await shot(page, 'agen-tarik', { tall: true });
    await ctx.close();
  },
  async insurer() {
    for (const [tag, device] of [['desktop', DESK], ['hp', PHONE]]) {
      const { page, ctx } = await open('/insurerapp', { device });
      await page.locator('nav button:visible').filter({ hasText: /^Polis/ }).first().click({ timeout: 40000 });
      await shot(page, `asuransi-${tag}-daftar`);
      await page.getByRole('button', { name: 'Review', exact: true }).first().click();
      await shot(page, `asuransi-${tag}-review`);
      const sheet = page.locator('.overflow-y-auto').last();
      await sheet.evaluate(e => { e.scrollTop = 9e6; }).catch(() => {});
      await shot(page, `asuransi-${tag}-review-bawah`);
      const approve = page.getByRole('button', { name: 'Setujui pengajuan' });
      if (await approve.isVisible().catch(() => false)) { await approve.click(); await shot(page, `asuransi-${tag}-konfirmasi`); }
      await ctx.close();
    }
  },
  async operator() {
    const { page, ctx } = await open('/operatorapp', { role: 'OPERATOR' });
    await page.getByRole('navigation', { name: 'Navigasi utama' }).getByText('Polis', { exact: true }).click({ timeout: 40000 });
    await page.getByRole('button', { name: 'Detail', exact: true }).first().click();
    await shot(page, 'operator-detail');
    await ctx.close();
  },
  async admin() {
    const { page, ctx, sent } = await open('/admin', { role: 'MASTER_ADMIN', device: DESK });
    await page.waitForTimeout(6000);
    await shot(page, 'admin-beranda');
    await page.getByText('Antrean Kerja', { exact: true }).first().click({ timeout: 15000 });
    await page.waitForTimeout(2500);
    await shot(page, 'admin-antrean');
    await page.getByText('SP-UJI-0001').first().click({ timeout: 10000 });
    await shot(page, 'admin-laci');
    console.log('  aksi:', [...sent].join(' '));
    await ctx.close();
  },
  async publicPages() {
    for (const [name, path] of [['kalkulator', '/kalkulator'], ['pembiayaan', '/financing'], ['depan', '/']]) {
      const { page, ctx } = await open(path, {});
      await page.waitForTimeout(3500);
      await shot(page, `publik-${name}`, { tall: true });
      await ctx.close();
    }
  },
};

// Pemanasan: kompilasi pertama Vite lama.
try { const { page, ctx } = await open('/custapp', { role: 'CUSTOMER' }); await page.waitForTimeout(15000); await ctx.close(); } catch (e) { console.log('warmup', e.message); }
for (const [name, run] of Object.entries(scenes)) {
  if (only.length && !only.includes(name)) continue;
  console.log(`== ${name}`);
  try { await run(); } catch (e) {
    console.log(`GAGAL ${name}: ${String(e.message).split('\n').slice(0, 6).join(' | ')}`);
    for (const ctx of browser.contexts()) {
      const p = ctx.pages()[0];
      if (p) { await p.screenshot({ path: `${OUT}/GAGAL-${name}.png` }).catch(() => {}); writeFileSync(`${OUT}/GAGAL-${name}.txt`, await p.evaluate(() => document.body.innerText).catch(() => '')); }
      await ctx.close();
    }
  }
}
await browser.close();
