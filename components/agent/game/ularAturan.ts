// Ular Kebun: aturan. Ular makan buah dan makin panjang. Pinggir kebun tembus
// ke seberang; yang mengakhiri permainan hanya badan sendiri dan batu. Tiap lima
// buah naik satu tingkat: ularnya lebih cepat dan batunya bertambah.
export const COLS = 13;
export const ROWS = 15;
export const FRUITS_PER_LEVEL = 5;
export const FRUITS = ['mangga', 'apel', 'semangka', 'pisang', 'jeruk'] as const;
/** Buah bonus: muncul sebentar, nilainya lebih besar. */
export const BONUS = 'belimbing';
const BONUS_EVERY = 6;
const BONUS_STEPS = 42;
const MOST_ROCKS = 16;

export type Turn = 0 | 1 | 2 | 3;
/** atas, kanan, bawah, kiri. */
export const DIRS: ReadonlyArray<readonly [number, number]> = [[0, -1], [1, 0], [0, 1], [-1, 0]];
export interface Garden {
  /** Petak badan dari kepala ke ekor. */
  snake: number[];
  /** Petak yang baru ditinggalkan ekor, untuk menggambar gerak halus; -1 bila baru tumbuh. */
  left: number;
  dir: Turn;
  fruit: { at: number; kind: number };
  bonus: { at: number; steps: number } | null;
  rocks: number[];
  eaten: number;
  score: number;
}
const at = (x: number, y: number) => ((y + ROWS) % ROWS) * COLS + ((x + COLS) % COLS);
export const xy = (cell: number): readonly [number, number] => [cell % COLS, Math.floor(cell / COLS)];
export const levelOf = (g: Pick<Garden, 'eaten'>): number => Math.floor(g.eaten / FRUITS_PER_LEVEL) + 1;
/** Jeda satu petak, milidetik. */
export const stepEvery = (level: number): number => Math.max(92, Math.round(235 * 0.92 ** (level - 1)));

function freeCell(taken: ReadonlySet<number>, random: () => number): number {
  const open: number[] = [];
  for (let c = 0; c < COLS * ROWS; c += 1) if (!taken.has(c)) open.push(c);
  return open.length === 0 ? -1 : open[Math.floor(random() * open.length)];
}
const takenBy = (g: Omit<Garden, 'fruit'> & { fruit: Garden['fruit'] | null }) => new Set([...g.snake, ...g.rocks, ...(g.fruit ? [g.fruit.at] : []), ...(g.bonus ? [g.bonus.at] : [])]);

export function newGarden(random: () => number = Math.random): Garden {
  const y = Math.floor(ROWS / 2);
  const g = { snake: [at(5, y), at(4, y), at(3, y)], left: at(2, y), dir: 1 as Turn, bonus: null, rocks: [], eaten: 0, score: 0, fruit: null };
  return { ...g, fruit: { at: at(9, y), kind: Math.floor(random() * FRUITS.length) } };
}

/** Batu baru: jauh dari kepala, dan tidak pernah menempel batu lain supaya tidak ada jalan buntu. */
function addRocks(g: Garden, count: number, random: () => number): number[] {
  const rocks = [...g.rocks];
  const [hx, hy] = xy(g.snake[0]);
  for (let tries = 0; rocks.length < Math.min(MOST_ROCKS, g.rocks.length + count) && tries < 60; tries += 1) {
    const cell = freeCell(takenBy({ ...g, rocks }), random);
    if (cell < 0) break;
    const [x, y] = xy(cell);
    const dx = Math.min(Math.abs(x - hx), COLS - Math.abs(x - hx)), dy = Math.min(Math.abs(y - hy), ROWS - Math.abs(y - hy));
    if (dx + dy < 5) continue;
    if (rocks.some(r => { const [rx, ry] = xy(r); return Math.abs(rx - x) <= 1 && Math.abs(ry - y) <= 1; })) continue;
    if (x === 0 || y === 0 || x === COLS - 1 || y === ROWS - 1) continue;
    rocks.push(cell);
  }
  return rocks;
}

export type Bite = 'buah' | 'bonus' | null;
export interface Moved { garden: Garden; bite: Bite; crashed: boolean; levelUp: boolean }
/** Maju satu petak ke arah `dir`; berbalik arah langsung diabaikan. `calm`: tanpa batu. */
export function crawl(g: Garden, dir: Turn, calm = false, random: () => number = Math.random): Moved {
  const heading = (dir + 2) % 4 === g.dir ? g.dir : dir;
  const [x, y] = xy(g.snake[0]);
  const head = at(x + DIRS[heading][0], y + DIRS[heading][1]);
  const bite: Bite = head === g.fruit.at ? 'buah' : g.bonus?.at === head ? 'bonus' : null;
  // Ekor ikut maju, jadi petaknya boleh diisi kepala, kecuali ular sedang tumbuh.
  const body = bite === 'buah' ? g.snake : g.snake.slice(0, -1);
  if (body.includes(head) || g.rocks.includes(head)) return { garden: { ...g, dir: heading }, bite: null, crashed: true, levelUp: false };
  const level = levelOf(g);
  let next: Garden = {
    ...g, snake: [head, ...body], dir: heading, left: bite === 'buah' ? -1 : g.snake[g.snake.length - 1],
    score: g.score + (bite === 'buah' ? 10 * level : bite === 'bonus' ? 50 * level : 0),
    bonus: bite === 'bonus' || !g.bonus || g.bonus.steps <= 1 ? null : { ...g.bonus, steps: g.bonus.steps - 1 },
  };
  let levelUp = false;
  if (bite === 'buah') {
    const eaten = g.eaten + 1;
    levelUp = eaten % FRUITS_PER_LEVEL === 0;
    next = { ...next, eaten };
    if (levelUp && !calm) next = { ...next, rocks: addRocks(next, 2, random) };
    const cell = freeCell(takenBy({ ...next, fruit: null }), random);
    if (cell >= 0) next = { ...next, fruit: { at: cell, kind: Math.floor(random() * FRUITS.length) } };
    if (eaten % BONUS_EVERY === 0) { const b = freeCell(takenBy(next), random); if (b >= 0) next = { ...next, bonus: { at: b, steps: BONUS_STEPS } }; }
  }
  return { garden: next, bite, crashed: false, levelUp };
}

const cellOk = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < COLS * ROWS;
/** Membaca permainan yang tersimpan; yang rusak dianggap tidak ada. */
export function readGarden(raw: unknown): Garden | null {
  const g = raw as Partial<Garden> | null | undefined;
  if (!g || typeof g !== 'object' || !Array.isArray(g.snake) || g.snake.length < 3 || !g.snake.every(cellOk) || new Set(g.snake).size !== g.snake.length) return null;
  if (![0, 1, 2, 3].includes(g.dir as number) || !g.fruit || !cellOk(g.fruit.at) || !Number.isInteger(g.fruit.kind) || !FRUITS[g.fruit.kind]) return null;
  if (!Array.isArray(g.rocks) || g.rocks.length > MOST_ROCKS || !g.rocks.every(cellOk)) return null;
  const num = (v: unknown) => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < 1e7;
  if (!num(g.eaten) || !num(g.score)) return null;
  const bonus = g.bonus && cellOk(g.bonus.at) && num(g.bonus.steps) ? { at: g.bonus.at, steps: g.bonus.steps } : null;
  return { snake: g.snake, left: -1, dir: g.dir as Turn, fruit: { at: g.fruit.at, kind: g.fruit.kind }, bonus, rocks: g.rocks, eaten: g.eaten!, score: g.score! };
}
