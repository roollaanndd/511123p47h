import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { render, screen, fireEvent } from '@testing-library/react';
import UnderwritingProfileCard, {
  DEFAULT_UW_PROFILE,
  summarizeUwProfile,
} from '../../components/agent/purchase/UnderwritingProfileCard';
import InsurerChoiceList, {
  type InsurerChoiceRow,
} from '../../components/agent/purchase/InsurerChoiceList';
import StepFlowShell from '../../components/shared/StepFlowShell';

const ROOT = process.cwd();
const read = (rel: string) => readFileSync(join(ROOT, rel), 'utf8');

describe('Agent Car Purchase Redesign — OJK Prudence, Flow, Admin Sync & Security', () => {
  it('UnderwritingProfileCard collapsible mode stays compact with transparent summary and auto-expands when incomplete', () => {
    const onChange = vi.fn();
    const { rerender } = render(
      <UnderwritingProfileCard
        value={DEFAULT_UW_PROFILE}
        onChange={onChange}
        todayIso="2026-12-14"
        collapsible
      />,
    );

    // Collapsed by default, showing every active underwriting attribute transparently
    expect(screen.getByText(summarizeUwProfile(DEFAULT_UW_PROFILE))).toBeTruthy();
    expect(screen.queryByText(/Mobil listrik \(EV\)/i)).toBeNull();

    // Clicking "Ubah" reveals all OJK / binder risk toggles
    fireEvent.click(screen.getByRole('button', { name: /Ubah/i }));
    expect(screen.getByText(/Mobil listrik \(EV\)/i)).toBeTruthy();
    expect(screen.getByText(/Kendaraan kredit \/ leasing/i)).toBeTruthy();

    // If marked brand-new without BSTK date, card marks itself incomplete and stays open
    rerender(
      <UnderwritingProfileCard
        value={{ ...DEFAULT_UW_PROFILE, isBrandNew: true, bstkDate: '' }}
        onChange={onChange}
        todayIso="2026-12-14"
        collapsible
      />,
    );
    expect(screen.getByText(/Perlu dilengkapi/i)).toBeTruthy();
    expect(screen.getByText(/Tanggal BSTK/i)).toBeTruthy();
  });

  it('InsurerChoiceList sorts eligible insurers, collapses DECLINE rows with transparent reasons, and blocks declined selection', () => {
    const onSelect = vi.fn();
    const rows: InsurerChoiceRow[] = [
      {
        product: {
          id: 'p-accept-high',
          insurer_id: 'i-1',
          insurer_code: 'ACX',
          insurer_name: 'Asuransi Mahal',
          product_type: 'CAR',
          vehicle_coverage: 'COMPREHENSIVE',
          base_commission_rate: 0.2,
          max_discount_rate: 0.15,
          policy_cost: 50_000,
          stamp_duty: 10_000,
          uw_rules: null,
        } as any,
        evaluation: { decision: 'ACCEPT', loadingPct: 0, survey: 'NON_SURVEY', findings: [], vehicleAge: 0, minPhotos: 0, unconfigured: false },
        breakdown: {
          basePremium: 4_000_000,
          addonPremium: 0,
          adminFee: 50_000,
          stampDuty: 10_000,
          total: 4_060_000,
          rate: 0.02,
          zone: 2,
          category: 3,
          addonsDetail: {},
          loadingPct: 0,
          loadingAmount: 0,
        } as any,
      },
      {
        product: {
          id: 'p-accept-cheap',
          insurer_id: 'i-2',
          insurer_code: 'BEX',
          insurer_name: 'Asuransi Hemat',
          product_type: 'CAR',
          vehicle_coverage: 'COMPREHENSIVE',
          base_commission_rate: 0.12,
          max_discount_rate: 0.1,
          policy_cost: 25_000,
          stamp_duty: 10_000,
          uw_rules: null,
        } as any,
        evaluation: { decision: 'ACCEPT', loadingPct: 0, survey: 'PHOTOS', findings: [], vehicleAge: 2, minPhotos: 5, unconfigured: false },
        breakdown: {
          basePremium: 3_000_000,
          addonPremium: 0,
          adminFee: 25_000,
          stampDuty: 10_000,
          total: 3_035_000,
          rate: 0.015,
          zone: 2,
          category: 3,
          addonsDetail: {},
          loadingPct: 0,
          loadingAmount: 0,
        } as any,
      },
      {
        product: {
          id: 'p-decline',
          insurer_id: 'i-3',
          insurer_code: 'DEC',
          insurer_name: 'Asuransi Ditolak',
          product_type: 'CAR',
          vehicle_coverage: 'COMPREHENSIVE',
          base_commission_rate: 0.15,
          max_discount_rate: 0.1,
          policy_cost: 50_000,
          stamp_duty: 10_000,
          uw_rules: null,
        } as any,
        evaluation: {
          decision: 'DECLINE',
          loadingPct: 0,
          survey: 'PHOTOS',
          findings: [{ code: 'AGE_LIMIT', severity: 'DECLINE', message: 'Usia kendaraan melebihi 10 tahun' }],
          vehicleAge: 12,
          minPhotos: 5,
          unconfigured: false,
        },
        breakdown: null,
      },
    ];

    render(
      <InsurerChoiceList
        rows={rows}
        loading={false}
        error={false}
        selectedId={null}
        onSelect={onSelect}
        onRetry={vi.fn()}
        contextLabel="All Risk Toyota Avanza 2024"
        tierCoinRate={0.02}
      />,
    );

    // Non-survey badge visible for eligible brand-new insurer
    expect(screen.getByText(/Bebas survei foto/i)).toBeTruthy();

    // Declined insurer is collapsed behind a transparent disclosure bar
    expect(screen.queryByText('Asuransi Ditolak')).toBeNull();
    const declinedToggle = screen.getByRole('button', { name: /1 asuransi tidak memenuhi syarat/i });
    fireEvent.click(declinedToggle);
    expect(screen.getByText('Asuransi Ditolak')).toBeTruthy();
    expect(screen.getByText(/Usia kendaraan melebihi 10 tahun/i)).toBeTruthy();

    // Declined button remains disabled (cannot bypass underwriting)
    const declinedCardBtn = screen.getByText('Asuransi Ditolak').closest('button');
    expect(declinedCardBtn?.disabled).toBe(true);

    // Sort chips reorder eligible insurers cleanly
    fireEvent.click(screen.getByRole('button', { name: /Premi termurah/i }));
    const eligibleButtons = screen.getAllByRole('button', { pressed: false }).filter(b => /Asuransi (Mahal|Hemat)/.test(b.textContent ?? ''));
    expect(eligibleButtons[0].textContent).toContain('Asuransi Hemat');

    // Clicking an eligible insurer calls onSelect
    fireEvent.click(eligibleButtons[0]);
    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ id: 'p-accept-cheap' }));
  });

  it('StepFlowShell shows mobile active/next step orientation and renders livePremiumExtra slot', () => {
    render(
      <StepFlowShell
        intentLabel="Beli Polis · Mobil"
        title="Kendaraan & Hitung Premi"
        steps={['Kendaraan', 'Asuransi', 'STNK & Foto', 'Nasabah', 'Bayar']}
        currentStep={0}
        onBack={vi.fn()}
        onNext={vi.fn()}
        livePremiumValue="Rp 4.060.000"
        livePremiumExtra={<span>Komisi Rp 600.000</span>}
      >
        <div>Body</div>
      </StepFlowShell>,
    );

    expect(screen.getByText(/Berikutnya: Asuransi/i)).toBeTruthy();
    expect(screen.getByText('Komisi Rp 600.000')).toBeTruthy();
  });

  it('enforces direct Car/Motorcycle entry routing, deliberate Step 2 selection, capped Step 4 discount, mobile photo removal, safe URL handling, and Clear v3 hygiene', () => {
    const home = read('components/agent/AgentHome.tsx');
    expect(home).toContain('quotes:buy:${p.productCode}');

    const portal = read('components/agent/AgentPortal.tsx');
    expect(portal).toContain("rawTarget.startsWith('quotes:buy:')");

    const quoteBuilder = read('components/agent/AgentQuoteBuilder.tsx');
    expect(quoteBuilder).toContain("initialIntent === 'buy' && (initialProduct === 'CAR' || initialProduct === 'MOTORCYCLE')");

    const wizard = read('components/agent/VehicleUnderwritingWizard.tsx');
    // Step 1 plate-to-province sync + OJK ±5% range + visible-by-default collapsible UW profile
    expect(wizard).toContain('handleStep1PlateCodeChange');
    expect(wizard).toContain('Rentang wajar ±5%');
    // v2.102.0 — kartu juga menanyakan STNK mobil baru; tetap terbuka bawaan.
    expect(wizard).toMatch(/<UnderwritingProfileCard\s+value=\{uwProfile\}[\s\S]{0,260}collapsible\s+defaultExpanded/);

    // Step 2 deliberate selection without accidental 160ms auto-jump
    expect(wizard).not.toContain('autoAdvanceTimerRef');

    // Step 3 mobile-first always-visible photo remove button (no hover-only trap)
    expect(wizard).toContain('aria-label={`Hapus foto ${slot.label}`}');
    expect(wizard).not.toContain('opacity-0 group-hover:opacity-100');

    // Step 4 interactive capped discount + server-authoritative admin payload preserved
    expect(wizard).toContain('const [discountRate, setDiscountRate] = useState');
    expect(wizard).toContain('Math.max(0, Math.min(maxDiscPct, rawPct))');
    expect(wizard).toContain('discount_rate: cappedDiscountRate');
    expect(wizard).toContain('vehicle_details: vehicleDetailsWithAI');
    expect(wizard).toContain('ojk_rate: breakdown.rate');

    // Step 5: SPPA dikirim ke WA nasabah untuk disetujui sebelum bayar (bukan
    // tautan Xendit langsung). Invoice tetap lewat safeAgentUrl; pesan WA lewat
    // safeWhatsAppUrl (encodeURIComponent + nomor digit saja).
    expect(wizard).toContain('SppaHandoffPanel');
    expect(wizard).toContain('safeAgentUrl(result?.invoice_url)');
    expect(wizard).toContain('Lihat Status Order');
    const handoff = read('components/agent/purchase/SppaHandoffPanel.tsx');
    expect(handoff).toContain('Kirim SPPA ke nasabah via WA');
    expect(handoff).toContain('buildSppaWhatsAppUrl');
    expect(handoff).toContain('encodeURIComponent');
    expect(handoff).toContain('recordAgentAttestation');

    // Clear v3 & Unslop hygiene across the redesigned purchase flow
    const shell = read('components/shared/StepFlowShell.tsx');
    const list = read('components/agent/purchase/InsurerChoiceList.tsx');
    const uw = read('components/agent/purchase/UnderwritingProfileCard.tsx');
    for (const [name, src] of [
      ['VehicleUnderwritingWizard.tsx', wizard],
      ['StepFlowShell.tsx', shell],
      ['InsurerChoiceList.tsx', list],
      ['UnderwritingProfileCard.tsx', uw],
    ] as const) {
      expect(src, `${name} must not use transition-all`).not.toMatch(/\btransition-all\b/);
      expect(src, `${name} must not use Sparkles`).not.toMatch(/<Sparkles\b/);
    }
    expect(list).not.toMatch(/blur-2xl/);
  });
});
