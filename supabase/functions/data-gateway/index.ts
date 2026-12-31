// ─────────────────────────────────────────────────────────────────────────────
// SurePath secure data gateway — thin dispatcher (v1.30.0)
//
// Deploy: JANGAN deploy fungsi ini dengan menempelkan isi bundel secara inline.
// 21 Okt 2026 cara itu memotong payload di ~8 KB tanpa error, Supabase menerima
// potongannya karena sintaksnya kebetulan valid, dan gateway terdeploy TANPA
// Deno.serve sama sekali — kelima portal mati dan kegagalannya diam. Bundelnya
// ~104 KB; pakai integrasi Supabase-GitHub atau CLI, yang mengirim berkas utuh.
//
// All action logic is in actions/*.ts domain modules.
// This file handles: CORS, health check, auth, rate limiting, dispatch.
//
//   browser ──(Supabase JWT)──▶ data-gateway ──(service_role)──▶ Postgres
//                                   │
//                                   └─ dispatches to domain modules:
//                                      users, orders, claims, wallet, insurers,
//                                      agents, notifications, admin, misc
// ─────────────────────────────────────────────────────────────────────────────

import { createClient } from 'npm:@supabase/supabase-js@2';
import type { GatewayContext, ActionResult } from './actions/types.ts';
import { evaluateTrust } from '../_shared/trust.ts';
import { clientIpFromHeaders, canUseEmailIdentity } from '../_shared/identity.ts';
import { handleUsersAction } from './actions/users.ts';
import { handleOrdersAction } from './actions/orders.ts';
import { handleOrderRevisionAction } from './actions/orderRevision.ts';
import { handleClaimsAction } from './actions/claims.ts';
import { handleWalletAction } from './actions/wallet.ts';
import { handleInsurersAction } from './actions/insurers.ts';
import { handleInsurerLoginAction } from './actions/insurerLogin.ts';
import { handleAgentsAction } from './actions/agents.ts';
import { handleNotificationsAction } from './actions/notifications.ts';
import { handleAdminAction } from './actions/admin.ts';
import { handleContactLeadsAction } from './actions/contactLeads.ts';
import { handleMiscAction } from './actions/misc.ts';
import { checkRateLimit as sharedCheckRateLimit } from '../_shared/rateLimit.ts';
import { watchBulkRead } from '../_shared/bulkReadWatch.ts';
import { isNoiseAction, buildActivityDetail, resolveActivityTarget, withFailureDetail } from '../_shared/activity.ts';
import { handleTiersAction } from './actions/tiers.ts';
// migration-apply removed v1.53.0 — the migration it applied has been
// deployed and a MASTER_ADMIN-only SQL executor via HTTP is unnecessary
// attack surface.
import { handleQuotationsAction } from './actions/quotations.ts';
import { handleMarketingAction } from './actions/marketing.ts';
import { handleMitraAccountsAction } from './actions/mitraAccounts.ts';
import { handleDocumentsAction } from './actions/documents.ts';
import { handleB2BBulkAction } from './actions/b2bBulk.ts';
import { handleB2BClaimsAction } from './actions/b2bClaims.ts';
import { insurerIdFromAppMetadata } from '../_shared/b2bAccess.ts';
import { denyInsurerAccount } from '../_shared/insurerAccount.ts';
import { denyOperator, OPERATOR_ROLE, trimForOperator } from '../_shared/operatorScope.ts';
import { handleB2BSettingsAction } from './actions/b2bSettings.ts';
import { handleManualCommissionAction } from './actions/manualCommission.ts';
import { handleFinanceRevenueAction } from './actions/financeRevenue.ts';
import { handleAgentPinAction } from './actions/agentPin.ts';
import { handleAgentKycAction } from './actions/agentKyc.ts';
import { handleWorkshopPartnersAction } from './actions/workshopPartners.ts';
import { handleR2Action } from './actions/r2.ts';
import { handleWelcomeAction } from './actions/welcome.ts';
import { handleEmailCrmAction } from './actions/emailCrm.ts';
import { handlePasswordResetAction, handleEmailMagicLinkAction } from './actions/passwordReset.ts';
import { handleSignupEmailAction } from './actions/signupEmail.ts';
import { handleEmailUnsubscribeAction } from './actions/emailUnsubscribe.ts';
import { handleAccountDeletionAction } from './actions/accountDeletion.ts';
import { handleSppaAction } from './actions/sppa.ts';
import { handleTrailAction } from './actions/trail.ts';
import { bindTrailWho, keepAlive, noteTrail, readNote, refusalNote, sourceForRole, trailFetch, type TrailWho } from '../_shared/trail.ts';
import { sendCatalogEmail as sendCatalogEmailShared } from '../_shared/emailNotify.ts';
import { decoyAccess, handleDecoyRoute, withHoneytoken, DECOY_ROUTES } from '../_shared/security.ts';
import { timingSafeEqualStr } from '../_shared/timingSafe.ts';

// Decoy routes — rute palsu yang tidak pernah digunakan aplikasi sah.
// Sering dicoba attacker untuk mencari backdoor / bypass auth.
// (Didefinisikan di _shared/security.ts dan diimpor di atas.)

// CORS allowlist
const ALLOWED_ORIGINS = ['https://myinsurepath.com', 'https://www.myinsurepath.com'];
// Scoped to this account's Vercel team slug — see supabase/functions/_shared/cors.ts
// for why an unscoped *.vercel.app pattern is too broad.
const PREVIEW_RE = /^https:\/\/[a-z0-9-]+-roollaanndds-projects\.vercel\.app$/i;
const LOCAL_RE = /^(https?|capacitor):\/\/localhost(:\d+)?$/i;
function corsHeaders(origin: string | null): Record<string, string> {
  const allow = origin && (ALLOWED_ORIGINS.includes(origin) || PREVIEW_RE.test(origin) || LOCAL_RE.test(origin)) ? origin : ALLOWED_ORIGINS[0];
  return { 'Access-Control-Allow-Origin': allow, 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Vary': 'Origin' };
}

// INSURANCE_ADMIN sengaja tidak termasuk (SEC-02): bukan staf SurePath, hanya
// memakai /insurerapp. Gerbangnya di _shared/insurerAccount.ts.
const ADMIN_ROLES = ['MASTER_ADMIN', 'ADMIN', 'FINANCE', 'FINANCE_MANAGER', 'FINANCE_DIRECTOR', 'OPERATOR'];
// FIX v2.9.17 (audit 2026-11-19, H1): OPERATOR adalah peran operasional — ia
// butuh antrean (order, klaim, verifikasi agen), bukan kredensial mitra.
// `isAdmin` sengaja tetap luas supaya antrean operator tidak pecah, tetapi
// aksi yang menerbitkan/membuka kredensial atau mengubah konfigurasi partner
// (token insurer, API key insurer, CRUD insurer) dibatasi ke peran inti.
const CORE_ADMIN_ROLES = ['MASTER_ADMIN', 'ADMIN'];
// Rate OJK mengubah harga semua produk: hanya admin inti.
const RATE_ADMIN_ROLES = ['MASTER_ADMIN', 'ADMIN'];
// FIX v1.44.0 (pentest C2): FINANCE_ROLES excludes OPERATOR — operators should not
// create/update commissions or credit wallets. Previously OPERATOR was in ADMIN_ROLES
// which gave them full financial access via admin_create_commission.
const FINANCE_ROLES = ['MASTER_ADMIN', 'ADMIN', 'FINANCE', 'FINANCE_MANAGER', 'FINANCE_DIRECTOR'];

interface Caller { authId: string; email: string; spUser: Record<string, any> | null; role: string | null; isAdmin: boolean; isCoreAdmin: boolean; isRateAdmin: boolean; isFinanceAdmin: boolean; insurerId: string | null; userMetadata: Record<string, any> | null; ownerId: string; ownerIds: string[]; emailConfirmedAt: string | null; }

const PUBLIC_ACTIONS = new Set(['submit_contact_lead', 'request_password_reset', 'request_email_login_link', 'register_with_email', 'resend_signup_verification', 'email_unsubscribe', 'insurer_request_login_code', 'insurer_verify_login_code', 'get_insurer_review', 'submit_insurer_decision', 'get_insurer_dashboard', 'insurer_logout', 'insurer_submit_decision_authed', 'insurer_list_payments', 'insurer_list_claims', 'insurer_claim_photos', 'insurer_update_claim', 'insurer_upload_policy', 'insurer_policy_request_upload_url', 'insurer_list_order_documents', 'get_public_quotation', 'confirm_public_quotation', 'insurer_list_bulk_batches', 'insurer_list_batch_units', 'insurer_bulk_request_upload_url', 'insurer_upload_bulk_master_policy', 'insurer_list_b2b_submissions', 'insurer_submit_b2b_quote',
  // v2.34.1: portal Insurer tidak membawa JWT (token insurer di params, divalidasi
  // di actions/insurers.ts). Dua aksi profil ini dulu tidak terdaftar sehingga
  // unggah logo dan simpan profil selalu ditolak 401.
  'insurer_logo_request_upload_url', 'insurer_update_profile',
  // v2.35.0: halaman publik /polis/:token. Token HMAC diverifikasi di
  // actions/orders.ts; tanpa token sah tidak ada data yang keluar.
  'get_public_policy',
  // Halaman publik /sppa/:token: nasabah membaca dan menyetujui SPPA sebelum
  // bayar. Token HMAC (label sppa-link-v1) diverifikasi di actions/sppa.ts.
  'get_public_sppa', 'confirm_public_sppa']);

// FIX v2.9.18 (security audit): internal server-to-server actions (such as
// wacrm-webhook forwarding HMAC-verified events) MUST NEVER sit in
// PUBLIC_ACTIONS. They require a constant-time verified service-role bearer
// token so unauthenticated callers cannot spoof webhook events or spam admin
// notifications.
const INTERNAL_SERVICE_ACTIONS = new Set(['wacrm_webhook_event']);

Deno.serve(async (req) => {
  const CORS = corsHeaders(req.headers.get('origin'));
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });

  // Health check
  if (req.method === 'GET') {
    return new Response(JSON.stringify({ status: 'ok', service: 'data-gateway', version: '1.33.1', timestamp: new Date().toISOString() }), { headers: { ...CORS, 'Content-Type': 'application/json', 'X-Request-ID': crypto.randomUUID() } });
  }

  const requestId = crypto.randomUUID();
  const json = (body: unknown, status = 200) => {
    const res = new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json', 'X-Request-ID': requestId } });
    return withHoneytoken(res);
  };

  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  // Diisi begitu ada, supaya kegagalan yang tak terduga pun tercatat.
  let failed: (() => void) | null = null;
  try {
    const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
    const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
    const ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
    if (!SUPABASE_URL || !SERVICE_KEY) return json({ error: 'Server misconfiguration' }, 500);

    // ── Decoy route guard (v2.9.20) ───────────────────────────────────────
    // Rute palsu yang dicoba attacker untuk mencari backdoor. Aplikasi sah
    // tidak akan pernah memanggil rute ini — setiap akses dicatat dan
    // dikembalikan respons palsu, tanpa mengakibatkan error pada aplikasi asli.
    const url = new URL(req.url);
    if (DECOY_ROUTES.has(url.pathname)) {
      const decoyDb = createClient(SUPABASE_URL, SERVICE_KEY);
      return handleDecoyRoute(decoyDb, url.pathname, req);
    }

    const TELEGRAM_TOKEN = Deno.env.get('TELEGRAM_BOT_TOKEN') ?? '';
    const TELEGRAM_CHAT_ID = Deno.env.get('TELEGRAM_ADMIN_CHAT_ID') ?? '';
    const RESEND_KEY = Deno.env.get('RESEND_API_KEY') ?? Deno.env.get('RESEND_KEY') ?? '';

    const sendTelegram = (text: string): void => {
      if (!TELEGRAM_TOKEN || !TELEGRAM_CHAT_ID) return;
      fetch(`https://api.telegram.org/bot${TELEGRAM_TOKEN}/sendMessage`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ chat_id: TELEGRAM_CHAT_ID, text, parse_mode: 'HTML', disable_web_page_preview: true }) }).then(() => {}, () => {});
    };

    // Parse action early
    let parsed: any;
    try { parsed = await req.json(); } catch { parsed = { action: null }; }
    const { action, params = {} } = parsed;
    if (!action) return json({ error: 'Missing action' }, 400);

    // Jejak (v2.108.0): setiap permintaan ke database menyebut pelakunya. Isinya
    // dilengkapi setelah pemanggil dikenali di bawah.
    const who: TrailWho = { source: 'gateway', request: requestId };
    const db = createClient(SUPABASE_URL, SERVICE_KEY, { global: { fetch: trailFetch(() => who) } });
    bindTrailWho(db, who);
    failed = () => { const n = refusalNote(String(action), 500, who); if (n) noteTrail(db, n); };

    // Rate limiting helper — sourced from the shared module (also used by
    // standalone AI/OCR edge functions outside this gateway).
    const checkRateLimit = (identifier: string, limit: number): Promise<boolean> =>
      sharedCheckRateLimit(db, identifier, action, limit);

    // Activity log helper
    const logActivity = (insurerId: string | null, orderId: string | null, logAction: string, details: Record<string, unknown> = {}): void => {
      const ip = clientIpFromHeaders((h) => req.headers.get(h));
      const userAgent = req.headers.get('user-agent')?.slice(0, 255) ?? null;
      keepAlive(db.from('sp_insurer_activity_log').insert({ insurer_id: insurerId, order_id: orderId, action: logAction, details: { ...details, ip, user_agent: userAgent }, ip_address: ip, user_agent: userAgent }));
    };

    // ── Jejak aktivitas per pengguna (v2.5.14) ──────────────────────────
    //
    // Dipasang di dispatcher, bukan di 100+ action satu per satu. Setiap aksi
    // terautentikasi lewat sini dengan caller yang SUDAH diverifikasi, jadi
    // cakupannya lengkap dengan sendirinya dan tidak bisa dipalsukan klien —
    // alasan yang sama kenapa gerbang kepercayaan juga duduk di titik ini.
    //
    // NILAI parameter sengaja tidak pernah disalin mentah. Payload aplikasi
    // ini membawa NIK, foto base64, dan kata sandi; menyalinnya ke tabel audit
    // justru menciptakan salinan kedua dari data yang sedang kita lindungi.
    // v2.8.9: yang tersimpan adalah `detail` — ringkasan aksi yang dibangun
    // HANYA dari whitelist kunci aman (pengenal, status, jumlah — lihat
    // _shared/activity.ts), supaya baris jejak menjawab "apa yang dikerjakan",
    // bukan sekadar nama kunci. Aksi heartbeat polling (get_my_notifications
    // tiap 30–60 detik dari setiap portal terbuka) tidak ditulis sama sekali —
    // ratusan baris per jam menenggelamkan jejak yang bermakna di CMS.
    const reqStartedAt = Date.now();
    const reqIp = clientIpFromHeaders((h) => req.headers.get(h));
    const reqUserAgent = req.headers.get('user-agent')?.slice(0, 255) ?? null;

    const recordActivity = (
      actor: Caller | null,
      status: 'OK' | 'DENIED' | 'ERROR',
      httpStatus: number,
      failure?: unknown,
    ): void => {
      // Fire-and-forget: an audit write must never fail the request it audits.
      try {
        // Heartbeat polling tidak bernilai audit — dilewati di sini, bukan
        // ditulis lalu ditanggung admin menyaringnya.
        if (isNoiseAction(action)) return;
        const p = params as Record<string, unknown>;
        keepAlive(db.from('sp_activity_log').insert({
          actor_id:    actor?.spUser?.id ?? null,
          actor_email: actor?.email || null,
          actor_role:  actor?.role ?? null,
          action,
          target_id:   resolveActivityTarget(p),
          status,
          http_status: httpStatus,
          duration_ms: Date.now() - reqStartedAt,
          param_keys:  p ? Object.keys(p).slice(0, 40) : [],
          detail:      withFailureDetail(buildActivityDetail(p), failure),
          ip:          reqIp,
          user_agent:  reqUserAgent,
        }));
        const refused = status === 'OK' ? null : refusalNote(action, httpStatus, who);
        if (refused) noteTrail(db, refused);
      } catch { /* never let auditing break the call it is auditing */ }
    };

    // Auth
    let caller: Caller;
    // Dipakai gerbang kepercayaan di bawah. Diambil dari sesi yang sudah
    // diverifikasi, jadi tidak menambah satu pun query.
    let emailConfirmedAt: string | null = null;
    if (INTERNAL_SERVICE_ACTIONS.has(action)) {
      const authHeader = req.headers.get('authorization') ?? '';
      const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
      if (!token || !(await timingSafeEqualStr(token, SERVICE_KEY))) {
        recordActivity(null, 'DENIED', 401);
        return json({ error: 'Unauthorized: internal service action' }, 401);
      }
      caller = { authId: 'service_role', email: 'service@internal', spUser: null, role: 'SERVICE_ROLE', isAdmin: false, isCoreAdmin: false, isRateAdmin: false, isFinanceAdmin: false, insurerId: null, userMetadata: null, ownerId: '', ownerIds: [], emailConfirmedAt: null };
    } else if (PUBLIC_ACTIONS.has(action)) {
      if (action.startsWith('get_insurer_') || action.startsWith('insurer_') || action.startsWith('submit_insurer_') || action.endsWith('_public_quotation')) {
        // v2.18.6: platform-set client IP — the first x-forwarded-for hop is
        // client-controlled and let one caller rotate past the IP limit.
        const clientIp = clientIpFromHeaders((h) => req.headers.get(h));
        const ipAllowed = await checkRateLimit(`ip:${clientIp}`, 60);
        if (!ipAllowed) return json({ error: 'Rate limit exceeded. Coba lagi dalam 1 jam.' }, 429);
      }
      if (action === 'get_public_policy') {
        // v2.35.0: batas per IP tersendiri supaya menebak token mahal dan
        // pembukaan e-polis nasabah tidak memakan kuota portal Insurer.
        const clientIp = clientIpFromHeaders((h) => req.headers.get(h));
        if (!(await checkRateLimit(`policy-link-ip:${clientIp}`, 60))) {
          return json({ error: 'Terlalu banyak permintaan. Coba lagi dalam 1 jam.' }, 429);
        }
      }
      if (action === 'get_public_sppa' || action === 'confirm_public_sppa') {
        // Batas per IP tersendiri: menebak token mahal, dan halaman SPPA
        // nasabah tidak memakan kuota portal Insurer atau e-polis.
        const clientIp = clientIpFromHeaders((h) => req.headers.get(h));
        if (!(await checkRateLimit(`sppa-link-ip:${clientIp}`, 60))) {
          return json({ error: 'Terlalu banyak permintaan. Coba lagi dalam 1 jam.' }, 429);
        }
      }
      caller = { authId: '', email: '', spUser: null, role: null, isAdmin: false, isCoreAdmin: false, isRateAdmin: false, isFinanceAdmin: false, insurerId: null, userMetadata: null, ownerId: '', ownerIds: [], emailConfirmedAt: null };
    } else {
      const authHeader = req.headers.get('authorization') ?? '';
      const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';
      if (!token) return json({ error: 'Unauthorized: missing bearer token' }, 401);
      const authClient = createClient(SUPABASE_URL, ANON_KEY, { global: { headers: { Authorization: `Bearer ${token}` } } });
      const { data: userData, error: userErr } = await authClient.auth.getUser();
      if (userErr || !userData?.user) return json({ error: 'Unauthorized: invalid token' }, 401);
      const authId = userData.user.id;
      const email = (userData.user.email ?? '').toLowerCase();
      const userMetadata = (userData.user.user_metadata ?? null) as Record<string, any> | null;
      // v2.28.2: app_metadata hanya bisa ditulis server; dipakai untuk
      // membedakan staf asuransi (INSURANCE_ADMIN yang ditautkan) dari staf SurePath.
      const insurerId = insurerIdFromAppMetadata(userData.user.app_metadata);
      emailConfirmedAt = (userData.user.email_confirmed_at ?? null) as string | null;
      // FIX v2.6.18 (audit 2026-10-23, C1): resolve identity with parameterized
      // equality filters. This previously interpolated the JWT email into
      // PostgREST's .or() filter grammar — and because `ilike` treats `*` as a
      // wildcard, signing up as `someadmin*@example.com` made this lookup return
      // the admin's row. The row this returns *is* the caller (role, isAdmin,
      // isFinanceAdmin, ownerId all come from it), so that was a full privilege
      // escalation from a self-service signup. Same parameterized shape as
      // _shared/auth.ts — never concatenate identity data into a filter string.
      //
      // Email is already lower-cased above, and every sp_users.email in the
      // database is stored lower-case, so .eq() is equivalent to the previous
      // case-insensitive match without the pattern-matching semantics.
      let { data: spUser } = await db.from('sp_users').select('*').eq('id', authId).maybeSingle();
      // v2.18.6: the email fallback (legacy rows keyed by an old auth id)
      // only applies to a CONFIRMED address — an unconfirmed sign-up must
      // never resolve to someone else's profile and inherit its role.
      if (!spUser && email && canUseEmailIdentity(emailConfirmedAt)) {
        ({ data: spUser } = await db.from('sp_users').select('*').eq('email', email).maybeSingle());
      }
      // FIX v1.50.0: canonical owner id. Orders/quotes/notifications are written
      // with sp_users.id, but several reads filtered by auth.users.id — for
      // legacy accounts (sp_users.id ≠ auth id) their own submissions never
      // showed up ("pengajuan tidak tersimpan"). ownerIds carries both ids for
      // reads that must also match legacy rows keyed by auth id.
      const ownerId = spUser?.id ?? authId;
      const ownerIds = [...new Set([ownerId, authId].filter(Boolean))];
      caller = { authId, email, spUser: spUser ?? null, role: spUser?.role ?? null, isAdmin: ADMIN_ROLES.includes(spUser?.role ?? ''), isCoreAdmin: CORE_ADMIN_ROLES.includes(spUser?.role ?? ''), isRateAdmin: RATE_ADMIN_ROLES.includes(spUser?.role ?? ''), isFinanceAdmin: FINANCE_ROLES.includes(spUser?.role ?? ''), insurerId, userMetadata, ownerId, ownerIds, emailConfirmedAt };
      Object.assign(who, { actor: ownerId || null, role: caller.role, label: caller.isAdmin ? email : null, insurer: insurerId, source: sourceForRole(caller.role) });
    }

    // ── v2.9.17: akun B2B yang dinonaktifkan admin ─────────────────────────
    // Satu gerbang di dispatcher, bukan puluhan penjaga per action. Cap waktu
    // `b2b_deactivated_at` ditulis admin_set_b2b_user_active; akun tetap ada
    // (batch/polis tidak hilang) hanya saja tidak bisa memanggil gateway.
    // Percobaan akses tetap tercatat lewat caller yang sudah terverifikasi.
    if (!PUBLIC_ACTIONS.has(action)
        && caller.spUser?.role === 'B2B_CLIENT'
        && caller.spUser?.b2b_deactivated_at) {
      recordActivity(caller, 'DENIED', 403);
      return json({
        error: 'Akun korporat ini dinonaktifkan. Hubungi administrator Anda.',
        code: 'B2B_ACCOUNT_DEACTIVATED',
      }, 403);
    }

    // ── v2.28.0: akun yang meminta dihapus ─────────────────────────────────
    // Begitu pengguna meminta hapus akun (actions/accountDeletion.ts), akun
    // langsung nonaktif sampai admin memproses. Akun auth juga diblokir, tapi
    // sesi yang sudah terbuka masih membawa token valid; gerbang ini yang
    // menutupnya. Satu tempat, sama seperti gerbang B2B di atas.
    if (!PUBLIC_ACTIONS.has(action) && caller.spUser?.deletion_requested_at) {
      recordActivity(caller, 'DENIED', 403);
      return json({
        error: 'Akun ini sedang dalam proses penghapusan dan tidak bisa dipakai lagi.',
        code: 'ACCOUNT_DELETION_PENDING',
      }, 403);
    }

    // ── v2.41.0: akun yang dinonaktifkan admin (admin_set_user_suspended) ──
    // Sesi yang sudah terbuka masih membawa token valid setelah akun auth
    // diblokir; gerbang ini menutupnya di satu tempat.
    if (!PUBLIC_ACTIONS.has(action) && caller.spUser?.is_suspended === true) {
      recordActivity(caller, 'DENIED', 403);
      return json({
        error: 'Akun ini dinonaktifkan. Hubungi administrator SurePath.',
        code: 'ACCOUNT_SUSPENDED',
      }, 403);
    }

    // ── Akun Admin Asuransi (SEC-02) ──────────────────────────────────────
    // Bukan staf SurePath: sesi Supabase-nya hanya boleh membaca profil sendiri.
    // Order dan klaim mereka berjalan di /insurerapp lewat token asuransi.
    if (!PUBLIC_ACTIONS.has(action)) {
      const denied = denyInsurerAccount(action, caller.role);
      if (denied) {
        recordActivity(caller, 'DENIED', 403);
        return json(denied, 403);
      }

      // ── Operator: menu terbatas, tanpa akses uang (operatorScope.ts) ─────
      const outside = denyOperator(action, params, caller.role);
      if (outside) {
        recordActivity(caller, 'DENIED', 403);
        return json(outside, 403);
      }
    }

    // ── Gerbang kepercayaan akun (v2.5.6) ─────────────────────────────────
    //
    // SATU tempat, bukan puluhan penjaga tersebar di 103 action. Hanya enam
    // aksi berisiko yang digerbang (lihat _shared/trust.ts); semua aksi baca,
    // simulasi premi, penawaran draf, profil, notifikasi dan Pathy tetap
    // terbuka supaya pendaftar baru masih bisa mencoba produk.
    //
    // Akun yang dibuat sebelum ENFORCEMENT_FROM dibebaskan sepenuhnya, jadi
    // menyalakan gerbang ini tidak mengubah pengalaman satu pun pengguna lama.
    //
    // Ini menutup celah yang terlihat 11 Sep 2026: pendaftar CUSTOMER selalu
    // ditulis `verified: true`, sehingga akun `@example.com` punya akses penuh.
    if (!PUBLIC_ACTIONS.has(action)) {
      const trust = evaluateTrust(
        action,
        { email: caller.email, emailConfirmedAt, spUser: caller.spUser },
        { isAdmin: caller.isAdmin },
      );
      if (!trust.allowed) {
        // Attempts matter as much as successes — a blocked action is exactly
        // what an admin needs to see.
        recordActivity(caller, 'DENIED', 403);
        return json({
          error: trust.message,
          code: trust.code,
          tier: trust.tier,
          required_tier: trust.required,
        }, 403);
      }
    }

    // Build context for modules
    const ctx: GatewayContext = {
      db, params, caller, reqIp, reqUserAgent, sendTelegram, logActivity, checkRateLimit, RESEND_KEY,
      sendCatalogEmail: (o) => sendCatalogEmailShared({ db, resendKey: RESEND_KEY, ...o }),
    };

    // Dispatch to domain modules (first non-null result wins)
    const result: ActionResult | null =
      await handleUsersAction(action, ctx) ??
      await handleOrdersAction(action, ctx) ??
      await handleOrderRevisionAction(action, ctx) ??
      await handleClaimsAction(action, ctx) ??
      await handleWalletAction(action, ctx) ??
      await handleInsurerLoginAction(action, ctx) ??
      await handleInsurersAction(action, ctx) ??
      await handleAgentsAction(action, ctx) ??
      await handleNotificationsAction(action, ctx) ??
      await handleAdminAction(action, ctx) ??
      await handleTiersAction(action, ctx) ??
      await handleQuotationsAction(action, ctx) ??
      await handleMarketingAction(action, ctx) ??
      await handleMitraAccountsAction(action, ctx) ??
      await handleDocumentsAction(action, ctx) ??
      await handleR2Action(action, ctx) ??
      await handleWelcomeAction(action, ctx) ??
      await handlePasswordResetAction(action, ctx) ??
      await handleEmailMagicLinkAction(action, ctx) ??
      await handleSignupEmailAction(action, ctx) ??
      await handleEmailCrmAction(action, ctx) ??
      await handleEmailUnsubscribeAction(action, ctx) ??
      await handleB2BBulkAction(action, ctx) ??
      await handleB2BClaimsAction(action, ctx) ??
      await handleB2BSettingsAction(action, ctx) ??
      await handleManualCommissionAction(action, ctx) ??
      await handleFinanceRevenueAction(action, ctx) ??
      await handleAgentPinAction(action, ctx) ??
      await handleAgentKycAction(action, ctx) ??
      await handleAccountDeletionAction(action, ctx) ??
      await handleSppaAction(action, ctx) ??
      await handleTrailAction(action, ctx) ??
      await handleWorkshopPartnersAction(action, ctx) ??
      await handleContactLeadsAction(action, ctx) ??
      await handleMiscAction(action, ctx);

    if (result) {
      recordActivity(caller, result.status < 400 ? 'OK' : 'DENIED', result.status, result.status < 400 ? undefined : result.body);
      // Pengawas baca/ekspor massal — fire-and-forget, hanya mengamati hasil
      // yang sukses; tidak pernah mengubah atau menggagalkan respons.
      if (result.status < 400) {
        const read = readNote(action, params as Record<string, unknown>, result.body, who);
        if (read) noteTrail(db, read);
        watchBulkRead(
          { db, sendTelegram, actorId: caller?.spUser?.id ?? null, actorEmail: caller?.email || null, actorRole: caller?.role ?? null, ip: reqIp },
          action,
          result.body,
        ).then(() => {}, () => {});
      }
      return json(caller.role === OPERATOR_ROLE ? trimForOperator(action, result.body) : result.body, result.status);
    }
    recordActivity(caller, 'ERROR', 400);
    return json({ error: `Unknown action: ${action}` }, 400);

  } catch (e) {
    // Security (audit 2026-11-19, M2): jangan kembalikan teks error mentah.
    // Pesan Postgres/Deno bisa membocorkan nama tabel, constraint, dan detail
    // internal lain. Detail lengkap tetap dicatat di log dengan request id yang
    // sama, jadi dukungan teknis masih bisa melacaknya.
    console.error(`[${requestId}] unhandled error`, e);
    failed?.();
    return json({ error: 'Internal error', code: 'INTERNAL_ERROR', request_id: requestId }, 500);
  }
});
