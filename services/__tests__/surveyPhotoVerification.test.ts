// Klien penilaian foto survei (v2.26.0): data berkas asli, penanda AI,
// pembacaan hasil tersimpan. Skor dan aturan: surveyPhotoScoring.test.ts.
import { describe, it, expect } from 'vitest';
import { exifDateToIso, gpsToDecimal, parseJpegExif } from '../photoExif';
import { metaFromBytes, scanAiMarkers } from '../surveyPhotoMeta';
import {
  formatPoints, needsPhotoAttention, readSurveyPhotoVerification, readSurveyScore,
} from '../surveyPhotoVerification';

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
    expect(parseJpegExif(new Uint8Array([1, 2, 3]).buffer)).toEqual({ taken_at: null, software: null, device: null, gps: null });
    expect(parseJpegExif(new Uint8Array([0xff, 0xd8, 0xff, 0xda, 0, 2]).buffer).taken_at).toBeNull();
    expect(exifDateToIso('bukan tanggal')).toBeNull();
    expect(exifDateToIso('2026:12:10 14:03:22', '+08:00')).toBe('2026-12-10T06:03:22.000Z');
  });
});

describe('GPS dari EXIF', () => {
  it('derajat, menit, detik ke desimal dengan arah', () => {
    expect(gpsToDecimal([6, 12, 36], 'S', 90)).toBe(-6.21);
    expect(gpsToDecimal([106, 48, 0], 'E', 180)).toBe(106.8);
    expect(gpsToDecimal([200, 0, 0], 'E', 180)).toBeNull();
    expect(gpsToDecimal('x', 'N', 90)).toBeNull();
  });
});

describe('penanda gambar AI di berkas', () => {
  const enc = (s: string) => new TextEncoder().encode(s);
  it('mengenali penanda generator, bukan C2PA biasa', () => {
    expect(scanAiMarkers(enc('xmp DigitalSourceType trainedAlgorithmicMedia'))).toContain('IPTC: trainedAlgorithmicMedia');
    expect(scanAiMarkers(enc('parameters: Steps: 30, Sampler: Euler a'))).toContain('Parameter generator (Steps/Sampler)');
    expect(scanAiMarkers(enc('Made with Midjourney v6'))).toContain('Midjourney');
    expect(scanAiMarkers(enc('c2pa manifest Samsung Camera'))).toEqual([]);
  });

  it('meta dari bytes: nama berkas, format, penanda', () => {
    const m = metaFromBytes(enc('Stable Diffusion'), 'IMG_20261211.png', 'image/png');
    expect(m.file_name).toBe('IMG_20261211.png');
    expect(m.original_mime).toBe('image/png');
    expect(m.ai_markers).toContain('Stable Diffusion');
    expect(metaFromBytes(null, null, null).ai_markers).toEqual([]);
  });
});

describe('hasil tersimpan di order', () => {
  const stored = {
    status: 'DITOLAK', score: 75, threshold: 80, summary: 'Skor 75', version: 'skor-foto-v1',
    deductions: [{ code: 'PHOTO_TOO_OLD', label: 'Foto lama', points: -25, hard: false, slot: 'back', detail: 'x' }, { bogus: 1 }],
    photos: [], checked_at: '2026-12-12T03:00:00Z',
  };

  it('hanya status baru yang dibaca; bentuk lama v2.24 diabaikan', () => {
    expect(readSurveyPhotoVerification({ photo_verification: { status: 'PERLU_CEK_UNDERWRITER', reasons: [] } })).toBeNull();
    expect(readSurveyPhotoVerification(null)).toBeNull();
    const r = readSurveyPhotoVerification({ photo_verification: stored });
    expect(r?.status).toBe('DITOLAK');
    expect(r?.deductions).toHaveLength(1);
    expect(readSurveyScore({ status: 'LOLOS' })).toBeNull();
  });

  it('order perlu perhatian bila ditolak atau belum dinilai', () => {
    expect(needsPhotoAttention({ photo_verification: stored })).toBe(true);
    expect(needsPhotoAttention({ photo_verification: { ...stored, status: 'LOLOS', score: 95 } })).toBe(false);
    expect(needsPhotoAttention({})).toBe(false);
  });

  it('poin tampil sebagai Tolak, 0, atau minus', () => {
    expect(formatPoints({ hard: true, points: null })).toBe('Tolak');
    expect(formatPoints({ hard: false, points: 0 })).toBe('0');
    expect(formatPoints({ hard: false, points: -25 })).toBe('−25');
  });
});
