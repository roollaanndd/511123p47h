// Poster promosi mitra (v2.80.0): kalimatnya, bukan hanya gambarnya.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { POSTER_NOTE, POSTERS, posterCaption, wrapLines } from '../promoPoster';

const read = (p: string) => readFileSync(path.resolve(__dirname, '../..', p), 'utf8');

describe('promo posters', () => {
  it('name the insurer as the issuer and promise no price, discount or claim result', () => {
    expect(POSTER_NOTE).toMatch(/diterbitkan oleh perusahaan asuransi mitra yang berizin dan diawasi OJK/);
    for (const p of POSTERS) {
      const words = `${p.headline} ${p.body}`;
      expect(words).not.toMatch(/diskon|gratis|termurah|pasti|dijamin|cashback|Rp\s?\d/i);
      expect(words).not.toMatch(/SurePath (adalah )?(perusahaan asuransi|broker|pialang)/i);
    }
  });

  it('put the partner name and code in the message, and the phone number never', () => {
    const text = posterCaption(POSTERS[0], { name: 'Sari Dewi', code: 'SP-0012', phone: '081234567890' });
    expect(text).toContain('Sari Dewi, Mitra SurePath SP-0012.');
    expect(text).not.toContain('081234567890');
    expect(posterCaption(POSTERS[2], { name: 'Sari' })).not.toContain('?.');
  });

  it('wrap long headlines without losing a word', () => {
    const lines = wrapLines('Polis mobil Anda hampir berakhir?', 16, s => s.length);
    expect(lines.join(' ')).toBe('Polis mobil Anda hampir berakhir?');
    expect(lines.every(l => l.length <= 16)).toBe(true);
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
