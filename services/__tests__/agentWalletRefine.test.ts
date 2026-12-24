import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = process.cwd();
const read = (rel: string) => readFileSync(join(ROOT, rel), 'utf8');

describe('v2.56.0 Dompet (Tarik dana) mengikuti gaya layar Komisi', () => {
  const wallet = read('components/agent/AgentWallet.tsx');

  it('saldo dan satu tombol di langit, satu lapisan bukit untuk tiap angka lain', () => {
    expect(wallet).toContain('<BukitHero');
    expect(wallet).toContain('<AgHeroStrata');
    expect(wallet).toContain('className="agb-cta ag-press ag-ripple"');
    for (const label of ['Menunggu dicairkan', 'Total komisi masuk', 'Total sudah ditarik']) expect(wallet).toContain(label);
    expect(wallet).toContain('Minimal penarikan Rp 10.000');
    // Syarat tombolnya tetap: saldo minimal Rp10.000.
    expect(wallet).toContain('const canWithdraw = balance >= 10_000;');
    expect(wallet).toContain('disabled={!canWithdraw}');
  });

  it('status persetujuan biasa tidak memakai oranye atau merah', () => {
    expect(wallet).not.toMatch(/orange-\d{3}/);
    expect(wallet).not.toContain('bg-red-500/10');
    expect(wallet).toContain("PENDING_L3: { label: 'Menunggu persetujuan 3', tone: 'spark' }");
    expect(wallet).toContain("REJECTED:   { label: 'Ditolak', tone: 'danger' }");
  });

  it('formulir menampilkan nominal besar dan rincian biaya', () => {
    expect(wallet).toContain('ag-wd-amount__input');
    expect(wallet).toContain('Diterima di rekening');
    expect(wallet).toContain('Rekening tujuan');
    // Aturan pencairan tetap sama: biaya Rp5.000 dan ambang persetujuan.
    expect(wallet).toContain('const fee = 5000;');
    expect(wallet).toContain('const needsL2 = amt >= 10_000_000;');
    expect(wallet).toContain('const needsL3 = amt >= 25_000_000;');
    expect(wallet).toContain('validateWithdrawalInput(');
  });

  it('syarat penarikan dibuat satu daftar bernomor yang tenang', () => {
    expect(wallet).toContain('ag-wd-terms');
    expect(wallet).not.toMatch(/[①②③④⑤⑥⑦]/);
  });
});
