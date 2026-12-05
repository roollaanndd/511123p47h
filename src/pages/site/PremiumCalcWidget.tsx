import React, { useMemo, useState } from 'react';
import {
  Car, Shield, ArrowRight, Sparkles, MessageCircle, CloudRain, Activity, ShieldAlert, Users, Check,
} from 'lucide-react';
import { trackEvent } from '../../analytics';
import { Language } from '../../../types';
import { SUREPATH_WHATSAPP } from '../../../constants';
import {
  getVehicleCategory,
  getBaseRateByBand,
  calcAddonPremium,
  getActiveOjkRateMeta,
  type Zone,
  type CoverageType,
  type AddOns,
} from '../../../services/ojkRates';
import { SITE_ICON_STROKE, useT, useSiteTheme } from './siteKit';

const rupiah = (n: number) =>
  new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(n);

interface Props {
  lang: Language;
  darkMode: boolean;
  onSignIn: () => void;
  onDetail: () => void;
}

const DEFAULT_ADDONS: AddOns = {
  flood: false,
  earthquake: false,
  riot: false,
  terrorism: false,
  tplLimit: 0,
  paDriver: false,
  paPassengerSeats: 0,
};

const PremiumCalcWidget: React.FC<Props> = ({ lang, darkMode, onSignIn, onDetail }) => {
  const t = useT(lang);
  const th = useSiteTheme(darkMode);
  const isEN = lang === Language.EN;

  const [hargaJuta, setHargaJuta] = useState(250);
  const [zone, setZone] = useState<Zone>(2);
  const [coverage, setCoverage] = useState<CoverageType>('COMPREHENSIVE');
  const [addons, setAddons] = useState<AddOns>(DEFAULT_ADDONS);

  const ojkMeta = getActiveOjkRateMeta();

  // Single source of truth: canonical services/ojkRates.ts
  const result = useMemo(() => {
    const sumInsured = hargaJuta * 1_000_000;
    const cat = getVehicleCategory(sumInsured);
    const addonTotal = calcAddonPremium(addons, sumInsured, coverage);
    const computeBand = (band: 'MIN' | 'MID' | 'MAX') => {
      const rateDecimal = getBaseRateByBand('CAR', coverage, zone, cat, band);
      const base = Math.round(sumInsured * rateDecimal);
      const annual = base + addonTotal;
      return {
        ratePct: rateDecimal * 100,
        base,
        annual,
        monthly: Math.round(annual / 12),
      };
    };
    return {
      addonTotal,
      min: computeBand('MIN'),
      mid: computeBand('MID'),
      max: computeBand('MAX'),
    };
  }, [hargaJuta, zone, coverage, addons]);

  const regions: { key: Zone; label: string }[] = [
    { key: 1, label: isEN ? 'Zone 1' : 'Wilayah 1' },
    { key: 2, label: isEN ? 'Zone 2' : 'Wilayah 2' },
    { key: 3, label: isEN ? 'Zone 3' : 'Wilayah 3' },
  ];
  const regionDesc: Record<Zone, string> = {
    1: isEN ? 'Sumatra & surrounding islands' : 'Sumatera & kepulauan sekitarnya',
    2: isEN ? 'DKI Jakarta, Banten, West Java' : 'DKI Jakarta, Banten, Jawa Barat',
    3: isEN ? 'C. Java, E. Java, Bali, Kalimantan, Sulawesi, Papua' : 'Jateng, Jatim, Bali, Kalimantan, Sulawesi, Papua',
  };

  const addonChips = [
    {
      key: 'flood' as const,
      icon: CloudRain,
      label: t('Banjir & Topan', 'Flood & Storm'),
      active: addons.flood,
      toggle: () => setAddons(a => ({ ...a, flood: !a.flood })),
    },
    {
      key: 'earthquake' as const,
      icon: Activity,
      label: t('Gempa & Tsunami', 'Earthquake'),
      active: addons.earthquake,
      toggle: () => setAddons(a => ({ ...a, earthquake: !a.earthquake })),
    },
    {
      key: 'riot' as const,
      icon: ShieldAlert,
      label: t('Huru-hara (SRCC)', 'Riot (SRCC)'),
      active: addons.riot,
      toggle: () => setAddons(a => ({ ...a, riot: !a.riot })),
    },
    {
      key: 'tpl' as const,
      icon: Users,
      label: t('TJH Rp 25 Jt', 'TPL Rp 25M'),
      active: addons.tplLimit > 0,
      toggle: () => setAddons(a => ({ ...a, tplLimit: a.tplLimit > 0 ? 0 : 25_000_000 })),
    },
  ];

  const handleWhatsAppHandoff = () => {
    trackEvent('calculator_cta_click', { label: 'whatsapp_quick' });
    const covLabel = coverage === 'COMPREHENSIVE' ? 'All Risk (Comprehensive)' : 'TLO';
    const pickedAddons = addonChips.filter(c => c.active).map(c => c.label).join(', ');
    const msg = isEN
      ? `Hi SurePath, I estimated my car insurance premium:\n- Value: Rp ${hargaJuta}M\n- Zone: Zone ${zone}\n- Coverage: ${covLabel}${pickedAddons ? `\n- Riders: ${pickedAddons}` : ''}\n- OJK Est.: ${rupiah(result.min.annual)} – ${rupiah(result.max.annual)}/yr\nPlease help me compare insurer offers.`
      : `Halo SurePath, saya barusan hitung estimasi premi mobil:\n- Harga mobil: Rp ${hargaJuta} juta\n- Wilayah: Wilayah ${zone}\n- Perlindungan: ${covLabel}${pickedAddons ? `\n- Perluasan: ${pickedAddons}` : ''}\n- Estimasi OJK: ${rupiah(result.min.annual)} – ${rupiah(result.max.annual)}/thn\nMohon bantu bandingkan penawaran insurer terbaik.`;
    window.open(`https://wa.me/${SUREPATH_WHATSAPP}?text=${encodeURIComponent(msg)}`, '_blank', 'noopener,noreferrer');
  };

  const fieldLabel: React.CSSProperties = {
    fontSize: '0.6875rem', fontWeight: 800, letterSpacing: '0.18em',
    textTransform: 'uppercase', color: th.textMuted, marginBottom: 10, display: 'block',
  };
  const chipStyle = (active: boolean): React.CSSProperties => ({
    padding: '10px 8px', borderRadius: 'var(--site-r-inner)', cursor: 'pointer', textAlign: 'center',
    border: `1.5px solid ${active ? th.accent : 'var(--site-border-alpha)'}`,
    background: active ? 'var(--site-accent-soft)' : 'var(--site-surface-solid)',
    transition: 'all 0.18s', fontWeight: 700,
  });

  return (
    <div className="site-shell overflow-hidden grid lg:grid-cols-2">
      {/* ── Left: inputs ── */}
      <div className="p-6 md:p-9">
        <div className="inline-flex items-center gap-2 mb-5 px-3 py-1.5 rounded-full site-alpha-border"
          style={{ background: 'var(--site-accent-soft)' }}>
          <Sparkles size={12} strokeWidth={SITE_ICON_STROKE} style={{ color: th.accent }} />
          <span style={{ fontSize: '0.6875rem', fontWeight: 800, letterSpacing: '0.2em', textTransform: 'uppercase', color: th.accent }}>
            {t('Tarif Resmi OJK', 'Official OJK Rates')}
          </span>
        </div>
        <h3 className="font-bold leading-tight mb-1.5" style={{ fontSize: 'clamp(1.35rem,3vw,1.85rem)', color: th.textMain }}>
          {t('Hitung premi mobilmu', 'Estimate your car premium')}
        </h3>
        <p className="text-sm mb-6" style={{ color: th.textMuted }}>
          {t('Geser & pilih — hasilnya langsung muncul real-time. Gratis, tanpa daftar.', 'Slide & pick — estimates update live. Free, no sign-up.')}
        </p>

        {/* Vehicle value */}
        <div className="mb-5">
          <label htmlFor="vehicle-value-slider" style={fieldLabel}>{t('Harga Kendaraan', 'Vehicle Value')}</label>
          <div className="flex items-baseline justify-between mb-2.5">
            <span style={{ fontSize: '1.5rem', fontWeight: 800, color: th.textMain, letterSpacing: '-0.02em' }}>
              Rp {hargaJuta} <span style={{ fontSize: '0.85rem', fontWeight: 600, color: th.textMuted }}>{t('juta', 'M')}</span>
            </span>
            <span style={{ fontSize: '0.75rem', color: th.textMuted }}>{rupiah(hargaJuta * 1_000_000)}</span>
          </div>
          <input id="vehicle-value-slider" aria-label={t('Harga kendaraan dalam juta rupiah', 'Vehicle value in millions of rupiah')} type="range" min={50} max={2000} step={5} value={hargaJuta}
            onChange={e => setHargaJuta(Number(e.target.value))}
            style={{ width: '100%', accentColor: th.accent, cursor: 'pointer', height: 6 }} />
          <div className="flex justify-between mt-1.5" style={{ fontSize: '0.6875rem', color: th.textSubtle }}>
            <span>Rp 50jt</span><span>Rp 2 M</span>
          </div>
        </div>

        {/* Region */}
        <div className="mb-5">
          <label style={fieldLabel}>{t('Wilayah Plat', 'Plate Zone')}</label>
          <div className="grid grid-cols-3 gap-2">
            {regions.map(r => (
              <button key={r.key} type="button" data-pressable onClick={() => setZone(r.key)} style={chipStyle(zone === r.key)}>
                <span style={{ fontSize: '0.8rem', color: zone === r.key ? th.accent : th.textMain }}>{r.label}</span>
              </button>
            ))}
          </div>
          <p className="mt-1.5" style={{ fontSize: '0.6875rem', color: th.textSubtle }}>{regionDesc[zone]}</p>
        </div>

        {/* Coverage */}
        <div className="mb-5">
          <label style={fieldLabel}>{t('Jenis Perlindungan', 'Coverage Type')}</label>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" data-pressable onClick={() => setCoverage('COMPREHENSIVE')} style={chipStyle(coverage === 'COMPREHENSIVE')}>
              <div className="flex items-center justify-center gap-1.5">
                <Shield size={15} strokeWidth={SITE_ICON_STROKE} style={{ color: coverage === 'COMPREHENSIVE' ? th.accent : th.textMuted }} />
                <span style={{ fontSize: '0.82rem', color: coverage === 'COMPREHENSIVE' ? th.accent : th.textMain }}>All Risk</span>
              </div>
            </button>
            <button type="button" data-pressable onClick={() => setCoverage('TLO')} style={chipStyle(coverage === 'TLO')}>
              <div className="flex items-center justify-center gap-1.5">
                <Car size={15} strokeWidth={SITE_ICON_STROKE} style={{ color: coverage === 'TLO' ? th.accent : th.textMuted }} />
                <span style={{ fontSize: '0.82rem', color: coverage === 'TLO' ? th.accent : th.textMain }}>TLO</span>
              </div>
            </button>
          </div>
        </div>

        {/* Optional Add-ons */}
        <div>
          <label style={fieldLabel}>{t('Perluasan Opsional (Add-on)', 'Optional Riders')}</label>
          <div className="grid grid-cols-2 gap-2">
            {addonChips.map(c => (
              <button
                key={c.key}
                type="button"
                data-pressable
                aria-pressed={c.active}
                onClick={c.toggle}
                className="flex items-center gap-2 px-3 py-2 text-left text-xs font-semibold transition-all"
                style={{
                  borderRadius: 'var(--site-r-inner)',
                  border: `1.5px solid ${c.active ? th.accent : 'var(--site-border-alpha)'}`,
                  background: c.active ? 'var(--site-accent-soft)' : 'var(--site-surface-solid)',
                  color: c.active ? th.accent : th.textMain,
                }}
              >
                <c.icon size={13} strokeWidth={SITE_ICON_STROKE} className="shrink-0" />
                <span className="truncate flex-1">{c.label}</span>
                {c.active && <Check size={12} strokeWidth={2.2} className="shrink-0" />}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* ── Right: live 3-band result ── */}
      <div className="p-6 md:p-9 flex flex-col justify-center relative overflow-hidden"
        style={{ background: darkMode
          ? `linear-gradient(155deg, ${th.accent}20, ${th.accent}08)`
          : `linear-gradient(155deg, ${th.accent}14, ${th.accent}04)` }}>
        <div style={{ position: 'absolute', top: -60, right: -60, width: 220, height: 220, borderRadius: '50%',
          background: `radial-gradient(circle, ${th.accent}33, transparent 70%)`, pointerEvents: 'none' }} />

        <div className="relative">
          <p style={{ fontSize: '0.6875rem', fontWeight: 800, letterSpacing: '0.2em', textTransform: 'uppercase', color: th.textMuted }}>
            {t('Estimasi Premi Tahunan (Tarif OJK)', 'Estimated Annual Premium (OJK Rates)')}
          </p>

          {/* Three-band comparison */}
          <div className="mt-3 space-y-2.5">
            {([
              { key: 'min', label: t('Batas Bawah', 'Lower Limit'), data: result.min, muted: true },
              { key: 'mid', label: t('Tarif Tengah', 'Mid Rate'),   data: result.mid, muted: false },
              { key: 'max', label: t('Batas Atas',   'Upper Limit'), data: result.max, muted: true },
            ] as const).map(({ key, label, data, muted }) => (
              <div key={key} className="flex items-center justify-between px-3.5 py-3 site-shell-inner"
                style={{
                  background: muted ? 'var(--site-surface)' : 'var(--site-accent-soft)',
                  borderColor: muted ? 'var(--site-border-alpha)' : 'var(--site-border-alpha-strong)',
                }}>
                <div>
                  <div style={{ fontSize: '0.6875rem', fontWeight: 800, letterSpacing: '0.15em', textTransform: 'uppercase', color: muted ? th.textSubtle : th.accent }}>{label}</div>
                  <div style={{ fontSize: '0.72rem', color: th.textMuted }}>
                    {data.ratePct.toFixed(2)}% {result.addonTotal > 0 ? `+ ${rupiah(result.addonTotal)}` : ''}
                  </div>
                </div>
                <div className="text-right">
                  <div style={{ fontSize: muted ? '1.02rem' : '1.3rem', fontWeight: 900, lineHeight: 1.1, color: muted ? th.textMain : th.accent, letterSpacing: '-0.02em' }}>
                    {rupiah(data.annual)}
                  </div>
                  <div style={{ fontSize: '0.7rem', color: th.textMuted }}>≈ {rupiah(data.monthly)}/{t('bln', 'mo')}</div>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-4 pt-3.5 flex items-center justify-between flex-wrap gap-2" style={{ borderTop: '1px solid var(--site-border-alpha)' }}>
            <div style={{ fontSize: '0.72rem', color: th.textMuted }}>
              {t('Perlindungan', 'Coverage')}: <strong style={{ color: th.textMain }}>{coverage === 'COMPREHENSIVE' ? 'All Risk (Comprehensive)' : 'TLO'}</strong>
            </div>
            {result.addonTotal > 0 && (
              <span className="text-2xs font-bold px-2.5 py-0.5 rounded-full" style={{ background: 'var(--site-accent-soft)', color: th.accent }}>
                +{rupiah(result.addonTotal)} {t('perluasan', 'riders')}
              </span>
            )}
          </div>

          <div className="flex flex-col gap-2.5 mt-4">
            <button type="button" data-pressable onClick={() => { trackEvent('calculator_cta_click', { label: 'signin' }); onSignIn(); }}
              className="flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl font-bold text-sm text-white transition-all hover:brightness-110"
              style={{ background: th.accent, boxShadow: `0 12px 26px -12px ${th.accent}` }}>
              {t('Lanjut Pesan & Bandingkan Insurer', 'Continue & Compare Insurers')} <ArrowRight size={15} strokeWidth={SITE_ICON_STROKE} />
            </button>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button type="button" data-pressable onClick={handleWhatsAppHandoff}
                className="flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl font-bold text-xs transition-all hover:opacity-90 site-alpha-border"
                style={{ background: 'var(--site-surface)', color: th.textMain }}>
                <MessageCircle size={14} strokeWidth={SITE_ICON_STROKE} style={{ color: '#16a34a' }} />
                {t('Tanya via WhatsApp', 'Ask via WhatsApp')}
              </button>
              <button type="button" data-pressable onClick={() => { trackEvent('calculator_cta_click', { label: 'detail' }); onDetail(); }}
                className="flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl font-semibold text-xs transition-all hover:opacity-90 site-alpha-border"
                style={{ background: 'var(--site-surface)', color: th.textMain }}>
                {t('Kalkulator Lengkap', 'Full Calculator')} <ArrowRight size={13} strokeWidth={SITE_ICON_STROKE} />
              </button>
            </div>
          </div>

          <p className="mt-4" style={{ fontSize: '0.6875rem', lineHeight: 1.6, color: th.textSubtle }}>
            {t(`Tarif resmi OJK ${ojkMeta.sourceReference}. Premi final ditentukan perusahaan asuransi mitra.`,
               `Official OJK rates per ${ojkMeta.sourceReference}. Final premium is issued by the partner insurer.`)}
          </p>
        </div>
      </div>
    </div>
  );
};

export default PremiumCalcWidget;
