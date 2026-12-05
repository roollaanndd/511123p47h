import React from 'react';
import {
  ArrowLeft, Car, Plane, Shield, Smartphone, Heart, CloudRain,
  CheckCircle, ArrowRight, ShieldCheck, Star, Info, Calculator,
} from 'lucide-react';
import { Language } from '../../types';
import { PRODUCT_CONTENT, Loc } from './productInfoContent';
import SiteLayout from './site/SiteLayout';
import {
  Reveal, SectionLabel, SITE_ICON_STROKE, useSiteTheme,
} from './site/siteKit';

interface Props {
  productId: string;
  lang: Language;
  setLang?: (lang: Language) => void;
  darkMode?: boolean;
  setDarkMode?: (dark: boolean) => void;
  navigate?: (path: string) => void;
  onBack: () => void;
  onSignIn: () => void;
}

const ICONS: Record<string, React.FC<{ size?: number; strokeWidth?: number; style?: React.CSSProperties }>> = {
  car: Car, travel: Plane, pa: Shield, property: Smartphone, health: Heart, climate: CloudRain,
};

const ProductInfoPage: React.FC<Props> = ({
  productId,
  lang,
  setLang = () => {},
  darkMode = false,
  setDarkMode = () => {},
  navigate,
  onBack,
  onSignIn,
}) => {
  const go = navigate ?? (() => onBack());
  const product = PRODUCT_CONTENT[productId];
  const Icon = ICONS[productId];
  const isEN = lang === Language.EN;
  const L = (loc: Loc) => (isEN ? loc[1] : loc[0]);
  const th = useSiteTheme(darkMode);
  const { cardBorder, textMain, textMuted, textSubtle, videoBg2, videoBg3 } = th;

  const siteProps = {
    onSignIn,
    navigate: go,
    lang,
    setLang,
    darkMode,
    setDarkMode,
  };

  if (!product || !Icon) {
    return (
      <SiteLayout {...siteProps} active="products" bgVideo="/bg3.mp4">
        <section className="site-dvh-full flex items-center justify-center px-6 pt-28 pb-20" style={{ background: videoBg2 }}>
          <div className="site-shell p-10 text-center max-w-md w-full">
            <p className="font-bold text-lg mb-4" style={{ color: textMain }}>
              {isEN ? 'Product not found.' : 'Produk tidak ditemukan.'}
            </p>
            <button type="button" data-pressable onClick={onBack}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold text-white"
              style={{ background: th.accent }}>
              <ArrowLeft size={15} strokeWidth={SITE_ICON_STROKE} />
              {isEN ? 'Back to Products' : 'Kembali ke Produk'}
            </button>
          </div>
        </section>
      </SiteLayout>
    );
  }

  const { name, tagline, color, description, features, coverageItems, startingPrice, highlights, comingSoon, segments, disclaimer } = product;
  const ctaLabel = comingSoon
    ? (isEN ? 'Join the Waitlist' : 'Daftar Minat')
    : (isEN ? 'Buy Now' : 'Beli Sekarang');

  return (
    <SiteLayout {...siteProps} active="products" bgVideo="/bg3.mp4">
      {/* ─── Hero ─── */}
      <section className="pt-32 pb-16 px-5 relative overflow-hidden" style={{ background: videoBg2 }}>
        <div className="max-w-4xl mx-auto">
          <button
            type="button"
            data-pressable
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-xs font-bold mb-8 px-3 py-1.5 rounded-xl site-alpha-border transition-opacity hover:opacity-80"
            style={{ background: 'var(--site-surface)', color: textMuted }}
          >
            <ArrowLeft size={14} strokeWidth={SITE_ICON_STROKE} />
            {isEN ? 'All Products' : 'Semua Produk'}
          </button>

          <Reveal>
            <div className="relative text-center">
              <div className="inline-flex w-20 h-20 site-shell items-center justify-center mb-6"
                style={{ background: `${color}16`, borderColor: `${color}38`, boxShadow: `0 18px 40px -20px ${color}80` }}>
                <Icon size={36} strokeWidth={SITE_ICON_STROKE} style={{ color }} />
              </div>

              {comingSoon && (
                <div className="mb-4">
                  <span className="inline-block px-4 py-1.5 rounded-full text-2xs font-black uppercase tracking-[0.22em]"
                    style={{ background: `${color}18`, border: `1px solid ${color}45`, color }}>
                    {isEN ? 'In development — not yet available for purchase' : 'Dalam pengembangan — belum dapat dibeli'}
                  </span>
                </div>
              )}

              <div>
                <SectionLabel darkMode={darkMode}>{L(tagline)}</SectionLabel>
              </div>
              <h1 className="font-bold tracking-tight mb-5" style={{ fontSize: 'clamp(2rem,5vw,3.25rem)', color: textMain }}>
                {L(name)}
              </h1>
              <p className="text-base leading-relaxed max-w-2xl mx-auto" style={{ color: textMuted }}>
                {L(description)}
              </p>

              {/* Highlights */}
              <div className="flex flex-wrap items-center justify-center gap-2.5 mt-7 mb-8">
                {highlights.map((h, i) => (
                  <span key={i} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-2xs font-black uppercase tracking-wider"
                    style={{ background: `${color}14`, border: `1px solid ${color}32`, color }}>
                    <Star size={11} strokeWidth={SITE_ICON_STROKE} fill={color} /> {L(h)}
                  </span>
                ))}
              </div>

              <div className="flex flex-col sm:flex-row items-center justify-center gap-3.5">
                <button type="button" data-pressable onClick={onSignIn}
                  className="inline-flex items-center gap-2 px-8 py-4 rounded-xl text-sm font-bold text-white transition-all hover:brightness-110"
                  style={{ background: color, boxShadow: `0 12px 30px -12px ${color}` }}>
                  {ctaLabel} <ArrowRight size={16} strokeWidth={SITE_ICON_STROKE} />
                </button>
                {productId === 'car' && (
                  <button type="button" data-pressable onClick={() => go('/kalkulator')}
                    className="inline-flex items-center gap-2 px-6 py-4 rounded-xl text-sm font-bold site-alpha-border transition-all hover:opacity-90"
                    style={{ background: 'var(--site-surface)', color: textMain }}>
                    <Calculator size={15} strokeWidth={SITE_ICON_STROKE} style={{ color }} />
                    {isEN ? 'Estimate Car Premium' : 'Hitung Premi Mobil'}
                  </button>
                )}
              </div>
              <p className="mt-4 text-xs font-semibold" style={{ color: textSubtle }}>
                {comingSoon
                  ? (isEN ? 'Premium to be announced' : 'Premi diumumkan menyusul')
                  : `${isEN ? 'Starting from' : 'Mulai dari'} ${L(startingPrice)}`}
              </p>
            </div>
          </Reveal>
        </div>
      </section>

      {/* ─── Features ─── */}
      <section className="py-16 px-5" style={{ background: videoBg3, borderTop: `1px solid ${cardBorder}` }}>
        <div className="max-w-4xl mx-auto">
          <Reveal>
            <h2 className="text-xl sm:text-2xl font-bold mb-8 text-center tracking-tight" style={{ color: textMain }}>
              {isEN ? 'Key Features' : 'Fitur Unggulan'}
            </h2>
          </Reveal>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {features.map((f, i) => (
              <Reveal key={i} delay={i * 50}>
                <div className="site-card flex items-start gap-3 p-5 h-full" style={{ ['--spx-accent' as string]: color }}>
                  <CheckCircle size={18} strokeWidth={SITE_ICON_STROKE} className="flex-shrink-0 mt-0.5" style={{ color }} />
                  <span className="text-sm leading-relaxed" style={{ color: textMain }}>{L(f)}</span>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* ─── Segments (optional) ─── */}
      {segments && segments.length > 0 && (
        <section className="py-16 px-5" style={{ background: videoBg2, borderTop: `1px solid ${cardBorder}` }}>
          <div className="max-w-4xl mx-auto">
            <Reveal>
              <h2 className="text-xl sm:text-2xl font-bold mb-2 text-center tracking-tight" style={{ color: textMain }}>
                {isEN ? 'Who It Is For' : 'Untuk Siapa'}
              </h2>
              <p className="text-xs text-center mb-8" style={{ color: textMuted }}>
                {isEN ? 'Segments we are designing this protection for' : 'Segmen yang sedang kami rancang untuk perlindungan ini'}
              </p>
            </Reveal>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {segments.map((sg, i) => (
                <Reveal key={i} delay={i * 50}>
                  <div className="site-card p-5 h-full" style={{ ['--spx-accent' as string]: color }}>
                    <h3 className="text-sm font-bold mb-2" style={{ color }}>{L(sg.title)}</h3>
                    <p className="text-xs leading-relaxed" style={{ color: textMuted }}>{L(sg.desc)}</p>
                  </div>
                </Reveal>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* ─── Coverage & Final CTA ─── */}
      <section className="py-16 px-5" style={{ background: videoBg2, borderTop: `1px solid ${cardBorder}` }}>
        <div className="max-w-4xl mx-auto">
          <Reveal>
            <h2 className={`text-xl sm:text-2xl font-bold text-center tracking-tight ${comingSoon ? 'mb-2' : 'mb-8'}`} style={{ color: textMain }}>
              {isEN ? 'Coverage' : 'Jaminan Perlindungan'}
            </h2>
            {comingSoon && (
              <p className="text-xs text-center mb-8" style={{ color: textMuted }}>
                {isEN ? 'Planned coverage — final terms follow the issued policy' : 'Rencana cakupan — ketentuan final mengikuti polis yang diterbitkan'}
              </p>
            )}
          </Reveal>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-16">
            {coverageItems.map((c, i) => (
              <Reveal key={i} delay={i * 50}>
                <div className="site-card p-5 h-full" style={{ ['--spx-accent' as string]: color }}>
                  <h3 className="text-sm font-bold mb-2" style={{ color }}>{L(c.title)}</h3>
                  <p className="text-xs leading-relaxed" style={{ color: textMuted }}>{L(c.desc)}</p>
                </div>
              </Reveal>
            ))}
          </div>

          {/* Bottom CTA */}
          <Reveal>
            <div className="site-shell text-center py-12 px-6 sm:px-10"
              style={{ background: `linear-gradient(135deg, ${color}14, ${color}05)`, borderColor: `${color}30` }}>
              <ShieldCheck size={38} strokeWidth={SITE_ICON_STROKE} className="mx-auto mb-4" style={{ color }} />
              <h2 className="text-2xl font-bold mb-3 tracking-tight" style={{ color: textMain }}>
                {comingSoon
                  ? (isEN ? 'Want to Know When It Launches?' : 'Ingin Tahu Saat Produk Ini Rilis?')
                  : (isEN ? 'Ready to Get Protected?' : 'Siap Terlindungi?')}
              </h2>
              <p className="text-sm mb-8 max-w-md mx-auto leading-relaxed" style={{ color: textMuted }}>
                {comingSoon
                  ? (isEN
                      ? 'Leave your details and our team will reach out once the product is available. Free, and with no obligation to buy.'
                      : 'Tinggalkan data Anda dan tim kami akan menghubungi begitu produk tersedia. Gratis, tanpa kewajiban membeli.')
                  : (isEN
                      ? 'Register now and compare verified OJK-licensed insurer offers online.'
                      : 'Daftar sekarang dan bandingkan penawaran mitra asuransi berizin OJK secara online.')}
              </p>
              <button type="button" data-pressable onClick={onSignIn}
                className="inline-flex items-center gap-2 px-9 py-4 rounded-xl text-sm font-bold text-white transition-all hover:brightness-110"
                style={{ background: color, boxShadow: `0 12px 30px -12px ${color}` }}>
                {comingSoon ? ctaLabel : (isEN ? 'Get Started' : 'Mulai Sekarang')} <ArrowRight size={16} strokeWidth={SITE_ICON_STROKE} />
              </button>
            </div>
          </Reveal>

          {disclaimer && (
            <div className="mt-8 flex items-start gap-3 p-5 site-card">
              <Info size={16} strokeWidth={SITE_ICON_STROKE} className="flex-shrink-0 mt-0.5" style={{ color: textSubtle }} />
              <p className="text-xs leading-relaxed" style={{ color: textMuted }}>
                {L(disclaimer)}
              </p>
            </div>
          )}
        </div>
      </section>
    </SiteLayout>
  );
};

export default ProductInfoPage;
