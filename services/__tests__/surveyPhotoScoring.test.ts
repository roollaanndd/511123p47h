// Penilaian foto survei (v2.26.0): tabel poin tetap, tolak di bawah 80,
// hasil sama untuk input yang sama. Lihat docs/SURVEY_PHOTO_SCORING.md.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  RULES, PASS_THRESHOLD, SCORING_VERSION, computeScore,
  type ScoringInput, type ScoringPhoto,
} from '../../supabase/functions/verify-survey-photos/scoring';
import {
  EMPTY_META, SURVEY_SLOTS, comparePlate, compareChassis, colorGroupOf, compareMake,
  dateFromFileName, dateFromStampText, isScreenshotFileName, isEditorSoftware,
  maxSpreadKm, normalizeSlot, sanitizePhotoMeta, slotFromDoc,
  type PhotoMeta, type SurveySlot,
} from '../../supabase/functions/verify-survey-photos/logic';
import {
  PROMPT_VERSION, buildPhotoPrompt, buildSetPrompt, normalizeLevel, normalizePhotoRead, normalizeSetRead,
  type PhotoRead, type SetRead,
} from '../../supabase/functions/verify-survey-photos/pathyPhotoPrompt';

const REF = '2026-12-12T03:00:00.000Z'; // 12 Des 2026 10.00 WIB
const TODAY_META: PhotoMeta = { ...EMPTY_META, aiMarkers: [], takenAt: '2026-12-11T02:00:00.000Z', fileName: 'IMG_20261211_090000.jpg', originalMime: 'image/jpeg' };

const SIDE_LABEL: Record<SurveySlot, string> = {
  front: 'depan serong', back: 'belakang serong', right: 'sisi kanan', left: 'sisi kiri', interior: 'dashboard', chassis: 'nomor rangka',
};

function cleanRead(slot: SurveySlot, over: Partial<PhotoRead> = {}): PhotoRead {
  const exterior = slot !== 'interior' && slot !== 'chassis';
  return {
    isVehiclePhoto: true, angleMatches: true, detectedAngle: SIDE_LABEL[slot],
    unusable: 'TIDAK', unusableReason: '',
    plateText: slot === 'front' || slot === 'back' ? 'B 1234 ABC' : null,
    chassisText: slot === 'chassis' ? 'MHKA1BA1JJK123456' : null,
    bodyColor: exterior ? 'PUTIH' : null,
    make: exterior ? 'Toyota' : null,
    damages: [],
    edited: 'TIDAK', editedEvidence: '',
    aiGenerated: 'TIDAK', aiGeneratedEvidence: '',
    screenPhoto: 'TIDAK', screenPhotoEvidence: '',
    downloaded: 'TIDAK', downloadedEvidence: '',
    stampDate: null,
    ...over,
  };
}

function photo(slot: SurveySlot, read: Partial<PhotoRead> | null = {}, meta: Partial<PhotoMeta> = {}, extra: Partial<ScoringPhoto> = {}): ScoringPhoto {
  return {
    slot,
    read: read === null ? null : cleanRead(slot, read),
    meta: { ...TODAY_META, ...meta, aiMarkers: meta.aiMarkers ?? [] },
    duplicate: { kind: 'NONE' },
    ...extra,
  };
}

const CLEAN_SET: SetRead = { differentVehicle: 'TIDAK', differentVehicleEvidence: '', differentLocation: 'TIDAK', differentLocationEvidence: '' };

function input(over: Partial<ScoringInput> = {}, photos?: ScoringPhoto[]): ScoringInput {
  return {
    photos: photos ?? SURVEY_SLOTS.map((s) => photo(s)),
    requiredSlots: SURVEY_SLOTS,
    expected: { plate: 'B 1234 ABC', chassis: null, color: 'Putih', make: 'Toyota' },
    setRead: CLEAN_SET,
    referenceTime: REF,
    ...over,
  };
}

const codes = (r: ReturnType<typeof computeScore>) => r.deductions.map((d) => d.code);

describe('skor foto: dasar', () => {
  it('lima foto bersih = 100, lolos', () => {
    const r = computeScore(input());
    expect(r.score).toBe(100);
    expect(r.status).toBe('LOLOS');
    expect(r.deductions).toEqual([]);
    expect(r.version).toBe(SCORING_VERSION);
    expect(r.threshold).toBe(80);
  });

  it('batas lulus 80: tepat 80 lolos, 79 ditolak', () => {
    expect(PASS_THRESHOLD).toBe(80);
    // −20 (foto salah sudut) = 80
    const at80 = computeScore(input({}, SURVEY_SLOTS.map((s) => (s === 'right' ? photo(s, { angleMatches: false }) : photo(s)))));
    expect(at80.score).toBe(80);
    expect(at80.status).toBe('LOLOS');
    // −20 −3 = 77
    const below = computeScore(input({}, SURVEY_SLOTS.map((s) => (s === 'right' ? photo(s, { angleMatches: false, unusable: 'MUNGKIN', unusableReason: 'agak buram' }) : photo(s)))));
    expect(below.score).toBe(77);
    expect(below.status).toBe('DITOLAK');
  });

  it('input sama selalu memberi hasil sama (deterministik), urutan foto tidak berpengaruh', () => {
    const photos = SURVEY_SLOTS.map((s) => photo(s, { damages: s === 'front' ? [{ part: 'Bumper depan', severity: 'RINGAN', description: 'baret' }] : [] }));
    const a = computeScore(input({}, photos));
    const b = computeScore(input({}, [...photos].reverse()));
    const c = computeScore(JSON.parse(JSON.stringify(input({}, photos))));
    expect(b).toEqual(a);
    expect(c).toEqual(a);
    for (let i = 0; i < 20; i++) expect(computeScore(input({}, photos))).toEqual(a);
  });

  it('setiap potongan punya label dan rincian', () => {
    const r = computeScore(input({}, [photo('front', { edited: 'MUNGKIN', editedEvidence: 'tepi plat tidak wajar' })]));
    for (const d of r.deductions) {
      expect(d.label.length).toBeGreaterThan(5);
      expect(typeof d.detail).toBe('string');
    }
  });
});

describe('skor foto: temuan tolak langsung', () => {
  it('plat beda dengan STNK = skor 0, ditolak', () => {
    const r = computeScore(input({}, SURVEY_SLOTS.map((s) => (s === 'front' ? photo(s, { plateText: 'B 9999 XYZ' }) : photo(s)))));
    expect(codes(r)).toContain('PLATE_MISMATCH');
    expect(r.score).toBe(0);
    expect(r.status).toBe('DITOLAK');
  });

  it('nomor rangka beda = tolak', () => {
    const photos = [...SURVEY_SLOTS.map((s) => photo(s)), photo('chassis', { chassisText: 'MHKZZZZZZZZ999999' })];
    const r = computeScore(input({ expected: { plate: 'B1234ABC', chassis: 'MHKA1BA1JJK123456', color: 'putih', make: 'Toyota' } }, photos));
    expect(codes(r)).toContain('CHASSIS_MISMATCH');
    expect(r.status).toBe('DITOLAK');
  });

  it('metadata AI, duplikat kendaraan lain, duplikat klaim, kendaraan jelas berbeda = tolak', () => {
    const ai = computeScore(input({}, SURVEY_SLOTS.map((s) => (s === 'left' ? photo(s, {}, { aiMarkers: ['Midjourney'] }) : photo(s)))));
    expect(codes(ai)).toContain('AI_METADATA');
    const dupOther = computeScore(input({}, SURVEY_SLOTS.map((s) => (s === 'left' ? photo(s, {}, {}, { duplicate: { kind: 'OTHER_VEHICLE', similarity: 98 } }) : photo(s)))));
    expect(codes(dupOther)).toContain('DUP_OTHER_VEHICLE');
    const dupClaim = computeScore(input({}, SURVEY_SLOTS.map((s) => (s === 'left' ? photo(s, {}, {}, { duplicate: { kind: 'CLAIM', similarity: 97 } }) : photo(s)))));
    expect(codes(dupClaim)).toContain('DUP_CLAIM');
    const diff = computeScore(input({ setRead: { ...CLEAN_SET, differentVehicle: 'JELAS', differentVehicleEvidence: 'velg berbeda' } }));
    expect(codes(diff)).toContain('DIFFERENT_VEHICLE_CLEAR');
    for (const r of [ai, dupOther, dupClaim, diff]) {
      expect(r.score).toBe(0);
      expect(r.status).toBe('DITOLAK');
      expect(r.deductions.find((d) => d.hard)?.points).toBeNull();
    }
  });
});

describe('skor foto: tanggal dan nama berkas (aturan 5 hari)', () => {
  it('foto 5 hari sebelum input masih boleh, 6 hari ditolak', () => {
    const five = computeScore(input({}, SURVEY_SLOTS.map((s) => photo(s, {}, { takenAt: '2026-12-07T02:00:00.000Z', fileName: 'a.jpg' }))));
    expect(codes(five)).not.toContain('PHOTO_TOO_OLD');
    const six = computeScore(input({}, SURVEY_SLOTS.map((s) => (s === 'back' ? photo(s, {}, { takenAt: '2026-12-06T02:00:00.000Z', fileName: 'a.jpg' }) : photo(s)))));
    expect(codes(six)).toContain('PHOTO_TOO_OLD');
    expect(six.score).toBe(75);
    expect(six.status).toBe('DITOLAK');
  });

  it('tanggal lama dari nama berkas WhatsApp terdeteksi walau EXIF dihapus', () => {
    const r = computeScore(input({}, SURVEY_SLOTS.map((s) => (s === 'left' ? photo(s, {}, { takenAt: null, fileName: 'IMG-20261201-WA0007.jpg' }) : photo(s)))));
    const d = r.deductions.find((x) => x.code === 'PHOTO_TOO_OLD');
    expect(d?.detail).toMatch(/nama berkas 01\/12\/2026/);
    expect(r.status).toBe('DITOLAK');
  });

  it('cap tanggal tercetak di foto juga dihitung', () => {
    const r = computeScore(input({}, SURVEY_SLOTS.map((s) => (s === 'right' ? photo(s, { stampDate: '2026-11-30' }, { takenAt: null, fileName: 'x.jpg' }) : photo(s)))));
    expect(codes(r)).toContain('PHOTO_TOO_OLD');
  });

  it('tanggal di masa depan dipotong', () => {
    const r = computeScore(input({}, SURVEY_SLOTS.map((s) => (s === 'right' ? photo(s, {}, { takenAt: '2026-12-20T02:00:00.000Z' }) : photo(s)))));
    expect(codes(r)).toContain('PHOTO_FUTURE_DATE');
  });

  it('tanpa tanggal sama sekali: −5 per foto, maksimal 20', () => {
    const r = computeScore(input({}, SURVEY_SLOTS.map((s) => photo(s, {}, { takenAt: null, fileName: 'foto.jpg' }))));
    const no = r.deductions.filter((d) => d.code === 'NO_TIMESTAMP');
    expect(no.length).toBe(5);
    expect(no.reduce((t, d) => t + (d.points ?? 0), 0)).toBe(-20);
    expect(r.score).toBe(80);
  });

  it('nama tangkapan layar dan format bukan kamera dipotong', () => {
    const r = computeScore(input({}, SURVEY_SLOTS.map((s) => (s === 'front' ? photo(s, {}, { fileName: 'Screenshot_2026-12-11-09-00-00.png', originalMime: 'image/png' }) : photo(s)))));
    expect(codes(r)).toEqual(expect.arrayContaining(['SCREENSHOT_NAME', 'NON_CAMERA_FORMAT']));
    expect(r.status).toBe('DITOLAK');
  });
});

describe('skor foto: edit, AI, layar, unduhan', () => {
  it('aplikasi edit di data berkas = −30, ditolak', () => {
    const r = computeScore(input({}, SURVEY_SLOTS.map((s) => (s === 'left' ? photo(s, {}, { software: 'Snapseed 2.0' }) : photo(s)))));
    expect(codes(r)).toContain('EDIT_SOFTWARE');
    expect(r.score).toBe(70);
  });

  it('tingkat dari model menentukan poin tetap', () => {
    const cases: Array<[Partial<PhotoRead>, string, number]> = [
      [{ edited: 'JELAS', editedEvidence: 'klon di pintu' }, 'EDITED_CLEAR', -40],
      [{ edited: 'MUNGKIN', editedEvidence: 'blur setempat' }, 'EDITED_POSSIBLE', -15],
      [{ aiGenerated: 'JELAS', aiGeneratedEvidence: 'huruf plat acak' }, 'AI_IMAGE_CLEAR', -60],
      [{ aiGenerated: 'MUNGKIN', aiGeneratedEvidence: 'velg tidak simetris' }, 'AI_IMAGE_POSSIBLE', -25],
      [{ screenPhoto: 'JELAS', screenPhotoEvidence: 'moire' }, 'SCREEN_CLEAR', -60],
      [{ screenPhoto: 'MUNGKIN', screenPhotoEvidence: 'pantulan layar' }, 'SCREEN_POSSIBLE', -25],
      [{ downloaded: 'JELAS', downloadedEvidence: 'watermark situs' }, 'DOWNLOADED_CLEAR', -60],
      [{ downloaded: 'MUNGKIN', downloadedEvidence: 'latar studio' }, 'DOWNLOADED_POSSIBLE', -25],
      [{ unusable: 'JELAS', unusableReason: 'gelap' }, 'UNUSABLE_CLEAR', -10],
      [{ isVehiclePhoto: false }, 'WRONG_PHOTO', -20],
    ];
    for (const [read, code, pts] of cases) {
      const r = computeScore(input({}, SURVEY_SLOTS.map((s) => (s === 'right' ? photo(s, read) : photo(s)))));
      const d = r.deductions.find((x) => x.code === code);
      expect(d?.points, code).toBe(pts);
      expect(r.score, code).toBe(100 + pts);
    }
  });
});

describe('skor foto: identitas, lokasi, kerusakan, duplikat', () => {
  it('plat beda satu karakter = −10; plat tidak terbaca = −15', () => {
    const near = computeScore(input({}, SURVEY_SLOTS.map((s) => (s === 'front' || s === 'back' ? photo(s, { plateText: 'B 1234 A8C' }) : photo(s)))));
    expect(codes(near)).toContain('PLATE_NEAR');
    expect(near.score).toBe(90);
    const none = computeScore(input({}, SURVEY_SLOTS.map((s) => photo(s, { plateText: null }))));
    expect(codes(none)).toContain('PLATE_UNREADABLE');
    expect(none.score).toBe(85);
  });

  it('warna dan merek beda di mayoritas foto luar = −40 masing-masing', () => {
    const r = computeScore(input({}, SURVEY_SLOTS.map((s) => photo(s, s === 'interior' ? {} : { bodyColor: 'HITAM', make: 'Honda' }))));
    expect(codes(r)).toEqual(expect.arrayContaining(['COLOR_MISMATCH', 'MAKE_MISMATCH']));
    expect(r.score).toBe(20);
    // satu foto saja berbeda warna tidak dipotong
    const one = computeScore(input({}, SURVEY_SLOTS.map((s) => (s === 'left' ? photo(s, { bodyColor: 'HITAM' }) : photo(s)))));
    expect(codes(one)).not.toContain('COLOR_MISMATCH');
  });

  it('GPS berjauhan lebih dari 1 km = −30; latar berbeda dari model', () => {
    const gps = computeScore(input({}, SURVEY_SLOTS.map((s, i) => photo(s, {}, { gps: { lat: -6.2, lng: 106.8 + (i === 0 ? 0.05 : 0) } }))));
    expect(codes(gps)).toContain('GPS_SPREAD');
    expect(gps.score).toBe(70);
    const loc = computeScore(input({ setRead: { ...CLEAN_SET, differentLocation: 'MUNGKIN', differentLocationEvidence: 'siang dan malam' } }));
    expect(loc.score).toBe(90);
  });

  it('kerusakan dihitung sekali per bagian dan dibatasi 45 poin', () => {
    const dmg = { part: 'Bumper depan', severity: 'SEDANG' as const, description: 'penyok' };
    const twice = computeScore(input({}, SURVEY_SLOTS.map((s) => (s === 'front' || s === 'right' ? photo(s, { damages: [dmg] }) : photo(s)))));
    expect(twice.deductions.filter((d) => d.code === 'DAMAGE_MEDIUM').length).toBe(1);
    expect(twice.score).toBe(95);
    const many = computeScore(input({}, SURVEY_SLOTS.map((s) => (s === 'front'
      ? photo(s, { damages: ['Pintu', 'Kap', 'Bumper', 'Fender'].map((part) => ({ part, severity: 'BERAT' as const, description: '' })) })
      : photo(s)))));
    expect(many.deductions.filter((d) => d.code === 'DAMAGE_HEAVY').reduce((t, d) => t + (d.points ?? 0), 0)).toBe(-45);
    expect(many.score).toBe(55);
  });

  it('foto sama di dua slot = −30; foto kendaraan sama di order lain hanya dicatat', () => {
    const dup = computeScore(input({}, SURVEY_SLOTS.map((s) => (s === 'left' ? photo(s, {}, {}, { sameAsSlot: 'right' }) : photo(s)))));
    expect(dup.score).toBe(70);
    const same = computeScore(input({}, SURVEY_SLOTS.map((s) => (s === 'left' ? photo(s, {}, {}, { duplicate: { kind: 'SAME_VEHICLE', similarity: 99 } }) : photo(s)))));
    expect(codes(same)).toContain('DUP_SAME_VEHICLE');
    expect(same.score).toBe(100);
    expect(same.status).toBe('LOLOS');
  });

  it('slot wajib yang kosong = −20 per slot', () => {
    const r = computeScore(input({}, SURVEY_SLOTS.filter((s) => s !== 'interior').map((s) => photo(s))));
    expect(r.missingSlots).toEqual(['interior']);
    expect(r.score).toBe(80);
  });
});

describe('skor foto: belum dapat dinilai', () => {
  it('foto belum terbaca AI tidak pernah dianggap lolos', () => {
    const r = computeScore(input({}, SURVEY_SLOTS.map((s) => (s === 'back' ? photo(s, null) : photo(s)))));
    expect(r.unreadSlots).toEqual(['back']);
    expect(r.status).toBe('BELUM_DAPAT_DINILAI');
  });

  it('pemeriksaan antar foto gagal = belum dapat dinilai', () => {
    expect(computeScore(input({ setRead: null })).status).toBe('BELUM_DAPAT_DINILAI');
  });

  it('temuan tolak tetap menolak walau sebagian belum terbaca', () => {
    const r = computeScore(input({}, SURVEY_SLOTS.map((s) => (s === 'back' ? photo(s, null, { aiMarkers: ['DALL-E'] }) : photo(s)))));
    expect(r.status).toBe('DITOLAK');
  });
});

describe('dokumen aturan sama dengan kode', () => {
  const doc = readFileSync(resolve(__dirname, '../../docs/SURVEY_PHOTO_SCORING.md'), 'utf8');
  it('setiap kode aturan dan poinnya tertulis di docs/SURVEY_PHOTO_SCORING.md', () => {
    for (const [code, rule] of Object.entries(RULES)) {
      const row = doc.split('\n').find((l) => l.includes(`\`${code}\``));
      expect(row, code).toBeDefined();
      const pts = rule.points === 'TOLAK' ? 'Tolak' : rule.points === 0 ? '0' : String(rule.points).replace('-', '−');
      expect(row, code).toContain(pts);
    }
    expect(doc).toContain(SCORING_VERSION);
    expect(doc).toContain(PROMPT_VERSION);
  });
});

describe('panduan Pathy dan normalisasi jawaban', () => {
  it('prompt tidak berisi data STNK dan meminta JSON', () => {
    const p = buildPhotoPrompt('front');
    expect(p).toContain(PROMPT_VERSION);
    expect(p).toMatch(/Depan Serong/);
    expect(p).toMatch(/"ai_generated"/);
    expect(p).toMatch(/Ragu selalu TIDAK/);
    expect(p).not.toMatch(/B 1234/);
    expect(buildSetPrompt(['front', 'back'])).toMatch(/different_vehicle/);
  });

  it('MUNGKIN/JELAS tanpa bukti turun ke TIDAK', () => {
    expect(normalizeLevel('JELAS', '')).toBe('TIDAK');
    expect(normalizeLevel('JELAS', 'moire')).toBe('JELAS');
    expect(normalizeLevel('mungkin', 'x')).toBe('MUNGKIN');
    expect(normalizeLevel('aneh')).toBe('TIDAK');
  });

  it('jawaban model dinormalisasi; jawaban gagal = null', () => {
    const r = normalizePhotoRead({
      is_vehicle_photo: true, angle_matches: 'true', plate_text: 'null', body_color: 'putih',
      damages: [{ part: 'Bumper', severity: 'severe' }, { severity: 'BERAT' }, 'x'],
      edited: 'JELAS', edited_evidence: '',
    });
    expect(r?.angleMatches).toBe(true);
    expect(r?.plateText).toBeNull();
    expect(r?.bodyColor).toBe('PUTIH');
    expect(r?.damages).toEqual([{ part: 'Bumper', severity: 'BERAT', description: '' }]);
    expect(r?.edited).toBe('TIDAK');
    expect(normalizePhotoRead(null)).toBeNull();
    expect(normalizeSetRead({ different_vehicle: 'JELAS', different_vehicle_evidence: 'velg beda' })?.differentVehicle).toBe('JELAS');
  });

  it('v2.65.0: jawaban tanpa is_vehicle_photo bukan hasil baca, tidak pernah LOLOS', () => {
    // Objek error atau JSON terpotong dulu diisi bawaan "foto kendaraan, tanpa tanda"
    // dan bisa lolos. Sekarang null → BELUM DAPAT DINILAI.
    expect(normalizePhotoRead({})).toBeNull();
    expect(normalizePhotoRead({ error: 'model overloaded' })).toBeNull();
    expect(normalizePhotoRead({ plate_text: 'B 1234 XYZ', edited: 'TIDAK' })).toBeNull();
    expect(normalizePhotoRead({ is_vehicle_photo: 'ya' })).toBeNull();
    expect(normalizePhotoRead({ is_vehicle_photo: 'false' })?.isVehiclePhoto).toBe(false);
    expect(normalizePhotoRead({ is_vehicle_photo: false })?.isVehiclePhoto).toBe(false);

    const unread = computeScore({
      photos: [{ slot: 'front', read: normalizePhotoRead({ error: 'x' }), meta: EMPTY_META, duplicate: { kind: 'NONE' } }],
      requiredSlots: ['front'],
      expected: { plate: 'B 1234 XYZ', chassis: null, color: 'PUTIH', make: 'TOYOTA' },
      setRead: null,
      referenceTime: '2026-12-23T03:00:00Z',
    });
    expect(unread.status).toBe('BELUM_DAPAT_DINILAI');
  });
});

describe('pembacaan murni', () => {
  it('slot dari berbagai wizard', () => {
    expect(normalizeSlot('dashboard')).toBe('interior');
    expect(normalizeSlot('samping-kanan')).toBe('right');
    expect(normalizeSlot('rangka')).toBe('chassis');
    expect(slotFromDoc({}, 'ORD-1/survey-back.jpg')).toBe('back');
    expect(slotFromDoc({ slot: 'atap' }, 'ORD-1/stnk.jpg')).toBeNull();
  });

  it('plat, rangka, warna, merek', () => {
    expect(comparePlate('B 1234 ABC', 'b-1234-abc')).toBe('COCOK');
    expect(comparePlate('B 1234 A8C', 'B1234ABC')).toBe('MIRIP');
    expect(comparePlate('D 1 X', 'B1234ABC')).toBe('BEDA');
    expect(compareChassis('MHKA1BA1JJK123456', 'MHKA1BA1JJK123456')).toBe('COCOK');
    expect(colorGroupOf('Silver Metalik')).toBe('ABU_SILVER');
    expect(colorGroupOf('Hitam Mica')).toBe('HITAM');
    expect(compareMake('TOYOTA', 'Toyota')).toBe('COCOK');
  });

  it('tanggal dari nama berkas dan cap foto', () => {
    expect(dateFromFileName('IMG-20261210-WA0001.jpg')?.slice(0, 10)).toBe('2026-12-10');
    expect(dateFromFileName('WhatsApp Image 2026-12-10 at 14.03.22.jpeg')?.slice(0, 10)).toBe('2026-12-10');
    expect(dateFromFileName('photo_2026-12-09_14-03-22.jpg')?.slice(0, 10)).toBe('2026-12-09');
    expect(dateFromFileName('mobil.jpg')).toBeNull();
    expect(dateFromStampText('10/12/2026 14:03')?.slice(0, 10)).toBe('2026-12-10');
    expect(isScreenshotFileName('Screenshot_2026.png')).toBe(true);
    expect(isScreenshotFileName('IMG_1.jpg')).toBe(false);
  });

  it('GPS dan aplikasi edit', () => {
    expect(maxSpreadKm([{ lat: -6.2, lng: 106.8 }])).toBeNull();
    expect(maxSpreadKm([{ lat: -6.2, lng: 106.8 }, { lat: -6.2, lng: 106.81 }])).toBeLessThan(1.2);
    expect(isEditorSoftware('Adobe Photoshop 25.0')).toBe(true);
    expect(isEditorSoftware('G998BXXU5CWA1')).toBe(false);
  });

  it('meta dari klien: bentuk baru, bentuk lama v2.24, dan sampah', () => {
    const m = sanitizePhotoMeta({ photo: { file_name: 'IMG_1.jpg', original_mime: 'IMAGE/JPEG', taken_at: '2026-12-10T07:00:00Z', gps: { lat: -6.2, lng: 106.8 }, ai_markers: ['Midjourney'] } });
    expect(m.fileName).toBe('IMG_1.jpg');
    expect(m.originalMime).toBe('image/jpeg');
    expect(m.gps).toEqual({ lat: -6.2, lng: 106.8 });
    expect(m.aiMarkers).toEqual(['Midjourney']);
    expect(sanitizePhotoMeta({ exif: { taken_at: '2026-12-10T07:00:00Z', software: 'Snapseed' } }).software).toBe('Snapseed');
    expect(sanitizePhotoMeta({ photo: { gps: { lat: 0, lng: 0 }, taken_at: 'bukan' } })).toMatchObject({ gps: null, takenAt: null });
    expect(sanitizePhotoMeta(null)).toEqual(EMPTY_META);
  });
});
