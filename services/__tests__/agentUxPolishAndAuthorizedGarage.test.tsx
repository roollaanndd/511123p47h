import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { calcPremium, calcAddonPremium } from '../ojkRates';
import { buildPremiumLines } from '../premiumLines';

const ROOT = process.cwd();
const read = (rel: string) => readFileSync(join(ROOT, rel), 'utf8');

describe('Agent App UX Polish, Mascot Dock, Wallet & Authorized Garage', () => {
  it('computes Authorized Garage (Bengkel Resmi) add-on for Comprehensive and zeroes it for TLO', () => {
    const baseAddons = {
      flood: false,
      earthquake: false,
      riot: false,
      terrorism: false,
      tplLimit: 0,
      paDriver: false,
      paPassengerSeats: 0,
      authorizedWorkshop: true,
    };

    const comp = calcPremium('CAR', 'COMPREHENSIVE', 300_000_000, 2, baseAddons);
    expect(comp.addonsDetail.authorizedWorkshop).toBe(600_000); // 0.20% * 300M
    expect(comp.addonPremium).toBe(600_000);
    expect(calcAddonPremium(baseAddons, 300_000_000, 'COMPREHENSIVE')).toBe(600_000);

    const tlo = calcPremium('CAR', 'TLO', 300_000_000, 2, baseAddons);
    expect(tlo.addonsDetail.authorizedWorkshop).toBe(0);
    expect(tlo.addonPremium).toBe(0);

    const lines = buildPremiumLines({
      coverage: 'COMPREHENSIVE',
      sumInsured: 300_000_000,
      basePremium: comp.basePremium,
      addonsDetail: comp.addonsDetail,
      adminFee: comp.adminFee,
      stampDuty: comp.stampDuty,
    });
    const authLine = lines.lines.find(l => l.key === 'authorized');
    expect(authLine).toBeTruthy();
    expect(authLine?.amount).toBe(600_000);
    expect(lines.total).toBe(comp.total);
  });

  it('prevents white-text-on-white visibility bugs in agent menu & car purchase toggles', () => {
    const glassCss = read('src/styles/agent-glass.css');
    // v2.47.0: rel menu atas diganti pilihan bagian; aturan yang sama berlaku.
    const menuRule = glassCss.slice(
      glassCss.indexOf('.ag-seg__item {'),
      glassCss.indexOf('.ag-seg__item[aria-current="page"]'),
    );
    expect(menuRule).toContain('isolation: isolate');

    // Car purchase interactive toggles use explicit emerald-700 fill (never fragile CSS-var-only brand-700)
    const wizard = read('components/agent/VehicleUnderwritingWizard.tsx');
    expect(wizard).not.toContain('bg-brand-700 text-white');
    const uwCard = read('components/agent/purchase/UnderwritingProfileCard.tsx');
    expect(uwCard).not.toContain('bg-brand-700 text-white');
    const insurerList = read('components/agent/purchase/InsurerChoiceList.tsx');
    expect(insurerList).not.toContain('bg-brand-700 text-white');
  });

  it('uses the SurePath shield as the dock center create button, without 45deg rotation', () => {
    // Tahap 2 DNA: tombol Jual di tengah dock memakai perisai logo (SpJualMark),
    // menggantikan maskot Pathy. Pathy tetap ada di kartu asisten Beranda.
    const shell = read('components/agent/ui/shell.tsx');
    expect(shell).toContain("import { SpJualMark } from './SpGlyph'");
    expect(shell).toContain('<SpJualMark');
    expect(shell).not.toContain('<Mascot');

    const glassCss = read('src/styles/agent-glass.css');
    expect(glassCss).not.toContain('rotate(45deg)');
  });

  it('gives Agent top stage backdrops rounded bottom corners and illustrative artwork on Home & Wallet', () => {
    const terraceCss = read('src/styles/agent-terrace.css');
    expect(terraceCss).toContain('border-radius: 0 0 32px 32px');

    const home = read('components/agent/AgentHome.tsx');
    expect(home).toContain('<AgArt');

    const wallet = read('components/agent/AgentWallet.tsx');
    expect(wallet).toContain('<AgHeroStrata');
    expect(wallet).toContain('<AgWalletSkeleton');
    expect(wallet).not.toContain('blue-500');
    expect(wallet).not.toContain('gray-500');
    expect(wallet).not.toContain('gray-400');
  });

  it('exposes Authorized Garage and all OJK car extensions visibly without hiding TPL/PA in a collapsed drawer', () => {
    const wizard = read('components/agent/VehicleUnderwritingWizard.tsx');
    expect(wizard).toContain('authorizedWorkshop');
    expect(wizard).toContain('Bengkel Resmi');
    expect(wizard).toContain('Terorisme');
    expect(wizard).not.toContain('title="TPL pihak ketiga & PA penumpang (opsional)"');
  });
});
