import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  PATHY_OFFICIAL_IDENTITY_EN,
  PATHY_OFFICIAL_IDENTITY_ID,
  PATHY_PUBLIC_MODEL_ID,
  sanitizePathyIdentity,
} from '../../supabase/functions/_shared/pathyIdentity';

const ROOT = process.cwd();
const read = (rel: string) => readFileSync(join(ROOT, rel), 'utf8');

describe('Pathy brand identity & confidentiality guardrails', () => {
  it('rewrites vendor/model self-disclosure to SurePath official identity (ID)', () => {
    const leaked = 'Saya adalah asisten AI yang menggunakan model OpenAI GPT-OSS-120B melalui Groq.';
    const clean = sanitizePathyIdentity(leaked, 'Pathy pakai AI apa ya?');
    expect(clean).toBe(PATHY_OFFICIAL_IDENTITY_ID);
    expect(clean).not.toMatch(/openai|gpt|groq|qwen|llama/i);
  });

  it('rewrites vendor/model self-disclosure to SurePath official identity (EN)', () => {
    const leaked = 'I am powered by OpenAI GPT-4o and GroqCloud.';
    const clean = sanitizePathyIdentity(leaked, 'What AI model are you powered by?');
    expect(clean).toBe(PATHY_OFFICIAL_IDENTITY_EN);
    expect(clean).not.toMatch(/openai|gpt|groq/i);
  });

  it('scrubs stray third-party model names inside an otherwise valid insurance answer', () => {
    const reply = 'Estimasi premi Comprehensive mobil kamu sekitar Rp 3.500.000 per tahun (dihitung menggunakan Groq Qwen3.8-27B).';
    const clean = sanitizePathyIdentity(reply, 'Berapa premi mobil Avanza?');
    expect(clean).toContain('Rp 3.500.000');
    expect(clean).not.toMatch(/groq|qwen/i);
  });

  it('preserves normal SurePath replies untouched', () => {
    const normal = 'Halo! Aku Pathy, asisten AI yang dikembangkan oleh SurePath. Ada yang bisa aku bantu soal polis atau simulasi premi?';
    expect(sanitizePathyIdentity(normal, 'Halo Pathy')).toBe(normal);
  });

  it('enforces identity rules, diplomatic internal-data protection, and masked public model ID across all Pathy entrypoints', () => {
    for (const rel of [
      'supabase/functions/pathy-agent-proxy/index.ts',
      'supabase/functions/ai-gateway/index.ts',
    ]) {
      const src = read(rel);
      expect(src).toContain('PATHY_IDENTITY_AND_CONFIDENTIALITY_RULES');
      expect(src).toContain('sanitizePathyIdentity');
      expect(src).toContain('PATHY_PUBLIC_MODEL_ID');
    }
    // v2.66.0: pathy-agent's system prompt lives in prompt.ts (shared with the
    // promptfoo eval suite); index.ts builds every turn from it.
    const agent = read('supabase/functions/pathy-agent/index.ts');
    expect(read('supabase/functions/pathy-agent/prompt.ts')).toContain('PATHY_IDENTITY_AND_CONFIDENTIALITY_RULES');
    expect(agent).toContain('buildPathySystemPrompt(caller.role');
    expect(agent).toContain('sanitizePathyIdentity');
    expect(agent).toContain('PATHY_PUBLIC_MODEL_ID');
    expect(PATHY_PUBLIC_MODEL_ID).toBe('pathy-surepath-v3');
    expect(read('services/aiKnowledge.ts')).toContain('dikembangkan khusus oleh tim SurePath');
    expect(read('services/aiKnowledge.ts')).toContain('jumlah agen');
  });
});

describe('Photo forensics: edited & AI-generated image detection', () => {
  it('geminiService survey & photo validation prompts explicitly check edited and AI-generated images', () => {
    const src = read('services/geminiService.ts');
    expect(src).toContain('isAiGenerated');
    expect(src).toContain('isEdited');
    expect(src).toContain('AI_GENERATED');
    expect(src).toContain('EDITED_IMAGE');
    expect(src).toContain('GAMBAR BUATAN AI');
    expect(src).toContain('FOTO EDITAN DIGITAL');
  });

  it('ai-proxy batched vision and pathyVision check edited and AI-generated images', () => {
    expect(read('supabase/functions/ai-proxy/index.ts')).toContain('AI-GENERATED');
    expect(read('supabase/functions/ai-proxy/index.ts')).toContain('EDITED IMAGE');
    const vision = read('supabase/functions/_shared/pathyVision.ts');
    expect(vision).toContain('is_ai_generated');
    expect(vision).toContain('is_edited');
    expect(vision).toContain('generative_inpaint');
  });

  it('analyze-claim-photos flags isAiGenerated and isEdited as HIGH_RISK', () => {
    const src = read('supabase/functions/analyze-claim-photos/index.ts');
    expect(src).toContain('ai.isAiGenerated');
    expect(src).toContain('ai.isEdited');
    expect(src).toContain('Terindikasi gambar buatan AI');
    expect(src).toContain('Terindikasi foto telah diedit');
  });
});
