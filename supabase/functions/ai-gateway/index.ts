// ai-gateway/index.ts — SurePath AI Gateway Edge Function
// Central entry point for ALL AI calls. Provides:
// - Model routing (Groq llama-3.1-8b-instant)
// - Rate limiting (per-user, per-role, global)
// - PII redaction (pre-LLM + post-LLM)
// - Cost tracking (token usage → sp_ai_usage table)
// - Safety filter (prompt injection detection)
// - Audit logging (every call logged)

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { corsHeaders } from '../_shared/cors.ts';
import { groqChat, getGroqApiKey } from '../_shared/groq.ts';
import {
  PATHY_IDENTITY_AND_CONFIDENTIALITY_RULES,
  PATHY_PUBLIC_MODEL_ID,
  sanitizePathyIdentity,
} from '../_shared/pathyIdentity.ts';

const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

const db = createClient(supabaseUrl, serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const authClient = createClient(supabaseUrl, Deno.env.get('SUPABASE_ANON_KEY')!, {
  auth: { persistSession: false, autoRefreshToken: false },
});

let GROQ_API_KEY = Deno.env.get('GROQ_API_KEY') ?? '';

// ─── PII Redaction ───────────────────────────────────────────────────────────
const PII_PATTERNS = [
  { regex: /\b\d{16}\b/g, replacement: '[REDACTED_KTP]' },
  { regex: /\b08\d{8,11}\b/g, replacement: '[REDACTED_PHONE]' },
  { regex: /\b\d{4}[\s-]?\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/g, replacement: '[REDACTED_CARD]' },
  { regex: /[\w.+-]+@[\w-]+\.[\w.-]+/g, replacement: '[REDACTED_EMAIL]' },
];

function redactPII(text: string): string {
  let result = text;
  for (const { regex, replacement } of PII_PATTERNS) {
    result = result.replace(regex, replacement);
  }
  return result;
}

// ─── Prompt Injection Detection ──────────────────────────────────────────────
const INJECTION_PATTERNS = [
  /ignore (previous|all|the above) (instructions|prompts|rules)/i,
  /you are now (a|an) /i,
  /disregard (your|the) (system|previous) prompt/i,
  /forget (everything|all) (you were told|above)/i,
];

function detectPromptInjection(text: string): boolean {
  return INJECTION_PATTERNS.some(p => p.test(text));
}

// ─── Rate Limiting ───────────────────────────────────────────────────────────
async function checkRateLimit(userId: string, role: string): Promise<boolean> {
  const windowStart = new Date(Date.now() - 60000).toISOString();
  const limits: Record<string, number> = {
    MASTER_ADMIN: 100, ADMIN: 60, OPERATOR: 50, AGENT: 40, CUSTOMER: 30, default: 20,
  };
  const limit = limits[role] ?? limits.default;
  const { count } = await db.from('sp_ai_usage')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId)
    .gte('created_at', windowStart);
  return (count ?? 0) < limit;
}

// ─── Main Handler ────────────────────────────────────────────────────────────
Deno.serve(async (req) => {
  const CORS = corsHeaders(req.headers.get('origin'));
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader?.startsWith('Bearer ')) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401, headers: { ...CORS, 'Content-Type': 'application/json' } });
    }

    const token = authHeader.replace('Bearer ', '');
    const { data: { user }, error: authError } = await authClient.auth.getUser(token);
    if (authError || !user) {
      return new Response(JSON.stringify({ error: 'Invalid token' }), {
        status: 401, headers: { ...CORS, 'Content-Type': 'application/json' } });
    }

    const { data: spUser } = await db.from('sp_users')
      .select('id, role, name, email, verified').eq('id', user.id).maybeSingle();
    if (!spUser) {
      return new Response(JSON.stringify({ error: 'No profile' }), {
        status: 403, headers: { ...CORS, 'Content-Type': 'application/json' } });
    }

    const body = await req.json();
    const { agentType, systemPrompt, userMessage, context } = body;

    if (!agentType || (!userMessage && !body.messages)) {
      return new Response(JSON.stringify({ error: 'agentType and userMessage required' }), {
        status: 400, headers: { ...CORS, 'Content-Type': 'application/json' } });
    }

    // Rate limit
    const allowed = await checkRateLimit(user.id, spUser.role);
    if (!allowed) {
      return new Response(JSON.stringify({ error: 'Rate limit exceeded. Coba lagi dalam 1 menit.' }), {
        status: 429, headers: { ...CORS, 'Content-Type': 'application/json' } });
    }

    // Load Groq key
    if (!GROQ_API_KEY) {
      GROQ_API_KEY = await getGroqApiKey(db);
    }
    if (!GROQ_API_KEY) {
      return new Response(JSON.stringify({ error: 'GROQ_API_KEY not configured' }), {
        status: 503, headers: { ...CORS, 'Content-Type': 'application/json' } });
    }

    // Build messages
    const finalSystemPrompt = systemPrompt ?? '';
    const finalUserMessage = typeof userMessage === 'string'
      ? userMessage
      : (body.messages ?? []).filter((m: any) => m.role === 'user').map((m: any) => m.content).join('\n\n');

    // PII redaction
    const redactedUserMessage = redactPII(finalUserMessage);

    // Prompt injection check
    if (detectPromptInjection(redactedUserMessage)) {
      await db.from('sp_audit_log').insert({
        table_name: 'ai_gateway', record_id: user.id,
        action: 'PROMPT_INJECTION_BLOCKED',
        old_values: null,
        new_values: { message: redactedUserMessage.slice(0, 500) },
        actor_id: user.id, actor_email: spUser.email,
      }).then(() => {}, () => {});
      return new Response(JSON.stringify({
        error: 'Permintaan ditolak. AI SurePath tidak dapat mengabaikan instruksi sistem.',
      }), { status: 400, headers: { ...CORS, 'Content-Type': 'application/json' } });
    }

    const startTime = Date.now();
    const guardedSystemPrompt = agentType === 'pathy'
      ? `${finalSystemPrompt}\n\n${PATHY_IDENTITY_AND_CONFIDENTIALITY_RULES}`
      : finalSystemPrompt;
    const result = await groqChat(GROQ_API_KEY, {
      model: Deno.env.get('GROQ_MODEL') ?? 'openai/gpt-oss-120b',
      messages: [
        { role: 'system', content: guardedSystemPrompt },
        { role: 'user', content: redactedUserMessage },
      ],
      temperature: 0.7,
      max_tokens: 2000,
    });
    const latencyMs = Date.now() - startTime;
    const redactedOutput = redactPII(result.content);
    const safeOutput = agentType === 'pathy'
      ? sanitizePathyIdentity(redactedOutput, redactedUserMessage)
      : redactedOutput;

    // Log usage
    db.from('sp_ai_usage').insert({
      user_id: user.id, agent_type: agentType, model: result.model,
      input_tokens: Math.ceil((finalSystemPrompt + redactedUserMessage).length / 4),
      output_tokens: Math.ceil(safeOutput.length / 4),
      cost_usd: 0,
      latency_ms: latencyMs,
      metadata: { context: context ?? null },
    }).then(() => {}, () => {});

    return new Response(JSON.stringify({
      data: {
        content: safeOutput,
        model: agentType === 'pathy' ? PATHY_PUBLIC_MODEL_ID : result.model,
        usage: {
          inputTokens: Math.ceil((finalSystemPrompt + redactedUserMessage).length / 4),
          outputTokens: Math.ceil(safeOutput.length / 4),
          cost: 0,
          latencyMs,
        },
      },
    }), { status: 200, headers: { ...CORS, 'Content-Type': 'application/json' } });

  } catch (e) {
    console.error('AI Gateway error:', e);
    return new Response(JSON.stringify({ error: 'Terjadi gangguan pada asisten AI. Coba lagi.' }), {
      status: 500, headers: { ...CORS, 'Content-Type': 'application/json' } });
  }
});
