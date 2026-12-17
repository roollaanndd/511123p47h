import React, { useEffect, useMemo, useState } from 'react';
import { FileText } from 'lucide-react';
import { supabase } from '../../services/supabaseService';
import {
  cleanInsurerList,
  resolvePriorPolicyWaiver,
  type UwPriorPolicyWaiver,
} from '../../services/priorPolicyWaiver';

/**
 * v2.49.0 — pengaturan "copy polis sebelumnya pengganti foto survei" per
 * produk mobil. Disimpan di `uw_rules.prior_policy_waiver`; wizard Agent App
 * dan create_policy_order membaca nilai yang sama lewat
 * supabase/functions/_shared/priorPolicyWaiver.ts.
 *
 * Belum diatur = bawaan: produk OONA menerima copy polis sebelumnya dari
 * asuransi mana pun (v2.52.0), produk asuransi lain tidak menerima. Admin bisa
 * memilih "asuransi mana pun" atau "hanya asuransi tertentu".
 */

interface Props {
  value: UwPriorPolicyWaiver | undefined;
  onChange: (next: UwPriorPolicyWaiver | undefined) => void;
  insurerName: string;
}

const labelCls = 'block text-2xs font-bold uppercase tracking-wide text-ds-ink3 mb-1';
const inputCls =
  'w-full rounded-xl border border-ds-border bg-ds-card px-3 py-2 text-sm text-ds-ink focus:outline-none focus:ring-2 focus:ring-brand-500';

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

const PriorPolicyWaiverEditor: React.FC<Props> = ({ value, onChange, insurerName }) => {
  const [partners, setPartners] = useState<string[]>([]);
  const [partnersLoaded, setPartnersLoaded] = useState(false);

  useEffect(() => {
    let alive = true;
    supabase.from('sp_insurers').select('name').eq('is_active', true).order('name')
      .then(({ data }) => {
        if (!alive) return;
        setPartners(cleanInsurerList((data ?? []).map((r: { name: string | null }) => r.name)));
        setPartnersLoaded(true);
      });
    return () => { alive = false; };
  }, []);

  // Yang sedang berlaku: pengaturan admin, atau bawaan bila belum diatur.
  const effective = resolvePriorPolicyWaiver({ insurer_name: insurerName, uw_rules: value ? { prior_policy_waiver: value } : null });
  const current: UwPriorPolicyWaiver = value ?? { enabled: effective.enabled, any_insurer: effective.anyInsurer, accepted_insurers: effective.acceptedInsurers };
  const anyInsurer = current.any_insurer === true;
  const isDefault = !value;

  // Nama di luar daftar mitra SurePath (polis lama dari asuransi lain).
  const others = useMemo(
    () => current.accepted_insurers.filter(a => !partners.some(p => sameName(p, a))),
    [current.accepted_insurers, partners],
  );
  // Teks mentah disimpan sendiri supaya baris yang sedang diketik tidak hilang.
  const [othersText, setOthersText] = useState<string | null>(null);

  const commit = (next: UwPriorPolicyWaiver) =>
    onChange({ enabled: next.enabled, any_insurer: next.any_insurer === true, accepted_insurers: cleanInsurerList(next.accepted_insurers) });

  const togglePartner = (name: string) => {
    const on = current.accepted_insurers.some(a => sameName(a, name));
    commit({
      ...current,
      accepted_insurers: on
        ? current.accepted_insurers.filter(a => !sameName(a, name))
        : [...current.accepted_insurers, name],
    });
  };

  const commitOthers = (text: string) => {
    setOthersText(text);
    const typed = text.split('\n').map(x => x.trim()).filter(Boolean);
    const fromPartners = current.accepted_insurers.filter(a => partners.some(p => sameName(p, a)));
    commit({ ...current, accepted_insurers: [...fromPartners, ...typed] });
  };

  const noneAccepted = current.enabled && !anyInsurer && current.accepted_insurers.length === 0;

  return (
    <div className="space-y-3 rounded-xl border border-ds-border bg-ds-card2 p-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 text-xs font-bold text-ds-ink">
            <FileText size={14} className="shrink-0 text-brand-700" aria-hidden="true" />
            Copy polis sebelumnya pengganti foto survei
          </p>
          <p className="mt-0.5 text-2xs text-ds-ink3">
            Agen yang melampirkan copy polis periode lalu boleh melewati foto survei 5 sisi. Order selalu direview admin sebelum pembayaran dibuka.
          </p>
        </div>
        {!isDefault && (
          <button
            type="button"
            onClick={() => { setOthersText(null); onChange(undefined); }}
            className="shrink-0 rounded-xl border border-ds-border px-3 py-1.5 text-2xs font-bold text-ds-ink2"
          >
            Kembalikan ke bawaan
          </button>
        )}
      </div>

      <label className="inline-flex items-center gap-2 text-xs font-semibold text-ds-ink2">
        <input
          type="checkbox"
          checked={current.enabled}
          onChange={e => commit({ ...current, enabled: e.target.checked })}
        />
        Terima copy polis sebelumnya untuk produk ini
      </label>

      {current.enabled && (
        <fieldset className="space-y-1.5">
          <legend className={labelCls}>Polis sebelumnya dari</legend>
          <label className="flex items-center gap-2 text-xs font-semibold text-ds-ink2">
            <input
              type="radio"
              name="prior-policy-source"
              checked={anyInsurer}
              onChange={() => commit({ ...current, any_insurer: true })}
            />
            Asuransi mana pun
          </label>
          <label className="flex items-center gap-2 text-xs font-semibold text-ds-ink2">
            <input
              type="radio"
              name="prior-policy-source"
              checked={!anyInsurer}
              onChange={() => commit({ ...current, any_insurer: false })}
            />
            Hanya asuransi tertentu
          </label>
        </fieldset>
      )}

      {current.enabled && !anyInsurer && (
        <>
          <div>
            <p className={labelCls}>Asuransi yang diterima</p>
            <div className="flex flex-wrap gap-2">
              {partners.map(name => {
                const on = current.accepted_insurers.some(a => sameName(a, name));
                return (
                  <button
                    key={name}
                    type="button"
                    aria-pressed={on}
                    onClick={() => togglePartner(name)}
                    className={`rounded-full border px-3 py-1.5 text-xs font-semibold ${on ? 'border-brand-500 bg-brand-50 text-brand-700' : 'border-ds-border text-ds-ink2'}`}
                  >
                    {name}
                  </button>
                );
              })}
              {!partnersLoaded && <p className="text-2xs text-ds-ink3">Memuat daftar asuransi...</p>}
            </div>
          </div>
          <div>
            <label className={labelCls} htmlFor="prior-policy-others">Asuransi lain di luar daftar</label>
            <textarea
              id="prior-policy-others"
              className={`${inputCls} resize-y text-xs`}
              rows={2}
              value={othersText ?? others.join('\n')}
              disabled={!partnersLoaded}
              placeholder="Satu nama per baris, mis. Asuransi Sinar Mas"
              onChange={e => commitOthers(e.target.value)}
            />
          </div>
        </>
      )}

      <p className={`text-2xs ${noneAccepted ? 'font-semibold text-rose-600' : 'text-ds-ink3'}`}>
        {noneAccepted
          ? 'Pilih minimal satu asuransi. Tanpa itu, agen tetap wajib foto survei.'
          : isDefault
          ? (effective.enabled
            ? (effective.anyInsurer
              ? 'Bawaan: produk ini menerima copy polis sebelumnya dari asuransi mana pun.'
              : `Bawaan: hanya polis sebelumnya dari ${effective.acceptedInsurers.join(', ')}.`)
            : 'Bawaan: produk ini tidak menerima copy polis sebelumnya. Agen wajib foto survei.')
          : current.enabled
          ? (anyInsurer
            ? 'Agen bisa melampirkan copy polis dari asuransi mana pun.'
            : `Agen bisa memilih: ${current.accepted_insurers.join(', ')}.`)
          : 'Produk ini tidak menerima copy polis sebelumnya. Agen wajib foto survei.'}
      </p>
    </div>
  );
};

export default PriorPolicyWaiverEditor;
