// promptfoo provider for the STNK OCR prompt (supabase/functions/stnk-ocr).
// Sends the production prompt, model and settings to Groq with one synthetic
// image, and parses the reply with the production parser. Output is the
// parsed StnkOcrResponse as JSON text.
//
// Test vars: image — path under evals/fixtures/ (synthetic images only).
import {
  GROQ_DEFAULT_VISION_MODEL,
  fetchChatCompletion,
} from '../../supabase/functions/_shared/aiProvider.ts';
import {
  STNK_EXTRACTION_PROMPT,
  STNK_OCR_PARAMS,
  parseStnkOcrContent,
} from '../../supabase/functions/stnk-ocr/prompt.ts';
import { groqConfig } from '../lib/groq.ts';
import { fixtureDataUrl } from '../lib/image.ts';

export default class StnkOcrProvider {
  id() { return 'stnk-ocr'; }

  async callApi(_prompt: string, context?: { vars?: Record<string, unknown> }) {
    const image = String(context?.vars?.image ?? '');
    if (!image) return { error: 'vars.image is required' };
    const { res, modelUsed } = await fetchChatCompletion(groqConfig(), {
      model: GROQ_DEFAULT_VISION_MODEL,
      messages: [{
        role: 'user',
        content: [
          { type: 'text', text: STNK_EXTRACTION_PROMPT },
          { type: 'image_url', image_url: { url: fixtureDataUrl(image) } },
        ],
      }],
      temperature: STNK_OCR_PARAMS.temperature,
      maxTokens: STNK_OCR_PARAMS.maxTokens,
      responseFormat: { type: 'json_object' },
      title: 'SurePath STNK OCR eval',
    });
    // deno-lint-ignore no-explicit-any
    const payload: any = await res.json().catch(() => ({}));
    if (!res.ok) return { error: `Groq HTTP ${res.status}: ${JSON.stringify(payload?.error ?? payload).slice(0, 300)}` };
    const content = String(payload?.choices?.[0]?.message?.content ?? '');
    const parsed = parseStnkOcrContent(content);
    return {
      // A reply the production parser rejects is what users would see as an
      // ERROR; surface it as such so the json checks fail loudly.
      output: JSON.stringify(parsed ?? { status: 'ERROR', confidence: 0, fields: {}, notes: 'malformed JSON from model' }),
      metadata: { modelUsed, raw: content.slice(0, 2000) },
      tokenUsage: {
        prompt: payload?.usage?.prompt_tokens ?? 0,
        completion: payload?.usage?.completion_tokens ?? 0,
        total: payload?.usage?.total_tokens ?? 0,
      },
    };
  }
}
