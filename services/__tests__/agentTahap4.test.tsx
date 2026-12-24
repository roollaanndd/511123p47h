// v2.78.0 (Tahap 4): Peringkat menyebut jaraknya, perjalanan tier dari angka
// server, dan mode gelap di Profil.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Language } from '../../types';
import type { SpAgentTier } from '../dbTypes';

const api = vi.hoisted(() => ({
  getLeaderboard: vi.fn(), getAgentStats: vi.fn(), getTierDefinitions: vi.fn(), getMyTierProgress: vi.fn(),
}));
vi.mock('../supabaseService', () => api);

import AgentLeaderboard from '../../components/agent/AgentLeaderboard';
import TierJourney from '../../components/agent/TierJourney';
import { invalidateTierDefinitionsCache } from '../../hooks/useTierDefinitions';
import { climbOf, tierGains, tierNeeds, tierPath, type LeaderEntry } from '../../lib/peringkat';

const ROOT = join(__dirname, '..', '..');
const read = (rel: string) => readFileSync(join(ROOT, rel), 'utf8');

const tier = (over: Partial<SpAgentTier>): SpAgentTier => ({
  id: over.code ?? 't', code: 'STANDARD', name: 'Standard', rank: 0, color: '#6b7280', emoji: null,
  min_policies_count: null, min_premium_amount: null, coin_bonus_rate: 0, l1_override_rate: 0.02, l2_override_rate: 0,
  benefits: {}, requires_approval: false, approval_roles: [], is_default: false, is_active: true, ...over,
});
const STANDARD = tier({ is_default: true });
const STAR = tier({ code: 'STAR', name: 'Mitra Bintang', rank: 1, min_policies_count: 10, min_premium_amount: 150_000_000, coin_bonus_rate: 0.1, l1_override_rate: 0.03, l2_override_rate: 0.01 });
const ELITE = tier({ code: 'ELITE', name: 'Mitra Elite', rank: 2, min_policies_count: 25, min_premium_amount: 400_000_000, coin_bonus_rate: 0.15, l1_override_rate: 0.04, l2_override_rate: 0.02 });

const row = (n: number, total: number): LeaderEntry => ({ agent_id: `a-${n}`, agent_name: `Mitra ${n}`, agent_code: `SP-${n}`, tier: 'STANDARD', total_commission: total });
const board = (count: number) => Array.from({ length: count }, (_, i) => row(i + 1, (count - i) * 1_000_000));

describe('Jarak ke peringkat berikutnya', () => {
  it('names the rank above and the exact gap', () => {
    expect(climbOf(board(5), 'a-4', 0)).toEqual({ kind: 'chase', rank: 4, target: 3, gap: 1_000_000 });
    expect(climbOf([row(1, 500), row(2, 500)], 'a-2', 0)).toEqual({ kind: 'chase', rank: 2, target: 1, gap: 0 });
  });
  it('gives the lead at the top, and none when nobody else is on the board', () => {
    expect(climbOf(board(3), 'a-1', 0)).toEqual({ kind: 'lead', rank: 1, lead: 1_000_000 });
    expect(climbOf(board(1), 'a-1', 0)).toEqual({ kind: 'lead', rank: 1, lead: null });
  });
  it('measures against rank 10 only when the board is full', () => {
    expect(climbOf(board(10), 'saya', 400_000)).toEqual({ kind: 'outside', rank: null, gap: 600_000 });
    expect(climbOf(board(6), 'saya', 0)).toEqual({ kind: 'outside', rank: null, gap: null });
    expect(climbOf(board(10), 'saya', 9_000_000)).toMatchObject({ gap: 0 });
  });
});

describe('Syarat dan isi tier', () => {
  it('never rounds an unfinished requirement up to 100%', () => {
    const [policies, premium] = tierNeeds(STAR, { policiesCount: 10, totalPremium: 149_999_999 });
    expect(policies).toMatchObject({ done: true, left: 0, pct: 100 });
    expect(premium).toMatchObject({ done: false, left: 1, pct: 99 });
    expect(tierNeeds(STAR, { policiesCount: -1, totalPremium: Number.NaN }).map(n => n.pct)).toEqual([0, 0]);
  });
  it('has no requirements when the admin has not set any', () => {
    expect(tierNeeds(tier({ code: 'X' }), { policiesCount: 3, totalPremium: 1 })).toEqual([]);
  });
  it('lists only what goes up', () => {
    expect(tierGains(STANDARD, STAR)).toEqual([{ id: 'coin', from: 0, to: 10 }, { id: 'l1', from: 2, to: 3 }, { id: 'l2', from: 0, to: 1 }]);
    expect(tierGains(STAR, { ...ELITE, coin_bonus_rate: 0.1 }).map(g => g.id)).toEqual(['l1', 'l2']);
  });
  it('follows the admin order, falls back to the starting tier, and keeps it off the ladder', () => {
    const all = [ELITE, STANDARD, STAR];
    expect(tierPath(all, 'STAR')).toMatchObject({ current: { code: 'STAR' }, next: { code: 'ELITE' } });
    expect(tierPath(all, 'TIDAK_ADA')).toMatchObject({ current: { code: 'STANDARD' }, next: { code: 'STAR' } });
    expect(tierPath(all, 'ELITE').next).toBeNull();
    expect(tierPath(all, 'STAR').ladder.map(x => x.code)).toEqual(['STAR', 'ELITE']);
    expect(tierPath([], 'STAR')).toEqual({ current: null, next: null, ladder: [] });
  });
});

describe('Layar', () => {
  beforeEach(() => {
    invalidateTierDefinitionsCache();
    api.getTierDefinitions.mockResolvedValue([STANDARD, STAR, ELITE]);
    api.getMyTierProgress.mockResolvedValue({ currentTier: STANDARD, nextTier: STAR, policiesCount: 4, totalPremium: 95_000_000 });
    api.getAgentStats.mockResolvedValue({ totalCommissionMonth: 1_752_300, totalCommissionAllTime: 0, clientsCount: 0, policiesCount: 0, pendingCommission: 0 });
    api.getLeaderboard.mockResolvedValue(board(6));
  });
  afterEach(() => { cleanup(); vi.clearAllMocks(); });
  const show = (agentId = 'a-5') => render(<AgentLeaderboard agentId={agentId} agentName="Rina" lang={Language.ID} agentTier="STANDARD" notices={<p>kabar portal</p>} />);

  it('says the rank, the gap, and the podium', async () => {
    show();
    expect(await screen.findByRole('heading', { name: '#5' })).toBeTruthy();
    expect(screen.getByText(/1\.000\.000 lagi untuk menyamai peringkat 4\./)).toBeTruthy();
    const podium = screen.getByRole('list', { name: 'Tiga teratas bulan ini' });
    expect(within(podium).getAllByRole('listitem').map(li => li.textContent)).toEqual([
      expect.stringContaining('Mitra 1'), expect.stringContaining('Mitra 2'), expect.stringContaining('Mitra 3'),
    ]);
    expect(screen.getByText('Anda')).toBeTruthy();
    expect(screen.queryByText('Mitra 5')).toBeNull();
    expect(screen.getByText('kabar portal')).toBeTruthy();
  });

  it('tells a partner outside the board how to get in, without inventing a gap', async () => {
    show('saya');
    expect(await screen.findByText('Belum masuk 10 besar')).toBeTruthy();
    expect(screen.getByText('Satu komisi yang cair bulan ini langsung memasukkan nama Anda.')).toBeTruthy();
  });

  it('leaves empty podium places open instead of filling them', async () => {
    api.getLeaderboard.mockResolvedValue([row(5, 700_000)]);
    show();
    expect(await screen.findByText('Anda memimpin bulan ini.')).toBeTruthy();
    expect(screen.getAllByText('Masih terbuka')).toHaveLength(2);
  });

  it('a failed read asks to retry and shows no rank', async () => {
    api.getLeaderboard.mockRejectedValue(new Error('offline'));
    show();
    expect(await screen.findByText('Angka terbaru belum bisa dimuat')).toBeTruthy();
    expect(screen.queryByText('Belum masuk 10 besar')).toBeNull();
  });

  it('shows what is left for the next tier and what it adds', async () => {
    const onOpenAll = vi.fn();
    render(<TierJourney lang={Language.ID} agentTier="STANDARD" compact onOpenAll={onOpenAll} />);
    expect(await screen.findByText('Menuju Mitra Bintang')).toBeTruthy();
    expect(await screen.findByText('4 dari 10')).toBeTruthy();
    expect(screen.getByText('6 lagi')).toBeTruthy();
    expect(screen.getByRole('progressbar', { name: 'Polis terbit menuju Mitra Bintang' }).getAttribute('aria-valuenow')).toBe('40');
    expect(screen.queryByRole('list', { name: 'Semua tier' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Peringkat' }));
    expect(onOpenAll).toHaveBeenCalled();
  });

  it('keeps the tier when its progress fails to load, and never promises the promotion', async () => {
    api.getMyTierProgress.mockRejectedValueOnce(new Error('offline'));
    render(<TierJourney lang={Language.ID} agentTier="STANDARD" />);
    expect(await screen.findByText('Kemajuan Anda belum bisa dimuat.')).toBeTruthy();
    expect(screen.queryByRole('progressbar')).toBeNull();
    api.getMyTierProgress.mockResolvedValue({ currentTier: STANDARD, nextTier: STAR, policiesCount: 12, totalPremium: 200_000_000 });
    fireEvent.click(screen.getByRole('button', { name: 'Coba lagi' }));
    await waitFor(() => expect(screen.getByText('Syarat Mitra Bintang sudah lengkap')).toBeTruthy());
    expect(screen.getByText('Kenaikannya disahkan tim SurePath.')).toBeTruthy();
    expect(within(screen.getByRole('list', { name: 'Semua tier' })).getAllByRole('listitem')).toHaveLength(2);
  });
});

describe('Profil', () => {
  it('owns the dark mode switch, and the account menu no longer has one', () => {
    const profile = read('components/agent/AgentProfile.tsx');
    const portal = read('components/agent/AgentPortal.tsx');
    expect(profile).toContain("label={t('Dark mode', 'Mode gelap')} onChange={onDarkMode}");
    expect(portal).toContain('onDarkMode={setDarkMode}');
    expect(portal).not.toContain("['theme',");
  });
  it('asks the server strictly for tier progress', () => {
    expect(read('components/agent/TierJourney.tsx')).toContain('getMyTierProgress(true)');
    expect(read('services/wallet.ts')).toMatch(/getMyTierProgress:', error\);\s*if \(strict\) throw error;/);
  });
});
