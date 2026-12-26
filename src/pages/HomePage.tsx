import React from 'react';
import { ArrowRight, Check } from 'lucide-react';
import SiteLayout from './site/SiteLayout';
import { trackEvent } from '../analytics';
import PremiumCalcWidget from './site/PremiumCalcWidget';
import { SitePageProps, useT, PRODUCTS, useWebsiteConfig } from './site/siteKit';
import { PaperVideo, PaperIkon, PaperStage, SkReveal, JalurLine, AppPhone, PRODUCT_IKON, PaperHills, PaperLeaves, PaperSun } from './site/kertas';

/* Beranda website marketing (v2.75, "kertas berlapis"). Urutan: hero dengan video
 * di bingkai kertas, untuk siapa, cara beli, kalkulator, produk, Pathy, aplikasi,
 * ajakan terakhir. Tidak ada angka, ulasan, atau logo yang tidak bisa dibuktikan. */

const HomePage: React.FC<SitePageProps> = (props) => {
  const { onSignIn, navigate, lang } = props;
  const t = useT(lang);
  const heroConfig = useWebsiteConfig('hero');

  const go = (path: string) => (e: React.MouseEvent) => { e.preventDefault(); navigate(path); };
  const toCalc = (e: React.MouseEvent) => {
    e.preventDefault();
    trackEvent('hero_cta_click', { label: 'primary' });
    document.getElementById('hitung')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const live = PRODUCTS.filter(p => !p.comingSoon);
  const soon = PRODUCTS.filter(p => p.comingSoon);

  const audiences = [
    { href: '/app', ikon: 'diri' as const, tint: 'linear-gradient(135deg,#E4F4D0,#F3FAEA)', title: t('Untuk nasabah', 'For customers'), desc: t('Cek premi, beli polis, dan ajukan klaim dari HP.', 'Check prices, buy a policy, and claim from your phone.') },
    { href: '/agents', ikon: 'gadget' as const, tint: 'linear-gradient(135deg,#FFF0C2,#FFF8E2)', title: t('Untuk mitra agen', 'For agents'), desc: t('Jual asuransi dari HP. Komisi tercatat di setiap polis.', 'Sell insurance from your phone. Commission recorded on every policy.') },
    { href: '/b2bapps', ikon: 'toko' as const, tint: 'linear-gradient(135deg,#D8EEC0,#EEF8E2)', title: t('Untuk perusahaan', 'For companies'), desc: t('Kelola asuransi armada kendaraan di satu portal.', 'Manage fleet insurance in one portal.') },
  ];

  const steps = [
    { scene: 'stnk' as const, title: t('Foto STNK', 'Snap your STNK'), desc: t('Merek, tahun, dan wilayah terisi sendiri. Kamu tinggal cek.', 'Make, year, and region fill themselves in. You just check them.') },
    { scene: 'penawaran' as const, title: t('Pilih penawaran', 'Pick an offer'), desc: t('Bandingkan premi dari asuransi mitra. Semua biaya tampil di depan.', 'Compare premiums from partner insurers. Every cost is shown upfront.') },
    { scene: 'pasang' as const, title: t('Bayar, polis terbit', 'Pay, get your policy'), desc: t('Polis terbit dari asuransi mitra dan tersimpan di aplikasi.', 'The partner insurer issues your policy and it lives in the app.') },
  ];

  const pathy = [
    t('Membaca foto STNK jadi data kendaraan', 'Reads your STNK photo into vehicle data'),
    t('Menjelaskan beda komprehensif dan TLO dengan bahasa sehari-hari', 'Explains comprehensive vs TLO in plain words'),
    t('Memeriksa foto survei dan klaim dari tanda edit', 'Checks survey and claim photos for edits'),
    t('Keputusan polis dan klaim tetap di tangan manusia', 'Policy and claim decisions stay with people'),
  ];

  return (
    <SiteLayout {...props} active="home">

      {/* ═══ Hero ═══ */}
      <section className="sk-sky" style={{ paddingTop: 92, paddingBottom: 'clamp(110px, 13vw, 170px)' }}>
        <PaperLeaves set="hero" />
        <PaperSun className="hidden lg:block" style={{ width: 230, right: '3%', top: 64 }} />
        <div className="sk-wrap grid items-center gap-6 lg:gap-14 lg:grid-cols-[1.05fr_1fr]">
          <div className="lg:pb-10">
            <span className="sk-eyebrow">{t('Beli asuransi dengan bantuan AI', 'Insurance, with an AI helper')}</span>
            <h1 className="sk-h1">
              {heroConfig?.headline?.replace(/\n/g, ' ') || t('Beli asuransi nggak ribet.', 'Buying insurance, minus the hassle.')}
            </h1>
            <p className="sk-lead mt-5 max-w-xl">
              {heroConfig?.subtitle || t(
                'Foto STNK, premi langsung terhitung. Pathy, asisten AI SurePath, bantu kamu memilih perlindungan dari asuransi mitra berizin OJK.',
                'Snap your STNK and see the premium. Pathy, the SurePath AI helper, compares offers from OJK-licensed partner insurers with you.',
              )}
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <a href="#hitung" onClick={toCalc} className="sk-btn sk-btn--primary">
                {heroConfig?.cta_text || t('Cek premi mobil', 'Check a car premium')} <ArrowRight size={18} />
              </a>
              <a href="/agents" onClick={e => { trackEvent('hero_cta_click', { label: 'secondary' }); go('/agents')(e); }} className="sk-btn sk-btn--ghost">
                {heroConfig?.cta_secondary_text || t('Jadi mitra agen', 'Become an agent')}
              </a>
            </div>
            <ul className="mt-7 flex flex-col sm:flex-row sm:flex-wrap gap-x-6 gap-y-2" style={{ listStyle: 'none', padding: 0 }}>
              {[t('Tarif resmi OJK', 'Official OJK rates'), t('Cek premi tanpa daftar', 'No sign-up to check'), t('Rincian biaya sebelum bayar', 'Costs shown before you pay')].map(x => (
                <li key={x} className="inline-flex items-center gap-2 text-[15px]" style={{ color: '#4A504C' }}>
                  <span className="grid place-items-center w-5 h-5 rounded-full" style={{ background: '#fff', boxShadow: '0 1px 3px rgba(15,71,36,.15)' }}><Check size={13} color="#187038" strokeWidth={3} /></span>{x}
                </li>
              ))}
            </ul>
          </div>
          <PaperVideo name="bg2" priority label={t('Jalan berliku di perbukitan hijau', 'A winding road through green hills')} className="max-w-[560px] w-full mx-auto lg:mx-0 lg:ml-auto">
            <div className="sk-frame__chip hidden sm:flex" style={{ left: '2%', top: '62%' }}>
              <PaperIkon name="ai" size="sm" />
              <span><b>Pathy</b>{t('Asisten AI siap bantu', 'Your AI helper')}</span>
            </div>
          </PaperVideo>
        </div>
        <PaperHills tone="sky" />
      </section>

      {/* ═══ Untuk siapa ═══ */}
      <section style={{ paddingBottom: 72, marginTop: -40, position: 'relative', zIndex: 3 }}>
        <div className="sk-wrap grid gap-3 sm:grid-cols-3">
          {audiences.map((a, i) => (
            <SkReveal key={a.href} delay={i * 70}>
              <a href={a.href} onClick={go(a.href)} className="sk-card sk-card--tint sk-card__pad h-full flex sm:flex-col gap-4 items-start" style={{ ['--tint' as string]: a.tint } as React.CSSProperties}>
                <PaperIkon name={a.ikon} size="sm" />
                <span>
                  <span className="sk-h3 flex items-center gap-1.5">{a.title} <ArrowRight size={16} color="#187038" /></span>
                  <span className="sk-small block mt-1">{a.desc}</span>
                </span>
              </a>
            </SkReveal>
          ))}
        </div>
      </section>

      {/* ═══ Cara beli ═══ */}
      <section className="sk-section sk-forest" style={{ paddingTop: 'clamp(110px, 12vw, 170px)', paddingBottom: 'clamp(110px, 12vw, 170px)' }}>
        <PaperHills tone="forest" top />
        <PaperLeaves set="dark" />
        <div className="sk-wrap">
          <SkReveal className="sk-head sk-on-dark">
            <span className="sk-eyebrow">{t('Cara beli', 'How buying works')}</span>
            <h2 className="sk-h2">{t('Tiga langkah, dari foto sampai polis.', 'Three steps, from photo to policy.')}</h2>
          </SkReveal>
          <div className="relative grid gap-5 md:grid-cols-3">
            {steps.map((s, i) => (
              <SkReveal key={s.scene} delay={i * 90}>
                <div className="sk-card p-3 h-full">
                  <PaperStage name={s.scene} />
                  <div className="px-3 pt-5 pb-3">
                    <span className="text-sm font-semibold" style={{ color: '#187038' }}>{t('Langkah', 'Step')} {i + 1}</span>
                    <h3 className="sk-h3 mt-1">{s.title}</h3>
                    <p className="sk-body" style={{ margin: '8px 0 0' }}>{s.desc}</p>
                  </div>
                </div>
              </SkReveal>
            ))}
          </div>
          <JalurLine className="block w-full h-10 mt-8" />
        </div>
        <PaperHills tone="sun" />
      </section>

      {/* ═══ Kalkulator: kini punya bagian sendiri ═══ */}
      <section id="hitung" className="sk-section sk-sun" style={{ scrollMarginTop: 72 }}>
        <PaperLeaves set="band" />
        <div className="sk-wrap grid gap-10 lg:grid-cols-[0.8fr_1.2fr] items-center">
          <SkReveal>
            <span className="sk-eyebrow">{t('Hitung premi', 'Premium calculator')}</span>
            <h2 className="sk-h2">{t('Berapa premi mobilmu? Cek dulu, gratis.', 'What does your car cost to cover? Check, free.')}</h2>
            <p className="sk-body mt-4">{t('Geser harga mobil, pilih wilayah dan perlindungan. Hasilnya estimasi dari tarif OJK; premi akhir dari perusahaan asuransi.', 'Slide the car price, pick a region and cover type. The result estimates from official OJK rates; the insurer sets the final premium.')}</p>
            <a href="/kalkulator" onClick={go('/kalkulator')} className="sk-link mt-6">
              {t('Buka kalkulator lengkap', 'Open the full calculator')} <ArrowRight size={16} />
            </a>
          </SkReveal>
          <SkReveal delay={80}>
            <PremiumCalcWidget lang={lang} darkMode={false} onSignIn={onSignIn} onDetail={() => navigate('/kalkulator')} />
          </SkReveal>
        </div>
      </section>

      {/* ═══ Produk ═══ */}
      <section className="sk-section" style={{ position: 'relative', overflow: 'hidden' }}>
        <div className="sk-wrap" style={{ position: 'relative', zIndex: 2 }}>
          <SkReveal className="sk-head">
            <span className="sk-eyebrow">{t('Produk', 'Products')}</span>
            <h2 className="sk-h2">{t('Mulai dari mobil. Yang lain menyusul.', 'Starting with cars. More on the way.')}</h2>
          </SkReveal>
          <div className="grid gap-4 lg:grid-cols-[1.1fr_1fr]">
            {live.map(p => (
              <SkReveal key={p.slug}>
                <a href={`/product/${p.slug}`} onClick={e => { trackEvent('product_card_click', { slug: p.slug }); go(`/product/${p.slug}`)(e); }}
                  className="sk-card sk-card__pad h-full flex flex-col sm:flex-row lg:flex-col gap-5">
                  <PaperIkon name={PRODUCT_IKON[p.slug] || 'mobil'} size="lg" />
                  <span className="flex-1">
                    <span className="text-sm font-semibold" style={{ color: '#187038' }}>{t('Bisa dibeli sekarang', 'Available now')}</span>
                    <span className="sk-h2 block mt-1" style={{ fontSize: 'clamp(1.5rem,3vw,2rem)' }}>{p.name}</span>
                    <span className="sk-body block mt-2">{p.sub}. {p.desc}.</span>
                    <span className="sk-link mt-5">{t('Lihat detail dan beli', 'See details and buy')} <ArrowRight size={16} /></span>
                  </span>
                </a>
              </SkReveal>
            ))}
            <SkReveal delay={80}>
              <div className="sk-card sk-card--tint sk-card__pad h-full" style={{ ['--tint' as string]: 'linear-gradient(135deg,#FFF0C2,#FFF9E8)' } as React.CSSProperties}>
                <p className="sk-h3" style={{ margin: 0 }}>{t('Segera hadir', 'Coming soon')}</p>
                <p className="sk-small" style={{ margin: '4px 0 0' }}>{t('Daftar minat untuk dikabari saat tersedia.', 'Join the waitlist to hear when it opens.')}</p>
                <ul className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-1" style={{ listStyle: 'none', padding: 0 }}>
                  {soon.map(p => (
                    <li key={p.slug}>
                      <a href={`/product/${p.slug}`} onClick={go(`/product/${p.slug}`)}
                        className="flex items-center gap-3 rounded-2xl p-2 -mx-1 transition-colors hover:bg-[#F6F7F6]" style={{ textDecoration: 'none' }}>
                        <PaperIkon name={PRODUCT_IKON[p.slug] || 'mobil'} size="sm" />
                        <span>
                          <span className="block text-[15px] font-semibold" style={{ color: '#141816' }}>{p.name}</span>
                          <span className="block text-[13px]" style={{ color: '#6B716D' }}>{p.sub}</span>
                        </span>
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            </SkReveal>
          </div>
        </div>
      </section>

      {/* ═══ Pathy ═══ */}
      <section className="sk-section sk-leafband">
        <PaperLeaves set="band" />
        <div className="sk-wrap grid gap-10 lg:grid-cols-2 items-center">
          <SkReveal className="order-2 lg:order-1">
            <PaperVideo name="hero" label={t('Perisai SurePath dari garis cahaya', 'The SurePath shield drawn in light')} className="max-w-[480px] w-full mx-auto" />
          </SkReveal>
          <SkReveal className="order-1 lg:order-2">
            <span className="sk-eyebrow">{t('Pathy, asisten AI', 'Pathy, the AI helper')}</span>
            <h2 className="sk-h2">{t('AI yang mengerjakan bagian membosankan.', 'AI that does the boring part.')}</h2>
            <ul className="mt-6 space-y-3" style={{ listStyle: 'none', padding: 0 }}>
              {pathy.map(x => (
                <li key={x} className="flex items-start gap-3 sk-body">
                  <span className="mt-1 grid place-items-center w-6 h-6 rounded-full flex-shrink-0" style={{ background: '#EEF6E2' }}><Check size={14} color="#187038" strokeWidth={3} /></span>{x}
                </li>
              ))}
            </ul>
            <a href="/ai" onClick={go('/ai')} className="sk-link mt-6">{t('Cara kerja AI kami', 'How our AI works')} <ArrowRight size={16} /></a>
          </SkReveal>
        </div>
      </section>

      {/* ═══ Aplikasi ═══ */}
      <section className="sk-section overflow-hidden">
        <div className="sk-wrap grid gap-10 lg:grid-cols-[1fr_auto] items-center">
          <SkReveal>
            <span className="sk-eyebrow">{t('Aplikasi', 'Apps')}</span>
            <h2 className="sk-h2">{t('Pasang di HP, tanpa toko aplikasi.', 'Install on your phone, no app store needed.')}</h2>
            <p className="sk-body mt-4 max-w-lg">{t('SurePath Nasabah dan SurePath Mitra dipasang langsung dari browser. Ringan dan selalu versi terbaru.', 'SurePath Nasabah and SurePath Mitra install straight from your browser. Light, opens like any app, always up to date.')}</p>
            <div className="mt-7 grid gap-3 sm:grid-cols-2 max-w-xl">
              <a href="/custapp" onClick={go('/custapp')} className="sk-card flex items-center gap-4" style={{ padding: 18 }}>
                <PaperIkon name="diri" size="sm" />
                <span><span className="sk-h3 block" style={{ fontSize: 16 }}>SurePath Nasabah</span><span className="sk-small">{t('Buka dan pasang', 'Open and install')}</span></span>
              </a>
              <a href="/agapps" onClick={go('/agapps')} className="sk-card flex items-center gap-4" style={{ padding: 18 }}>
                <PaperIkon name="gadget" size="sm" />
                <span><span className="sk-h3 block" style={{ fontSize: 16 }}>SurePath Mitra</span><span className="sk-small">{t('Buka dan pasang', 'Open and install')}</span></span>
              </a>
            </div>
          </SkReveal>
          <SkReveal delay={100} className="flex justify-center">
            <AppPhone src="/art/situs/app-mitra-pengenalan.webp" alt={t('Layar pengenalan aplikasi SurePath Mitra', 'SurePath Mitra app welcome screen')} className="w-[240px] lg:w-[280px]" />
          </SkReveal>
        </div>
      </section>

      {/* ═══ Ajakan terakhir ═══ */}
      <section className="sk-section">
        <div className="sk-wrap">
          <SkReveal>
            <div className="sk-card sk-forest overflow-hidden grid lg:grid-cols-2 items-center" style={{ boxShadow: 'var(--sk-shadow-3)' }}>
              <div className="sk-card__pad lg:p-12 sk-on-dark" style={{ position: 'relative', zIndex: 2 }}>
                <h2 className="sk-h2">{t('Mulai dari cek premi. Sisanya kami bantu.', 'Start with a quote. We help with the rest.')}</h2>
                <p className="sk-body mt-4">{t('Lanjutkan sendiri di aplikasi, atau bersama mitra agen. Kamu yang memutuskan.', 'Carry on in the app, or with a partner agent. You decide.')}</p>
                <div className="mt-7 flex flex-wrap gap-3">
                  <a href="#hitung" onClick={toCalc} className="sk-btn sk-btn--primary">{t('Cek premi mobil', 'Check a car premium')} <ArrowRight size={18} /></a>
                  <button onClick={() => { trackEvent('final_cta_click'); onSignIn(); }} className="sk-btn sk-btn--ghost">{t('Masuk atau daftar', 'Sign in or sign up')}</button>
                </div>
              </div>
              <div className="p-3 lg:p-5" style={{ position: 'relative', zIndex: 2 }}><PaperStage name="jual" /></div>
            </div>
          </SkReveal>
        </div>
      </section>

    </SiteLayout>
  );
};

export default HomePage;
