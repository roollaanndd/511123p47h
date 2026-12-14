import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  GROQ_DEFAULT_TEXT_MODEL,
  GROQ_DEFAULT_VISION_MODEL,
  GROQ_ENDPOINT,
  GROQ_FALLBACK_TEXT_MODEL,
  OPENROUTER_ENDPOINT,
  buildChatCompletionBody,
  fetchChatCompletion,
  resolveAiProvider,
  resolveProviderModel,
} from '../../supabase/functions/_shared/aiProvider';
import { inspectWithPrompt } from '../../supabase/functions/_shared/pathyVision';

const ROOT = process.cwd();
const read = (rel: string) => readFileSync(join(ROOT, rel), 'utf8');

describe('Groq-first unified AI provider (_shared/aiProvider.ts)', () => {
  const savedEnv: Record<string, string | undefined> = {};
  const envKeys = [
    'GROQ_API_KEY',
    'groq_api_key',
    'GROQ_KEY',
    'groq_key',
    'GROQ_API',
    'groq_api',
    'GROQ_MODEL',
    'GROQ_VISION_MODEL',
    'OPENROUTER_KEY',
    'openrouter_key',
    'OPENROUTER_API_KEY',
    'openrouter_api_key',
  ];

  beforeEach(() => {
    for (const k of envKeys) {
      savedEnv[k] = process.env[k];
      delete process.env[k];
    }
    vi.stubGlobal('fetch', vi.fn());
  });

  afterEach(() => {
    for (const k of envKeys) {
      if (savedEnv[k] === undefined) delete process.env[k];
      else process.env[k] = savedEnv[k];
    }
    vi.unstubAllGlobals();
  });

  it('prefers GROQ_API_KEY (and case-insensitive groq_api_key / groq_key) over OpenRouter', async () => {
    process.env.OPENROUTER_KEY = 'or-test-aaaa';
    process.env.groq_api_key = 'gsk_test_aaaa';

    const cfg = await resolveAiProvider();
    expect(cfg).toEqual({
      provider: 'groq',
      apiKey: 'gsk_test_aaaa',
      endpoint: GROQ_ENDPOINT,
      keySource: 'env:groq_api_key',
    });
  });

  it('auto-detects a gsk_* Groq key even if saved under OPENROUTER_KEY', async () => {
    process.env.openrouter_key = 'gsk_test_bbbb';

    const cfg = await resolveAiProvider();
    expect(cfg?.provider).toBe('groq');
    expect(cfg?.endpoint).toBe(GROQ_ENDPOINT);
    expect(cfg?.keySource).toBe('env:openrouter_key(gsk)');
  });

  it('falls back to Vault GROQ_API_KEY before falling back to Vault OPENROUTER_KEY', async () => {
    const db = {
      rpc: vi.fn(async (_fn: string, params: { secret_name: string }) => {
        if (params.secret_name === 'GROQ_API_KEY') return { data: 'gsk_test_vault' };
        if (params.secret_name === 'OPENROUTER_KEY') return { data: 'or-test-old' };
        return { data: null };
      }),
    };

    const cfg = await resolveAiProvider(db);
    expect(cfg?.provider).toBe('groq');
    expect(cfg?.apiKey).toBe('gsk_test_vault');
    expect(cfg?.keySource).toBe('vault:GROQ_API_KEY');
  });

  it('falls back to OpenRouter only when no Groq key exists anywhere', async () => {
    process.env.OPENROUTER_KEY = 'or-test-only';

    const cfg = await resolveAiProvider();
    expect(cfg?.provider).toBe('openrouter');
    expect(cfg?.endpoint).toBe(OPENROUTER_ENDPOINT);
  });

  it('maps legacy OpenRouter text & vision models to active Groq self-serve models', () => {
    const groqCfg = {
      provider: 'groq' as const,
      apiKey: 'gsk_test',
      endpoint: GROQ_ENDPOINT,
      keySource: 'env:GROQ_API_KEY',
    };

    expect(resolveProviderModel(groqCfg, 'openai/gpt-4o-mini', false)).toBe(GROQ_DEFAULT_TEXT_MODEL);
    expect(resolveProviderModel(groqCfg, 'anthropic/claude-3.5-haiku-20241022', false)).toBe(GROQ_DEFAULT_TEXT_MODEL);
    expect(resolveProviderModel(groqCfg, 'llama-3.1-8b-instant', false)).toBe(GROQ_DEFAULT_TEXT_MODEL);
    expect(resolveProviderModel(groqCfg, 'openai/gpt-4o', true)).toBe(GROQ_DEFAULT_VISION_MODEL);
    expect(resolveProviderModel(groqCfg, 'openai/gpt-4o-mini', true)).toBe(GROQ_DEFAULT_VISION_MODEL);
  });

  it('sets Groq reasoning_effort & max_completion_tokens properly for GPT-OSS and Qwen vision', () => {
    const groqCfg = {
      provider: 'groq' as const,
      apiKey: 'gsk_test',
      endpoint: GROQ_ENDPOINT,
      keySource: 'env:GROQ_API_KEY',
    };

    const textReq = buildChatCompletionBody(groqCfg, {
      model: 'openai/gpt-4o-mini',
      messages: [{ role: 'user', content: 'Halo Pathy' }],
      maxTokens: 900,
    });
    expect(textReq.model).toBe('openai/gpt-oss-120b');
    expect(textReq.body.reasoning_effort).toBe('low');
    expect(textReq.body.include_reasoning).toBe(false);
    expect(textReq.body.max_completion_tokens).toBe(1600);
    expect(textReq.body.max_tokens).toBeUndefined();

    const visionReq = buildChatCompletionBody(groqCfg, {
      model: 'openai/gpt-4o',
      messages: [{
        role: 'user',
        content: [
          { type: 'text', text: 'Baca STNK' },
          { type: 'image_url', image_url: { url: 'data:image/jpeg;base64,abc' } },
        ],
      }],
      maxTokens: 900,
      responseFormat: { type: 'json_object' },
    });
    expect(visionReq.model).toBe('qwen/qwen3.8-27b');
    expect(visionReq.body.reasoning_effort).toBe('none');
    expect(visionReq.body.max_completion_tokens).toBe(900);
    expect(visionReq.body.response_format).toEqual({ type: 'json_object' });
  });

  it('auto-falls back from gpt-oss-120b to gpt-oss-20b if Groq returns model_not_found', async () => {
    const fetchMock = globalThis.fetch as ReturnType<typeof vi.fn>;
    fetchMock
      .mockResolvedValueOnce({
        ok: false,
        status: 404,
        clone() { return this; },
        text: async () => '{"error":{"code":"model_not_found","message":"Model does not exist"}}',
      } as unknown as Response)
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ choices: [{ message: { content: 'Halo!' } }] }),
      } as unknown as Response);

    const groqCfg = {
      provider: 'groq' as const,
      apiKey: 'gsk_test',
      endpoint: GROQ_ENDPOINT,
      keySource: 'env:GROQ_API_KEY',
    };

    const { res, modelUsed } = await fetchChatCompletion(groqCfg, {
      messages: [{ role: 'user', content: 'Tes' }],
    });
    expect(res.ok).toBe(true);
    expect(modelUsed).toBe(GROQ_FALLBACK_TEXT_MODEL);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('auto-falls back from gpt-oss-120b to gpt-oss-20b on Groq 429 TPM limit while keeping tools', async () => {
    const fetchMock = globalThis.fetch as ReturnType<typeof vi.fn>;
    fetchMock
      .mockResolvedValueOnce({
        ok: false,
        status: 429,
        clone() { return this; },
        text: async () => '{"error":{"message":"Rate limit reached on tokens per minute (TPM): Limit 8000"}}',
      } as unknown as Response)
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ choices: [{ message: { content: 'Proposal siap!' } }] }),
      } as unknown as Response);

    const groqCfg = {
      provider: 'groq' as const,
      apiKey: 'gsk_test',
      endpoint: GROQ_ENDPOINT,
      keySource: 'env:GROQ_API_KEY',
    };

    const { res, modelUsed } = await fetchChatCompletion(groqCfg, {
      messages: [{ role: 'user', content: 'Buatkan QS PDF asuransi mobil' }],
      tools: [{ type: 'function', function: { name: 'build_quotation', parameters: { type: 'object', properties: {} } } }],
      toolChoice: 'auto',
    });

    expect(res.ok).toBe(true);
    expect(modelUsed).toBe(GROQ_FALLBACK_TEXT_MODEL);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const retryBody = JSON.parse(String(fetchMock.mock.calls[1][1]?.body ?? '{}'));
    expect(retryBody.model).toBe(GROQ_FALLBACK_TEXT_MODEL);
    expect(retryBody.tools?.[0]?.function?.name).toBe('build_quotation');
  });

  it('pathyVision routes gsk_* keys to Groq Vision endpoint with qwen/qwen3.8-27b', async () => {
    const fetchMock = globalThis.fetch as ReturnType<typeof vi.fn>;
    fetchMock.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({ choices: [{ message: { content: '{"authenticityScore":92}' } }] }),
    } as unknown as Response);

    const result = await inspectWithPrompt('gsk_vision_test', 'https://example.com/a.jpg', 'Check damage');
    expect(result).toEqual({ authenticityScore: 92 });

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(GROQ_ENDPOINT);
    const parsedBody = JSON.parse(String(init.body));
    expect(parsedBody.model).toBe(GROQ_DEFAULT_VISION_MODEL);
    expect(parsedBody.reasoning_effort).toBe('none');
  });

  it('all AI edge functions use _shared/aiProvider.ts and ai-proxy supports batched Groq vision for >3 survey photos', () => {
    for (const rel of [
      'supabase/functions/ai-proxy/index.ts',
      'supabase/functions/pathy-agent-proxy/index.ts',
      'supabase/functions/pathy-agent/index.ts',
      'supabase/functions/stnk-ocr/index.ts',
      'supabase/functions/analyze-claim-photos/index.ts',
    ]) {
      expect(read(rel)).toContain('../_shared/aiProvider.ts');
    }
    expect(read('supabase/functions/ai-proxy/index.ts')).toContain('runBatchedGroqVision');
    expect(read('server.ts')).not.toContain('Deno.env.get');
    expect(read('supabase/functions/ai-gateway/index.ts')).not.toContain('process.env');
  });
});
