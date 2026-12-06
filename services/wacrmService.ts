// services/wacrmService.ts — SurePath ↔ wacrm integration client.
//
// SECURITY (audit v2.9.18):
// Live wacrm API keys MUST NEVER be placed in `VITE_*` browser variables.
// Browser code cannot hold scoped CRM bearer tokens without exposing them to
// every visitor in the JS bundle. Outbound wacrm calls must be proxied through
// an authenticated Supabase Edge Function that reads `WACRM_API_KEY` from
// Supabase Secrets (`vault`). Until that server-side proxy is enabled and
// a live wacrm server is deployed, this client fails closed cleanly.

interface WacrmRequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  body?: unknown;
}

async function wacrmRequest<T = unknown>(
  _path: string,
  _options: WacrmRequestOptions = {},
): Promise<{ data: T; ok: boolean; error?: string; status: number }> {
  return {
    data: null as T,
    ok: false,
    error: 'WA CRM belum diaktifkan pada server proxy (konfigurasi WACRM_API_KEY hanya diizinkan di Supabase Secrets, bukan di browser).',
    status: 503,
  };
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
