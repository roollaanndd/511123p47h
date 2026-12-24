import { trackEvent } from '../../analytics';
import React, { useState } from 'react';
import { Car, Shield, ArrowRight, Sparkles, MessageCircle } from 'lucide-react';
import { Language } from '../../../types';
import { useT, useSiteTheme } from './siteKit';
import type { CoverageType, Zone } from '../../../services/ojkRates';
import { formatPublicRate, PUBLIC_BASIS_LABEL, PUBLIC_BASIS_NOTE, PUBLIC_ZONES, usePublicPremium } from '../../../services/publicPremium';

const rupiah = (n: number) =>
  new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(n);

interface Props {
  lang: Language;
  darkMode: boolean;
  onSignIn: () => void;
  onDetail: () => void;
}

const PremiumCalcWidget: React.FC<Props> = ({ lang, darkMode, onSignIn, onDetail }) => {
  const t = useT(lang);
  const th = useSiteTheme(darkMode);
  const isEN = lang === Language.EN;

  const [hargaJuta, setHargaJuta] = useState(250);
  const [zone, setZone]           = useState<Zone>(2);
  const [coverage, setCoverage]   = useState<CoverageType>('COMPREHENSIVE');

  const estimate = usePublicPremium({ hargaJuta, zone, coverage });
  const region = PUBLIC_ZONES.find(z => z.zone === zone)!;

  const fieldLabel: React.CSSProperties = {
    fontSize: '0.6875rem', fontWeight: 800, letterSpacing: '0.18em',
    textTransform: 'uppercase', color: th.textMuted, marginBottom: 12, display: 'block',
  };
  const chip = (active: boolean): React.CSSProperties => ({
    padding: '11px 8px', borderRadius: 12, cursor: 'pointer', textAlign: 'center',
    border: `1.5px solid ${active ? th.accent : th.cardBorder}`,
    background: active ? `${th.accent}14` : th.cardBg,
    transition: 'all 0.18s', fontWeight: 700,
  });

  return (
    <div className="rounded-3xl overflow-hidden grid lg:grid-cols-2"
      style={{ background: th.cardBg, border: `1px solid ${th.cardBorder}`, boxShadow: th.cardShadow }}>

      {/* ── Left: inputs ── */}
      <div className="p-7 md:p-9">
        <div className="inline-flex items-center gap-2 mb-5 px-3 py-1.5 rounded-full"
          style={{ background: `${th.accent}14`, border: `1px solid ${th.accent}33` }}>
          <Sparkles size={12} style={{ color: th.accent }} />
          <span style={{ fontSize: '0.6875rem', fontWeight: 800, letterSpacing: '0.2em', textTransform: 'uppercase', color: th.accent }}>
            {t('Acuan tarif OJK', 'OJK rate reference')}
          </span>
        </div>
        <h3 className="font-bold leading-tight mb-1.5" style={{ fontSize: 'clamp(1.4rem,3vw,1.9rem)', color: th.textMain }}>
          {t('Hitung premi mobilmu', 'Estimate your car premium')}
        </h3>
        <p className="text-sm mb-7" style={{ color: th.textMuted }}>
          {t('Geser & pilih — hasilnya langsung muncul. Gratis, tanpa daftar.', 'Slide & pick — results update live. Free, no sign-up.')}
        </p>

        {/* Vehicle value */}
        <div className="mb-6">
          <label htmlFor="vehicle-value-slider" style={fieldLabel}>{t('Harga Kendaraan', 'Vehicle Value')}</label>
          <div className="flex items-baseline justify-between mb-3">
            <span style={{ fontSize: '1.5rem', fontWeight: 800, color: th.textMain, letterSpacing: '-0.02em' }}>
              Rp {hargaJuta} <span style={{ fontSize: '0.85rem', fontWeight: 600, color: th.textMuted }}>{t('juta', 'mn')}</span>
            </span>
            <span style={{ fontSize: '0.75rem', color: th.textMuted }}>{rupiah(hargaJuta * 1_000_000)}</span>
          </div>
          <input id="vehicle-value-slider" aria-label={t('Vehicle value in millions of rupiah', 'Harga kendaraan dalam juta rupiah')} type="range" min={50} max={2000} step={5} value={hargaJuta}
            onChange={e => setHargaJuta(Number(e.target.value))}
            style={{ width: '100%', accentColor: th.accent, cursor: 'pointer', height: 6 }} />
          <div className="flex justify-between mt-1.5" style={{ fontSize: '0.6875rem', color: th.textSubtle }}>
            <span>Rp 50jt</span><span>Rp 2 M</span>
          </div>
        </div>

        {/* Region */}
        <div className="mb-6">
          <label style={fieldLabel}>{t('Wilayah', 'Region')}</label>
          <div className="grid grid-cols-3 gap-2">
            {PUBLIC_ZONES.map(r => (
              <button key={r.zone} type="button" aria-pressed={zone === r.zone} onClick={() => setZone(r.zone)} style={chip(zone === r.zone)}>
                <span style={{ fontSize: '0.8rem', color: zone === r.zone ? th.accent : th.textMain }}>{isEN ? r.labelEn : r.label}</span>
              </button>
            ))}
          </div>
          <p className="mt-2" style={{ fontSize: '0.6875rem', color: th.textSubtle }}>{isEN ? region.descEn : region.desc}</p>
        </div>

        {/* Coverage */}
        <div>
          <label style={fieldLabel}>{t('Jenis Perlindungan', 'Coverage Type')}</label>
          <div className="grid grid-cols-2 gap-2">
            <button onClick={() => setCoverage('COMPREHENSIVE')} style={chip(coverage === 'COMPREHENSIVE')}>
              <div className="flex items-center justify-center gap-1.5">
                <Shield size={15} style={{ color: coverage === 'COMPREHENSIVE' ? th.accent : th.textMuted }} />
                <span style={{ fontSize: '0.82rem', color: coverage === 'COMPREHENSIVE' ? th.accent : th.textMain }}>All Risk</span>
              </div>
            </button>
            <button onClick={() => setCoverage('TLO')} style={chip(coverage === 'TLO')}>
              <div className="flex items-center justify-center gap-1.5">
                <Car size={15} style={{ color: coverage === 'TLO' ? th.accent : th.textMuted }} />
                <span style={{ fontSize: '0.82rem', color: coverage === 'TLO' ? th.accent : th.textMain }}>TLO</span>
              </div>
            </button>
          </div>
        </div>
      </div>

      {/* ── Right: live result ── */}
      <div className="p-7 md:p-9 flex flex-col justify-center relative overflow-hidden"
        style={{ background: darkMode
          ? `linear-gradient(155deg, ${th.accent}1f, ${th.accent}08)`
          : `linear-gradient(155deg, ${th.accent}14, ${th.accent}05)` }}>
        {/* soft glow */}
        <div style={{ position: 'absolute', top: -60, right: -60, width: 220, height: 220, borderRadius: '50%',
          background: `radial-gradient(circle, ${th.accent}33, transparent 70%)`, pointerEvents: 'none' }} />

        <div className="relative">
          <p style={{ fontSize: '0.6875rem', fontWeight: 800, letterSpacing: '0.2em', textTransform: 'uppercase', color: th.textMuted }}>
            {t('Estimasi Premi Tahunan', 'Estimated Annual Premium')}
          </p>

          <div className="mt-3 rounded-xl px-4 py-4"
            style={{ background: `${th.accent}18`, border: `1px solid ${th.accent}44` }}>
            <div className="flex items-baseline justify-between gap-2">
              <div style={{ fontSize: '1.75rem', fontWeight: 900, lineHeight: 1.1, color: th.accent, letterSpacing: '-0.02em' }}>
                {rupiah(estimate.annual)}
              </div>
              <div style={{ fontSize: '0.75rem', fontWeight: 700, color: th.textMuted }}>
                {formatPublicRate(estimate.ratePct)}
              </div>
            </div>
            <div className="mt-1.5" style={{ fontSize: '0.78rem', color: th.textMuted }}>
              ≈ {rupiah(estimate.monthly)}/{t('bln', 'mo')}
            </div>
            <div className="mt-1" style={{ fontSize: '0.75rem', color: th.textMuted }}>
              {isEN ? PUBLIC_BASIS_LABEL.en : PUBLIC_BASIS_LABEL.id}
            </div>
          </div>

          <div className="mt-4 pt-4" style={{ borderTop: `1px solid ${th.cardBorder}` }}>
            <div style={{ fontSize: '0.6875rem', color: th.textSubtle, marginBottom: 8 }}>
              {t('Perlindungan', 'Coverage')}: <strong style={{ color: th.textMain }}>{coverage === 'COMPREHENSIVE' ? 'All Risk (Komprehensif)' : 'TLO'}</strong>
            </div>
          </div>

          <div className="flex flex-col gap-2.5 mt-3">
            <button onClick={() => { trackEvent('calculator_cta_click', { label: 'signin' }); onSignIn(); }}
              className="flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl font-bold text-sm text-white transition-[transform,opacity] hover:scale-[1.02] active:scale-95"
              style={{ background: th.accent, boxShadow: `0 10px 26px -10px ${th.accent}` }}>
              <MessageCircle size={15} /> {t('Konsultasi Gratis', 'Free Consultation')}
            </button>
            <button onClick={() => { trackEvent('calculator_cta_click', { label: 'detail' }); onDetail(); }}
              className="flex items-center justify-center gap-2 px-5 py-3 rounded-xl font-semibold text-sm transition-opacity hover:opacity-80"
              style={{ background: th.cardBg, border: `1px solid ${th.cardBorder}`, color: th.textMain }}>
              {t('Hitung lengkap & kirim ke agen', 'Full calc & send to agent')} <ArrowRight size={14} />
            </button>
          </div>

          <p className="mt-4" style={{ fontSize: '0.6875rem', lineHeight: 1.6, color: th.textSubtle }}>
            {isEN ? PUBLIC_BASIS_NOTE.en : PUBLIC_BASIS_NOTE.id}
          </p>
        </div>
      </div>
    </div>
  );
};

export default PremiumCalcWidget;
