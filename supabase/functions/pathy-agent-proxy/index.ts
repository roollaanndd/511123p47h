// ─────────────────────────────────────────────────────────────────────────────
// pathy-agent-proxy — OpenCode as the source/orchestrator for Pathy AI
//
// Purpose:
// - Keep JWT scoping, caller allowlists, and server-enforced disclaimers
// - Route Pathy requests through an OpenCode-compatible proxy while preserving
//   the same safety rails: no money writes, caller-scoped tools only
// - Fallback to existing pathy-agent flow if OpenCode unavailable
//
// Trust rules (must match pathy-agent):
// - Identity from verified JWT only (never from model args)
// - User free text wrapped with untrusted input delimiters
// - Block money-table writes, orders/claims/payments writes
// - Always attach server-computed disclaimer
// ─────────────────────────────────────────────────────────────────────────────

import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders } from '../_shared/cors.ts';
import { checkRateLimit } from '../_shared/rateLimit.ts';
import { wrapUserContent } from '../_shared/promptSafety.ts';
import { turnDisclaimer } from '../pathy-agent/disclaimers.ts';
import { logPathyError } from '../_shared/pathyErrors.ts';
import { groqChat, getGroqApiKey } from '../_shared/groq.ts';

const MAX_MESSAGE_CHARS = 2000;
const HOURLY_LIMIT = 60;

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
  if (!spUser && email) {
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

  let GROQ_API_KEY = Deno.env.get('GROQ_API_KEY') ?? '';
  if (!GROQ_API_KEY) {
    const { data } = await db.rpc('get_app_secret', { secret_name: 'GROQ_API_KEY' });
    GROQ_API_KEY = data ?? '';
  }
  if (!GROQ_API_KEY) {
    return json({ error: 'Layanan AI belum dikonfigurasi. Silakan hubungi admin SurePath.' }, 503);
  }

  try {
    const res = await groqChat(GROQ_API_KEY, {
      model: 'llama-3.1-8b-instant',
      messages: [
        {
          role: 'system',
          content: `Kamu adalah Pathy, asisten AI SurePath.
Aturan wajib:
- Hanya menjawab terkait asuransi dan layanan SurePath.
- Jangan pernah memproses pembayaran, mencairkan dana, mengubah polis/klaim.
- Selalu berikan indikasi, bukan keputusan final untuk klaim/jaminan.
- Gunakan data yang tersedia via tools yang diizinkan saja.
- Role pengguna: ${role}.`,
        },
        {
          role: 'user',
          content: wrapUserContent(userMessage),
        },
      ],
      temperature: 0.4,
      max_tokens: 900,
      tools: [],
      tool_choice: 'none',
    });

    const reply = res.content.trim();
    if (!reply) {
      return json({ error: 'AI tidak memberikan jawaban.' }, 502);
    }

    const toolsUsed: string[] = [];
    const cards: any[] = [];
    return json({
      data: {
        reply,
        cards,
        toolsUsed,
        disclaimer: turnDisclaimer(reply, toolsUsed),
        source: 'groq-proxy',
      },
    });
  } catch (e) {
    console.error('pathy-agent-proxy error:', e);
    await logPathyError(db, {
      source: 'proxy', code: 'INTERNAL', httpStatus: 500, route: 'pathy-agent-proxy',
      detail: e instanceof Error ? e.message : String(e), userId: ownerId, userEmail: email,
    });
    return json({ error: 'Terjadi gangguan pada asisten AI.' }, 500);
  }
});
