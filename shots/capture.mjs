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
  role, verified: true, allowed_apps: null, agent_code: role === 'AGENT' ? 'SP-AGT-0021' : undefined, nodeId: role === 'AGENT' ? 'SP-AGT-0021' : undefined, joined_at: '2026-03-02', created_at: '2026-03-02T02:00:00Z',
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
  status: 'SUBMITTED', payment_status: 'UNPAID', insurer_id: 'ins-1', insurer_decision: null, zone: 2, ojk_rate: 0.0297,
  start_date: iso(-3).slice(0, 10), end_date: iso(-368).slice(0, 10), created_at: iso(1), updated_at: iso(1), ...o,
});
const order = mkOrder(1);
const DATA = {
  get_my_agreement: { id: 'a', agent_id: 'uji-AGENT', doc_version: 'V2.0-2026', accepted_at: iso(30) },
  get_my_wallet: { balance: 2500000, pending: 350000 }, get_my_coins: { balance: 0 },
  get_my_orders: null, get_my_commissions: [], get_my_clients: [], get_my_notifications: [], get_my_claims: [],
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


const mkComm = (n, client, prem, amt, status, days, type = 'CAR') => ({ id: `k-${n}`, agent_id: 'uji-AGENT', order_number: `SP-UJI-000${n}`, client_name: client, product_type: type, premium_amount: prem, commission_rate: 0.25, commission_amount: amt, status, created_at: iso(days), paid_at: status === 'PAID' ? iso(days - 1) : null });
const day = d => iso(-d).slice(0, 10);
const ORDERS = [
  mkOrder(1, { client_name: 'Budi Santoso', status: 'SUBMITTED', created_at: iso(0.2) }),
  mkOrder(2, { client_name: 'Siti Rahmawati', status: 'APPROVED', created_at: iso(2), vehicle_details: { make: 'Honda', model: 'Brio RS CVT', year: 2022, plate: 'B 2210 SPT', color: 'Merah' }, sum_insured: 198000000, base_premium: 5880600, total_premium: 5966600 }),
  mkOrder(3, { client_name: 'Andi Pratama', status: 'ISSUED', payment_status: 'PAID', policy_number: 'POL-CONTOH-0003', created_at: iso(353), issued_at: iso(352), start_date: day(-353), end_date: day(12), client_email: 'andi@contoh.id', client_ktp: '3171015003900000', vehicle_details: { make: 'Toyota', model: 'Rush S GR AT', year: 2021, plate: 'B 1777 SPT', color: 'Hitam' }, sum_insured: 236000000, base_premium: 7009200, total_premium: 7095200, net_premium: 7009200, commission_rate: 0.25, commission_amount: 1752300 }),
  mkOrder(4, { client_name: 'Dewi Lestari', status: 'ISSUED', payment_status: 'UNPAID', policy_number: 'POL-CONTOH-0004', created_at: iso(9), issued_at: iso(8), start_date: day(-8), end_date: day(357) }),
];
const TABLES = {
  sp_agent_wallets: [{ id: 'w', agent_id: 'uji-AGENT', balance: 2752300, total_earned: 6250000, total_withdrawn: 3497700, updated_at: iso(1) }],
  sp_wallet_transactions: [
    { id: 't1', agent_id: 'uji-AGENT', type: 'COMMISSION_CREDIT', amount: 1752300, balance_after: 2752300, reference_id: null, reference_type: null, description: 'Komisi Andi Pratama', created_at: iso(3) },
    { id: 't2', agent_id: 'uji-AGENT', type: 'WITHDRAWAL_DEBIT', amount: -1500000, balance_after: 1000000, reference_id: null, reference_type: null, description: 'Tarik dana ke BCA', created_at: iso(12) },
  ],
  sp_commissions: [mkComm(3, 'Andi Pratama', 7009200, 1752300, 'PAID', 3), mkComm(4, 'Dewi Lestari', 6320160, 1580040, 'PENDING', 8), mkComm(2, 'Siti Rahmawati', 5880600, 1470150, 'PENDING', 2)],
  sp_clients: ['Budi Santoso', 'Siti Rahmawati', 'Andi Pratama', 'Dewi Lestari'].map((name, i) => ({ id: `n-${i}`, agent_id: 'uji-AGENT', name, phone: `08120000000${i}`, status: i ? 'ACTIVE' : 'PROSPECT', created_at: iso(i * 4 + 1) })),
  sp_policies: ORDERS.filter(o => o.status === 'ISSUED').map(o => ({ id: `p-${o.id}`, agent_id: 'uji-AGENT', policy_number: o.policy_number, client_name: o.client_name, product_type: 'CAR', status: 'ACTIVE', start_date: o.start_date, end_date: o.end_date, vehicle_details: o.vehicle_details, premium: o.total_premium, sum_insured: o.sum_insured, order_id: o.id, created_at: o.created_at })),
  sp_notifications: [
    { id: 'nt1', agent_id: 'uji-AGENT', type: 'ORDER_UPDATE', title: 'Order disetujui', message: 'Order Siti Rahmawati disetujui asuransi.', read: false, created_at: iso(0.1) },
    { id: 'nt2', agent_id: 'uji-AGENT', type: 'COMMISSION', title: 'Komisi masuk', message: 'Komisi Rp 1.752.300 masuk dompet.', read: false, created_at: iso(3) },
  ],
};

for (const o of ORDERS) { o.insurer_id = 'ins-oona'; o.insurer_name = 'OONA Insurance'; }
DATA.get_my_orders = ORDERS; DATA.get_my_clients = TABLES.sp_clients;
const browser = await chromium.launch();
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const DESK = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1.5 };

async function open(path, { role, device = PHONE, profile = {}, dark = false, fail = [], failRest = false, seed = {}, unlocked = true, actions = {}, splash = false, firstRun = false, tables = {}, slow = 0, hour = null, tc = true, poni = false } = {}) {
  const ctx = await browser.newContext({ ...device, locale: 'id-ID', timezoneId: 'Asia/Jakarta', serviceWorkers: 'block' });
  const page = await ctx.newPage();
  if (poni) await (await ctx.newCDPSession(page)).send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 59, topMax: 59, bottom: 34, bottomMax: 34, left: 0, right: 0 } }).catch(e => console.log('  poni gagal', e.message));
  const sent = new Set();
  const user = role ? { ...person(role), ...profile } : null;
  const json = (status, body) => ({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(body) });
  // Hanya huruf publik Google yang boleh diambil dari luar; sisanya diputus.
  await page.route(u => !/^(127\.0\.0\.1|localhost)$/.test(u.hostname), r => (/^fonts\.(googleapis|gstatic)\.com$/.test(new URL(r.request().url()).hostname) || (r.request().method() === 'GET' && /\/storage\/v1\/object\/public\/insurer-logos\//.test(r.request().url())) ? r.continue() : r.abort()));
  await page.routeWebSocket(/supabase/, () => {});
  await page.route('**/auth/v1/**', r => r.fulfill(json(200, /\/user(\?|$)/.test(r.request().url()) && user ? { id: user.id, aud: 'authenticated', role: 'authenticated', email: user.email, app_metadata: {}, user_metadata: {}, created_at: iso(90) } : { user: null, session: null })));
  await page.route('**/functions/v1/**', r => {
    let body = {};
    try { body = JSON.parse(r.request().postData() ?? '{}'); } catch { /* bukan JSON */ }
    const action = body.action ?? '';
    sent.add(`${new URL(r.request().url()).pathname.split('/').pop()}:${action}`);
    if (fail.includes(action)) return r.fulfill(json(500, { error: 'Gateway error 500' }));
    if (action in actions) return r.fulfill(json(200, actions[action]));
    if (action === 'get_order_timeline') {
      const o = ORDERS.find(x => x.id === body.params?.order_id) ?? ORDERS[0];
      const ok = o.status !== 'SUBMITTED';
      return r.fulfill(json(200, { data: { order_id: o.id, order_number: o.order_number, status: o.status, created_at: o.created_at, reviewed_at: ok ? o.created_at : null, insurer_decision: ok ? 'APPROVED' : null, insurer_decision_at: ok ? o.created_at : null, payment_status: o.payment_status, paid_at: null, issued_at: o.issued_at ?? null, policy_number: o.policy_number ?? null, cancel_reason: null, events: [] } }));
    }
    if (action === 'get_my_profile' || action === 'get_user_profile') return r.fulfill(json(200, { data: { ...user, pin_configured: true, trust_tier: 3, ...profile } }));
    return r.fulfill(json(200, { data: DATA[action] ?? null }));
  });
  await page.route('**/rest/v1/**', async r => {
    const url = new URL(r.request().url());
    const table = url.pathname.split('/').pop();
    const single = (r.request().headers()['accept'] ?? '').includes('vnd.pgrst.object');
    if (table === 'sp_users') return r.fulfill(json(200, single ? { ...user, tc_accepted: tc, pin_configured: true } : [{ ...user, tc_accepted: tc }]));
    if (failRest) return r.fulfill(json(500, { message: 'uji' }));
    if (table === 'sp_vehicle_overrides') return r.fulfill(json(200, []));
    if (slow) await new Promise(ok => { setTimeout(ok, slow); });
    const rows = role === 'AGENT' ? tables[table] ?? TABLES[table] ?? [] : [];
    const res = json(200, single ? rows[0] ?? null : rows);
    res.headers['access-control-expose-headers'] = 'content-range';
    res.headers['content-range'] = rows.length ? `0-${rows.length - 1}/${rows.length}` : '*/0';
    return r.fulfill(res);
  });
  // Jam digeser, bukan dibekukan, supaya gerak dan pewaktu tetap berjalan.
  if (hour !== null) {
    const d = new Date(now + 7 * 36e5); d.setUTCHours(hour, 10, 0, 0);
    await page.addInitScript(shift => {
      const Asli = Date;
      const Geser = class extends Asli { constructor(...a) { if (a.length) super(...a); else super(Asli.now() + shift); } static now() { return Asli.now() + shift; } };
      window.Date = Geser;
    }, d.getTime() - 7 * 36e5 - now);
  }
  await page.addInitScript(([u, isDark, extra, pinOpen, asGuest, withSplash, fresh]) => {
    const set = (k, v) => localStorage.setItem(k, v);
    set('sp_dark_mode', String(isDark)); set('sp_pwa_installed', '1'); set('sp_cookie_consent', 'denied');
    for (const r of ['AGENT', 'CUSTOMER', 'OPERATOR', 'INSURER', 'ADMIN']) if (!fresh) set(`SP_ONBOARDED_${r}`, '1');
    if (!withSplash) sessionStorage.setItem('sp_splash_done_v2', '1');
    if (!u) { if (!asGuest) sessionStorage.setItem('SUREPATH_INSURER_TOKEN', 'uji-token'); for (const [k, v] of Object.entries(extra)) { if (v === null) localStorage.removeItem(k); else set(k, v); } return; }
    const id = u.id;
    set('SUREPATH_SESSION', JSON.stringify(u)); set('sp_tc_accepted_ids', JSON.stringify([id]));
    if (pinOpen) { set(`sp_pin_unlocked:${id}`, '1'); set(`sp_pin_last_activity:${id}`, String(Date.now())); }
    for (const [k, v] of Object.entries(extra)) { if (v === null) localStorage.removeItem(k); else set(k, v); }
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
  }, [user, dark, seed, unlocked, !role && path === '/agapps', splash, firstRun]);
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
  writeFileSync(`${OUT}/${name}.kontras.txt`, await page.evaluate(() => {
    const P = c => { const m = c.match(/rgba?\(([^)]+)\)/); if (!m) return null; const v = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); return [v[0], v[1], v[2], v[3] ?? 1]; };
    const over = (f, b) => [0, 1, 2].map(i => f[i] * f[3] + b[i] * (1 - f[3])).concat(1);
    const L = c => { const v = c.slice(0, 3).map(x => { x /= 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
    const bgOf = el => { const st = []; for (let e = el; e; e = e.parentElement) { const s = getComputedStyle(e); let c = P(s.backgroundColor); const g = s.backgroundImage.includes('gradient') ? (s.backgroundImage.match(/rgba?\([^)]+\)/g) || []).map(P).filter(Boolean) : []; if (g.length) { const m = [0, 1, 2, 3].map(i => g.reduce((t, x) => t + x[i], 0) / g.length); st.push(m); if (m[3] > 0.95) break; } if (s.backgroundImage.includes('url(')) return null; if (c && c[3] > 0) { st.push(c); if (c[3] > 0.99) break; } } let b = [255, 255, 255, 1]; for (const x of st.reverse()) b = over(x, b); return b; };
    const out = [];
    for (const el of document.querySelectorAll('body *')) {
      const t = [...el.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent.trim()).join(' ').trim(); if (!t) continue;
      const r = el.getBoundingClientRect(); if (r.width < 4 || r.height < 4 || r.bottom < 0 || r.top > innerHeight) continue;
      let o = 1; for (let e = el; e; e = e.parentElement) o *= +getComputedStyle(e).opacity; if (o < 0.5) continue;
      if (el.closest('[aria-hidden="true"],[disabled],svg')) continue;
      const s = getComputedStyle(el); const c = P(s.color), b = bgOf(el); if (!c || !b) continue; c[3] *= o;
      const f = over(c, b); const a1 = L(f), a2 = L(b); const k = (Math.max(a1, a2) + 0.05) / (Math.min(a1, a2) + 0.05);
      const big = parseFloat(s.fontSize) >= 24 || (parseFloat(s.fontSize) >= 18.6 && +s.fontWeight >= 700);
      if (k < (big ? 3 : 4.5)) out.push(`${k.toFixed(2)} | ${t.slice(0, 50)} | ${s.fontSize} | ${f.slice(0, 3).map(Math.round)} di ${b.slice(0, 3).map(Math.round)} | ${String(el.className).slice(0, 90)}`);
    }
    return [...new Set(out)].join('\n');
  }).catch(e => 'gagal ' + e.message));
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

// Tahap 3: isi Dompet dan klaim.
const UANG = {
  ...TABLES,
  sp_wallet_transactions: [
    { id: 't1', agent_id: 'uji-AGENT', type: 'COMMISSION_CREDIT', amount: 1752300, balance_after: 2752300, description: 'Komisi order SP-UJI-0003 telah dikreditkan', created_at: iso(0.05) },
    { id: 't0', agent_id: 'uji-AGENT', type: 'COIN_CREDIT', amount: 120000, balance_after: 1000000, description: 'Penukaran 120 koin', created_at: iso(1.1) },
    { id: 't2', agent_id: 'uji-AGENT', type: 'WITHDRAWAL_DEBIT', amount: -500000, balance_after: 880000, reference_id: 'w1', description: 'Withdrawal', created_at: iso(1.2) },
    { id: 't3', agent_id: 'uji-AGENT', type: 'WITHDRAWAL_REVERSAL', amount: 750000, balance_after: 1380000, reference_id: 'w3', description: 'Withdrawal dikembalikan', created_at: iso(9) },
    { id: 't4', agent_id: 'uji-AGENT', type: 'WITHDRAWAL_DEBIT', amount: -750000, balance_after: 630000, reference_id: 'w3', description: 'Withdrawal', created_at: iso(10) },
    { id: 't5', agent_id: 'uji-AGENT', type: 'COMMISSION_CREDIT', amount: 1380000, balance_after: 1380000, description: 'Komisi order SP-UJI-0001 telah dikreditkan', created_at: iso(12) },
  ],
  sp_withdrawals: [
    { id: 'w1', agent_id: 'uji-AGENT', amount: 500000, xendit_fee: 5000, net_amount: 495000, bank_code: 'BCA', account_number: '1234567890', account_holder_name: 'Rina Prasetyawati', status: 'PENDING_L1', created_at: iso(1.2) },
    { id: 'w3', agent_id: 'uji-AGENT', amount: 750000, xendit_fee: 5000, net_amount: 745000, bank_code: 'MANDIRI', account_number: '9876501234', account_holder_name: 'Rina Prasetyawati', status: 'REJECTED', rejection_reason: 'Nama pemilik rekening tidak sama dengan nama akun', created_at: iso(10) },
    { id: 'w2', agent_id: 'uji-AGENT', amount: 1500000, xendit_fee: 5000, net_amount: 1495000, bank_code: 'BCA', account_number: '1234567890', account_holder_name: 'Rina Prasetyawati', status: 'DISBURSED', created_at: iso(32) },
  ],
  sp_coin_ledger: [{ id: 'k1', agent_id: 'uji-AGENT', type: 'EARNED', coins: 420, description: 'Polis Andi Pratama', created_at: iso(3) }, { id: 'k2', agent_id: 'uji-AGENT', type: 'REDEEMED', coins: 120, description: 'Ditukar ke saldo', created_at: iso(1.1) }],
};
const mkKlaim = (id, client_name, status, o = {}) => ({ id, agent_id: 'uji-AGENT', client_name, claim_number: `KLM-UJI-${id.slice(1).padStart(3, '0')}`, policy_number: `POL-CONTOH-000${id.slice(1)}`, product_type: 'CAR', claim_type: 'TABRAKAN', status, amount_estimated: 6500000, incident_date: day(-6), location: 'Jl. Contoh, Jakarta Selatan', chronology: 'Mobil ditabrak dari belakang saat berhenti di lampu merah. Bumper dan pintu bagasi penyok.', created_at: iso(5), updated_at: iso(1), ...o });
const KLAIM = [
  mkKlaim('k3', 'Andi Pratama', 'UNDER_REVIEW', { adjuster_notes: 'Mohon kirim foto pelat nomor yang jelas dan salinan SIM pengemudi saat kejadian.' }),
  mkKlaim('k4', 'Dewi Lestari', 'APPROVED', { claim_type: 'BENCANA', amount_estimated: 12400000, amount_approved: 11800000, updated_at: iso(2) }),
  mkKlaim('k1', 'Budi Santoso', 'SUBMITTED', { created_at: iso(0.3), updated_at: iso(0.3) }),
  mkKlaim('k5', 'Siti Rahmawati', 'PAID', { created_at: iso(48), updated_at: iso(30), amount_approved: 4200000 }),
  mkKlaim('k6', 'Joko Widianto', 'REJECTED', { created_at: iso(70), updated_at: iso(61), adjuster_notes: 'Kejadian di luar masa pertanggungan.' }),
];
const PENDAMPING = { get_my_handler: { data: { name: 'Dimas Putra', phone: '081200000009' } } };

const jsClick = async loc => { await loc.waitFor({ state: 'attached', timeout: 12000 }); await loc.evaluate(e => e.click()); };
const dockOf = page => page.getByRole('navigation', { name: 'Navigasi utama' });
async function agent(open, hash = '', opts = {}) {
  const o = await open(`/agapps${hash}`, { role: 'AGENT', ...opts });
  await dockOf(o.page).waitFor({ state: 'attached', timeout: 45000 });
  await o.page.waitForTimeout(1200);
  return o;
}
const buttons = async page => console.log('  tombol:', (await page.getByRole('button').allInnerTexts()).map(t => t.replace(/\s+/g, ' ').trim()).filter(Boolean).join(' | ').slice(0, 900));
const patch = (page, keys, value) => page.evaluate(([k, p]) => window.__patch(k, p), [keys, value]).then(n => console.log('  patch', keys.join(), n));
async function pickOption(page, trigger, option, exact = false) {
  await page.getByRole('button', { name: trigger, exact: true }).first().click();
  await page.getByPlaceholder('Cari...').fill(option);
  const list = page.locator('div.max-h-56');
  await (exact ? list.getByRole('button', { name: option, exact: true }).first() : list.getByRole('button').first()).click();
}
const KECIL = { viewport: { width: 320, height: 568 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const ANDROID = { viewport: { width: 360, height: 740 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true };
const LEBAR = { viewport: { width: 430, height: 932 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const NOL = { sp_agent_wallets: [{ id: 'w', agent_id: 'uji-AGENT', balance: 0, total_earned: 0, total_withdrawn: 0, updated_at: iso(1) }], sp_wallet_transactions: [], sp_commissions: [], sp_clients: [], sp_policies: [] };
const BESAR = { sp_agent_wallets: [{ id: 'w', agent_id: 'uji-AGENT', balance: 12345678900, total_earned: 98765432100, total_withdrawn: 86419753200, updated_at: iso(1) }], sp_commissions: [mkComm(3, 'Raden Ayu Kusumaningrum Wiryodiningrat', 70092000, 1752300000, 'PAID', 3), mkComm(4, 'PT Sumber Makmur Sejahtera Abadi Nusantara', 632016000, 1580040000, 'PENDING', 8)] };
const TIER = [
  { code: 'STARTER', name: 'Starter', rank: 1, is_default: true, emoji: '', color: '#187038', is_active: true },
  { code: 'SILVER', name: 'Silver', rank: 2, is_default: false, emoji: '', color: '#6B7280', is_active: true },
  { code: 'GOLD', name: 'Gold', rank: 3, is_default: false, emoji: '', color: '#9A6A12', is_active: true },
];
const tingkat = (code, name, rank, min, prem, coin, l1, l2) => ({ id: code, code, name, rank, color: '#8b5cf6', emoji: null, min_policies_count: min, min_premium_amount: prem, coin_bonus_rate: coin, l1_override_rate: l1, l2_override_rate: l2, benefits: {}, requires_approval: false, approval_roles: [], is_default: rank === 0, is_active: true });
const TANGGA = [tingkat('STANDARD', 'Standard', 0, null, null, 0, 0.02, 0), tingkat('STAR', 'Mitra Bintang', 1, 10, 150_000_000, 0.10, 0.03, 0.01), tingkat('ELITE', 'Mitra Elite', 2, 25, 400_000_000, 0.15, 0.04, 0.02)];
const NAMA = ['Dewi Lestari', 'Bagus Pratama', 'Siti Rahmawati', 'Andi Wijaya', 'Rina Prasetyawati', 'Hendra Gunawan', 'Maya Sari', 'Yusuf Hidayat', 'Lina Marlina', 'Tono Sugiarto'];
const PAPAN = n => NAMA.slice(0, n).map((agent_name, i) => ({ agent_id: i === 4 ? 'uji-AGENT' : `mitra-${i}`, agent_name, agent_code: `SP-AGT-00${30 + i}`, tier: ['ELITE', 'ELITE', 'STAR', 'STAR', 'STANDARD', 'STANDARD', 'STAR', 'STANDARD', 'STANDARD', 'STANDARD'][i], total_commission: [8_240_000, 6_915_000, 4_380_500, 2_172_300, 1_752_300, 1_410_000, 980_000, 655_000, 420_000, 185_000][i] }));
const AKSI4 = () => ({ get_tier_definitions: { data: TANGGA }, get_leaderboard: { data: PAPAN(10) }, get_my_tier_progress: { data: { currentTier: TANGGA[0], nextTier: TANGGA[1], policiesCount: 7, totalPremium: 62_400_000 } } });
const PANJANG = { name: 'Raden Ayu Kusumaningrum Wiryodiningrat Prasetyawati', tier: 'GOLD', agent_tier: 'GOLD' };
const ke = async (page, tab, wait = 1500) => { await dockOf(page).getByText(tab, { exact: true }).click(); await page.waitForTimeout(wait); };
const bukaJual = async page => {
  if (!(await page.getByRole('tab', { name: /Beli Polis/ }).count())) await dockOf(page).getByText(/^(Jual|Buat)$/).click();
  await page.getByRole('tab', { name: /Beli Polis/ }).first().click();
  await page.waitForTimeout(500);
  await page.getByText('Kendaraan Roda 4', { exact: true }).first().click();
  await page.getByRole('button', { name: /isi data kendaraan sendiri/ }).waitFor({ timeout: 25000 });
};
async function jual(open, tag, opts, { semua = false, gagal = false, sembunyi = false, sampaiAsuransi = false, diNasabah = null } = {}) {
  const { page, sent } = await agent(open, '', { hour: 9, ...opts });
  const S = (n, o) => shot(page, `t2-${tag}-${n}`, o);
  const atas = () => page.evaluate(() => { document.activeElement?.blur(); window.scrollTo(0, 0); for (const e of document.querySelectorAll('main, .overflow-y-auto')) e.scrollTo(0, 0); });
  if (semua) { await dockOf(page).getByText(/^(Jual|Buat)$/).click(); await S('0-buat'); await page.getByRole('tab', { name: /Beli Polis/ }).first().click(); await S('0-produk'); }
  await bukaJual(page);
  await S('1-pindai');
  await page.getByRole('button', { name: /isi data kendaraan sendiri/ }).click();
  await page.getByRole('button', { name: /^Pilih Asuransi/ }).last().waitFor({ state: 'attached', timeout: 25000 });
  await S('2-form-kosong');
  await pickOption(page, 'Pilih merek...', 'Toyota', true);
  await pickOption(page, 'Cari model...', 'ALL NEW AVANZA 1.3 E CVT');
  const thn = page.locator('select').filter({ hasText: 'Pilih tahun...' }).first();
  if (await thn.count()) await thn.selectOption('2023');
  await page.locator('select').filter({ hasText: 'Pilih provinsi...' }).selectOption('DKI Jakarta');
  const up = page.getByPlaceholder('0').first();
  if (!(await up.inputValue().catch(() => 'x'))) await up.fill('212800000');
  await atas(); await S('2-form-terisi', { tall: true });
  await jsClick(page.getByRole('button', { name: /Pilih Asuransi/ }).last());
  await page.getByText('OONA Insurance').first().waitFor({ timeout: 15000 });
  await S('3-asuransi');
  await page.getByText('OONA Insurance').first().click();
  await page.waitForTimeout(600); await atas();
  if (sembunyi) { await jsClick(page.getByRole('button', { name: 'Sembunyikan estimasi komisi' }).last()); await page.waitForTimeout(400); }
  await S('3-asuransi-pilih', { tall: true });
  if (sampaiAsuransi) return;
  await jsClick(page.getByRole('button', { name: /Lanjut ke Foto/ }).last());
  await page.waitForTimeout(500);
  await S('4-foto-kosong');
  const chassis = page.getByPlaceholder('MHF...');
  if (await chassis.isVisible().catch(() => false)) {
    await pickOption(page, 'Kode', 'B', true);
    await page.getByPlaceholder('1234', { exact: true }).fill('1234'); await page.getByPlaceholder('XYZ').fill('SPT');
    await chassis.fill('MHFAB8GS0M0123456'); await page.getByPlaceholder('Hitam, Putih, dll').fill('Putih');
    await page.locator('input[data-field="engine"], input[placeholder="..."]').first().fill('1NRF123456');
  }
  const file = new URL('./mobil.jpg', import.meta.url).pathname;
  for (let i = 0; i < 5; i += 1) { await page.locator('input[type="file"][accept="image/*"]').first().setInputFiles(file); await page.waitForTimeout(450); }
  await page.waitForTimeout(1800); await atas();
  await S('4-foto', { tall: true });
  await page.getByRole('button', { name: /Isi Data Nasabah|Review Manual/ }).last().click({ timeout: 15000 });
  await page.waitForTimeout(700);
  await patch(page, ['name', 'phone', 'ktp'], { name: 'Budi Santoso', phone: '081300000001', ktp: '3171011003900000' });
  await patch(page, ['email', 'birthDate', 'occupation', 'postalCode'], { email: 'budi@contoh.id', birthDate: '1990-03-10', occupation: 'Karyawan Swasta', address: 'Jl. Contoh No. 1', city: 'Jakarta Selatan', postalCode: '12000' });
  await patch(page, ['private_use', 'info_true'], { private_use: true, not_ride_hailing_or_rental: true, no_existing_damage: true, no_running_claims: true, info_true: true });
  await S('5-nasabah', { tall: true });
  if (diNasabah) { await diNasabah(page); return; }
  if (semua) await buttons(page);
  await jsClick(page.getByRole('button', { name: /^Ajukan SPPA|^Kirim Order|^Buat Order/ }).last());
  await page.waitForTimeout(3500);
  await S(gagal ? '6-gagal' : '6-terkirim', { tall: true });
  if (gagal) { await jsClick(page.getByRole('button', { name: 'Periksa dan kirim lagi' })); await S('7-periksa-lagi', { tall: true }); }
  console.log('  aksi:', [...sent].join(' '));
}
const scenes = {
  // v2.98.0: Beranda yang melaju, kartu jual pertama, Promosi berfoto, ujung halaman, nav bar.
  async v298Beranda(open) {
    const KOSONG = { sp_website_config: [] };
    const layar = [['390', { hour: 9 }], ['320', { device: KECIL, hour: 13 }], ['430', { device: LEBAR, hour: 16 }], ['malam', { hour: 21 }], ['gelap', { dark: true, hour: 21 }], ['tablet', { hour: 9, device: { viewport: { width: 820, height: 1180 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true } }]];
    for (const [n, opts] of layar) {
      const { page, ctx } = await agent(open, '', { tables: KOSONG, ...opts });
      await page.waitForTimeout(1500);
      await shot(page, `v298-beranda-${n}`, { tall: n === '390' || n === '320' });
      await page.getByRole('heading', { name: 'Promosi' }).evaluate(e => e.scrollIntoView({ block: 'center' })); await shot(page, `v298-promo-${n}`);
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight)); await page.waitForTimeout(700); await shot(page, `v298-ujung-${n}`);
      console.log('  lebar', n, await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]));
      await ctx.close();
    }
  },
  async v298Baru(open) {
    for (const [n, opts] of [['390', { hour: 9 }], ['320', { device: KECIL, hour: 9 }], ['gelap', { dark: true, hour: 21 }]]) {
      const { page, ctx } = await agent(open, '', { ...opts, tables: { ...NOL, sp_website_config: [] } });
      await page.waitForTimeout(2600);
      await shot(page, `v298-baru-${n}`, { tall: n === '390' });
      const k = page.locator('.agb-start, .agb-first').first(); await k.evaluate(e => e.scrollIntoView({ block: 'center' })); await shot(page, `v298-kartu-${n}`);
      await ctx.close();
    }
  },
  async v298Gerak(open) {
    const { page } = await agent(open, '', { hour: 9, tables: { sp_website_config: [] } });
    for (let i = 0; i < 5; i += 1) { await page.screenshot({ path: `${OUT}/v298-gerak-${i}.png`, clip: { x: 0, y: 0, width: 390, height: 420 } }); await page.waitForTimeout(260); }
    console.log('  animasi', JSON.stringify(await page.evaluate(() => document.getAnimations().filter(a => /agb-/.test(a.animationName ?? '')).map(a => [a.animationName, a.playState, a.effect.getTiming().duration]))));
    console.log('  petak', JSON.stringify(await page.evaluate(() => { const l = document.querySelector('.agb-lane[data-lane="jalan"]'); if (!l) return null; const g = document.querySelector('.agb-land').getBoundingClientRect(); const s = getComputedStyle(l); return [g.width, g.height, l.offsetWidth, s.backgroundSize, s.transform]; })));
    // Seberapa halus geraknya di mesin uji: selang antar gambar selama 2 detik.
    console.log('  gambar', JSON.stringify(await page.evaluate(() => new Promise(done => { const t = []; const f = n => { t.push(n); if (n - t[0] < 2000) requestAnimationFrame(f); else { const d = t.slice(1).map((x, i) => x - t[i]).sort((a, b) => a - b); done([t.length, d[Math.floor(d.length / 2)], d[Math.floor(d.length * 0.95)], d.at(-1)]); } }; requestAnimationFrame(f); }))));
    await page.evaluate(() => window.scrollTo(0, 900)); await page.waitForTimeout(500);
    console.log('  berhenti', await page.evaluate(() => document.querySelector('.agb-scene')?.hasAttribute('data-paused')));
  },
  async v298Nav(open) {
    const { page } = await agent(open, '', { hour: 9, tables: { sp_website_config: [] } });
    await page.evaluate(() => { const real = Element.prototype.animate; window.__gerak = []; Element.prototype.animate = function (...a) { const x = real.apply(this, a); if (this.closest('.ag-dock')) { x.pause(); window.__gerak.push(x); } return x; }; });
    await dockOf(page).getByRole('button', { name: 'Profil' }).click(); await page.waitForTimeout(1600);
    const total = await page.evaluate(() => window.__gerak.length ? window.__gerak[0].effect.getTiming().duration : 0); console.log('  lama', total, await page.evaluate(() => window.__gerak.length));
    const b = await page.locator('.ag-dock').boundingBox();
    for (const [i, at] of [0, 0.12, 0.24, 0.4, 0.6, 0.99].entries()) { await page.evaluate(t => window.__gerak.forEach(a => { a.currentTime = t; }), at * total); await page.screenshot({ path: `${OUT}/v298-nav-${i}.png`, clip: { x: 0, y: b.y - 6, width: 390, height: b.height + 6 } }); }
    await page.evaluate(() => window.__gerak.forEach(a => a.finish())); await page.waitForTimeout(400); await shot(page, 'v298-nav-akhir');
  },
  async v298Poster(open) {
    const { page } = await agent(open, '', { hour: 9, tables: { sp_website_config: [] } });
    const kartu = await page.locator('.agb-promo .agb-promo__card').count(); console.log('  kartu', kartu);
    const simpan = async nama => { await page.waitForTimeout(500); await page.locator('.agb-poster[data-ready="true"]').waitFor({ timeout: 12000 }); writeFileSync(`${OUT}/v298-poster-${nama}.jpg`, Buffer.from((await page.locator('.agb-poster').evaluate(c => c.toDataURL('image/jpeg', 0.82))).split(',')[1], 'base64')); };
    for (let i = 0; i < kartu; i += 1) {
      const k = page.locator('.agb-promo .agb-promo__card').nth(i); const id = await k.getAttribute('data-poster');
      await jsClick(k); await page.getByRole('dialog').waitFor(); await simpan(`${id}-0`); await shot(page, `v298-lembar-${id}`);
      for (let j = 1; j < 5; j += 1) { await page.getByRole('button', { name: 'Ganti gaya' }).click(); await simpan(`${id}-${j}`); }
      await page.keyboard.press('Escape'); await page.waitForTimeout(700);
    }
  },
  async v280Admin(open) {
    const { page } = await open('/admin', { role: 'MASTER_ADMIN', device: { viewport: { width: 1280, height: 900 } } }); await page.waitForTimeout(6000);
    for (const re of [/^Platform$/, /Konten Web|Editor Website/, /Editor Website/]) { const x = page.getByRole('button', { name: re }).first(); if (await x.count()) { await jsClick(x); await page.waitForTimeout(1500); } }
    await buttons(page); const p = page.getByRole('button', { name: /Promo Banner/ }).first(); if (await p.count()) { await jsClick(p); await page.waitForTimeout(1500); await jsClick(page.getByRole('button', { name: 'Apps Mitra' }).first()); }
    await shot(page, 'v280-admin');
  },
  async v280Ikon(open) {
    const PROMO = { sp_website_config: [] };
    const { page } = await agent(open, '', { hour: 9, tables: PROMO, actions: { get_my_tier_progress: { data: { currentTier: TANGGA[0], nextTier: TANGGA[1], policiesCount: 2, totalPremium: 14_190_400 } } } });
    await page.getByRole('tab', { name: 'Menu cepat' }).click(); await page.waitForTimeout(700); await page.evaluate(() => window.scrollTo(0, 380)); await shot(page, 'v280-ikon');
  },
  // v2.80.0: ikon kertas, Promosi, poster, kepala alur beli, perjanjian, draf.
  async v280Beranda(open) {
    const PROMO = { sp_website_config: [{ id: 7, section_key: 'promo_banner_agent', headline: 'Kontes Januari: polis mobil baru', subtitle: 'Periode 1 sampai 31 Januari untuk semua mitra', cta_text: 'Lihat syaratnya', is_visible: true, bg_type: 'none', extra_json: {}, updated_at: iso(1) }] };
    const draf = { 'surepath:agent-quote-draft:uji-AGENT': JSON.stringify({ version: 1, agentId: 'uji-AGENT', step: 'client', product: 'CAR', quoteMode: 'penawaran', selectedClientId: 'n-1', selectedInsurerId: 'ins-oona', carInputs: { province: 'DKI Jakarta', brand: 'Toyota', model: 'Avanza', year: 2023, price: 212800000, coverage: 'COMPREHENSIVE' }, updatedAt: iso(2) }) };
    for (const [n, opts] of [['390', { tables: PROMO, seed: draf }], ['320', { device: KECIL }], ['gelap', { dark: true, tables: PROMO }]]) {
      const { page, ctx } = await agent(open, '', { hour: 9, ...opts });
      await shot(page, `v280-beranda-${n}`, { tall: true });
      await page.getByRole('heading', { name: 'Promosi' }).evaluate(e => e.scrollIntoView({ block: 'center' })); await shot(page, `v280-promo-${n}`);
      for (const [k, nama] of n === '320' ? [['mobil', /Asuransi mobil/]] : [['mobil', /Asuransi mobil/], ['motor', /Asuransi motor/], ['perpanjangan', /Perpanjangan polis/]]) {
        await jsClick(page.locator('.agb-promo').getByRole('button', { name: nama }));
        await page.locator('.agb-poster[data-ready="true"]').waitFor({ timeout: 12000 }).catch(() => console.log('  poster gagal', k));
        await shot(page, `v280-poster-${n}-${k}`);
        if (n === '390') writeFileSync(`${OUT}/poster-${k}.jpg`, Buffer.from((await page.locator('.agb-poster').evaluate(c => c.toDataURL('image/jpeg', 0.85))).split(',')[1], 'base64'));
        await page.keyboard.press('Escape'); await page.waitForTimeout(600);
      }
      if (n === '390') {
        await page.evaluate(() => window.scrollTo(0, 0)); await page.getByRole('tab', { name: 'Menu cepat' }).click(); await page.waitForTimeout(900); await shot(page, 'v280-menu');
        await page.getByRole('button', { name: 'Lanjutkan' }).first().click().catch(e => console.log('  draf', e.message.slice(0, 80))); await page.waitForTimeout(2500); await shot(page, 'v280-draf-lanjut', { tall: true });
      }
      await ctx.close();
    }
  },
  async v280Beli(open) {
    for (const [n, opts] of [['390', {}], ['320', { device: KECIL }], ['gelap', { dark: true }]]) {
      const { page, ctx } = await agent(open, '', { hour: 9, ...opts });
      await bukaJual(page);
      await page.getByRole('button', { name: /isi data kendaraan sendiri/ }).click(); await page.waitForTimeout(900);
      await shot(page, `v280-beli-${n}-form`);
      await pickOption(page, 'Pilih merek...', 'Toyota', true); await pickOption(page, 'Cari model...', 'ALL NEW AVANZA 1.3 E CVT');
      const thn = page.locator('select').filter({ hasText: 'Pilih tahun...' }).first(); if (await thn.count()) await thn.selectOption('2023');
      await page.locator('select').filter({ hasText: 'Pilih provinsi...' }).selectOption('DKI Jakarta'); await page.waitForTimeout(600);
      await jsClick(page.getByRole('button', { name: /Pilih Asuransi/ }).last()); await page.getByText('OONA Insurance').first().waitFor({ timeout: 15000 });
      await page.evaluate(() => window.scrollTo(0, 0)); await shot(page, `v280-beli-${n}-asuransi`, { tall: true });
      await page.getByRole('button', { name: /lihat semua langkah/ }).click(); await shot(page, `v280-beli-${n}-langkah`);
      await ctx.close();
    }
  },
  async v280Deal(open) {
    const belum = { get_my_agreement: { data: null, required: true, active_version: 'v1.0-2026' }, accept_agreement: { data: { id: 'ag', agent_id: 'uji-AGENT', agreement_no: 'SP-MITRA-2026-00021', doc_version: 'v1.0-2026', full_name: 'Rina Prasetyawati', ktp_number: '3171011003900000', accepted_at: iso(0) } } };
    for (const [n, opts] of [['390', {}], ['320', { device: KECIL }], ['gelap', { dark: true }]]) {
      const { page, ctx } = await open('/agapps', { role: 'AGENT', actions: belum, ...opts });
      const doc = page.locator('.agb-deal__scroll'); await doc.waitFor({ timeout: 45000 }); await page.waitForTimeout(1200);
      await shot(page, `v280-deal-${n}-1`);
      await page.getByRole('button', { name: 'Pasal berikutnya' }).click(); await page.waitForTimeout(900); await page.getByRole('button', { name: 'Pasal berikutnya' }).click(); await page.waitForTimeout(900); await shot(page, `v280-deal-${n}-2`);
      await doc.evaluate(e => e.scrollTo(0, e.scrollHeight)); await page.waitForTimeout(500); await shot(page, `v280-deal-${n}-3`);
      await page.getByRole('button', { name: 'Lanjut' }).click(); await page.waitForTimeout(600); await shot(page, `v280-deal-${n}-4`);
      await page.locator('#deal-ktp').fill('3171011003900000'); await page.getByRole('checkbox').check(); await shot(page, `v280-deal-${n}-5`, { tall: true });
      if (n !== '320') { await page.getByRole('button', { name: 'SAYA SETUJU' }).click(); await page.waitForTimeout(1500); await shot(page, `v280-deal-${n}-6`); }
      await ctx.close();
    }
    const syarat = await open('/agapps', { role: 'AGENT', tc: false, profile: { tc_accepted: false }, seed: { sp_tc_accepted_ids: null }, actions: belum }); await syarat.page.waitForTimeout(6000); await shot(syarat.page, 'v280-syarat');
  },
  async v280Lain(open) {
    const { page, ctx } = await agent(open, '', { hour: 9, tables: UANG, actions: AKSI4() });
    await dockOf(page).getByRole('button', { name: /^(Jual|Buat)$/ }).click(); await page.waitForTimeout(700); await shot(page, 'v280-buat'); await page.goto('about:blank'); await ctx.close(); },
  async v280Lain2(open) { const { page, ctx } = await agent(open, '', { hour: 9, tables: UANG, actions: AKSI4() });
    await ke(page, 'Dompet'); await shot(page, 'v280-dompet', { tall: true });
    await ke(page, 'Profil'); await shot(page, 'v280-profil', { tall: true });
    await ctx.close();
    const k = await agent(open, '#klaim', { hour: 9, actions: { get_my_claims: { data: KLAIM }, list_my_claims: { data: KLAIM }, ...PENDAMPING } }); await shot(k.page, 'v280-klaim', { tall: true });
  },
  // v2.81.0: layar masuk, daftar 3 langkah, nav bar.
  async v281Masuk(open) {
    const akun = { seed: { sp_partner_account: JSON.stringify({ name: 'Rina', email: 'rina@contoh.id' }) } };
    const lebar = async page => console.log('  lebar', await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth, document.documentElement.scrollHeight, innerHeight]));
    for (const [n, opts] of [['390', { hour: 9 }], ['320', { device: KECIL, hour: 9 }], ['malam', { dark: true, hour: 21 }]]) {
      const a = await open('/agapps', opts); await a.page.getByRole('heading', { name: 'Masuk' }).waitFor({ timeout: 45000 }); await a.page.waitForTimeout(1200);
      await shot(a.page, `v281-masuk-${n}`, { tall: n === '320' }); await lebar(a.page);
      if (n === '390') {
        await a.page.getByLabel('Alamat email').fill('rina@contoh.id'); await a.page.getByLabel('Kata sandi', { exact: true }).fill('salah12345'); await a.page.getByRole('button', { name: 'Masuk', exact: true }).click(); await a.page.waitForTimeout(1500); await shot(a.page, 'v281-masuk-salah');
      }
      await a.page.getByRole('button', { name: 'Lupa kata sandi?' }).click(); await shot(a.page, `v281-lupa-${n}`); await a.ctx.close();
      const b = await open('/agapps', { ...opts, ...akun }); await b.page.getByRole('heading', { name: /Halo lagi/ }).waitFor({ timeout: 45000 }); await b.page.waitForTimeout(1200); await shot(b.page, `v281-kembali-${n}`); await lebar(b.page); await b.ctx.close();
    }
  },
  async v281Masuk2(open) {
    for (const [n, opts] of [['430', { device: LEBAR, hour: 9 }], ['375', { device: { viewport: { width: 375, height: 667 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, hour: 16 }], ['laptop', { device: DESK, hour: 9 }], ['laptopgelap', { device: DESK, hour: 21, dark: true }], ['pasang', { seed: { sp_pwa_installed: null }, hour: 9 }]]) {
      const a = await open('/agapps', opts); await a.page.getByRole('heading', { name: 'Masuk' }).waitFor({ timeout: 45000 }); await a.page.waitForTimeout(2500); await shot(a.page, `v281-masuk-${n}`);
      if (n !== 'pasang') { await a.page.getByRole('button', { name: 'Daftar jadi mitra' }).click(); await a.page.waitForTimeout(700); await shot(a.page, `v281-daftar1-${n}`); }
      await a.ctx.close();
    }
    const r = await open('/agapps?reset=1', { hour: 9 }); await r.page.waitForTimeout(6000); await shot(r.page, 'v281-sandi-baru'); await r.ctx.close();
  },
  async v281Daftar(open) {
    const kirim = { register_with_email: { data: { ok: true } }, resend_signup_verification: { data: { ok: true } } };
    for (const [n, opts] of [['390', { hour: 9 }], ['320', { device: KECIL, hour: 9 }], ['malam', { dark: true, hour: 21 }]]) {
      const { page, ctx } = await open('/agapps', { ...opts, actions: kirim }); await page.getByRole('button', { name: 'Daftar jadi mitra' }).click({ timeout: 45000 }); await page.waitForTimeout(900);
      await shot(page, `v281-daftar1-${n}`, { tall: true });
      await page.getByRole('button', { name: 'Lanjut' }).click(); await shot(page, `v281-daftar1-galat-${n}`, { tall: true });
      await page.getByLabel('Nama lengkap sesuai KTP').fill('Rina Prasetyawati'); await page.getByLabel('Nomor WhatsApp').fill('0812 0000 0000'); await page.getByLabel('Email', { exact: true }).fill('rina@gmail.com'); await page.getByLabel('Kata sandi', { exact: true }).fill('jualan2026'); await page.getByRole('checkbox').check();
      await page.evaluate(() => { document.activeElement?.blur(); window.scrollTo(0, 0); }); await shot(page, `v281-daftar1-isi-${n}`, { tall: true });
      await page.getByRole('button', { name: 'Lanjut' }).click(); await page.getByRole('heading', { name: 'Masukkan kode dari email' }).waitFor(); await page.waitForTimeout(700); await page.evaluate(() => document.activeElement?.blur()); await shot(page, `v281-daftar2-${n}`, { tall: true });
      await page.keyboard.type('').catch(() => {}); await page.locator('.pa__code input').first().fill('12345678').catch(e => console.log('  kode', e.message.split('\n')[0])); await page.waitForTimeout(1500); await shot(page, `v281-daftar2-salah-${n}`);
      await ctx.close();
    }
  },
  async v281Setuju(open) {
    const belum = { get_my_agreement: { data: null, required: true, active_version: 'v1.0-2026' }, record_tc_acceptance: { data: { reference_number: 'TNC-1' } }, accept_agreement: { data: { id: 'ag', agent_id: 'uji-AGENT', agreement_no: 'SP-MITRA-2026-00021', doc_version: 'v1.0-2026', full_name: 'Rina Prasetyawati', ktp_number: '3171011003900000', accepted_at: iso(0) } } };
    for (const [n, opts] of [['390', { hour: 9 }], ['320', { device: KECIL, hour: 9 }], ['malam', { dark: true, hour: 21 }], ['laptop', { device: DESK, hour: 9 }]]) {
      const { page, ctx, sent } = await open('/agapps', { role: 'AGENT', tc: false, profile: { tc_accepted: false }, actions: belum, ...opts, seed: { sp_tc_accepted_ids: null, SP_ONBOARDED_AGENT: null } });
      await page.getByRole('heading', { name: 'Perjanjian mitra' }).waitFor({ timeout: 45000 }); await page.waitForTimeout(900); await shot(page, `v281-setuju-${n}-1`, { tall: true });
      await page.getByRole('button', { name: /Baca perjanjian lengkap/ }).click(); await page.waitForTimeout(700); await shot(page, `v281-setuju-${n}-2`);
      await page.locator('.pa-doc__scroll').evaluate(e => { e.scrollTop = e.scrollHeight; }); await page.waitForTimeout(500); await shot(page, `v281-setuju-${n}-3`);
      await page.getByRole('button', { name: 'Selesai membaca' }).click(); await page.waitForTimeout(500); await page.getByRole('textbox', { name: 'Nomor KTP' }).fill('3171011003900000'); for (const b of await page.getByRole('checkbox').all()) await b.check(); await page.evaluate(() => document.activeElement?.blur()); await shot(page, `v281-setuju-${n}-4`, { tall: true });
      await page.getByRole('button', { name: 'SAYA SETUJU' }).click(); await page.getByText('SP-MITRA-2026-00021').waitFor(); await page.waitForTimeout(700); await shot(page, `v281-setuju-${n}-5`);
      if (n === '390') { await page.getByRole('button', { name: 'Lanjut' }).click(); await page.waitForTimeout(3500); await shot(page, 'v281-setelah-setuju'); console.log('  aksi:', [...sent].join(' ')); }
      await ctx.close();
    }
  },
  async v281Nav(open) {
    for (const [n, opts] of [['390', { hour: 9 }], ['320', { device: KECIL, hour: 9 }], ['malam', { dark: true, hour: 21 }], ['430', { device: LEBAR, hour: 16 }]]) {
      const { page, ctx } = await agent(open, '', { tables: UANG, actions: AKSI4(), ...opts });
      await shot(page, `v281-nav-${n}-beranda`);
      for (const tab of ['Polis', 'Dompet', 'Profil']) { await ke(page, tab, 1300); await shot(page, `v281-nav-${n}-${tab.toLowerCase()}`); }
      await ke(page, 'Beranda', 900); await page.mouse.wheel?.(0, 500).catch(() => {}); await page.evaluate(() => window.scrollTo({ top: 500 })); await page.waitForTimeout(700); await shot(page, `v281-nav-${n}-turun`);
      await page.evaluate(() => window.scrollTo({ top: 380 })); await page.waitForTimeout(800); await shot(page, `v281-nav-${n}-naik`);
      const semua = page.getByRole('button', { name: /Semua fitur/ }); if (await semua.count()) { await semua.first().click(); await page.waitForTimeout(900); await shot(page, `v281-nav-${n}-semua`); }
      await ctx.close();
    }
  },
  async v281Baru(open) {
    const baru = { role: 'AGENT', hour: 9, tables: NOL, seed: { SP_ONBOARDED_AGENT: null, SP_AGENT_WELCOME_SEEN: '1' }, actions: { get_my_orders: { data: [] }, get_my_clients: { data: [] } } };
    for (const [n, opts] of [['390', {}], ['320', { device: KECIL }], ['malam', { dark: true, hour: 21 }]]) {
      const { page, ctx } = await agent(open, '', { ...baru, ...opts }); await page.getByRole('button', { name: /Kenali aplikasi/ }).waitFor({ timeout: 20000 }); await shot(page, `v281-kartu-${n}`, { tall: true });
      if (n === '390') { await page.getByRole('button', { name: /Kenali aplikasi/ }).click(); await page.waitForTimeout(1200); await shot(page, 'v281-kartu-tur'); await page.getByRole('button', { name: 'Lewati' }).click().catch(() => {}); await page.waitForTimeout(900); await ke(page, 'Profil'); await page.getByText('Kenali aplikasi').scrollIntoViewIfNeeded(); await shot(page, 'v281-profil-kartu'); }
      await ctx.close();
    }
    const terkunci = await agent(open, '', { ...baru, actions: { ...baru.actions, get_my_account_trust: { data: { canOrder: false, reasons: ['KYC'], tier: 1 } } }, profile: { verified: false, trust_tier: 1, can_order: false } }); await shot(terkunci.page, 'v281-terkunci', { tall: true }); await terkunci.ctx.close();
  },
  async v281Alamat(open) {
    const docs = ['ktp', 'selfie_ktp', 'buku_tabungan'].map((type, i) => ({ type, present: i < 2, label: type, uploaded_at: null, reject_reason: null, status: i < 2 ? 'SUBMITTED' : null }));
    const { page } = await agent(open, '', { hour: 9, tables: UANG, profile: { address: '' }, actions: { ...AKSI4(), get_my_kyc_status: { data: { complete: false, docs, missing: ['buku_tabungan'], first_transaction_done: true, needed_now: true } }, agent_kyc_status: { data: { complete: false, docs, missing: ['buku_tabungan'], first_transaction_done: true, needed_now: true } }, get_agent_kyc_status: { data: { complete: false, docs, missing: ['buku_tabungan'], first_transaction_done: true, needed_now: true } } } });
    await ke(page, 'Dompet'); await page.getByRole('navigation', { name: 'Bagian Dompet' }).getByText('Tarik dana', { exact: true }).click().catch(() => {}); await page.waitForTimeout(1200); await buttons(page); await shot(page, 'v281-tarik', { tall: true });
    await jsClick(page.getByRole('button', { name: /^Tarik/ }).last()); await page.waitForTimeout(900);
    await page.getByPlaceholder('0').first().fill('500000'); await page.getByLabel('Bank', { exact: true }).selectOption({ index: 1 }).catch(() => {}); await page.getByLabel('Nomor rekening').fill('0000000000').catch(() => {}); await page.getByLabel('Nama pemilik rekening').fill('Rina Prasetyawati').catch(() => {});
    const hold = page.getByRole('button', { name: /^Tahan untuk tarik dana/ }); await hold.scrollIntoViewIfNeeded(); const bx = await hold.boundingBox();
    await hold.dispatchEvent('pointerdown', { pointerId: 1, pointerType: 'touch', isPrimary: true, button: 0, clientX: bx.x + 40, clientY: bx.y + 20 }); await page.waitForTimeout(1500); await hold.dispatchEvent('pointerup', { pointerId: 1, pointerType: 'touch', isPrimary: true, button: 0 }).catch(() => {});
    await page.getByLabel('Alamat tinggal').waitFor({ timeout: 8000 }); await page.getByLabel('Alamat tinggal').scrollIntoViewIfNeeded(); await shot(page, 'v281-alamat');
  },
  // iPhone berponi (59 px atas, 34 px bawah): sebelum dan sesudah jarak poni dihitung sekali.
  async v282Poni(open) {
    const HP = { viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
    const dasar = { device: HP, poni: true, hour: 9, tables: UANG, actions: { ...AKSI4(), get_my_claims: { data: KLAIM }, list_my_claims: { data: KLAIM }, ...PENDAMPING } };
    const ukur = async (page, n) => console.log('  ukur', n, JSON.stringify(await page.evaluate(() => {
      const bar = document.querySelector('.ag-topbar')?.getBoundingClientRect(); const main = document.querySelector('.ag-app main'); const isi = main?.querySelector('.ag-screen')?.getBoundingClientRect();
      const probe = document.createElement('div'); probe.style.cssText = 'position:fixed;padding-top:env(safe-area-inset-top)'; document.body.append(probe); const poni = getComputedStyle(probe).paddingTop; probe.remove();
      return { poni, body: getComputedStyle(document.body).paddingTop, barBawah: bar && Math.round(bar.bottom), isiAtas: isi && Math.round(isi.top + scrollY), scroll: [document.documentElement.scrollHeight, innerHeight] };
    })));
    for (const [n, opts] of [['terang', {}], ['malam', { dark: true, hour: 21 }]]) {
      const { page, ctx } = await agent(open, '', { ...dasar, ...opts });
      await shot(page, `poni-${n}-beranda`); await ukur(page, 'beranda');
      for (const tab of ['Polis', 'Dompet', 'Profil']) { await ke(page, tab, 1300); await shot(page, `poni-${n}-${tab.toLowerCase()}`); await ukur(page, tab); }
      await ctx.close();
    }
    const { page, ctx } = await agent(open, '', dasar);
    await page.evaluate(() => window.scrollTo({ top: 420 })); await page.waitForTimeout(700); await shot(page, 'poni-beranda-turun');
    await page.evaluate(() => window.scrollTo({ top: 0 })); await page.waitForTimeout(500);
    await page.locator('.ag-topbar').getByRole('button', { name: 'Menu akun' }).click().catch(e => console.log('  akun', e.message.split('\n')[0])); await page.waitForTimeout(700); await shot(page, 'poni-akun'); await page.keyboard.press('Escape'); await page.waitForTimeout(500);
    await page.locator('.ag-topbar').getByRole('button', { name: /Notifikasi/ }).first().click().catch(e => console.log('  kabar', e.message.split('\n')[0])); await page.waitForTimeout(700); await shot(page, 'poni-kabar'); await page.keyboard.press('Escape'); await page.waitForTimeout(500);
    await page.locator('.ag-topbar').getByRole('button', { name: /Pathy/ }).first().click().catch(e => console.log('  pathy', e.message.split('\n')[0])); await page.waitForTimeout(1500); await shot(page, 'poni-pathy'); await ctx.close();
    for (const hash of ['klaim', 'klien', 'penawaran', 'peringkat', 'komisi', 'tarik', 'promosi', 'jaringan', 'pengaturan', 'pelatihan']) {
      const h = await agent(open, `#${hash}`, dasar); await h.page.waitForTimeout(1200); await shot(h.page, `poni-${hash}`); await ukur(h.page, hash); await h.ctx.close();
    }
    const j = await agent(open, '', dasar); await dockOf(j.page).getByRole('button', { name: /^(Jual|Buat)$/ }).click(); await j.page.waitForTimeout(700); await shot(j.page, 'poni-buat');
    await j.page.getByRole('tab', { name: /Beli Polis/ }).first().click().catch(() => {}); await j.page.waitForTimeout(1200); await shot(j.page, 'poni-beli'); await ukur(j.page, 'beli'); await j.ctx.close();
  },
  async v282PoniMasuk(open) {
    const HP = { viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
    const o = { device: HP, poni: true, hour: 9 };
    const a = await open('/agapps', o); await a.page.getByRole('heading', { name: 'Masuk' }).waitFor({ timeout: 45000 }); await a.page.waitForTimeout(1200); await shot(a.page, 'poni-masuk');
    await a.page.getByRole('button', { name: 'Daftar jadi mitra' }).click(); await a.page.waitForTimeout(900); await shot(a.page, 'poni-daftar'); await a.ctx.close();
    const s = await open('/agapps', { ...o, firstRun: true }); await s.page.waitForTimeout(6000); await shot(s.page, 'poni-sambutan'); await s.ctx.close();
    const belum = { get_my_agreement: { data: null, required: true, active_version: 'v1.0-2026' } };
    const d = await open('/agapps', { ...o, role: 'AGENT', tc: false, profile: { tc_accepted: false }, actions: belum, seed: { sp_tc_accepted_ids: null, SP_ONBOARDED_AGENT: null } });
    await d.page.getByRole('heading', { name: 'Perjanjian mitra' }).waitFor({ timeout: 45000 }); await d.page.waitForTimeout(900); await shot(d.page, 'poni-setuju'); await d.page.getByRole('button', { name: /Baca perjanjian lengkap/ }).click(); await d.page.waitForTimeout(700); await shot(d.page, 'poni-setuju-baca'); await d.ctx.close();
    const g = await open('/agapps', { ...o, role: 'AGENT', actions: belum }); await g.page.locator('.agb-deal__scroll').waitFor({ timeout: 45000 }); await g.page.waitForTimeout(900); await shot(g.page, 'poni-deal'); await g.ctx.close();
    const p = await open('/agapps', { ...o, role: 'AGENT', unlocked: false }); await p.page.waitForTimeout(6000); await shot(p.page, 'poni-pin'); await p.ctx.close();
  },
  // Layar yang sama di versi sebelumnya, untuk gambar sebelum dan sesudah.
  async v281Sebelum(open) {
    const a = await open('/agapps', { hour: 9 }); await a.page.locator('input[type="password"]').first().waitFor({ timeout: 45000 }); await a.page.waitForTimeout(1500); await shot(a.page, 'lama-masuk'); await buttons(a.page);
    await a.page.getByText('Daftar', { exact: true }).last().click(); await a.page.waitForTimeout(1200); await shot(a.page, 'lama-daftar', { tall: true }); await buttons(a.page); console.log((await a.page.locator('input,textarea,select').evaluateAll(e => e.map(x => x.placeholder || x.type))).join(' | ')); await a.ctx.close();
    const { page, ctx } = await agent(open, '', { hour: 9, tables: UANG, actions: AKSI4() }); await shot(page, 'lama-beranda'); await ke(page, 'Dompet'); await shot(page, 'lama-dompet'); await ctx.close();
  },
  // Halaman contoh yang bisa diketuk, disajikan dari tool/contoh.
  // Halaman usulan (statis, tanpa data nyata).
  async usul() {
    const { createServer } = await import('node:http');
    const { readFileSync, existsSync } = await import('node:fs');
    const akar = new URL('../contoh/', import.meta.url).pathname;
    const jenis = { html: 'text/html', png: 'image/png', webp: 'image/webp' };
    const server = createServer((q, r) => { const f = akar + decodeURIComponent(q.url.split('?')[0].slice(1) || 'index.html'); if (!existsSync(f)) { r.writeHead(404).end(); console.log('  404', q.url); return; } r.writeHead(200, { 'content-type': jenis[f.split('.').pop()] ?? 'text/plain' }).end(readFileSync(f)); }).listen(4100);
    for (const [n, device] of [['hp', { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }], ['laptop', { viewport: { width: 1280, height: 860 } }], ['malam', { viewport: { width: 720, height: 860 }, colorScheme: 'dark' }]]) {
      const ctx = await browser.newContext({ ...device, locale: 'id-ID' }); const page = await ctx.newPage();
      page.on('pageerror', e => console.log('  galat usul', String(e))); page.on('console', m => { if (m.type() === 'error') console.log('  konsol', m.text()); });
      await page.goto('http://127.0.0.1:4100/'); await page.waitForTimeout(1800);
      console.log('  lebar', n, await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]));
      await page.screenshot({ path: `${OUT}/u-${n}-penuh.png`, fullPage: true });
      const dok = page.locator('#layar'); await dok.scrollIntoViewIfNeeded();
      const foto = async (k, ms = 900) => { await page.waitForTimeout(ms); await dok.screenshot({ path: `${OUT}/u-${n}-nav-${k}.png` }); };
      for (const v of ['a', 'b', 's']) { await page.locator(`#pil [data-v="${v}"]`).click(); await foto(`${v}-1`); await dok.getByRole('button', { name: 'Dompet' }).click(); await foto(`${v}-2`); await dok.getByRole('button', { name: 'Beranda' }).click(); await page.waitForTimeout(500); }
      await page.locator('#gm').click(); await page.locator('#pil [data-v="a"]').click(); await dok.getByRole('button', { name: 'Profil' }).click(); await foto('a-gelap'); await page.locator('#pil [data-v="b"]').click(); await foto('b-gelap');
      await ctx.close();
    }
    server.closeAllConnections(); server.close();
  },
  // Kotak premi hitam diganti kartu kertas (v2.111.0): sebelum dan sesudah.
  // Rincian premi (v2.112.0): layar yang sama sebelum dan sesudah, plus gambar unduhannya.
  async rincian(open) {
    const LOGO = { oona: 'https://uyjgeteelnswphyzkjwi.supabase.co/storage/v1/object/public/insurer-logos/oona/logo-1797477828323.png?v=1797477829', tugu: '/insurer-logos/tugu.png', zai: '/insurer-logos/zurich.png', baru: null };
    const PRODUK = DATA.list_purchasable_insurer_products.map(p => ({ ...p, sp_insurers: { ...p.sp_insurers, logo_url: LOGO[p.id.slice(5)] } }));
    const AKSI = { list_purchasable_insurer_products: { data: PRODUK }, list_active_insurers: { data: PRODUK.map(p => p.sp_insurers) }, save_quote: { data: { id: 'q-uji', created_at: iso(0) } } };
    const baru = page => page.getByRole('button', { name: /satu layar|Rincian lengkap|unduh gambarnya/ });
    const lebar = async (page, n) => console.log('  ukuran', n, await page.evaluate(() => { const v = document.querySelector('.rp-view__scroll'); const c = document.querySelector('.rp-view .rp') ?? document.querySelector('.rp'); return JSON.stringify({ hal: [document.documentElement.scrollWidth, innerWidth], gulir: v && [v.scrollHeight, v.clientHeight], kartu: c && [c.scrollWidth, c.clientWidth, c.offsetHeight], skala: document.querySelector('.rp-fit__sheet')?.style.transform, rapat: document.querySelector('.rp-fit')?.hasAttribute('data-tight'), total: c?.querySelector('strong') && [c.querySelector('strong').scrollWidth, c.querySelector('strong').clientWidth] }); }));
    // Buka satu layar, foto, lalu unduh gambar sungguhannya.
    const satuLayar = async (page, n, { unduh = true, ke = 0 } = {}) => {
      const b = baru(page).nth(ke);
      if (!(await b.count())) { console.log('  (versi lama, tidak ada satu layar)'); return; }
      await b.scrollIntoViewIfNeeded(); await b.click(); await page.locator('.rp-view').waitFor();
      const tombol = page.locator('.rp-view').getByRole('button', { name: 'Unduh gambar' });
      await page.waitForFunction(() => { const e = [...document.querySelectorAll('.rp-view .rp-btn')][0]; return e && !e.disabled; }, null, { timeout: 15000 }).catch(() => console.log('  gambar tidak siap'));
      await page.waitForTimeout(500); await shot(page, `${n}-satu-layar`); await lebar(page, n);
      if (unduh) {
        const [d] = await Promise.all([page.waitForEvent('download', { timeout: 12000 }).catch(() => null), tombol.click()]);
        if (d) { console.log('  berkas', d.suggestedFilename()); await d.saveAs(`${OUT}/${n}-unduhan.png`); } else console.log('  tidak ada unduhan');
        await page.waitForTimeout(400); console.log('  kabar', await page.locator('.rp-view__note').innerText()); await shot(page, `${n}-tersimpan`);
      }
      await page.keyboard.press('Escape'); await page.waitForTimeout(500); console.log('  tertutup', (await page.locator('.rp-view').count()) === 0);
    };
    const cepat = async (n, opts, { asuransi = /Zurich Asuransi/, semua = false, harga = '212800000', unduh = true } = {}) => {
      const { page, ctx } = await open('/agapps#hitung-cepat', { role: 'AGENT', hour: 9, actions: AKSI, ...opts });
      await page.getByRole('button', { name: /Tanpa STNK/ }).waitFor({ timeout: 45000 }); await page.waitForTimeout(1500);
      await jsClick(page.getByRole('button', { name: /Tanpa STNK/ })); await page.waitForTimeout(900);
      await page.getByLabel('Merek').selectOption('Toyota'); await page.waitForTimeout(200);
      await page.getByLabel('Tipe').selectOption({ index: 3 }); await page.getByLabel('Tahun').selectOption('2023').catch(() => page.getByLabel('Tahun').fill('2023'));
      await page.getByLabel('Nomor polisi').fill('B 1234 SPT'); await page.getByLabel('Harga pertanggungan').fill(harga); await page.waitForTimeout(300);
      await jsClick(page.getByRole('button', { name: /Pilih jaminan/i })); await page.waitForTimeout(900);
      for (const nama of semua ? [/Banjir/, /Gempa/, /SRCC|Huru/, /Teror/, /[Bb]engkel/, /[Pp]engemudi/] : [/Banjir/, /Gempa/, /SRCC|Huru/]) { const b = page.getByRole('button', { name: nama }).first(); if (await b.count()) await jsClick(b); else console.log('  tidak ada', String(nama)); }
      if (semua) { await buttons(page); for (const l of await page.locator('select').all()) { const o = await l.locator('option').allInnerTexts(); if (o.some(x => /juta|25\.000\.000/.test(x))) await l.selectOption({ index: Math.min(2, o.length - 1) }); } }
      await page.waitForTimeout(700); await jsClick(page.getByRole('button', { name: /Lihat asuransi/i })); await page.waitForTimeout(1500);
      await shot(page, `${n}-daftar`);
      await jsClick(page.getByRole('button', { name: asuransi }).first()); await page.waitForTimeout(1200);
      if (semua) { const d = page.getByRole('button', { name: '5%', exact: true }); if (await d.count()) { await jsClick(d); await page.waitForTimeout(500); } }
      await shot(page, `${n}-lembar`, { tall: true }); await lebar(page, n);
      await satuLayar(page, n, { unduh });
      return { page, ctx };
    };
    { const { page, ctx } = await cepat('r1-hitung', {}); await page.getByLabel('Nama nasabah').fill('Budi Santoso'); await jsClick(page.getByRole('button', { name: /Simpan hitungan/ })); await page.waitForTimeout(1800); await shot(page, 'r1-tersimpan-hitungan'); await ctx.close(); }
    { const { ctx } = await cepat('r2-semua', {}, { asuransi: /OONA/, semua: true }); await ctx.close(); }
    { const { ctx } = await cepat('r3-320', { device: KECIL }, { unduh: false }); await ctx.close(); }
    { const { ctx } = await cepat('r4-gelap', { dark: true }, { asuransi: /Tugu/ }); await ctx.close(); }
    { const tanpa = PRODUK.map(p => p.id.slice(5) === 'tugu' ? { ...p, sp_insurers: { ...p.sp_insurers, name: 'Asuransi Maju Jaya', code: 'MAJU', logo_url: null } } : p);
      const { ctx } = await cepat('r5-tanpa-logo', { actions: { ...AKSI, list_purchasable_insurer_products: { data: tanpa } } }, { asuransi: /Maju Jaya/ }).catch(e => { console.log('  r5', e.message.slice(0, 120)); return { ctx: { close() {} } }; }); await ctx.close(); }
    // Layar iPhone lain: Safari dengan bilah alamat (664), iPhone SE, dan Pro Max.
    for (const [n, viewport, semua] of [['r3-pwa', { width: 390, height: 844 }, true], ['r3-safari', { width: 390, height: 664 }, false], ['r3-se', { width: 375, height: 667 }, true], ['r3-promax', { width: 430, height: 932 }, true]]) { const { ctx } = await cepat(n, { device: { ...PHONE, viewport }, poni: n === 'r3-pwa' }, { unduh: false, semua, asuransi: /OONA/ }); await ctx.close(); }
    // iPhone: ketukan yang sama harus membuka lembar bagikan dengan berkas gambar.
    { const { page, ctx } = await open('/agapps#penawaran', { role: 'AGENT', hour: 9, actions: AKSI, device: { ...PHONE, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1' } });
      await page.waitForTimeout(4500);
      await page.evaluate(() => { window.__bagi = []; Object.defineProperty(navigator, 'canShare', { value: () => true, configurable: true }); Object.defineProperty(navigator, 'share', { value: async d => { window.__bagi.push([d.files?.[0]?.name, d.files?.[0]?.type, d.files?.[0]?.size, navigator.userActivation?.isActive]); }, configurable: true }); });
      const kal = page.getByRole('button', { name: 'Kalkulator', exact: true }).first(); if (!(await kal.count())) await buttons(page); else { await jsClick(kal); await page.waitForTimeout(3500); }
      
      await page.waitForTimeout(900); await shot(page, 'r6-kalkulator', { tall: true });
      if (await baru(page).count()) { await baru(page).first().click(); await page.waitForTimeout(1800); await shot(page, 'r6-iphone-satu-layar'); await page.locator('.rp-view').getByRole('button', { name: 'Unduh gambar' }).click(); await page.waitForTimeout(500); console.log('  lembar bagikan', JSON.stringify(await page.evaluate(() => window.__bagi)));
        await page.evaluate(() => { Object.defineProperty(navigator, 'canShare', { value: () => false, configurable: true }); }); await page.locator('.rp-view').getByRole('button', { name: 'Unduh gambar' }).click(); await page.waitForTimeout(700); await shot(page, 'r6-iphone-tekan-lama'); }
      await ctx.close(); }
    // Order polis: langkah nasabah, lalu rinciannya.
    for (const [n, opts] of [['r7-order', {}], ['r7-order-gelap', { dark: true }]]) await jual(open, n, { actions: AKSI, ...opts }, { diNasabah: async page => {
      const lima = page.getByRole('button', { name: '5%', exact: true }); if (await lima.count()) { await jsClick(lima); await page.waitForTimeout(500); }
      const k = page.locator('.rp-peek, [aria-expanded]').filter({ hasText: /Lihat \d+ komponen|Rincian premi & diskon/ }).first();
      if (await k.count()) { await k.scrollIntoViewIfNeeded(); await page.evaluate(() => scrollBy(0, 160)); await page.waitForTimeout(500); if (!(await page.locator('.rp-peek').count())) { await k.click(); await page.waitForTimeout(800); } }
      await shot(page, `${n}-ringkasan`, { tall: true });
      if (n === 'r7-order') { await satuLayar(page, n); const bar = page.getByRole('button', { name: /lihat rincian premi$/ }); console.log('  total di bilah', await bar.count()); if (await bar.count()) { console.log('  di titik total', await bar.evaluate(e => { const b = e.getBoundingClientRect(); const x = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2); return JSON.stringify([b.x, b.y, b.width, b.height, x?.outerHTML.slice(0, 160)]); })); await bar.click({ timeout: 6000 }).catch(async e => { console.log('  bilah', e.message.slice(0, 900)); await jsClick(bar); }); await page.waitForTimeout(900); console.log('  terbuka dari bilah', await page.locator('.rp-view').count()); } }
    } }).catch(e => console.log('  order', e.message.slice(0, 200)));
    // Status order.
    { const nilai = { sum_insured: 212800000, ojk_rate: 0.0219, base_premium: 4660320, addons: { flood: true, riot: true, tplLimit: 0 }, addon_premium: 425600, admin_fee: 50000, stamp_duty: 10000, application_fee: 0, discount_rate: 0.05, discount_amount: 254296, total_premium: 4891624, insurer_id: 'ins-zai', insurer_name: 'Zurich Asuransi Indonesia' };
      const { page, ctx } = await agent(open, '', { hour: 9, actions: { ...AKSI, get_my_orders: { data: ORDERS.map(o => ({ ...o, ...nilai })) } } });
      await dockOf(page).getByText('Polis', { exact: true }).click(); await page.waitForTimeout(1500);
      await page.getByText('Dewi Lestari').first().click(); await page.waitForTimeout(1200); await shot(page, 'r8-status', { tall: true });
      await satuLayar(page, 'r8-status'); await ctx.close(); }
    // Buat penawaran.
    { const { page, ctx } = await open('/agapps#penawaran', { role: 'AGENT', hour: 9, actions: AKSI, tables: { sp_insurer_products: [{ insurer_id: 'ins-tugu', product_type: 'CAR', is_active: true }] }, seed: { 'surepath:agent-quote-draft:uji-AGENT': JSON.stringify({ version: 1, agentId: 'uji-AGENT', step: 'client', product: 'CAR', quoteMode: 'penawaran', selectedClientId: 'n-1', selectedInsurerId: 'ins-tugu', carInputs: { province: 'DKI Jakarta', brand: 'Toyota', model: 'Avanza', year: 2023, price: 212800000, coverage: 'COMPREHENSIVE' }, updatedAt: iso(2) }) } });
      await page.waitForTimeout(6000); const isi = page.locator('#agent-quote-discount-quote');
      for (let i = 0; i < 6 && !(await isi.count()); i += 1) { const l = page.getByRole('button', { name: /^(Data Kendaraan|Data Nasabah|Lihat Penawaran|Lanjutkan)/ }).first(); if (!(await l.count()) || await l.isDisabled()) { await buttons(page); break; } await l.click(); await page.waitForTimeout(1600); }
      if (await isi.count()) { await isi.fill('5'); await page.waitForTimeout(900); await page.evaluate(() => scrollTo(0, 0)); await shot(page, 'r9-penawaran'); await satuLayar(page, 'r9-penawaran', { unduh: false }); } else await shot(page, 'r9-macet', { tall: true });
      await ctx.close(); }
    // Website.
    for (const [n, device] of [['r10-web-hp', PHONE], ['r10-web-laptop', DESK]]) {
      const { page, ctx } = await open('/kalkulator', { device });
      await page.waitForTimeout(5000); await page.keyboard.press('Escape');
      const h = page.getByRole('button', { name: /Hitung Premi/ }).last();
      if (!(await h.count())) { await buttons(page); await shot(page, `${n}-macet`, { tall: true }); await ctx.close(); continue; }
      await shot(page, `${n}-form`); await jsClick(h); await page.waitForTimeout(1200); await page.evaluate(() => scrollTo(0, 0)); await shot(page, `${n}-hasil`, { tall: true });
      await satuLayar(page, n, { unduh: n === 'r10-web-laptop' }); await ctx.close();
    }
  },
  async v311Premi(open) {
    const SIAP = { sp_website_config: [{ id: 9, section_key: 'product_availability', headline: null, is_visible: true, extra_json: { products: { TRAVEL: { status: 'live', criteria: { partner: true, regulator: true, pricing: true, documents: true, claims: true, flow_tested: true } } } }, updated_at: iso(1) }] };
    const PERUSAHAAN = { actions: { list_active_insurers: { data: [{ id: 'ins-oona', name: 'OONA Insurance', code: 'OONA', logo_url: '/logo-full.png', is_active: true, sort_order: 1 }] } }, tables: { sp_insurer_products: [{ insurer_id: 'ins-oona', product_type: 'CAR', is_active: true }] } };
    const draf = (o = {}) => ({ 'surepath:agent-quote-draft:uji-AGENT': JSON.stringify({ version: 1, agentId: 'uji-AGENT', step: 'client', product: 'CAR', quoteMode: 'penawaran', selectedClientId: 'n-1', selectedInsurerId: 'ins-oona', carInputs: { province: 'DKI Jakarta', brand: 'Toyota', model: 'Avanza', year: 2023, price: 212800000, coverage: 'COMPREHENSIVE' }, updatedAt: iso(2), ...o }) });
    const ukur = async (page, id) => console.log('  lebar', await page.evaluate(i => { const c = document.getElementById(i)?.closest('.agb-premi, .bg-slate-900'); const t = [...document.querySelectorAll('button')].find(b => /Lanjut Beli Polis/.test(b.innerText)); return JSON.stringify({ tombolBeli: t && Math.round(t.getBoundingClientRect().bottom + scrollY), hal: [document.documentElement.scrollWidth, innerWidth], kartu: c && [c.scrollWidth, c.clientWidth, c.offsetHeight], premi: c?.querySelector('.agb-premi__amount') && [c.querySelector('.agb-premi__amount').scrollWidth, c.querySelector('.agb-premi__amount').clientWidth] }); }, id));
    const tengah = async (page, id) => { await page.evaluate(i => { const c = document.getElementById(i)?.closest('.agb-premi, .bg-slate-900'); c?.scrollIntoView({ block: 'center' }); }, id); await page.waitForTimeout(500); };
    for (const [n, opts] of [['390', {}], ['320', { device: KECIL }], ['gelap', { dark: true }], ['besar', { car: 98765432100 }]]) {
      const { car, ...rest } = opts;
      const { page, ctx } = await open('/agapps#penawaran', { role: 'AGENT', hour: 9, ...PERUSAHAAN, ...rest, seed: draf(car ? { carInputs: { province: 'DKI Jakarta', brand: 'Mercedes-Benz', model: 'S-Class', year: 2024, price: car, coverage: 'COMPREHENSIVE' } } : {}) });
      await page.waitForTimeout(6000);
      const isi = page.locator('#agent-quote-discount-quote');
      for (let i = 0; i < 6 && !(await isi.count()); i += 1) {
        const lanjut = page.getByRole('button', { name: /^(Data Kendaraan|Data Nasabah|Lihat Penawaran|Lanjutkan)/ }).first();
        if (!(await lanjut.count())) { await buttons(page); await shot(page, `v311-${n}-macet${i}`); break; }
        if (await lanjut.isDisabled()) { const logo = page.getByRole('button', { name: /OONA/i }).first(); if (await logo.count()) await jsClick(logo); const nama = page.getByLabel(/Nama/).first(); if (await nama.count() && !(await nama.inputValue())) await nama.fill('Siti Rahmawati'); await page.waitForTimeout(600); }
        if (await lanjut.isDisabled()) { await buttons(page); await shot(page, `v311-${n}-terkunci${i}`, { tall: true }); break; }
        console.log('  lanjut', (await lanjut.innerText()).trim()); await lanjut.click(); await page.waitForTimeout(1600);
      }
      if (!(await isi.count())) { await buttons(page); await shot(page, `v311-${n}-akhir`, { tall: true }); }
      if (await isi.count()) {
        await page.waitForTimeout(1200); await page.evaluate(() => window.scrollTo(0, 0)); await shot(page, `v311-${n}-layar`, { tall: n === '390' });
        await isi.click(); await page.keyboard.type('5'); await isi.blur(); await page.waitForTimeout(900);
        console.log('  diskon', await isi.inputValue(), await page.locator('#agent-quote-discount-quote-note').innerText());
        await tengah(page, 'agent-quote-discount-quote'); await shot(page, `v311-${n}-diskon`); await ukur(page, 'agent-quote-discount-quote');
        await isi.click(); await page.waitForTimeout(400); await shot(page, `v311-${n}-fokus`);
        await isi.fill('99'); await page.waitForTimeout(700); console.log('  batas', await isi.inputValue());
      }
      await ctx.close();
    }
    for (const [n, opts] of [['390', {}], ['gelap', { dark: true }]]) {
      const { page, ctx } = await open('/agapps#penawaran', { role: 'AGENT', hour: 9, ...opts, tables: SIAP, seed: draf({ step: 'summary', product: 'TRAVEL', travelInputs: { destination: 'Jepang', startDate: '2027-02-01', endDate: '2027-02-10', adults: 2, plan: 'GOLD' } }) });
      await page.waitForTimeout(6500);
      const isi = page.locator('#agent-quote-discount');
      await page.getByRole('button', { name: 'Lanjutkan' }).first().click().catch(e => console.log('  draf', e.message.slice(0, 80))); await page.waitForTimeout(3500);
      if (!(await isi.count())) { await buttons(page); await shot(page, `v311-jalan-${n}-macet`, { tall: true }); await ctx.close(); continue; }
      await isi.fill('10'); await page.waitForTimeout(900); await tengah(page, 'agent-quote-discount'); await shot(page, `v311-jalan-${n}`); await ukur(page, 'agent-quote-discount');
      await ctx.close();
    }
  },
  async v298Contoh() {
    const { createServer } = await import('node:http');
    const { readFileSync, existsSync } = await import('node:fs');
    const akar = new URL('../contoh/', import.meta.url).pathname;
    const jenis = { html: 'text/html', css: 'text/css', js: 'text/javascript', json: 'application/json', webp: 'image/webp', svg: 'image/svg+xml', png: 'image/png', woff2: 'font/woff2' };
    const server = createServer((q, r) => { const f = akar + decodeURIComponent(q.url.split('?')[0].slice(1) || 'index.html'); if (!existsSync(f)) { r.writeHead(404).end(); console.log('  404', q.url); return; } r.writeHead(200, { 'content-type': jenis[f.split('.').pop()] ?? 'text/plain' }).end(readFileSync(f)); }).listen(4100);
    for (const [n, device] of [['hp', { viewport: { width: 390, height: 760 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }], ['laptop', { viewport: { width: 1280, height: 860 } }]]) {
      const ctx = await browser.newContext({ ...device, locale: 'id-ID' }); const page = await ctx.newPage();
      page.on('pageerror', e => console.log('  galat contoh', String(e))); page.on('console', m => { if (m.type() === 'error') console.log('  konsol', m.text()); });
      await page.goto('http://127.0.0.1:4100/'); const f = page.frameLocator('#app');
      const foto = async (k, ms = 700) => { await page.waitForTimeout(ms); await page.screenshot({ path: `${OUT}/c-${n}-${k}.png` }); };
      const nav = f.getByRole('navigation', { name: 'Navigasi utama' });
      await foto('1-beranda', 2500);
      console.log('  bergerak', await f.locator('.ag-app').first().evaluate(() => document.getAnimations().filter(x => /agb-/.test(x.animationName ?? '') && x.playState === 'running').length));
      await nav.getByText('Profil', { exact: true }).click(); await page.waitForTimeout(90);
      console.log('  meluncur', await f.locator('#bar').evaluate(() => document.getAnimations().filter(x => x.effect?.target?.closest?.('.ag-dock') && !x.animationName).length));
      await foto('2-profil', 1200);
      await nav.getByText('Dompet', { exact: true }).click(); await foto('3-dompet', 1200);
      await nav.getByText('Polis', { exact: true }).click(); await foto('4-polis', 1200);
      await nav.getByRole('button', { name: /^(Jual|Buat)$/ }).click(); await foto('5-stnk', 1500); await f.locator('.ag-app button').first().click(); await foto('5b-kembali', 900);
      if (!(await nav.isVisible())) console.log('  nav tidak tampil setelah kembali');
      await page.locator('#acak').click(); await foto('6-acak', 1500);
      await f.locator('.agb-promo__card').first().click(); await foto('7-poster', 1800); await f.getByRole('button', { name: 'Ganti gaya' }).click(); await foto('8-ganti', 1300); await f.getByRole('button', { name: 'Tutup' }).click();
      await page.locator('#baru').check({ force: true }); await foto('9-baru', 1200);
      await f.locator('.agb-start').evaluate(e => e.scrollIntoView({ block: 'center' })); await foto('10-kartu', 500);
      await page.locator('#malam').check({ force: true }); await page.locator('#gelap').check({ force: true }); await f.locator('body').evaluate(() => scrollTo(0, 0)); await foto('11-malam', 900);
      await f.locator('body').evaluate(() => scrollTo(0, document.documentElement.scrollHeight)); await foto('12-ujung', 700);
      console.log('  lebar', await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]), await f.locator('body').evaluate(() => [document.documentElement.scrollWidth, innerWidth]));
      await ctx.close();
    }
    server.closeAllConnections(); server.close();
  },
  async contoh() {
    const { createServer } = await import('node:http');
    const { readFileSync, existsSync } = await import('node:fs');
    const akar = new URL('../contoh/', import.meta.url).pathname;
    const jenis = { html: 'text/html', css: 'text/css', js: 'text/javascript', json: 'application/json', webp: 'image/webp', svg: 'image/svg+xml', woff2: 'font/woff2' };
    const server = createServer((q, r) => { const f = akar + decodeURIComponent(q.url.split('?')[0].slice(1) || 'index.html'); if (!existsSync(f)) { r.writeHead(404).end(); console.log('  404', q.url); return; } r.writeHead(200, { 'content-type': jenis[f.split('.').pop()] ?? 'text/plain' }).end(readFileSync(f)); }).listen(4100);
    for (const [n, device] of [['hp', { viewport: { width: 390, height: 760 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }], ['laptop', { viewport: { width: 1280, height: 860 } }]]) {
      const ctx = await browser.newContext({ ...device, locale: 'id-ID' }); const page = await ctx.newPage();
      page.on('pageerror', e => console.log('  galat contoh', String(e))); page.on('console', m => { if (m.type() === 'error') console.log('  konsol', m.text()); });
      await page.goto('http://127.0.0.1:4100/'); const f = page.frameLocator('#app');
      const foto = async (k, ms = 700) => { await page.waitForTimeout(ms); await page.screenshot({ path: `${OUT}/c-${n}-${k}.png` }); };
      await foto('1-muat', 500); await foto('2-beranda', 1500);
      await f.getByRole('tab', { name: 'Menu cepat' }).click(); await foto('3-menu');
      await f.getByRole('navigation', { name: 'Navigasi utama' }).getByText('Dompet', { exact: true }).click(); await foto('4-komisi', 2200);
      await f.getByRole('navigation', { name: 'Bagian Dompet' }).getByText('Tarik dana', { exact: true }).click(); await foto('5-dompet', 2200);
      await f.getByRole('navigation', { name: 'Navigasi utama' }).getByText('Profil', { exact: true }).click(); await foto('6-profil', 2200);
      await f.getByRole('navigation', { name: 'Navigasi utama' }).getByRole('button', { name: /^(Jual|Buat)$/ }).click(); await foto('7-stnk', 2600);
      await f.getByRole('button', { name: /Buka kamera/ }).click(); await foto('8-pindai', 900); await page.waitForTimeout(2500); await foto('9-selesai', 300);
      await page.locator('#sore').check({ force: true }); await f.locator('.ag-topbar button').first().click(); await foto('10-sore', 1500); await page.locator('#malam').check({ force: true }); await foto('11-malam', 900); await page.locator('#gelap').check({ force: true }); await foto('12-gelap', 900); await page.locator('#muat').click(); await foto('13-muat', 500);
      await ctx.close();
    }
    server.closeAllConnections(); server.close();
  },
  // Kelancaran gulir dengan CPU diperlambat 6 kali, dan berat gambar yang diunduh Beranda.
  async cepat(open) {
    for (const [tab] of [['Beranda'], ['Dompet'], ['Profil']]) {
      const { page, ctx } = await agent(open, '', { device: ANDROID });
      if (tab !== 'Beranda') await ke(page, tab, 2500); else await page.waitForTimeout(1500);
      const cdp = await ctx.newCDPSession(page);
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
      const r = await page.evaluate(() => new Promise(done => {
        const d = []; let last = performance.now(); const t0 = last; let y = 0; let dir = 6;
        const step = now => { d.push(now - last); last = now; y += dir; const max = document.documentElement.scrollHeight - innerHeight; if (y > Math.min(max, 700) || y < 0) dir = -dir; scrollTo(0, y); if (now - t0 < 4000) requestAnimationFrame(step); else { d.shift(); d.sort((a, b) => a - b); done({ bingkai: d.length, median: +d[d.length >> 1].toFixed(1), p95: +d[Math.floor(d.length * 0.95)].toFixed(1), terburuk: +d.at(-1).toFixed(1) }); } };
        requestAnimationFrame(step);
      }));
      const berat = await page.evaluate(() => performance.getEntriesByType('resource').filter(e => /\.(webp|png|svg|jpg)/.test(e.name)).reduce((t, e) => t + (e.encodedBodySize || 0), 0));
      console.log('cepat', tab, JSON.stringify(r), 'gambar KB', Math.round(berat / 1024));
      await ctx.close();
    }
  },
  // Salinan layar v2.98.0 untuk halaman contoh yang bisa diketuk.
  async v298Demo(open) {
    const snap = {};
    const grab = page => page.evaluate(() => document.querySelector('.ag-app').outerHTML);
    const KOSONG = { sp_website_config: [] };
    { const { page, ctx } = await agent(open, '', { hour: 9, tables: { ...NOL, ...KOSONG } }); await page.waitForTimeout(2600); snap.baru = await grab(page); await ctx.close(); }
    const { page } = await agent(open, '', { hour: 9, tables: KOSONG });
    await page.waitForTimeout(2000); snap.beranda = await grab(page);
    await page.getByRole('tab', { name: 'Menu cepat' }).click(); await page.waitForTimeout(900); snap.berandaMenu = await grab(page);
    await jsClick(page.locator('.agb-promo .agb-promo__card').first()); await page.getByRole('dialog').waitFor(); await page.waitForTimeout(1500);
    snap.lembar = await page.getByRole('dialog').evaluate(d => { let e = d; while (e.parentElement && e.parentElement !== document.body && !e.parentElement.matches('.ag-app, #root')) e = e.parentElement; return e.outerHTML; });
    await page.keyboard.press('Escape'); await page.waitForTimeout(800);
    await ke(page, 'Dompet', 2500); snap.komisi = await grab(page);
    await ke(page, 'Profil', 2500); snap.profil = await grab(page);
    await ke(page, 'Polis', 2500); snap.polis = await grab(page);
    await ke(page, 'Beranda', 2000);
    await page.getByRole('tab', { name: 'Produk' }).click(); await page.waitForTimeout(600);
    await page.getByText('Hitung cepat', { exact: true }).first().click();
    await page.getByRole('button', { name: /Tanpa STNK/ }).waitFor({ timeout: 45000 }); await page.waitForTimeout(4000); snap.stnk = await grab(page);
    const css = await page.evaluate(html => {
      const docs = html.flatMap(h => ['', 'dark'].map(c => { const d = new DOMParser().parseFromString(`<!doctype html><html class="${c}"><body><div id="root">${h}</div></body></html>`, 'text/html'); return d; }));
      const strip = x => x.replace(/::?(-webkit-[a-z-]+|-moz-[a-z-]+|before|after|hover|active|focus-visible|focus-within|focus|disabled|enabled|placeholder|selection|checked|marker|backdrop|root)(\([^)]*\))?/g, '').replace(/:not\(\)/g, '');
      const seen = new Map();
      const used = sel => { if (seen.has(sel)) return seen.get(sel); let ok; try { const q = strip(sel).trim(); ok = !q || docs.some(d => d.querySelector(q)); } catch { ok = true; } seen.set(sel, ok); return ok; };
      const walk = rules => [...rules].map(r => {
        if (r instanceof CSSStyleRule) return used(r.selectorText) ? r.cssText : '';
        if (r.cssRules && !(r instanceof CSSKeyframesRule)) { const inner = walk(r.cssRules); if (!inner) return ''; return `${r.cssText.slice(0, r.cssText.indexOf('{'))}{${inner}}`; }
        return r.cssText;
      }).filter(Boolean).join('\n');
      return [...document.styleSheets].map(x => { try { return walk(x.cssRules); } catch { return ''; } }).join('\n');
    }, Object.values(snap));
    writeFileSync(`${OUT}/demo.json`, JSON.stringify({ snap, css }));
    console.log('demo', Object.entries(snap).map(([k, v]) => `${k}:${v.length}`).join(' '), 'css:', css.length);
  },
  // Salinan layar jadi (HTML dan CSS yang terpakai) untuk halaman contoh yang bisa diketuk.
  async demo(open) {
    const snap = {};
    const grab = page => page.evaluate(() => document.querySelector('.ag-app').outerHTML);
    for (const [n, hash] of [['beranda', ''], ['komisi', '#komisi'], ['dompet', '#tarik-dana'], ['profil', '#profil']]) {
      const { page, ctx } = await open(`/agapps${hash}`, { role: 'AGENT', slow: 9000, hour: 12 });
      await dockOf(page).waitFor({ state: 'attached', timeout: 45000 });
      await page.waitForTimeout(1500);
      snap[`${n}-muat`] = await grab(page);
      await ctx.close();
    }
    const { page } = await agent(open, '', { hour: 12 });
    await page.waitForTimeout(1500);
    snap.beranda = await grab(page);
    await page.getByRole('tab', { name: 'Menu cepat' }).click(); await page.waitForTimeout(900);
    snap.berandaMenu = await grab(page);
    await ke(page, 'Dompet', 2500); snap.komisi = await grab(page);
    await page.getByRole('navigation', { name: 'Bagian Dompet' }).getByText('Tarik dana', { exact: true }).click(); await page.waitForTimeout(2500);
    snap.dompet = await grab(page);
    await ke(page, 'Profil', 2500); snap.profil = await grab(page);
    await ke(page, 'Polis', 2500); snap.polis = await grab(page);
    await ke(page, 'Beranda', 2000);
    await page.getByRole('tab', { name: 'Produk' }).click(); await page.waitForTimeout(600);
    await page.getByText('Hitung cepat', { exact: true }).first().click();
    await page.getByRole('button', { name: /Tanpa STNK/ }).waitFor({ timeout: 45000 }); await page.waitForTimeout(4000);
    snap.stnk = await grab(page);
    const css = await page.evaluate(html => {
      const docs = html.flatMap(h => ['', 'dark'].map(c => { const d = new DOMParser().parseFromString(`<!doctype html><html class="${c}"><body><div id="root">${h}</div></body></html>`, 'text/html'); return d; }));
      const strip = x => x.replace(/::?(-webkit-[a-z-]+|-moz-[a-z-]+|before|after|hover|active|focus-visible|focus-within|focus|disabled|enabled|placeholder|selection|checked|marker|backdrop|root)(\([^)]*\))?/g, '').replace(/:not\(\)/g, '');
      const seen = new Map();
      const used = sel => { if (seen.has(sel)) return seen.get(sel); let ok; try { const q = strip(sel).trim(); ok = !q || docs.some(d => d.querySelector(q)); } catch { ok = true; } seen.set(sel, ok); return ok; };
      const walk = rules => [...rules].map(r => {
        if (r instanceof CSSStyleRule) return used(r.selectorText) ? r.cssText : '';
        if (r.cssRules && !(r instanceof CSSKeyframesRule)) { const inner = walk(r.cssRules); if (!inner) return ''; return `${r.cssText.slice(0, r.cssText.indexOf('{'))}{${inner}}`; }
        return r.cssText;
      }).filter(Boolean).join('\n');
      return [...document.styleSheets].map(x => { try { return walk(x.cssRules); } catch { return ''; } }).join('\n');
    }, Object.values(snap));
    writeFileSync(`${OUT}/demo.json`, JSON.stringify({ snap, css }));
    console.log('demo', Object.entries(snap).map(([k, v]) => `${k}:${v.length}`).join(' '), 'css:', css.length);
  },
  async hari(open) {
    for (const [n, hour] of [['pagi', 7], ['siang', 12], ['sore', 16], ['malam', 20]]) {
      const { page, ctx } = await agent(open, '', { hour });
      await shot(page, `h-${n}-beranda`);
      if (n === 'malam') { await ke(page, 'Dompet'); await shot(page, 'h-malam-komisi'); await ke(page, 'Profil'); await shot(page, 'h-malam-profil'); }
      await ctx.close();
    }
  },
  async gelap(open) {
    const { page } = await agent(open, '', { dark: true, hour: 12 });
    await shot(page, 'g-beranda', { tall: true });
    await ke(page, 'Dompet'); await shot(page, 'g-komisi', { tall: true });
    await page.getByRole('navigation', { name: 'Bagian Dompet' }).getByText('Tarik dana', { exact: true }).click(); await page.waitForTimeout(1500);
    await shot(page, 'g-dompet', { tall: true });
    await ke(page, 'Profil'); await shot(page, 'g-profil', { tall: true });
  },
  async nol(open) {
    const { page } = await agent(open, '', { profile: { verified: false, trust_tier: 1 }, tables: NOL, actions: { get_my_orders: { data: [] }, get_my_clients: { data: [] }, get_my_wallet: { data: { balance: 0, pending: 0 } } }, hour: 12 });
    await shot(page, 'n-beranda', { tall: true });
    await ke(page, 'Dompet'); await shot(page, 'n-komisi', { tall: true });
    await page.getByRole('navigation', { name: 'Bagian Dompet' }).getByText('Tarik dana', { exact: true }).click(); await page.waitForTimeout(1500);
    await shot(page, 'n-dompet', { tall: true });
    await ke(page, 'Profil'); await shot(page, 'n-profil');
  },
  async besar(open) {
    for (const [tag, device] of [['320', KECIL], ['360', ANDROID], ['430', LEBAR]]) {
      const { page, ctx } = await agent(open, '', { device, profile: PANJANG, tables: BESAR, actions: { get_tier_definitions: { data: TIER } }, hour: 12 });
      await shot(page, `b${tag}-beranda`, { tall: true });
      await ke(page, 'Dompet'); await shot(page, `b${tag}-komisi`);
      await page.getByRole('navigation', { name: 'Bagian Dompet' }).getByText('Tarik dana', { exact: true }).click(); await page.waitForTimeout(1500);
      await shot(page, `b${tag}-dompet`);
      await ke(page, 'Profil'); await shot(page, `b${tag}-profil`, { tall: true });
      await ctx.close();
    }
  },
  async kerangka(open) {
    for (const [n, hash] of [['beranda', ''], ['komisi', '#komisi'], ['dompet', '#tarik-dana'], ['profil', '#profil'], ['polis', '#polis'], ['klien', '#klien'], ['klaim', '#klaim'], ['peringkat', '#peringkat'], ['notifikasi', '#notifikasi']]) {
      const { page, ctx } = await open(`/agapps${hash}`, { role: 'AGENT', slow: 9000, hour: 12 });
      await dockOf(page).waitFor({ state: 'attached', timeout: 45000 });
      await page.waitForTimeout(1500);
      await page.screenshot({ path: `${OUT}/k-${n}.png` }); console.log('shot k-' + n);
      await ctx.close();
    }
  },
  async gerak(open) {
    const { page } = await agent(open, '', { hour: 12 });
    await page.evaluate(() => { window.scrollTo(0, 190); for (const e of document.querySelectorAll('main, .overflow-y-auto')) e.scrollTo(0, 190); });
    await page.waitForTimeout(700); await page.screenshot({ path: `${OUT}/r-gulir.png` });
    await page.evaluate(() => { window.scrollTo(0, 0); for (const e of document.querySelectorAll('main, .overflow-y-auto')) e.scrollTo(0, 0); });
    await page.waitForTimeout(500);
    const box = await page.locator('.agb-action').nth(1).boundingBox();
    await page.mouse.move(box.x + 20, box.y + 20); await page.mouse.down(); await page.waitForTimeout(140);
    await page.screenshot({ path: `${OUT}/r-tekan.png` }); await page.mouse.up();
  },
  async sambutan(open) {
    for (const [w, h, d] of [[320, 568, 2], [360, 640, 3], [375, 667, 2], [390, 844, 3], [412, 915, 2.625], [430, 932, 3]]) {
      const { page, ctx } = await open('/agapps', { firstRun: true, device: { viewport: { width: w, height: h }, deviceScaleFactor: d, isMobile: true, hasTouch: true } });
      const box = page.getByTestId('agent-welcome');
      await box.waitFor({ timeout: 45000 });
      for (let n = 1; n <= 3; n += 1) {
        await box.getByRole('button', { name: `Layar ${n} dari 3` }).click();
        await page.waitForTimeout(1300);
        await page.screenshot({ path: `${OUT}/s${w}-${n}.png` });
      }
      if (w === 390) { await shot(page, 's390-kontras'); }
      await ctx.close();
    }
    const { page } = await open('/agapps', { firstRun: true, dark: true });
    await page.getByTestId('agent-welcome').waitFor({ timeout: 45000 });
    await shot(page, 's390-gelap');
  },
  async tur(open) {
    const agr = { data: { id: 'agr-new', agent_id: 'uji-AGENT', doc_version: 'v1.0-2026', accepted_at: iso(0) }, required: true, active_version: 'v1.0-2026' };
    for (const [w, h] of [[390, 844], [360, 640]]) {
      const { page, ctx } = await open('/agapps', { role: 'AGENT', seed: { SP_ONBOARDED_AGENT: null }, actions: { get_my_agreement: agr }, device: { viewport: { width: w, height: h }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } });
      const tour = page.getByRole('dialog');
      await tour.getByRole('heading').first().waitFor({ timeout: 45000 });
      for (let n = 1; n <= 4; n += 1) {
        await shot(page, `t${w}-${n}`);
        const go = tour.getByRole('button', { name: /^Lanjut/ });
        const later = tour.getByRole('button', { name: 'Nanti saja' });
        if (await go.isVisible().catch(() => false)) await go.click(); else if (await later.isVisible().catch(() => false)) await later.click(); else break;
        await page.waitForTimeout(500);
      }
      await ctx.close();
    }
  },
  async pembuka(open) { const { page } = await open('/agapps', { splash: true }); await page.locator('.sp-splash').waitFor({ timeout: 45000 }); await page.waitForTimeout(500); await page.screenshot({ path: `${OUT}/m00-pembuka.png` }); },
  async akun(open) {
    const { page } = await agent(open);
    await page.locator('.ag-topbar').getByRole('button', { name: 'Menu akun' }).click();
    await page.waitForTimeout(700);
    await shot(page, 'm15-laci-akun');
  },
  async menuLengkap(open) {
    const { page } = await agent(open);
    const more = page.locator('.ag-dock-more').first();
    if (await more.count()) { await jsClick(more); await page.waitForTimeout(700); }
    await shot(page, 'm16-menu-lengkap');
  },
  async klienBaru(open) {
    const { page } = await agent(open, '#klien');
    await jsClick(page.getByRole('button', { name: 'Tambah klien' }).first());
    await shot(page, 'm28-klien-lembar');
  },
  async klienDetail(open) { const { page } = await agent(open, '#klien'); await page.getByText('Siti Rahmawati').first().click(); await shot(page, 'm29-klien-detail'); },
  async profilSheet(open) {
    const { page } = await agent(open, '#profil');
    await page.waitForTimeout(1000);
    for (const [n, re] of [['sandi', /Ganti kata sandi|Ubah password|Ganti password/i], ['hapus', /Hapus akun/i]]) {
      const b = page.getByRole('button', { name: re }).first();
      if (await b.count()) { await jsClick(b); await shot(page, `m43-profil-${n}`); await page.reload({ waitUntil: 'domcontentloaded' }); await dockOf(page).waitFor({ state: 'attached', timeout: 45000 }); await page.waitForTimeout(1200); }
    }
  },
  async pathy(open) { const { page } = await agent(open); await jsClick(page.getByRole('button', { name: /Pathy/ }).first()); await page.waitForTimeout(900); await shot(page, 'm44-pathy'); },
  async endorsemen(open) { const { page } = await agent(open, '#endorsemen'); await page.waitForTimeout(700); await shot(page, 'm45-endorsemen'); },
  async jaringan(open) { const { page } = await agent(open, '#jaringan'); await page.waitForTimeout(700); await shot(page, 'm46-jaringan'); },
  async kalkulator(open) {
    for (const [n, opts] of [['m47-kalkulator', {}], ['m47-kalkulator-gelap', { dark: true }], ['m47-kalkulator-320', { device: KECIL }]]) {
      const { page, ctx } = await open('/agapps#hitung-cepat', { role: 'AGENT', ...opts }); await page.getByRole('button', { name: /Tanpa STNK/ }).waitFor({ timeout: 45000 }); await page.waitForTimeout(3500); await shot(page, n, { tall: true }); await ctx.close();
    }
  },
  async gelapLembar(open) { const { page } = await agent(open, '#klien', { dark: true }); await jsClick(page.getByRole('button', { name: 'Tambah klien' }).first()); await shot(page, 'm48-gelap-lembar'); },
  async sandi(open) { const { page } = await agent(open, '#profil'); await page.waitForTimeout(1000); await buttons(page); const b = page.getByRole('button', { name: /sandi|password|PIN/i }).first(); if (await b.count()) { await jsClick(b); await shot(page, 'm49-sandi'); } },
  async pasang(open) { const { page } = await open('/agapps', { seed: {} }); await page.waitForTimeout(6000); await shot(page, 'm00-masuk-2'); },
  async perjanjian(open) {
    const { page } = await open('/agapps', { role: 'AGENT', seed: { sp_tc_accepted_ids: null }, actions: { get_my_agreement: { data: null, required: true, active_version: 'v1.0-2026' } } });
    await page.waitForTimeout(6000); await shot(page, 'm06-perjanjian');
  },
  async ujung(open) {
    const { page } = await agent(open);
    await dockOf(page).getByText(/^(Jual|Buat)$/).click();
    await page.getByRole('tab', { name: /Beli Polis/ }).first().click();
    await page.getByText('Kendaraan Roda 4', { exact: true }).first().click();
    const btn = page.getByRole('button', { name: /^Pilih Asuransi/ }).last();
    await btn.waitFor({ state: 'attached', timeout: 25000 });
    await pickOption(page, 'Pilih merek...', 'Toyota', true);
    await pickOption(page, 'Cari model...', 'ALL NEW AVANZA 1.3 E CVT');
    await page.locator('select').filter({ hasText: 'Pilih provinsi...' }).selectOption('DKI Jakarta');
    const where = () => btn.evaluate(e => { const r = e.getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom), layar: innerHeight, gulir: Math.round(scrollY), tinggi: document.documentElement.scrollHeight }; });
    console.log('  tombol di atas halaman', JSON.stringify(await where()));
    await page.mouse.move(195, 500);
    for (let i = 0; i < 12; i += 1) { await page.evaluate(() => { window.scrollBy(0, 600); for (const e of document.querySelectorAll('main, .overflow-y-auto')) e.scrollBy(0, 600); }); await page.waitForTimeout(120); }
    console.log('  tombol di ujung halaman', JSON.stringify(await where()));
    await shot(page, 'm52-langkah1-ujung');
  },
  async pengenalan(open) {
    const agr = { data: { id: 'agr-new', agent_id: 'uji-AGENT', doc_version: 'v1.0-2026', accepted_at: iso(0) }, required: true, active_version: 'v1.0-2026' };
    const { page } = await open('/agapps', { role: 'AGENT', seed: { SP_ONBOARDED_AGENT: null }, actions: { get_my_agreement: agr } });
    const tour = page.getByRole('dialog');
    await tour.getByRole('heading', { name: /Selamat datang/ }).waitFor({ timeout: 45000 });
    await shot(page, 'm01-pengenalan-1');
    await tour.getByRole('button', { name: /^Lanjut/ }).click();
    await shot(page, 'm02-pengenalan-2');
    await tour.getByRole('button', { name: /^Lanjut/ }).click();
    await shot(page, 'm03-pengenalan-3');
    const later = tour.getByRole('button', { name: 'Nanti saja' });
    if (await later.isVisible().catch(() => false)) { await later.click(); await shot(page, 'm04-pengenalan-4'); }
  },
  async masuk(open) {
    const { page } = await open('/agapps', {});
    await page.waitForTimeout(6000);
    await shot(page, 'm00-masuk', { tall: true });
    await buttons(page);
  },
  async pin(open) {
    const { page } = await open('/agapps', { role: 'AGENT', unlocked: false });
    await page.waitForTimeout(6000);
    await shot(page, 'm05-pin');
  },
  async beranda(open) {
    const { page } = await agent(open);
    await shot(page, 'm10-beranda', { tall: true });
    await dockOf(page).screenshot({ path: `${OUT}/detail-dock-beranda.png` });
    await page.locator('.ag-topbar').first().screenshot({ path: `${OUT}/detail-kepala.png` }).catch(() => {});
  },
  async berandaNotif(open) {
    const { page } = await agent(open, '#polis', { actions: { get_my_notifications: { data: [
      { id: 'nt1', agent_id: 'uji-AGENT', type: 'ORDER_UPDATE', title: 'Order disetujui', body: 'Order Siti Rahmawati disetujui asuransi.', read: false, created_at: iso(0.1) },
      { id: 'nt2', agent_id: 'uji-AGENT', type: 'COMMISSION_EARNED', title: 'Komisi masuk', body: 'Komisi Rp 1.752.300 masuk dompet.', read: false, created_at: iso(3) },
    ] } } });
    await shot(page, 'm14-lonceng');
    await page.locator('.ag-topbar').first().screenshot({ path: `${OUT}/detail-kepala.png` });
    await jsClick(page.getByRole('button', { name: /Notifikasi/i }).first());
    await shot(page, 'm42-notifikasi');
  },
  // Tahap 3 (v2.77.0): Dompet satu layar, klaim giliran siapa, kosong dan gagal muat.
  async t3Dompet(open) {
    const dompet = o => agent(open, '#komisi', { hour: 9, tables: UANG, ...o });
    const tab = async (page, name) => { await page.getByRole('tab', { name }).first().evaluate(e => e.click()); await page.waitForTimeout(500); };
    for (const [n, opts] of [['390', {}], ['320', { device: KECIL }], ['430', { device: LEBAR }], ['gelap', { dark: true }]]) {
      const { page, ctx } = await dompet(opts);
      await shot(page, `t3-dompet-${n}`, { tall: true });
      if (n === '390' || n === '320') {
        await tab(page, /^Komisi/); await shot(page, `t3-dompet-${n}-komisi`, { tall: true });
        await tab(page, /^Penarikan/); await shot(page, `t3-dompet-${n}-penarikan`, { tall: true });
      }
      if (n === '390') {
        await tab(page, /^Komisi/); await tab(page, 'Per produk'); await shot(page, 't3-dompet-390-produk', { tall: true });
        await jsClick(page.getByRole('button', { name: 'Kelola rekening pencairan' })); await shot(page, 't3-lembar-rekening');
        await page.keyboard.press('Escape'); await page.waitForTimeout(500);
        await jsClick(page.getByRole('button', { name: 'Koin SurePath' })); await shot(page, 't3-lembar-koin');
        await page.keyboard.press('Escape'); await page.waitForTimeout(500);
        await jsClick(page.getByRole('button', { name: 'Simulator komisi' })); await shot(page, 't3-lembar-simulator');
      }
      await ctx.close();
    }
    // Sinyal putus setelah Dompet pernah terbaca.
    const { page, ctx } = await dompet({});
    await page.waitForTimeout(800);
    await page.route('**/rest/v1/**', r => r.fulfill({ status: 500, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{"message":"uji"}' }));
    await dockOf(page).getByText('Profil', { exact: true }).click(); await page.waitForTimeout(1200);
    await dockOf(page).getByText('Dompet', { exact: true }).click(); await page.waitForTimeout(1800);
    await shot(page, 't3-dompet-putus', { tall: true });
    await ctx.close();
    const gagal = await dompet({ failRest: true }); await shot(gagal.page, 't3-dompet-gagal'); await gagal.ctx.close();
    for (const [n, opts] of [['390', {}], ['320', { device: KECIL }]]) {
      const kosong = await dompet({ tables: NOL, ...opts }); await shot(kosong.page, `t3-dompet-kosong-${n}`, { tall: true }); await kosong.ctx.close();
    }
    const besar = await dompet({ device: KECIL, tables: { ...UANG, sp_agent_wallets: [{ ...UANG.sp_agent_wallets[0], balance: 1234567890, total_earned: 98765432100 }] } });
    await shot(besar.page, 't3-dompet-besar'); await besar.ctx.close();
    const muat = await dompet({ slow: 9000 }); await shot(muat.page, 't3-dompet-memuat');
  },
  async t3Tarik(open) {
    for (const [n, opts] of [['390', {}], ['320', { device: KECIL }], ['kosong', { tables: NOL }], ['gagal', { failRest: true }]]) {
      const { page, ctx } = await agent(open, '#komisi', { hour: 9, tables: UANG, ...opts });
      await page.evaluate(() => { window.location.hash = 'tarik-dana'; }); await page.waitForTimeout(2000);
      await shot(page, `t3-tarik-${n}`, { tall: true });
      await ctx.close();
    }
  },
  async t3Klaim(open) {
    const klaim = o => open('/agapps#klaim', { role: 'AGENT', hour: 9, tables: { sp_claims: KLAIM }, actions: PENDAMPING, ...o }).then(async o2 => { await dockOf(o2.page).waitFor({ state: 'attached', timeout: 45000 }); await o2.page.waitForTimeout(1500); return o2; });
    for (const [n, opts] of [['390', {}], ['320', { device: KECIL }], ['gelap', { dark: true }]]) {
      const { page, ctx } = await klaim(opts);
      await shot(page, `t3-klaim-${n}`, { tall: true });
      await jsClick(page.getByRole('button', { name: 'Buka klaim ini' })); await page.waitForTimeout(900);
      await shot(page, `t3-klaim-${n}-rinci`, { tall: true });
      if (n === '390') {
        await page.keyboard.press('Escape'); await page.waitForTimeout(600);
        await jsClick(page.getByRole('button', { name: /Budi Santoso/ }).first()); await page.waitForTimeout(900);
        await shot(page, 't3-klaim-390-tim', { tall: true });
        await page.keyboard.press('Escape'); await page.waitForTimeout(600);
        await page.getByRole('tab', { name: /^Selesai/ }).evaluate(e => e.click()); await shot(page, 't3-klaim-390-selesai');
      }
      await ctx.close();
    }
    for (const [n, opts] of [['390', {}], ['320', { device: KECIL }]]) { const { page, ctx } = await klaim({ tables: { sp_claims: [] }, ...opts }); await shot(page, `t3-klaim-kosong-${n}`, { tall: true }); await ctx.close(); }
    const { page } = await klaim({ failRest: true }); await shot(page, 't3-klaim-gagal');
  },
  async t3Kosong(open) {
    const kosong = { tables: NOL, actions: { get_my_orders: { data: [] }, get_my_clients: { data: [] }, get_leaderboard: { data: [] }, get_my_notifications: { data: [] } }, hour: 9 };
    const gagal = { failRest: true, fail: ['get_my_orders', 'get_leaderboard', 'get_my_notifications'], hour: 9 };
    for (const [slug, id] of [['polis', 'policy'], ['klien', 'clients'], ['perpanjangan', 'renewals'], ['endorsemen', 'endorsements'], ['peringkat', 'leaderboard'], ['jaringan', 'network']]) {
      for (const [n, opts] of [['kosong', kosong], ['gagal', gagal], ['kosong-320', { ...kosong, device: KECIL }]]) {
        const { page, ctx } = await agent(open, `#${slug}`, opts);
        await page.locator(`[data-screen="${id}"]`).first().waitFor({ state: 'attached', timeout: 15000 }); await page.waitForTimeout(900);
        await shot(page, `t3-${slug}-${n}`, { tall: true });
        await ctx.close();
      }
    }
    for (const [n, opts] of [['kosong', kosong], ['gagal', gagal]]) {
      const { page, ctx } = await agent(open, '', opts);
      await jsClick(page.getByRole('button', { name: /Notifikasi/i }).first()); await shot(page, `t3-notif-${n}`); await ctx.close();
    }
    const { page } = await agent(open, '#klien', { hour: 9 });
    await page.getByPlaceholder('Cari klien…').fill('zzz'); await shot(page, 't3-klien-cari');
  },
  async t3Polis(open) {
    for (const [n, opts] of [['390', {}], ['320', { device: KECIL }], ['kosong', { tables: NOL, actions: { get_my_orders: { data: [] } } }]]) {
      const { page, ctx } = await agent(open, '#polis', { hour: 9, ...opts }); await page.waitForTimeout(800);
      await shot(page, `t3-polis-isi-${n}`, { tall: true }); await ctx.close();
    }
  },
  async t4Peringkat(open) {
    const kasus = [
      ['390', {}], ['320', { device: KECIL }], ['430', { device: LEBAR }], ['gelap', { dark: true, hour: 20 }],
      ['luar', { actions: { get_leaderboard: { data: PAPAN(10).map(r => (r.agent_id === 'uji-AGENT' ? { ...r, agent_id: 'lain' } : r)) } } }],
      ['satu', { actions: { get_leaderboard: { data: PAPAN(10).filter(r => r.agent_id === 'uji-AGENT') } } }],
      ['kosong', { actions: { get_leaderboard: { data: [] } } }],
      ['puncak', { profile: { tier: 'ELITE', agent_tier: 'ELITE' }, actions: { get_leaderboard: { data: PAPAN(10).map((r, i) => (i === 0 ? { ...r, agent_id: 'uji-AGENT' } : { ...r, agent_id: `x${i}` })) }, get_my_tier_progress: { data: { currentTier: TANGGA[2], nextTier: null, policiesCount: 41, totalPremium: 612_000_000 } } } }],
      ['panjang', { device: KECIL, actions: { get_leaderboard: { data: PAPAN(10).map((r, i) => ({ ...r, agent_name: i % 2 ? PANJANG.name : r.agent_name, total_commission: r.total_commission * 1000 })) } } }],
      ['gagal', { fail: ['get_leaderboard', 'get_my_tier_progress'] }],
    ];
    for (const [n, opts] of kasus) {
      const { page, ctx } = await agent(open, '#peringkat', { hour: 9, ...opts, actions: { ...AKSI4(), ...(opts.actions ?? {}) } });
      await page.waitForTimeout(1200);
      await shot(page, `t4-peringkat-${n}`, { tall: true }); await ctx.close();
    }
    const { page, ctx } = await open('/agapps#peringkat', { role: 'AGENT', hour: 9, slow: 2500, actions: AKSI4() });
    await dockOf(page).waitFor({ state: 'attached', timeout: 45000 });
    await page.locator('.agb-podium').waitFor({ timeout: 15000 }).catch(() => {});
    await shot(page, 't4-peringkat-memuat'); await ctx.close();
  },
  async t4Profil(open) {
    for (const [n, opts] of [['390', {}], ['320', { device: KECIL }], ['gelap', { dark: true, hour: 20 }], ['bintang', { profile: { tier: 'STAR', agent_tier: 'STAR' }, actions: { get_my_tier_progress: { data: { currentTier: TANGGA[1], nextTier: TANGGA[2], policiesCount: 26, totalPremium: 412_000_000 } } } }], ['gagal', { fail: ['get_my_tier_progress'] }]]) {
      const { page, ctx } = await agent(open, '#profil', { hour: 9, ...opts, actions: { ...AKSI4(), ...(opts.actions ?? {}) } });
      await page.waitForTimeout(1200);
      await shot(page, `t4-profil-${n}`, { tall: true });
      if (n === '390') {
        await page.getByRole('switch', { name: 'Mode gelap' }).scrollIntoViewIfNeeded(); await page.waitForTimeout(400); await shot(page, 't4-profil-tampilan');
        await page.getByRole('button', { name: 'Menu akun' }).first().click(); await page.waitForTimeout(700); await shot(page, 't4-laci-akun');
      }
      await ctx.close();
    }
  },
  async berandaGelap(open) { const { page } = await agent(open, '', { dark: true }); await shot(page, 'm11-beranda-gelap'); },
  // Tahap 2 (v2.76.0): Beranda dua wajah.
  async t2Beranda(open) {
    const DRAF = { data: [{ id: 'q1', agent_id: 'uji-AGENT', product_type: 'CAR', status: 'DRAFT', client_name: 'Budi Santoso', created_at: iso(1), updated_at: iso(1) }] };
    for (const [n, opts] of [['390', {}], ['320', { device: KECIL, profile: PANJANG }], ['430', { device: LEBAR }], ['gelap', { dark: true }]]) {
      const { page, ctx } = await agent(open, '', { hour: 9, actions: { get_my_quotes: DRAF }, ...opts });
      await shot(page, `t2-aktif-${n}`, { tall: true });
      if (n === '390') { await page.getByRole('tab', { name: 'Menu cepat' }).click(); await page.waitForTimeout(600); await page.evaluate(() => window.scrollTo(0, 380)); await shot(page, 't2-aktif-menu'); }
      await ctx.close();
    }
    const nol = { profile: { verified: false, trust_tier: 1, trust_can_order: true, tc_accepted: true, ktp: '3171011003900000' }, tables: NOL, actions: { get_my_orders: { data: [] }, get_my_clients: { data: [] }, get_my_wallet: { data: { balance: 0, pending: 0 } } }, hour: 9 };
    for (const [n, opts] of [['390', {}], ['320', { device: KECIL }], ['gelap', { dark: true }]]) {
      const { page, ctx } = await agent(open, '', { ...nol, ...opts });
      await shot(page, `t2-baru-${n}`, { tall: true });
      await ctx.close();
    }
    const belum = { ...nol, profile: { verified: false, trust_tier: 1, trust_can_order: false, phone: '', ktp: null }, actions: { ...nol.actions, get_my_account_trust: { data: { canOrder: false, reasons: ['PHONE_REQUIRED'], tier: 1 } } } };
    for (const [n, opts] of [['390', {}], ['320', { device: KECIL }]]) {
      const { page, ctx } = await agent(open, '', { ...belum, ...opts });
      await shot(page, `t2-belum-${n}`, { tall: true });
      const all = page.getByRole('button', { name: 'Lihat semua langkah' });
      if (await all.count()) { await all.first().click(); await shot(page, `t2-belum-${n}-semua`, { tall: true }); }
      await ctx.close();
    }
    const gagal = await agent(open, '', { failRest: true, fail: ['get_my_wallet', 'get_my_commissions', 'get_my_clients', 'get_my_notifications'], hour: 9 });
    await shot(gagal.page, 't2-gagal-muat');
  },
  // Pathy tidak lagi menutupi isi: Dompet, Polis, Profil, foto KTP.
  async t2Pathy(open) {
    const { page } = await agent(open, '', { hour: 9 });
    await jsClick(page.locator('.ag-topbar').getByRole('button', { name: 'Tanya Pathy' }));
    await shot(page, 't2-pathy-buka');
    await page.keyboard.press('Escape'); await page.waitForTimeout(500);
    for (const t of ['Dompet', 'Polis', 'Profil']) { await ke(page, t); await page.evaluate(() => { window.scrollTo(0, 99999); }); await shot(page, `t2-ujung-${t.toLowerCase()}`); }
    console.log('  peluncur mengambang:', await page.locator('.pathy-launcher, [data-pathy-launcher]').count());
  },
  async t2Jual390(open) { await jual(open, '390', {}, { semua: true }); },
  async t2Jual320(open) { await jual(open, '320', { device: KECIL }, {}); },
  async t2Jual430(open) { await jual(open, '430', { device: LEBAR }, {}); },
  async t2JualGelap(open) { await jual(open, 'gelap', { dark: true }, {}); },
  async t2JualGagal(open) { await jual(open, 'gagal', { fail: ['create_policy_order', 'create_order'] }, { gagal: true }); },
  async t2JualSembunyi(open) { await jual(open, 'sembunyi', {}, { sembunyi: true }); },
  async t2JualBeda(open) {
    const beda = [insurer('oona', 'OONA Insurance', 'OONA', 1), insurer('tugu', 'Asuransi Tugu Pratama Indonesia', 'TUGU', 2, { policy_cost: 35000, base_commission_rate: 0.2 }), insurer('zai', 'Zurich Asuransi Indonesia', 'ZAI', 3, { policy_cost: 75000 }), insurer('baru', 'Asuransi Contoh', 'CTH', 4, { max_vehicle_age_years: 1 })];
    await jual(open, 'beda', { actions: { list_purchasable_insurer_products: { data: beda } } }, { sampaiAsuransi: true });
  },
  // STNK terbaca: fungsi OCR tidak memakai `action`, jadi jawabannya lewat kunci kosong.
  async t2Pindai(open) {
    const baca = { status: 'OK', confidence: 0.94, fields: { owner_name: 'BUDI SANTOSO', plate: 'B 1234 SPT', brand: 'TOYOTA', model: 'AVANZA 1.3 E CVT', color: 'PUTIH', year: '2023', vin: 'MHFAB8GS0M0123456', engine_no: '1NRF123456' } };
    const { page } = await agent(open, '#buat', { hour: 9, actions: { '': baca } });
    await bukaJual(page);
    await page.locator('input[type="file"][capture="environment"]').first().setInputFiles(new URL('./mobil.jpg', import.meta.url).pathname);
    await page.waitForTimeout(250); await page.screenshot({ path: `${OUT}/t2-pindai-baca.png` });
    await page.getByText('STNK terbaca').first().waitFor({ timeout: 15000 });
    await shot(page, 't2-pindai-terisi', { tall: true });
    const b = await agent(open, '#buat', { hour: 9 });
    await bukaJual(b.page);
    await b.page.locator('input[type="file"][capture="environment"]').first().setInputFiles(new URL('./mobil.jpg', import.meta.url).pathname);
    await b.page.getByRole('alert').waitFor({ timeout: 20000 });
    await shot(b.page, 't2-pindai-gagal', { tall: true });
  },
  // Pertanyaan Roland 25 Des: setelah STNK (atau tanpa STNK), apakah data
  // kendaraan muncul dulu, atau langsung ke pilih asuransi?
  async stnkAlur(open) {
    const foto = new URL('./mobil.jpg', import.meta.url).pathname;
    const baca = (fields, status = 'OK') => ({ status, confidence: 0.9, fields });
    const BAIK = { owner_name: 'BUDI SANTOSO', plate: 'B 1234 SPT', brand: 'TOYOTA', model: 'AVANZA 1.3 E CVT', color: 'PUTIH', year: '2019', vin: 'MHFAB8GS0M0123456', engine_no: '1NRF123456', cylinder_cc: '1329' };
    const isi = page => page.evaluate(() => [...document.querySelectorAll('main input:not([type=file]), main select, .ag-screen input:not([type=file]), .ag-screen select')].map(e => `${e.getAttribute('aria-label') || e.closest('div')?.querySelector('label')?.innerText || e.placeholder || e.name}=${e.value}`).filter((v, i, a) => a.indexOf(v) === i).join(' | '));
    const lapor = async (page, tag) => {
      const teks = await page.evaluate(() => document.body.innerText.replace(/\s+/g, ' '));
      console.log(`  [${tag}] isi:`, (await isi(page)).slice(0, 700));
      console.log(`  [${tag}] teks:`, teks.slice(0, 900));
      const b = page.getByRole('button', { name: /^Pilih Asuransi/ }).last();
      if (await b.count()) console.log(`  [${tag}] tombol Pilih Asuransi mati:`, await b.isDisabled());
    };
    const pindai = async (page, sel = 'input[type="file"][capture="environment"]') => { await page.locator(sel).first().setInputFiles(foto); };
    const jalur = async (tag, balasan, { siap, motor = false, putus = false, galeri = false } = {}) => {
      try {
        const o = await agent(open, '', { hour: 9, actions: { '': balasan } });
        if (putus) await o.page.route(/functions\/v1\/(stnk-ocr|ai-proxy)/, r => r.abort());
        if (motor) { await jsClick(o.page.getByRole('button', { name: 'Beli polis Motor' }).first()); await o.page.getByRole('button', { name: /isi data kendaraan sendiri/ }).waitFor({ timeout: 25000 }); }
        else await bukaJual(o.page);
        await pindai(o.page, galeri ? 'input[type="file"][accept="image/*"]:not([capture])' : undefined);
        await o.page.getByText(siap).first().waitFor({ timeout: 25000 });
        await shot(o.page, `st-${tag}`, { tall: true });
        await lapor(o.page, tag);
        return o;
      } catch (e) { console.log(`  [${tag}] GAGAL`, String(e).slice(0, 300)); return null; }
    };
    const baik = await jalur('1-baik', baca(BAIK), { siap: /STNK terbaca/ });
    if (baik) try {
      const { page } = baik;
      await jsClick(page.getByRole('button', { name: /^Pilih Asuransi/ }).last());
      await page.getByText('OONA Insurance').first().waitFor({ timeout: 15000 });
      await shot(page, 'st-1-baik-asuransi'); await lapor(page, '1-baik-asuransi');
      await page.getByText('OONA Insurance').first().click(); await page.waitForTimeout(500);
      await jsClick(page.getByRole('button', { name: /Lanjut ke Foto/ }).last()); await page.waitForTimeout(700);
      await shot(page, 'st-1-baik-foto', { tall: true }); await lapor(page, '1-baik-foto');
      await jsClick(page.getByRole('button', { name: /Kendaraan/ }).first()); await page.waitForTimeout(700);
      await shot(page, 'st-1-kembali'); await lapor(page, '1-kembali');
      // Foto ulang dengan STNK kedua yang hanya terbaca sebagian.
      await page.route(/functions\/v1\/(stnk-ocr|ai-proxy)/, r => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(baca({ brand: 'HONDA', model: 'BRIO SATYA', plate: 'L 4321 AB' }, 'PARTIAL')) }));
      await jsClick(page.getByRole('button', { name: 'Foto ulang' }).first()); await page.waitForTimeout(500);
      await pindai(page); await page.getByText(/STNK terbaca/).first().waitFor({ timeout: 25000 });
      await shot(page, 'st-1-stnk-kedua', { tall: true }); await lapor(page, '1-stnk-kedua');
    } catch (e) { console.log('  [1-baik lanjutan] GAGAL', String(e).slice(0, 300)); }
    await jalur('1-tipe-tak-ada', baca({ ...BAIK, model: 'AVANZA 1.3 G MT' }), { siap: /STNK terbaca/ });
    await jalur('2-tanpa-merek', baca({ plate: 'B1234SPT', model: 'AVANZA', color: 'PUTIH' }, 'PARTIAL'), { siap: /STNK terbaca/ });
    await jalur('2-tipe-umum', baca({ ...BAIK, model: 'AVANZA', year: '' }, 'PARTIAL'), { siap: /STNK terbaca/ });
    await jalur('2-tipe-asing', baca({ ...BAIK, model: 'KIJANG LGX', year: '2003' }, 'PARTIAL'), { siap: /STNK terbaca/ });
    await jalur('2-tahun-salah', baca({ ...BAIK, year: '2O19' }), { siap: /STNK terbaca/ });
    await jalur('3-bukan-stnk', baca({}, 'UNCLEAR'), { siap: /belum terbaca/ });
    await jalur('3-kosong-ok', baca({}, 'OK'), { siap: /STNK terbaca|belum terbaca/ });
    await jalur('3-putus', null, { siap: /belum terbaca|gagal/, putus: true });
    await jalur('5-galeri', baca(BAIK), { siap: /STNK terbaca/, galeri: true });
    await jalur('6-motor', baca({ owner_name: 'SITI', plate: 'D 2345 ABC', brand: 'YAMAHA', model: 'NMAX 155', year: '2022', vin: 'MH3SG3190NK123456', engine_no: 'G3E4E123456' }), { siap: /STNK terbaca/, motor: true });
    await jalur('6-motor-di-mobil', baca({ owner_name: 'SITI', plate: 'D 2345 ABC', brand: 'HONDA', model: 'BEAT CBS', chassis_type: 'SEPEDA MOTOR', year: '2022', vin: 'MH1JM9110NK123456', engine_no: 'JM91E1234567' }), { siap: /STNK terbaca/ });
    try {
      const { page } = await agent(open, '', { hour: 9 });
      await bukaJual(page);
      await page.getByRole('button', { name: /isi data kendaraan sendiri/ }).click();
      await page.getByRole('button', { name: /^Pilih Asuransi/ }).last().waitFor({ state: 'attached', timeout: 25000 });
      await shot(page, 'st-4-manual', { tall: true }); await lapor(page, '4-manual');
      await page.locator('select').filter({ hasText: 'Pilih provinsi...' }).selectOption('DKI Jakarta');
      await page.getByPlaceholder('0').first().fill('212800000');
      await page.waitForTimeout(400); await shot(page, 'st-4-manual-tanpa-merek'); await lapor(page, '4-manual-tanpa-merek');
    } catch (e) { console.log('  [4-manual] GAGAL', String(e).slice(0, 300)); }
    for (const [tag, b] of [['7-hitung-baik', baca(BAIK)], ['7-hitung-sebagian', baca({ brand: 'TOYOTA', model: 'AVANZA', plate: 'B1234SPT' }, 'PARTIAL')]]) {
      try {
        const { page } = await agent(open, '', { hour: 9, actions: { '': b } });
        await page.getByText('Hitung cepat', { exact: true }).first().click();
        await page.waitForTimeout(1500);
        await pindai(page);
        await page.waitForTimeout(4000);
        await shot(page, `st-${tag}`, { tall: true }); await lapor(page, tag);
      } catch (e) { console.log(`  [${tag}] GAGAL`, String(e).slice(0, 300)); }
    }
  },
  async t2Motor(open) {
    const { page } = await agent(open, '', { hour: 9 });
    await jsClick(page.getByRole('button', { name: 'Beli polis Motor' }).first());
    await page.getByRole('button', { name: /isi data kendaraan sendiri/ }).waitFor({ timeout: 25000 });
    await shot(page, 't2-motor-pindai');
    await page.getByRole('button', { name: /isi data kendaraan sendiri/ }).click();
    await shot(page, 't2-motor-form', { tall: true });
  },
  async mitraBaru(open) {
    const { page } = await agent(open, '', { profile: { verified: false, trust_tier: 1 } });
    await shot(page, 'm12-mitra-baru', { tall: true });
  },
  async gagalMuat(open) {
    const { page } = await agent(open, '', { failRest: true, fail: ['get_my_wallet', 'get_my_commissions', 'get_my_clients', 'get_my_notifications'] });
    await shot(page, 'm13-gagal-muat');
  },
  async polis(open) {
    const { page } = await agent(open);
    await dockOf(page).getByText('Polis', { exact: true }).click();
    await page.waitForTimeout(1500);
    await shot(page, 'm20-polis', { tall: true });
    for (const [tag, who] of [['belum-terbit', 'Siti Rahmawati']]) {
      await page.getByText(who).first().click();
      await shot(page, `m21-order-${tag}`, { tall: true });
      const pay = page.getByText(/Tagihan Premi/i).first();
      if (await pay.count()) { await pay.scrollIntoViewIfNeeded().catch(() => {}); await shot(page, `m22-order-${tag}-tagihan`); }
    }
  },
  async klaim(open) {
    const { page } = await agent(open, '#klaim');
    await shot(page, 'm23-klaim');
    await jsClick(page.getByRole('button', { name: /Lapor klaim baru/i }).first());
    await shot(page, 'm24-klaim-lembar');
  },
  async perpanjangan(open) {
    const { page } = await agent(open, '#perpanjangan');
    await page.waitForTimeout(800);
    await shot(page, 'm25-perpanjangan');
    await page.locator('main').getByRole('button', { name: /^Perpanjang$/ }).last().click();
    await page.waitForTimeout(1200);
    await shot(page, 'm26-perpanjang-lembar', { tall: true });
  },
  async klien(open) { const { page } = await agent(open, '#klien'); await shot(page, 'm27-klien', { tall: true }); },
  async dompet(open) {
    const { page } = await agent(open);
    await dockOf(page).getByText('Dompet', { exact: true }).click();
    await page.waitForTimeout(1500);
    await shot(page, 'm30-komisi', { tall: true });
    await page.getByRole('navigation', { name: 'Bagian Dompet' }).getByText('Tarik dana', { exact: true }).click();
    await page.waitForTimeout(1500);
    await shot(page, 'm31-dompet', { tall: true });
    await jsClick(page.getByRole('button', { name: /^Tarik/ }).last());
    await page.waitForTimeout(800);
    await buttons(page);
    await page.getByPlaceholder('0').first().fill('500000');
    await page.getByLabel('Bank', { exact: true }).selectOption({ index: 1 }).catch(e => console.log('  bank', e.message.split('\n')[0]));
    await page.getByLabel('Nomor rekening').fill('0000000000').catch(() => {});
    await page.getByLabel('Nama pemilik rekening').fill('Rina Prasetyawati').catch(() => {});
    await shot(page, 'm32-tarik', { tall: true });
    const hold = page.getByRole('button', { name: /^Tahan untuk tarik dana/ });
    await hold.scrollIntoViewIfNeeded();
    const bx = await hold.boundingBox();
    // Dock bisa menutupi tombol, jadi tahan lewat event penunjuk langsung di tombolnya.
    await hold.dispatchEvent('pointerdown', { pointerId: 1, pointerType: 'touch', isPrimary: true, button: 0, clientX: bx.x + 40, clientY: bx.y + 20 });
    await page.waitForTimeout(1400);
    await hold.dispatchEvent('pointerup', { pointerId: 1, pointerType: 'touch', isPrimary: true, button: 0 }).catch(() => {});
    const agree = page.getByText(/Saya membaca dan menyetujui/).first();
    await agree.waitFor({ state: 'attached', timeout: 8000 });
    await shot(page, 'm33-tarik-syarat');
    await page.getByRole('checkbox').last().evaluate(e => e.click());
    await page.waitForTimeout(300);
    await jsClick(page.getByRole('button', { name: 'Lanjut', exact: true }).last());
    await shot(page, 'm34-tarik-pin');
  },
  async profil(open) {
    const { page } = await agent(open);
    await dockOf(page).getByText('Profil', { exact: true }).click();
    await page.waitForTimeout(1500);
    await shot(page, 'm40-profil', { tall: true });
  },
  async peringkat(open) { const { page } = await agent(open, '#peringkat'); await shot(page, 'm41-peringkat'); },
  async beliMobil(open) {
    const { page, sent } = await agent(open);
    await dockOf(page).getByText(/^(Jual|Buat)$/).click();
    await shot(page, 'm50-buat');
    await page.getByRole('tab', { name: /Beli Polis/ }).first().click();
    await shot(page, 'm51-pilih-produk');
    await page.getByText('Kendaraan Roda 4', { exact: true }).first().click();
    await page.getByRole('button', { name: /^Pilih Asuransi/ }).last().waitFor({ state: 'attached', timeout: 25000 });
    await shot(page, 'm52-langkah1', { tall: true });
    await pickOption(page, 'Pilih merek...', 'Toyota', true);
    await pickOption(page, 'Cari model...', 'ALL NEW AVANZA 1.3 E CVT');
    await page.locator('select').filter({ hasText: 'Pilih provinsi...' }).selectOption('DKI Jakarta');
    const up = page.getByPlaceholder('0').first();
    if (!(await up.inputValue().catch(() => 'x'))) await up.fill('212800000');
    await page.evaluate(() => { document.activeElement?.blur(); window.scrollTo(0, 0); });
    await shot(page, 'm52-langkah1-terisi', { tall: true });
    await jsClick(page.getByRole('button', { name: /Pilih Asuransi/ }).last());
    await page.getByText('OONA Insurance').first().waitFor({ timeout: 15000 });
    await page.getByText('OONA Insurance').first().click();
    await page.waitForTimeout(600);
    await page.evaluate(() => window.scrollTo(0, 0));
    await shot(page, 'm53-langkah2', { tall: true });
    await jsClick(page.getByRole('button', { name: /Lanjut ke Foto/ }).last());
    await page.waitForTimeout(500);
    const chassis = page.getByPlaceholder('MHF...');
    if (await chassis.isVisible().catch(() => false)) {
      await pickOption(page, 'Kode', 'B', true);
      await page.getByPlaceholder('1234', { exact: true }).fill('1234'); await page.getByPlaceholder('XYZ').fill('SPT');
      await chassis.fill('MHFAB8GS0M0123456'); await page.getByPlaceholder('Hitam, Putih, dll').fill('Putih');
      await page.locator('input[data-field="engine"], input[placeholder="..."]').first().fill('1NRF123456');
    }
    const file = new URL('./mobil.jpg', import.meta.url).pathname;
    for (let i = 0; i < 5; i += 1) { await page.locator('input[type="file"][accept="image/*"]').first().setInputFiles(file); await page.waitForTimeout(450); }
    await page.waitForTimeout(1800);
    await shot(page, 'm54-langkah3', { tall: true });
    await page.getByRole('button', { name: /Isi Data Nasabah|Review Manual/ }).last().click({ timeout: 15000 });
    await page.waitForTimeout(700);
    await patch(page, ['name', 'phone', 'ktp'], { name: 'Budi Santoso', phone: '081300000001', ktp: '3171011003900000' });
    await patch(page, ['email', 'birthDate', 'occupation', 'postalCode'], { email: 'budi@contoh.id', birthDate: '1990-03-10', occupation: 'Karyawan Swasta', address: 'Jl. Contoh No. 1', city: 'Jakarta Selatan', postalCode: '12000' });
    await patch(page, ['private_use', 'info_true'], { private_use: true, not_ride_hailing_or_rental: true, no_existing_damage: true, no_running_claims: true, info_true: true });
    await shot(page, 'm55-langkah4', { tall: true });
    await buttons(page);
    await jsClick(page.getByRole('button', { name: /^Ajukan SPPA|^Kirim Order|^Buat Order/ }).last());
    await page.waitForTimeout(3500);
    await shot(page, 'm56-langkah5', { tall: true });
    console.log('  aksi:', [...sent].join(' '));
  },
};

// Pemanasan: kompilasi pertama Vite lama.
try { const { page, ctx } = await open('/agapps', { role: 'AGENT' }); await page.waitForTimeout(12000); await ctx.close(); } catch (e) { console.log('warmup', e.message); }
const queue = Object.entries(scenes).filter(([n]) => !only.length || only.includes(n));
await Promise.all([0, 1, 2].map(async () => {
  for (let job = queue.shift(); job; job = queue.shift()) {
    const [name, run] = job;
    const mine = [];
    const t0 = Date.now();
    try { await run((path, opts) => open(path, opts).then(o => { mine.push(o); return o; })); console.log(`OK ${name} ${Math.round((Date.now() - t0) / 1000)}s`); } catch (e) {
      console.log(`GAGAL ${name}: ${String(e.message).split('\n').slice(0, 6).join(' | ')}`);
      const p = mine.at(-1)?.page;
      if (p) { await p.screenshot({ path: `${OUT}/GAGAL-${name}.png` }).catch(() => {}); writeFileSync(`${OUT}/GAGAL-${name}.txt`, await p.evaluate(() => document.body.innerText).catch(() => '')); }
    }
    for (const o of mine) await o.ctx.close().catch(() => {});
  }
}));
await browser.close();
process.exit(0);
