// services/wacrmService.ts — SurePath → wacrm public API client.
//
// Drives a forked wacrm instance (WhatsApp CRM) from SurePath:
//   - Create/update B2B contacts (fleet clients) in wacrm
//   - Send WhatsApp messages (renewal reminders, quote ready, payment due)
//   - Launch broadcasts (template-based campaigns to fleet clients)
//   - Read conversations & messages (inbox sync into SurePath)
//
// All calls go through wacrm's `/api/v1` with a scoped API key.
// Keys are created in the wacrm dashboard (Settings → API keys) and
// carry granular scopes (contacts:write, messages:send, broadcasts:send, …).
//
// Base URL is the wacrm deployment (e.g. https://crm.surepath.ai).
// The key is stored in SurePath env (WACRM_API_KEY) — never in code.

const WACRM_BASE_URL = import.meta.env.VITE_WACRM_BASE_URL ?? '';
const WACRM_API_KEY = import.meta.env.VITE_WACRM_API_KEY ?? '';

if (!WACRM_BASE_URL || !WACRM_API_KEY) {
  // Fail loud at import time so misconfiguration is obvious, not silent.
  console.warn(
    '[wacrmService] VITE_WACRM_BASE_URL / VITE_WACRM_API_KEY not set — wacrm integration disabled.',
  );
}

interface WacrmRequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  body?: unknown;
}

async function wacrmRequest<T = unknown>(
  path: string,
  options: WacrmRequestOptions = {},
): Promise<{ data: T; ok: boolean; error?: string; status: number }> {
  if (!WACRM_BASE_URL || !WACRM_API_KEY) {
    return { data: null as T, ok: false, error: 'wacrm not configured', status: 0 };
  }

  const url = `${WACRM_BASE_URL.replace(/\/$/, '')}/api/v1${path}`;
  const headers: HeadersInit = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${WACRM_API_KEY}`,
  };

  try {
    const res = await fetch(url, {
      method: options.method ?? 'GET',
      headers,
      body: options.body ? JSON.stringify(options.body) : undefined,
    });

    const status = res.status;
    const body = (await res.json().catch(() => null)) as
      | { data?: unknown; error?: { code?: string; message?: string } }
      | null;

    if (!res.ok) {
      return {
        data: null as T,
        ok: false,
        error: body?.error?.message ?? `HTTP ${status}`,
        status,
      };
    }

    return { data: (body?.data ?? null) as T, ok: true, status };
  } catch (e) {
    return {
      data: null as T,
      ok: false,
      error: e instanceof Error ? e.message : String(e),
      status: 0,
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
  tags?: Array<{ id: string; name: string; color: string }>;
  created_at: string;
  updated_at: string;
}

/**
 * Find-or-create a wacrm contact for a SurePath B2B client.
 * Phone must be E.164 (+62…). Returns existing contact if phone matches.
 */
export async function upsertWacrmContact(params: {
  phone: string;
  name?: string;
  email?: string;
  company?: string;
  tags?: string[];
}): Promise<{ contact: WacrmContact | null; created: boolean; error?: string }> {
  const res = await wacrmRequest<WacrmContact>('/contacts', {
    method: 'POST',
    body: {
      phone: params.phone,
      name: params.name,
      email: params.email,
      company: params.company,
      tags: params.tags,
    },
  });

  if (!res.ok) {
    return { contact: null, created: false, error: res.error };
  }

  return { contact: res.data as WacrmContact, created: true, error: undefined };
}

/**
 * List wacrm contacts, optionally filtered by search or tag.
 */
export async function listWacrmContacts(params?: {
  search?: string;
  tag?: string;
  limit?: number;
}): Promise<{ contacts: WacrmContact[]; nextCursor?: string | null; error?: string }> {
  const qs = new URLSearchParams();
  if (params?.search) qs.set('search', params.search);
  if (params?.tag) qs.set('tag', params.tag);
  if (params?.limit) qs.set('limit', String(params.limit));

  const res = await wacrmRequest<{ data: WacrmContact[]; meta?: { next_cursor?: string | null } }>(
    `/contacts?${qs.toString()}`,
  );

  if (!res.ok) {
    return { contacts: [], nextCursor: null, error: res.error };
  }

  const data = res.data as { data: WacrmContact[]; meta?: { next_cursor?: string | null } };
  return {
    contacts: data.data ?? [],
    nextCursor: data.meta?.next_cursor ?? null,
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

/**
 * Send a WhatsApp text message via wacrm.
 * Phone must be E.164 (+62…). wacrm find-or-creates the contact + conversation.
 */
export async function sendWacrmMessage(params: {
  to: string;
  text: string;
  name?: string; // used only when creating a new contact
}): Promise<{ result: WacrmMessageResult | null; error?: string }> {
  const res = await wacrmRequest<WacrmMessageResult>('/messages', {
    method: 'POST',
    body: {
      to: params.to,
      type: 'text',
      text: params.text,
      ...(params.name ? { name: params.name } : {}),
    },
  });

  if (!res.ok) {
    return { result: null, error: res.error };
  }

  return { result: res.data as WacrmMessageResult, error: undefined };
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
      to: params.to,
      type: 'template',
      template: {
        name: params.templateName,
        language: params.language ?? 'en_US',
        ...(params.params ? { params: params.params } : {}),
      },
    },
  });

  if (!res.ok) {
    return { result: null, error: res.error };
  }

  return { result: res.data as WacrmMessageResult, error: undefined };
}

// ─── Broadcasts ──────────────────────────────────────────────────────────────

export interface WacrmBroadcast {
  id: string;
  name: string;
  template_name: string;
  template_language: string;
  status: 'draft' | 'scheduled' | 'sending' | 'sent' | 'failed';
  total_recipients: number;
  sent_count: number;
  delivered_count: number;
  read_count: number;
  failed_count: number;
  created_at: string;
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
      template_language: params.templateLanguage ?? 'en_US',
      recipients: params.recipients,
    },
  });

  if (!res.ok) {
    return { broadcast: null, error: res.error };
  }

  return { broadcast: res.data as WacrmBroadcast, error: undefined };
}

/**
 * Get broadcast status + counts.
 */
export async function getWacrmBroadcast(broadcastId: string): Promise<{
  broadcast: WacrmBroadcast | null;
  error?: string;
}> {
  const res = await wacrmRequest<WacrmBroadcast>(`/broadcasts/${broadcastId}`);

  if (!res.ok) {
    return { broadcast: null, error: res.error };
  }

  return { broadcast: res.data as WacrmBroadcast, error: undefined };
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
}): Promise<{
  conversations: WacrmConversation[];
  nextCursor?: string | null;
  error?: string;
}> {
  const qs = new URLSearchParams();
  if (params?.status) qs.set('status', params.status);
  if (params?.contact_id) qs.set('contact_id', params.contact_id);
  if (params?.limit) qs.set('limit', String(params.limit));

  const res = await wacrmRequest<{
    data: WacrmConversation[];
    meta?: { next_cursor?: string | null };
  }>(`/conversations?${qs.toString()}`);

  if (!res.ok) {
    return { conversations: [], nextCursor: null, error: res.error };
  }

  const data = res.data as { data: WacrmConversation[]; meta?: { next_cursor?: string | null } };
  return {
    conversations: data.data ?? [],
    nextCursor: data.meta?.next_cursor ?? null,
    error: undefined,
  };
}

// ─── Health ──────────────────────────────────────────────────────────────────

/**
 * Verify the wacrm API key is valid and discover its scopes.
 * Returns { ok, account, scopes }.
 */
export async function verifyWacrmKey(): Promise<{
  ok: boolean;
  account?: { id: string; name: string };
  scopes?: string[];
  error?: string;
}> {
  const res = await wacrmRequest<{
    account: { id: string; name: string };
    key: { id: string; scopes: string[] };
  }>('/me');

  if (!res.ok) {
    return { ok: false, error: res.error };
  }

  const data = res.data as {
    account: { id: string; name: string };
    key: { id: string; scopes: string[] };
  };
  return { ok: true, account: data.account, scopes: data.key.scopes, error: undefined };
}
