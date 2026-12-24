// DSK-02 / M-05: gateway yang gagal tidak boleh memicu putaran permintaan.
// Sebabnya dulu: nilai konteks toast dibuat baru setiap toast muncul, sehingga
// `load` yang bergantung pada `toast` jalan lagi, gagal lagi, dan memunculkan
// toast lagi. 267 permintaan per 10 detik dari satu tab.
import React from 'react';
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen } from '@testing-library/react';

const gw = vi.hoisted(() => ({ calls: [] as string[], subscribed: 0, removed: 0 }));

vi.mock('../db', async importOriginal => {
  const actual = await importOriginal<Record<string, unknown>>();
  const fail = async (action: string) => {
    gw.calls.push(action);
    throw new Error('Gateway error 500');
  };
  const channel: Record<string, unknown> = {};
  channel.on = () => channel;
  channel.subscribe = () => { gw.subscribed += 1; return channel; };
  return {
    ...actual,
    callGateway: fail,
    callPublicGateway: fail,
    supabase: {
      ...(actual.supabase as object),
      channel: () => channel,
      removeChannel: () => { gw.removed += 1; },
    },
  };
});
vi.mock('../insurerService', async importOriginal => ({
  ...(await importOriginal<Record<string, unknown>>()),
  getInsurerDashboard: async () => { gw.calls.push('get_insurer_dashboard'); throw new Error('Gateway error 500'); },
}));

import { ToastProvider, useToast } from '../../components/ui';
import PolicyOrdersAdmin from '../../components/admin/PolicyOrdersAdmin';
import InsurerDashboard from '../../components/insurer/InsurerDashboard';
import OperatorDashboard from '../../components/operator/OperatorDashboard';
import { Language } from '../../types';

const settle = async (ms = 600) => { await act(async () => { await new Promise(r => setTimeout(r, ms)); }); };
const countBy = () => gw.calls.reduce<Record<string, number>>((m, a) => ({ ...m, [a]: (m[a] ?? 0) + 1 }), {});

beforeEach(() => {
  gw.calls = []; gw.subscribed = 0; gw.removed = 0;
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe('gateway 500: paling banyak 2 permintaan per aksi', () => {
  const cases: [string, React.ReactElement][] = [
    ['antrean admin', <PolicyOrdersAdmin key="a" initialPending />],
    ['dashboard asuransi', <InsurerDashboard key="i" authToken="tok" lang={Language.ID} onNavigate={() => {}} refreshTick={0} />],
    ['dashboard operator', <OperatorDashboard key="o" operator={{ id: 'op', name: 'Uji' }} lang={Language.ID} onNavigate={() => {}} refreshTick={0} />],
  ];
  it.each(cases)('%s', async (_name, el) => {
    render(<ToastProvider>{el}</ToastProvider>);
    await settle();
    const counts = countBy();
    expect(Object.keys(counts).length).toBeGreaterThan(0);
    for (const [action, n] of Object.entries(counts)) expect(n, action).toBeLessThanOrEqual(2);
  });
});

describe('ToastProvider', () => {
  let toast: ReturnType<typeof useToast>;
  const seen = new Set<unknown>();
  const Probe = () => { toast = useToast(); seen.add(toast); return null; };

  it('memberi nilai konteks yang sama walau toast muncul dan hilang', () => {
    seen.clear();
    render(<ToastProvider><Probe /></ToastProvider>);
    act(() => { toast.error('satu'); });
    act(() => { toast.success('dua'); });
    expect(seen.size).toBe(1);
  });

  it('menyatukan toast kembar dan membatasi tampilan menjadi 3', () => {
    render(<ToastProvider><Probe /></ToastProvider>);
    act(() => { for (let i = 0; i < 5; i++) toast.error('Gagal memuat'); });
    expect(screen.getAllByRole('status')).toHaveLength(1);
    act(() => { for (let i = 0; i < 5; i++) toast.info(`pesan ${i}`); });
    expect(screen.getAllByRole('status')).toHaveLength(3);
    expect(screen.getByText('pesan 4')).toBeTruthy();
    expect(screen.queryByText('Gagal memuat')).toBeNull();
  });

  it('toast kembar memperpanjang waktu tampil dan memakai aksi terbaru', () => {
    vi.useFakeTimers();
    try {
      const first = vi.fn(); const second = vi.fn();
      render(<ToastProvider><Probe /></ToastProvider>);
      act(() => { toast.error('Gagal', { action: { label: 'Coba lagi', onClick: first } }); });
      act(() => { vi.advanceTimersByTime(5000); });
      act(() => { toast.error('Gagal', { action: { label: 'Coba lagi', onClick: second } }); });
      act(() => { vi.advanceTimersByTime(5000); });
      screen.getByText('Coba lagi').click();
      expect(first).not.toHaveBeenCalled();
      expect(second).toHaveBeenCalledTimes(1);
    } finally { vi.useRealTimers(); }
  });

  it('setiap jenis toast punya latar yang benar-benar ada di Tailwind', () => {
    const config = readFileSync('tailwind.config.cjs', 'utf8');
    const used = [...readFileSync('components/ui/Toast.tsx', 'utf8').matchAll(/bgClass: 'bg-(\S+)/g)].map(m => m[1]);
    expect(used).toHaveLength(4);
    for (const c of used.filter(x => !x.startsWith('['))) expect(config, c).toContain(`'${c}':`);
  });

  it('di luar provider pun nilainya tetap', () => {
    seen.clear();
    const { rerender } = render(<Probe />);
    rerender(<Probe />);
    expect(seen.size).toBe(1);
  });
});
