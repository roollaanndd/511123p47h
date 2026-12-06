// services/wacrmService.ts — SurePath ↔ ArnasDon/wacrm integration client.
//
// SECURITY (audit v2.9.18+):
// Live wacrm API keys MUST NEVER be placed in `VITE_*` browser variables.
// All outbound wacrm calls are proxied through the authenticated Supabase Edge
// Function `wacrm-proxy`, which verifies the caller's JWT + B2B/Admin role and
// reads `WACRM_BASE_URL` & `WACRM_API_KEY` exclusively from Supabase Secrets.
// When unauthenticated or when wacrm secrets are not yet configured, this
// client fails closed cleanly.

import { supabase } from './db';

const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL as string) || '';
const PROXY_TIMEOUT_MS = 16_000;

interface WacrmRequestOptions {
  method?: 'GET' | 'POST' | 'PATCH';
  body?: unknown;
}

export interface WacrmProxyResult<T = unknown> {
  data: T;
  meta?: { next_cursor?: string | null };
  ok: boolean;
  configured?: boolean;
  error?: string;
  code?: string;
  status: number;
}

/**
 * Normalize Indonesian or international phone numbers to E.164 (`+62…`),
 * required by ArnasDon/wacrm `/api/v1/contacts` and `/api/v1/messages`.
 */
export function normalizeE164Phone(raw: string): string {
  const cleaned = raw.trim().replace(/[\s\-().]/g, '');
  if (!cleaned) return '';
  if (cleaned.startsWith('+')) {
    return `+${cleaned.slice(1).replace(/\D/g, '')}`;
  }
  const digits = cleaned.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('0')) return `+62${digits.slice(1)}`;
  if (digits.startsWith('62')) return `+${digits}`;
  return `+${digits}`;
}

async function wacrmRequest<T = unknown>(
  path: string,
  options: WacrmRequestOptions = {},
): Promise<WacrmProxyResult<T>> {
  const method = options.method ?? 'GET';

  if (!SUPABASE_URL) {
    return {
      data: null as T,
      ok: false,
      configured: false,
      error: 'WA CRM belum diaktifkan pada server proxy (konfigurasi WACRM_API_KEY hanya diizinkan di Supabase Secrets, bukan di browser).',
      status: 503,
    };
  }

  let token = '';
  try {
    const { data: sessionData } = await supabase.auth.getSession();
    token = sessionData?.session?.access_token ?? '';
  } catch {
    token = '';
  }

  if (!token) {
    return {
      data: null as T,
      ok: false,
      configured: false,
      error: 'WA CRM memerlukan sesi login aktif pada server proxy (konfigurasi WACRM_API_KEY hanya diizinkan di Supabase Secrets, bukan di browser).',
      status: 401,
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), PROXY_TIMEOUT_MS);

  try {
    const res = await fetch(`${SUPABASE_URL}/functions/v1/wacrm-proxy`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        path,
        method,
        ...(options.body !== undefined ? { body: options.body } : {}),
      }),
      signal: controller.signal,
    });
    clearTimeout(timer);

    const json = await res.json().catch(() => ({})) as {
      data?: T;
      meta?: { next_cursor?: string | null };
      configured?: boolean;
      error?: string | { message?: string; code?: string };
      code?: string;
    };

    if (!res.ok) {
      const errMsg =
        typeof json.error === 'string'
          ? json.error
          : json.error?.message || `WA CRM proxy error (HTTP ${res.status})`;
      return {
        data: null as T,
        ok: false,
        configured: json.configured ?? (res.status !== 503),
        error: errMsg,
        code: json.code ?? (typeof json.error === 'object' ? json.error?.code : undefined),
        status: res.status,
      };
    }

    return {
      data: (json.data ?? json) as T,
      meta: json.meta,
      ok: true,
      configured: json.configured ?? true,
      status: res.status,
    };
  } catch (err) {
    clearTimeout(timer);
    const isTimeout = err instanceof Error && err.name === 'AbortError';
    return {
      data: null as T,
      ok: false,
      configured: false,
      error: isTimeout
        ? 'Permintaan WA CRM timeout. Coba lagi sebentar.'
        : 'Gagal menghubungi server proxy WA CRM (pastikan Edge Function wacrm-proxy aktif & WACRM_API_KEY terkonfigurasi).',
      status: 503,
    };
  }
}

// ─── Contacts ────────────────────────────────────────────────────────────────

export interface WacrmContact {
  id: string;
  phone: string;
  name?: string;
  email?: string;
  company?: string;
  avatar_url?: string | null;
  tags?: Array<{ id: string; name: string; color: string }>;
  created_at: string;
  updated_at: string;
}

/**
 * Find-or-create a wacrm contact for a SurePath B2B client.
 * Phone is normalized to E.164 (+62…). Returns existing contact if phone matches.
 */
export async function upsertWacrmContact(params: {
  phone: string;
  name?: string;
  email?: string;
  company?: string;
  tags?: string[];
}): Promise<{ contact: WacrmContact | null; created: boolean; configured?: boolean; error?: string }> {
  const phone = normalizeE164Phone(params.phone);
  const res = await wacrmRequest<WacrmContact>('/contacts', {
    method: 'POST',
    body: {
      phone,
      ...(params.name ? { name: params.name } : {}),
      ...(params.email ? { email: params.email } : {}),
      ...(params.company ? { company: params.company } : {}),
      ...(params.tags?.length ? { tags: params.tags } : {}),
    },
  });

  if (!res.ok) {
    return { contact: null, created: false, configured: res.configured, error: res.error };
  }

  return { contact: res.data, created: res.status === 201, configured: true, error: undefined };
}

/**
 * Update an existing wacrm contact by ID.
 */
export async function updateWacrmContact(
  id: string,
  params: { name?: string; email?: string; company?: string; tags?: string[] },
): Promise<{ contact: WacrmContact | null; error?: string }> {
  const res = await wacrmRequest<WacrmContact>(`/contacts/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: params,
  });

  if (!res.ok) {
    return { contact: null, error: res.error };
  }
  return { contact: res.data, error: undefined };
}

/**
 * List wacrm contacts, optionally filtered by search or tag.
 */
export async function listWacrmContacts(params?: {
  search?: string;
  tag?: string;
  limit?: number;
  cursor?: string;
}): Promise<{ contacts: WacrmContact[]; nextCursor?: string | null; configured?: boolean; error?: string }> {
  const qs = new URLSearchParams();
  if (params?.search) qs.set('search', params.search);
  if (params?.tag) qs.set('tag', params.tag);
  if (params?.limit) qs.set('limit', String(params.limit));
  if (params?.cursor) qs.set('cursor', params.cursor);

  const query = qs.toString();
  const res = await wacrmRequest<WacrmContact[]>(query ? `/contacts?${query}` : '/contacts');

  if (!res.ok) {
    return { contacts: [], nextCursor: null, configured: res.configured, error: res.error };
  }

  return {
    contacts: Array.isArray(res.data) ? res.data : [],
    nextCursor: res.meta?.next_cursor ?? null,
    configured: true,
    error: undefined,
  };
}

// ─── Messages ────────────────────────────────────────────────────────────────

export interface WacrmMessageResult {
  message_id: string;
  whatsapp_message_id: string;
  conversation_id: string;
  contact_id: string;
  contact_created: boolean;
}

export interface WacrmMessage {
  id: string;
  conversation_id?: string;
  direction: 'inbound' | 'outbound';
  type?: string;
  status?: 'sent' | 'delivered' | 'read' | 'failed' | string;
  whatsapp_message_id?: string;
  content_text?: string | null;
  text?: string | null;
  body?: string | null;
  created_at: string;
}

/**
 * Send a WhatsApp text message via wacrm.
 * Phone is normalized to E.164 (+62…). wacrm find-or-creates the contact + conversation.
 */
export async function sendWacrmMessage(params: {
  to: string;
  text: string;
  name?: string;
}): Promise<{ result: WacrmMessageResult | null; error?: string }> {
  const res = await wacrmRequest<WacrmMessageResult>('/messages', {
    method: 'POST',
    body: {
      to: normalizeE164Phone(params.to),
      type: 'text',
      text: params.text,
      ...(params.name ? { name: params.name } : {}),
    },
  });

  if (!res.ok) {
    return { result: null, error: res.error };
  }

  return { result: res.data, error: undefined };
}

/**
 * Send a WhatsApp template message via wacrm (e.g. renewal reminder).
 */
export async function sendWacrmTemplate(params: {
  to: string;
  templateName: string;
  language?: string;
  params?: string[];
}): Promise<{ result: WacrmMessageResult | null; error?: string }> {
  const res = await wacrmRequest<WacrmMessageResult>('/messages', {
    method: 'POST',
    body: {
      to: normalizeE164Phone(params.to),
      type: 'template',
      template: {
        name: params.templateName,
        language: params.language ?? 'id',
        ...(params.params?.length ? { params: params.params } : {}),
      },
    },
  });

  if (!res.ok) {
    return { result: null, error: res.error };
  }

  return { result: res.data, error: undefined };
}

// ─── Broadcasts ──────────────────────────────────────────────────────────────

export interface WacrmBroadcast {
  id?: string;
  broadcast_id?: string;
  name?: string;
  template_name?: string;
  template_language?: string;
  status: 'draft' | 'scheduled' | 'sending' | 'sent' | 'failed';
  total_recipients: number;
  accepted?: number;
  rejected?: number;
  duplicates?: number;
  sent_count?: number;
  delivered_count?: number;
  read_count?: number;
  failed_count?: number;
  created_at?: string;
}

/**
 * Launch a template broadcast to a list of fleet clients.
 * Max 1000 recipients per request.
 */
export async function launchWacrmBroadcast(params: {
  name: string;
  templateName: string;
  templateLanguage?: string;
  recipients: Array<{ to: string; params?: string[] }>;
}): Promise<{ broadcast: WacrmBroadcast | null; error?: string }> {
  const res = await wacrmRequest<WacrmBroadcast>('/broadcasts', {
    method: 'POST',
    body: {
      name: params.name,
      template_name: params.templateName,
      template_language: params.templateLanguage ?? 'id',
      recipients: params.recipients.slice(0, 1000).map((r) => ({
        to: normalizeE164Phone(r.to),
        ...(r.params?.length ? { params: r.params } : {}),
      })),
    },
  });

  if (!res.ok) {
    return { broadcast: null, error: res.error };
  }

  return { broadcast: res.data, error: undefined };
}

/**
 * Get broadcast status + counts.
 */
export async function getWacrmBroadcast(broadcastId: string): Promise<{
  broadcast: WacrmBroadcast | null;
  error?: string;
}> {
  const res = await wacrmRequest<WacrmBroadcast>(`/broadcasts/${encodeURIComponent(broadcastId)}`);

  if (!res.ok) {
    return { broadcast: null, error: res.error };
  }

  return { broadcast: res.data, error: undefined };
}

// ─── Conversations ───────────────────────────────────────────────────────────

export interface WacrmConversation {
  id: string;
  contact_id: string;
  status: 'open' | 'pending' | 'closed';
  assigned_agent_id?: string;
  last_message_text?: string;
  last_message_at?: string;
  unread_count: number;
  created_at: string;
  contact?: WacrmContact;
}

/**
 * List wacrm conversations (inbox), newest first.
 */
export async function listWacrmConversations(params?: {
  status?: 'open' | 'pending' | 'closed';
  contact_id?: string;
  limit?: number;
  cursor?: string;
}): Promise<{
  conversations: WacrmConversation[];
  nextCursor?: string | null;
  configured?: boolean;
  error?: string;
}> {
  const qs = new URLSearchParams();
  if (params?.status) qs.set('status', params.status);
  if (params?.contact_id) qs.set('contact_id', params.contact_id);
  if (params?.limit) qs.set('limit', String(params.limit));
  if (params?.cursor) qs.set('cursor', params.cursor);

  const query = qs.toString();
  const res = await wacrmRequest<WacrmConversation[]>(
    query ? `/conversations?${query}` : '/conversations',
  );

  if (!res.ok) {
    return { conversations: [], nextCursor: null, configured: res.configured, error: res.error };
  }

  return {
    conversations: Array.isArray(res.data) ? res.data : [],
    nextCursor: res.meta?.next_cursor ?? null,
    configured: true,
    error: undefined,
  };
}

/**
 * List messages inside a wacrm conversation, newest first.
 */
export async function listWacrmConversationMessages(
  conversationId: string,
  params?: { limit?: number; cursor?: string },
): Promise<{ messages: WacrmMessage[]; nextCursor?: string | null; error?: string }> {
  const qs = new URLSearchParams();
  if (params?.limit) qs.set('limit', String(params.limit));
  if (params?.cursor) qs.set('cursor', params.cursor);

  const query = qs.toString();
  const basePath = `/conversations/${encodeURIComponent(conversationId)}/messages`;
  const res = await wacrmRequest<WacrmMessage[]>(query ? `${basePath}?${query}` : basePath);

  if (!res.ok) {
    return { messages: [], nextCursor: null, error: res.error };
  }

  return {
    messages: Array.isArray(res.data) ? res.data : [],
    nextCursor: res.meta?.next_cursor ?? null,
    error: undefined,
  };
}

// ─── Health ──────────────────────────────────────────────────────────────────

/**
 * Verify the wacrm API key is valid via `wacrm-proxy` and discover its scopes.
 */
export async function verifyWacrmKey(): Promise<{
  ok: boolean;
  configured?: boolean;
  account?: { id: string; name: string };
  scopes?: string[];
  error?: string;
}> {
  const res = await wacrmRequest<{
    account: { id: string; name: string };
    key: { id: string; scopes: string[] };
  }>('/me');

  if (!res.ok) {
    return { ok: false, configured: res.configured, error: res.error };
  }

  return {
    ok: true,
    configured: true,
    account: res.data?.account,
    scopes: res.data?.key?.scopes ?? [],
    error: undefined,
  };
}
