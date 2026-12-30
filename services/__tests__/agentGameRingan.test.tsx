// @vitest-environment jsdom
// Empat game ringan di Agent App: Kuis Puncak, Cari Beda, Tebak Kata, Tumpuk Balok.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '@testing-library/jest-dom/vitest';
import AgentGame, { type GameNews } from '../../components/agent/game/AgentGame';
import { changesAt, differencesAt, drawPicture, placesAfter, secondsAt, spotAt, THEMES, type Theme } from '../../components/agent/game/beda';
import { challengeWord, dayNumber, fillRow, FIRST_DAYS, hintsFor, judge, keyMarks, lengthAt, LONGEST, openAt, refusal, settledAt, shareText, SHORTEST, themeOf, wordOfDay, WORDS, wordsOf } from '../../components/agent/game/kata';
import { answerQuestion, applyHelp, campBelow, CHANCES, levelAt, nextQuestion, questionOf, remember, stageOf, startClimb, TOP, type Climb } from '../../components/agent/game/kuis';
import { loadClimbed, loadQuiz, loadSpot, loadTower, loadWord, saveQuiz, saveSpot, saveTower, saveWord } from '../../components/agent/game/progress';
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
  const places = Object.keys(THEMES) as Theme[];
  it('delapan tempat, tiap gambar punya perbedaan yang benar-benar terlihat dan bisa diketuk', () => {
    expect(places).toHaveLength(8);
    const art = new Set(readdirSync(join(root, 'public/art/game')));
    for (const theme of places) {
      expect(art.has(`beda-latar-${theme}.webp`), theme).toBe(true);
      for (let round = 1; round <= 12; round += 1) {
        for (let seed = 1; seed <= 25; seed += 1) {
          const p = drawPicture(round, theme, seeded(seed * 77 + round));
          const find = (side: typeof p.top, key: number) => JSON.stringify(side.find(i => i.key === key) ?? null);
          const keys = [...new Set([...p.top, ...p.bottom].map(i => i.key))];
          const changed = keys.filter(k => find(p.top, k) !== find(p.bottom, k)).sort((a, b) => a - b);
          expect(changed, `${theme}, gambar ${round}`).toEqual(p.spots.map(s => s.key).sort((a, b) => a - b));
          expect(changed.length, `${theme}, gambar ${round}, ${seed}`).toBe(differencesAt(round));
          const found: number[] = [];
          for (const s of p.spots) { const hit = spotAt(p.spots, found, s.x, s.y); expect(hit).not.toBeNull(); found.push(hit!.key); }
          expect(new Set(found).size).toBe(changed.length);
          for (const i of [...p.top, ...p.bottom]) expect(art.has(`beda-${i.art}.webp`), i.art).toBe(true);
        }
      }
    }
  });
  it('tidak pernah habis: gambarnya tidak berulang, dan tempatnya selalu berganti', () => {
    let s = 11;
    const random = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const seen = new Set<string>();
    let last: Theme | null = null;
    for (let turn = 0; turn < 60; turn += 1) {
      const order = placesAfter(last, random);
      expect(order[0]).not.toBe(last);
      expect(new Set(order).size).toBe(places.length);
      for (const theme of order) { seen.add(JSON.stringify(drawPicture(20, theme, random).top)); last = theme; }
    }
    expect(seen.size).toBe(60 * places.length);
  });
  it('mulai dari perbedaan yang besar, lalu makin banyak dan makin halus', () => {
    expect(new Set(changesAt(1))).toEqual(new Set(['hilang', 'warna']));
    expect(changesAt(9)).toContain('geser');
    expect([differencesAt(1), differencesAt(30)]).toEqual([5, 7]);
    expect(secondsAt(1)).toBeGreaterThan(secondsAt(30));
    expect(secondsAt(500)).toBeGreaterThanOrEqual(45);
  });
});

describe('Tebak Kata', () => {
  it('katanya 3 sampai 10 huruf, bersih, bertema, dan tidak dobel', () => {
    expect(new Set(WORDS).size).toBe(WORDS.length);
    expect(WORDS.length).toBeGreaterThan(1700);
    for (const w of WORDS) { expect(w).toMatch(/^[A-Z]{3,10}$/); expect(w, w).toMatch(/[AIUEO]/); expect(themeOf(w), w).not.toBe(''); }
    for (let n = SHORTEST; n <= LONGEST; n += 1) expect(wordsOf(n).length, `${n} huruf`).toBeGreaterThanOrEqual(40);
    // Kata yang bisa menyinggung orang tidak masuk.
    for (const w of ['MATI', 'BUNUH', 'MAYAT', 'KAFIR', 'BABI', 'ANJING', 'JANDA']) expect(WORDS).not.toContain(w);
  });
  it('kata hari-hari pertama tetap seperti yang sudah dimainkan, lalu panjangnya berganti tiap hari', () => {
    expect(FIRST_DAYS.slice(0, 2)).toEqual(['DOMBA', 'GAJAH']);
    FIRST_DAYS.forEach((w, i) => { expect(wordOfDay(i + 1)).toBe(w); expect(WORDS).toContain(w); });
    const year = Array.from({ length: 365 }, (_, i) => wordOfDay(FIRST_DAYS.length + 1 + i));
    for (let i = 1; i < year.length; i += 1) expect(year[i].length).not.toBe(year[i - 1].length);
    expect(new Set(year.map(w => w.length))).toEqual(new Set([3, 4, 5, 6, 7, 8, 9, 10]));
    expect(new Set(year.slice(0, 300)).size).toBe(300);
  });
  it('hari berganti pada tengah malam WIB', () => {
    expect([Date.UTC(2026, 11, 24, 17), Date.UTC(2026, 11, 25, 16, 59), Date.UTC(2026, 11, 25, 17)].map(dayNumber)).toEqual([1, 1, 2]);
  });
  it('Tantangan naik dari 3 ke 10 huruf, lalu bergantian tanpa akhir', () => {
    expect([lengthAt(1), lengthAt(14)]).toEqual([3, 10]);
    for (let level = 2; level <= 14; level += 1) expect(lengthAt(level) - lengthAt(level - 1)).toBeGreaterThanOrEqual(0);
    for (let level = 15; level < 400; level += 1) expect(wordsOf(lengthAt(level)).length).toBeGreaterThan(0);
    const all = wordsOf(3);
    expect(challengeWord(1, all.slice(1), seeded(2))).toBe(all[0]);
    // Semua sudah keluar: yang paling lama keluar dipakai lagi.
    expect(challengeWord(1, [...all.slice(5), ...all.slice(0, 5)], seeded(2))).toBe(all[5]);
  });
  it('huruf yang sudah pasti duduk di tempatnya, sisanya diisi dari kiri', () => {
    expect([openAt('API'), openAt('KABAR'), openAt('GERIMIS'), openAt('PELABUHAN')].map(x => x.length)).toEqual([1, 1, 2, 3]);
    expect([hintsFor('KABAR'), hintsFor('PELABUHAN')]).toEqual([1, 2]);
    const settled = settledAt('KABAR', ['KERAS'], [1]);
    expect([...settled].sort()).toEqual([0, 1, 3]);
    expect(fillRow('KABAR', settled, 'B').join('')).toBe('KABA');
    expect(fillRow('KABAR', settled, 'BR').join('')).toBe('KABAR');
  });
  it('menilai huruf yang sama dua kali dengan benar, juga di kata pendek dan panjang', () => {
    expect(judge('KAKAK', 'KABAR')).toEqual(['pas', 'pas', 'tidak', 'pas', 'tidak']);
    expect(judge('ANGIN', 'NANAS')).toEqual(['ada', 'ada', 'tidak', 'tidak', 'ada']);
    expect(judge('IPA', 'API')).toEqual(['ada', 'pas', 'ada']);
    expect(judge('KERETAAPI', 'KERETAAPI')).toEqual(Array(9).fill('pas'));
    expect(keyMarks(['KERAS'], 'KABAR')).toEqual({ K: 'pas', E: 'tidak', R: 'ada', A: 'pas', S: 'tidak' });
  });
  it('menolak dengan alasan yang jelas', () => {
    expect(refusal('KAB', 'KABAR', [])).toBe('Lengkapi 5 hurufnya');
    expect(refusal('KBRTS', 'KABAR', [])).toBe('Kata butuh huruf hidup');
    expect(refusal('KERAS', 'KABAR', ['KERAS'])).toBe('Kata itu sudah dicoba');
    expect(refusal('KERAS', 'KABAR', [])).toBeNull();
  });
  it('pesan untuk rekan tidak membocorkan katanya', () => {
    for (const day of [1, 4, 9, 40]) expect(shareText(day, ['AAAAA', wordOfDay(day)], true).toUpperCase()).not.toContain(wordOfDay(day));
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
    expect(loadWord(AGENT)).toEqual({ day: 0, guesses: [], hints: [], lastWin: 0, streak: 0, level: 1, seen: [], run: null });
    expect(loadTower(AGENT)).toBe(0);
  });
  it('kata hari ini yang sudah ditebak sebelum pembaruan tetap terbaca', () => {
    localStorage.setItem(`surepath:agent-game:kata:${AGENT}`, JSON.stringify({ version: 1, day: 2, guesses: ['GARAM', 'GAJAH'], hinted: true, lastWin: 2, streak: 2 }));
    expect(loadWord(AGENT)).toMatchObject({ day: 2, guesses: ['GARAM', 'GAJAH'], hints: [], lastWin: 2, streak: 2, level: 1 });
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
    act(() => { vi.advanceTimersByTime(secondsAt(1) * 1000 + 1000); });
    expect(container.querySelectorAll('[data-state="missed"]').length).toBe(2 * differencesAt(1));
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
    act(() => { vi.advanceTimersByTime(secondsAt(1) * 1000 + 1000); });
    expect(container.querySelectorAll('[data-state="missed"]')).toHaveLength(2 * differencesAt(1));
  });

  it('Cari Beda: tanpa waktu, dan pilihannya diingat', () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'performance', 'Date'] });
    show('beda');
    press('Tanpa waktu');
    act(() => { vi.advanceTimersByTime(200_000); });
    expect(screen.getByText('Temukan 5 perbedaan')).toBeInTheDocument();
    expect(loadSpot(AGENT).calm).toBe(true);
  });

  const typeWord = (word: string, settled: ReadonlySet<number>) => { for (let i = 0; i < word.length; i += 1) if (!settled.has(i)) press(word[i]); press('Tebak'); };
  it('Tebak Kata: kata hari ini ketemu, tersimpan, lalu lanjut ke Tantangan', () => {
    const word = wordOfDay(dayNumber(Date.now()));
    show('kata');
    expect(screen.getByText(`${themeOf(word)}, ${word.length} huruf`)).toBeInTheDocument();
    typeWord(word, new Set(openAt(word)));
    expect(screen.getByText('Ketemu!')).toBeInTheDocument();
    expect(loadWord(AGENT)).toMatchObject({ guesses: [word], streak: 1, level: 1 });
    expect(screen.getByText('Tebakan Jitu')).toBeInTheDocument();
    expect(loadClimbed(AGENT)).toMatchObject({ played: ['kata'], badges: ['sekali'] });
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    press('Tantang rekan lewat WhatsApp');
    expect(decodeURIComponent(String(open.mock.calls[0][0])).toUpperCase()).not.toContain(word);
    press('Main Tantangan');
    const run = loadWord(AGENT).run!;
    expect(run.word).toHaveLength(3);
    typeWord(run.word, new Set(openAt(run.word)));
    expect(loadWord(AGENT)).toMatchObject({ level: 2, guesses: [word] });
    press('Level 2, 4 huruf');
    expect(loadWord(AGENT).run!.word).toHaveLength(4);
    expect(screen.getByRole('button', { name: 'Tebak' })).toBeInTheDocument();
  });

  it('Tebak Kata: kata yang belum selesai dilanjutkan, dan bantuannya terbatas', () => {
    const day = dayNumber(Date.now());
    const word = 'PELABUHAN';
    expect(WORDS).toContain(word);
    saveWord(AGENT, { day, guesses: [wordOfDay(day)], hints: [], lastWin: day, streak: 1, level: 12, seen: [word], run: { word, guesses: [], hints: [] } });
    const { container } = show('kata');
    const settled = () => container.querySelectorAll('[data-current] [data-fixed]').length;
    expect(settled()).toBe(openAt(word).length);
    press('Beri satu huruf (2)'); press('Beri satu huruf');
    expect(settled()).toBe(openAt(word).length + 2);
    expect(screen.getByRole('button', { name: 'Petunjuk sudah dipakai' })).toBeDisabled();
    expect(loadWord(AGENT).run).toEqual({ word, guesses: [], hints: [1, 2] });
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
    for (const name of ['sampul-kuis', 'sampul-beda', 'sampul-kata', 'sampul-tumpuk', ...Object.keys(THEMES).map(t => `beda-latar-${t}`), 'beda-pendaki', 'beda-tenda', 'beda-bendera']) {
      const file = join(root, 'public/art/game', `${name}.webp`);
      expect(existsSync(file), name).toBe(true);
      expect(statSync(file).size, name).toBeLessThan(26 * 1024);
      expect(readFileSync(file).subarray(8, 12).toString(), name).toBe('WEBP');
    }
  });
});
