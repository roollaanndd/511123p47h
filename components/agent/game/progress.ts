// Kemajuan game di HP ini, per akun. Isinya hanya angka permainan: tidak ada
// nama, nomor, atau data klien. Bila HP menolak menyimpan (mode privat), game
// tetap bisa dimainkan, hanya tidak bisa dilanjutkan nanti.
import { readTrip, type Trip } from './tameng';

const PREFIX = 'surepath:agent-game:tameng:';

export interface TamengProgress {
  best: number;
  /** Main tanpa batas waktu. */
  calm: boolean;
  trip: Trip | null;
}

const EMPTY: TamengProgress = { best: 0, calm: false, trip: null };

export function loadTameng(agentId: string): TamengProgress {
  try {
    const raw = JSON.parse(localStorage.getItem(PREFIX + agentId) ?? 'null') as Record<string, unknown> | null;
    if (!raw || raw.version !== 1) return { ...EMPTY };
    const best = typeof raw.best === 'number' && Number.isFinite(raw.best) && raw.best > 0 ? Math.floor(raw.best) : 0;
    return { best, calm: raw.calm === true, trip: readTrip(raw.trip) };
  } catch {
    return { ...EMPTY };
  }
}

export function saveTameng(agentId: string, progress: TamengProgress): void {
  try {
    localStorage.setItem(PREFIX + agentId, JSON.stringify({ version: 1, ...progress }));
  } catch { /* mode privat atau penyimpanan penuh */ }
}
