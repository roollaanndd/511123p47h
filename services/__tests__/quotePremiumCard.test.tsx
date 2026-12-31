// Kartu premi di ringkasan penawaran (menggantikan kotak hitam).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import QuotePremiumCard, { type QuotePremiumCardProps } from '../../components/agent/ui/QuotePremiumCard';
import { formatIDR } from '../../components/car-wizard/WizardUI';

afterEach(cleanup);

/** formatIDR memakai spasi tak terputus; Testing Library membacanya sebagai spasi biasa. */
const tampil = (n: number) => formatIDR(n).replace(/\s/g, ' ');

const props: QuotePremiumCardProps = {
  premiumLabel: 'Estimasi premi Toyota Avanza (2023)', meta: ['Calon nasabah', 'Rp 212.800.000'], premium: 5_377_500,
  basePremiumLabel: 'Premi dasar', basePremium: 5_660_526,
  discountAmount: 283_026, discountRate: 5, discountMax: 10,
  discountLabel: 'Diskon untuk nasabah', discountRowLabel: 'Diskon 5%', discountNote: 'Maks 10% · indikatif',
  discountId: 'uji-diskon', onDiscountChange: () => {},
};

describe('Kartu premi di ringkasan penawaran', () => {
  it('menampilkan angka persis seperti yang diterimanya', async () => {
    const { container } = render(<QuotePremiumCard {...props} />);
    await waitFor(() => expect(container.querySelector('.agb-premi__amount > span')?.textContent).toBe(formatIDR(5_377_500)));
    expect(screen.getByText(tampil(5_660_526))).toBeTruthy();
    expect(screen.getByText(`−${tampil(283_026)}`)).toBeTruthy();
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

  it('tanpa diskon, premi dasar tidak diulang di bawah angka yang sama', () => {
    render(<QuotePremiumCard {...props} premium={5_660_526} discountAmount={0} discountRate={0} discountRowLabel="Diskon 0%" />);
    expect(screen.queryByText('Diskon 0%')).toBeNull();
    expect(screen.queryByText('Premi dasar')).toBeNull();
  });

  it('premi dasar yang berbeda selalu terlihat, juga tanpa diskon', () => {
    render(<QuotePremiumCard {...props} discountAmount={0} discountRate={0} />);
    expect(screen.getByText(tampil(5_660_526))).toBeTruthy();
  });

  it('Buat penawaran tidak lagi memakai kotak hitam, dan batas diskonnya tetap dijaga', () => {
    const src = readFileSync(join(process.cwd(), 'components/agent/AgentQuoteBuilder.tsx'), 'utf8');
    expect(src).not.toContain('text-white bg-slate-900');
    expect(src.match(/<QuotePremiumCard/g)).toHaveLength(2);
    expect(src).toContain('Math.min(isVehicleQuickQuote ? discountCapPercent : 15, Math.max(0, Number(raw) || 0))');
    expect(src).toContain('Math.min(15, Math.max(0, Number(raw) || 0))');
  });
});
