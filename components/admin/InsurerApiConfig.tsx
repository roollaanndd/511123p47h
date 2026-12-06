import React, { useState, useEffect, useCallback } from 'react';
import { Plug, Save, Loader2, ShieldCheck, KeyRound, Copy, Check, ExternalLink } from 'lucide-react';
import { callGateway } from '../../services/supabaseService';
import { useToast } from '../ui';

interface ApiConfig {
  endpoint_url: string | null;
  is_active: boolean | null;
  partner_key_prefix?: string | null;
  partner_key_rotated_at?: string | null;
}

const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL as string) || 'https://uyjgeteelnswphyzkjwi.supabase.co';
const PARTNER_API_BASE = `${SUPABASE_URL.replace(/\/+$/, '')}/functions/v1/insurer-partner-api`;

/**
 * Manajemen Integrasi API 2-Arah Insurer:
 *  1. Outbound (SurePath → Insurer): endpoint_url, api_key, webhook_secret (write-only).
 *  2. Inbound (Insurer → SurePath Partner API Link): per-insurer Bearer API key
 *     (`sp_ins_live_...`) yang hanya disimpan hash SHA-256-nya di server + OpenAPI spec.
 */
const InsurerApiConfig: React.FC<{ insurerId: string }> = ({ insurerId }) => {
  const toast = useToast();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [rotatingKey, setRotatingKey] = useState(false);
  const [endpointUrl, setEndpointUrl] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [webhookSecret, setWebhookSecret] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [partnerPrefix, setPartnerPrefix] = useState<string | null>(null);
  const [partnerRotatedAt, setPartnerRotatedAt] = useState<string | null>(null);
  const [freshPlainKey, setFreshPlainKey] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const { data } = await callGateway('admin_get_insurer_api_config', { insurer_id: insurerId });
    const cfg = (data?.data ?? data ?? null) as ApiConfig | null;
    setEndpointUrl(cfg?.endpoint_url ?? '');
    setApiKey('');
    setWebhookSecret('');
    setIsActive(cfg?.is_active !== false);
    setPartnerPrefix(cfg?.partner_key_prefix ?? null);
    setPartnerRotatedAt(cfg?.partner_key_rotated_at ?? null);
    setFreshPlainKey(null);
    setLoading(false);
  }, [insurerId]);

  useEffect(() => { load(); }, [load]);

  const save = async () => {
    if (!endpointUrl.trim()) { toast.error('Endpoint URL wajib diisi.'); return; }
    setSaving(true);
    const { error } = await callGateway('admin_save_insurer_api_config', {
      insurer_id: insurerId,
      endpoint_url: endpointUrl.trim(),
      api_key: apiKey.trim() || undefined,
      webhook_secret: webhookSecret.trim() || undefined,
      is_active: isActive,
    });
    setSaving(false);
    if (error) { toast.error(`Gagal menyimpan: ${error}`); return; }
    toast.success('Konfigurasi API outbound insurer tersimpan.');
    setApiKey('');
    setWebhookSecret('');
  };

  const rotatePartnerKey = async () => {
    setRotatingKey(true);
    const { data, error } = await callGateway('admin_rotate_insurer_partner_key', { insurer_id: insurerId });
    setRotatingKey(false);
    if (error) {
      toast.error(`Gagal membuat Partner API Key: ${error}`);
      return;
    }
    const row = (data?.data ?? data ?? {}) as {
      partner_api_key?: string;
      partner_key_prefix?: string;
      partner_key_rotated_at?: string;
    };
    if (row.partner_api_key) {
      setFreshPlainKey(row.partner_api_key);
      setPartnerPrefix(row.partner_key_prefix ?? null);
      setPartnerRotatedAt(row.partner_key_rotated_at ?? null);
      setIsActive(true);
      toast.success('Partner API Key baru dibuat. Salin sekarang — hanya ditampilkan 1 kali.');
    }
  };

  const copyText = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(true);
      toast.success('Disalin ke clipboard.');
      setTimeout(() => setCopiedKey(false), 2000);
    } catch {
      toast.error('Gagal menyalin.');
    }
  };

  if (loading) {
    return (
      <p className="text-xs text-ds-ink3 py-3 text-center flex items-center justify-center gap-2">
        <Loader2 size={12} className="animate-spin" /> Memuat konfigurasi API…
      </p>
    );
  }

  const inputCls = 'w-full px-3 py-2 text-xs rounded-lg bg-ds-card2 border border-ds-border text-ds-ink placeholder-ds-ink3 focus:outline-none focus:ring-2 focus:ring-emerald-500/40';

  return (
    <div className="mt-5 space-y-4">
      {/* ── Inbound SurePath Partner API Link (Insurer → SurePath) ─────── */}
      <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/[0.04] p-4 space-y-3">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            <KeyRound size={14} className="text-emerald-600" />
            <h4 className="text-xs font-black uppercase tracking-widest text-ds-ink">SurePath Partner API Link (Inbound)</h4>
          </div>
          <a
            href={`${PARTNER_API_BASE}/openapi.json`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-400 hover:underline"
          >
            OpenAPI 3.1 Spec <ExternalLink size={11} />
          </a>
        </div>
        <p className="text-2xs text-ds-ink2 leading-relaxed">
          Berikan endpoint &amp; API Key khusus ini ke tim IT perusahaan asuransi agar mereka bisa menarik pengajuan (<span className="font-mono">GET /orders</span>), kirim keputusan (<span className="font-mono">POST /orders/:id/decision</span>), dan terbitkan polis otomatis (<span className="font-mono">POST /orders/:id/policy</span>). Terisolasi ketat hanya untuk insurer ini.
        </p>

        <div className="rounded-lg bg-ds-card border border-ds-border px-3 py-2 flex items-center justify-between gap-2">
          <code className="text-[11px] font-mono text-ds-ink truncate">{PARTNER_API_BASE}</code>
          <button
            type="button"
            onClick={() => { void copyText(PARTNER_API_BASE); }}
            className="shrink-0 inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-bold bg-ds-card2 text-ds-ink2 hover:text-ds-ink"
          >
            <Copy size={11} /> Salin URL
          </button>
        </div>

        {freshPlainKey ? (
          <div className="rounded-xl border border-amber-400/50 bg-amber-50/80 dark:bg-amber-950/30 p-3 space-y-2">
            <p className="text-[11px] font-black text-amber-800 dark:text-amber-300">
              API Key Baru (hanya ditampilkan 1 kali — simpan dengan aman!):
            </p>
            <div className="flex items-center gap-2">
              <code className="flex-1 text-[11px] font-mono bg-white dark:bg-slate-900 px-2.5 py-1.5 rounded-lg border border-amber-300/60 text-slate-900 dark:text-emerald-300 break-all">
                {freshPlainKey}
              </code>
              <button
                type="button"
                onClick={() => { void copyText(freshPlainKey); }}
                className="shrink-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-[11px] font-black bg-emerald-600 text-white"
              >
                {copiedKey ? <Check size={12} /> : <Copy size={12} />} Salin Key
              </button>
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="text-[11px] font-mono text-ds-ink2">
              {partnerPrefix
                ? `Key aktif: ${partnerPrefix}${partnerRotatedAt ? ` · dibuat ${new Date(partnerRotatedAt).toLocaleDateString('id-ID')}` : ''}`
                : 'Belum ada Partner API Key untuk asuransi ini.'}
            </span>
            <button
              type="button"
              onClick={() => { void rotatePartnerKey(); }}
              disabled={rotatingKey}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-2xs font-black uppercase tracking-wider bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              {rotatingKey ? <Loader2 size={12} className="animate-spin" /> : <KeyRound size={12} />}
              {partnerPrefix ? 'Rotasi Partner Key' : 'Buat Partner API Key'}
            </button>
          </div>
        )}
      </div>

      {/* ── Outbound Insurer API (SurePath → Insurer) ──────────────────── */}
      <div className="rounded-xl border border-ds-border bg-ds-card p-4">
        <div className="flex items-center gap-2 mb-1">
          <Plug size={13} className="text-emerald-500" />
          <h4 className="text-xs font-black uppercase tracking-widest text-ds-ink2">Integrasi API Outbound (SurePath → Insurer)</h4>
        </div>
        <p className="text-2xs text-ds-ink3 mb-3">
          Endpoint &amp; kunci milik insurer tujuan untuk pengiriman pengajuan otomatis (guard SSRF aktif di server —
          localhost/IP privat ditolak). Kosongkan kolom kunci bila tidak ingin mengubahnya.
        </p>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <label className="block md:col-span-2">
            <span className="text-2xs font-bold uppercase tracking-wider text-ds-ink3">Endpoint URL *</span>
            <input value={endpointUrl} onChange={e => setEndpointUrl(e.target.value)} placeholder="https://api.insurer.example.com/v1/quotes" className={`${inputCls} mt-1`} />
          </label>
          <label className="block">
            <span className="text-2xs font-bold uppercase tracking-wider text-ds-ink3">API Key (write-only)</span>
            <input type="password" value={apiKey} onChange={e => setApiKey(e.target.value)} placeholder="••••••••" autoComplete="new-password" className={`${inputCls} mt-1`} />
          </label>
          <label className="block">
            <span className="text-2xs font-bold uppercase tracking-wider text-ds-ink3">Webhook Secret (write-only)</span>
            <input type="password" value={webhookSecret} onChange={e => setWebhookSecret(e.target.value)} placeholder="••••••••" autoComplete="new-password" className={`${inputCls} mt-1`} />
          </label>
        </div>
        <div className="flex items-center justify-between mt-3">
          <button
            type="button"
            onClick={() => setIsActive(v => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-2xs font-black uppercase tracking-wider border ${isActive ? 'bg-emerald-500/10 text-emerald-600 border-emerald-500/30' : 'bg-ds-card2 text-ds-ink3 border-ds-border'}`}
          >
            <ShieldCheck size={12} /> {isActive ? 'Aktif' : 'Nonaktif'}
          </button>
          <button
            type="button"
            onClick={save}
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-2xs font-black uppercase tracking-wider bg-ds-green text-ds-on-green disabled:opacity-50"
          >
            {saving ? <Loader2 size={12} className="animate-spin" /> : <Save size={12} />} Simpan
          </button>
        </div>
      </div>
    </div>
  );
};

export default InsurerApiConfig;
