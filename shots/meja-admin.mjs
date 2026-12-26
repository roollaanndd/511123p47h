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
const ADMIN = { id: U('1', 1), supabaseId: U('1', 1), name: 'Raka Contoh', email: 'raka@contoh.id', phone: '081200000009', role: process.env.PERAN || 'MASTER_ADMIN', verified: true, allowed_apps: null, joined_at: '2026-01-02', created_at: '2026-01-02T02:00:00Z' };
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
async function open(path, { b2b = false, admin = false, device = DESK, storage = {}, peran = null, data = null, gagal = [], tunda = 0 } = {}) {
  const ctx = await browser.newContext({ ...device, locale: 'id-ID', timezoneId: 'Asia/Jakarta', serviceWorkers: 'block' });
  const page = await ctx.newPage(); const user = admin ? { ...ADMIN, ...(peran ? { role: peran } : {}) } : b2b ? B2B : null; page.__data = data; page.__gagal = new Set(gagal); const sent = new Set();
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
    if (tunda && a.startsWith('admin_list')) return new Promise(() => {});
    if (GAGAL.has(a) || page.__gagal.has(a)) return r.fulfill(json(500, { error: 'Gangguan contoh' }));
    const isi = page.__data?.[a] ?? DATA[a]; return r.fulfill(json(200, { data: (typeof isi === 'function' ? isi(body.params ?? body) : isi) ?? null }));
  });
  await page.route('**/rest/v1/**', r => {
    const table = new URL(r.request().url()).pathname.split('/').pop(); const single = (r.request().headers().accept ?? '').includes('vnd.pgrst.object');
    if (table === 'sp_users') return r.fulfill(json(200, single ? { ...user, tc_accepted: true, pin_configured: true } : [{ ...user, tc_accepted: true }]));
    const rows = page.__data?.TABEL?.[table] ?? TABLES[table] ?? []; const res = json(200, single ? rows[0] ?? null : rows);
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
const tap = async (page, name) => { const l = page.getByRole('button', { name }).or(page.getByRole('tab', { name })).filter({ visible: true }).first(); await l.click({ timeout: 6000 }); await page.waitForTimeout(1200); };
const pencet = async (page, name) => { const l = page.getByRole('button', { name }).filter({ visible: true }).first(); await l.click({ timeout: 6000 }); await page.waitForTimeout(1000); };
const lebarLebih = async (page, nama) => { const v = await page.evaluate(() => Math.max(document.documentElement.scrollWidth, innerWidth) - screen.width); if (v > 1) console.log('  MELEBAR', nama, v, 'px'); };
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

/* ── Admin ── */
const MITRA = ['Tari Contoh', 'Yoga Contoh', 'Wulan Contoh', 'Bagas Contoh', 'Intan Contoh', 'Fajar Contoh'];
const am = i => ({ id: U('2', (i % 9) + 1), name: MITRA[i % 6], email: `${MITRA[i % 6].split(' ')[0].toLowerCase()}@contoh.id`, phone: '081200000010', agent_code: `SP-AGT-00${21 + i}`, role: 'AGENT', tier: ['SILVER', 'GOLD', 'PLATINUM'][i % 3], verified: i % 4 !== 3, identity_status: i % 4 === 3 ? 'PENDING' : 'VERIFIED', created_at: iso(20 + i * 9), joined_at: iso(20 + i * 9), is_suspended: false });
const AGEN = Array.from({ length: 9 }, (_, i) => am(i));
const tarik = (n, o) => ({ id: U('3', n), agent_id: AGEN[n % 6].id, amount: 3200000, xendit_fee: 5000, net_amount: 3195000, bank_code: 'BCA', account_number: '1234567890', account_holder_name: MITRA[n % 6], status: 'PENDING_L1', xendit_disbursement_id: null, l1_approved_by: null, l1_approved_at: null, l2_approved_by: null, l2_approved_at: null, l3_approved_by: null, l3_approved_at: null, rejected_by: null, rejected_at: null, rejection_reason: null, disbursed_at: null, scheduled_disburse_at: null, failure_reason: null, created_at: iso(0.6), updated_at: iso(0.6), sp_users: { name: MITRA[n % 6], email: AGEN[n % 6].email, phone: '081200000010', agent_code: AGEN[n % 6].agent_code }, ...o });
const TARIK = [tarik(1, {}), tarik(2, { amount: 31500000, net_amount: 31495000, status: 'PENDING_L2', l1_approved_at: iso(0.4), created_at: iso(1.8), scheduled_disburse_at: iso(-0.2) }), tarik(3, { status: 'APPROVED', amount: 5400000, net_amount: 5395000, l1_approved_at: iso(0.3), l2_approved_at: iso(0.2), created_at: iso(1.1) }), tarik(4, { status: 'DISBURSED', disbursed_at: iso(3), created_at: iso(4), amount: 2100000, net_amount: 2095000 }), tarik(5, { status: 'REJECTED', rejection_reason: 'Nama rekening berbeda dengan KTP', rejected_at: iso(6), created_at: iso(7) })];
ORDERS.forEach((o, i) => Object.assign(o, { agent_id: AGEN[i % 6].id, sp_users: { name: MITRA[i % 6], agent_code: AGEN[i % 6].agent_code } }));
for (let i = 7; i <= 9; i++) ORDERS.push(order(i, { client_name: `${['Lestari', 'Galih', 'Nadia'][i - 7]} Contoh`, status: 'ISSUED', payment_status: 'PAID', issued_at: iso(20 * (i - 5)), created_at: iso(20 * (i - 5) + 2), end_date: day(345 - 20 * (i - 5)), policy_number: `POL-CONTOH-00${i}`, total_premium: 4200000 + i * 310000 }));
const KLAIMA = [
  { id: U('f', 1), claim_number: 'CLM-UJI-01', claim_type: 'TABRAKAN', client_name: 'Joko Contoh', product_type: 'CAR', policy_number: 'POL-CONTOH-0005', incident_date: day(-4), date: day(-4), location: 'Jakarta Selatan', chronology: 'Mobil ditabrak dari belakang saat berhenti di lampu merah.', amount_estimated: 6500000, status: 'SUBMITTED', photos: [], created_at: iso(1), updated_at: iso(1), order_id: ORDERS[4].id },
  { id: U('f', 2), claim_number: 'CLM-UJI-02', claim_type: 'BENCANA', client_name: 'PT Contoh Armada', product_type: 'CAR', incident_date: day(-2), date: day(-2), location: 'Kelapa Gading, Jakarta Utara', chronology: 'Mobil terendam banjir di depan gudang.', amount_estimated: 21000000, status: 'UNDER_REVIEW', photos: [], created_at: iso(1.6), updated_at: iso(0.5), b2b_batch_id: BATCHES[3].id },
  { id: U('f', 3), claim_number: 'CLM-UJI-03', claim_type: 'PENCURIAN', client_name: 'Sari Contoh', product_type: 'CAR', incident_date: day(-20), date: day(-20), location: 'Bekasi', chronology: 'Mobil hilang di parkiran.', amount_estimated: 198000000, amount_approved: 190000000, status: 'APPROVED', photos: [], created_at: iso(18), updated_at: iso(3) },
  { id: U('f', 4), claim_number: 'CLM-UJI-04', claim_type: 'KERUSAKAN_LAIN', client_name: 'Andi Contoh', product_type: 'CAR', incident_date: day(-40), date: day(-40), location: 'Depok', chronology: 'Kaca depan retak.', amount_estimated: 2500000, amount_approved: 2100000, status: 'PAID', photos: [], created_at: iso(38), updated_at: iso(21) },
];
const PEMBAYARAN = ORDERS.slice(0, 7).map((o, i) => ({ id: U('5', i + 1), order_id: o.id, external_id: o.order_number, invoice_url: 'https://checkout.example.com/uji', amount: o.total_premium, currency: 'IDR', status: ['PENDING', 'PAID', 'PAID', 'EXPIRED', 'PAID', 'FAILED', 'PAID'][i], payment_method: 'VIRTUAL_ACCOUNT', payment_channel: 'BCA', paid_amount: o.total_premium, paid_at: iso(i + 0.4), created_at: o.created_at, order_number: o.order_number, client_name: o.client_name, product_name: o.product_name }));
const ASURANSI = ['Asuransi Contoh', 'Asuransi Teladan', 'Asuransi Ilustrasi'].map((n, i) => ({ id: `i${i + 1}`, name: n, code: ['CTH', 'TLD', 'ILS'][i], is_active: i < 2, active: i < 2, logo_url: null, commission_rate: 0.15, created_at: iso(200), pic_name: 'Rina Contoh', pic_email: 'rina@contoh.id' }));
const NOTIFA = [['NEW_ORDER', 'Pesanan baru', 'Klien Contoh, Asuransi Mobil All Risk', 0.1], ['CLAIM_SUBMITTED', 'Klaim baru', 'CLM-UJI-01 dari Joko Contoh', 0.6], ['WITHDRAWAL_REQUEST', 'Penarikan baru', 'Yoga Contoh menarik Rp 3.200.000', 0.6], ['B2B_SUBMISSION', 'Pengajuan korporat baru', 'PT Contoh Armada, armada 14 unit', 1.2], ['NEW_AGENT', 'Mitra baru', 'Fajar Contoh mendaftar', 2]].map(([type, title, body, d], i) => ({ id: U('6', i + 1), type, title, body, read: i > 2, created_at: iso(d) }));
const TIER = [{ id: U('8', 1), agent_id: AGEN[1].id, requested_tier_code: 'PLATINUM', current_tier_code: 'GOLD', requested_by: null, requested_at: iso(1.3), status: 'PENDING', reason: 'Premi 3 bulan terakhir di atas batas Platinum', source: 'AUTO_ELIGIBLE', updated_at: iso(1.3), sp_users: { name: AGEN[1].name, email: AGEN[1].email, agent_code: AGEN[1].agent_code } }];
Object.assign(DATA, {
  admin_stats: { totalOrders: 128, ordersByStatus: { SUBMITTED: 2, UNDER_REVIEW: 1, APPROVED: 1, ISSUED: 97, REJECTED: 9, CANCELLED: 18 }, totalPremiumIssued: 512400000, totalPremiumPaid: 498100000, activeAgents: 46, pendingCommissions: 18250000, topAgents: AGEN.slice(0, 5).map((a, i) => ({ agent_id: a.id, name: a.name, premium: 92000000 - i * 13000000, orders: 21 - i * 3 })) },
  admin_list_orders: ORDERS, admin_list_claims: KLAIMA, admin_list_withdrawals: TARIK, admin_list_tier_requests: TIER, admin_list_notifications: NOTIFA, admin_list_payments: PEMBAYARAN,
  admin_security_stats: { failedLogins24h: 2, activeSessionsCount: 14, lastLoginAt: iso(0.05), blockedEntries: [] }, admin_online_users: { total: 9, byRole: { AGENT: 6, ADMIN: 2, B2B_CLIENT: 1 } }, get_online_users: { total: 9, byRole: { AGENT: 6, ADMIN: 2, B2B_CLIENT: 1 } },
  admin_list_agents: AGEN, admin_list_users: [...AGEN, { ...ADMIN }, { ...B2B }], admin_list_b2b_users: [B2B], admin_b2b_bulk_list_batches: BATCHES, list_active_insurers: ASURANSI, admin_b2b_list_submission_insurers: [], admin_list_pending_agents: AGEN.filter(a => !a.verified),
  admin_list_commissions: ORDERS.slice(0, 6).map((o, i) => ({ id: U('9', i + 1), agent_id: AGEN[i % 6].id, order_id: o.id, policy_number: o.policy_number ?? o.order_number, client_name: o.client_name, product_name: o.product_name, premium_amount: o.total_premium, commission_rate: 0.15, order_number: o.order_number, product_type: 'CAR', commission_amount: Math.round(o.total_premium * 0.15), status: ['PENDING', 'PAID', 'PAID'][i % 3], created_at: o.created_at, sp_users: { name: MITRA[i % 6], agent_code: AGEN[i % 6].agent_code } })),
  admin_list_manual_commission_requests: [], admin_list_deletion_requests: [], admin_activity_log: { rows: [], total: 0 }, admin_list_tiers: [], get_tier_definitions: [], admin_list_product_configs: [], admin_list_ojk_rate_sets: [], admin_list_b2b_fleet_rate_sets: [], admin_list_b2b_plans: [], admin_list_tnc_documents: [], admin_list_policies: [], admin_list_life_applications: [],
  admin_financial_reports: { orders: ORDERS.filter(o => o.status === 'ISSUED').map(o => ({ total_premium: o.total_premium, created_at: o.created_at })), commissions: [], claims: [] },
});
Object.assign(TABLES, { sp_insurers: ASURANSI, sp_endorsements: [{ id: U('4', 1), order_id: ORDERS[4].id, agent_id: AGEN[2].id, type: 'PLATE', description: 'Pelat berubah setelah balik nama', old_value: 'B 1234 SPT', new_value: 'B 4321 SPT', status: 'PENDING', fee: 25000, created_at: iso(0.8), sp_policy_orders: { order_number: ORDERS[4].order_number, client_name: ORDERS[4].client_name }, sp_users: { name: AGEN[2].name, agent_code: AGEN[2].agent_code } }] });

/* ── Meja kerja Admin (v2.91.0) ── */
const FOTO = 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="640" height="480"><rect width="640" height="480" fill="#C9D3CB"/><rect x="90" y="210" width="460" height="130" rx="40" fill="#4C6B57"/><path d="M190 210l60-80h150l70 80z" fill="#7F9A88"/><circle cx="190" cy="340" r="44" fill="#26332B"/><circle cx="450" cy="340" r="44" fill="#26332B"/></svg>');
AGEN.forEach((a, i) => { a.agreement = i === 7 ? null : { accepted_at: iso(1.2), version: '2026-01' }; a.ktp = '3171000000000000'; a.address = 'Jl. Contoh No. 1, Jakarta'; a.trust_score = 80; });
Object.assign(ORDERS[0], { vehicle_details: { ...ORDERS[0].vehicle_details, chassis: 'MHKAB1BA0NJ00UJI', engine: '4D34TU0', plate_region: 'B' }, survey_photos: null });
ORDERS[1].payment_status = 'PAID';
const tugasAsuransi = (n, sub, i, o = {}) => ({ id: U('9', n), submission_id: sub, insurer_id: ASURANSI[i].id, insurer: ASURANSI[i], status: 'ASSIGNED', decision_notes: null, created_at: iso(2), updated_at: iso(2), quoted_at: null, quote: null, ...o });
DATA.admin_b2b_list_submission_insurers = (p) => p.submission_id === U('c', 1) ? [tugasAsuransi(1, U('c', 1), 0, { created_at: iso(2.4), updated_at: iso(2.4) })]
  : p.submission_id === U('c', 2) ? [tugasAsuransi(2, U('c', 2), 0, { status: 'QUOTED', quoted_at: iso(2), quote: { id: U('e', 1), insurer_name: 'Asuransi Contoh', premium_amount: 38500000, valid_until: day(9), status: 'PENDING', terms: 'Risiko sendiri Rp 1.000.000', created_at: iso(2) } }), tugasAsuransi(3, U('c', 2), 1, { status: 'DECLINED', decision_notes: 'Jumlah peserta di bawah batas kami', updated_at: iso(3) })] : [];
DATA.admin_b2b_bulk_get_batch = DATA.b2b_bulk_get_batch;
DATA.admin_list_notifications = [
  { id: U('6', 1), type: 'NEW_ORDER', title: 'Order baru', body: 'Klien Contoh, Asuransi Mobil All Risk', read: false, created_at: iso(0.1), order_id: ORDERS[0].id },
  { id: U('6', 2), type: 'NEW_CLAIM', title: 'Klaim baru', body: 'CLM-UJI-01 dari Joko Contoh', read: false, created_at: iso(0.6), metadata: { claim_id: U('f', 1) } },
  { id: U('6', 3), type: 'NEW_AGENT', title: 'Mitra baru mendaftar', body: 'Bagas Contoh', read: false, created_at: iso(1.2) },
  { id: U('6', 4), type: 'B2B_BULK_SUBMITTED', title: 'Order armada baru', body: 'PT Contoh Armada, 24 unit', read: true, created_at: iso(2), metadata: { batch_id: BATCHES[0].id } },
  { id: U('6', 5), type: 'PAYMENT_CONFIRMED', title: 'Pembayaran diterima', body: 'SP-UJI-0002, Rp 6.380.160', read: true, created_at: iso(2.1), order_id: ORDERS[1].id },
];

/* ── Semua menu Admin (v2.96.0) ── */
ORDERS.forEach((o, i) => { if (o.status === 'ISSUED') o.insurer_name = ['Asuransi Contoh', 'Asuransi Teladan'][i % 2]; });
const PRODUK = [['MRKB4-COMP', 'Mobil All Risk', 'CAR', 'COMPREHENSIVE', 0.2], ['MRKB4-TLO', 'Mobil TLO', 'CAR', 'TLO', 0.15], ['MRKB2-TLO', 'Motor TLO', 'MOTORCYCLE', 'TLO', 0.1]].map(([product_code, product_name, vehicle_type, coverage_type, r], i) => ({ id: U('8', i + 1), product_code, product_name, vehicle_type, coverage_type, base_commission_rate: r, max_discount_rate: r / 2, coin_rate: 0.1, rate_band: 'MID', is_active: i !== 2, notes: null, created_at: iso(90), updated_at: iso(9) }));
const TIERS = [['SILVER', 'Silver', '#94A3B8', 0, 0], ['GOLD', 'Gold', '#D4A017', 10, 50000000], ['PLATINUM', 'Platinum', '#5B7083', 30, 150000000]].map(([code, name, color, n, v], i) => ({ id: U('8', i + 4), code, name, rank: i + 1, color, emoji: null, min_policies_count: n, min_premium_amount: v, coin_bonus_rate: 0.05 * i, l1_override_rate: 0.02, l2_override_rate: 0.01, benefits: { support: 'Bantuan lewat WhatsApp' }, requires_approval: i === 2, approval_roles: ['ADMIN'], is_default: i === 0, is_active: true, created_at: iso(200), updated_at: iso(20) }));
const catat = (i, hari, action, status, detail) => ({ id: i, created_at: iso(hari), actor_id: ADMIN.id, actor_email: 'raka@contoh.id', actor_role: 'ADMIN', action, target_id: null, status, http_status: status === 'OK' ? 200 : 403, duration_ms: 120, param_keys: [], detail, ip: null, user_agent: 'Mozilla/5.0 (Macintosh)' });
Object.assign(DATA, {
  admin_list_product_configs: PRODUK, admin_list_tiers: TIERS, get_tier_definitions: TIERS,
  admin_security_stats: { failedLogins24h: 2, activeSessionsCount: 14, lastLoginAt: iso(0.02), blockedEntries: [], sessionsByHour: [0.01, 0.02, 0.03, 0.05, 0.09, 0.11, 0.2, 0.24, 0.3, 0.44, 0.45, 0.62, 0.7, 0.9].map(d => ({ last_seen: iso(d) })) },
  admin_marketing_overview: [{ id: U('1', 2), name: 'Nita Contoh', jumlah_agen: 14, agen_produktif: 9 }, { id: U('1', 3), name: 'Doni Contoh', jumlah_agen: 11, agen_produktif: 4 }],
  admin_b2b_activity_log: DATA.b2b_my_activity_log.map((x, i) => ({ ...x, actor_email: i % 2 ? 'raka@contoh.id' : 'dina@contoh.id', detail: i ? null : { batch_number: 'SP-B2B-UJI-02', total_amount: 21340000 } })),
  admin_b2b_batch_aging: { as_of: iso(0), window_days: 180, row_count: 4, truncated: false, buckets: [{ key: '0-7', label: '0-7 hari', batches: 2, amount: 111100000 }, { key: '8-30', label: '8-30 hari', batches: 1, amount: 40120000 }], by_status: {} },
  admin_b2b_list_life: [], admin_activity_summary: [['raka@contoh.id', 'ADMIN', 214, 0, 'admin_update_order'], ['nita@contoh.id', 'MARKETING', 63, 2, 'admin_list_agents'], ['tari@contoh.id', 'AGENT', 48, 0, 'create_order']].map(([actor_email, actor_role, total, denied, top_action], i) => ({ actor_id: U('1', i + 1), actor_email, actor_role, total, denied, last_seen: iso(0.02 + i * 0.3), top_action })),
  admin_activity_log: [catat(1, 0.02, 'admin_update_order', 'OK', 'SP-UJI-0001 disetujui'), catat(2, 0.1, 'admin_list_orders', 'OK', null), catat(3, 0.4, 'admin_backup_export', 'DENIED', null)],
  admin_financial_detail: { orders: ORDERS.filter(o => o.status === 'ISSUED').map(o => ({ ...o, commission_amount: Math.round(o.total_premium * 0.15), coin_reward: 120, discount_amount: 150000, net_premium: o.total_premium - 150000 })), commissions: [{ commission_amount: 957000, status: 'PAID' }, { commission_amount: 640000, status: 'PENDING' }], payments: [{ paid_amount: 6380160, status: 'PAID' }], coins: [{ coins: 420, type: 'EARNED' }], agent_count: 46 },
  admin_list_deletion_requests: [{ id: U('8', 8), role: 'CUSTOMER', source: 'APP', reason: 'Tidak dipakai lagi', status: 'PENDING', requested_at: iso(2), processed_at: null, admin_note: null, user: { name: 'Klien Contoh', email: 'klien@contoh.id', phone: '081200000000' }, wallet_balance: 0, open_withdrawals: 0 }],
  admin_list_manual_commission_requests: [{ id: U('8', 9), agent_id: AGEN[0].id, commission_amount: 250000, coin_amount: 0, policy_ref: 'SP-UJI-0005', reason: 'Komisi belum tercatat saat polis terbit', requested_by: U('1', 4), requested_at: iso(1), status: 'PENDING', decided_by: null, decided_at: null, decision_note: null, applied_wallet_tx_id: null, applied_at: null, created_at: iso(1), agent: { id: AGEN[0].id, name: AGEN[0].name, email: AGEN[0].email, agent_code: AGEN[0].agent_code }, requester: { id: U('1', 4), name: 'Finance Contoh', email: 'finance@contoh.id' } }],
  admin_list_tnc_documents: [{ id: U('8', 7), doc_version: '2026-01', title: 'Syarat dan ketentuan contoh', content: '1. Contoh isi syarat dan ketentuan.', is_active: true, published_at: iso(60), published_by: null, created_at: iso(61), updated_at: iso(60) }],
  admin_list_b2b_plans: [{ id: U('8', 6), code: 'HEMAT', name: 'Paket contoh', description: 'Perlindungan dasar untuk armada', loading_rate: 0.05, benefits: ['Derek 24 jam'], pros: ['Premi ringan'], cons: ['Tanpa mobil pengganti'], is_active: true, sort_order: 1, created_at: iso(60), updated_at: iso(60) }],
});
const TEKS = { subject: 'Polis {nama} sudah terbit', preheader: 'Unduh polisnya di aplikasi', eyebrow: 'Polis', heading: 'Polis Anda sudah terbit', intro: 'Halo {nama}', body: ['Polis Anda sudah terbit.'], callout: '', ctaLabel: 'Buka polis', note: '' };
const SURAT = [['policy_issued', 'Polis terbit', 'Dikirim saat polis terbit', 'Nasabah', false], ['welcome_agent', 'Selamat datang mitra', 'Dikirim setelah mitra mendaftar', 'Mitra', false], ['login_code', 'Kode masuk', 'Kode untuk masuk ke aplikasi', 'Semua', true]].map(([key, name, description, audience, locked]) => ({ key, name, description, audience, category: 'Transaksi', trigger: description, locked, vars: [{ key: 'nama', label: 'Nama', sample: 'Klien Contoh' }], hasToken: false, hasCta: true, rows: [], defaults: TEKS, text: TEKS, customized: key === 'welcome_agent', enabled: true }));
DATA.admin_email_overview = { templates: SURAT, stats: { sentToday: 12, dailyCap: 90, paused: false, sent30: 318, failed30: 3, logReady: true, planDailyLimit: 100, planMonthlyLimit: 3000 }, limits: { subject: 120, preheader: 140, eyebrow: 40, heading: 80, intro: 200, body: 600, callout: 200, ctaLabel: 40, note: 200 }, segments: { agents: 'Semua mitra' } };
DATA.admin_email_preview = { html: '<p>Contoh email</p>', subject: 'Polis Klien Contoh sudah terbit' };
TABLES.backups = [{ id: 3, label: 'manual_3', backup_type: 'manual', row_counts: { sp_users: 128, sp_policy_orders: 64, sp_claims: 4 }, tables_list: ['sp_users', 'sp_policy_orders', 'sp_claims'], backup_size_bytes: 482300, checksum: 'a1b2c3d4e5', created_at: iso(3) }, { id: 2, label: 'manual_2', backup_type: 'manual', row_counts: { sp_users: 121, sp_policy_orders: 58 }, tables_list: ['sp_users', 'sp_policy_orders'], backup_size_bytes: 451900, checksum: 'f6a7b8c9d0', created_at: iso(33) }];
const BAGIAN = (process.env.BAGIAN || 'meja,menu,lama1,lama2,hp,keadaan').split(',');
const ke = async (page, alamat, nama, full = false) => run(nama, async () => { await page.goto(`${BASE}${alamat}`, { waitUntil: 'domcontentloaded' }); await page.waitForTimeout(3300); await potret(page, nama, full); });
const LAMA_A = ['contact_leads', 'documents', 'payments', 'commission_ledger', 'manual_credit', 'credit_approvals', 'financial', 'agents', 'agent_agreements', 'tnc_admin', 'user_mgmt', 'account_deletions', 'workshops', 'settings', 'security', 'activity_log'];
const LAMA_B = ['product_config', 'tier_promo', 'insurers', 'ojk_rates', 'b2b_fleet_rates', 'b2b_plans', 'vehicle_pricelist', 'analytics', 'ops_console', 'website_editor', 'portal_icons', 'wa_crm', 'email_crm', 'pathy_ai', 'ai_admin', 'ai_finance', 'pathy_logs'];
const TUGAS = {
  meja: async () => {
    const { page, ctx, sent } = await open('/admin', { admin: true });
    await potret(page, 'd-beranda'); await potret(page, 'd-beranda-penuh', true);
    for (const [nama, id] of [['order', `order-${ORDERS[0].id}`], ['terbit', `order-${ORDERS[2].id}`], ['klaim', `klaim-${U('f', 1)}`], ['bayar-klaim', `klaim-${U('f', 3)}`], ['tarik', `penarikan-${U('3', 1)}`], ['cair', `penarikan-${U('3', 3)}`], ['endorsemen', `endorsemen-${U('4', 1)}`], ['tier', `tier-${U('8', 1)}`], ['mitra', `mitra-${AGEN[3].id}`], ['batch', `batch-${BATCHES[0].id}`], ['ajuan', `pengajuan-${U('c', 3)}`], ['kejar', `pengajuan-${U('c', 1)}`], ['pilih', `pengajuan-${U('c', 2)}`]]) await ke(page, `/admin?berkas=${id}`, `d-berkas-${nama}`);
    console.log('  aksi', [...sent].join(',')); await ctx.close();
  },
  menu: async () => {
    const { page, ctx } = await open('/admin', { admin: true });
    for (const [nama, a] of [['order', '/admin/antrean/polis'], ['klaim', '/admin/klaim'], ['tarik', '/admin/pembayaran/penarikan'], ['endorsemen', '/admin/antrean/endorsement'], ['b2b', '/admin/b2b'], ['kelola', '/admin/b2b?lihat=kelola'], ['angka', '/admin?lihat=angka']]) await ke(page, a, `d-menu-${nama}`);
    await ke(page, '/admin', 'd-x');
    await run('cari', async () => { await page.keyboard.press('Control+k'); await page.waitForTimeout(700); await potret(page, 'd-cari'); await page.keyboard.type('komisi'); await page.waitForTimeout(500); await potret(page, 'd-cari-kata'); await page.keyboard.press('Escape'); await page.waitForTimeout(500); });
    await run('kabar', async () => { await tap(page, /^Notifikasi/); await potret(page, 'd-kabar'); await page.keyboard.press('Escape'); await page.waitForTimeout(500); });
    await run('akun', async () => { await tap(page, 'Akun Anda'); await potret(page, 'd-akun'); await page.keyboard.press('Escape'); await page.waitForTimeout(500); });
    await run('asuransi', async () => { await tap(page, /^Portal Asuransi$/); await potret(page, 'd-asuransi'); await page.keyboard.press('Escape'); await page.waitForTimeout(500); });
    await run('lipat', async () => { await tap(page, /^Aplikasi/); await tap(page, /^Produk dan harga/); await potret(page, 'd-lipat'); });
    await ctx.close();
  },
  lama1: async () => { const { page, ctx } = await open('/admin', { admin: true }); for (const m of LAMA_A) await ke(page, `/admin/${m}`, `d-lama-${m}`); await ctx.close(); },
  lama2: async () => { const { page, ctx } = await open('/admin', { admin: true }); for (const m of LAMA_B) await ke(page, `/admin/${m}`, `d-lama-${m}`); await ctx.close(); },
  hp: async () => {
    const { page, ctx } = await open('/admin', { admin: true, device: PHONE });
    await potret(page, 'h-beranda'); await potret(page, 'h-beranda-penuh', true);
    for (const [nama, a] of [['order', `/admin?berkas=order-${ORDERS[0].id}`], ['tarik', `/admin?berkas=penarikan-${U('3', 1)}`], ['batch', `/admin?berkas=batch-${BATCHES[0].id}`], ['menu-order', '/admin/antrean/polis'], ['menu-klaim', '/admin/klaim'], ['menu-b2b', '/admin/b2b'], ['agents', '/admin/mitra'], ['payments', '/admin/pembayaran'], ['settings', '/admin/pengaturan'], ['angka', '/admin?lihat=angka'], ['user_mgmt', '/admin/pengguna'], ['financial', '/admin/keuangan']]) await ke(page, a, `h-${nama}`);
    await ke(page, '/admin', 'h-x');
    await run('lainnya', async () => { await tap(page, 'Lainnya'); await potret(page, 'h-lainnya'); await page.keyboard.press('Escape'); await page.waitForTimeout(600); });
    await run('kabar', async () => { await tap(page, /^Notifikasi/); await potret(page, 'h-kabar'); await page.keyboard.press('Escape'); await page.waitForTimeout(600); });
    await run('akun', async () => { await tap(page, 'Akun Anda'); await potret(page, 'h-akun'); });
    await ctx.close();
  },
  hp2: async () => { const { page, ctx } = await open('/admin', { admin: true, device: PHONE }); for (const m of [...LAMA_A, ...LAMA_B].filter(x => !['agents', 'payments', 'settings', 'analytics', 'user_mgmt', 'financial'].includes(x))) await ke(page, `/admin/${m}`, `h2-${m}`); await ctx.close(); },
  dialog: async () => {
    const { page, ctx } = await open('/admin', { admin: true });
    const buka = async (nama, alamat, langkah) => run(nama, async () => { await page.goto(`${BASE}${alamat}`, { waitUntil: 'domcontentloaded' }); await page.waitForTimeout(3300); await langkah(); await potret(page, `g-${nama}`); });
    await buka('angka-90', '/admin/analytics', () => tap(page, '90 hari'));
    await buka('angka-tahun', '/admin/analytics', () => tap(page, '1 tahun'));
    await buka('tambah-mitra', '/admin/agents', () => tap(page, /Tambah mitra/));
    await buka('tambah-pengguna', '/admin/user_mgmt', () => tap(page, /Tambah pengguna/));
    await buka('mitra-teratas', '/admin/user_mgmt', () => tap(page, 'Mitra teratas'));
    await buka('tambah-produk', '/admin/product_config', () => tap(page, /Tambah produk/));
    await buka('ubah-tier', '/admin/tier_promo', () => tap(page, /^Ubah$/));
    await buka('tambah-asuransi', '/admin/insurers', () => tap(page, /Tambah perusahaan/));
    await buka('tambah-harga', '/admin/vehicle_pricelist', () => tap(page, /Tambah harga/));
    await buka('tambah-paket', '/admin/b2b_plans', () => tap(page, /Tambah paket/));
    await buka('salinan', '/admin/settings', () => tap(page, /Buat salinan/));
    await buka('b2b-pengguna', '/admin/b2b?lihat=kelola', () => tap(page, /Tambah pengguna/));
    await buka('b2b-order', '/admin/b2b?lihat=kelola', () => tap(page, /^Order armada/));
    await buka('b2b-ajuan', '/admin/b2b?lihat=kelola', () => tap(page, /^Pengajuan/));
    await buka('b2b-jejak', '/admin/b2b?lihat=kelola', () => tap(page, /^Jejak order/));
    await buka('email-template', '/admin/email_crm', () => tap(page, 'Template'));
    await buka('ubah-asuransi', '/admin/insurers', () => tap(page, /^Ubah$/));
    await buka('hapus-akun', '/admin/account_deletions', () => tap(page, /Setujui hapus/));
    await buka('harga-bawaan', '/admin/vehicle_pricelist', () => tap(page, /Ambil harga bawaan/));
    await buka('rincian-pengguna', '/admin/user_mgmt', () => tap(page, /Yoga Contoh/));
    await buka('aplikasi', '/admin/user_mgmt', async () => { await page.getByTitle('Ubah akses aplikasi').first().click({ timeout: 6000 }); });
    await buka('jejak-orang', '/admin/activity_log', async () => { await page.getByText('raka@contoh.id').first().click({ timeout: 6000 }); await page.waitForTimeout(1200); });
    await ctx.close();
    const hp = await open('/admin', { admin: true, device: PHONE });
    const bukaHp = async (nama, alamat, langkah) => run(nama, async () => { await hp.page.goto(`${BASE}${alamat}`, { waitUntil: 'domcontentloaded' }); await hp.page.waitForTimeout(3300); await langkah(); await potret(hp.page, `gh-${nama}`); });
    await bukaHp('kelola', '/admin/b2b?lihat=kelola', async () => {});
    await bukaHp('jejak', '/admin/b2b?lihat=kelola', () => tap(hp.page, /^Jejak order/));
    await bukaHp('tambah-pengguna', '/admin/user_mgmt', () => tap(hp.page, /Tambah pengguna/));
    await bukaHp('tambah-mitra', '/admin/agents', () => tap(hp.page, /Tambah mitra/));
    await bukaHp('ubah-asuransi', '/admin/insurers', () => tap(hp.page, /^Ubah$/));
    await bukaHp('tier', '/admin/tier_promo', () => tap(hp.page, /^Ubah$/));
    await bukaHp('salinan', '/admin/settings', () => tap(hp.page, /Buat salinan/));
    await bukaHp('angka-penuh', '/admin/analytics', async () => { await shot(hp.page, 'gh-angka-full', true); });
    await hp.ctx.close();
  },
  keadaan: async () => {
    const satu = async (nama, opsi, alamat = '/admin') => run(nama, async () => { const { page, ctx } = await open(alamat, { admin: true, ...opsi }); await potret(page, nama); await ctx.close(); });
    const KOSONG = { admin_list_orders: [], admin_list_claims: [], admin_list_withdrawals: [], admin_list_tier_requests: [], admin_list_pending_agents: [], admin_b2b_bulk_list_batches: [], admin_list_notifications: [], TABEL: { sp_endorsements: [], sp_b2b_submissions: [] } };
    await satu('k-sebagian', { gagal: ['admin_list_claims', 'admin_list_withdrawals'] });
    await satu('k-gagal', { gagal: ['admin_list_orders', 'admin_list_claims', 'admin_list_withdrawals', 'admin_list_tier_requests', 'admin_list_pending_agents', 'admin_b2b_bulk_list_batches'], data: { TABEL: { sp_endorsements: [] } } });
    await satu('k-kosong', { data: KOSONG });
    await satu('k-kosong-klaim', { data: KOSONG }, '/admin/klaim');
    await satu('k-memuat', { tunda: 1 });
    await satu('k-angka-gagal', { gagal: ['admin_list_orders', 'admin_stats', 'admin_b2b_bulk_list_batches'] }, '/admin/analytics');
    await satu('k-angka-kosong', { data: KOSONG }, '/admin/analytics');
    await satu('k-bayar-gagal', { gagal: ['admin_list_payments'] }, '/admin/payments');
    await satu('k-bayar-kosong', { data: { admin_list_payments: [] } }, '/admin/payments');
    await satu('k-aman-gagal', { gagal: ['admin_security_stats'] }, '/admin/security');
    await satu('k-atur-kosong', { data: { TABEL: { backups: [] } } }, '/admin/settings');
    await satu('k-atur-admin', { peran: 'ADMIN' }, '/admin/settings');
    await satu('k-finance', { peran: 'FINANCE_MANAGER' });
    await satu('k-finance-l1', { peran: 'FINANCE' });
    await satu('k-admin-hp', { peran: 'ADMIN', device: PHONE });
  },
};
await Promise.all(BAGIAN.map((b) => run(b, TUGAS[b])));
await browser.close();
