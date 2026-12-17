import React, { useState, useEffect, useCallback } from 'react';
import { Plus, Pencil, Trash2, ChevronDown, ChevronUp, ToggleLeft, ToggleRight, X, Save, Package, RefreshCw, Upload, Loader2, Copy, Check, Ban, Sparkles } from 'lucide-react';
import { supabase, uploadInsurerLogo, callGateway } from '../../services/supabaseService';
import { useConfirmDialog, useToast } from '../ui';
import {
  CAR_COMP_MIN, CAR_COMP_MAX, CAR_TLO_MIN, CAR_TLO_MAX,
  NON_VEHICLE_RATES,
} from '../../services/ojkRates';
import ModuleIcon from '../shared/ModuleIcon';
import InsurerRevenueSection from './InsurerRevenueSection';
import InsurerApiConfig from './InsurerApiConfig';
import UnderwritingRulesEditor from './UnderwritingRulesEditor';
import type { UwRules } from '../../supabase/functions/_shared/underwriting';
import { CLAY_ICON_OPTIONS, normalizeAccent, normalizeBullets } from '../../services/clayTheme';
import { OFFICIAL_INSURER_LOGOS, type OfficialInsurerLogoPreset } from '../../services/insurerLogoPresets';
import {
  ADMIN_ICON_STROKE, AdminCardGridSkeleton, AdminIconSwap, AdminSkeletonTable,
} from './dashboard/ui';

// ─── Types ────────────────────────────────────────────────────────────────────

interface SpInsurer {
  id: string;
  code: string;
  name: string;
  description?: string;
  is_active: boolean;
  admin_name?: string;
  admin_email?: string;
  pic_name?: string;
  pic_email?: string;
  pic_phone?: string;
  logo_url?: string;
  accent_color?: string | null;
  icon?: string | null;
  sort_order?: number;
  highlight_bullets?: string[] | null;
  featured?: boolean;
  created_at?: string;
}

interface SpInsurerProduct {
  id: string;
  insurer_id: string;
  product_type: string;
  vehicle_coverage: string;
  max_vehicle_age_years?: number;
  base_commission_rate: number;
  max_discount_rate: number;
  coin_rate: number;
  stamp_duty: number;
  policy_cost: number;
  authorized_garage_rate: number;
  authorized_garage_max_age_years: number;
  is_active: boolean;
  notes?: string;
  ojk_rate_band?: 'MIN' | 'MID' | 'MAX';
  /** v2.19.0 — aturan underwriting & T&C (migration 20261213). */
  uw_rules?: UwRules | null;
  created_at?: string;
  updated_at?: string;
}

type ProductWithInsurer = SpInsurerProduct & {
  sp_insurers?: { name: string; code: string };
};

// ─── Helpers ──────────────────────────────────────────────────────────────────

const pct = (v: number, decimals = 1) => `${(v * 100).toFixed(decimals)}%`;

const fmtIDR = (v: number) =>
  'Rp ' + new Intl.NumberFormat('id-ID').format(v);

const PRODUCT_TYPES = ['CAR', 'TRAVEL', 'PA', 'MPAR'] as const;
const COVERAGE_TYPES = ['COMPREHENSIVE', 'TLO', 'ALL'] as const;

// ─── Shared UI Primitives ─────────────────────────────────────────────────────

const SectionLabel: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <p className="text-2xs font-black uppercase tracking-widest text-ds-ink3 mb-1">{children}</p>
);

const inputCls =
  'bg-ds-card2 adm-alpha-border rounded-xl px-4 py-3 text-sm font-bold outline-none focus:border-emerald-500/50 w-full text-ds-ink transition-colors';

const primaryBtn =
  'bg-emerald-500 hover:bg-emerald-400 text-white rounded-xl px-4 py-2.5 font-black text-xs uppercase tracking-widest transition-all active:scale-[0.97]';

const secondaryBtn =
  'bg-ds-card2 adm-alpha-border hover:bg-ds-card text-ds-ink rounded-xl px-4 py-2.5 font-black text-xs uppercase tracking-widest transition-all active:scale-[0.97]';

const dangerBtn =
  'bg-rose-500/10 text-rose-700 dark:text-rose-300 border border-rose-500/20 hover:bg-rose-500 hover:text-white rounded-xl px-3 py-2 font-black text-xs transition-all active:scale-[0.97]';

const editBtn =
  'bg-ds-card2 adm-alpha-border hover:bg-ds-card text-ds-ink2 rounded-xl px-3 py-2 font-black text-xs transition-all active:scale-[0.97]';

// ─── Rate Slider ──────────────────────────────────────────────────────────────

interface RateSliderProps {
  label: string;
  value: number;
  minPct: number;
  maxPct: number;
  onChange: (v: number) => void;
  accentClass?: string;
}

const RateSlider: React.FC<RateSliderProps> = ({
  label,
  value,
  minPct,
  maxPct,
  onChange,
  accentClass = 'accent-emerald-500',
}) => {
  const displayPct = (value * 100).toFixed(1);

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <SectionLabel>{label}</SectionLabel>
        <div className="flex items-center gap-1">
          <input
            type="number"
            min={minPct}
            max={maxPct}
            step={0.1}
            value={displayPct}
            onChange={e => {
              const raw = parseFloat(e.target.value);
              if (isNaN(raw)) return;
              onChange(Math.min(maxPct, Math.max(minPct, raw)) / 100);
            }}
            className="w-16 bg-ds-card2 border border-ds-border rounded-lg px-2 py-0.5 text-xs font-black text-ds-ink text-right focus:outline-none focus:border-emerald-500/50"
          />
          <span className="text-2xs font-black text-ds-ink3">%</span>
        </div>
      </div>
      <input
        type="range"
        min={minPct}
        max={maxPct}
        step={0.1}
        value={value * 100}
        onChange={e => onChange(parseFloat(e.target.value) / 100)}
        className={`w-full h-1.5 rounded-full appearance-none cursor-pointer bg-ds-card2 ${accentClass}`}
      />
      <div className="flex justify-between text-2xs text-ds-ink2 font-bold">
        <span>{minPct}%</span>
        <span className="text-emerald-700 dark:text-emerald-400 font-black">{displayPct}%</span>
        <span>{maxPct}%</span>
      </div>
    </div>
  );
};

// ─── Modal Overlay ────────────────────────────────────────────────────────────

const Modal: React.FC<{ title: string; onClose: () => void; children: React.ReactNode }> = ({
  title,
  onClose,
  children,
}) => (
  <div className="fixed inset-0 z-50 adm-dvh-full flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
    <div className="bg-ds-card adm-concentric-shell adm-alpha-border-strong w-full max-w-lg adm-dvh-max flex flex-col overflow-hidden shadow-2xl">
      <div className="flex items-center justify-between px-7 pt-6 pb-4 border-b adm-alpha-divider flex-shrink-0">
        <h2 className="text-ds-ink font-black text-sm uppercase tracking-widest">{title}</h2>
        <button type="button" onClick={onClose} aria-label="Tutup" className="p-1.5 rounded-xl text-ds-ink3 hover:text-ds-ink hover:bg-ds-card2 transition-colors">
          <X size={18} strokeWidth={ADMIN_ICON_STROKE} />
        </button>
      </div>
      <div className="px-7 py-6 overflow-y-auto adm-mask-y no-scrollbar">{children}</div>
    </div>
  </div>
);

// ─── Add/Edit Insurer Modal ───────────────────────────────────────────────────

interface InsurerFormData {
  name: string;
  code: string;
  description: string;
  is_active: boolean;
  admin_name: string;
  admin_email: string;
  pic_name: string;
  pic_email: string;
  pic_phone: string;
  logo_url: string;
  // v2.9.15 — kustomisasi clay picker B2B.
  accent_color: string;
  icon: string;
  sort_order: string;
  highlight_bullets: string;
  featured: boolean;
}

interface InsurerModalProps {
  initial?: SpInsurer;
  onSave: (data: InsurerFormData) => Promise<void>;
  onLogoUpdated?: () => void;
  onClose: () => void;
}

const InsurerModal: React.FC<InsurerModalProps> = ({ initial, onSave, onLogoUpdated, onClose }) => {
  const toast = useToast();
  const [form, setForm] = useState<InsurerFormData>({
    name: initial?.name ?? '',
    code: initial?.code ?? '',
    description: initial?.description ?? '',
    is_active: initial?.is_active ?? true,
    admin_name: initial?.admin_name ?? '',
    admin_email: initial?.admin_email ?? '',
    pic_name: initial?.pic_name ?? '',
    pic_email: initial?.pic_email ?? '',
    pic_phone: initial?.pic_phone ?? '',
    logo_url: initial?.logo_url ?? '',
    accent_color: initial?.accent_color ?? '#64748B',
    icon: initial?.icon ?? 'building',
    sort_order: String(initial?.sort_order ?? 0),
    highlight_bullets: (initial?.highlight_bullets ?? []).join('\n'),
    featured: initial?.featured ?? false,
  });
  const [saving, setSaving] = useState(false);
  const [logoUrl, setLogoUrl] = useState(initial?.logo_url ?? '');
  const [logoUploading, setLogoUploading] = useState(false);
  const logoInputRef = React.useRef<HTMLInputElement>(null);

  const handleSelectOfficialLogo = async (preset: OfficialInsurerLogoPreset) => {
    if (!initial) {
      setLogoUrl(preset.path);
      setForm(f => ({
        ...f,
        logo_url: preset.path,
        accent_color: f.accent_color === '#64748B' ? preset.accent : f.accent_color,
      }));
      toast.success(`Logo resmi ${preset.label} dipilih`);
      return;
    }
    setLogoUploading(true);
    try {
      const { error } = await callGateway('admin_update_insurer', {
        insurer_id: initial.id,
        logo_url: preset.path,
      });
      if (error) {
        toast.error(`Gagal menyimpan logo penanggung: ${error}`);
        return;
      }
      setLogoUrl(preset.path);
      setForm(f => ({ ...f, logo_url: preset.path }));
      toast.success(`Logo resmi ${preset.label} disimpan — PDF penawaran siap dibuat`);
      onLogoUpdated?.();
    } finally {
      setLogoUploading(false);
    }
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !initial) return;
    setLogoUploading(true);
    try {
      const url = await uploadInsurerLogo(initial.id, file);
      if (!url) {
        toast.error('Gagal mengunggah file logo. Periksa format & ukuran gambar.');
        return;
      }
      // v2.9.15 — lewat gateway, bukan update RLS langsung.
      const { error } = await callGateway('admin_update_insurer', { insurer_id: initial.id, logo_url: url });
      if (error) {
        toast.error(`Gagal menyimpan logo penanggung: ${error}`);
        return;
      }
      setLogoUrl(url);
      setForm(f => ({ ...f, logo_url: url }));
      toast.success('Logo perusahaan disimpan');
      onLogoUpdated?.();
    } finally {
      setLogoUploading(false);
      if (logoInputRef.current) logoInputRef.current.value = '';
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim() || !form.code.trim()) return;
    setSaving(true);
    try {
      await onSave(form);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal title={initial ? 'Edit Perusahaan Asuransi' : 'Tambah Perusahaan Asuransi'} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-5">
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <SectionLabel>Logo Resmi Penanggung (Wajib untuk PDF Penawaran)</SectionLabel>
            <span className={`text-2xs font-black uppercase tracking-wider px-2 py-0.5 rounded-full ${
              logoUrl
                ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                : 'bg-amber-500/15 text-amber-800 dark:text-amber-300'
            }`}>
              {logoUrl ? 'PDF Siap' : 'Belum Ada Logo'}
            </span>
          </div>
          <div className="flex items-center gap-3">
            <div className="adm-logo-stage adm-concentric-inner w-16 h-16 flex items-center justify-center flex-shrink-0 overflow-hidden p-2">
              {logoUrl ? (
                <img loading="lazy" src={logoUrl} alt={form.name || 'Logo Asuransi'} className="adm-blend-logo w-full h-full object-contain" />
              ) : (
                <ModuleIcon id="insurers" size={30} />
              )}
            </div>
            {initial && (
              <>
                <input ref={logoInputRef} type="file" accept="image/png,image/jpeg,image/webp"
                  className="hidden" onChange={handleLogoUpload} />
                <button type="button" onClick={() => logoInputRef.current?.click()} disabled={logoUploading}
                  className={`${secondaryBtn} flex items-center gap-1.5`}>
                  <AdminIconSwap swapKey={logoUploading ? 'up' : 'idle'}>
                    {logoUploading ? <Loader2 size={12} className="animate-spin" /> : <Upload size={12} />}
                  </AdminIconSwap>
                  {logoUploading ? 'Menyimpan...' : logoUrl ? 'Upload Custom' : 'Upload Logo'}
                </button>
              </>
            )}
          </div>
          <div className="rounded-2xl adm-alpha-border bg-ds-card2/60 p-3 space-y-2">
            <p className="text-2xs font-black uppercase tracking-widest text-ds-ink3">
              Pilih Cepat Logo Resmi Hi-Res
            </p>
            <div className="grid grid-cols-3 gap-2">
              {OFFICIAL_INSURER_LOGOS.map(preset => {
                const selected = logoUrl === preset.path;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    disabled={logoUploading}
                    onClick={() => { void handleSelectOfficialLogo(preset); }}
                    className={`group flex flex-col items-center gap-1.5 p-2 rounded-xl border transition-all active:scale-[0.97] ${
                      selected
                        ? 'border-emerald-500 bg-emerald-500/10 ring-1 ring-emerald-500/40'
                        : 'border-ds-border/70 bg-ds-card hover:border-emerald-500/45'
                    }`}
                  >
                    <div className="w-full h-8 rounded-lg bg-white flex items-center justify-center p-1 overflow-hidden">
                      <img
                        src={preset.path}
                        alt={preset.label}
                        className="max-h-full max-w-full object-contain"
                      />
                    </div>
                    <span className="text-[11px] font-black text-ds-ink2 truncate w-full text-center">
                      {preset.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
        <div>
          <SectionLabel>Nama Perusahaan</SectionLabel>
          <input
            className={inputCls}
            value={form.name}
            onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
            placeholder="Contoh: Asuransi Wahana Tata"
            required
          />
        </div>
        <div>
          <SectionLabel>Kode Perusahaan</SectionLabel>
          <input
            className={inputCls}
            value={form.code}
            onChange={e => setForm(f => ({ ...f, code: e.target.value.toUpperCase() }))}
            placeholder="Contoh: AWT"
            required
          />
        </div>
        <div>
          <SectionLabel>Deskripsi</SectionLabel>
          <textarea
            className={`${inputCls} resize-none`}
            rows={3}
            value={form.description}
            onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
            placeholder="Deskripsi singkat perusahaan..."
          />
        </div>
        {/* v2.9.15 — tampilan clay di picker B2B */}
        <div className="rounded-2xl border border-ds-border bg-ds-card2/60 p-4 space-y-3">
          <SectionLabel>Tampilan di picker B2B</SectionLabel>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="text-2xs font-black uppercase tracking-widest text-ds-ink3 mb-1 block">Warna aksen</label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  aria-label="Warna aksen"
                  value={/^#[0-9a-fA-F]{6}$/.test(form.accent_color) ? form.accent_color : '#64748B'}
                  onChange={e => setForm(f => ({ ...f, accent_color: e.target.value.toUpperCase() }))}
                  className="h-9 w-12 flex-shrink-0 rounded-lg border border-ds-border bg-transparent p-0.5 cursor-pointer"
                />
                <input
                  className={inputCls}
                  value={form.accent_color}
                  onChange={e => setForm(f => ({ ...f, accent_color: e.target.value.toUpperCase().slice(0, 7) }))}
                  placeholder="#64748B"
                  maxLength={7}
                />
              </div>
            </div>
            <div>
              <label className="text-2xs font-black uppercase tracking-widest text-ds-ink3 mb-1 block">Ikon</label>
              <select
                className={inputCls}
                value={form.icon}
                onChange={e => setForm(f => ({ ...f, icon: e.target.value }))}
              >
                {CLAY_ICON_OPTIONS.map(o => (
                  <option key={o.value} value={o.value}>{o.label}</option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4 items-end">
            <div>
              <label className="text-2xs font-black uppercase tracking-widest text-ds-ink3 mb-1 block">Urutan tampil</label>
              <input
                className={inputCls}
                value={form.sort_order}
                onChange={e => setForm(f => ({ ...f, sort_order: e.target.value }))}
                inputMode="numeric"
              />
            </div>
            <label className="flex items-center gap-2 text-xs font-bold text-ds-ink2 pb-2">
              <input
                type="checkbox"
                checked={form.featured}
                onChange={e => setForm(f => ({ ...f, featured: e.target.checked }))}
                className="w-4 h-4 accent-emerald-600"
              />
              Tandai unggulan
            </label>
          </div>
          <div>
            <label className="text-2xs font-black uppercase tracking-widest text-ds-ink3 mb-1 block">
              Poin detail saat hover/focus (satu per baris)
            </label>
            <textarea
              className={`${inputCls} resize-none`}
              rows={3}
              value={form.highlight_bullets}
              onChange={e => setForm(f => ({ ...f, highlight_bullets: e.target.value }))}
              placeholder={'Klaim prioritas\nBengkel resmi/ATPM\nJaringan luas'}
            />
            <p className="text-2xs text-ds-ink3 mt-1">Maksimal 5 poin. Hanya ini yang ditampilkan sebagai detail insurer.</p>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <SectionLabel>Nama Admin</SectionLabel>
            <input className={inputCls} value={form.admin_name}
              onChange={e => setForm(f => ({ ...f, admin_name: e.target.value }))}
              placeholder="Nama PIC admin" />
          </div>
          <div>
            <SectionLabel>Email Admin</SectionLabel>
            <input className={inputCls} type="email" value={form.admin_email}
              onChange={e => setForm(f => ({ ...f, admin_email: e.target.value }))}
              placeholder="admin@insurerco.com" />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <SectionLabel>Nama PIC</SectionLabel>
            <input className={inputCls} value={form.pic_name}
              onChange={e => setForm(f => ({ ...f, pic_name: e.target.value }))}
              placeholder="PIC operasional" />
          </div>
          <div>
            <SectionLabel>Email PIC</SectionLabel>
            <input className={inputCls} type="email" value={form.pic_email}
              onChange={e => setForm(f => ({ ...f, pic_email: e.target.value }))}
              placeholder="pic@insurerco.com" />
          </div>
          <div>
            <SectionLabel>No. Telepon PIC</SectionLabel>
            <input className={inputCls} value={form.pic_phone}
              onChange={e => setForm(f => ({ ...f, pic_phone: e.target.value }))}
              placeholder="+628..." />
          </div>
        </div>
        <div className="flex items-center justify-between">
          <SectionLabel>Status Aktif</SectionLabel>
          <button
            type="button"
            onClick={() => setForm(f => ({ ...f, is_active: !f.is_active }))}
            className="flex items-center gap-2 text-xs font-black uppercase tracking-widest"
          >
            {form.is_active ? (
              <ToggleRight size={22} className="text-emerald-700 dark:text-emerald-400" />
            ) : (
              <ToggleLeft size={22} className="text-ds-ink3" />
            )}
            <span className={form.is_active ? 'text-emerald-700 dark:text-emerald-400' : 'text-ds-ink3'}>
              {form.is_active ? 'Aktif' : 'Nonaktif'}
            </span>
          </button>
        </div>
        <div className="flex gap-3 pt-2">
          <button type="submit" disabled={saving} className={`${primaryBtn} flex items-center gap-2 flex-1 justify-center`}>
            <Save size={13} />
            {saving ? 'Menyimpan...' : 'Simpan'}
          </button>
          <button type="button" onClick={onClose} className={secondaryBtn}>
            Batal
          </button>
        </div>
      </form>
    </Modal>
  );
};

// ─── Add/Edit Product Modal ───────────────────────────────────────────────────

type ProductFormData = Omit<SpInsurerProduct, 'id' | 'insurer_id' | 'created_at' | 'updated_at'> & {
  ojk_rate_band: 'MIN' | 'MID' | 'MAX';
};

const defaultProductForm = (): ProductFormData => ({
  product_type: 'CAR',
  vehicle_coverage: 'COMPREHENSIVE',
  max_vehicle_age_years: 0,
  base_commission_rate: 0.15,
  max_discount_rate: 0.05,
  coin_rate: 0, // v2.22.1 — tidak dipakai; koin dari tier agen
  stamp_duty: 10000,
  policy_cost: 50000,
  authorized_garage_rate: 0.002,
  authorized_garage_max_age_years: 5,
  is_active: true,
  notes: '',
  ojk_rate_band: 'MID' as 'MIN' | 'MID' | 'MAX',
});

interface ProductModalProps {
  insurerName: string;
  initial?: SpInsurerProduct;
  onSave: (data: ProductFormData) => Promise<void>;
  onClose: () => void;
}

const ProductModal: React.FC<ProductModalProps> = ({ insurerName, initial, onSave, onClose }) => {
  const [form, setForm] = useState<ProductFormData>(
    initial
      ? {
          product_type: initial.product_type,
          vehicle_coverage: initial.vehicle_coverage,
          max_vehicle_age_years: initial.max_vehicle_age_years ?? 0,
          base_commission_rate: initial.base_commission_rate,
          max_discount_rate: initial.max_discount_rate,
          coin_rate: initial.coin_rate,
          stamp_duty: initial.stamp_duty,
          policy_cost: initial.policy_cost,
          authorized_garage_rate: initial.authorized_garage_rate,
          authorized_garage_max_age_years: initial.authorized_garage_max_age_years,
          is_active: initial.is_active,
          notes: initial.notes ?? '',
          ojk_rate_band: (initial.ojk_rate_band ?? 'MID') as 'MIN' | 'MID' | 'MAX',
          // Hanya dikirim bila produk sudah punya aturan atau admin mengubahnya,
          // supaya simpan produk tetap jalan di database yang belum dimigrasi.
          ...(initial.uw_rules ? { uw_rules: initial.uw_rules } : {}),
        }
      : defaultProductForm()
  );
  const [saving, setSaving] = useState(false);

  const set = <K extends keyof ProductFormData>(key: K, val: ProductFormData[K]) =>
    setForm(f => ({ ...f, [key]: val }));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    await onSave(form);
    setSaving(false);
  };

  return (
    <Modal title={`${initial ? 'Edit' : 'Tambah'} Produk — ${insurerName}`} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Type & Coverage */}
        {form.product_type === 'CAR' ? (
          <div className="grid grid-cols-2 gap-4">
            <div>
              <SectionLabel>Tipe Produk</SectionLabel>
              <select
                className={inputCls}
                value={form.product_type}
                onChange={e => set('product_type', e.target.value)}
              >
                {PRODUCT_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
            <div>
              <SectionLabel>Tipe Coverage</SectionLabel>
              <select
                className={inputCls}
                value={form.vehicle_coverage}
                onChange={e => set('vehicle_coverage', e.target.value)}
              >
                {COVERAGE_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
          </div>
        ) : (
          <div>
            <SectionLabel>Tipe Produk</SectionLabel>
            <select
              className={inputCls}
              value={form.product_type}
              onChange={e => set('product_type', e.target.value)}
            >
              {PRODUCT_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
            </select>
          </div>
        )}

        {/* OJK Rate Band */}
        <div>
          <SectionLabel>Band Tarif OJK (SEOJK 6/2017)</SectionLabel>
          <div className="grid grid-cols-3 gap-2">
            {(['MIN', 'MID', 'MAX'] as const).map(band => (
              <button
                key={band}
                type="button"
                onClick={() => set('ojk_rate_band', band)}
                className={`py-3 rounded-xl text-xs font-black uppercase tracking-widest border-2 transition-all ${
                  form.ojk_rate_band === band
                    ? band === 'MIN' ? 'border-blue-500 bg-blue-500/10 text-blue-700 dark:text-blue-400'
                      : band === 'MID' ? 'border-emerald-500 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                      : 'border-amber-500 bg-amber-500/10 text-amber-800 dark:text-amber-400'
                    : 'border-ds-border text-ds-ink3'
                }`}
              >
                {band === 'MIN' ? '↓ Tarif Bawah' : band === 'MID' ? '— Tarif Tengah' : '↑ Tarif Atas'}
              </button>
            ))}
          </div>
          <p className="text-2xs text-ds-ink3 mt-1.5">
            {form.product_type === 'CAR'
              ? `Harga kendaraan menentukan kategori OJK. Band ini menentukan posisi tarif dalam rentang yang diizinkan.`
              : `Band menentukan tarif dasar produk non-kendaraan sesuai rentang OJK.`}
          </p>
        </div>

        {/* CAR rate band reference table */}
        {form.product_type === 'CAR' && form.ojk_rate_band && (
          <div className="p-4 bg-ds-card2 border border-ds-border rounded-xl text-2xs text-ds-ink3 space-y-1">
            <p className="font-black text-ds-ink2 text-xs mb-2">
              Referensi Tarif OJK — Komprehensif ({form.ojk_rate_band})
            </p>
            <div className="grid grid-cols-4 gap-x-3 text-2xs font-bold text-ds-ink3 mb-1">
              <span>Kategori</span><span>Zona 1</span><span>Zona 2</span><span>Zona 3</span>
            </div>
            {([1, 2, 3, 4, 5] as const).map(cat => {
              const tbl = form.vehicle_coverage === 'TLO'
                ? (form.ojk_rate_band === 'MIN' ? CAR_TLO_MIN : CAR_TLO_MAX)
                : (form.ojk_rate_band === 'MIN' ? CAR_COMP_MIN : CAR_COMP_MAX);
              const r = tbl[cat];
              return (
                <div key={cat} className="grid grid-cols-4 gap-x-3">
                  <span className="text-ds-ink2 font-black">Kat {cat}</span>
                  <span>{(r[1] * 100).toFixed(2)}%</span>
                  <span>{(r[2] * 100).toFixed(2)}%</span>
                  <span>{(r[3] * 100).toFixed(2)}%</span>
                </div>
              );
            })}
          </div>
        )}

        {/* Non-CAR rate reference */}
        {form.product_type !== 'CAR' && (
          <div className="p-4 bg-ds-card2 border border-ds-border rounded-xl text-2xs text-ds-ink3 space-y-1">
            <p className="font-black text-ds-ink2 text-xs mb-2">Referensi Tarif OJK — {form.product_type}</p>
            {form.product_type === 'TRAVEL' && (
              <>
                <p>Domestik: {(NON_VEHICLE_RATES.TRAVEL.domestic.min * 100).toFixed(2)}% – {(NON_VEHICLE_RATES.TRAVEL.domestic.max * 100).toFixed(2)}% dari nilai perjalanan</p>
                <p>Internasional: {(NON_VEHICLE_RATES.TRAVEL.international.min * 100).toFixed(2)}% – {(NON_VEHICLE_RATES.TRAVEL.international.max * 100).toFixed(2)}% dari nilai perjalanan</p>
              </>
            )}
            {form.product_type === 'PA' && (
              <>
                <p>Premi: Rp {NON_VEHICLE_RATES.PA.bands.min.toLocaleString('id-ID')} – Rp {NON_VEHICLE_RATES.PA.bands.max.toLocaleString('id-ID')} / orang / tahun</p>
                <p>(tergantung uang pertanggungan &amp; profil risiko)</p>
              </>
            )}
            {form.product_type === 'MPAR' && (
              <>
                <p>Premi: {(NON_VEHICLE_RATES.MPAR.bands.min * 100).toFixed(1)}% – {(NON_VEHICLE_RATES.MPAR.bands.max * 100).toFixed(1)}% dari nilai perangkat / tahun</p>
                <p>(handphone, laptop, gadget)</p>
              </>
            )}
          </div>
        )}

        {/* Max Vehicle Age — CAR only */}
        {form.product_type === 'CAR' && (
          <div>
            <SectionLabel>Maks. Usia Kendaraan (tahun, 0 = tidak terbatas)</SectionLabel>
            <input
              type="number"
              min={0}
              className={inputCls}
              value={form.max_vehicle_age_years ?? 0}
              onChange={e => set('max_vehicle_age_years', parseInt(e.target.value) || 0)}
            />
            {(form.max_vehicle_age_years ?? 0) === 0 && (
              <p className="text-2xs text-ds-ink3 mt-1">Tidak terbatas</p>
            )}
          </div>
        )}

        {/* v2.19.0 — aturan underwriting & T&C, dibaca wizard pembelian Agent App */}
        {form.product_type === 'CAR' && (
          <UnderwritingRulesEditor
            value={form.uw_rules}
            onChange={next => set('uw_rules', next)}
            coverage={form.vehicle_coverage}
            insurerName={insurerName}
          />
        )}

        {/* Tarif & Komisi header */}
        <div className="pt-2 border-t border-ds-border">
          <p className="text-2xs font-black uppercase tracking-widest text-ds-ink3 mb-4">Tarif & Komisi</p>
        </div>

        {/* Commission Rate */}
        <RateSlider
          label="Komisi Dasar"
          value={form.base_commission_rate}
          minPct={0}
          maxPct={25}
          onChange={v => setForm(f => ({
            ...f,
            base_commission_rate: v,
            // Diskon dibiayai dari komisi: tidak boleh melebihi komisi.
            max_discount_rate: Math.min(f.max_discount_rate, v),
          }))}
          accentClass="accent-emerald-500"
        />

        {/* Max Discount — v2.22.2: maks. sama dengan komisi, untuk semua asuransi */}
        <RateSlider
          label="Maks. Diskon (≤ Komisi)"
          value={form.max_discount_rate}
          minPct={0}
          maxPct={form.base_commission_rate * 100}
          onChange={v => set('max_discount_rate', Math.min(v, form.base_commission_rate))}
          accentClass="accent-amber-500"
        />
        {form.max_discount_rate < form.base_commission_rate && (
          <button
            type="button"
            onClick={() => set('max_discount_rate', form.base_commission_rate)}
            className="text-xs font-bold text-ds-green hover:underline"
          >
            Samakan maks. diskon dengan komisi ({Math.round(form.base_commission_rate * 100)}%)
          </button>
        )}

        {/* v2.22.1 — koin SurePath tidak diatur per produk lagi. */}
        <p className="rounded-xl border border-ds-border bg-ds-card2 px-3 py-2 text-xs text-ds-ink3">
          Koin agen mengikuti tarif koin di <span className="font-bold text-ds-ink">Tier & Promo</span>, tidak diatur per produk. Diskon ke nasabah memotong komisi agen.
        </p>

        {/* Authorized Garage Rate — CAR only */}
        {form.product_type === 'CAR' && (
          <RateSlider
            label="Tarif Bengkel Resmi"
            value={form.authorized_garage_rate}
            minPct={0}
            maxPct={1}
            onChange={v => set('authorized_garage_rate', v)}
            accentClass="accent-blue-500"
          />
        )}

        {/* IDR Costs */}
        <div className="grid grid-cols-2 gap-4">
          <div>
            <SectionLabel>Bea Materai (IDR)</SectionLabel>
            <input
              type="number"
              min={0}
              className={inputCls}
              value={form.stamp_duty}
              onChange={e => set('stamp_duty', parseInt(e.target.value) || 0)}
            />
          </div>
          <div>
            <SectionLabel>Biaya Admin Polis (IDR)</SectionLabel>
            <input
              type="number"
              min={0}
              className={inputCls}
              value={form.policy_cost}
              onChange={e => set('policy_cost', parseInt(e.target.value) || 0)}
            />
          </div>
        </div>

        {/* Garage max age — CAR only */}
        {form.product_type === 'CAR' && (
          <div>
            <SectionLabel>Maks. Usia Kendaraan untuk Bengkel Resmi (tahun)</SectionLabel>
            <input
              type="number"
              min={0}
              className={inputCls}
              value={form.authorized_garage_max_age_years}
              onChange={e => set('authorized_garage_max_age_years', parseInt(e.target.value) || 0)}
            />
          </div>
        )}

        {/* Notes */}
        <div>
          <SectionLabel>Catatan</SectionLabel>
          <textarea
            className={`${inputCls} resize-none`}
            rows={2}
            value={form.notes}
            onChange={e => set('notes', e.target.value)}
            placeholder="Catatan tambahan..."
          />
        </div>

        {/* Active toggle */}
        <div className="flex items-center justify-between">
          <SectionLabel>Status Aktif</SectionLabel>
          <button
            type="button"
            onClick={() => set('is_active', !form.is_active)}
            className="flex items-center gap-2 text-xs font-black uppercase tracking-widest"
          >
            {form.is_active ? (
              <ToggleRight size={22} className="text-emerald-700 dark:text-emerald-400" />
            ) : (
              <ToggleLeft size={22} className="text-ds-ink3" />
            )}
            <span className={form.is_active ? 'text-emerald-700 dark:text-emerald-400' : 'text-ds-ink3'}>
              {form.is_active ? 'Aktif' : 'Nonaktif'}
            </span>
          </button>
        </div>

        <div className="flex gap-3 pt-2">
          <button type="submit" disabled={saving} className={`${primaryBtn} flex items-center gap-2 flex-1 justify-center`}>
            <Save size={13} />
            {saving ? 'Menyimpan...' : 'Simpan'}
          </button>
          <button type="button" onClick={onClose} className={secondaryBtn}>
            Batal
          </button>
        </div>
      </form>
    </Modal>
  );
};

// ─── Product Table ────────────────────────────────────────────────────────────

interface ProductTableProps {
  insurerId: string;
  insurerName: string;
  onRequestAdd: () => void;
}

const ProductTable: React.FC<ProductTableProps> = ({ insurerId, insurerName, onRequestAdd }) => {
  const confirm = useConfirmDialog();
  const toast = useToast();
  const [products, setProducts] = useState<ProductWithInsurer[]>([]);
  const [loading, setLoading] = useState(true);
  const [editTarget, setEditTarget] = useState<SpInsurerProduct | null>(null);

  const fetchProducts = useCallback(async () => {
    setLoading(true);
    // v2.22.1 — lewat gateway; tarif komisi tidak lagi dibaca langsung dari tabel.
    const { data } = await callGateway('admin_list_insurer_products', { insurer_id: insurerId });
    setProducts((data ?? []) as ProductWithInsurer[]);
    setLoading(false);
  }, [insurerId]);

  useEffect(() => { fetchProducts(); }, [fetchProducts]);

  const handleDelete = async (id: string) => {
    const ok = await confirm({
      title: 'Hapus Produk?',
      description: 'Produk asuransi ini akan dihapus permanen.',
      confirmLabel: 'Hapus',
      cancelLabel: 'Batal',
    });
    if (!ok) return;
    const { error } = await callGateway('admin_delete_insurer_product', { product_id: id });
    if (error) {
      // Dulu toast sukses tetap muncul walau gateway menolak, jadi baris yang
      // "terhapus" muncul lagi setelah refetch.
      toast.error(`Gagal menghapus produk: ${error}`);
      return;
    }
    toast.success('Produk dihapus');
    fetchProducts();
  };

  const handleEditSave = async (data: ProductFormData) => {
    if (!editTarget) return;
    // insurer_id bukan bagian dari ProductFormData. Tanpa field ini gateway
    // menolak 400 dan seluruh perubahan kembali ke nilai lama.
    const { error } = await callGateway('admin_save_insurer_product', {
      id: editTarget.id,
      insurer_id: editTarget.insurer_id,
      ...data,
    });
    if (error) {
      toast.error(`Gagal menyimpan produk: ${error}`);
      return;
    }
    toast.success('Produk disimpan');
    setEditTarget(null);
    fetchProducts();
  };

  if (loading) {
    return <div className="py-2"><AdminSkeletonTable rows={3} cols={6} /></div>;
  }

  return (
    <div className="mt-4 space-y-3">
      {editTarget && (
        <ProductModal
          insurerName={insurerName}
          initial={editTarget}
          onSave={handleEditSave}
          onClose={() => setEditTarget(null)}
        />
      )}

      {products.length === 0 ? (
        <p className="text-xs text-ds-ink3 text-center py-3">Belum ada produk.</p>
      ) : (
        <div className="overflow-x-auto adm-mask-r">
          <table className="adm-table w-full text-[11px]">
            <thead>
              <tr className="text-2xs font-black uppercase tracking-widest text-ds-ink3 border-b adm-alpha-divider">
                <th className="text-left py-2 pr-4">Produk</th>
                <th className="text-left py-2 pr-4">Coverage</th>
                <th className="text-left py-2 pr-4">Maks. Usia</th>
                <th className="text-right py-2 pr-4">Komisi</th>
                <th className="text-right py-2 pr-4">Diskon Maks</th>
                <th className="text-right py-2 pr-4">Biaya Admin</th>
                <th className="text-center py-2 pr-4">Status</th>
                <th className="text-right py-2">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.03]">
              {products.map(p => (
                <tr key={p.id} className="hover:bg-ds-card2 transition-colors">
                  <td className="py-2.5 pr-4">
                    <span className="font-black text-ds-ink">{p.product_type}</span>
                  </td>
                  <td className="py-2.5 pr-4 text-ds-ink3">{p.vehicle_coverage}</td>
                  <td className="py-2.5 pr-4 text-ds-ink3">
                    {(p.max_vehicle_age_years ?? 0) === 0 ? 'Tidak terbatas' : `${p.max_vehicle_age_years} thn`}
                  </td>
                  <td className="py-2.5 pr-4 text-right text-emerald-700 dark:text-emerald-400 font-black">
                    {pct(p.base_commission_rate)}
                  </td>
                  <td className="py-2.5 pr-4 text-right text-amber-800 dark:text-amber-400 font-black">
                    {pct(p.max_discount_rate)}
                  </td>
                  <td className="py-2.5 pr-4 text-right text-ds-ink3">
                    {fmtIDR(p.policy_cost)}
                  </td>
                  <td className="py-2.5 pr-4 text-center">
                    <span className={`px-2 py-0.5 rounded-full text-2xs font-black uppercase tracking-widest ${
                      p.is_active
                        ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                        : 'bg-rose-500/10 text-rose-700 dark:text-rose-300'
                    }`}>
                      {p.is_active ? 'Aktif' : 'Nonaktif'}
                    </span>
                  </td>
                  <td className="py-2.5 text-right">
                    <div className="flex items-center gap-2 justify-end">
                      <button onClick={() => setEditTarget(p)} className={editBtn}>
                        <Pencil size={10} className="inline mr-1" />Edit
                      </button>
                      <button onClick={() => handleDelete(p.id)} className={dangerBtn}>
                        <Trash2 size={10} className="inline mr-1" />Hapus
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="pt-1">
        <button onClick={onRequestAdd} className={`${primaryBtn} flex items-center gap-2`}>
          <Plus size={12} />
          Tambah Produk
        </button>
      </div>
    </div>
  );
};

// ─── Insurer Card ─────────────────────────────────────────────────────────────

interface InsurerCardProps {
  insurer: SpInsurer;
  onEdit: (ins: SpInsurer) => void;
  onDelete: (id: string) => void;
  onToggleActive: (ins: SpInsurer) => void;
}

const InsurerCard: React.FC<InsurerCardProps> = ({ insurer, onEdit, onDelete, onToggleActive }) => {
  const [expanded, setExpanded] = useState(false);
  const [showAddProduct, setShowAddProduct] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const toast = useToast();
  const accent = normalizeAccent(insurer.accent_color, '#076653');
  const bullets = normalizeBullets(insurer.highlight_bullets, 3);

  const handleAddProduct = async (data: ProductFormData) => {
    const { error } = await callGateway('admin_save_insurer_product', { ...data, insurer_id: insurer.id });
    if (error) {
      // Modal tetap terbuka supaya isian tidak hilang saat server menolak.
      toast.error(`Gagal menambah produk: ${error}`);
      return;
    }
    toast.success('Produk ditambahkan');
    setShowAddProduct(false);
    setRefreshKey(k => k + 1);
  };

  return (
    <div
      className={`adm-craft-card bg-ds-card2 p-6 space-y-4 overflow-hidden ${
        !insurer.is_active ? 'opacity-65' : ''
      }`}
      style={{ '--adm-card-accent': accent } as React.CSSProperties}
    >
      <span
        aria-hidden
        className="absolute inset-x-0 top-0 h-[3px]"
        style={{ background: `linear-gradient(90deg, ${accent}, color-mix(in oklch, ${accent} 45%, #10b981))` }}
      />
      {showAddProduct && (
        <ProductModal
          insurerName={insurer.name}
          onSave={handleAddProduct}
          onClose={() => setShowAddProduct(false)}
        />
      )}

      {/* Header row */}
      <div className="flex items-start gap-4">
        <div className="adm-logo-stage adm-concentric-inner w-12 h-12 flex items-center justify-center flex-shrink-0 overflow-hidden p-1.5">
          {insurer.logo_url ? (
            <img loading="lazy" src={insurer.logo_url} alt={insurer.name} className="adm-blend-logo w-full h-full object-contain" />
          ) : (
            <ModuleIcon id="insurers" size={28} />
          )}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="font-black text-ds-ink text-sm leading-tight">{insurer.name}</h3>
            <span className="text-2xs font-black uppercase tracking-widest bg-ds-card adm-alpha-border text-ds-ink3 rounded-full px-2 py-0.5 font-mono">
              {insurer.code}
            </span>
            {insurer.featured && (
              <span className="inline-flex items-center gap-1 text-2xs font-black uppercase tracking-wider bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 adm-alpha-border rounded-full px-2 py-0.5">
                <Sparkles size={10} /> Unggulan
              </span>
            )}
            {insurer.logo_url ? (
              <span className="inline-flex items-center gap-1 text-2xs font-black uppercase tracking-wider bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 rounded-full px-2 py-0.5">
                PDF Siap
              </span>
            ) : (
              <button
                type="button"
                onClick={() => onEdit(insurer)}
                className="inline-flex items-center gap-1 text-2xs font-black uppercase tracking-wider bg-amber-500/15 text-amber-800 dark:text-amber-300 hover:bg-amber-500/25 rounded-full px-2 py-0.5 transition-colors"
              >
                Logo Belum Ada
              </button>
            )}
          </div>
          {insurer.description && (
            <p className="text-[11px] text-ds-ink3 mt-1 leading-snug line-clamp-2">{insurer.description}</p>
          )}
          {bullets.length > 0 && (
            <div className="flex items-center gap-1.5 flex-wrap mt-2">
              {bullets.map((b, i) => (
                <span key={i} className="text-2xs font-bold px-2 py-0.5 rounded-full bg-ds-card adm-alpha-border text-ds-ink2 truncate max-w-[200px]">
                  • {b}
                </span>
              ))}
            </div>
          )}
        </div>
        <button
          type="button"
          onClick={() => onToggleActive(insurer)}
          data-pressable
          className="flex-shrink-0 flex items-center gap-1.5 text-2xs font-black uppercase tracking-widest"
        >
          <AdminIconSwap swapKey={insurer.is_active ? 'on' : 'off'}>
            {insurer.is_active ? (
              <ToggleRight size={20} className="text-emerald-700 dark:text-emerald-400" />
            ) : (
              <ToggleLeft size={20} className="text-ds-ink3" />
            )}
          </AdminIconSwap>
          <span className={insurer.is_active ? 'text-emerald-700 dark:text-emerald-400' : 'text-ds-ink3'}>
            {insurer.is_active ? 'Aktif' : 'Nonaktif'}
          </span>
        </button>
      </div>

      {/* Actions */}
      <div className="flex items-center gap-2 flex-wrap">
        <button type="button" onClick={() => onEdit(insurer)} className={editBtn}>
          <Pencil size={10} className="inline mr-1" />Edit
        </button>
        <button type="button" onClick={() => onDelete(insurer.id)} className={dangerBtn}>
          <Trash2 size={10} className="inline mr-1" />Hapus
        </button>
        <button
          type="button"
          onClick={() => setExpanded(v => !v)}
          className={`${secondaryBtn} flex items-center gap-1.5`}
        >
          <Package size={11} />
          Lihat Produk
          <AdminIconSwap swapKey={expanded ? 'up' : 'down'}>
            {expanded ? <ChevronUp size={11} /> : <ChevronDown size={11} />}
          </AdminIconSwap>
        </button>
      </div>

      {/* Product accordion */}
      {expanded && (
        <div className="pt-2 border-t adm-alpha-divider">
          <ProductTable
            key={refreshKey}
            insurerId={insurer.id}
            insurerName={insurer.name}
            onRequestAdd={() => setShowAddProduct(true)}
          />
          {/* v2.8.0 — backend v1.23.0 akhirnya dapat antarmukanya (temuan audit:
              admin_get/save_insurer_api_config tidak pernah dipanggil UI). */}
          <InsurerApiConfig insurerId={insurer.id} />
        </div>
      )}
    </div>
  );
};

// ─── Main Component ───────────────────────────────────────────────────────────

const InsurerAdmin: React.FC = () => {
  const confirm = useConfirmDialog();
  const toast = useToast();
  const [insurers, setInsurers] = useState<SpInsurer[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);
  const [editTarget, setEditTarget] = useState<SpInsurer | null>(null);
  const [activeTab, setActiveTab] = useState<'insurers' | 'revenue' | 'tokens' | 'review-links'>('insurers');

  const fetchInsurers = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase.from('sp_insurers').select('*').order('sort_order', { ascending: true }).order('name', { ascending: true });
    if (error) {
      toast.error(`Gagal memuat daftar asuransi: ${error.message}`);
    } else {
      setInsurers((data ?? []) as SpInsurer[]);
    }
    setLoading(false);
  }, [toast]);

  useEffect(() => { fetchInsurers(); }, [fetchInsurers]);

  const toClayPayload = (data: InsurerFormData) => ({
    ...data,
    name: data.name.trim(),
    code: data.code.trim().toUpperCase(),
    ...(data.logo_url.trim() ? { logo_url: data.logo_url.trim() } : {}),
    accent_color: /^#[0-9a-fA-F]{6}$/.test(data.accent_color) ? data.accent_color : null,
    sort_order: Number(data.sort_order) || 0,
    highlight_bullets: data.highlight_bullets.split(/\n+/).map(s => s.trim()).filter(Boolean).slice(0, 5),
  });

  const handleAdd = async (data: InsurerFormData) => {
    const { error } = await callGateway('admin_create_insurer', toClayPayload(data) as any);
    if (error) {
      toast.error(`Gagal menambah perusahaan asuransi: ${error}`);
      return;
    }
    toast.success('Perusahaan asuransi berhasil ditambahkan');
    setShowAdd(false);
    await fetchInsurers();
  };

  const handleEdit = async (data: InsurerFormData) => {
    if (!editTarget) return;
    const { error } = await callGateway('admin_update_insurer', { insurer_id: editTarget.id, ...toClayPayload(data) });
    if (error) {
      // Keep modal open so admin never loses edited values when save fails.
      toast.error(`Gagal menyimpan perubahan asuransi: ${error}`);
      return;
    }
    toast.success('Perubahan perusahaan asuransi berhasil disimpan');
    setEditTarget(null);
    await fetchInsurers();
  };

  const handleDelete = async (id: string) => {
    const ok = await confirm({
      title: 'Hapus Perusahaan Asuransi?',
      description: 'Perusahaan asuransi ini akan dihapus. Semua produk terkait juga akan terhapus.',
      confirmLabel: 'Hapus',
      cancelLabel: 'Batal',
    });
    if (!ok) return;
    const { error } = await callGateway('admin_delete_insurer', { insurer_id: id });
    if (error) {
      toast.error(`Gagal menghapus perusahaan asuransi: ${error}`);
      return;
    }
    toast.success('Perusahaan asuransi dihapus');
    await fetchInsurers();
  };

  const handleToggleActive = async (ins: SpInsurer) => {
    const nextActive = !ins.is_active;
    const { error } = await callGateway('admin_update_insurer', { insurer_id: ins.id, is_active: nextActive });
    if (error) {
      toast.error(`Gagal mengubah status asuransi: ${error}`);
      return;
    }
    toast.success(nextActive ? `${ins.name} diaktifkan` : `${ins.name} dinonaktifkan`);
    await fetchInsurers();
  };

  return (
    <div className="space-y-8">
      {showAdd && (
        <InsurerModal onSave={handleAdd} onClose={() => setShowAdd(false)} />
      )}
      {editTarget && (
        <InsurerModal
          initial={editTarget}
          onSave={handleEdit}
          onLogoUpdated={() => { void fetchInsurers(); }}
          onClose={() => setEditTarget(null)}
        />
      )}

      {/* Header */}
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <p className="text-2xs font-black uppercase tracking-widest text-ds-ink3">
            Manajemen
          </p>
          <h1 className="text-2xl font-black text-ds-ink">Mitra Asuransi</h1>
        </div>
        {activeTab === 'insurers' && (
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={fetchInsurers}
              className={`${secondaryBtn} flex items-center gap-2`}
            >
              <RefreshCw size={12} className={loading ? 'animate-spin' : ''} />
              Refresh
            </button>
            <button
              type="button"
              onClick={() => setShowAdd(true)}
              className={`${primaryBtn} flex items-center gap-2`}
            >
              <Plus size={13} />
              Tambah Perusahaan
            </button>
          </div>
        )}
      </div>

      {/* Tab Navigation */}
      <div className="adm-mask-x flex items-center gap-1 border-b adm-alpha-divider overflow-x-auto no-scrollbar">
        {([
          { id: 'insurers',      label: 'Perusahaan',    iconId: 'insurers' },
          { id: 'revenue',       label: 'Pendapatan SurePath', iconId: 'financial' },
          { id: 'tokens',        label: 'Token Akses',   iconId: 'security' },
          { id: 'review-links',  label: 'Link Review',   iconId: 'documents' },
        ] as const).map(tab => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-2 px-4 py-3 text-xs font-black uppercase tracking-widest border-b-2 transition-colors whitespace-nowrap ${
                active
                  ? 'border-emerald-400 text-emerald-700 dark:text-emerald-400'
                  : 'border-transparent text-ds-ink3 hover:text-ds-ink2'
              }`}
            >
              <ModuleIcon id={tab.iconId} size={22} />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Tab Content */}
      {activeTab === 'insurers' && (
        <>
          {/* Stats */}
          <div className="flex items-center gap-4 flex-wrap">
            <div className="bg-ds-card2 adm-concentric-card adm-alpha-border px-5 py-3">
              <p className="text-2xs font-black uppercase tracking-widest text-ds-ink3">Total</p>
              <p className="text-xl font-black text-ds-ink">{insurers.length}</p>
            </div>
            <div className="bg-ds-card2 adm-concentric-card adm-alpha-border px-5 py-3">
              <p className="text-2xs font-black uppercase tracking-widest text-ds-ink3">Aktif</p>
              <p className="text-xl font-black text-emerald-700 dark:text-emerald-400">{insurers.filter(i => i.is_active).length}</p>
            </div>
            <div className="bg-ds-card2 adm-concentric-card adm-alpha-border px-5 py-3">
              <p className="text-2xs font-black uppercase tracking-widest text-ds-ink3">Nonaktif</p>
              <p className="text-xl font-black text-rose-700 dark:text-rose-300">{insurers.filter(i => !i.is_active).length}</p>
            </div>
          </div>

          {/* Grid */}
          {loading ? (
            <AdminCardGridSkeleton count={4} />
          ) : insurers.length === 0 ? (
            <div className="text-center py-16 text-ds-ink3 text-sm font-bold">
              Belum ada perusahaan asuransi. Klik "Tambah Perusahaan" untuk memulai.
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {insurers.map(ins => (
                <InsurerCard
                  key={ins.id}
                  insurer={ins}
                  onEdit={setEditTarget}
                  onDelete={handleDelete}
                  onToggleActive={handleToggleActive}
                />
              ))}
            </div>
          )}
        </>
      )}

      {activeTab === 'tokens' && <InsurerTokenManagement insurers={insurers} />}
      {activeTab === 'revenue' && <InsurerRevenueSection mode="config" />}
      {activeTab === 'review-links' && <ReviewLinkManagement />}
    </div>
  );
};

// ─── Insurer Token Management Sub-Component ──────────────────────────────────

interface InsurerToken {
  id: string;
  insurer_id: string;
  token?: string | null; // v2.10.2: tidak lagi dikembalikan (hash saja)
  email: string;
  expires_at: string;
  used_at: string | null;
  created_at: string;
  insurer_name?: string;
}

const InsurerTokenManagement: React.FC<{ insurers: SpInsurer[] }> = ({ insurers }) => {
  const confirm = useConfirmDialog();
  const toast = useToast();
  const [tokens, setTokens] = useState<InsurerToken[]>([]);
  const [loading, setLoading] = useState(true);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [generatingFor, setGeneratingFor] = useState<string | null>(null);
  const [generatedLink, setGeneratedLink] = useState<{ insurerName: string; link: string; email: string } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data, error } = await callGateway('admin_list_insurer_tokens', { limit: 200 });
      if (error) throw new Error(error);
      setTokens(data ?? []);
    } catch (e: any) {
      console.error('Token load:', e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const handleRevoke = async (tokenId: string, insurerName: string) => {
    const ok = await confirm({
      title: 'Hapus Token Akses?',
      description: `Token akses untuk ${insurerName} akan dihapus. Insurer akan langsung logout dari dashboard.`,
      confirmLabel: 'Hapus Token',
      cancelLabel: 'Batal',
    });
    if (!ok) return;
    try {
      const { error } = await callGateway('admin_revoke_insurer_token', { token_id: tokenId });
      if (error) throw new Error(error);
      toast.success('Token dihapus');
      load();
    } catch (e: any) {
      console.warn(`Gagal hapus token: ${e.message}`);
    }
  };

  const handleGenerate = async (insurerId: string) => {
    setGeneratingFor(insurerId);
    try {
      const { data, error } = await callGateway('admin_generate_insurer_token', { insurer_id: insurerId });
      if (error) throw new Error(error);
      setGeneratedLink({
        insurerName: data.insurer_name,
        link: data.magic_link,
        email: data.email,
      });
      load();
    } catch (e: any) {
      console.warn(`Gagal generate token: ${e.message}`);
    } finally {
      setGeneratingFor(null);
    }
  };

  const handleCopy = (text: string, id: string) => {
    navigator.clipboard.writeText(text).then(() => {
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2000);
    });
  };

  const isExpired = (expiresAt: string) => new Date(expiresAt) < new Date();

  return (
    <div className="space-y-6">
      {/* Generate token for insurer */}
      <div className="bg-ds-card2 border border-ds-border rounded-2xl p-5">
        <p className="text-2xs font-black uppercase tracking-widest text-ds-ink3 mb-3">Generate Token Baru</p>
        <div className="flex items-center gap-3 flex-wrap">
          <select
            className="bg-ds-card border border-ds-border rounded-xl px-3 py-2 text-xs text-ds-ink focus:outline-none focus:border-emerald-500 [&>option]:bg-ds-card"
            defaultValue=""
            onChange={e => { if (e.target.value) handleGenerate(e.target.value); }}
          >
            <option value="">Pilih perusahaan asuransi…</option>
            {insurers.filter(i => i.is_active).map(ins => (
              <option key={ins.id} value={ins.id}>{ins.name}</option>
            ))}
          </select>
          {generatingFor && <Loader2 size={14} className="animate-spin text-emerald-700 dark:text-emerald-400" />}
        </div>
        {insurers.filter(i => i.is_active).length === 0 && (
          <p className="text-2xs text-amber-800 dark:text-amber-400 mt-2">⚠ Tidak ada insurer aktif. Tambahkan insurer dulu di tab Perusahaan.</p>
        )}
      </div>

      {/* Generated link modal */}
      {generatedLink && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm" onClick={() => setGeneratedLink(null)}>
          <div className="bg-ds-card border border-ds-border rounded-2xl p-6 max-w-md w-full space-y-4" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-black text-ds-ink">Token Berhasil Dibuat</h3>
              <button onClick={() => setGeneratedLink(null)} className="text-ds-ink3 hover:text-ds-ink"><X size={16} /></button>
            </div>
            <p className="text-xs text-ds-ink3">Untuk: <span className="text-ds-ink font-bold">{generatedLink.insurerName}</span> ({generatedLink.email})</p>
            <div className="bg-black/30 border border-ds-border rounded-xl p-3">
              <p className="text-2xs font-bold uppercase tracking-widest text-ds-ink3 mb-1">Magic Link (kirim ke PIC insurer):</p>
              <p className="text-xs text-emerald-400 font-mono break-all">{generatedLink.link}</p>
            </div>
            <button
              onClick={() => handleCopy(generatedLink.link, 'generated')}
              className="w-full py-2.5 rounded-xl bg-emerald-500 text-white text-xs font-black uppercase tracking-widest flex items-center justify-center gap-2 hover:bg-emerald-400"
            >
              {copiedId === 'generated' ? <><Check size={13} /> Tersalin!</> : <><Copy size={13} /> Copy Link</>}
            </button>
            <p className="text-2xs text-ds-ink3 text-center">Token berlaku 7 hari, auto-renew setiap insurer buka dashboard.</p>
          </div>
        </div>
      )}

      {/* Active tokens list */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <p className="text-2xs font-black uppercase tracking-widest text-ds-ink3">Token Aktif ({tokens.filter(t => !isExpired(t.expires_at)).length})</p>
          <button onClick={load} className="text-2xs font-bold text-emerald-700 dark:text-emerald-400 hover:text-emerald-300 flex items-center gap-1">
            <RefreshCw size={10} /> Refresh
          </button>
        </div>
        {loading ? (
          <div className="text-center py-8 text-ds-ink3 text-xs">Memuat token…</div>
        ) : tokens.length === 0 ? (
          <div className="text-center py-8 text-ds-ink3 text-xs">
            Belum ada token akses. Generate token baru di atas untuk memberikan akses dashboard ke insurer.
          </div>
        ) : (
          <div className="space-y-2">
            {tokens.map(t => {
              const expired = isExpired(t.expires_at);
              return (
                <div key={t.id} className={`bg-ds-card2 border ${expired ? 'border-rose-500/20' : 'border-ds-border'} rounded-2xl p-4`}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-bold text-ds-ink">{t.insurer_name ?? 'Unknown'}</p>
                        {expired ? (
                          <span className="text-2xs font-black uppercase tracking-widest px-1.5 py-0.5 rounded-full bg-rose-500/10 text-rose-700 dark:text-rose-300">Expired</span>
                        ) : (
                          <span className="text-2xs font-black uppercase tracking-widest px-1.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-400">Active</span>
                        )}
                      </div>
                      <p className="text-2xs text-ds-ink3 font-mono mt-0.5">{t.email}</p>
                      <div className="flex items-center gap-3 mt-2 text-2xs text-ds-ink3">
                        <span>Dibuat: {new Date(t.created_at).toLocaleDateString('id-ID')}</span>
                        <span>Expire: {new Date(t.expires_at).toLocaleDateString('id-ID')}</span>
                        {t.used_at && <span>Last used: {new Date(t.used_at).toLocaleDateString('id-ID')}</span>}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {/* v2.10.2: token hanya disimpan sebagai hash, jadi link lama tidak
                          bisa disalin ulang. Insurer kini bisa masuk dengan email
                          terdaftar; buat token baru bila tetap perlu link. */}
                      <button
                        onClick={() => handleRevoke(t.id, t.insurer_name ?? 'insurer')}
                        className="p-2 rounded-lg bg-ds-card2 text-ds-ink3 hover:text-rose-400 hover:bg-ds-card2 transition-colors"
                        title="Revoke token"
                      >
                        <Ban size={12} />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

// ─── Review Link Management Sub-Component ────────────────────────────────────

interface ReviewToken {
  id: string;
  token: string;
  order_id: string;
  expires_at: string;
  insurer_action: string | null;
  insurer_notes: string | null;
  actioned_at: string | null;
  accessed_count: number;
  last_accessed_at: string | null;
  created_at: string;
  review_url: string | null;
  order_number: string | null;
  client_name: string | null;
  product_name: string | null;
  insurer_name: string | null;
  order_status: string | null;
}

const ReviewLinkManagement: React.FC = () => {
  const [tokens, setTokens] = useState<ReviewToken[]>([]);
  const [loading, setLoading] = useState(true);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [filter, setFilter] = useState<'all' | 'pending' | 'actioned' | 'expired'>('all');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data, error } = await callGateway('admin_list_review_tokens', { limit: 200 });
      if (error) throw new Error(error);
      setTokens(data ?? []);
    } catch (e: any) {
      console.error('Review tokens load:', e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const handleCopy = (url: string, id: string) => {
    navigator.clipboard.writeText(url).then(() => {
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2000);
    });
  };

  const isExpired = (expiresAt: string) => new Date(expiresAt) < new Date();

  const filtered = tokens.filter(t => {
    if (filter === 'pending') return !t.insurer_action && !isExpired(t.expires_at);
    if (filter === 'actioned') return !!t.insurer_action;
    if (filter === 'expired') return isExpired(t.expires_at) && !t.insurer_action;
    return true;
  });

  return (
    <div className="space-y-6">
      {/* Filter tabs */}
      <div className="flex items-center gap-2">
        {([
          { id: 'all',      label: 'Semua' },
          { id: 'pending',  label: 'Menunggu' },
          { id: 'actioned', label: 'Sudah Diproses' },
          { id: 'expired',  label: 'Kedaluwarsa' },
        ] as const).map(f => (
          <button
            key={f.id}
            onClick={() => setFilter(f.id)}
            className={`px-3 py-1.5 rounded-xl text-2xs font-black uppercase tracking-widest transition-colors ${
              filter === f.id ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20' : 'bg-ds-card2 text-ds-ink3 border border-ds-border'
            }`}
          >
            {f.label}
          </button>
        ))}
        <button onClick={load} className="ml-auto text-2xs font-bold text-emerald-700 dark:text-emerald-400 hover:text-emerald-300 flex items-center gap-1">
          <RefreshCw size={10} /> Refresh
        </button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="bg-ds-card2 border border-ds-border rounded-2xl px-4 py-3">
          <p className="text-2xs font-black uppercase tracking-widest text-ds-ink3">Total</p>
          <p className="text-lg font-black text-ds-ink">{tokens.length}</p>
        </div>
        <div className="bg-ds-card2 border border-ds-border rounded-2xl px-4 py-3">
          <p className="text-2xs font-black uppercase tracking-widest text-ds-ink3">Menunggu</p>
          <p className="text-lg font-black text-amber-800 dark:text-amber-400">{tokens.filter(t => !t.insurer_action && !isExpired(t.expires_at)).length}</p>
        </div>
        <div className="bg-ds-card2 border border-ds-border rounded-2xl px-4 py-3">
          <p className="text-2xs font-black uppercase tracking-widest text-ds-ink3">Diproses</p>
          <p className="text-lg font-black text-emerald-700 dark:text-emerald-400">{tokens.filter(t => t.insurer_action).length}</p>
        </div>
        <div className="bg-ds-card2 border border-ds-border rounded-2xl px-4 py-3">
          <p className="text-2xs font-black uppercase tracking-widest text-ds-ink3">Expired</p>
          <p className="text-lg font-black text-rose-700 dark:text-rose-300">{tokens.filter(t => isExpired(t.expires_at) && !t.insurer_action).length}</p>
        </div>
      </div>

      {/* Token list */}
      {loading ? (
        <div className="text-center py-8 text-ds-ink3 text-xs">Memuat review links…</div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-8 text-ds-ink3 text-xs">
          Tidak ada review link untuk filter ini. Link otomatis dibuat saat operator menyetujui pengajuan polis.
        </div>
      ) : (
        <div className="space-y-2">
          {filtered.map(t => {
            const expired = isExpired(t.expires_at);
            return (
              <div key={t.id} className={`bg-ds-card2 border ${expired ? 'border-rose-500/20' : 'border-ds-border'} rounded-2xl p-4`}>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="text-sm font-bold text-ds-ink">{t.order_number ?? t.order_id.slice(0, 8)}</p>
                      <span className="text-2xs text-ds-ink3">{t.insurer_name ?? '-'}</span>
                      {t.insurer_action ? (
                        <span className={`text-2xs font-black uppercase tracking-widest px-1.5 py-0.5 rounded-full ${
                          t.insurer_action === 'APPROVED' ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                          : t.insurer_action === 'REQUEST_INFO' ? 'bg-amber-500/10 text-amber-800 dark:text-amber-400'
                          : 'bg-rose-500/10 text-rose-700 dark:text-rose-300'
                        }`}>
                          {t.insurer_action}
                        </span>
                      ) : expired ? (
                        <span className="text-2xs font-black uppercase tracking-widest px-1.5 py-0.5 rounded-full bg-rose-500/10 text-rose-700 dark:text-rose-300">Expired</span>
                      ) : (
                        <span className="text-2xs font-black uppercase tracking-widest px-1.5 py-0.5 rounded-full bg-blue-500/10 text-blue-700 dark:text-blue-400">Pending</span>
                      )}
                    </div>
                    <p className="text-xs text-ds-ink3 mt-0.5">{t.client_name ?? '-'} · {t.product_name ?? '-'}</p>
                    {t.insurer_notes && (
                      <p className="text-2xs text-ds-ink3 mt-1 italic">"{t.insurer_notes}"</p>
                    )}
                    <div className="flex items-center gap-3 mt-2 text-2xs text-ds-ink3">
                      <span>Dibuat: {new Date(t.created_at).toLocaleDateString('id-ID')}</span>
                      <span>Akses: {t.accessed_count}x</span>
                      {t.last_accessed_at && <span>Last: {new Date(t.last_accessed_at).toLocaleDateString('id-ID')}</span>}
                    </div>
                  </div>
                  {t.review_url && !t.insurer_action && (
                    <button
                      onClick={() => handleCopy(t.review_url!, t.id)}
                      className="p-2 rounded-lg bg-ds-card2 text-ds-ink3 hover:text-emerald-400 hover:bg-ds-card2 transition-colors shrink-0"
                      title="Copy review link"
                    >
                      {copiedId === t.id ? <Check size={12} /> : <Copy size={12} />}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default InsurerAdmin;
