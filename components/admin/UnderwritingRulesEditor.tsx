import React, { useState } from 'react';
import { Plus, Sparkles, Trash2 } from 'lucide-react';
import {
  OONA_BINDER_PRESETS,
  UW_USE_CATEGORIES,
  UW_VEHICLE_CLASSES,
  sanitizeUwRules,
  type UwAgeLoading,
  type UwRules,
  type UwUseCategory,
} from '../../supabase/functions/_shared/underwriting';
import PriorPolicyWaiverEditor from './PriorPolicyWaiverEditor';
import { resolvePriorPolicyWaiver } from '../../services/priorPolicyWaiver';

/**
 * v2.19.0 — editor aturan underwriting & T&C per produk asuransi.
 *
 * Nilai yang disimpan adalah JSON `sp_insurer_products.uw_rules`. Wizard
 * pembelian Agent App dan data-gateway (create_policy_order) membaca aturan
 * yang sama lewat engine supabase/functions/_shared/underwriting.ts, jadi
 * perubahan di sini langsung berlaku di alur pembelian tanpa deploy kode.
 */

interface Props {
  value: UwRules | null | undefined;
  onChange: (next: UwRules | null) => void;
  coverage: string;
  /** Nama asuransi produk ini, untuk bawaan copy polis sebelumnya (OONA). */
  insurerName?: string;
}

const inputCls =
  'w-full rounded-xl border border-ds-border bg-ds-card px-3 py-2 text-sm text-ds-ink focus:outline-none focus:ring-2 focus:ring-brand-500';
const labelCls = 'block text-2xs font-bold uppercase tracking-wide text-ds-ink3 mb-1';

const EMPTY_RULES: UwRules = { version: 1 };

const lines = (v: string[] | undefined) => (v ?? []).join('\n');
const parseLines = (v: string) => v.split('\n').map(x => x.trim()).filter(Boolean);
const numOrNull = (v: string): number | null => {
  const n = Number(v.replace(/[^\d.]/g, ''));
  return v.trim() === '' || !Number.isFinite(n) ? null : n;
};

/** "Label: nilai" per baris ⇄ [{label, value}] */
const termsToText = (items: UwRules['deductibles']) => (items ?? []).map(d => `${d.label}: ${d.value}`).join('\n');
const textToTerms = (v: string) => parseLines(v).map(line => {
  const i = line.indexOf(':');
  return i > 0
    ? { label: line.slice(0, i).trim(), value: line.slice(i + 1).trim() }
    : { label: line, value: '' };
});

/** "Merek: tahun" per baris ⇄ [{make, max_age_years}] */
const makeLimitsToText = (items: UwRules['make_age_limits']) => (items ?? []).map(m => `${m.make}: ${m.max_age_years}`).join('\n');
const textToMakeLimits = (v: string) => parseLines(v).flatMap(line => {
  const i = line.lastIndexOf(':');
  if (i <= 0) return [];
  const years = Number(line.slice(i + 1).trim());
  return Number.isFinite(years) ? [{ make: line.slice(0, i).trim(), max_age_years: years }] : [];
});

/**
 * Textarea yang menyimpan teks mentahnya sendiri, supaya baris kosong dan
 * baris yang sedang diketik tidak hilang saat nilai di-parse ulang.
 */
const ListArea: React.FC<{
  label: string; hint?: string; initial: string; rows?: number; onCommit: (text: string) => void;
}> = ({ label, hint, initial, rows = 3, onCommit }) => {
  const [text, setText] = useState(initial);
  return (
    <div>
      <label className={labelCls}>{label}</label>
      <textarea
        className={`${inputCls} resize-y font-mono text-xs leading-relaxed`}
        rows={rows}
        value={text}
        onChange={e => { setText(e.target.value); onCommit(e.target.value); }}
      />
      {hint && <p className="mt-1 text-2xs text-ds-ink3">{hint}</p>}
    </div>
  );
};

const UnderwritingRulesEditor: React.FC<Props> = ({ value, onChange, coverage, insurerName = '' }) => {
  const rules = value ?? null;
  // Kunci render ulang textarea saat preset dimuat (teks mentah di-reset).
  const [revision, setRevision] = useState(0);
  const enabled = Boolean(rules);

  const update = (patch: Partial<UwRules>) => onChange({ ...(rules ?? EMPTY_RULES), ...patch, version: 1 });

  const loadPreset = () => {
    const key = coverage === 'TLO' ? 'TLO' : 'COMPREHENSIVE';
    const preset = sanitizeUwRules(OONA_BINDER_PRESETS[key]);
    // Pengaturan copy polis sebelumnya bukan bagian dari binder: dipertahankan.
    onChange(preset && rules?.prior_policy_waiver ? { ...preset, prior_policy_waiver: rules.prior_policy_waiver } : preset);
    setRevision(r => r + 1);
  };

  const loadings = rules?.age_loadings ?? [];
  const setLoading = (i: number, patch: Partial<UwAgeLoading>) =>
    update({ age_loadings: loadings.map((l, idx) => (idx === i ? { ...l, ...patch } : l)) });

  const excludedUses = new Set<UwUseCategory>(rules?.excluded_use_categories ?? []);
  const toggleUse = (u: UwUseCategory) => {
    const next = new Set<UwUseCategory>(excludedUses);
    if (next.has(u)) next.delete(u); else next.add(u);
    update({ excluded_use_categories: [...next] });
  };

  return (
    <div className="space-y-4 rounded-[20px] border border-ds-border bg-ds-card p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-black uppercase tracking-widest text-ds-ink">Aturan penerimaan</p>
          <p className="mt-0.5 text-2xs text-ds-ink3">
            Dipakai Apps Mitra untuk menentukan apakah asuransi ini bisa dibeli, perlu ditinjau, atau ditolak.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={loadPreset}
            className="inline-flex items-center gap-1.5 rounded-xl border border-brand-500/40 bg-brand-50 px-3 py-2 text-xs font-bold text-brand-700"
          >
            <Sparkles size={14} /> Isi dari binder OONA
          </button>
          <button
            type="button"
            onClick={() => { onChange(enabled ? null : { ...EMPTY_RULES }); setRevision(r => r + 1); }}
            className="rounded-xl border border-ds-border px-3 py-2 text-xs font-bold text-ds-ink2"
          >
            {enabled ? 'Nonaktifkan aturan' : 'Aktifkan aturan'}
          </button>
        </div>
      </div>

      {!enabled ? (
        <p className="rounded-xl bg-ds-card2 px-3 py-2 text-2xs text-ds-ink3">
          Belum ada aturan: produk selalu dianggap memenuhi syarat (hanya batas usia kendaraan di atas yang berlaku).
          {' '}
          {resolvePriorPolicyWaiver({ insurer_name: insurerName }).enabled
            ? 'Polis sebelumnya diterima dari asuransi mana pun (bawaan produk OONA). Aktifkan aturan untuk mengubahnya.'
            : 'Polis sebelumnya tidak diterima. Aktifkan aturan untuk mengaturnya.'}
        </p>
      ) : (
        <div key={revision} className="space-y-4">
          <div>
            <label className={labelCls}>Sumber aturan</label>
            <input
              className={inputCls}
              defaultValue={rules?.source ?? ''}
              onChange={e => update({ source: e.target.value || null })}
              placeholder="Misalnya Binder OONA 2026"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>Maks. harga pertanggungan (Rp)</label>
              <input className={inputCls} inputMode="numeric" defaultValue={rules?.max_sum_insured ?? ''}
                onChange={e => update({ max_sum_insured: numOrNull(e.target.value) })} />
            </div>
            <div>
              <label className={labelCls}>Ditinjau asuransi bila di atas (Rp)</label>
              <input className={inputCls} inputMode="numeric" defaultValue={rules?.refer_sum_insured_above ?? ''}
                onChange={e => update({ refer_sum_insured_above: numOrNull(e.target.value) })} />
            </div>
            {UW_VEHICLE_CLASSES.map(c => (
              <div key={c.value}>
                <label className={labelCls}>Maks. usia · {c.label} (tahun)</label>
                <input className={inputCls} inputMode="numeric" defaultValue={rules?.max_age?.[c.value] ?? ''}
                  onChange={e => update({ max_age: { ...(rules?.max_age ?? {}), [c.value]: numOrNull(e.target.value) } })} />
              </div>
            ))}
            <div>
              <label className={labelCls}>Mobil baru tanpa survei: BSTK maks. (hari kerja)</label>
              <input className={inputCls} inputMode="numeric" defaultValue={rules?.brand_new_bstk_max_working_days ?? ''}
                onChange={e => update({ brand_new_bstk_max_working_days: numOrNull(e.target.value) })} />
            </div>
            <div>
              <label className={labelCls}>Min. foto mobil bekas</label>
              <input className={inputCls} inputMode="numeric" defaultValue={rules?.min_photos ?? ''}
                onChange={e => update({ min_photos: numOrNull(e.target.value) })} />
            </div>
            <div>
              <label className={labelCls}>Maks. kursi PA penumpang</label>
              <input className={inputCls} inputMode="numeric" defaultValue={rules?.max_pa_passenger_seats ?? ''}
                onChange={e => update({ max_pa_passenger_seats: numOrNull(e.target.value) })} />
            </div>
          </div>

          <div>
            <p className={labelCls}>Penggunaan yang tidak diterima</p>
            <div className="flex flex-wrap gap-2">
              {UW_USE_CATEGORIES.map(u => {
                const on = excludedUses.has(u.value);
                return (
                  <button
                    key={u.value}
                    type="button"
                    aria-pressed={on}
                    onClick={() => toggleUse(u.value)}
                    className={`rounded-full border px-3 py-1.5 text-xs font-semibold ${on ? 'border-rose-400 bg-rose-50 text-rose-700' : 'border-ds-border text-ds-ink2'}`}
                  >
                    {u.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap gap-4">
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-ds-ink2">
              <input type="checkbox" checked={rules?.exclude_sport_car === true}
                onChange={e => update({ exclude_sport_car: e.target.checked })} />
              Tolak mobil sport
            </label>
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-ds-ink2">
              <input type="checkbox" checked={rules?.allow_ev !== false}
                onChange={e => update({ allow_ev: e.target.checked })} />
              Terima mobil listrik (EV)
            </label>
          </div>

          <PriorPolicyWaiverEditor
            value={rules?.prior_policy_waiver}
            insurerName={insurerName}
            onChange={next => {
              const base = { ...(rules ?? EMPTY_RULES), version: 1 as const };
              if (next) onChange({ ...base, prior_policy_waiver: next });
              else { const { prior_policy_waiver: _drop, ...rest } = base; onChange(rest); }
            }}
          />

          <div>
            <div className="mb-1 flex items-center justify-between">
              <p className={labelCls}>Tambahan tarif menurut usia</p>
              <button
                type="button"
                onClick={() => update({ age_loadings: [...loadings, { vehicle_class: 'ALL', from_age: 6, to_age: 10, rate_pct: 5, per_year: true }] })}
                className="inline-flex items-center gap-1 text-2xs font-bold text-brand-700"
              >
                <Plus size={12} /> Tambah
              </button>
            </div>
            {loadings.length === 0 && <p className="text-2xs text-ds-ink3">Tanpa tambahan tarif.</p>}
            <div className="space-y-2">
              {loadings.map((l, i) => (
                <div key={i} className="grid grid-cols-[1.4fr_repeat(3,0.8fr)_auto_auto] items-center gap-2">
                  <select className={inputCls} value={l.vehicle_class}
                    onChange={e => setLoading(i, { vehicle_class: e.target.value as UwAgeLoading['vehicle_class'] })}>
                    <option value="ALL">Semua kelas</option>
                    {UW_VEHICLE_CLASSES.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
                  </select>
                  <input aria-label="Dari usia" className={inputCls} inputMode="numeric" value={l.from_age}
                    onChange={e => setLoading(i, { from_age: Number(e.target.value) || 0 })} />
                  <input aria-label="Sampai usia" className={inputCls} inputMode="numeric" value={l.to_age}
                    onChange={e => setLoading(i, { to_age: Number(e.target.value) || 0 })} />
                  <input aria-label="Tarif persen" className={inputCls} inputMode="decimal" value={l.rate_pct}
                    onChange={e => setLoading(i, { rate_pct: Number(e.target.value) || 0 })} />
                  <label className="inline-flex items-center gap-1 text-2xs text-ds-ink2">
                    <input type="checkbox" checked={l.per_year} onChange={e => setLoading(i, { per_year: e.target.checked })} />
                    per tahun
                  </label>
                  <button type="button" aria-label="Hapus tambahan tarif" onClick={() => update({ age_loadings: loadings.filter((_, idx) => idx !== i) })}
                    className="text-ds-ink3 hover:text-rose-600"><Trash2 size={14} /></button>
                </div>
              ))}
            </div>
            <p className="mt-1 text-2xs text-ds-ink3">
              Isinya: kelas, dari usia, sampai usia, dan tarif % dari premi dasar. "Per tahun" berarti tarifnya dikalikan jumlah tahun.
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <ListArea label="Merek tidak diterima" hint="Satu merek per baris." initial={lines(rules?.excluded_makes)}
              onCommit={t => update({ excluded_makes: parseLines(t) })} />
            <ListArea label="Batas usia per merek" hint="Format: Merek: tahun" initial={makeLimitsToText(rules?.make_age_limits)}
              onCommit={t => update({ make_age_limits: textToMakeLimits(t) })} />
            <ListArea label="Leasing tidak diterima" hint="Satu perusahaan per baris." initial={lines(rules?.excluded_leasing_companies)}
              onCommit={t => update({ excluded_leasing_companies: parseLines(t) })} />
            <ListArea label="Syarat penerimaan" hint="Satu syarat per baris." initial={lines(rules?.subjectivities)}
              onCommit={t => update({ subjectivities: parseLines(t) })} />
          </div>
          <ListArea label="Risiko sendiri (deductible)" hint="Format: Jenis kerugian: nilai" rows={6}
            initial={termsToText(rules?.deductibles)} onCommit={t => update({ deductibles: textToTerms(t) })} />
          <ListArea label="Klausula" hint="Satu klausula per baris." rows={5}
            initial={lines(rules?.clauses)} onCommit={t => update({ clauses: parseLines(t) })} />
          <ListArea label="Pengecualian" hint="Satu pengecualian per baris." rows={4}
            initial={lines(rules?.exclusions)} onCommit={t => update({ exclusions: parseLines(t) })} />
        </div>
      )}
    </div>
  );
};

export default UnderwritingRulesEditor;
