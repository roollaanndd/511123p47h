import React, { useState } from 'react';
import { ArrowLeft, Shield, Car, CheckCircle } from 'lucide-react';
import { Language } from '../../types';
import { SUREPATH_WHATSAPP } from '../../constants';
import { AmbientBgVideo } from './site/siteKit';
import type { CoverageType, Zone } from '../../services/ojkRates';
import { formatPublicRate, PUBLIC_BASIS_LABEL, PUBLIC_BASIS_NOTE, PUBLIC_ZONES, usePublicPremium } from '../../services/publicPremium';

type Step = 'form' | 'results' | 'success';

interface Props {
  lang: Language;
  onSignIn: () => void;
  onBack: () => void;
}

// Hijau daun logo (hex agar sufiks alpha `${GREEN}22` valid; dulu hsl() → CSS tidak valid).
const GREEN = '#8DC63F';
const BG = 'rgba(6,9,18,0.86)';
const CARD_BG = 'rgba(255,255,255,0.06)';
const CARD_BORDER = 'rgba(255,255,255,0.10)';
const INPUT_BG = 'rgba(255,255,255,0.08)';

function formatRupiah(n: number): string {
  return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(n);
}

const inputStyle: React.CSSProperties = {
  width: '100%',
  padding: '10px 14px',
  background: INPUT_BG,
  border: `1px solid ${CARD_BORDER}`,
  borderRadius: 8,
  color: '#fff',
  fontSize: 15,
  outline: 'none',
  boxSizing: 'border-box',
};

const cardStyle: React.CSSProperties = {
  background: CARD_BG,
  border: `1px solid ${CARD_BORDER}`,
  borderRadius: 12,
  padding: '16px 20px',
};

export default function PremiumCalculatorPage({ lang, onSignIn, onBack }: Props) {
  const isEN = lang === Language.EN;
  const t = (id: string, en: string) => (isEN ? en : id);
  // Form state
  const [hargaJuta, setHargaJuta] = useState(250);
  const [zone, setZone] = useState<Zone>(2);
  const [coverage, setCoverage] = useState<CoverageType>('COMPREHENSIVE');

  // Hasil: hitungan yang sama dengan widget beranda (services/publicPremium.ts).
  const { annual: annualPremium, monthly: monthlyPremium, ratePct } = usePublicPremium({ hargaJuta, zone, coverage });
  const [step, setStep] = useState<Step>('form');
  // Lead form state
  const region = PUBLIC_ZONES.find(z => z.zone === zone)!;
  const wilayahLabel = region.label;

  const [leadName, setLeadName] = useState('');
  const [leadWa, setLeadWa] = useState('');

  function calculate() {
    setStep('results');
  }

  function reset() {
    setStep('form');
    setLeadName('');
    setLeadWa('');
  }

  function handleLeadSubmit(e: React.FormEvent) {
    e.preventDefault();
    // Store to localStorage
    const existing = JSON.parse(localStorage.getItem('sp_calc_leads') || '[]');
    existing.push({
      name: leadName,
      wa: leadWa,
      hargaJuta,
      coverage,
      wilayah: `wilayah${zone}`,
      annualPremium,
      ts: new Date().toISOString(),
    });
    localStorage.setItem('sp_calc_leads', JSON.stringify(existing));

    // Open WhatsApp
    const coverageLabel = coverage === 'COMPREHENSIVE' ? 'All Risk' : 'TLO';
    const text = encodeURIComponent(
      `Halo SurePath, saya ${leadName} ingin tanya asuransi mobil ${coverageLabel} harga Rp${hargaJuta}juta di ${wilayahLabel}`
    );
    window.open(`https://wa.me/${SUREPATH_WHATSAPP}?text=${text}`, '_blank');
    setStep('success');
  }


  return (
    <div style={{ minHeight: '100vh', background: 'transparent', color: '#fff', fontFamily: 'system-ui, sans-serif', position: 'relative', isolation: 'isolate' }}>
      {/* Fixed looping video background — zIndex: 0 above body, behind overlay & content */}
      <AmbientBgVideo src="/bg4.mp4" />
      <div aria-hidden style={{ position: 'fixed', inset: 0, background: BG, pointerEvents: 'none', zIndex: 1 }} />
      {/* SurePath badge — crisp transparent emblem */}
      <div style={{ position: 'fixed', bottom: 12, right: 12, zIndex: 49, display: 'flex', alignItems: 'center', gap: 6, padding: '5px 12px', borderRadius: 10, background: 'rgba(5,8,13,0.82)', border: '1px solid rgba(255,255,255,0.12)', backdropFilter: 'blur(12px)', pointerEvents: 'none', userSelect: 'none' }}>
        <img loading="lazy" src="/logo.png" alt="SurePath" style={{ height: 14, width: 'auto', objectFit: 'contain' }}
          onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }} />
        <span style={{ fontSize: '0.6875rem', fontWeight: 700, letterSpacing: '-0.01em', color: '#fff' }}>
          Sure<span style={{ color: GREEN }}>Path</span>
        </span>
      </div>
      {/* Top bar */}
      <div style={{ position: 'relative', zIndex: 10, maxWidth: 680, margin: '0 auto', padding: '20px 16px 0' }}>
        <button
          onClick={onBack}
          style={{
            display: 'inline-flex', alignItems: 'center', gap: 6,
            background: 'none', border: 'none', color: 'rgba(255,255,255,0.6)',
            cursor: 'pointer', fontSize: 14, padding: '6px 0', marginBottom: 24,
          }}
        >
          <ArrowLeft size={16} /> {t('Kembali', 'Back')}
        </button>

        {/* Header */}
        <div style={{ marginBottom: 28, display: 'flex', alignItems: 'flex-start', gap: 16, flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <Car size={26} color={GREEN} />
            <div>
              <h1 style={{ margin: 0, fontSize: 22, fontWeight: 700, lineHeight: 1.2 }}>
                {t('Kalkulator Premi Asuransi Mobil', 'Car Insurance Premium Calculator')}
              </h1>
              <span style={{
                display: 'inline-block', marginTop: 6,
                background: 'rgba(141,198,63,0.14)', color: GREEN,
                border: `1px solid rgba(141,198,63,0.3)`,
                borderRadius: 20, padding: '2px 10px', fontSize: 11, fontWeight: 600, letterSpacing: 0.3,
              }}>
                {t('Acuan tarif OJK', 'OJK rate reference')}
              </span>
            </div>
          </div>
        </div>

        {/* STEP 1: Form */}
        {step === 'form' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 24, paddingBottom: 48 }}>

            {/* Harga Kendaraan */}
            <div style={cardStyle}>
              <label style={{ display: 'block', fontWeight: 600, marginBottom: 12, fontSize: 15 }}>
                {t('Harga Kendaraan', 'Vehicle Value')}
              </label>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 14 }}>
                <input
                  type="number"
                  min={50} max={2000}
                  value={hargaJuta}
                  onChange={e => setHargaJuta(Math.max(50, Math.min(2000, Number(e.target.value))))}
                  style={{ ...inputStyle, width: 130, flexShrink: 0 }}
                />
                <span style={{ color: 'rgba(255,255,255,0.5)', fontSize: 14 }}>{t('juta rupiah', 'million rupiah')}</span>
                <span style={{ marginLeft: 'auto', color: GREEN, fontWeight: 700, fontSize: 15 }}>
                  {formatRupiah(hargaJuta * 1_000_000)}
                </span>
              </div>
              <input
                type="range"
                min={50} max={2000} step={5}
                value={hargaJuta}
                onChange={e => setHargaJuta(Number(e.target.value))}
                style={{ width: '100%', accentColor: GREEN, cursor: 'pointer' }}
              />
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: 'rgba(255,255,255,0.35)', marginTop: 4 }}>
                <span>{t('Rp 50 juta', 'Rp 50 million')}</span><span>{t('Rp 2.000 juta', 'Rp 2,000 million')}</span>
              </div>
            </div>

            {/* Wilayah */}
            <div style={cardStyle}>
              <label style={{ display: 'block', fontWeight: 600, marginBottom: 12, fontSize: 15 }}>
                {t('Wilayah Kendaraan', 'Vehicle Region')}
              </label>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {PUBLIC_ZONES.map(opt => (
                  <label
                    key={opt.zone}
                    style={{
                      display: 'flex', alignItems: 'flex-start', gap: 12,
                      padding: '12px 14px', borderRadius: 8, cursor: 'pointer',
                      background: zone === opt.zone ? 'rgba(141,198,63,0.08)' : 'rgba(255,255,255,0.03)',
                      border: `1px solid ${zone === opt.zone ? 'rgba(141,198,63,0.4)' : CARD_BORDER}`,
                      transition: 'all 0.15s',
                    }}
                  >
                    <input
                      type="radio"
                      name="wilayah"
                      value={opt.zone}
                      checked={zone === opt.zone}
                      onChange={() => setZone(opt.zone)}
                      style={{ accentColor: GREEN, marginTop: 2, flexShrink: 0 }}
                    />
                    <div>
                      <div style={{ fontWeight: 600, fontSize: 14 }}>{isEN ? opt.labelEn : opt.label}</div>
                      <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.5)', marginTop: 2 }}>{isEN ? opt.descEn : opt.desc}</div>
                    </div>
                  </label>
                ))}
              </div>
            </div>

            {/* Jenis Perlindungan */}
            <div style={cardStyle}>
              <label style={{ display: 'block', fontWeight: 600, marginBottom: 12, fontSize: 15 }}>
                {t('Jenis Perlindungan', 'Coverage Type')}
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {([
                  {
                    key: 'COMPREHENSIVE' as CoverageType,
                    title: 'All Risk',
                    sub: t('Komprehensif', 'Comprehensive'),
                    desc: t('Menanggung kerusakan sebagian maupun total akibat tabrakan, pencurian dan kebakaran. Banjir, gempa dan huru-hara adalah perluasan yang bisa ditambahkan.', 'Covers partial and total damage from collision, theft and fire. Flood, earthquake and riot are optional extensions.'),
                    icon: <Shield size={22} color={GREEN} />,
                  },
                  {
                    key: 'TLO' as CoverageType,
                    title: 'TLO',
                    sub: 'Total Loss Only',
                    desc: t('Menanggung kehilangan atau kerusakan total ≥ 75% dari nilai kendaraan.', 'Covers loss or total damage of ≥ 75% of the vehicle value.'),
                    icon: <Car size={22} color={coverage === 'TLO' ? GREEN : 'rgba(255,255,255,0.4)'} />,
                  },
                ] as const).map(opt => (
                  <label
                    key={opt.key}
                    style={{
                      display: 'flex', flexDirection: 'column', gap: 8,
                      padding: '14px 14px', borderRadius: 10, cursor: 'pointer',
                      background: coverage === opt.key ? 'rgba(141,198,63,0.08)' : 'rgba(255,255,255,0.03)',
                      border: `1px solid ${coverage === opt.key ? 'rgba(141,198,63,0.4)' : CARD_BORDER}`,
                      transition: 'all 0.15s',
                    }}
                  >
                    <input
                      type="radio"
                      name="coverage"
                      value={opt.key}
                      checked={coverage === opt.key}
                      onChange={() => setCoverage(opt.key)}
                      style={{ display: 'none' }}
                    />
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      {opt.icon}
                      <div>
                        <div style={{ fontWeight: 700, fontSize: 14 }}>{opt.title}</div>
                        <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.5)' }}>{opt.sub}</div>
                      </div>
                    </div>
                    <p style={{ margin: 0, fontSize: 12, color: 'rgba(255,255,255,0.55)', lineHeight: 1.5 }}>{opt.desc}</p>
                    {coverage === opt.key && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: 4, color: GREEN, fontSize: 12, fontWeight: 600 }}>
                        <CheckCircle size={13} /> {t('Dipilih', 'Selected')}
                      </div>
                    )}
                  </label>
                ))}
              </div>
            </div>

            {/* CTA */}
            <button
              onClick={calculate}
              style={{
                width: '100%', padding: '15px 24px', borderRadius: 10, border: 'none',
                background: GREEN, color: '#000', fontWeight: 700, fontSize: 16,
                cursor: 'pointer', letterSpacing: 0.3,
              }}
            >
              {t('Hitung Premi', 'Calculate Premium')} →
            </button>
          </div>
        )}

        {/* STEP 2 & 3: Results + Lead Capture */}
        {(step === 'results' || step === 'success') && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 20, paddingBottom: 48 }}>

            {/* Premium Result Card */}
            <div style={{
              ...cardStyle,
              background: 'rgba(141,198,63,0.07)',
              border: '1px solid rgba(141,198,63,0.25)',
              textAlign: 'center', padding: '28px 24px',
            }}>
              <p style={{ margin: '0 0 4px', fontSize: 13, color: 'rgba(255,255,255,0.5)', textTransform: 'uppercase', letterSpacing: 0.8 }}>
                {t('Estimasi Premi Tahunan', 'Estimated Annual Premium')}
              </p>
              <p style={{ margin: '0 0 8px', fontSize: 13, color: 'rgba(255,255,255,0.7)' }}>
                {isEN ? PUBLIC_BASIS_LABEL.en : PUBLIC_BASIS_LABEL.id}
              </p>
              <p style={{ margin: '0 0 8px', fontSize: 36, fontWeight: 800, color: GREEN, lineHeight: 1.1 }}>
                {formatRupiah(annualPremium)}
              </p>
              <p style={{ margin: '0 0 20px', fontSize: 16, color: 'rgba(255,255,255,0.55)' }}>
                {formatRupiah(monthlyPremium)} <span style={{ fontSize: 13 }}>{t('/bulan', '/month')}</span>
              </p>

              {/* Summary grid */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, textAlign: 'left', marginTop: 8 }}>
                {[
                  { label: t('Tarif Digunakan', 'Rate Applied'), value: `${formatPublicRate(ratePct)} ${t('(nilai tengah)', '(midpoint)')}` },
                  { label: t('Harga Kendaraan', 'Vehicle Value'), value: `Rp ${hargaJuta} ${t('juta', 'million')}` },
                  { label: t('Perlindungan', 'Coverage'), value: coverage === 'COMPREHENSIVE' ? 'All Risk' : 'TLO' },
                  { label: t('Wilayah', 'Region'), value: isEN ? region.labelEn : region.label },
                ].map(item => (
                  <div key={item.label} style={{
                    background: 'rgba(255,255,255,0.05)', borderRadius: 8, padding: '10px 12px',
                  }}>
                    <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.4)', marginBottom: 3 }}>{item.label}</div>
                    <div style={{ fontSize: 13, fontWeight: 600 }}>{item.value}</div>
                  </div>
                ))}
              </div>

              <p style={{
                margin: '18px 0 0', fontSize: 11, color: 'rgba(255,255,255,0.35)',
                lineHeight: 1.6, borderTop: '1px solid rgba(255,255,255,0.08)', paddingTop: 14,
              }}>
                {isEN ? PUBLIC_BASIS_NOTE.en : PUBLIC_BASIS_NOTE.id}
              </p>
            </div>

            <button
              onClick={reset}
              style={{
                background: 'none', border: 'none', color: 'rgba(255,255,255,0.45)',
                cursor: 'pointer', fontSize: 13, textDecoration: 'underline', textAlign: 'left', padding: 0,
              }}
            >
              ← {t('Hitung Ulang', 'Recalculate')}
            </button>

            {/* Lead Capture */}
            <div style={cardStyle}>
              <h3 style={{ margin: '0 0 4px', fontSize: 16, fontWeight: 700 }}>
                {t('Dapatkan penawaran resmi dari agen SurePath', 'Get an official quote from a SurePath agent')}
              </h3>
              <p style={{ margin: '0 0 16px', fontSize: 13, color: 'rgba(255,255,255,0.5)' }}>
                {t('Isi data berikut dan kami akan menghubungi kamu via WhatsApp.', 'Fill in the details below and we will contact you via WhatsApp.')}
              </p>

              {step === 'success' ? (
                <div style={{
                  display: 'flex', flexDirection: 'column', alignItems: 'center',
                  gap: 10, padding: '20px 0', textAlign: 'center',
                }}>
                  <CheckCircle size={36} color={GREEN} />
                  <p style={{ margin: 0, fontWeight: 700, fontSize: 16 }}>{t('Terima kasih!', 'Thank you!')}</p>
                  <p style={{ margin: 0, fontSize: 14, color: 'rgba(255,255,255,0.6)' }}>
                    {t('Mitra kami akan segera menghubungi kamu.', 'Our partner will contact you shortly.')}
                  </p>
                </div>
              ) : (
                <form onSubmit={handleLeadSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <div>
                    <label style={{ display: 'block', fontSize: 13, fontWeight: 500, marginBottom: 6, color: 'rgba(255,255,255,0.7)' }}>
                      {t('Nama Lengkap', 'Full Name')}
                    </label>
                    <input
                      type="text"
                      required
                      placeholder={t('Nama kamu', 'Your name')}
                      value={leadName}
                      onChange={e => setLeadName(e.target.value)}
                      style={inputStyle}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: 13, fontWeight: 500, marginBottom: 6, color: 'rgba(255,255,255,0.7)' }}>
                      {t('No. WhatsApp', 'WhatsApp Number')}
                    </label>
                    <input
                      type="tel"
                      required
                      placeholder="08xxxxxxxxxx"
                      value={leadWa}
                      onChange={e => setLeadWa(e.target.value)}
                      style={inputStyle}
                    />
                  </div>
                  <button
                    type="submit"
                    style={{
                      padding: '13px 20px', borderRadius: 9, border: 'none',
                      background: GREEN, color: '#000', fontWeight: 700, fontSize: 15,
                      cursor: 'pointer', marginTop: 4,
                    }}
                  >
                    {t('Kirim & Dapatkan Penawaran', 'Send & Get Quote')}
                  </button>
                </form>
              )}
            </div>

            {/* Secondary CTAs */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12, paddingBottom: 8 }}>
              <button
                onClick={onSignIn}
                style={{
                  width: '100%', padding: '13px 20px', borderRadius: 9,
                  border: `1px solid ${CARD_BORDER}`, background: CARD_BG,
                  color: '#fff', fontWeight: 600, fontSize: 15, cursor: 'pointer',
                }}
              >
                {t('Beli Langsung di App', 'Buy Directly in App')}
              </button>
              <p style={{ textAlign: 'center', margin: 0, fontSize: 13, color: 'rgba(255,255,255,0.4)' }}>
                {t('Sudah punya akun?', 'Already have an account?')}{' '}
                <button
                  onClick={onSignIn}
                  style={{
                    background: 'none', border: 'none', color: 'rgba(255,255,255,0.6)',
                    cursor: 'pointer', fontSize: 13, textDecoration: 'underline', padding: 0,
                  }}
                >
                  {t('Masuk dulu', 'Sign in first')}
                </button>
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
