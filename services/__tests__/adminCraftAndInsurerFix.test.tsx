import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import fs from 'node:fs';
import path from 'node:path';
import {
  DEFAULT_PLATFORM_CONTROL,
  SP_PLATFORM_CONTROL_UPDATED,
  broadcastDismissKey,
  clearPlatformControlCache,
  isBroadcastActiveFor,
  parsePlatformControlRow,
  sanitizePlatformCtaUrl,
  type PlatformBroadcastConfig,
} from '../platformControl';
import PlatformBroadcastBanner from '../../components/shared/PlatformBroadcastBanner';
import { AdminIconSwap, ADMIN_ICON_STROKE } from '../../components/admin/dashboard/ui';
import { Bell, BellRing } from 'lucide-react';

const { callGatewayMock, fetchWebsiteSectionMock, toastErrorMock, toastSuccessMock, insurersStore } = vi.hoisted(() => ({
  callGatewayMock: vi.fn(),
  fetchWebsiteSectionMock: vi.fn(),
  toastErrorMock: vi.fn(),
  toastSuccessMock: vi.fn(),
  insurersStore: { rows: [] as any[] },
}));

vi.mock('../website', () => ({
  fetchWebsiteSection: fetchWebsiteSectionMock,
  upsertWebsiteSection: vi.fn(),
}));

vi.mock('../../components/ui', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../components/ui')>();
  return {
    ...actual,
    useConfirmDialog: () => vi.fn().mockResolvedValue(true),
    useToast: () => ({
      error: toastErrorMock,
      success: toastSuccessMock,
      info: vi.fn(),
      warning: vi.fn(),
    }),
  };
});

vi.mock('../supabaseService', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../supabaseService')>();
  return {
    ...actual,
    callGateway: callGatewayMock,
    supabase: {
      from: (table: string) => ({
        select: () => ({
          order: () => ({
            order: async () => ({
              data: table === 'sp_insurers' ? [...insurersStore.rows] : [],
              error: null,
            }),
          }),
          eq: () => ({
            order: async () => ({ data: [], error: null }),
          }),
        }),
      }),
      storage: {
        from: () => ({
          upload: vi.fn().mockResolvedValue({ error: null }),
          getPublicUrl: vi.fn().mockReturnValue({ data: { publicUrl: 'https://example.com/logo.png' } }),
        }),
      },
    },
  };
});

import InsurerAdmin from '../../components/admin/InsurerAdmin';

const ROOT = process.cwd();
const readRepoFile = (rel: string) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

describe('Admin Insurer Edit Bug Fix (data-gateway + InsurerAdmin)', () => {
  beforeEach(() => {
    cleanup();
    vi.clearAllMocks();
    clearPlatformControlCache();
    sessionStorage.clear();
  });

  it('data-gateway admin_update_insurer never writes non-existent updated_at column and handles 404/audit', () => {
    const src = readRepoFile('supabase/functions/data-gateway/actions/insurers.ts');
    const updateBlockStart = src.indexOf("case 'admin_update_insurer':");
    const updateBlockEnd = src.indexOf("case 'admin_delete_insurer':");
    expect(updateBlockStart).toBeGreaterThan(-1);
    expect(updateBlockEnd).toBeGreaterThan(updateBlockStart);
    const updateBlock = src.slice(updateBlockStart, updateBlockEnd);

    // Regression guard: sp_insurers has no updated_at column
    expect(updateBlock).not.toMatch(/updates\s*=\s*\{[^}]*updated_at/);
    expect(updateBlock).not.toMatch(/updates\.updated_at/);
    expect(updateBlock).toContain("if (!data) return json({ error: 'Perusahaan asuransi tidak ditemukan', code: 'NOT_FOUND' }, 404)");
    expect(updateBlock).toContain("INSURER_UPDATED");
  });

  it('data-gateway admin_save_insurer_product validates and persists ojk_rate_band', () => {
    const src = readRepoFile('supabase/functions/data-gateway/actions/insurers.ts');
    const saveStart = src.indexOf("case 'admin_save_insurer_product':");
    const saveEnd = src.indexOf("case 'admin_delete_insurer_product':");
    expect(saveStart).toBeGreaterThan(-1);
    const saveBlock = src.slice(saveStart, saveEnd);

    expect(saveBlock).toContain('ojk_rate_band');
    expect(saveBlock).toContain("['MIN', 'MID', 'MAX']");
  });

  it('InsurerAdmin surfaces gateway error toast and keeps edit modal open instead of silently failing', async () => {
    insurersStore.rows = [{
      id: 'ins-1',
      name: 'Asuransi Lama',
      code: 'LAMA',
      description: 'Deskripsi lama',
      is_active: true,
      admin_name: 'Admin A',
      admin_email: 'a@example.com',
      pic_name: 'PIC A',
      pic_email: 'pic@example.com',
      pic_phone: '08123456789',
      logo_url: null,
      accent_color: '#10b981',
      icon: 'building',
      sort_order: 1,
      featured: false,
      highlight_bullets: ['Klaim cepat'],
    }];

    callGatewayMock.mockImplementation(async (action: string) => {
      if (action === 'admin_update_insurer') {
        return { data: null, error: 'Database column error simulated' };
      }
      return { data: [], error: null };
    });

    render(<InsurerAdmin />);

    await screen.findByText('Asuransi Lama');

    // Open Edit modal
    fireEvent.click(screen.getByRole('button', { name: /^Edit$/i }));
    const nameInput = await screen.findByDisplayValue('Asuransi Lama');
    fireEvent.change(nameInput, { target: { value: 'Asuransi Baru' } });

    // Submit save
    fireEvent.click(screen.getByRole('button', { name: /Simpan/i }));

    await waitFor(() => {
      expect(toastErrorMock).toHaveBeenCalledWith(expect.stringContaining('Database column error simulated'));
    });

    // Modal stays open with user's edited value preserved
    expect(screen.getByDisplayValue('Asuransi Baru')).toBeTruthy();
  });

  it('InsurerAdmin shows success toast, closes modal, and refreshes list when edit succeeds', async () => {
    insurersStore.rows = [{
      id: 'ins-1',
      name: 'Asuransi Lama',
      code: 'LAMA',
      description: 'Deskripsi',
      is_active: true,
      admin_name: '',
      admin_email: '',
      pic_name: '',
      pic_email: '',
      pic_phone: '',
      logo_url: null,
      accent_color: '#10b981',
      icon: 'building',
      sort_order: 1,
      featured: false,
      highlight_bullets: [],
    }];

    callGatewayMock.mockImplementation(async (action: string, params: any) => {
      if (action === 'admin_update_insurer') {
        insurersStore.rows = [{ ...insurersStore.rows[0], name: params.name }];
        return { data: { id: 'ins-1', name: params.name }, error: null };
      }
      return { data: [], error: null };
    });

    render(<InsurerAdmin />);
    await screen.findByText('Asuransi Lama');

    fireEvent.click(screen.getByRole('button', { name: /^Edit$/i }));
    const nameInput = await screen.findByDisplayValue('Asuransi Lama');
    fireEvent.change(nameInput, { target: { value: 'Asuransi Terupdate' } });
    fireEvent.click(screen.getByRole('button', { name: /Simpan/i }));

    await waitFor(() => {
      expect(toastSuccessMock).toHaveBeenCalled();
    });
    await screen.findByText('Asuransi Terupdate');
  });
});

describe('Cross-Platform Broadcast & Operational Controls', () => {
  beforeEach(() => {
    cleanup();
    vi.clearAllMocks();
    clearPlatformControlCache();
    sessionStorage.clear();
  });

  it('sanitizePlatformCtaUrl allows https and safe relative paths, rejects unsafe protocols', () => {
    expect(sanitizePlatformCtaUrl('https://surepath.id/promo')).toBe('https://surepath.id/promo');
    expect(sanitizePlatformCtaUrl('/products')).toBe('/products');
    expect(sanitizePlatformCtaUrl('javascript:alert(1)')).toBeNull();
    expect(sanitizePlatformCtaUrl('data:text/html,<script>alert(1)</script>')).toBeNull();
    expect(sanitizePlatformCtaUrl('//evil.example/phish')).toBeNull();
    expect(sanitizePlatformCtaUrl('http://evil.example/phish')).toBeNull();
  });

  it('isBroadcastActiveFor enforces enabled flag, target portal, content, and expiry', () => {
    const base: PlatformBroadcastConfig = {
      ...DEFAULT_PLATFORM_CONTROL,
      enabled: true,
      tone: 'promo',
      title: 'Promo Akhir Tahun',
      message: 'Diskon 15% polis kendaraan.',
      targets: ['customer', 'agent'],
      expiresAt: '2026-12-31T23:59:59Z',
    };

    const beforeExpiry = new Date('2026-12-01T00:00:00Z').getTime();
    const afterExpiry = new Date('2027-01-02T00:00:00Z').getTime();

    expect(isBroadcastActiveFor(base, 'customer', beforeExpiry)).toBe(true);
    expect(isBroadcastActiveFor(base, 'agent', beforeExpiry)).toBe(true);
    expect(isBroadcastActiveFor(base, 'b2b', beforeExpiry)).toBe(false);
    expect(isBroadcastActiveFor(base, 'customer', afterExpiry)).toBe(false);
    expect(isBroadcastActiveFor({ ...base, enabled: false }, 'customer', beforeExpiry)).toBe(false);
  });

  it('parsePlatformControlRow normalizes sp_website_config rows and operational switches', () => {
    const parsed = parsePlatformControlRow({
      is_visible: true,
      headline: 'Maintenance',
      subtitle: 'Pukul 23:00 WIB',
      cta_text: 'Detail',
      updated_at: '2026-12-05T00:00:00Z',
      extra_json: {
        tone: 'maintenance',
        cta_url: 'javascript:evil()',
        targets: ['b2b', 'invalid_portal', 'agent'],
        controls: {
          pathyEnabled: false,
          checkoutMaintenance: true,
          checkoutMaintenanceNote: 'Tunda checkout sementara',
          supportHotline: '+628111222333',
        },
      },
    });

    expect(parsed.enabled).toBe(true);
    expect(parsed.tone).toBe('maintenance');
    expect(parsed.ctaUrl).toBe(''); // unsafe URL stripped
    expect(parsed.targets).toEqual(['b2b', 'agent']);
    expect(parsed.controls.pathyEnabled).toBe(false);
    expect(parsed.controls.checkoutMaintenance).toBe(true);
    expect(parsed.controls.supportHotline).toBe('+628111222333');
    expect(broadcastDismissKey(parsed)).toContain('2026-12-05T00:00:00Z');
  });

  it('PlatformBroadcastBanner renders zero DOM nodes when inactive and displays + dismisses when active', async () => {
    fetchWebsiteSectionMock.mockResolvedValueOnce(null);
    const { container } = render(
      <PlatformBroadcastBanner target="website" wrapperClassName="pt-20" />,
    );

    await waitFor(() => {
      expect(fetchWebsiteSectionMock).toHaveBeenCalled();
    });
    expect(container.firstChild).toBeNull();

    // Live cross-platform update event activates broadcast for website
    const activeCfg: PlatformBroadcastConfig = {
      ...DEFAULT_PLATFORM_CONTROL,
      enabled: true,
      tone: 'promo',
      title: 'Siaran Langsung',
      message: 'Pembaruan sistem selesai.',
      ctaLabel: 'Lihat Produk',
      ctaUrl: '/products',
      targets: ['website', 'b2b'],
      updatedAt: '2026-12-05T04:00:00Z',
    };

    window.dispatchEvent(new CustomEvent(SP_PLATFORM_CONTROL_UPDATED, { detail: activeCfg }));

    const banner = await screen.findByTestId('platform-broadcast-website');
    expect(banner.textContent).toContain('Siaran Langsung');
    expect(banner.textContent).toContain('Lihat Produk');

    // Dismiss hides banner
    fireEvent.click(screen.getByRole('button', { name: /Tutup pengumuman/i }));
    await waitFor(() => {
      expect(screen.queryByTestId('platform-broadcast-website')).toBeNull();
    });
  });

  it('PlatformBroadcastBanner shows checkout maintenance notice on ordering portals', async () => {
    fetchWebsiteSectionMock.mockResolvedValueOnce({
      is_visible: false,
      headline: '',
      subtitle: '',
      extra_json: {
        controls: {
          pathyEnabled: true,
          checkoutMaintenance: true,
          checkoutMaintenanceNote: 'Cut-off penerbitan polis sampai 23:30 WIB.',
          supportHotline: '+628111000222',
        },
      },
    });

    render(<PlatformBroadcastBanner target="b2b" />);
    const banner = await screen.findByTestId('platform-broadcast-b2b');
    expect(banner.textContent).toContain('Cut-off penerbitan polis sampai 23:30 WIB.');
    expect(banner.textContent).toContain('+628111000222');
  });
});

describe('Admin Dashboard UI Craft System & Cross-Platform Wiring', () => {
  it('admin-craft.css provides OKLCH palettes, concentric radii, alpha borders, matched icon stroke, masked edges, multiply blending, 100dvh, and reduced motion', () => {
    const css = readRepoFile('src/styles/admin-craft.css');
    expect(css).toContain('oklch(');
    expect(css).toContain('calc(var(--adm-r-card) - var(--adm-r-pad))');
    expect(css).toContain('calc(var(--adm-r-shell) - var(--adm-r-pad))');
    expect(css).toMatch(/oklch\([^)]*\/\s*0\.\d+\)/);
    expect(css).toContain('--adm-icon-stroke: 1.75');
    expect(css).toContain('mask-image:');
    expect(css).toContain('mix-blend-mode: multiply');
    expect(css).toContain('100dvh');
    expect(css).toContain('prefers-reduced-motion: reduce');
  });

  it('AdminIconSwap renders swapped icons with matched weight 1.75', async () => {
    expect(ADMIN_ICON_STROKE).toBe(1.75);
    const { rerender } = render(
      <AdminIconSwap swapKey="idle">
        <Bell data-testid="icon-idle" size={16} strokeWidth={ADMIN_ICON_STROKE} />
      </AdminIconSwap>,
    );
    expect(await screen.findByTestId('icon-idle')).toBeTruthy();

    rerender(
      <AdminIconSwap swapKey="active">
        <BellRing data-testid="icon-active" size={16} strokeWidth={ADMIN_ICON_STROKE} />
      </AdminIconSwap>,
    );
    expect(await screen.findByTestId('icon-active')).toBeTruthy();
  });

  it('all 6 platform surfaces mount PlatformBroadcastBanner and PathyChat respects pathyEnabled', () => {
    const mounts: Array<[string, string]> = [
      ['components/b2b/B2BPortal.tsx', 'target="b2b"'],
      ['components/agent/AgentPortal.tsx', 'target="agent"'],
      ['components/customer/CustomerPortal.tsx', 'target="customer"'],
      ['components/operator/OperatorPortal.tsx', 'target="operator"'],
      ['components/insurer/InsurerPortal.tsx', 'target="insurer"'],
      ['src/pages/site/SiteLayout.tsx', 'target="website"'],
    ];
    for (const [file, marker] of mounts) {
      const content = readRepoFile(file);
      expect(content, `${file} should mount PlatformBroadcastBanner`).toContain('PlatformBroadcastBanner');
      expect(content, `${file} should target ${marker}`).toContain(marker);
    }

    const pathy = readRepoFile('components/shared/PathyChat.tsx');
    expect(pathy).toContain('usePlatformControl');
    expect(pathy).toContain('platformControl.controls.pathyEnabled');
  });
});
