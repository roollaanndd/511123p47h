import React, { useCallback, useState } from 'react';
import { formatIDR } from './WizardUI';
import { InsuranceType } from '../../types';
import { TPL_OPTIONS } from '../../services/ojkRates';
import { validatePromoCode, promoToDiscountPercent, type PromoCodeValidation } from '../../services/promoCodeService';
import { Button, useHaptic } from '../ui';
import { Field, inputCls, Notice, Section } from './parts';

interface StepCoverageProps {
  coverage: any;
  setCoverage: (c: any) => void;
  premiumBreakdown?: any;
  /** Batas diskon produk asuransi yang dipilih, dalam persen. */
  maxDiscountPercent?: number;
  /** Tambahan premi setahun bila perluasan itu dipilih. Kosong sebelum harga mobil diisi. */
  extraPrices?: Partial<Record<'flood' | 'earthquake' | 'srcc' | 'terrorism', number>> | null;
  tplPrice?: (limit: number) => number;
}

const TYPES = [
  { type: InsuranceType.COMPREHENSIVE, label: 'Lengkap (All Risk)', desc: 'Menanggung lecet, penyok, tabrakan, sampai mobil hilang.' },
  { type: InsuranceType.TLO, label: 'Rusak berat atau hilang (TLO)', desc: 'Menanggung mobil hilang, atau rusak dengan biaya perbaikan 75% harga mobil ke atas. Preminya lebih murah.' },
];

const EXTRAS = [
  { id: 'authorized', label: 'Bengkel resmi', desc: 'Perbaikan di bengkel resmi merek mobil Anda.' },
  { id: 'flood', label: 'Banjir dan angin topan', desc: 'Misalnya mesin rusak karena terendam banjir.' },
  { id: 'earthquake', label: 'Gempa bumi dan tsunami', desc: 'Kerusakan karena gempa bumi atau tsunami.' },
  { id: 'srcc', label: 'Kerusuhan (SRCC)', desc: 'Kerusakan karena huru-hara, kerusuhan, atau pemogokan.' },
  { id: 'terrorism', label: 'Terorisme dan sabotase', desc: 'Kerusakan karena aksi terorisme atau sabotase.' },
] as const;

const choice = (on: boolean) => `rounded-xl border text-left transition-colors ${
  on ? 'border-ds-green bg-ds-green-tint ring-1 ring-inset ring-emerald-700/40' : 'border-ds-border bg-ds-card hover:border-ds-border-strong'
}`;

const StepCoverage: React.FC<StepCoverageProps> = ({
  coverage, setCoverage, premiumBreakdown, maxDiscountPercent = 25, extraPrices, tplPrice,
}) => {
  const discountCap = Math.max(0, Math.min(100, maxDiscountPercent));
  const haptic = useHaptic();
  const [promoInput, setPromoInput] = useState(coverage.promoCode ?? '');
  const [promoError, setPromoError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const orderTotal = premiumBreakdown?.totalPayable ?? premiumBreakdown?.grossPremium ?? 0;

  const handleApplyPromo = useCallback(async () => {
    const code = promoInput.trim();
    if (!code) return;
    setChecking(true);
    setPromoError(null);
    const reject = (message: string) => {
      setPromoError(message);
      setCoverage({ ...coverage, promoCode: '', discount: 0 });
      haptic.error();
    };
    try {
      const result: PromoCodeValidation = await validatePromoCode(code, orderTotal);
      if (!result.valid) { reject(result.error ?? 'Kode tidak bisa dipakai.'); return; }
      setCoverage({
        ...coverage,
        promoCode: result.code,
        discount: promoToDiscountPercent(result, orderTotal, discountCap),
        discountType: result.discountType === 'NOMINAL' ? 'NOMINAL' : 'PERCENT',
      });
      haptic.success();
    } catch {
      reject('Kode belum bisa diperiksa. Coba lagi.');
    } finally {
      setChecking(false);
    }
  }, [promoInput, orderTotal, discountCap, coverage, setCoverage, haptic]);

  const handleRemovePromo = () => {
    setPromoInput('');
    setPromoError(null);
    setCoverage({ ...coverage, promoCode: '', discount: 0, discountType: 'PERCENT' });
    haptic.tap();
  };

  return (
    <>
      <Section title="Jenis perlindungan">
        <div role="radiogroup" aria-label="Jenis perlindungan" className="grid gap-2 sm:grid-cols-2">
          {TYPES.map(({ type, label, desc }) => (
            <button key={type} type="button" role="radio" aria-checked={coverage.type === type} onClick={() => setCoverage({ ...coverage, type })} className={`flex flex-col items-start justify-start p-4 ${choice(coverage.type === type)}`}>
              <span className="block text-base font-bold text-ds-ink">{label}</span>
              <span className="mt-1 block text-sm font-normal leading-normal text-ds-ink2">{desc}</span>
            </button>
          ))}
        </div>
      </Section>

      <Section title="Tambahan perlindungan" hint="Boleh dilewati. Harganya ditambahkan ke premi setahun.">
        <ul className="divide-y divide-ds-border border-t border-ds-border">
          {EXTRAS.map(({ id, label, desc }) => {
            const on = Boolean(coverage[id]);
            const price = id === 'authorized' ? null : extraPrices?.[id];
            return (
              <li key={id}>
                <label className="flex cursor-pointer items-start gap-3 py-3">
                  <input type="checkbox" checked={on} onChange={() => setCoverage({ ...coverage, [id]: !on })} className="mt-0.5 h-5 !min-h-0 w-5 shrink-0 accent-emerald-700" />
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium text-ds-ink">{label}</span>
                    <span className="block text-xs leading-normal text-ds-ink3">{desc}</span>
                  </span>
                  {(price != null || id === 'authorized') && (
                    <span className="shrink-0 whitespace-nowrap text-sm tabular-nums text-ds-ink2">{price ? `+ ${formatIDR(price)}` : 'Tanpa biaya'}</span>
                  )}
                </label>
              </li>
            );
          })}
        </ul>
      </Section>

      <Section title="Ganti rugi untuk orang lain" hint="Bila Anda menabrak orang atau kendaraan lain, asuransi membayar kerugian mereka sampai batas ini.">
        <div role="radiogroup" aria-label="Batas ganti rugi untuk orang lain" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {TPL_OPTIONS.map(({ value, label }) => (
            <button key={value} type="button" role="radio" aria-checked={coverage.tpl === value} onClick={() => setCoverage({ ...coverage, tpl: value })} className={`min-h-[56px] px-3 py-2 ${choice(coverage.tpl === value)}`}>
              <span className="block text-sm font-medium text-ds-ink">{value === 0 ? 'Tidak perlu' : label.replace('Juta', 'juta')}</span>
              <span className="block whitespace-nowrap text-xs font-normal tabular-nums text-ds-ink3">{value === 0 ? 'Tanpa tambahan' : tplPrice ? `+ ${formatIDR(tplPrice(value))}` : ''}</span>
            </button>
          ))}
        </div>
      </Section>

      <Section title="Kode promo">
        {coverage.promoCode ? (
          <Notice
            tone="ok"
            title={`Kode ${coverage.promoCode} dipakai`}
            action={<Button variant="secondary" size="md" onClick={handleRemovePromo}>Hapus kode</Button>}
          >
            {premiumBreakdown?.discountAmount > 0
              ? `Hemat ${formatIDR(premiumBreakdown.discountAmount)} dari total.`
              : 'Potongannya dihitung saat pengajuan kami terima, jadi total di layar ini belum dikurangi.'}
          </Notice>
        ) : (
          <div className="flex items-start gap-2">
            <div className="min-w-0 flex-1">
              <Field id="promo-code" label="Kalau punya, tulis kodenya" error={promoError}>
                <input
                  type="text"
                  autoCapitalize="characters"
                  autoComplete="off"
                  value={promoInput}
                  onChange={(e) => setPromoInput(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 20))}
                  onKeyDown={(e) => { if (e.key === 'Enter') void handleApplyPromo(); }}
                  className={`${inputCls} font-mono uppercase`}
                />
              </Field>
            </div>
            <Button variant="secondary" className="mt-[26px] h-12" loading={checking} disabled={!promoInput.trim()} onClick={() => void handleApplyPromo()}>Pakai</Button>
          </div>
        )}
      </Section>
    </>
  );
};

export default StepCoverage;
