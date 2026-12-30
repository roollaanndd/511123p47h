// Poster promosi mitra (v2.80.0): kalimatnya, bukan hanya gambarnya. Sejak
// v2.98.0 tiap topik punya beberapa foto, kalimat, dan susunan yang diacak.
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { cardFocus, drawVersion, photoFocus, POSTER_NOTE, posterPhoto, POSTERS, posterCaption, shuffled, veilFor, wrapLines } from '../promoPoster';

const read = (p: string) => readFileSync(path.resolve(__dirname, '../..', p), 'utf8');

describe('promo posters', () => {
  it('name the insurer as the issuer and promise no price, discount or claim result', () => {
    expect(POSTER_NOTE).toMatch(/diterbitkan oleh perusahaan asuransi mitra yang berizin dan diawasi OJK/);
    for (const c of POSTERS.flatMap(p => p.copies)) {
      const words = `${c.headline} ${c.body}`;
      expect(words).not.toMatch(/diskon|gratis|termurah|pasti|dijamin|cashback|Rp\s?\d/i);
      expect(words).not.toMatch(/SurePath (adalah )?(perusahaan asuransi|broker|pialang)/i);
    }
  });

  it('put the partner name and code in the message, and the phone number never', () => {
    const text = posterCaption(POSTERS[0].copies[1], { name: 'Sari Dewi', code: 'SP-0012', phone: '081234567890' });
    expect(text).toContain('Sari Dewi, Mitra SurePath SP-0012.');
    expect(text).not.toContain('081234567890');
    for (const c of POSTERS.flatMap(p => p.copies)) expect(posterCaption(c, { name: 'Sari' })).not.toContain('?.');
  });

  it('wrap long headlines without losing a word', () => {
    const lines = wrapLines('Polis mobil Anda hampir berakhir?', 16, s => s.length);
    expect(lines.join(' ')).toBe('Polis mobil Anda hampir berakhir?');
    expect(lines.every(l => l.length <= 16)).toBe(true);
  });
});

describe('Versi poster yang diacak', () => {
  it('gives every topic at least two photos and two sentences', () => {
    expect(POSTERS.map(p => p.id).sort()).toEqual(['baru', 'hujan', 'mobil', 'motor', 'mudik', 'perpanjangan']);
    for (const p of POSTERS) {
      expect(new Set(p.photos).size, p.id).toBeGreaterThanOrEqual(2);
      expect(new Set(p.copies.map(c => c.headline)).size, p.id).toBeGreaterThanOrEqual(2);
    }
  });

  it('never shows the same photo or layout twice in a row', () => {
    for (const spec of POSTERS) {
      const seen = [drawVersion(spec)];
      for (let i = 0; i < 60; i++) {
        const now = seen[seen.length - 1];
        const next = drawVersion(spec, seen);
        expect(next.photo).not.toBe(now.photo);
        expect(next.layout).not.toBe(now.layout);
        seen.push(next);
      }
      // Enam ketukan pertama: enam tampilan yang berbeda, ketiga gaya ikut.
      expect(new Set(seen.slice(0, 6).map(v => `${v.photo}/${v.layout}`)).size).toBe(6);
      expect(new Set(seen.map(v => v.layout)).size).toBe(3);
    }
  });

  it('stays inside the lists at both ends of the random range, and keeps every card when shuffled', () => {
    for (const edge of [0, 0.999999, 1]) {
      const v = drawVersion(POSTERS[0], [], () => edge);
      expect(POSTERS[0].photos).toContain(v.photo);
      expect(v.copy.headline).toBeTruthy();
      expect(shuffled(POSTERS, () => edge)).toHaveLength(POSTERS.length);
      expect(new Set(shuffled(POSTERS, () => edge)).size).toBe(POSTERS.length);
    }
  });

  it('only promises what the app sells: flood as an extension, three years for new cars at OONA', () => {
    const text = (id: string) => POSTERS.find(p => p.id === id)!.copies.map(c => `${c.headline} ${c.body}`);
    for (const line of text('hujan')) expect(line).toMatch(/perluasan/i);
    for (const line of text('baru')) expect(line).toMatch(/mobil baru/i);
    for (const line of text('baru')) expect(line).toMatch(/OONA Insurance/);
  });

  it('ships every photo in two light sizes, with its source on record', () => {
    const licence = read('public/art/LICENSE.md');
    for (const photo of POSTERS.flatMap(p => p.photos)) {
      for (const [small, limit] of [[false, 220_000], [true, 60_000]] as const) {
        const file = path.resolve(__dirname, '../../public', posterPhoto(photo, small).slice(1));
        expect(existsSync(file), file).toBe(true);
        expect(statSync(file).size, file).toBeLessThan(limit);
      }
      expect(licence, photo).toContain(photo);
      expect(photoFocus(photo)).toBeGreaterThan(0);
      expect(cardFocus(photo)).toBeGreaterThanOrEqual(0);
      expect(cardFocus(photo)).toBeLessThanOrEqual(100);
    }
  });

  it('covers a bright photo more than a dark one, and keeps white text readable on both', () => {
    for (const { deep } of POSTERS) {
      expect(veilFor(deep, [12, 14, 40])).toBeCloseTo(0.5, 5);
      expect(veilFor(deep, [255, 255, 255])).toBeGreaterThan(0.6);
      expect(veilFor(deep, [255, 255, 255])).toBeLessThanOrEqual(0.94);
    }
  });
});

describe('OJK wording (v2.80.0)', () => {
  it('never claims the licence for SurePath or its company', () => {
    expect(read('components/car-wizard/StepPreSummary.tsx')).not.toMatch(/PT Ruang Proteksi Indonesia terdaftar/);
    expect(read('services/quotationSlipPdf.ts')).not.toMatch(/PROTEKSI RESMI TERDAFTAR OJK/);
    const knowledge = read('services/aiKnowledge.ts');
    expect(knowledge).not.toMatch(/Insurance Broker/);
    expect(knowledge).toMatch(/bukan perusahaan asuransi dan bukan pialang asuransi/);
    for (const p of ['supabase/functions/pathy-agent/prompt.ts', 'supabase/functions/pathy-agent-proxy/index.ts']) {
      expect(read(p)).not.toMatch(/di Indonesia yang berizin dan diawasi OJK/);
    }
  });
});
