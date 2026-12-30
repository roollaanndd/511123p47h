// insurerOrderQueue.ts — sumber order dan templat catatan keputusan di Portal
// Asuransi (v2.43.0). Saringan, urutan dan lama menunggu ada di services/berkas.ts
// sejak v2.87.0. Murni (tanpa React) supaya bisa dites.
//
// Permintaan tambahan punya jenis (foto tambahan, foto ulang, dokumen, catatan
// lain) dan sudut foto. Daftar jenis dan sudutnya milik server
// (_shared/orderRevision.ts); di sini hanya kata-kata untuk layarnya, dipakai
// berkas Portal Asuransi dan halaman tautan review.

import {
  REQUEST_KIND_LABEL, REQUEST_PHOTO_SLOTS, slotLabel,
  type InsurerRequest, type InsurerRequestKind, type OrderRevision, type RevisionTrigger,
} from '../supabase/functions/_shared/orderRevision';

export function orderSourceOf(o: { agent_code?: string | null; order_source?: 'MITRA' | 'LANGSUNG' | null }): 'MITRA' | 'LANGSUNG' {
  return o.order_source === 'MITRA' || (o.agent_code ?? '').trim() ? 'MITRA' : 'LANGSUNG';
}

/** Yang dikirim layar; waktunya diisi server. */
export type InsurerRequestInput = Pick<InsurerRequest, 'kind' | 'slots'>;

export const REQUEST_KINDS = Object.keys(REQUEST_KIND_LABEL) as InsurerRequestKind[];

/** "Minta foto ulang" menjadi "Foto ulang", karena kata mintanya sudah ada di judul panel. */
export function requestKindName(kind: InsurerRequestKind): string {
  const nama = REQUEST_KIND_LABEL[kind].replace(/^Minta\s+/i, '');
  return nama.charAt(0).toUpperCase() + nama.slice(1);
}

/** Hanya permintaan foto yang membawa sudut foto. */
export const isPhotoRequest = (kind: InsurerRequestKind): boolean => kind === 'EXTRA_PHOTO' || kind === 'RETAKE_PHOTO';

/** Bentuk yang dikirim ke server: sudutnya urut seperti di layar, dan kosong bila bukan permintaan foto. */
export function buildInsurerRequest(kind: InsurerRequestKind, slots: string[]): InsurerRequestInput {
  return { kind, slots: isPhotoRequest(kind) ? REQUEST_PHOTO_SLOTS.map((s) => s.slot).filter((s) => slots.includes(s)) : [] };
}

/** "Foto ulang: Depan, Nomor rangka", atau "Dokumen" bila tanpa sudut. */
export function describeRequest(r: InsurerRequestInput): string {
  return [requestKindName(r.kind), r.slots.map(slotLabel).join(', ')].filter(Boolean).join(': ');
}

/** Templat permintaan per jenis, supaya kalimatnya cocok dengan yang diminta. */
export const REQUEST_TEMPLATES: Record<InsurerRequestKind, string[]> = {
  EXTRA_PHOTO: [
    'Mohon kirim foto nomor rangka dan nomor mesin.',
    'Mohon tambah foto dari dekat di bagian yang lecet atau penyok.',
    'Mohon kirim foto aksesori tambahan yang ikut ditanggung.',
  ],
  RETAKE_PHOTO: [
    'Foto kendaraan kurang jelas, mohon kirim ulang dengan pencahayaan cukup.',
    'Nomor pelat belum terbaca, mohon foto ulang dari jarak lebih dekat.',
    'Foto belum menampilkan seluruh sisi kendaraan, mohon foto ulang.',
  ],
  DOCUMENT: [
    'Mohon lengkapi foto STNK yang masih berlaku.',
    'Mohon kirim foto KTP pemegang polis yang terbaca jelas.',
    'Mohon kirim salinan polis sebelumnya.',
  ],
  NOTE: [
    'Mohon konfirmasi penggunaan kendaraan (pribadi atau usaha).',
    'Mohon jelaskan riwayat kerusakan atau klaim kendaraan ini.',
  ],
};

/** Contoh isian catatan per jenis permintaan. */
export const REQUEST_EXAMPLE: Record<InsurerRequestKind, string> = {
  EXTRA_PHOTO: 'Contoh: foto dari dekat di pintu kanan yang lecet',
  RETAKE_PHOTO: 'Contoh: foto depan buram, pelatnya belum terbaca',
  DOCUMENT: 'Contoh: foto STNK kurang jelas, mohon kirim ulang',
  NOTE: 'Contoh: mohon jelaskan mengapa warna di STNK berbeda dengan foto',
};

/** Templat catatan keputusan. Asuransi tetap bisa mengubah teksnya. */
export const ORDER_DECISION_TEMPLATES: Record<'REQUEST_INFO' | 'DECLINED', string[]> = {
  REQUEST_INFO: REQUEST_KINDS.flatMap((k) => REQUEST_TEMPLATES[k]),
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

/** Buang kalimat siap pakai dari catatan, mis. saat jenis permintaannya diganti. Tulisan sendiri tetap ada. */
export function removeTemplates(notes: string, tpls: string[]): string {
  return tpls.reduce((n, t) => n.split(t).join(' '), notes).replace(/ {2,}/g, ' ').trim();
}

// ── Order yang sudah diperbaiki ──────────────────────────────────────────

/** Siapa yang memutuskan sebelum order diperbaiki, dilihat dari asuransi. */
export const REVISION_CAUSE: Record<RevisionTrigger, { oleh: 'Anda' | 'SurePath'; judul: string; kejadian: string }> = {
  DECLINED: { oleh: 'Anda', judul: 'Alasan Anda menolak', kejadian: 'Menolak order.' },
  REQUEST_INFO: { oleh: 'Anda', judul: 'Permintaan Anda', kejadian: 'Meminta tambahan.' },
  REJECTED_BY_SUREPATH: { oleh: 'SurePath', judul: 'Alasan SurePath menolak', kejadian: 'Menolak order.' },
};
export const revisionCause = (r: Pick<OrderRevision, 'after'>) => REVISION_CAUSE[r.after] ?? REVISION_CAUSE.DECLINED;

/** Isi perbaikan dalam kata-kata: data yang diubah (labelnya saja) dan jumlah kiriman baru. */
export function describeRevision(r: Pick<OrderRevision, 'changed' | 'documents'>): { data: string; dokumen: string } {
  return {
    data: r.changed?.length ? r.changed.join(', ') : 'Tidak ada yang diubah',
    dokumen: r.documents > 0 ? `${r.documents} foto atau dokumen` : 'Tidak ada',
  };
}
