// components/admin/AdminWaCrmView.tsx — Admin WA CRM & Automation Command Center.
//
// Gives SurePath Admins unified control over:
//   1. Event-driven WA notification automation for Agents & Customers
//      (stored in sp_website_config['wacrm_automation_rules'], enforced by send-whatsapp).
//   2. Audience Sync & Targeted Meta Template Broadcasts to Agents, Customers, and B2B Clients.
//   3. Shared Inbox powered by self-hosted ArnasDon/wacrm via server-side wacrm-proxy.
//   4. Live audit log of automated deliveries from sp_wa_logs.

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bot, CheckCircle2, AlertTriangle, RefreshCw, ExternalLink, Send,
  Users, Megaphone, MessageSquare, ClipboardList, Save, Loader2,
  Power, UserPlus, CheckCheck, Radio, ShieldCheck,
} from 'lucide-react';
import { callGateway } from '../../services/db';
import type { SpUser } from '../../services/dbTypes';
import {
  verifyWacrmKey,
  listWacrmConversations,
  listWacrmConversationMessages,
  upsertWacrmContact,
  sendWacrmMessage,
  launchWacrmBroadcast,
  getWacrmBroadcast,
  normalizeE164Phone,
  type WacrmConversation,
  type WacrmMessage,
  type WacrmBroadcast,
} from '../../services/wacrmService';
import {
  WA_AUTOMATION_EVENTS,
  DEFAULT_WA_AUTOMATION_CONFIG,
  fetchWaAutomationConfig,
  saveWaAutomationConfig,
  listAdminWaLogs,
  sendAdminDirectWhatsApp,
  type WaAutomationConfig,
  type WaAutomationEventKey,
  type SpWaLogRow,
} from '../../services/waAutomation';
import { useToast } from '../ui';

type AdminWaTab = 'automation' | 'audience' | 'inbox' | 'logs';
type AudienceSegment = 'AGENTS_ACTIVE' | 'AGENTS_PENDING' | 'CUSTOMERS' | 'B2B_CLIENTS';

const WACRM_FORK_URL = 'https://github.com/roollaanndd/wacrm';

function formatTime(iso?: string): string {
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

function getMsgText(m: WacrmMessage): string {
  return m.content_text || m.text || m.body || (m.type ? `[${m.type}]` : '—');
}

const AdminWaCrmView: React.FC = () => {
  const toast = useToast();
  const [tab, setTab] = useState<AdminWaTab>('automation');

  // Connection state
  const [checking, setChecking] = useState(true);
  const [connected, setConnected] = useState(false);
  const [accountName, setAccountName] = useState('');
  const [scopes, setScopes] = useState<string[]>([]);
  const [connError, setConnError] = useState('');

  // Automation rules
  const [config, setConfig] = useState<WaAutomationConfig>(DEFAULT_WA_AUTOMATION_CONFIG);
  const [loadingCfg, setLoadingCfg] = useState(true);
  const [savingCfg, setSavingCfg] = useState(false);

  // Direct test WA
  const [testPhone, setTestPhone] = useState('');
  const [testMsg, setTestMsg] = useState('Halo dari SurePath Admin! Ini adalah uji notifikasi otomatis WA CRM.');
  const [sendingTest, setSendingTest] = useState(false);

  // Audience sync & broadcast
  const [segment, setSegment] = useState<AudienceSegment>('AGENTS_ACTIVE');
  const [audienceUsers, setAudienceUsers] = useState<SpUser[]>([]);
  const [loadingAudience, setLoadingAudience] = useState(false);
  const [syncingAudience, setSyncingAudience] = useState(false);
  const [bcName, setBcName] = useState('');
  const [bcTemplate, setBcTemplate] = useState('agent_announcement');
  const [bcLang, setBcLang] = useState('id');
  const [launchingBc, setLaunchingBc] = useState(false);
  const [activeBc, setActiveBc] = useState<WacrmBroadcast | null>(null);
  const [pollingBc, setPollingBc] = useState(false);

  // Inbox
  const [conversations, setConversations] = useState<WacrmConversation[]>([]);
  const [convLoading, setConvLoading] = useState(false);
  const [selectedConvId, setSelectedConvId] = useState<string | null>(null);
  const [messages, setMessages] = useState<WacrmMessage[]>([]);
  const [msgLoading, setMsgLoading] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [sendingReply, setSendingReply] = useState(false);

  // Logs
  const [logs, setLogs] = useState<SpWaLogRow[]>([]);
  const [loadingLogs, setLoadingLogs] = useState(false);

  const selectedConv = useMemo(
    () => conversations.find((c) => c.id === selectedConvId) ?? null,
    [conversations, selectedConvId],
  );

  const reachableAudience = useMemo(
    () => audienceUsers.filter((u) => normalizeE164Phone(String(u.phone ?? '')).length >= 10),
    [audienceUsers],
  );

  const checkConnection = useCallback(async () => {
    setChecking(true);
    setConnError('');
    try {
      const res = await verifyWacrmKey();
      if (res.ok) {
        setConnected(true);
        setAccountName(res.account?.name ?? 'SurePath WA CRM');
        setScopes(res.scopes ?? []);
      } else {
        setConnected(false);
        setConnError(res.error ?? '');
      }
    } finally {
      setChecking(false);
    }
  }, []);

  const loadConfig = useCallback(async () => {
    setLoadingCfg(true);
    try {
      const cfg = await fetchWaAutomationConfig();
      setConfig(cfg);
    } finally {
      setLoadingCfg(false);
    }
  }, []);

  const loadLogs = useCallback(async () => {
    setLoadingLogs(true);
    try {
      const rows = await listAdminWaLogs(60);
      setLogs(rows);
    } finally {
      setLoadingLogs(false);
    }
  }, []);

  const loadAudience = useCallback(async (seg: AudienceSegment) => {
    setLoadingAudience(true);
    try {
      const role =
        seg === 'CUSTOMERS' ? 'CUSTOMER' : seg === 'B2B_CLIENTS' ? 'B2B_CLIENT' : 'AGENT';
      const { data, error } = await callGateway('admin_list_users', { role, limit: 500 });
      if (error || !Array.isArray(data)) {
        setAudienceUsers([]);
        return;
      }
      const rows = data as SpUser[];
      if (seg === 'AGENTS_ACTIVE') {
        setAudienceUsers(rows.filter((u) => u.verified !== false));
      } else if (seg === 'AGENTS_PENDING') {
        setAudienceUsers(rows.filter((u) => u.verified === false));
      } else {
        setAudienceUsers(rows);
      }
    } finally {
      setLoadingAudience(false);
    }
  }, []);

  const loadInbox = useCallback(async () => {
    if (!connected) return;
    setConvLoading(true);
    try {
      const res = await listWacrmConversations({ limit: 40 });
      if (!res.error) {
        setConversations(res.conversations);
        if (res.conversations.length > 0 && !selectedConvId) {
          setSelectedConvId(res.conversations[0].id);
        }
      }
    } finally {
      setConvLoading(false);
    }
  }, [connected, selectedConvId]);

  useEffect(() => {
    void checkConnection();
    void loadConfig();
    void loadLogs();
  }, [checkConnection, loadConfig, loadLogs]);

  useEffect(() => {
    if (tab === 'audience') void loadAudience(segment);
    if (tab === 'inbox' && connected) void loadInbox();
    if (tab === 'logs') void loadLogs();
  }, [tab, segment, connected, loadAudience, loadInbox, loadLogs]);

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

  const handleToggleRule = (key: WaAutomationEventKey) => {
    setConfig((prev) => ({
      ...prev,
      rules: {
        ...prev.rules,
        [key]: { ...prev.rules[key], enabled: !prev.rules[key].enabled },
      },
    }));
  };

  const handleRuleField = (key: WaAutomationEventKey, field: 'templateName' | 'templateLanguage', val: string) => {
    setConfig((prev) => ({
      ...prev,
      rules: {
        ...prev.rules,
        [key]: { ...prev.rules[key], [field]: val },
      },
    }));
  };

  const handleSaveAutomation = async () => {
    setSavingCfg(true);
    try {
      const res = await saveWaAutomationConfig(config);
      if (res.ok) {
        toast.success('Konfigurasi otomasi notifikasi WA tersimpan.');
      } else {
        toast.error(res.error ?? 'Gagal menyimpan konfigurasi.');
      }
    } finally {
      setSavingCfg(false);
    }
  };

  const handleSendTest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!testPhone.trim() || !testMsg.trim()) return;
    setSendingTest(true);
    try {
      const res = await sendAdminDirectWhatsApp({
        phone: testPhone,
        message: testMsg,
        event_type: 'ADMIN_DIRECT',
      });
      if (res.ok) {
        toast.success(`Tes WA terkirim via ${res.provider ?? 'server'}!`);
        void loadLogs();
      } else {
        toast.error(res.error ?? 'Gagal mengirim tes WA.');
      }
    } finally {
      setSendingTest(false);
    }
  };

  const handleSyncSegmentToWacrm = async () => {
    if (reachableAudience.length === 0) {
      toast.info('Tidak ada akun dengan nomor WA valid pada segmen ini.');
      return;
    }
    setSyncingAudience(true);
    const tag =
      segment === 'CUSTOMERS'
        ? 'SurePath-Customer'
        : segment === 'B2B_CLIENTS'
          ? 'SurePath-B2B'
          : segment === 'AGENTS_PENDING'
            ? 'SurePath-Agent-Pending'
            : 'SurePath-Agent';
    let okCount = 0;
    try {
      for (const u of reachableAudience.slice(0, 100)) {
        const res = await upsertWacrmContact({
          phone: String(u.phone ?? ''),
          name: u.name || u.email,
          email: u.email,
          company: u.company_name || undefined,
          tags: [tag, ...(u.tier ? [`Tier-${u.tier}`] : [])],
        });
        if (!res.error) okCount += 1;
      }
      toast.success(`Sinkron selesai: ${okCount}/${Math.min(reachableAudience.length, 100)} kontak masuk ke wacrm.`);
    } finally {
      setSyncingAudience(false);
    }
  };

  const handleLaunchSegmentBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bcName.trim() || !bcTemplate.trim() || reachableAudience.length === 0) {
      toast.error('Lengkapi nama kampanye, template Meta, dan pastikan segmen memiliki nomor WA.');
      return;
    }
    setLaunchingBc(true);
    try {
      const recipients = reachableAudience.slice(0, 1000).map((u) => ({
        to: normalizeE164Phone(String(u.phone ?? '')),
        params: [u.name || 'Mitra/Nasabah SurePath'],
      }));
      const res = await launchWacrmBroadcast({
        name: bcName.trim(),
        templateName: bcTemplate.trim(),
        templateLanguage: bcLang.trim() || 'id',
        recipients,
      });
      if (res.error) {
        toast.error(res.error);
      } else if (res.broadcast) {
        setActiveBc(res.broadcast);
        toast.success(`Broadcast dikirim ke ${res.broadcast.accepted ?? recipients.length} penerima!`);
      }
    } finally {
      setLaunchingBc(false);
    }
  };

  const handlePollBroadcast = async () => {
    const id = activeBc?.broadcast_id || activeBc?.id;
    if (!id) return;
    setPollingBc(true);
    try {
      const res = await getWacrmBroadcast(id);
      if (res.broadcast) setActiveBc({ ...activeBc, ...res.broadcast });
    } finally {
      setPollingBc(false);
    }
  };

  const handleReply = async (e: React.FormEvent) => {
    e.preventDefault();
    const phone = selectedConv?.contact?.phone;
    if (!phone || !replyText.trim()) return;
    setSendingReply(true);
    try {
      const res = await sendWacrmMessage({ to: phone, text: replyText.trim(), name: selectedConv?.contact?.name });
      if (res.error) {
        toast.error(res.error);
      } else {
        setReplyText('');
        toast.success('Balasan terkirim ke WhatsApp.');
        if (selectedConvId) {
          const refreshed = await listWacrmConversationMessages(selectedConvId, { limit: 40 });
          setMessages([...refreshed.messages].reverse());
        }
      }
    } finally {
      setSendingReply(false);
    }
  };

  const tabItems: Array<{ id: AdminWaTab; label: string; icon: typeof Bot }> = [
    { id: 'automation', label: 'Otomasi Event', icon: Bot },
    { id: 'audience', label: 'Sinkron & Broadcast Agen/Nasabah', icon: Megaphone },
    { id: 'inbox', label: 'Shared Inbox', icon: MessageSquare },
    { id: 'logs', label: 'Log Pengiriman', icon: ClipboardList },
  ];

  return (
    <div className="space-y-5 pb-10">
      {/* ── Status Header ────────────────────────────────────────────────── */}
      <div className="rounded-2xl border border-ds-border bg-ds-card p-5 shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-emerald-500/12 border border-emerald-500/25 flex items-center justify-center flex-shrink-0">
              <MessageSquare size={20} className="text-emerald-600 dark:text-emerald-400" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base font-black text-ds-ink">WA CRM & Otomasi Notifikasi</h2>
                {checking ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-sky-500/10 text-sky-600">
                    <Loader2 size={11} className="animate-spin" /> Memeriksa…
                  </span>
                ) : connected ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-500/12 text-emerald-700 dark:text-emerald-300">
                    <CheckCircle2 size={11} /> Terhubung · {accountName}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300">
                    <AlertTriangle size={11} /> wacrm Belum Terhubung (Fallback Fonnte Siap)
                  </span>
                )}
              </div>
              <p className="text-xs text-ds-ink2 mt-1 max-w-2xl">
                Kendali terpusat notifikasi otomatis SurePath (Pembayaran Premi, Polis Terbit, Verifikasi Agen, Pencairan Komisi) melalui <span className="font-mono font-semibold">wacrm</span> + broadcast tertarget ke seluruh Agen & Nasabah.
              </p>
              {connected && scopes.length > 0 && (
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {scopes.map((s) => (
                    <span key={s} className="px-2 py-0.5 rounded text-[11px] font-mono bg-emerald-500/10 text-emerald-700 dark:text-emerald-300">
                      {s}
                    </span>
                  ))}
                </div>
              )}
              {!checking && !connected && connError && (
                <p className="text-[11px] text-amber-700 dark:text-amber-300 mt-1.5">{connError}</p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 flex-shrink-0">
            <a
              href={WACRM_FORK_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border border-ds-border bg-ds-card2 text-ds-ink hover:opacity-90"
            >
              roollaanndd/wacrm <ExternalLink size={12} />
            </a>
            <button
              type="button"
              onClick={() => { void checkConnection(); }}
              disabled={checking}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-black bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              <RefreshCw size={13} className={checking ? 'animate-spin' : ''} /> Uji Koneksi
            </button>
          </div>
        </div>
      </div>

      {/* ── Navigation Tabs ──────────────────────────────────────────────── */}
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Tab WA CRM Admin">
        {tabItems.map((item) => {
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
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'bg-ds-card border border-ds-border text-ds-ink2 hover:text-ds-ink'
              }`}
            >
              <Icon size={14} /> {item.label}
            </button>
          );
        })}
      </div>

      {/* ── TAB 1: EVENT AUTOMATION ──────────────────────────────────────── */}
      {tab === 'automation' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
          <div className="xl:col-span-8 rounded-2xl border border-ds-border bg-ds-card p-5 space-y-4">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div>
                <h3 className="text-sm font-black text-ds-ink">Aturan Otomasi Notifikasi WA</h3>
                <p className="text-xs text-ds-ink2 mt-0.5">
                  Setiap event yang aktif otomatis mengirim WhatsApp via <span className="font-mono">send-whatsapp</span> (prioritas <span className="font-mono">wacrm</span>, fallback Fonnte).
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  role="switch"
                  aria-checked={config.globalEnabled}
                  onClick={() => setConfig((p) => ({ ...p, globalEnabled: !p.globalEnabled }))}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-black border transition-colors ${
                    config.globalEnabled
                      ? 'bg-emerald-500/12 border-emerald-500/35 text-emerald-700 dark:text-emerald-300'
                      : 'bg-rose-500/10 border-rose-500/30 text-rose-700 dark:text-rose-300'
                  }`}
                >
                  <Power size={13} />
                  {config.globalEnabled ? 'Otomasi Global: AKTIF' : 'Otomasi Global: DIJEDA'}
                </button>
                <button
                  type="button"
                  onClick={() => { void handleSaveAutomation(); }}
                  disabled={savingCfg || loadingCfg}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-black bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  {savingCfg ? <Loader2 size={13} className="animate-spin" /> : <Save size={13} />}
                  Simpan Aturan
                </button>
              </div>
            </div>

            {loadingCfg ? (
              <div className="py-12 text-center text-xs text-ds-ink3">
                <Loader2 size={16} className="inline animate-spin mr-1.5" /> Memuat konfigurasi…
              </div>
            ) : (
              <div className="space-y-3">
                {WA_AUTOMATION_EVENTS.map((ev) => {
                  const rule = config.rules[ev.key] ?? DEFAULT_WA_AUTOMATION_CONFIG.rules[ev.key];
                  return (
                    <div
                      key={ev.key}
                      className="p-4 rounded-xl border border-ds-border bg-ds-card2/50 flex flex-col gap-3"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-xs font-black text-ds-ink">{ev.title}</span>
                            <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-indigo-500/10 text-indigo-700 dark:text-indigo-300">
                              {ev.audience}
                            </span>
                            <span className="font-mono text-[11px] text-ds-ink3">{ev.key}</span>
                          </div>
                          <p className="text-[11px] text-ds-ink2 mt-0.5">{ev.trigger}</p>
                        </div>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={rule.enabled}
                          aria-label={`Aktifkan ${ev.title}`}
                          onClick={() => handleToggleRule(ev.key)}
                          className={`px-3 py-1 rounded-full text-[11px] font-black transition-colors flex-shrink-0 ${
                            rule.enabled
                              ? 'bg-emerald-600 text-white'
                              : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          {rule.enabled ? 'Aktif' : 'Nonaktif'}
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        <div className="sm:col-span-2">
                          <label className="block text-[11px] font-bold text-ds-ink3 mb-1">
                            Nama Template Meta (opsional — kosongkan untuk kirim teks langsung)
                          </label>
                          <input
                            type="text"
                            value={rule.templateName}
                            onChange={(e) => handleRuleField(ev.key, 'templateName', e.target.value)}
                            placeholder={ev.defaultTemplate}
                            className="w-full px-3 py-1.5 rounded-lg text-xs font-mono bg-ds-card border border-ds-border text-ds-ink"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-ds-ink3 mb-1">Bahasa Template</label>
                          <input
                            type="text"
                            value={rule.templateLanguage}
                            onChange={(e) => handleRuleField(ev.key, 'templateLanguage', e.target.value)}
                            placeholder="id / en_US"
                            className="w-full px-3 py-1.5 rounded-lg text-xs font-mono bg-ds-card border border-ds-border text-ds-ink"
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Direct Test Sender */}
          <div className="xl:col-span-4 space-y-4">
            <div className="rounded-2xl border border-ds-border bg-ds-card p-5 space-y-3.5">
              <div className="flex items-center gap-2">
                <ShieldCheck size={16} className="text-emerald-600" />
                <h3 className="text-sm font-black text-ds-ink">Uji Kirim Notifikasi WA</h3>
              </div>
              <p className="text-xs text-ds-ink2">
                Kirim pesan percobaan lewat jalur server <span className="font-mono">send-whatsapp</span> untuk memastikan koneksi <span className="font-mono">wacrm</span> / Fonnte berjalan normal.
              </p>
              <form onSubmit={handleSendTest} className="space-y-3">
                <div>
                  <label className="block text-[11px] font-bold text-ds-ink2 mb-1">Nomor WhatsApp Tujuan</label>
                  <input
                    type="text"
                    required
                    value={testPhone}
                    onChange={(e) => setTestPhone(e.target.value)}
                    placeholder="081234567890 atau +62812…"
                    className="w-full px-3 py-2 rounded-xl text-xs font-mono bg-ds-card2 border border-ds-border text-ds-ink"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-ds-ink2 mb-1">Pesan Uji</label>
                  <textarea
                    rows={4}
                    required
                    value={testMsg}
                    onChange={(e) => setTestMsg(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl text-xs bg-ds-card2 border border-ds-border text-ds-ink"
                  />
                </div>
                <button
                  type="submit"
                  disabled={sendingTest}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-black bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  {sendingTest ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
                  Kirim Tes WA Sekarang
                </button>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* ── TAB 2: AUDIENCE SYNC & TARGETED BROADCAST ────────────────────── */}
      {tab === 'audience' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
          <div className="xl:col-span-7 rounded-2xl border border-ds-border bg-ds-card p-5 space-y-4">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div>
                <h3 className="text-sm font-black text-ds-ink">Segmen Agen, Nasabah & Klien B2B</h3>
                <p className="text-xs text-ds-ink2 mt-0.5">
                  Sinkronkan kontak ke <span className="font-mono">wacrm</span> atau kirim broadcast template Meta langsung ke segmen terpilih.
                </p>
              </div>
              <button
                type="button"
                onClick={() => { void handleSyncSegmentToWacrm(); }}
                disabled={!connected || syncingAudience || reachableAudience.length === 0}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-black bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                {syncingAudience ? <Loader2 size={13} className="animate-spin" /> : <UserPlus size={13} />}
                Sinkron ke wacrm ({Math.min(reachableAudience.length, 100)})
              </button>
            </div>

            <div className="flex flex-wrap gap-2">
              {([
                { id: 'AGENTS_ACTIVE', label: 'Agen Aktif' },
                { id: 'AGENTS_PENDING', label: 'Agen Pending' },
                { id: 'CUSTOMERS', label: 'Nasabah' },
                { id: 'B2B_CLIENTS', label: 'Klien B2B' },
              ] as const).map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setSegment(s.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border ${
                    segment === s.id
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : 'bg-ds-card2 text-ds-ink2 border-ds-border'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>

            <div className="p-3 rounded-xl bg-ds-card2/60 border border-ds-border flex items-center justify-between text-xs">
              <span className="flex items-center gap-2 text-ds-ink2">
                <Users size={14} className="text-emerald-600" />
                {loadingAudience
                  ? 'Memuat daftar akun…'
                  : `${reachableAudience.length} dari ${audienceUsers.length} akun memiliki nomor WA valid`}
              </span>
              <span className="font-mono text-[11px] text-ds-ink3">Maks 1.000/broadcast</span>
            </div>

            <form onSubmit={handleLaunchSegmentBroadcast} className="space-y-3 pt-1">
              <div>
                <label className="block text-[11px] font-bold text-ds-ink2 mb-1">Nama Kampanye Broadcast</label>
                <input
                  type="text"
                  required
                  value={bcName}
                  onChange={(e) => setBcName(e.target.value)}
                  placeholder="Promo Komisi Agen Q4 2026 / Pengingat Polis"
                  className="w-full px-3.5 py-2.5 rounded-xl text-xs bg-ds-card2 border border-ds-border text-ds-ink"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-bold text-ds-ink2 mb-1">Nama Template Meta Resmi</label>
                  <input
                    type="text"
                    required
                    value={bcTemplate}
                    onChange={(e) => setBcTemplate(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl text-xs font-mono bg-ds-card2 border border-ds-border text-ds-ink"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-ds-ink2 mb-1">Kode Bahasa</label>
                  <input
                    type="text"
                    value={bcLang}
                    onChange={(e) => setBcLang(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl text-xs font-mono bg-ds-card2 border border-ds-border text-ds-ink"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={!connected || launchingBc || reachableAudience.length === 0}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-black bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                {launchingBc ? <Loader2 size={14} className="animate-spin" /> : <Megaphone size={14} />}
                Kirim Broadcast ke {reachableAudience.length} Penerima
              </button>
            </form>
          </div>

          <div className="xl:col-span-5 rounded-2xl border border-ds-border bg-ds-card p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-black text-ds-ink">Telemetri Broadcast</h3>
              {activeBc && (
                <button
                  type="button"
                  onClick={() => { void handlePollBroadcast(); }}
                  disabled={pollingBc}
                  className="p-1.5 rounded-lg border border-ds-border text-ds-ink2 hover:text-ds-ink"
                  aria-label="Segarkan status broadcast"
                >
                  <RefreshCw size={13} className={pollingBc ? 'animate-spin' : ''} />
                </button>
              )}
            </div>
            {activeBc ? (
              <div className="space-y-3">
                <p className="text-xs font-mono text-ds-ink2">ID: {activeBc.broadcast_id || activeBc.id}</p>
                <div className="grid grid-cols-2 gap-3">
                  <div className="p-3 rounded-xl bg-ds-card2 border border-ds-border">
                    <p className="text-[11px] font-bold uppercase text-ds-ink3">Diterima / Total</p>
                    <p className="text-lg font-black font-mono text-ds-ink">
                      {activeBc.accepted ?? activeBc.total_recipients} / {activeBc.total_recipients}
                    </p>
                  </div>
                  <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/25">
                    <p className="text-[11px] font-bold uppercase text-emerald-700 dark:text-emerald-300">Terkirim / Dibaca</p>
                    <p className="text-lg font-black font-mono text-emerald-700 dark:text-emerald-300">
                      {activeBc.delivered_count ?? activeBc.sent_count ?? 0} / {activeBc.read_count ?? 0}
                    </p>
                  </div>
                </div>
              </div>
            ) : (
              <div className="py-12 text-center space-y-2 text-ds-ink3">
                <Radio size={24} className="mx-auto opacity-50" />
                <p className="text-xs font-bold text-ds-ink2">Belum ada broadcast dijalankan di sesi ini</p>
                <p className="text-2xs">Pilih segmen Agen atau Nasabah, lalu pilih Kirim Broadcast. Jumlah pesan terkirim, sampai dan dibaca tampil di sini.</p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── TAB 3: SHARED INBOX ──────────────────────────────────────────── */}
      {tab === 'inbox' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-5 rounded-2xl border border-ds-border bg-ds-card p-4 space-y-3 min-h-[380px]">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-black uppercase tracking-wider text-ds-ink3">Percakapan Masuk</h3>
              <button
                type="button"
                onClick={() => { void loadInbox(); }}
                disabled={!connected || convLoading}
                className="p-1.5 rounded-lg border border-ds-border text-ds-ink2 disabled:opacity-40"
              >
                <RefreshCw size={13} className={convLoading ? 'animate-spin' : ''} />
              </button>
            </div>
            {conversations.length === 0 ? (
              <div className="py-16 text-center text-xs text-ds-ink3">
                {connected ? 'Belum ada percakapan di wacrm.' : 'Hubungkan wacrm di Supabase Secrets untuk membuka Shared Inbox.'}
              </div>
            ) : (
              <div className="space-y-2 max-h-[360px] overflow-y-auto">
                {conversations.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setSelectedConvId(c.id)}
                    className={`w-full text-left p-3 rounded-xl border transition-all ${
                      c.id === selectedConvId
                        ? 'bg-emerald-500/10 border-emerald-500/40'
                        : 'bg-ds-card2/50 border-ds-border hover:bg-ds-card2'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-black text-ds-ink truncate">{c.contact?.name || c.contact?.phone || c.contact_id}</span>
                      <span className="text-[11px] text-ds-ink3">{formatTime(c.last_message_at || c.created_at)}</span>
                    </div>
                    <p className="text-[11px] text-ds-ink2 truncate mt-1">{c.last_message_text || '—'}</p>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="lg:col-span-7 rounded-2xl border border-ds-border bg-ds-card p-4 flex flex-col min-h-[380px]">
            {selectedConv ? (
              <>
                <div className="pb-3 mb-3 border-b border-ds-border">
                  <p className="text-sm font-black text-ds-ink">{selectedConv.contact?.name || selectedConv.contact?.phone}</p>
                  <p className="text-[11px] font-mono text-ds-ink3">{selectedConv.contact?.phone}</p>
                </div>
                <div className="flex-1 space-y-2 overflow-y-auto max-h-[260px]">
                  {msgLoading ? (
                    <div className="py-12 text-center text-xs text-ds-ink3">Memuat pesan…</div>
                  ) : (
                    messages.map((m) => (
                      <div key={m.id} className={`flex ${m.direction === 'outbound' ? 'justify-end' : 'justify-start'}`}>
                        <div
                          className={`max-w-[80%] rounded-2xl px-3.5 py-2 text-xs ${
                            m.direction === 'outbound'
                              ? 'bg-emerald-600 text-white rounded-br-sm'
                              : 'bg-ds-card2 text-ds-ink rounded-bl-sm'
                          }`}
                        >
                          <p className="whitespace-pre-wrap break-words">{getMsgText(m)}</p>
                          <span className="flex items-center justify-end gap-1 mt-1 text-[11px] opacity-75">
                            {formatTime(m.created_at)} {m.direction === 'outbound' && <CheckCheck size={11} />}
                          </span>
                        </div>
                      </div>
                    ))
                  )}
                </div>
                <form onSubmit={handleReply} className="mt-3 pt-3 border-t border-ds-border flex gap-2">
                  <input
                    type="text"
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder="Tulis balasan WhatsApp…"
                    className="flex-1 px-3.5 py-2 rounded-xl text-xs bg-ds-card2 border border-ds-border text-ds-ink"
                  />
                  <button
                    type="submit"
                    disabled={!connected || sendingReply || !replyText.trim()}
                    className="px-4 py-2 rounded-xl text-xs font-black bg-emerald-600 text-white disabled:opacity-50"
                  >
                    Kirim
                  </button>
                </form>
              </>
            ) : (
              <div className="flex-1 flex items-center justify-center text-xs text-ds-ink3">
                Pilih percakapan untuk membaca riwayat & membalas langsung.
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── TAB 4: AUDIT LOGS (sp_wa_logs) ───────────────────────────────── */}
      {tab === 'logs' && (
        <div className="rounded-2xl border border-ds-border bg-ds-card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-black text-ds-ink">Log Pengiriman Notifikasi Otomatis</h3>
              <p className="text-xs text-ds-ink2">Riwayat 60 pengiriman terakhir dari tabel <span className="font-mono">sp_wa_logs</span>.</p>
            </div>
            <button
              type="button"
              onClick={() => { void loadLogs(); }}
              disabled={loadingLogs}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border border-ds-border bg-ds-card2 text-ds-ink"
            >
              <RefreshCw size={13} className={loadingLogs ? 'animate-spin' : ''} /> Segarkan
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-ds-border text-[11px] font-black uppercase text-ds-ink3">
                  <th className="py-2.5 px-3">Waktu</th>
                  <th className="py-2.5 px-3">Event</th>
                  <th className="py-2.5 px-3">Tujuan</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3">Ringkasan Pesan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ds-border/60">
                {logs.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-ds-ink3">
                      {loadingLogs ? 'Memuat log…' : 'Belum ada riwayat pengiriman WA.'}
                    </td>
                  </tr>
                ) : (
                  logs.map((row) => (
                    <tr key={row.id}>
                      <td className="py-2.5 px-3 whitespace-nowrap text-ds-ink2">{formatTime(row.sent_at)}</td>
                      <td className="py-2.5 px-3 font-mono text-[11px] text-ds-ink">{row.event_type}</td>
                      <td className="py-2.5 px-3 font-mono text-ds-ink2">+{row.phone}</td>
                      <td className="py-2.5 px-3">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11px] font-black ${
                            row.status === 'SENT'
                              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                              : row.status === 'SKIPPED'
                                ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                                : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                          }`}
                        >
                          {row.status}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-ds-ink2 max-w-md truncate">{row.message}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminWaCrmView;
