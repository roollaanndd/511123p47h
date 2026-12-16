// ProductAvailabilityControl.tsx — Admin control for the non-vehicle products:
// "Dijual" / "Segera hadir" plus the readiness criteria each product must meet
// before it may be sold. Lives in Ops Console › Siaran & Kendali, under the
// broadcast composer. Saved to sp_website_config (product_availability).
//
// "Dijual" unlocks only when the product has a buy flow in the apps and every
// criterion is ticked. The service enforces the same rule when it saves and
// reads, so the screen cannot be bypassed by editing the row.

import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Circle, Hourglass, Loader2, Lock, PackageCheck, Save, ShieldAlert } from 'lucide-react';
import {
  FLOW_PRODUCTS,
  GATED_PRODUCTS,
  MAX_COMING_SOON_NOTE,
  PLANNED_PRODUCTS,
  READINESS_CRITERIA,
  criteriaProgress,
  defaultProductAvailability,
  fetchProductAvailability,
  saveProductAvailability,
  sellBlocker,
  type GatedProductCode,
  type GatedProductMeta,
  type ProductAvailabilityConfig,
  type ProductAvailabilityStatus,
  type ReadinessCriterionId,
} from '../../services/productAvailability';
import { useToast } from '../ui';
import { ADMIN_ICON_STROKE, AdminSkeleton } from './dashboard/ui';

const inputCls =
  'w-full rounded-xl bg-ds-card adm-alpha-border px-3.5 py-2.5 text-xs font-semibold text-ds-ink outline-none focus:border-emerald-500/60 transition-colors';

function sameEntry(a: ProductAvailabilityConfig, b: ProductAvailabilityConfig, code: GatedProductCode): boolean {
  const x = a.products[code];
  const y = b.products[code];
  if (x.status !== y.status || x.note.trim() !== y.note.trim()) return false;
  return READINESS_CRITERIA.every(({ id }) => x.criteria[id] === y.criteria[id]);
}

export const ProductAvailabilityControl: React.FC = () => {
  const toast = useToast();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState<ProductAvailabilityConfig>(defaultProductAvailability());
  const [form, setForm] = useState<ProductAvailabilityConfig>(defaultProductAvailability());
  const [open, setOpen] = useState<GatedProductCode | null>(null);

  useEffect(() => {
    let alive = true;
    void fetchProductAvailability(true).then((cfg) => {
      if (!alive) return;
      setSaved(cfg);
      setForm(cfg);
      setLoading(false);
    });
    return () => { alive = false; };
  }, []);

  const dirty = useMemo(() => GATED_PRODUCTS.some(({ code }) => !sameEntry(form, saved, code)), [form, saved]);
  const liveCount = GATED_PRODUCTS.filter(({ code }) => form.products[code].status === 'live').length;

  const patch = (code: GatedProductCode, fn: (e: ProductAvailabilityConfig['products'][GatedProductCode]) => ProductAvailabilityConfig['products'][GatedProductCode]) =>
    setForm((prev) => ({ ...prev, products: { ...prev.products, [code]: fn(prev.products[code]) } }));

  const setStatus = (code: GatedProductCode, status: ProductAvailabilityStatus) => patch(code, (e) => ({ ...e, status }));
  const setNote = (code: GatedProductCode, note: string) => patch(code, (e) => ({ ...e, note: note.slice(0, MAX_COMING_SOON_NOTE) }));
  const toggleCriterion = (code: GatedProductCode, id: ReadinessCriterionId) =>
    patch(code, (e) => {
      const criteria = { ...e.criteria, [id]: !e.criteria[id] };
      // Unticking a criterion takes a live product back to "Segera hadir".
      const status: ProductAvailabilityStatus = e.status === 'live' && sellBlocker(code, criteria) !== null ? 'coming_soon' : e.status;
      return { ...e, criteria, status };
    });

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await saveProductAvailability(form);
      if ('error' in res) { toast.error(res.error); return; }
      setSaved(res.data);
      setForm(res.data);
      const n = GATED_PRODUCTS.filter(({ code }) => res.data.products[code].status === 'live').length;
      toast.success(n > 0 ? `Tersimpan. ${n} produk non-kendaraan dijual.` : 'Tersimpan. Semua produk non-kendaraan Segera hadir.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="adm-concentric-card adm-alpha-border bg-ds-card p-6 space-y-3" role="status" aria-busy="true" aria-label="Memuat status produk…">
        <AdminSkeleton width="40%" height={16} />
        {Array.from({ length: 4 }).map((_, i) => <AdminSkeleton key={i} height={56} rounded="lg" />)}
      </div>
    );
  }

  const renderProduct = ({ code, label, desc, hasFlow }: GatedProductMeta) => {
    const entry = form.products[code];
    const blocker = sellBlocker(code, entry.criteria);
    const { done, total } = criteriaProgress(entry.criteria);
    const expanded = open === code;
    const panelId = `pa-criteria-${code}`;
    return (
      <li key={code} className="adm-concentric-inner adm-alpha-border bg-ds-card2/60 p-3.5 space-y-2.5" data-testid={`pa-product-${code}`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-xs font-black text-ds-ink">{label}</p>
            <p className="text-2xs text-ds-ink3">{desc}</p>
          </div>
          <div role="radiogroup" aria-label={`Status ${label}`} className="inline-flex rounded-xl bg-ds-card adm-alpha-border p-0.5">
            {([
              { id: 'live', text: 'Dijual' },
              { id: 'coming_soon', text: 'Segera hadir' },
            ] as const).map((opt) => {
              const active = entry.status === opt.id;
              const locked = opt.id === 'live' && blocker !== null;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  aria-disabled={locked || undefined}
                  disabled={locked}
                  title={locked ? blocker ?? undefined : undefined}
                  onClick={() => setStatus(code, opt.id)}
                  className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-[10px] text-xs font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${
                    active
                      ? opt.id === 'live' ? 'bg-emerald-600 text-white' : 'bg-amber-500 text-amber-950'
                      : 'text-ds-ink3 hover:text-ds-ink'
                  }`}
                >
                  {opt.id === 'coming_soon' && <Hourglass size={12} strokeWidth={ADMIN_ICON_STROKE} />}
                  {locked && <Lock size={11} strokeWidth={ADMIN_ICON_STROKE} />}
                  {opt.text}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <div className="h-1.5 w-24 rounded-full bg-ds-card adm-alpha-border overflow-hidden flex-shrink-0" aria-hidden="true">
              <div className="h-full bg-emerald-500 transition-all" style={{ width: `${Math.round((done / total) * 100)}%` }} />
            </div>
            <span className="text-2xs font-bold text-ds-ink2">{done}/{total} kriteria</span>
            {!hasFlow && <span className="text-2xs font-semibold text-amber-700 dark:text-amber-400">· Alur beli belum dibuat</span>}
          </div>
          <button
            type="button"
            onClick={() => setOpen(expanded ? null : code)}
            aria-expanded={expanded}
            aria-controls={panelId}
            className="text-2xs font-bold text-emerald-700 dark:text-emerald-400 hover:underline"
          >
            {expanded ? 'Tutup kriteria' : 'Lihat kriteria'}
          </button>
        </div>

        {expanded && (
          <fieldset id={panelId} className="space-y-1.5 pt-1">
            <legend className="sr-only">Kriteria siap jual {label}</legend>
            {READINESS_CRITERIA.map(({ id, label: cLabel, hint }) => {
              const checked = entry.criteria[id];
              return (
                <label key={id} className="flex items-start gap-2.5 rounded-lg px-2 py-1.5 hover:bg-ds-card cursor-pointer">
                  <input
                    type="checkbox"
                    className="sr-only peer"
                    checked={checked}
                    onChange={() => toggleCriterion(code, id)}
                  />
                  <span className="mt-0.5 flex-shrink-0 rounded-full peer-focus-visible:ring-2 peer-focus-visible:ring-emerald-500" aria-hidden="true">
                    {checked
                      ? <CheckCircle2 size={15} strokeWidth={ADMIN_ICON_STROKE} className="text-emerald-600 dark:text-emerald-400" />
                      : <Circle size={15} strokeWidth={ADMIN_ICON_STROKE} className="text-ds-ink3" />}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-xs font-semibold text-ds-ink">{cLabel}</span>
                    <span className="block text-2xs text-ds-ink3">{hint}</span>
                  </span>
                </label>
              );
            })}
            <p className="px-2 text-2xs text-ds-ink3">
              {blocker ? `Belum bisa dijual: ${blocker.charAt(0).toLowerCase()}${blocker.slice(1)}.` : 'Semua kriteria terpenuhi. Produk boleh dijual.'}
            </p>
          </fieldset>
        )}

        {entry.status === 'coming_soon' && (
          <label className="block">
            <span className="text-2xs font-bold text-ds-ink3">Pesan untuk pengguna (opsional)</span>
            <input
              type="text"
              value={entry.note}
              onChange={(e) => setNote(code, e.target.value)}
              maxLength={MAX_COMING_SOON_NOTE}
              placeholder="Mis. Mitra asuransi sedang kami siapkan."
              className={`${inputCls} mt-1`}
            />
            <span className="mt-1 block text-right text-2xs text-ds-ink3">{entry.note.length}/{MAX_COMING_SOON_NOTE}</span>
          </label>
        )}
      </li>
    );
  };

  return (
    <section className="adm-craft-card bg-ds-card p-5 sm:p-6 space-y-4" data-testid="product-availability-control" aria-labelledby="pa-ctl-title">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0">
          <PackageCheck size={18} strokeWidth={ADMIN_ICON_STROKE} className="mt-0.5 text-emerald-600 dark:text-emerald-400 flex-shrink-0" />
          <div className="min-w-0">
            <h3 id="pa-ctl-title" className="text-sm font-black text-ds-ink">Status Produk non-kendaraan</h3>
            <p className="text-xs text-ds-ink3 mt-0.5 leading-relaxed">
              Produk "Segera hadir" tampil di Apps Mitra dan aplikasi nasabah dengan label, tapi tidak bisa dibeli atau
              dibuatkan penawaran. "Dijual" baru bisa dipilih setelah semua kriteria siap jual dicentang. Mobil dan motor
              diatur di katalog asuransi.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void handleSave()}
          disabled={!dirty || saving}
          className="inline-flex items-center justify-center gap-2 h-10 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-bold flex-shrink-0 transition-colors"
        >
          {saving ? <Loader2 size={13} className="animate-spin" /> : <Save size={13} strokeWidth={ADMIN_ICON_STROKE} />}
          {saving ? 'Menyimpan…' : 'Simpan status'}
        </button>
      </div>

      <div className="flex items-start gap-2 rounded-xl bg-amber-500/10 px-3 py-2.5">
        <ShieldAlert size={14} strokeWidth={ADMIN_ICON_STROKE} className="mt-0.5 flex-shrink-0 text-amber-700 dark:text-amber-400" />
        <p className="text-2xs leading-relaxed text-ds-ink2">
          Status, pesan dan centang kriteria ini terbaca publik oleh aplikasi. Jangan tulis nama mitra yang belum diumumkan,
          tarif, atau isi perjanjian di kolom pesan.
        </p>
      </div>

      <div className="space-y-2">
        <h4 className="text-2xs font-black uppercase tracking-wide text-ds-ink3">Sudah ada alur beli</h4>
        <ul className="space-y-2.5">{FLOW_PRODUCTS.map(renderProduct)}</ul>
      </div>

      <div className="space-y-2">
        <h4 className="text-2xs font-black uppercase tracking-wide text-ds-ink3">Belum ada alur beli</h4>
        <p className="text-2xs text-ds-ink3">
          Produk ini tampil sebagai "Segera hadir". Kriteria bisa dicentang sambil disiapkan, tapi produk baru bisa dijual
          setelah alur belinya dibuat di aplikasi.
        </p>
        <ul className="space-y-2.5">{PLANNED_PRODUCTS.map(renderProduct)}</ul>
      </div>

      <p className="text-2xs text-ds-ink3">
        {liveCount > 0 ? `${liveCount} dari ${GATED_PRODUCTS.length} produk dijual.` : `Semua ${GATED_PRODUCTS.length} produk Segera hadir.`}
        {dirty ? ' Ada perubahan yang belum disimpan.' : ''}
      </p>
    </section>
  );
};

export default ProductAvailabilityControl;
