import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import fs from 'node:fs';
import path from 'node:path';
import { Language } from '../../types';
import { getProducts, SITE_ICON_STROKE } from '../../src/pages/site/siteKit';
import SiteLayout from '../../src/pages/site/SiteLayout';
import PremiumCalcWidget from '../../src/pages/site/PremiumCalcWidget';
import BlogPage from '../../src/pages/BlogPage';

vi.mock('../supabaseService', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../supabaseService')>();
  return {
    ...actual,
    fetchWebsiteSection: vi.fn().mockResolvedValue(null),
    supabase: {
      from: () => ({
        select: () => ({
          eq: () => ({
            order: () => ({
              order: async () => ({
                data: [
                  { name: 'Zurich Asuransi Indonesia', logo_url: 'https://example.com/zurich.png', featured: true, accent_color: '#2563eb' },
                  { name: 'Tugu Insurance', logo_url: null, featured: false, accent_color: '#16a34a' },
                ],
                error: null,
              }),
            }),
          }),
        }),
      }),
    },
  };
});

const ROOT = process.cwd();
const readRepoFile = (rel: string) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

describe('Marketing Website Refinement — Craft System, Unified Shell & Compliance', () => {
  beforeEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('site-craft.css defines OKLCH Day/Night palettes, concentric radii, alpha borders, matched icon stroke, masked edges, multiply blending, 100dvh, and reduced motion scoped to .sp-site-root', () => {
    const css = readRepoFile('src/styles/site-craft.css');
    expect(css).toContain('.sp-site-root');
    expect(css).toContain('.sp-site-root.is-dark');
    expect(css).toContain('oklch(');
    expect(css).toContain('calc(var(--site-r-card) - var(--site-r-pad))');
    expect(css).toMatch(/oklch\([^)]*\/\s*0\.\d+\)/);
    expect(css).toContain('--site-icon-stroke: 1.75');
    expect(css).toContain('mask-image:');
    expect(css).toContain('mix-blend-mode: multiply');
    expect(css).toContain('100dvh');
    expect(css).toContain('prefers-reduced-motion: reduce');
    expect(SITE_ICON_STROKE).toBe(1.75);
  });

  it('all 9 public marketing pages render inside unified SiteLayout and preserve background videos', () => {
    const pages = [
      'src/pages/HomePage.tsx',
      'src/pages/ProductsPage.tsx',
      'src/pages/ProductInfoPage.tsx',
      'src/pages/PremiumCalculatorPage.tsx',
      'src/pages/AITechPage.tsx',
      'src/pages/HowItWorksPage.tsx',
      'src/pages/AboutPage.tsx',
      'src/pages/ContactPage.tsx',
      'src/pages/BlogPage.tsx',
    ];
    for (const file of pages) {
      const src = readRepoFile(file);
      expect(src, `${file} must render inside SiteLayout`).toContain('<SiteLayout');
      expect(src, `${file} must preserve bgVideo`).toContain('bgVideo=');
    }
  });

  it('PremiumCalcWidget and PremiumCalculatorPage both use canonical services/ojkRates (zero duplicate rate tables)', () => {
    const widgetSrc = readRepoFile('src/pages/site/PremiumCalcWidget.tsx');
    const pageSrc = readRepoFile('src/pages/PremiumCalculatorPage.tsx');

    expect(widgetSrc).toContain("services/ojkRates");
    expect(pageSrc).toContain("services/ojkRates");
    expect(widgetSrc).not.toMatch(/const\s+OJK_MIN\s*=/);
    expect(pageSrc).not.toMatch(/const\s+OJK_RATES\s*=/);
  });

  it('contains zero unverified insurer count claims (18+ insurer / 40+ produk / 10+ insurer) across marketing pages', () => {
    const checkedFiles = [
      'src/pages/HomePage.tsx',
      'src/pages/ProductsPage.tsx',
      'src/pages/site/siteKit.tsx',
      'src/pages/BlogPage.tsx',
      'src/pages/AboutPage.tsx',
    ];
    for (const file of checkedFiles) {
      const src = readRepoFile(file);
      expect(src, `${file} must not claim 18 insurer`).not.toMatch(/18\+?\s*(mitra\s*)?(trusted\s*)?insurer/i);
      expect(src, `${file} must not claim 40+ produk`).not.toMatch(/40\+\s*(produk|products)/i);
      expect(src, `${file} must not claim 10+ insurer`).not.toMatch(/10\+\s*insurer/i);
    }
  });

  it('SiteLayout navbar provides dedicated Portal taskbar dropdown (B2B, Mitra, Admin) and Day/Night toggle', async () => {
    const setDarkMode = vi.fn();
    const navigate = vi.fn();

    render(
      <SiteLayout
        active="products"
        bgVideo="/bg1.mp4"
        lang={Language.ID}
        setLang={vi.fn()}
        darkMode={false}
        setDarkMode={setDarkMode}
        navigate={navigate}
        onSignIn={vi.fn()}
      >
        <div>Konten Uji</div>
      </SiteLayout>,
    );

    // Day/Night toggle switches theme
    const themeBtn = screen.getByRole('button', { name: /Beralih ke mode gelap/i });
    fireEvent.click(themeBtn);
    expect(setDarkMode).toHaveBeenCalledWith(true);

    // Dedicated Portal dropdown in taskbar opens B2B, Program Mitra, Admin Console
    const portalBtn = screen.getByRole('button', { name: /^Portal$/i });
    fireEvent.click(portalBtn);

    const b2bItem = await screen.findByRole('menuitem', { name: /Portal B2B/i });
    expect(screen.getByRole('menuitem', { name: /Program Mitra/i })).toBeTruthy();
    expect(screen.getByRole('menuitem', { name: /Admin Console/i })).toBeTruthy();

    fireEvent.click(b2bItem);
    expect(navigate).toHaveBeenCalledWith('/b2bapps');
  });

  it('getProducts returns English copy when lang is EN and Indonesian copy when ID', () => {
    const idProducts = getProducts(Language.ID);
    const enProducts = getProducts(Language.EN);
    expect(idProducts[0].name).toBe('Asuransi Kendaraan');
    expect(enProducts[0].name).toBe('Car Insurance');
    expect(enProducts.length).toBe(idProducts.length);
  });

  it('PremiumCalcWidget updates live estimate when toggling optional riders', () => {
    render(
      <PremiumCalcWidget
        lang={Language.ID}
        darkMode={false}
        onSignIn={vi.fn()}
        onDetail={vi.fn()}
      />,
    );

    const floodBtn = screen.getByRole('button', { name: /Banjir & Topan/i });
    expect(floodBtn.getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(floodBtn);
    expect(floodBtn.getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByText(/\+Rp.*perluasan/i)).toBeTruthy();
  });

  it('BlogPage filters articles via category pills and search inside SiteLayout', () => {
    render(
      <BlogPage
        lang={Language.ID}
        setLang={vi.fn()}
        darkMode={false}
        setDarkMode={vi.fn()}
        onBack={vi.fn()}
        onSignIn={vi.fn()}
        navigate={vi.fn()}
      />,
    );

    const searchInput = screen.getByPlaceholderText(/Cari artikel/i);
    fireEvent.change(searchInput, { target: { value: 'Perjalanan' } });
    expect(screen.getByText(/Tips Memilih Asuransi Perjalanan/i)).toBeTruthy();
    expect(screen.queryByText(/Asuransi All Risk vs TLO/i)).toBeNull();
  });
});
