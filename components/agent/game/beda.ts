// Cari Beda: aturan. Tiap gambar disusun dari benda kertas di atas satu latar,
// lalu lima benda dibuat berbeda di salah satu gambarnya. Karena disusun sendiri,
// tiap ronde selalu baru dan letak perbedaannya pasti diketahui.
export type Theme = 'desa' | 'pantai' | 'kota';
export const DIFFERENCES = 5;
/** Nama tema di layar. */
export const THEMES: Record<Theme, string> = { desa: 'Desa', pantai: 'Pantai', kota: 'Kota' };

/** Benda: lebar, tinggi (px gambarnya), dan ragam warnanya. */
const THINGS = {
  awan: [169, 97, 'ab'], ayam: [132, 125, 'ab'], balon: [127, 220, 'abc'], bangku: [176, 112, 'ab'], bintang: [88, 90, 'ab'],
  bola: [91, 92, 'ab'], bunga: [119, 94, 'abc'], burung: [107, 48, 'ab'], bus: [222, 133, 'ab'], ember: [101, 118, 'ab'],
  gedung: [148, 307, 'ab'], gedungb: [161, 202, 'ab'], ikan: [132, 84, 'ab'], kelapa: [163, 208, 'ab'], kepiting: [164, 95, 'ab'],
  kerbau: [195, 136, 'ab'], kucing: [133, 131, 'ab'], lampu: [72, 261, 'ab'], layang: [103, 186, 'ab'], matahari: [171, 172, 'ab'],
  mobilb: [230, 119, 'abc'], orangsawah: [147, 184, 'ab'], pagar: [191, 87, 'ab'], payung: [170, 175, 'abc'], perahu: [160, 171, 'abc'],
  pesawat: [178, 108, 'ab'], pohon: [153, 179, 'abc'], rambu: [94, 180, 'ab'], rumah: [212, 189, 'abc'], sepeda: [174, 113, 'ab'],
  suar: [108, 306, 'ab'],
} as const satisfies Record<string, readonly [number, number, string]>;
type Thing = keyof typeof THINGS;

/** Benda yang sisi kiri dan kanannya sama: membaliknya tidak akan terlihat. */
const SYMMETRIC = new Set<Thing>(['matahari', 'payung', 'suar', 'lampu', 'bola', 'burung', 'pagar', 'balon', 'bangku', 'bintang', 'ember', 'gedung', 'gedungb', 'rumah', 'orangsawah', 'kepiting', 'awan', 'pohon', 'bunga', 'layang']);

/** Letak benda dalam persen gambar: x tengahnya, y kakinya, w lebarnya. Yang belakangan ada di depan. */
type Place = readonly [thing: Thing, x: number, y: number, w: number];
const SCENES: Record<Theme, readonly Place[]> = {
  desa: [
    ['matahari', 12, 27, 13], ['awan', 36, 19, 16], ['burung', 55, 13, 8], ['awan', 88, 25, 14], ['layang', 69, 37, 7.5],
    ['pohon', 40, 59, 11], ['rumah', 20, 66, 21], ['kelapa', 90, 68, 16], ['orangsawah', 75, 75, 10], ['pagar', 37, 74, 15],
    ['ayam', 8, 84, 9.5], ['kerbau', 85, 91, 19], ['sepeda', 27, 91, 15], ['kucing', 46, 95, 9.5], ['bunga', 11, 98, 10], ['bunga', 69, 99, 9],
  ],
  pantai: [
    ['matahari', 87, 28, 13], ['awan', 18, 21, 17], ['pesawat', 47, 16, 15], ['burung', 67, 25, 8], ['burung', 33, 32, 7],
    ['perahu', 27, 53, 13], ['perahu', 58, 58, 16], ['ikan', 41, 60, 9], ['suar', 90, 68, 10], ['kelapa', 9, 82, 18],
    ['payung', 36, 87, 18], ['bola', 55, 80, 8.5], ['ember', 70, 93, 9], ['kepiting', 86, 87, 13], ['bintang', 21, 97, 8], ['bintang', 53, 98, 7.5],
  ],
  kota: [
    ['balon', 31, 34, 10], ['pesawat', 50, 19, 16], ['awan', 80, 19, 15], ['burung', 66, 33, 7.5], ['awan', 11, 17, 13],
    ['gedung', 11, 65, 13], ['gedungb', 31, 65, 16], ['pohon', 49, 67, 12], ['gedungb', 68, 65, 16], ['gedung', 90, 65, 13],
    ['lampu', 58, 73, 6], ['rambu', 21, 73, 6.5], ['bangku', 41, 73, 12], ['kucing', 80, 73, 8], ['bus', 28, 86, 24], ['mobilb', 72, 91, 22], ['bunga', 10, 99, 9], ['sepeda', 48, 99, 13],
  ],
};
const ORDER: readonly Theme[] = ['desa', 'pantai', 'kota'];

export interface Item { key: number; art: string; x: number; y: number; w: number; ratio: number; flip: boolean }
/** Daerah yang boleh diketuk, dalam persen gambar. */
export interface Spot { key: number; x: number; y: number; rx: number; ry: number }
export interface Picture { theme: Theme; top: Item[]; bottom: Item[]; spots: Spot[] }
type Change = 'hilang' | 'warna' | 'ukuran' | 'arah' | 'geser';

/** Ronde awal memakai perbedaan yang besar, ronde berikutnya makin halus. */
export function changesAt(round: number): readonly Change[] {
  if (round <= 1) return ['hilang', 'warna', 'hilang', 'warna'];
  if (round <= 3) return ['hilang', 'warna', 'ukuran', 'warna'];
  return ['warna', 'ukuran', 'arah', 'geser', 'hilang'];
}
export const secondsAt = (round: number): number => Math.max(50, 100 - (round - 1) * 10);
export const HINTS = 3;
/** Lebar banding tinggi gambar. */
export const ASPECT = 1.5;

const pick = <T,>(list: readonly T[], random: () => number): T => list[Math.floor(random() * list.length)];

export function drawPicture(round: number, random: () => number = Math.random): Picture {
  const theme = ORDER[(round - 1) % ORDER.length];
  const places = SCENES[theme];
  const items: Item[] = places.map(([thing, x, y, w], key) => {
    const [pw, ph, variants] = THINGS[thing];
    return { key, art: `${thing}-${pick([...variants], random)}`, x, y, w, ratio: pw / ph, flip: !SYMMETRIC.has(thing) && random() < 0.35 };
  });
  const top = items.map(i => ({ ...i }));
  const bottom = items.map(i => ({ ...i }));
  const kinds = changesAt(round);
  const chosen = new Set<number>();
  const spots: Spot[] = [];
  // Setiap perbedaan memakai benda lain, dan jenisnya bergilir supaya tidak lima kali sama.
  for (let n = 0; spots.length < DIFFERENCES; n += 1) {
    const key = Math.floor(random() * items.length);
    if (chosen.has(key)) continue;
    const thing = places[key][0];
    const kind = kinds[n % kinds.length];
    const item = items[key];
    const variants = [...THINGS[thing][2]].filter(v => !item.art.endsWith(`-${v}`));
    if ((kind === 'arah' && SYMMETRIC.has(thing)) || (kind === 'warna' && variants.length === 0)) continue;
    const side = random() < 0.5 ? top : bottom;
    const target = side.find(i => i.key === key)!;
    if (kind === 'hilang') side.splice(side.indexOf(target), 1);
    if (kind === 'warna') target.art = `${thing}-${pick(variants, random)}`;
    if (kind === 'ukuran') target.w = item.w * (round > 4 ? 0.74 : 0.64);
    if (kind === 'arah') target.flip = !item.flip;
    if (kind === 'geser') target.x = item.x + (item.x > 50 ? -1 : 1) * Math.max(6, item.w * 0.55);
    chosen.add(key);
    const height = (item.w / item.ratio) * ASPECT;
    const x = (item.x + target.x) / 2;
    spots.push({ key, x, y: item.y - height / 2, rx: Math.max(6.5, item.w / 2 + Math.abs(target.x - item.x) / 2 + 1.5), ry: Math.max(9, height / 2 + 2) });
  }
  return { theme, top, bottom, spots };
}

/** Perbedaan yang kena ketukan; yang paling dekat bila daerahnya bertumpuk. */
export function spotAt(spots: readonly Spot[], found: readonly number[], x: number, y: number): Spot | null {
  const near = spots.filter(s => !found.includes(s.key) && Math.abs(x - s.x) <= s.rx && Math.abs(y - s.y) <= s.ry);
  const far = (s: Spot) => ((x - s.x) / s.rx) ** 2 + ((y - s.y) / s.ry) ** 2;
  return near.length === 0 ? null : near.reduce((a, b) => (far(a) <= far(b) ? a : b));
}
