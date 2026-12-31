import { linkGameOf } from './game/link';

/**
 * Alamat layar Apps Mitra (v2.30.2).
 *
 * Apps Mitra dilayani dari satu shell (`/agapps` → agent.html), dan alur login
 * di App.tsx membandingkan alamat itu persis. Supaya setiap layar tetap punya
 * alamat sendiri (DESIGN_SYSTEM §15) tanpa mengubah rute hosting dan login,
 * layar ditulis di bagian hash: `/agapps#klien`, `/agapps#komisi`, dst.
 * Beranda tidak memakai hash.
 *
 * Hash milik Supabase (`#access_token=…`, `#type=recovery`) dan hash lain yang
 * tidak dikenal tidak pernah dibaca sebagai layar dan tidak pernah ditimpa.
 */

export const AGENT_SCREEN_SLUGS: Record<string, string> = {
  home: '',
  policy: 'polis',
  quotes: 'buat-penawaran',
  quick: 'hitung-cepat',
  commission: 'komisi',
  profile: 'profil',
  clients: 'klien',
  claims: 'klaim',
  renewals: 'perpanjangan',
  network: 'jaringan',
  leaderboard: 'peringkat',
  endorsements: 'endorsemen',
  wallet: 'tarik-dana',
  game: 'game',
  'game-catur': 'game-catur',
  'game-kuis': 'game-kuis',
  'game-beda': 'game-beda',
  'game-kata': 'game-kata',
  'game-tumpuk': 'game-tumpuk',
  'game-tegel': 'game-tegel',
  'game-ular': 'game-ular',
  'game-congklak': 'game-congklak',
};

const SCREEN_BY_SLUG: Record<string, string> = {
  ...Object.fromEntries(
    Object.entries(AGENT_SCREEN_SLUGS)
      .filter(([, slug]) => slug !== '')
      .map(([screen, slug]) => [slug, screen]),
  ),
  // Tameng Jalan (v2.82.0) sudah diganti: alamat lamanya membuka daftar game.
  'game-tameng': 'game',
};

/** Hash yang bukan milik layar (token login, tautan pemulihan, dll.). */
export function isForeignHash(hash: string): boolean {
  const h = hash.replace(/^#/, '');
  return h !== '' && SCREEN_BY_SLUG[h.toLowerCase()] === undefined && linkGameOf(h) === null;
}

/**
 * Layar dari hash. `''` atau `'#'` berarti Beranda. Hash asing menghasilkan
 * `null` supaya pemanggil tidak berpindah layar karenanya.
 */
export function agentScreenFromHash(hash: string): string | null {
  const h = hash.replace(/^#/, '').toLowerCase();
  if (h === '') return 'home';
  // Giliran game dari rekan (`#main-…`): isinya dibaca game/link.ts.
  const turnOf = linkGameOf(h);
  if (turnOf) return `game-${turnOf}`;
  return SCREEN_BY_SLUG[h] ?? null;
}

/** Hash untuk sebuah layar, termasuk tanda `#`. Beranda: string kosong. */
export function agentHashForScreen(screen: string): string {
  const slug = AGENT_SCREEN_SLUGS[screen];
  return slug ? `#${slug}` : '';
}
