import React from 'react';
import { ArrowRight, Check, Info, Mail, MessageCircle } from 'lucide-react';
import { Language } from '../../types';
import { SUREPATH_EMAIL, surepathWhatsAppUrl } from '../../constants';
import { isCustomerPortalOpen } from '../../services/customerPortal';
import { PRODUCT_CONTENT, Loc } from './productInfoContent';
import { Mascot } from '../../components/ui/Mascot';
import SiteLayout from './site/SiteLayout';
import { SitePageProps } from './site/siteKit';
import { PageHero, PaperIkon, SkReveal, PRODUCT_IKON } from './site/kertas';

interface Props extends SitePageProps {
  productId: string;
}

/* Halaman detail produk (v2.75): kini memakai kerangka website yang sama
 * (header, footer, kertas berlapis), tidak lagi halaman gelap tersendiri. */
const ProductInfoPage: React.FC<Props> = (props) => {
  const { productId, lang, navigate, onSignIn } = props;
  const product = PRODUCT_CONTENT[productId];
  const isEN = lang === Language.EN;
  const L = (loc: Loc) => (isEN ? loc[1] : loc[0]);

  if (!product) {
    return (
      <SiteLayout {...props} active="products">
        <div className="min-h-[60vh] flex items-center justify-center pt-24">
          <div className="text-center flex flex-col items-center">
            <Mascot pose="search" size={120} className="mb-3" />
            <p className="mb-4 font-semibold">{isEN ? 'Product not found.' : 'Produk tidak ditemukan.'}</p>
            <button onClick={() => navigate('/products')} className="sk-link">← {isEN ? 'All products' : 'Semua produk'}</button>
          </div>
        </div>
      </SiteLayout>
    );
  }

  const { name, tagline, description, features, coverageItems, startingPrice, highlights, comingSoon, segments, disclaimer } = product;
  const ctaLabel = comingSoon ? (isEN ? 'Join the waitlist' : 'Daftar minat') : (isEN ? 'Buy now' : 'Beli sekarang');
  const ikon = PRODUCT_IKON[productId] || 'mobil';
  // Selama portal nasabah ditutup sementara, tidak ada akun untuk membeli atau
  // mendaftar minat sendiri, jadi tombolnya langsung ke tim: lewat WhatsApp bila
  // WhatsApp website menyala, kalau tidak lewat email.
  const selfServe = isCustomerPortalOpen();
  const waText = comingSoon
    ? (isEN ? `Hi SurePath, please let me know when ${L(name)} is available.` : `Halo SurePath, tolong kabari saya saat ${L(name)} sudah tersedia.`)
    : (isEN ? `Hi SurePath, I would like to buy ${L(name)}.` : `Halo SurePath, saya ingin membeli ${L(name)}.`);
  const waHref = surepathWhatsAppUrl(waText);
  const cta = (openLabel: string, className = '') => (selfServe
    ? <button onClick={onSignIn} className={`sk-btn sk-btn--primary ${className}`}>{openLabel} <ArrowRight size={18} /></button>
    : (
      waHref
        ? <a href={waHref} target="_blank" rel="noopener noreferrer" className={`sk-btn sk-btn--primary ${className}`}>
            <MessageCircle size={18} aria-hidden /> {comingSoon ? (isEN ? 'Join the waitlist on WhatsApp' : 'Daftar minat lewat WhatsApp') : (isEN ? 'Buy with our team' : 'Beli lewat WhatsApp')}
          </a>
        : <a href={`mailto:${SUREPATH_EMAIL}?subject=${encodeURIComponent(L(name))}&body=${encodeURIComponent(waText)}`} className={`sk-btn sk-btn--primary ${className}`}>
            <Mail size={18} aria-hidden /> {comingSoon ? (isEN ? 'Join the waitlist by email' : 'Daftar minat lewat email') : (isEN ? 'Email our team' : 'Hubungi tim lewat email')}
          </a>
    ));

  return (
    <SiteLayout {...props} active="products">
      <PageHero
        eyebrow={comingSoon ? (isEN ? 'Coming soon · not yet for sale' : 'Segera hadir · belum dapat dibeli') : L(tagline)}
        title={L(name)}
        lead={L(description)}
        actions={
          <>
            {cta(ctaLabel)}
            {!comingSoon && <a href="/kalkulator" onClick={e => { e.preventDefault(); navigate('/kalkulator'); }} className="sk-btn sk-btn--ghost">{isEN ? 'Check the premium' : 'Cek premi dulu'}</a>}
          </>
        }
        note={
          <div className="flex flex-col gap-3">
            <p className="sk-small" style={{ margin: 0 }}>
              {comingSoon ? (isEN ? 'Premium to be announced' : 'Premi diumumkan menyusul') : `${isEN ? 'Starting from' : 'Mulai dari'} ${L(startingPrice)}`}
            </p>
            <ul className="flex flex-wrap gap-2" style={{ listStyle: 'none', padding: 0, margin: 0 }}>
              {highlights.map((h, i) => (
                <li key={i} className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] font-medium" style={{ background: '#EEF6E2', color: '#0F4724' }}>
                  <Check size={13} strokeWidth={3} /> {L(h)}
                </li>
              ))}
            </ul>
          </div>
        }
        video={productId === 'car' ? 'bg1' : undefined}
        videoLabel={productId === 'car' ? (isEN ? 'A toll road seen from inside a car' : 'Pemandangan jalan tol dari dalam mobil') : undefined}
        art={
          <div className="sk-stage grid place-items-center max-w-[300px] sm:max-w-[420px] lg:max-w-[520px] w-full mx-auto lg:ml-auto" style={{ aspectRatio: '1 / 1', borderRadius: 32 }}>
            <PaperIkon name={ikon} className="!w-[62%] !h-[62%]" alt="" />
          </div>
        }
      />

      <section className="sk-section" style={{ paddingTop: 40 }}>
        <div className="sk-wrap max-w-5xl">
          <SkReveal className="sk-head"><h2 className="sk-h2">{isEN ? 'Key features' : 'Fitur utama'}</h2></SkReveal>
          <div className="grid gap-3 sm:grid-cols-2">
            {features.map((f, i) => (
              <SkReveal key={i} delay={i * 40}>
                <div className="sk-card flex items-start gap-3 h-full" style={{ padding: 20 }}>
                  <span className="mt-0.5 grid place-items-center w-6 h-6 rounded-full flex-shrink-0" style={{ background: '#EEF6E2' }}><Check size={14} color="#187038" strokeWidth={3} /></span>
                  <span className="sk-body">{L(f)}</span>
                </div>
              </SkReveal>
            ))}
          </div>
        </div>
      </section>

      {segments && segments.length > 0 && (
        <section className="sk-section sk-section--alt">
          <div className="sk-wrap max-w-5xl">
            <SkReveal className="sk-head">
              <h2 className="sk-h2">{isEN ? 'Who it is for' : 'Untuk siapa'}</h2>
              <p className="sk-body mt-2">{isEN ? 'Segments we are designing this protection for' : 'Segmen yang sedang kami rancang untuk perlindungan ini'}</p>
            </SkReveal>
            <div className="grid gap-3 sm:grid-cols-2">
              {segments.map((sg, i) => (
                <SkReveal key={i} delay={i * 40}>
                  <div className="sk-card sk-card__pad h-full">
                    <h3 className="sk-h3">{L(sg.title)}</h3>
                    <p className="sk-body" style={{ margin: '8px 0 0' }}>{L(sg.desc)}</p>
                  </div>
                </SkReveal>
              ))}
            </div>
          </div>
        </section>
      )}

      <section className={`sk-section ${segments && segments.length > 0 ? '' : 'sk-section--alt'}`}>
        <div className="sk-wrap max-w-5xl">
          <SkReveal className="sk-head">
            <h2 className="sk-h2">{isEN ? 'Coverage' : 'Jaminan perlindungan'}</h2>
            {comingSoon && <p className="sk-body mt-2">{isEN ? 'Planned coverage. Final terms follow the issued policy.' : 'Rencana cakupan. Ketentuan final mengikuti polis yang diterbitkan.'}</p>}
          </SkReveal>
          <div className="grid gap-3 sm:grid-cols-2">
            {coverageItems.map((c, i) => (
              <SkReveal key={i} delay={i * 40}>
                <div className="sk-card sk-card__pad h-full">
                  <h3 className="sk-h3">{L(c.title)}</h3>
                  <p className="sk-body" style={{ margin: '8px 0 0' }}>{L(c.desc)}</p>
                </div>
              </SkReveal>
            ))}
          </div>

          <SkReveal>
            <div className="sk-card sk-card__pad lg:p-10 mt-12 flex flex-col sm:flex-row sm:items-center gap-6">
              <PaperIkon name={ikon} size="lg" />
              <div className="flex-1">
                <h2 className="sk-h2" style={{ fontSize: 'clamp(1.4rem,3vw,2rem)' }}>
                  {comingSoon ? (isEN ? 'Want to know when it launches?' : 'Ingin tahu saat produk ini rilis?') : (isEN ? 'Ready to get protected?' : 'Siap terlindungi?')}
                </h2>
                <p className="sk-body mt-2">
                  {comingSoon
                    ? (isEN ? 'Leave your details and our team will reach out once the product is available. Free, with no obligation to buy.' : 'Tinggalkan data Anda dan tim kami akan menghubungi begitu produk tersedia. Gratis, tanpa kewajiban membeli.')
                    : !selfServe
                      ? (isEN ? 'Our team helps you compare premiums from partner insurers. The insurer issues your policy once it is approved.' : 'Tim kami membantu membandingkan premi dari asuransi mitra. Polis diterbitkan perusahaan asuransi setelah disetujui.')
                    : (isEN ? 'Sign up, compare premiums from partner insurers, and pay online. The insurer issues your policy once it is approved.' : 'Daftar, bandingkan premi dari asuransi mitra, lalu bayar online. Polis diterbitkan perusahaan asuransi setelah disetujui.')}
                </p>
              </div>
              {cta(comingSoon ? ctaLabel : (isEN ? 'Get started' : 'Mulai sekarang'), 'self-start sm:self-center')}
            </div>
          </SkReveal>

          {disclaimer && (
            <div className="mt-6 flex items-start gap-3 rounded-2xl p-5" style={{ background: '#F6F7F6' }}>
              <Info size={16} className="flex-shrink-0 mt-0.5" color="#6B716D" />
              <p className="sk-small" style={{ margin: 0 }}>{L(disclaimer)}</p>
            </div>
          )}
        </div>
      </section>
    </SiteLayout>
  );
};

export default ProductInfoPage;
