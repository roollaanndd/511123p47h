import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders } from '../_shared/cors.ts';
import { verifyAuth } from '../_shared/auth.ts';
import { checkRateLimit as checkPersistentRateLimit } from '../_shared/rateLimit.ts';
import { logPathyError } from '../_shared/pathyErrors.ts';
import {
  GROQ_ALLOWED_MODELS,
  GROQ_DEFAULT_TEXT_MODEL,
  GROQ_DEFAULT_VISION_MODEL,
  fetchChatCompletion,
  resolveAiProvider,
  type AiProviderConfig,
} from '../_shared/aiProvider.ts';

// ─── AI Proxy ────────────────────────────────────────────────────────────────
//
// Proxies authenticated SurePath AI requests (Pathy fallback, Vehicle Photo
// Survey Analysis, KTP/Doc OCR, Claim Analysis, Product Explainer) to Groq
// (primary) with legacy OpenRouter fallback.
//
// Security controls preserved:
//   1. Verified Supabase JWT via verifyAuth
//   2. Allowlisted model IDs (legacy client aliases + active Groq models)
//   3. max_tokens capped at 2000 (model-side headroom handled inside aiProvider)
//   4. stream: true rejected
//   5. In-memory burst rate limits (30/min, 500/day) + persistent 200/hr cap
//   6. Automatic 3-image vision chunking on Groq when a survey sends >3 photos

const ALLOWED_MODELS = new Set([
  // Legacy OpenRouter client aliases (transparently mapped to active Groq models)
  'openai/gpt-4o-mini',
  'openai/gpt-4o',
  'anthropic/claude-3.5-haiku-20241022',
  // Native Groq models
  ...GROQ_ALLOWED_MODELS,
]);

const MAX_TOKENS_CAP = 2000;
const RATE_LIMIT_PER_MINUTE = 30;
const DAILY_CAP = 500;
const GROQ_MAX_IMAGES_PER_CALL = 3;

const rateLimitMap = new Map<string, { minuteCount: number; minuteResetAt: number; dayCount: number; dayResetAt: number }>();

function checkRateLimit(authId: string): { ok: boolean; reason?: string } {
  const now = Date.now();
  let entry = rateLimitMap.get(authId);
  if (!entry) {
    entry = {
      minuteCount: 0,
      minuteResetAt: now + 60_000,
      dayCount: 0,
      dayResetAt: now + 24 * 60 * 60_000,
    };
    rateLimitMap.set(authId, entry);
  }
  if (now > entry.minuteResetAt) {
    entry.minuteCount = 0;
    entry.minuteResetAt = now + 60_000;
  }
  if (now > entry.dayResetAt) {
    entry.dayCount = 0;
    entry.dayResetAt = now + 24 * 60 * 60_000;
  }
  entry.minuteCount++;
  entry.dayCount++;
  if (entry.minuteCount > RATE_LIMIT_PER_MINUTE) {
    return { ok: false, reason: 'Rate limit exceeded (per-minute). Try again shortly.' };
  }
  if (entry.dayCount > DAILY_CAP) {
    return { ok: false, reason: 'Daily AI request cap exceeded.' };
  }
  return { ok: true };
}

/**
 * Count total image_url parts across all messages.
 */
// deno-lint-ignore no-explicit-any
function countImages(messages: any[]): number {
  let count = 0;
  for (const m of messages) {
    if (!Array.isArray(m?.content)) continue;
    for (const part of m.content) {
      if (part?.type === 'image_url' && part?.image_url?.url) count++;
    }
  }
  return count;
}

/**
 * Groq Vision (qwen/qwen3.8-27b) accepts at most 3 images per request.
 * When a caller (such as Vehicle Photo Survey) sends 4+ images in a single
 * user message, inspect images in parallel batches of 3 on qwen/qwen3.8-27b,
 * then synthesize the exact final response using openai/gpt-oss-120b.
 */
async function runBatchedGroqVision(
  cfg: AiProviderConfig,
  // deno-lint-ignore no-explicit-any
  messages: any[],
  maxTokens: number,
  temperature: number,
  responseFormat?: { type: 'json_object' | 'text' },
): Promise<Response> {
  // Collect all text parts and image parts in order
  const textPrompts: string[] = [];
  // deno-lint-ignore no-explicit-any
  const imageParts: any[] = [];
  // deno-lint-ignore no-explicit-any
  const systemMessages: any[] = [];

  for (const m of messages) {
    if (m.role === 'system') {
      systemMessages.push(m);
      continue;
    }
    if (typeof m.content === 'string') {
      textPrompts.push(m.content);
    } else if (Array.isArray(m.content)) {
      for (const part of m.content) {
        if (part?.type === 'text' && typeof part.text === 'string') {
          textPrompts.push(part.text);
        } else if (part?.type === 'image_url' && part?.image_url?.url) {
          imageParts.push(part);
        }
      }
    }
  }

  // Cap at 12 images (4 batches of 3) to bound latency & cost
  const cappedImages = imageParts.slice(0, 12);
  // deno-lint-ignore no-explicit-any
  const batches: Array<{ startIndex: number; parts: any[] }> = [];
  for (let i = 0; i < cappedImages.length; i += GROQ_MAX_IMAGES_PER_CALL) {
    batches.push({
      startIndex: i,
      parts: cappedImages.slice(i, i + GROQ_MAX_IMAGES_PER_CALL),
    });
  }

  const batchPrompt = (startIndex: number, count: number) =>
    `Kamu adalah inspektor visual & auditor forensik kendaraan asuransi SurePath. Periksa ${count} foto berikut (foto ke-${startIndex + 1} s.d. ke-${startIndex + count} dari total ${cappedImages.length} foto).
Untuk SETIAP foto secara terpisah, catat fakta visual yang terlihat jelas:
- sudut / bagian kendaraan (depan, belakang, kiri, kanan, interior, odometer, STNK, dll)
- kondisi bodi, cat, kaca, lampu, ban, kebersihan (kotor/berlumpur/bersih)
- setiap goresan, penyok, retak, karat, atau kerusakan yang terlihat beserta tingkat keparahannya (Minor/Moderate/Severe)
- plat nomor, warna, merk/model kendaraan yang tampak
- FORENSIK MANIPULASI DIGITAL (EDITED IMAGE): cek apakah ada tanda Photoshop/editan (clone-stamp berulang, halo blur/sharpen di sekitar goresan/penyok, bayangan/pencahayaan panel tidak konsisten, plat nomor ditempel/dihapus, blok kompresi berbeda)
- FORENSIK GAMBAR BUATAN AI (AI-GENERATED / SINTETIS): cek apakah foto tampak dibuat oleh AI generator (huruf/angka plat nomor atau logo/emblem terdistorsi atau acak, velg/jeruji/grille/lampu meleleh atau asimetris, refleksi kaca/cat tidak masuk akal secara fisika, tekstur cat/aspal terlalu mulus seperti CGI/plastik, garis latar belakang bengkok, atau ikon/watermark AI)
- indikasi kualitas/fraud lain: foto layar monitor/HP, watermark/stok foto, buram, terlalu gelap, tidak cocok dengan kendaraan lain.
Tulis ringkas, jujur, & faktual per nomor foto dalam Bahasa Indonesia.`;

  const batchResults = await Promise.all(
    batches.map(async (batch) => {
      const { res } = await fetchChatCompletion(cfg, {
        model: GROQ_DEFAULT_VISION_MODEL,
        messages: [{
          role: 'user',
          content: [
            { type: 'text', text: batchPrompt(batch.startIndex, batch.parts.length) },
            ...batch.parts,
          ],
        }],
        maxTokens: 900,
        temperature: 0.2,
        title: 'SurePath Survey Vision Batch',
      });
      if (!res.ok) {
        const errText = await res.text().catch(() => '');
        return { ok: false as const, status: res.status, text: errText };
      }
      const data = await res.json().catch(() => ({}));
      const content = String(data?.choices?.[0]?.message?.content ?? '').trim();
      return {
        ok: true as const,
        header: `--- OBSERVASI FOTO ${batch.startIndex + 1}..${batch.startIndex + batch.parts.length} ---`,
        content,
      };
    }),
  );

  const failed = batchResults.find((r) => !r.ok);
  if (failed && !failed.ok) {
    return new Response(failed.text || JSON.stringify({ error: 'Vision batch failed' }), {
      status: failed.status,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const combinedObservations = batchResults
    .map((r) => (r.ok ? `${r.header}\n${r.content}` : ''))
    .join('\n\n');

  const finalUserPrompt = `${textPrompts.join('\n\n')}

=== HASIL INSPEKSI VISUAL SEMUA ${cappedImages.length} FOTO (berurutan 1..${cappedImages.length}) ===
${combinedObservations}

Gunakan observasi visual di atas untuk menghasilkan respons persis sesuai format yang diminta.`;

  const { res: synthRes } = await fetchChatCompletion(cfg, {
    model: GROQ_DEFAULT_TEXT_MODEL,
    messages: [
      ...systemMessages,
      { role: 'user', content: finalUserPrompt },
    ],
    maxTokens,
    temperature,
    responseFormat,
    title: 'SurePath Survey Synthesis',
  });

  return synthRes;
}

Deno.serve(async (req) => {
  const CORS = corsHeaders(req.headers.get('origin'));
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });

  const SUPABASE_URL  = Deno.env.get('SUPABASE_URL')  ?? '';
  const ANON_KEY      = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
  const SERVICE_KEY   = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

  // Auth: require a verified Supabase JWT
  const { caller, errorResponse } = await verifyAuth(req, SUPABASE_URL, ANON_KEY, SERVICE_KEY, CORS);
  if (errorResponse) return errorResponse;
  if (!caller) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401, headers: { ...CORS, 'Content-Type': 'application/json' },
    });
  }

  const rl = checkRateLimit(caller.authId);
  if (!rl.ok) {
    return new Response(JSON.stringify({ error: rl.reason }), {
      status: 429, headers: { ...CORS, 'Content-Type': 'application/json' },
    });
  }
  const persistentClient = createClient(SUPABASE_URL, SERVICE_KEY);
  const persistentAllowed = await checkPersistentRateLimit(persistentClient, `user:${caller.authId}`, 'ai_proxy', 200);
  if (!persistentAllowed) {
    return new Response(JSON.stringify({ error: 'Hourly AI request cap exceeded. Try again later.' }), {
      status: 429, headers: { ...CORS, 'Content-Type': 'application/json' },
    });
  }

  try {
    const providerCfg = await resolveAiProvider(persistentClient);
    if (!providerCfg) {
      console.error('GROQ_API_KEY / OPENROUTER_KEY not configured');
      await logPathyError(persistentClient, {
        source: 'ai-proxy', code: 'NOT_CONFIGURED', httpStatus: 503, route: 'ai-proxy',
        detail: 'GROQ_API_KEY missing (checked env and vault)', userId: caller?.authId ?? null, userEmail: caller?.email ?? null,
      });
      return new Response(JSON.stringify({ error: 'AI service not configured' }), {
        status: 503, headers: { ...CORS, 'Content-Type': 'application/json' },
      });
    }

    // ── Validate + sanitize the client body ──────────────────────────────
    const clientBody = await req.json().catch(() => ({}));

    const model = typeof clientBody.model === 'string' ? clientBody.model : '';
    if (!ALLOWED_MODELS.has(model)) {
      return new Response(JSON.stringify({
        error: `Model "${model}" is not allowed. Allowed models: ${[...ALLOWED_MODELS].join(', ')}`,
      }), { status: 400, headers: { ...CORS, 'Content-Type': 'application/json' } });
    }

    if (clientBody.stream === true) {
      return new Response(JSON.stringify({ error: 'Streaming is not supported.' }), {
        status: 400, headers: { ...CORS, 'Content-Type': 'application/json' },
      });
    }

    let maxTokens = Number(clientBody.max_tokens);
    if (!Number.isFinite(maxTokens) || maxTokens <= 0) {
      maxTokens = MAX_TOKENS_CAP;
    }
    maxTokens = Math.min(maxTokens, MAX_TOKENS_CAP);

    if (!Array.isArray(clientBody.messages) || clientBody.messages.length === 0) {
      return new Response(JSON.stringify({ error: 'messages[] is required' }), {
        status: 400, headers: { ...CORS, 'Content-Type': 'application/json' },
      });
    }
    for (const m of clientBody.messages) {
      if (!m || typeof m.role !== 'string' || (typeof m.content !== 'string' && !Array.isArray(m.content))) {
        return new Response(JSON.stringify({ error: 'Invalid message shape' }), {
          status: 400, headers: { ...CORS, 'Content-Type': 'application/json' },
        });
      }
    }

    const temperature = typeof clientBody.temperature === 'number'
      ? Math.max(0, Math.min(2, clientBody.temperature))
      : 0.7;

    let responseFormat: { type: 'json_object' | 'text' } | undefined;
    if (clientBody.response_format && typeof clientBody.response_format === 'object') {
      const rf = clientBody.response_format as { type?: string };
      if (rf.type === 'json_object' || rf.type === 'text') {
        responseFormat = { type: rf.type };
      }
    }

    // ── Forward to Groq (primary) or OpenRouter (fallback) ───────────────
    const imgCount = countImages(clientBody.messages);
    let upstreamRes: Response;

    if (providerCfg.provider === 'groq' && imgCount > GROQ_MAX_IMAGES_PER_CALL) {
      upstreamRes = await runBatchedGroqVision(
        providerCfg,
        clientBody.messages,
        maxTokens,
        temperature,
        responseFormat,
      );
    } else {
      const { res } = await fetchChatCompletion(providerCfg, {
        model,
        messages: clientBody.messages,
        maxTokens,
        temperature,
        responseFormat,
        title: 'SurePath',
      });
      upstreamRes = res;
    }

    const responseText = await upstreamRes.text();
    if (!upstreamRes.ok) {
      let upstreamDetail = responseText.slice(0, 260);
      try {
        const parsed = JSON.parse(responseText);
        upstreamDetail = String(parsed?.error?.message ?? parsed?.error ?? upstreamDetail).slice(0, 260);
      } catch { /* keep raw slice */ }
      await logPathyError(persistentClient, {
        source: 'ai-proxy', code: 'UPSTREAM_ERROR', httpStatus: upstreamRes.status, route: 'ai-proxy',
        detail: `(${providerCfg.provider}:${providerCfg.keySource}) ${upstreamDetail}`.slice(0, 300),
        userId: caller?.authId ?? null, userEmail: caller?.email ?? null,
      });
    }
    return new Response(responseText, {
      status: upstreamRes.status,
      headers: { ...CORS, 'Content-Type': 'application/json' },
    });

  } catch (err) {
    console.error('ai-proxy error:', err);
    await logPathyError(persistentClient, {
      source: 'ai-proxy', code: 'INTERNAL', httpStatus: 500, route: 'ai-proxy',
      detail: err instanceof Error ? err.message : String(err),
      userId: caller?.authId ?? null, userEmail: caller?.email ?? null,
    });
    return new Response(JSON.stringify({ error: 'Internal server error' }), {
      status: 500, headers: { ...CORS, 'Content-Type': 'application/json' },
    });
  }
});
