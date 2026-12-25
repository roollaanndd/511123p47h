// v2.78.0 (Tahap 4): Peringkat menyebut jaraknya, perjalanan tier dari angka
// server, dan mode gelap di Profil.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Language } from '../../types';
import type { SpAgentTier } from '../dbTypes';

const api = vi.hoisted(() => ({
  getPartnerBoard: vi.fn(), getAgentStats: vi.fn(), getTierDefinitions: vi.fn(), getMyTierProgress: vi.fn(),
}));
vi.mock('../supabaseService', () => api);

import AgentLeaderboard from '../../components/agent/AgentLeaderboard';
import TierJourney from '../../components/agent/TierJourney';
import { invalidateTierDefinitionsCache } from '../../hooks/useTierDefinitions';
import { climbLine, PLACE_NAMES, tierGains, tierNeeds, tierPath } from '../../lib/peringkat';
import type { PartnerBoard } from '../../supabase/functions/_shared/agentFigures';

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

const board = (size: number, place: number | null = null, closeness: NonNullable<PartnerBoard['mine']>['closeness'] = 'HALF'): PartnerBoard => ({
  size, mine: place ? { place, amount: 1_752_300, closeness: place === 1 ? null : closeness } : null,
});

describe('Kalimat posisi, tanpa angka mitra lain', () => {
  it('names the rank above in words, never in rupiah', () => {
    expect(climbLine(board(5, 4, 'NEAR'))).toBe('Sedikit lagi menyamai peringkat 3.');
    expect(climbLine(board(5, 4, 'TIE'))).toBe('Angka Anda sama dengan peringkat 3.');
    expect(climbLine(board(5, 4, 'HALF'))).toBe('Sudah lebih dari separuh jalan ke peringkat 3.');
    expect(climbLine(board(5, 4, 'FAR'))).toBe('Tujuan berikutnya: peringkat 3.');
    expect(climbLine(board(5, 1))).toBe('Anda memimpin bulan ini.');
    for (const size of [0, 5, 10]) for (const place of [null, 1, 2, 5]) expect(climbLine(board(size, place))).not.toMatch(/Rp|\d{3}/);
  });
  it('has a name for every place', () => {
    expect(new Set(PLACE_NAMES).size).toBe(10);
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
    api.getPartnerBoard.mockResolvedValue(board(6, 5));
  });
  afterEach(() => { cleanup(); vi.clearAllMocks(); });
  const show = () => render(<AgentLeaderboard agentId="a-5" agentName="Rina" lang={Language.ID} agentTier="STANDARD" notices={<p>kabar portal</p>} />);

  it('shows my rank and amount, and only place names for everyone else', async () => {
    const { container } = show();
    expect(await screen.findByRole('heading', { name: '#5' })).toBeTruthy();
    expect(screen.getByText('Sudah lebih dari separuh jalan ke peringkat 4.')).toBeTruthy();
    const podium = screen.getByRole('list', { name: 'Tiga teratas bulan ini' });
    expect(within(podium).getAllByRole('listitem').map(li => li.textContent)).toEqual(['1Kerinci', '2Semeru', '3Lawu']);
    expect(screen.getByText('Peringkat 5: Anda')).toBeTruthy();
    expect(screen.getByText('Peringkat 6: Merapi')).toBeTruthy();
    // Satu-satunya nominal komisi di layar adalah milik mitra ini sendiri.
    expect(container.textContent).toContain('1.752.300');
    expect(screen.getByText(/Mitra lain tampil sebagai nama gunung/)).toBeTruthy();
    expect(screen.getByText('kabar portal')).toBeTruthy();
    expect(api.getPartnerBoard).toHaveBeenCalledWith('a-5', true);
  });

  it('tells a partner outside the board how to get in, without inventing a gap', async () => {
    api.getPartnerBoard.mockResolvedValue(board(6));
    show();
    expect(await screen.findByText('Belum masuk 10 besar')).toBeTruthy();
    expect(screen.getByText('Satu komisi yang cair bulan ini langsung membawa Anda ke papan.')).toBeTruthy();
  });

  it('leaves empty podium places open instead of filling them', async () => {
    api.getPartnerBoard.mockResolvedValue(board(1, 1));
    show();
    expect(await screen.findByText('Anda memimpin bulan ini.')).toBeTruthy();
    expect(screen.getAllByText('Masih terbuka')).toHaveLength(2);
    expect(screen.queryByText('Jalur ke puncak')).toBeNull();
  });

  it('a failed read asks to retry and shows no rank', async () => {
    api.getPartnerBoard.mockRejectedValue(new Error('offline'));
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
