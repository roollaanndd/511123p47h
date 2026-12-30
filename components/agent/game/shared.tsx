// Bagian yang dipakai bersama oleh daftar game dan permainan papan: kepala
// bukit, kabar pekerjaan, pilihan, dan main bergantian lewat tautan.
import React, { useEffect, useState } from 'react';
import '../../../src/styles/agent-game.css';
import '../../../src/styles/agent-game-board.css';
import { AgBottomSheet, AgButton } from '../ui/kit';
import type { GameNews } from './AgentGame';
import { REACTIONS, type Match } from './link';

/* ── Ikon garis ─────────────────────────────────────────────────────────── */

const LINES = {
  bot: 'M7.5 8h9A3.5 3.5 0 0 1 20 11.5v4a3.5 3.5 0 0 1-3.5 3.5h-9A3.5 3.5 0 0 1 4 15.5v-4A3.5 3.5 0 0 1 7.5 8ZM12 8V4M9 13.5h.01M15 13.5h.01',
  two: 'M8 11.2a3.1 3.1 0 1 0 0-6.2 3.1 3.1 0 0 0 0 6.2ZM2.7 19c.4-3.3 2.5-4.9 5.3-4.9s4.9 1.6 5.3 4.9M16.6 11.6a2.5 2.5 0 1 0-.8-4.9M16 14.3c2.9-.3 4.9 1.2 5.3 4.2',
  send: 'M20.5 3.5 10 14M20.5 3.5l-6.7 17-3.8-6.5-6.5-3.8 17-6.7Z',
  undo: 'M8 5 3.7 9.3 8 13.6M4 9.3h10.2a5.8 5.8 0 0 1 0 11.6H11',
  flip: 'M4 12a8 8 0 0 1 13.9-5.4L20 9M20 4.3V9h-4.7M20 12a8 8 0 0 1-13.9 5.4L4 15M4 19.7V15h4.7',
  flag: 'M6 21V4.2M6 5c4-2.4 7 1.9 12 0v8.8c-5 1.9-8-2.4-12 0',
  smile: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM8.5 14.3c1.8 2.3 5.2 2.3 7 0M9 9.6h.01M15 9.6h.01',
  star: 'm12 3.6 2.6 5.3 5.8.8-4.2 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8L3.6 9.7l5.8-.8L12 3.6Z',
  hint: 'M9.5 18h5M10.5 21h3M12 3a6.2 6.2 0 0 0-3.7 11.2c.5.4.7.9.7 1.5V16h6v-.3c0-.6.2-1.1.7-1.5A6.2 6.2 0 0 0 12 3Z',
  heart: 'M12 20.2 4.7 12.9a4.6 4.6 0 0 1 6.5-6.5l.8.8.8-.8a4.6 4.6 0 0 1 6.5 6.5L12 20.2Z',
  half: 'M5 6.5h14M5 12h6M5 17.5h14M15 9.8l4.5 4.4M19.5 9.8 15 14.2',
  clock: 'M12 21a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17ZM12 8v4.7l3 1.8M9.5 2.5h5',
  erase: 'M9 5.5h9.5A2.5 2.5 0 0 1 21 8v8a2.5 2.5 0 0 1-2.5 2.5H9L3 12l6-6.5ZM11.5 9.5l5 5M16.5 9.5l-5 5',
  paste: 'M9 5H7.5A2.5 2.5 0 0 0 5 7.5v11A2.5 2.5 0 0 0 7.5 21h9a2.5 2.5 0 0 0 2.5-2.5v-11A2.5 2.5 0 0 0 16.5 5H15M9 6.5h6V3.8H9v2.7ZM9 12h6M9 16h4',
  close: 'M6 6l12 12M18 6 6 18',
  left: 'M14.5 5.5 8 12l6.5 6.5',
  right: 'M9.5 5.5 16 12l-6.5 6.5',
  up: 'M5.5 14.5 12 8l6.5 6.5',
  down: 'M5.5 9.5 12 16l6.5-6.5',
  drop: 'M12 3.5v11M7 10l5 5 5-5M5.5 20h13',
  spin: 'M19.5 12a7.5 7.5 0 1 1-2.6-5.7L19.5 8.700M19.5 4v4.700h-4.700',
  hammer: 'M13.5 10.500 6 18a1.900 1.900 0 0 0 2.700 2.700l7.500-7.500M10.500 7.500l4-4 6.500 6.500-4 4M12.500 5.500l6.500 6.500',
  play: 'M8 5.500v13l10.500-6.500L8 5.500Z',
} as const;
export type LineName = keyof typeof LINES;
export const Line: React.FC<{ name: LineName; size?: number }> = ({ name, size = 22 }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    <path d={LINES[name]} />
  </svg>
);

/** Gambar game: hiasan saja, artinya selalu ada di teks. */
export const Art: React.FC<{ name: string; width: number; height: number; className?: string; style?: React.CSSProperties }> = ({ name, ...rest }) => (
  <img src={`/art/game/${name}.webp`} alt="" decoding="async" draggable={false} {...rest} />
);

/* ── Kepala bukit ───────────────────────────────────────────────────────── */

/** Langit dan bukit di belakang bar atas. Tingginya memakai sisa layar, lalu isinya duduk di kakinya. */
export const GameHead: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="agm-head">
    <div className="agm-hills" aria-hidden="true"><span className="agm-orb" /><i /><i /><i /></div>
    {children}
  </div>
);

/* ── Kabar pekerjaan ────────────────────────────────────────────────────── */

/** Tidak ada waktu yang berjalan di papan, jadi kabarnya cukup tampil di atas dan tidak mengunci permainan. */
export const NewsBar: React.FC<{ news: GameNews | null; onOpen: () => void; onDismiss: () => void }> = ({ news, onOpen, onDismiss }) => {
  if (!news) return null;
  return (
    <div className="agm-news" role="alert">
      <span className="min-w-0 flex-1">
        <b>{news.title}</b>
        {news.body && <small>{news.body}</small>}
      </span>
      <AgButton size="sm" onClick={onOpen}>Buka</AgButton>
      <button type="button" className="agm-news__close ag-press" aria-label="Nanti saja" onClick={onDismiss}><Line name="close" size={18} /></button>
    </div>
  );
};

/** Pesan singkat di dalam layar game, hilang sendiri. */
export function useNote(): [React.ReactNode, (text: string) => void] {
  const [note, setNote] = useState<{ text: string; key: number } | null>(null);
  useEffect(() => {
    if (!note) return undefined;
    const timer = window.setTimeout(() => setNote(null), 4200);
    return () => window.clearTimeout(timer);
  }, [note]);
  return [
    <div key="note" className="agm-note" role="status">{note && <span key={note.key}>{note.text}</span>}</div>,
    React.useCallback((text: string) => setNote(n => ({ text, key: (n?.key ?? 0) + 1 })), []),
  ];
}

/* ── Pilihan ────────────────────────────────────────────────────────────── */

export interface Choice<T extends string> { id: T; title: string; hint?: string; icon?: LineName }
export function Choices<T extends string>({ items, onPick }: { items: ReadonlyArray<Choice<T>>; onPick: (id: T) => void }) {
  return (
    <div className="agm-choices">
      {items.map(c => (
        <button key={c.id} type="button" className="ag-press" onClick={() => onPick(c.id)}>
          {c.icon && <Line name={c.icon} size={25} />}
          <span><b>{c.title}</b>{c.hint && <small>{c.hint}</small>}</span>
        </button>
      ))}
    </div>
  );
}

/* ── Main lewat tautan ──────────────────────────────────────────────────── */

export const REFUSED: Record<'broken' | 'different' | 'finished', { title: string; body: string }> = {
  broken: { title: 'Tautannya tidak lengkap', body: 'Salin ulang seluruh tautan dari WhatsApp, atau minta rekan Anda mengirimnya lagi.' },
  different: { title: 'Tautannya tidak cocok', body: 'Riwayat langkahnya berbeda dari permainan di HP ini, jadi papan Anda tidak diubah.' },
  finished: { title: 'Permainannya sudah selesai', body: 'Rekan Anda menutup permainan ini. Anda bisa memulai yang baru.' },
};

/** Panel saat menunggu rekan: kirim dulu, lalu balasannya boleh kapan saja. */
export const SendPanel: React.FC<{ sent: boolean; what: string; onSend: () => void; onQuiet: () => void }> = ({ sent, what, onSend, onQuiet }) => (
  <div className="agm-send">
    <p><b>{sent ? 'Menunggu balasan rekan' : `Kirim ${what} ini ke rekan`}</b><small>{sent ? 'Buka tautan balasannya dari WhatsApp.' : 'Anda yang memilih penerima dan menekan kirim.'}</small></p>
    <div>
      {sent ? <AgButton variant="spark" onClick={onQuiet}>Belum dibalas?</AgButton> : <AgButton onClick={onSend}>Kirim lewat WhatsApp</AgButton>}
      {sent && <AgButton variant="spark" onClick={onSend}>Kirim ulang</AgButton>}
    </div>
  </div>
);

export const ReactionSheet: React.FC<{ open: boolean; onClose: () => void; onPick: (index: number) => void }> = ({ open, onClose, onPick }) => (
  <AgBottomSheet open={open} onClose={onClose} title="Titip reaksi">
    <p className="agm-sheet__text">Ikut terkirim bersama giliran Anda berikutnya.</p>
    <Choices items={REACTIONS.map((title, i) => ({ id: String(i), title }))} onPick={i => onPick(Number(i))} />
  </AgBottomSheet>
);

export type QuietChoice = 'remind' | 'bot' | 'close';
export const QuietSheet: React.FC<{ open: boolean; onClose: () => void; onPick: (choice: QuietChoice) => void }> = ({ open, onClose, onPick }) => (
  <AgBottomSheet open={open} onClose={onClose} title="Rekan belum membalas">
    <Choices<QuietChoice>
      items={[
        { id: 'remind', icon: 'send', title: 'Ingatkan dengan sopan', hint: 'Satu pesan WhatsApp, Anda yang mengirim' },
        { id: 'bot', icon: 'bot', title: 'Lanjut lawan komputer', hint: 'Posisinya tetap, komputer menggantikan rekan' },
        { id: 'close', icon: 'close', title: 'Tutup permainan', hint: 'Tidak ada yang menang atau kalah' },
      ]}
      onPick={onPick}
    />
  </AgBottomSheet>
);

/** Nama kursi di layar. Nama asli tidak pernah tampil dan tidak pernah dikirim. */
export function seatName(match: Pick<Match, 'mode' | 'me'> | null, seat: 0 | 1, colours: readonly [string, string]): string {
  if (!match) return seat === 0 ? 'Anda' : 'Lawan';
  if (match.mode === 'two') return colours[seat];
  if (seat === match.me) return 'Anda';
  return match.mode === 'bot' ? 'Komputer' : 'Rekan';
}
