// insurerOrderQueue.ts — sumber order dan templat catatan keputusan di Portal
// Asuransi (v2.43.0). Saringan, urutan dan lama menunggu ada di services/berkas.ts
// sejak v2.87.0. Murni (tanpa React) supaya bisa dites.

export function orderSourceOf(o: { agent_code?: string | null; order_source?: 'MITRA' | 'LANGSUNG' | null }): 'MITRA' | 'LANGSUNG' {
  return o.order_source === 'MITRA' || (o.agent_code ?? '').trim() ? 'MITRA' : 'LANGSUNG';
}

/** Templat catatan keputusan. Asuransi tetap bisa mengubah teksnya. */
export const ORDER_DECISION_TEMPLATES: Record<'REQUEST_INFO' | 'DECLINED', string[]> = {
  REQUEST_INFO: [
    'Foto kendaraan kurang jelas, mohon kirim ulang dengan pencahayaan cukup.',
    'Mohon lengkapi foto STNK yang masih berlaku.',
    'Mohon kirim foto nomor rangka dan nomor mesin.',
    'Mohon konfirmasi penggunaan kendaraan (pribadi atau usaha).',
  ],
  DECLINED: [
    'Kendaraan di luar ketentuan usia pertanggungan.',
    'Ditemukan kerusakan yang belum diperbaiki pada foto survei.',
    'Penggunaan kendaraan tidak sesuai produk yang diajukan.',
    'Nilai pertanggungan tidak sesuai harga pasar kendaraan.',
  ],
};

/** Tambahkan templat ke catatan tanpa menduplikasi kalimat yang sama. */
export function appendTemplate(notes: string, tpl: string): string {
  const cur = notes.trim();
  if (!cur) return tpl;
  if (cur.includes(tpl)) return cur;
  return `${cur} ${tpl}`;
}
