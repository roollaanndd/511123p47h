// Cari Beda: aturan. Tiap gambar disusun dari benda kertas di atas satu latar,
// lalu beberapa benda dibuat berbeda di salah satu gambarnya. Tempat, isi,
// letak, cahaya, dan arahnya dipilih acak tiap ronde, jadi gambarnya tidak
// pernah habis dan letak perbedaannya selalu pasti diketahui.
export type Theme = 'desa' | 'pantai' | 'kota' | 'gunung' | 'laut' | 'pasar' | 'angkasa' | 'kamar';
/** Nama tempat di layar. */
export const THEMES: Record<Theme, string> = { desa: 'Desa', pantai: 'Pantai', kota: 'Kota', gunung: 'Perkemahan', laut: 'Bawah laut', pasar: 'Pasar malam', angkasa: 'Luar angkasa', kamar: 'Ruang keluarga' };
const PLACES = Object.keys(THEMES) as Theme[];

/** Benda: lebar, tinggi (px gambarnya), ragam warnanya, dan lebarnya di layar dalam persen gambar. */
const THINGS = {
  astronot: [148, 180, 'ab', 11], awan: [169, 97, 'ab', 15], ayam: [132, 125, 'ab', 9.5], balon: [127, 220, 'abc', 10], balonhelium: [97, 181, 'abc', 6.5],
  bangku: [176, 112, 'ab', 12], batu: [167, 80, 'ab', 13], benderab: [135, 180, 'ab', 11], bianglala: [193, 216, 'ab', 22], bingkaib: [102, 114, 'abc', 9.5],
  bintang: [88, 90, 'ab', 8], bintangb: [81, 81, 'ab', 6], bola: [91, 92, 'ab', 8.5], bulansabit: [109, 113, 'ab', 9], bunga: [119, 94, 'abc', 9.5],
  buntal: [119, 119, 'abc', 10], burung: [107, 48, 'ab', 8], bus: [222, 133, 'ab', 24], cemara: [142, 189, 'abc', 11], cincin: [181, 100, 'ab', 17],
  ember: [101, 118, 'ab', 9], gedung: [148, 307, 'ab', 13], gedungb: [161, 202, 'ab', 16], gelembung: [80, 130, 'ab', 5.5], gerobakb: [193, 177, 'ab', 19],
  gitar: [107, 234, 'ab', 8], gurita: [179, 138, 'ab', 15], ikan: [132, 84, 'ab', 9.5], jamdinding: [116, 117, 'ab', 10], jamur: [110, 105, 'ab', 7.5],
  jendela: [203, 169, 'ab', 21], kapalselam: [184, 127, 'ab', 20], karang: [143, 144, 'abc', 12], karpet: [281, 63, 'ab', 34], kelapa: [163, 208, 'ab', 17],
  kembangapi: [136, 143, 'ab', 13], kepiting: [164, 95, 'ab', 13], kerangb: [115, 96, 'ab', 8], kerbau: [195, 136, 'ab', 19], komet: [154, 120, 'ab', 13],
  kucing: [133, 131, 'ab', 9], kudaputar: [174, 161, 'ab', 16], lampion: [107, 182, 'abc', 7.5], lampu: [72, 261, 'ab', 6], lampulantai: [106, 240, 'ab', 8],
  layang: [103, 186, 'ab', 7.5], matahari: [171, 172, 'ab', 13], mobilb: [230, 119, 'abc', 22], orangsawah: [147, 184, 'ab', 10], pagar: [191, 87, 'ab', 15],
  payung: [170, 175, 'abc', 18], penyu: [171, 104, 'ab', 15], perahu: [160, 171, 'abc', 15], pesawat: [178, 108, 'ab', 15], piring: [187, 108, 'ab', 17],
  planet: [128, 129, 'abc', 11], pohon: [153, 179, 'abc', 11.5], pottanaman: [142, 172, 'ab', 14], rakbuku: [155, 246, 'ab', 14], rambu: [94, 180, 'ab', 6.5],
  ransel: [101, 133, 'ab', 8], roket: [137, 211, 'abc', 11], rover: [167, 150, 'ab', 16], rumah: [212, 189, 'abc', 21], rumputlaut: [121, 175, 'ab', 9],
  rusa: [171, 203, 'ab', 16], satelit: [197, 106, 'ab', 17], sepeda: [174, 113, 'ab', 14], sirkus: [204, 200, 'ab', 22], sofa: [247, 135, 'ab', 28],
  suar: [108, 306, 'ab', 10], televisi: [204, 172, 'ab', 22], tendab: [206, 167, 'abc', 20], ubur: [99, 117, 'ab', 8], unggun: [104, 148, 'ab', 9],
} as const satisfies Record<string, readonly [number, number, string, number]>;
export type Thing = keyof typeof THINGS;

/** Benda yang sisi kiri dan kanannya sama: membaliknya tidak akan terlihat. */
const SYMMETRIC = new Set<Thing>(['matahari', 'payung', 'suar', 'lampu', 'bola', 'burung', 'pagar', 'balon', 'bangku', 'bintang', 'ember', 'gedung', 'gedungb', 'rumah', 'orangsawah', 'kepiting', 'awan', 'pohon', 'bunga', 'layang', 'cemara', 'unggun', 'ransel', 'jamur', 'buntal', 'ubur', 'karang', 'rumputlaut', 'kerangb', 'gelembung', 'bianglala', 'lampion', 'gerobakb', 'balonhelium', 'kembangapi', 'roket', 'planet', 'satelit', 'piring', 'bintangb', 'jendela', 'lampulantai', 'jamdinding', 'bingkaib', 'gitar', 'karpet', 'pottanaman', 'astronot', 'rakbuku', 'tendab', 'sirkus', 'televisi']);

/** Tempat berdiri: benda yang boleh mengisinya, x tengahnya, y kakinya. Yang belakangan ada di depan. */
type Slot = readonly [fits: string, x: number, y: number];
const SCENES: Record<Theme, readonly Slot[]> = {
  desa: [
    ['matahari', 12, 27], ['awan', 36, 19], ['burung layang pesawat', 57, 21], ['awan balon', 88, 29], ['layang balon', 72, 39],
    ['pohon kelapa', 41, 59], ['rumah', 20, 66], ['kelapa pohon', 90, 68], ['orangsawah', 75, 75], ['pagar bangku', 38, 75],
    ['ayam kucing bunga', 8, 84], ['kerbau sepeda', 85, 91], ['sepeda kerbau', 27, 92], ['kucing ayam bola', 46, 95], ['bunga ember', 11, 98], ['bunga ember jamur', 69, 98], ['bunga ayam batu', 58, 82],
  ],
  pantai: [
    ['matahari', 87, 28], ['awan', 18, 21], ['pesawat burung layang', 47, 21], ['burung', 67, 25], ['burung balon', 33, 35],
    ['perahu', 27, 53], ['perahu', 58, 58], ['ikan', 42, 61], ['suar kelapa', 90, 68], ['kelapa', 9, 82],
    ['payung', 36, 87], ['bola ember', 55, 81], ['ember bola', 70, 93], ['kepiting', 86, 87], ['bintang kerangb', 21, 97], ['bintang kerangb', 53, 98], ['kerangb batu', 7, 97],
  ],
  kota: [
    ['balon layang', 31, 34], ['pesawat balon', 50, 20], ['awan', 80, 19], ['burung', 66, 33], ['awan', 11, 17],
    ['gedung', 11, 65], ['gedungb', 31, 65], ['pohon cemara', 49, 67], ['gedungb', 68, 65], ['gedung', 90, 65],
    ['lampu', 58, 73], ['rambu lampu', 21, 73], ['bangku', 41, 73], ['kucing ayam', 80, 73], ['bus', 28, 86], ['mobilb', 72, 91], ['bunga', 10, 98], ['sepeda', 48, 98], ['bola kucing', 90, 99],
  ],
  gunung: [
    ['matahari', 86, 25], ['awan', 15, 17], ['awan balon', 62, 21], ['burung', 40, 13], ['burung layang', 29, 34],
    ['cemara', 9, 64], ['cemara pohon', 24, 60], ['cemara pohon', 72, 60], ['cemara', 93, 62], ['tendab', 45, 71], ['benderab', 61, 66],
    ['rusa', 79, 81], ['unggun', 59, 87], ['ransel', 32, 84], ['batu', 13, 84], ['jamur bunga', 24, 97], ['batu jamur', 88, 96], ['jamur bunga', 70, 98], ['kucing ransel', 46, 98], ['bunga jamur', 6, 98],
  ],
  laut: [
    ['kapalselam', 23, 28], ['gelembung', 40, 20], ['ubur', 50, 33], ['ikan buntal', 68, 19], ['ikan', 87, 28], ['penyu', 80, 49], ['ikan buntal', 13, 47], ['buntal ikan', 34, 52], ['ubur gelembung', 58, 56], ['gelembung', 95, 47],
    ['karang', 9, 82], ['rumputlaut', 24, 80], ['gurita', 43, 84], ['karang', 65, 81], ['rumputlaut', 90, 83], ['kerangb bintang', 19, 97], ['bintang kerangb', 36, 97], ['kepiting', 56, 97], ['karang batu', 78, 97], ['kerangb bintang', 94, 97],
  ],
  pasar: [
    ['bulansabit', 9, 20], ['kembangapi', 27, 22], ['lampion', 45, 34], ['lampion', 59, 33], ['lampion', 73, 34], ['kembangapi balonhelium', 90, 23],
    ['bianglala', 18, 71], ['sirkus', 49, 70], ['balonhelium', 34, 68], ['bianglala gerobakb', 82, 70], ['balonhelium', 66, 70],
    ['bangku', 8, 87], ['gerobakb', 29, 91], ['kudaputar', 60, 86], ['kudaputar', 85, 91], ['balonhelium', 45, 88], ['kucing ayam', 47, 98], ['bola ember', 13, 99], ['ember bola', 72, 98],
  ],
  angkasa: [
    ['cincin', 17, 27], ['bintangb', 31, 11], ['planet', 43, 21], ['komet', 61, 20], ['bintangb', 74, 11], ['satelit', 87, 23], ['bintangb komet', 7, 48], ['planet satelit', 31, 50], ['piring', 53, 47], ['roket', 74, 58], ['bintangb', 93, 43],
    ['benderab', 13, 78], ['astronot', 32, 84], ['rover', 54, 84], ['astronot roket', 88, 86], ['rover batu', 20, 98], ['batu', 44, 98], ['benderab batu', 71, 98],
  ],
  kamar: [
    ['bingkaib jamdinding', 7, 30], ['jendela', 25, 43], ['jamdinding bingkaib', 46, 26], ['bingkaib', 59, 28], ['bingkaib jamdinding', 72, 30],
    ['rakbuku', 90, 72], ['lampulantai', 8, 75], ['sofa', 33, 78], ['pottanaman lampulantai', 52, 74], ['televisi', 71, 76],
    ['karpet', 44, 93], ['kucing', 30, 91], ['bola', 57, 94], ['gitar pottanaman', 84, 92], ['ransel ember', 10, 95], ['ransel bola', 72, 97], ['pottanaman', 94, 98],
  ],
};
/** Tempat di luar ruangan bisa siang, sore, atau malam. */
export type Light = 'siang' | 'sore' | 'malam';
const LIGHTS: Partial<Record<Theme, readonly Light[]>> = { desa: ['siang', 'sore', 'malam'], pantai: ['siang', 'sore'], kota: ['siang', 'sore', 'malam'], gunung: ['siang', 'sore'] };

export interface Item { key: number; art: string; x: number; y: number; w: number; ratio: number; flip: boolean }
/** Daerah yang boleh diketuk, dalam persen gambar. */
export interface Spot { key: number; x: number; y: number; rx: number; ry: number }
export interface Picture { theme: Theme; light: Light; /** Latarnya dibalik. */ mirror: boolean; top: Item[]; bottom: Item[]; spots: Spot[] }
type Change = 'hilang' | 'warna' | 'ukuran' | 'arah' | 'geser' | 'ganti';

/** Perbedaan, benda, dan waktu bertambah sulit terus, tanpa ronde terakhir. */
export const differencesAt = (round: number): number => (round <= 5 ? 5 : round <= 9 ? 6 : 7);
const thingsAt = (round: number): number => 12 + round;
export const secondsAt = (round: number): number => Math.max(44, 100 - (round - 1) * 8) + (differencesAt(round) - 5) * 8;
/** Ronde awal memakai perbedaan yang besar, ronde berikutnya makin halus. */
export function changesAt(round: number): readonly Change[] {
  if (round <= 1) return ['hilang', 'warna', 'hilang', 'warna'];
  if (round <= 3) return ['hilang', 'warna', 'ganti', 'ukuran', 'warna'];
  if (round <= 6) return ['warna', 'ukuran', 'ganti', 'arah', 'geser', 'hilang'];
  return ['ukuran', 'geser', 'arah', 'warna', 'geser', 'ukuran', 'ganti'];
}
export const HINTS = 3;
/** Lebar banding tinggi gambar. */
export const ASPECT = 1.5;

const pick = <T,>(list: readonly T[], random: () => number): T => list[Math.floor(random() * list.length)];
function shuffle<T>(list: readonly T[], random: () => number): T[] {
  const o = [...list];
  for (let i = o.length - 1; i > 0; i -= 1) { const j = Math.floor(random() * (i + 1)); [o[i], o[j]] = [o[j], o[i]]; }
  return o;
}
/** Urutan tempat untuk ronde-ronde berikutnya: semua keluar sekali sebelum berulang, tidak pernah dua kali berturut-turut. */
export function placesAfter(last: Theme | null, random: () => number = Math.random): Theme[] {
  const o = shuffle(PLACES, random);
  if (o[0] === last) o.push(o.shift()!);
  return o;
}

const heightOf = (i: Pick<Item, 'w' | 'ratio'>) => (i.w / i.ratio) * ASPECT;
/** Bagian benda ini yang tertutup benda di depannya, 0 sampai 1 (dihitung dari kotaknya). */
function hiddenShare(item: Item, items: readonly Item[]): number {
  const h = heightOf(item);
  let share = 0;
  for (const other of items) {
    if (other.key <= item.key) continue;
    const oh = heightOf(other);
    const across = Math.min(item.x + item.w / 2, other.x + other.w / 2) - Math.max(item.x - item.w / 2, other.x - other.w / 2);
    const down = Math.min(item.y, other.y) - Math.max(item.y - h, other.y - oh);
    if (across > 0 && down > 0) share += (across * down) / (item.w * h);
  }
  return share;
}

export function drawPicture(round: number, theme: Theme, random: () => number = Math.random): Picture {
  const slots = SCENES[theme];
  const mirror = random() < 0.5;
  const light = pick<Light>(LIGHTS[theme] ?? ['siang'], random);
  const used = new Map<Thing, number>();
  // Ronde awal lebih lengang: sebagian tempat dikosongkan.
  const empty = new Set(shuffle(slots.map((_, i) => i), random).slice(0, Math.max(0, slots.length - thingsAt(round))));
  const names = new Map<number, Thing>();
  const items: Item[] = [];
  slots.forEach(([fits, sx, sy], key) => {
    if (empty.has(key)) return;
    const choices = (fits.split(' ') as Thing[]).filter(t => (used.get(t) ?? 0) < 3);
    const thing = pick(choices.length > 0 ? choices : fits.split(' ') as Thing[], random);
    used.set(thing, (used.get(thing) ?? 0) + 1);
    names.set(key, thing);
    const [pw, ph, variants, wide] = THINGS[thing];
    const w = wide * (0.93 + random() * 0.14);
    const half = w / 2;
    const at = sx + (random() - 0.5) * 5;
    const x = Math.min(99 - half * 0.7, Math.max(1 + half * 0.7, mirror ? 100 - at : at));
    items.push({ key, art: `${thing}-${pick([...variants], random)}`, x, y: Math.min(99.5, sy + (random() - 0.5) * 3), w, ratio: pw / ph, flip: !SYMMETRIC.has(thing) && random() < 0.5 });
  });
  const top = items.map(i => ({ ...i }));
  const bottom = items.map(i => ({ ...i }));
  const kinds = changesAt(round);
  const wanted = differencesAt(round);
  const spots: Spot[] = [];
  // Benda yang cukup terlihat saja yang dibuat berbeda, masing-masing satu perbedaan, dan jenisnya bergilir.
  const open = shuffle(items.filter(i => hiddenShare(i, items) < 0.4), random);
  for (let n = 0; spots.length < wanted && open.length > 0; n += 1) {
    const item = open.shift()!;
    const thing = names.get(item.key)!;
    const others = [...THINGS[thing][2]].filter(v => !item.art.endsWith(`-${v}`));
    const swaps = (slots[item.key][0].split(' ') as Thing[]).filter(t => t !== thing);
    let kind = kinds[n % kinds.length];
    if (kind === 'arah' && SYMMETRIC.has(thing)) kind = 'geser';
    if (kind === 'ganti' && swaps.length === 0) kind = 'warna';
    const side = random() < 0.5 ? top : bottom;
    const target = side.find(i => i.key === item.key)!;
    if (kind === 'hilang') side.splice(side.indexOf(target), 1);
    if (kind === 'warna') target.art = `${thing}-${pick(others, random)}`;
    if (kind === 'ukuran') target.w = item.w * (round > 4 ? 0.74 : 0.64);
    if (kind === 'arah') target.flip = !item.flip;
    if (kind === 'geser') target.x = item.x + (item.x > 50 ? -1 : 1) * Math.max(6, item.w * 0.55);
    if (kind === 'ganti') { const next = pick(swaps, random); const [pw, ph, variants, wide] = THINGS[next]; target.art = `${next}-${pick([...variants], random)}`; target.w = wide; target.ratio = pw / ph; target.flip = false; }
    const tall = Math.max(heightOf(item), heightOf(target)), wide = Math.max(item.w, target.w);
    spots.push({ key: item.key, x: (item.x + target.x) / 2, y: item.y - tall / 2, rx: Math.max(6.5, wide / 2 + Math.abs(target.x - item.x) / 2 + 1.5), ry: Math.max(9, tall / 2 + 2) });
  }
  return { theme, light, mirror, top, bottom, spots };
}

/** Perbedaan yang kena ketukan; yang paling dekat bila daerahnya bertumpuk. */
export function spotAt(spots: readonly Spot[], found: readonly number[], x: number, y: number): Spot | null {
  const near = spots.filter(s => !found.includes(s.key) && Math.abs(x - s.x) <= s.rx && Math.abs(y - s.y) <= s.ry);
  const far = (s: Spot) => ((x - s.x) / s.rx) ** 2 + ((y - s.y) / s.ry) ** 2;
  return near.length === 0 ? null : near.reduce((a, b) => (far(a) <= far(b) ? a : b));
}
