import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { render, screen, fireEvent } from '@testing-library/react';
import { Language } from '../../types';

// Mock heavy service modules so UI journey components render cleanly in jsdom
vi.mock('../supabaseService', () => ({
  saveQuote: vi.fn().mockResolvedValue({ id: 'q-1' }),
  addClient: vi.fn().mockResolvedValue({ id: 'c-1', name: 'Budi', phone: '08123' }),
  listActiveInsurers: vi.fn().mockResolvedValue([
    { id: 'ins-1', code: 'ACX', name: 'Asuransi Contoh', logo_url: 'https://example.com/logo.png' },
  ]),
  getActiveInsurerIdsForProduct: vi.fn().mockResolvedValue(['ins-1']),
  listPurchasableInsurerProducts: vi.fn().mockResolvedValue([{
    id: 'prod-1',
    insurer_id: 'ins-1',
    insurer_code: 'ACX',
    insurer_name: 'Asuransi Prima',
    product_type: 'CAR',
    vehicle_coverage: 'COMPREHENSIVE',
    base_commission_rate: 0.15,
    max_discount_rate: 0.1,
    coin_rate: 0.05,
    policy_cost: 50000,
    stamp_duty: 10000,
    uw_rules: null,
  }]),
  getAvailableInsurerProducts: vi.fn().mockResolvedValue({
    products: [{
      id: 'prod-1',
      insurer_id: 'ins-1',
      product_type: 'CAR',
      vehicle_coverage: 'COMPREHENSIVE',
      base_commission_rate: 0.15,
      max_discount_rate: 0.1,
      policy_cost: 50000,
      stamp_duty: 10000,
      insurer: { id: 'ins-1', name: 'Asuransi Contoh', logo_url: 'https://example.com/logo.png' },
    }],
    excludedByAgeCount: 0,
  }),
  getActiveOjkRateSet: vi.fn().mockResolvedValue(null),
  createB2BBulkBatch: vi.fn().mockResolvedValue({ batch: { id: 'b-1', batch_number: 'B2B-001' }, totals: { totalAmount: 5000000 } }),
  createB2BBulkInvoice: vi.fn().mockResolvedValue({ invoice_url: 'https://example.com/inv' }),
  listActiveB2BPlans: vi.fn().mockResolvedValue([]),
  getMyOrders: vi.fn().mockResolvedValue([]),
  getProductConfig: vi.fn().mockResolvedValue(null),
  createPolicyOrder: vi.fn().mockResolvedValue({ id: 'ord-1', order_number: 'ORD-001' }),
  addNotification: vi.fn().mockResolvedValue(null),
}));

vi.mock('../quotationService', () => ({
  publishAndDownloadQuotation: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('../storage', () => ({
  uploadB2BVehiclePhoto: vi.fn().mockResolvedValue({ url: 'https://example.com/p.jpg', size_bytes: 1234 }),
  uploadB2BUnitDocument: vi.fn().mockResolvedValue({ url: 'https://example.com/d.pdf', size_bytes: 1234 }),
}));

vi.mock('../pathyVision', () => ({
  pathyAnalyzeVehiclePhotos: vi.fn().mockResolvedValue({ success: true, score: 90, auditVerdict: 'CLEAN' }),
}));

vi.mock('../geminiService', () => ({
  validateVehiclePhoto: vi.fn().mockResolvedValue({ valid: true }),
  compressImageBase64: vi.fn(async (s: string) => s),
}));

vi.mock('../../components/ui', () => ({
  useToast: () => ({ success: vi.fn(), error: vi.fn(), info: vi.fn() }),
}));

import StepFlowShell, { StepInfoDrawer } from '../../components/shared/StepFlowShell';
import AgentPremiumCalculator from '../../components/agent/AgentPremiumCalculator';
import B2BUnitOrder from '../../components/b2b/B2BUnitOrder';

const ROOT = process.cwd();
const read = (rel: string) => readFileSync(join(ROOT, rel), 'utf8');

describe('StepFlowShell & StepInfoDrawer single-screen primitives', () => {
  it('renders step progress, allows jumping to completed steps, and shows live premium in sticky bar', () => {
    const onBack = vi.fn();
    const onNext = vi.fn();
    const onStepSelect = vi.fn();

    render(
      <StepFlowShell
        intentLabel="Penawaran"
        title="Kendaraan & Harga"
        steps={['Produk', 'Kendaraan', 'Perluasan', 'Ekspor']}
        currentStep={2}
        onBack={onBack}
        onNext={onNext}
        onStepSelect={onStepSelect}
        nextLabel="Lanjut"
        livePremiumLabel="Est. Premi"
        livePremiumValue="Rp 5.400.000"
      >
        <StepInfoDrawer title="Panduan singkat">
          <p>Isi panduan tersembunyi</p>
        </StepInfoDrawer>
      </StepFlowShell>,
    );

    expect(screen.getByText(/Langkah 3\/4/i)).toBeTruthy();
    expect(screen.getByText('Rp 5.400.000')).toBeTruthy();
    // Drawer starts collapsed so it doesn't add vertical scroll
    expect(screen.queryByText('Isi panduan tersembunyi')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Panduan singkat/i }));
    expect(screen.getByText('Isi panduan tersembunyi')).toBeTruthy();

    // Clicking a completed step jumps directly back
    fireEvent.click(screen.getByRole('button', { name: /Produk/i }));
    expect(onStepSelect).toHaveBeenCalledWith(0);

    fireEvent.click(screen.getByRole('button', { name: /Lanjut/i }));
    expect(onNext).toHaveBeenCalledTimes(1);
  });
});

describe('AgentPremiumCalculator — dedicated 1-screen calculator with 1-tap handoff', () => {
  it('calculates OJK premium without requiring client/insurer and hands off prefill to Quote or Buy', () => {
    const onStartQuote = vi.fn();
    const onStartPurchase = vi.fn();

    render(
      <AgentPremiumCalculator
        lang={Language.ID}
        onStartQuote={onStartQuote}
        onStartPurchase={onStartPurchase}
      />,
    );

    // Fill minimal inputs: province + price
    const provSelect = screen.getByLabelText(/Provinsi/i);
    fireEvent.change(provSelect, { target: { value: 'DKI Jakarta' } });
    const priceInput = screen.getByLabelText(/Nilai Pertanggungan|Harga Kendaraan/i);
    fireEvent.change(priceInput, { target: { value: '300000000' } });

    // Live OJK estimate appears immediately
    expect(screen.getAllByText(/Rp /).length).toBeGreaterThan(0);

    // 1-tap handoff to Quick Quote
    fireEvent.click(screen.getByRole('button', { name: /Buat Penawaran/i }));
    expect(onStartQuote).toHaveBeenCalledTimes(1);
    expect(onStartQuote.mock.calls[0][0]).toMatchObject({
      vehicleType: 'CAR',
      province: 'DKI Jakarta',
      price: 300000000,
    });

    // 1-tap handoff to Buy Policy
    fireEvent.click(screen.getByRole('button', { name: /Beli Polis|Beli Langsung/i }));
    expect(onStartPurchase).toHaveBeenCalledTimes(1);
    expect(onStartPurchase.mock.calls[0][0]).toMatchObject({
      vehicleType: 'CAR',
      province: 'DKI Jakarta',
      price: 300000000,
    });
  });
});

describe('B2BUnitOrder — separated Quote/Calculator (2 steps) and Order Unit (5 steps)', () => {
  it('renders 2-step Calculator & Quotation mode without requiring customer/photo fields and supports 1-tap upgrade', () => {
    const onUpgradeToOrder = vi.fn();
    render(
      <B2BUnitOrder
        clientId="cli-1"
        client={{ company_name: 'PT Armada Maju' }}
        onDone={vi.fn()}
        lang={Language.ID}
        mode="quote"
        onUpgradeToOrder={onUpgradeToOrder}
      />,
    );

    expect(screen.getByText(/Langkah 1\/2/i)).toBeTruthy();
    // Customer/photo fields are NOT forced onto Step 1 of Quote mode
    expect(screen.queryByText(/No\. kontrak pembiayaan/i)).toBeNull();

    // Advance to Step 2
    fireEvent.click(screen.getByRole('button', { name: /Lanjut/i }));
    expect(screen.getByText(/Langkah 2\/2/i)).toBeTruthy();

    // 1-tap upgrade to official Order Unit carries entered state
    fireEvent.click(screen.getByRole('button', { name: /Lanjut Jadi Order Resmi/i }));
    expect(onUpgradeToOrder).toHaveBeenCalledTimes(1);
  });

  it('renders 5-step single-screen wizard in Order mode and skips Step 4 for Heavy Equipment', () => {
    render(
      <B2BUnitOrder
        clientId="cli-1"
        client={{ company_name: 'PT Armada Maju' }}
        onDone={vi.fn()}
        lang={Language.ID}
        mode="order"
      />,
    );

    expect(screen.getByText(/Langkah 1\/5/i)).toBeTruthy();
    // Switching to Heavy Equipment automatically removes the vehicle-photo step (4 steps total)
    fireEvent.click(screen.getByRole('button', { name: /Alat Berat/i }));
    expect(screen.getByText(/Langkah 1\/4/i)).toBeTruthy();
  });
});

describe('Architectural separation & zero-regression contracts across Agent & B2B', () => {
  it('AgentQuoteBuilder separates 3 lanes (calculator, quote, buy) and uses StepFlowShell', () => {
    const src = read('components/agent/AgentQuoteBuilder.tsx');
    expect(src).toContain('AgentPremiumCalculator');
    expect(src).toContain('StepFlowShell');
    expect(src).toMatch(/Kalkulator Premi/i);
  });

  it('VehicleUnderwritingWizard splits Insurer selection into its own step and uses StepFlowShell', () => {
    const src = read('components/agent/VehicleUnderwritingWizard.tsx');
    expect(src).toContain('StepFlowShell');
    expect(src).toContain('StepInfoDrawer');
    // Must preserve valid product codes (no MRKBB regression) and strictly cap agent-funded discount
    expect(src).toContain("const typeCode = vehicleType === 'CAR' ? '4' : '2';");
    expect(src).toContain('Math.max(0, Math.min(maxDiscPct, rawPct))');
  });

  it('B2BPortal keeps the premium calculator (new-quote) apart from ordering (new-unit), both behind one door', () => {
    const portal = read('components/b2b/B2BPortal.tsx');
    const pintu = read('components/b2b/menuB2B.ts');
    expect(portal).toContain("'new-quote'");
    expect(pintu).toMatch(/tuju: 'new-unit'.*'Satu kendaraan'/);
    expect(pintu).toMatch(/tuju: 'new-quote'.*'Hitung premi dulu'.*'Lihat harganya dan unduh penawaran, tanpa order'/);
  });
});
