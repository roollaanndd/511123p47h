// ─────────────────────────────────────────────────────────────────────────────
// aiProvider.ts — Unified Groq-first AI provider helper for SurePath Edge Functions
//
// Provider resolution order:
//   1. Groq env secrets (GROQ_API_KEY, groq_api_key, GROQ_KEY, groq_key, GROQ_API, groq_api)
//   2. Groq key (gsk_*) accidentally placed in OPENROUTER_KEY / openrouter_key
//   3. Groq secret in Supabase Vault via get_app_secret (GROQ_API_KEY / GROQ_KEY)
//   4. Legacy OpenRouter fallback (env → Vault OPENROUTER_KEY) ONLY if no Groq key exists
//
// Active self-serve GroqCloud models (verified console.groq.com/docs/models):
//   - Text & tool calling : openai/gpt-oss-120b  (fallback: openai/gpt-oss-20b)
//   - Vision / OCR        : qwen/qwen3.8-27b     (max 3 images / 20 MB per request)
// ─────────────────────────────────────────────────────────────────────────────

export type AiProviderKind = 'groq' | 'openrouter';

export interface AiProviderConfig {
  provider: AiProviderKind;
  apiKey: string;
  endpoint: string;
  keySource: string;
}

export const GROQ_ENDPOINT = 'https://api.groq.com/openai/v1/chat/completions';
export const OPENROUTER_ENDPOINT = 'https://openrouter.ai/api/v1/chat/completions';

export const GROQ_DEFAULT_TEXT_MODEL = 'openai/gpt-oss-120b';
export const GROQ_FALLBACK_TEXT_MODEL = 'openai/gpt-oss-20b';
export const GROQ_DEFAULT_VISION_MODEL = 'qwen/qwen3.8-27b';

export const GROQ_ALLOWED_MODELS = new Set<string>([
  'openai/gpt-oss-120b',
  'openai/gpt-oss-20b',
  'qwen/qwen3.8-27b',
  'llama-3.3-70b-versatile',
  'llama-3.1-8b-instant',
]);

const GROQ_ENV_NAMES = [
  'GROQ_API_KEY',
  'groq_api_key',
  'GROQ_KEY',
  'groq_key',
  'GROQ_API',
  'groq_api',
];

const OPENROUTER_ENV_NAMES = [
  'OPENROUTER_KEY',
  'openrouter_key',
  'OPENROUTER_API_KEY',
  'openrouter_api_key',
];

const GROQ_VAULT_NAMES = ['GROQ_API_KEY', 'GROQ_KEY', 'groq_api_key', 'groq_key'];

function readEnv(name: string): string {
  try {
    // Deno runtime (Supabase Edge Functions)
    // deno-lint-ignore no-explicit-any
    const d = (globalThis as any).Deno;
    if (d?.env?.get) return String(d.env.get(name) ?? '').trim();
  } catch { /* ignore */ }
  try {
    // Node runtime (server.ts / Vitest)
    // deno-lint-ignore no-explicit-any
    const p = (globalThis as any).process;
    if (p?.env) return String(p.env[name] ?? '').trim();
  } catch { /* ignore */ }
  return '';
}

export function isGroqKey(key: string): boolean {
  return key.startsWith('gsk_');
}

// deno-lint-ignore no-explicit-any
async function readVaultSecret(db: any, secretName: string): Promise<string> {
  if (!db?.rpc) return '';
  try {
    const { data } = await db.rpc('get_app_secret', { secret_name: secretName });
    return typeof data === 'string' ? data.trim() : '';
  } catch {
    return '';
  }
}

/**
 * Resolve active AI provider & API key. Prefers Groq over OpenRouter.
 * Never logs or exposes the raw key; `keySource` only holds a safe label.
 */
// deno-lint-ignore no-explicit-any
export async function resolveAiProvider(db?: any): Promise<AiProviderConfig | null> {
  // 1. Explicit Groq environment variable
  for (const name of GROQ_ENV_NAMES) {
    const val = readEnv(name);
    if (val) {
      return {
        provider: 'groq',
        apiKey: val,
        endpoint: GROQ_ENDPOINT,
        keySource: `env:${name}`,
      };
    }
  }

  // 2. Groq key (`gsk_*`) placed under OPENROUTER_* env var
  let openRouterEnv: { name: string; val: string } | null = null;
  for (const name of OPENROUTER_ENV_NAMES) {
    const val = readEnv(name);
    if (!val) continue;
    if (isGroqKey(val)) {
      return {
        provider: 'groq',
        apiKey: val,
        endpoint: GROQ_ENDPOINT,
        keySource: `env:${name}(gsk)`,
      };
    }
    if (!openRouterEnv) openRouterEnv = { name, val };
  }

  // 3. Groq secret in Supabase Vault
  if (db) {
    for (const name of GROQ_VAULT_NAMES) {
      const val = await readVaultSecret(db, name);
      if (val) {
        return {
          provider: 'groq',
          apiKey: val,
          endpoint: GROQ_ENDPOINT,
          keySource: `vault:${name}`,
        };
      }
    }
  }

  // 4. OpenRouter env fallback
  if (openRouterEnv) {
    return {
      provider: 'openrouter',
      apiKey: openRouterEnv.val,
      endpoint: OPENROUTER_ENDPOINT,
      keySource: `env:${openRouterEnv.name}`,
    };
  }

  // 5. OpenRouter Vault fallback (also auto-detects gsk_* stored in Vault OPENROUTER_KEY)
  if (db) {
    const vaultOr = await readVaultSecret(db, 'OPENROUTER_KEY');
    if (vaultOr) {
      if (isGroqKey(vaultOr)) {
        return {
          provider: 'groq',
          apiKey: vaultOr,
          endpoint: GROQ_ENDPOINT,
          keySource: 'vault:OPENROUTER_KEY(gsk)',
        };
      }
      return {
        provider: 'openrouter',
        apiKey: vaultOr,
        endpoint: OPENROUTER_ENDPOINT,
        keySource: 'vault:OPENROUTER_KEY',
      };
    }
  }

  return null;
}

export function buildProviderHeaders(
  cfg: AiProviderConfig,
  title = 'SurePath',
): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${cfg.apiKey}`,
  };
  if (cfg.provider === 'openrouter') {
    headers['HTTP-Referer'] = 'https://myinsurepath.com';
    headers['X-Title'] = title;
  }
  return headers;
}

/** Check whether any message in a Chat Completions array carries image_url parts. */
// deno-lint-ignore no-explicit-any
export function messagesHaveImages(messages: any[]): boolean {
  if (!Array.isArray(messages)) return false;
  for (const m of messages) {
    if (!Array.isArray(m?.content)) continue;
    for (const part of m.content) {
      if (part?.type === 'image_url' && part?.image_url?.url) return true;
    }
  }
  return false;
}

/**
 * Map a requested model ID onto the active provider.
 * Legacy OpenRouter model names sent by clients (openai/gpt-4o, openai/gpt-4o-mini,
 * anthropic/claude-3.5-haiku-*) are transparently mapped to active Groq models.
 */
export function resolveProviderModel(
  cfg: AiProviderConfig,
  requestedModel: string | undefined,
  hasImages: boolean,
): string {
  if (cfg.provider === 'openrouter') {
    return requestedModel || (hasImages ? 'openai/gpt-4o' : 'openai/gpt-4o-mini');
  }

  const visionDefault = readEnv('GROQ_VISION_MODEL') || GROQ_DEFAULT_VISION_MODEL;
  const textDefault = readEnv('GROQ_MODEL') || GROQ_DEFAULT_TEXT_MODEL;

  if (hasImages) {
    if (requestedModel && requestedModel.startsWith('qwen/')) return requestedModel;
    return visionDefault;
  }

  if (requestedModel && GROQ_ALLOWED_MODELS.has(requestedModel)) {
    // Avoid retired self-serve Llama models unless explicitly forced via GROQ_MODEL
    if (
      (requestedModel === 'llama-3.1-8b-instant' || requestedModel === 'llama-3.3-70b-versatile') &&
      readEnv('GROQ_MODEL') !== requestedModel
    ) {
      return textDefault;
    }
    return requestedModel;
  }

  return textDefault;
}

export interface ChatCompletionParams {
  model?: string;
  // deno-lint-ignore no-explicit-any
  messages: any[];
  maxTokens?: number;
  temperature?: number;
  seed?: number;
  responseFormat?: { type: 'json_object' | 'text' };
  // deno-lint-ignore no-explicit-any
  tools?: any[];
  // deno-lint-ignore no-explicit-any
  toolChoice?: any;
  title?: string;
}

export function buildChatCompletionBody(
  cfg: AiProviderConfig,
  params: ChatCompletionParams,
): { body: Record<string, unknown>; model: string; hasImages: boolean } {
  const hasImages = messagesHaveImages(params.messages);
  const model = resolveProviderModel(cfg, params.model, hasImages);
  const requestedMax = params.maxTokens ?? 1024;

  const body: Record<string, unknown> = {
    model,
    messages: params.messages,
    temperature: params.temperature ?? 0.4,
  };

  if (typeof params.seed === 'number' && Number.isFinite(params.seed)) {
    body.seed = Math.trunc(params.seed);
  }

  if (cfg.provider === 'groq') {
    const isGptOss = model.startsWith('openai/gpt-oss');
    const isQwen = model.startsWith('qwen/');

    if (isGptOss) {
      // GPT-OSS counts reasoning tokens inside max_completion_tokens; give it headroom
      // and keep reasoning_effort low + hidden so final content is always crisp and populated.
      body.max_completion_tokens = Math.min(4096, Math.max(requestedMax, 1600));
      body.reasoning_effort = 'low';
      body.include_reasoning = false;
    } else if (isQwen) {
      // Qwen 3.8 27B supports reasoning_effort: 'none' for fast, clean vision/OCR/JSON without <think> tags.
      body.max_completion_tokens = Math.min(4096, requestedMax);
      body.reasoning_effort = 'none';
    } else {
      body.max_completion_tokens = Math.min(4096, requestedMax);
    }
  } else {
    body.max_tokens = requestedMax;
  }

  if (params.responseFormat && (params.responseFormat.type === 'json_object' || params.responseFormat.type === 'text')) {
    body.response_format = params.responseFormat;
  }

  if (Array.isArray(params.tools) && params.tools.length > 0) {
    body.tools = params.tools;
    if (params.toolChoice !== undefined) {
      body.tool_choice = params.toolChoice;
    }
  }

  return { body, model, hasImages };
}

/**
 * Call the active AI provider with automatic text-model fallback on Groq if the
 * primary model returns 404/400 model_not_found or decommissioned.
 */
export async function fetchChatCompletion(
  cfg: AiProviderConfig,
  params: ChatCompletionParams,
): Promise<{ res: Response; modelUsed: string }> {
  const { body, model, hasImages } = buildChatCompletionBody(cfg, params);
  const headers = buildProviderHeaders(cfg, params.title);

  const timeoutSignal =
    typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function'
      ? AbortSignal.timeout(25_000)
      : undefined;

  const res = await fetch(cfg.endpoint, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
    ...(timeoutSignal ? { signal: timeoutSignal } : {}),
  });

  if (
    !res.ok &&
    cfg.provider === 'groq' &&
    !hasImages &&
    model !== GROQ_FALLBACK_TEXT_MODEL
  ) {
    const isRateOrCapacity = res.status === 429 || res.status === 503;
    const isMissingModel =
      (res.status === 404 || res.status === 400) &&
      /model_not_found|decommissioned|does not exist|not found|access/i.test(
        await res.clone().text().catch(() => ''),
      );
    if (isRateOrCapacity || isMissingModel) {
      const retry = buildChatCompletionBody(cfg, { ...params, model: GROQ_FALLBACK_TEXT_MODEL });
      const retrySignal =
        typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function'
          ? AbortSignal.timeout(25_000)
          : undefined;
      const retryRes = await fetch(cfg.endpoint, {
        method: 'POST',
        headers,
        body: JSON.stringify(retry.body),
        ...(retrySignal ? { signal: retrySignal } : {}),
      });
      return { res: retryRes, modelUsed: retry.model };
    }
  }

  return { res, modelUsed: model };
}
