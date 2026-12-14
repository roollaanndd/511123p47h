// supabase/functions/wacrm-proxy/index.ts
//
// Authenticated server-side proxy between SurePath B2B Portal and a self-hosted
// ArnasDon/wacrm instance (/api/v1).
//
// Security invariants:
//   1. WACRM_BASE_URL and WACRM_API_KEY live ONLY in Supabase Secrets — never
//      in VITE_* browser bundles.
//   2. Platform verifies JWT (verify_jwt = true in config.toml), and this
//      function re-verifies the caller via auth.getUser() and checks sp_users.role.
//   3. Strict allowlist of wacrm /api/v1 routes, HTTP methods, and query params
//      blocks path traversal, SSRF, and unintended API calls.
//   4. DB-backed hourly rate limit per authenticated user.
//   5. Fails closed (503 configured: false) when wacrm secrets are not yet set.

import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders } from '../_shared/cors.ts';
import { checkRateLimit } from '../_shared/rateLimit.ts';
import { insurerIdFromAppMetadata } from '../_shared/b2bAccess.ts';

// v2.28.2: B2B_CLIENT dicabut. Proxy ini memakai satu API key bersama, jadi
// setiap klien korporat bisa membaca kotak masuk, kontak dan percakapan
// WhatsApp SurePath serta mengirim pesan/broadcast atas nama SurePath.
const ALLOWED_ROLES = new Set([
  'MASTER_ADMIN',
  'ADMIN',
  'OPERATOR',
  'MARKETING',
  'INSURANCE_ADMIN',
]);

const ALLOWED_METHODS = new Set(['GET', 'POST', 'PATCH']);
const HOURLY_LIMIT = 300;
const UPSTREAM_TIMEOUT_MS = 15_000;

const ALLOWED_QUERY_KEYS = new Set([
  'search',
  'tag',
  'status',
  'contact_id',
  'limit',
  'cursor',
]);

const ALLOWED_ROUTE_PATTERNS: Array<{ method: string; regex: RegExp }> = [
  { method: 'GET', regex: /^\/me$/ },
  { method: 'GET', regex: /^\/contacts$/ },
  { method: 'POST', regex: /^\/contacts$/ },
  { method: 'GET', regex: /^\/contacts\/[a-zA-Z0-9_-]{1,64}$/ },
  { method: 'PATCH', regex: /^\/contacts\/[a-zA-Z0-9_-]{1,64}$/ },
  { method: 'GET', regex: /^\/conversations$/ },
  { method: 'GET', regex: /^\/conversations\/[a-zA-Z0-9_-]{1,64}$/ },
  { method: 'GET', regex: /^\/conversations\/[a-zA-Z0-9_-]{1,64}\/messages$/ },
  { method: 'POST', regex: /^\/messages$/ },
  { method: 'POST', regex: /^\/broadcasts$/ },
  { method: 'GET', regex: /^\/broadcasts\/[a-zA-Z0-9_-]{1,64}$/ },
];

function isSafeHttpsBaseUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'https:') return false;
    if (parsed.username || parsed.password) return false;
    const host = parsed.hostname.toLowerCase();
    // Reject loopback, link-local metadata, and private RFC1918 IP literals
    if (
      host === 'localhost' ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      /^127\./.test(host) ||
      /^10\./.test(host) ||
      /^169\.254\./.test(host) ||
      /^192\.168\./.test(host) ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host) ||
      host === '::1' ||
      host.startsWith('[')
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

function validateAndNormalizePath(rawPath: unknown, method: string): string | null {
  if (typeof rawPath !== 'string' || !rawPath.startsWith('/')) return null;
  if (rawPath.length > 512) return null;
  // Block traversal, protocol injection, and double slashes
  if (/(\.\.|%2e|%2f|\\|\/\/|@)/i.test(rawPath)) return null;

  const qIndex = rawPath.indexOf('?');
  const pathname = qIndex >= 0 ? rawPath.slice(0, qIndex) : rawPath;
  const rawQuery = qIndex >= 0 ? rawPath.slice(qIndex + 1) : '';

  const matched = ALLOWED_ROUTE_PATTERNS.some(
    (rule) => rule.method === method && rule.regex.test(pathname),
  );
  if (!matched) return null;

  if (!rawQuery) return pathname;

  const incomingParams = new URLSearchParams(rawQuery);
  const safeParams = new URLSearchParams();
  for (const [k, v] of incomingParams.entries()) {
    if (!ALLOWED_QUERY_KEYS.has(k)) continue;
    if (v.length > 200) continue;
    safeParams.set(k, v);
  }
  const qs = safeParams.toString();
  return qs ? `${pathname}?${qs}` : pathname;
}

Deno.serve(async (req) => {
  const origin = req.headers.get('origin');
  const headers = { ...corsHeaders(origin), 'Content-Type': 'application/json' };

  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers });
  }
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), { status: 405, headers });
  }

  const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
  const SUPABASE_ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
  const SUPABASE_SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

  if (!SUPABASE_URL || !SUPABASE_ANON_KEY || !SUPABASE_SERVICE_KEY) {
    return new Response(JSON.stringify({ error: 'Server misconfiguration' }), { status: 500, headers });
  }

  // ── 1. Authenticate caller JWT ────────────────────────────────────────────
  const authHeader = req.headers.get('authorization') ?? '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) {
    return new Response(JSON.stringify({ error: 'Unauthorized: missing bearer token' }), { status: 401, headers });
  }

  const authClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  const { data: userData, error: userErr } = await authClient.auth.getUser();
  if (userErr || !userData?.user) {
    return new Response(JSON.stringify({ error: 'Unauthorized: invalid session' }), { status: 401, headers });
  }

  // ── 2. Authorize corporate/staff role server-side ─────────────────────────
  const db = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY);
  const { data: spUser } = await db
    .from('sp_users')
    .select('id, role')
    .eq('id', userData.user.id)
    .maybeSingle();

  // Staf perusahaan asuransi (INSURANCE_ADMIN yang ditautkan ke satu insurer)
  // bukan tim SurePath dan tidak boleh membuka kotak masuk bersama.
  const insurerLinked = !!insurerIdFromAppMetadata(userData.user.app_metadata);
  if (!spUser?.role || !ALLOWED_ROLES.has(spUser.role) || insurerLinked) {
    return new Response(JSON.stringify({ error: 'Forbidden: WA CRM hanya untuk tim resmi SurePath' }), {
      status: 403,
      headers,
    });
  }

  // ── 3. Rate limit per user ────────────────────────────────────────────────
  const allowed = await checkRateLimit(db, userData.user.id, 'wacrm_proxy', HOURLY_LIMIT);
  if (!allowed) {
    return new Response(JSON.stringify({ error: 'Rate limit exceeded. Coba lagi beberapa saat.' }), {
      status: 429,
      headers,
    });
  }

  // ── 4. Check wacrm secrets (fail-closed) ──────────────────────────────────
  const rawBaseUrl = (Deno.env.get('WACRM_BASE_URL') ?? '').trim().replace(/\/+$/, '');
  const wacrmApiKey = (Deno.env.get('WACRM_API_KEY') ?? '').trim();

  if (!rawBaseUrl || !wacrmApiKey) {
    return new Response(
      JSON.stringify({
        configured: false,
        error: 'WA CRM belum dikonfigurasi di Supabase Secrets (WACRM_BASE_URL & WACRM_API_KEY).',
      }),
      { status: 503, headers },
    );
  }

  if (!isSafeHttpsBaseUrl(rawBaseUrl)) {
    console.error('wacrm-proxy: invalid WACRM_BASE_URL configuration');
    return new Response(
      JSON.stringify({
        configured: false,
        error: 'Konfigurasi WACRM_BASE_URL harus menggunakan HTTPS publik yang valid.',
      }),
      { status: 500, headers },
    );
  }

  // ── 5. Parse & strictly validate proxy payload ────────────────────────────
  let payload: { path?: unknown; method?: unknown; body?: unknown };
  try {
    payload = await req.json();
  } catch {
    return new Response(JSON.stringify({ error: 'Invalid JSON body' }), { status: 400, headers });
  }

  const method = typeof payload.method === 'string' ? payload.method.toUpperCase() : 'GET';
  if (!ALLOWED_METHODS.has(method)) {
    return new Response(JSON.stringify({ error: 'HTTP method tidak diizinkan' }), { status: 400, headers });
  }

  const safePath = validateAndNormalizePath(payload.path, method);
  if (!safePath) {
    return new Response(JSON.stringify({ error: 'Endpoint WA CRM tidak valid atau tidak diizinkan' }), {
      status: 400,
      headers,
    });
  }

  // ── 6. Forward to self-hosted wacrm /api/v1 ───────────────────────────────
  const upstreamUrl = `${rawBaseUrl}/api/v1${safePath}`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS);

  try {
    const upstreamRes = await fetch(upstreamUrl, {
      method,
      headers: {
        Authorization: `Bearer ${wacrmApiKey}`,
        Accept: 'application/json',
        ...(method !== 'GET' ? { 'Content-Type': 'application/json' } : {}),
      },
      body: method !== 'GET' && payload.body !== undefined ? JSON.stringify(payload.body) : undefined,
      signal: controller.signal,
    });
    clearTimeout(timeout);

    const text = await upstreamRes.text();
    let parsed: Record<string, unknown> = {};
    try {
      parsed = text ? (JSON.parse(text) as Record<string, unknown>) : {};
    } catch {
      parsed = { error: { message: 'Respons server wacrm bukan JSON yang valid' } };
    }

    if (!upstreamRes.ok) {
      const errObj = parsed.error as { code?: string; message?: string } | string | undefined;
      const errMsg =
        typeof errObj === 'string'
          ? errObj
          : errObj?.message || `WA CRM server error (HTTP ${upstreamRes.status})`;
      const errCode = typeof errObj === 'object' ? errObj?.code : undefined;
      return new Response(
        JSON.stringify({
          configured: true,
          error: errMsg,
          code: errCode,
        }),
        { status: upstreamRes.status, headers },
      );
    }

    return new Response(
      JSON.stringify({
        configured: true,
        ...parsed,
      }),
      { status: upstreamRes.status, headers },
    );
  } catch (err) {
    clearTimeout(timeout);
    const isTimeout = err instanceof Error && err.name === 'AbortError';
    console.error('wacrm-proxy upstream failure:', isTimeout ? 'timeout' : 'network');
    return new Response(
      JSON.stringify({
        configured: true,
        error: isTimeout
          ? 'Server WA CRM timeout (>15 detik). Periksa status hosting wacrm Anda.'
          : 'Tidak dapat terhubung ke server WA CRM. Periksa WACRM_BASE_URL.',
      }),
      { status: 502, headers },
    );
  }
});
