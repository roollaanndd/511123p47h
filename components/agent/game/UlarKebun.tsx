// Layar Ular Kebun: ular kertas yang makan buah. Aturannya di ularAturan.ts.
// Geser jari di kebun, tekan tombol arah, atau pakai keyboard. Permainan yang
// ditinggalkan disimpan dan dilanjutkan nanti.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import '../../../src/styles/agent-game-ringan.css';
import '../../../src/styles/agent-game-jadul.css';
import { PATHY_OPEN_EVENT } from '../../shared/PathyChat';
import { useHaptic } from '../../ui/useHaptic';
import { useFocusBar } from '../ui/focusBar';
import { useHeroStage } from '../ui/BukitHero';
import { AgBottomSheet, AgButton } from '../ui/kit';
import type { GameScreenProps } from './AgentGame';
import { RewardPanel } from './Lencana';
import type { Reward } from './naik';
import { earn, loadSnake, saveSnake } from './progress';
import { Line, NewsBar, type LineName } from './shared';
import { BONUS, COLS, crawl, DIRS, FRUITS, levelOf, newGarden, ROWS, stepEvery, xy, type Garden, type Turn } from './ularAturan';

const CALM_MS = 235;
const id = (n: number) => n.toLocaleString('id-ID');
const PICTURES = [...FRUITS.map(f => `buah-${f}`), `buah-${BONUS}`, 'beda-batu-a', 'ular-kepala'];

/** Titik-titik badan ular untuk satu bingkai, dipotong di tempat ia menembus pinggir. */
function trails(g: Garden, t: number): Array<Array<readonly [number, number]>> {
  const cells = g.left >= 0 ? [...g.snake, g.left] : g.snake;
  const lines: Array<Array<readonly [number, number]>> = [[]];
  const joined = (a: number, b: number) => { const [ax, ay] = xy(a), [bx, by] = xy(b); return Math.abs(ax - bx) + Math.abs(ay - by) === 1; };
  for (let i = 0; i < cells.length; i += 1) {
    const [x, y] = xy(cells[i]);
    if (i > 0 && !joined(cells[i - 1], cells[i])) {
      // Dari kepala ke ekor: petak sebelumnya ada di seberang, jadi garisnya keluar di dua sisi.
      const [px, py] = xy(cells[i - 1]);
      const dx = Math.sign(px - x) * (Math.abs(px - x) > 1 ? 1 : 0), dy = Math.sign(py - y) * (Math.abs(py - y) > 1 ? 1 : 0);
      lines[lines.length - 1].push([px + dx, py + dy]);
      lines.push([[x - dx, y - dy]]);
    }
    lines[lines.length - 1].push([x, y]);
  }
  // Kepala dan ekor bergerak halus di antara dua petak.
  const mix = (a: readonly [number, number], b: readonly [number, number], k: number) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k] as const;
  const first = lines[0];
  if (first.length > 1) first[0] = mix(first[1], first[0], t);
  const last = lines[lines.length - 1];
  if (g.left >= 0 && last.length > 1) last[last.length - 1] = mix(last[last.length - 1], last[last.length - 2], t);
  return lines;
}

const UlarKebun: React.FC<GameScreenProps> = ({ agentId, onExit, news, onOpenNews, onDismissNews }) => {
  const haptic = useHaptic();
  const [saved, setSaved] = useState(() => loadSnake(agentId));
  const garden = useRef<Garden>(saved.garden ?? newGarden());
  /** Arah yang ditekan tetapi belum dijalankan, paling banyak dua. */
  const queue = useRef<Turn[]>([]);
  const [shown, setShown] = useState({ score: garden.current.score, eaten: garden.current.eaten, length: garden.current.snake.length });
  const [resting, setResting] = useState(true);
  const [over, setOver] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [reward, setReward] = useState<Reward | null>(null);
  const [cheer, setCheer] = useState<{ text: string; key: number } | null>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const level = levelOf(shown);
  const playing = !resting && !over && !news;

  useHeroStage('siang');
  useFocusBar({ title: 'Ular Kebun', eyebrow: saved.calm ? 'Santai' : `Tingkat ${level}`, hero: true, onBack: onExit });

  const latest = useRef({ saved, over });
  useEffect(() => { latest.current = { saved, over }; });
  useEffect(() => {
    const rest = () => setResting(true);
    const hide = () => { if (document.hidden) rest(); };
    window.addEventListener(PATHY_OPEN_EVENT, rest);
    document.addEventListener('visibilitychange', hide);
    return () => {
      window.removeEventListener(PATHY_OPEN_EVENT, rest);
      document.removeEventListener('visibilitychange', hide);
      if (!latest.current.over && garden.current.eaten > 0) saveSnake(agentId, { ...latest.current.saved, garden: garden.current });
    };
  }, [agentId]);
  // Kabar datang atau ditutup: dijeda, dan baru jalan lagi saat disentuh.
  const noticed = news !== null;
  useEffect(() => { setResting(true); }, [noticed]);

  const step = useCallback(() => {
    const g = garden.current;
    const turn = queue.current.shift() ?? g.dir;
    const moved = crawl(g, turn, latest.current.saved.calm);
    if (moved.crashed) {
      haptic.error();
      setOver(true);
      const kept = { ...latest.current.saved, best: Math.max(latest.current.saved.best, g.score), garden: null };
      setSaved(kept); saveSnake(agentId, kept);
      setReward(earn(agentId, { game: 'ular', eaten: g.eaten, length: g.snake.length, level: levelOf(g) }));
      window.setTimeout(() => setSheet(true), 1000);
      return;
    }
    garden.current = moved.garden;
    if (!moved.bite) return;
    haptic[moved.bite === 'bonus' ? 'success' : 'tap']();
    setShown({ score: moved.garden.score, eaten: moved.garden.eaten, length: moved.garden.snake.length });
    if (moved.levelUp || moved.bite === 'bonus') setCheer(c => ({ text: moved.levelUp ? (latest.current.saved.calm ? 'Lima buah lagi!' : `Tingkat ${levelOf(moved.garden)}!`) : 'Belimbing!', key: (c?.key ?? 0) + 1 }));
    saveSnake(agentId, { ...latest.current.saved, garden: moved.garden });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [agentId]);

  /* Menggambar kebun. Langkahnya dihitung di sini juga, supaya geraknya halus. */
  const playingNow = useRef(playing);
  useEffect(() => { playingNow.current = playing; });
  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext('2d');
    if (!el || !ctx) return undefined;
    // Gambar dikecilkan sekali, dan tanahnya disiapkan sekali: tiap bingkai tinggal menempel.
    const ready = new Map<string, HTMLCanvasElement>();
    const ground = document.createElement('canvas');
    let cell = 0, ratio = 1, painted = '';
    const pictures = PICTURES.map(name => { const img = new Image(); img.src = `/art/game/${name}.webp`; img.decoding = 'async'; return [name, img] as const; });
    const sprite = (name: string, wide: number): HTMLCanvasElement | null => {
      const key = `${name}-${Math.round(wide * ratio)}`;
      const kept = ready.get(key);
      if (kept) return kept;
      const img = pictures.find(([n]) => n === name)?.[1];
      if (!img?.complete || img.naturalWidth === 0) return null;
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(wide * ratio));
      c.height = Math.max(1, Math.round((c.width * img.naturalHeight) / img.naturalWidth));
      c.getContext('2d')?.drawImage(img, 0, 0, c.width, c.height);
      ready.set(key, c);
      return c;
    };
    const paintGround = (rocks: readonly number[], w: number, h: number) => {
      const rock = sprite('beda-batu-a', cell * 1.16);
      const key = `${ground.width}-${rocks.join()}-${rock ? 1 : 0}`;
      if (key === painted) return;
      painted = key;
      const g = ground.getContext('2d');
      if (!g) return;
      g.setTransform(ratio, 0, 0, ratio, 0, 0);
      g.fillStyle = '#8FC65A';
      g.fillRect(0, 0, w, h);
      g.fillStyle = '#84BC4E';
      for (let y = 0; y < ROWS; y += 1) for (let x = y % 2; x < COLS; x += 2) g.fillRect(x * cell, y * cell, cell + 0.5, cell + 0.5);
      if (rock) for (const r of rocks) { const [x, y] = xy(r); g.drawImage(rock, (x + 0.5) * cell - rock.width / ratio / 2, (y + 0.5) * cell - rock.height / ratio / 2, rock.width / ratio, rock.height / ratio); }
    };
    let frame = 0, last = performance.now(), since = 1;
    const draw = (now: number) => {
      frame = requestAnimationFrame(draw);
      const dt = Math.min(100, Math.max(0, now - last));
      last = now;
      if (playingNow.current) {
        since += dt / (latest.current.saved.calm ? CALM_MS : stepEvery(levelOf(garden.current)));
        if (since >= 1) { since = Math.min(since - 1, 0.5); step(); }
      }
      const g = garden.current;
      const w = el.clientWidth, h = el.clientHeight;
      if (w === 0) return;
      ratio = Math.min(2, window.devicePixelRatio || 1);
      if (el.width !== Math.round(w * ratio) || el.height !== Math.round(h * ratio)) {
        el.width = Math.round(w * ratio); el.height = Math.round(h * ratio);
        ground.width = el.width; ground.height = el.height;
      }
      cell = w / COLS;
      const c = cell;
      paintGround(g.rocks, w, h);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(ground, 0, 0);
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      const put = (name: string, at: number, size: number, bob = 0) => {
        const img = sprite(name, c * size);
        if (!img) return;
        const [x, y] = xy(at), iw = img.width / ratio, ih = img.height / ratio;
        ctx.drawImage(img, (x + 0.5) * c - iw / 2, (y + 0.5) * c - ih / 2 + bob, iw, ih);
      };
      put(`buah-${FRUITS[g.fruit.kind]}`, g.fruit.at, 1.24, Math.sin(now / 260) * c * 0.05);
      if (g.bonus && (g.bonus.steps > 12 || Math.floor(now / 160) % 2 === 0)) put(`buah-${BONUS}`, g.bonus.at, 1.4, Math.sin(now / 160) * c * 0.06);

      const t = Math.min(1, since);
      const lines = trails(g, t);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      const stroke = (colour: string, wide: number, shift = 0) => {
        ctx.strokeStyle = colour;
        ctx.lineWidth = c * wide;
        ctx.beginPath();
        for (const l of lines) l.forEach(([x, y], i) => { const px = (x + 0.5) * c, py = (y + 0.5) * c + shift; if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py); });
        ctx.stroke();
      };
      stroke('rgba(16, 60, 33, 0.22)', 0.8, c * 0.16);
      stroke('#0F4A2B', 0.9);
      stroke('#5FA516', 0.68);
      stroke('#7FC02E', 0.3, -c * 0.1);
      // Totol di punggung, bergerak bersama badannya.
      g.snake.forEach((cell, i) => {
        if (i === 0 || i % 2) return;
        const [cx, cy] = xy(cell), [bx, by] = xy(g.snake[i + 1] ?? (g.left >= 0 ? g.left : cell));
        if (Math.abs(cx - bx) + Math.abs(cy - by) > 1) return;
        const x = bx + (cx - bx) * t, y = by + (cy - by) * t;
        ctx.fillStyle = i % 4 ? '#F2C14E' : '#0F4A2B';
        ctx.beginPath(); ctx.arc((x + 0.5) * c, (y + 0.5) * c, c * 0.13, 0, Math.PI * 2); ctx.fill();
      });
      const head = sprite('ular-kepala', c * 1.78);
      const [hx, hy] = lines[0][0];
      if (head) {
        const hw = head.width / ratio, hh = head.height / ratio;
        for (const [ox, oy] of [[0, 0], [COLS, 0], [-COLS, 0], [0, ROWS], [0, -ROWS]]) {
          const x = hx + ox, y = hy + oy;
          if (x < -1.5 || y < -1.5 || x > COLS + 0.5 || y > ROWS + 0.5) continue;
          ctx.save();
          ctx.translate((x + 0.5) * c, (y + 0.5) * c);
          const [dx, dy] = DIRS[g.dir];
          ctx.rotate(Math.atan2(dy, dx));
          if (dx < 0) ctx.scale(1, -1);
          ctx.drawImage(head, -hw * 0.36, -hh / 2, hw, hh);
          ctx.restore();
        }
      }
    };
    draw(last);
    return () => cancelAnimationFrame(frame);
  }, [step]);

  const steer = useCallback((d: Turn) => {
    if (over) return;
    const ahead = queue.current[queue.current.length - 1] ?? garden.current.dir;
    if (d !== ahead && (d + 2) % 4 !== ahead && queue.current.length < 2) queue.current.push(d);
    setResting(false);
  }, [over]);
  useEffect(() => {
    const KEYS: Record<string, Turn> = { ArrowUp: 0, ArrowRight: 1, ArrowDown: 2, ArrowLeft: 3 };
    const onKey = (e: KeyboardEvent) => { if (e.key in KEYS) { e.preventDefault(); steer(KEYS[e.key]); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [steer]);
  /* Geser ke satu arah, boleh berkali-kali tanpa mengangkat jari. */
  const swipe = useRef<{ x: number; y: number } | null>(null);
  const onMove = (e: React.PointerEvent) => {
    const s = swipe.current;
    if (!s) return;
    const dx = e.clientX - s.x, dy = e.clientY - s.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 22) return;
    steer(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : dy > 0 ? 2 : 0);
    swipe.current = { x: e.clientX, y: e.clientY };
  };
  const again = () => { garden.current = newGarden(); queue.current = []; setShown({ score: 0, eaten: 0, length: garden.current.snake.length }); setOver(false); setSheet(false); setReward(null); setCheer(null); setResting(true); };
  const toggleCalm = () => { const next = { ...saved, calm: !saved.calm }; setSaved(next); saveSnake(agentId, { ...next, garden: over ? null : garden.current }); };

  const key = (d: Turn, icon: LineName, label: string) => (
    <button type="button" className="agj-key ag-press" data-act={icon} aria-label={label} disabled={over} onPointerDown={() => steer(d)} onContextMenu={e => e.preventDefault()} onClick={e => { if (e.detail === 0) steer(d); }}>
      <Line name={icon} size={30} />
    </button>
  );

  return (
    <section className="agg agm agr agj agj-ular" aria-label="Ular Kebun">
      <div className="agm-hills" aria-hidden="true"><i /><i /></div>
      <NewsBar news={news} onOpen={onOpenNews} onDismiss={onDismissNews} />
      <div className="agj-stats">
        <p><small>Skor</small><b>{id(shown.score)}</b></p>
        <p><small>Buah</small><b>{shown.eaten}</b></p>
        <p><small>Panjang</small><b>{shown.length}</b></p>
        <button type="button" className="ag-press" aria-pressed={saved.calm} onClick={toggleCalm}>Santai</button>
      </div>
      <div className="agj-box">
        <div
          className="agj-garden" role="img" aria-label={`Kebun, ular sepanjang ${shown.length} petak`} data-over={over || undefined}
          onPointerDown={e => { swipe.current = { x: e.clientX, y: e.clientY }; }} onPointerMove={onMove} onPointerUp={() => { swipe.current = null; }} onPointerCancel={() => { swipe.current = null; }}
        >
          <canvas ref={canvas} aria-hidden="true" />
          {cheer && !over && <span key={cheer.key} className="agj-cheer">{cheer.text}</span>}
          {resting && !over && <span className="agj-rest"><Line name="play" size={22} />{shown.eaten > 0 ? 'Geser jari untuk lanjut' : 'Geser jari untuk mulai'}</span>}
        </div>
      </div>
      <div className="agj-keys agj-keys--ular">
        {key(3, 'left', 'Kiri')}
        {key(0, 'up', 'Atas')}
        {key(2, 'down', 'Bawah')}
        {key(1, 'right', 'Kanan')}
      </div>

      <AgBottomSheet open={sheet} onClose={again} title="Ularnya tertabrak">
        <div className="agr-result">
          <strong>{id(shown.score)}</strong>
          <p>{shown.eaten} buah, panjang {shown.length} petak. {shown.score > 0 && shown.score >= saved.best ? 'Skor terbaik baru!' : `Skor terbaik Anda ${id(saved.best)}.`}</p>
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

export default UlarKebun;
