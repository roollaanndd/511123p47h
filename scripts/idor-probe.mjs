#!/usr/bin/env node
// Uji akses dua-akun (IDOR) terhadap data-gateway. HANYA BACA: tidak mengubah data.
//
// Pakai dua akun UJI (bukan akun produksi sungguhan), idealnya di proyek staging:
//   SUPABASE_URL=... SUPABASE_ANON_KEY=... \
//   A_EMAIL=... A_PASSWORD=... B_EMAIL=... B_PASSWORD=... \
//   node scripts/idor-probe.mjs
// Kredensial hanya dibaca dari environment dan tidak pernah dicetak.
// Akun B sebaiknya sudah punya minimal satu order. Keluar dengan kode 1 bila ada celah.

const need = ['SUPABASE_URL', 'SUPABASE_ANON_KEY', 'A_EMAIL', 'A_PASSWORD', 'B_EMAIL', 'B_PASSWORD'];
const missing = need.filter((k) => !process.env[k]);
if (missing.length) { console.error('Env belum lengkap:', missing.join(', ')); process.exit(2); }
const { SUPABASE_URL, SUPABASE_ANON_KEY } = process.env;

async function login(email, password) {
  const r = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { apikey: SUPABASE_ANON_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  if (!r.ok) throw new Error(`Login gagal (${r.status})`);
  return (await r.json()).access_token;
}
const gw = (token) => async (action, params = {}) => {
  const r = await fetch(`${SUPABASE_URL}/functions/v1/data-gateway`, {
    method: 'POST',
    headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ action, params }),
  });
  let body = null; try { body = await r.json(); } catch { /* kosong */ }
  return { status: r.status, body };
};

const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ' — ' + detail : ''}`); };
const denied = (r) => r.status === 401 || r.status === 403 || r.status === 404 || !!r.body?.error;

const [tokA, tokB] = await Promise.all([login(process.env.A_EMAIL, process.env.A_PASSWORD), login(process.env.B_EMAIL, process.env.B_PASSWORD)]);
const A = gw(tokA), B = gw(tokB);

const bOrders = (await B('get_my_orders')).body?.data ?? [];
const bOrder = bOrders[0];
if (!bOrder) console.warn('PERINGATAN: akun B belum punya order; sebagian uji dilewati.');

if (bOrder) {
  const aOrders = (await A('get_my_orders')).body?.data ?? [];
  check('A tidak melihat order milik B di get_my_orders', !aOrders.some((o) => o.id === bOrder.id));
  const doc = await A('documents_signed_url', { bucket: 'order-documents', path: `${bOrder.order_number}/x.pdf` });
  check('A ditolak mengunduh dokumen order B', denied(doc), `status ${doc.status}`);
  const list = await A('documents_list', { entity_type: 'policy_order', entity_id: bOrder.order_number });
  check('A ditolak mendaftar dokumen order B', denied(list), `status ${list.status}`);
  const adm = await A('admin_get_order', { order_id: bOrder.id });
  check('A ditolak admin_get_order', denied(adm), `status ${adm.status}`);
  const r2 = await A('r2_download_url', { key: `policy_order/${bOrder.id}/STNK/x.pdf` });
  check('A ditolak r2_download_url untuk order B', denied(r2), `status ${r2.status}`);
}

const bProfile = (await B('get_my_profile')).body?.data;
if (bProfile?.id) {
  const own = await A('get_agent_stats', {});
  const probe = await A('get_agent_stats', { agent_id: bProfile.id });
  check('A tidak bisa membaca statistik B lewat agent_id (hasil sama dengan statistik A sendiri)',
    JSON.stringify(own.body?.data) === JSON.stringify(probe.body?.data), `status ${probe.status}`);
  const ag = await A('admin_list_clients', { agent_id: bProfile.id });
  check('A tidak melihat klien milik B lewat agent_id', !(ag.body?.data ?? []).some((c) => c.agent_id === bProfile.id));
  const ak = await A('r2_download_url', { key: `agent/${bProfile.id}/KTP/x.jpg` });
  check('A ditolak mengunduh KTP milik B (R2)', denied(ak), `status ${ak.status}`);
}

for (const action of ['admin_list_users', 'admin_list_policies', 'admin_list_orders', 'award_coins']) {
  const r = await A(action, {});
  check(`A (non-admin) ditolak ${action}`, r.status === 403 || r.status === 401 || !!r.body?.error);
}

const anon = await fetch(`${SUPABASE_URL}/functions/v1/data-gateway`, { method: 'POST', headers: { apikey: SUPABASE_ANON_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'get_my_orders', params: {} }) });
check('Tanpa token ditolak', anon.status === 401 || anon.status === 403, `status ${anon.status}`);

const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} lulus${failed ? `, ${failed} GAGAL — jangan rilis` : ''}`);
process.exit(failed ? 1 : 0);
