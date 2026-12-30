// sppaConsent.ts — klien untuk persetujuan SPPA nasabah.
//
// Alur (lihat docs/SPPA.md):
//   1. Agen mengajukan order dari wizard (SPPA diisi atas nama nasabah).
//   2. Agen membagikan tautan /sppa/:token (createSppaLink) ke WhatsApp nasabah.
//   3. Nasabah membaca SPPA + Syarat & Ketentuan, mencentang persetujuan,
//      mengetik nama, lalu memilih "Saya setuju dan lanjut bayar"
//      (confirmPublicSppa). Server mencatat persetujuan lalu membuat invoice Xendit.
//   4. Cadangan: nasabah membayar di HP agen → agen mengisi atestasi
//      (recordAgentAttestation) sebelum invoice dibuat.

import { callGateway, callPublicGateway } from './db';
import { safeWhatsAppUrl } from './agentSecurity';
import {
  readConsentRecord,
  requiresSppaConsent,
  type AgentAttestationKey,
  type CustomerConsentKey,
  type SppaConsentMethod,
  type SppaConsentRecord,
} from '../supabase/functions/_shared/sppaConsent';
import { PURCHASE_TERMS_VERSION } from '../supabase/functions/_shared/purchaseTerms';
import type { SppaOrderInput } from './sppaPdf';

export { requiresSppaConsent, readConsentRecord };

export interface SppaLink {
  url: string;
  expires_at: string;
  consent_method?: SppaConsentMethod | null;
}

export interface PublicConsentSummary {
  method: SppaConsentMethod;
  consented_at: string;
  terms_version: string;
  matches_current: boolean;
}

export type SppaPaymentState = 'OPEN' | 'PAID' | 'WAITING_REVIEW' | 'CLOSED';

export interface PublicSppa {
  order: SppaOrderInput & {
    photo_assessment?: { status: string; score: number; threshold: number } | null;
  };
  content_hash: string;
  terms_version: string;
  consent: PublicConsentSummary | null;
  /** Data order diperbaiki setelah disetujui: nasabah perlu setuju lagi. */
  consent_needed?: boolean;
  payment_state: SppaPaymentState;
  agent_contact: { name: string | null; phone: string | null } | null;
  link_expires_at: string;
}

export type PublicSppaResult =
  | { ok: true; sppa: PublicSppa }
  | { ok: false; reason: 'EXPIRED' | 'INVALID' | 'RATE_LIMITED' | 'NETWORK'; message: string };

const INVALID_MSG = 'Tautan SPPA tidak valid atau sudah kedaluwarsa. Minta tautan baru ke agen Anda.';

/** Bentuk token yang mungkin sah (sama dengan tautan e-polis). */
export function looksLikeSppaToken(token: string | null | undefined): boolean {
  return typeof token === 'string' && /^[A-Za-z0-9_-]{60,300}$/.test(token);
}

export async function createSppaLink(orderId: string): Promise<{ link: SppaLink | null; error: string | null }> {
  const res = await callGateway('create_sppa_link', { order_id: orderId });
  const data = res.data as SppaLink | undefined;
  if (res.error || !data?.url) return { link: null, error: res.error ?? 'Tautan SPPA gagal dibuat.' };
  return { link: data, error: null };
}

export async function getPublicSppa(token: string): Promise<PublicSppaResult> {
  if (!looksLikeSppaToken(token)) return { ok: false, reason: 'INVALID', message: INVALID_MSG };
  const res = (await callPublicGateway('get_public_sppa', { token })) as {
    data?: PublicSppa;
    error?: string;
    code?: string;
  };
  if (res?.data?.content_hash) return { ok: true, sppa: res.data };
  if (res?.code === 'EXPIRED') return { ok: false, reason: 'EXPIRED', message: INVALID_MSG };
  if (res?.code === 'INVALID') return { ok: false, reason: 'INVALID', message: INVALID_MSG };
  if (typeof res?.error === 'string' && /terlalu banyak|rate limit/i.test(res.error)) {
    return { ok: false, reason: 'RATE_LIMITED', message: 'Terlalu banyak permintaan. Coba lagi nanti.' };
  }
  return { ok: false, reason: 'NETWORK', message: 'SPPA belum bisa dimuat. Periksa koneksi lalu coba lagi.' };
}

export interface ConfirmSppaResult {
  ok: boolean;
  invoiceUrl: string | null;
  paymentState: SppaPaymentState | null;
  consent: PublicConsentSummary | null;
  error: string | null;
  code: string | null;
}

/** Payload persetujuan: hanya kunci dikenal, nilai true. */
export function buildConsentPayload(checked: Partial<Record<CustomerConsentKey, boolean>>): Record<string, boolean> {
  return Object.fromEntries(Object.entries(checked).filter(([, v]) => v === true));
}

export async function confirmPublicSppa(input: {
  token: string;
  contentHash: string;
  typedName: string;
  consent: Partial<Record<CustomerConsentKey, boolean>>;
}): Promise<ConfirmSppaResult> {
  const res = (await callPublicGateway('confirm_public_sppa', {
    token: input.token,
    content_hash: input.contentHash,
    terms_version: PURCHASE_TERMS_VERSION,
    typed_name: input.typedName.trim(),
    consent: buildConsentPayload(input.consent),
  })) as { data?: { invoice_url?: string | null; payment_state?: SppaPaymentState; consent?: PublicConsentSummary }; error?: string; code?: string };
  const invoiceUrl = safeHttpsUrl(res?.data?.invoice_url);
  return {
    ok: !res?.error && Boolean(res?.data),
    invoiceUrl,
    paymentState: res?.data?.payment_state ?? null,
    consent: res?.data?.consent ?? null,
    error: res?.error ?? (res?.data ? null : 'Persetujuan belum terkirim. Periksa koneksi lalu coba lagi.'),
    code: res?.code ?? null,
  };
}

export async function recordAgentAttestation(input: {
  orderId: string;
  attestation: Partial<Record<AgentAttestationKey, boolean>>;
}): Promise<{ ok: boolean; error: string | null; code: string | null }> {
  const res = await callGateway('record_sppa_agent_attestation', {
    order_id: input.orderId,
    terms_version: PURCHASE_TERMS_VERSION,
    attestation: Object.fromEntries(Object.entries(input.attestation).filter(([, v]) => v === true)),
  });
  const code = (res as { code?: string }).code ?? null;
  if (res.error || !res.data) return { ok: false, error: res.error ?? 'Atestasi gagal disimpan.', code };
  return { ok: true, error: null, code: null };
}

/** Hanya URL https (invoice Xendit) yang boleh dibuka. */
export function safeHttpsUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  try {
    const u = new URL(raw);
    return u.protocol === 'https:' ? u.toString() : null;
  } catch {
    return null;
  }
}

/** Pesan WhatsApp agen ke nasabah berisi tautan SPPA. */
export function buildSppaShareMessage(input: {
  clientName?: string | null;
  orderNumber: string;
  vehicle?: string | null;
  url: string;
  /** Sudah lunas dan datanya diperbaiki: minta setuju ulang tanpa menyebut bayar. */
  paid?: boolean;
}): string {
  const name = String(input.clientName ?? '').trim() || 'Bapak/Ibu';
  const vehicle = input.vehicle ? ` untuk ${input.vehicle}` : '';
  if (input.paid) {
    return `Halo ${name}, data permintaan asuransi${vehicle} (order ${input.orderNumber}) sudah saya perbaiki.\n\n` +
      `Mohon buka tautan berikut, periksa SPPA (Surat Permintaan Penutupan Asuransi) yang baru, lalu setujui sekali lagi. ` +
      `Premi Anda sudah lunas, jadi tidak ada pembayaran baru. Bila ada yang salah, kabari saya dulu.\n\n` +
      `${input.url}\n\nTautan berlaku 7 hari.`;
  }
  return `Halo ${name}, permintaan asuransi${vehicle} (order ${input.orderNumber}) sudah saya siapkan di SurePath.\n\n` +
    `Mohon buka tautan berikut, baca SPPA (Surat Permintaan Penutupan Asuransi) dan Syarat & Ketentuannya. ` +
    `Bila semua data benar, pilih "Saya setuju dan lanjut bayar". Bila ada yang salah, kabari saya dulu.\n\n` +
    `${input.url}\n\nTautan berlaku 7 hari. Bayar hanya lewat tautan resmi ini.`;
}

export function buildSppaWhatsAppUrl(phone: string | null | undefined, message: string): string | null {
  return safeWhatsAppUrl(phone, message);
}

/** Label singkat status persetujuan untuk layar agen/admin. */
export function consentStatusLabel(vehicleDetails: unknown): { label: string; tone: 'ok' | 'warn' | 'none' } | null {
  if (!requiresSppaConsent(vehicleDetails)) return null;
  const rec: SppaConsentRecord | null = readConsentRecord((vehicleDetails as Record<string, unknown>)?.sppa_consent);
  if (!rec) return { label: 'Menunggu persetujuan SPPA nasabah', tone: 'warn' };
  return rec.method === 'CUSTOMER_LINK'
    ? { label: 'SPPA disetujui nasabah', tone: 'ok' }
    : { label: 'SPPA diatestasi agen', tone: 'ok' };
}
