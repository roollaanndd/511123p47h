import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders } from '../_shared/cors.ts';
import { verifyAuth } from '../_shared/auth.ts';
import { checkRateLimit } from '../_shared/rateLimit.ts';
import {
  GROQ_DEFAULT_VISION_MODEL,
  fetchChatCompletion,
  resolveAiProvider,
} from '../_shared/aiProvider.ts';

// ─── STNK OCR Edge Function ──────────────────────────────────────────────────
// Receives an STNK photo (base64), proxies it to Groq Vision (qwen/qwen3.8-27b)
// with legacy OpenRouter fallback, and returns a normalised JSON object
// covering every field on a real Indonesian STNK.

interface StnkOcrResponse {
  status: 'OK' | 'PARTIAL' | 'UNCLEAR' | 'ERROR';
  confidence: number;
  fields: Record<string, string>;
  notes?: string;
}

const EXTRACTION_PROMPT = `You are a senior OCR engine specialised in Indonesian vehicle registration documents (STNK / Surat Tanda Nomor Kendaraan).

Perform high-precision OCR on this STNK image. Extract every field you can read with confidence. If a field is obscured, blurry, or not present, return an empty string for it — do NOT guess.

Return STRICT JSON ONLY (no markdown fences, no prose) with this exact shape:

{
  "status": "OK" | "PARTIAL" | "UNCLEAR",
  "confidence": 0.0-1.0,
  "fields": {
    "owner_name":        "Nama Pemilik (as printed)",
    "plate":             "B 1234 XYZ format (uppercase, single space between groups)",
    "brand":             "Merk Kendaraan (TOYOTA, HONDA, etc.)",
    "model":             "Tipe/Model (AVANZA 1.3 G, etc.)",
    "variant":           "Sub-variant if printed (e.g. 1.3 E CVT)",
    "color":             "Warna",
    "year":              "4-digit year of manufacture",
    "vin":               "Nomor Rangka / NIK — 17 chars, uppercase, NO letters I/O/Q",
    "engine_no":         "Nomor Mesin — alphanumeric, uppercase",
    "fuel":              "BENSIN | DIESEL | HYBRID | LISTRIK | LPG",
    "cylinder_cc":       "Cylinder capacity in cc (digits only)",
    "chassis_type":      "Jenis Chassis (e.g. SEDAN, MPV, SUV, PICKUP)",
    "registration_date": "Tanggal Registrasi (dd-mm-yyyy)",
    "expiry_date":       "Berlaku Hingga (dd-mm-yyyy)",
    "region":            "Provinsi / Wilayah (e.g. DKI Jakarta, Jawa Barat)"
  },
  "notes": "Brief Indonesian note about quality issues or anything ambiguous (max 1 sentence, or empty string)"
}

Rules:
- "status" = "OK" when ALL of: plate, brand, model, year, vin, engine_no are readable.
- "status" = "PARTIAL" when some required fields are missing but the document is clearly an STNK.
- "status" = "UNCLEAR" when the image is blurry, rotated, partially captured, or not an STNK at all.
- "confidence" is your overall self-assessed confidence (0.0 to 1.0) for the readable fields.
- For "plate": preserve the standard format with single spaces (e.g. "B 1234 ABC", "AB 123 CD"). Remove any leading/trailing whitespace.
- For "vin": remove whitespace and dashes only when the characters are clearly readable. Never substitute I/O/Q or any other character based on a guess. If a character is ambiguous, return an empty VIN (or the clearly readable portion only if the schema permits it) and explain the ambiguity in "notes".
- For "fuel": normalise to the canonical BENSIN/DIESEL/HYBRID/LISTRIK/LPG values. If the document says "Premium" or "Pertamax", use "BENSIN".
- For dates: use dd-mm-yyyy format. If only yyyy-mm-dd is visible, convert to dd-mm-yyyy.
- If the image is rotated, mentally rotate it before extracting.
- Output JSON ONLY. Do not include any text outside the JSON object.`;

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
          { type: 'text', text: EXTRACTION_PROMPT },
          { type: 'image_url', image_url: { url: dataUrl } },
        ],
      }],
      temperature: 0.1,
      maxTokens: 900,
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

    const cleaned = content
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```\s*$/i, '')
      .trim();

    let parsed: any;
    try {
      parsed = JSON.parse(cleaned);
    } catch {
      console.error('Failed to parse AI JSON:', cleaned.slice(0, 500));
      return json({
        status: 'ERROR',
        confidence: 0,
        fields: {},
        notes: 'AI returned malformed JSON',
      } satisfies StnkOcrResponse, 502);
    }

    const result: StnkOcrResponse = {
      status: parsed.status ?? 'PARTIAL',
      confidence: typeof parsed.confidence === 'number'
        ? Math.max(0, Math.min(1, parsed.confidence))
        : 0.5,
      fields: parsed.fields ?? {},
      notes: parsed.notes ?? '',
    };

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
