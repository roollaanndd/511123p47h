// components/b2b/B2BWaCrm.tsx — WhatsApp CRM Hub for SurePath B2B Portal.
//
// Connects to the organization's self-hosted ArnasDon/wacrm instance via the
// authenticated server-side `wacrm-proxy` Supabase Edge Function. Zero API keys
// ever touch the browser.
//
// Tabs:
//   1. Inbox      — Shared conversations list + live thread + inline quick reply
//   2. Contacts   — Searchable contacts, create/upsert contact, 1-click B2B PIC sync
//   3. Quick Send — Freeform WhatsApp text or Meta-approved insurance templates
//   4. Broadcasts — Launch bulk template campaigns + live delivery/read tracker

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  MessageSquare, Users, Send, Megaphone, RefreshCw, CheckCircle2,
  AlertTriangle, ExternalLink, Search, Plus, UserPlus, Sparkles,
  Clock, CheckCheck, ShieldCheck, Loader2, ArrowUpRight, Radio,
} from 'lucide-react';
import { Language } from '../../types';
import type { SpB2BSubmission } from '../../services/supabaseService';
import {
  verifyWacrmKey,
  listWacrmConversations,
  listWacrmConversationMessages,
  listWacrmContacts,
  upsertWacrmContact,
  sendWacrmMessage,
  sendWacrmTemplate,
  launchWacrmBroadcast,
  getWacrmBroadcast,
  normalizeE164Phone,
  type WacrmContact,
  type WacrmConversation,
  type WacrmMessage,
  type WacrmBroadcast,
} from '../../services/wacrmService';
import {
  B2BGlass, B2BSectionHeader, B2BPill, B2B_ICON_STROKE, useB2BToast, humanizeStatus,
} from './dashboard/ui';

interface Props {
  client: {
    id?: string;
    name?: string;
    email?: string;
    phone?: string;
    company_name?: string;
  } | null;
  submissions: SpB2BSubmission[];
  lang: Language;
}

type WaCrmTab = 'inbox' | 'contacts' | 'compose' | 'broadcast';
type ConvStatusFilter = 'all' | 'open' | 'pending' | 'closed';

/** Pill labels for wacrm's lowercase status codes (sentence case, ID/EN). */
const CONV_STATUS_LABEL: Record<string, { en: string; id: string }> = {
  open:    { en: 'Open',    id: 'Terbuka' },
  pending: { en: 'Pending', id: 'Menunggu' },
  closed:  { en: 'Closed',  id: 'Selesai' },
};
const BROADCAST_STATUS_LABEL: Record<string, { en: string; id: string }> = {
  draft:     { en: 'Draft',     id: 'Draf' },
  scheduled: { en: 'Scheduled', id: 'Terjadwal' },
  sending:   { en: 'Sending',   id: 'Mengirim' },
  sent:      { en: 'Sent',      id: 'Terkirim' },
  failed:    { en: 'Failed',    id: 'Gagal' },
};

const WACRM_FORK_URL = 'https://github.com/roollaanndd/wacrm';

const TEMPLATE_PRESETS = [
  {
    key: 'renewal_reminder',
    labelId: 'Pengingat Perpanjangan Polis',
    labelEn: 'Policy Renewal Reminder',
    language: 'id',
    hint: 'Contoh params: PT Maju Jaya, B 1234 ABC, 30 Juni 2026',
  },
  {
    key: 'quotation_followup',
    labelId: 'Follow-Up Penawaran Premi',
    labelEn: 'Quotation Follow-Up',
    language: 'id',
    hint: 'Contoh params: Bapak Andi, SP-Q-2026-001, Rp 8.450.000',
  },
  {
    key: 'policy_issued',
    labelId: 'Notifikasi Polis Terbit',
    labelEn: 'Policy Issued Notice',
    language: 'id',
    hint: 'Contoh params: PT Maju Jaya, POL-2026-8821',
  },
];

function formatTimeShort(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function getMessageText(m: WacrmMessage): string {
  return m.content_text || m.text || m.body || (m.type ? `[${m.type}]` : '—');
}

const B2BWaCrm: React.FC<Props> = ({ client, submissions, lang }) => {
  const t = useCallback((en: string, id: string) => (lang === Language.EN ? en : id), [lang]);
  const statusText = (labels: Record<string, { en: string; id: string }>, code: string | undefined) => {
    const l = code ? labels[code] : undefined;
    return l ? t(l.en, l.id) : humanizeStatus(code);
  };
  const toast = useB2BToast();

  const [tab, setTab] = useState<WaCrmTab>('inbox');

  // Connection state
  const [checking, setChecking] = useState(true);
  const [connected, setConnected] = useState(false);
  const [configured, setConfigured] = useState(true);
  const [accountName, setAccountName] = useState<string>('');
  const [scopes, setScopes] = useState<string[]>([]);
  const [connectionError, setConnectionError] = useState<string>('');

  // Inbox state
  const [convStatus, setConvStatus] = useState<ConvStatusFilter>('all');
  const [conversations, setConversations] = useState<WacrmConversation[]>([]);
  const [convLoading, setConvLoading] = useState(false);
  const [selectedConvId, setSelectedConvId] = useState<string | null>(null);
  const [messages, setMessages] = useState<WacrmMessage[]>([]);
  const [msgLoading, setMsgLoading] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [sendingReply, setSendingReply] = useState(false);

  // Contacts state
  const [contacts, setContacts] = useState<WacrmContact[]>([]);
  const [contactsLoading, setContactsLoading] = useState(false);
  const [contactSearch, setContactSearch] = useState('');
  const [showAddContact, setShowAddContact] = useState(false);
  const [newContactPhone, setNewContactPhone] = useState('');
  const [newContactName, setNewContactName] = useState('');
  const [newContactEmail, setNewContactEmail] = useState('');
  const [newContactCompany, setNewContactCompany] = useState(client?.company_name ?? '');
  const [newContactTags, setNewContactTags] = useState('SurePath-B2B');
  const [savingContact, setSavingContact] = useState(false);
  const [syncingPics, setSyncingPics] = useState(false);

  // Quick Send / Compose state
  const [composeMode, setComposeMode] = useState<'text' | 'template'>('text');
  const [composePhone, setComposePhone] = useState(client?.phone ? normalizeE164Phone(client.phone) : '');
  const [composeName, setComposeName] = useState('');
  const [composeText, setComposeText] = useState('');
  const [tplName, setTplName] = useState(TEMPLATE_PRESETS[0].key);
  const [tplLang, setTplLang] = useState('id');
  const [tplParamsRaw, setTplParamsRaw] = useState('');
  const [sendingCompose, setSendingCompose] = useState(false);

  // Broadcast state
  const [bcName, setBcName] = useState('');
  const [bcTemplate, setBcTemplate] = useState(TEMPLATE_PRESETS[0].key);
  const [bcLang, setBcLang] = useState('id');
  const [bcRecipientsRaw, setBcRecipientsRaw] = useState('');
  const [launchingBc, setLaunchingBc] = useState(false);
  const [activeBroadcast, setActiveBroadcast] = useState<WacrmBroadcast | null>(null);
  const [pollingBc, setPollingBc] = useState(false);

  const selectedConv = useMemo(
    () => conversations.find((c) => c.id === selectedConvId) ?? null,
    [conversations, selectedConvId],
  );

  // Extract unique PIC contacts from SurePath B2B profile + submissions for 1-click sync
  const b2bSyncCandidates = useMemo(() => {
    const map = new Map<string, { phone: string; name: string; email?: string; company?: string }>();
    if (client?.phone) {
      const p = normalizeE164Phone(client.phone);
      if (p.length >= 10) {
        map.set(p, {
          phone: p,
          name: client.name || client.company_name || 'PIC B2B',
          email: client.email,
          company: client.company_name,
        });
      }
    }
    for (const sub of submissions) {
      const rec = sub as unknown as {
        contact_phone?: string;
        pic_phone?: string;
        phone?: string;
        contact_name?: string;
        pic_name?: string;
        insured_name?: string;
        title?: string;
      };
      const rawPhone = rec.contact_phone || rec.pic_phone || rec.phone || '';
      const p = normalizeE164Phone(rawPhone);
      if (p.length >= 10 && !map.has(p)) {
        const subName = rec.contact_name || rec.pic_name || rec.insured_name || rec.title || client?.company_name || 'PIC Fleet';
        map.set(p, {
          phone: p,
          name: subName,
          company: client?.company_name,
        });
      }
    }
    return Array.from(map.values());
  }, [client, submissions]);

  const loadConversations = useCallback(async (statusFilter: ConvStatusFilter = convStatus) => {
    setConvLoading(true);
    try {
      const res = await listWacrmConversations({
        status: statusFilter === 'all' ? undefined : statusFilter,
        limit: 50,
      });
      if (!res.error) {
        setConversations(res.conversations);
        if (res.conversations.length > 0 && !selectedConvId) {
          setSelectedConvId(res.conversations[0].id);
        }
      }
    } finally {
      setConvLoading(false);
    }
  }, [convStatus, selectedConvId]);

  const loadContacts = useCallback(async (searchTerm: string = contactSearch) => {
    setContactsLoading(true);
    try {
      const res = await listWacrmContacts({
        search: searchTerm.trim() || undefined,
        limit: 50,
      });
      if (!res.error) {
        setContacts(res.contacts);
      }
    } finally {
      setContactsLoading(false);
    }
  }, [contactSearch]);

  const checkConnection = useCallback(async () => {
    setChecking(true);
    setConnectionError('');
    try {
      const res = await verifyWacrmKey();
      if (res.ok) {
        setConnected(true);
        setConfigured(true);
        setAccountName(res.account?.name ?? 'SurePath WA CRM');
        setScopes(res.scopes ?? []);
        await Promise.all([loadConversations('all'), loadContacts('')]);
      } else {
        setConnected(false);
        setConfigured(res.configured ?? false);
        setConnectionError(res.error ?? '');
      }
    } finally {
      setChecking(false);
    }
  }, [loadConversations, loadContacts]);

  useEffect(() => {
    void checkConnection();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!connected || !selectedConvId) {
      setMessages([]);
      return;
    }
    let active = true;
    setMsgLoading(true);
    listWacrmConversationMessages(selectedConvId, { limit: 40 })
      .then((res) => {
        if (!active) return;
        setMessages([...res.messages].reverse());
      })
      .finally(() => {
        if (active) setMsgLoading(false);
      });
    return () => { active = false; };
  }, [connected, selectedConvId]);

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetPhone = selectedConv?.contact?.phone;
    if (!targetPhone || !replyText.trim()) return;
    setSendingReply(true);
    try {
      const res = await sendWacrmMessage({
        to: targetPhone,
        text: replyText.trim(),
        name: selectedConv?.contact?.name,
      });
      if (res.error) {
        toast.error(res.error);
      } else {
        setReplyText('');
        toast.success(t('Message sent via WhatsApp', 'Pesan terkirim ke WhatsApp'));
        if (selectedConvId) {
          const refreshed = await listWacrmConversationMessages(selectedConvId, { limit: 40 });
          setMessages([...refreshed.messages].reverse());
        }
      }
    } finally {
      setSendingReply(false);
    }
  };

  const handleAddContact = async (e: React.FormEvent) => {
    e.preventDefault();
    const normalized = normalizeE164Phone(newContactPhone);
    if (normalized.length < 10) {
      toast.error(t('Enter a valid phone number (e.g. 0812… or +62812…)', 'Masukkan nomor HP valid (mis. 0812… atau +62812…)'));
      return;
    }
    setSavingContact(true);
    try {
      const tags = newContactTags.split(',').map((s) => s.trim()).filter(Boolean);
      const res = await upsertWacrmContact({
        phone: normalized,
        name: newContactName.trim() || undefined,
        email: newContactEmail.trim() || undefined,
        company: newContactCompany.trim() || undefined,
        tags,
      });
      if (res.error) {
        toast.error(res.error);
      } else {
        toast.success(
          res.created
            ? t('Contact created in WA CRM', 'Kontak baru tersimpan di WA CRM')
            : t('Existing contact synced in WA CRM', 'Kontak yang ada berhasil disinkronkan'),
        );
        setNewContactPhone('');
        setNewContactName('');
        setNewContactEmail('');
        setShowAddContact(false);
        await loadContacts(contactSearch);
      }
    } finally {
      setSavingContact(false);
    }
  };

  const handleSyncB2BPics = async () => {
    if (b2bSyncCandidates.length === 0) {
      toast.info(t('No B2B phone numbers found to sync yet.', 'Belum ada nomor HP PIC di profil/pengajuan B2B untuk disinkronkan.'));
      return;
    }
    setSyncingPics(true);
    let okCount = 0;
    try {
      for (const c of b2bSyncCandidates) {
        const res = await upsertWacrmContact({
          phone: c.phone,
          name: c.name,
          email: c.email,
          company: c.company,
          tags: ['SurePath-B2B'],
        });
        if (!res.error) okCount += 1;
      }
      toast.success(
        t(
          `Synced ${okCount}/${b2bSyncCandidates.length} B2B contacts to WA CRM`,
          `Berhasil sinkron ${okCount}/${b2bSyncCandidates.length} kontak PIC B2B ke WA CRM`,
        ),
      );
      await loadContacts(contactSearch);
    } finally {
      setSyncingPics(false);
    }
  };

  const handleQuickSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const normalized = normalizeE164Phone(composePhone);
    if (normalized.length < 10) {
      toast.error(t('Enter a valid WhatsApp number (e.g. +62812…)', 'Masukkan nomor WhatsApp valid (mis. +62812…)'));
      return;
    }
    setSendingCompose(true);
    try {
      if (composeMode === 'text') {
        if (!composeText.trim()) {
          toast.error(t('Message cannot be empty', 'Pesan tidak boleh kosong'));
          return;
        }
        const res = await sendWacrmMessage({
          to: normalized,
          text: composeText.trim(),
          name: composeName.trim() || undefined,
        });
        if (res.error) {
          toast.error(res.error);
        } else {
          toast.success(t('WhatsApp message sent!', 'Pesan WhatsApp berhasil dikirim!'));
          setComposeText('');
          await loadConversations(convStatus);
        }
      } else {
        if (!tplName.trim()) {
          toast.error(t('Template name is required', 'Nama template wajib diisi'));
          return;
        }
        const params = tplParamsRaw.split(',').map((s) => s.trim()).filter(Boolean);
        const res = await sendWacrmTemplate({
          to: normalized,
          templateName: tplName.trim(),
          language: tplLang.trim() || 'id',
          params: params.length ? params : undefined,
        });
        if (res.error) {
          toast.error(res.error);
        } else {
          toast.success(t('Template message sent!', 'Pesan template berhasil dikirim!'));
          await loadConversations(convStatus);
        }
      }
    } finally {
      setSendingCompose(false);
    }
  };

  const handleLaunchBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    const lines = bcRecipientsRaw
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);

    if (!bcName.trim() || !bcTemplate.trim() || lines.length === 0) {
      toast.error(t('Fill campaign name, template, and at least one recipient.', 'Lengkapi nama kampanye, template, dan minimal 1 penerima.'));
      return;
    }

    const recipients = lines.slice(0, 1000).map((line) => {
      const [rawPhone, ...paramParts] = line.split(',').map((p) => p.trim());
      return {
        to: normalizeE164Phone(rawPhone),
        params: paramParts.filter(Boolean),
      };
    }).filter((r) => r.to.length >= 10);

    if (recipients.length === 0) {
      toast.error(t('No valid phone numbers found in recipients list.', 'Tidak ada nomor telepon valid pada daftar penerima.'));
      return;
    }

    setLaunchingBc(true);
    try {
      const res = await launchWacrmBroadcast({
        name: bcName.trim(),
        templateName: bcTemplate.trim(),
        templateLanguage: bcLang.trim() || 'id',
        recipients,
      });
      if (res.error) {
        toast.error(res.error);
      } else if (res.broadcast) {
        setActiveBroadcast(res.broadcast);
        toast.success(
          t(
            `Broadcast queued (${res.broadcast.accepted ?? res.broadcast.total_recipients} accepted)`,
            `Broadcast diproses (${res.broadcast.accepted ?? res.broadcast.total_recipients} diterima)`,
          ),
        );
      }
    } finally {
      setLaunchingBc(false);
    }
  };

  const handleRefreshBroadcast = async () => {
    const id = activeBroadcast?.broadcast_id || activeBroadcast?.id;
    if (!id) return;
    setPollingBc(true);
    try {
      const res = await getWacrmBroadcast(id);
      if (res.error) {
        toast.error(res.error);
      } else if (res.broadcast) {
        setActiveBroadcast({ ...activeBroadcast, ...res.broadcast });
      }
    } finally {
      setPollingBc(false);
    }
  };

  const tabs: Array<{ id: WaCrmTab; label: string; icon: React.FC<{ size?: number; strokeWidth?: number }> }> = [
    { id: 'inbox', label: t('Shared Inbox', 'Inbox Bersama'), icon: MessageSquare },
    { id: 'contacts', label: t('Contacts', 'Kontak'), icon: Users },
    { id: 'compose', label: t('Quick Send', 'Kirim Cepat'), icon: Send },
    { id: 'broadcast', label: t('Broadcast', 'Broadcast'), icon: Megaphone },
  ];

  return (
    <div className="max-w-7xl mx-auto space-y-5 b2b-fade-in">
      {/* ── Telemetry Header ─────────────────────────────────────────────── */}
      <B2BGlass className="p-5">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div
              className="w-11 h-11 rounded-2xl flex items-center justify-center flex-shrink-0"
              style={{
                background: connected
                  ? 'linear-gradient(135deg, rgba(16,185,129,0.16), rgba(5,150,105,0.24))'
                  : 'linear-gradient(135deg, rgba(24,112,56,0.14), rgba(16,185,129,0.14))',
                border: connected ? '1px solid rgba(16,185,129,0.35)' : '1px solid rgba(24,112,56,0.25)',
              }}
            >
              <MessageSquare size={20} strokeWidth={B2B_ICON_STROKE} className={connected ? 'text-emerald-600' : 'text-emerald-600'} />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base font-black text-slate-900 tracking-tight">
                  {t('WhatsApp CRM Hub', 'WhatsApp CRM Hub')}
                </h2>
                {checking ? (
                  <B2BPill tone="info">
                    <Loader2 size={11} className="animate-spin" /> {t('Checking…', 'Memeriksa…')}
                  </B2BPill>
                ) : connected ? (
                  <B2BPill tone="success">
                    <CheckCircle2 size={11} /> {t('Connected', 'Terhubung')} · {accountName}
                  </B2BPill>
                ) : (
                  <B2BPill tone="warn">
                    <AlertTriangle size={11} /> {configured ? t('Offline / auth error', 'Offline / gagal autentikasi') : t('Setup required', 'Perlu konfigurasi')}
                  </B2BPill>
                )}
              </div>
              <p className="text-xs text-slate-500 mt-1">
                {t(
                  'Self-hosted ArnasDon/wacrm integration routed securely through server-side Supabase Edge Function proxy.',
                  'Integrasi ArnasDon/wacrm self-hosted melalui server-side proxy Supabase Edge Function yang aman (tanpa API key di browser).',
                )}
              </p>
              {connected && scopes.length > 0 && (
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {scopes.map((sc) => (
                    <span
                      key={sc}
                      className="px-2 py-0.5 rounded-md text-2xs font-mono font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200/70"
                    >
                      {sc}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 flex-shrink-0">
            <a
              href={WACRM_FORK_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 transition-colors"
            >
              <span>roollaanndd/wacrm</span>
              <ExternalLink size={12} />
            </a>
            <button
              type="button"
              onClick={() => { void checkConnection(); }}
              disabled={checking}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-black text-white transition-all active:scale-95 disabled:opacity-60"
              style={{ background: 'linear-gradient(115deg, #087a58 0%, #059669 100%)' }}
            >
              <RefreshCw size={13} className={checking ? 'animate-spin' : ''} />
              {t('Test Connection', 'Uji Koneksi')}
            </button>
          </div>
        </div>
      </B2BGlass>

      {/* ── Setup Readiness Card (when not yet connected) ────────────────── */}
      {!checking && !connected && (
        <B2BGlass className="p-6 border border-amber-200/80">
          <div className="flex items-start gap-3 mb-4">
            <div className="w-9 h-9 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center flex-shrink-0">
              <ShieldCheck size={18} className="text-amber-600" />
            </div>
            <div>
              <h3 className="text-sm font-black text-slate-900">
                {t('Connect Your Self-Hosted wacrm Instance', 'Hubungkan Server wacrm Self-Hosted Anda')}
              </h3>
              <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                {connectionError || t(
                  'Configure WACRM_BASE_URL and WACRM_API_KEY in Supabase Secrets to activate live WhatsApp CRM.',
                  'Lengkapi WACRM_BASE_URL dan WACRM_API_KEY di Supabase Secrets untuk mengaktifkan WhatsApp CRM secara live.',
                )}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="p-4 rounded-2xl bg-slate-50/90 border border-slate-200/80 space-y-1.5">
              <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-emerald-600 text-white text-xs font-black">1</span>
              <p className="text-xs font-black text-slate-900">
                {t('Deploy Forked wacrm', 'Deploy Fork wacrm')}
              </p>
              <p className="text-[11px] text-slate-600 leading-relaxed">
                {t(
                  'Deploy roollaanndd/wacrm to Hostinger Managed Node.js or Vercel and connect your Meta WhatsApp Cloud API.',
                  'Deploy repo fork roollaanndd/wacrm ke Hostinger Managed Node.js atau Vercel, lalu sambungkan Meta WhatsApp Cloud API.',
                )}
              </p>
              <a
                href={WACRM_FORK_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-600 hover:underline pt-1"
              >
                {t('Open GitHub Fork', 'Buka Repo Fork')} <ArrowUpRight size={12} />
              </a>
            </div>

            <div className="p-4 rounded-2xl bg-slate-50/90 border border-slate-200/80 space-y-1.5">
              <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-emerald-600 text-white text-xs font-black">2</span>
              <p className="text-xs font-black text-slate-900">
                {t('Create Scoped API Key', 'Buat API Key di wacrm')}
              </p>
              <p className="text-[11px] text-slate-600 leading-relaxed">
                {t(
                  'In wacrm dashboard → Settings → API keys, grant:',
                  'Di dashboard wacrm → Settings → API keys, centang scope:',
                )}
              </p>
              <code className="block text-2xs font-mono bg-white p-2 rounded-lg border border-slate-200 text-slate-700 leading-relaxed">
                contacts:read, contacts:write, messages:send, messages:read, conversations:read, broadcasts:send
              </code>
            </div>

            <div className="p-4 rounded-2xl bg-slate-50/90 border border-slate-200/80 space-y-1.5">
              <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-emerald-600 text-white text-xs font-black">3</span>
              <p className="text-xs font-black text-slate-900">
                {t('Add Supabase Secrets', 'Simpan ke Supabase Secrets')}
              </p>
              <p className="text-[11px] text-slate-600 leading-relaxed">
                {t(
                  'Save server-side secrets in Supabase Dashboard → Edge Functions → Secrets:',
                  'Simpan 2 secret berikut di Supabase → Edge Functions → Secrets (aman, bukan di browser):',
                )}
              </p>
              <code className="block text-2xs font-mono bg-white p-2 rounded-lg border border-slate-200 text-slate-700 leading-relaxed">
                WACRM_BASE_URL=https://crm.domain.com{'\n'}
                WACRM_API_KEY=wacrm_live_...
              </code>
            </div>
          </div>
        </B2BGlass>
      )}

      {/* ── Workspace Navigation Tabs ────────────────────────────────────── */}
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="WA CRM sections">
        {tabs.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(item.id)}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition-all ${
                active
                  ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/20'
                  : 'bg-white/80 text-slate-600 border border-slate-200/80 hover:bg-white'
              }`}
            >
              <Icon size={14} strokeWidth={B2B_ICON_STROKE} />
              {item.label}
            </button>
          );
        })}
      </div>

      {/* ── TAB 1: SHARED INBOX ──────────────────────────────────────────── */}
      {tab === 'inbox' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Conversations sidebar */}
          <B2BGlass className="lg:col-span-5 p-4 flex flex-col gap-3 min-h-[420px]">
            <div className="flex items-center justify-between gap-2">
              <div className="flex gap-1 flex-wrap">
                {(['all', 'open', 'pending', 'closed'] as ConvStatusFilter[]).map((st) => (
                  <button
                    key={st}
                    type="button"
                    aria-pressed={convStatus === st}
                    onClick={() => {
                      setConvStatus(st);
                      if (connected) void loadConversations(st);
                    }}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors ${
                      convStatus === st
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200/80'
                    }`}
                  >
                    {st === 'all'
                      ? t('All', 'Semua')
                      : t(CONV_STATUS_LABEL[st].en, CONV_STATUS_LABEL[st].id)}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => { if (connected) void loadConversations(convStatus); }}
                disabled={!connected || convLoading}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 disabled:opacity-40"
                aria-label={t('Refresh inbox', 'Muat ulang inbox')}
              >
                <RefreshCw size={14} className={convLoading ? 'animate-spin' : ''} />
              </button>
            </div>

            {convLoading ? (
              <div className="flex-1 flex items-center justify-center py-12 text-xs text-slate-400 gap-2">
                <Loader2 size={16} className="animate-spin" /> {t('Loading conversations…', 'Memuat percakapan…')}
              </div>
            ) : conversations.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center py-12 px-4 gap-2">
                <MessageSquare size={26} className="text-slate-300" />
                <p className="text-xs font-bold text-slate-700">
                  {connected ? t('No conversations yet', 'Belum ada percakapan') : t('Waiting for wacrm connection', 'Menunggu koneksi wacrm')}
                </p>
                <p className="text-[11px] text-slate-400 max-w-xs">
                  {connected
                    ? t('Send your first WhatsApp message from Quick Send to open a conversation.', 'Kirim pesan pertama lewat tab Kirim Cepat untuk memulai percakapan.')
                    : t('Once wacrm secrets are saved, shared WhatsApp threads appear here in real time.', 'Setelah secret wacrm diisi, percakapan WhatsApp tim akan tampil otomatis di sini.')}
                </p>
              </div>
            ) : (
              <div className="space-y-2 overflow-y-auto max-h-[420px] pr-1">
                {conversations.map((conv) => {
                  const isSel = conv.id === selectedConvId;
                  return (
                    <button
                      key={conv.id}
                      type="button"
                      onClick={() => setSelectedConvId(conv.id)}
                      className={`w-full text-left p-3 rounded-xl border transition-all ${
                        isSel
                          ? 'bg-emerald-50/90 border-emerald-300 shadow-sm'
                          : 'bg-white/70 border-slate-200/70 hover:bg-white'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-black text-slate-900 truncate">
                          {conv.contact?.name || conv.contact?.phone || conv.contact_id}
                        </span>
                        <span className="text-2xs text-slate-400 flex-shrink-0">
                          {formatTimeShort(conv.last_message_at || conv.created_at)}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 truncate mt-1">
                        {conv.last_message_text || t('No preview available', 'Tidak ada pratinjau pesan')}
                      </p>
                      <div className="flex items-center justify-between mt-2">
                        <span className="text-2xs font-mono text-slate-400">{conv.contact?.phone}</span>
                        <div className="flex items-center gap-1.5">
                          {conv.unread_count > 0 && (
                            <span className="px-1.5 py-0.5 rounded-full bg-emerald-600 text-white text-2xs font-black">
                              {conv.unread_count}
                            </span>
                          )}
                          <B2BPill tone={conv.status === 'open' ? 'success' : conv.status === 'pending' ? 'warn' : 'neutral'}>
                            {statusText(CONV_STATUS_LABEL, conv.status)}
                          </B2BPill>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </B2BGlass>

          {/* Message thread + inline reply */}
          <B2BGlass className="lg:col-span-7 p-4 flex flex-col min-h-[420px]">
            {selectedConv ? (
              <>
                <div className="pb-3 mb-3 border-b border-slate-200/70 flex items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-black text-slate-900">
                      {selectedConv.contact?.name || selectedConv.contact?.phone}
                    </p>
                    <p className="text-[11px] font-mono text-slate-500">
                      {selectedConv.contact?.phone}
                      {selectedConv.contact?.company ? ` · ${selectedConv.contact.company}` : ''}
                    </p>
                  </div>
                  <B2BPill tone={selectedConv.status === 'open' ? 'success' : 'neutral'}>
                    {statusText(CONV_STATUS_LABEL, selectedConv.status)}
                  </B2BPill>
                </div>

                <div className="flex-1 space-y-2.5 overflow-y-auto max-h-[300px] pr-1">
                  {msgLoading ? (
                    <div className="py-12 flex items-center justify-center text-xs text-slate-400 gap-2">
                      <Loader2 size={15} className="animate-spin" /> {t('Loading messages…', 'Memuat pesan…')}
                    </div>
                  ) : messages.length === 0 ? (
                    <p className="py-12 text-center text-xs text-slate-400">
                      {t('No messages in this thread yet.', 'Belum ada pesan di percakapan ini.')}
                    </p>
                  ) : (
                    messages.map((m) => {
                      const isOut = m.direction === 'outbound';
                      return (
                        <div key={m.id} className={`flex ${isOut ? 'justify-end' : 'justify-start'}`}>
                          <div
                            className={`max-w-[80%] rounded-2xl px-3.5 py-2 text-xs leading-relaxed ${
                              isOut
                                ? 'bg-emerald-600 text-white rounded-br-sm'
                                : 'bg-slate-100 text-slate-800 rounded-bl-sm'
                            }`}
                          >
                            <p className="whitespace-pre-wrap break-words">{getMessageText(m)}</p>
                            <div className={`flex items-center justify-end gap-1 mt-1 text-2xs ${isOut ? 'text-emerald-100' : 'text-slate-400'}`}>
                              <span>{formatTimeShort(m.created_at)}</span>
                              {isOut && m.status && <CheckCheck size={11} />}
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                <form onSubmit={handleSendReply} className="mt-3 pt-3 border-t border-slate-200/70 flex gap-2">
                  <input
                    type="text"
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder={t('Write a WhatsApp reply…', 'Tulis balasan WhatsApp…')}
                    disabled={!connected || sendingReply}
                    className="flex-1 px-3.5 py-2.5 rounded-xl text-xs bg-white border border-slate-200 text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                  />
                  <button
                    type="submit"
                    disabled={!connected || sendingReply || !replyText.trim()}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-black text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50"
                  >
                    {sendingReply ? <Loader2 size={13} className="animate-spin" /> : <Send size={13} />}
                    {t('Send', 'Kirim')}
                  </button>
                </form>
              </>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center text-center py-16 gap-2 text-slate-400">
                <Sparkles size={24} className="text-slate-300" />
                <p className="text-xs font-bold text-slate-600">
                  {t('Select a conversation to view history & reply', 'Pilih percakapan untuk melihat riwayat & membalas')}
                </p>
              </div>
            )}
          </B2BGlass>
        </div>
      )}

      {/* ── TAB 2: CONTACTS ──────────────────────────────────────────────── */}
      {tab === 'contacts' && (
        <B2BGlass className="p-5 space-y-4">
          <B2BSectionHeader
            title={t('WhatsApp CRM Contacts', 'Kontak WhatsApp CRM')}
            subtitle={t(
              'Search contacts or sync corporate PICs directly from your SurePath B2B account.',
              'Cari kontak atau sinkronkan PIC perusahaan langsung dari akun B2B SurePath Anda.',
            )}
            action={
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() => { void handleSyncB2BPics(); }}
                  disabled={!connected || syncingPics}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 disabled:opacity-50"
                >
                  {syncingPics ? <Loader2 size={13} className="animate-spin" /> : <UserPlus size={13} />}
                  {t(`Sync B2B PICs (${b2bSyncCandidates.length})`, `Sinkron PIC B2B (${b2bSyncCandidates.length})`)}
                </button>
                <button
                  type="button"
                  onClick={() => setShowAddContact((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-black text-white bg-emerald-600 hover:bg-emerald-700"
                >
                  <Plus size={13} />
                  {t('Add Contact', 'Tambah Kontak')}
                </button>
              </div>
            }
          />

          {showAddContact && (
            <form onSubmit={handleAddContact} className="p-4 rounded-2xl bg-slate-50 border border-slate-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              <input
                type="text"
                required
                value={newContactPhone}
                onChange={(e) => setNewContactPhone(e.target.value)}
                placeholder="No. WA (0812… / +62812…)"
                className="px-3 py-2 rounded-xl text-xs bg-white border border-slate-200 text-slate-900"
              />
              <input
                type="text"
                value={newContactName}
                onChange={(e) => setNewContactName(e.target.value)}
                placeholder={t('Full Name', 'Nama PIC')}
                className="px-3 py-2 rounded-xl text-xs bg-white border border-slate-200 text-slate-900"
              />
              <input
                type="email"
                value={newContactEmail}
                onChange={(e) => setNewContactEmail(e.target.value)}
                placeholder="Email (opsional)"
                className="px-3 py-2 rounded-xl text-xs bg-white border border-slate-200 text-slate-900"
              />
              <input
                type="text"
                value={newContactCompany}
                onChange={(e) => setNewContactCompany(e.target.value)}
                placeholder={t('Company', 'Perusahaan')}
                className="px-3 py-2 rounded-xl text-xs bg-white border border-slate-200 text-slate-900"
              />
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newContactTags}
                  onChange={(e) => setNewContactTags(e.target.value)}
                  placeholder="Tags (koma)"
                  className="flex-1 min-w-0 px-3 py-2 rounded-xl text-xs bg-white border border-slate-200 text-slate-900"
                />
                <button
                  type="submit"
                  disabled={!connected || savingContact}
                  className="px-3.5 py-2 rounded-xl text-xs font-black text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50"
                >
                  {savingContact ? '…' : t('Save', 'Simpan')}
                </button>
              </div>
            </form>
          )}

          <div className="flex gap-2">
            <div className="relative flex-1 max-w-md">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={contactSearch}
                onChange={(e) => setContactSearch(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter' && connected) void loadContacts(contactSearch); }}
                placeholder={t('Search name or phone…', 'Cari nama atau nomor HP…')}
                className="w-full pl-9 pr-3 py-2 rounded-xl text-xs bg-white border border-slate-200 text-slate-900"
              />
            </div>
            <button
              type="button"
              onClick={() => { if (connected) void loadContacts(contactSearch); }}
              disabled={!connected || contactsLoading}
              className="px-3.5 py-2 rounded-xl text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 disabled:opacity-50"
            >
              {t('Search', 'Cari')}
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse b2b-table">
              <thead>
                <tr className="border-b border-slate-200/80 text-[11px] font-black uppercase tracking-wider text-slate-400">
                  <th className="py-2.5 px-3">{t('Name', 'Nama')}</th>
                  <th className="py-2.5 px-3">{t('WhatsApp', 'WhatsApp')}</th>
                  <th className="py-2.5 px-3">{t('Company', 'Perusahaan')}</th>
                  <th className="py-2.5 px-3">{t('Tags', 'Tag')}</th>
                  <th className="py-2.5 px-3 text-right">{t('Action', 'Aksi')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {contactsLoading ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-slate-400">
                      <Loader2 size={15} className="inline animate-spin mr-1.5" />
                      {t('Loading contacts…', 'Memuat kontak…')}
                    </td>
                  </tr>
                ) : contacts.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-slate-400">
                      {connected
                        ? t('No contacts found. Add one or click Sync B2B PICs.', 'Belum ada kontak. Tambah baru atau klik Sinkron PIC B2B.')
                        : t('Connect wacrm to list and sync contacts.', 'Hubungkan wacrm untuk melihat & menyinkronkan kontak.')}
                    </td>
                  </tr>
                ) : (
                  contacts.map((c) => (
                    <tr key={c.id} className="hover:bg-slate-50/80">
                      <td className="py-3 px-3 font-bold text-slate-900">{c.name || '—'}</td>
                      <td className="py-3 px-3 font-mono text-slate-600">{c.phone}</td>
                      <td className="py-3 px-3 text-slate-600">{c.company || '—'}</td>
                      <td className="py-3 px-3">
                        <div className="flex flex-wrap gap-1">
                          {(c.tags ?? []).map((tg) => (
                            <span key={tg.id} className="px-2 py-0.5 rounded-full text-2xs font-bold bg-emerald-50 text-emerald-700">
                              {tg.name}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setComposePhone(c.phone);
                            setComposeName(c.name || '');
                            setTab('compose');
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                        >
                          <Send size={11} /> {t('Message', 'Kirim WA')}
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </B2BGlass>
      )}

      {/* ── TAB 3: QUICK SEND & TEMPLATES ────────────────────────────────── */}
      {tab === 'compose' && (
        <B2BGlass className="p-5 max-w-2xl">
          <B2BSectionHeader
            title={t('Quick Send WhatsApp', 'Kirim Cepat WhatsApp')}
            subtitle={t(
              'Send a direct text message or Meta-approved template (automatic +62 E.164 normalization).',
              'Kirim pesan teks langsung atau template resmi Meta (format +62 otomatis).',
            )}
          />

          <div className="flex gap-2 mb-4">
            <button
              type="button"
              aria-pressed={composeMode === 'text'}
              onClick={() => setComposeMode('text')}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold ${
                composeMode === 'text' ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-600'
              }`}
            >
              {t('Freeform Text', 'Teks Bebas')}
            </button>
            <button
              type="button"
              aria-pressed={composeMode === 'template'}
              onClick={() => setComposeMode('template')}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold ${
                composeMode === 'template' ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-600'
              }`}
            >
              {t('Meta Template', 'Template Meta Resmi')}
            </button>
          </div>

          <form onSubmit={handleQuickSend} className="space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  {t('Recipient Phone (E.164 / 08xx)', 'Nomor WhatsApp Tujuan')}
                </label>
                <input
                  type="text"
                  required
                  value={composePhone}
                  onChange={(e) => setComposePhone(e.target.value)}
                  placeholder="081234567890 atau +6281234567890"
                  className="w-full px-3.5 py-2.5 rounded-xl text-xs bg-white border border-slate-200 text-slate-900 font-mono"
                />
                {composePhone.trim() && (
                  <p className="text-2xs text-emerald-700 font-mono mt-1">
                    E.164 → {normalizeE164Phone(composePhone)}
                  </p>
                )}
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  {t('Contact Name (optional)', 'Nama Kontak (opsional)')}
                </label>
                <input
                  type="text"
                  value={composeName}
                  onChange={(e) => setComposeName(e.target.value)}
                  placeholder="Nama PIC / Tertanggung"
                  className="w-full px-3.5 py-2.5 rounded-xl text-xs bg-white border border-slate-200 text-slate-900"
                />
              </div>
            </div>

            {composeMode === 'text' ? (
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  {t('Message', 'Isi Pesan')}
                </label>
                <textarea
                  rows={4}
                  required
                  value={composeText}
                  onChange={(e) => setComposeText(e.target.value)}
                  placeholder={t('Write your WhatsApp message…', 'Halo Bapak/Ibu, berikut update penawaran asuransi armada dari SurePath…')}
                  className="w-full px-3.5 py-2.5 rounded-xl text-xs bg-white border border-slate-200 text-slate-900"
                />
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex flex-wrap gap-1.5">
                  {TEMPLATE_PRESETS.map((pr) => (
                    <button
                      key={pr.key}
                      type="button"
                      onClick={() => { setTplName(pr.key); setTplLang(pr.language); }}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border ${
                        tplName === pr.key
                          ? 'bg-emerald-50 border-emerald-300 text-emerald-700'
                          : 'bg-white border-slate-200 text-slate-600'
                      }`}
                    >
                      {lang === Language.EN ? pr.labelEn : pr.labelId}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      {t('Meta Template Name', 'Nama Template Meta')}
                    </label>
                    <input
                      type="text"
                      required
                      value={tplName}
                      onChange={(e) => setTplName(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl text-xs font-mono bg-white border border-slate-200 text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      {t('Language Code', 'Kode Bahasa')}
                    </label>
                    <input
                      type="text"
                      value={tplLang}
                      onChange={(e) => setTplLang(e.target.value)}
                      placeholder="id / en_US"
                      className="w-full px-3.5 py-2.5 rounded-xl text-xs font-mono bg-white border border-slate-200 text-slate-900"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    {t('Template Parameters (comma-separated)', 'Parameter Template (pisahkan dengan koma)')}
                  </label>
                  <input
                    type="text"
                    value={tplParamsRaw}
                    onChange={(e) => setTplParamsRaw(e.target.value)}
                    placeholder={TEMPLATE_PRESETS.find((p) => p.key === tplName)?.hint ?? 'Param 1, Param 2'}
                    className="w-full px-3.5 py-2.5 rounded-xl text-xs bg-white border border-slate-200 text-slate-900"
                  />
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={!connected || sendingCompose}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-black text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50"
            >
              {sendingCompose ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
              {t('Send via WhatsApp CRM', 'Kirim via WhatsApp CRM')}
            </button>
          </form>
        </B2BGlass>
      )}

      {/* ── TAB 4: BROADCASTS ────────────────────────────────────────────── */}
      {tab === 'broadcast' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <B2BGlass className="lg:col-span-7 p-5">
            <B2BSectionHeader
              title={t('Fleet Renewal & Notice Broadcast', 'Broadcast Pengingat & Notifikasi Armada')}
              subtitle={t(
                'Send Meta-approved templates up to 1,000 recipients per campaign with per-recipient parameters.',
                'Kirim template Meta resmi hingga 1.000 penerima per kampanye dengan variabel per penerima.',
              )}
            />
            <form onSubmit={handleLaunchBroadcast} className="space-y-3.5">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  {t('Campaign Name', 'Nama Kampanye')}
                </label>
                <input
                  type="text"
                  required
                  value={bcName}
                  onChange={(e) => setBcName(e.target.value)}
                  placeholder="Pengingat Perpanjangan Armada Q4 2026"
                  className="w-full px-3.5 py-2.5 rounded-xl text-xs bg-white border border-slate-200 text-slate-900"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    {t('Meta Template Name', 'Nama Template Meta')}
                  </label>
                  <input
                    type="text"
                    required
                    value={bcTemplate}
                    onChange={(e) => setBcTemplate(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl text-xs font-mono bg-white border border-slate-200 text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    {t('Language', 'Bahasa')}
                  </label>
                  <input
                    type="text"
                    value={bcLang}
                    onChange={(e) => setBcLang(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl text-xs font-mono bg-white border border-slate-200 text-slate-900"
                  />
                </div>
              </div>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-bold text-slate-600">
                    {t('Recipients (one per line: phone, param1, param2)', 'Daftar Penerima (1 baris per nomor: nomor, param1, param2)')}
                  </label>
                  {contacts.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setBcRecipientsRaw(
                          contacts.map((c) => `${c.phone}${c.name ? `, ${c.name}` : ''}`).join('\n'),
                        );
                      }}
                      className="text-[11px] font-bold text-emerald-600 hover:underline"
                    >
                      {t(`Fill from Contacts (${contacts.length})`, `Isi dari Kontak (${contacts.length})`)}
                    </button>
                  )}
                </div>
                <textarea
                  rows={5}
                  required
                  value={bcRecipientsRaw}
                  onChange={(e) => setBcRecipientsRaw(e.target.value)}
                  placeholder={'+6281234567890, PT Maju Jaya, B 1234 ABC\n081298765432, PT Logistik Nusantara, B 9012 XYZ'}
                  className="w-full px-3.5 py-2.5 rounded-xl text-xs font-mono bg-white border border-slate-200 text-slate-900"
                />
              </div>
              <button
                type="submit"
                disabled={!connected || launchingBc}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-black text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50"
              >
                {launchingBc ? <Loader2 size={14} className="animate-spin" /> : <Megaphone size={14} />}
                {t('Launch Broadcast', 'Jalankan Broadcast')}
              </button>
            </form>
          </B2BGlass>

          <B2BGlass className="lg:col-span-5 p-5 flex flex-col justify-between gap-4">
            <div>
              <B2BSectionHeader
                title={t('Delivery Telemetry', 'Status Pengiriman')}
                subtitle={t('Track Meta delivery and read counts in real time.', 'Pantau status terkirim dan terbaca dari Meta.')}
                action={
                  activeBroadcast && (
                    <button
                      type="button"
                      onClick={() => { void handleRefreshBroadcast(); }}
                      disabled={pollingBc}
                      className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
                      aria-label="Refresh broadcast status"
                    >
                      <RefreshCw size={14} className={pollingBc ? 'animate-spin' : ''} />
                    </button>
                  )
                }
              />

              {activeBroadcast ? (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-mono text-slate-500">
                      ID: {activeBroadcast.broadcast_id || activeBroadcast.id}
                    </span>
                    <B2BPill tone={activeBroadcast.status === 'sent' ? 'success' : activeBroadcast.status === 'failed' ? 'danger' : 'info'}>
                      {statusText(BROADCAST_STATUS_LABEL, activeBroadcast.status)}
                    </B2BPill>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/70">
                      <p className="text-2xs font-bold uppercase text-slate-400">{t('Total / Accepted', 'Total / Diterima')}</p>
                      <p className="text-lg font-black font-mono text-slate-900">
                        {activeBroadcast.accepted ?? activeBroadcast.total_recipients} / {activeBroadcast.total_recipients}
                      </p>
                    </div>
                    <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200/70">
                      <p className="text-2xs font-bold uppercase text-emerald-700">{t('Delivered / Read', 'Terkirim / Dibaca')}</p>
                      <p className="text-lg font-black font-mono text-emerald-700">
                        {activeBroadcast.delivered_count ?? activeBroadcast.sent_count ?? 0} / {activeBroadcast.read_count ?? 0}
                      </p>
                    </div>
                  </div>
                  {(activeBroadcast.rejected || activeBroadcast.duplicates || activeBroadcast.failed_count) ? (
                    <p className="text-[11px] text-amber-700">
                      Rejected: {activeBroadcast.rejected ?? 0} · Duplicates: {activeBroadcast.duplicates ?? 0} · Failed: {activeBroadcast.failed_count ?? 0}
                    </p>
                  ) : null}
                </div>
              ) : (
                <div className="py-12 text-center space-y-2 text-slate-400">
                  <Radio size={24} className="mx-auto text-slate-300" />
                  <p className="text-xs font-bold text-slate-600">
                    {t('No active broadcast in this session', 'Belum ada broadcast aktif di sesi ini')}
                  </p>
                  <p className="text-[11px]">
                    {t('Launch a campaign on the left to inspect live delivery & read counts.', 'Jalankan kampanye di sebelah kiri untuk memantau status terkirim & terbaca.')}
                  </p>
                </div>
              )}
            </div>

            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/70 flex items-center gap-2 text-[11px] text-slate-500">
              <Clock size={13} className="text-emerald-500 flex-shrink-0" />
              <span>
                {t(
                  'Rate limit: 300 proxy req/hour per user · Max 1,000 recipients per broadcast.',
                  'Batas aman: 300 permintaan/jam per akun · Maksimal 1.000 penerima per broadcast.',
                )}
              </span>
            </div>
          </B2BGlass>
        </div>
      )}
    </div>
  );
};

export default B2BWaCrm;
