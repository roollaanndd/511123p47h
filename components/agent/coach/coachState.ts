// Panduan penunjuk untuk mitra yang baru pertama menjual (v2.106.0).
//
// Disimpan di HP per akun mitra: hanya daftar titik yang sudah dilewati dan
// apakah panduannya dilewati. Tidak ada data klien, order, atau isian.
// Bila nanti diingat per akun di server, kunci yang sama bisa dipindah ke sana.

export const COACH_KEY_PREFIX = 'SP_AGENT_COACH_V1:';

export interface CoachMemory {
  /** Akun ini pernah terlihat sebagai mitra baru di Beranda. */
  eligible: boolean;
  /** Titik yang sudah dilewati, per id titik. */
  done: string[];
  /** Mitra memilih "Lewati panduan". */
  skipped: boolean;
}

const EMPTY: CoachMemory = { eligible: false, done: [], skipped: false };

const keyFor = (accountId: string): string | null =>
  accountId && /^[A-Za-z0-9_-]{1,64}$/.test(accountId) ? `${COACH_KEY_PREFIX}${accountId}` : null;

export function readCoach(accountId: string): CoachMemory {
  const key = keyFor(accountId);
  if (!key) return { ...EMPTY };
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return { ...EMPTY };
    const v = JSON.parse(raw) as Partial<CoachMemory>;
    return {
      eligible: v.eligible === true,
      done: Array.isArray(v.done) ? v.done.filter((x): x is string => typeof x === 'string').slice(0, 20) : [],
      skipped: v.skipped === true,
    };
  } catch {
    return { ...EMPTY };
  }
}

function write(accountId: string, next: CoachMemory): void {
  const key = keyFor(accountId);
  if (!key) return;
  try { localStorage.setItem(key, JSON.stringify(next)); } catch { /* mode privat: panduan bisa muncul lagi */ }
  try { window.dispatchEvent(new CustomEvent('sp-coach-change', { detail: accountId })); } catch { /* lingkungan tanpa window */ }
}

/** Beranda melihat mitra baru (belum ada polis, komisi, saldo): panduan boleh tampil. */
export function markCoachEligible(accountId: string): void {
  const cur = readCoach(accountId);
  if (cur.eligible) return;
  write(accountId, { ...cur, eligible: true });
}

export function markCoachDone(accountId: string, stopId: string): void {
  const cur = readCoach(accountId);
  if (cur.done.includes(stopId)) return;
  write(accountId, { ...cur, done: [...cur.done, stopId] });
}

export function skipCoach(accountId: string): void {
  write(accountId, { ...readCoach(accountId), skipped: true });
}

/** "Lihat panduan": mulai lagi dari titik pertama, juga untuk mitra lama. */
export function restartCoach(accountId: string): void {
  write(accountId, { eligible: true, done: [], skipped: false });
}

export function coachActive(mem: CoachMemory): boolean {
  return mem.eligible && !mem.skipped;
}

/** Titik berikutnya: yang pertama belum dilewati dan penandanya ada di layar. */
export function nextStop<T extends { id: string }>(stops: T[], mem: CoachMemory, present: (stop: T) => boolean): T | null {
  if (!coachActive(mem)) return null;
  for (const s of stops) {
    if (mem.done.includes(s.id)) continue;
    if (present(s)) return s;
    // Titik yang belum ada di layar ini belum giliran; lanjut ke titik lain
    // yang ada (urutan layar beli bisa berbeda, misalnya mobil baru tanpa foto).
  }
  return null;
}
