// Congklak: aturan. Papan tujuh lubang tiap sisi dengan satu lumbung untuk tiap
// pemain. Biji disebar satu per satu searah jarum jam, lumbung lawan dilewati.
//
// Nomor tempat mengikuti arah sebar: 0 sampai 6 lubang Anda, 7 lumbung Anda,
// 8 sampai 14 lubang lawan, 15 lumbung lawan.
export type Side = 0 | 1;
export const HOLES = 7;
export const SEEDS = 5;
export const PITS = 16;
export const TOTAL = HOLES * 2 * SEEDS;
export const storeOf = (side: Side): number => (side === 0 ? 7 : 15);
export const holesOf = (side: Side): number[] => Array.from({ length: HOLES }, (_, i) => i + (side === 0 ? 0 : 8));
const ownerOf = (pit: number): Side => (pit < 8 ? 0 : 1);
/** Lubang di seberangnya. */
export const facing = (pit: number): number => 14 - pit;

export interface Table { pits: number[]; turn: Side }
export const newTable = (turn: Side = 0): Table => ({ pits: Array.from({ length: PITS }, (_, i) => (i === 7 || i === 15 ? 0 : SEEDS)), turn });

/** Satu gerakan di papan, berurutan, supaya layar bisa memperlihatkannya. */
export type Step =
  | { kind: 'ambil'; at: number }
  | { kind: 'isi'; at: number }
  /** Biji terakhir jatuh di lubang sendiri yang kosong: isi seberangnya ikut masuk lumbung. */
  | { kind: 'tembak'; at: number; foe: number; store: number };
export interface Sown { table: Table; steps: Step[]; /** Biji terakhir masuk lumbung sendiri: jalan lagi. */ again: boolean; shot: number; stored: number }

export const canSow = (t: Table, pit: number): boolean => ownerOf(pit) === t.turn && pit !== storeOf(t.turn) && t.pits[pit] > 0;
export const choices = (t: Table): number[] => holesOf(t.turn).filter(p => t.pits[p] > 0);

export function sow(t: Table, pit: number): Sown | null {
  if (!canSow(t, pit)) return null;
  const pits = [...t.pits];
  const mine = storeOf(t.turn), foe = storeOf(t.turn === 0 ? 1 : 0);
  const steps: Step[] = [];
  let at = pit, shot = 0;
  // Selama biji terakhir jatuh di lubang yang berisi, isinya diambil lalu disebar lagi.
  for (;;) {
    let hand = pits[at];
    pits[at] = 0;
    steps.push({ kind: 'ambil', at });
    while (hand > 0) {
      at = (at + 1) % PITS;
      if (at === foe) at = (at + 1) % PITS;
      pits[at] += 1;
      hand -= 1;
      steps.push({ kind: 'isi', at });
    }
    if (at === mine || pits[at] === 1) break;
  }
  const again = at === mine;
  if (!again && ownerOf(at) === t.turn && pits[facing(at)] > 0) {
    shot = pits[facing(at)] + 1;
    steps.push({ kind: 'tembak', at, foe: facing(at), store: mine });
    pits[mine] += shot;
    pits[at] = 0;
    pits[facing(at)] = 0;
  }
  return { table: { pits, turn: again ? t.turn : t.turn === 0 ? 1 : 0 }, steps, again, shot, stored: pits[mine] - t.pits[mine] };
}

/** Selesai bila yang mendapat giliran tidak punya biji; sisanya masuk lumbung pemiliknya. */
export const isOver = (t: Table): boolean => choices(t).length === 0;
export function finish(t: Table): number[] {
  const pits = [...t.pits];
  for (const side of [0, 1] as const) for (const p of holesOf(side)) { pits[storeOf(side)] += pits[p]; pits[p] = 0; }
  return pits;
}
/** Selisih lumbung Anda dan lawan di akhir permainan. */
export const marginOf = (pits: readonly number[]): number => pits[7] - pits[15];

export type CongklakLevel = 'santai' | 'sedang' | 'serius';
/** Berapa langkah ke depan yang dipikirkan komputer. */
const DEPTH: Record<CongklakLevel, number> = { santai: 1, sedang: 3, serius: 9 };
const THINK_MS = 260;

function value(t: Table, depth: number, low: number, high: number, side: Side, until: number): number {
  if (isOver(t)) { const p = finish(t); return (p[storeOf(side)] - p[storeOf(side === 0 ? 1 : 0)]) * 3; }
  if (depth === 0 || performance.now() > until) return t.pits[storeOf(side)] - t.pits[storeOf(side === 0 ? 1 : 0)];
  const best = t.turn === side;
  let v = best ? -Infinity : Infinity;
  for (const p of choices(t)) {
    const next = value(sow(t, p)!.table, depth - 1, low, high, side, until);
    if (best) { v = Math.max(v, next); low = Math.max(low, v); } else { v = Math.min(v, next); high = Math.min(high, v); }
    if (low >= high) break;
  }
  return v;
}
/** Memilih lubang untuk giliran ini. Tingkat santai sering memilih yang biasa saja. */
export function chooseHole(t: Table, level: CongklakLevel, random: () => number = Math.random): number {
  const open = choices(t);
  if (level === 'santai' && random() < 0.45) return open[Math.floor(random() * open.length)];
  const until = performance.now() + THINK_MS;
  let pickNow = open[0];
  for (let depth = 1; depth <= DEPTH[level]; depth += 1) {
    const scored = open.map(p => ({ p, v: value(sow(t, p)!.table, depth - 1, -Infinity, Infinity, t.turn, until) + random() * 0.01 }));
    if (depth > 1 && performance.now() > until) break;
    pickNow = scored.reduce((a, b) => (b.v > a.v ? b : a)).p;
  }
  return pickNow;
}

/** Membaca permainan yang tersimpan; yang rusak dianggap tidak ada. */
export function readTable(raw: unknown): Table | null {
  const t = raw as Partial<Table> | null | undefined;
  if (!t || typeof t !== 'object' || (t.turn !== 0 && t.turn !== 1) || !Array.isArray(t.pits) || t.pits.length !== PITS) return null;
  if (!t.pits.every(n => Number.isInteger(n) && n >= 0) || t.pits.reduce((a, b) => a + b, 0) !== TOTAL) return null;
  return { pits: [...t.pits], turn: t.turn };
}
