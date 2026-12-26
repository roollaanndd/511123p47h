// @vitest-environment jsdom
// Tegel Jadul, Ular Kebun, Congklak, lawan yang bereaksi, dan level serta lencana.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '@testing-library/jest-dom/vitest';
import AgentGame, { type GameNews } from '../../components/agent/game/AgentGame';
import * as C from '../../components/agent/game/congklakAturan';
import { BADGES, climb, NOTHING, rankOf, starsFor, type GameEvent } from '../../components/agent/game/naik';
import { earn, loadClimbed, loadClock, loadCongklak, loadSnake, loadTegel, saveClock, saveCongklak, saveSnake, saveSpot, saveTegel, saveTower } from '../../components/agent/game/progress';
import { AGENT_GAMES, type AgentGameId } from '../../components/agent/game/registry';
import * as T from '../../components/agent/game/tegel';
import * as U from '../../components/agent/game/ularAturan';

const root = join(__dirname, '..', '..');
const AGENT = 'mitra-a';
function seeded(seed: number) {
  let s = seed;
  return () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };
}
beforeEach(() => { localStorage.clear(); });
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); });

describe('Tegel Jadul', () => {
  const row = (y: number, except: number[] = []) => Array.from({ length: T.COLS }, (_, x) => [x, y] as const).filter(([x]) => !except.includes(x));
  const grid = (...cells: Array<readonly [number, number]>) => { const g = Array.from({ length: T.COLS * T.ROWS }, () => 0); for (const [x, y] of cells) g[y * T.COLS + x] = 1; return g; };

  it('bentuknya berbeda-beda, dan tiap bentuk punya ubinnya sendiri', () => {
    expect(new Set(T.SHAPES.map(s => s.tile)).size).toBe(T.SHAPES.length);
    for (const s of T.SHAPES) { expect(s.cells.length).toBeGreaterThanOrEqual(2); expect(s.cells.length).toBeLessThanOrEqual(5); expect(existsSync(join(root, `public/art/game/ubin-${s.tile}.webp`))).toBe(true); }
  });
  it('tegel berhenti di pinggir, berputar utuh, dan mendarat di dasar', () => {
    let b = T.newBoard(seeded(3));
    for (let i = 0; i < 20; i += 1) b = T.shift(b, -1, 0) ?? b;
    expect(Math.min(...T.cellsOf(b.piece).map(c => c[0]))).toBe(0);
    const size = T.cellsOf(b.piece).length;
    for (let i = 0; i < 4; i += 1) { b = T.spin(b) ?? b; expect(T.cellsOf(b.piece)).toHaveLength(size); expect(T.fits(b.grid, b.piece)).toBe(true); }
    expect(Math.max(...T.cellsOf(T.landing(b)).map(c => c[1]))).toBe(T.ROWS - 1);
  });
  it('baris yang penuh hilang, yang di atasnya turun, dan tiap sepuluh baris dapat palu', () => {
    const shape = T.SHAPES.findIndex(s => s.cells.length === 2);
    const start = T.newBoard(seeded(5));
    let piece = { shape, turn: 0, x: 0, y: 0 };
    // Bentuk dua ubin direbahkan di dasar; dua lubang itu yang ia isi.
    while (new Set(T.cellsOf(piece).map(c => c[1])).size > 1) piece = { ...piece, turn: piece.turn + 1 };
    piece = T.landing({ ...start, piece });
    const holes = T.cellsOf(piece).map(c => c[0]);
    const done = T.settle({ ...start, rows: 9, hammers: 1, piece, grid: grid(...row(T.ROWS - 1, holes), [4, T.ROWS - 2]) }, seeded(1));
    expect(done.full).toEqual([T.ROWS - 1]);
    expect(done.board.rows).toBe(10);
    expect([done.hammer, done.board.hammers, done.over]).toEqual([true, 2, false]);
    expect(done.board.grid.filter(c => c > 0)).toHaveLength(1);
    expect(done.board.grid[(T.ROWS - 1) * T.COLS + 4]).toBe(1);
    expect(done.board.score).toBeGreaterThan(0);
  });
  it('palu membongkar dua baris terbawah dan habis dipakai', () => {
    const b = { ...T.newBoard(seeded(5)), grid: grid(...row(T.ROWS - 1, [0]), ...row(T.ROWS - 2, [1]), [3, T.ROWS - 3]) };
    const next = T.smash(b)!;
    expect(next.grid.filter(c => c > 0)).toHaveLength(1);
    expect(next.hammers).toBe(b.hammers - 1);
    expect(T.smash(next)).toBeNull();
  });
  it('permainan acak selalu berakhir dengan rapi, dan makin cepat tiap tingkat', () => {
    for (let seed = 1; seed <= 12; seed += 1) {
      const random = seeded(seed);
      let b = T.newBoard(random), over = false, n = 0;
      for (; n < 2000 && !over; n += 1) {
        for (let i = 0; i < 3; i += 1) b = (random() < 0.5 ? T.spin(b) : T.shift(b, random() < 0.5 ? -1 : 1, 0)) ?? b;
        const done = T.settle({ ...b, piece: T.landing(b) }, random);
        over = done.over; b = done.board;
        expect(b.bag.length).toBeGreaterThanOrEqual(2);
      }
      expect(over).toBe(true);
    }
    expect(T.fallEvery(1)).toBeGreaterThan(T.fallEvery(5));
    expect(T.fallEvery(99)).toBeGreaterThanOrEqual(100);
  });
});

describe('Ular Kebun', () => {
  it('jalan terus, menembus pinggir, dan memanjang tiap makan buah', () => {
    let g = U.newGarden(seeded(4));
    const long = g.snake.length;
    for (let i = 0; i < U.COLS * 2; i += 1) { const m = U.crawl(g, g.dir, false, seeded(i + 1)); expect(m.crashed).toBe(false); g = m.garden; if (m.bite) break; }
    const ahead = U.crawl({ ...g, fruit: { ...g.fruit, at: next(g) } }, g.dir, false, seeded(2));
    expect(ahead.bite).toBe('buah');
    expect(ahead.garden.eaten).toBe(g.eaten + 1);
    let grown = ahead.garden;
    for (let i = 0; i < 6; i += 1) grown = U.crawl({ ...grown, fruit: { ...grown.fruit, at: 0 } }, grown.dir, false, seeded(3)).garden;
    expect(grown.snake.length).toBeGreaterThan(long);
  });
  const next = (g: U.Garden) => { const [x, y] = U.xy(g.snake[0]); const [dx, dy] = U.DIRS[g.dir]; return ((y + dy + U.ROWS) % U.ROWS) * U.COLS + ((x + dx + U.COLS) % U.COLS); };
  it('menabrak badan atau batu mengakhiri permainan, berbalik arah tidak bisa', () => {
    const g = U.newGarden(seeded(6));
    expect(U.crawl({ ...g, rocks: [next(g)] }, g.dir, false).crashed).toBe(true);
    expect(U.crawl(g, ((g.dir + 2) % 4) as U.Turn, false).crashed).toBe(false);
  });
  it('makin cepat tiap tingkat, dan simpanan yang rusak diabaikan', () => {
    expect(U.stepEvery(1)).toBeGreaterThan(U.stepEvery(6));
    expect(U.stepEvery(200)).toBeGreaterThanOrEqual(80);
    const g = U.newGarden(seeded(8));
    expect(U.readGarden(JSON.parse(JSON.stringify(g)))).toEqual({ ...g, left: -1 });
    for (const bad of [null, {}, { ...g, snake: [] }, { ...g, snake: [9999] }, { ...g, dir: 7 }, 'x']) expect(U.readGarden(bad)).toBeNull();
  });
  it('gambar buah, batu, dan kepalanya ada', () => {
    for (const f of [...U.FRUITS, U.BONUS]) expect(existsSync(join(root, `public/art/game/buah-${f}.webp`)), f).toBe(true);
    expect(existsSync(join(root, 'public/art/game/ular-kepala.webp'))).toBe(true);
  });
});

describe('Congklak', () => {
  it('biji tidak pernah hilang, lumbung lawan dilewati, dan permainan selalu selesai', () => {
    for (let seed = 1; seed <= 60; seed += 1) {
      const random = seeded(seed);
      let t = C.newTable((seed % 2) as C.Side), moves = 0;
      while (!C.isOver(t)) {
        const open = C.choices(t), by = t.turn;
        const sown = C.sow(t, open[Math.floor(random() * open.length)])!;
        expect(sown.table.pits.reduce((a, b) => a + b, 0)).toBe(C.TOTAL);
        expect(sown.steps.some(s => s.kind === 'isi' && s.at === C.storeOf(by === 0 ? 1 : 0))).toBe(false);
        expect(sown.table.turn === by).toBe(sown.again);
        t = sown.table; moves += 1;
        expect(moves).toBeLessThan(400);
      }
      const pits = C.finish(t);
      expect(pits[7] + pits[15]).toBe(C.TOTAL);
    }
  });
  it('biji terakhir di lumbung sendiri: jalan lagi. Di lubang sendiri yang kosong: tembak', () => {
    const pits = Array.from({ length: C.PITS }, () => 0);
    const again = C.sow({ pits: pits.map((_, i) => (i === 5 ? 2 : i === 9 ? 68 : 0)), turn: 0 }, 5)!;
    expect([again.again, again.table.turn, again.table.pits[7]]).toEqual([true, 0, 1]);
    const shot = C.sow({ pits: pits.map((_, i) => (i === 1 ? 1 : i === C.facing(2) ? 6 : i === 9 ? 63 : 0)), turn: 0 }, 1)!;
    expect([shot.shot, shot.table.pits[7], shot.table.pits[2], shot.table.pits[C.facing(2)], shot.table.turn]).toEqual([7, 7, 0, 0, 1]);
    expect(C.sow(C.newTable(0), 9)).toBeNull();
  });
  it('komputer selalu memilih lubang yang boleh, dan yang serius lebih kuat dari yang santai', () => {
    let wins = 0;
    for (let seed = 1; seed <= 6; seed += 1) {
      const random = seeded(seed);
      let t = C.newTable((seed % 2) as C.Side);
      while (!C.isOver(t)) { const pit = C.chooseHole(t, t.turn === 0 ? 'sedang' : 'santai', random); expect(C.canSow(t, pit)).toBe(true); t = C.sow(t, pit)!.table; }
      if (C.marginOf(C.finish(t)) > 0) wins += 1;
    }
    expect(wins).toBeGreaterThanOrEqual(4);
  });
});

describe('Level dan lencana', () => {
  it('bintang selalu menaikkan level, tanpa akhir, dan tanpa nilai uang', () => {
    expect(rankOf(0)).toMatchObject({ level: 1, title: 'Kaki Bukit', have: 0 });
    let last = 0;
    for (let stars = 0; stars < 5000; stars += 7) { const r = rankOf(stars); expect(r.level).toBeGreaterThanOrEqual(last); expect(r.have).toBeLessThan(r.need); last = r.level; }
    expect(last).toBeGreaterThan(40);
    const words = readFileSync(join(root, 'components/agent/game/naik.ts'), 'utf8').replace(/^\/\/.*$/gm, '') + readFileSync(join(root, 'components/agent/game/Lencana.tsx'), 'utf8').replace(/<p className="agn-shelf__note">.*<\/p>/, '');
    expect(words).not.toMatch(/\bRp\b|\bkoin\b|\bkomisi\b|\bsaldo\b|\bvoucher\b/);
  });
  it('tiap game bisa memberi bintang dan lencana, dan gambarnya ada', () => {
    const best: Record<AgentGameId, GameEvent> = {
      kuis: { game: 'kuis', right: 12, top: true, chances: 3 }, beda: { game: 'beda', round: 12 },
      kata: { game: 'kata', won: true, tries: 1, length: 10, daily: true, streak: 7, level: 15 }, tumpuk: { game: 'tumpuk', height: 60 },
      catur: { game: 'catur', result: 'menang', level: 'serius' }, tegel: { game: 'tegel', rows: 75, most: 3 },
      ular: { game: 'ular', eaten: 50, length: 54, level: 11 }, congklak: { game: 'congklak', result: 'menang', level: 'serius', margin: 20 },
    };
    let c = NOTHING;
    for (const g of AGENT_GAMES) {
      expect(starsFor(best[g.id]), g.id).toBeGreaterThan(0);
      const { next, reward } = climb(c, best[g.id], AGENT_GAMES.length);
      expect(reward.badges.length, g.id).toBeGreaterThan(0);
      c = next;
    }
    c = climb(c, { game: 'catur', result: 'menang', level: 'santai' }, 8).next;
    c = climb(c, { game: 'catur', result: 'menang', level: 'sedang' }, 8).next;
    for (let i = 0; i < 6; i += 1) c = climb(c, best.congklak, 8).next;
    expect([...c.badges].sort()).toEqual(BADGES.map(b => b.id).sort());
    expect(new Set(c.badges).size).toBe(c.badges.length);
    for (const b of BADGES) expect(statSync(join(root, `public/art/game/lencana-${b.id}.webp`)).size, b.id).toBeLessThan(26 * 1024);
  });
  it('rekor lama ikut dihitung sekali, tersimpan per akun, dan tahan isi yang rusak', () => {
    saveTower(AGENT, 30); saveSpot(AGENT, { best: 6, calm: false });
    const before = loadClimbed(AGENT);
    expect(before.badges).toEqual(expect.arrayContaining(['menara', 'jeli']));
    const reward = earn(AGENT, { game: 'tumpuk', height: 10 });
    expect([reward.gained, loadClimbed(AGENT).stars]).toEqual([2, before.stars + 2]);
    expect(loadClimbed('mitra-b')).toEqual(NOTHING);
    localStorage.setItem(`surepath:agent-game:naik:${AGENT}`, '{"version":1,"stars":-4,"played":["x",3,"kuis"],"badges":["puncak","palsu"]}');
    expect(loadClimbed(AGENT)).toEqual({ stars: 0, played: ['kuis'], badges: ['puncak'] });
  });
});

describe('Simpanan di HP', () => {
  it('permainan yang belum selesai dilanjutkan, yang rusak dimulai baru', () => {
    const board = T.newBoard(seeded(2)), garden = { ...U.newGarden(seeded(2)), left: -1 }, table = C.sow(C.newTable(0), 3)!.table;
    saveTegel(AGENT, { best: 5, calm: true, board }); saveSnake(AGENT, { best: 6, calm: false, garden }); saveCongklak(AGENT, { wins: 2, level: 'serius', table }); saveClock(AGENT, 30);
    expect([loadTegel(AGENT), loadSnake(AGENT), loadCongklak(AGENT), loadClock(AGENT)]).toEqual([{ best: 5, calm: true, board }, { best: 6, calm: false, garden }, { wins: 2, level: 'serius', table }, 30]);
    expect(loadClock('mitra-b')).toBe(60);
    for (const g of ['tegel', 'ular', 'congklak', 'catur-waktu']) localStorage.setItem(`surepath:agent-game:${g}:${AGENT}`, '{"version":1,"best":"a","board":{"grid":[1]},"garden":[],"table":{"pits":[9]},"level":"x","seconds":7}');
    expect([loadTegel(AGENT), loadSnake(AGENT), loadCongklak(AGENT), loadClock(AGENT)]).toEqual([{ best: 0, calm: false, board: null }, { best: 0, calm: false, garden: null }, { wins: 0, level: 'santai', table: null }, 60]);
  });
});

describe('Layar', () => {
  const calls = { onExit: vi.fn(), onOpenNews: vi.fn(), onDismissNews: vi.fn(), onOpened: vi.fn(), onOpenGame: vi.fn() };
  const show = (game: AgentGameId | null, news: GameNews | null = null) => render(<AgentGame agentId={AGENT} game={game} opening={null} news={news} {...calls} />);
  const press = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
  /** Maju sedikit demi sedikit, supaya layarnya ikut diperbarui di antaranya. */
  const wait = async (ms: number) => { for (let left = ms; left > 0; left -= 500) await act(async () => { await vi.advanceTimersByTimeAsync(Math.min(500, left)); }); };

  it('Tegel Jadul: mulai dijeda, dijatuhkan, tersimpan, dan berhenti saat ada kabar', async () => {
    vi.useFakeTimers();
    const { rerender } = show('tegel');
    expect(screen.getByText('Ketuk untuk mulai')).toBeInTheDocument();
    await wait(5000);
    expect(loadTegel(AGENT).board).toBeNull();
    press('Jatuhkan'); press('Jatuhkan');
    await wait(50);
    const placed = () => loadTegel(AGENT).board!.grid.filter(c => c > 0).length;
    const first = placed();
    expect(first).toBeGreaterThanOrEqual(2);
    rerender(<AgentGame agentId={AGENT} game="tegel" opening={null} news={{ id: 'n1', title: 'Order perlu foto tambahan' }} {...calls} />);
    await wait(20_000);
    expect(placed()).toBe(first);
    expect(screen.getByRole('alert')).toHaveTextContent('Order perlu foto tambahan');
    // Sesudah kabarnya ditutup, tegelnya menunggu disentuh.
    rerender(<AgentGame agentId={AGENT} game="tegel" opening={null} news={null} {...calls} />);
    expect(screen.getByText('Ketuk untuk lanjut')).toBeInTheDocument();
    await wait(5000);
    expect(placed()).toBe(first);
  });

  it('Congklak: pilih lawan, sebar biji, lalu lawan membalas', async () => {
    vi.useFakeTimers();
    vi.spyOn(Math, 'random').mockImplementation(seeded(7));
    show('congklak');
    press(/^Kura-kura/);
    expect(screen.getByText('Pilih satu lubang di sisi kanan')).toBeInTheDocument();
    press('Lubang Anda ke-1, 5 biji');
    const mine = loadCongklak(AGENT).table!;
    expect(mine.pits).toEqual(C.sow(C.newTable(0), 0)!.table.pits);
    for (let i = 0; i < 120 && !(screen.queryByText('Pilih satu lubang di sisi kanan') || screen.queryByText('Masuk lumbung, Anda jalan lagi')); i += 1) await wait(1000);
    const t = loadCongklak(AGENT).table!;
    expect(t.pits.reduce((a, b) => a + b, 0)).toBe(C.TOTAL);
    expect(t.turn).toBe(0);
    if (mine.turn === 1) expect(t.pits[15]).toBeGreaterThanOrEqual(mine.pits[15]);
    expect(screen.getAllByRole('button', { name: /^Lubang/ })).toHaveLength(14);
  });

  it('Ular Kebun: tetap terbuka tanpa kanvas dan memberi tahu caranya', () => {
    show('ular');
    expect(screen.getByText('Geser jari untuk mulai')).toBeInTheDocument();
    for (const name of ['Kiri', 'Atas', 'Bawah', 'Kanan', 'Santai']) expect(screen.getByRole('button', { name })).toBeEnabled();
  });

  it('daftar game: level dan semua lencana bisa dilihat', () => {
    show(null);
    press(/Kaki Bukit/);
    expect(screen.getAllByRole('listitem')).toHaveLength(BADGES.length);
    expect(screen.getByText(/tidak bisa ditukar uang atau koin/)).toBeInTheDocument();
  });
});

describe('Berkas', () => {
  it('gambar baru ada, ringan, dan seluruh folder game tetap kecil', () => {
    const folder = join(root, 'public/art/game');
    const names = ['tokoh-kura', 'tokoh-kancil', 'tokoh-hantu', 'bintang', 'papan-congklak', ...[0, 1, 2, 3].map(n => `biji-${n}`), ...AGENT_GAMES.flatMap(g => [`sampul-${g.id}`])];
    for (const n of names) { const f = join(folder, `${n}.webp`); expect(existsSync(f), n).toBe(true); expect(statSync(f).size, n).toBeLessThan(60 * 1024); }
    expect(readdirSync(folder).reduce((sum, f) => sum + statSync(join(folder, f)).size, 0)).toBeLessThan(3.5 * 1024 * 1024);
  });
  it('tidak memanggil server, tidak menyebut nama siapa pun, dan tidak memakai nama game orang lain', () => {
    const dir = join(root, 'components/agent/game');
    for (const f of readdirSync(dir)) {
      const src = readFileSync(join(dir, f), 'utf8');
      expect(src, f).not.toMatch(/fetch\(|supabase|invoke\(|agent\.name|full_name/);
      expect(src, f).not.toMatch(/tetris|nokia/i);
    }
  });
});
