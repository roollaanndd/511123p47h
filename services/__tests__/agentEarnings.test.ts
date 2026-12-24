import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import {
  computeAgentEarnings,
  premiumBase,
  resolveTierCoinRate,
} from '../../supabase/functions/_shared/agentEarnings';

// v2.22.1 — aturan Roland: diskon memotong komisi agen, koin hanya dari tier,
// tidak ada tambahan komisi atau koin lain.
const TIERS = [
  { code: 'STANDARD', coin_bonus_rate: 0, is_default: true, is_active: true },
  { code: 'STAR', coin_bonus_rate: 0.1, is_default: false, is_active: true },
  { code: 'ELITE', coin_bonus_rate: 0.15, is_default: false, is_active: true },
  { code: 'LEGACY', coin_bonus_rate: 0.5, is_default: false, is_active: false },
];

describe('computeAgentEarnings', () => {
  it('diskon ke nasabah memotong komisi agen rupiah per rupiah', () => {
    const noDisc = computeAgentEarnings({ premiumBase: 5_000_000, commissionRate: 0.25, discountAmount: 0, tierCoinRate: 0.15, isAgent: true });
    const disc = computeAgentEarnings({ premiumBase: 5_000_000, commissionRate: 0.25, discountAmount: 750_000, tierCoinRate: 0.15, isAgent: true });
    expect(noDisc.commissionAmount).toBe(1_250_000);
    expect(disc.commissionAmount).toBe(500_000);
    expect(noDisc.commissionAmount - disc.commissionAmount).toBe(750_000);
    expect(disc.effectiveCommissionRate).toBe(0.1);
  });

  it('komisi tidak pernah negatif walau diskon melebihi komisi', () => {
    const r = computeAgentEarnings({ premiumBase: 1_000_000, commissionRate: 0.1, discountAmount: 500_000, tierCoinRate: 0.15, isAgent: true });
    expect(r.commissionAmount).toBe(0);
    expect(r.effectiveCommissionRate).toBe(0);
  });

  it('koin hanya dari tarif tier dan tidak ikut turun karena diskon', () => {
    const a = computeAgentEarnings({ premiumBase: 5_000_000, commissionRate: 0.25, discountAmount: 0, tierCoinRate: 0.15, isAgent: true });
    const b = computeAgentEarnings({ premiumBase: 5_000_000, commissionRate: 0.25, discountAmount: 750_000, tierCoinRate: 0.15, isAgent: true });
    expect(a.coinReward).toBe(750); // 5jt x 15% / Rp1.000
    expect(b.coinReward).toBe(750);
  });

  it('bukan agen tidak dapat komisi maupun koin', () => {
    const r = computeAgentEarnings({ premiumBase: 5_000_000, commissionRate: 0.25, discountAmount: 0, tierCoinRate: 0.15, isAgent: false });
    expect(r).toMatchObject({ commissionAmount: 0, coinReward: 0 });
  });

  it('input rusak dijepit ke batas aman', () => {
    const r = computeAgentEarnings({ premiumBase: -5, commissionRate: 3, discountAmount: -100, tierCoinRate: 9, isAgent: true });
    expect(r.commissionAmount).toBe(0);
    expect(r.coinReward).toBe(0);
    const big = computeAgentEarnings({ premiumBase: 1_000_000, commissionRate: 3, discountAmount: -100, tierCoinRate: 9, isAgent: true });
    expect(big.commissionAmount).toBe(1_000_000);
    expect(big.coinReward).toBe(1_000);
  });
});

describe('premiumBase (v2.29.0: komisi dari premi saja)', () => {
  it('hanya premi pokok + perluasan, tanpa biaya', () => {
    expect(premiumBase({ basePremium: 5_000_000, addonPremium: 250_000 })).toBe(5_250_000);
  });
  it('biaya polis, materai, aplikasi dan kirim tidak menambah komisi atau koin', () => {
    const base = premiumBase({ basePremium: 5_000_000, addonPremium: 0 });
    const r = computeAgentEarnings({ premiumBase: base, commissionRate: 0.25, discountAmount: 0, tierCoinRate: 0.15, isAgent: true });
    expect(r.commissionAmount).toBe(1_250_000);
    expect(r.coinReward).toBe(750);
  });
  it('nilai kosong atau negatif dianggap 0', () => {
    expect(premiumBase({ basePremium: null, addonPremium: -10 })).toBe(0);
    expect(premiumBase({ basePremium: '1000000', addonPremium: undefined })).toBe(1_000_000);
  });
});

describe('resolveTierCoinRate', () => {
  it('memakai tarif tier agen', () => {
    expect(resolveTierCoinRate(TIERS, 'ELITE')).toBe(0.15);
    expect(resolveTierCoinRate(TIERS, 'star')).toBe(0.1);
  });
  it('tier tidak dikenal atau nonaktif jatuh ke tier default', () => {
    expect(resolveTierCoinRate(TIERS, 'UNKNOWN')).toBe(0);
    expect(resolveTierCoinRate(TIERS, 'LEGACY')).toBe(0);
    expect(resolveTierCoinRate(TIERS, null)).toBe(0);
  });
  it('tanpa data tier hasilnya 0', () => {
    expect(resolveTierCoinRate([], 'ELITE')).toBe(0);
  });
});

describe('sumber koin dan komisi di kode', () => {
  const read = (p: string) => readFileSync(resolve(__dirname, '../../', p), 'utf8');

  it('create_policy_order menghitung komisi, koin dan diskon dari premi saja', () => {
    const src = read('supabase/functions/data-gateway/actions/orders.ts');
    expect(src).toMatch(/computeAgentEarnings\(\{\s*premiumBase: premiumBase\(/);
    expect(src).toMatch(/const discountBasis = premiumBase\(/);
    expect(src).not.toMatch(/\['base_premium', 'addon_premium', 'admin_fee', 'stamp_duty'\]/);
  });

  it('create_policy_order tidak lagi memakai coin_rate produk', () => {
    const src = read('supabase/functions/data-gateway/actions/orders.ts');
    expect(src).toContain('computeAgentEarnings');
    expect(src).not.toMatch(/serverCoinRate/);
  });

  // Trigger produksi sp_orders_payment_lifecycle mencairkan komisi, override
  // dan koin satu kali. Kode aplikasi yang ikut mengkredit = bayar dua kali.
  it('jalur pembayaran tidak pernah mengkredit komisi, override atau koin', () => {
    const dir = 'supabase/functions/_shared/payments';
    const files = [
      ...(readdirSync(join(process.cwd(), dir), { recursive: true }) as string[]).filter((f) => f.endsWith('.ts')).map((f) => `${dir}/${f}`),
      'supabase/functions/xendit-webhook/index.ts', 'supabase/functions/doku-webhook/index.ts',
      'supabase/functions/data-gateway/actions/payments.ts',
    ];
    expect(files.length).toBeGreaterThan(12);
    for (const f of files) {
      expect(read(f), f).not.toMatch(/credit_agent_wallet|credit_override_commission|increment_coins_balance|'sp_coin_ledger'|'sp_commissions'|'sp_wallet_transactions'/);
    }
  });

  it('tidak ada kode aplikasi yang mengkredit dompet atau menandai order sudah dicairkan', () => {
    const dir = 'supabase/functions';
    const files = (readdirSync(join(process.cwd(), dir), { recursive: true }) as string[]).filter((f) => f.endsWith('.ts'));
    for (const f of files) {
      const code = read(`${dir}/${f}`).replace(/\/\/.*$/gm, '');
      expect(code, f).not.toMatch(/rpc\(\s*'credit_agent_wallet'|rpc\(\s*'credit_override_commission'|commission_credited_at\s*:/);
    }
  });

  it('aturan diskon ≤ komisi berlaku untuk semua asuransi (admin & server)', () => {
    const gw = read('supabase/functions/data-gateway/actions/insurers.ts');
    expect(gw).toMatch(/max_discount_rate: Math\.min\(\s*clampRate\(params\.max_discount_rate, 0\.25, 0\.25\),\s*clampRate\(params\.base_commission_rate, 0\.1, 0\.25\),/);
    expect(gw).toMatch(/coin_rate: 0,/);
    const admin = read('components/admin/InsurerAdmin.tsx');
    expect(admin).toContain('maxPct={form.base_commission_rate * 100}');
    expect(admin).toContain('max_discount_rate: Math.min(f.max_discount_rate, v)');
  });

  it('order tanpa produk asuransi memakai Konfigurasi Produk sebelum tarif cadangan agen', () => {
    const orders = read('supabase/functions/data-gateway/actions/orders.ts');
    const cfgIdx = orders.indexOf(".from('sp_product_configs')");
    const agentIdx = orders.indexOf(".select('commission_rate')");
    expect(cfgIdx).toBeGreaterThan(0);
    expect(agentIdx).toBeGreaterThan(cfgIdx);
  });

  it('penerbitan polis tidak membuat komisi atau koin sendiri', () => {
    expect(read('components/admin/PolicyOrdersAdmin.tsx')).not.toMatch(/addCommission|awardCoins|admin_create_commission|award_coins|COMMISSION_EARNED/);
    const wallet = read('supabase/functions/data-gateway/actions/wallet.ts');
    expect(wallet).not.toMatch(/increment_coins_balance|type: 'EARNED'/);
  });

  it('tarif komisi dan koin produk tidak dibaca langsung dari tabel oleh aplikasi', () => {
    const svc = read('services/insurers.ts');
    expect(svc).not.toMatch(/from\('sp_product_configs'\)\s*\.select/);
    expect(svc).not.toMatch(/from\('sp_insurer_products'\)\s*\.select\('\*/);
    expect(read('components/admin/InsurerAdmin.tsx')).not.toMatch(/from\('sp_insurer_products'\)/);
    expect(read('components/admin/ProductConfigAdmin.tsx')).not.toMatch(/from\('sp_product_configs'\)/);
    const gw = read('supabase/functions/data-gateway/actions/insurers.ts');
    expect(gw).toMatch(/PRODUCT_TERM_FIELDS = \['base_commission_rate', 'coin_rate'\]/);
    expect(gw).toMatch(/canSeeProductTerms\(caller\) \? rows : rows\.map\(stripProductTerms\)/);
  });

  it('tarif pendapatan SurePath hanya bisa diubah admin inti', () => {
    const src = read('supabase/functions/data-gateway/actions/financeRevenue.ts');
    const block = src.slice(src.indexOf("case 'admin_upsert_insurer_finance_terms'"));
    expect(block.slice(0, 300)).toContain('caller.isCoreAdmin');
  });
});
