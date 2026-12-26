// Foto layar satu versi aplikasi dengan data contoh. Semua permintaan ke luar
// localhost dijawab di sini atau diputus; tidak ada backend sungguhan.
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
const TJ = JSON.parse(readFileSync(new URL('./tameng.json', import.meta.url), 'utf8'));
const { chromium, webkit } = createRequire(`${process.cwd()}/package.json`)('playwright');
const MESIN = process.env.MESIN === 'webkit' ? webkit : chromium;
const OUT = process.env.OUT;
const BASE = process.env.BASE || 'http://127.0.0.1:3000';
// Saat memeriksa yang tayang, hanya berkas statis situsnya (GET) yang boleh diambil. API-nya tetap dijawab di sini.
const SITUS = process.env.BASE ? new URL(BASE).hostname : null;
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
const browser = await MESIN.launch();
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const DESK = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1.5 };

async function open(path, { role, device = PHONE, profile = {}, dark = false, fail = [], failRest = false, seed = {}, unlocked = true, actions = {}, splash = false, firstRun = false, tables = {}, slow = 0, hour = null } = {}) {
  const ctx = await browser.newContext({ ...device, locale: 'id-ID', timezoneId: 'Asia/Jakarta', serviceWorkers: 'block' });
  const page = await ctx.newPage();
  const sent = new Set();
  const user = role ? { ...person(role), ...profile } : null;
  const json = (status, body) => ({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(body) });
  // Hanya huruf publik Google yang boleh diambil dari luar; sisanya diputus.
  await page.route(u => !/^(127\.0\.0\.1|localhost)$/.test(u.hostname), r => ((SITUS && new URL(r.request().url()).hostname === SITUS && r.request().method() === 'GET') || /^fonts\.(googleapis|gstatic)\.com$/.test(new URL(r.request().url()).hostname) ? r.continue() : r.abort()));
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
    if (table === 'sp_users') return r.fulfill(json(200, single ? { ...user, tc_accepted: true, pin_configured: true } : [{ ...user, tc_accepted: true }]));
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
    if (!u) { if (!asGuest) sessionStorage.setItem('SUREPATH_INSURER_TOKEN', 'uji-token'); return; }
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
/* Tameng Jalan: masuk lewat kartu Beranda, jawab lewat tombolnya. */
async function masukGame(open, { simpanan, ...o }) {
  const seed = simpanan === undefined ? {} : { 'surepath:agent-game:tameng:uji-AGENT': JSON.stringify({ version: 1, best: 1240, calm: false, trip: TJ.simpanan[simpanan] }) };
  const r = await agent(open, '', { hour: 9, seed, ...o });
  await r.page.getByRole('button', { name: 'Game', exact: true }).first().click(); await r.page.getByRole('button', { name: /^Tameng Jalan/ }).click(); await r.page.locator('.agg-note').waitFor({ timeout: 8000 }); await r.page.waitForTimeout(700);
  return r;
}
async function jawabTj(page, benar) {
  const teks = (await page.locator('.agg-case > p').innerText()).trim(); const jawab = TJ.kasus[teks]; if (!jawab) throw new Error(`kasus tidak dikenal: ${teks}`);
  const tombol = page.locator('.agg-shields > button:not(:disabled)'); const nama = await tombol.locator('b').allInnerTexts();
  const pilih = benar ? TJ.nama[jawab] : nama.find(n => n !== TJ.nama[jawab]); await tombol.nth(nama.indexOf(pilih)).click({ timeout: 4000, force: true });
}
/** Foto tanpa jeda, untuk gerak yang sebentar. */
const cepat = async (page, name) => { await page.screenshot({ path: `${OUT}/${name}.png` }); console.log('shot', name); };
/* Catur dan Juragan Jalur: simpanan contoh dan pemeriksaan ukuran. */
const PAPAN_TEKS = JSON.parse(readFileSync(new URL('./papan.json', import.meta.url), 'utf8'));
const simpan = (game, mode, teks, o = {}) => ({ id: 'contoh01', mode, level: 'sedang', me: 0, text: PAPAN_TEKS[teks], sent: false, ...o, game });
const benihPapan = list => Object.fromEntries(['catur', 'juragan'].map(g => [`surepath:agent-game:${g}:uji-AGENT`, JSON.stringify({ version: 1, matches: list.filter(m => m.game === g).map(({ game, ...m }) => m) })]));
async function papan(open, hash, list = [], o = {}) {
  const r = await open(`/agapps${hash}`, { role: 'AGENT', hour: 9, seed: benihPapan(list), ...o });
  await r.page.locator(hash === '#game' ? '.agm-hub' : '.agm').waitFor({ timeout: 45000 }); await r.page.waitForTimeout(1300);
  return r;
}
/** Tautan sah untuk contoh, dengan pemeriksa yang sama seperti di link.ts. */
function tautan(kode, teks, extra = '', id = 'contoh01') {
  const head = `${kode}${extra}-${id}-${teks}`; let h = 0x811c9dc5;
  for (let i = 0; i < head.length; i += 1) h = Math.imul(h ^ head.charCodeAt(i), 0x01000193) >>> 0;
  return `#main-${head}-${(h % 1296).toString(36).padStart(2, '0')}`;
}
const ukur = async (page, nama) => console.log('  ukur', nama, JSON.stringify(await page.evaluate(() => {
  const b = s => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom].map(Math.round); };
  const luber = [...document.querySelectorAll('.agm *, .agm-hub *')].filter(e => !e.closest('.agm-hills, .agm-hubscene, .agm-map, .agm-board') && !e.matches('.agm-person__taken') && getComputedStyle(e).display !== 'inline' && (e.scrollWidth > e.clientWidth + 1)).map(e => e.className || e.tagName);
  const keluar = [...document.querySelectorAll('.agm button, .agm-hub button')].filter(e => { const r = e.getBoundingClientRect(); return r.width && (r.left < -1 || r.right > innerWidth + 1); }).length;
  const kecil = [...document.querySelectorAll('.agm button:not(.agm-square):not(.agm-goal), .agm-hub button')].filter(e => { const r = e.getBoundingClientRect(); return r.width && (r.height < 43.5 || r.width < 43.5); }).map(e => `${e.className || e.innerText}:${Math.round(e.getBoundingClientRect().height)}`);
  return { layar: [innerWidth, innerHeight], gulir: document.scrollingElement.scrollHeight - innerHeight, isi: document.querySelector('.agm') ? document.querySelector('.agm').scrollHeight - document.querySelector('.agm').clientHeight : null, papan: b('.agm-board') ?? b('.agm-map'), bawah: b('.agm-tools') ?? b('.agm-deck'), kepala: b('.agm-head'), luber: [...new Set(luber)], keluar, kecil: [...new Set(kecil)] };
})));
/* Game ringan di aplikasi asli. */
const RINGAN = [['Kuis Puncak', 'kuis'], ['Cari Beda', 'beda'], ['Tebak Kata', 'kata'], ['Tumpuk Balok', 'tumpuk'], ['Tegel Jadul', 'tegel'], ['Ular Kebun', 'ular'], ['Congklak', 'congklak'], ['Catur', 'catur']];
async function ringan(open, hash, o = {}) {
  const r = await open(`/agapps${hash}`, { role: 'AGENT', hour: 9, ...o });
  await r.page.locator('.agg').waitFor({ timeout: 45000 }); await r.page.waitForTimeout(1000); return r;
}
const bar = page => page.evaluate(() => { const e = document.querySelector('.ag-topbar'); const c = getComputedStyle(e); return JSON.stringify([c.backgroundColor, c.color, e.dataset, scrollY, document.documentElement.style.getPropertyValue('--ag-hero')]); });
const ukurGr = async (page, nama) => console.log('  ukur', nama, JSON.stringify(await page.evaluate(() => {
  const d = document.scrollingElement; const lihat = e => { const r = e.getBoundingClientRect(); return r.width > 0 ? r : null; };
  const luar = [...document.querySelectorAll('.agg button, .agg h2, .agr__pic, .agg p, .agj-box, .agj-board')].filter(e => { const r = lihat(e); return r && (r.right > innerWidth + 1 || r.left < -1 || r.bottom > innerHeight + 1); }).map(e => (e.textContent || '').slice(0, 14));
  const kecil = [...document.querySelectorAll('.agg button:not(:disabled), .agm-hub button')].filter(e => { const r = lihat(e); return r && (r.width < 28 || r.height < 40); }).map(e => `${(e.textContent || '').slice(0, 10)} ${Math.round(lihat(e).width)}x${Math.round(lihat(e).height)}`);
  const potong = [...document.querySelectorAll('.agr button, .agr h2, .agr p, .agm-tile *')].filter(e => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline').map(e => (e.textContent || '').slice(0, 20));
  return { layar: [innerWidth, innerHeight], gulirY: d.scrollHeight - innerHeight, gulirX: d.scrollWidth - innerWidth, luar, kecil, potong };
})));
const keadaan = (page, sel, kunci) => page.evaluate(([q, k]) => { let n = document.querySelector(q); n = n[Object.keys(n).find(x => x.startsWith('__reactFiber'))]; while (n) { let h = n.memoizedState; while (h) { if (h.memoizedState?.[k]) return h.memoizedState[k]; h = h.next; } n = n.return; } return null; }, [sel, kunci]);
const taruh = (page, meleset = 0) => page.evaluate(async off => {
  let n = document.querySelector('.agr-tumpuk'); n = n[Object.keys(n).find(x => x.startsWith('__reactFiber'))]; let tower, clock; while (n && !clock) { let h = n.memoizedState; while (h) { const v = h.memoizedState?.current; if (v?.slabs) tower = h.memoizedState; else if (tower && typeof v === 'number' && !clock) clock = h.memoizedState; h = h.next; } n = n.return; }
  const lv = tower.current.slabs.length - 1, top = tower.current.slabs[lv], sp = Math.min(1.15, .42 + lv * .016), reach = .5 + top.w / 2 - .06, per = 4 * reach / sp;
  const at = t => { const q = ((t / per) % 1 + 1) % 1; const w = q < .5 ? -1 + 4 * q : 3 - 4 * q; return .5 + (lv % 2 ? -w : w) * reach; };
  for (let i = 0; i < 600; i += 1) { await new Promise(requestAnimationFrame); if (Math.abs(at(clock.current) - top.x) < .012 + off) break; }
  document.querySelector('.agr-tumpuk__field').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); return tower.current.slabs.length - 1;
}, meleset);
const petak = (page, nama) => page.locator(`.agm-square[aria-label^="${nama}"]`);
/** Ketukan sungguhan di papan (penunjuk, bukan klik buatan). */
const ketuk = async (page, nama) => { const b = await petak(page, nama).boundingBox(); await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2); };
const PANJANG = { name: 'Raden Ayu Kusumaningrum Wiryodiningrat Prasetyawati', tier: 'GOLD', agent_tier: 'GOLD' };
const ke = async (page, tab, wait = 1500) => { await dockOf(page).getByText(tab, { exact: true }).click(); await page.waitForTimeout(wait); };
const bukaJual = async page => {
  if (!(await page.getByRole('tab', { name: /Beli Polis/ }).count())) await dockOf(page).getByText(/^(Buat|Jual)$/).click();
  await page.getByRole('tab', { name: /Beli Polis/ }).first().click();
  await page.waitForTimeout(500);
  await page.getByText('Kendaraan Roda 4', { exact: true }).first().click();
  await page.getByRole('button', { name: /isi data kendaraan sendiri/ }).waitFor({ timeout: 25000 });
};
async function jual(open, tag, opts, { semua = false, gagal = false, sembunyi = false, sampaiAsuransi = false } = {}) {
  const { page, sent } = await agent(open, '', { hour: 9, ...opts });
  const S = (n, o) => shot(page, `t2-${tag}-${n}`, o);
  const atas = () => page.evaluate(() => { document.activeElement?.blur(); window.scrollTo(0, 0); for (const e of document.querySelectorAll('main, .overflow-y-auto')) e.scrollTo(0, 0); });
  if (semua) { await dockOf(page).getByText(/^(Buat|Jual)$/).click(); await S('0-buat'); await page.getByRole('tab', { name: /Beli Polis/ }).first().click(); await S('0-produk'); }
  await bukaJual(page);
  await S('1-pindai');
  await page.getByRole('button', { name: /isi data kendaraan sendiri/ }).click();
  await page.getByRole('button', { name: /^Pilih Asuransi/ }).last().waitFor({ state: 'attached', timeout: 25000 });
  await S('2-form-kosong');
  await pickOption(page, 'Pilih merek...', 'Toyota', true);
  await pickOption(page, 'Cari model...', 'ALL NEW AVANZA 1.3 E CVT');
  { const th = page.locator('select').filter({ hasText: 'Pilih tahun...' }); if (await th.count()) await th.first().selectOption('2023'); }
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
  if (semua) await buttons(page);
  await jsClick(page.getByRole('button', { name: /^Ajukan SPPA|^Kirim Order|^Buat Order/ }).last());
  await page.waitForTimeout(3500);
  await S(gagal ? '6-gagal' : '6-terkirim', { tall: true });
  if (gagal) { await jsClick(page.getByRole('button', { name: 'Periksa dan kirim lagi' })); await S('7-periksa-lagi', { tall: true }); }
  console.log('  aksi:', [...sent].join(' '));
}
const scenes = {
  // Halaman contoh yang bisa diketuk, disajikan dari tool/contoh.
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
      await f.getByRole('navigation', { name: 'Navigasi utama' }).getByRole('button', { name: 'Buat' }).click(); await foto('7-stnk', 2600);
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
  // Beranda v2.78.0 apa adanya, untuk tempat kartu game di halaman contoh.
  /* ── Daftar game, Catur, Juragan Jalur ─────────────────────────────── */
  async gbDaftar(open) {
    for (const [n, o] of [['terang', {}], ['gelap', { dark: true }], ['320', { device: KECIL }], ['tablet', { device: { viewport: { width: 820, height: 1180 }, deviceScaleFactor: 1.5, hasTouch: true } }]]) {
      const { page, ctx } = await papan(open, '#game', [], o); await shot(page, `gb-daftar-${n}`, { tall: n !== 'tablet' }); await ukur(page, n); await ctx.close();
    }
    const { page } = await papan(open, '#game', [simpan('catur', 'bot', 'caturTengah', { id: 'lokal001' }), simpan('catur', 'link', 'caturAwal', { sent: true }), simpan('catur', 'link', 'caturAwal', { me: 1, id: 'contoh02' })]);
    await shot(page, 'gb-daftar-isi', { tall: true });
    await page.getByRole('button', { name: /^Tempel tautan/ }).click(); await page.waitForTimeout(500);
    await page.getByLabel(/Tempel pesan/).fill('halo'); await page.getByRole('button', { name: 'Buka giliran' }).click(); await page.waitForTimeout(300); await shot(page, 'gb-daftar-tempel');
    await page.getByLabel(/Tempel pesan/).fill(`Giliran Anda\nhttps://myinsurepath.com/agapps${tautan('c2'.slice(0, 1), PAPAN_TEKS.caturDua, '1')}`); await page.getByRole('button', { name: 'Buka giliran' }).click();
    await page.locator('.agm-board').waitFor(); await page.waitForTimeout(500); await cepat(page, 'gb-daftar-tiba-1'); await page.waitForTimeout(900); await shot(page, 'gb-daftar-tiba-2');
    console.log('  alamat', new URL(page.url()).hash); await page.goBack(); await page.waitForTimeout(900); console.log('  kembali', new URL(page.url()).hash, await page.locator('.agm-hub').count());
  },
  async gbCatur(open) {
    const { page, ctx } = await agent(open, '', { hour: 9 });
    const ikon = page.getByRole('button', { name: 'Game', exact: true }).first(); await shot(page, 'gb-beranda-atas'); await ikon.scrollIntoViewIfNeeded(); await page.evaluate(() => window.scrollBy(0, 160)); await page.waitForTimeout(400); await shot(page, 'gb-beranda-ikon');
    await ikon.click(); await page.locator('.agm-hub').waitFor(); await page.waitForTimeout(600);
    await page.getByRole('button', { name: /^Catur/ }).click(); await page.waitForTimeout(900); await shot(page, 'gbc-1-lawan');
    await page.getByRole('button', { name: 'Cara jalan tiap bidak' }).click(); await page.waitForTimeout(500); await shot(page, 'gbc-2-bidak'); await page.getByRole('button', { name: 'Mengerti' }).click(); await page.waitForTimeout(400);
    await page.getByRole('button', { name: /^Serius/ }).click(); await page.waitForTimeout(700); await shot(page, 'gbc-3-awal');
    await ketuk(page, 'e2'); await page.waitForTimeout(300); await shot(page, 'gbc-4-pilih');
    await ketuk(page, 'e4'); await page.waitForTimeout(350); await cepat(page, 'gbc-5-berpikir');
    const t = Date.now(); await page.waitForFunction(() => /Giliran Anda|Ketuk satu/.test(document.querySelector('.agm-boardwrap').nextElementSibling.innerText), null, { timeout: 9000 }); console.log('  komputer membalas', Date.now() - t, 'ms');
    await page.waitForTimeout(400); await shot(page, 'gbc-6-balas');
    // Seret bidak.
    const a = await petak(page, 'g1').boundingBox(), b = await petak(page, 'f3').boundingBox(); const m = r => [r.x + r.width / 2, r.y + r.height / 2];
    await page.mouse.move(...m(a)); await page.mouse.down(); await page.mouse.move(m(a)[0] - 20, m(a)[1] - 50, { steps: 4 }); await cepat(page, 'gbc-7-seret'); await page.mouse.move(...m(b), { steps: 4 }); await page.mouse.up(); await page.waitForTimeout(300);
    console.log('  setelah seret', await petak(page, 'f3').getAttribute('aria-label')); await ukur(page, 'catur');
    await ctx.close();
    const c2 = await papan(open, '#game-catur', [simpan('catur', 'bot', 'caturHampirMat')]);
    await shot(c2.page, 'gbc-8-tengah'); await ketuk(c2.page, 'h5'); await c2.page.waitForTimeout(300); await shot(c2.page, 'gbc-9-makan'); await ketuk(c2.page, 'f7'); await c2.page.waitForTimeout(450); await cepat(c2.page, 'gbc-10-mat'); await c2.page.waitForTimeout(1200); await shot(c2.page, 'gbc-11-hasil'); await c2.ctx.close();
    const c3 = await papan(open, '#game-catur', [simpan('catur', 'two', 'caturPromosi')]);
    await ketuk(c3.page, 'b7'); await ketuk(c3.page, 'a8'); await c3.page.waitForTimeout(600); await shot(c3.page, 'gbc-12-promosi'); await c3.ctx.close();
    const c4 = await papan(open, '#game-catur', [simpan('catur', 'bot', 'caturTengah')]); await shot(c4.page, 'gbc-13-ramai'); await c4.page.getByRole('button', { name: 'Petunjuk' }).click(); await c4.page.getByText('Coba langkah yang menyala').waitFor({ timeout: 9000 }); await shot(c4.page, 'gbc-15-petunjuk'); await c4.page.getByRole('button', { name: 'Akhiri' }).click(); await c4.page.waitForTimeout(500); await shot(c4.page, 'gbc-14-akhiri'); await c4.ctx.close();
  },
  async gbTautan(open) {
    const { page, ctx } = await papan(open, '#game-catur', [simpan('catur', 'link', 'caturAwal')]);
    await page.evaluate(() => { window.__wa = []; window.open = u => { window.__wa.push(String(u)); return null; }; });
    await shot(page, 'gbt-1-kirim'); await page.getByRole('button', { name: 'Reaksi' }).click(); await page.waitForTimeout(500); await shot(page, 'gbt-2-reaksi');
    await page.getByRole('button', { name: 'Ditunggu balasannya' }).click(); await page.waitForTimeout(700); await shot(page, 'gbt-3-titip');
    await page.getByRole('button', { name: 'Kirim lewat WhatsApp' }).click(); await page.waitForTimeout(500); await shot(page, 'gbt-4-menunggu');
    console.log('  pesan', decodeURIComponent((await page.evaluate(() => window.__wa[0])) ?? 'tidak ada'));
    await page.getByRole('button', { name: 'Belum dibalas?' }).click(); await page.waitForTimeout(500); await shot(page, 'gbt-5-sepi'); await ctx.close();
    // HP rekan membuka tautannya langsung.
    const r = await papan(open, tautan('c', PAPAN_TEKS.caturAwal, '3')); await r.page.waitForTimeout(500); await shot(r.page, 'gbt-6-rekan'); console.log('  alamat', new URL(r.page.url()).hash); await ketuk(r.page, 'e7'); await ketuk(r.page, 'e5'); await r.page.waitForTimeout(500); await shot(r.page, 'gbt-7-balas'); await r.ctx.close();
    const x = await papan(open, tautan('c', PAPAN_TEKS.caturAwal).slice(0, -4)); await shot(x.page, 'gbt-8-rusak'); await x.ctx.close();
    const w = await papan(open, '#game-catur', [simpan('catur', 'two', 'caturDua')]);
    // Tautan baru saat layarnya sudah terbuka.
    await w.page.evaluate(h => { location.hash = h; }, tautan('c', PAPAN_TEKS.caturAwal)); await w.page.waitForTimeout(2200); await shot(w.page, 'gbt-11-pindah'); console.log('  alamat', new URL(w.page.url()).hash);
  },
  async gbUkuran(open) {
    for (const [n, o] of [['320', { device: KECIL }], ['360', { device: ANDROID }], ['375', { device: { viewport: { width: 375, height: 667 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } }], ['430', { device: LEBAR }], ['tablet', { device: { viewport: { width: 820, height: 1180 }, deviceScaleFactor: 1.5, hasTouch: true } }], ['gelap', { dark: true }]]) {
      const { page, ctx } = await papan(open, '#game-catur', [simpan('catur', 'bot', 'caturTengah')], o); await shot(page, `gbu-${n}-catur`); await ukur(page, `${n} catur`);
      await ctx.close();
      const l = await papan(open, '#game-catur', [simpan('catur', 'link', 'caturAwal')], o); await shot(l.page, `gbu-${n}-tautan`); await ukur(l.page, `${n} tautan`); await l.ctx.close();
      const p = await papan(open, '#game-catur', [], o); await shot(p.page, `gbu-${n}-lawan`); await p.ctx.close();
    }
  },
  async gbPoni(open) {
    for (const [hash, list] of [['#game', []], ['#game-catur', [simpan('catur', 'link', 'caturAwal')]]]) {
      const { page, ctx } = await papan(open, hash, list); const cdp = await page.context().newCDPSession(page); await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 59, topMax: 59, bottom: 34, bottomMax: 34 } });
      await page.waitForTimeout(500); await shot(page, `gbp${hash.replace('#', '-')}`); await ukur(page, `poni ${hash}`); await ctx.close();
    }
  },
  async gbKabar(open) {
    const kabar = [...TABLES.sp_notifications]; const actions = { get_my_notifications: { data: kabar } };
    const { page } = await papan(open, '#game-catur', [simpan('catur', 'bot', 'caturTengah')], { actions });
    kabar.unshift({ id: 'nt9', agent_id: 'uji-AGENT', type: 'ORDER_UPDATE', title: 'Order perlu foto tambahan', body: 'Order Budi Santoso menunggu foto depan mobil.', message: 'Order Budi Santoso menunggu foto depan mobil.', read: false, created_at: iso(0) });
    await page.locator('.agm-news').waitFor({ timeout: 45000 }); await page.waitForTimeout(700); await shot(page, 'gbk-1-kabar'); await ukur(page, 'kabar');
    await page.getByRole('button', { name: 'Nanti saja' }).click(); await page.waitForTimeout(300); console.log('  kabar setelah ditutup', await page.locator('.agm-news').count());
  },
  async gbLambat(open) {
    for (const [hash, list] of [['#game-catur', [simpan('catur', 'two', 'caturDua')]]]) {
      const { page, ctx } = await papan(open, hash, list, { device: ANDROID }); const cdp = await page.context().newCDPSession(page); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
      const rekam = page.evaluate(() => new Promise(ok => { const t = []; const go = n => { t.push(n); if (t.length < 100) requestAnimationFrame(go); else ok(t.slice(1).map((x, i) => x - t[i]).sort((a, b) => a - b)); }; requestAnimationFrame(go); }));
      await ketuk(page, 'g1'); await ketuk(page, 'f3');
      const f = await rekam; console.log(`  bingkai 6x ${hash}: median ${f[50].toFixed(1)} p95 ${f[94].toFixed(1)} maks ${f[98].toFixed(1)}`); await ctx.close();
    }
  },
  /* ── Babak dua di aplikasi asli ──────────────────────────────────────── */
  async gzDaftar(open) {
    const { page, ctx } = await agent(open, '', { hour: 9 });
    const ikon = page.getByRole('button', { name: 'Game', exact: true }).first(); await ikon.scrollIntoViewIfNeeded(); await page.waitForTimeout(400); await ikon.click(); await page.locator('.agm-hub').waitFor(); await page.waitForTimeout(700); await shot(page, 'gz-1-daftar', { tall: true });
    const kembali = async () => { const x = page.locator('[role=dialog]').getByRole('button', { name: 'Tutup' }); if (await x.count()) { await x.first().click(); await page.waitForTimeout(500); } if (!(await page.locator('.agm-hub').count())) { await page.getByRole('button', { name: /^(Kembali|Tutup)$/ }).first().click(); await page.waitForTimeout(700); } };
    for (const [nama, id] of RINGAN) { await page.getByRole('button', { name: new RegExp(`^${nama}`) }).click(); await page.waitForTimeout(1000); console.log('  buka', nama, new URL(page.url()).hash, await page.locator('.agg').getAttribute('aria-label')); if (['tegel', 'ular', 'congklak', 'catur'].includes(id)) await shot(page, `gz-2-${id}`); await kembali(); console.log('  tutup', nama, new URL(page.url()).hash, await page.locator('.agm-hub').count()); }
    // Main sebentar, keluar, lalu daftarnya menyebut bisa dilanjutkan.
    await page.getByRole('button', { name: /^Tegel Jadul/ }).click(); await page.waitForTimeout(700); const jatuh = page.locator('.agj-key[data-act="jatuh"]'); for (let i = 0; i < 3; i += 1) { await jatuh.click(); await page.waitForTimeout(250); } await page.goBack(); await page.waitForTimeout(900); console.log('  lanjut?', (await page.getByRole('button', { name: /^Tegel Jadul/ }).textContent()).trim(), new URL(page.url()).hash);
    await ctx.close();
  },
  async gzKabar(open) {
    const kabar = [...TABLES.sp_notifications]; const actions = { get_my_notifications: { data: kabar } };
    const { page } = await ringan(open, '#game-tegel', { actions }); const jatuh = page.locator('.agj-key[data-act="jatuh"]'); await jatuh.click(); await jatuh.click(); await page.waitForTimeout(300);
    kabar.unshift({ id: 'nt9', agent_id: 'uji-AGENT', type: 'ORDER_UPDATE', title: 'Order perlu foto tambahan', body: 'Order Budi Santoso menunggu foto depan mobil.', message: 'Order Budi Santoso menunggu foto depan mobil.', read: false, created_at: iso(0) });
    const isi = () => page.locator('.agj-screen > i[style]').count(); await page.locator('.agm-news').waitFor({ timeout: 45000 }); await page.waitForTimeout(500); const a = await isi(); await shot(page, 'gzk-kabar'); await page.waitForTimeout(4000); console.log('  tegel diam', a, await isi()); await page.getByRole('button', { name: 'Nanti saja' }).click(); await page.waitForTimeout(300); console.log('  dijeda sesudahnya', await page.locator('.agj-rest').count());
  },
  async gzPoni(open) {
    for (const [, id] of [['', ''], ...RINGAN]) {
      const { page, ctx } = id ? await ringan(open, `#game-${id}`) : await papan(open, '#game', []); const cdp = await page.context().newCDPSession(page); await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 59, topMax: 59, bottom: 34, bottomMax: 34 } });
      await page.waitForTimeout(700); if (['tegel', 'ular', 'congklak', 'kata', ''].includes(id)) await shot(page, `gzp-${id || 'daftar'}`); await ukurGr(page, `poni ${id || 'daftar'}`); await ctx.close();
    }
  },
  /* ── Empat game ringan di aplikasi asli ─────────────────────────────── */
  async grDaftar(open) {
    const { page, ctx } = await agent(open, '', { hour: 9 });
    const ikon = page.getByRole('button', { name: 'Game', exact: true }).first(); await ikon.scrollIntoViewIfNeeded(); await page.evaluate(() => window.scrollBy(0, 160)); await page.waitForTimeout(400); await shot(page, 'gr-0-beranda');
    await ikon.click(); await page.locator('.agm-hub').waitFor(); await page.waitForTimeout(600); await shot(page, 'gr-1-daftar', { tall: true }); await ukur(page, 'daftar');
    for (const [nama, id] of RINGAN) {
      await page.getByRole('button', { name: new RegExp(`^${nama}`) }).click(); await page.waitForTimeout(900); await shot(page, `gr-2-${id}`); await ukurGr(page, id);
      await page.getByRole('button', { name: /^(Kembali|Tutup)$/ }).first().click(); await page.waitForTimeout(700); console.log('  tutup', nama, new URL(page.url()).hash, await page.locator('.agm-hub').count());
    }
    // Catur dibuka dari daftar yang sudah digulir: bar atasnya tidak boleh putih.
    await page.evaluate(() => window.scrollTo(0, 9999)); await page.waitForTimeout(500); console.log('  gulir daftar', await page.evaluate(() => scrollY));
    await page.getByRole('button', { name: /^Catur/ }).click(); await page.waitForTimeout(1200); await shot(page, 'gr-3-catur-dari-bawah'); console.log('  bar', await bar(page));
    await page.goBack(); await page.waitForTimeout(900); console.log('  mundur dari Catur', new URL(page.url()).hash, await page.locator('.agm-hub').count()); await page.evaluate(() => window.scrollTo(0, 9999)); await page.waitForTimeout(400);
    await page.getByRole('button', { name: /^Tumpuk Balok/ }).click(); await page.waitForTimeout(1000); await shot(page, 'gr-3-tumpuk-dari-bawah'); console.log('  bar', await bar(page)); await ctx.close();
    const t = await open('/agapps#game-tameng', { role: 'AGENT', hour: 9 }); await t.page.locator('.agm-hub').waitFor({ timeout: 45000 }); await t.page.waitForTimeout(900); console.log('  alamat lama', new URL(t.page.url()).hash, 'daftar', await t.page.locator('.agm-hub').count(), 'Tameng', await t.page.getByText('Tameng Jalan').count()); await shot(t.page, 'gr-4-alamat-lama'); await t.ctx.close();
  },
  async grMain(open) {
    const lama = { 'surepath:agent-game:tameng:uji-AGENT': JSON.stringify({ version: 1, best: 1240, calm: false, trip: null }) };
    const k = await ringan(open, '#game-kuis', { seed: lama });
    for (let i = 0; i < 4; i += 1) { await k.page.evaluate(() => [...document.querySelectorAll('.agr-kuis__answers button')].find(e => String(e[Object.keys(e).find(x => x.startsWith('__reactFiber'))].key).endsWith('-0')).click()); if (i === 0) { await k.page.waitForTimeout(300); await cepat(k.page, 'grm-kuis-benar'); } await k.page.waitForTimeout(1900); }
    await shot(k.page, 'grm-kuis'); await k.ctx.close();
    const b = await ringan(open, '#game-beda'); const s = await keadaan(b.page, '.agr-beda', 'spots'); const ketukB = async q => { const r = await b.page.locator('.agr-beda__pic').first().boundingBox(); await b.page.touchscreen.tap(r.x + r.width * q.x / 100, r.y + r.height * q.y / 100); };
    for (const q of s.slice(0, 3)) await ketukB(q); await b.page.waitForTimeout(500); await shot(b.page, 'grm-beda'); for (const q of s.slice(3)) await ketukB(q); await b.page.waitForTimeout(700); await cepat(b.page, 'grm-beda-selesai'); await b.ctx.close();
    const t = await ringan(open, '#game-kata'); const awal = (await t.page.locator('.agr-kata__grid span').first().textContent()).trim(); const ketik = async w => { for (const c of w) await t.page.locator('.agr-kata__keys').getByRole('button', { name: c, exact: true }).click(); await t.page.getByRole('button', { name: 'Tebak' }).click(); await t.page.waitForTimeout(1100); };
    for (const w of ['ELAS', 'ARNA', 'UNGA']) await ketik(w); console.log('  huruf', awal); await shot(t.page, 'grm-kata'); console.log('  simpanan', await t.page.evaluate(() => Object.keys(localStorage).filter(x => x.startsWith('surepath:agent-game')).join(' '))); await t.ctx.close();
    const m = await ringan(open, '#game-tumpuk');
    for (let i = 0; i < 16; i += 1) await taruh(m.page, i % 5 === 3 ? 0.03 : 0); await m.page.waitForTimeout(500); await shot(m.page, 'grm-tumpuk'); console.log('  lantai', await m.page.locator('.agr-tumpuk__score strong').textContent());
    for (let i = 0; i < 12; i += 1) { await m.page.touchscreen.tap(200, 500); await m.page.waitForTimeout(90); if (await m.page.locator('.agr-result').count()) break; } await m.page.waitForTimeout(1600); await shot(m.page, 'grm-tumpuk-hasil');
    await m.page.getByRole('button', { name: 'Pilih game lain' }).click(); await m.page.waitForTimeout(800); await shot(m.page, 'grm-daftar-terbaik'); await m.ctx.close();
  },
  async grUkuran(open) {
    for (const [n, o] of [['320', { device: KECIL }], ['375', { device: { viewport: { width: 375, height: 667 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } }], ['430', { device: LEBAR }], ['tablet', { device: { viewport: { width: 820, height: 1180 }, deviceScaleFactor: 1.5, hasTouch: true } }], ['gelap', { dark: true }]])
      for (const [, id] of [['', ''], ...RINGAN]) { const { page, ctx } = id ? await ringan(open, `#game-${id}`, o) : await papan(open, '#game', [], o); await shot(page, `gru-${n}-${id || 'daftar'}`); await ukurGr(page, `${n} ${id || 'daftar'}`); await ctx.close(); }
  },
  async grPoni(open) {
    for (const [, id] of [['', ''], ...RINGAN]) {
      const { page, ctx } = id ? await ringan(open, `#game-${id}`) : await papan(open, '#game', []); const cdp = await page.context().newCDPSession(page); await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 59, topMax: 59, bottom: 34, bottomMax: 34 } });
      await page.waitForTimeout(700); await shot(page, `grp-${id || 'daftar'}`); await ukurGr(page, `poni ${id || 'daftar'}`); await ctx.close();
    }
  },
  async grKabar(open) {
    const kabar = [...TABLES.sp_notifications]; const actions = { get_my_notifications: { data: kabar } };
    const { page } = await ringan(open, '#game-beda', { actions });
    kabar.unshift({ id: 'nt9', agent_id: 'uji-AGENT', type: 'ORDER_UPDATE', title: 'Order perlu foto tambahan', body: 'Order Budi Santoso menunggu foto depan mobil.', message: 'Order Budi Santoso menunggu foto depan mobil.', read: false, created_at: iso(0) });
    await page.locator('.agm-news').waitFor({ timeout: 45000 }); await page.waitForTimeout(500); const w = () => page.evaluate(() => document.querySelector('.agr-beda__status em i')?.style.transform); const w1 = await w(); await shot(page, 'grk-kabar'); await page.waitForTimeout(1500); console.log('  waktu berhenti', w1, await w());
    await page.getByRole('button', { name: 'Nanti saja' }).click(); await page.waitForTimeout(1200); console.log('  jalan lagi', await w());
  },
  /* ── Tameng Jalan di aplikasi asli ─────────────────────────────────── */
  async tjBeranda(open) {
    for (const [n, o] of [['terang', {}], ['gelap', { dark: true }], ['kecil', { device: KECIL }]]) {
      const { page, ctx } = await agent(open, '', { hour: 9, ...o });
      const kartu = page.locator('.agg-card');
      await kartu.scrollIntoViewIfNeeded(); await page.evaluate(() => window.scrollBy(0, 260)); await page.waitForTimeout(700);
      await shot(page, `tj-beranda-${n}`, { tall: n === 'terang' });
      if (SITUS) console.log('  versi', await page.evaluate(async () => { const t = await Promise.all([...new Set(performance.getEntriesByType('resource').map(r => r.name).filter(n => /\/assets\/.*\.js/.test(n)))].map(u => fetch(u).then(x => x.text()).catch(() => ''))); return [...new Set(t.join(' ').match(/["'`]2\.8\d\.\d["'`]/g) ?? [])].join(' '); }));
      console.log('  kartu', JSON.stringify(await kartu.boundingBox()), 'dari atas', await kartu.evaluate(e => Math.round(e.getBoundingClientRect().top + scrollY)));
      if (n === 'terang') {
        await kartu.click(); await page.waitForTimeout(700);
        console.log('  alamat', new URL(page.url()).hash, 'dock', await dockOf(page).count(), 'gulir', await page.evaluate(() => document.scrollingElement.scrollHeight - innerHeight));
        await page.goBack(); await page.waitForTimeout(900); console.log('  kembali', JSON.stringify(new URL(page.url()).hash), await page.locator('.agg-card').count());
        await page.getByRole('button', { name: 'Semua fitur' }).click().catch(() => {}); await page.waitForTimeout(500); await shot(page, 'tj-semua-fitur');
      }
      await ctx.close();
    }
  },
  async tjMain(open) {
    const { page } = await masukGame(open, {});
    await shot(page, 'tj-1-mulai');
    await page.getByRole('button', { name: 'Mulai dari Jakarta' }).click(); await page.waitForTimeout(1500); await shot(page, 'tj-2-main');
    await jawabTj(page, true); await page.waitForTimeout(230); await cepat(page, 'tj-3-tepat'); await page.waitForTimeout(900);
    await jawabTj(page, false); await page.waitForTimeout(200); await cepat(page, 'tj-4-luput'); await page.waitForTimeout(700); await shot(page, 'tj-5-penjelasan');
    await page.getByRole('button', { name: 'Lanjut jalan' }).click(); await page.waitForTimeout(900);
    await page.getByRole('button', { name: 'Jeda' }).click(); await page.waitForTimeout(300); await shot(page, 'tj-6-jeda');
    await page.getByRole('button', { name: 'Lanjut jalan' }).click();
    for (let kota = 0; kota < 6; kota += 1) {
      for (let n = 0; n < 6; n += 1) {
        await page.waitForFunction(() => document.querySelector('.agg-shields > button:not(:disabled)') || document.querySelector('.agg-note'), null, { timeout: 9000 });
        if (await page.locator('.agg-note').count()) break;
        if (n === 1 && kota) { await page.waitForTimeout(900); await cepat(page, `tj-7-kota-${kota}`); }
        await jawabTj(page, true); await page.waitForTimeout(80);
      }
      await page.waitForTimeout(500); await shot(page, kota < 5 ? `tj-8-antar-${kota}` : 'tj-9-sampai');
      if (kota < 5) await page.getByRole('button', { name: /^Jalan ke/ }).click();
    }
    await page.getByRole('button', { name: 'Main lagi' }).click();
    for (let i = 0; i < 3; i += 1) {
      await page.waitForFunction(() => document.querySelector('.agg-shields > button:not(:disabled)'), null, { timeout: 9000 });
      await jawabTj(page, false); await page.locator('.agg-note .ag-btn').first().click({ timeout: 6000 });
    }
    await page.waitForTimeout(500); await shot(page, 'tj-10-berhenti');
    console.log('  simpanan', await page.evaluate(() => Object.entries(localStorage).filter(([k]) => k.includes('agent-game')).map(String).join(' ')));
    await page.getByRole('button', { name: 'Pilih game lain' }).click(); await page.waitForTimeout(900); console.log('  setelah selesai', JSON.stringify(new URL(page.url()).hash), await page.locator('.agm-hub').count());
  },
  async tjUkuran(open) {
    for (const [n, o] of [['320', { device: KECIL }], ['360', { device: ANDROID }], ['430', { device: LEBAR }], ['375', { device: { viewport: { width: 375, height: 667 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } }], ['tablet', { device: { viewport: { width: 820, height: 1180 }, deviceScaleFactor: 1.5, hasTouch: true } }], ['gelap', { dark: true }]]) {
      const { page, ctx } = await masukGame(open, { ...o, simpanan: 3 });
      await shot(page, `tju-${n}-lanjut`);
      await page.getByRole('button', { name: 'Lanjut jalan' }).click(); await page.waitForTimeout(1300); await shot(page, `tju-${n}-main`);
      await jawabTj(page, false); await page.waitForTimeout(1000); await shot(page, `tju-${n}-penjelasan`);
      console.log('  luber', n, await page.evaluate(() => [...document.querySelectorAll('.agg, .agg *')].filter(e => !e.closest('.agg-scene') && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline').map(e => e.className || e.tagName).join(',')), 'gulir', await page.evaluate(() => document.scrollingElement.scrollHeight - innerHeight));
      if (n === 'gelap' || n === '320') {
        for (let i = 0; i < 2; i += 1) { await page.locator('.agg-note .ag-btn').first().click(); await page.waitForTimeout(500); await jawabTj(page, false); await page.waitForTimeout(1000); }
        await page.locator('.agg-note .ag-btn').first().click(); await page.waitForTimeout(500); await shot(page, `tju-${n}-hasil`);
      }
      await ctx.close();
    }
  },
  async tjKabar(open) {
    const kabar = [...TABLES.sp_notifications]; const actions = { get_my_notifications: { data: kabar } };
    const { page } = await masukGame(open, { actions });
    await page.getByRole('tab', { name: 'Tanpa waktu' }).click(); await page.getByRole('button', { name: 'Mulai dari Jakarta' }).click(); await page.waitForTimeout(1200);
    console.log('  popup lama di game:', await page.getByText('Notifikasi baru').count(), 'panel:', await page.locator('.agg-note').count());
    kabar.unshift({ id: 'nt9', agent_id: 'uji-AGENT', type: 'ORDER_UPDATE', title: 'Order perlu foto tambahan', body: 'Order Budi Santoso menunggu foto depan mobil.', message: 'Order Budi Santoso menunggu foto depan mobil.', read: false, created_at: iso(0) });
    await page.locator('.agg-note').waitFor({ timeout: 45000 }); await page.waitForTimeout(400); await shot(page, 'tjk-1-kabar');
    await page.getByRole('button', { name: 'Buka', exact: true }).click(); await page.waitForTimeout(900); await shot(page, 'tjk-2-dibuka');
    await page.keyboard.press('Escape'); await page.waitForTimeout(600); await shot(page, 'tjk-3-kembali');
  },
  async tjTerkirim(open) {
    await jual(open, 'tj', {});
    const page = browser.contexts().at(-1).pages()[0];
    await page.locator('.agg-card').scrollIntoViewIfNeeded(); await shot(page, 'tjt-1-kartu');
    await page.locator('.agg-card').click(); await page.waitForTimeout(800); await shot(page, 'tjt-2-game');
    await page.getByRole('button', { name: 'Tutup', exact: true }).first().click(); await page.waitForTimeout(900); await shot(page, 'tjt-3-tutup'); console.log('  setelah tutup', JSON.stringify(new URL(page.url()).hash));
  },
  // Poni dan garis bawah iPhone, ditiru lewat Chromium.
  async tjPoni(open) {
    const { page } = await masukGame(open, { simpanan: 3 });
    const cdp = await page.context().newCDPSession(page); await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 59, topMax: 59, bottom: 34, bottomMax: 34 } }).then(() => console.log('  poni dipasang'), e => console.log('  poni gagal', e.message));
    await page.waitForTimeout(500); await shot(page, 'tjp-lanjut'); await page.getByRole('button', { name: 'Lanjut jalan' }).click(); await page.waitForTimeout(1200); await shot(page, 'tjp-main');
    console.log('  gulir', await page.evaluate(() => document.scrollingElement.scrollHeight - innerHeight), 'bawah panel', await page.evaluate(() => innerHeight - document.querySelector('.agg-panel').getBoundingClientRect().bottom));
    await page.getByRole('button', { name: 'Tutup', exact: true }).first().click(); await page.waitForTimeout(900); await shot(page, 'tjp-beranda'); await ke(page, 'Polis'); await shot(page, 'tjp-polis');
  },
  async tjLambat(open) {
    const { page } = await masukGame(open, { device: ANDROID, simpanan: 3 });
    const cdp = await page.context().newCDPSession(page); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
    await page.getByRole('button', { name: 'Lanjut jalan' }).click(); await page.waitForTimeout(400);
    for (let r = 0; r < 3; r += 1) {
      const f = await page.evaluate(() => new Promise(ok => { const t = []; const go = n => { t.push(n); if (t.length < 160) requestAnimationFrame(go); else ok(t.slice(1).map((x, i) => x - t[i]).sort((a, b) => a - b)); }; requestAnimationFrame(go); }));
      console.log(`  bingkai 6x: median ${f[80].toFixed(1)} p95 ${f[150].toFixed(1)} maks ${f[158].toFixed(1)}`);
      await jawabTj(page, true); await page.waitForTimeout(1000);
    }
    await shot(page, 'tjl-lambat');
  },
  async gameBeranda(open) {
    const DRAF = { data: [{ id: 'q1', agent_id: 'uji-AGENT', product_type: 'CAR', status: 'DRAFT', client_name: 'Budi Santoso', created_at: iso(1), updated_at: iso(1) }] };
    const { page } = await agent(open, '', { hour: 9, actions: { get_my_quotes: DRAF } });
    await page.waitForTimeout(1500);
    const grab = () => page.evaluate(() => document.querySelector('.ag-app').outerHTML);
    const snap = { beranda: await grab() };
    await shot(page, 'beranda-asli', { tall: true });
    const css = await page.evaluate(html => {
      const docs = html.flatMap(h => ['', 'dark'].map(c => new DOMParser().parseFromString(`<!doctype html><html class="${c}"><body><div id="root">${h}</div></body></html>`, 'text/html')));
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
    const attrs = await page.evaluate(() => Object.fromEntries([...document.documentElement.attributes, ...[...document.body.attributes].map(a => ({ name: 'body:' + a.name, value: a.value }))].map(a => [a.name, a.value])));
    writeFileSync(`${OUT}/demo.json`, JSON.stringify({ snap, css, attrs }));
    console.log('demo', snap.beranda.length, 'css', css.length, JSON.stringify(attrs));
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
    await dockOf(page).getByText(/^(Buat|Jual)$/).click();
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
    await page.getByText('STNK terbaca').waitFor({ timeout: 15000 });
    await shot(page, 't2-pindai-terisi', { tall: true });
    const b = await agent(open, '#buat', { hour: 9 });
    await bukaJual(b.page);
    await b.page.locator('input[type="file"][capture="environment"]').first().setInputFiles(new URL('./mobil.jpg', import.meta.url).pathname);
    await b.page.getByRole('alert').waitFor({ timeout: 20000 });
    await shot(b.page, 't2-pindai-gagal', { tall: true });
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
    await dockOf(page).getByText(/^(Buat|Jual)$/).click();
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
