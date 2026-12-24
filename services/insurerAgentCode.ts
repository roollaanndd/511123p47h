// insurerAgentCode.ts — satu-satunya penanda pengaju yang boleh dilihat penanggung.
//
// Server (supabase/functions/_shared/insurerView.ts) hanya mengirim
// `agent_code` dan `order_source`. Modul ini mengubahnya jadi label pendek
// untuk chip dan ekspor. Tidak ada nama, kontak, atau ID agen di sini.

export interface AgentCodeFields {
  agent_code?: string | null;
  order_source?: 'MITRA' | 'LANGSUNG' | null;
}

export interface AgentCodeLabel {
  /** Teks chip: kode agen, "Mitra", atau "Langsung". */
  text: string;
  /** Penjelasan singkat untuk title / pembaca layar. */
  hint: string;
  kind: 'code' | 'mitra' | 'direct';
}

export function agentCodeLabel(o: AgentCodeFields): AgentCodeLabel {
  const code = (o.agent_code ?? '').trim();
  if (code) return { text: code, hint: `Diajukan Mitra dengan kode ${code}`, kind: 'code' };
  if (o.order_source === 'MITRA') return { text: 'Mitra', hint: 'Diajukan Mitra SurePath', kind: 'mitra' };
  return { text: 'Langsung', hint: 'Dibeli langsung oleh nasabah', kind: 'direct' };
}

/** Teks yang dipakai pencarian: kode agen (huruf kecil) atau label sumber. */
export function agentCodeSearchText(o: AgentCodeFields): string {
  return agentCodeLabel(o).text.toLowerCase();
}
