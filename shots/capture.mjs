// Foto layar Portal B2B dan Portal Asuransi dengan data contoh. Semua
// permintaan ke luar localhost dijawab di sini atau diputus.
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
const { chromium } = createRequire(`${process.cwd()}/package.json`)('playwright');
const OUT = process.env.OUT; const BASE = 'http://127.0.0.1:3000';
mkdirSync(OUT, { recursive: true });
const now = Date.now(); const iso = d => new Date(now - d * 864e5).toISOString(); const day = d => iso(-d).slice(0, 10);
const B2B = { id: 'uji-B2B', supabaseId: 'uji-B2B', name: 'Dina Contoh', email: 'dina@contoh.id', phone: '081200000000', role: 'B2B_CLIENT', verified: true, allowed_apps: null, company_name: 'PT Contoh Armada', joined_at: '2026-03-02', created_at: '2026-03-02T02:00:00Z' };
const batch = (n, o) => ({ id: `b-${n}`, batch_number: `SP-B2B-UJI-0${n}`, client_id: 'uji-B2B', company_name: 'PT Contoh Armada', product_type: 'FLEET_TLO', source_file_name: 'armada-contoh.xlsx', source_file_path: null, source_file_size: null, source_file_mime: null, item_count: 24, total_premium_gross: 98400000, total_discount: 9840000, total_premium_net: 88560000, total_admin_fee: 1200000, total_amount: 89760000, status: 'SUBMITTED', insurer_id: null, insurer_name: null, master_policy_number: null, master_policy_document_url: null, notes: null, created_at: iso(2), updated_at: iso(1), issued_at: null, ...o });
const BATCHES = [
  batch(1, {}),
  batch(2, { status: 'AWAITING_PAYMENT', item_count: 6, total_amount: 21340000, insurer_id: 'i1', insurer_name: 'Asuransi Contoh', created_at: iso(6) }),
  batch(3, { status: 'PAID', item_count: 11, total_amount: 40120000, insurer_id: 'i1', insurer_name: 'Asuransi Contoh', created_at: iso(12) }),
  batch(4, { status: 'ISSUED', item_count: 18, total_amount: 66450000, insurer_id: 'i1', insurer_name: 'Asuransi Contoh', master_policy_number: 'POL-CONTOH-0018', issued_at: iso(40), created_at: iso(52) }),
];
const sub = (n, o) => ({ id: `s-${n}`, client_id: 'uji-B2B', product_type: 'GROUP_HEALTH', company_name: 'PT Contoh Armada', pic_name: 'Dina Contoh', pic_phone: '081200000000', pic_email: 'dina@contoh.id', submission_data: { employees: 180 }, status: 'SUBMITTED', reviewer_id: null, notes: null, created_at: iso(3), updated_at: iso(2), ...o });
const SUBS = [sub(1, { status: 'REVIEWING' }), sub(2, { product_type: 'PROPERTY', status: 'QUOTED', created_at: iso(9) }), sub(3, { product_type: 'FLEET_MV', created_at: iso(1) })];
const QUOTES = [{ id: 'q1', submission_id: 's-2', client_id: 'uji-B2B', insurer_name: 'Asuransi Contoh', premium_amount: 38500000, valid_until: day(9), terms: 'Risiko sendiri Rp 1.000.000 per kejadian', status: 'PENDING', created_at: iso(2) }];
const NOTIFS = [
  { id: 'n1', type: 'B2B_UPDATE', title: 'Insurer meminta informasi tambahan', message: 'Asuransi Contoh meminta foto STNK 2 unit.', read: false, created_at: iso(0.1), metadata: { submission_id: 's-1' } },
  { id: 'n2', type: 'B2B_QUOTE', title: 'Penawaran baru', message: 'Penawaran properti sudah masuk.', read: false, created_at: iso(2), metadata: { quote_id: 'q1' } },
];
const order = (n, o = {}) => ({ id: `o-${n}`, order_number: `SP-UJI-000${n}`, client_name: 'Klien Contoh', client_phone: '081200000000', client_email: null, client_ktp: null, product_name: 'Asuransi Mobil All Risk', product_code: 'MRKB4-COMP', coverage_type: 'COMPREHENSIVE', vehicle_type: 'CAR', sum_insured: 212800000, base_premium: 6320160, addon_premium: 0, admin_fee: 50000, stamp_duty: 10000, total_premium: 6380160, agent_code: 'SP-AGT-0021', order_source: 'MITRA', addons: {}, start_date: day(3), end_date: day(368), status: 'SUBMITTED', insurer_decision: null, policy_number: null, policy_document_url: null, vehicle_image_url: null, vehicle_details: { make: 'Toyota', model: 'Avanza 1.3 E CVT', year: 2023, plate: 'B 1234 SPT', color: 'Putih' }, payment_status: 'UNPAID', created_at: iso(1), reviewed_at: null, issued_at: null, zone: 2, ojk_rate: 0.0297, ...o });
const ORDERS = [
  order(1, { created_at: iso(0.2) }), order(2, { client_name: 'Budi Contoh', created_at: iso(2.2), vehicle_details: { make: 'Honda', model: 'Brio RS CVT', year: 2022, plate: 'B 2210 SPT' } }),
  order(3, { client_name: 'Sari Contoh', status: 'APPROVED', insurer_decision: 'APPROVED', insurer_decision_at: iso(1), created_at: iso(3) }),
  order(4, { client_name: 'Andi Contoh', status: 'UNDER_REVIEW', insurer_decision: 'REQUEST_INFO', insurer_decision_notes: 'Foto STNK kurang jelas', created_at: iso(4) }),
  order(5, { client_name: 'Joko Contoh', status: 'ISSUED', insurer_decision: 'APPROVED', payment_status: 'PAID', policy_number: 'POL-CONTOH-0005', issued_at: iso(8), created_at: iso(10) }),
  order(6, { client_name: 'Rama Contoh', status: 'CANCELLED', created_at: iso(15) }),
];
const KLAIM = [
  { id: 'k1', claim_number: 'KLM-UJI-001', client_name: 'Joko Contoh', claim_type: 'TABRAKAN', product_type: 'CAR', incident_date: day(-4), location: 'Jakarta Selatan', chronology: 'Mobil ditabrak dari belakang saat berhenti.', amount_estimated: 6500000, amount_approved: null, status: 'SUBMITTED', adjuster_notes: null, photo_count: 4, created_at: iso(1), updated_at: iso(1), policy: { order_number: 'SP-UJI-0005', policy_number: 'POL-CONTOH-0005', product_name: 'Asuransi Mobil All Risk', coverage_type: 'COMPREHENSIVE', sum_insured: 212800000, start_date: day(-20), end_date: day(345) }, agent_code: 'SP-AGT-0021', order_source: 'MITRA' },
];
const KPI = { total: 6, pending: 3, approved: 2, request_info: 1, declined: 0, issued: 1 };
const DATA = {
  b2b_bulk_list_batches: BATCHES, get_my_notifications: NOTIFS, b2b_my_payments: [], b2b_my_activity_log: [], b2b_fleet_renewals: [], list_active_b2b_plans: [], list_active_insurers: [],
  get_insurer_dashboard: { insurer: { id: 'i1', name: 'Asuransi Contoh', code: 'CTH' }, orders: ORDERS, kpi: KPI, b2b: { pendingBatches: 1, pendingSubmissions: 1 } },
  insurer_list_order_documents: { documents: [], policySignedUrl: null }, insurer_list_payments: { payments: [] },
  insurer_list_bulk_batches: { batches: BATCHES.filter(b => ['PAID', 'ISSUED'].includes(b.status)) }, insurer_list_claims: { claims: KLAIM },
  insurer_list_b2b_submissions: { submissions: [{ id: 'a1', submission_id: 's-1', insurer_id: 'i1', status: 'ASSIGNED', decision_notes: null, created_at: iso(2), updated_at: iso(2), quoted_at: null, submission: { ...SUBS[0], documents: [] } }] },
};
const TABLES = { sp_b2b_submissions: SUBS, sp_b2b_quotes: QUOTES, sp_notifications: NOTIFS };
const browser = await chromium.launch();
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const DESK = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1.5 };
async function open(path, { b2b = false, device = DESK, storage = {} } = {}) {
  const ctx = await browser.newContext({ ...device, locale: 'id-ID', timezoneId: 'Asia/Jakarta', serviceWorkers: 'block' });
  const page = await ctx.newPage(); const user = b2b ? B2B : null; const sent = new Set();
  const json = (status, body) => ({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, body: JSON.stringify(body) });
  await page.route(u => !/^(127\.0\.0\.1|localhost)$/.test(u.hostname), r => (/^fonts\.(googleapis|gstatic)\.com$/.test(new URL(r.request().url()).hostname) ? r.continue() : r.abort()));
  await page.routeWebSocket(/supabase/, () => {});
  const su = user && { id: user.id, aud: 'authenticated', role: 'authenticated', email: user.email, app_metadata: {}, user_metadata: {}, created_at: iso(90) };
  await page.route('**/auth/v1/**', r => r.fulfill(json(200, /\/user(\?|$)/.test(r.request().url()) && user ? su : { user: null, session: null })));
  await page.route('**/functions/v1/**', r => {
    let body = {}; try { body = JSON.parse(r.request().postData() ?? '{}'); } catch { /* bukan JSON */ }
    const a = body.action ?? ''; sent.add(a);
    if (a === 'get_my_profile' || a === 'get_user_profile') return r.fulfill(json(200, { data: { ...user, pin_configured: true, tc_accepted: true } }));
    return r.fulfill(json(200, { data: DATA[a] ?? null }));
  });
  await page.route('**/rest/v1/**', r => {
    const table = new URL(r.request().url()).pathname.split('/').pop(); const single = (r.request().headers().accept ?? '').includes('vnd.pgrst.object');
    if (table === 'sp_users') return r.fulfill(json(200, single ? { ...user, tc_accepted: true, pin_configured: true } : [{ ...user, tc_accepted: true }]));
    const rows = TABLES[table] ?? []; const res = json(200, single ? rows[0] ?? null : rows);
    res.headers['access-control-expose-headers'] = 'content-range'; res.headers['content-range'] = rows.length ? `0-${rows.length - 1}/${rows.length}` : '*/0';
    return r.fulfill(res);
  });
  await page.addInitScript(([u, sess, extra]) => {
    const set = (k, v) => localStorage.setItem(k, v);
    set('sp_dark_mode', 'false'); set('sp_pwa_installed', '1'); set('sp_cookie_consent', 'denied');
    for (const r of ['AGENT', 'CUSTOMER', 'OPERATOR', 'INSURER', 'ADMIN', 'B2B', 'B2B_CLIENT']) set(`SP_ONBOARDED_${r}`, '1');
    sessionStorage.setItem('sp_splash_done_v2', '1');
    for (const [k, v] of Object.entries(extra)) set(k, v);
    if (!u) { sessionStorage.setItem('SUREPATH_INSURER_TOKEN', 'uji-token'); return; }
    set('SUREPATH_SESSION', JSON.stringify(u)); set('sp_tc_accepted_ids', JSON.stringify([u.id])); set(`sp_pin_unlocked:${u.id}`, '1'); set(`sp_pin_last_activity:${u.id}`, String(Date.now()));
    const s = JSON.stringify({ access_token: 'uji', token_type: 'bearer', expires_in: 86400, expires_at: Math.floor(Date.now() / 1000) + 86400, refresh_token: 'uji', user: sess });
    for (const ref of ['placeholder', 'uyjgeteelnswphyzkjwi']) set(`sb-${ref}-auth-token`, s);
  }, [user, su, storage]);
  page.on('pageerror', e => console.log('  pageerror:', String(e).slice(0, 200)));
  await page.goto(BASE + path, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(5000);
  return { page, ctx, sent };
}
async function shot(page, name, full = false) {
  await page.waitForTimeout(900);
  await page.screenshot({ path: `${OUT}/${name}.jpg`, type: 'jpeg', quality: 82, fullPage: full });
  writeFileSync(`${OUT}/${name}.txt`, await page.evaluate(() => document.body.innerText).catch(() => ''));
  console.log('shot', name);
}
const run = async (name, fn) => { try { await fn(); } catch (e) { console.log('GAGAL', name, String(e.message).slice(0, 300)); } };
const tap = async (page, name) => { const l = page.getByRole('button', { name }).filter({ visible: true }).first(); await l.click({ timeout: 6000 }); await page.waitForTimeout(1200); };
for (const [d, dev] of [['desktop', DESK], ['hp', PHONE]]) {
  await run(`asuransi-${d}`, async () => {
    const { page, ctx, sent } = await open('/insurerapp', { device: dev });
    await shot(page, `asuransi-${d}-beranda`, true);
    await tap(page, /Polis/); await shot(page, `asuransi-${d}-polis`);
    await run('detail', async () => { await page.getByText('SP-UJI-0001').first().click({ timeout: 5000 }); await page.waitForTimeout(1000); await shot(page, `asuransi-${d}-detail`); await page.keyboard.press('Escape'); await page.reload(); await page.waitForTimeout(4000); });
    await run('klaim', async () => { await tap(page, /Klaim/); await shot(page, `asuransi-${d}-klaim`); });
    console.log('  aksi', [...sent].join(','));
    await ctx.close();
  });
  if (process.env.SEMUA) await run(`b2b-${d}`, async () => {
    for (const p of ['dashboard', 'batches', 'submissions', 'quotes']) {
      const { page, ctx, sent } = await open(p === 'dashboard' ? '/b2bapps' : `/b2bapps/${p}`, { b2b: true, device: dev });
      await shot(page, `b2b-${d}-${p}`, p === 'dashboard'); console.log('  url', page.url(), [...sent].join(','));
      await ctx.close();
    }
  });
}
await browser.close();
