// @vitest-environment jsdom
// Catur di Agent App: aturan, tautan giliran, simpanan di HP, daftar game, dan
// layarnya.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '@testing-library/jest-dom/vitest';
import {
  endOf, from, GREEN, KNIGHT, legalMoves, newGame, parseFen, perft, play, promotion, QUEEN, replay, rewind, think, to, WHITE, type ChessGame,
} from '../../components/agent/game/caturAturan';
import {
  newMatchId, openWhatsApp, readPastedTurn, readTurnHash, receiveTurn, turnHash, turnMessage, turnUrl, type Match, type TurnLink,
} from '../../components/agent/game/link';
import { dropMatch, loadClock, loadMatches, saveMatch } from '../../components/agent/game/progress';
import { AGENT_GAMES, type AgentGameId } from '../../components/agent/game/registry';
import AgentGame, { type GameNews, type GameOpening } from '../../components/agent/game/AgentGame';

const root = join(__dirname, '..', '..');
const read = (rel: string) => readFileSync(join(root, rel), 'utf8');
const AGENT = 'mitra-a';

function seeded(seed: number) {
  let s = seed;
  return () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };
}
const square = (name: string) => (8 - Number(name[1])) * 16 + 'abcdefgh'.indexOf(name[0]);
/** Memainkan langkah seperti `e2e4`. */
function chess(...moves: string[]): ChessGame {
  return moves.reduce((g, m) => {
    const move = legalMoves(g.position).find(x => from(x) === square(m.slice(0, 2)) && to(x) === square(m.slice(2, 4)));
    expect(move, m).toBeDefined();
    return play(g, move!)!;
  }, newGame());
}
const linked = (over: Partial<Match> = {}): Match => ({ id: 'abcd1234', mode: 'link', level: 'sedang', me: 0, text: '', ...over });
const turnLink = (over: Partial<TurnLink> = {}): TurnLink => ({ game: 'catur', id: 'abcd1234', text: '', reaction: -1, resigned: false, ...over });

beforeEach(() => { localStorage.clear(); });
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); });

describe('Catur: aturan', () => {
  it('jumlah langkahnya sama dengan angka baku', () => {
    expect(perft(parseFen(), 3)).toBe(8902);
    expect(perft(parseFen('r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1'), 2)).toBe(2039);
    expect(perft(parseFen('8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1'), 3)).toBe(2812);
    expect(perft(parseFen('r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1'), 2)).toBe(264);
  });

  it('mengenali skakmat, pat, dan bidak yang tidak cukup', () => {
    expect(chess('f2f3', 'e7e5', 'g2g4', 'd8h4').end).toEqual({ kind: 'mat', winner: GREEN });
    expect(endOf(parseFen('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1'))).toEqual({ kind: 'pat' });
    expect(endOf(parseFen('7k/8/6K1/8/8/8/8/8 b - - 0 1'))).toEqual({ kind: 'kurang-bidak' });
    expect(chess('g1f3', 'g8f6', 'f3g1', 'f6g8', 'g1f3', 'g8f6', 'f3g1', 'f6g8').end).toEqual({ kind: 'tiga-kali' });
  });

  it('permainan acak bisa disimpan sebagai teks dan diputar ulang persis', () => {
    const random = seeded(3);
    for (let n = 0; n < 12; n += 1) {
      let g = newGame();
      while (!g.end && g.moves.length < 160) { const moves = legalMoves(g.position); g = play(g, moves[Math.floor(random() * moves.length)])!; }
      expect(g.text).toMatch(/^[0-9A-Za-z]*$/);
      const again = replay(g.text)!;
      expect(again.moves).toEqual(g.moves);
      expect(again.end).toEqual(g.end);
      expect(rewind(g, 1).moves).toHaveLength(g.moves.length - 1);
    }
    expect(replay('zzzz')).toBeNull();
  });

  it('komputer mengambil skakmat yang tersedia', () => {
    const g = chess('e2e4', 'e7e5', 'd1h5', 'b8c6', 'f1c4', 'g8f6');
    for (const level of ['sedang', 'serius'] as const) {
      const move = think(g, level, seeded(1))!;
      expect([from(move), to(move)]).toEqual([square('h5'), square('f7')]);
    }
  });
});

describe('Tautan giliran', () => {
  const g = chess('e2e4', 'e7e5');

  it('bolak-balik utuh, tanpa nama, dan ketahuan bila terpotong atau diubah', () => {
    for (const link of [turnLink({ text: g.text }), turnLink({ text: g.text, reaction: 2 }), turnLink({ text: g.text, resigned: true })]) {
      const hash = turnHash(link);
      expect(hash).toMatch(/^#main-c[1-5r]?-[a-z0-9]{8}-[0-9A-Za-z]+-[a-z0-9]{2}$/);
      expect(readTurnHash(hash)).toEqual(link);
      expect(readTurnHash(hash.slice(0, -1))).toEqual({ game: link.game, broken: true });
      expect(readTurnHash(hash.replace(link.text, `${link.text}0`))).toEqual({ game: link.game, broken: true });
    }
    expect(readTurnHash('#klien')).toBeNull();
    expect(newMatchId()).toMatch(/^[a-z0-9]{8}$/);
  });

  it('isinya ada di belakang tanda pagar, jadi tidak terkirim ke server', () => {
    const url = new URL(turnUrl(turnLink({ text: g.text })));
    expect(url.origin + url.pathname + url.search).toBe('https://myinsurepath.com/agapps');
    const message = turnMessage(turnLink({ text: g.text }), 2, 'turn');
    expect(readPastedTurn(`Halo\n${message}\n`)).toEqual(turnLink({ text: g.text }));
    expect(readPastedTurn('tidak ada tautan')).toBeNull();
  });

  it('WhatsApp dibuka dengan teksnya saja, penerimanya dipilih mitra', () => {
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    openWhatsApp('Halo & selamat');
    expect(open).toHaveBeenCalledWith('https://wa.me/?text=Halo%20%26%20selamat', '_blank', 'noopener,noreferrer');
  });

  it('permainan baru: yang membuka tautan jadi pemain kedua', () => {
    const one = chess('e2e4');
    expect(receiveTurn([], turnLink({ text: one.text, reaction: 0 }))).toEqual({ kind: 'turn', match: linked({ me: 1, text: one.text }), previous: null, reaction: 0, resigned: false });
    expect(receiveTurn([], turnLink({ text: one.text, resigned: true }))).toEqual({ kind: 'refused', reason: 'finished' });
    expect(receiveTurn([], turnLink({ text: '' }))).toEqual({ kind: 'refused', reason: 'broken' });
    expect(receiveTurn([], turnLink({ text: 'zzzz' }))).toEqual({ kind: 'refused', reason: 'broken' });
  });

  it('hanya menerima satu langkah baru, saat memang giliran rekan', () => {
    const one = chess('e2e4'), two = g, three = chess('e2e4', 'e7e5', 'g1f3');
    const mine = linked({ text: one.text });
    expect(receiveTurn([mine], turnLink({ text: two.text }))).toMatchObject({ kind: 'turn', previous: one.text, match: { me: 0, text: two.text } });
    expect(receiveTurn([mine], turnLink({ text: one.text }))).toMatchObject({ kind: 'known', older: false });
    expect(receiveTurn([linked({ text: two.text })], turnLink({ text: one.text }))).toMatchObject({ kind: 'known', older: true });
    expect(receiveTurn([mine], turnLink({ text: three.text }))).toEqual({ kind: 'refused', reason: 'different' });
    expect(receiveTurn([linked({ text: two.text })], turnLink({ text: three.text }))).toEqual({ kind: 'refused', reason: 'different' });
    expect(receiveTurn([mine], turnLink({ text: chess('d2d4', 'e7e5').text }))).toEqual({ kind: 'refused', reason: 'different' });
    expect(receiveTurn([mine], turnLink({ text: one.text, resigned: true }))).toMatchObject({ kind: 'turn', resigned: true });
  });
});

describe('Simpanan permainan', () => {
  it('terpisah per akun, satu permainan lokal dan paling banyak lima dengan rekan', () => {
    const text = chess('e2e4').text;
    for (let i = 0; i < 7; i += 1) saveMatch(AGENT, 'catur', linked({ id: `rekan00${i}`, text }));
    saveMatch(AGENT, 'catur', { id: 'lokal001', mode: 'bot', level: 'serius', me: 1, text });
    saveMatch(AGENT, 'catur', { id: 'lokal002', mode: 'two', level: 'sedang', me: 0, text: '' });
    expect(loadMatches(AGENT, 'catur').map(m => m.id)).toEqual(['lokal002', 'rekan006', 'rekan005', 'rekan004', 'rekan003', 'rekan002']);
    saveMatch(AGENT, 'catur', linked({ id: 'rekan003', text }));
    expect(loadMatches(AGENT, 'catur')[0].id).toBe('rekan003');
    expect(loadMatches('mitra-b', 'catur')).toEqual([]);
    dropMatch(AGENT, 'catur', 'rekan003');
    expect(loadMatches(AGENT, 'catur')).toHaveLength(5);
  });

  it('mengabaikan simpanan yang rusak', () => {
    const key = `surepath:agent-game:catur:${AGENT}`;
    localStorage.setItem(key, '{rusak');
    expect(loadMatches(AGENT, 'catur')).toEqual([]);
    localStorage.setItem(key, JSON.stringify({ version: 1, matches: [linked({ text: 'zzzz' }), { id: 'x' }, null, linked({ me: 3 as 0 }), linked()] }));
    expect(loadMatches(AGENT, 'catur')).toHaveLength(1);
  });
});

describe('Layar', () => {
  const calls = { onExit: vi.fn(), onOpenGame: vi.fn(), onOpened: vi.fn(), onOpenNews: vi.fn(), onDismissNews: vi.fn() };
  const show = (game: AgentGameId | null, opening: GameOpening | null = null, news: GameNews | null = null) =>
    render(<AgentGame agentId={AGENT} game={game} opening={opening} news={news} {...calls} />);
  const wait = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
  const press = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
  const cell = (name: string) => screen.getByRole('button', { name: new RegExp(`^${name}(,|$)`) });
  const move = (a: string, b: string) => { fireEvent.click(cell(a)); fireEvent.click(cell(b)); };

  beforeEach(() => { vi.useFakeTimers(); vi.clearAllMocks(); });

  it('daftar game: membuka yang baru, dan melanjutkan yang tersimpan', () => {
    const first = show(null);
    press(/^Kuis Puncak/);
    expect(calls.onOpenGame).toHaveBeenLastCalledWith('kuis');
    press(/^Catur/);
    expect(calls.onOpenGame).toHaveBeenLastCalledWith('catur', 'baru');
    first.unmount();

    saveMatch(AGENT, 'catur', { id: 'lokal001', mode: 'bot', level: 'sedang', me: 0, text: chess('e2e4', 'e7e5').text });
    saveMatch(AGENT, 'catur', linked({ text: chess('e2e4').text, sent: true }));
    saveMatch(AGENT, 'catur', linked({ id: 'rekan002', me: 1, text: chess('d2d4').text }));
    show(null);
    expect(screen.getByText('Lanjut, langkah ke-3')).toBeInTheDocument();
    expect(screen.getByText('Menunggu balasan rekan')).toBeInTheDocument();
    expect(screen.getByText('Giliran Anda, langkah ke-2')).toBeInTheDocument();
    press(/^Catur.*Lanjut/);
    expect(calls.onOpenGame).toHaveBeenLastCalledWith('catur');
    expect(loadMatches(AGENT, 'catur')[0].id).toBe('lokal001');
  });

  it('daftar game: menempel pesan dari WhatsApp', () => {
    show(null);
    press(/^Tempel tautan giliran/);
    const box = screen.getByLabelText(/Tempel pesan dari rekan/);
    fireEvent.change(box, { target: { value: 'halo' } });
    press('Buka giliran');
    expect(screen.getByRole('alert')).toHaveTextContent('Tautan gilirannya tidak ada');
    const link = turnLink({ text: chess('e2e4').text });
    fireEvent.change(box, { target: { value: turnMessage(link, 1, 'turn') } });
    press('Buka giliran');
    expect(calls.onOpenGame).toHaveBeenLastCalledWith('catur', link);
  });

  it('Catur: komputer membalas, dan langkah bisa diurungkan', async () => {
    show('catur');
    press(/^Kura-kura/);
    expect(screen.getByText('Ketuk satu bidak putih untuk mulai')).toBeInTheDocument();
    fireEvent.click(cell('e2'));
    expect(screen.getByText('Ketuk salah satu titik untuk jalan')).toBeInTheDocument();
    fireEvent.click(cell('e2'));
    move('e2', 'e4');
    expect(cell('e4')).toHaveAccessibleName('e4, pion putih');
    await wait(900);
    // Lawan berpikir dulu, jadi langkahnya bisa diikuti.
    expect(replay(loadMatches(AGENT, 'catur')[0].text)!.moves).toHaveLength(1);
    await wait(3500);
    expect(replay(loadMatches(AGENT, 'catur')[0].text)!.moves).toHaveLength(2);
    press('Urungkan');
    expect(loadMatches(AGENT, 'catur')[0].text).toBe('');
    expect(cell('e2')).toHaveAccessibleName('e2, pion putih');
  });

  it('Catur: berdua di satu HP sampai skakmat, dan pion memilih jadi apa', async () => {
    show('catur', 'baru');
    press(/^Berdua di satu HP/);
    for (const m of ['f2f3', 'e7e5', 'g2g4', 'd8h4']) move(m.slice(0, 2), m.slice(2));
    await wait(800);
    expect(screen.getByRole('heading', { name: 'Hijau menang' })).toBeInTheDocument();
    cleanup();

    const text = chess('a2a4', 'b7b5', 'a4b5', 'a7a6', 'b5a6', 'c8b7', 'a6b7', 'h7h6').text;
    saveMatch(AGENT, 'catur', { id: 'lokal003', mode: 'two', level: 'sedang', me: 0, text });
    show('catur');
    move('b7', 'a8');
    press('kuda');
    const last = replay(loadMatches(AGENT, 'catur')[0].text)!.moves.at(-1)!;
    expect(promotion(last)).toBe(KNIGHT);
    expect(promotion(last)).not.toBe(QUEEN);
  });

  it('Catur: giliran datang lewat tautan, dibalas, dan diterima HP rekan', async () => {
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    const first = chess('e2e4');
    show('catur', turnLink({ text: first.text, reaction: 0 }));
    expect(calls.onOpened).toHaveBeenCalledTimes(1);
    await wait(700);
    expect(screen.getByText('Langkah bagus')).toBeInTheDocument();
    expect(screen.getByText('Ketuk satu bidak hijau untuk mulai')).toBeInTheDocument();
    expect(screen.queryByText('Kirim langkah ini ke rekan')).toBeNull();
    move('e7', 'e5');
    press('Kirim lewat WhatsApp');
    expect(screen.getAllByText('Menunggu balasan rekan').length).toBeGreaterThan(0);
    const sent = readPastedTurn(decodeURIComponent(String(open.mock.calls[0][0])))!;
    expect(receiveTurn([linked({ text: first.text })], sent)).toMatchObject({ kind: 'turn', match: { me: 0, text: chess('e2e4', 'e7e5').text } });
  });

  it('Catur: tautan yang tidak cocok tidak mengubah papan', () => {
    saveMatch(AGENT, 'catur', linked({ text: chess('e2e4').text }));
    show('catur', turnLink({ text: chess('d2d4', 'e7e5').text }));
    expect(screen.getByRole('heading', { name: 'Tautannya tidak cocok' })).toBeInTheDocument();
    expect(loadMatches(AGENT, 'catur')[0].text).toBe(chess('e2e4').text);
  });

  it('Catur: waktu habis menjalankan satu langkah, dan permainan dijeda bila tidak ada orang', async () => {
    saveMatch(AGENT, 'catur', { id: 'lokal006', mode: 'bot', level: 'santai', me: 0, text: chess('e2e4', 'e7e5').text });
    show('catur');
    // Maju sedetik demi sedetik, supaya layarnya ikut diperbarui di antaranya.
    const pass = async (seconds: number) => { for (let i = 0; i < seconds; i += 1) await wait(1000); };
    const count = () => replay(loadMatches(AGENT, 'catur')[0].text)!.moves.length;
    await pass(55);
    expect(count()).toBe(2);
    await pass(12);
    expect(count()).toBe(4);
    await pass(80);
    expect(count()).toBe(6);
    // Dua kali habis tanpa sentuhan: dijeda, bidaknya tidak jalan sendiri terus.
    await pass(150);
    expect(count()).toBe(6);
    expect(screen.getByText('Dijeda, ketuk papan untuk lanjut')).toBeInTheDocument();
  });

  it('Catur: waktu bisa dimatikan dan pilihannya diingat', async () => {
    saveMatch(AGENT, 'catur', { id: 'lokal007', mode: 'bot', level: 'santai', me: 0, text: chess('e2e4', 'e7e5').text });
    show('catur');
    fireEvent.click(screen.getAllByRole('button', { name: /[Ww]aktu/ })[0]);
    press('Tanpa waktu');
    press('Kembali ke papan');
    await wait(400_000);
    expect(replay(loadMatches(AGENT, 'catur')[0].text)!.moves).toHaveLength(2);
    expect(loadClock(AGENT)).toBe(0);
  });

  it('Catur: lawan komputer menyapa, dan tertawa saat dicolek', async () => {
    show('catur', 'baru');
    press(/^Kancil/);
    expect(screen.getByText('Hati-hati, saya cerdik.')).toBeInTheDocument();
    press('Colek Kancil');
    expect(document.querySelector('[data-mood="tertawa"], [data-mood="kaget"]')).not.toBeNull();
  });

  it('Catur: petunjuk menyalakan satu langkah yang sah, tanpa menjalankannya', async () => {
    saveMatch(AGENT, 'catur', { id: 'lokal005', mode: 'bot', level: 'santai', me: 0, text: chess('e2e4', 'e7e5', 'd1h5', 'b8c6', 'f1c4', 'g8f6').text });
    const { container } = show('catur');
    press('Petunjuk');
    await wait(3000);
    expect(screen.getByText('Coba langkah yang menyala')).toBeInTheDocument();
    const lit = [...container.querySelectorAll('[data-hint]')].map(e => e.getAttribute('aria-label')!.slice(0, 2)).sort();
    expect(lit).toEqual(['f7', 'h5']);
    expect(replay(loadMatches(AGENT, 'catur')[0].text)!.moves).toHaveLength(6);
  });

  it('Catur: cara jalan tiap bidak bisa dibaca sebelum mulai', () => {
    show('catur', 'baru');
    press('Cara jalan tiap bidak');
    expect(screen.getAllByRole('listitem')).toHaveLength(6);
    press('Mengerti');
    expect(screen.getByRole('button', { name: /^Kancil/ })).toBeInTheDocument();
  });

  it('kabar pekerjaan tampil di atas papan dan bisa dibuka', () => {
    const news = { id: 'n1', title: 'Order perlu foto tambahan', body: 'Order Siti menunggu foto depan.' };
    for (const game of ['catur', null] as const) {
      show(game, null, news);
      expect(screen.getByRole('alert')).toHaveTextContent(news.title);
      press('Buka');
      press('Nanti saja');
      cleanup();
    }
    expect(calls.onOpenNews).toHaveBeenCalledTimes(2);
    expect(calls.onDismissNews).toHaveBeenCalledTimes(2);
  });
});

describe('Berkas dan pintu', () => {
  it('semua gambarnya ada dan ringan', () => {
    const files = [
      ...['putih', 'hijau'].flatMap(c => [...'pnbrqk'].map(k => `catur-${c}-${k}`)),
      ...AGENT_GAMES.map(g => `sampul-${g.id}`),
    ];
    for (const name of files) {
      const file = join(root, 'public/art/game', `${name}.webp`);
      expect(existsSync(file), name).toBe(true);
      expect(statSync(file).size, name).toBeLessThan(26 * 1024);
    }
  });

  it('nama berkas game tidak bentrok di Mac, yang tidak membedakan huruf besar', () => {
    const names = readdirSync(join(root, 'components/agent/game')).map(f => f.replace(/\.tsx?$/, '').toLowerCase());
    expect(new Set(names).size).toBe(names.length);
  });

  it('tiap game punya alamat dan layar sendiri', () => {
    const routes = read('components/agent/agentRoutes.ts');
    const portal = read('components/agent/AgentPortal.tsx');
    for (const g of AGENT_GAMES) {
      expect(routes).toContain(`'game-${g.id}': 'game-${g.id}'`);
      expect(portal).toContain(`case 'game-${g.id}':`);
    }
    expect(portal).toContain("const GAME_SCREENS = ['game', ...AGENT_GAMES.map(g => `game-${g.id}`)]");
  });

  it('setelah masuk, tautan giliran tidak hilang dari alamat', () => {
    const app = read('App.tsx');
    expect(app.indexOf('/^#main-c/')).toBeGreaterThan(0);
    expect(app.indexOf('/^#main-c/')).toBeLessThan(app.indexOf(': rolePath(userWithVersion));'));
  });

  it('tidak menyebut nama siapa pun dan tidak memanggil server', () => {
    for (const file of ['Catur.tsx', 'GameHub.tsx', 'link.ts', 'shared.tsx', 'progress.ts', 'Tokoh.tsx', 'MoveClock.tsx']) {
      const src = read(`components/agent/game/${file}`);
      expect(src, file).not.toMatch(/fetch\(|supabase|invoke\(|agent\.name|full_name/);
    }
    const css = read('src/styles/agent-game-board.css');
    expect(css).toMatch(/prefers-reduced-motion: reduce/);
    expect(css).not.toMatch(/url\(['"]?https?:/);
  });

  it('putih jalan lebih dulu', () => { expect(newGame().position.turn).toBe(WHITE); });
});
