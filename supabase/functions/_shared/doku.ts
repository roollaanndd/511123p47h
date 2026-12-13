// ─── DOKU helpers (Checkout + Kirim DOKU) ─────────────────────────────────────
//
// v2.31.0: SurePath moved payment and commission payouts from Xendit to DOKU.
// The earlier DOKU code called SNAP endpoints with a self-invented token
// request, so it could never have worked. This module follows DOKU's
// published contracts (developers.doku.com, read 13 Dec 2026):
//
// 1. DOKU Checkout (non-SNAP) — the hosted payment page, the equivalent of a
//    Xendit invoice. POST /checkout/v1/payment, signed with
//    Signature: HMACSHA256=base64(HMAC-SHA256(secretKey, component)) where
//    component = "Client-Id:…\nRequest-Id:…\nRequest-Timestamp:…\n
//                 Request-Target:<path>\nDigest:base64(sha256(body))".
//    HTTP notifications from DOKU carry the same headers and signature, with
//    Request-Target = the path of our notification URL.
//
// 2. Kirim DOKU (SNAP) — bank transfers for agent withdrawals.
//    Access token: POST /authorization/v1/access-token/b2b with
//    X-SIGNATURE = base64(SHA256withRSA(privateKey, clientId + "|" + ts)).
//    Transactions: X-SIGNATURE = base64(HMAC-SHA512(clientSecret,
//    "POST:" + path + ":" + token + ":" + lowerhex(sha256(minified body)) + ":" + ts)).
//
// Everything here is pure WebCrypto so the same code runs in Deno (edge
// functions) and in Node (vitest).
// ─────────────────────────────────────────────────────────────────────────────

const enc = new TextEncoder();

function subtle(): SubtleCrypto {
  const c = (globalThis as { crypto?: Crypto }).crypto;
  if (!c?.subtle) throw new Error('WebCrypto is not available');
  return c.subtle;
}

import { fetchWithTimeout } from './fetchWithTimeout.ts';

/** Every DOKU call goes through a timeout so a hung gateway can't hold a worker. */
export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export function bytesToBase64(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes).map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function sha256Base64(data: string): Promise<string> {
  return bytesToBase64(new Uint8Array(await subtle().digest('SHA-256', enc.encode(data))));
}

export async function sha256HexLower(data: string): Promise<string> {
  return bytesToHex(new Uint8Array(await subtle().digest('SHA-256', enc.encode(data))));
}

async function hmacBase64(hash: 'SHA-256' | 'SHA-512', key: string, data: string): Promise<string> {
  const k = await subtle().importKey('raw', enc.encode(key), { name: 'HMAC', hash }, false, ['sign']);
  return bytesToBase64(new Uint8Array(await subtle().sign('HMAC', k, enc.encode(data))));
}

/** Timestamp in the form DOKU expects: ISO8601 UTC, no milliseconds. */
export function dokuTimestamp(d: Date = new Date()): string {
  return d.toISOString().replace(/\.\d{3}Z$/, 'Z');
}

// ─── Non-SNAP (Checkout + notifications) ──────────────────────────────────────

export interface NonSnapSignatureInput {
  clientId: string;
  requestId: string;
  timestamp: string;
  target: string;
  body: string;
  secretKey: string;
}

export async function nonSnapSignature(i: NonSnapSignatureInput): Promise<string> {
  const digest = await sha256Base64(i.body);
  const component =
    `Client-Id:${i.clientId}\n` +
    `Request-Id:${i.requestId}\n` +
    `Request-Timestamp:${i.timestamp}\n` +
    `Request-Target:${i.target}\n` +
    `Digest:${digest}`;
  return `HMACSHA256=${await hmacBase64('SHA-256', i.secretKey, component)}`;
}

/** Constant-time string compare (length leak only). */
export function safeEqual(a: string, b: string): boolean {
  const ab = enc.encode(a);
  const bb = enc.encode(b);
  let diff = ab.length ^ bb.length;
  const n = Math.max(ab.length, bb.length);
  for (let i = 0; i < n; i++) diff |= (ab[i] ?? 0) ^ (bb[i] ?? 0);
  return diff === 0;
}

export interface NotificationHeaders {
  clientId: string;
  requestId: string;
  timestamp: string;
  signature: string;
}

export function readNotificationHeaders(h: Headers): NotificationHeaders {
  return {
    clientId: h.get('client-id') ?? '',
    requestId: h.get('request-id') ?? '',
    timestamp: h.get('request-timestamp') ?? '',
    signature: h.get('signature') ?? '',
  };
}

/**
 * Verifies a DOKU HTTP notification. `targets` are the candidate notification
 * paths (the public /functions/v1/... path and the path the runtime sees); a
 * signature that matches any of them with our secret is authentic.
 */
export async function verifyNotification(
  headers: NotificationHeaders,
  rawBody: string,
  targets: string[],
  cfg: { clientId: string; secretKey: string },
): Promise<boolean> {
  if (!cfg.clientId || !cfg.secretKey) return false;
  if (!headers.signature || !headers.requestId || !headers.timestamp) return false;
  if (!safeEqual(headers.clientId, cfg.clientId)) return false;
  for (const target of [...new Set(targets.filter(Boolean))]) {
    const expected = await nonSnapSignature({
      clientId: cfg.clientId,
      requestId: headers.requestId,
      timestamp: headers.timestamp,
      target,
      body: rawBody,
      secretKey: cfg.secretKey,
    });
    if (safeEqual(headers.signature, expected)) return true;
  }
  return false;
}

export interface ParsedNotification {
  invoiceNumber: string | null;
  /** 'PAID' for a successful payment, 'IGNORE' for anything else. */
  outcome: 'PAID' | 'IGNORE';
  amount: number;
  channel: string | null;
  paidAt: string | null;
}

/**
 * Reads a DOKU non-SNAP notification body. DOKU's guidance for Checkout is to
 * act on transaction.status SUCCESS and ignore FAILED, because the customer
 * can retry with another method on the same checkout page.
 */
export function parseNotification(payload: unknown): ParsedNotification {
  const p = (payload && typeof payload === 'object' ? payload : {}) as Record<string, any>;
  const status = typeof p?.transaction?.status === 'string' ? p.transaction.status.toUpperCase() : '';
  const rawAmount = p?.order?.amount;
  const amount = rawAmount == null || rawAmount === '' ? NaN : Number(String(rawAmount).replace(/,/g, ''));
  const invoice = p?.order?.invoice_number;
  const channel = p?.channel?.id ?? p?.service?.id ?? null;
  const date = p?.transaction?.date;
  const paidAt = typeof date === 'string' && !Number.isNaN(Date.parse(date)) ? new Date(date).toISOString() : null;
  return {
    invoiceNumber: typeof invoice === 'string' && invoice ? invoice : null,
    outcome: status === 'SUCCESS' ? 'PAID' : 'IGNORE',
    amount,
    channel: typeof channel === 'string' ? channel : null,
    paidAt,
  };
}

// ─── Config ───────────────────────────────────────────────────────────────────

type SecretReader = (name: string) => Promise<string>;

/** Env first (local dev), then the Vault via get_app_secret. */
export function secretReader(supabase: { rpc: (fn: string, args: Record<string, unknown>) => PromiseLike<{ data: unknown }> }): SecretReader {
  return async (name: string) => {
    const env = (globalThis as { Deno?: { env: { get(k: string): string | undefined } } }).Deno?.env.get(name);
    if (env) return env;
    const { data } = await supabase.rpc('get_app_secret', { secret_name: name });
    return typeof data === 'string' ? data.trim() : '';
  };
}

export type DokuEnv = 'sandbox' | 'production';

export function dokuBaseUrl(env: DokuEnv): string {
  return env === 'sandbox' ? 'https://api-sandbox.doku.com' : 'https://api.doku.com';
}

/** DOKU_ENV must say sandbox to use the sandbox; anything else is production. */
export function parseDokuEnv(raw: string): DokuEnv {
  return raw.trim().toLowerCase() === 'sandbox' ? 'sandbox' : 'production';
}

export interface CheckoutConfig {
  clientId: string;
  secretKey: string;
  env: DokuEnv;
}

export async function loadCheckoutConfig(read: SecretReader): Promise<CheckoutConfig | null> {
  const [clientId, secretKey, env] = await Promise.all([
    read('DOKU_CLIENT_ID'), read('DOKU_SECRET_KEY'), read('DOKU_ENV'),
  ]);
  if (!clientId || !secretKey) return null;
  return { clientId, secretKey, env: parseDokuEnv(env) };
}

// ─── Checkout ─────────────────────────────────────────────────────────────────

export const CHECKOUT_PATH = '/checkout/v1/payment';
/** Minutes a checkout link stays payable (24 hours, same as the Xendit invoices). */
export const CHECKOUT_DUE_MINUTES = 1440;

/**
 * Invoice numbers: at most 30 characters (DOKU's limit when card payment is
 * enabled), letters, digits and dashes only, unique per attempt.
 */
export function makeInvoiceNumber(prefix: string, ref: string, now: number = Date.now()): string {
  const clean = (s: string) => s.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
  const stamp = now.toString(36).toUpperCase();
  const head = clean(prefix).slice(0, 4);
  const room = 30 - head.length - stamp.length - 2;
  return `${head}-${clean(ref).slice(-Math.max(room, 4))}-${stamp}`.slice(0, 30);
}

/** Indonesian mobile number as DOKU wants it: 62 followed by digits. */
export function dokuPhone(raw: unknown): string | undefined {
  const digits = String(raw ?? '').replace(/\D/g, '');
  if (!digits) return undefined;
  if (digits.startsWith('62')) return digits;
  if (digits.startsWith('0')) return `62${digits.slice(1)}`;
  if (digits.startsWith('8')) return `62${digits}`;
  return undefined;
}

export interface CheckoutRequest {
  invoiceNumber: string;
  amount: number;
  itemName: string;
  callbackUrl: string;
  notificationUrl: string;
  customer?: { id?: string; name?: string; phone?: string };
  dueMinutes?: number;
}

export function buildCheckoutBody(r: CheckoutRequest): Record<string, unknown> {
  const amount = Math.round(r.amount);
  const customer: Record<string, string> = {};
  if (r.customer?.id) customer.id = r.customer.id.slice(0, 50);
  if (r.customer?.name) customer.name = r.customer.name.replace(/[^\p{L}\p{N} .,'-]/gu, '').slice(0, 50);
  if (r.customer?.phone) customer.phone = r.customer.phone;
  // Email is deliberately left out, as it was with Xendit: SurePath sends its
  // own receipts, and a provider email is one more message a phisher could copy.
  const body: Record<string, unknown> = {
    order: {
      amount,
      invoice_number: r.invoiceNumber,
      currency: 'IDR',
      callback_url: r.callbackUrl,
      callback_url_result: r.callbackUrl,
      auto_redirect: true,
      line_items: [{
        name: r.itemName.replace(/[^\p{L}\p{N} .,()'/–-]/gu, '').slice(0, 64) || 'Premi Asuransi',
        price: amount,
        quantity: 1,
      }],
    },
    payment: { payment_due_date: r.dueMinutes ?? CHECKOUT_DUE_MINUTES },
    additional_info: { override_notification_url: r.notificationUrl },
  };
  if (Object.keys(customer).length) body.customer = customer;
  return body;
}

export interface CheckoutResult {
  url: string;
  tokenId: string | null;
  sessionId: string | null;
}

export class DokuError extends Error {
  constructor(message: string, readonly httpStatus: number) {
    super(message);
    this.name = 'DokuError';
  }
}

export async function createCheckout(
  cfg: CheckoutConfig,
  req: CheckoutRequest,
  fetchImpl: FetchLike = fetchWithTimeout,
): Promise<CheckoutResult> {
  const body = JSON.stringify(buildCheckoutBody(req));
  const requestId = crypto.randomUUID();
  const timestamp = dokuTimestamp();
  const signature = await nonSnapSignature({
    clientId: cfg.clientId, requestId, timestamp, target: CHECKOUT_PATH, body, secretKey: cfg.secretKey,
  });
  const res = await fetchImpl(`${dokuBaseUrl(cfg.env)}${CHECKOUT_PATH}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Client-Id': cfg.clientId,
      'Request-Id': requestId,
      'Request-Timestamp': timestamp,
      'Signature': signature,
    },
    body,
  });
  const text = await res.text();
  if (!res.ok) throw new DokuError(`DOKU Checkout HTTP ${res.status}: ${text.slice(0, 300)}`, res.status);
  let data: any;
  try { data = JSON.parse(text); } catch { throw new DokuError('DOKU Checkout returned a non-JSON body', 502); }
  const url = data?.response?.payment?.url;
  if (typeof url !== 'string' || !/^https:\/\//.test(url)) {
    throw new DokuError('DOKU Checkout response has no payment URL', 502);
  }
  return {
    url,
    tokenId: data?.response?.payment?.token_id ?? null,
    sessionId: data?.response?.order?.session_id ?? null,
  };
}

/** True when a stored DOKU checkout is past its due time (5 minutes early). */
export function isCheckoutExpired(payload: unknown, now: number = Date.now()): boolean {
  const p = payload as { provider?: string; expires_at?: string } | null;
  if (p?.provider !== 'DOKU' || !p.expires_at) return false;
  const t = Date.parse(p.expires_at);
  return Number.isFinite(t) && now >= t - 5 * 60 * 1000;
}

// ─── Kirim DOKU (SNAP) ────────────────────────────────────────────────────────

export interface KirimDokuConfig {
  clientId: string;
  clientSecret: string;
  privateKeyPem: string;
  customerNumber: string;
  senderFirstName: string;
  senderLastName: string;
  senderIdNumber: string;
  senderIdType: string;
  env: DokuEnv;
}

export const KIRIMDOKU_REQUIRED = [
  'KIRIMDOKU_PRIVATE_KEY', 'KIRIMDOKU_CUSTOMER_NUMBER', 'KIRIMDOKU_SENDER_NAME', 'KIRIMDOKU_SENDER_ID_NUMBER',
] as const;

/**
 * Kirim DOKU may use its own client ID and secret; when those are not set it
 * uses the Checkout pair, since both come from the same DOKU merchant account.
 * Returns the names still missing when the configuration is incomplete.
 */
export async function loadKirimDokuConfig(read: SecretReader): Promise<{ cfg: KirimDokuConfig | null; missing: string[] }> {
  const names = [
    'KIRIMDOKU_CLIENT_ID', 'KIRIMDOKU_SECRET_KEY', 'DOKU_CLIENT_ID', 'DOKU_SECRET_KEY',
    'KIRIMDOKU_PRIVATE_KEY', 'KIRIMDOKU_CUSTOMER_NUMBER', 'KIRIMDOKU_SENDER_NAME',
    'KIRIMDOKU_SENDER_ID_NUMBER', 'KIRIMDOKU_SENDER_ID_TYPE', 'DOKU_ENV',
  ];
  const v = Object.fromEntries(await Promise.all(names.map(async (n) => [n, await read(n)] as const)));
  const clientId = v.KIRIMDOKU_CLIENT_ID || v.DOKU_CLIENT_ID;
  const clientSecret = v.KIRIMDOKU_SECRET_KEY || v.DOKU_SECRET_KEY;
  const missing: string[] = [];
  if (!clientId) missing.push('KIRIMDOKU_CLIENT_ID');
  if (!clientSecret) missing.push('KIRIMDOKU_SECRET_KEY');
  for (const n of KIRIMDOKU_REQUIRED) if (!v[n]) missing.push(n);
  if (missing.length) return { cfg: null, missing };
  const name = v.KIRIMDOKU_SENDER_NAME.trim().split(/\s+/);
  return {
    missing,
    cfg: {
      clientId,
      clientSecret,
      privateKeyPem: v.KIRIMDOKU_PRIVATE_KEY,
      customerNumber: dokuPhone(v.KIRIMDOKU_CUSTOMER_NUMBER) ?? v.KIRIMDOKU_CUSTOMER_NUMBER,
      senderFirstName: name[0].slice(0, 64),
      senderLastName: (name.slice(1).join(' ') || name[0]).slice(0, 64),
      senderIdNumber: v.KIRIMDOKU_SENDER_ID_NUMBER.replace(/\s/g, '').slice(0, 32),
      senderIdType: (v.KIRIMDOKU_SENDER_ID_TYPE || 'KTP').toUpperCase().slice(0, 16),
      env: parseDokuEnv(v.DOKU_ENV),
    },
  };
}

// DER helpers to accept PKCS#1 ("BEGIN RSA PRIVATE KEY") keys: WebCrypto only
// imports PKCS#8, so a PKCS#1 key is wrapped in the PKCS#8 structure.
function derLength(n: number): number[] {
  if (n < 0x80) return [n];
  const out: number[] = [];
  while (n > 0) { out.unshift(n & 0xff); n >>= 8; }
  return [0x80 | out.length, ...out];
}
function der(tag: number, content: Uint8Array): Uint8Array {
  const len = derLength(content.length);
  const out = new Uint8Array(1 + len.length + content.length);
  out[0] = tag; out.set(len, 1); out.set(content, 1 + len.length);
  return out;
}
function concat(...parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((s, p) => s + p.length, 0));
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}
const RSA_ALGORITHM_ID = new Uint8Array([
  0x30, 0x0d, 0x06, 0x09, 0x2a, 0x86, 0x48, 0x86, 0xf7, 0x0d, 0x01, 0x01, 0x01, 0x05, 0x00,
]);

export function pemToPkcs8(pem: string): Uint8Array {
  const text = pem.replace(/\\n/g, '\n').trim();
  if (/ENCRYPTED PRIVATE KEY/.test(text)) {
    throw new Error('KIRIMDOKU_PRIVATE_KEY must not be passphrase-protected');
  }
  const isPkcs1 = /BEGIN RSA PRIVATE KEY/.test(text);
  const b64 = text.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '');
  const bytes = base64ToBytes(b64);
  if (!isPkcs1) return bytes;
  return der(0x30, concat(new Uint8Array([0x02, 0x01, 0x00]), RSA_ALGORITHM_ID, der(0x04, bytes)));
}

export async function snapTokenSignature(privateKeyPem: string, clientId: string, timestamp: string): Promise<string> {
  const key = await subtle().importKey(
    'pkcs8', new Uint8Array(pemToPkcs8(privateKeyPem)), { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign'],
  );
  const sig = await subtle().sign('RSASSA-PKCS1-v1_5', key, enc.encode(`${clientId}|${timestamp}`));
  return bytesToBase64(new Uint8Array(sig));
}

export async function snapTransactionSignature(
  clientSecret: string, path: string, accessToken: string, minifiedBody: string, timestamp: string,
): Promise<string> {
  const bodyHash = await sha256HexLower(minifiedBody);
  return hmacBase64('SHA-512', clientSecret, `POST:${path}:${accessToken}:${bodyHash}:${timestamp}`);
}

/** Bank codes SurePath stores (AgentWallet) mapped to BI codes Kirim DOKU takes. */
export const KIRIMDOKU_BANK_CODES: Record<string, string> = {
  BCA: '014', MANDIRI: '008', BNI: '009', BRI: '002',
  CIMB: '022', PERMATA: '013', DANAMON: '011', BSI: '451',
};

export const SNAP_TOKEN_PATH = '/authorization/v1/access-token/b2b';
export const KD_INQUIRY_PATH = '/snap/v1.1/emoney/bank-account-inquiry';
export const KD_TRANSFER_PATH = '/snap/v1.1/emoney/transfer-bank';

export async function getSnapToken(cfg: KirimDokuConfig, fetchImpl: FetchLike = fetchWithTimeout): Promise<string> {
  const timestamp = dokuTimestamp();
  const signature = await snapTokenSignature(cfg.privateKeyPem, cfg.clientId, timestamp);
  const res = await fetchImpl(`${dokuBaseUrl(cfg.env)}${SNAP_TOKEN_PATH}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-CLIENT-KEY': cfg.clientId,
      'X-TIMESTAMP': timestamp,
      'X-SIGNATURE': signature,
    },
    body: JSON.stringify({ grantType: 'client_credentials' }),
  });
  const data = await res.json().catch(() => ({}));
  const token = (data as any)?.accessToken;
  if (!res.ok || typeof token !== 'string' || !token) {
    throw new DokuError(`Kirim DOKU token failed (HTTP ${res.status}, ${(data as any)?.responseCode ?? 'no code'})`, res.status || 502);
  }
  return token;
}

/** Numeric X-EXTERNAL-ID, unique within the day. */
export function snapExternalId(now: number = Date.now()): string {
  const rand = Math.floor(Math.random() * 1e6).toString().padStart(6, '0');
  return `${now}${rand}`;
}

export interface SnapResult {
  httpStatus: number;
  responseCode: string;
  data: Record<string, any>;
}

export async function snapPost(
  cfg: KirimDokuConfig, token: string, path: string, body: Record<string, unknown>, fetchImpl: FetchLike = fetchWithTimeout,
): Promise<SnapResult> {
  const minified = JSON.stringify(body);
  const timestamp = dokuTimestamp();
  const signature = await snapTransactionSignature(cfg.clientSecret, path, token, minified, timestamp);
  const res = await fetchImpl(`${dokuBaseUrl(cfg.env)}${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`,
      'X-PARTNER-ID': cfg.clientId,
      'X-EXTERNAL-ID': snapExternalId(),
      'X-TIMESTAMP': timestamp,
      'X-SIGNATURE': signature,
      'CHANNEL-ID': 'H2H',
    },
    body: minified,
  });
  const data = (await res.json().catch(() => ({}))) as Record<string, any>;
  return { httpStatus: res.status, responseCode: String(data?.responseCode ?? ''), data };
}

/**
 * Classifies a SNAP response: 200xxxx is done, 202xxxx is accepted and still
 * processing, any other 4xx code is a firm rejection, and everything else
 * (5xx, timeouts, unreadable bodies) has an unknown outcome.
 */
export function classifySnap(r: { httpStatus: number; responseCode: string }): 'SUCCESS' | 'PENDING' | 'REJECTED' | 'UNKNOWN' {
  const code = r.responseCode;
  if (/^200\d{4}$/.test(code)) return 'SUCCESS';
  if (/^202\d{4}$/.test(code)) return 'PENDING';
  if (/^4\d{6}$/.test(code) && !/^(408|429)/.test(code)) return 'REJECTED';
  if (!code && r.httpStatus >= 400 && r.httpStatus < 500 && r.httpStatus !== 408 && r.httpStatus !== 429) return 'REJECTED';
  return 'UNKNOWN';
}

export const KIRIMDOKU_BANK_NAMES: Record<string, string> = {
  BCA: 'Bank Central Asia', MANDIRI: 'Bank Mandiri', BNI: 'Bank Negara Indonesia',
  BRI: 'Bank Rakyat Indonesia', CIMB: 'CIMB Niaga', PERMATA: 'Bank Permata',
  DANAMON: 'Bank Danamon', BSI: 'Bank Syariah Indonesia',
};

function nameTokens(s: string): string[] {
  return s.toUpperCase().replace(/[^A-Z ]/g, ' ').split(/\s+/).filter(Boolean);
}

/**
 * Does the name the bank holds for an account match the name the agent
 * entered? Banks often upper-case and truncate names, so a match is: the same
 * words, one name a prefix of the other, or every word of the shorter name in
 * the longer one. An empty bank name counts as no match.
 */
export function accountNameMatches(entered: string, fromBank: string): boolean {
  const a = nameTokens(entered);
  const b = nameTokens(fromBank);
  if (!a.length || !b.length) return false;
  const ja = a.join(' ');
  const jb = b.join(' ');
  if (ja === jb || ja.startsWith(jb) || jb.startsWith(ja)) return true;
  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  return short.every((t) => long.includes(t));
}
