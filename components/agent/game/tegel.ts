// Tegel Jadul: aturan. Tegel jatuh ke papan 8 x 14; baris yang penuh terpasang
// dan hilang. Papan, bentuk, dan nilainya milik game ini sendiri. Isinya hanya
// angka, jadi permainan yang belum selesai bisa disimpan dan dilanjutkan.
export const COLS = 8;
export const ROWS = 14;
/** Baris yang dibutuhkan untuk naik satu tingkat, dan untuk mendapat satu palu. */
export const ROWS_PER_LEVEL = 8;
export const ROWS_PER_HAMMER = 10;
export const MAX_HAMMERS = 3;

type Cell = readonly [x: number, y: number];
export interface Shape { size: number; cells: readonly Cell[]; /** Nomor gambar ubin, 1 sampai 8. */ tile: number; /** Seberapa sering muncul dalam satu kantong. */ often: number }
/** Bentuk tegel dari dua sampai lima ubin. */
export const SHAPES: readonly Shape[] = [
  { size: 2, cells: [[0, 0], [1, 0]], tile: 7, often: 1 },
  { size: 3, cells: [[0, 1], [1, 1], [2, 1]], tile: 1, often: 2 },
  { size: 2, cells: [[0, 0], [0, 1], [1, 1]], tile: 3, often: 2 },
  { size: 2, cells: [[0, 0], [1, 0], [0, 1], [1, 1]], tile: 4, often: 2 },
  { size: 3, cells: [[0, 0], [1, 0], [0, 1], [1, 1], [0, 2]], tile: 6, often: 1 },
  { size: 3, cells: [[0, 0], [1, 0], [0, 1], [1, 1], [1, 2]], tile: 8, often: 1 },
  { size: 3, cells: [[0, 0], [0, 1], [0, 2], [1, 2], [2, 2]], tile: 2, often: 1 },
  { size: 3, cells: [[0, 0], [2, 0], [0, 1], [1, 1], [2, 1]], tile: 5, often: 1 },
];

export interface Piece { shape: number; turn: number; x: number; y: number }
export interface TegelBoard {
  /** 0 = kosong, selain itu nomor ubin. Baris demi baris dari atas. */
  grid: number[];
  piece: Piece;
  /** Bentuk berikutnya; dua yang pertama terlihat. */
  bag: number[];
  score: number;
  rows: number;
  /** Baris terbanyak yang pernah penuh sekaligus di permainan ini. */
  most: number;
  hammers: number;
}

const TURNED: readonly (readonly (readonly Cell[])[])[] = SHAPES.map(s => {
  const turns: Cell[][] = [s.cells.map(([x, y]) => [x, y] as const)];
  for (let i = 1; i < 4; i += 1) turns.push(turns[i - 1].map(([x, y]) => [s.size - 1 - y, x] as const));
  return turns;
});
export const cellsOf = (p: Piece): Cell[] => TURNED[p.shape][p.turn & 3].map(([x, y]) => [p.x + x, p.y + y] as const);
export const fits = (grid: readonly number[], p: Piece): boolean => cellsOf(p).every(([x, y]) => x >= 0 && x < COLS && y < ROWS && (y < 0 || grid[y * COLS + x] === 0));

function newBag(random: () => number): number[] {
  const bag = SHAPES.flatMap((s, i) => Array.from({ length: s.often }, () => i));
  for (let i = bag.length - 1; i > 0; i -= 1) { const j = Math.floor(random() * (i + 1)); [bag[i], bag[j]] = [bag[j], bag[i]]; }
  return bag;
}
const refill = (bag: readonly number[], random: () => number) => (bag.length >= 3 ? [...bag] : [...bag, ...newBag(random)]);
/** Tegel baru muncul di tengah, tepat di atas papan. */
function enter(shape: number): Piece {
  const cells = TURNED[shape][0];
  const low = Math.max(...cells.map(c => c[1]));
  return { shape, turn: 0, x: Math.floor((COLS - SHAPES[shape].size) / 2), y: -1 - low };
}
export function newBoard(random: () => number = Math.random): TegelBoard {
  const [first, ...bag] = newBag(random);
  return { grid: Array.from({ length: COLS * ROWS }, () => 0), piece: enter(first), bag: refill(bag, random), score: 0, rows: 0, most: 0, hammers: 1 };
}

export const levelOf = (b: Pick<TegelBoard, 'rows'>): number => Math.floor(b.rows / ROWS_PER_LEVEL) + 1;
/** Jeda jatuh satu baris, milidetik. */
export const fallEvery = (level: number): number => Math.max(110, Math.round(820 * 0.87 ** (level - 1)));

export function shift(b: TegelBoard, dx: number, dy: number): TegelBoard | null {
  const piece = { ...b.piece, x: b.piece.x + dx, y: b.piece.y + dy };
  return fits(b.grid, piece) ? { ...b, piece } : null;
}
/** Memutar; bila mentok, digeser sedikit supaya tetap bisa. */
export function spin(b: TegelBoard): TegelBoard | null {
  for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, -1], [2, 0], [-2, 0]]) {
    const piece = { ...b.piece, turn: (b.piece.turn + 1) & 3, x: b.piece.x + dx, y: b.piece.y + dy };
    if (fits(b.grid, piece)) return { ...b, piece };
  }
  return null;
}
/** Tempat tegel ini mendarat bila dijatuhkan sekarang. */
export function landing(b: TegelBoard): Piece {
  let p = b.piece;
  while (fits(b.grid, { ...p, y: p.y + 1 })) p = { ...p, y: p.y + 1 };
  return p;
}
export const fullRows = (grid: readonly number[]): number[] => Array.from({ length: ROWS }, (_, y) => y).filter(y => grid.slice(y * COLS, (y + 1) * COLS).every(c => c > 0));

const ROW_POINTS = [0, 10, 30, 60] as const;
export interface Placed { board: TegelBoard; /** Papan sebelum baris yang penuh hilang. */ filled: number[]; full: number[]; over: boolean; hammer: boolean }
/** Menempelkan tegel di tempatnya, membuang baris yang penuh, lalu memunculkan yang berikutnya. */
export function settle(b: TegelBoard, random: () => number = Math.random): Placed {
  const grid = [...b.grid];
  const cells = cellsOf(b.piece);
  const tile = SHAPES[b.piece.shape].tile;
  for (const [x, y] of cells) if (y >= 0) grid[y * COLS + x] = tile;
  const full = fullRows(grid);
  const kept = grid.filter((_, i) => !full.includes(Math.floor(i / COLS)));
  const next = [...Array.from({ length: full.length * COLS }, () => 0), ...kept];
  const rows = b.rows + full.length;
  const hammer = b.hammers < MAX_HAMMERS && Math.floor(rows / ROWS_PER_HAMMER) > Math.floor(b.rows / ROWS_PER_HAMMER);
  const bag = refill(b.bag, random);
  const piece = enter(bag[0]);
  const board: TegelBoard = {
    grid: next, piece, bag: refill(bag.slice(1), random), rows, most: Math.max(b.most, full.length),
    score: b.score + ROW_POINTS[Math.min(3, full.length)] * levelOf(b), hammers: b.hammers + (hammer ? 1 : 0),
  };
  // Selesai bila ada ubin yang tertinggal di atas papan.
  return { board, filled: grid, full, hammer, over: cells.some(([, y]) => y < 0) };
}
/** Palu: membongkar dua baris terbawah yang berisi. */
export function smash(b: TegelBoard): TegelBoard | null {
  if (b.hammers === 0 || b.grid.every(c => c === 0)) return null;
  const kept = b.grid.slice(0, (ROWS - 2) * COLS);
  const grid = [...Array.from({ length: 2 * COLS }, () => 0), ...kept];
  let piece = b.piece;
  while (!fits(grid, piece)) piece = { ...piece, y: piece.y - 1 };
  return { ...b, grid, piece, hammers: b.hammers - 1 };
}

const whole = (v: unknown, most: number): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= most;
/** Membaca permainan yang tersimpan; yang rusak dianggap tidak ada. */
export function readBoard(raw: unknown): TegelBoard | null {
  const b = raw as Partial<TegelBoard> | null | undefined;
  if (!b || typeof b !== 'object' || !Array.isArray(b.grid) || b.grid.length !== COLS * ROWS || !b.grid.every(c => whole(c, 8))) return null;
  const p = b.piece as Partial<Piece> | undefined;
  if (!p || !whole(p.shape, SHAPES.length - 1) || !whole(p.turn, 3) || !Number.isInteger(p.x) || !Number.isInteger(p.y)) return null;
  if (!Array.isArray(b.bag) || b.bag.length < 2 || b.bag.length > 40 || !b.bag.every(s => whole(s, SHAPES.length - 1))) return null;
  if (!whole(b.score, 1e7) || !whole(b.rows, 1e6) || !whole(b.most, 5) || !whole(b.hammers, MAX_HAMMERS)) return null;
  const board: TegelBoard = { grid: b.grid, piece: { shape: p.shape, turn: p.turn, x: p.x!, y: p.y! }, bag: b.bag, score: b.score, rows: b.rows, most: b.most, hammers: b.hammers };
  return fits(board.grid, board.piece) ? board : null;
}
