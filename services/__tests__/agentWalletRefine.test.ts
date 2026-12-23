import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = process.cwd();
const read = (rel: string) => readFileSync(join(ROOT, rel), 'utf8');

describe('v2.56.0 Dompet (Tarik dana) mengikuti gaya layar Komisi', () => {
  const wallet = read('components/agent/AgentWallet.tsx');
  const css = read('src/styles/agent-light.css');

  it('kartu saldo memakai baris bertumpuk dan tombol utama hijau hutan', () => {
    expect(wallet).toContain('ag-dna-vault');
    expect(wallet).not.toContain('ag-dna-vault__grid');
    expect(wallet).toContain('ag-wallet__cta');
    expect(wallet).toContain('Menunggu dicairkan');
    expect(wallet).toContain('Minimal penarikan Rp 10.000');
    expect(css).toContain('.ag-app .ag-dna-vault__cta.ag-wallet__cta');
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
