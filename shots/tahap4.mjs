// Foto tab Unit asuransi dan formulir order B2B dengan data contoh. Semua
// permintaan ke luar localhost dijawab di sini atau diputus.
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
const { chromium } = createRequire(`${process.cwd()}/package.json`)('playwright');
const OUT = process.env.OUT; const BASE = 'http://127.0.0.1:3000';
mkdirSync(OUT, { recursive: true });
const now = Date.now(); const iso = d => new Date(now - d * 864e5).toISOString(); const day = d => iso(-d).slice(0, 10);
const U = (k, n) => `00000000-0000-4000-8000-${k.repeat(8)}000${n}`;
const B2B = { id: U('a', 1), supabaseId: U('a', 1), name: 'Dina Contoh', email: 'dina@contoh.id', phone: '081200000000', role: 'B2B_CLIENT', verified: true, allowed_apps: null, company_name: 'PT Contoh Armada', joined_at: '2026-03-02', created_at: '2026-03-02T02:00:00Z' };
const batch = (n, o) => ({ id: U('b', n), batch_number: `SP-B2B-UJI-0${n}`, client_id: U('a', 1), company_name: 'PT Contoh Armada', product_type: 'FLEET_TLO', source_file_name: 'armada-contoh.xlsx', source_file_path: null, source_file_size: null, source_file_mime: null, item_count: 24, total_premium_gross: 98400000, total_discount: 9840000, total_premium_net: 88560000, total_admin_fee: 1200000, total_amount: 89760000, status: 'SUBMITTED', insurer_id: null, insurer_name: null, master_policy_number: null, master_policy_document_url: null, notes: null, created_at: iso(2), updated_at: iso(1), issued_at: null, ...o });
const BATCHES = [
  batch(1, {}),
  batch(2, { status: 'INVOICED', item_count: 6, total_amount: 21340000, insurer_id: 'i1', insurer_name: 'Asuransi Contoh', created_at: iso(6) }),
  batch(3, { status: 'PAID', item_count: 11, total_amount: 40120000, insurer_id: 'i1', insurer_name: 'Asuransi Contoh', created_at: iso(12) }),
  batch(4, { status: 'ISSUED', item_count: 18, total_amount: 66450000, insurer_id: 'i1', insurer_name: 'Asuransi Contoh', master_policy_number: 'POL-CONTOH-0018', issued_at: iso(40), created_at: iso(52) }),
];
const sub = (n, o) => ({ id: U('c', n), client_id: U('a', 1), product_type: 'GROUP_HEALTH', company_name: 'PT Contoh Armada', pic_name: 'Dina Contoh', pic_phone: '081200000000', pic_email: 'dina@contoh.id', submission_data: { employees: 180 }, status: 'SUBMITTED', reviewer_id: null, notes: null, created_at: iso(3), updated_at: iso(2), ...o });
const SUBS = [sub(1, { product_type: 'FLEET_MV', status: 'UNDER_REVIEW', submission_data: { coverage_start: day(12), policy_term: '1 tahun', num_vehicles: 14, vehicle_types: 'Truk box dan pikap', fleet_value: 3150000000, coverage_type: 'Komprehensif', locations: 'Jabodetabek' } }), sub(2, { product_type: 'GROUP_HEALTH', status: 'QUOTED', created_at: iso(9), submission_data: { num_employees: 180, age_min: 21, age_max: 54, benefit_plan: 'Rawat inap dan rawat jalan' } }), sub(3, { product_type: 'BONDING', created_at: iso(1), submission_data: { project_name: 'Gudang Cikarang', bond_type: 'Jaminan pelaksanaan', contract_value: 4200000000, bond_amount: 210000000 } })];
const QUOTES = [{ id: U('e', 1), submission_id: U('c', 2), client_id: U('a', 1), insurer_name: 'Asuransi Contoh', premium_amount: 38500000, valid_until: day(9), terms: 'Risiko sendiri Rp 1.000.000 per kejadian', status: 'PENDING', created_at: iso(2), coverage_details: { rawat_inap: 500000, rawat_jalan: 300000, melahirkan: true } },
  { id: U('e', 2), submission_id: U('c', 2), client_id: U('a', 1), insurer_name: 'Asuransi Teladan', premium_amount: 41250000, valid_until: day(12), terms: 'Tanpa risiko sendiri', status: 'PENDING', created_at: iso(1.5), coverage_details: { rawat_inap: 600000, rawat_jalan: 350000, melahirkan: true } },
  { id: U('e', 3), submission_id: U('c', 2), client_id: U('a', 1), insurer_name: 'Asuransi Ilustrasi', premium_amount: 36900000, valid_until: day(-1), terms: null, status: 'PENDING', created_at: iso(8), coverage_details: { rawat_inap: 450000, rawat_jalan: 250000 } }];
const NOTIFS = [
  { id: U('6', 1), user_id: U('a', 1), type: 'B2B_UPDATE', title: 'Insurer meminta informasi tambahan', body: 'Asuransi Contoh: Mohon kirim foto STNK dua unit yang belum terbaca.', read: false, created_at: iso(0.1), metadata: { submission_id: U('c', 1), assignment_id: U('9', 1), decision: 'REQUEST_INFO' } },
  { id: U('6', 2), user_id: U('a', 1), type: 'B2B_QUOTE', title: 'Penawaran baru', body: 'Penawaran kesehatan karyawan sudah masuk.', read: false, created_at: iso(2), metadata: { quote_id: U('e', 1), submission_id: U('c', 2) } },
];
const order = (n, o = {}) => ({ id: U('d', n), order_number: `SP-UJI-000${n}`, client_name: 'Klien Contoh', client_phone: '081200000000', client_email: null, client_ktp: null, product_name: 'Asuransi Mobil All Risk', product_code: 'MRKB4-COMP', coverage_type: 'COMPREHENSIVE', vehicle_type: 'CAR', sum_insured: 212800000, base_premium: 6320160, addon_premium: 0, admin_fee: 50000, stamp_duty: 10000, total_premium: 6380160, agent_code: 'SP-AGT-0021', order_source: 'MITRA', addons: {}, start_date: day(3), end_date: day(368), status: 'SUBMITTED', insurer_decision: null, policy_number: null, policy_document_url: null, vehicle_image_url: null, vehicle_details: { make: 'Toyota', model: 'Avanza 1.3 E CVT', year: 2023, plate: 'B 1234 SPT', color: 'Putih' }, payment_status: 'UNPAID', created_at: iso(1), reviewed_at: null, issued_at: null, zone: 2, ojk_rate: 0.0297, ...o });
const ORDERS = [
  order(1, { created_at: iso(0.2) }), order(2, { client_name: 'Budi Contoh', created_at: iso(2.2), vehicle_details: { make: 'Honda', model: 'Brio RS CVT', year: 2022, plate: 'B 2210 SPT' } }),
  order(3, { client_name: 'Sari Contoh', status: 'APPROVED', insurer_decision: 'APPROVED', insurer_decision_at: iso(1), created_at: iso(3) }),
  order(4, { client_name: 'Andi Contoh', status: 'UNDER_REVIEW', insurer_decision: 'REQUEST_INFO', insurer_decision_notes: 'Foto STNK kurang jelas', created_at: iso(4) }),
  order(5, { client_name: 'Joko Contoh', status: 'ISSUED', insurer_decision: 'APPROVED', payment_status: 'PAID', policy_number: 'POL-CONTOH-0005', issued_at: iso(8), created_at: iso(10) }),
  order(6, { client_name: 'Rama Contoh', status: 'CANCELLED', created_at: iso(15) }),
];
const KLAIM = [
  { id: U('f', 1), claim_number: 'KLM-UJI-001', client_name: 'Joko Contoh', claim_type: 'TABRAKAN', product_type: 'CAR', incident_date: day(-4), location: 'Jakarta Selatan', chronology: 'Mobil ditabrak dari belakang saat berhenti.', amount_estimated: 6500000, amount_approved: null, status: 'SUBMITTED', adjuster_notes: null, photo_count: 4, created_at: iso(1), updated_at: iso(1), policy: { order_number: 'SP-UJI-0005', policy_number: 'POL-CONTOH-0005', product_name: 'Asuransi Mobil All Risk', coverage_type: 'COMPREHENSIVE', sum_insured: 212800000, start_date: day(-20), end_date: day(345) }, agent_code: 'SP-AGT-0021', order_source: 'MITRA' },
];
const KPI = { total: 6, pending: 3, approved: 2, request_info: 1, declined: 0, issued: 1 };
const DATA = {
  b2b_bulk_list_batches: BATCHES, get_my_notifications: NOTIFS, b2b_my_payments: [], b2b_my_activity_log: [], b2b_fleet_renewals: [], list_active_b2b_plans: [], list_active_insurers: [],
  get_insurer_dashboard: { insurer: { id: 'i1', name: 'Asuransi Contoh', code: 'CTH' }, orders: ORDERS, kpi: KPI, b2b: { pendingBatches: 1, pendingSubmissions: 1 } },
  insurer_list_order_documents: { documents: [], policySignedUrl: null }, insurer_list_payments: { payments: [] },
  insurer_list_bulk_batches: BATCHES.filter(b => ['PAID', 'ISSUED'].includes(b.status)), insurer_list_claims: { claims: KLAIM },
  insurer_list_b2b_submissions: [{ id: U('9', 1), submission_id: U('c', 1), insurer_id: 'i1', status: 'ASSIGNED', decision_notes: null, created_at: iso(2), updated_at: iso(2), quoted_at: null, submission: { ...SUBS[0], documents: [{ id: U('8', 1), doc_type: 'supporting', file_name: 'daftar-armada.xlsx', file_size: 48200, mime_type: 'application/vnd.ms-excel', uploaded_at: iso(3), signed_url: 'https://example.com/a.xlsx' }] } }],
};
const DOKUMEN = [{ id: U('8', 1), submission_id: U('c', 1), doc_type: 'supporting', file_name: 'daftar-armada.xlsx', file_path: 'x', file_size: 48200, mime_type: 'application/vnd.ms-excel', uploaded_at: iso(3) }];
const PELAT = ['B 9121 KXU', 'B 9340 TCA', 'B 9417 PQR', 'B 9552 LMN', 'B 9608 RST', 'B 9733 UVW', 'B 9810 XYZ', 'B 9902 QRS'];
DATA.b2b_bulk_get_batch = { batch: BATCHES[1], payment: { invoice_url: 'https://checkout.example.com/uji', status: 'PENDING', created_at: iso(5) }, items: PELAT.map((p, i) => ({ id: U('7', i + 1), batch_id: BATCHES[1].id, row_no: i + 1, nasabah_name: 'PT Contoh Armada', nasabah_ktp: null, nasabah_phone: null, nasabah_address: null, contract_no: null, contract_date: null, tenor_months: 12, financing_value: 285000000, vehicle_class: 'TRUCK', make: i % 2 ? 'Isuzu' : 'Mitsubishi', model: i % 2 ? 'Traga' : 'Colt Diesel', model_year: 2021 + (i % 3), otr: 285000000, plate_no: p, chassis_no: `MHKAB1BA0NJ00${i}UJI`, engine_no: `4D34T-U0${i}`, bpkb_no: null, region_text: 'Jakarta', zone: 2, coverage_type: 'COMPREHENSIVE', rate: 0.0125, premium_gross: 3950000, discount_rate: 0.1, discount_amount: 395000, premium_after_discount: 3555000, admin_fee: 0, total_premium: 3555000, status: 'PENDING', vehicle_condition: 'BEKAS', depreciation_rate: 0, coverage_start_date: day(5), coverage_end_date: day(370), flags: i === 2 ? ['Umur kendaraan mendekati batas'] : [], vehicle_photos: [] })) };
DATA.b2b_fleet_renewals = { items: PELAT.map((p, i) => ({ id: U('7', i + 1), batch_id: BATCHES[3].id, batch_number: BATCHES[3].batch_number, nasabah_name: 'PT Contoh Armada', make: i % 2 ? 'Isuzu' : 'Mitsubishi', model: i % 2 ? 'Traga' : 'Colt Diesel', model_year: 2022, plate_no: p, coverage_end: day(300 - i * 40), days_left: 300 - i * 40, total_premium: 3555000, coverage_end_date: day(300 - i * 40), days_remaining: 300 - i * 40, urgency: 'PLANNED' })) };
const TABLES = { sp_b2b_documents: DOKUMEN, sp_b2b_submissions: SUBS, sp_b2b_quotes: QUOTES, sp_notifications: NOTIFS };
const GAGAL = new Set(); const LAMA_SERVER = new Set();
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
    if (LAMA_SERVER.has(a)) return r.fulfill(json(401, { error: 'Unauthorized: missing bearer token' }));
    if (GAGAL.has(a)) return r.fulfill(json(500, { error: 'Gangguan contoh' }));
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
const pencet = async (page, name) => { const l = page.getByRole('button', { name }).filter({ visible: true }).first(); await l.click({ timeout: 6000 }); await page.waitForTimeout(1000); };
const lebarLebih = async (page, nama) => { const v = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth); if (v > 1) console.log('  MELEBAR', nama, v, 'px'); };
const potret = async (page, nama, full = false) => { await lebarLebih(page, nama); await shot(page, nama, full); };

const LAMA = [[70, 9, 31200000, 'Asuransi Contoh'], [98, 14, 48750000, 'Asuransi Teladan'], [131, 6, 19800000, 'Asuransi Contoh'], [190, 21, 72300000, 'Asuransi Contoh'], [222, 8, 26400000, 'Asuransi Teladan'], [285, 12, 41000000, 'Asuransi Contoh']];
LAMA.forEach(([hari, unit, nilai, nama], i) => BATCHES.push({ ...batch(5, { status: 'ISSUED', item_count: unit, total_amount: nilai, insurer_id: 'i1', insurer_name: nama, master_policy_number: `POL-CONTOH-01${i}`, master_policy_document_url: `polis/${i}.pdf`, issued_at: iso(hari), created_at: iso(hari + 9), updated_at: iso(hari) }), id: U('b', 5).slice(0, -1) + (5 + i), batch_number: `SP-B2B-UJI-${10 + i}` }));
BATCHES[3].master_policy_document_url = 'polis/x.pdf';
const bayaran = (i, b, status, o = {}) => ({ id: U('5', i), batch_id: b.id, order_id: null, invoice_url: `https://checkout.example.com/${i}`, status, paid_amount: b.total_amount, created_at: b.created_at, paid_at: status === 'PAID' ? b.updated_at : null, expired_at: null, _kind: 'batch', _title: b.batch_number, _subtitle: `${b.item_count} unit`, ...o });
DATA.b2b_my_payments = [bayaran(1, BATCHES[1], 'PENDING', { expired_at: iso(-3) }), bayaran(2, BATCHES[2], 'PAID', { paid_at: iso(2) }), bayaran(3, BATCHES[3], 'PAID', { paid_at: iso(41) }), bayaran(4, BATCHES[4], 'PAID'), bayaran(5, BATCHES[5], 'EXPIRED'), bayaran(6, BATCHES[5], 'PAID'), bayaran(7, BATCHES[6], 'PAID')];
const kejadian = (i, hari, action, b, actor_role, summary) => ({ id: U('4', i), created_at: iso(hari), client_id: U('a', 1), actor_role, actor_email: null, batch_id: b?.id ?? null, batch_number: b?.batch_number ?? null, action, summary, detail: null, ip: null, user_agent: null });
DATA.b2b_my_activity_log = [
  kejadian(1, 0.05, 'bulk_invoice_created', BATCHES[1], 'B2B_CLIENT', `Tagihan ${BATCHES[1].batch_number} dibuat`), kejadian(2, 0.2, 'bulk_batch_created', BATCHES[0], 'B2B_CLIENT', `${BATCHES[0].batch_number}, 24 unit`),
  kejadian(3, 1.1, 'bulk_insurer_assigned', BATCHES[2], 'ADMIN', `Asuransi Contoh menangani ${BATCHES[2].batch_number}`), kejadian(4, 1.3, 'bulk_paid', BATCHES[2], null, `Pembayaran ${BATCHES[2].batch_number} masuk`),
  kejadian(5, 3, 'quote_decided', null, 'B2B_CLIENT', 'Penawaran kesehatan karyawan ditolak'), kejadian(6, 40, 'bulk_master_policy_issued', BATCHES[3], 'INSURER', `Polis induk ${BATCHES[3].batch_number} terbit`)];
DATA.b2b_fleet_renewals = { items: PELAT.map((p, i) => { const n = [4, 11, 12, 27, 33, 48, 61, 83][i]; const b = BATCHES[4 + (i % 3)]; return { id: U('7', i + 1), batch_id: b.id, batch_number: b.batch_number, row_no: i + 1, nasabah_name: 'PT Contoh Armada', make: i % 2 ? 'Isuzu' : 'Mitsubishi', model: i % 2 ? 'Traga' : 'Colt Diesel', plate_no: p, coverage_end_date: day(n), days_remaining: n, urgency: n <= 7 ? 'CRITICAL' : n <= 30 ? 'SOON' : 'PLANNED' }; }) };
const bayarIns = (i, o, status, x = {}) => ({ id: U('5', i), order_id: o.id, order_number: o.order_number, client_name: o.client_name, product_name: o.product_name, total_premium: o.total_premium, amount: o.total_premium, currency: 'IDR', status, payment_method: status === 'PAID' ? 'VIRTUAL_ACCOUNT' : null, payment_channel: status === 'PAID' ? 'BCA' : null, paid_amount: status === 'PAID' ? o.total_premium : null, paid_at: status === 'PAID' ? iso(1) : null, created_at: o.created_at, updated_at: null, ...x });
const rowIns = [bayarIns(1, ORDERS[2], 'PENDING'), bayarIns(2, ORDERS[4], 'PAID', { paid_at: iso(9) }), bayarIns(3, ORDERS[1], 'PAID'), bayarIns(4, { ...ORDERS[4], id: U('d', 9), client_name: 'Tono Contoh', order_number: 'SP-UJI-0009', total_premium: 4870000 }, 'PAID', { paid_at: iso(44), payment_method: 'EWALLET', payment_channel: 'OVO' }), bayarIns(5, ORDERS[5], 'EXPIRED')];
DATA.insurer_list_payments = { payments: rowIns };
DATA.insurer_list_bulk_batches = BATCHES.filter(b => ['PAID', 'ISSUED'].includes(b.status)).slice(0, 4);
DATA.get_insurer_dashboard = { ...DATA.get_insurer_dashboard, token_expires_at: iso(-7), insurer: { id: 'i1', name: 'Asuransi Contoh', code: 'CTH', description: 'Jaringan 450 bengkel rekanan di 34 provinsi, derek 24 jam, dan klaim lewat aplikasi.', highlight_bullets: ['Derek 24 jam di seluruh Indonesia', 'Klaim diputuskan dalam 2 hari kerja'], logo_url: null, pic_name: 'Rina Contoh', pic_email: 'rina@contoh.id', pic_phone: '081200000001' } };
const kunjungi = async (page, alamat) => { await page.goto(`${BASE}${alamat}`); await page.waitForTimeout(3600); };

const unitIns = (p, i) => ({ id: U('7', i + 1), row_no: i + 1, nasabah_name: ['Budi Contoh', 'Sari Contoh', 'Andi Contoh'][i % 3], vehicle_class: 'CAR', vehicle_condition: i % 4 ? 'BEKAS' : 'BARU', make: i % 2 ? 'Isuzu' : 'Mitsubishi', model: i % 2 ? 'Traga' : 'Colt Diesel', model_year: 2021 + (i % 5), plate_no: p, chassis_no: `MHCUJI000${i}K1234`, engine_no: `4JA1UJI${i}`, region_text: 'Jakarta', zone: 2, coverage_type: i % 3 ? 'COMPREHENSIVE' : 'TLO', coverage_start_date: day(5), coverage_end_date: day(370), tenor_months: 12, depreciation_rate: 0, sum_insured: 245000000 + i * 5000000, addons: i % 2 ? { flood: true, tplLimit: 50000000 } : {}, total_premium: 3640000 + i * 40000, status: 'PENDING', policy_number: null });
DATA.insurer_list_batch_units = PELAT.map(unitIns);
const TUGAS = DATA.insurer_list_b2b_submissions[0];
DATA.insurer_list_b2b_submissions = [TUGAS,
  { ...TUGAS, id: U('9', 2), status: 'QUOTED', quoted_at: iso(4), quote: { status: 'ACCEPTED', premium_amount: 38500000, valid_until: day(9), updated_at: iso(0.4) }, submission: { ...TUGAS.submission, id: U('c', 7), product_type: 'GROUP_HEALTH', status: 'ACCEPTED' } },
  { ...TUGAS, id: U('9', 3), status: 'QUOTED', quoted_at: iso(9), quote: { status: 'REJECTED', premium_amount: 51200000, valid_until: day(3), updated_at: iso(3) }, submission: { ...TUGAS.submission, id: U('c', 8), product_type: 'BONDING', status: 'REJECTED' } }];
const bukaTab = async (page, nama) => { await page.getByRole('tab', { name: nama }).filter({ visible: true }).first().click({ timeout: 6000 }); await page.waitForTimeout(900); };
const pilih = async (page, id, teks) => { const l = page.locator(id); await l.selectOption(teks ? { label: teks } : { index: 3 }); await page.waitForTimeout(300); };
for (const [d, dev] of [['desktop', DESK], ['hp', PHONE]]) {
  await run(`asuransi-${d}`, async () => {
    const { page, ctx, sent } = await open('/insurerapp', { device: dev });
    const batch = BATCHES[2].id;
    await run('unit', async () => {
      await kunjungi(page, `/insurerapp?hal=batch&berkas=batch-${batch}`); await potret(page, `asuransi-${d}-batch`);
      await bukaTab(page, /^Unit/); await potret(page, `asuransi-${d}-unit`);
      await page.locator('details.mj-unit summary').nth(1).click(); await potret(page, `asuransi-${d}-unit-rincian`, true);
      await page.getByRole('searchbox', { name: 'Cari unit' }).fill('9608'); await potret(page, `asuransi-${d}-unit-cari`);
    });
    await run('penawaran', async () => { await kunjungi(page, `/insurerapp?hal=penawaran&berkas=pengajuan-${U('9', 2)}`); await potret(page, `asuransi-${d}-diterima`); });
    await run('profil', async () => { await kunjungi(page, '/insurerapp?hal=profil'); await potret(page, `asuransi-${d}-profil`); });
    await run('server-lama', async () => { GAGAL.add('insurer_list_batch_units'); LAMA_SERVER.add('insurer_list_batch_units'); await kunjungi(page, `/insurerapp?hal=batch&berkas=batch-${batch}`); await bukaTab(page, /^Unit/); await potret(page, `asuransi-${d}-unit-belum`); LAMA_SERVER.clear(); await kunjungi(page, `/insurerapp?hal=batch&berkas=batch-${batch}`); await bukaTab(page, /^Unit/); await potret(page, `asuransi-${d}-unit-gagal`); GAGAL.clear(); });
    console.log('  aksi', [...sent].join(',')); await ctx.close();
  });
  for (const gelap of [false, true]) await run(`b2b-${d}-${gelap ? 'gelap' : 'terang'}`, async () => {
    const x = gelap ? '-gelap' : '';
    const { page, ctx } = await open('/b2bapps', { b2b: true, device: dev, storage: gelap ? { sp_dark_mode: 'true' } : {} });
    for (const h of ['new-quote', 'new-unit', 'new-bulk', 'new-single', 'workshops']) await run(h, async () => { await kunjungi(page, `/b2bapps/${h}`); await potret(page, `b2b-${d}-${h}${x}`); if (!gelap) await potret(page, `b2b-${d}-${h}-penuh`, true); });
    if (!gelap) {
      await run('langkah', async () => {
        await kunjungi(page, '/b2bapps/new-unit');
        await page.locator('#unit-brand').selectOption({ index: 5 }); await page.waitForTimeout(400); await page.locator('#unit-model').selectOption({ index: 1 }); await page.waitForTimeout(300);
        const isi = async (label, nilai) => page.locator(`label:has-text("${label}") + input`).first().fill(nilai);
        await isi('No. plat', 'B 1234 XYZ'); await isi('Nilai pertanggungan', '250000000'); await isi('Harga OTR', '280000000'); await isi('Wilayah', 'Jakarta');
        await potret(page, `b2b-${d}-unit-terisi`);
        await pencet(page, /^Lanjut/); await page.waitForTimeout(900); await potret(page, `b2b-${d}-unit-langkah2`, true);
        await pencet(page, /^Lanjut/); await page.waitForTimeout(900); await potret(page, `b2b-${d}-unit-langkah3`, true);
      });
      await run('pengajuan', async () => { await kunjungi(page, '/b2bapps/new-single'); await pencet(page, /Armada Kendaraan/); await pencet(page, /^Lanjut/); await potret(page, `b2b-${d}-single-langkah2`, true); });
    }
    await ctx.close();
  });
}
await browser.close();
