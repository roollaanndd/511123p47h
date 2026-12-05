import React, { useMemo, useState } from 'react';
import {
  ArrowLeft, ArrowRight, Shield, Car, CheckCircle, Sparkles,
  CloudRain, Activity, ShieldAlert, Users, MessageCircle, RotateCcw,
} from 'lucide-react';
import { Language } from '../../types';
import { SUREPATH_WHATSAPP } from '../../constants';
import { submitContactLead } from '../../services/supabaseService';
import {
  calcPremium,
  getActiveOjkRateMeta,
  TPL_OPTIONS,
  type Zone,
  type CoverageType,
  type AddOns,
} from '../../services/ojkRates';
import SiteLayout from './site/SiteLayout';
import {
  Reveal, SectionLabel, SITE_ICON_STROKE, useSiteTheme,
} from './site/siteKit';

type Step = 'form' | 'results' | 'success';

interface Props {
  lang: Language;
  setLang?: (lang: Language) => void;
  darkMode?: boolean;
  setDarkMode?: (dark: boolean) => void;
  navigate?: (path: string) => void;
  onSignIn: () => void;
  onBack: () => void;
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

function formatRupiah(n: number): string {
  return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(n);
}

export default function PremiumCalculatorPage({
  lang,
  setLang = () => {},
  darkMode = false,
  setDarkMode = () => {},
  navigate,
  onSignIn,
  onBack,
}: Props) {
  const go = navigate ?? (() => onBack());
  const isEN = lang === Language.EN;
  const t = (id: string, en: string) => (isEN ? en : id);
  const th = useSiteTheme(darkMode);
  const { textMain, textMuted, textSubtle, videoBg2, accent } = th;
  const ojkMeta = getActiveOjkRateMeta();

  const [hargaJuta, setHargaJuta] = useState(250);
  const [zone, setZone] = useState<Zone>(2);
  const [coverage, setCoverage] = useState<CoverageType>('COMPREHENSIVE');
  const [addons, setAddons] = useState<AddOns>(DEFAULT_ADDONS);
  const [step, setStep] = useState<Step>('form');

  const [leadName, setLeadName] = useState('');
  const [leadEmail, setLeadEmail] = useState('');
  const [leadWa, setLeadWa] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const sumInsured = hargaJuta * 1_000_000;

  // Canonical single-source OJK calculation across all 3 bands
  const bands = useMemo(() => ({
    min: calcPremium('CAR', coverage, sumInsured, zone, addons, 'MIN'),
    mid: calcPremium('CAR', coverage, sumInsured, zone, addons, 'MID'),
    max: calcPremium('CAR', coverage, sumInsured, zone, addons, 'MAX'),
  }), [coverage, sumInsured, zone, addons]);

  const zoneOptions: { key: Zone; label: string; desc: string }[] = [
    {
      key: 1,
      label: t('Wilayah 1', 'Zone 1'),
      desc: t('Sumatera, Kep. Riau, Bangka Belitung, Aceh, Lampung', 'Sumatra, Riau Islands, Bangka Belitung, Aceh, Lampung'),
    },
    {
      key: 2,
      label: t('Wilayah 2', 'Zone 2'),
      desc: t('DKI Jakarta, Banten, Jawa Barat', 'DKI Jakarta, Banten, West Java'),
    },
    {
      key: 3,
      label: t('Wilayah 3', 'Zone 3'),
      desc: t('Jateng, Jatim, Bali, Kalimantan, Sulawesi, NTT, Maluku, Papua', 'Central & East Java, Bali, Kalimantan, Sulawesi, NTT, Maluku, Papua'),
    },
  ];

  const zoneLabel = zoneOptions.find(z => z.key === zone)?.label ?? `Wilayah ${zone}`;

  async function handleLeadSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);

    const covLabel = coverage === 'COMPREHENSIVE' ? 'All Risk (Comprehensive)' : 'TLO';
    const summaryText = `Estimasi Kalkulator OJK: Mobil Rp ${hargaJuta}jt, ${zoneLabel}, ${covLabel}. Rentang premi ${formatRupiah(bands.min.total)} – ${formatRupiah(bands.max.total)}/thn (tengah ${formatRupiah(bands.mid.total)}).`;

    try {
      const existing = JSON.parse(localStorage.getItem('sp_calc_leads') || '[]');
      existing.push({
        name: leadName,
        wa: leadWa,
        hargaJuta,
        coverage,
        zone,
        midTotal: bands.mid.total,
        ts: new Date().toISOString(),
      });
      localStorage.setItem('sp_calc_leads', JSON.stringify(existing));
    } catch {
      // ignore localStorage restrictions
    }

    // Best-effort save to CRM leads if email provided
    if (leadEmail.trim()) {
      void submitContactLead({
        name: leadName.trim(),
        email: leadEmail.trim(),
        phone: leadWa.trim(),
        message: summaryText,
        source_path: '/kalkulator',
      });
    }

    const waText = encodeURIComponent(
      `Halo SurePath, saya ${leadName}. ${summaryText} Mohon bantu bandingkan penawaran insurer resmi.`,
    );
    window.open(`https://wa.me/${SUREPATH_WHATSAPP}?text=${waText}`, '_blank', 'noopener,noreferrer');
    setSubmitting(false);
    setStep('success');
  }

  function reset() {
    setStep('form');
    setLeadName('');
    setLeadEmail('');
    setLeadWa('');
  }

  const siteProps = {
    onSignIn,
    navigate: go,
    lang,
    setLang,
    darkMode,
    setDarkMode,
  };

  return (
    <SiteLayout {...siteProps} active="products" bgVideo="/bg4.mp4">
      <section className="pt-32 pb-24 px-5 site-dvh-full" style={{ background: videoBg2 }}>
        <div className="max-w-4xl mx-auto">
          <button
            type="button"
            data-pressable
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-xs font-bold mb-6 px-3 py-1.5 rounded-xl site-alpha-border transition-opacity hover:opacity-80"
            style={{ background: 'var(--site-surface)', color: textMuted }}
          >
            <ArrowLeft size={14} strokeWidth={SITE_ICON_STROKE} />
            {t('Kembali', 'Back')}
          </button>

          <Reveal>
            <div className="mb-8">
              <SectionLabel darkMode={darkMode}>{t(`Tarif Resmi ${ojkMeta.sourceReference}`, `Official ${ojkMeta.sourceReference} Rates`)}</SectionLabel>
              <h1 className="font-bold leading-tight tracking-tight mb-2" style={{ fontSize: 'clamp(1.85rem,4.5vw,2.85rem)', color: textMain }}>
                {t('Kalkulator Premi ', 'Car Insurance ')}
                <span style={{ color: accent }}>{t('Asuransi Mobil', 'Premium Calculator')}</span>
              </h1>
              <p className="text-sm sm:text-base max-w-2xl" style={{ color: textMuted }}>
                {t('Simulasi transparan batas bawah, tengah, dan batas atas OJK lengkap dengan perluasan jaminan.',
                   'Transparent lower, midpoint, and upper OJK rate simulation complete with optional riders.')}
              </p>
            </div>
          </Reveal>

          {step === 'form' && (
            <div className="grid lg:grid-cols-12 gap-6 items-start">
              {/* Left Inputs */}
              <div className="lg:col-span-7 space-y-5">
                {/* Vehicle value */}
                <div className="site-card p-6">
                  <label htmlFor="calc-page-value" className="block text-xs font-black uppercase tracking-[0.18em] mb-3" style={{ color: textMuted }}>
                    {t('1. Harga Kendaraan', '1. Vehicle Value')}
                  </label>
                  <div className="flex items-center gap-3 mb-4 flex-wrap">
                    <input
                      id="calc-page-value"
                      type="number"
                      min={50}
                      max={2000}
                      value={hargaJuta}
                      onChange={e => setHargaJuta(Math.max(50, Math.min(2000, Number(e.target.value) || 50)))}
                      className="w-32 px-3.5 py-2.5 rounded-xl text-sm font-bold outline-none site-alpha-border"
                      style={{ background: 'var(--site-surface-solid)', color: textMain }}
                    />
                    <span className="text-xs font-semibold" style={{ color: textMuted }}>{t('juta rupiah', 'million IDR')}</span>
                    <span className="ml-auto text-base font-black" style={{ color: accent }}>
                      {formatRupiah(sumInsured)}
                    </span>
                  </div>
                  <input
                    type="range"
                    aria-label={t('Slider harga kendaraan', 'Vehicle value slider')}
                    min={50}
                    max={2000}
                    step={5}
                    value={hargaJuta}
                    onChange={e => setHargaJuta(Number(e.target.value))}
                    className="w-full cursor-pointer"
                    style={{ accentColor: accent }}
                  />
                  <div className="flex justify-between text-2xs mt-1.5" style={{ color: textSubtle }}>
                    <span>Rp 50jt</span>
                    <span>Rp 2.000jt</span>
                  </div>
                </div>

                {/* Zone */}
                <div className="site-card p-6">
                  <p className="text-xs font-black uppercase tracking-[0.18em] mb-3" style={{ color: textMuted }}>
                    {t('2. Wilayah Plat Kendaraan', '2. Vehicle Plate Zone')}
                  </p>
                  <div className="space-y-2.5">
                    {zoneOptions.map(opt => {
                      const active = zone === opt.key;
                      return (
                        <button
                          key={opt.key}
                          type="button"
                          data-pressable
                          onClick={() => setZone(opt.key)}
                          className="w-full text-left px-4 py-3 transition-all flex items-start gap-3"
                          style={{
                            borderRadius: 'var(--site-r-inner)',
                            border: `1.5px solid ${active ? accent : 'var(--site-border-alpha)'}`,
                            background: active ? 'var(--site-accent-soft)' : 'var(--site-surface-solid)',
                          }}
                        >
                          <span
                            className="w-4 h-4 rounded-full mt-0.5 flex items-center justify-center shrink-0"
                            style={{ border: `2px solid ${active ? accent : textSubtle}` }}
                          >
                            {active && <span className="w-2 h-2 rounded-full" style={{ background: accent }} />}
                          </span>
                          <div>
                            <div className="text-sm font-bold" style={{ color: active ? accent : textMain }}>{opt.label}</div>
                            <div className="text-xs mt-0.5" style={{ color: textMuted }}>{opt.desc}</div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Coverage */}
                <div className="site-card p-6">
                  <p className="text-xs font-black uppercase tracking-[0.18em] mb-3" style={{ color: textMuted }}>
                    {t('3. Jenis Perlindungan', '3. Coverage Type')}
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {([
                      {
                        key: 'COMPREHENSIVE' as CoverageType,
                        title: 'All Risk',
                        sub: t('Komprehensif', 'Comprehensive'),
                        desc: t('Goresan ringan, tabrakan, hingga kehilangan.', 'Minor scratches, collisions, through total loss.'),
                        Icon: Shield,
                      },
                      {
                        key: 'TLO' as CoverageType,
                        title: 'TLO',
                        sub: 'Total Loss Only',
                        desc: t('Kerusakan ≥75% atau kehilangan kendaraan.', 'Damage ≥75% or vehicle theft.'),
                        Icon: Car,
                      },
                    ]).map(item => {
                      const active = coverage === item.key;
                      return (
                        <button
                          key={item.key}
                          type="button"
                          data-pressable
                          onClick={() => setCoverage(item.key)}
                          className="p-4 text-left transition-all"
                          style={{
                            borderRadius: 'var(--site-r-inner)',
                            border: `1.5px solid ${active ? accent : 'var(--site-border-alpha)'}`,
                            background: active ? 'var(--site-accent-soft)' : 'var(--site-surface-solid)',
                          }}
                        >
                          <div className="flex items-center gap-2 mb-1.5">
                            <item.Icon size={17} strokeWidth={SITE_ICON_STROKE} style={{ color: active ? accent : textMuted }} />
                            <span className="text-sm font-bold" style={{ color: active ? accent : textMain }}>{item.title}</span>
                            <span className="text-2xs font-semibold" style={{ color: textSubtle }}>· {item.sub}</span>
                          </div>
                          <p className="text-xs leading-relaxed" style={{ color: textMuted }}>{item.desc}</p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Riders */}
                <div className="site-card p-6">
                  <p className="text-xs font-black uppercase tracking-[0.18em] mb-3" style={{ color: textMuted }}>
                    {t('4. Perluasan Jaminan (Opsional)', '4. Optional Riders')}
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 mb-4">
                    {[
                      { key: 'flood',      icon: CloudRain,   label: t('Banjir & Angin Topan', 'Flood & Windstorm'), active: addons.flood,      onClick: () => setAddons(a => ({ ...a, flood: !a.flood })) },
                      { key: 'earthquake', icon: Activity,    label: t('Gempa & Tsunami', 'Earthquake & Tsunami'),   active: addons.earthquake, onClick: () => setAddons(a => ({ ...a, earthquake: !a.earthquake })) },
                      { key: 'riot',       icon: ShieldAlert, label: t('Huru-hara (SRCC)', 'Riot & Civil Commotion'), active: addons.riot,      onClick: () => setAddons(a => ({ ...a, riot: !a.riot })) },
                      { key: 'paDriver',   icon: Users,       label: t('PA Pengemudi', 'Driver PA'),                 active: addons.paDriver,   onClick: () => setAddons(a => ({ ...a, paDriver: !a.paDriver })) },
                    ].map(r => (
                      <button
                        key={r.key}
                        type="button"
                        data-pressable
                        aria-pressed={r.active}
                        onClick={r.onClick}
                        className="flex items-center gap-2.5 px-3.5 py-2.5 text-xs font-bold text-left transition-all"
                        style={{
                          borderRadius: 'var(--site-r-inner)',
                          border: `1.5px solid ${r.active ? accent : 'var(--site-border-alpha)'}`,
                          background: r.active ? 'var(--site-accent-soft)' : 'var(--site-surface-solid)',
                          color: r.active ? accent : textMain,
                        }}
                      >
                        <r.icon size={14} strokeWidth={SITE_ICON_STROKE} />
                        <span className="flex-1">{r.label}</span>
                        {r.active && <CheckCircle size={13} strokeWidth={SITE_ICON_STROKE} />}
                      </button>
                    ))}
                  </div>
                  <div>
                    <label htmlFor="calc-tpl-select" className="block text-2xs font-bold uppercase tracking-wider mb-1.5" style={{ color: textMuted }}>
                      {t('Tanggung Jawab Hukum Pihak Ketiga (TJH / TPL)', 'Third-Party Liability (TPL)')}
                    </label>
                    <select
                      id="calc-tpl-select"
                      value={addons.tplLimit}
                      onChange={e => setAddons(a => ({ ...a, tplLimit: Number(e.target.value) }))}
                      className="w-full px-3.5 py-2.5 rounded-xl text-xs font-bold outline-none site-alpha-border"
                      style={{ background: 'var(--site-surface-solid)', color: textMain }}
                    >
                      {TPL_OPTIONS.map(opt => (
                        <option key={opt.value} value={opt.value}>{opt.label}</option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {/* Right Live Summary Sticky Card */}
              <div className="lg:col-span-5 lg:sticky lg:top-24">
                <div className="site-shell p-6">
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full mb-4" style={{ background: 'var(--site-accent-soft)', color: accent }}>
                    <Sparkles size={12} strokeWidth={SITE_ICON_STROKE} />
                    <span className="text-2xs font-black uppercase tracking-[0.18em]">
                      {t('Ringkasan Live', 'Live Summary')}
                    </span>
                  </div>

                  <div className="space-y-2.5 mb-5">
                    {([
                      { key: 'min', label: t('Batas Bawah OJK', 'OJK Lower'), data: bands.min, highlight: false },
                      { key: 'mid', label: t('Tarif Tengah OJK', 'OJK Mid'),  data: bands.mid, highlight: true },
                      { key: 'max', label: t('Batas Atas OJK', 'OJK Upper'),  data: bands.max, highlight: false },
                    ] as const).map(item => (
                      <div key={item.key} className="site-shell-inner px-4 py-3 flex items-center justify-between"
                        style={{
                          background: item.highlight ? 'var(--site-accent-soft)' : 'var(--site-surface-solid)',
                          borderColor: item.highlight ? 'var(--site-border-alpha-strong)' : 'var(--site-border-alpha)',
                        }}>
                        <div>
                          <div className="text-2xs font-black uppercase tracking-wider" style={{ color: item.highlight ? accent : textSubtle }}>
                            {item.label}
                          </div>
                          <div className="text-xs" style={{ color: textMuted }}>
                            {(item.data.rate * 100).toFixed(2)}%
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="font-black" style={{ fontSize: item.highlight ? '1.2rem' : '0.98rem', color: item.highlight ? accent : textMain }}>
                            {formatRupiah(item.data.total)}
                          </div>
                          <div className="text-2xs" style={{ color: textMuted }}>
                            ≈ {formatRupiah(Math.round(item.data.total / 12))}/{t('bln', 'mo')}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="text-xs space-y-1.5 pb-4 mb-5 border-b site-alpha-divider" style={{ color: textMuted }}>
                    <div className="flex justify-between">
                      <span>{t('Premi dasar (tengah)', 'Base premium (mid)')}</span>
                      <span className="font-bold" style={{ color: textMain }}>{formatRupiah(bands.mid.basePremium)}</span>
                    </div>
                    {bands.mid.addonPremium > 0 && (
                      <div className="flex justify-between">
                        <span>{t('Total perluasan', 'Total riders')}</span>
                        <span className="font-bold" style={{ color: textMain }}>{formatRupiah(bands.mid.addonPremium)}</span>
                      </div>
                    )}
                    <div className="flex justify-between">
                      <span>{t('Biaya polis & materai', 'Policy fee & stamp duty')}</span>
                      <span className="font-bold" style={{ color: textMain }}>{formatRupiah(bands.mid.adminFee + bands.mid.stampDuty)}</span>
                    </div>
                  </div>

                  <div className="space-y-2.5">
                    <button
                      type="button"
                      data-pressable
                      onClick={() => setStep('results')}
                      className="w-full py-3.5 rounded-xl text-sm font-bold text-white inline-flex items-center justify-center gap-2 transition-all hover:brightness-110"
                      style={{ background: accent, boxShadow: `0 12px 26px -12px ${accent}` }}
                    >
                      {t('Kirim Estimasi ke Agen', 'Send Estimate to Agent')} <ArrowRight size={15} strokeWidth={SITE_ICON_STROKE} />
                    </button>
                    <button
                      type="button"
                      data-pressable
                      onClick={onSignIn}
                      className="w-full py-3 rounded-xl text-xs font-bold site-alpha-border transition-all hover:opacity-90"
                      style={{ background: 'var(--site-surface-solid)', color: textMain }}
                    >
                      {t('Masuk & Beli Polis Online', 'Sign In & Buy Online')}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {step === 'results' && (
            <div className="max-w-xl mx-auto site-shell p-7 sm:p-9">
              <h2 className="text-xl font-bold mb-2" style={{ color: textMain }}>
                {t('Kirim Estimasi & Minta Penawaran Insurer', 'Send Estimate & Request Insurer Quotes')}
              </h2>
              <p className="text-sm mb-6" style={{ color: textMuted }}>
                {t('Agen berlisensi kami akan membandingkan penawaran resmi dari mitra insurer berizin OJK untuk mobil Anda.',
                   'Our licensed partner will compare official quotes from OJK-licensed insurers for your vehicle.')}
              </p>

              <div className="site-card-inner p-4 mb-6" style={{ background: 'var(--site-accent-soft)', borderColor: 'var(--site-border-alpha-strong)' }}>
                <div className="text-2xs font-black uppercase tracking-wider mb-1" style={{ color: accent }}>
                  {coverage === 'COMPREHENSIVE' ? 'All Risk' : 'TLO'} · {zoneLabel} · {formatRupiah(sumInsured)}
                </div>
                <div className="text-lg font-black" style={{ color: textMain }}>
                  {formatRupiah(bands.min.total)} – {formatRupiah(bands.max.total)} <span className="text-xs font-semibold" style={{ color: textMuted }}>/ {t('tahun', 'year')}</span>
                </div>
              </div>

              <form onSubmit={handleLeadSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold mb-1.5" style={{ color: textMuted }}>{t('Nama Lengkap', 'Full Name')}</label>
                  <input required value={leadName} onChange={e => setLeadName(e.target.value)}
                    placeholder={t('Nama Anda', 'Your name')}
                    className="w-full px-4 py-3 rounded-xl text-sm outline-none site-alpha-border"
                    style={{ background: 'var(--site-surface-solid)', color: textMain }} />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-bold mb-1.5" style={{ color: textMuted }}>{t('Nomor WhatsApp', 'WhatsApp Number')}</label>
                    <input required type="tel" value={leadWa} onChange={e => setLeadWa(e.target.value)}
                      placeholder="08xx-xxxx-xxxx"
                      className="w-full px-4 py-3 rounded-xl text-sm outline-none site-alpha-border"
                      style={{ background: 'var(--site-surface-solid)', color: textMain }} />
                  </div>
                  <div>
                    <label className="block text-xs font-bold mb-1.5" style={{ color: textMuted }}>{t('Email (Opsional)', 'Email (Optional)')}</label>
                    <input type="email" value={leadEmail} onChange={e => setLeadEmail(e.target.value)}
                      placeholder="nama@email.com"
                      className="w-full px-4 py-3 rounded-xl text-sm outline-none site-alpha-border"
                      style={{ background: 'var(--site-surface-solid)', color: textMain }} />
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row gap-3 pt-2">
                  <button type="submit" data-pressable disabled={submitting}
                    className="flex-1 py-3.5 rounded-xl text-sm font-bold text-white inline-flex items-center justify-center gap-2 transition-all hover:brightness-110 disabled:opacity-60"
                    style={{ background: accent }}>
                    <MessageCircle size={16} strokeWidth={SITE_ICON_STROKE} />
                    {t('Lanjut ke WhatsApp Agen', 'Continue via WhatsApp')}
                  </button>
                  <button type="button" data-pressable onClick={() => setStep('form')}
                    className="px-5 py-3.5 rounded-xl text-xs font-bold site-alpha-border"
                    style={{ background: 'var(--site-surface-solid)', color: textMain }}>
                    {t('Ubah Data', 'Edit Inputs')}
                  </button>
                </div>
              </form>
            </div>
          )}

          {step === 'success' && (
            <div className="max-w-lg mx-auto site-shell p-10 text-center">
              <div className="w-14 h-14 rounded-2xl mx-auto mb-5 flex items-center justify-center" style={{ background: 'var(--site-accent-soft)', color: accent }}>
                <CheckCircle size={28} strokeWidth={SITE_ICON_STROKE} />
              </div>
              <h2 className="text-2xl font-bold mb-2" style={{ color: textMain }}>
                {t('Estimasi Siap Dibandingkan!', 'Estimate Ready to Compare!')}
              </h2>
              <p className="text-sm mb-7 leading-relaxed" style={{ color: textMuted }}>
                {t('Pesan estimasi Anda telah dibuka di WhatsApp. Anda juga bisa langsung masuk ke portal SurePath untuk memantau penawaran secara digital.',
                   'Your estimate message has opened in WhatsApp. You can also sign in to SurePath to track quotes digitally.')}
              </p>
              <div className="flex flex-col sm:flex-row gap-3 justify-center">
                <button type="button" data-pressable onClick={onSignIn}
                  className="px-6 py-3.5 rounded-xl text-sm font-bold text-white"
                  style={{ background: accent }}>
                  {t('Masuk Portal SurePath', 'Sign In to SurePath')}
                </button>
                <button type="button" data-pressable onClick={reset}
                  className="inline-flex items-center justify-center gap-1.5 px-6 py-3.5 rounded-xl text-sm font-bold site-alpha-border"
                  style={{ background: 'var(--site-surface-solid)', color: textMain }}>
                  <RotateCcw size={14} strokeWidth={SITE_ICON_STROKE} />
                  {t('Hitung Ulang', 'Recalculate')}
                </button>
              </div>
            </div>
          )}
        </div>
      </section>
    </SiteLayout>
  );
}
