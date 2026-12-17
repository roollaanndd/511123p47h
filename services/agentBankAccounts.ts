/**
 * Rekening pencairan Mitra (v2.51.0).
 *
 * Satu sumber untuk daftar rekening yang dipakai Dompet, Komisi dan Profil.
 * Sebelumnya Dompet menyimpan di 'SUREPATH_SAVED_BANKS' dan Profil di
 * 'SUREPATH_SAVED_BANK' dengan kode bank berbeda, keduanya hanya di
 * sessionStorage, sehingga rekening hilang setiap kali aplikasi ditutup.
 *
 * Sekarang daftar digabung dengan rekening yang pernah dipakai di riwayat
 * penarikan (data server), jadi rekening tetap terlihat di sesi berikutnya
 * tanpa tabel baru. Tidak ada logika uang di sini.
 */

export interface SavedBankAccount {
  bank_code: string;
  account_number: string;
  account_holder_name: string;
  label?: string;
  /** 'history' = diambil dari riwayat penarikan di server, bukan disimpan di HP. */
  source?: 'device' | 'history';
  last_used_at?: string;
}

/** Kode bank yang diterima server (data-gateway ALLOWED_BANKS). */
export const BANK_OPTIONS: ReadonlyArray<{ code: string; name: string }> = [
  { code: 'BCA',     name: 'BCA' },
  { code: 'MANDIRI', name: 'Mandiri' },
  { code: 'BNI',     name: 'BNI' },
  { code: 'BRI',     name: 'BRI' },
  { code: 'CIMB',    name: 'CIMB Niaga' },
  { code: 'PERMATA', name: 'Permata' },
  { code: 'DANAMON', name: 'Danamon' },
  { code: 'BSI',     name: 'BSI' },
];

export const bankName = (code: string): string =>
  BANK_OPTIONS.find(b => b.code === normalizeBankCode(code))?.name ?? code;

/** Ubah nama bank lama dari Profil ("Mandiri", "CIMB Niaga") ke kode server. */
export function normalizeBankCode(raw: string): string {
  const v = (raw ?? '').trim().toUpperCase().replace(/\s+/g, ' ');
  if (!v) return '';
  if (v.startsWith('CIMB')) return 'CIMB';
  const hit = BANK_OPTIONS.find(b => b.code === v || b.name.toUpperCase() === v);
  return hit ? hit.code : v;
}

export const SAVED_BANKS_KEY = 'SUREPATH_SAVED_BANKS';
/** Sekali pakai: layar lain (Komisi) bisa membuka Dompet langsung di tab Rekening. */
export const WALLET_TAB_HINT_KEY = 'SUREPATH_WALLET_TAB';
const LEGACY_PROFILE_KEY = 'SUREPATH_SAVED_BANK';

// v1.42.0: data rekening hanya di sessionStorage, bukan localStorage.
const store = (): Storage | null => (typeof sessionStorage !== 'undefined' ? sessionStorage : null);

const keyOf = (a: Pick<SavedBankAccount, 'bank_code' | 'account_number'>) =>
  `${normalizeBankCode(a.bank_code)}:${(a.account_number ?? '').replace(/\D/g, '')}`;

function clean(a: SavedBankAccount): SavedBankAccount | null {
  const bank_code = normalizeBankCode(a?.bank_code ?? '');
  const account_number = String(a?.account_number ?? '').replace(/\D/g, '');
  const account_holder_name = String(a?.account_holder_name ?? '').trim();
  if (!bank_code || account_number.length < 6) return null;
  return { ...a, bank_code, account_number, account_holder_name };
}

/** Rekening yang disimpan di HP, termasuk format lama dari Profil. */
export function loadDeviceAccounts(): SavedBankAccount[] {
  const s = store();
  if (!s) return [];
  const out: SavedBankAccount[] = [];
  try {
    const parsed = JSON.parse(s.getItem(SAVED_BANKS_KEY) ?? 'null');
    const list = Array.isArray(parsed) ? parsed : parsed?.bank_code ? [parsed] : [];
    for (const a of list) { const c = clean(a); if (c) out.push({ ...c, source: 'device' }); }
  } catch { /* abaikan data rusak */ }
  try {
    const legacy = JSON.parse(s.getItem(LEGACY_PROFILE_KEY) ?? 'null');
    const c = legacy ? clean(legacy) : null;
    if (c && !out.some(a => keyOf(a) === keyOf(c))) out.push({ ...c, source: 'device' });
  } catch { /* abaikan data rusak */ }
  return out;
}

export function saveDeviceAccounts(list: SavedBankAccount[]): void {
  const s = store();
  if (!s) return;
  const deviceOnly = list
    .filter(a => a.source !== 'history')
    .map(({ source: _s, last_used_at: _l, ...rest }) => rest);
  s.setItem(SAVED_BANKS_KEY, JSON.stringify(deviceOnly));
  // Profil lama membaca kunci ini; jaga agar tetap sama dengan rekening utama.
  if (deviceOnly[0]) s.setItem(LEGACY_PROFILE_KEY, JSON.stringify(deviceOnly[0]));
  else s.removeItem(LEGACY_PROFILE_KEY);
}

interface WithdrawalLike {
  bank_code?: string | null;
  account_number?: string | null;
  account_holder_name?: string | null;
  created_at?: string | null;
}

/**
 * Gabungkan rekening di HP dengan rekening dari riwayat penarikan.
 * Rekening yang paling baru dipakai ada di urutan pertama; rekening HP yang
 * belum pernah dipakai tetap ikut, di belakang.
 */
export function mergeAccounts(
  device: SavedBankAccount[],
  withdrawals: WithdrawalLike[],
  hidden: ReadonlySet<string> = new Set(),
): SavedBankAccount[] {
  const map = new Map<string, SavedBankAccount>();
  const sorted = [...withdrawals].sort(
    (a, b) => new Date(b.created_at ?? 0).getTime() - new Date(a.created_at ?? 0).getTime(),
  );
  for (const w of sorted) {
    const c = clean({
      bank_code: w.bank_code ?? '',
      account_number: w.account_number ?? '',
      account_holder_name: w.account_holder_name ?? '',
    });
    if (!c) continue;
    const k = keyOf(c);
    if (map.has(k) || hidden.has(k)) continue;
    map.set(k, { ...c, source: 'history', last_used_at: w.created_at ?? undefined });
  }
  for (const d of device) {
    const k = keyOf(d);
    const existing = map.get(k);
    if (existing) map.set(k, { ...existing, label: d.label ?? existing.label, source: 'device' });
    else map.set(k, { ...d, source: 'device' });
  }
  return [...map.values()];
}

export const accountKey = keyOf;

const HIDDEN_KEY = 'SUREPATH_HIDDEN_BANKS';
/** Rekening riwayat yang disembunyikan Mitra dari daftar (hanya di HP ini). */
export function loadHiddenAccountKeys(): Set<string> {
  try { return new Set(JSON.parse(store()?.getItem(HIDDEN_KEY) ?? '[]')); } catch { return new Set(); }
}
export function hideAccountKey(k: string): void {
  const s = store();
  if (!s) return;
  const set = loadHiddenAccountKeys();
  set.add(k);
  s.setItem(HIDDEN_KEY, JSON.stringify([...set]));
}

// ─── Kecocokan nama pemilik rekening ─────────────────────────────────────────

/** Gelar dan sapaan yang sering ada di nama rekening tapi tidak di nama akun. */
const HONORIFICS = new Set([
  'BAPAK', 'BPK', 'BP', 'IBU', 'IB', 'SDR', 'SDRI', 'TN', 'NY', 'NN', 'MR', 'MRS', 'MS',
  'H', 'HJ', 'HAJI', 'HAJJAH', 'DR', 'DRS', 'DRA', 'IR', 'PROF', 'DRG', 'DRH',
  'SH', 'SE', 'ST', 'SPD', 'SKOM', 'SSOS', 'SPSI', 'SKED', 'SAK', 'SS', 'SIP', 'SKM',
  'MM', 'MBA', 'MH', 'MSI', 'MKOM', 'MT', 'MPD', 'AMD', 'PHD',
]);

export function normalizePersonName(raw: string): string[] {
  return (raw ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    // Gelar berdot seperti "S.E." atau "S.Kom." jadi satu kata ("SE", "SKOM").
    .replace(/\b([A-Za-z]{1,3})\.(?=\s*[A-Za-z]{1,3}\.)/g, '$1')
    .toUpperCase()
    .replace(/[^A-Z\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .filter(tok => !HONORIFICS.has(tok));
}

export type NameMatch = 'match' | 'partial' | 'mismatch' | 'unknown';

const tokenFits = (short: string, long: string) =>
  short === long || (short.length === 1 && long.startsWith(short));

/**
 * Bandingkan nama pemilik rekening dengan nama akun Mitra.
 * - match: kata-katanya sama (urutan, huruf besar, tanda baca dan gelar diabaikan).
 * - partial: nama yang satu adalah bagian dari yang lain, misal "Budi Santoso"
 *   dan "Budi Santoso Wijaya", atau inisial "M. Rizki" untuk "Muhammad Rizki".
 * - mismatch: tidak ada kecocokan seperti di atas.
 * - unknown: salah satu nama kosong.
 * Ini hanya petunjuk di layar; keputusan tetap di operator.
 */
export function matchHolderName(holder: string, accountName: string): NameMatch {
  const a = normalizePersonName(holder);
  const b = normalizePersonName(accountName);
  if (a.length === 0 || b.length === 0) return 'unknown';
  const sa = [...a].sort().join(' ');
  const sb = [...b].sort().join(' ');
  if (sa === sb) return 'match';
  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  const pool = [...long];
  let fitted = 0;
  for (const tok of short) {
    const i = pool.findIndex(p => tokenFits(tok, p) || tokenFits(p, tok));
    if (i >= 0) { pool.splice(i, 1); fitted++; }
  }
  // Semua kata nama pendek harus ada, dan minimal satu kata penuh (bukan inisial).
  const hasFullWord = short.some(tok => tok.length > 1 && long.includes(tok));
  if (fitted === short.length && hasFullWord) return 'partial';
  return 'mismatch';
}
