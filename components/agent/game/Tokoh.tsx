// Lawan komputer di Catur dan Congklak: tokoh kertas yang mukanya berubah
// mengikuti permainan. Kepalanya gambar (/art/game/tokoh-*.webp), mukanya SVG
// di atasnya supaya bisa berkedip, melirik, dan tertawa. Hanya hiasan: semua
// yang penting tetap ada di teks status.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import '../../../src/styles/agent-game-lawan.css';
import type { Level } from './link';

export type Who = 'kura' | 'kancil' | 'hantu';
export type Mood = 'tenang' | 'mikir' | 'bangga' | 'tertawa' | 'kaget' | 'sedih';
export const RIVALS: Record<Level, { who: Who; name: string; hint: string; hello: string }> = {
  santai: { who: 'kura', name: 'Kura-kura', hint: 'Santai', hello: 'Pelan-pelan saja, saya juga begitu.' },
  sedang: { who: 'kancil', name: 'Kancil', hint: 'Sedang', hello: 'Hati-hati, saya cerdik.' },
  serius: { who: 'hantu', name: 'Burung Hantu', hint: 'Serius', hello: 'Saya begadang mempelajari ini.' },
};

/** Letak muka tiap tokoh, dalam satuan gambar 172 x 172. */
const FACES: Record<Who, { eyes: readonly [number, number]; y: number; r: number; mouth: number; cheek: number }> = {
  kura: { eyes: [66, 100], y: 70, r: 9, mouth: 95, cheek: 27 },
  kancil: { eyes: [63, 103], y: 71, r: 9.5, mouth: 105, cheek: 30 },
  hantu: { eyes: [59.5, 106.5], y: 72, r: 12.5, mouth: 84, cheek: 0 },
};
const INK = '#23201C';

const Eye: React.FC<{ x: number; y: number; r: number; mood: Mood; left: boolean }> = ({ x, y, r, mood, left }) => {
  if (mood === 'tertawa') return <path className="agt__line" d={`M${x - r} ${y + 3}q${r} ${-r * 1.5} ${r * 2} 0`} />;
  if (mood === 'kaget') return <g><circle cx={x} cy={y} r={r * 1.45} fill="#FFFFFF" stroke={INK} strokeWidth="2.5" /><circle cx={x} cy={y} r={r * 0.5} fill={INK} /></g>;
  const lid = mood === 'bangga';
  return (
    <g>
      <g className="agt__gaze"><circle cx={x} cy={y} r={r} fill={INK} /><circle cx={x + r * 0.32} cy={y - r * 0.38} r={r * 0.34} fill="#FFFFFF" /></g>
      {lid && <path className="agt__lid" d={`M${x - r * 1.35} ${y - r * 1.3}h${r * 2.7}v${r * 1.15}h${-r * 2.7}Z`} />}
      {lid && <path className="agt__line" d={`M${x - r * 1.2} ${y - r * 0.15}h${r * 2.4}`} />}
      {mood === 'sedih' && <path className="agt__line" d={left ? `M${x - r} ${y - r * 1.15}L${x + r} ${y - r * 1.9}` : `M${x - r} ${y - r * 1.9}L${x + r} ${y - r * 1.15}`} />}
      {mood === 'mikir' && !left && <path className="agt__line" d={`M${x - r} ${y - r * 1.7}q${r} -5 ${r * 2} -1`} />}
    </g>
  );
};
const Mouth: React.FC<{ y: number; mood: Mood; beak: boolean }> = ({ y, mood, beak }) => {
  const x = 83;
  if (beak) {
    const open = mood === 'tertawa' ? 13 : mood === 'kaget' ? 8 : 0;
    return (
      <g>
        {open > 0 && <path className="agt__jaw" d={`M${x - 7} ${y + 6}h14l-7 ${open + 4}Z`} fill="#8A4B1C" />}
        <path d={`M${x - 10} ${y}q10 -7 20 0l-10 17Z`} fill="#F2C14E" stroke="#C98A1E" strokeWidth="2" strokeLinejoin="round" />
      </g>
    );
  }
  if (mood === 'tertawa') return <g className="agt__jaw"><path d={`M${x - 14} ${y - 5}h28q-1 21 -14 21t-14 -21Z`} fill="#7A2B22" /><path d={`M${x - 8} ${y + 11}q8 -8 16 0q-8 8 -16 0Z`} fill="#E58B8B" /></g>;
  if (mood === 'kaget') return <ellipse cx={x} cy={y + 3} rx="6" ry="8" fill="#7A2B22" />;
  const d = mood === 'sedih' ? `M${x - 9} ${y + 5}q9 -9 18 0` : mood === 'mikir' ? `M${x - 7} ${y + 2}l13 -3` : mood === 'bangga' ? `M${x - 10} ${y}q12 9 21 -3` : `M${x - 10} ${y - 1}q10 9 20 0`;
  return <path className="agt__line" d={d} />;
};

/** `gaze`: arah lirikan, -1 sampai 1. */
export const Tokoh: React.FC<{ who: Who; mood?: Mood; gaze?: readonly [number, number]; className?: string }> = React.memo(({ who, mood = 'tenang', gaze = [0, 0], className = '' }) => {
  const f = FACES[who];
  return (
    <span className={`agt ${className}`} data-who={who} data-mood={mood} style={{ ['--gx' as string]: gaze[0], ['--gy' as string]: gaze[1] }} aria-hidden="true">
      <span className="agt__body">
        <img src={`/art/game/tokoh-${who}.webp`} alt="" width={360} height={360} decoding="async" draggable={false} />
        <svg viewBox="0 0 172 172" focusable="false">
          {f.cheek > 0 && mood !== 'mikir' && [-1, 1].map(s => <circle key={s} cx={83 + s * f.cheek} cy={f.y + 17} r="7" fill="#E5786A" opacity="0.32" />)}
          <g className="agt__eyes">{f.eyes.map((x, i) => <Eye key={x} x={x} y={f.y} r={f.r} mood={mood} left={i === 0} />)}</g>
          <Mouth y={f.mouth} mood={mood} beak={who === 'hantu'} />
          {mood === 'sedih' && <path className="agt__tear" d={`M${f.eyes[1] + 4} ${f.y + f.r}q6 9 0 12q-6 -3 0 -12Z`} fill="#8CCBE0" />}
          {mood === 'tertawa' && f.eyes.map((x, i) => <circle key={x} className="agt__joy" cx={x + (i === 0 ? -15 : 15)} cy={f.y + 4} r="4" fill="#8CCBE0" />)}
        </svg>
      </span>
      {mood === 'mikir' && <span className="agt__dots"><i /><i /><i /></span>}
    </span>
  );
});
Tokoh.displayName = 'Tokoh';

/** Huruf besar yang meloncat di atas papan pada saat-saat seru. */
export const Shout: React.FC<{ text: string }> = ({ text }) => (
  <span className="agt-shout" aria-hidden="true">
    {Array.from(text, (c, i) => <b key={i} data-space={c === ' ' || undefined} style={{ ['--i' as string]: i, ['--r' as string]: `${[-9, 6, -4, 8, -7, 5][i % 6]}deg` }}>{c}</b>)}
  </span>
);

interface Reply { mood: Mood; shout?: readonly string[]; says: readonly string[] }
/** Yang membuat lawan bereaksi, dan apa katanya. */
const REPLIES = {
  makan: { mood: 'bangga', says: ['Dapat satu.', 'Yang ini saya simpan dulu.', 'Satu lagi ikut saya.'] },
  'makan-besar': { mood: 'tertawa', shout: ['HA HA HA', 'HA HA', 'HE HE HE'], says: ['Lumayan, lumayan.', 'Terima kasih, Anda baik sekali.', 'Yang ini buat saya ya.', 'Sudah saya tunggu dari tadi.'] },
  'makan-menteri': { mood: 'tertawa', shout: ['HORE!', 'HA HA HA'], says: ['Menteri Anda ikut saya!', 'Wah, menterinya pindah kubu.'] },
  skak: { mood: 'bangga', shout: ['SKAK!'], says: ['Raja Anda harus pindah.', 'Hati-hati rajanya.', 'Ke mana Anda lari?'] },
  dimakan: { mood: 'kaget', says: ['Eh, jeli juga.', 'Aduh, satu hilang.'] },
  'dimakan-besar': { mood: 'kaget', shout: ['WADUH', 'LHO?', 'ADUH'], says: ['Saya tidak lihat itu.', 'Itu kesayangan saya.', 'Kok bisa?', 'Anda diam-diam jago.'] },
  'dimakan-menteri': { mood: 'sedih', shout: ['TIDAAAK'], says: ['Menteri saya!', 'Tolong kembalikan menteri saya.'] },
  diskak: { mood: 'kaget', shout: ['EH!'], says: ['Eh, sebentar.', 'Raja saya kaget.', 'Tenang, saya masih punya jalan.'] },
  untung: { mood: 'tertawa', shout: ['HA HA HA', 'PENUH!', 'HE HE'], says: ['Lumbung saya makin gemuk.', 'Panen besar hari ini.', 'Lubang Anda saya borong.'] },
  lagi: { mood: 'bangga', says: ['Saya jalan lagi ya.', 'Masih giliran saya.'] },
  rugi: { mood: 'kaget', shout: ['WADUH', 'LHO?'], says: ['Biji saya!', 'Semua diambil?', 'Tadi masih penuh lho.'] },
  menang: { mood: 'tertawa', shout: ['HA HA HA'], says: ['Kali ini saya. Main lagi?', 'Seru! Sekali lagi?'] },
  kalah: { mood: 'sedih', says: ['Anda hebat. Saya belajar lagi dulu.', 'Saya menyerah. Anda menang.'] },
  remis: { mood: 'tenang', says: ['Sama kuat.', 'Seri. Kita imbang.'] },
  ulang: { mood: 'bangga', says: ['Boleh, diulang saja.', 'Saya pura-pura tidak lihat.'] },
  bocoran: { mood: 'bangga', says: ['Wah, dapat bocoran.', 'Siapa yang membisiki?'] },
  mepet: { mood: 'bangga', says: ['Tik tok, tik tok.', 'Waktunya tinggal sedikit.'] },
  habis: { mood: 'tertawa', shout: ['HE HE HE'], says: ['Kelamaan mikir, saya jalankan satu ya.'] },
  colek: { mood: 'tertawa', shout: ['HI HI HI', 'GELI!'], says: ['Geli!', 'Jangan dicolek.', 'Hihi, fokus ke papan.', 'Saya sedang serius ini.'] },
} as const satisfies Record<string, Reply>;
export type Cue = keyof typeof REPLIES;

export interface Rival { mood: Mood | null; line: string; shout: { text: string; key: number } | null; react: (cue: Cue) => void; say: (line: string) => void; hush: () => void }
/** Menyimpan reaksi terakhir, lalu kembali tenang sendiri. */
export function useRival(): Rival {
  const [state, setState] = useState<{ mood: Mood | null; line: string; shout: { text: string; key: number } | null }>({ mood: null, line: '', shout: null });
  const timer = useRef(0);
  const last = useRef('');
  const hush = useCallback(() => { window.clearTimeout(timer.current); setState({ mood: null, line: '', shout: null }); }, []);
  const show = useCallback((mood: Mood | null, line: string, shout: string | null, ms: number) => {
    window.clearTimeout(timer.current);
    setState(s => ({ mood, line, shout: shout ? { text: shout, key: (s.shout?.key ?? 0) + 1 } : null }));
    timer.current = window.setTimeout(() => setState(s => ({ ...s, mood: null, line: '', shout: null })), ms);
  }, []);
  const react = useCallback((cue: Cue) => {
    const r: Reply = REPLIES[cue];
    // Tidak mengulang kalimat yang baru saja diucapkan.
    const fresh = r.says.filter(s => s !== last.current);
    const line = fresh[Math.floor(Math.random() * fresh.length)] ?? r.says[0];
    last.current = line;
    show(r.mood, line, r.shout ? r.shout[Math.floor(Math.random() * r.shout.length)] : null, 3400);
  }, [show]);
  const say = useCallback((line: string) => show(null, line, null, 3800), [show]);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  return { ...state, react, say, hush };
}
