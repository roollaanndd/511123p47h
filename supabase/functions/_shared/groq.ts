// supabase/functions/_shared/groq.ts
// Groq API client — compatible with both Deno (Edge Functions) and Node (server.ts).

import {
  GROQ_DEFAULT_TEXT_MODEL,
  GROQ_ENDPOINT,
  fetchChatCompletion,
  resolveAiProvider,
  type AiProviderConfig,
} from './aiProvider.ts';

export interface GroqMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  // deno-lint-ignore no-explicit-any
  content: string | any[];
  // deno-lint-ignore no-explicit-any
  tool_calls?: any[];
  tool_call_id?: string;
  name?: string;
}

export interface GroqOptions {
  messages: GroqMessage[];
  model?: string;
  temperature?: number;
  max_tokens?: number;
  // deno-lint-ignore no-explicit-any
  tools?: any[];
  tool_choice?: 'auto' | 'required' | 'none' | { type: 'function'; function: { name: string } };
  response_format?: { type: 'json_object' | 'text' };
}

export async function groqChat(
  apiKey: string,
  options: GroqOptions,
): Promise<{
  content: string;
  // deno-lint-ignore no-explicit-any
  tool_calls?: any[];
  model: string;
}> {
  const cfg: AiProviderConfig = {
    provider: 'groq',
    apiKey,
    endpoint: GROQ_ENDPOINT,
    keySource: 'direct',
  };

  const { res, modelUsed } = await fetchChatCompletion(cfg, {
    model: options.model ?? GROQ_DEFAULT_TEXT_MODEL,
    messages: options.messages,
    temperature: options.temperature ?? 0.4,
    maxTokens: options.max_tokens ?? 1200,
    tools: options.tools,
    toolChoice: options.tool_choice,
    responseFormat: options.response_format,
  });

  if (!res.ok) {
    const errorText = await res.text().catch(() => '');
    throw new Error(`Groq API error ${res.status}: ${errorText.slice(0, 400)}`);
  }

  const data = await res.json();
  const choice = data.choices?.[0];

  return {
    content: String(choice?.message?.content ?? ''),
    tool_calls: Array.isArray(choice?.message?.tool_calls) ? choice.message.tool_calls : undefined,
    model: data.model ?? modelUsed,
  };
}

// deno-lint-ignore no-explicit-any
export async function getGroqApiKey(db?: any): Promise<string> {
  const resolved = await resolveAiProvider(db);
  if (resolved?.provider === 'groq') return resolved.apiKey;
  return '';
}
