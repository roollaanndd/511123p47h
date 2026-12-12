import { describe, it, expect } from 'vitest';
import {
  buildOverall, buildPhotoVerdict, buildPrompt, checkExifDate, comparePlate, compareChassis,
  editingSoftwareFlag, normalizeAiRead, sanitizeExif, slotFromDoc,
  type PhotoAiRead, type PhotoVerification, type SurveySlot,
} from '../../supabase/functions/verify-survey-photos/logic';
import { exifDateToIso, parseJpegExif } from '../photoExif';
import { readSurveyPhotoVerification } from '../surveyPhotoVerification';

const ORDER_AT = '2026-12-12T03:00:00.000Z';

const cleanAi = (over: Partial<PhotoAiRead> = {}): PhotoAiRead => ({
  isVehiclePhoto: true, angleMatches: true, detectedAngle: 'depan serong kanan',
  blurry: false, tooDark: false, cropped: false,
  plateText: 'B 1234 ABC', chassisText: null, damages: [],
  isScreenPhoto: false, isEdited: false, isAiGenerated: false, isStockOrDownloaded: false,
  notes: [], ...over,
});

const noExif = sanitizeExif(null);
const noDup = { isDuplicate: false };

function photo(slot: SurveySlot, ai: PhotoAiRead | null, extra: Partial<Parameters<typeof buildPhotoVerdict>[0]> = {}): PhotoVerification {
  const input = {
    slot, ai, exif: noExif, duplicate: noDup, orderCreatedAt: ORDER_AT,
    expectedPlate: 'B1234ABC', expectedChassis: 'MHKA1BA1JJK123456', ...extra,
  };
  const v = buildPhotoVerdict(input);
  return { slot, label: slot, path: `ORD-1/survey-${slot}.jpg`, ai, exif: input.exif, duplicate: input.duplicate, ...v };
}

describe('verifikasi foto survei: plat dan rangka', () => {
  it('membandingkan plat dengan toleransi satu karakter', () => {
    expect(comparePlate('B 1234 ABC', 'b-1234-abc')).toBe('COCOK');
    expect(comparePlate('B 1284 ABC', 'B1234ABC')).toBe('MIRIP');
    expect(comparePlate('D 9999 XY', 'B1234ABC')).toBe('BEDA');
    expect(comparePlate('', 'B1234ABC')).toBe('TIDAK_TERBACA');
    expect(comparePlate('B1234ABC', '')).toBe('TIDAK_ADA_DATA');
  });

  it('nomor rangka: potongan yang terlihat cukup bila cocok', () => {
    expect(compareChassis('JJK123456', 'MHKA1BA1JJK123456')).toBe('COCOK');
    expect(compareChassis('JJK123458', 'MHKA1BA1JJK123456')).toBe('MIRIP');
    expect(compareChassis('ZZZ999000', 'MHKA1BA1JJK123456')).toBe('BEDA');
    expect(compareChassis('JJK1', 'MHKA1BA1JJK123456')).toBe('TIDAK_TERBACA');
  });
});

describe('verifikasi foto survei: putusan per foto', () => {
  it('foto bersih dengan plat cocok lolos', () => {
    const p = photo('front', cleanAi());
    expect(p.status).toBe('LOLOS');
    expect(p.plateMatch).toBe('COCOK');
  });

  it('foto layar, buram, sudut salah dan plat beda perlu dicek', () => {
    expect(photo('front', cleanAi({ isScreenPhoto: true })).status).toBe('PERLU_CEK');
    expect(photo('front', cleanAi({ blurry: true })).status).toBe('PERLU_CEK');
    expect(photo('front', cleanAi({ tooDark: true })).status).toBe('PERLU_CEK');
    expect(photo('front', cleanAi({ cropped: true })).status).toBe('PERLU_CEK');
    expect(photo('front', cleanAi({ angleMatches: false })).status).toBe('PERLU_CEK');
    expect(photo('front', cleanAi({ isEdited: true })).status).toBe('PERLU_CEK');
    expect(photo('front', cleanAi({ isAiGenerated: true })).status).toBe('PERLU_CEK');
    const diff = photo('front', cleanAi({ plateText: 'D 9999 XY' }));
    expect(diff.status).toBe('PERLU_CEK');
    expect(diff.plateMatch).toBe('BEDA');
  });

  it('foto yang dipakai ulang di order lain selalu dirujuk', () => {
    const p = photo('left', cleanAi({ plateText: null }), {
      duplicate: { isDuplicate: true, matchedSourceType: 'SURVEY', matchedSourceId: 'x', similarity: 97 },
    });
    expect(p.status).toBe('PERLU_CEK');
    expect(p.reasons.join(' ')).toMatch(/mirip|sama/i);
  });

  it('AI gagal membaca berarti dirujuk, bukan lolos (tidak gagal terbuka)', () => {
    const p = photo('front', null);
    expect(p.status).toBe('PERLU_CEK');
  });

  it('kerusakan ringan hanya dicatat, kerusakan berat dirujuk', () => {
    const light = photo('right', cleanAi({ plateText: null, damages: [{ part: 'Pintu kanan', severity: 'RINGAN', description: 'baret' }] }));
    expect(light.status).toBe('LOLOS');
    expect(light.notes.length).toBeGreaterThan(0);
    const heavy = photo('right', cleanAi({ plateText: null, damages: [{ part: 'Kaca depan', severity: 'BERAT', description: 'pecah' }] }));
    expect(heavy.status).toBe('PERLU_CEK');
  });

  it('tanggal foto jauh dari order dan aplikasi edit menambah alasan', () => {
    expect(checkExifDate('2026-10-01T00:00:00Z', ORDER_AT)).toMatch(/hari sebelum order/);
    expect(checkExifDate('2026-12-10T00:00:00Z', ORDER_AT)).toBeNull();
    expect(checkExifDate(null, ORDER_AT)).toBeNull();
    expect(editingSoftwareFlag('Adobe Photoshop 25.0')).toMatch(/Photoshop/);
    expect(editingSoftwareFlag('G998BXXU5')).toBeNull();
    const old = photo('front', cleanAi(), { exif: sanitizeExif({ taken_at: '2026-09-01T00:00:00Z', software: 'Snapseed' }) });
    expect(old.status).toBe('PERLU_CEK');
    expect(old.reasons.length).toBeGreaterThanOrEqual(2);
  });
});

describe('verifikasi foto survei: hasil keseluruhan', () => {
  const allSlots: SurveySlot[] = ['front', 'back', 'right', 'left', 'interior'];

  it('lima foto bersih → Lolos', () => {
    const photos = allSlots.map((s) => photo(s, cleanAi({ plateText: s === 'front' || s === 'back' ? 'B1234ABC' : null })));
    const o = buildOverall({ photos, requiredSlots: allSlots, expectedPlate: 'B1234ABC', expectedChassis: null });
    expect(o.status).toBe('LOLOS');
    expect(o.plate.result).toBe('COCOK');
    expect(o.counts).toEqual({ total: 5, lolos: 5, perluCek: 0 });
  });

  it('foto wajib yang hilang → perlu dicek underwriter, tidak pernah "ditolak"', () => {
    const photos = [photo('front', cleanAi())];
    const o = buildOverall({ photos, requiredSlots: allSlots, expectedPlate: 'B1234ABC', expectedChassis: null });
    expect(o.status).toBe('PERLU_CEK_UNDERWRITER');
    expect(o.missingSlots).toEqual(['back', 'right', 'left', 'interior']);
    expect(JSON.stringify(o)).not.toMatch(/DITOLAK|REJECT/);
  });

  it('plat tidak terbaca di depan dan belakang → dirujuk', () => {
    const photos = allSlots.map((s) => photo(s, cleanAi({ plateText: null })));
    const o = buildOverall({ photos, requiredSlots: allSlots, expectedPlate: 'B1234ABC', expectedChassis: null });
    expect(o.status).toBe('PERLU_CEK_UNDERWRITER');
    expect(o.reasons.join(' ')).toMatch(/Plat nomor tidak terbaca/);
  });

  it('tanpa foto sama sekali tidak pernah lolos', () => {
    const o = buildOverall({ photos: [], requiredSlots: [], expectedPlate: null, expectedChassis: null });
    expect(o.status).toBe('PERLU_CEK_UNDERWRITER');
  });
});

describe('verifikasi foto survei: masukan model dan dokumen', () => {
  it('menormalkan JSON model dan membuang nilai aneh', () => {
    const ai = normalizeAiRead({
      is_vehicle_photo: true, angle_matches: 'true', detected_angle: 'depan',
      plate_text: 'B 1234 ABC', damages: [{ part: 'Bumper', severity: 'severe' }, { severity: 'BERAT' }, 'x'],
      is_screen_photo: false,
    });
    expect(ai?.angleMatches).toBe(true);
    expect(ai?.damages).toEqual([{ part: 'Bumper', severity: 'BERAT', description: '' }]);
    expect(normalizeAiRead(null)).toBeNull();
  });

  it('slot diambil dari meta atau nama berkas', () => {
    expect(slotFromDoc({ slot: 'back' }, 'ORD/x.jpg')).toBe('back');
    expect(slotFromDoc({}, 'ORD-1/survey-interior.jpg')).toBe('interior');
    expect(slotFromDoc({ slot: 'roof' }, 'ORD-1/stnk.jpg')).toBeNull();
  });

  it('prompt meminta JSON dan menyebut slot', () => {
    const p = buildPrompt('back');
    expect(p).toMatch(/Belakang Serong/);
    expect(p).toMatch(/plate_text/);
    expect(p).toMatch(/is_screen_photo/);
  });
});

describe('EXIF dari berkas asli (klien)', () => {
  // JPEG minimal: SOI + APP1 Exif (little endian) berisi Make, Model,
  // Software di IFD0 dan DateTimeOriginal di Exif IFD.
  function buildJpeg(): ArrayBuffer {
    const ascii = (s: string) => [...s].map((c) => c.charCodeAt(0)).concat(0);
    const make = ascii('samsung');
    const model = ascii('SM-A546E');
    const soft = ascii('Snapseed 2.0');
    const date = ascii('2026:12:10 14:03:22');
    const tiff: number[] = [];
    const u16 = (v: number) => [v & 0xff, (v >> 8) & 0xff];
    const u32 = (v: number) => [v & 0xff, (v >> 8) & 0xff, (v >> 16) & 0xff, (v >>> 24) & 0xff];
    // header
    tiff.push(0x49, 0x49, ...u16(0x2a), ...u32(8));
    // IFD0 at 8: 4 entries → 2 + 4*12 + 4 = 54 → data starts at 62
    const ifd0Entries = 4;
    let dataOff = 8 + 2 + ifd0Entries * 12 + 4;
    const exifIfdOff = dataOff + make.length + model.length + soft.length;
    const entry = (tag: number, type: number, count: number, valueOrOffset: number) => [...u16(tag), ...u16(type), ...u32(count), ...u32(valueOrOffset)];
    const makeOff = dataOff; dataOff += make.length;
    const modelOff = dataOff; dataOff += model.length;
    const softOff = dataOff; dataOff += soft.length;
    tiff.push(...u16(ifd0Entries),
      ...entry(0x010f, 2, make.length, makeOff),
      ...entry(0x0110, 2, model.length, modelOff),
      ...entry(0x0131, 2, soft.length, softOff),
      ...entry(0x8769, 4, 1, exifIfdOff),
      ...u32(0));
    tiff.push(...make, ...model, ...soft);
    // Exif IFD: 1 entry
    const dateOff = exifIfdOff + 2 + 12 + 4;
    tiff.push(...u16(1), ...entry(0x9003, 2, date.length, dateOff), ...u32(0), ...date);
    const app1 = [...ascii('Exif'), 0, ...tiff];
    const len = app1.length + 2;
    const bytes = [0xff, 0xd8, 0xff, 0xe1, (len >> 8) & 0xff, len & 0xff, ...app1, 0xff, 0xd9];
    return new Uint8Array(bytes).buffer;
  }

  it('membaca tanggal ambil, perangkat, dan aplikasi edit', () => {
    const exif = parseJpegExif(buildJpeg());
    expect(exif.taken_at).toBe('2026-12-10T07:03:22.000Z'); // WIB → UTC
    expect(exif.device).toBe('samsung SM-A546E');
    expect(exif.software).toBe('Snapseed 2.0');
  });

  it('berkas bukan JPEG atau tanpa EXIF aman', () => {
    expect(parseJpegExif(new Uint8Array([1, 2, 3]).buffer)).toEqual({ taken_at: null, software: null, device: null });
    expect(parseJpegExif(new Uint8Array([0xff, 0xd8, 0xff, 0xda, 0, 2]).buffer).taken_at).toBeNull();
    expect(exifDateToIso('bukan tanggal')).toBeNull();
    expect(exifDateToIso('2026:12:10 14:03:22', '+08:00')).toBe('2026-12-10T06:03:22.000Z');
  });
});

describe('hasil tersimpan di order', () => {
  it('hanya status yang dikenal yang dibaca', () => {
    expect(readSurveyPhotoVerification({ photo_verification: { status: 'REJECTED' } })).toBeNull();
    expect(readSurveyPhotoVerification(null)).toBeNull();
    const r = readSurveyPhotoVerification({ photo_verification: { status: 'LOLOS', reasons: ['a'], photos: [] } });
    expect(r?.status).toBe('LOLOS');
  });
});
