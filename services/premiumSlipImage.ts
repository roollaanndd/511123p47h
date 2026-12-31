// Gambar unduhan lembar rincian premi (v2.113.0).
//
// Digambar di perangkat pengguna dengan kanvas, tanpa paket tambahan dan tanpa
// panggilan server selain memuat logo asuransinya. Semua teks diambil dari
// PremiumSlip yang sama dengan yang tampil di layar, dan susunannya mengikuti
// components/shared/premium/premium-slip.css.
import { PAPER_EDGES } from '../components/shared/paperEdges';
import { insurerInitials, type PremiumSlip } from './premiumSlip';

/** Ukuran susunan; hasilnya 1080 piksel lebar. */
const W = 400;
const SCALE = 2.7;
const M = 20;
const CARD = W - M * 2;
const PAD = 20;
const LEFT = M + PAD;
const RIGHT = W - M - PAD;
const SORA = 'Sora, Inter, sans-serif';
const INTER = 'Inter, system-ui, sans-serif';

const INK = '#1C1C1C';
const TEXT = '#2B2B2B';
const SOFT = '#56605A';
const FOREST = '#187038';
const MINT = '#EFF6E7';

interface Assets { logo: HTMLImageElement | null; brand: HTMLImageElement | null; sun: HTMLImageElement | null }

const decode = (src: string): Promise<HTMLImageElement> => new Promise((resolve, reject) => {
  const img = new Image();
  img.onload = () => resolve(img);
  img.onerror = () => reject(new Error('Gambar tidak termuat'));
  img.src = src;
});

/**
 * Logo dari penyimpanan dimuat sebagai berkas dulu, supaya kanvasnya tetap
 * boleh disimpan. Logo yang gagal dimuat diganti huruf depan, bukan logo lain.
 */
async function loadLogo(url: string): Promise<HTMLImageElement | null> {
  for (const cache of ['default', 'reload'] as const) {
    try {
      const res = await fetch(url, { cache });
      if (!res.ok) continue;
      const blob = await res.blob();
      if (!blob.type.startsWith('image/')) continue;
      const local = URL.createObjectURL(blob);
      try { return await decode(local); } finally { URL.revokeObjectURL(local); }
    } catch { /* coba sekali lagi tanpa cache, lalu pakai huruf depan */ }
  }
  return null;
}

/** Spasi pada "Rp 1.000" tidak bisa dipatahkan, jadi hanya spasi biasa yang dipecah. */
function wrapLines(text: string, max: number, measure: (s: string) => number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(' ').filter(Boolean)) {
    const next = line ? `${line} ${word}` : word;
    if (line && measure(next) > max) { lines.push(line); line = word; } else line = next;
  }
  if (line) lines.push(line);
  return lines.length ? lines : [''];
}

const quiet = (src: string) => decode(src).catch(() => null);

function edge(ctx: CanvasRenderingContext2D, shape: 0 | 1 | 2 | 3, color: string, y: number, height: number, bottom: number): void {
  const path = new Path2D(PAPER_EDGES[shape]);
  const [sx, sy] = [CARD / 390, height / 40];
  for (const [dy, fill] of [[-5, 'rgba(4, 34, 16, 0.07)'], [-2, 'rgba(4, 34, 16, 0.13)'], [0, color]] as const) {
    ctx.save();
    ctx.translate(M, y + dy * sy);
    ctx.scale(sx, sy);
    ctx.fillStyle = fill;
    ctx.fill(path);
    ctx.restore();
  }
  ctx.fillStyle = color;
  ctx.fillRect(M, y + height - 0.5, CARD, bottom - y - height + 0.5);
}

/** Tulis beberapa baris di tengah; mengembalikan garis dasar berikutnya. */
function centered(ctx: CanvasRenderingContext2D, text: string, y: number, lead: number): number {
  const lines = wrapLines(text, CARD - PAD * 2, s => ctx.measureText(s).width);
  ctx.textAlign = 'center';
  lines.forEach((line, i) => ctx.fillText(line, W / 2, y + i * lead));
  ctx.textAlign = 'left';
  return y + lines.length * lead;
}

function logoTile(ctx: CanvasRenderingContext2D, name: string, logo: HTMLImageElement | null, y: number): void {
  const [w, h] = [156, 78];
  const x = (W - w) / 2;
  ctx.save();
  ctx.shadowColor = 'rgba(12, 40, 22, 0.22)';
  ctx.shadowBlur = 22 * SCALE;
  ctx.shadowOffsetY = 8 * SCALE;
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 20);
  ctx.fill();
  ctx.restore();
  if (logo && logo.naturalWidth > 0) {
    const scale = Math.min(124 / logo.naturalWidth, 54 / logo.naturalHeight);
    const [lw, lh] = [logo.naturalWidth * scale, logo.naturalHeight * scale];
    ctx.drawImage(logo, W / 2 - lw / 2, y + h / 2 - lh / 2, lw, lh);
    return;
  }
  ctx.fillStyle = FOREST;
  ctx.font = `700 34px ${SORA}`;
  ctx.textAlign = 'center';
  ctx.fillText(insurerInitials(name), W / 2, y + h / 2 + 12);
  ctx.textAlign = 'left';
}

/** Menggambar seluruh lembar dan mengembalikan tingginya. `height` 0 = hanya mengukur. */
function paint(ctx: CanvasRenderingContext2D, slip: PremiumSlip, art: Assets, height: number): number {
  const bottom = height ? height - M : 4000;
  const sky = M + (slip.insurer ? 106 : 88);

  if (height) {
    const paper = ctx.createLinearGradient(0, 0, 0, height);
    paper.addColorStop(0, '#E6F0DC');
    paper.addColorStop(1, '#F6F9F3');
    ctx.fillStyle = paper;
    ctx.fillRect(0, 0, W, height);
    ctx.save();
    ctx.shadowColor = 'rgba(12, 40, 22, 0.20)';
    ctx.shadowBlur = 26 * SCALE;
    ctx.shadowOffsetY = 9 * SCALE;
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.roundRect(M, M, CARD, height - M * 2, 26);
    ctx.fill();
    ctx.restore();
  }

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(M, M, CARD, bottom - M, 26);
  ctx.clip();

  const dusk = ctx.createLinearGradient(0, M, 0, sky);
  dusk.addColorStop(0, '#14552F');
  dusk.addColorStop(1, '#1B6A3B');
  ctx.fillStyle = dusk;
  ctx.fillRect(M, M, CARD, sky - M + 20);
  const glow = ctx.createRadialGradient(RIGHT - 14, sky - 22, 0, RIGHT - 14, sky - 22, 120);
  glow.addColorStop(0, 'rgba(242, 193, 78, 0.26)');
  glow.addColorStop(1, 'rgba(242, 193, 78, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(M, M, CARD, sky - M + 20);
  if (art.sun) ctx.drawImage(art.sun, RIGHT - 38, sky - 58, 44, 44);
  edge(ctx, 3, '#2C7C42', sky - 36, 18, bottom);
  edge(ctx, 1, '#8DC63F', sky - 22, 18, bottom);
  edge(ctx, 0, '#FFFFFF', sky - 10, 16, bottom);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = `600 17px ${SORA}`;
  ctx.fillText(slip.title, LEFT, M + 32);
  ctx.font = `500 13px ${INTER}`;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
  ctx.textAlign = 'right';
  ctx.fillText(slip.date, RIGHT, M + 31);
  ctx.textAlign = 'left';

  let y: number;
  if (slip.insurer) {
    logoTile(ctx, slip.insurer.name, art.logo, M + 48);
    ctx.fillStyle = INK;
    ctx.font = `700 18px ${SORA}`;
    y = centered(ctx, slip.insurer.name, M + 152, 24);
    ctx.fillStyle = TEXT;
    ctx.font = `600 14.5px ${INTER}`;
    y = centered(ctx, slip.subject, y - 1, 20);
  } else {
    ctx.fillStyle = INK;
    ctx.font = `700 18px ${SORA}`;
    y = centered(ctx, slip.subject, sky + 34, 24);
  }
  ctx.fillStyle = SOFT;
  ctx.font = `500 13px ${INTER}`;
  for (const fact of slip.facts) y = centered(ctx, fact, y, 19);
  y += 4;

  let group: string | null = null;
  for (const row of slip.rows) {
    const next = row.group === 'extension' ? 'premium' : row.group;
    if (group !== next) {
      if (group) y += 4;
      ctx.fillStyle = '#E4E8E1';
      ctx.fillRect(LEFT, y, RIGHT - LEFT, 1);
      y += 7;
      group = next;
    }
    const save = row.group === 'discount';
    ctx.font = `600 14.5px ${INTER}`;
    const valueWidth = ctx.measureText(row.value).width;
    const room = RIGHT - LEFT - valueWidth - 10;
    ctx.fillStyle = save ? FOREST : INK;
    ctx.textAlign = 'right';
    ctx.fillText(row.value, RIGHT, y + 20);
    ctx.textAlign = 'left';
    ctx.font = `${save ? 600 : 500} 14.5px ${INTER}`;
    ctx.fillStyle = save ? FOREST : TEXT;
    const label = wrapLines(row.label, room, s => ctx.measureText(s).width);
    label.forEach((line, i) => ctx.fillText(line, LEFT, y + 20 + i * 19));
    let used = label.length;
    if (row.basis) {
      const lastWidth = ctx.measureText(label[label.length - 1]).width;
      ctx.font = `500 12.5px ${INTER}`;
      ctx.fillStyle = save ? FOREST : SOFT;
      const inline = lastWidth + 7 + ctx.measureText(row.basis).width <= room;
      if (inline) ctx.fillText(row.basis, LEFT + lastWidth + 7, y + 20 + (used - 1) * 19);
      else { ctx.fillText(row.basis, LEFT, y + 20 + used * 18); used += 1; }
    }
    y += 31 + (used - 1) * 18;
  }

  y += 14;
  edge(ctx, 2, MINT, y, 16, bottom);
  y += 16;
  ctx.fillStyle = INK;
  ctx.font = `600 15px ${INTER}`;
  ctx.fillText(slip.totalLabel, LEFT, y + 31);
  const labelWidth = ctx.measureText(slip.totalLabel).width;
  let size = 29;
  do { ctx.font = `700 ${size}px ${SORA}`; size -= 1; } while (ctx.measureText(slip.totalValue).width > RIGHT - LEFT - labelWidth - 14 && size > 15);
  ctx.fillStyle = '#135A2D';
  ctx.textAlign = 'right';
  ctx.fillText(slip.totalValue, RIGHT, y + 33);
  ctx.textAlign = 'left';
  y += 60;

  ctx.fillStyle = '#4B564F';
  ctx.font = `500 12px ${INTER}`;
  for (const note of slip.notes) {
    const lines = wrapLines(note, RIGHT - LEFT, s => ctx.measureText(s).width);
    lines.forEach((line, i) => ctx.fillText(line, LEFT, y + i * 17));
    y += lines.length * 17;
  }
  y += 8;
  if (art.brand) ctx.drawImage(art.brand, LEFT, y - 2, 15, 15 * (art.brand.naturalHeight / Math.max(1, art.brand.naturalWidth)));
  ctx.fillStyle = FOREST;
  ctx.font = `600 12px ${INTER}`;
  ctx.fillText(slip.madeWith, LEFT + (art.brand ? 22 : 0), y + 11);
  ctx.restore();
  return y + 34 + M;
}

/** Satu gambar PNG, lebar 1080 piksel, tinggi mengikuti jumlah barisnya. */
export async function renderPremiumSlip(slip: PremiumSlip): Promise<Blob> {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Kanvas tidak tersedia');
  const [logo, brand, sun] = await Promise.all([
    slip.insurer?.logoUrl ? loadLogo(slip.insurer.logoUrl) : null,
    quiet('/logo-sm.png'),
    quiet('/art/bukit/matahari.webp'),
    ...[`600 17px ${SORA}`, `700 18px ${SORA}`, `500 14px ${INTER}`, `600 14px ${INTER}`].map(font => document.fonts?.load?.(font).catch(() => [])),
  ]) as [HTMLImageElement | null, HTMLImageElement | null, HTMLImageElement | null];
  const art: Assets = { logo, brand, sun };
  const height = paint(ctx, slip, art, 0);
  canvas.width = Math.round(W * SCALE);
  canvas.height = Math.round(height * SCALE);
  ctx.scale(SCALE, SCALE);
  ctx.imageSmoothingQuality = 'high';
  paint(ctx, slip, art, height);
  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => (blob ? resolve(blob) : reject(new Error('Gambar belum bisa dibuat'))), 'image/png');
  });
}
