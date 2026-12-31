// AgentPremiumCalculator.tsx — kalkulator premi OJK satu layar untuk Apps Mitra.
// Tanpa data nasabah, tanpa pilihan asuransi, tanpa unggah dokumen. Hasilnya
// bisa diteruskan ke Penawaran (PDF/WA) atau Beli Polis dengan isian yang sama.
import React, { useMemo, useState } from 'react';
import { FileText, ShoppingBag, ChevronDown } from 'lucide-react';
import { AgChip, AgGlass, AgSegmentedTabs, AgTile } from './ui/kit';
import { Language } from '../../types';
import { PremiumSlipCard, PremiumSlipOpen } from '../shared/premium/PremiumSlip';
import { buildPremiumLines } from '../../services/premiumLines';
import { buildPremiumSlip } from '../../services/premiumSlip';
import { calcPremium as calcOjkPremium, getZone, PROVINCES } from '../../services/ojkRates';
import {
  VEHICLE_BRANDS, getModelsForBrand, getMarketValueForYear,
  MOTO_BRANDS, getModelsForMotoBrand, getMarketValueForMotoYear,
} from '../../services/vehicleDatabase';

export interface AgentCalculatorPrefill {
  vehicleType: 'CAR' | 'MOTORCYCLE';
  coverage: 'COMPREHENSIVE' | 'TLO';
  province: string;
  brand: string;
  model: string;
  year: number;
  price: number;
  addons: {
    flood: boolean;
    earthquake: boolean;
    riot: boolean;
    tplLimit: number;
    paDriver: boolean;
    paPassengerSeats: number;
  };
}

interface AgentPremiumCalculatorProps {
  lang: Language;
  initialVehicleType?: 'CAR' | 'MOTORCYCLE';
  onStartQuote: (prefill: AgentCalculatorPrefill) => void;
  onStartPurchase: (prefill: AgentCalculatorPrefill) => void;
}

const THIS_YEAR = new Date().getFullYear();

const AgentPremiumCalculator: React.FC<AgentPremiumCalculatorProps> = ({
  lang,
  initialVehicleType = 'CAR',
  onStartQuote,
  onStartPurchase,
}) => {
  const t = (en: string, id: string) => (lang === Language.EN ? en : id);

  const [vehicleType, setVehicleType] = useState<'CAR' | 'MOTORCYCLE'>(initialVehicleType);
  const [coverage, setCoverage] = useState<'COMPREHENSIVE' | 'TLO'>('COMPREHENSIVE');
  const [province, setProvince] = useState('DKI Jakarta');
  const [brand, setBrand] = useState('');
  const [model, setModel] = useState('');
  const [year, setYear] = useState(THIS_YEAR);
  const [price, setPrice] = useState(250_000_000);
  const [showAddons, setShowAddons] = useState(false);
  const [addons, setAddons] = useState({
    flood: false,
    earthquake: false,
    riot: false,
    tplLimit: 0,
    paDriver: false,
    paPassengerSeats: 0,
  });

  const brands = vehicleType === 'CAR' ? VEHICLE_BRANDS : MOTO_BRANDS;
  const models = useMemo(
    () => (brand ? (vehicleType === 'CAR' ? getModelsForBrand(brand) : getModelsForMotoBrand(brand)) : []),
    [brand, vehicleType],
  );

  const zone = useMemo(() => getZone(province || 'DKI Jakarta'), [province]);
  const breakdown = useMemo(() => {
    if (!province || price <= 0) return null;
    return calcOjkPremium(vehicleType, coverage, price, zone, addons);
  }, [vehicleType, coverage, price, province, zone, addons]);

  // Rincian tarif OJK yang sedang dihitung. Asuransinya belum dipilih di sini,
  // jadi lembarnya menyebut kendaraannya saja.
  const slip = useMemo(() => {
    if (!breakdown) return null;
    return buildPremiumSlip({
      lang: lang === Language.EN ? 'en' : 'id',
      vehicle: brand ? `${brand} ${model} ${year}` : vehicleType === 'CAR' ? (lang === Language.EN ? 'Car' : 'Mobil') : (lang === Language.EN ? 'Motorbike' : 'Motor'),
      coverage: coverage === 'TLO' ? 'TLO' : 'All Risk',
      sumInsured: price,
      zone,
      lines: buildPremiumLines({
        sumInsured: price,
        coverage,
        baseRate: breakdown.rate,
        basePremium: breakdown.basePremium,
        addonsDetail: breakdown.addonsDetail,
        tplLimit: addons.tplLimit,
        paPassengerSeats: addons.paPassengerSeats,
        adminFee: breakdown.adminFee,
        stampDuty: breakdown.stampDuty,
      }).lines,
      total: breakdown.total,
    });
  }, [breakdown, lang, brand, model, year, vehicleType, coverage, price, zone, addons.tplLimit, addons.paPassengerSeats]);

  const activeAddonCount =
    (addons.flood ? 1 : 0) +
    (addons.earthquake ? 1 : 0) +
    (addons.riot ? 1 : 0) +
    (addons.paDriver ? 1 : 0) +
    (addons.tplLimit > 0 ? 1 : 0) +
    (addons.paPassengerSeats > 0 ? 1 : 0);

  const handleVehicleSwitch = (next: 'CAR' | 'MOTORCYCLE') => {
    if (next === vehicleType) return;
    setVehicleType(next);
    setBrand('');
    setModel('');
    setPrice(next === 'CAR' ? 250_000_000 : 25_000_000);
  };

  const applyMarketPrice = (b: string, m: string, y: number) => {
    if (!b || !m) return;
    const mv = vehicleType === 'CAR' ? getMarketValueForYear(b, m, y) : getMarketValueForMotoYear(b, m, y);
    if (mv && mv > 0) setPrice(mv);
  };

  const buildPrefill = (): AgentCalculatorPrefill => ({
    vehicleType,
    coverage,
    province,
    brand,
    model,
    year,
    price,
    addons,
  });

  // Tampilan memakai token Apps Mitra (--ag-*), bukan palet Tailwind mentah,
  // supaya kalkulator ini sama dengan layar mitra lain di mode terang/gelap.
  const fieldCls =
    'w-full h-12 rounded-xl px-3 text-base font-semibold outline-none transition focus:ring-2 focus:ring-brand-500/20 disabled:opacity-50';
  const fieldStyle: React.CSSProperties = {
    background: 'var(--ag-glass-strong)',
    border: '1px solid var(--ag-hairline)',
    color: 'var(--ag-ink)',
  };
  const lblCls = 'block text-xs font-semibold mb-1.5';
  const lblStyle: React.CSSProperties = { color: 'var(--ag-ink2)' };

  return (
    <div className="space-y-3">
      <AgGlass strong className="p-4 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <AgTile icon="calculator" size={40} />
            <div className="min-w-0">
              <h2 className="text-base font-bold leading-tight" style={{ color: 'var(--ag-ink)' }}>
                {t('OJK premium calculator', 'Kalkulator premi OJK')}
              </h2>
              {/* Totalnya ikut berubah di sini, jadi terlihat selagi isiannya diganti. */}
              <p className={`ag-num mt-0.5 leading-snug ${slip ? 'text-base font-bold text-brand-700 dark:text-brand-300' : 'text-xs'}`} style={slip ? undefined : { color: 'var(--ag-ink3)' }} aria-live="polite">
                {slip
                  ? <>{slip.totalValue} <span className="text-xs font-medium" style={{ color: 'var(--ag-ink3)' }}>{t('per year', 'per tahun')}</span></>
                  : t('Estimate a premium without client data.', 'Perkiraan premi tanpa data nasabah.')}
              </p>
            </div>
          </div>
          <AgChip tone="mute" className="shrink-0">{t(`Zone ${zone}`, `Zona ${zone}`)}</AgChip>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <span className={lblCls} style={lblStyle}>{t('Vehicle', 'Kendaraan')}</span>
            <AgSegmentedTabs<'CAR' | 'MOTORCYCLE'>
              variant="bar"
              layoutId="ag-calc-vehicle"
              value={vehicleType}
              onChange={handleVehicleSwitch}
              options={[
                { id: 'CAR', label: t('Car', 'Mobil') },
                { id: 'MOTORCYCLE', label: t('Motorbike', 'Motor') },
              ]}
            />
          </div>
          <div>
            <span className={lblCls} style={lblStyle}>{t('Coverage', 'Jaminan')}</span>
            <AgSegmentedTabs<'COMPREHENSIVE' | 'TLO'>
              variant="bar"
              layoutId="ag-calc-coverage"
              value={coverage}
              onChange={setCoverage}
              options={[
                { id: 'COMPREHENSIVE', label: 'All Risk' },
                { id: 'TLO', label: 'TLO' },
              ]}
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="calc-brand" className={lblCls} style={lblStyle}>{t('Brand (optional)', 'Merek (opsional)')}</label>
            <select
              id="calc-brand"
              value={brand}
              onChange={e => { setBrand(e.target.value); setModel(''); }}
              className={fieldCls}
              style={fieldStyle}
            >
              <option value="">{t('Select brand', 'Pilih merek')}</option>
              {brands.map(b => <option key={b} value={b}>{b}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="calc-model" className={lblCls} style={lblStyle}>{t('Model (optional)', 'Model (opsional)')}</label>
            <select
              id="calc-model"
              value={model}
              disabled={!brand}
              onChange={e => { setModel(e.target.value); applyMarketPrice(brand, e.target.value, year); }}
              className={fieldCls}
              style={fieldStyle}
            >
              <option value="">{brand ? t('Select model', 'Pilih model') : t('Select a brand first', 'Pilih merek dulu')}</option>
              {models.map(m => <option key={m} value={m}>{m}</option>)}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          <div>
            <label htmlFor="calc-province" className={lblCls} style={lblStyle}>{t('Province', 'Provinsi')} *</label>
            <select
              id="calc-province"
              value={province}
              onChange={e => setProvince(e.target.value)}
              className={fieldCls}
              style={fieldStyle}
            >
              {PROVINCES.map(p => <option key={p} value={p}>{p}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="calc-year" className={lblCls} style={lblStyle}>{t('Year', 'Tahun')}</label>
            <input
              id="calc-year"
              type="number"
              inputMode="numeric"
              min={2000}
              max={THIS_YEAR + 1}
              value={year}
              onChange={e => {
                const yr = parseInt(e.target.value, 10) || THIS_YEAR;
                setYear(yr);
                applyMarketPrice(brand, model, yr);
              }}
              className={`${fieldCls} ag-num`}
              style={fieldStyle}
            />
          </div>
          <div className="col-span-2 sm:col-span-1">
            <label htmlFor="calc-price" className={lblCls} style={lblStyle}>{t('Sum Insured (Rp)', 'Nilai Pertanggungan (Rp)')} *</label>
            <input
              id="calc-price"
              type="number"
              inputMode="numeric"
              min={0}
              step={5_000_000}
              value={price || ''}
              onChange={e => setPrice(parseInt(e.target.value, 10) || 0)}
              placeholder="250000000"
              className={`${fieldCls} ag-num`}
              style={fieldStyle}
            />
            {brand && model && (
              <p className="mt-1 text-2xs" style={{ color: 'var(--ag-ink3)' }}>
                {t('Filled from the market price list. You can change it.', 'Diisi dari daftar harga pasar. Boleh diubah.')}
              </p>
            )}
          </div>
        </div>

        <div className="rounded-2xl overflow-hidden" style={{ background: 'var(--ag-surface2)', border: '1px solid var(--ag-hairline)' }}>
          <button
            type="button"
            onClick={() => setShowAddons(v => !v)}
            aria-expanded={showAddons}
            aria-controls="calc-addons"
            className="w-full min-h-[44px] px-3 flex items-center justify-between gap-2 text-sm font-semibold ag-press"
            style={{ color: 'var(--ag-ink)' }}
          >
            <span className="flex items-center gap-2">
              {t('Coverage extensions (optional)', 'Perluasan jaminan (opsional)')}
              {activeAddonCount > 0 && (
                <AgChip tone="green">{t(`${activeAddonCount} selected`, `${activeAddonCount} dipilih`)}</AgChip>
              )}
            </span>
            <ChevronDown size={16} aria-hidden="true" className={`transition-transform motion-reduce:transition-none ${showAddons ? 'rotate-180' : ''}`} style={{ color: 'var(--ag-ink3)' }} />
          </button>
          {showAddons && (
            <div id="calc-addons" className="px-3 pb-3 pt-2 space-y-3" style={{ borderTop: '1px solid var(--ag-hairline)' }}>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {([
                  ['flood', t('Flood', 'Banjir')],
                  ['earthquake', t('Earthquake', 'Gempa')],
                  ['riot', t('SRCC', 'Huru-Hara')],
                  ['paDriver', t('PA Driver', 'PA Supir')],
                ] as const).map(([key, label]) => (
                  <ChoiceChip
                    key={key}
                    active={addons[key]}
                    onClick={() => setAddons(v => ({ ...v, [key]: !v[key] }))}
                  >
                    {label}
                  </ChoiceChip>
                ))}
              </div>
              <div className="grid grid-cols-1 min-[380px]:grid-cols-2 gap-3">
                <div role="group" aria-labelledby="calc-tpl-label">
                  <span id="calc-tpl-label" className="block text-xs font-semibold mb-1.5" style={lblStyle}>
                    {t('TPL limit', 'Batas TPL')}
                  </span>
                  <div className="grid grid-cols-4 gap-1.5">
                    {[0, 10_000_000, 25_000_000, 50_000_000].map(lim => (
                      <ChoiceChip
                        key={lim}
                        compact
                        active={addons.tplLimit === lim}
                        onClick={() => setAddons(v => ({ ...v, tplLimit: lim }))}
                        ariaLabel={lim === 0 ? t('No TPL', 'Tanpa TPL') : `TPL ${lim / 1_000_000} juta`}
                      >
                        {lim === 0 ? t('None', 'Tanpa') : `${lim / 1_000_000}jt`}
                      </ChoiceChip>
                    ))}
                  </div>
                </div>
                <div role="group" aria-labelledby="calc-pa-label">
                  <span id="calc-pa-label" className="block text-xs font-semibold mb-1.5" style={lblStyle}>
                    {t('PA passenger (seats)', 'PA penumpang (kursi)')}
                  </span>
                  <div className="grid grid-cols-4 gap-1.5">
                    {[0, 1, 2, 4].map(seats => (
                      <ChoiceChip
                        key={seats}
                        compact
                        active={addons.paPassengerSeats === seats}
                        onClick={() => setAddons(v => ({ ...v, paPassengerSeats: seats }))}
                        ariaLabel={seats === 0 ? t('No passenger PA', 'Tanpa PA penumpang') : t(`${seats} seats`, `${seats} kursi`)}
                      >
                        {seats === 0 ? t('None', 'Tanpa') : seats}
                      </ChoiceChip>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </AgGlass>

      {/* Hasil langsung + serah terima ke Penawaran / Beli Polis */}
      <section className="space-y-3" aria-label={t('Premium estimate', 'Perkiraan premi')}>
        {slip ? (
          <>
            <PremiumSlipCard slip={slip} />
            <PremiumSlipOpen slip={slip} lang={lang === Language.EN ? 'en' : 'id'} label={t('Open full screen, download image', 'Buka satu layar, unduh gambarnya')} />
          </>
        ) : (
          <p className="ag-glass p-4 text-sm" style={{ color: 'var(--ag-ink2)' }}>
            {t('Enter the province and sum insured to see the premium.', 'Isi provinsi dan nilai pertanggungan untuk melihat premi.')}
          </p>
        )}

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={!breakdown}
            onClick={() => onStartQuote(buildPrefill())}
            className="ag-btn ag-btn--glass ag-press !px-3"
          >
            <FileText size={16} aria-hidden="true" /> {t('Create quote', 'Buat penawaran')}
          </button>
          <button
            type="button"
            disabled={!breakdown}
            onClick={() => onStartPurchase(buildPrefill())}
            className="ag-btn ag-btn--primary ag-press !px-3"
          >
            <ShoppingBag size={16} aria-hidden="true" /> {t('Buy policy', 'Beli polis')}
          </button>
        </div>
      </section>
    </div>
  );
};

/** Pilihan perluasan/TPL/kursi: tombol yang menyatakan keadaannya (aria-pressed). */
const ChoiceChip: React.FC<{
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
  compact?: boolean;
  ariaLabel?: string;
}> = ({ active, onClick, children, compact, ariaLabel }) => (
  <button
    type="button"
    aria-pressed={active}
    aria-label={ariaLabel}
    onClick={onClick}
    className={`ag-press rounded-xl font-semibold transition-colors motion-reduce:transition-none ${compact ? 'min-h-[40px] px-1 text-xs' : 'min-h-[44px] px-2 text-sm'}`}
    style={active
      ? { background: 'var(--spc-primary)', color: 'var(--spc-on-primary)', border: '1px solid var(--spc-primary)' }
      : { background: 'var(--ag-glass-strong)', color: 'var(--ag-ink2)', border: '1px solid var(--ag-hairline)' }}
  >
    {children}
  </button>
);

export default AgentPremiumCalculator;
