// Tameng Jalan: kejadian di jalan dan bagian polis mobil yang menjaminnya.
//
// Jawabannya mengikuti tabel PERILS di supabase/functions/pathy-agent/
// serviceTools.ts, tabel yang sama dengan yang dipakai Pathy untuk menjawab
// "apakah ini dijamin?". Uji agentGame.test.tsx gagal bila keduanya berbeda.
//
// Berkas ini hanya aturan: tanpa React, tanpa penyimpanan, tanpa waktu.

export type ShieldId = 'dasar' | 'banjir' | 'gempa' | 'huru' | 'pihak3' | 'tidak';
export type HazardArt =
  | 'tabrak' | 'maling' | 'api' | 'kaca' | 'banjir' | 'pohon' | 'gempa' | 'massa' | 'motor' | 'ban' | 'mesin' | 'sim' | 'balap';

export const SHIELDS: Record<ShieldId, { name: string; hint: string; intro?: string }> = {
  dasar: { name: 'Jaminan dasar', hint: 'All Risk' },
  banjir: { name: 'Banjir', hint: 'Banjir & angin topan' },
  gempa: { name: 'Gempa', hint: 'Gempa & tsunami', intro: 'Untuk gempa, tsunami, dan letusan gunung berapi.' },
  huru: { name: 'Huru-hara', hint: 'SRCC', intro: 'Untuk huru-hara, kerusuhan, dan pemogokan.' },
  pihak3: { name: 'Pihak ketiga', hint: 'TPL', intro: 'Untuk kerugian orang lain yang jadi tanggung jawab klien.' },
  tidak: { name: 'Tidak dijamin', hint: 'Dikecualikan' },
};

/** Kunci = kunci di tabel PERILS. */
const RULES = {
  collision: ['dasar', 'Tabrakan, benturan, terbalik, dan tergelincir termasuk jaminan dasar All Risk. TLO hanya mengganti bila rusaknya total, 75% atau lebih.'],
  vandalism: ['dasar', 'Perbuatan jahat orang lain termasuk jaminan dasar All Risk. Baret karena pemakaian wajar tidak termasuk.'],
  fire: ['dasar', 'Kebakaran dan sambaran petir termasuk jaminan dasar All Risk.'],
  glass: ['dasar', 'Kaca, lampu, dan spion pecah ikut jaminan dasar bila akibat risiko yang dijamin. Tetap ada risiko sendiri per kejadian.'],
  theft: ['dasar', 'Pencurian mobil dijamin All Risk maupun TLO. Klien wajib punya laporan polisi.'],
  theft_parts: ['dasar', 'Pencurian bagian mobil dijamin All Risk bila ada kerusakan akibat pembongkaran. TLO tidak menjaminnya.'],
  flood: ['banjir', 'Banjir, badai, angin topan, dan tanah longsor bukan jaminan dasar. Perlu perluasan Banjir & Angin Topan.'],
  earthquake: ['gempa', 'Gempa, tsunami, dan letusan gunung berapi bukan jaminan dasar. Perlu perluasan Gempa Bumi.'],
  riot: ['huru', 'Huru-hara, kerusuhan, dan pemogokan bukan jaminan dasar. Perlu perluasan Huru-hara (SRCC).'],
  third_party: ['pihak3', 'Kerugian orang lain bukan jaminan dasar. Perlu perluasan Tanggung Jawab Hukum Pihak Ketiga, dan gantinya sampai batas yang dibeli.'],
  tyre_only: ['tidak', 'Ban atau pelek saja, tanpa kerusakan lain yang dijamin, dikecualikan.'],
  mechanical: ['tidak', 'Kerusakan mesin atau listrik, aus, dan karat dikecualikan. Itu urusan garansi atau servis berkala.'],
  no_licence: ['tidak', 'Pengemudi tanpa SIM yang sah atau mabuk dikecualikan. Ingatkan klien memeriksa masa berlaku SIM.'],
  illegal_use: ['tidak', 'Balapan, menarik kendaraan lain, dan kelebihan muatan dikecualikan. Begitu juga pemakaian komersial bila polisnya bukan untuk itu.'],
  abroad: ['tidak', 'Polis kendaraan Indonesia hanya berlaku di wilayah Indonesia.'],
} as const satisfies Record<string, readonly [ShieldId, string]>;

export type PerilKey = keyof typeof RULES;

export interface HazardCase {
  id: number;
  peril: PerilKey;
  text: string;
  art: HazardArt;
  answer: ShieldId;
  why: string;
}

const RAW: ReadonlyArray<readonly [PerilKey, string, HazardArt]> = [
  ['collision', 'Menabrak pagar rumah sendiri', 'tabrak'],
  ['collision', 'Tergelincir di jalan basah', 'tabrak'],
  ['collision', 'Ditabrak dari belakang', 'tabrak'],
  ['collision', 'Terbalik di tikungan', 'tabrak'],
  ['collision', 'Membentur tiang parkir', 'tabrak'],
  ['vandalism', 'Bodi sengaja dibaret orang', 'maling'],
  ['vandalism', 'Pintu sengaja dipenyokkan orang', 'maling'],
  ['fire', 'Mobil tersambar petir', 'api'],
  ['fire', 'Mobil terbakar di garasi', 'api'],
  ['glass', 'Kaca depan pecah saat tabrakan', 'kaca'],
  ['glass', 'Lampu pecah karena benturan', 'kaca'],
  ['theft', 'Mobil dicuri dari tempat parkir', 'maling'],
  ['theft', 'Mobil dirampas di jalan', 'maling'],
  ['theft_parts', 'Aki dicuri, kap mesin dirusak', 'maling'],
  ['flood', 'Terendam banjir di parkiran bawah', 'banjir'],
  ['flood', 'Tertimpa pohon saat badai', 'pohon'],
  ['flood', 'Tertimbun tanah longsor', 'gempa'],
  ['flood', 'Atap rumah menimpa mobil saat angin topan', 'pohon'],
  ['flood', 'Terseret arus banjir', 'banjir'],
  ['earthquake', 'Tertimpa tembok saat gempa', 'gempa'],
  ['earthquake', 'Terseret gelombang tsunami', 'banjir'],
  ['earthquake', 'Tertimpa batu letusan gunung api', 'gempa'],
  ['riot', 'Dirusak massa saat kerusuhan', 'massa'],
  ['riot', 'Dirusak saat aksi mogok kerja', 'massa'],
  ['riot', 'Dibakar saat huru-hara', 'api'],
  ['third_party', 'Mobil orang lain penyok, klien Anda yang menabrak', 'tabrak'],
  ['third_party', 'Pengendara motor luka, klien Anda yang menabrak', 'motor'],
  ['third_party', 'Motor orang lain rusak karena ditabrak klien Anda', 'motor'],
  ['tyre_only', 'Ban pecah saja, bodi tidak rusak', 'ban'],
  ['tyre_only', 'Pelek penyok kena lubang, bodi aman', 'ban'],
  ['mechanical', 'Mesin aus karena usia', 'mesin'],
  ['mechanical', 'Bodi berkarat', 'mesin'],
  ['mechanical', 'Kelistrikan rusak karena umur', 'mesin'],
  ['no_licence', 'Menabrak, SIM pengemudi sudah mati', 'sim'],
  ['no_licence', 'Menabrak saat pengemudi mabuk', 'sim'],
  ['illegal_use', 'Menabrak saat balapan liar', 'balap'],
  ['illegal_use', 'Rusak karena kelebihan muatan', 'mesin'],
  ['illegal_use', 'Rusak saat menarik mobil lain', 'tabrak'],
  ['abroad', 'Kecelakaan di Malaysia', 'tabrak'],
];

export const CASES: readonly HazardCase[] = RAW.map(([peril, text, art], id) => ({
  id, peril, text, art, answer: RULES[peril][0], why: RULES[peril][1],
}));

export interface City {
  name: string;
  sky: 'pagi' | 'siang' | 'sore' | 'malam';
  shields: readonly ShieldId[];
  /** Waktu sampai bahaya tiba. */
  seconds: number;
}

/** Tamengnya bertambah tiap kota, supaya yang baru pertama main tidak kewalahan. */
export const CITIES: readonly City[] = [
  { name: 'Jakarta', sky: 'pagi', shields: ['dasar', 'banjir', 'tidak'], seconds: 9 },
  { name: 'Bandung', sky: 'siang', shields: ['dasar', 'banjir', 'gempa', 'tidak'], seconds: 8 },
  { name: 'Semarang', sky: 'siang', shields: ['dasar', 'banjir', 'gempa', 'huru', 'tidak'], seconds: 7.4 },
  { name: 'Yogyakarta', sky: 'sore', shields: ['dasar', 'banjir', 'gempa', 'huru', 'pihak3', 'tidak'], seconds: 7 },
  { name: 'Surabaya', sky: 'sore', shields: ['dasar', 'banjir', 'gempa', 'huru', 'pihak3', 'tidak'], seconds: 6.2 },
  { name: 'Denpasar', sky: 'malam', shields: ['dasar', 'banjir', 'gempa', 'huru', 'pihak3', 'tidak'], seconds: 5.5 },
];

export const CASES_PER_CITY = 5;
export const SPARES = 3;

/** Satu perjalanan. Semua isinya angka, jadi bisa disimpan apa adanya di HP. */
export interface Trip {
  city: number;
  /** Kasus yang sudah lewat di kota ini. */
  passed: number;
  spares: number;
  score: number;
  streak: number;
  right: number;
  total: number;
  /** Nomor kasus yang luput, untuk "Yang perlu diingat". */
  missed: number[];
  /** Nomor kasus yang sudah pernah keluar di perjalanan ini. */
  seen: number[];
  /** Kasus yang masih menunggu di kota ini, yang pertama sedang datang. */
  queue: number[];
}

type Rnd = () => number;
const pick = <T,>(list: readonly T[], rnd: Rnd): T => list[Math.min(list.length - 1, Math.floor(rnd() * list.length))];

/** Shield yang baru muncul di kota ini. */
export function newShields(city: number): ShieldId[] {
  if (city <= 0) return [];
  const before = CITIES[city - 1].shields;
  return CITIES[city].shields.filter(s => !before.includes(s));
}

/**
 * Lima kasus untuk satu kota: jawabannya selalu tersedia di layar, tidak ada
 * yang berulang selama masih ada yang baru, dan jawaban yang sama tidak keluar
 * dua kali berturut-turut. Tameng yang baru langsung dicoba di kasus pertama.
 */
export function drawCases(city: number, seen: readonly number[], rnd: Rnd = Math.random): { queue: number[]; seen: number[] } {
  const allowed = CITIES[city].shields;
  const used = new Set(seen);
  const queue: number[] = [];
  let last: ShieldId | null = null;
  const fits = (c: HazardCase) => allowed.includes(c.answer) && !queue.includes(c.id);
  for (let n = 0; n < CASES_PER_CITY; n += 1) {
    let pool = CASES.filter(c => fits(c) && !used.has(c.id));
    if (!pool.some(c => c.answer !== last)) {
      used.clear();
      pool = CASES.filter(fits);
    }
    const kinds = [...new Set(pool.map(c => c.answer))].filter(k => k !== last);
    const fresh = n === 0 ? newShields(city).find(k => kinds.includes(k)) : undefined;
    const kind = fresh ?? pick(kinds, rnd);
    const chosen = pick(pool.filter(c => c.answer === kind), rnd);
    queue.push(chosen.id);
    used.add(chosen.id);
    last = kind;
  }
  return { queue, seen: [...used] };
}

export function startTrip(rnd: Rnd = Math.random): Trip {
  return { city: 0, passed: 0, spares: SPARES, score: 0, streak: 0, right: 0, total: 0, missed: [], ...drawCases(0, [], rnd) };
}

export const currentCase = (trip: Trip): HazardCase | null => CASES[trip.queue[0]] ?? null;

/** 100 poin, ditambah sisa waktu (0 sampai 1) dan runtun jawaban tepat. */
export const pointsFor = (left: number, streak: number) =>
  100 + Math.round(Math.max(0, Math.min(1, left)) * 100) + Math.min(streak, 10) * 10;

export interface Answered {
  trip: Trip;
  hazard: HazardCase;
  correct: boolean;
  gained: number;
}

/** `choice` null = waktunya habis. Tidak mengubah `trip` yang diberikan. */
export function answer(trip: Trip, choice: ShieldId | null, left: number): Answered | null {
  const hazard = currentCase(trip);
  if (!hazard) return null;
  const correct = choice === hazard.answer;
  const gained = correct ? pointsFor(left, trip.streak) : 0;
  const next: Trip = {
    ...trip,
    queue: trip.queue.slice(1),
    passed: trip.passed + 1,
    total: trip.total + 1,
    right: trip.right + (correct ? 1 : 0),
    score: trip.score + gained,
    streak: correct ? trip.streak + 1 : 0,
    spares: trip.spares - (correct ? 0 : 1),
    missed: correct ? trip.missed : [...trip.missed, hazard.id],
  };
  return { trip: next, hazard, correct, gained };
}

export type Stage = 'case' | 'city' | 'arrived' | 'stopped';

/** Apa yang terjadi setelah satu kasus lewat. */
export function stageOf(trip: Trip): Stage {
  if (trip.spares <= 0) return 'stopped';
  if (trip.queue.length > 0) return 'case';
  return trip.city >= CITIES.length - 1 ? 'arrived' : 'city';
}

export function nextCity(trip: Trip, rnd: Rnd = Math.random): Trip {
  const city = Math.min(trip.city + 1, CITIES.length - 1);
  return { ...trip, city, passed: 0, ...drawCases(city, trip.seen, rnd) };
}

/** Yang luput, satu kasus per aturan, untuk layar hasil. */
export function lessons(trip: Trip): HazardCase[] {
  const byPeril = new Map<PerilKey, HazardCase>();
  for (const id of trip.missed) {
    const c = CASES[id];
    if (c && !byPeril.has(c.peril)) byPeril.set(c.peril, c);
  }
  return [...byPeril.values()];
}

const count = (v: unknown, max: number): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= max;
const caseIds = (v: unknown): v is number[] => Array.isArray(v) && v.length <= 200 && v.every(id => count(id, CASES.length - 1));

/** Simpanan dari HP diperiksa dulu: yang rusak atau dari versi lama dianggap tidak ada. */
export function readTrip(raw: unknown): Trip | null {
  if (!raw || typeof raw !== 'object') return null;
  const t = raw as Record<string, unknown>;
  if (!count(t.city, CITIES.length - 1) || !count(t.passed, CASES_PER_CITY - 1) || !count(t.spares, SPARES) || t.spares === 0) return null;
  if (!count(t.score, 1e6) || !count(t.streak, 1e4) || !count(t.right, 1e4) || !count(t.total, 1e4)) return null;
  if (!caseIds(t.missed) || !caseIds(t.seen) || !caseIds(t.queue)) return null;
  if (t.queue.length !== CASES_PER_CITY - t.passed) return null;
  const shields = CITIES[t.city].shields;
  if (!t.queue.every(id => shields.includes(CASES[id].answer))) return null;
  return {
    city: t.city, passed: t.passed, spares: t.spares, score: t.score, streak: t.streak,
    right: t.right, total: t.total, missed: t.missed, seen: t.seen, queue: t.queue,
  };
}
