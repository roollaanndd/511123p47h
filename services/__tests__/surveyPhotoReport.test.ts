// Laporan analisa foto survei (permintaan pemilik 16 Des 2026):
// aturan penilaian satu sumber, temuan per foto, forensik 0 poin, redaksi
// untuk asuransi, kunci cache per SHA-256, dan isi laporan PDF.
import { describe, it, expect } from 'vitest';
import { webcrypto } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  RULES as SHARED_RULES,
  GROUP_CAPS,
  PASS_THRESHOLD,
  SCORING_VERSION,
  SCORING_FORMULA_LINES,
  SURVEY_AI_DISCLAIMER,
  SURVEY_AI_DISCLAIMER_TITLE,
  RULE_GROUP_ORDER,
  formatRulePoints,
  ruleGroupsForDisplay,
  type RuleCode,
} from '../../supabase/functions/_shared/surveyPhotoRules';
import {
  forensicNotes,
  forensicSignals,
  sharePhotoDetail,
  redactPhotoVerificationForInsurer,
  redactDocMetaForInsurer,
} from '../../supabase/functions/_shared/surveyPhotoForensics';
import { stripAgentFields } from '../../supabase/functions/_shared/insurerPrivacy';
import { RULES as SCORING_RULES, computeScore, type ScoringInput } from '../../supabase/functions/verify-survey-photos/scoring';
import {
  EMPTY_META, SURVEY_SLOTS, cacheFolder, photoReadCacheKey, setReadCacheMaterial,
} from '../../supabase/functions/verify-survey-photos/logic';
import { PROMPT_VERSION } from '../../supabase/functions/verify-survey-photos/pathyPhotoPrompt';
import { readSurveyPhotoVerification, readSurveyScore } from '../surveyPhotoVerification';
import { buildSurveyVerificationReportModel, surveyVerificationFileName } from '../surveyReportPdf';

const SHA_A = 'a'.repeat(64);
const SHA_B = '0123456789abcdef'.repeat(4);

const storedPv = () => ({
  status: 'DITOLAK',
  score: 70,
  threshold: 80,
  summary: 'Skor 70 di bawah batas 80.',
  version: SCORING_VERSION,
  prompt_version: PROMPT_VERSION,
  reference_time: '2026-12-12T03:00:00.000Z',
  checked_at: '2026-12-12T03:05:00.000Z',
  checked_by: 'u-agen-1',
  checked_by_role: 'AGENT',
  missing_slots: [],
  unread_slots: [],
  deductions: [
    { code: 'SCREENSHOT_NAME', label: SHARED_RULES.SCREENSHOT_NAME.label, slot: 'front', points: SHARED_RULES.SCREENSHOT_NAME.points, hard: false, detail: 'Depan: nama berkas "Screenshot_20261211_Budi.png".' },
    { code: 'EDITED_POSSIBLE', label: SHARED_RULES.EDITED_POSSIBLE.label, slot: 'left', points: SHARED_RULES.EDITED_POSSIBLE.points, hard: false, detail: 'tepi plat tidak wajar' },
  ],
  photos: [
    {
      slot: 'front', label: 'Depan', path: 'ORD-1/survey-front.jpg', sha256: SHA_A,
      read: { isVehiclePhoto: true, edited: 'TIDAK', aiGenerated: 'TIDAK', screenPhoto: 'TIDAK', downloaded: 'TIDAK', unusable: 'TIDAK', plateText: 'B 1234 ABC', damages: [] },
      meta: { fileName: 'Screenshot_20261211_Budi.png', originalMime: 'image/png', takenAt: null, software: null, device: 'Samsung SM-A546', gps: { lat: -6.2, lng: 106.8 }, aiMarkers: [] },
      duplicate: null, same_as_slot: null,
    },
    {
      slot: 'left', label: 'Sisi kiri', path: 'ORD-1/survey-left.jpg', sha256: SHA_B,
      read: { isVehiclePhoto: true, edited: 'MUNGKIN', editedEvidence: 'tepi plat tidak wajar', aiGenerated: 'TIDAK', screenPhoto: 'TIDAK', downloaded: 'TIDAK', unusable: 'TIDAK', damages: [] },
      meta: { fileName: 'IMG_20261211_090000.jpg', originalMime: 'image/jpeg', takenAt: '2026-12-11T02:00:00.000Z', software: 'Snapseed', device: null, gps: null, aiMarkers: [] },
      duplicate: { kind: 'OTHER_VEHICLE', similarity: 93 }, same_as_slot: null,
    },
  ],
});

describe('aturan penilaian: satu sumber', () => {
  it('scoring.ts memakai tabel aturan yang sama persis (tidak disalin)', () => {
    expect(SCORING_RULES).toBe(SHARED_RULES);
    expect(PASS_THRESHOLD).toBe(80);
    expect(GROUP_CAPS).toEqual({ KERUSAKAN: 45, NO_TIMESTAMP: 20 });
  });

  it('panel aturan memuat setiap kode tepat sekali, dalam urutan grup tetap', () => {
    const groups = ruleGroupsForDisplay();
    expect(groups.map((g) => g.group)).toEqual(RULE_GROUP_ORDER.filter((g) => groups.some((x) => x.group === g)));
    const shown = groups.flatMap((g) => g.rules.map((r) => r.code)).sort();
    expect(shown).toEqual((Object.keys(SHARED_RULES) as RuleCode[]).sort());
    for (const g of groups) {
      expect(g.how.length).toBeGreaterThan(10);
      for (const r of g.rules) expect(SHARED_RULES[r.code].group).toBe(g.group);
    }
    // Dua panggilan memberi hasil identik.
    expect(ruleGroupsForDisplay()).toEqual(groups);
  });

  it('poin aturan tampil apa adanya dari tabel', () => {
    for (const [code, rule] of Object.entries(SHARED_RULES)) {
      const txt = formatRulePoints(rule);
      if (rule.points === 'TOLAK') expect(txt, code).toBe('Tolak');
      else if (rule.points === 0) expect(txt, code).toMatch(/^0/);
      else expect(txt, code).toBe(`−${Math.abs(rule.points)}`);
    }
  });

  it('dokumen aturan menyebut modul bersama dan catatan AI', () => {
    const doc = readFileSync(resolve(__dirname, '../../docs/SURVEY_PHOTO_SCORING.md'), 'utf8');
    expect(doc).toContain('_shared/surveyPhotoRules.ts');
    expect(doc).toContain('bisa saja keliru');
    expect(SURVEY_AI_DISCLAIMER).toContain('bisa saja keliru');
    expect(SURVEY_AI_DISCLAIMER_TITLE).toMatch(/AI/);
  });
});

describe('forensik per foto (0 poin, tidak mengubah skor)', () => {
  it('catatan informasi muncul untuk data kamera, tanggal, dan GPS yang hilang', () => {
    const notes = forensicNotes({ read: {}, meta: { ...EMPTY_META, aiMarkers: [] } });
    const codes = notes.map((n) => n.code);
    expect(codes).toEqual(['NOTE_NO_CAMERA_INFO', 'NOTE_NO_EXIF_DATE', 'NOTE_NO_GPS']);
    expect(notes.every((n) => n.tone === 'info')).toBe(true);
  });

  it('penanda AI, format bukan kamera, duplikat, dan foto belum terbaca diberi tanda', () => {
    const notes = forensicNotes({
      read: null,
      meta: { aiMarkers: ['c2pa:trainedAlgorithmicMedia'], originalMime: 'image/png', device: 'X', takenAt: '2026-12-11T02:00:00Z', gps: { lat: 1, lng: 2 } },
      duplicate: { kind: 'CLAIM', similarity: 97 },
      same_as_slot: 'back',
    });
    expect(notes.map((n) => n.code)).toEqual(['NOTE_AI_MARKER', 'NOTE_NON_CAMERA_FORMAT', 'NOTE_DUPLICATE', 'NOTE_SAME_AS_SLOT', 'NOTE_AI_UNREAD']);
  });

  it('tanda visual dibaca dengan urutan tetap beserta buktinya', () => {
    const sig = forensicSignals({ aiGenerated: 'JELAS', aiGeneratedEvidence: 'tulisan plat tidak terbaca wajar', edited: 'ngawur' });
    expect(sig.map((x) => x.key)).toEqual(['aiGenerated', 'edited', 'screenPhoto', 'downloaded', 'unusable']);
    expect(sig[0]).toMatchObject({ level: 'JELAS', evidence: 'tulisan plat tidak terbaca wajar' });
    expect(sig[1].level).toBe('TIDAK');
    expect(forensicSignals(null)).toEqual([]);
  });

  it('skor tidak berubah oleh catatan forensik: input sama, hasil sama', () => {
    const input: ScoringInput = {
      photos: SURVEY_SLOTS.map((slot) => ({ slot, read: null, meta: { ...EMPTY_META, aiMarkers: [] }, duplicate: { kind: 'NONE' } })),
      requiredSlots: SURVEY_SLOTS,
      expected: { plate: 'B 1234 ABC', chassis: null, color: 'Putih', make: 'Toyota' },
      setRead: null,
      referenceTime: '2026-12-12T03:00:00.000Z',
    };
    const a = computeScore(input);
    expect(computeScore(JSON.parse(JSON.stringify(input)))).toEqual(a);
  });
});

describe('foto yang sama dikenali lewat SHA-256', () => {
  const sha256 = async (bytes: Uint8Array) => {
    const buf = await webcrypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
  };

  it('byte yang sama selalu memberi kunci cache yang sama; satu byte berbeda memberi kunci lain', async () => {
    const bytes = new TextEncoder().encode('foto-depan-contoh');
    const a = await sha256(bytes);
    const b = await sha256(new Uint8Array(bytes));
    const changed = new Uint8Array(bytes); changed[0] ^= 1;
    const c = await sha256(changed);
    expect(a).toBe(b);
    expect(c).not.toBe(a);
    expect(photoReadCacheKey('front', a)).toBe(`foto-front-${a}`);
    expect(photoReadCacheKey('front', a)).toBe(photoReadCacheKey('front', b));
    expect(photoReadCacheKey('back', a)).not.toBe(photoReadCacheKey('front', a));
    expect(cacheFolder(PROMPT_VERSION)).toBe(`_pathy-cache/${PROMPT_VERSION}`);
    expect(setReadCacheMaterial([{ slot: 'front', sha: a }, { slot: 'back', sha: c }])).toBe(`front:${a}|back:${c}`);
  });
});

describe('redaksi untuk asuransi', () => {
  it('foto untuk asuransi tanpa nama berkas, perangkat, GPS, dan path', () => {
    const raw = storedPv().photos[0];
    const owner = sharePhotoDetail(raw, 'OWNER');
    const insurer = sharePhotoDetail(raw, 'INSURER');
    expect(owner.meta.fileName).toBe('Screenshot_20261211_Budi.png');
    expect(insurer.meta).not.toHaveProperty('fileName');
    expect(insurer.meta.hasDevice).toBe(true);
    expect(insurer.meta.hasGps).toBe(true);
    const json = JSON.stringify(insurer);
    for (const leak of ['Samsung', '106.8', 'Budi', 'survey-front.jpg']) expect(json).not.toContain(leak);
    expect(insurer.sha256).toBe(SHA_A);
    expect(sharePhotoDetail({ ...raw, sha256: 'bukan-hash' }, 'INSURER').sha256).toBeNull();
  });

  it('hasil verifikasi untuk asuransi: skor & aturan utuh, data agen dibuang', () => {
    const out = redactPhotoVerificationForInsurer(storedPv()) as Record<string, any>;
    expect(out.score).toBe(70);
    expect(out.deductions.map((d: any) => d.code)).toEqual(['SCREENSHOT_NAME', 'EDITED_POSSIBLE']);
    expect(out.deductions[0].detail).toContain('nama berkas pola tangkapan layar');
    expect(out).not.toHaveProperty('checked_by');
    const json = JSON.stringify(out);
    for (const leak of ['Budi', 'Samsung', 'u-agen-1', 'IMG_20261211', 'survey-left.jpg']) expect(json).not.toContain(leak);
  });

  it('stripAgentFields ikut meredaksi vehicle_details.photo_verification', () => {
    const order = { order_number: 'ORD-1', agent_id: 'a1', vehicle_details: { make: 'Toyota', photo_verification: storedPv() } };
    const out = stripAgentFields(order) as Record<string, any>;
    expect(out).not.toHaveProperty('agent_id');
    expect(out.vehicle_details.make).toBe('Toyota');
    expect(JSON.stringify(out)).not.toContain('Samsung');
    expect(out.vehicle_details.photo_verification.photos).toHaveLength(2);
  });

  it('meta dokumen survei untuk asuransi tanpa perangkat dan nama berkas', () => {
    const out = redactDocMetaForInsurer({ slot: 'front', photo: { fileName: 'a.jpg', device: 'iPhone 15', gps: { lat: 1, lng: 2 }, takenAt: 'x' }, exif: { device: 'iPhone 15', gps: { lat: 1, lng: 2 }, takenAt: 'x' } }) as Record<string, any>;
    expect(out.slot).toBe('front');
    expect(out.photo).toEqual({ takenAt: 'x', hasDevice: true, hasGps: true });
    expect(out.exif).toEqual({ takenAt: 'x' });
  });
});

describe('laporan PDF (isi)', () => {
  const ctx = (audience: 'ADMIN' | 'INSURER') => ({
    orderNumber: 'ORD-1', audience, agentCode: 'AG-0012', productName: 'Autocillin', generatedAt: '2026-12-16T03:00:00.000Z',
    vehicle: { make: 'Toyota', model: 'Avanza', year: 2021, plate: 'B 1234 ABC', color: 'Putih' },
  });

  it('memuat status, skor, rincian kode aturan, SHA-256 lengkap, aturan, dan catatan AI', () => {
    const pv = readSurveyPhotoVerification({ photo_verification: storedPv() })!;
    const m = buildSurveyVerificationReportModel(pv, ctx('ADMIN'));
    expect(m.statusLabel).toBe('DITOLAK');
    expect(m.score).toBe(70);
    expect(m.threshold).toBe(80);
    expect(m.deductions.map((d) => d.code)).toEqual(['SCREENSHOT_NAME', 'EDITED_POSSIBLE']);
    expect(m.deductions[0].points).toBe(String(SHARED_RULES.SCREENSHOT_NAME.points));
    expect(m.photos.map((p) => p.sha256)).toEqual([SHA_A, SHA_B]);
    expect(m.photos.map((p) => p.title)).toEqual(['Depan', 'Sisi kiri']);
    expect(m.disclaimer).toBe(SURVEY_AI_DISCLAIMER);
    expect(m.formula).toHaveLength(SCORING_FORMULA_LINES.length);
    expect(m.ruleGroups.flatMap((g) => g.rules)).toHaveLength(Object.keys(SHARED_RULES).length);
    expect(m.summaryRows).toContainEqual(['Kode agen', 'AG-0012']);
    expect(m.summaryRows).toContainEqual(['Versi aturan / panduan AI', `${SCORING_VERSION} / ${PROMPT_VERSION}`]);
    // Huruf PDF standar tidak punya tanda minus Unicode.
    expect(JSON.stringify(m)).not.toContain('−');
    // Admin boleh melihat data berkas lengkap.
    expect(JSON.stringify(m.photos)).toContain('Samsung SM-A546');
    expect(m.photos[1].notes.join(' ')).toContain('Mirip 93%');
  });

  it('salinan asuransi tidak memuat nama berkas, perangkat, atau GPS', () => {
    const redacted = redactPhotoVerificationForInsurer(storedPv());
    const pv = readSurveyPhotoVerification({ photo_verification: redacted })!;
    const m = buildSurveyVerificationReportModel(pv, ctx('INSURER'));
    const json = JSON.stringify(m);
    for (const leak of ['Samsung', 'Budi', '106.8', 'IMG_20261211']) expect(json).not.toContain(leak);
    expect(m.photos[0].fileLines.join(' ')).toContain('Perangkat: tercatat');
    expect(m.audienceLabel).toMatch(/asuransi/i);
  });

  it('isi laporan sama untuk data yang sama', () => {
    const pv = readSurveyPhotoVerification({ photo_verification: storedPv() })!;
    expect(buildSurveyVerificationReportModel(pv, ctx('ADMIN'))).toEqual(buildSurveyVerificationReportModel(pv, ctx('ADMIN')));
    expect(surveyVerificationFileName('ORD/1 x')).toBe('analisa-foto-survei-ORD_1_x.pdf');
  });

  it('readSurveyScore membawa rincian foto dan bacaan antar foto dari pemeriksaan awal', () => {
    const s = readSurveyScore({ ...storedPv(), set_read: { differentVehicle: 'MUNGKIN', differentVehicleEvidence: 'velg beda' } })!;
    expect(s.photos).toHaveLength(2);
    expect(s.set_read?.differentVehicle).toBe('MUNGKIN');
    const m = buildSurveyVerificationReportModel(s, ctx('ADMIN'));
    expect(m.setLines[0]).toContain('velg beda');
  });
});
