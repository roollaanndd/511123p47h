// Poster promosi mitra (v2.80.0): gambar 4:5 yang digambar di HP mitra sendiri.
//
// Tidak ada unggahan dan tidak ada panggilan server. Nama dan kode mitra hanya
// ada di gambar yang ia bagikan sendiri; nomor HP hanya bila ia menyalakannya.
//
// Kalimatnya sengaja menyebut perusahaan asuransi sebagai penerbit polis, bukan
// SurePath, dan tidak menjanjikan harga, diskon, atau keputusan klaim.
import type { PaperIconName } from '../components/agent/ui/PaperIcon';
import { isNativeShell } from './appViewport';
import { shareFile } from './nativeBridge';

export type PosterId = 'mobil' | 'motor' | 'perpanjangan';

export interface PosterSpec {
  id: PosterId;
  icon: PaperIconName;
  /** Nama kartu di Beranda. */
  title: string;
  headline: string;
  body: string;
}

export const POSTERS: readonly PosterSpec[] = [
  { id: 'mobil', icon: 'car', title: 'Asuransi mobil', headline: 'Asuransi mobil, cukup foto STNK', body: 'Premi mengikuti tarif OJK, dan Anda memilih sendiri perusahaan asuransinya.' },
  { id: 'motor', icon: 'motor', title: 'Asuransi motor', headline: 'Asuransi motor, cukup foto STNK', body: 'Premi mengikuti tarif OJK, dan Anda memilih sendiri perusahaan asuransinya.' },
  { id: 'perpanjangan', icon: 'renewals', title: 'Perpanjangan polis', headline: 'Polis mobil Anda hampir berakhir?', body: 'Kabari saya sebelum tanggalnya, supaya perlindungannya tidak terputus.' },
];

export const POSTER_NOTE = 'Polis diterbitkan oleh perusahaan asuransi mitra yang berizin dan diawasi OJK. Syarat dan ketentuan polis berlaku.';

export interface PosterOwner {
  name: string;
  code?: string;
  /** Kosong = tidak ditulis di gambar. */
  phone?: string;
}

export const posterCaption = (spec: PosterSpec, owner: PosterOwner): string => [
  spec.headline.endsWith('?') ? spec.headline : `${spec.headline}.`,
  spec.body,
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

/** Satu lembar kertas berpunggung bukit, dengan bayangan di tepinya. */
function hill(ctx: CanvasRenderingContext2D, color: string, points: number[], shadow = true): void {
  ctx.save();
  if (shadow) { ctx.shadowColor = 'rgba(3, 26, 12, 0.38)'; ctx.shadowBlur = 30; ctx.shadowOffsetY = -8; }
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

function write(ctx: CanvasRenderingContext2D, lines: string[], x: number, y: number, lead: number): number {
  lines.forEach((l, i) => ctx.fillText(l, x, y + i * lead));
  return y + lines.length * lead;
}

/**
 * Menggambar poster. `iconSvg` = markup PaperIcon yang sudah dipasang di layar,
 * jadi gambarnya sama persis dengan ikon di apps.
 */
export async function drawPoster(canvas: HTMLCanvasElement, spec: PosterSpec, owner: PosterOwner, iconSvg: string): Promise<void> {
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Kanvas tidak tersedia');
  const [sun, logo, icon] = await Promise.all([
    loadImage('/art/bukit/matahari.webp'),
    loadImage('/logo-sm.png'),
    loadImage(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(iconSvg)}`),
    document.fonts?.load?.('700 84px Sora').catch(() => []),
    document.fonts?.load?.('500 38px Inter').catch(() => []),
  ]);

  const sky = ctx.createLinearGradient(0, 0, 0, 900);
  sky.addColorStop(0, '#0B3A20');
  sky.addColorStop(1, '#1F7A42');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);
  ctx.drawImage(sun, 760, 470, 300, 300);

  hill(ctx, '#23804A', [790, 160, 640, 340, 700, 520, 800, 700, 890, 880, 700, 720]);
  hill(ctx, '#3C9A54', [880, 180, 860, 330, 760, 560, 850, 760, 930, 930, 850, 830]);
  hill(ctx, '#7DBB47', [930, 200, 1010, 380, 960, 600, 930, 800, 900, 960, 930, 960]);
  hill(ctx, '#CFE79F', [1040, 220, 1010, 420, 1030, 620, 1020, 820, 1010, 960, 990, 1030]);

  // Gambar utamanya berdiri di bukit daun muda.
  const size = spec.icon === 'renewals' ? 300 : 400;
  ctx.save();
  ctx.shadowColor = 'rgba(6, 40, 20, 0.35)';
  ctx.shadowBlur = 26;
  ctx.shadowOffsetY = 12;
  ctx.drawImage(icon, spec.icon === 'renewals' ? 390 : 340, 1075 - size, size, size);
  ctx.restore();

  hill(ctx, '#FFFFFF', [1100, 200, 1060, 420, 1120, 620, 1095, 820, 1070, 960, 1080, 1100]);

  // Nama produk SurePath kecil di atas: penerbit polisnya perusahaan asuransi.
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.roundRect(72, 72, 84, 84, 24);
  ctx.fill();
  ctx.drawImage(logo, 88, 82, 52, 60);
  ctx.textBaseline = 'alphabetic';
  ctx.font = '700 42px Sora, Inter, sans-serif';
  ctx.fillText('SurePath', 180, 129);

  ctx.font = '700 84px Sora, Inter, sans-serif';
  const head = wrapLines(spec.headline, W - 144, s => ctx.measureText(s).width);
  const y = write(ctx, head, 72, 290, 96);
  ctx.font = '500 38px Inter, sans-serif';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
  write(ctx, wrapLines(spec.body, 700, s => ctx.measureText(s).width), 72, y - 8, 54);

  // Pemilik poster.
  ctx.fillStyle = '#187038';
  ctx.beginPath();
  ctx.arc(126, 1192, 54, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 48px Sora, Inter, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText((owner.name.trim()[0] ?? 'M').toUpperCase(), 126, 1209);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#14201A';
  ctx.font = '700 40px Sora, Inter, sans-serif';
  const maxName = W - 72 - 204;
  let name = owner.name.trim();
  while (name.length > 3 && ctx.measureText(name).width > maxName) name = `${name.slice(0, -2).trimEnd()}…`;
  ctx.fillText(name, 204, 1184);
  ctx.fillStyle = '#46554D';
  ctx.font = '500 30px Inter, sans-serif';
  ctx.fillText([`Mitra SurePath${owner.code ? ` ${owner.code}` : ''}`, owner.phone].filter(Boolean).join('  ·  '), 204, 1230);

  ctx.fillStyle = '#5B6B62';
  ctx.font = '500 23px Inter, sans-serif';
  write(ctx, wrapLines(POSTER_NOTE, W - 144, s => ctx.measureText(s).width), 72, 1288, 31);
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
