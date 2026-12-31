import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor, act } from '@testing-library/react';
import { Language } from '../../types';

const mockIconMap: Record<string, string> = {};
const mockListeners = new Set<(icons: Record<string, string>) => void>();

vi.mock('../supabaseService', () => ({
  fetchWebsiteSection: vi.fn(async () => null),
  upsertWebsiteSection: vi.fn(async () => true),
  uploadPortalIcon: vi.fn(async () => 'https://cdn.example.test/icon.png'),
}));

vi.mock('../portalIcons', () => ({
  getPortalIconMap: vi.fn(async () => ({ ...mockIconMap })),
  subscribePortalIcons: vi.fn((listener: (icons: Record<string, string>) => void) => {
    mockListeners.add(listener);
    listener({ ...mockIconMap });
    return () => { mockListeners.delete(listener); };
  }),
  savePortalIcon: vi.fn(async () => ({ ...mockIconMap })),
  removePortalIcon: vi.fn(async () => ({ ...mockIconMap })),
}));

vi.mock('../../components/agent/AgentPromoBanner', () => ({
  default: () => <div data-testid="mock-promo" />,
}));

vi.mock('../../components/agent/AgentToday', () => ({
  default: () => <div data-testid="mock-renewals" />,
}));

import OnboardingFlow from '../../components/OnboardingFlow';
import AgIcon, { AG_ICON_MANAGED_ID } from '../../components/agent/ui/AgIcon';
import PintuJual from '../../components/agent/PintuJual';
import AgentHome from '../../components/agent/AgentHome';
import PortalIconManager from '../../components/admin/PortalIconManager';

const ROOT = path.resolve(__dirname, '..', '..');
const readRepo = (rel: string) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

function setMockIcons(next: Record<string, string>) {
  Object.keys(mockIconMap).forEach((k) => delete mockIconMap[k]);
  Object.assign(mockIconMap, next);
  mockListeners.forEach((fn) => fn({ ...mockIconMap }));
}

describe('Pillar 1 — Modern Polished White Onboarding + Swipe Left/Right UX', () => {
  beforeEach(() => {
    cleanup();
    localStorage.clear();
    setMockIcons({});
  });

  afterEach(() => {
    cleanup();
  });

  it('supports touch swipe left/right, pointer drag swipe, arrow buttons, and keyboard ArrowLeft/ArrowRight', () => {
    const { container } = render(<OnboardingFlow role="OPERATOR" lang="ID" onComplete={vi.fn()} />);

    // Slide 1 initial state + swipe cue
    expect(screen.getByText('Pusat kendali operasional')).toBeTruthy();
    expect(screen.getByText('Geser kiri / kanan')).toBeTruthy();

    const main = container.querySelector('main') as HTMLElement;

    // 1. Touch swipe left -> advances to Slide 2
    fireEvent.touchStart(main, { changedTouches: [{ clientX: 280, clientY: 200 }] });
    fireEvent.touchMove(main, { changedTouches: [{ clientX: 160, clientY: 204 }] });
    fireEvent.touchEnd(main, { changedTouches: [{ clientX: 140, clientY: 204 }] });
    expect(screen.getByText('Review cepat, keputusan tepat')).toBeTruthy();

    // 2. Pointer/mouse drag left -> advances to Slide 3
    fireEvent.pointerDown(main, { button: 0, pointerType: 'mouse', clientX: 300, clientY: 180 });
    fireEvent.pointerMove(main, { pointerType: 'mouse', clientX: 200, clientY: 182 });
    fireEvent.pointerUp(main, { pointerType: 'mouse', clientX: 180, clientY: 182 });
    expect(screen.getByText('Pencairan dana yang aman')).toBeTruthy();

    // 3. Touch swipe right -> returns to Slide 2
    fireEvent.touchStart(main, { changedTouches: [{ clientX: 120, clientY: 200 }] });
    fireEvent.touchEnd(main, { changedTouches: [{ clientX: 240, clientY: 202 }] });
    expect(screen.getByText('Review cepat, keputusan tepat')).toBeTruthy();

    // 4. Keyboard ArrowRight / ArrowLeft
    fireEvent.keyDown(window, { key: 'ArrowRight' });
    expect(screen.getByText('Pencairan dana yang aman')).toBeTruthy();
    fireEvent.keyDown(window, { key: 'ArrowLeft' });
    expect(screen.getByText('Review cepat, keputusan tepat')).toBeTruthy();

    // 5. Scene Prev button returns to Slide 1
    fireEvent.click(screen.getByRole('button', { name: 'Slide sebelumnya' }));
    expect(screen.getByText('Pusat kendali operasional')).toBeTruthy();
  });
});

describe('Pillar 2 — Agent Apps Icons ↔ Admin Dashboard PortalIconManager Live Sync', () => {
  beforeEach(() => {
    cleanup();
    setMockIcons({});
  });

  afterEach(() => {
    cleanup();
  });

  it('registers EVERY canonical AG_ICON_MANAGED_ID inside Admin Dashboard PortalIconManager', () => {
    const managerSrc = readRepo('components/admin/PortalIconManager.tsx');
    const managerIds = new Set(
      [...managerSrc.slice(0, managerSrc.indexOf('] as const')).matchAll(/\{ id: '([a-z0-9_]+)'/g)].map((m) => m[1]),
    );

    const missing: string[] = [];
    for (const [iconName, managedId] of Object.entries(AG_ICON_MANAGED_ID)) {
      if (managedId && !managerIds.has(managedId)) {
        missing.push(`${iconName} -> ${managedId}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it('automatically swaps AgIcon SVG to Admin Dashboard custom image URL when PortalIconManager updates an icon', async () => {
    const { container } = render(<AgIcon name="renewals" size={24} />);
    expect(container.querySelector('svg')).not.toBeNull();
    expect(container.querySelector('img')).toBeNull();

    act(() => {
      setMockIcons({ renewals: 'https://cdn.surepath.test/custom-renewals.png' });
    });

    await waitFor(() => {
      const img = container.querySelector('img');
      expect(img).not.toBeNull();
      expect(img?.getAttribute('src')).toBe('https://cdn.surepath.test/custom-renewals.png');
    });
  });

  it('reflects Admin Dashboard custom icons across the quick menu, hero actions, and the Jual door', async () => {
    setMockIcons({
      ojk_rates: 'https://cdn.surepath.test/icon-ojk.png',
      claims: 'https://cdn.surepath.test/icon-claims.png',
      withdraw: 'https://cdn.surepath.test/icon-withdraw.png',
      pathy: 'https://cdn.surepath.test/icon-pathy.png',
    });

    const { container } = render(
      <><AgentHome
        agent={{ name: 'Raka Pratama', verified: true }}
        agentId="agent-1"
        stats={{ policiesCount: 5, clientsCount: 8, totalCommissionMonth: 1_200_000 }}
        recentCommissions={[]}
        onNavigate={vi.fn()}
        lang={Language.ID}
        walletBalance={900_000}
      />
      {/* v2.113.0: kalkulator tarif pindah dari Beranda ke pintu Jual. */}
      <PintuJual lang={Language.ID} jenis="CAR" produkLain={[]} onNavigate={vi.fn()} /></>,
    );

    await waitFor(() => {
      const srcs = Array.from(container.querySelectorAll('img')).map((img) => img.getAttribute('src'));
      expect(srcs).toContain('https://cdn.surepath.test/icon-ojk.png');
      expect(srcs).toContain('https://cdn.surepath.test/icon-claims.png');
      expect(srcs).toContain('https://cdn.surepath.test/icon-withdraw.png');
      expect(srcs).toContain('https://cdn.surepath.test/icon-pathy.png');
    });
  });

  it('exposes Aplikasi Mitra group & Agent App sync indicators in Admin Dashboard PortalIconManager', async () => {
    render(<PortalIconManager />);

    const mitraFilterBtn = await screen.findByRole('button', { name: 'Aplikasi Mitra' });
    fireEvent.click(mitraFilterBtn);

    expect(screen.getByText('Dompet mitra')).toBeTruthy();
    expect(screen.getByText('Perpanjangan polis')).toBeTruthy();
    expect(screen.getByText('Jaringan mitra')).toBeTruthy();
    expect(screen.getByText('Peringkat')).toBeTruthy();
    expect(screen.getAllByText('Dipakai di Apps Mitra').length).toBeGreaterThanOrEqual(4);
  });
});
