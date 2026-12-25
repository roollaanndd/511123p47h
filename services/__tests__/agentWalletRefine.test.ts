import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { withdrawalStatus } from '../../lib/dompet';

const ROOT = process.cwd();
const read = (rel: string) => readFileSync(join(ROOT, rel), 'utf8');

describe('Dompet: satu layar, dan formulir Tarik dana yang aturannya tetap', () => {
  const wallet = read('components/agent/AgentWallet.tsx');

  it('saldo dan satu tombol di langit, satu lapisan bukit untuk tiap angka lain', () => {
    expect(wallet).toContain('<BukitHero');
    expect(wallet).toContain('<AgHeroStrata');
    expect(wallet).toContain('className="agb-cta ag-press ag-ripple"');
    for (const label of ['Siap ditarik', 'Menunggu klien membayar', 'Sedang dicairkan', 'Total komisi masuk']) expect(wallet).toContain(label);
    expect(wallet).toContain('Minimal penarikan Rp 10.000');
    // Syarat tombolnya tetap: saldo minimal Rp10.000. Angka lama juga menutupnya.
    expect(wallet).toContain('const MIN_WITHDRAWAL = 10_000;');
    expect(wallet).toContain('const canWithdraw = balance >= MIN_WITHDRAWAL;');
    expect(wallet).toContain('disabled={!canWithdraw || stale}');
  });

  it('status persetujuan biasa tidak memakai oranye atau merah', () => {
    expect(wallet).not.toMatch(/orange-\d{3}/);
    expect(wallet).not.toContain('bg-red-500/10');
    for (const [i, s] of ['PENDING_L1', 'PENDING_L2', 'PENDING_L3'].entries()) {
      expect(withdrawalStatus(s)).toEqual({ label: `Menunggu persetujuan ${i + 1}`, tone: 'spark' });
    }
    expect(withdrawalStatus('REJECTED')).toEqual({ label: 'Ditolak', tone: 'danger' });
    expect(withdrawalStatus('DISBURSED')).toEqual({ label: 'Sudah cair', tone: 'green' });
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
