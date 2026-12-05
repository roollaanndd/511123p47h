// PlatformControlCenter.tsx — Pusat Siaran & Kendali Platform lintas-aplikasi.
//
// Terkoneksi ke seluruh platform SurePath secara real-time melalui
// `sp_website_config` (`platform_broadcast`):
//   • Customer App, Agent App, B2B Portal, Operator App, Insurer App, Website
//   • Siaran pengumuman / SLA / pemeliharaan tertarget per portal + auto-expire
//   • Sakelar kendali operasional global: Pathy AI, notifikasi pemeliharaan
//     checkout, dan hotline eskalasi terpusat.

import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Bot,
  Building2,
  Check,
  Globe,
  Headphones,
  Info,
  Loader2,
  Megaphone,
  Power,
  Radio,
  Save,
  ShieldCheck,
  Sparkles,
  Users,
  Wrench,
} from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import {
  ALL_PLATFORM_TARGETS,
  DEFAULT_PLATFORM_CONTROL,
  fetchPlatformControl,
  savePlatformControl,
  type BroadcastTone,
  type PlatformBroadcastConfig,
  type PlatformTarget,
} from '../../services/platformControl';
import { useToast } from '../ui';
import {
  ADMIN_ICON_STROKE,
  AdminIconSwap,
  AdminSkeleton,
} from './dashboard/ui';

const TARGET_META: Array<{
  id: PlatformTarget;
  label: string;
  desc: string;
  icon: typeof Globe;
}> = [
  { id: 'customer', label: 'Customer App', desc: 'Portal nasabah ritel', icon: Users },
  { id: 'agent',    label: 'Agent App',    desc: 'Aplikasi mitra / agen', icon: Sparkles },
  { id: 'b2b',      label: 'B2B Portal',   desc: 'Dashboard korporat',   icon: Building2 },
  { id: 'operator', label: 'Operator App', desc: 'Staf internal operasi', icon: Headphones },
  { id: 'insurer',  label: 'Insurer App',  desc: 'Portal perusahaan asuransi', icon: ShieldCheck },
  { id: 'website',  label: 'Website',      desc: 'Halaman marketing publik', icon: Globe },
];

const TONE_OPTIONS: Array<{
  id: BroadcastTone;
  label: string;
  icon: typeof Info;
  previewCls: string;
}> = [
  { id: 'info',        label: 'Info',         icon: Info,          previewCls: 'bg-sky-50 border-sky-500/25 text-sky-900 dark:bg-sky-950/60 dark:text-sky-100' },
  { id: 'promo',       label: 'Pengumuman',   icon: Sparkles,      previewCls: 'bg-emerald-50 border-emerald-500/25 text-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-100' },
  { id: 'warning',     label: 'Perhatian',    icon: AlertTriangle, previewCls: 'bg-amber-50 border-amber-500/30 text-amber-900 dark:bg-amber-950/60 dark:text-amber-100' },
  { id: 'maintenance', label: 'Pemeliharaan', icon: Wrench,        previewCls: 'bg-rose-50 border-rose-500/30 text-rose-900 dark:bg-rose-950/60 dark:text-rose-100' },
];

const inputCls =
  'w-full rounded-xl bg-ds-card adm-alpha-border px-3.5 py-2.5 text-xs font-semibold text-ds-ink outline-none focus:border-emerald-500/60 transition-colors';

function toLocalDatetimeInput(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export const PlatformControlCenter: React.FC = () => {
  const toast = useToast();
  const reduce = useReducedMotion();
  const [form, setForm] = useState<PlatformBroadcastConfig>(DEFAULT_PLATFORM_CONTROL);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let alive = true;
    void fetchPlatformControl(true).then((cfg) => {
      if (alive) {
        setForm(cfg);
        setLoading(false);
      }
    });
    return () => { alive = false; };
  }, []);

  const toggleTarget = (id: PlatformTarget) => {
    setForm((prev) => {
      const exists = prev.targets.includes(id);
      const targets = exists
        ? prev.targets.filter((t) => t !== id)
        : [...prev.targets, id];
      return { ...prev, targets };
    });
  };

  const selectAllTargets = () => {
    setForm((prev) => ({
      ...prev,
      targets: prev.targets.length === ALL_PLATFORM_TARGETS.length ? [] : [...ALL_PLATFORM_TARGETS],
    }));
  };

  const handleSave = async (override?: PlatformBroadcastConfig) => {
    const next = override ?? form;
    setSaving(true);
    try {
      const res = await savePlatformControl(next);
      if ('error' in res) {
        toast.error(res.error);
        return;
      }
      setForm(res.data);
      toast.success(
        res.data.enabled
          ? `Siaran aktif untuk ${res.data.targets.length} platform`
          : 'Pengaturan kendali platform disimpan',
      );
    } finally {
      setSaving(false);
    }
  };

  const handleKillBroadcast = async () => {
    const offConfig: PlatformBroadcastConfig = {
      ...form,
      enabled: false,
      controls: { ...form.controls, checkoutMaintenance: false },
    };
    await handleSave(offConfig);
  };

  if (loading) {
    return (
      <div className="space-y-4" role="status" aria-busy="true" aria-label="Memuat kendali platform…">
        <div className="adm-concentric-card adm-alpha-border bg-ds-card p-6 space-y-4">
          <AdminSkeleton width="42%" height={18} />
          <AdminSkeleton width="68%" height={11} />
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 pt-2">
            {Array.from({ length: 6 }).map((_, i) => (
              <AdminSkeleton key={i} height={60} rounded="lg" />
            ))}
          </div>
          <AdminSkeleton height={44} rounded="lg" />
          <AdminSkeleton height={78} rounded="lg" />
        </div>
      </div>
    );
  }

  const activeToneMeta = TONE_OPTIONS.find((t) => t.id === form.tone) ?? TONE_OPTIONS[0];
  const PreviewIcon = activeToneMeta.icon;

  return (
    <div className="space-y-5" data-testid="platform-control-center">
      {/* ── Live Cross-Platform Header Banner ─────────────────────────────── */}
      <div className="adm-craft-card bg-ds-card p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5 min-w-0">
          <div
            className="w-11 h-11 adm-concentric-inner flex items-center justify-center flex-shrink-0"
            style={{
              background: form.enabled ? 'var(--adm-emerald-soft, rgba(7,102,83,0.12))' : 'rgba(100,116,139,0.12)',
              border: '1px solid var(--adm-border-alpha)',
            }}
          >
            <Radio
              size={20}
              strokeWidth={ADMIN_ICON_STROKE}
              className={form.enabled ? 'text-emerald-600 dark:text-emerald-400 animate-pulse' : 'text-ds-ink3'}
            />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base font-black text-ds-ink tracking-tight">
                Pusat Siaran &amp; Kendali Platform
              </h2>
              <span className={`px-2 py-0.5 rounded-full text-2xs font-black uppercase tracking-wider adm-alpha-border ${
                form.enabled
                  ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                  : 'bg-ds-card2 text-ds-ink3'
              }`}>
                {form.enabled ? `Siaran Aktif · ${form.targets.length} Portal` : 'Siaran Nonaktif'}
              </span>
            </div>
            <p className="text-xs text-ds-ink3 mt-1 leading-relaxed">
              Kirim pengumuman operasional, pemberitahuan SLA/pemeliharaan, dan kendalikan sakelar fitur Pathy AI secara langsung ke seluruh aplikasi SurePath.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap flex-shrink-0">
          {(form.enabled || form.controls.checkoutMaintenance) && (
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleKillBroadcast()}
              data-pressable
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-rose-500/10 text-rose-700 dark:text-rose-300 border border-rose-500/25 hover:bg-rose-500 hover:text-white text-2xs font-black uppercase tracking-widest transition-all"
            >
              <Power size={13} strokeWidth={ADMIN_ICON_STROKE} />
              Matikan Semua Siaran
            </button>
          )}
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave()}
            data-pressable
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black uppercase tracking-widest shadow-sm transition-all disabled:opacity-50"
          >
            <AdminIconSwap swapKey={saving ? 'saving' : 'save'}>
              {saving ? <Loader2 size={13} className="animate-spin" /> : <Save size={13} strokeWidth={ADMIN_ICON_STROKE} />}
            </AdminIconSwap>
            {saving ? 'Menyimpan…' : 'Publikasikan'}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* ── Left Column: Cross-Platform Broadcast Composer ──────────────── */}
        <div className="xl:col-span-7 adm-craft-card bg-ds-card p-5 sm:p-6 space-y-5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Megaphone size={16} strokeWidth={ADMIN_ICON_STROKE} className="text-emerald-600 dark:text-emerald-400" />
              <h3 className="text-sm font-black text-ds-ink">Siaran Pengumuman Lintas Portal</h3>
            </div>
            <label className="inline-flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={form.enabled}
                onChange={(e) => setForm((f) => ({ ...f, enabled: e.target.checked }))}
                className="w-4 h-4 accent-emerald-600"
              />
              <span className="text-xs font-bold text-ds-ink">
                {form.enabled ? 'Aktifkan Siaran' : 'Draf / Nonaktif'}
              </span>
            </label>
          </div>

          {/* Target Portal Selector Matrix */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-2xs font-black uppercase tracking-widest text-ds-ink3">
                Target Platform ({form.targets.length}/{ALL_PLATFORM_TARGETS.length})
              </span>
              <button
                type="button"
                onClick={selectAllTargets}
                className="text-2xs font-bold text-emerald-700 dark:text-emerald-400 hover:underline"
              >
                {form.targets.length === ALL_PLATFORM_TARGETS.length ? 'Kosongkan semua' : 'Pilih semua platform'}
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {TARGET_META.map((target) => {
                const Icon = target.icon;
                const active = form.targets.includes(target.id);
                return (
                  <motion.button
                    key={target.id}
                    type="button"
                    aria-pressed={active}
                    whileTap={reduce ? undefined : { scale: 0.97 }}
                    onClick={() => toggleTarget(target.id)}
                    className={`flex items-start gap-2.5 p-3 adm-concentric-inner adm-alpha-border text-left transition-all ${
                      active
                        ? 'bg-emerald-500/10 border-emerald-500/40 text-ds-ink'
                        : 'bg-ds-card2/60 text-ds-ink3 hover:text-ds-ink'
                    }`}
                  >
                    <span className={`w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0 ${
                      active ? 'bg-emerald-600 text-white' : 'bg-ds-card text-ds-ink3'
                    }`}>
                      <AdminIconSwap swapKey={active ? 'checked' : 'idle'}>
                        {active ? <Check size={13} strokeWidth={2.25} /> : <Icon size={13} strokeWidth={ADMIN_ICON_STROKE} />}
                      </AdminIconSwap>
                    </span>
                    <span className="min-w-0">
                      <span className="block text-xs font-black truncate">{target.label}</span>
                      <span className="block text-2xs text-ds-ink3 truncate">{target.desc}</span>
                    </span>
                  </motion.button>
                );
              })}
            </div>
          </div>

          {/* Tone selector */}
          <div className="space-y-2">
            <span className="text-2xs font-black uppercase tracking-widest text-ds-ink3 block">
              Tingkat &amp; Gaya Banner
            </span>
            <div className="adm-mask-x flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
              {TONE_OPTIONS.map((opt) => {
                const Icon = opt.icon;
                const active = form.tone === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setForm((f) => ({ ...f, tone: opt.id }))}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-2xs font-black uppercase tracking-wider adm-alpha-border transition-all whitespace-nowrap ${
                      active
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'bg-ds-card2 text-ds-ink3 hover:text-ds-ink'
                    }`}
                  >
                    <Icon size={12} strokeWidth={ADMIN_ICON_STROKE} />
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Title & Message */}
          <div className="space-y-3">
            <div>
              <label className="text-2xs font-black uppercase tracking-widest text-ds-ink3 mb-1 block">
                Judul Siaran
              </label>
              <input
                type="text"
                value={form.title}
                onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                placeholder="Contoh: Pembaruan Tarif OJK & Pemeliharaan Terjadwal 23:00 WIB"
                maxLength={140}
                className={inputCls}
              />
            </div>
            <div>
              <label className="text-2xs font-black uppercase tracking-widest text-ds-ink3 mb-1 block">
                Pesan Detail
              </label>
              <textarea
                rows={2}
                value={form.message}
                onChange={(e) => setForm((f) => ({ ...f, message: e.target.value }))}
                placeholder="Tuliskan informasi ringkas yang perlu diketahui pengguna di seluruh portal…"
                maxLength={420}
                className={`${inputCls} resize-none`}
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="text-2xs font-black uppercase tracking-widest text-ds-ink3 mb-1 block">
                  Label Tombol CTA (Opsional)
                </label>
                <input
                  type="text"
                  value={form.ctaLabel}
                  onChange={(e) => setForm((f) => ({ ...f, ctaLabel: e.target.value }))}
                  placeholder="Lihat Detail"
                  maxLength={48}
                  className={inputCls}
                />
              </div>
              <div>
                <label className="text-2xs font-black uppercase tracking-widest text-ds-ink3 mb-1 block">
                  Tautan CTA (HTTPS / /path)
                </label>
                <input
                  type="text"
                  value={form.ctaUrl}
                  onChange={(e) => setForm((f) => ({ ...f, ctaUrl: e.target.value }))}
                  placeholder="https://… atau /produk"
                  className={inputCls}
                />
              </div>
              <div>
                <label className="text-2xs font-black uppercase tracking-widest text-ds-ink3 mb-1 block">
                  Berakhir Otomatis (Opsional)
                </label>
                <input
                  type="datetime-local"
                  value={toLocalDatetimeInput(form.expiresAt)}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      expiresAt: e.target.value ? new Date(e.target.value).toISOString() : null,
                    }))
                  }
                  className={inputCls}
                />
              </div>
            </div>
          </div>

          {/* Live Preview */}
          <div className="pt-3 border-t adm-alpha-divider space-y-2">
            <span className="text-2xs font-black uppercase tracking-widest text-ds-ink3 block">
              Pratinjau Langsung di Portal
            </span>
            <div className={`rounded-2xl border px-3.5 py-2.5 flex items-start gap-2.5 ${activeToneMeta.previewCls}`}>
              <PreviewIcon size={15} strokeWidth={ADMIN_ICON_STROKE} className="mt-0.5 flex-shrink-0" />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-black">
                  {form.title || 'Judul pengumuman akan tampil di sini'}
                </p>
                <p className="text-xs opacity-85 mt-0.5">
                  {form.message || 'Pesan detail lintas-platform tampil rapi di bagian atas setiap portal yang dipilih.'}
                </p>
              </div>
              {form.ctaLabel && (
                <span className="px-2.5 py-1 rounded-xl bg-black/10 text-2xs font-black uppercase tracking-wider flex-shrink-0">
                  {form.ctaLabel}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* ── Right Column: Global Operational Switches ───────────────────── */}
        <div className="xl:col-span-5 adm-craft-card bg-ds-card p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Wrench size={16} strokeWidth={ADMIN_ICON_STROKE} className="text-emerald-600 dark:text-emerald-400" />
            <h3 className="text-sm font-black text-ds-ink">Sakelar Layanan Global</h3>
          </div>
          <p className="text-xs text-ds-ink3 leading-relaxed">
            Perubahan di sini tersinkron ke seluruh portal (Customer, Agent, B2B, Operator, Insurer) tanpa perlu deploy ulang.
          </p>

          {/* Switch 1: Pathy AI Assistant Global Availability */}
          <div className="adm-concentric-inner adm-alpha-border bg-ds-card2/60 p-4 flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0">
              <span className="w-8 h-8 rounded-xl bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 flex items-center justify-center flex-shrink-0">
                <Bot size={15} strokeWidth={ADMIN_ICON_STROKE} />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-black text-ds-ink">Asisten AI Pathy (Global)</p>
                <p className="text-2xs text-ds-ink3 mt-0.5 leading-snug">
                  Matikan sementara tombol chat Pathy di seluruh portal saat pengisian saldo AI atau pemeliharaan model.
                </p>
              </div>
            </div>
            <input
              type="checkbox"
              aria-label="Aktifkan Asisten AI Pathy Global"
              checked={form.controls.pathyEnabled}
              onChange={(e) =>
                setForm((f) => ({
                  ...f,
                  controls: { ...f.controls, pathyEnabled: e.target.checked },
                }))
              }
              className="w-4 h-4 accent-emerald-600 mt-1 flex-shrink-0"
            />
          </div>

          {/* Switch 2: Checkout Soft Maintenance Notice */}
          <div className="adm-concentric-inner adm-alpha-border bg-ds-card2/60 p-4 space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5 min-w-0">
                <span className="w-8 h-8 rounded-xl bg-amber-500/12 text-amber-700 dark:text-amber-300 flex items-center justify-center flex-shrink-0">
                  <AlertTriangle size={15} strokeWidth={ADMIN_ICON_STROKE} />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-black text-ds-ink">Notifikasi Pemeliharaan Checkout</p>
                  <p className="text-2xs text-ds-ink3 mt-0.5 leading-snug">
                    Menampilkan pemberitahuan cutoff/pemeliharaan otomatis di Customer, Agent, &amp; B2B Portal.
                  </p>
                </div>
              </div>
              <input
                type="checkbox"
                aria-label="Aktifkan Notifikasi Pemeliharaan Checkout"
                checked={form.controls.checkoutMaintenance}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    controls: { ...f.controls, checkoutMaintenance: e.target.checked },
                  }))
                }
                className="w-4 h-4 accent-amber-600 mt-1 flex-shrink-0"
              />
            </div>
            {form.controls.checkoutMaintenance && (
              <input
                type="text"
                value={form.controls.checkoutMaintenanceNote}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    controls: { ...f.controls, checkoutMaintenanceNote: e.target.value },
                  }))
                }
                placeholder="Pesan pemeliharaan checkout (mis. Cutoff penerbitan polis 17:00 WIB)…"
                maxLength={260}
                className={inputCls}
              />
            )}
          </div>

          {/* Escalation Hotline */}
          <div className="adm-concentric-inner adm-alpha-border bg-ds-card2/60 p-4 space-y-2">
            <label className="text-2xs font-black uppercase tracking-widest text-ds-ink3 block">
              Hotline Eskalasi / WhatsApp Darurat
            </label>
            <input
              type="text"
              value={form.controls.supportHotline}
              onChange={(e) =>
                setForm((f) => ({
                  ...f,
                  controls: { ...f.controls, supportHotline: e.target.value },
                }))
              }
              placeholder="Contoh: +62 811-1234-5678"
              maxLength={40}
              className={inputCls}
            />
            <p className="text-2xs text-ds-ink3">
              Ditampilkan otomatis pada banner pemeliharaan di semua portal bila diisi.
            </p>
          </div>

          {form.updatedAt && (
            <p className="text-2xs text-ds-ink3 pt-1">
              Terakhir disinkronkan: {new Date(form.updatedAt).toLocaleString('id-ID')}
            </p>
          )}
        </div>
      </div>
    </div>
  );
};

export default PlatformControlCenter;
