// M-08: harga di kartu asuransi harus sama dengan total bayar setelah dipilih.
import { describe, it, expect, vi, afterEach } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import InsurerChoiceList, { type InsurerChoiceRow } from '../../components/agent/purchase/InsurerChoiceList';
import { formatIDR } from '../../components/car-wizard/WizardUI';
import { calcPremium } from '../ojkRates';
import { applyUwLoading } from '../purchaseEligibility';
import { applyInsurerFees } from '../insurerFees';
import { AGENT_APPLICATION_FEE } from '../agentFees';

const addons = { flood: true, earthquake: false, riot: false, tplLimit: 0, paDriver: false, paPassengerSeats: 0 };
const breakdown = applyUwLoading(calcPremium('CAR', 'COMPREHENSIVE', 215_000_000, 2, addons), 0);

const row = (x: Record<string, unknown>): InsurerChoiceRow => ({
  product: {
    id: 'p', insurer_id: 'i', insurer_code: 'OONA', insurer_name: 'OONA', product_type: 'CAR', vehicle_coverage: 'COMPREHENSIVE',
    base_commission_rate: 0.25, max_discount_rate: 0.25, coin_rate: 0, is_active: true, ...x,
  } as never,
  evaluation: { decision: 'ACCEPT', loadingPct: 0, findings: [], survey: 'SURVEY', vehicleAge: 2, minPhotos: 5, unconfigured: false } as never,
  breakdown,
});

describe('InsurerChoiceList: total di kartu', () => {
  afterEach(cleanup);
  it.each([
    ['biaya diatur sama dengan bawaan', { policy_cost: 50_000, stamp_duty: 10_000 }],
    ['biaya polis khusus asuransi', { policy_cost: 45_000, stamp_duty: 10_000 }],
    ['biaya tidak diatur', { policy_cost: null, stamp_duty: null }],
    ['asuransi tanpa biaya', { policy_cost: 0, stamp_duty: 0 }],
  ])('%s', (_name, fees) => {
    const r = row(fees);
    render(
      <InsurerChoiceList rows={[r]} loading={false} error={false} selectedId={null} onSelect={vi.fn()} onRetry={vi.fn()} contextLabel="x" />,
    );
    // Rumus yang sama dengan bilah bawah wizard (agentPricing.payable tanpa
    // diskon dan ongkos kirim), jadi sama dengan tagihan server.
    const payable = applyInsurerFees(breakdown, r.product).total + AGENT_APPLICATION_FEE;
    expect(screen.getByText(formatIDR(payable).replace(/\s/g, ' '))).toBeTruthy();
  });
});
