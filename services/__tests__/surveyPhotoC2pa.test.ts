import { describe, expect, it } from 'vitest';
import {
  EMPTY_C2PA, c2paAiMarkers, c2paForInsurer, c2paNoteText, hasC2paMarker, sanitizeC2paSummary,
  summarizeC2paStore, unreadC2pa,
} from '../../supabase/functions/_shared/surveyPhotoC2pa';
import { forensicNotes, sharePhotoDetail } from '../../supabase/functions/_shared/surveyPhotoForensics';
import { sanitizePhotoMeta } from '../../supabase/functions/verify-survey-photos/logic';
import { computeScore, type ScoringPhoto } from '../../supabase/functions/verify-survey-photos/scoring';
import { withC2pa, EMPTY_CLIENT_META } from '../surveyPhotoMeta';
import { RULES, SCORING_VERSION } from '../../supabase/functions/_shared/surveyPhotoRules';

const IPTC = 'http://cv.iptc.org/newscodes/digitalsourcetype/';
const ascii = (t: string) => new TextEncoder().encode(t);

function store(manifests: Record<string, unknown>, extra: Record<string, unknown> = {}) {
  return { active_manifest: Object.keys(manifests).slice(-1)[0], manifests, validation_state: 'Valid', ...extra };
}
function manifest(actions: unknown[], extra: Record<string, unknown> = {}) {
  return { assertions: [{ label: 'c2pa.actions.v2', data: { actions } }], ...extra };
}

describe('hasC2paMarker', () => {
  it('needs both the JUMBF box type and the c2pa label', () => {
    expect(hasC2paMarker(ascii('xxxxxxxxjumbxxxxjumdc2paxxxxxxxx'))).toBe(true);
    expect(hasC2paMarker(ascii('xxxxxxxxxxxxxxxxxxxxc2paxxxxxxxx'))).toBe(false);
    expect(hasC2paMarker(ascii('xxxxxxxxjumbxxxxxxxxxxxxxxxxxxxx'))).toBe(false);
    expect(hasC2paMarker(null)).toBe(false);
    expect(hasC2paMarker(new Uint8Array(4))).toBe(false);
  });
});

describe('summarizeC2paStore', () => {
  it('returns NONE for empty or invalid input', () => {
    expect(summarizeC2paStore(null)).toEqual(EMPTY_C2PA);
    expect(summarizeC2paStore({ manifests: {} })).toEqual(EMPTY_C2PA);
  });

  it('flags an AI-generated image and keeps signer and generator', () => {
    const s = summarizeC2paStore(store({
      'urn:1': manifest(
        [{ action: 'c2pa.created', digitalSourceType: `${IPTC}trainedAlgorithmicMedia`, softwareAgent: { name: 'DALL-E' } }],
        { claim_generator_info: [{ name: 'ChatGPT' }], signature_info: { issuer: 'OpenAI' } },
      ),
    }));
    expect(s).toMatchObject({ status: 'FOUND', ai: 'GENERATED', validation: 'Valid', signer: 'OpenAI' });
    expect(s.tools).toEqual(['DALL-E', 'ChatGPT']);
  });

  it('finds AI origin in an ingredient manifest after a later edit', () => {
    const s = summarizeC2paStore(store({
      'urn:a-ai': manifest([{ action: 'c2pa.created', digitalSourceType: `${IPTC}trainedAlgorithmicMedia` }]),
      'urn:b-edit': manifest([{ action: 'c2pa.opened' }, { action: 'c2pa.edited', softwareAgent: 'Adobe Photoshop' }],
        { signature_info: { issuer: 'Adobe Inc.' } }),
    }, { active_manifest: 'urn:b-edit' }));
    expect(s.ai).toBe('GENERATED');
    expect(s.editActions).toEqual(['edited']);
    expect(s.signer).toBe('Adobe Inc.');
    expect(s.tools[0]).toBe('Adobe Photoshop');
  });

  it('marks AI composites, camera captures, screenshots and invalid signatures', () => {
    expect(summarizeC2paStore(store({ 'urn:1': manifest([{ action: 'c2pa.edited', digitalSourceType: `${IPTC}compositeWithTrainedAlgorithmicMedia` }]) })).ai)
      .toBe('COMPOSITE');
    const cam = summarizeC2paStore(store({ 'urn:1': manifest([{ action: 'c2pa.created', digitalSourceType: `${IPTC}digitalCapture` }]) }));
    expect(cam).toMatchObject({ ai: null, source: 'CAPTURE', editActions: [] });
    expect(summarizeC2paStore(store({ 'urn:1': manifest([{ action: 'c2pa.created', digitalSourceType: `${IPTC}screenCapture` }]) })).source)
      .toBe('SCREEN');
    const bad = summarizeC2paStore(store({ 'urn:1': manifest([{ action: 'c2pa.resized' }]) }, { validation_state: 'Invalid' }));
    expect(bad).toMatchObject({ validation: 'Invalid', editActions: [] });
  });

  it('reads softwareAgentIndex and ignores unrelated assertions', () => {
    const s = summarizeC2paStore(store({
      'urn:1': {
        assertions: [
          { label: 'stds.exif', data: { Make: 'X' } },
          { label: 'c2pa.actions.v2__1', data: { softwareAgents: [{ name: 'Lightroom' }], actions: [{ action: 'c2pa.color_adjustments', softwareAgentIndex: 0 }] } },
        ],
      },
    }));
    expect(s.editActions).toEqual(['color_adjustments']);
    expect(s.tools).toEqual(['Lightroom']);
  });
});

describe('markers into the existing AI_METADATA rule', () => {
  it('adds a marker only for AI sources', () => {
    expect(c2paAiMarkers({ ...EMPTY_C2PA, status: 'FOUND', ai: 'GENERATED', signer: 'OpenAI' })).toEqual(['C2PA: gambar dibuat AI (OpenAI)']);
    expect(c2paAiMarkers({ ...EMPTY_C2PA, status: 'FOUND', ai: 'COMPOSITE' })).toEqual(['C2PA: gambar diubah dengan AI']);
    expect(c2paAiMarkers({ ...EMPTY_C2PA, status: 'FOUND', validation: 'Invalid', editActions: ['edited'] })).toEqual([]);
    expect(c2paAiMarkers(unreadC2pa('TIMEOUT'))).toEqual([]);
  });

  it('withC2pa merges markers without duplicates', () => {
    const c2pa = { ...EMPTY_C2PA, status: 'FOUND' as const, ai: 'GENERATED' as const };
    const meta = withC2pa({ ...EMPTY_CLIENT_META, ai_markers: ['Midjourney'] }, c2pa);
    expect(meta.ai_markers).toEqual(['Midjourney', 'C2PA: gambar dibuat AI']);
    expect(withC2pa(meta, c2pa).ai_markers).toEqual(meta.ai_markers);
    expect(withC2pa(meta, null)).toBe(meta);
  });

  it('an AI C2PA manifest rejects through AI_METADATA; the rule table is unchanged', () => {
    expect(SCORING_VERSION).toBe('skor-foto-v1');
    expect(RULES.AI_METADATA.points).toBe('TOLAK');
    const raw = withC2pa({ ...EMPTY_CLIENT_META, taken_at: '2026-12-20T03:00:00Z' }, { ...EMPTY_C2PA, status: 'FOUND', ai: 'GENERATED', signer: 'OpenAI' });
    const meta = sanitizePhotoMeta({ photo: raw });
    const photo: ScoringPhoto = { slot: 'front', read: null, meta, duplicate: { kind: 'NONE' } };
    const res = computeScore({
      photos: [photo], requiredSlots: ['front'], setRead: null, referenceTime: '2026-12-21T03:00:00Z',
      expected: { plate: null, chassis: null, color: null, make: null },
    });
    expect(res.status).toBe('DITOLAK');
    expect(res.deductions.find((d) => d.code === 'AI_METADATA')?.detail).toContain('C2PA: gambar dibuat AI (OpenAI)');
  });

  it('a valid camera manifest never changes the score', () => {
    const base = sanitizePhotoMeta({ photo: { ...EMPTY_CLIENT_META, taken_at: '2026-12-20T03:00:00Z' } });
    const cam = sanitizePhotoMeta({ photo: withC2pa({ ...EMPTY_CLIENT_META, taken_at: '2026-12-20T03:00:00Z' },
      { ...EMPTY_C2PA, status: 'FOUND', validation: 'Trusted', source: 'CAPTURE', signer: 'Google LLC' }) });
    const run = (meta: typeof base) => computeScore({
      photos: [{ slot: 'front', read: null, meta, duplicate: { kind: 'NONE' } }], requiredSlots: ['front'], setRead: null,
      referenceTime: '2026-12-21T03:00:00Z', expected: { plate: null, chassis: null, color: null, make: null },
    });
    expect(run(cam).score).toBe(run(base).score);
    expect(run(cam).deductions).toEqual(run(base).deductions);
  });
});

describe('sanitize, notes and insurer redaction', () => {
  it('drops unknown shapes and clamps fields', () => {
    expect(sanitizeC2paSummary(null)).toBeNull();
    expect(sanitizeC2paSummary({ status: 'HACK' })).toBeNull();
    const s = sanitizeC2paSummary({ status: 'FOUND', ai: 'X', validation: 'Invalid', tools: ['a', 'a', 'b', 'c', 'd'], editActions: ['edited<script>'], signer: 'x'.repeat(200) })!;
    expect(s).toMatchObject({ ai: null, validation: 'Invalid', tools: ['a', 'b', 'c'], editActions: ['editedscript'] });
    expect(s.signer).toHaveLength(80);
    expect(JSON.stringify(s).length).toBeLessThan(800);
  });

  it('sanitizePhotoMeta keeps c2pa and older meta stays null', () => {
    expect(sanitizePhotoMeta({ photo: { c2pa: { status: 'FOUND', ai: 'COMPOSITE' } } }).c2pa?.ai).toBe('COMPOSITE');
    expect(sanitizePhotoMeta({ photo: { file_name: 'a.jpg' } }).c2pa).toBeNull();
  });

  it('writes a note; only AI counts as warn (cuts points)', () => {
    const notes = forensicNotes({ read: {}, meta: { c2pa: { status: 'FOUND', validation: 'Invalid', editActions: ['removed'], signer: 'Samsung' } } });
    const n = notes.find((x) => x.code === 'NOTE_C2PA')!;
    expect(n.tone).toBe('info');
    expect(n.text).toContain('tanda tangan TIDAK sah');
    expect(n.text).toContain('bagian dihapus');
    expect(c2paNoteText({ ...EMPTY_C2PA, status: 'FOUND', ai: 'GENERATED' })!.tone).toBe('warn');
    expect(c2paNoteText(EMPTY_C2PA)).toBeNull();
    expect(c2paNoteText(unreadC2pa('LOAD_FAILED'))!.text).toContain('gagal dibaca');
    expect(forensicNotes({ read: {}, meta: {} }).some((x) => x.code === 'NOTE_C2PA')).toBe(false);
  });

  it('insurer does not see signer or tools of a plain camera photo', () => {
    const cam = { status: 'FOUND', source: 'CAPTURE', signer: 'Samsung Electronics', tools: ['Samsung Camera'] };
    expect(sharePhotoDetail({ meta: { c2pa: cam } }, 'INSURER').meta.c2pa).toMatchObject({ signer: null, tools: [] });
    expect(sharePhotoDetail({ meta: { c2pa: cam } }, 'OWNER').meta.c2pa).toMatchObject({ signer: 'Samsung Electronics' });
    const ai = { status: 'FOUND', ai: 'GENERATED', signer: 'OpenAI', tools: ['DALL-E'] };
    expect(c2paForInsurer(sanitizeC2paSummary(ai))).toMatchObject({ signer: 'OpenAI', tools: ['DALL-E'] });
  });
});
