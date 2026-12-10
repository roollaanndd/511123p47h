// AgentPremiumCalculator.tsx — Dedicated 1-screen instant OJK premium calculator
// for Agent Apps. Zero client data, zero insurer commitment, zero document uploads.
// Supports 1-tap handoff into Quick Quote (PDF/WA) or Full Policy Purchase.
import React, { useMemo, useState } from 'react';
import { Calculator, Car, Bike, FileText, ShoppingBag, ChevronDown } from 'lucide-react';
import { Language } from '../../types';
import { formatIDR } from '../car-wizard/WizardUI';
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

  const fieldCls =
    'w-full h-10 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-ds-card px-3 text-xs font-semibold text-slate-900 dark:text-white outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20';
  const lblCls = 'block text-2xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1';

  return (
    <div className="space-y-3">
      {/* Compact input card — designed to fit in 1 viewport */}
      <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-ds-card2 p-4 space-y-3 shadow-xs">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="w-8 h-8 rounded-xl bg-slate-100 text-slate-900 dark:bg-white/10 dark:text-white flex items-center justify-center">
              <Calculator size={16} />
            </span>
            <div>
              <h2 className="text-sm font-black text-slate-900 dark:text-white leading-tight">
                {t('Instant OJK Premium Calculator', 'Kalkulator Premi OJK Instan')}
              </h2>
              <p className="text-2xs text-slate-500 dark:text-slate-400">
                {t('Quick estimate in 1 screen — no client data needed.', 'Simulasi cepat 1 layar — tanpa isi data nasabah.')}
              </p>
            </div>
          </div>
          <span className="rounded-full bg-brand-50 dark:bg-brand-500/15 px-2.5 py-0.5 text-2xs font-black text-brand-700 dark:text-brand-300">
            Zona {zone}
          </span>
        </div>

        {/* Row 1: Vehicle Type + Coverage side by side */}
        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <span className={lblCls}>{t('Vehicle', 'Kendaraan')}</span>
            <div className="grid grid-cols-2 gap-1.5 bg-slate-100 dark:bg-white/5 p-1 rounded-xl">
              <button
                type="button"
                onClick={() => handleVehicleSwitch('CAR')}
                className={`flex items-center justify-center gap-1 py-1.5 rounded-lg text-2xs font-black transition-all ${
                  vehicleType === 'CAR' ? 'bg-brand-700 text-white dark:bg-brand-400 dark:text-slate-950 shadow-xs' : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                <Car size={13} /> {t('Car', 'Mobil')}
              </button>
              <button
                type="button"
                onClick={() => handleVehicleSwitch('MOTORCYCLE')}
                className={`flex items-center justify-center gap-1 py-1.5 rounded-lg text-2xs font-black transition-all ${
                  vehicleType === 'MOTORCYCLE' ? 'bg-brand-700 text-white dark:bg-brand-400 dark:text-slate-950 shadow-xs' : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                <Bike size={13} /> {t('Moto', 'Motor')}
              </button>
            </div>
          </div>

          <div>
            <span className={lblCls}>{t('Coverage', 'Jaminan')}</span>
            <div className="grid grid-cols-2 gap-1.5 bg-slate-100 dark:bg-white/5 p-1 rounded-xl">
              {(['COMPREHENSIVE', 'TLO'] as const).map(cov => (
                <button
                  key={cov}
                  type="button"
                  onClick={() => setCoverage(cov)}
                  className={`py-1.5 rounded-lg text-2xs font-black transition-all ${
                    coverage === cov ? 'bg-brand-700 text-white dark:bg-brand-400 dark:text-slate-950 shadow-xs' : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {cov === 'COMPREHENSIVE' ? 'All Risk' : 'TLO'}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Row 2: Brand & Model (optional for quick price check) */}
        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label htmlFor="calc-brand" className={lblCls}>{t('Brand (optional)', 'Merek (opsional)')}</label>
            <select
              id="calc-brand"
              value={brand}
              onChange={e => { setBrand(e.target.value); setModel(''); }}
              className={fieldCls}
            >
              <option value="">{t('— Select brand —', '— Pilih merek —')}</option>
              {brands.map(b => <option key={b} value={b}>{b}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="calc-model" className={lblCls}>{t('Model (optional)', 'Model (opsional)')}</label>
            <select
              id="calc-model"
              value={model}
              disabled={!brand}
              onChange={e => { setModel(e.target.value); applyMarketPrice(brand, e.target.value, year); }}
              className={`${fieldCls} disabled:opacity-50`}
            >
              <option value="">{t('— Select model —', '— Pilih model —')}</option>
              {models.map(m => <option key={m} value={m}>{m}</option>)}
            </select>
          </div>
        </div>

        {/* Row 3: Province, Year, and Sum Insured */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
          <div>
            <label htmlFor="calc-province" className={lblCls}>{t('Province', 'Provinsi')} *</label>
            <select
              id="calc-province"
              value={province}
              onChange={e => setProvince(e.target.value)}
              className={fieldCls}
            >
              {PROVINCES.map(p => <option key={p} value={p}>{p}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="calc-year" className={lblCls}>{t('Year', 'Tahun')}</label>
            <input
              id="calc-year"
              type="number"
              min={2000}
              max={THIS_YEAR + 1}
              value={year}
              onChange={e => {
                const yr = parseInt(e.target.value, 10) || THIS_YEAR;
                setYear(yr);
                applyMarketPrice(brand, model, yr);
              }}
              className={fieldCls}
            />
          </div>
          <div className="col-span-2 sm:col-span-1">
            <label htmlFor="calc-price" className={lblCls}>{t('Sum Insured (Rp)', 'Nilai Pertanggungan (Rp)')} *</label>
            <input
              id="calc-price"
              type="number"
              min={0}
              step={5_000_000}
              value={price || ''}
              onChange={e => setPrice(parseInt(e.target.value, 10) || 0)}
              placeholder="250000000"
              className={fieldCls}
            />
          </div>
        </div>

        {/* Collapsible extensions strip */}
        <div className="rounded-xl border border-slate-200/80 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.03] overflow-hidden">
          <button
            type="button"
            onClick={() => setShowAddons(v => !v)}
            aria-expanded={showAddons}
            className="w-full px-3 py-2 flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-200"
          >
            <span>
              {t('Coverage Extensions (optional)', 'Perluasan Jaminan (opsional)')}
              {activeAddonCount > 0 && (
                <span className="ml-2 rounded-full bg-brand-50 dark:bg-brand-500/15 px-2 py-0.5 text-2xs font-black text-brand-700 dark:text-brand-300">
                  +{activeAddonCount}
                </span>
              )}
            </span>
            <ChevronDown size={14} className={`text-slate-400 transition-transform ${showAddons ? 'rotate-180' : ''}`} />
          </button>
          {showAddons && (
            <div className="px-3 pb-3 pt-1 space-y-2 border-t border-slate-200/60 dark:border-white/10">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                {([
                  ['flood', t('Flood', 'Banjir')],
                  ['earthquake', t('Earthquake', 'Gempa')],
                  ['riot', t('SRCC', 'Huru-Hara')],
                  ['paDriver', t('PA Driver', 'PA Supir')],
                ] as const).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setAddons(v => ({ ...v, [key]: !v[key] }))}
                    className={`py-1.5 px-2 rounded-lg text-2xs font-bold border transition-all ${
                      addons[key]
                        ? 'border-brand-700 bg-brand-700 text-white dark:border-brand-400 dark:bg-brand-400 dark:text-slate-950'
                        : 'border-slate-200 dark:border-white/10 bg-white dark:bg-ds-card text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <span className="block text-[11px] font-bold text-slate-500 mb-1">TPL</span>
                  <div className="grid grid-cols-4 gap-1">
                    {[0, 10_000_000, 25_000_000, 50_000_000].map(lim => (
                      <button
                        key={lim}
                        type="button"
                        onClick={() => setAddons(v => ({ ...v, tplLimit: lim }))}
                        className={`py-1 rounded-lg text-[11px] font-bold ${
                          addons.tplLimit === lim
                            ? 'bg-brand-700 text-white dark:bg-brand-400 dark:text-slate-950'
                            : 'bg-white dark:bg-ds-card border border-slate-200 dark:border-white/10 text-slate-600'
                        }`}
                      >
                        {lim === 0 ? '—' : `${lim / 1_000_000}jt`}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <span className="block text-[11px] font-bold text-slate-500 mb-1">{t('PA Passenger', 'PA Penumpang')}</span>
                  <div className="grid grid-cols-4 gap-1">
                    {[0, 1, 2, 4].map(seats => (
                      <button
                        key={seats}
                        type="button"
                        onClick={() => setAddons(v => ({ ...v, paPassengerSeats: seats }))}
                        className={`py-1 rounded-lg text-[11px] font-bold ${
                          addons.paPassengerSeats === seats
                            ? 'bg-brand-700 text-white dark:bg-brand-400 dark:text-slate-950'
                            : 'bg-white dark:bg-ds-card border border-slate-200 dark:border-white/10 text-slate-600'
                        }`}
                      >
                        {seats === 0 ? '—' : `${seats}k`}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Live Result + 1-Tap Handoff Card */}
      <div
        className="rounded-2xl p-4 sm:p-5 text-white bg-slate-900 dark:bg-white/10 dark:border dark:border-white/10 shadow-sm space-y-3"
      >
        <div className="flex items-end justify-between gap-3">
          <div>
            <p className="text-2xs font-black uppercase tracking-[0.18em] text-brand-300">
              {t('Indicative OJK Premium / Year', 'Estimasi Premi OJK / Tahun')}
            </p>
            <p className="text-2xl sm:text-3xl font-black tracking-tight tabular-nums mt-0.5">
              {breakdown ? formatIDR(breakdown.total) : 'Rp 0'}
            </p>
          </div>
          {breakdown && (
            <div className="text-right text-2xs text-white/75 space-y-0.5">
              <p>Rate {(breakdown.rate * 100).toFixed(2)}%</p>
              <p>{t('Base', 'Dasar')}: {formatIDR(breakdown.basePremium)}</p>
              {breakdown.addonPremium > 0 && <p>{t('Ext', 'Perluasan')}: +{formatIDR(breakdown.addonPremium)}</p>}
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2 pt-1">
          <button
            type="button"
            disabled={!breakdown}
            onClick={() => onStartQuote(buildPrefill())}
            className="h-10 rounded-xl bg-white/15 hover:bg-white/25 border border-white/20 text-white text-xs font-black flex items-center justify-center gap-1.5 transition-all active:scale-95 disabled:opacity-40"
          >
            <FileText size={14} /> {t('Create Quote PDF', 'Buat Penawaran')}
          </button>
          <button
            type="button"
            disabled={!breakdown}
            onClick={() => onStartPurchase(buildPrefill())}
            className="h-10 rounded-xl bg-brand-400 text-slate-950 hover:bg-brand-300 text-xs font-black flex items-center justify-center gap-1.5 transition-all active:scale-95 disabled:opacity-40"
          >
            <ShoppingBag size={14} /> {t('Buy Policy', 'Beli Polis')}
          </button>
        </div>
      </div>
    </div>
  );
};

export default AgentPremiumCalculator;
