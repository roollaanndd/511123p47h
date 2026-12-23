// v2.48.0 — watermark layar, antrean SLA Insurer, blok "Perlu tindakan hari ini" Admin,
// navigasi samping portal dan welcome screen layar penuh.
import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import ScreenWatermark, { maskIdentity, sessionMarker } from '../../components/shared/dna/ScreenWatermark';
import { slaInfo, pendingQueue, SLA_LATE_MS, SLA_WATCH_MS } from '../../components/insurer/InsurerDecisionQueue';
import AdminTodayActions, { buildTodayActions } from '../../components/admin/dashboard/AdminTodayActions';
import PortalSideRail from '../../components/shared/dna/PortalSideRail';
import type { InsurerOrder } from '../../services/insurerService';

const Dummy: React.FC<{ size?: number }> = () => <svg />;

describe('maskIdentity', () => {
  it('menyamarkan email tanpa menampilkannya utuh', () => {
    const m = maskIdentity('roland.sp@gmail.com');
    expect(m).toBe('ro***@g***');
    expect(m).not.toContain('roland');
    expect(m).not.toContain('gmail');
  });
  it('menyamarkan nama dan memberi cadangan', () => {
    expect(maskIdentity('Roland Santoso')).toBe('Rol*** S.');
    expect(maskIdentity('')).toBe('Pengguna');
    expect(maskIdentity(null)).toBe('Pengguna');
  });
});

describe('sessionMarker', () => {
  it('memberi 6 karakter hex dan tidak memuat token', async () => {
    const m = await sessionMarker('secret-token-123');
    expect(m).toMatch(/^[0-9a-f]{6}$/);
    expect(await sessionMarker('')).toBeNull();
  });
});

describe('ScreenWatermark', () => {
  it('tidak menghalangi klik dan tersembunyi dari pembaca layar', () => {
    render(<ScreenWatermark identity="OONA · sesi abc123" />);
    const wm = screen.getByTestId('screen-watermark');
    expect(wm.getAttribute('aria-hidden')).toBe('true');
    expect(wm.className).toContain('sp-wm');
    expect(wm.textContent).toContain('OONA · sesi abc123');
  });
  it('memotong identitas yang terlalu panjang', () => {
    render(<ScreenWatermark identity={'x'.repeat(60)} />);
    expect(screen.getByTestId('screen-watermark').textContent).toContain('…');
  });
});

describe('antrean SLA insurer', () => {
  const now = Date.parse('2026-12-17T10:00:00Z');
  const ago = (ms: number) => new Date(now - ms).toISOString();
  it('memberi nada sesuai umur pengajuan', () => {
    expect(slaInfo(ago(30 * 60_000), now).tone).toBe('fresh');
    expect(slaInfo(ago(SLA_WATCH_MS + 1), now).tone).toBe('watch');
    const late = slaInfo(ago(SLA_LATE_MS + 3_600_000), now);
    expect(late.tone).toBe('late');
    expect(late.label).toContain('Lewat 24 jam');
  });
  it('hanya pengajuan tanpa keputusan, yang terlama di atas', () => {
    const base = { client_name: 'A', product_name: 'P', order_number: 'O', total_premium: 1 };
    const orders = [
      { ...base, id: '1', status: 'SUBMITTED', created_at: ago(60_000), insurer_decision: null },
      { ...base, id: '2', status: 'SUBMITTED', created_at: ago(SLA_LATE_MS * 2), insurer_decision: null },
      { ...base, id: '3', status: 'APPROVED', created_at: ago(SLA_LATE_MS * 3), insurer_decision: 'APPROVED' },
    ] as unknown as InsurerOrder[];
    expect(pendingQueue(orders, now).map(q => q.order.id)).toEqual(['2', '1']);
  });
});

describe('Admin: Perlu tindakan hari ini', () => {
  it('mendahulukan yang mendesak dan berisi', () => {
    const items = buildTodayActions({ pendingOrders: 2, pendingClaims: 0, pendingWithdrawals: 3, tierPending: 1, lateOrders: 1 });
    expect(items[0].id).toBe('orders');
    expect(items[items.length - 1].id).toBe('claims');
  });
  it('membuka tab tujuan saat ubin ditekan', () => {
    const onNavigate = vi.fn();
    render(<AdminTodayActions pendingOrders={0} pendingClaims={0} pendingWithdrawals={4} tierPending={0} onNavigate={onNavigate} />);
    fireEvent.click(screen.getByRole('button', { name: 'Penarikan komisi: 4 menunggu' }));
    expect(onNavigate).toHaveBeenCalledWith('withdrawals');
  });
  it('menyatakan antrean kosong', () => {
    render(<AdminTodayActions pendingOrders={0} pendingClaims={0} pendingWithdrawals={0} tierPending={0} onNavigate={() => {}} />);
    expect(screen.getByText(/Semua antrean kosong/)).toBeTruthy();
    expect(screen.queryAllByRole('button')).toHaveLength(0);
  });
});

describe('PortalSideRail', () => {
  it('menandai tab aktif dan menampilkan co-brand', () => {
    const onSelect = vi.fn();
    render(
      <PortalSideRail
        tabs={[{ id: 'home', label: 'Beranda', Icon: Dummy }, { id: 'orders', label: 'Polis', Icon: Dummy }]}
        activeId="home"
        onSelect={onSelect}
        portalLabel="Portal Insurer"
        partnerName="OONA Insurance"
      />,
    );
    expect(screen.getByRole('button', { name: 'Beranda' }).getAttribute('aria-current')).toBe('page');
    expect(screen.getByText('OONA Insurance')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Polis' }));
    expect(onSelect).toHaveBeenCalledWith('orders');
  });
});
