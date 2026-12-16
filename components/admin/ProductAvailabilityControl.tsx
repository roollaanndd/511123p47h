// ProductAvailabilityControl.tsx — Admin switch "Dijual" / "Segera hadir" for
// the non-vehicle products. Lives in Ops Console › Siaran & Kendali, under the
// broadcast composer. Saved to sp_website_config (product_availability).

import React, { useEffect, useMemo, useState } from 'react';
import { Hourglass, Loader2, PackageCheck, Save } from 'lucide-react';
import {
  GATED_PRODUCTS,
  MAX_COMING_SOON_NOTE,
  defaultProductAvailability,
  fetchProductAvailability,
  saveProductAvailability,
  type GatedProductCode,
  type ProductAvailabilityConfig,
  type ProductAvailabilityStatus,
} from '../../services/productAvailability';
import { useToast } from '../ui';
import { ADMIN_ICON_STROKE, AdminSkeleton } from './dashboard/ui';

const inputCls =
  'w-full rounded-xl bg-ds-card adm-alpha-border px-3.5 py-2.5 text-xs font-semibold text-ds-ink outline-none focus:border-emerald-500/60 transition-colors';

export const ProductAvailabilityControl: React.FC = () => {
  const toast = useToast();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState<ProductAvailabilityConfig>(defaultProductAvailability());
  const [form, setForm] = useState<ProductAvailabilityConfig>(defaultProductAvailability());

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

  const dirty = useMemo(
    () => GATED_PRODUCTS.some(({ code }) =>
      form.products[code].status !== saved.products[code].status
      || form.products[code].note.trim() !== saved.products[code].note.trim()),
    [form, saved],
  );
  const soonCount = GATED_PRODUCTS.filter(({ code }) => form.products[code].status === 'coming_soon').length;

  const setStatus = (code: GatedProductCode, status: ProductAvailabilityStatus) =>
    setForm((prev) => ({ ...prev, products: { ...prev.products, [code]: { ...prev.products[code], status } } }));
  const setNote = (code: GatedProductCode, note: string) =>
    setForm((prev) => ({ ...prev, products: { ...prev.products, [code]: { ...prev.products[code], note: note.slice(0, MAX_COMING_SOON_NOTE) } } }));

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await saveProductAvailability(form);
      if ('error' in res) { toast.error(res.error); return; }
      setSaved(res.data);
      setForm(res.data);
      const n = GATED_PRODUCTS.filter(({ code }) => res.data.products[code].status === 'coming_soon').length;
      toast.success(n > 0 ? `${n} produk ditandai Segera hadir` : 'Semua produk kembali bisa dijual');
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

  return (
    <section className="adm-craft-card bg-ds-card p-5 sm:p-6 space-y-4" data-testid="product-availability-control" aria-labelledby="pa-ctl-title">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0">
          <PackageCheck size={18} strokeWidth={ADMIN_ICON_STROKE} className="mt-0.5 text-emerald-600 dark:text-emerald-400 flex-shrink-0" />
          <div className="min-w-0">
            <h3 id="pa-ctl-title" className="text-sm font-black text-ds-ink">Status Produk non-kendaraan</h3>
            <p className="text-xs text-ds-ink3 mt-0.5 leading-relaxed">
              Produk "Segera hadir" tetap tampil di Agent App dan aplikasi nasabah dengan label, tapi tidak bisa dibeli
              atau dibuatkan penawaran. Mobil dan motor diatur di katalog asuransi.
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

      <ul className="space-y-2.5">
        {GATED_PRODUCTS.map(({ code, label, desc }) => {
          const entry = form.products[code];
          const soon = entry.status === 'coming_soon';
          return (
            <li key={code} className="adm-concentric-inner adm-alpha-border bg-ds-card2/60 p-3.5 space-y-2.5">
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
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => setStatus(code, opt.id)}
                        className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-[10px] text-xs font-bold transition-colors ${
                          active
                            ? opt.id === 'live' ? 'bg-emerald-600 text-white' : 'bg-amber-500 text-amber-950'
                            : 'text-ds-ink3 hover:text-ds-ink'
                        }`}
                      >
                        {opt.id === 'coming_soon' && <Hourglass size={12} strokeWidth={ADMIN_ICON_STROKE} />}
                        {opt.text}
                      </button>
                    );
                  })}
                </div>
              </div>
              {soon && (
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
        })}
      </ul>

      <p className="text-2xs text-ds-ink3">
        {soonCount > 0 ? `${soonCount} dari ${GATED_PRODUCTS.length} produk ditandai Segera hadir.` : 'Semua produk sedang dijual.'}
        {dirty ? ' Ada perubahan yang belum disimpan.' : ''}
      </p>
    </section>
  );
};

export default ProductAvailabilityControl;
