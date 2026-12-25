// Layar Tameng Jalan: mobil klien melaju di jalan kertas, bahaya mendekat dari
// kanan, dan mitra memilih bagian polis yang menjaminnya sebelum bahaya sampai.
//
// Jarak bahaya = sisa waktu, jadi tidak perlu melihat jam. Yang bergerak hanya
// transform, ditulis langsung ke elemennya di luar React, supaya tetap halus di
// HP lama. Gambarnya berhenti total saat dijeda, saat aplikasi ditinggal, dan
// saat ada kabar pekerjaan. Aturannya ada di tameng.ts.
import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useReducedMotion } from 'motion/react';
import '../../../src/styles/agent-game.css';
import { PATHY_OPEN_EVENT } from '../../shared/PathyChat';
import { useHaptic } from '../../ui/useHaptic';
import { AgButton, AgSegmentedTabs } from '../ui/kit';
import { useFocusBar } from '../ui/focusBar';
import { useHeroStage } from '../ui/BukitHero';
import type { GameScreenProps } from './AgentGame';
import { loadTameng, saveTameng } from './progress';
import { ShieldIcon, SpareIcon } from './ShieldIcon';
import {
  answer, CASES, CASES_PER_CITY, CITIES, currentCase, lessons, newShields, nextCity, SHIELDS, SPARES, stageOf, startTrip,
  type HazardCase, type ShieldId, type Trip,
} from './tameng';

type Phase =
  | { kind: 'intro' }
  | { kind: 'resume' }
  | { kind: 'paused' }
  | { kind: 'news' }
  | { kind: 'play' }
  | { kind: 'hit'; hazard: HazardCase; gained: number }
  | { kind: 'miss'; hazard: HazardCase; choice: ShieldId | null }
  | { kind: 'why'; hazard: HazardCase; late: boolean }
  | { kind: 'city' }
  | { kind: 'done'; arrived: boolean };

/** Kecepatan tiap lapis latar, dari awan sampai jalan. */
const SPEEDS = [0.03, 0.08, 0.18, 0.45, 1];
/** Lebar satu ulangan gambar latar. */
const TILE = 780;
/** Letak bahaya saat menyentuh mobil. */
const CONTACT = 134;
const HIT_MS = 780;
const MISS_MS = 620;

const id = (n: number) => n.toLocaleString('id-ID');
const artSrc = (hazard: HazardCase) => `/art/game/bahaya-${hazard.art}.webp`;
const SCENE_ART = ['latar-1', 'latar-2', 'latar-3', 'latar-jalan', 'mobil-putih', 'tameng'];

/** Diunduh setelah layar tampil, jadi bahaya pertama tidak datang sebagai kotak kosong. */
function warmArt() {
  for (const name of [...SCENE_ART, ...new Set(CASES.map(c => `bahaya-${c.art}`))]) {
    const img = new Image();
    img.decoding = 'async';
    img.src = `/art/game/${name}.webp`;
  }
}

const TamengJalan: React.FC<GameScreenProps> = ({ agentId, onExit, news, onOpenNews, onDismissNews }) => {
  const reduce = useReducedMotion() ?? false;
  const haptic = useHaptic();
  const [saved] = useState(() => loadTameng(agentId));
  const [trip, setTrip] = useState<Trip>(() => saved.trip ?? startTrip());
  const [phase, setPhase] = useState<Phase>(() => ({ kind: saved.trip ? 'resume' : 'intro' }));
  const [calm, setCalm] = useState(saved.calm);
  const [best, setBest] = useState(saved.best);

  const city = CITIES[trip.city];
  useHeroStage(city.sky);
  useFocusBar({ title: 'Tameng Jalan', eyebrow: `${city.name}, kota ${trip.city + 1} dari ${CITIES.length}`, hero: true, onBack: onExit });
  useEffect(() => { warmArt(); }, []);

  /* ── Gerak ────────────────────────────────────────────────────────────── */
  const scene = useRef<HTMLDivElement>(null);
  const hazardBox = useRef<HTMLDivElement>(null);
  const timeBar = useRef<HTMLSpanElement>(null);
  const layers = useRef<Array<HTMLDivElement | null>>([]);
  const motion = useRef({ left: 1, offset: 0, speed: 0, width: 360 });

  const place = useCallback(() => {
    const m = motion.current;
    layers.current.forEach((el, i) => { if (el) el.style.transform = `translate3d(${(-(m.offset * SPEEDS[i]) % TILE).toFixed(1)}px,0,0)`; });
    // Bahaya mulai di luar layar lalu masuk cepat; sisanya sebanding dengan waktu.
    const entry = 150 * Math.max(0, (m.left - 0.955) / 0.045) ** 2;
    const x = CONTACT + (m.width - 74 - CONTACT) * m.left + entry;
    if (hazardBox.current) hazardBox.current.style.transform = `translate3d(${x.toFixed(1)}px,0,0)`;
    if (timeBar.current) {
      timeBar.current.style.transform = `scaleX(${m.left.toFixed(4)})`;
      timeBar.current.dataset.low = String(m.left < 0.3);
    }
  }, []);

  useLayoutEffect(() => {
    const el = scene.current;
    if (!el) return undefined;
    const measure = () => { motion.current.width = el.clientWidth || 360; el.dataset.short = String(el.clientHeight < 540); place(); };
    measure();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  }, [place]);

  /* ── Jalannya permainan ───────────────────────────────────────────────── */
  // Ketukan dan habisnya waktu bisa jatuh di saat yang sama: hanya yang pertama dihitung.
  const open = useRef(false);
  const tripNow = useRef(trip);
  tripNow.current = trip;

  const play = useCallback((fresh: boolean) => {
    if (fresh) motion.current.left = 1;
    open.current = true;
    setPhase({ kind: 'play' });
  }, []);

  const resolve = useCallback((choice: ShieldId | null) => {
    if (!open.current) return;
    open.current = false;
    const m = motion.current;
    const result = answer(tripNow.current, choice, calm ? 0 : m.left);
    if (!result) return;
    setTrip(result.trip);
    if (result.correct) {
      m.left = Math.min(m.left, 0.22);
      haptic.success();
      setPhase({ kind: 'hit', hazard: result.hazard, gained: result.gained });
    } else {
      m.left = 0;
      haptic.error();
      setPhase({ kind: 'miss', hazard: result.hazard, choice });
    }
    place();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [calm, place]);

  const finish = useCallback((arrived: boolean) => {
    setBest(b => Math.max(b, tripNow.current.score));
    setPhase({ kind: 'done', arrived });
  }, []);

  const goOn = useCallback(() => {
    const stage = stageOf(tripNow.current);
    if (stage === 'case') {
      motion.current.left = 1;
      place();
      if (document.hidden) setPhase({ kind: 'paused' });
      else play(true);
    } else if (stage === 'city') {
      setTrip(nextCity(tripNow.current));
      motion.current.left = 1;
      place();
      setPhase({ kind: 'city' });
    } else {
      finish(stage === 'arrived');
    }
  }, [finish, place, play]);

  const restart = () => { setTrip(startTrip()); play(true); };
  const pause = useCallback((kind: 'paused' | 'news') => {
    if (!open.current) return;
    open.current = false;
    setPhase({ kind });
  }, []);

  const rolling = phase.kind === 'play' || phase.kind === 'hit';
  const counting = phase.kind === 'play';
  useEffect(() => {
    let raf = 0;
    let last = 0;
    const span = city.seconds * 1000;
    const tick = (now: number) => {
      const dt = Math.min(50, now - (last || now));
      last = now;
      const m = motion.current;
      m.speed += ((rolling ? 1 : 0) - m.speed) * Math.min(1, dt / 160);
      if (!reduce) m.offset += dt * 0.13 * m.speed;
      if (counting) {
        // Tanpa waktu: bahaya mendekat sampai tengah jalan lalu menunggu.
        m.left = calm ? Math.max(Math.min(m.left, 0.42), m.left - dt / 2600) : Math.max(0, m.left - dt / span);
      }
      place();
      if (counting && !calm && m.left <= 0) { resolve(null); return; }
      if (rolling || m.speed > 0.01) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [rolling, counting, calm, city.seconds, reduce, place, resolve]);

  useEffect(() => {
    if (phase.kind !== 'hit' && phase.kind !== 'miss') return undefined;
    const timer = window.setTimeout(() => {
      if (phase.kind === 'hit') goOn();
      else setPhase({ kind: 'why', hazard: phase.hazard, late: phase.choice === null });
    }, phase.kind === 'hit' ? HIT_MS : MISS_MS);
    return () => window.clearTimeout(timer);
  }, [phase, goOn]);

  // Aplikasi ditinggal atau Pathy dibuka: berhenti, bukan kalah.
  useEffect(() => {
    const onHide = () => { if (document.hidden) pause('paused'); };
    const onPathy = () => pause('paused');
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener(PATHY_OPEN_EVENT, onPathy);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener(PATHY_OPEN_EVENT, onPathy);
    };
  }, [pause]);

  // Kabar pekerjaan: tunggu kasus yang sedang diselesaikan, lalu berhenti.
  useEffect(() => {
    if (news && phase.kind === 'play') pause('news');
    if (!news && phase.kind === 'news') setPhase({ kind: 'paused' });
  }, [news, phase.kind, pause]);

  // Disimpan tiap berganti kasus. Perjalanan yang selesai tidak perlu dilanjutkan.
  useEffect(() => {
    const keep = phase.kind !== 'intro' && phase.kind !== 'done' && stageOf(trip) === 'case';
    if (keep || phase.kind === 'done' || phase.kind === 'intro') saveTameng(agentId, { best, calm, trip: keep ? trip : null });
  }, [agentId, best, calm, trip, phase.kind]);

  /* ── Tampilan ─────────────────────────────────────────────────────────── */
  const hazard = phase.kind === 'hit' || phase.kind === 'miss' || phase.kind === 'why' ? phase.hazard : currentCase(trip);
  const waiting = phase.kind === 'intro' || phase.kind === 'city' || phase.kind === 'done';
  const marks = phase.kind === 'hit' ? { right: phase.hazard.answer, wrong: null } : phase.kind === 'miss' ? { right: phase.hazard.answer, wrong: phase.choice } : null;
  const answering = phase.kind === 'play' || phase.kind === 'hit' || phase.kind === 'miss';
  const hit = phase.kind === 'hit';
  const struck = phase.kind === 'miss' || phase.kind === 'why';

  const pace = (
    <AgSegmentedTabs
      variant="bar" layoutId="agg-pace" className="agg-pace"
      options={[{ id: 'timed', label: 'Pakai waktu' }, { id: 'calm', label: 'Tanpa waktu' }]}
      value={calm ? 'calm' : 'timed'}
      onChange={v => setCalm(v === 'calm')}
    />
  );

  return (
    <section className="agg" data-sky={city.sky} data-done={phase.kind === 'done' || undefined} aria-label="Tameng Jalan">
      {/* Hasil sudah memuat semua angkanya, jadi baris ini hilang di sana. */}
      {phase.kind !== 'done' && (
        <div className="agg-top">
          <div className="agg-hud">
            <span className="agg-spares" role="img" aria-label={`Sisa ${trip.spares} tameng cadangan`}>
              {Array.from({ length: SPARES }, (_, i) => <SpareIcon key={i} lost={i >= trip.spares} />)}
            </span>
            <span className="agg-dots" role="img" aria-label={`Kasus ${Math.min(trip.passed + 1, CASES_PER_CITY)} dari ${CASES_PER_CITY}`}>
              {Array.from({ length: CASES_PER_CITY }, (_, i) => <i key={i} data-state={i < trip.passed ? 'done' : i === trip.passed ? 'now' : undefined} />)}
            </span>
            <span className="agg-score" aria-label={`Skor ${id(trip.score)}`}>{id(trip.score)}</span>
            <button type="button" className="agg-pause ag-press" aria-label="Jeda" disabled={phase.kind !== 'play'} onClick={() => pause('paused')}>
              <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M8 5.500v13M16 5.500v13" stroke="currentColor" strokeWidth="3.400" strokeLinecap="round" /></svg>
            </button>
          </div>

          <div className="agg-case" aria-live="polite">
            <p key={hazard && !waiting ? hazard.id : phase.kind}>
              {waiting || !hazard ? 'Bahaya apa yang datang?' : hazard.text}
            </p>
            {!calm && !waiting && <span ref={timeBar} className="agg-time" aria-hidden="true" />}
          </div>
        </div>
      )}

      <div ref={scene} className="agg-scene" aria-hidden="true">
        <span className="agg-orb" />
        {SPEEDS.map((_, i) => <div key={i} ref={el => { layers.current[i] = el; }} className={`agg-layer agg-layer--${i}`} />)}
        <div ref={hazardBox} className="agg-hazard" data-off={hit || undefined} hidden={waiting || !hazard}>
          {hazard && <img key={hazard.id} src={artSrc(hazard)} alt="" width={300} height={300} decoding="async" draggable={false} />}
        </div>
        <div className="agg-car" data-rolling={rolling || undefined} data-struck={struck || undefined}>
          <img src="/art/game/mobil-putih.webp" alt="" width={420} height={240} decoding="async" draggable={false} />
        </div>
        {hit && <img className="agg-guard" src="/art/game/tameng.webp" alt="" width={264} height={288} draggable={false} />}
        {hit && <span className="agg-plus">+{phase.gained}</span>}
      </div>

      {answering ? (
        <div className="agg-panel agg-shields" data-count={city.shields.length} role="group" aria-label="Pilih bagian polis">
          {city.shields.map(s => (
            <button
              key={s} type="button" className="ag-press" disabled={phase.kind !== 'play'}
              data-mark={marks?.right === s ? 'right' : marks?.wrong === s ? 'wrong' : undefined}
              onClick={() => resolve(s)}
            >
              <ShieldIcon id={s} />
              <b>{SHIELDS[s].name}</b>
              <small>{SHIELDS[s].hint}</small>
            </button>
          ))}
        </div>
      ) : (
        <Panel key={phase.kind}>
          {phase.kind === 'intro' && (
            <>
              <h2>Pilih tameng sebelum bahaya sampai</h2>
              <p>Mobil klien punya All Risk dan semua perluasan. Pilih bagian polis yang menjamin kejadiannya.</p>
              {pace}
              <div className="agg-actions">
                <AgButton onClick={() => play(true)}>Mulai dari {CITIES[0].name}</AgButton>
              </div>
            </>
          )}
          {phase.kind === 'resume' && (
            <>
              <h2>Lanjut di {city.name}</h2>
              <p>Skor {id(trip.score)}, sisa {trip.spares} tameng cadangan.</p>
              {pace}
              <div className="agg-actions">
                <AgButton onClick={() => play(true)}>Lanjut jalan</AgButton>
                <AgButton variant="quiet" onClick={restart}>Mulai dari {CITIES[0].name}</AgButton>
              </div>
            </>
          )}
          {phase.kind === 'paused' && (
            <>
              <h2>Dijeda</h2>
              <p>Perjalanan ini tersimpan di HP Anda.</p>
              {pace}
              <div className="agg-actions">
                <AgButton onClick={() => play(false)}>Lanjut jalan</AgButton>
                <AgButton variant="quiet" onClick={restart}>Mulai dari {CITIES[0].name}</AgButton>
              </div>
            </>
          )}
          {phase.kind === 'news' && news && (
            <>
              <h2>{news.title}</h2>
              {news.body && <p>{news.body}</p>}
              <div className="agg-actions">
                <AgButton onClick={onOpenNews}>Buka</AgButton>
                <AgButton variant="quiet" onClick={() => { onDismissNews(); play(false); }}>Lanjut main dulu</AgButton>
              </div>
            </>
          )}
          {phase.kind === 'why' && (
            <>
              <h2>{phase.late ? 'Tamengnya terlambat' : 'Belum tepat'}</h2>
              <Verdict shield={phase.hazard.answer}>{SHIELDS[phase.hazard.answer].name}{phase.hazard.answer === 'dasar' ? ' (All Risk)' : ''}</Verdict>
              <p>{phase.hazard.why}</p>
              <div className="agg-actions">
                <AgButton onClick={goOn}>{trip.spares > 0 ? 'Lanjut jalan' : 'Lihat hasil'}</AgButton>
              </div>
            </>
          )}
          {phase.kind === 'city' && (
            <>
              <h2>Berikutnya {city.name}</h2>
              {newShields(trip.city).length === 0 && <p>Tamengnya sama, bahayanya datang lebih cepat.</p>}
              {newShields(trip.city).map(s => (
                <React.Fragment key={s}>
                  <Verdict shield={s}>Tameng baru: {SHIELDS[s].name}</Verdict>
                  <p>{SHIELDS[s].intro}</p>
                </React.Fragment>
              ))}
              <div className="agg-actions">
                <AgButton onClick={() => play(true)}>Jalan ke {city.name}</AgButton>
              </div>
            </>
          )}
          {phase.kind === 'done' && (
            <>
              <h2>{phase.arrived ? `Sampai di ${city.name}` : `Perjalanan berhenti di ${city.name}`}</h2>
              <dl className="agg-tally">
                <div><dt>Skor</dt><dd>{id(trip.score)}</dd></div>
                <div><dt>Tepat</dt><dd>{trip.right}/{trip.total}</dd></div>
                <div><dt>Terbaik</dt><dd>{id(Math.max(best, trip.score))}</dd></div>
              </dl>
              {lessons(trip).length > 0 && (
                <>
                  <h3>Yang perlu diingat</h3>
                  <ul className="agg-lessons">
                    {lessons(trip).map(c => (
                      <li key={c.id}><b>{c.text}: {SHIELDS[c.answer].name.toLowerCase()}</b>{c.why}</li>
                    ))}
                  </ul>
                </>
              )}
              <p className="agg-source">Acuannya PSAKBI, sama dengan tabel jaminan Pathy. Keputusan klaim tetap di perusahaan asuransi.</p>
              <div className="agg-actions">
                <AgButton onClick={restart}>Main lagi</AgButton>
                <AgButton variant="quiet" onClick={onExit}>Pilih game lain</AgButton>
              </div>
            </>
          )}
        </Panel>
      )}
    </section>
  );
};

const Verdict: React.FC<{ shield: ShieldId; children: React.ReactNode }> = ({ shield, children }) => (
  <p className="agg-verdict"><ShieldIcon id={shield} size={30} /><span>{children}</span></p>
);

/** Isi panel bawah di luar menjawab. Fokus pindah ke panel supaya pembaca layar ikut. */
const Panel: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { box.current?.focus({ preventScroll: true }); }, []);
  return <div ref={box} tabIndex={-1} className="agg-panel agg-note">{children}</div>;
};

export default TamengJalan;
