// b2bFuturisticUiCraft.test.tsx — regression & craft verification suite for
// the B2B futuristic insurer picker and B2B-wide UI/UX craft system.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { Language } from '../../types';
import type { SpInsurer } from '../supabaseService';
import { B2BInsurerPicker } from '../../components/b2b/B2BInsurerPicker';
import { B2BIconSwap, B2B_ICON_STROKE } from '../../components/b2b/dashboard/ui';

const ROOT = process.cwd();
const readSource = (rel: string) => readFileSync(join(ROOT, rel), 'utf8');

const SAMPLE_INSURERS: SpInsurer[] = [
  {
    id: 'ins-aca',
    code: 'ACA',
    name: 'Asuransi Central Asia',
    description: 'Jaringan bengkel rekanan nasional dengan SLA klaim armada korporat cepat.',
    is_active: true,
    logo_url: 'https://cdn.example.test/aca-logo.png',
    accent_color: '#4338ca',
    icon: 'shield-check',
    sort_order: 1,
    featured: true,
    highlight_bullets: [
      'SLA persetujuan klaim armada ≤ 24 jam',
      'Jaringan 450+ bengkel rekanan nasional',
      'Dukungan polis induk & endorsement cepat',
    ],
  },
  {
    id: 'ins-asw',
    code: 'ASW',
    name: 'Asuransi Wahana Tata',
    description: 'Perlindungan komprehensif untuk kendaraan operasional & alat berat.',
    is_active: true,
    logo_url: 'https://cdn.example.test/asw-logo.png',
    accent_color: '#059669',
    icon: 'award',
    sort_order: 2,
    featured: false,
    highlight_bullets: ['Tarif kompetitif armada > 10 unit'],
  },
  {
    id: 'ins-tug',
    code: 'TUG',
    name: 'Tugu Pratama Indonesia',
    description: 'Spesialis korporasi energi, logistik, dan armada tambang.',
    is_active: true,
    logo_url: '',
    accent_color: '#0891b2',
    icon: 'building',
    sort_order: 3,
    featured: false,
    highlight_bullets: ['Kapasitas risiko besar & alat berat'],
  },
  {
    id: 'ins-sin',
    code: 'SMR',
    name: 'Sinarmas Insurance',
    description: 'Cakupan merata hingga daerah dengan layanan derek 24/7.',
    is_active: true,
    logo_url: 'https://cdn.example.test/sinarmas.png',
    accent_color: '#e11d48',
    icon: 'sparkles',
    sort_order: 4,
    featured: false,
    highlight_bullets: ['Derek 24/7 & call center korporat'],
  },
];

describe('B2BInsurerPicker — futuristic & informative insurer selection', () => {
  it('renders shimmering skeleton cards while active insurers are loading', () => {
    render(
      <B2BInsurerPicker
        insurers={[]}
        selectedId=""
        onSelect={vi.fn()}
        lang={Language.ID}
        loading
      />,
    );
    expect(screen.getByTestId('b2b-insurer-skeleton')).toBeTruthy();
    expect(screen.getByText(/Menyelaraskan mitra asuransi aktif/i)).toBeTruthy();
  });

  it('displays informative metadata: logo with multiply blend, code, featured badge, PDF readiness, description, and highlight bullets', () => {
    render(
      <B2BInsurerPicker
        insurers={SAMPLE_INSURERS}
        selectedId=""
        onSelect={vi.fn()}
        lang={Language.ID}
      />,
    );

    // Partner telemetry summary
    expect(screen.getByText(/4 mitra aktif · 3 siap PDF berlogo/i)).toBeTruthy();

    // Informative fields
    expect(screen.getByText('Asuransi Central Asia')).toBeTruthy();
    expect(screen.getByText('ACA')).toBeTruthy();
    expect(screen.getByText('SLA persetujuan klaim armada ≤ 24 jam')).toBeTruthy();
    expect(screen.getByText(/Logo Belum Ada/i)).toBeTruthy();

    // Multiply blending applied on official insurer logo
    const logo = screen.getByAltText('Logo Asuransi Central Asia');
    expect(logo.className).toContain('b2b-blend-logo');
  });

  it('selects and clears an insurer with aria-pressed and live telemetry banner', async () => {
    const onSelect = vi.fn();
    const { rerender } = render(
      <B2BInsurerPicker
        insurers={SAMPLE_INSURERS}
        selectedId=""
        onSelect={onSelect}
        lang={Language.ID}
      />,
    );

    const acaBtn = screen.getByRole('button', { name: /Asuransi Central Asia/i });
    expect(acaBtn.getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(acaBtn);
    expect(onSelect).toHaveBeenCalledWith('ins-aca');

    // Rerender with ACA selected
    rerender(
      <B2BInsurerPicker
        insurers={SAMPLE_INSURERS}
        selectedId="ins-aca"
        onSelect={onSelect}
        lang={Language.ID}
      />,
    );
    expect(screen.getByRole('button', { name: /Asuransi Central Asia/i }).getAttribute('aria-pressed')).toBe('true');
    expect(await screen.findByText(/Logo resmi penanggung terverifikasi/i)).toBeTruthy();

    // Clear via header pill (waits for AnimatePresence mode="wait" swap)
    fireEvent.click(await screen.findByLabelText(/Lepas pilihan asuransi/i));
    expect(onSelect).toHaveBeenCalledWith('');

    // Selecting insurer without logo shows amber warning clearly
    rerender(
      <B2BInsurerPicker
        insurers={SAMPLE_INSURERS}
        selectedId="ins-tug"
        onSelect={onSelect}
        lang={Language.ID}
      />,
    );
    expect(await screen.findByText(/Logo resmi penanggung belum tersedia/i)).toBeTruthy();
  });

  it('supports filtering by PDF-ready partners and searching by code/name', () => {
    render(
      <B2BInsurerPicker
        insurers={SAMPLE_INSURERS}
        selectedId=""
        onSelect={vi.fn()}
        lang={Language.ID}
      />,
    );

    // Search by code
    const search = screen.getByLabelText(/Cari perusahaan asuransi/i);
    fireEvent.change(search, { target: { value: 'ASW' } });
    expect(screen.getByText('Asuransi Wahana Tata')).toBeTruthy();
    expect(screen.queryByText('Asuransi Central Asia')).toBeNull();

    // Clear search and filter PDF ready (excludes TUG which has no logo)
    fireEvent.change(search, { target: { value: '' } });
    fireEvent.click(screen.getByRole('tab', { name: /Siap PDF/i }));
    expect(screen.getByText('Asuransi Central Asia')).toBeTruthy();
    expect(screen.queryByText('Tugu Pratama Indonesia')).toBeNull();
  });
});

describe('B2BIconSwap — blurred icon morph primitive', () => {
  it('swaps rendered icon cleanly when swapKey changes and exports calibrated stroke weight', async () => {
    expect(B2B_ICON_STROKE).toBe(1.75);
    const { rerender } = render(
      <B2BIconSwap swapKey="moon">
        <span data-testid="icon-moon">M</span>
      </B2BIconSwap>,
    );
    expect(screen.getByTestId('icon-moon')).toBeTruthy();

    rerender(
      <B2BIconSwap swapKey="sun">
        <span data-testid="icon-sun">S</span>
      </B2BIconSwap>,
    );
    expect(await screen.findByTestId('icon-sun')).toBeTruthy();
  });
});

describe('B2B Craft Design System — CSS & cross-app wiring contracts', () => {
  const craftCss = readSource('src/styles/b2b-craft.css');

  it('implements OKLCH palettes, concentric radii, alpha borders, matched icon stroke, masked edges, multiply blending, 100dvh, and reduced-motion guards', () => {
    expect(craftCss).toContain('@supports (color: oklch(0% 0 0))');
    expect(craftCss).toContain('oklch(');
    expect(craftCss).toContain('calc(var(--b2b-r-card) - var(--b2b-r-pad))');
    expect(craftCss).toContain('--b2b-border-alpha:');
    expect(craftCss).toContain('--b2b-icon-stroke: 1.75;');
    expect(craftCss).toContain('mask-image: linear-gradient(');
    expect(craftCss).toContain('mix-blend-mode: multiply;');
    expect(craftCss).toContain('100dvh');
    expect(craftCss).toContain('@media (prefers-reduced-motion: reduce)');
  });

  it('wires B2BInsurerPicker into both B2BUnitOrder and B2BBulkImport', () => {
    const unitOrder = readSource('components/b2b/B2BUnitOrder.tsx');
    const bulkImport = readSource('components/b2b/B2BBulkImport.tsx');
    expect(unitOrder).toContain('<B2BInsurerPicker');
    expect(bulkImport).toContain('<B2BInsurerPicker');
  });

  it('wires b2b-craft.css, dynamic viewport, blurred icon swaps, and skeleton loading across B2B apps', () => {
    const portal = readSource('components/b2b/B2BPortal.tsx');
    const ui = readSource('components/b2b/dashboard/ui.tsx');
    expect(portal).toContain("import '../../src/styles/b2b-craft.css'");
    expect(portal).toContain('b2b-dvh-min');
    expect(portal).toContain('<B2BListSkeleton');
    expect(ui).toContain('export const B2BIconSwap');
    expect(ui).toContain('b2b-dvh-full');
    expect(ui).toContain('b2b-mask-y');
    expect(ui).toContain('b2b-mask-x');
    expect(ui).toContain('b2b-mask-r');

    expect(readSource('components/b2b/B2BPayments.tsx')).toContain('<B2BListSkeleton');
    expect(readSource('components/b2b/B2BAuditLog.tsx')).toContain('<B2BListSkeleton');
    expect(readSource('components/b2b/B2BDocuments.tsx')).toContain('<B2BCardGridSkeleton');
    expect(readSource('components/b2b/B2BFleetCalendar.tsx')).toContain('<B2BListSkeleton');
    expect(readSource('components/b2b/B2BProfile.tsx')).toContain('<B2BPageSkeleton');
    expect(readSource('components/b2b/B2BBulkBatches.tsx')).toContain('<B2BListSkeleton');
  });
});
