// @vitest-environment jsdom
// Game "Sambil menunggu" di Agent App: aturan Tameng Jalan, simpanan di HP,
// layar permainannya, dan letak pintunya.
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '@testing-library/jest-dom/vitest';
import { Language } from '../../types';
import {
  answer, CASES, CASES_PER_CITY, CITIES, currentCase, drawCases, lessons, newShields, nextCity, pointsFor, readTrip,
  SHIELDS, SPARES, stageOf, startTrip, type ShieldId, type Trip,
} from '../../components/agent/game/tameng';
import { loadTameng, saveTameng } from '../../components/agent/game/progress';
import { AGENT_GAMES, gamesArt, gamesLine } from '../../components/agent/game/registry';
import WaitCard from '../../components/agent/game/WaitCard';
import { PATHY_OPEN_EVENT } from '../../components/shared/PathyChat';
import AgentGame, { type GameNews } from '../../components/agent/game/AgentGame';

const root = join(__dirname, '..', '..');
const read = (rel: string) => readFileSync(join(root, rel), 'utf8');

/** Acak yang bisa diulang. */
function seeded(seed: number) {
  let s = seed;
  return () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };
}
const wrongFor = (trip: Trip): ShieldId => CITIES[trip.city].shields.find(s => s !== currentCase(trip)!.answer)!;

beforeEach(() => { localStorage.clear(); });
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe('Tameng Jalan: jaminan', () => {
  it('menjawab sama dengan tabel jaminan Pathy', () => {
    const src = read('supabase/functions/pathy-agent/serviceTools.ts');
    const table = src.slice(src.indexOf('const PERILS'), src.indexOf('export const PERIL_KEYS'));
    const perils = new Map([...table.matchAll(/^ {2}(\w+): \{[\s\S]*?bucket: '(\w+)'(?:, addonKey: '(\w+)')?/gm)].map(m => [m[1], { bucket: m[2], addon: m[3] }]));
    expect(perils.size).toBeGreaterThan(15);
    const byAddon: Record<string, ShieldId> = { flood: 'banjir', earthquake: 'gempa', riot: 'huru', tpl_limit: 'pihak3' };
    for (const c of CASES) {
      const p = perils.get(c.peril);
      expect(p, c.peril).toBeDefined();
      const expected = p!.bucket === 'EXCLUDED' ? 'tidak' : p!.bucket === 'EXTENSION' ? byAddon[p!.addon ?? ''] : 'dasar';
      expect(c.answer, c.text).toBe(expected);
    }
  });

  it('tiap kasus punya gambar, dan gambarnya ringan', () => {
    const files = new Set([...CASES.map(c => `bahaya-${c.art}`), 'latar-1', 'latar-2', 'latar-3', 'latar-jalan', 'mobil-putih', 'tameng']);
    for (const name of files) {
      const file = join(root, 'public/art/game', `${name}.webp`);
      expect(existsSync(file), name).toBe(true);
      expect(statSync(file).size, name).toBeLessThan(20 * 1024);
    }
  });
});

describe('Tameng Jalan: aturan', () => {
  it('menyusun lima kasus yang jawabannya selalu ada di layar', () => {
    for (let seed = 1; seed <= 200; seed += 1) {
      const rnd = seeded(seed);
      let seen: number[] = [];
      for (let city = 0; city < CITIES.length; city += 1) {
        const drawn = drawCases(city, seen, rnd);
        seen = drawn.seen;
        const answers = drawn.queue.map(id => CASES[id].answer);
        expect(drawn.queue).toHaveLength(CASES_PER_CITY);
        expect(new Set(drawn.queue).size).toBe(CASES_PER_CITY);
        expect(answers.every(a => CITIES[city].shields.includes(a))).toBe(true);
        expect(answers.some((a, i) => i > 0 && a === answers[i - 1])).toBe(false);
        const fresh = newShields(city);
        if (fresh.length) expect(fresh).toContain(answers[0]);
      }
    }
  });

  it('memberi poin untuk yang tepat dan mengambil satu tameng untuk yang luput', () => {
    const trip = startTrip(seeded(7));
    const right = answer(trip, currentCase(trip)!.answer, 0.5)!;
    expect(right).toMatchObject({ correct: true, gained: 150 });
    expect(right.trip).toMatchObject({ score: 150, streak: 1, right: 1, total: 1, passed: 1, spares: SPARES });
    expect(trip.score).toBe(0);
    const wrong = answer(right.trip, wrongFor(right.trip), 0.5)!;
    expect(wrong).toMatchObject({ correct: false, gained: 0 });
    expect(wrong.trip).toMatchObject({ score: 150, streak: 0, spares: SPARES - 1, missed: [wrong.hazard.id] });
    const late = answer(wrong.trip, null, 0)!;
    expect(late.correct).toBe(false);
    expect(pointsFor(1, 99)).toBe(300);
    expect(pointsFor(-1, 0)).toBe(100);
  });

  it('berhenti setelah tiga kali luput, dan sampai Denpasar bila semuanya tepat', () => {
    let trip = startTrip(seeded(3));
    for (let i = 0; i < SPARES; i += 1) { expect(stageOf(trip)).toBe('case'); trip = answer(trip, null, 0)!.trip; }
    expect(stageOf(trip)).toBe('stopped');
    expect(lessons(trip).length).toBeGreaterThan(0);
    expect(new Set(lessons(trip).map(c => c.peril)).size).toBe(lessons(trip).length);

    const rnd = seeded(11);
    let good = startTrip(rnd);
    for (let guard = 0; guard < 100 && stageOf(good) !== 'arrived'; guard += 1) {
      good = stageOf(good) === 'city' ? nextCity(good, rnd) : answer(good, currentCase(good)!.answer, 0)!.trip;
    }
    expect(stageOf(good)).toBe('arrived');
    expect(good).toMatchObject({ city: CITIES.length - 1, right: 30, total: 30, spares: SPARES });
  });
});

describe('Simpanan di HP', () => {
  it('melanjutkan perjalanan yang sama, terpisah per akun, hanya berisi angka', () => {
    const trip = startTrip(seeded(5));
    saveTameng('mitra-a', { best: 900, calm: true, trip });
    expect(loadTameng('mitra-a')).toEqual({ best: 900, calm: true, trip });
    expect(loadTameng('mitra-b')).toEqual({ best: 0, calm: false, trip: null });
    const raw = localStorage.getItem('surepath:agent-game:tameng:mitra-a')!;
    expect(raw.replace(/"[a-zA-Z]+":/g, '')).not.toMatch(/"/);
  });

  it('mengabaikan simpanan yang rusak atau diubah', () => {
    const trip = startTrip(seeded(5));
    expect(readTrip(trip)).toEqual(trip);
    for (const bad of [null, 'x', { ...trip, city: 9 }, { ...trip, spares: 0 }, { ...trip, queue: [999] }, { ...trip, passed: 3 }, { ...trip, score: Number.NaN }, { ...trip, seen: 'x' }]) {
      expect(readTrip(bad)).toBeNull();
    }
    localStorage.setItem('surepath:agent-game:tameng:mitra-a', '{rusak');
    expect(loadTameng('mitra-a')).toEqual({ best: 0, calm: false, trip: null });
  });
});

describe('Layar Tameng Jalan', () => {
  const base = { agentId: 'mitra-a', game: 'tameng' as const, onOpenGame: vi.fn(), opening: null, onOpened: vi.fn(), onExit: vi.fn(), onOpenNews: vi.fn(), onDismissNews: vi.fn() };
  const shown = () => CASES.find(c => screen.queryByText(c.text))!;
  const tap = (s: ShieldId) => fireEvent.click(screen.getByRole('button', { name: new RegExp(`^${SHIELDS[s].name}`) }));
  const wait = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });

  beforeEach(() => { vi.useFakeTimers(); vi.clearAllMocks(); });

  it('dimulai dari penjelasan, lalu memberi poin dan menjelaskan yang luput', () => {
    render(<AgentGame {...base} news={null} />);
    expect(screen.getByRole('heading', { name: 'Pilih tameng sebelum bahaya sampai' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Mulai dari Jakarta' }));

    const first = shown();
    tap(first.answer);
    expect(screen.getByLabelText(/^Skor [1-9]/)).toBeInTheDocument();
    wait(900);

    const second = shown();
    expect(second.id).not.toBe(first.id);
    tap(CITIES[0].shields.find(s => s !== second.answer)!);
    wait(700);
    expect(screen.getByRole('heading', { name: 'Belum tepat' })).toBeInTheDocument();
    expect(screen.getByText(second.why)).toBeInTheDocument();
    expect(screen.getByLabelText('Sisa 2 tameng cadangan')).toBeInTheDocument();
  });

  it('menghitung waktu habis sebagai luput, dan "Tanpa waktu" tidak pernah habis', () => {
    render(<AgentGame {...base} news={null} />);
    fireEvent.click(screen.getByRole('button', { name: 'Mulai dari Jakarta' }));
    wait(CITIES[0].seconds * 1000 + 500);
    wait(700);
    expect(screen.getByRole('heading', { name: 'Tamengnya terlambat' })).toBeInTheDocument();
    cleanup();
    localStorage.clear();

    render(<AgentGame {...base} news={null} />);
    fireEvent.click(screen.getByRole('tab', { name: 'Tanpa waktu' }));
    fireEvent.click(screen.getByRole('button', { name: 'Mulai dari Jakarta' }));
    wait(60_000);
    expect(shown()).toBeDefined();
    expect(screen.queryByRole('heading')).toBeNull();
  });

  it('berhenti saat ada kabar pekerjaan dan bisa dilanjutkan di tempat yang sama', () => {
    const news: GameNews = { id: 'n1', title: 'Order perlu foto tambahan', body: 'Order Siti menunggu foto depan.' };
    const { rerender } = render(<AgentGame {...base} news={null} />);
    fireEvent.click(screen.getByRole('button', { name: 'Mulai dari Jakarta' }));
    const before = shown();
    wait(1500);
    rerender(<AgentGame {...base} news={news} />);
    expect(screen.getByRole('heading', { name: news.title })).toBeInTheDocument();
    wait(60_000);
    expect(screen.getByRole('heading', { name: news.title })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Buka' }));
    expect(base.onOpenNews).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Lanjut main dulu' }));
    expect(base.onDismissNews).toHaveBeenCalledTimes(1);
    rerender(<AgentGame {...base} news={null} />);
    expect(shown().id).toBe(before.id);
  });

  it('berhenti saat Pathy dibuka', () => {
    render(<AgentGame {...base} news={null} />);
    fireEvent.click(screen.getByRole('button', { name: 'Mulai dari Jakarta' }));
    act(() => { window.dispatchEvent(new Event(PATHY_OPEN_EVENT)); });
    wait(60_000);
    expect(screen.getByRole('heading', { name: 'Dijeda' })).toBeInTheDocument();
    expect(screen.getByLabelText('Sisa 3 tameng cadangan')).toBeInTheDocument();
  });

  it('menawarkan lanjut setelah layarnya ditutup', () => {
    const first = render(<AgentGame {...base} news={null} />);
    fireEvent.click(screen.getByRole('button', { name: 'Mulai dari Jakarta' }));
    tap(shown().answer);
    wait(900);
    const next = shown();
    first.unmount();
    render(<AgentGame {...base} news={null} />);
    expect(screen.getByRole('heading', { name: 'Lanjut di Jakarta' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Lanjut jalan' }));
    expect(shown().id).toBe(next.id);
  });

  it('menutup dengan hasil dan hal yang perlu diingat setelah tiga kali luput', () => {
    render(<AgentGame {...base} news={null} />);
    fireEvent.click(screen.getByRole('button', { name: 'Mulai dari Jakarta' }));
    for (let i = 0; i < SPARES; i += 1) {
      const c = shown();
      tap(CITIES[0].shields.find(s => s !== c.answer)!);
      wait(700);
      fireEvent.click(screen.getByRole('button', { name: i < SPARES - 1 ? 'Lanjut jalan' : 'Lihat hasil' }));
    }
    expect(screen.getByRole('heading', { name: 'Perjalanan berhenti di Jakarta' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Yang perlu diingat' })).toBeInTheDocument();
    expect(loadTameng('mitra-a').trip).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Pilih game lain' }));
    expect(base.onExit).toHaveBeenCalledTimes(1);
  });
});

describe('Pintu ke game', () => {
  it('satu kartu yang bisa menampung game berikutnya tanpa diubah', () => {
    const onOpen = vi.fn();
    render(<WaitCard lang={Language.ID} onOpen={onOpen} />);
    fireEvent.click(screen.getByRole('button', { name: /Sambil menunggu/ }));
    expect(onOpen).toHaveBeenCalledTimes(1);

    expect(gamesLine(AGENT_GAMES.slice(0, 1))).toBe(AGENT_GAMES[0].hook.id);
    expect(gamesLine(AGENT_GAMES)).toBe('Catur dan Tameng Jalan');
    const more = [...AGENT_GAMES, { ...AGENT_GAMES[0], name: 'Kuis' }];
    expect(gamesLine(more)).toBe('Catur, Tameng Jalan, dan Kuis');
    expect(gamesArt(more)).toHaveLength(3);
  });

  it('satu ikon Game di menu Beranda dan kartu di Order terkirim, tidak di nav bar bawah', () => {
    const home = read('components/agent/AgentHome.tsx');
    const tools = home.slice(home.indexOf('const tools:'), home.indexOf('];', home.indexOf('const tools:')));
    expect(tools).toContain("target: 'game'");
    expect(tools.match(/\{ id: '/g)).toHaveLength(4);
    expect(home).toContain("{ id: 'clients',      label");
    expect(home).not.toContain('WaitCard');
    expect(read('components/agent/VehicleUnderwritingWizard.tsx').match(/<WaitCard /g)).toHaveLength(1);
    const portal = read('components/agent/AgentPortal.tsx');
    expect(portal.slice(portal.indexOf('const TABS'), portal.indexOf('];', portal.indexOf('const TABS')))).not.toMatch(/game/);
  });

  it('gayanya menghormati pengurangan gerak dan tidak mengunduh dari luar', () => {
    const css = read('src/styles/agent-game.css');
    expect(css).toMatch(/prefers-reduced-motion: reduce/);
    expect(css).not.toMatch(/url\(['"]?https?:/);
  });
});
