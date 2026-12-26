// Poster promosi mitra (v2.80.0, banyak versi sejak v2.98.0): gambar 4:5 yang
// digambar di HP mitra sendiri.
//
// Tidak ada unggahan dan tidak ada panggilan server. Nama dan kode mitra hanya
// ada di gambar yang ia bagikan sendiri; nomor HP hanya bila ia menyalakannya.
//
// Tiap topik punya beberapa foto, kalimat, dan susunan. Satu versi diambil acak
// saat Beranda dibuka, dan mitra bisa menggantinya di lembar poster. Fotonya
// asli dan berlisensi bebas; sumbernya di public/art/LICENSE.md.
//
// Kalimatnya sengaja menyebut perusahaan asuransi sebagai penerbit polis, bukan
// SurePath, dan tidak menjanjikan harga, diskon, atau keputusan klaim.
import { isNativeShell } from './appViewport';
import { shareFile } from './nativeBridge';

export type PosterId = 'mobil' | 'motor' | 'perpanjangan' | 'hujan' | 'mudik' | 'baru';
/** penuh: foto sepenuh poster. bukit: foto di atas lembar kertas. bingkai: foto di dalam kertas berwarna. */
export type PosterLayout = 'penuh' | 'bukit' | 'bingkai';

export interface PosterCopy { headline: string; body: string }

export interface PosterSpec {
  id: PosterId;
  /** Nama kartu di Beranda. */
  title: string;
  titleEn: string;
  /** Warna kertas: tinta tua dan kertas mudanya. */
  deep: string;
  paper: string;
  photos: readonly string[];
  copies: readonly PosterCopy[];
}

export interface PosterVersion { photo: string; layout: PosterLayout; copy: PosterCopy }

export const POSTERS: readonly PosterSpec[] = [
  {
    id: 'hujan', title: 'Musim hujan', titleEn: 'Rainy season', deep: '#12352F', paper: '#CFE6DC',
    photos: ['hujan-genangan', 'hujan-malam'],
    copies: [
      { headline: 'Musim hujan, mobil Anda sudah siap?', body: 'Perluasan banjir bisa ditambahkan ke polis All Risk. Tanyakan syaratnya ke saya.' },
      { headline: 'Banjir tidak otomatis ada di polis mobil', body: 'Banjir adalah perluasan yang dipilih sendiri. Mari cek polis Anda bersama saya.' },
    ],
  },
  {
    id: 'mobil', title: 'Asuransi mobil', titleEn: 'Car insurance', deep: '#0B3A20', paper: '#DDEEB8',
    photos: ['mobil-hutan', 'mobil-atas'],
    copies: [
      { headline: 'Asuransi mobil, cukup foto STNK', body: 'Premi mengikuti tarif OJK, dan Anda memilih sendiri perusahaan asuransinya.' },
      { headline: 'Mobil Anda sudah punya polis?', body: 'Kirim foto STNK ke saya, lalu bandingkan pilihan perusahaan asuransinya.' },
    ],
  },
  {
    id: 'mudik', title: 'Siap mudik', titleEn: 'Road trip ready', deep: '#3D1F2B', paper: '#FBDCC3',
    photos: ['mudik-senja', 'mudik-malam'],
    copies: [
      { headline: 'Sebelum mudik, cek dulu polis mobil Anda', body: 'Lihat tanggal berakhirnya, dan simpan nomor klaim perusahaan asuransinya.' },
      { headline: 'Mau jalan jauh? Polisnya ikut dicek', body: 'Kirim polis Anda ke saya, lalu kita lihat masa berlaku dan jaminannya.' },
    ],
  },
  {
    id: 'motor', title: 'Asuransi motor', titleEn: 'Motorcycle insurance', deep: '#4A2A08', paper: '#FFE6B5',
    photos: ['motor-senja', 'motor-pantai', 'motor-kunci'],
    copies: [
      { headline: 'Asuransi motor, cukup foto STNK', body: 'Premi mengikuti tarif OJK, dan Anda memilih sendiri perusahaan asuransinya.' },
      { headline: 'Motor dipakai tiap hari? Lindungi juga', body: 'Kirim foto STNK ke saya, dan saya carikan pilihan polisnya.' },
    ],
  },
  {
    id: 'baru', title: 'Mobil baru', titleEn: 'New car', deep: '#1D2B25', paper: '#E6ECE2',
    photos: ['baru-biru', 'baru-putih'],
    copies: [
      { headline: 'Mobil baru, polis sampai 3 tahun', body: 'Di OONA Insurance, polis mobil baru bisa dibuat untuk 1, 2, atau 3 tahun sekaligus.' },
      { headline: 'Baru ambil mobil? Urus polisnya sekalian', body: 'Pilih masa polis 1 sampai 3 tahun di OONA Insurance, khusus mobil baru.' },
    ],
  },
  {
    id: 'perpanjangan', title: 'Perpanjangan polis', titleEn: 'Policy renewal', deep: '#073F34', paper: '#CDEBDD',
    photos: ['perpanjangan-spion', 'perpanjangan-bukit'],
    copies: [
      { headline: 'Polis mobil Anda hampir berakhir?', body: 'Kabari saya sebelum tanggalnya, supaya perlindungannya tidak terputus.' },
      { headline: 'Sudah lihat tanggal akhir polis Anda?', body: 'Kirim polis lama ke saya, dan perpanjangannya saya siapkan lebih awal.' },
    ],
  },
];

/** Tinggi pusat perhatian tiap foto (0 atas, 1 bawah), untuk potongan mendatar. */
const FOCUS: Record<string, number> = {
  'mobil-atas': 0.62, 'mobil-hutan': 0.62, 'motor-pantai': 0.7, 'motor-senja': 0.5, 'motor-kunci': 0.72,
  'mudik-malam': 0.78, 'mudik-senja': 0.6, 'hujan-malam': 0.6, 'hujan-genangan': 0.42,
  'perpanjangan-spion': 0.8, 'perpanjangan-bukit': 0.45, 'baru-putih': 0.62, 'baru-biru': 0.5,
};
export const photoFocus = (photo: string): number => FOCUS[photo] ?? 0.5;
/** Letak foto di kartu lebar (object-position, persen): pusatnya naik ke atas tulisan. */
export const cardFocus = (photo: string): number => Math.round(Math.min(1, Math.max(0, (photoFocus(photo) - 0.19) / 0.38)) * 100);
export const posterPhoto = (photo: string, small = false): string => `/art/promo/${photo}${small ? '-kecil' : ''}.webp`;

const LAYOUTS: readonly PosterLayout[] = ['penuh', 'bukit', 'bingkai'];
const pick = <T>(list: readonly T[], random: () => number): T => list[Math.min(list.length - 1, Math.floor(random() * list.length))];

/**
 * Satu versi acak. `seen` = versi yang sudah tampil, urut dari yang paling lama:
 * foto dan susunannya pasti berbeda dari yang terakhir, dan yang belum pernah
 * tampil didahulukan, jadi mitra melihat semua pilihan sebelum ada yang berulang.
 */
export function drawVersion(spec: PosterSpec, seen: readonly PosterVersion[] = [], random: () => number = Math.random): PosterVersion {
  const last = seen[seen.length - 1];
  const lastSeen = (match: (v: PosterVersion) => boolean) => seen.map(match).lastIndexOf(true);
  const ranked = spec.photos.flatMap(photo => LAYOUTS.flatMap(layout => spec.copies.map(copy => ({ photo, layout, copy }))))
    .filter(v => v.photo !== last?.photo && v.layout !== last?.layout)
    .map(v => {
      const look = lastSeen(o => o.photo === v.photo && o.layout === v.layout);
      const same = lastSeen(o => o.photo === v.photo && o.layout === v.layout && o.copy === v.copy);
      return { v, rank: (look + 1) * 1000 + (same + 1) * 2 + (v.copy === last?.copy ? 1 : 0) };
    });
  const best = Math.min(...ranked.map(r => r.rank));
  return pick(ranked.filter(r => r.rank === best), random).v;
}

/** Urutan kartu yang berbeda tiap kali Beranda dibuka. */
export function shuffled<T>(list: readonly T[], random: () => number = Math.random): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.min(i, Math.floor(random() * (i + 1)));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export const POSTER_NOTE = 'Polis diterbitkan oleh perusahaan asuransi mitra yang berizin dan diawasi OJK. Syarat dan ketentuan polis berlaku.';

export interface PosterOwner {
  name: string;
  code?: string;
  /** Kosong = tidak ditulis di gambar. */
  phone?: string;
}

export const posterCaption = (copy: PosterCopy, owner: PosterOwner): string => [
  copy.headline.endsWith('?') ? copy.headline : `${copy.headline}.`,
  copy.body,
  `Hubungi saya, ${owner.name}, Mitra SurePath${owner.code ? ` ${owner.code}` : ''}.`,
].join(' ');

/** Pecah kalimat menjadi baris yang muat di `max`. `measure` = lebar teks. */
export function wrapLines(text: string, max: number, measure: (s: string) => number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const next = line ? `${line} ${word}` : word;
    if (line && measure(next) > max) { lines.push(line); line = word; } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

const W = 1080;
const H = 1350;

const loadImage = (src: string): Promise<HTMLImageElement> => new Promise((resolve, reject) => {
  const img = new Image();
  img.onload = () => resolve(img);
  img.onerror = () => reject(new Error('Gambar poster gagal dimuat'));
  img.src = src;
});

const SORA = 'Sora, Inter, sans-serif';
const INTER = 'Inter, sans-serif';
const alpha = (hex: string, a: number) => `${hex}${Math.round(a * 255).toString(16).padStart(2, '0')}`;

/** Foto memenuhi kotaknya; `focus` menentukan bagian mana yang tetap terlihat. */
function cover(ctx: CanvasRenderingContext2D, img: HTMLImageElement, x: number, y: number, w: number, h: number, focus: number): void {
  const scale = Math.max(w / img.naturalWidth, h / img.naturalHeight);
  const [sw, sh] = [w / scale, h / scale];
  const sy = Math.min(img.naturalHeight - sh, Math.max(0, img.naturalHeight * focus - sh / 2));
  ctx.drawImage(img, (img.naturalWidth - sw) / 2, sy, sw, sh, x, y, w, h);
}

function fade(ctx: CanvasRenderingContext2D, color: string, y: number, h: number, stops: [number, number][]): void {
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  for (const [at, a] of stops) g.addColorStop(at, alpha(color, a));
  ctx.fillStyle = g;
  ctx.fillRect(0, y, W, h);
}

const channel = (v: number) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const luminance = ([r, g, b]: number[]) => 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);

/** Lembar warna tua setipis mungkin yang membuat tulisan putih tetap terbaca (kontras 5) di atas `pixel`. */
export function veilFor(deep: string, pixel: number[]): number {
  const dark = [1, 3, 5].map(i => parseInt(deep.slice(i, i + 2), 16));
  for (let a = 0.5; a < 0.94; a += 0.02) {
    if (1.05 / (luminance(pixel.map((v, i) => dark[i] * a + v * (1 - a))) + 0.05) >= 5) return a;
  }
  return 0.94;
}

/** Titik terang di balik tulisan: hampir semua titik foto di sana lebih gelap darinya. */
function brightSpot(canvas: HTMLCanvasElement, y: number, h: number): number[] {
  const probe = document.createElement('canvas');
  [probe.width, probe.height] = [24, 12];
  const ctx = probe.getContext('2d');
  if (!ctx) return [255, 255, 255];
  ctx.drawImage(canvas, 0, y, W, h, 0, 0, 24, 12);
  const { data } = ctx.getImageData(0, 0, 24, 12);
  const dots = Array.from({ length: 24 * 12 }, (_, i) => [data[i * 4], data[i * 4 + 1], data[i * 4 + 2]]);
  return dots.sort((a, b) => luminance(a) - luminance(b))[Math.floor(dots.length * 0.97)];
}

/** Satu lembar kertas berpunggung bukit, dengan bayangan di tepinya. */
function hill(ctx: CanvasRenderingContext2D, color: string, points: number[]): void {
  ctx.save();
  ctx.shadowColor = 'rgba(3, 20, 12, 0.36)';
  ctx.shadowBlur = 30;
  ctx.shadowOffsetY = -8;
  ctx.fillStyle = color;
  ctx.beginPath();
  const [y0, c1x, c1y, c2x, c2y, mx, my, c3x, c3y, c4x, c4y, y1] = points;
  ctx.moveTo(-40, H + 40);
  ctx.lineTo(-40, y0);
  ctx.bezierCurveTo(c1x, c1y, c2x, c2y, mx, my);
  ctx.bezierCurveTo(c3x, c3y, c4x, c4y, W + 40, y1);
  ctx.lineTo(W + 40, H + 40);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/** Kartu kertas bersudut bulat dengan bayangan. */
function card(ctx: CanvasRenderingContext2D, color: string, x: number, y: number, w: number, h: number, r: number): void {
  ctx.save();
  ctx.shadowColor = 'rgba(3, 20, 12, 0.34)';
  ctx.shadowBlur = 44;
  ctx.shadowOffsetY = 16;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
  ctx.restore();
}

function write(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, max: number, lead: number): number {
  const lines = wrapLines(text, max, s => ctx.measureText(s).width);
  lines.forEach((l, i) => ctx.fillText(l, x, y + i * lead));
  return y + lines.length * lead;
}

/** Judul dan kalimatnya; mengembalikan garis dasar baris berikutnya. */
function words(ctx: CanvasRenderingContext2D, copy: PosterCopy, y: number, size: number, ink: string, soft: string): number {
  ctx.font = `700 ${size}px ${SORA}`;
  ctx.fillStyle = ink;
  const next = write(ctx, copy.headline, 72, y, W - 144, Math.round(size * 1.16));
  ctx.font = `500 36px ${INTER}`;
  ctx.fillStyle = soft;
  return write(ctx, copy.body, 72, next - 4, W - 180, 50);
}

/** Nama produk SurePath kecil di atas: penerbit polisnya perusahaan asuransi. */
function brand(ctx: CanvasRenderingContext2D, logo: HTMLImageElement, ink: string): void {
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.roundRect(72, 64, 78, 78, 22);
  ctx.fill();
  ctx.drawImage(logo, 87, 73, 48, 55);
  ctx.font = `700 40px ${SORA}`;
  ctx.fillStyle = ink;
  ctx.fillText('SurePath', 172, 117);
}

/** Pemilik poster dan keterangan penerbit polis, selalu di atas kertas terang. */
function footer(ctx: CanvasRenderingContext2D, owner: PosterOwner, deep: string, y: number): void {
  ctx.fillStyle = deep;
  ctx.beginPath();
  ctx.arc(122, y, 50, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `700 46px ${SORA}`;
  ctx.textAlign = 'center';
  ctx.fillText((owner.name.trim()[0] ?? 'M').toUpperCase(), 122, y + 16);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#14201A';
  ctx.font = `700 40px ${SORA}`;
  const maxName = W - 72 - 196;
  let name = owner.name.trim();
  while (name.length > 3 && ctx.measureText(name).width > maxName) name = `${name.slice(0, -2).trimEnd()}…`;
  ctx.fillText(name, 196, y - 6);
  ctx.fillStyle = '#46554D';
  ctx.font = `500 30px ${INTER}`;
  ctx.fillText([`Mitra SurePath${owner.code ? ` ${owner.code}` : ''}`, owner.phone].filter(Boolean).join('  ·  '), 196, y + 38);
  ctx.fillStyle = '#4C5A52';
  ctx.font = `500 23px ${INTER}`;
  write(ctx, POSTER_NOTE, 72, y + 96, W - 144, 31);
}

/** Menggambar satu versi poster di kanvas. */
export async function drawPoster(canvas: HTMLCanvasElement, spec: PosterSpec, version: PosterVersion, owner: PosterOwner): Promise<void> {
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Kanvas tidak tersedia');
  const [photo, logo] = await Promise.all([
    loadImage(posterPhoto(version.photo)),
    loadImage('/logo-sm.png'),
    document.fonts?.load?.(`700 80px ${SORA}`).catch(() => []),
    document.fonts?.load?.(`500 36px ${INTER}`).catch(() => []),
  ]);
  ctx.textBaseline = 'alphabetic';
  ctx.imageSmoothingQuality = 'high';
  const focus = photoFocus(version.photo);
  const { deep, paper } = spec;
  const soft = 'rgba(255, 255, 255, 0.92)';

  if (version.layout === 'penuh') {
    cover(ctx, photo, 0, 0, W, H, 0.5);
    const veil = veilFor(deep, brightSpot(canvas, 60, 540));
    fade(ctx, deep, 0, 900, [[0, veil], [0.66, veil], [1, 0]]);
    fade(ctx, deep, 950, 400, [[0, 0], [1, 0.6]]);
    brand(ctx, logo, '#FFFFFF');
    words(ctx, version.copy, 262, 80, '#FFFFFF', soft);
    card(ctx, '#FFFFFF', 32, 1084, W - 64, 234, 44);
    footer(ctx, owner, deep, 1168);
    return;
  }
  if (version.layout === 'bukit') {
    ctx.fillStyle = paper;
    ctx.fillRect(0, 0, W, H);
    cover(ctx, photo, 0, 0, W, 800, focus);
    fade(ctx, deep, 0, 260, [[0, 0.72], [0.55, 0.5], [1, 0]]);
    brand(ctx, logo, '#FFFFFF');
    hill(ctx, deep, [690, 170, 640, 360, 742, 560, 734, 760, 726, 930, 640, 660]);
    hill(ctx, paper, [742, 190, 722, 380, 790, 580, 772, 780, 754, 940, 712, 724]);
    hill(ctx, '#FFFFFF', [796, 200, 762, 400, 828, 600, 812, 800, 796, 950, 768, 784]);
    words(ctx, version.copy, 906, 62, deep, '#46554D');
    footer(ctx, owner, deep, 1186);
    return;
  }
  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, W, H);
  hill(ctx, alpha('#FFFFFF', 0.42), [980, 190, 900, 380, 1040, 600, 990, 800, 944, 950, 860, 900]);
  hill(ctx, '#FFFFFF', [1080, 200, 1040, 420, 1104, 620, 1082, 820, 1060, 960, 1044, 1070]);
  brand(ctx, logo, deep);
  const top = words(ctx, version.copy, 252, 72, deep, '#2F3D35') + 4;
  const tall = 1064 - top;
  card(ctx, '#FFFFFF', 60, top, W - 120, tall, 56);
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(76, top + 16, W - 152, tall - 32, 42);
  ctx.clip();
  cover(ctx, photo, 76, top + 16, W - 152, tall - 32, focus);
  ctx.restore();
  footer(ctx, owner, deep, 1168);
}

export const posterBlob = (canvas: HTMLCanvasElement): Promise<Blob> => new Promise((resolve, reject) => {
  canvas.toBlob(b => (b ? resolve(b) : reject(new Error('Poster gagal dibuat'))), 'image/jpeg', 0.92);
});

export type PosterShareResult = 'shared' | 'saved' | 'cancelled' | 'failed';

export function savePoster(blob: Blob, fileName: string): PosterShareResult {
  try {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 30_000);
    return 'saved';
  } catch {
    return 'failed';
  }
}

/** Lembar bagikan HP bila ada; kalau tidak, gambarnya diunduh. */
export async function sharePoster(blob: Blob, fileName: string, text: string): Promise<PosterShareResult> {
  if (isNativeShell()) return (await shareFile(blob, fileName)) ? 'shared' : 'failed';
  const file = new File([blob], fileName, { type: blob.type });
  if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], text });
      return 'shared';
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') return 'cancelled';
    }
  }
  return savePoster(blob, fileName);
}
