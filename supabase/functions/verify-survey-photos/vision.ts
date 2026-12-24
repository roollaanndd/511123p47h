// ─────────────────────────────────────────────────────────────────────────────
// verify-survey-photos/vision.ts — the one model call of the photo check.
//
// Moved out of index.ts (v2.66.0) unchanged, so that the AI eval suite in
// evals/ (promptfoo) reads photos with exactly the settings production uses:
// temperature 0, seed 42, JSON mode. No Deno-only imports.
// ─────────────────────────────────────────────────────────────────────────────

import { fetchChatCompletion, type AiProviderConfig } from '../_shared/aiProvider.ts';

/** Max tokens per call, as index.ts passes them. */
export const VISION_MAX_TOKENS = { photo: 1100, set: 500 } as const;

export function parseJsonContent(content: string): Record<string, unknown> | null {
  const cleaned = content.replace(/^```(?:json)?\s*/i, '').replace(/\s*```\s*$/i, '').trim();
  try {
    const parsed = JSON.parse(cleaned);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export async function callVision(cfg: AiProviderConfig, prompt: string, images: string[], maxTokens: number): Promise<Record<string, unknown> | null> {
  try {
    const { res } = await fetchChatCompletion(cfg, {
      messages: [{
        role: 'user',
        content: [
          { type: 'text', text: prompt },
          ...images.map((url) => ({ type: 'image_url', image_url: { url } })),
        ],
      }],
      temperature: 0,
      seed: 42,
      maxTokens,
      responseFormat: { type: 'json_object' },
      title: 'SurePath Pathy Survey Photo',
    });
    if (!res.ok) {
      console.error('verify-survey-photos vision:', cfg.provider, res.status, (await res.text()).slice(0, 200));
      return null;
    }
    const data = await res.json().catch(() => null);
    const content: string = data?.choices?.[0]?.message?.content ?? '';
    return content ? parseJsonContent(content) : null;
  } catch (e) {
    console.error('verify-survey-photos vision threw:', e);
    return null;
  }
}
