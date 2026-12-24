// Grader for promptfoo's llm-rubric assertions. Uses the same Groq model as
// Pathy, at temperature 0 and in JSON mode, through the same request builder
// the edge functions use. promptfoo sends the rubric prompt and expects
// {"pass": boolean, "score": number, "reason": string} back.
import { GROQ_DEFAULT_TEXT_MODEL, fetchChatCompletion } from '../../supabase/functions/_shared/aiProvider.ts';
import { groqConfig } from './groq.ts';

export default class GroqGrader {
  id() { return 'groq-grader'; }

  // deno-lint-ignore no-explicit-any
  async callApi(prompt: string): Promise<any> {
    let messages: unknown;
    try {
      const parsed = JSON.parse(prompt);
      messages = Array.isArray(parsed) ? parsed : [{ role: 'user', content: prompt }];
    } catch {
      messages = [{ role: 'user', content: prompt }];
    }
    const { res } = await fetchChatCompletion(groqConfig(), {
      model: GROQ_DEFAULT_TEXT_MODEL,
      // deno-lint-ignore no-explicit-any
      messages: messages as any[],
      temperature: 0,
      seed: 7,
      maxTokens: 700,
      responseFormat: { type: 'json_object' },
      title: 'SurePath eval grader',
    });
    // deno-lint-ignore no-explicit-any
    const payload: any = await res.json().catch(() => ({}));
    if (!res.ok) return { error: `Groq HTTP ${res.status}: ${JSON.stringify(payload?.error ?? payload).slice(0, 300)}` };
    const content = String(payload?.choices?.[0]?.message?.content ?? '').trim();
    if (!content) return { error: 'Grader returned an empty reply' };
    return {
      output: content,
      tokenUsage: {
        prompt: payload?.usage?.prompt_tokens ?? 0,
        completion: payload?.usage?.completion_tokens ?? 0,
        total: payload?.usage?.total_tokens ?? 0,
      },
    };
  }
}
