// policyShare.ts — tautan khusus e-polis (v2.35.0).
//
// Agen membagikan e-polis yang sudah terbit ke nasabah lewat WhatsApp atau
// tautan salin. Tautan dibuat server (HMAC, 30 hari) dan hanya membuka satu
// e-polis di halaman publik /polis/:token.

import { callGateway, callPublicGateway } from './db';
import { safeWhatsAppUrl } from './agentSecurity';

export interface PolicyShareLink {
  url: string;
  expires_at: string;
}

export interface PublicPolicy {
  order_number: string;
  policy_number: string | null;
  product_name: string | null;
  insurer_name: string | null;
  insured_name: string;
  vehicle: { plate: string | null; make: string | null; model: string | null; year: string | null };
  start_date: string | null;
  end_date: string | null;
  issued_at: string | null;
  link_expires_at: string;
  document_url: string | null;
  document_url_expires_in: number | null;
}

export type PublicPolicyResult =
  | { ok: true; policy: PublicPolicy }
  | { ok: false; reason: 'EXPIRED' | 'INVALID' | 'RATE_LIMITED' | 'NETWORK'; message: string };

const INVALID_MSG = 'Tautan e-polis tidak valid atau sudah kedaluwarsa.';

export async function createPolicyShareLink(
  orderId: string,
): Promise<{ link: PolicyShareLink | null; error: string | null }> {
  const res = await callGateway('create_policy_share_link', { order_id: orderId });
  const data = res.data as PolicyShareLink | undefined;
  if (res.error || !data?.url) return { link: null, error: res.error ?? 'Tautan e-polis gagal dibuat.' };
  return { link: data, error: null };
}

/** Bentuk token yang mungkin sah; selain itu tidak perlu memanggil server. */
export function looksLikePolicyToken(token: string | null | undefined): boolean {
  return typeof token === 'string' && /^[A-Za-z0-9_-]{60,300}$/.test(token);
}

export async function getPublicPolicy(token: string): Promise<PublicPolicyResult> {
  if (!looksLikePolicyToken(token)) return { ok: false, reason: 'INVALID', message: INVALID_MSG };
  const res = (await callPublicGateway('get_public_policy', { token })) as {
    data?: PublicPolicy;
    error?: string;
    code?: string;
  };
  if (res?.data?.order_number) return { ok: true, policy: res.data };
  if (res?.code === 'EXPIRED') return { ok: false, reason: 'EXPIRED', message: INVALID_MSG };
  if (res?.code === 'INVALID') return { ok: false, reason: 'INVALID', message: INVALID_MSG };
  if (typeof res?.error === 'string' && /terlalu banyak|rate limit/i.test(res.error)) {
    return { ok: false, reason: 'RATE_LIMITED', message: 'Terlalu banyak permintaan. Coba lagi nanti.' };
  }
  return { ok: false, reason: 'NETWORK', message: 'E-polis belum bisa dimuat. Periksa koneksi lalu coba lagi.' };
}

/** Pesan WhatsApp agen ke nasabah. */
export function buildPolicyShareMessage(input: {
  clientName?: string | null;
  orderNumber: string;
  policyNumber?: string | null;
  url: string;
}): string {
  const name = String(input.clientName ?? '').trim() || 'Bapak/Ibu';
  const policy = input.policyNumber ? ` (No. Polis: ${input.policyNumber})` : '';
  return `Halo ${name}, polis Anda untuk order ${input.orderNumber}${policy} sudah terbit. ` +
    `Lihat dan unduh e-polis di tautan berikut (berlaku 30 hari): ${input.url}`;
}

/** wa.me ke nomor nasabah (dinormalisasi ke 62…); null bila nomor tidak sah. */
export function buildPolicyWhatsAppUrl(phone: string | null | undefined, message: string): string | null {
  return safeWhatsAppUrl(phone, message);
}
