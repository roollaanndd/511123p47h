// Foto layar Portal B2B dan Portal Asuransi dengan data contoh. Semua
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
const pencet = async (page, name) => { const l = page.getByRole('button', { name }).filter({ visible: true }).first(); await l.click({ timeout: 6000 }); await page.waitForTimeout(1000); };
const lebarLebih = async (page, nama) => { const v = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth); if (v > 1) console.log('  MELEBAR', nama, v, 'px'); };
const potret = async (page, nama, full = false) => { await lebarLebih(page, nama); await shot(page, nama, full); };
const ANTREAN = (process.env.BAGIAN ?? 'asuransi,b2b').split(',');
for (const [d, dev] of [['desktop', DESK], ['hp', PHONE]]) {
  if (ANTREAN.includes('asuransi')) {
    await run(`asuransi-${d}`, async () => {
      const { page, ctx, sent } = await open('/insurerapp', { device: dev });
      await potret(page, `asuransi-${d}-beranda`);
      await potret(page, `asuransi-${d}-beranda-penuh`, true);
      await run('putus', async () => {
        await page.goto(`${BASE}/insurerapp?berkas=order-${U('d', 1)}`); await page.waitForTimeout(4000);
        await potret(page, `asuransi-${d}-order`, d === 'hp');
        await pencet(page, 'Setujui'); await potret(page, `asuransi-${d}-order-yakin`);
        await pencet(page, 'Ya, setujui'); await page.waitForTimeout(1500); await potret(page, `asuransi-${d}-order-kabar`);
      });
      await run('dokumen', async () => { await page.getByRole('tab', { name: /Dokumen/ }).click(); await potret(page, `asuransi-${d}-order-dokumen`); await page.getByRole('tab', { name: /Riwayat/ }).click(); await potret(page, `asuransi-${d}-order-riwayat`); });
      await run('polis', async () => { await page.goto(`${BASE}/insurerapp?berkas=order-${U('d', 3)}`); await page.waitForTimeout(3500); await potret(page, `asuransi-${d}-epolis`); });
      await run('tawar', async () => { await page.goto(`${BASE}/insurerapp?berkas=pengajuan-${U('9', 1)}`); await page.waitForTimeout(3500); await potret(page, `asuransi-${d}-pengajuan`); await pencet(page, 'Buat penawaran'); await page.getByLabel(/Premi setahun/).fill('125000000'); await potret(page, `asuransi-${d}-pengajuan-tawar`); });
      await run('klaim', async () => { await page.goto(`${BASE}/insurerapp?berkas=klaim-${U('f', 1)}`); await page.waitForTimeout(3500); await potret(page, `asuransi-${d}-klaim-berkas`); });
      await run('cari', async () => { await page.keyboard.press('Control+k'); await page.waitForTimeout(700); await potret(page, `asuransi-${d}-cari`); await page.keyboard.type('budi'); await page.waitForTimeout(600); await potret(page, `asuransi-${d}-cari-isi`); await page.keyboard.press('Escape'); });
      await run('kabar', async () => { await pencet(page, /^Notifikasi/); await potret(page, `asuransi-${d}-kabar`); await page.keyboard.press('Escape'); });
      for (const h of ['polis', 'batch', 'penawaran', 'klaim', 'pembayaran', 'profil']) await run(h, async () => { await page.goto(`${BASE}/insurerapp?hal=${h}`); await page.waitForTimeout(3500); await potret(page, `asuransi-${d}-menu-${h}`); });
      await run('polis-isi', async () => { await page.goto(`${BASE}/insurerapp?hal=polis&berkas=order-${U('d', 2)}`); await page.waitForTimeout(3500); await potret(page, `asuransi-${d}-menu-polis-berkas`); });
      await run('polis-saring', async () => { await page.goto(`${BASE}/insurerapp?hal=polis`); await page.waitForTimeout(3500); await pencet(page, /^Perlu keputusan/); await page.getByRole('searchbox').first().fill('budi'); await potret(page, `asuransi-${d}-menu-polis-cari`); await page.getByRole('searchbox').first().fill('tidak ada'); await potret(page, `asuransi-${d}-menu-polis-nihil`); });
      if (d === 'hp') await run('lainnya', async () => { await pencet(page, /Lainnya/); await potret(page, `asuransi-hp-lainnya`); });
      console.log('  aksi', [...sent].join(','));
      await ctx.close();
    });
    await run(`asuransi-${d}-gelap`, async () => { const { page, ctx } = await open(`/insurerapp?berkas=order-${U('d', 1)}`, { device: dev, storage: { sp_dark_mode: 'true' } }); await potret(page, `asuransi-${d}-gelap`); await ctx.close(); });
  }
  if (ANTREAN.includes('b2b')) {
    await run(`b2b-${d}`, async () => {
      const { page, ctx, sent } = await open('/b2bapps', { b2b: true, device: dev });
      await potret(page, `b2b-${d}-beranda`); await potret(page, `b2b-${d}-beranda-penuh`, true);
      for (const [nama, id] of [['bayar', `batch-${U('b', 2)}`], ['jawab', `pengajuan-${U('c', 1)}`], ['tawaran', `pengajuan-${U('c', 2)}`], ['terbit', `batch-${U('b', 4)}`]]) {
        await run(nama, async () => { await page.goto(`${BASE}/b2bapps/berkas/${id}`); await page.waitForTimeout(4500); await potret(page, `b2b-${d}-${nama}`, d === 'hp'); });
      }
      await run('cari', async () => { await page.keyboard.press('Control+k'); await page.waitForTimeout(700); await potret(page, `b2b-${d}-cari`); await page.keyboard.type('9340'); await page.waitForTimeout(1800); await potret(page, `b2b-${d}-cari-isi`); await page.keyboard.press('Escape'); });
      await run('kabar', async () => { await pencet(page, /^Notifikasi/); await potret(page, `b2b-${d}-kabar`); await page.keyboard.press('Escape'); });
      for (const h of ['submissions', 'batches', 'quotes', 'new-unit', 'new-bulk', 'fleet', 'payments', 'documents', 'analytics', 'audit', 'profile', 'faq']) await run(h, async () => { await page.goto(`${BASE}/b2bapps/${h}`); await page.waitForTimeout(3800); await potret(page, `b2b-${d}-menu-${h}`); });
      await run('banding', async () => { await page.goto(`${BASE}/b2bapps/quotes?berkas=pengajuan-${U('c', 2)}`); await page.waitForTimeout(4000); await potret(page, `b2b-${d}-banding`, true); });
      await run('unit', async () => { await page.goto(`${BASE}/b2bapps/batches?berkas=batch-${U('b', 2)}`); await page.waitForTimeout(4000); await page.locator('.mj-unit summary').nth(2).click(); await potret(page, `b2b-${d}-unit`, true); });
      if (d === 'hp') await run('lainnya', async () => { await pencet(page, /Lainnya/); await potret(page, `b2b-hp-lainnya`); });
      console.log('  aksi', [...sent].join(','));
      await ctx.close();
    });
    await run(`b2b-${d}-gelap`, async () => { const { page, ctx } = await open('/b2bapps', { b2b: true, device: dev, storage: { sp_dark_mode: 'true' } }); await potret(page, `b2b-${d}-gelap`); await ctx.close(); });
  }
}
await browser.close();
