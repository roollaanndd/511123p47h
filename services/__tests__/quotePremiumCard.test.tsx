// Kartu premi di ringkasan penawaran (menggantikan kotak hitam).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import QuotePremiumCard, { type QuotePremiumCardProps } from '../../components/agent/ui/QuotePremiumCard';
import { formatIDR } from '../../components/car-wizard/WizardUI';

afterEach(cleanup);

const props: QuotePremiumCardProps = {
  subject: 'Toyota Avanza (2023)', meta: 'Calon nasabah',
  premiumLabel: 'Estimasi premi setahun', premium: 5_377_500,
  basePremiumLabel: 'Premi dasar', basePremium: 5_660_526,
  discountAmount: 283_026, discountRate: 5, discountMax: 10,
  discountLabel: 'Diskon untuk nasabah', discountRowLabel: 'Diskon 5%', discountNote: 'Maks 10% · indikatif',
  discountId: 'uji-diskon', onDiscountChange: () => {},
};

describe('Kartu premi di ringkasan penawaran', () => {
  it('menampilkan angka persis seperti yang diterimanya', async () => {
    const { container } = render(<QuotePremiumCard {...props} />);
    await waitFor(() => expect(container.querySelector('.agb-premi__amount')?.textContent).toBe(formatIDR(5_377_500)));
    expect(screen.getByText(formatIDR(5_660_526))).toBeTruthy();
    expect(screen.getByText(`−${formatIDR(283_026)}`)).toBeTruthy();
  });

  it('kolom diskon berlabel, berketerangan, dan meneruskan isian apa adanya', () => {
    const onDiscountChange = vi.fn();
    render(<QuotePremiumCard {...props} onDiscountChange={onDiscountChange} />);
    const input = screen.getByLabelText('Diskon untuk nasabah') as HTMLInputElement;
    expect(input.max).toBe('10');
    expect(document.getElementById(input.getAttribute('aria-describedby') ?? '')?.textContent).toBe('Maks 10% · indikatif');
    fireEvent.change(input, { target: { value: '7.5' } });
    expect(onDiscountChange).toHaveBeenCalledWith('7.5');
  });

  it('baris diskon hilang selama belum ada diskon', () => {
    render(<QuotePremiumCard {...props} discountAmount={0} discountRate={0} discountRowLabel="Diskon 0%" />);
    expect(screen.queryByText('Diskon 0%')).toBeNull();
  });

  it('Buat penawaran tidak lagi memakai kotak hitam, dan batas diskonnya tetap dijaga', () => {
    const src = readFileSync(join(process.cwd(), 'components/agent/AgentQuoteBuilder.tsx'), 'utf8');
    expect(src).not.toContain('text-white bg-slate-900');
    expect(src.match(/<QuotePremiumCard/g)).toHaveLength(2);
    expect(src).toContain('Math.min(isVehicleQuickQuote ? discountCapPercent : 15, Math.max(0, Number(raw) || 0))');
    expect(src).toContain('Math.min(15, Math.max(0, Number(raw) || 0))');
  });
});
