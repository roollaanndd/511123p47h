// Direktori Mitra di Admin (v2.62.0, Fase 2 usulan admin dashboard).
//
// Daftar mitra dulu berupa kartu dengan enam tombol per kartu dan tanpa
// pencarian, jadi lambat dipakai begitu mitra mencapai ribuan. Sekarang
// tabel yang bisa dicari dan disaring, dengan panel detail untuk aksinya.
//
// Fungsi di sini murni (tanpa React, tanpa jaringan) supaya mudah diuji.

export type AgentStatusFilter = 'all' | 'pending' | 'active' | 'suspended';

export interface DirectoryAgent {
  id: string;
  name?: string | null;
  email?: string | null;
  phone?: string | null;
  agent_code?: string | null;
  ktp?: string | null;
  verified?: boolean | null;
  is_suspended?: boolean | null;
  tier?: string | null;
}

/** Status yang ditampilkan di tabel. Ditangguhkan menang atas aktif/menunggu. */
export function agentStatus(a: DirectoryAgent): Exclude<AgentStatusFilter, 'all'> {
  if (a.is_suspended === true) return 'suspended';
  return a.verified === true ? 'active' : 'pending';
}

export const AGENT_STATUS_LABEL: Record<Exclude<AgentStatusFilter, 'all'>, string> = {
  pending: 'Menunggu persetujuan',
  active: 'Aktif',
  suspended: 'Dinonaktifkan',
};

const norm = (v: unknown) => String(v ?? '').toLowerCase().trim();
const digits = (v: unknown) => String(v ?? '').replace(/\D/g, '');

/**
 * Cocokkan nama, email, kode agen, nomor HP atau NIK. Nomor HP dicocokkan
 * tanpa tanda baca dan awalan 62/0, supaya "0812-3456" dan "+62812 3456"
 * menemukan mitra yang sama.
 */
export function matchesAgentQuery(a: DirectoryAgent, query: string): boolean {
  const q = norm(query);
  if (!q) return true;
  if ([a.name, a.email, a.agent_code].some(v => norm(v).includes(q))) return true;
  const qd = digits(q).replace(/^(62|0)/, '');
  if (qd.length >= 4) {
    const phone = digits(a.phone).replace(/^(62|0)/, '');
    if (phone.includes(qd)) return true;
    if (digits(a.ktp).includes(qd)) return true;
  }
  return false;
}

export function filterAgents<T extends DirectoryAgent>(
  agents: readonly T[],
  opts: { query?: string; status?: AgentStatusFilter; tier?: string | null } = {},
): T[] {
  const status = opts.status ?? 'all';
  return agents.filter(a =>
    (status === 'all' || agentStatus(a) === status)
    && (!opts.tier || a.tier === opts.tier)
    && matchesAgentQuery(a, opts.query ?? ''),
  );
}

/** Jumlah per status untuk chip saring. */
export function countAgentStatuses(agents: readonly DirectoryAgent[]): Record<AgentStatusFilter, number> {
  const out: Record<AgentStatusFilter, number> = { all: agents.length, pending: 0, active: 0, suspended: 0 };
  for (const a of agents) out[agentStatus(a)] += 1;
  return out;
}
