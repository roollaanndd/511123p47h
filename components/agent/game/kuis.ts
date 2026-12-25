// Kuis Puncak: aturan. Dua belas soal mendaki bukit, tiga kesempatan, dan dua
// tenda. Yang salah turun ke tenda terakhir, bukan langsung selesai.
import { QUESTIONS, type Question } from './soalKuis';

export const TOP = 12;
export const CHANCES = 3;
/** Tempat berhenti yang aman, dihitung dari kaki bukit. */
export const CAMPS = [4, 8] as const;
export type Help = 'buang' | 'ganti' | 'ulang';
export const HELPS: readonly Help[] = ['buang', 'ganti', 'ulang'];

export interface Climb {
  /** Soal yang sudah benar, sekaligus tinggi pendaki. */
  step: number;
  highest: number;
  chances: number;
  right: number;
  score: number;
  used: Help[];
  /** Soal sekarang dan urutan tampil pilihannya; pilihan 0 yang benar. */
  id: string;
  order: number[];
  /** Pilihan yang sudah dibuang atau sudah salah ditebak. */
  gone: number[];
  /** Bantuan "Boleh salah sekali" sedang aktif di soal ini. */
  safe: boolean;
}

const BY_ID = new Map(QUESTIONS.map(q => [q.id, q]));
export const questionOf = (c: Pick<Climb, 'id'>): Question => BY_ID.get(c.id)!;
export const levelAt = (step: number): Question['level'] => (Math.min(3, Math.floor(step / 3)) + 1) as Question['level'];
export const campBelow = (step: number): number => [...CAMPS].reverse().find(c => c <= step) ?? 0;
export const stageOf = (c: Climb): 'ask' | 'top' | 'over' => (c.step >= TOP ? 'top' : c.chances <= 0 ? 'over' : 'ask');

function shuffled(random: () => number): number[] {
  const o = [0, 1, 2, 3];
  for (let i = 3; i > 0; i -= 1) { const j = Math.floor(random() * (i + 1)); [o[i], o[j]] = [o[j], o[i]]; }
  return o;
}
/** Soal yang belum muncul lebih dulu. Bila setingkat itu habis, yang paling lama muncul dipakai lagi. */
export function drawQuestion(step: number, seen: readonly string[], random: () => number): string {
  const pool = QUESTIONS.filter(q => q.level === levelAt(step));
  const fresh = pool.filter(q => !seen.includes(q.id));
  if (fresh.length > 0) return fresh[Math.floor(random() * fresh.length)].id;
  return pool.reduce((a, b) => (seen.indexOf(a.id) <= seen.indexOf(b.id) ? a : b)).id;
}
/** Riwayat soal: yang terbaru di belakang, tidak pernah dobel. */
export const remember = (seen: readonly string[], id: string): string[] => [...seen.filter(s => s !== id), id];

const ask = (step: number, seen: readonly string[], random: () => number) =>
  ({ id: drawQuestion(step, seen, random), order: shuffled(random), gone: [] as number[], safe: false });

export function startClimb(seen: readonly string[], random: () => number = Math.random): Climb {
  return { step: 0, highest: 0, chances: CHANCES, right: 0, score: 0, used: [], ...ask(0, seen, random) };
}
export type Verdict = 'right' | 'spared' | 'wrong';
/** Menjawab. Soal berikutnya baru diambil lewat `nextQuestion`, supaya jawabannya sempat terlihat. */
export function answerQuestion(c: Climb, option: number): { climb: Climb; verdict: Verdict } | null {
  if (stageOf(c) !== 'ask' || c.gone.includes(option)) return null;
  if (option === 0) {
    const step = c.step + 1;
    const bonus = step === TOP ? 500 + c.chances * 250 : 0;
    return { verdict: 'right', climb: { ...c, step, highest: Math.max(c.highest, step), right: c.right + 1, score: c.score + levelAt(c.step) * 100 + bonus } };
  }
  if (c.safe) return { verdict: 'spared', climb: { ...c, safe: false, gone: [...c.gone, option] } };
  return { verdict: 'wrong', climb: { ...c, chances: c.chances - 1, step: campBelow(c.step) } };
}
export function nextQuestion(c: Climb, seen: readonly string[], random: () => number = Math.random): Climb {
  return stageOf(c) === 'ask' ? { ...c, ...ask(c.step, seen, random) } : c;
}
export function applyHelp(c: Climb, help: Help, seen: readonly string[], random: () => number = Math.random): Climb {
  if (stageOf(c) !== 'ask' || c.used.includes(help)) return c;
  const used = [...c.used, help];
  if (help === 'ulang') return { ...c, used, safe: true };
  if (help === 'ganti') return { ...c, used, ...ask(c.step, seen, random) };
  const wrong = [1, 2, 3].filter(o => !c.gone.includes(o));
  while (wrong.length > 1) { const i = Math.floor(random() * wrong.length); c = { ...c, gone: [...c.gone, wrong[i]] }; wrong.splice(i, 1); }
  return { ...c, used };
}
