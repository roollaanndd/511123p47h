// Main bergantian lewat tautan.
//
// Seluruh permainan ada di teks tautannya, setelah tanda `#`, jadi tidak pernah
// sampai ke server mana pun. Isinya hanya urutan langkah: tanpa nama, nomor,
// atau akun. HP penerima memutar ulang permainan itu dari awal dan menolak bila
// ada satu langkah saja yang tidak sah, atau bila riwayatnya berbeda dari
// permainan yang sudah ada di HP itu.
//
//   https://myinsurepath.com/agapps#main-c2-k3j9x2ab-1aBc…-7f
//                                        ││ └ nomor  └ langkah └ pemeriksa
//                                        │└ reaksi (1 sampai 5) atau r (menyerah)
//                                        └ c catur
import { replay as replayChess } from './caturAturan';

/** Game yang bisa dimainkan bergantian lewat tautan. */
export type LinkGameId = 'catur';
export type Seat = 0 | 1;
/** bot = lawan komputer, two = berdua di satu HP, link = bergantian lewat tautan. */
export type MatchMode = 'bot' | 'two' | 'link';
export type Level = 'santai' | 'sedang' | 'serius';

export interface Match {
  id: string;
  mode: MatchMode;
  level: Level;
  /** Kursi pemilik HP ini. 0 jalan lebih dulu. */
  me: Seat;
  text: string;
  /** Giliran terakhir sudah dikirim ke rekan. */
  sent?: boolean;
}

export interface TurnLink {
  game: LinkGameId;
  id: string;
  text: string;
  /** Nomor di REACTIONS, atau -1. */
  reaction: number;
  resigned: boolean;
}
export type IncomingLink = TurnLink | { game: LinkGameId; broken: true };

/** Hanya kalimat siap pakai: tidak ada teks bebas yang ikut di tautan. */
export const REACTIONS = ['Langkah bagus', 'Sebentar, ada klien', 'Ditunggu balasannya', 'Main lagi?', 'Terima kasih'] as const;

export const GAME_NAMES: Record<LinkGameId, string> = { catur: 'Catur' };
const CODES: Record<LinkGameId, string> = { catur: 'c' };
/** Alamat aplikasi mitra. Bila terbuka di browser lain, pesannya bisa ditempel di daftar game. */
const APP_URL = 'https://myinsurepath.com/agapps';
export const MATCH_ID = /^[a-z0-9]{8}$/;
export const MATCH_TEXT = /^[0-9A-Za-z]{0,1500}$/;
const LINK = /^main-(c)([1-5r]?)-([a-z0-9]{8})-([0-9A-Za-z]{1,1500})-([a-z0-9]{2})$/;

export function newMatchId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  return Array.from(bytes, b => (b % 36).toString(36)).join('');
}

/** Dua huruf pemeriksa: tautan yang terpotong atau salah salin langsung ketahuan. */
function checksum(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i += 1) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193) >>> 0;
  return (h % 1296).toString(36).padStart(2, '0');
}

export function turnHash(link: TurnLink): string {
  const extra = link.resigned ? 'r' : link.reaction >= 0 ? String(link.reaction + 1) : '';
  const head = `${CODES[link.game]}${extra}-${link.id}-${link.text}`;
  return `#main-${head}-${checksum(head)}`;
}
export const turnUrl = (link: TurnLink) => APP_URL + turnHash(link);

/** Game yang dituju sebuah hash giliran, walau isinya rusak. */
export function linkGameOf(hash: string): LinkGameId | null {
  return /^#?main-c/i.test(hash) ? 'catur' : null;
}

/** Membaca hash giliran. `null` = bukan tautan giliran. */
export function readTurnHash(hash: string): IncomingLink | null {
  const game = linkGameOf(hash);
  if (!game) return null;
  const m = LINK.exec(hash.replace(/^#/, ''));
  if (!m || checksum(`${m[1]}${m[2]}-${m[3]}-${m[4]}`) !== m[5]) return { game, broken: true };
  return { game, id: m[3], text: m[4], reaction: /[1-5]/.test(m[2]) ? Number(m[2]) - 1 : -1, resigned: m[2] === 'r' };
}

/** Tautan yang ditempel dari WhatsApp, boleh bersama isi pesannya. */
export function readPastedTurn(pasted: string): IncomingLink | null {
  const m = /#(main-[0-9A-Za-z-]+)/.exec(pasted.slice(0, 4000));
  return m ? readTurnHash(m[1]) : null;
}

export interface Reading {
  /** Tiap langkah atau giliran, untuk membandingkan dua riwayat. */
  steps: readonly string[];
  /** Kursi yang harus jalan. */
  turn: Seat;
  over: boolean;
}
/** Memutar ulang teks permainan; `null` bila tidak sah. */
export function readMatch(text: string): Reading | null {
  const g = replayChess(text);
  return g && { steps: g.moves.map(String), turn: g.position.turn ? 1 : 0, over: g.end !== null };
}

export type Arrival =
  /** Giliran baru dari rekan. `match` belum disimpan. */
  | { kind: 'turn'; match: Match; previous: string | null; reaction: number; resigned: boolean }
  /** Isinya sama dengan, atau lebih lama dari, yang ada di HP ini. */
  | { kind: 'known'; match: Match; older: boolean }
  | { kind: 'refused'; reason: 'broken' | 'different' | 'finished' };

/** Mencocokkan tautan dengan permainan di HP ini. Tidak menyimpan apa pun. */
export function receiveTurn(matches: readonly Match[], link: IncomingLink): Arrival {
  if ('broken' in link) return { kind: 'refused', reason: 'broken' };
  const incoming = readMatch(link.text);
  if (!incoming || incoming.steps.length === 0) return { kind: 'refused', reason: 'broken' };
  const mine = matches.find(m => m.id === link.id && m.mode === 'link');

  if (!mine) {
    if (link.resigned) return { kind: 'refused', reason: 'finished' };
    // Yang membuka tautan adalah pemain yang belum jalan. Bila permainannya
    // selesai di langkah itu, giliran sudah berpindah juga, jadi rumusnya sama.
    const match: Match = { id: link.id, mode: 'link', level: 'sedang', me: incoming.turn, text: link.text };
    return { kind: 'turn', match, previous: null, reaction: link.reaction, resigned: false };
  }

  const saved = readMatch(mine.text);
  const shared = Math.min(saved?.steps.length ?? 0, incoming.steps.length);
  if (saved && saved.steps.slice(0, shared).some((s, i) => s !== incoming.steps[i])) return { kind: 'refused', reason: 'different' };
  const ahead = incoming.steps.length - (saved?.steps.length ?? 0);
  if (link.resigned && ahead <= 0) return { kind: 'turn', match: mine, previous: mine.text, reaction: -1, resigned: true };
  if (ahead <= 0) return { kind: 'known', match: mine, older: ahead < 0 };
  // Hanya boleh bertambah satu, dan hanya saat memang giliran rekan.
  if (saved && (ahead > 1 || saved.turn === mine.me)) return { kind: 'refused', reason: 'different' };
  return { kind: 'turn', match: { ...mine, text: link.text, sent: false }, previous: mine.text, reaction: link.reaction, resigned: link.resigned };
}

export type TurnMessage = 'turn' | 'remind' | 'resign' | 'over';

export function turnMessage(link: TurnLink, count: number, kind: TurnMessage): string {
  const name = GAME_NAMES[link.game];
  const words = kind === 'resign' ? `Saya menyerah di permainan ${name} kita. Terima kasih sudah main.`
    : kind === 'over' ? `Permainan ${name} kita selesai. Hasilnya ada di sini.`
      : kind === 'remind' ? `Permainan ${name} kita masih menunggu giliran Anda. Tidak perlu buru-buru.`
        : count <= 1 ? `Main ${name} di Apps Mitra SurePath, yuk. Saya sudah jalan, sekarang giliran Anda. Kalau tautannya terbuka di luar aplikasi, salin pesan ini lalu tempel di menu Game.`
          : `Giliran Anda di ${name} SurePath, langkah ke-${count}. Balas kapan sempat.`;
  return `${words}\n${turnUrl(link)}`;
}

/** Membuka WhatsApp dengan pesannya. Penerimanya dipilih, dan tombol kirimnya ditekan, oleh mitra sendiri. */
export function openWhatsApp(text: string): void {
  const url = `https://wa.me/?text=${encodeURIComponent(text)}`;
  // Aplikasi native menyerahkan tautan luar lewat navigasi biasa.
  const native = (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.();
  if (native) window.location.href = url;
  else window.open(url, '_blank', 'noopener,noreferrer');
}
