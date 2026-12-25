// Foto verifikasi Mitra (v2.44.0): KTP, selfie dengan KTP, buku tabungan.
//
// Pendaftaran awal cukup data. Foto diminta setelah transaksi pertama dan
// wajib sebelum komisi pertama dicairkan. Lihat
// supabase/functions/data-gateway/actions/agentKyc.ts.
//
// Foto dikecilkan di perangkat (JPEG, sisi terpanjang 1600 px) sebelum dikirim,
// supaya unggahan dari kamera ponsel 8-12 MB tetap di bawah batas 3 MB dan
// cepat di jaringan seluler.

import { callGateway } from './db';
import { fileToBase64 } from './kyc';

export type AgentKycDocType = 'ktp' | 'selfie_ktp' | 'buku_tabungan';
export type AgentKycDocStatus = 'SUBMITTED' | 'APPROVED' | 'REJECTED';

export interface AgentKycDocView {
  type: AgentKycDocType;
  label: string;
  present: boolean;
  status: AgentKycDocStatus | null;
  uploaded_at: string | null;
  reject_reason: string | null;
}

export interface AgentKycStatus {
  docs: AgentKycDocView[];
  missing: AgentKycDocType[];
  complete: boolean;
  first_transaction_done: boolean;
  needed_now: boolean;
}

export interface StaffAgentKyc {
  docs: AgentKycDocView[];
  missing: AgentKycDocType[];
  complete: boolean;
  urls: Partial<Record<AgentKycDocType, string | null>>;
  legacy_ktp: boolean;
  can_review: boolean;
}

export const AGENT_KYC_GUIDE: Record<AgentKycDocType, { title: string; hint: string }> = {
  ktp: {
    title: 'Foto KTP',
    hint: 'Letakkan KTP di permukaan datar. Pastikan keempat sudut terlihat dan tulisan terbaca tanpa pantulan cahaya.',
  },
  selfie_ktp: {
    title: 'Selfie dengan KTP',
    hint: 'Pegang KTP di samping wajah. Wajah dan KTP harus terlihat jelas dalam satu foto.',
  },
  buku_tabungan: {
    title: 'Foto buku tabungan',
    hint: 'Halaman depan yang memuat nama dan nomor rekening. Nama harus sama dengan nama di KTP.',
  },
};

const MAX_EDGE = 1600;
const MAX_BYTES = 3 * 1024 * 1024;

export async function getAgentKycStatus(): Promise<AgentKycStatus | null> {
  const res = await callGateway('agent_kyc_status', {});
  if (res.error || !res.data) return null;
  return res.data as AgentKycStatus;
}

/** Kecilkan foto ke JPEG. Jika browser tidak bisa, kirim berkas aslinya. */
export async function compressPhoto(file: File): Promise<Blob> {
  if (typeof document === 'undefined' || typeof createImageBitmap !== 'function') return file;
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, MAX_EDGE / Math.max(bmp.width, bmp.height));
    const w = Math.max(1, Math.round(bmp.width * scale));
    const h = Math.max(1, Math.round(bmp.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const g = canvas.getContext('2d');
    if (!g) return file;
    g.drawImage(bmp, 0, 0, w, h);
    bmp.close?.();
    for (const q of [0.85, 0.75, 0.6]) {
      const blob = await new Promise<Blob | null>(r => canvas.toBlob(r, 'image/jpeg', q));
      if (blob && blob.size <= MAX_BYTES) return blob;
    }
    return file;
  } catch {
    return file;
  }
}

export async function uploadAgentKycPhoto(
  docType: AgentKycDocType,
  file: File,
): Promise<{ ok: true; state: Omit<AgentKycStatus, 'first_transaction_done' | 'needed_now'> } | { ok: false; error: string }> {
  if (!file.type.startsWith('image/')) return { ok: false, error: 'Pilih foto (JPG, PNG atau WebP).' };
  const blob = await compressPhoto(file);
  if (blob.size > MAX_BYTES) return { ok: false, error: 'Foto terlalu besar. Maksimum 3 MB.' };
  const mime = blob.type || file.type;
  const asFile = blob instanceof File ? blob : new File([blob], `${docType}.jpg`, { type: mime });
  const file_b64 = await fileToBase64(asFile);
  const res = await callGateway('agent_upload_kyc_file', {
    doc_type: docType,
    mime,
    size: blob.size,
    file_b64,
  });
  if (res.error || !res.data) return { ok: false, error: res.error ?? 'Foto gagal diunggah. Coba lagi.' };
  return { ok: true, state: res.data };
}

/**
 * Alamat tidak lagi ditanya saat mendaftar (v2.81.0); diminta bersama foto pada
 * pencairan pertama. `null` = tidak bisa dibaca, jadi jangan ditanya.
 */
export async function getMyAddress(): Promise<string | null> {
  const res = await callGateway('get_my_profile');
  if (res.error || !res.data) return null;
  return String((res.data as { address?: string | null }).address ?? '').trim();
}

export async function saveMyAddress(address: string): Promise<boolean> {
  const res = await callGateway('update_my_profile', { address: address.trim() });
  return !res.error;
}

export async function getStaffAgentKyc(agentId: string): Promise<StaffAgentKyc | null> {
  const res = await callGateway('staff_get_agent_kyc', { agent_id: agentId });
  if (res.error || !res.data) return null;
  return res.data as StaffAgentKyc;
}

export async function reviewAgentKycDoc(input: {
  agent_id: string;
  doc_type: AgentKycDocType;
  decision: 'APPROVED' | 'REJECTED';
  reason?: string;
}): Promise<{ ok: boolean; error?: string }> {
  const res = await callGateway('staff_review_agent_kyc', input);
  if (res.error) return { ok: false, error: res.error };
  return { ok: true };
}
