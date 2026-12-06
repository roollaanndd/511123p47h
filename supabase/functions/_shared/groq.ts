// supabase/functions/_shared/groq.ts
// Groq API client — free tier LLM provider untuk semua AI SurePath.
// Semua edge functions dan server.ts bisa menggunakan modul ini.

const GROQ_API_URL = 'https://api.groq.com/openai/v1/chat/completions';

export interface GroqMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string;
}

export interface GroqOptions {
  messages: GroqMessage[];
  model?: string;
  temperature?: number;
  max_tokens?: number;
  tools?: any[];
  tool_choice?: 'auto' | 'required' | 'none' | { type: 'function'; function: { name: string } };
}

export async function groqChat(
  apiKey: string,
  options: GroqOptions
): Promise<{
  content: string;
  tool_calls?: any[];
  model: string;
}> {
  const res = await fetch(GROQ_API_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: options.model ?? 'llama-3.1-8b-instant',
      messages: options.messages,
      temperature: options.temperature ?? 0.4,
      max_tokens: options.max_tokens ?? 900,
      ...(options.tools ? { tools: options.tools } : {}),
      ...(options.tool_choice ? { tool_choice: options.tool_choice } : {}),
    }),
  });

  if (!res.ok) {
    const errorText = await res.text();
    throw new Error(`Groq API error ${res.status}: ${errorText}`);
  }

  const data = await res.json();
  const choice = data.choices?.[0];

  return {
    content: choice?.message?.content ?? '',
    tool_calls: choice?.message?.tool_calls,
    model: data.model ?? options.model ?? 'llama-3.1-8b-instant',
  };
}

export async function getGroqApiKey(): Promise<string> {
  // 1. Coba dari environment variable langsung
  let key = Deno.env.get('GROQ_API_KEY') ?? '';
  if (key) return key;

  // 2. Coba dari Supabase Vault via data-gateway
  try {
    const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
    const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
    if (SUPABASE_URL && SERVICE_KEY) {
      const res = await fetch(`${SUPABASE_URL}/functions/v1/data-gateway`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${SERVICE_KEY}`,
        },
        body: JSON.stringify({
          action: 'get_app_secret',
          params: { secret_name: 'GROQ_API_KEY' },
        }),
      });
      const data = await res.json();
      if (data?.data) key = data.data;
    } catch {
      // ignore
    }
  }
  return key;
}
