// agentFigures.ts — satu aturan hitung untuk angka mitra (v2.79.0).
//
// Dipakai Agent App, dashboard admin, dan server, supaya angka yang sama
// selalu punya arti yang sama:
//   - "Bulan ini" = bulan kalender di Jakarta (WIB), bukan UTC atau jam HP.
//   - Komisi cair dihitung pada bulan CAIRnya. Barisnya dibuat saat polis
//     terbit dan baru cair kemudian, jadi tanggal buat bisa bulan sebelumnya.
//   - Order yang ditolak atau batal bukan penjualan.
//
// Papan peringkat (Roland, 25 Des 2026): nama dan pencapaian mitra lain
// disamarkan. Mitra hanya menerima posisi, dan angkanya sendiri.
//
// Modul murni: tanpa Deno dan DB, supaya bisa dites di vitest dan dipakai klien.

const WIB_MS = 7 * 3_600_000;

/** Awal bulan berjalan di Jakarta, sebagai waktu UTC. */
export function jakartaMonthStart(now: Date = new Date()): Date {
  const wib = new Date(now.getTime() + WIB_MS);
  return new Date(Date.UTC(wib.getUTCFullYear(), wib.getUTCMonth(), 1) - WIB_MS);
}

export interface CommissionLike {
  status?: string | null;
  commission_amount?: number | string | null;
  paid_at?: string | null;
  created_at?: string | null;
}

/** Kapan komisi ini cair. Baris lama tanpa paid_at memakai tanggal buatnya. */
export function paidMoment(row: CommissionLike): number | null {
  if (row.status !== 'PAID') return null;
  const t = Date.parse(row.paid_at ?? row.created_at ?? '');
  return Number.isFinite(t) ? t : null;
}

export function paidSince(row: CommissionLike, start: Date): boolean {
  const t = paidMoment(row);
  return t !== null && t >= start.getTime();
}

export const amountOf = (row: CommissionLike): number => Number(row.commission_amount) || 0;

export function sumPaidSince(rows: readonly CommissionLike[], start: Date): number {
  return rows.reduce((sum, row) => (paidSince(row, start) ? sum + amountOf(row) : sum), 0);
}

// ─── Papan peringkat ─────────────────────────────────────────────────────────

export const BOARD_SIZE = 10;

/** Jarak ke posisi di atas, sengaja kasar: angka mitra lain tidak bisa ditebak. */
export type Closeness = 'TIE' | 'NEAR' | 'HALF' | 'FAR';

export function closenessOf(mine: number, above: number): Closeness {
  if (mine >= above) return 'TIE';
  if (mine >= above * 0.9) return 'NEAR';
  if (mine >= above * 0.5) return 'HALF';
  return 'FAR';
}

export interface BoardUser { id: string; name?: string | null; agent_code?: string | null; tier?: string | null }

/** Bentuknya tetap seperti sebelumnya; milik mitra lain dikosongkan. */
export interface BoardRow {
  agent_id: string;
  agent_name: string;
  agent_code: string;
  tier: string | null;
  total_commission: number | null;
  closeness?: Closeness | null;
}

/**
 * Sepuluh besar dari komisi yang cair bulan ini. `seesAll` hanya untuk admin.
 * Mitra menerima baris lain tanpa id, nama, kode, tier, maupun nominal.
 */
export function buildBoard(
  totals: Readonly<Record<string, number>>,
  users: readonly BoardUser[],
  viewerIds: readonly string[],
  seesAll: boolean,
): BoardRow[] {
  const byId = new Map(users.map(u => [u.id, u]));
  const ranked = Object.entries(totals)
    .filter(([, total]) => total > 0)
    // Angka sama: urutan tetap menurut id, supaya posisi tidak berpindah sendiri.
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, BOARD_SIZE);
  return ranked.map(([id, total], i) => {
    const mine = viewerIds.includes(id);
    if (!mine && !seesAll) return { agent_id: '', agent_name: '', agent_code: '', tier: null, total_commission: null };
    const user = byId.get(id);
    return {
      agent_id: id,
      agent_name: user?.name ?? 'Agent',
      agent_code: user?.agent_code ?? '',
      tier: user?.tier ?? null,
      total_commission: total,
      ...(mine ? { closeness: i === 0 ? null : closenessOf(total, ranked[i - 1][1]) } : {}),
    };
  });
}

/** Yang boleh sampai ke layar mitra: jumlah posisi, dan baris miliknya. */
export interface PartnerBoard {
  size: number;
  mine: { place: number; amount: number; closeness: Closeness | null } | null;
}

/**
 * Membuang semua milik mitra lain begitu jawaban server diterima. Server versi
 * lama masih mengirim nama dan nominalnya; di aplikasi datanya berhenti di sini.
 */
export function maskBoard(rows: readonly BoardRow[] | null | undefined, agentId: string): PartnerBoard {
  const list = (rows ?? []).slice(0, BOARD_SIZE);
  const at = agentId ? list.findIndex(r => r.agent_id === agentId) : -1;
  if (at < 0) return { size: list.length, mine: null };
  const amount = Number(list[at].total_commission) || 0;
  const above = at > 0 ? list[at - 1].total_commission : null;
  return {
    size: list.length,
    mine: {
      place: at + 1,
      amount,
      closeness: at === 0 ? null : list[at].closeness ?? (above === null || above === undefined ? null : closenessOf(amount, Number(above) || 0)),
    },
  };
}
