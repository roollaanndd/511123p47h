// promptfoo provider for the survey-photo check (supabase/functions/
// verify-survey-photos). Reads one synthetic photo with the production prompt
// (pathy-photo-v1), the production model call (temperature 0, seed 42, JSON),
// normalises it with the production parser, and scores it with the production
// scoring table (skor-foto-v1). Output: { status, score, codes, read } as JSON.
//
// Test vars:
//   image     path under evals/fixtures/ (synthetic images only)
//   slot      survey slot, default "front"
//   expected  { plate, chassis, color, make } the order says, default the
//             synthetic Avanza (B 1234 XYZ, PUTIH, TOYOTA)
import { groqConfig } from '../lib/groq.ts';
import { fixtureDataUrl } from '../lib/image.ts';
import { VISION_MAX_TOKENS, callVision } from '../../supabase/functions/verify-survey-photos/vision.ts';
import { buildPhotoPrompt, normalizePhotoRead } from '../../supabase/functions/verify-survey-photos/pathyPhotoPrompt.ts';
import { EMPTY_META, normalizeSlot } from '../../supabase/functions/verify-survey-photos/logic.ts';
import { computeScore } from '../../supabase/functions/verify-survey-photos/scoring.ts';

const DEFAULT_EXPECTED = { plate: 'B 1234 XYZ', chassis: null, color: 'PUTIH', make: 'TOYOTA' };

export default class SurveyPhotoProvider {
  id() { return 'verify-survey-photos'; }

  async callApi(_prompt: string, context?: { vars?: Record<string, unknown> }) {
    const vars = context?.vars ?? {};
    const image = String(vars.image ?? '');
    if (!image) return { error: 'vars.image is required' };
    const slot = normalizeSlot(vars.slot ?? 'front');
    if (!slot) return { error: `Unknown slot: ${String(vars.slot)}` };

    const raw = await callVision(groqConfig(), buildPhotoPrompt(slot), [fixtureDataUrl(image)], VISION_MAX_TOKENS.photo);
    // callVision swallows HTTP and parse errors (production then marks the
    // photo "belum dapat dinilai"). In an eval that would hide a broken key or
    // model behind a passing "not LOLOS" check, so treat it as an error here.
    if (!raw) return { error: 'Vision call failed or returned no JSON object (see stderr)' };
    const read = normalizePhotoRead(raw);
    const result = computeScore({
      photos: [{ slot, read, meta: EMPTY_META, duplicate: { kind: 'NONE' } }],
      requiredSlots: [slot],
      expected: { ...DEFAULT_EXPECTED, ...((vars.expected as object) ?? {}) },
      setRead: null,
      referenceTime: new Date().toISOString(),
    });
    return {
      output: JSON.stringify({
        status: result.status,
        score: result.score,
        codes: result.deductions.map(d => d.code),
        read,
      }),
      metadata: { raw },
    };
  }
}
