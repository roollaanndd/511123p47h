// v2.61.0: Insurer hanya menerima kode agen, jadi teks publik dan kotak
// persetujuan daftar Mitra tidak boleh lagi menjanjikan bahwa data Mitra
// diteruskan ke perusahaan asuransi.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { join } from 'path';

const read = (rel: string) => readFileSync(join(__dirname, '../..', rel), 'utf8');

const FILES = [
  'components/agent/AgentOnboarding.tsx',
  'src/pages/AboutPage.tsx',
  'src/pages/staticPagesContent.ts',
  'src/pages/BlogPage.tsx',
];

describe('teks Mitra: asuransi hanya menerima kode agen', () => {
  it('tidak ada lagi janji data Mitra diteruskan ke asuransi', () => {
    for (const f of FILES) {
      const src = read(f);
      expect(src).not.toMatch(/diteruskan kepada perusahaan asuransi/);
      expect(src).not.toMatch(/forwarded to the relevant insurance/);
    }
  });

  it('kotak persetujuan daftar menyebut kode agen, dalam dua bahasa', () => {
    const src = read('components/agent/AgentOnboarding.tsx');
    expect(src).toContain('asuransi hanya menerima kode agen saya');
    expect(src).toContain('insurers only receive my agent code');
  });
});
