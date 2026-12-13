import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const getSession = vi.fn();
const refreshSession = vi.fn();

vi.mock('../db', () => ({
  supabase: {
    auth: {
      getSession: () => getSession(),
      refreshSession: () => refreshSession(),
    },
    from: vi.fn(() => ({ insert: vi.fn().mockResolvedValue({ error: null }) })),
  },
  callGateway: vi.fn(async () => ({ data: null, error: 'not used' })),
  callPublicGateway: vi.fn(async () => ({ data: null, error: 'not used' })),
}));

import { analyzeVehicleSurvey, validateVehiclePhoto } from '../geminiService';
import { askPathy } from '../aiGateway';
import { pathyChat } from '../website';

const ROOT = process.cwd();
const read = (rel: string) => readFileSync(join(ROOT, rel), 'utf8');

const makeJsonRes = (status: number, body: unknown) =>
  Promise.resolve({
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
    text: async () => JSON.stringify(body),
  } as Response);

describe('AI proxy direct-fetch & CORS regression fixes', () => {
  beforeEach(() => {
    getSession.mockReset();
    refreshSession.mockReset();
    getSession.mockResolvedValue({
      data: { session: { access_token: 'jwt-valid', expires_at: Math.floor(Date.now() / 1000) + 3600 } },
    });
    vi.stubGlobal('fetch', vi.fn());
  });
  afterEach(() => vi.unstubAllGlobals());

  it('geminiService and HealthChat do not use the openai browser SDK (prevents x-stainless-* CORS blocks)', () => {
    expect(read('services/geminiService.ts')).not.toMatch(/from\s+['"]openai['"]/);
    expect(read('components/HealthChat.tsx')).not.toMatch(/from\s+['"]openai['"]/);
  });

  it('analyzeVehicleSurvey posts directly to /functions/v1/ai-proxy with CORS-safe headers only', async () => {
    const fetchMock = globalThis.fetch as ReturnType<typeof vi.fn>;
    fetchMock.mockReturnValueOnce(makeJsonRes(200, {
      choices: [{
        message: {
          content: JSON.stringify({
            score: 88,
            identityMatchScore: 95,
            bodyConditionScore: 86,
            paintConditionScore: 87,
            glassConditionScore: 90,
            interiorConditionScore: 85,
            fraudRiskScore: 5,
            fraudAnalysis: 'Foto asli dan konsisten.',
            summary: 'Kendaraan layak diasuransikan.',
            underwritingReport: 'Bodi mulus tanpa penyok besar.',
            isDirty: false,
            cleanlinessComment: 'Bersih',
            detailedIssues: [],
            photoFlags: [{ id: 'front', status: 'OK', reason: 'Jelas' }],
            auditVerdict: 'CLEAN',
            rejectionReason: null,
            recommendations: [],
          }),
        },
      }],
    }));

    // Stub Image so compressImageBase64 resolves immediately in jsdom
    const origImage = globalThis.Image;
    class FakeImage {
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      set src(_v: string) { queueMicrotask(() => this.onerror?.()); }
    }
    vi.stubGlobal('Image', FakeImage);

    try {
      const res = await analyzeVehicleSurvey(
        [{ id: 'front', data: 'data:image/jpeg;base64,/9j/4AAQ' }],
        { brand: 'TOYOTA', model: 'AVANZA', color: 'HITAM', plate: 'B 1234 ABC' },
      );
      expect(res.success).toBe(true);
      expect(res.score).toBe(88);
      expect(res.auditVerdict).toBe('CLEAN');

      const [url, init] = fetchMock.mock.calls[0];
      expect(String(url)).toMatch(/\/functions\/v1\/ai-proxy$/);
      const headers = init.headers as Record<string, string>;
      expect(headers.Authorization).toBe('Bearer jwt-valid');
      expect(Object.keys(headers).some(k => k.toLowerCase().startsWith('x-stainless'))).toBe(false);
    } finally {
      vi.stubGlobal('Image', origImage);
    }
  });

  it('analyzeVehicleSurvey extracts nested OpenRouter 402 error message (never [object Object])', async () => {
    const fetchMock = globalThis.fetch as ReturnType<typeof vi.fn>;
    fetchMock.mockReturnValueOnce(makeJsonRes(402, {
      error: {
        message: 'Insufficient credits. Purchase more at https://openrouter.ai/settings/credits',
        code: 402,
      },
    }));

    const origImage = globalThis.Image;
    class FakeImage {
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      set src(_v: string) { queueMicrotask(() => this.onerror?.()); }
    }
    vi.stubGlobal('Image', FakeImage);

    try {
      const res = await analyzeVehicleSurvey([{ id: 'front', data: 'data:image/jpeg;base64,/9j/4AAQ' }]);
      expect(res.success).toBe(false);
      expect(res.error).not.toContain('[object Object]');
      expect(res.error).toMatch(/kredit|credit|402/i);
    } finally {
      vi.stubGlobal('Image', origImage);
    }
  });

  it('geminiService refreshes expiring session (<60s) before calling ai-proxy', async () => {
    getSession.mockResolvedValueOnce({
      data: { session: { access_token: 'jwt-stale', expires_at: Math.floor(Date.now() / 1000) + 10 } },
    });
    refreshSession.mockResolvedValueOnce({
      data: { session: { access_token: 'jwt-fresh', expires_at: Math.floor(Date.now() / 1000) + 3600 } },
    });
    const fetchMock = globalThis.fetch as ReturnType<typeof vi.fn>;
    fetchMock.mockReturnValueOnce(makeJsonRes(200, {
      choices: [{ message: { content: '{"valid":true,"issue":null}' } }],
    }));

    const origImage = globalThis.Image;
    class FakeImage {
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      set src(_v: string) { queueMicrotask(() => this.onerror?.()); }
    }
    vi.stubGlobal('Image', FakeImage);

    try {
      const res = await validateVehiclePhoto('data:image/jpeg;base64,/9j/4AAQ', 'Depan');
      expect(res.valid).toBe(true);
      expect(refreshSession).toHaveBeenCalledTimes(1);
      const [, init] = fetchMock.mock.calls[0];
      expect((init.headers as Record<string, string>).Authorization).toBe('Bearer jwt-fresh');
    } finally {
      vi.stubGlobal('Image', origImage);
    }
  });

  it('askPathy extracts nested OpenRouter error objects cleanly without [object Object]', async () => {
    const fetchMock = globalThis.fetch as ReturnType<typeof vi.fn>;
    // In Vitest DEV=true, /api/ai-gateway runs first; fail it so fallback to ai-proxy executes
    fetchMock.mockRejectedValueOnce(new Error('dev server not running'));
    fetchMock.mockReturnValueOnce(makeJsonRes(402, {
      error: { message: 'Insufficient credits. This account never purchased credits.', code: 402 },
    }));

    await expect(askPathy('halo')).rejects.toThrow(/Insufficient credits|kredit/i);
  });

  it('pathyChat routes image attachments straight to pathy-agent and surfaces CREDITS_EXHAUSTED on HTTP 402', async () => {
    const fetchMock = globalThis.fetch as ReturnType<typeof vi.fn>;
    fetchMock.mockReturnValueOnce(makeJsonRes(200, {
      data: { reply: 'Foto diterima', cards: [], toolsUsed: [] },
    }));

    await pathyChat('Cek foto ini', [], [], [{ label: 'Depan', dataUrl: 'data:image/jpeg;base64,/9j/4AAQ' }]);
    const [firstUrl] = fetchMock.mock.calls[0];
    expect(String(firstUrl)).toContain('/functions/v1/pathy-agent');
    expect(String(firstUrl)).not.toContain('pathy-agent-proxy');

    fetchMock.mockReset();
    fetchMock.mockReturnValueOnce(makeJsonRes(402, {
      error: 'Layanan AI kehabisan kredit OpenRouter (HTTP 402).',
    }));
    await expect(pathyChat('halo')).rejects.toMatchObject({
      name: 'PathyError',
      code: 'CREDITS_EXHAUSTED',
    });
  });
});

describe('Edge Function CORS defense-in-depth, 402 status propagation, and Agent/B2B photo survey wiring', () => {
  it('_shared/cors.ts allows x-stainless headers for backward compatibility with cached clients', () => {
    const cors = read('supabase/functions/_shared/cors.ts');
    expect(cors).toContain('x-stainless-retry-count');
    expect(cors).toContain('x-stainless-lang');
  });

  it('pathy-agent and stnk-ocr preserve HTTP 402 when OpenRouter reports insufficient credits', () => {
    expect(read('supabase/functions/pathy-agent/index.ts')).toMatch(/res\.status\s*===\s*402/);
    expect(read('supabase/functions/stnk-ocr/index.ts')).toMatch(/orRes\.status\s*===\s*402/);
  });

  it('Agent VehicleUnderwritingWizard uses pathyAnalyzeVehiclePhotos and surfaces error + retry', () => {
    const src = read('components/agent/VehicleUnderwritingWizard.tsx');
    expect(src).toContain('pathyAnalyzeVehiclePhotos');
    expect(src).toContain('aiResult.error');
    // v2.25.0: tombol coba lagi kini berbunyi "Nilai ulang" (skor foto).
    expect(src).toMatch(/Coba Analisa Ulang|Analisa Ulang|Nilai ulang/i);
  });

  it('B2BUnitOrder wires Pathy AI photo survey analysis for used-vehicle survey photos', () => {
    const src = read('components/b2b/B2BUnitOrder.tsx');
    expect(src).toContain('pathyAnalyzeVehiclePhotos');
    expect(src).toContain('validateVehiclePhoto');
    expect(src).toMatch(/Analisa.*AI|Survei AI|Analisa Ulang/i);
  });
});
