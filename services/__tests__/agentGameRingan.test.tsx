// @vitest-environment jsdom
// Empat game ringan di Agent App: Kuis Puncak, Cari Beda, Tebak Kata, Tumpuk Balok.
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '@testing-library/jest-dom/vitest';
import AgentGame, { type GameNews } from '../../components/agent/game/AgentGame';
import { changesAt, DIFFERENCES, drawPicture, spotAt } from '../../components/agent/game/beda';
import { dayNumber, judge, keyMarks, practiceWord, refusal, shareText, wordOfDay, WORDS } from '../../components/agent/game/kata';
import { answerQuestion, applyHelp, campBelow, CHANCES, levelAt, nextQuestion, questionOf, remember, stageOf, startClimb, TOP, type Climb } from '../../components/agent/game/kuis';
import { loadQuiz, loadSpot, loadTower, loadWord, saveQuiz, saveSpot, saveTower, saveWord } from '../../components/agent/game/progress';
import type { AgentGameId } from '../../components/agent/game/registry';
import { QUESTIONS } from '../../components/agent/game/soalKuis';
import { PATHY_OPEN_EVENT } from '../../components/shared/PathyChat';
import { CLOSE, drop, heightOf, newTower, slideAt, START_WIDTH } from '../../components/agent/game/tumpuk';

const root = join(__dirname, '..', '..');
const AGENT = 'mitra-a';
function seeded(seed: number) {
  let s = seed;
  return () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };
}
beforeEach(() => { localStorage.clear(); });
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); });

describe('Kuis Puncak', () => {
  it('soalnya lengkap, tidak dobel, dan pendek', () => {
    expect(new Set(QUESTIONS.map(q => q.id)).size).toBe(QUESTIONS.length);
    expect(new Set(QUESTIONS.map(q => q.ask)).size).toBe(QUESTIONS.length);
    for (const q of QUESTIONS) {
      expect(new Set(q.options).size, q.id).toBe(4);
      expect(q.src.length, q.id).toBeGreaterThan(1);
      expect(q.ask.length, q.id).toBeLessThanOrEqual(90);
      for (const o of q.options) expect(o.length, `${q.id} ${o}`).toBeLessThanOrEqual(34);
    }
    for (const level of [1, 2, 3, 4]) expect(QUESTIONS.filter(q => q.level === level).length).toBeGreaterThanOrEqual(24);
  });

  it('dua belas jawaban benar sampai ke puncak, makin tinggi makin sulit', () => {
    const random = seeded(3);
    let seen: string[] = [];
    let c = startClimb(seen, random);
    for (let i = 0; i < TOP; i += 1) {
      expect(questionOf(c).level).toBe(levelAt(i));
      expect([...c.order].sort()).toEqual([0, 1, 2, 3]);
      seen = remember(seen, c.id);
      c = nextQuestion(answerQuestion(c, 0)!.climb, seen, random);
    }
    expect(stageOf(c)).toBe('top');
    expect(new Set(seen).size).toBe(TOP);
    expect(c.score).toBe(3 * (100 + 200 + 300 + 400) + 500 + 3 * 250);
  });

  it('jawaban salah turun ke tenda, dan yang ketiga menutup permainan', () => {
    let c: Climb = { ...startClimb([], seeded(5)), step: 6, highest: 6 };
    c = answerQuestion(c, 2)!.climb;
    expect([c.step, c.chances, stageOf(c)]).toEqual([4, CHANCES - 1, 'ask']);
    expect([campBelow(3), campBelow(4), campBelow(11)]).toEqual([0, 4, 8]);
    c = answerQuestion(answerQuestion(c, 1)!.climb, 1)!.climb;
    expect(stageOf(c)).toBe('over');
    expect(answerQuestion(c, 0)).toBeNull();
  });

  it('tiap bantuan hanya sekali', () => {
    const c = startClimb([], seeded(9));
    const cut = applyHelp(c, 'buang', [], seeded(1));
    expect(cut.gone).toHaveLength(2);
    expect(cut.gone).not.toContain(0);
    expect(applyHelp(cut, 'buang', [])).toBe(cut);
    const other = applyHelp(cut, 'ganti', [c.id], seeded(2));
    expect(other.id).not.toBe(c.id);
    expect(other.gone).toEqual([]);
    const safe = applyHelp(other, 'ulang', []);
    const spared = answerQuestion(safe, 3)!;
    expect([spared.verdict, spared.climb.chances, spared.climb.gone]).toEqual(['spared', CHANCES, [3]]);
    expect(answerQuestion(spared.climb, 3)).toBeNull();
    expect(answerQuestion(spared.climb, 1)!.verdict).toBe('wrong');
  });

  it('soal yang baru muncul tidak keluar lagi sampai setingkat itu habis', () => {
    const easy = QUESTIONS.filter(q => q.level === 1).map(q => q.id);
    expect(startClimb(easy.slice(1), seeded(4)).id).toBe(easy[0]);
    expect(startClimb(easy, seeded(4)).id).toBe(easy[0]);
  });
});

describe('Cari Beda', () => {
  it('tiap gambar punya tepat lima perbedaan yang bisa diketuk', () => {
    for (let round = 1; round <= 9; round += 1) {
      for (let seed = 1; seed <= 40; seed += 1) {
        const p = drawPicture(round, seeded(seed * 77 + round));
        const find = (side: typeof p.top, key: number) => JSON.stringify(side.find(i => i.key === key) ?? null);
        const keys = [...new Set([...p.top, ...p.bottom].map(i => i.key))];
        const changed = keys.filter(k => find(p.top, k) !== find(p.bottom, k)).sort((a, b) => a - b);
        expect(changed, `ronde ${round}`).toEqual(p.spots.map(s => s.key).sort((a, b) => a - b));
        expect(changed).toHaveLength(DIFFERENCES);
        const found: number[] = [];
        for (const s of p.spots) { const hit = spotAt(p.spots, found, s.x, s.y); expect(hit).not.toBeNull(); found.push(hit!.key); }
        expect(new Set(found).size).toBe(DIFFERENCES);
        for (const i of [...p.top, ...p.bottom]) expect(existsSync(join(root, `public/art/game/beda-${i.art}.webp`)), i.art).toBe(true);
      }
    }
  });
  it('ronde awal hanya memakai perbedaan yang besar', () => {
    expect(new Set(changesAt(1))).toEqual(new Set(['hilang', 'warna']));
    expect(changesAt(5)).toContain('geser');
  });
});

describe('Tebak Kata', () => {
  it('daftar katanya bersih, dan tiap kata muncul sekali sebelum berulang', () => {
    expect(new Set(WORDS).size).toBe(WORDS.length);
    for (const w of WORDS) expect(w).toMatch(/^[A-Z]{5}$/);
    expect(new Set(WORDS.map((_, i) => wordOfDay(i + 1))).size).toBe(WORDS.length);
    expect(practiceWord(3, seeded(8))).not.toBe(wordOfDay(3));
  });
  it('hari berganti pada tengah malam WIB', () => {
    expect([Date.UTC(2026, 11, 24, 17), Date.UTC(2026, 11, 25, 16, 59), Date.UTC(2026, 11, 25, 17)].map(dayNumber)).toEqual([1, 1, 2]);
  });
  it('menilai huruf yang sama dua kali dengan benar', () => {
    expect(judge('KAKAK', 'KABAR')).toEqual(['pas', 'pas', 'tidak', 'pas', 'tidak']);
    expect(judge('ANGIN', 'NANAS')).toEqual(['ada', 'ada', 'tidak', 'tidak', 'ada']);
    expect(keyMarks(['KERAS'], 'KABAR')).toEqual({ K: 'pas', E: 'tidak', R: 'ada', A: 'pas', S: 'tidak' });
  });
  it('menolak dengan alasan yang jelas', () => {
    expect(refusal('KAB', 'KABAR', [])).toBe('Lengkapi lima hurufnya');
    expect(refusal('KBRTS', 'KABAR', [])).toBe('Kata butuh huruf hidup');
    expect(refusal('KERAS', 'KABAR', ['KERAS'])).toBe('Kata itu sudah dicoba');
    expect(refusal('KERAS', 'KABAR', [])).toBeNull();
  });
  it('pesan untuk rekan tidak membocorkan katanya', () => {
    const word = wordOfDay(4);
    expect(shareText(4, ['AAAAA', word], true).toUpperCase()).not.toContain(word);
  });
});

describe('Tumpuk Balok', () => {
  it('yang pas utuh, yang meleset terpotong, yang luput mengakhiri', () => {
    const t = newTower();
    const perfect = drop(t, 0.5 + CLOSE * 0.9);
    expect([perfect.perfect, perfect.landed!.w, perfect.landed!.x]).toEqual([true, START_WIDTH, 0.5]);
    const off = drop(t, 0.6);
    expect(off.landed!.w).toBeCloseTo(START_WIDTH - 0.1);
    expect(off.cut!.w).toBeCloseTo(0.1);
    expect(off.landed!.x - off.landed!.w / 2).toBeCloseTo(0.6 - START_WIDTH / 2);
    expect(drop(t, 0.5 + START_WIDTH).landed).toBeNull();
  });
  it('tiga kali pas beruntun melebarkan balok lagi', () => {
    let t = drop(newTower(), 0.62).tower;
    const narrow = t.slabs[1].w;
    for (let i = 0; i < 3; i += 1) t = drop(t, t.slabs[t.slabs.length - 1].x).tower;
    expect(t.slabs[4].w).toBeGreaterThan(narrow);
    expect(heightOf(t)).toBe(4);
  });
  it('baloknya selalu melewati menara', () => {
    for (const h of [0, 1, 20, 60]) {
      const xs = Array.from({ length: 400 }, (_, i) => slideAt(h, 0.3, i * 0.02));
      expect(Math.min(...xs)).toBeLessThan(0.2);
      expect(Math.max(...xs)).toBeGreaterThan(0.8);
    }
  });
});

describe('Simpanan di HP', () => {
  it('terpisah per mitra dan tahan isi yang rusak', () => {
    saveQuiz(AGENT, { best: 900, seen: [QUESTIONS[0].id] });
    saveSpot(AGENT, { best: 4, calm: true });
    saveTower(AGENT, 21);
    expect([loadQuiz(AGENT).best, loadSpot(AGENT), loadTower(AGENT)]).toEqual([900, { best: 4, calm: true }, 21]);
    expect([loadQuiz('mitra-b').best, loadTower('mitra-b')]).toEqual([0, 0]);
    for (const g of ['kuis', 'beda', 'kata', 'tumpuk']) localStorage.setItem(`surepath:agent-game:${g}:${AGENT}`, '{"version":1,"best":-5,"seen":[3,"x"],"guesses":["<b>",7],"day":"a"}');
    expect(loadQuiz(AGENT)).toEqual({ best: 0, seen: [] });
    expect(loadSpot(AGENT)).toEqual({ best: 0, calm: false });
    expect(loadWord(AGENT)).toEqual({ day: 0, guesses: [], hinted: false, lastWin: 0, streak: 0 });
    expect(loadTower(AGENT)).toBe(0);
  });
});

describe('Layar', () => {
  const calls = { onExit: vi.fn(), onOpenNews: vi.fn(), onDismissNews: vi.fn(), onOpened: vi.fn(), onOpenGame: vi.fn() };
  const show = (game: AgentGameId | null, news: GameNews | null = null) => render(<AgentGame agentId={AGENT} game={game} opening={null} news={news} {...calls} />);
  const press = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));

  it('Kuis Puncak: soal langsung tampil, jawaban benar naik satu langkah', () => {
    vi.useFakeTimers();
    show('kuis');
    const question = QUESTIONS.find(q => q.ask === screen.getByRole('heading', { level: 2 }).textContent)!;
    expect(question.level).toBe(1);
    fireEvent.click(screen.getByText(question.options[0]));
    expect(screen.getByRole('status')).toHaveTextContent('Benar, naik satu langkah');
    act(() => { vi.advanceTimersByTime(1100); });
    expect(screen.getByRole('heading', { level: 2 })).not.toHaveTextContent(question.ask);
    expect(screen.getByLabelText('Skor 100')).toBeInTheDocument();
  });

  it('Kuis Puncak: tiga jawaban salah menutup permainan dan menyimpan skor terbaik', () => {
    vi.useFakeTimers();
    show('kuis');
    const answer = (right: boolean) => {
      const q = QUESTIONS.find(x => x.ask === screen.getByRole('heading', { level: 2 }).textContent)!;
      fireEvent.click(screen.getByText(q.options[right ? 0 : 2]));
      act(() => { vi.advanceTimersByTime(2300); });
    };
    answer(true); answer(false); answer(false); answer(false);
    expect(screen.getByRole('heading', { name: 'Pendakian selesai' })).toBeInTheDocument();
    expect(loadQuiz(AGENT).best).toBe(100);
    press('Main lagi');
    expect(screen.getByLabelText('Skor 0')).toBeInTheDocument();
  });

  it('Cari Beda: waktunya habis, yang terlewat diperlihatkan, lalu bisa diulang', () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'performance', 'Date'] });
    const { container } = show('beda');
    expect(screen.getByText('Temukan 5 perbedaan')).toBeInTheDocument();
    act(() => { vi.advanceTimersByTime(101_000); });
    expect(container.querySelectorAll('[data-state="missed"]').length).toBe(2 * DIFFERENCES);
    act(() => { vi.advanceTimersByTime(3000); });
    press('Main lagi');
    expect(screen.getByText('Temukan 5 perbedaan')).toBeInTheDocument();
  });

  it('Cari Beda: waktunya berhenti saat Pathy dibuka, dan jalan lagi begitu layarnya disentuh', () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'performance', 'Date'] });
    const { container } = show('beda');
    act(() => { window.dispatchEvent(new Event(PATHY_OPEN_EVENT)); });
    act(() => { vi.advanceTimersByTime(200_000); });
    expect(container.querySelectorAll('[data-state="missed"]')).toHaveLength(0);
    fireEvent.pointerDown(screen.getByRole('region', { name: 'Cari Beda' }));
    act(() => { vi.advanceTimersByTime(101_000); });
    expect(container.querySelectorAll('[data-state="missed"]')).toHaveLength(2 * DIFFERENCES);
  });

  it('Cari Beda: tanpa waktu, dan pilihannya diingat', () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'performance', 'Date'] });
    show('beda');
    press('Tanpa waktu');
    act(() => { vi.advanceTimersByTime(200_000); });
    expect(screen.getByText('Temukan 5 perbedaan')).toBeInTheDocument();
    expect(loadSpot(AGENT).calm).toBe(true);
  });

  it('Tebak Kata: kata hari ini ketemu dan tersimpan', () => {
    const word = wordOfDay(dayNumber(Date.now()));
    show('kata');
    for (const c of word.slice(1)) press(c);
    press('Tebak');
    expect(screen.getByText('Ketemu!')).toBeInTheDocument();
    expect(loadWord(AGENT)).toMatchObject({ guesses: [word], streak: 1 });
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    press('Tantang rekan lewat WhatsApp');
    expect(decodeURIComponent(String(open.mock.calls[0][0])).toUpperCase()).not.toContain(word);
    press('Latihan kata lain');
    expect(screen.getByRole('button', { name: 'Tebak' })).toBeInTheDocument();
    expect(loadWord(AGENT).guesses).toEqual([word]);
  });

  it('Tebak Kata: satu huruf bantuan, sekali', () => {
    saveWord(AGENT, { day: dayNumber(Date.now()), guesses: [], hinted: false, lastWin: 0, streak: 0 });
    const { container } = show('kata');
    press('Beri satu huruf');
    expect(container.querySelector('[data-ghost]')).toHaveTextContent(wordOfDay(dayNumber(Date.now()))[1]);
    expect(screen.getByRole('button', { name: 'Petunjuk sudah dipakai' })).toBeDisabled();
  });

  it('Tumpuk Balok: tetap terbuka tanpa kanvas dan memberi tahu caranya', () => {
    show('tumpuk');
    expect(screen.getByRole('button', { name: 'Taruh balok' })).toBeInTheDocument();
    expect(screen.getByText('Ketuk layar')).toBeInTheDocument();
  });

  it('kabar pekerjaan tampil di semua game', () => {
    for (const game of ['kuis', 'beda', 'kata', 'tumpuk'] as const) {
      show(game, { id: 'n1', title: 'Order perlu foto tambahan' });
      expect(screen.getByRole('alert')).toHaveTextContent('Order perlu foto tambahan');
      cleanup();
    }
  });

  it('gambarnya ada dan ringan', () => {
    for (const name of ['sampul-kuis', 'sampul-beda', 'sampul-kata', 'sampul-tumpuk', 'beda-latar-desa', 'beda-latar-pantai', 'beda-latar-kota', 'beda-pendaki', 'beda-tenda', 'beda-bendera']) {
      const file = join(root, 'public/art/game', `${name}.webp`);
      expect(existsSync(file), name).toBe(true);
      expect(statSync(file).size, name).toBeLessThan(26 * 1024);
      expect(readFileSync(file).subarray(8, 12).toString(), name).toBe('WEBP');
    }
  });
});
