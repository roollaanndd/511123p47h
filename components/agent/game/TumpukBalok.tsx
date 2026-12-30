// Layar Tumpuk Balok: satu ketukan, digambar di kanvas supaya halus di HP lambat.
// Aturannya di tumpuk.ts. Langitnya berganti dari pagi ke malam makin tinggi.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import '../../../src/styles/agent-game-ringan.css';
import { useHaptic } from '../../ui/useHaptic';
import { useFocusBar } from '../ui/focusBar';
import { useHeroStage } from '../ui/BukitHero';
import { AgBottomSheet, AgButton } from '../ui/kit';
import type { GameScreenProps } from './AgentGame';
import { RewardPanel } from './Lencana';
import type { Reward } from './naik';
import { earn, loadTower, saveTower } from './progress';
import { NewsBar } from './shared';
import { drop, heightOf, newTower, slideAt, type Slab, type Tower } from './tumpuk';

const PAINT: ReadonlyArray<[face: string, side: string, glass: string]> = [
  ['#FBF3DF', '#D9CDAF', '#8CCBBB'], ['#E5863A', '#B85E1C', '#F8D9B5'], ['#2F8F80', '#1F6E62', '#CFE7DF'], ['#F2C14E', '#C08A22', '#FBF3DF'], ['#7DB534', '#4F8420', '#EAF4DA'], ['#C8503C', '#963324', '#F8D9B5'],
];
/** Warna langit atas dan bawah, tiap 6 lantai yang sudah lewat dari layar. */
const SKY: ReadonlyArray<[top: string, low: string]> = [['#BFE3D8', '#EAF4DA'], ['#A8D8CF', '#FBE9CF'], ['#E9A46B', '#FBE2B8'], ['#5B5A8C', '#E9A46B'], ['#142A3F', '#3D4E7A'], ['#0B1A2B', '#22355A']];
const FLOATERS: ReadonlyArray<{ art: string; at: number; x: number; w: number; speed: number }> = [
  { art: 'awan-a', at: 7, x: 0.18, w: 0.24, speed: 0.012 }, { art: 'burung-a', at: 10, x: 0.76, w: 0.11, speed: -0.03 }, { art: 'awan-b', at: 14, x: 0.8, w: 0.28, speed: -0.01 }, { art: 'balon-a', at: 19, x: 0.13, w: 0.19, speed: 0 },
  { art: 'pesawat-a', at: 25, x: 0.7, w: 0.3, speed: 0.045 }, { art: 'awan-a', at: 30, x: 0.24, w: 0.3, speed: 0.012 }, { art: 'balon-b', at: 36, x: 0.87, w: 0.19, speed: 0 }, { art: 'pesawat-b', at: 44, x: 0.3, w: 0.26, speed: 0.05 },
];
/** Mulai lantai ini langitnya gelap, jadi angkanya putih. */
const NIGHT = 23;
const STARS = Array.from({ length: 46 }, (_, i) => ({ x: ((i * 73) % 100) / 100, y: ((i * 37) % 97) / 97, r: 0.6 + ((i * 13) % 10) / 9 }));

const mix = (a: string, b: string, t: number) => {
  const n = (h: string, i: number) => parseInt(h.slice(1 + i * 2, 3 + i * 2), 16);
  return `rgb(${[0, 1, 2].map(i => Math.round(n(a, i) + (n(b, i) - n(a, i)) * t)).join(',')})`;
};
const PAD = 2;
/** Balok: muka kertas, sisi bawah lebih gelap, jendela kecil. Sudut kiri atasnya di (0, 0). */
function paintSlab(c: CanvasRenderingContext2D, bw: number, tall: number, paint: number): void {
  const [face, side, glass] = PAINT[paint % PAINT.length];
  const box = (x: number, y: number, w: number, h: number, r: number | number[]) => { c.beginPath(); c.roundRect(x, y, w, h, r); c.fill(); };
  c.fillStyle = 'rgba(16, 39, 26, 0.16)';
  box(3, 5, bw, tall, 5);
  c.fillStyle = side;
  box(0, 0, bw, tall, 5);
  c.fillStyle = face;
  box(0, 0, bw, tall - 5, [5, 5, 3, 3]);
  c.fillStyle = 'rgba(255, 255, 255, 0.34)';
  c.fillRect(4, 1.5, Math.max(0, bw - 8), 1.5);
  const size = tall * 0.36, gap = tall * 0.74;
  const n = Math.floor((bw - 8) / gap);
  c.fillStyle = glass;
  for (let k = 0; k < n; k += 1) box(bw / 2 + (k - (n - 1) / 2) * gap - size / 2, tall * 0.21, size, size * 1.1, 2);
}
interface Falling extends Slab { level: number; paint: number; y: number; vy: number; spin: number; angle: number; vx: number }

const TumpukBalok: React.FC<GameScreenProps> = ({ agentId, onExit, news, onOpenNews, onDismissNews }) => {
  const haptic = useHaptic();
  const [best, setBest] = useState(() => loadTower(agentId));
  const [height, setHeight] = useState(0);
  const [cheer, setCheer] = useState<{ text: string; key: number } | null>(null);
  const [over, setOver] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [reward, setReward] = useState<Reward | null>(null);

  const canvas = useRef<HTMLCanvasElement>(null);
  const tower = useRef<Tower>(newTower());
  const falling = useRef<Falling[]>([]);
  const clock = useRef(0);
  const camera = useRef(0);
  const pulse = useRef(0);
  const stopped = useRef(false);
  const paused = Boolean(news) || sheet;

  useHeroStage('siang');
  useFocusBar({ title: 'Tumpuk Balok', eyebrow: best > 0 ? `Terbaik ${best} lantai` : 'Satu ketukan, setinggi mungkin', hero: true, onBack: onExit });

  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext('2d');
    if (!el || !ctx) return undefined;
    const pictures = new Map<string, HTMLImageElement>();
    for (const name of [...new Set(FLOATERS.map(f => `beda-${f.art}`)), 'latar-2', 'latar-3']) {
      const img = new Image();
      img.src = `/art/game/${name}.webp`;
      pictures.set(name, img);
    }
    const ready = (name: string) => { const img = pictures.get(name); return img?.complete && img.naturalWidth > 0 ? img : null; };
    // Tiap balok digambar sekali ke kanvas kecil, lalu ditempel. Menggambar semua
    // jendelanya di setiap bingkai membuat WebKit berhenti setelah puluhan lantai.
    const stamps = new Map<string, HTMLCanvasElement>();
    const stamp = (bw: number, tall: number, paint: number, ratio: number): HTMLCanvasElement => {
      const key = `${paint % PAINT.length}:${Math.round(bw * 2)}:${Math.round(tall * 4)}:${ratio}`;
      const known = stamps.get(key);
      if (known) return known;
      if (stamps.size > 90) stamps.clear();
      const made = document.createElement('canvas');
      made.width = Math.max(1, Math.round((bw + PAD * 2 + 3) * ratio));
      made.height = Math.max(1, Math.round((tall + PAD * 2 + 5) * ratio));
      const c = made.getContext('2d');
      if (c) { c.scale(ratio, ratio); c.translate(PAD, PAD); paintSlab(c, bw, tall, paint); }
      stamps.set(key, made);
      return made;
    };
    let frame = 0;
    let last = performance.now();

    const draw = (now: number) => {
      frame = requestAnimationFrame(draw);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const ratio = Math.min(2, window.devicePixelRatio || 1);
      const w = el.clientWidth, h = el.clientHeight;
      if (el.width !== Math.round(w * ratio) || el.height !== Math.round(h * ratio)) { el.width = Math.round(w * ratio); el.height = Math.round(h * ratio); }
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      if (!paused && !stopped.current) clock.current += dt;
      const lane = Math.min(w, 440);
      const left = (w - lane) / 2;
      const tall = Math.max(26, Math.min(40, h * 0.046));
      const level = heightOf(tower.current);
      // Kamera mengikuti, menara berhenti kira-kira di tengah layar.
      const goal = Math.max(0, level - Math.floor((h * 0.42) / tall));
      camera.current += (goal - camera.current) * Math.min(1, dt * 6);
      const cam = camera.current;
      const ground = h - Math.max(84, h * 0.13);
      const yOf = (n: number) => ground - (n - cam) * tall;

      /* Langit */
      const s = Math.min(SKY.length - 1.001, cam / 6);
      const i = Math.floor(s), t = s - i;
      const sky = ctx.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, mix(SKY[i][0], SKY[i + 1][0], t));
      sky.addColorStop(1, mix(SKY[i][1], SKY[i + 1][1], t));
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);
      const night = Math.max(0, Math.min(1, s - 2.6));
      if (night > 0) {
        ctx.fillStyle = '#FFFFFF';
        ctx.globalAlpha = night * 0.85;
        // Titik persegi, bukan lingkaran: lebih ringan digambar.
        for (const st of STARS) ctx.fillRect(st.x * w, (st.y * h * 1.2 + cam * tall * 0.15) % h, st.r * 1.7, st.r * 1.7);
        ctx.globalAlpha = 1;
      }
      for (const f of FLOATERS) {
        const img = ready(`beda-${f.art}`);
        if (!img) continue;
        const fw = f.w * lane, fh = (fw * img.naturalHeight) / img.naturalWidth;
        const y = ground - (f.at - cam * 0.8) * tall + (f.speed ? 0 : Math.sin(now / 900) * 4);
        if (y < -fh || y > h + fh) continue;
        const span = 1.6;
        const x = f.speed ? (((f.x + (now / 1000) * f.speed + 0.3) % span) + span) % span - 0.3 : f.x;
        ctx.drawImage(img, left + x * lane - fw / 2, y - fh, fw, fh);
      }
      /* Bukit di kaki menara */
      for (const [name, bh, lift, shift] of [['latar-2', 150, 58, -120], ['latar-3', 130, 14, -40]] as const) {
        const img = ready(name);
        const y = ground - lift + cam * tall * 0.9;
        if (y > h) continue;
        if (img) for (let x = shift; x < w; x += 780) ctx.drawImage(img, x, y, 780, bh);
        ctx.fillStyle = name === 'latar-2' ? '#2F7D42' : '#7DB534';
        ctx.fillRect(0, y + bh - 1, w, h);
      }

      const slab = (sl: Slab, y: number, paint: number, glow = 0) => {
        const x = left + (sl.x - sl.w / 2) * lane, bw = sl.w * lane;
        ctx.drawImage(stamp(bw, tall, paint, ratio), x - PAD, y - tall - PAD, bw + PAD * 2 + 3, tall + PAD * 2 + 5);
        if (glow > 0) { ctx.globalAlpha = glow; ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 3; ctx.beginPath(); ctx.roundRect(x - 3, y - tall - 3, bw + 6, tall + 6, 8); ctx.stroke(); ctx.globalAlpha = 1; }
      };
      pulse.current = Math.max(0, pulse.current - dt * 2.4);
      tower.current.slabs.forEach((sl, n) => {
        const y = yOf(n);
        if (y - tall > h || y < 0) return;
        slab(sl, y, n, n === level ? pulse.current : 0);
      });
      if (!stopped.current) slab({ x: slideAt(level, tower.current.slabs[level].w, clock.current), w: tower.current.slabs[level].w }, yOf(level + 1), level + 1);
      falling.current = falling.current.filter(f => f.y < h + 80);
      for (const f of falling.current) {
        f.vy += 1500 * dt; f.y += f.vy * dt; f.x += f.vx * dt; f.angle += f.spin * dt;
        const cx = left + f.x * lane, cy = f.y - tall / 2;
        ctx.save(); ctx.translate(cx, cy); ctx.rotate(f.angle); ctx.translate(-cx, -cy); slab(f, f.y, f.paint); ctx.restore();
      }
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [paused]);

  const place = useCallback(() => {
    if (stopped.current || paused) return;
    const level = heightOf(tower.current);
    const w = tower.current.slabs[level].w;
    const result = drop(tower.current, slideAt(level, w, clock.current));
    const el = canvas.current;
    const h = el?.clientHeight ?? 700;
    const tall = Math.max(26, Math.min(40, h * 0.046));
    const y = h - Math.max(84, h * 0.13) - (level + 1 - camera.current) * tall;
    if (result.cut) {
      const right = result.cut.x > tower.current.slabs[level].x;
      falling.current.push({ ...result.cut, level, paint: level + 1, y, vy: 0, vx: right ? 0.12 : -0.12, spin: right ? 1.6 : -1.6, angle: 0 });
    }
    clock.current = 0;
    if (!result.landed) {
      stopped.current = true;
      haptic.error();
      setOver(true);
      if (level > best) { setBest(level); saveTower(agentId, level); }
      setReward(earn(agentId, { game: 'tumpuk', height: level }));
      window.setTimeout(() => setSheet(true), 900);
      return;
    }
    tower.current = result.tower;
    setHeight(level + 1);
    if (result.perfect) {
      pulse.current = 1;
      haptic.success();
      const n = result.tower.streak;
      setCheer(c => ({ text: result.grew ? 'Pas! Balok melebar' : n > 1 ? `Pas! ${n} kali` : 'Pas!', key: (c?.key ?? 0) + 1 }));
    } else haptic.tap();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paused, best, agentId]);

  const again = () => { tower.current = newTower(); falling.current = []; clock.current = 0; camera.current = 0; stopped.current = false; setHeight(0); setCheer(null); setOver(false); setSheet(false); };

  return (
    <section className="agg agm agr agr-tumpuk" aria-label="Tumpuk Balok">
      <button type="button" className="agr-tumpuk__field" data-no-haptic aria-label="Taruh balok" onPointerDown={place} onClick={e => { if (e.detail === 0) place(); }}>
        <canvas ref={canvas} aria-hidden="true" />
      </button>
      <NewsBar news={news} onOpen={onOpenNews} onDismiss={onDismissNews} />
      <div className="agr-tumpuk__score" data-night={height >= NIGHT || undefined} aria-live="polite"><strong>{height}</strong><span>lantai</span></div>
      {cheer && !over && <span key={cheer.key} className="agr-tumpuk__cheer">{cheer.text}</span>}
      {height === 0 && !over && <p className="agr-tumpuk__how"><b>Ketuk layar</b> saat baloknya tepat di atas</p>}

      <AgBottomSheet open={sheet} onClose={again} title={height > 0 && height >= best ? 'Menara tertinggi Anda!' : 'Menaranya selesai'}>
        <div className="agr-result">
          <strong>{height}</strong>
          <p>lantai. {height >= best ? 'Belum pernah setinggi ini.' : `Terbaik Anda ${best} lantai.`}</p>
        </div>
        {reward && <RewardPanel reward={reward} />}
        <div className="agm-sheet__actions">
          <AgButton onClick={again}>Main lagi</AgButton>
          <AgButton variant="quiet" onClick={onExit}>Pilih game lain</AgButton>
        </div>
      </AgBottomSheet>
    </section>
  );
};

export default TumpukBalok;
