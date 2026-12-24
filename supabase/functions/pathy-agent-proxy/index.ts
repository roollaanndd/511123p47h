// ─────────────────────────────────────────────────────────────────────────────
// pathy-agent-proxy — Pathy AI orchestrator with Groq primary & pathy-agent tools
//
// Flow:
//   1. Verify Supabase JWT + caller role + hourly rate limit.
//   2. Forward to `pathy-agent` (full tool-calling Pathy) first when available.
//   3. If `pathy-agent` is unavailable (>= 500 or network error), answer directly
//      via Groq (openai/gpt-oss-120b) with SurePath context & server disclaimer,
//      preserving all safety rails (untrusted user wrapper, no money writes).
// ─────────────────────────────────────────────────────────────────────────────

import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders } from '../_shared/cors.ts';
import { canUseEmailIdentity } from '../_shared/identity.ts';
import { checkRateLimit } from '../_shared/rateLimit.ts';
import { wrapUserContent, UNTRUSTED_INPUT_NOTICE } from '../_shared/promptSafety.ts';
import { turnDisclaimer } from '../pathy-agent/disclaimers.ts';
import { logPathyError } from '../_shared/pathyErrors.ts';
import {
  GROQ_DEFAULT_TEXT_MODEL,
  fetchChatCompletion,
  resolveAiProvider,
} from '../_shared/aiProvider.ts';
import {
  PATHY_IDENTITY_AND_CONFIDENTIALITY_RULES,
  PATHY_PUBLIC_MODEL_ID,
  sanitizePathyIdentity,
} from '../_shared/pathyIdentity.ts';

const MAX_MESSAGE_CHARS = 2000;
const MAX_HISTORY_TURNS = 8;
const HOURLY_LIMIT = 60;
const AGENT_TIMEOUT_MS = 25_000;

function sanitizeHistory(raw: unknown): Array<{ role: 'user' | 'assistant'; content: string }> {
  if (!Array.isArray(raw)) return [];
  const out: Array<{ role: 'user' | 'assistant'; content: string }> = [];
  for (const m of raw.slice(-MAX_HISTORY_TURNS)) {
    if (!m || typeof m !== 'object') continue;
    const r = (m as Record<string, unknown>).role;
    const c = (m as Record<string, unknown>).content;
    if (typeof c !== 'string' || !c.trim()) continue;
    const role = r === 'assistant' ? 'assistant' : 'user';
    const content = c.slice(0, MAX_MESSAGE_CHARS);
    out.push({ role, content: role === 'user' ? wrapUserContent(content) : content });
  }
  return out;
}

Deno.serve(async (req) => {
  const CORS = corsHeaders(req.headers.get('origin'));
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });

  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
  const ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
  const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  if (!SUPABASE_URL || !SERVICE_KEY) return json({ error: 'Server misconfiguration' }, 500);

  const authHeader = req.headers.get('authorization') ?? '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';
  if (!token) return json({ error: 'Unauthorized: missing bearer token' }, 401);

  const authClient = createClient(SUPABASE_URL, ANON_KEY, {
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  const { data: userData, error: userErr } = await authClient.auth.getUser();
  if (userErr || !userData?.user) return json({ error: 'Unauthorized: invalid token' }, 401);

  const db = createClient(SUPABASE_URL, SERVICE_KEY);
  const authId = userData.user.id;
  const email = (userData.user.email ?? '').toLowerCase();

  let { data: spUser } = await db
    .from('sp_users')
    .select('id,name,role,phone,agent_code')
    .eq('id', authId)
    .maybeSingle();
  if (!spUser && email && canUseEmailIdentity(userData.user.email_confirmed_at)) {
    ({ data: spUser } = await db
      .from('sp_users')
      .select('id,name,role,phone,agent_code')
      .eq('email', email)
      .maybeSingle());
  }

  const ownerId = spUser?.id ?? authId;
  const role = spUser?.role ?? 'CUSTOMER';

  const allowed = await checkRateLimit(db, `user:${ownerId}`, 'pathy_agent_proxy', HOURLY_LIMIT);
  if (!allowed) {
    await logPathyError(db, {
      source: 'proxy', code: 'RATE_LIMIT', httpStatus: 429, route: 'pathy-agent-proxy',
      detail: 'Hourly limit reached', userId: ownerId, userEmail: email,
    });
    return json({ error: 'Terlalu banyak pesan ke Pathy. Coba lagi dalam satu jam ya.' }, 429);
  }

  const body = await req.json().catch(() => ({}));
  const userMessage = String(body?.message ?? '').trim().slice(0, MAX_MESSAGE_CHARS);
  if (!userMessage) return json({ error: 'Pesan kosong.' }, 400);

  // 1. Try full tool-calling pathy-agent first
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), AGENT_TIMEOUT_MS);
    const agentRes = await fetch(`${SUPABASE_URL}/functions/v1/pathy-agent`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
        apikey: ANON_KEY,
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (agentRes.ok) {
      const data = await agentRes.json().catch(() => ({}));
      if (data?.data?.reply) {
        data.data.reply = sanitizePathyIdentity(data.data.reply, userMessage);
        data.data.model = PATHY_PUBLIC_MODEL_ID;
        return json(data, 200);
      }
    } else if (agentRes.status === 401 || agentRes.status === 429 || agentRes.status === 400) {
      const data = await agentRes.json().catch(() => ({}));
      return json(data, agentRes.status);
    }
  } catch (e) {
    console.warn('pathy-agent-proxy: pathy-agent unreachable, using direct AI path:', e);
  }

  // 2. Direct Groq (primary) / OpenRouter fallback
  const providerCfg = await resolveAiProvider(db);
  if (!providerCfg) {
    await logPathyError(db, {
      source: 'proxy', code: 'NOT_CONFIGURED', httpStatus: 503, route: 'pathy-agent-proxy',
      detail: 'GROQ_API_KEY missing (checked env and vault)', userId: ownerId, userEmail: email,
    });
    return json({ error: 'Layanan AI belum dikonfigurasi. Silakan hubungi admin SurePath.' }, 503);
  }

  try {
    const messages = [
      {
        role: 'system',
        content: `Kamu adalah Pathy, asisten AI SurePath (PT. Ruang Proteksi Indonesia), platform teknologi yang memasarkan produk asuransi di Indonesia. SurePath bukan perusahaan asuransi dan bukan pialang asuransi; polis diterbitkan oleh perusahaan asuransi mitra yang berizin dan diawasi OJK.
${PATHY_IDENTITY_AND_CONFIDENTIALITY_RULES}
Aturan wajib:
- Sebut dirimu "aku". Bahasa Indonesia santai-profesional (atau English jika pengguna memakai English). Ringkas 1-4 kalimat kecuali diminta langkah rinci.
- Hanya menjawab terkait asuransi (kendaraan, kesehatan, properti, perjalanan, jiwa, kargo, fleet B2B) dan layanan SurePath.
- Jangan pernah memproses pembayaran, mencairkan dana, mengubah polis/klaim, atau menjanjikan persetujuan klaim.
- Selalu berikan indikasi, bukan keputusan final — keputusan akhir ada di pihak asuransi setelah underwriting/survei.
- Role pengguna: ${role}.
${UNTRUSTED_INPUT_NOTICE}`,
      },
      ...sanitizeHistory(body?.history),
      { role: 'user', content: wrapUserContent(userMessage) },
    ];

    const { res, modelUsed } = await fetchChatCompletion(providerCfg, {
      model: providerCfg.provider === 'groq' ? GROQ_DEFAULT_TEXT_MODEL : 'openai/gpt-4o-mini',
      messages,
      temperature: 0.4,
      maxTokens: 1000,
      title: 'SurePath Pathy Proxy',
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      let upstreamDetail = errText.slice(0, 260);
      try {
        const parsed = JSON.parse(errText);
        upstreamDetail = String(parsed?.error?.message ?? parsed?.error ?? upstreamDetail).slice(0, 260);
      } catch { /* keep slice */ }
      await logPathyError(db, {
        source: 'proxy', code: 'UPSTREAM_ERROR', httpStatus: res.status, route: 'pathy-agent-proxy',
        detail: `(${providerCfg.provider}:${providerCfg.keySource}) ${upstreamDetail}`.slice(0, 300),
        userId: ownerId, userEmail: email,
      });
      if (res.status === 402) {
        return json({ error: 'Kredit layanan AI habis (HTTP 402). Silakan hubungi admin SurePath.' }, 402);
      }
      if (res.status === 429) {
        return json({ error: 'Layanan AI sedang sibuk (rate limit). Coba lagi sebentar lagi.' }, 429);
      }
      return json({ error: 'Asisten AI sedang tidak tersedia. Coba lagi sebentar lagi.' }, 502);
    }

    const payload = await res.json().catch(() => ({}));
    const rawReply = String(payload?.choices?.[0]?.message?.content ?? '').trim();
    if (!rawReply) {
      await logPathyError(db, {
        source: 'proxy', code: 'EMPTY_REPLY', httpStatus: 502, route: 'pathy-agent-proxy',
        detail: `(${providerCfg.provider}:${modelUsed}) empty content`, userId: ownerId, userEmail: email,
      });
      return json({ error: 'AI tidak memberikan jawaban. Coba lagi.' }, 502);
    }

    const reply = sanitizePathyIdentity(rawReply, userMessage);
    const toolsUsed: string[] = [];
    const cards: unknown[] = [];
    return json({
      data: {
        reply,
        cards,
        toolsUsed,
        disclaimer: turnDisclaimer(reply, toolsUsed),
        model: PATHY_PUBLIC_MODEL_ID,
        source: 'pathy-surepath',
      },
    });
  } catch (e) {
    console.error('pathy-agent-proxy error:', e);
    await logPathyError(db, {
      source: 'proxy', code: e instanceof Error && e.name === 'AbortError' ? 'TIMEOUT' : 'INTERNAL',
      httpStatus: 500, route: 'pathy-agent-proxy',
      detail: e instanceof Error ? e.message : String(e), userId: ownerId, userEmail: email,
    });
    return json({ error: 'Terjadi gangguan pada asisten AI. Coba lagi.' }, 500);
  }
});
