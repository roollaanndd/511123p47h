import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders } from '../_shared/cors.ts';
import { verifyAuth } from '../_shared/auth.ts';
import { checkRateLimit } from '../_shared/rateLimit.ts';
import {
  GROQ_DEFAULT_VISION_MODEL,
  fetchChatCompletion,
  resolveAiProvider,
} from '../_shared/aiProvider.ts';
import {
  STNK_EXTRACTION_PROMPT,
  STNK_OCR_PARAMS,
  parseStnkOcrContent,
  type StnkOcrResponse,
} from './prompt.ts';

// ─── STNK OCR Edge Function ──────────────────────────────────────────────────
// Receives an STNK photo (base64), proxies it to Groq Vision (qwen/qwen3.8-27b)
// with legacy OpenRouter fallback, and returns a normalised JSON object
// covering every field on a real Indonesian STNK.

Deno.serve(async (req) => {
  const CORS = corsHeaders(req.headers.get('origin'));
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });

  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { ...CORS, 'Content-Type': 'application/json' },
    });

  const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
  const ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
  const SUPABASE_SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

  const { caller, errorResponse } = await verifyAuth(req, SUPABASE_URL, ANON_KEY, undefined, CORS);
  if (errorResponse) return errorResponse;

  const rateLimitClient = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY);
  const allowed = await checkRateLimit(rateLimitClient, `user:${caller!.authId}`, 'stnk_ocr', 20);
  if (!allowed) {
    return new Response(JSON.stringify({ status: 'ERROR', confidence: 0, fields: {}, notes: 'Rate limit exceeded. Try again in an hour.' } satisfies StnkOcrResponse), {
      status: 429, headers: { ...CORS, 'Content-Type': 'application/json' },
    });
  }

  try {
    const { image_base64, mime_type } = await req.json() as {
      image_base64: string;
      mime_type?: string;
    };

    if (!image_base64) {
      return json({
        status: 'ERROR',
        confidence: 0,
        fields: {},
        notes: 'image_base64 is required',
      } satisfies StnkOcrResponse, 400);
    }

    if (image_base64.length > 5 * 1024 * 1024) {
      return json({
        status: 'ERROR',
        confidence: 0,
        fields: {},
        notes: 'Image too large (max 5 MB)',
      } satisfies StnkOcrResponse, 413);
    }

    const providerCfg = await resolveAiProvider(rateLimitClient);
    if (!providerCfg) {
      console.error('GROQ_API_KEY / OPENROUTER_KEY not configured for stnk-ocr');
      return json({
        status: 'ERROR',
        confidence: 0,
        fields: {},
        notes: 'AI service not configured',
      } satisfies StnkOcrResponse, 503);
    }

    const mime = mime_type ?? 'image/jpeg';
    const dataUrl = `data:${mime};base64,${image_base64}`;

    const { res: orRes } = await fetchChatCompletion(providerCfg, {
      model: providerCfg.provider === 'groq' ? GROQ_DEFAULT_VISION_MODEL : 'openai/gpt-4o-mini',
      messages: [{
        role: 'user',
        content: [
          { type: 'text', text: STNK_EXTRACTION_PROMPT },
          { type: 'image_url', image_url: { url: dataUrl } },
        ],
      }],
      temperature: STNK_OCR_PARAMS.temperature,
      maxTokens: STNK_OCR_PARAMS.maxTokens,
      responseFormat: { type: 'json_object' },
      title: 'SurePath STNK OCR',
    });

    if (!orRes.ok) {
      const errText = await orRes.text();
      console.error('AI OCR error:', providerCfg.provider, orRes.status, errText);
      if (orRes.status === 402) {
        return json({
          status: 'ERROR',
          confidence: 0,
          fields: {},
          notes: 'Kredit layanan AI habis (HTTP 402).',
        } satisfies StnkOcrResponse, 402);
      }
      return json({
        status: 'ERROR',
        confidence: 0,
        fields: {},
        notes: 'AI provider error',
      } satisfies StnkOcrResponse, 502);
    }

    const orData = await orRes.json();
    const content: string = orData?.choices?.[0]?.message?.content ?? '';

    if (!content) {
      return json({
        status: 'ERROR',
        confidence: 0,
        fields: {},
        notes: 'Empty AI response',
      } satisfies StnkOcrResponse, 502);
    }

    const result = parseStnkOcrContent(content);
    if (!result) {
      console.error('Failed to parse AI JSON:', content.slice(0, 500));
      return json({
        status: 'ERROR',
        confidence: 0,
        fields: {},
        notes: 'AI returned malformed JSON',
      } satisfies StnkOcrResponse, 502);
    }

    return json(result);
  } catch (err) {
    console.error('stnk-ocr error:', err);
    return json({
      status: 'ERROR',
      confidence: 0,
      fields: {},
      notes: String(err),
    } satisfies StnkOcrResponse, 500);
  }
});
