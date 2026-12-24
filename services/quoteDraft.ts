// Draf penawaran mitra (v2.80.0): disimpan di HP ini, per akun, 7 hari.
//
// Isinya hanya pilihan kalkulator (produk, kendaraan, jaminan) dan id klien.
// Nama dan nomor nasabah tidak pernah ditulis ke penyimpanan HP: keduanya
// diambil lagi dari daftar klien setelah mitra masuk. Keluar akun menghapusnya.

const PREFIX = 'surepath:agent-quote-draft:';
export const QUOTE_DRAFT_DAYS = 7;
const MAX_AGE_MS = QUOTE_DRAFT_DAYS * 24 * 60 * 60 * 1000;

export interface QuoteDraft {
  version: 1;
  agentId: string;
  updatedAt: string;
  step?: string;
  product?: string | null;
  quoteMode?: string;
  selectedClientId?: string;
  selectedInsurerId?: string;
  carInputs?: unknown;
  addons?: unknown;
  travelInputs?: unknown;
  paInputs?: unknown;
  mparInputs?: unknown;
}

/** Hanya kolom ini yang boleh masuk ke penyimpanan HP. */
const FIELDS = ['step', 'product', 'quoteMode', 'selectedClientId', 'selectedInsurerId', 'carInputs', 'addons', 'travelInputs', 'paInputs', 'mparInputs'] as const;

export function loadQuoteDraft(agentId: string | undefined, now = Date.now()): QuoteDraft | null {
  if (!agentId) return null;
  try {
    const raw = localStorage.getItem(PREFIX + agentId);
    if (!raw) return null;
    const draft = JSON.parse(raw) as QuoteDraft;
    const age = now - Date.parse(draft?.updatedAt ?? '');
    if (draft?.version !== 1 || draft.agentId !== agentId || !(age < MAX_AGE_MS)) {
      localStorage.removeItem(PREFIX + agentId);
      return null;
    }
    return draft;
  } catch {
    return null;
  }
}

/** Mengembalikan waktu simpan, atau null bila HP menolak menyimpan. */
export function saveQuoteDraft(agentId: string, values: Partial<QuoteDraft>, now = Date.now()): string | null {
  const updatedAt = new Date(now).toISOString();
  const draft: Record<string, unknown> = { version: 1, agentId, updatedAt };
  for (const key of FIELDS) if (values[key] !== undefined) draft[key] = values[key];
  try {
    localStorage.setItem(PREFIX + agentId, JSON.stringify(draft));
    return updatedAt;
  } catch {
    // Mode privat atau penyimpanan penuh tidak boleh menghalangi penawaran.
    return null;
  }
}

export function clearQuoteDraft(agentId: string): void {
  try { localStorage.removeItem(PREFIX + agentId); } catch { /* abaikan */ }
}

/** Dipakai saat keluar akun: semua draf di HP ini dihapus. */
export function clearAllQuoteDrafts(): void {
  try {
    const keys: string[] = [];
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      if (key?.startsWith(PREFIX)) keys.push(key);
    }
    keys.forEach(key => localStorage.removeItem(key));
  } catch { /* abaikan */ }
}
