// Tumpuk Balok: aturan. Satu ketukan menaruh balok; bagian yang menggantung
// terpotong. Satuan lebar: 1 = lebar layar permainan.
export interface Slab { x: number; w: number }
export interface Tower {
  /** Dari bawah ke atas; yang pertama adalah alasnya. */
  slabs: Slab[];
  /** Taruhan pas berturut-turut. */
  streak: number;
  perfect: number;
}
export const START_WIDTH = 0.52;
/** Selisih yang masih dianggap pas. */
export const CLOSE = 0.016;
const GROW_EVERY = 3;
const GROW = 0.045;

export const newTower = (): Tower => ({ slabs: [{ x: 0.5, w: START_WIDTH }], streak: 0, perfect: 0 });
export const heightOf = (t: Tower) => t.slabs.length - 1;
/** Kecepatan geser balok, satuan lebar per detik. */
export const speedAt = (height: number) => Math.min(1.15, 0.42 + height * 0.016);

/** Letak tengah balok yang sedang bergeser bolak-balik, `t` detik sejak muncul. */
export function slideAt(height: number, width: number, t: number): number {
  const reach = 0.5 + width / 2 - 0.06;
  const period = (4 * reach) / speedAt(height);
  const p = (((t / period) % 1) + 1) % 1;
  // Berangkat dari kiri dan kanan bergantian.
  const wave = p < 0.5 ? -1 + 4 * p : 3 - 4 * p;
  return 0.5 + (height % 2 ? -wave : wave) * reach;
}

export interface Drop { tower: Tower; landed: Slab | null; cut: Slab | null; perfect: boolean; grew: boolean }
export function drop(t: Tower, x: number): Drop {
  const under = t.slabs[t.slabs.length - 1];
  const off = x - under.x;
  if (Math.abs(off) <= CLOSE) {
    const streak = t.streak + 1;
    const grew = streak % GROW_EVERY === 0 && under.w < START_WIDTH;
    const landed = { x: under.x, w: grew ? Math.min(START_WIDTH, under.w + GROW) : under.w };
    return { tower: { slabs: [...t.slabs, landed], streak, perfect: t.perfect + 1 }, landed, cut: null, perfect: true, grew };
  }
  const w = under.w - Math.abs(off);
  if (w <= 0.012) return { tower: t, landed: null, cut: { x, w: under.w }, perfect: false, grew: false };
  const landed = { x: under.x + off / 2, w };
  const cut = { x: off > 0 ? landed.x + w / 2 + Math.abs(off) / 2 : landed.x - w / 2 - Math.abs(off) / 2, w: Math.abs(off) };
  return { tower: { slabs: [...t.slabs, landed], streak: 0, perfect: t.perfect }, landed, cut, perfect: false, grew: false };
}
