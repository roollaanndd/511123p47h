import React from 'react';
import { ArrowRight, MessageSquare, Search, Shield, HeartHandshake, BarChart2, Leaf } from 'lucide-react';
import SiteLayout from './site/SiteLayout';
import { PageHero, PaperStage, SkReveal } from './site/kertas';
import { SitePageProps, useT, useSiteTheme, Reveal, PromoBanners, SectionLabel, useWebsiteConfig } from './site/siteKit';

const HowItWorksPage: React.FC<SitePageProps> = (props) => {
  const { onSignIn, lang } = props;
  const t = useT(lang);
  const th = useSiteTheme(props.darkMode);
  const { cardBg, cardBorder, cardShadow, textMuted, textMain, videoBg2, videoBg3, accent } = th;

  const config = useWebsiteConfig('how_it_works');

  const STEPS = [
    { n: '01', icon: MessageSquare, color: accent,    title: config?.headline || t('Ceritakan Kebutuhanmu', 'Share Your Needs'), desc: t('Ceritain kebutuhan perlindunganmu ke agen kami yang berpengalaman, atau langsung lewat platform digital kami yang simpel.', 'Consult your protection needs with our experienced agents or through our easy-to-use digital platform.') },
    { n: '02', icon: Search,        color: accent, title: t('Temukan yang Tepat', 'Find the Right Fit'),        desc: t('Kami menampilkan penawaran dari beberapa perusahaan asuransi mitra berizin OJK, lengkap dengan rincian biayanya, supaya kamu bisa memilih yang paling pas.', 'We show offers from several OJK-licensed partner insurers, with every cost itemized, so you can pick the one that fits.') },
    { n: '03', icon: Shield,        color: accent, title: t('Terlindungi dengan Tenang', 'Protected with Ease'), desc: t('Setelah polis diterbitkan perusahaan asuransi, kamu bisa mengelolanya secara digital. Kami tetap hadir mendampingi sepanjang perjalanan perlindunganmu.', 'Once the insurer issues your policy, you can manage it digitally. We remain with you throughout your protection journey.') },
  ];

  const PILLARS = [
    { n: '01', Icon: HeartHandshake, accent: accent,    title: t('Berpusat pada Manusia', 'Human-Centered'),   desc: t('Keputusan penting butuh pendampingan manusia. Agen kami mendengarkan kebutuhan Anda sebelum menyarankan produk.', 'Important decisions need real human accompaniment. Not robots — partners who genuinely listen and care.'),    items: [t('Mitra agen yang mendampingi', 'Partner agents beside you'), t('Konsultasi tanpa target penjualan', 'Consultation without sales pressure'), t('Pendampingan jangka panjang', 'Long-term accompaniment')] },
    { n: '02', Icon: BarChart2,       accent: accent, title: t('Transparan & Jujur', 'Transparent & Honest'), desc: t('Setiap produk dijelaskan lengkap, termasuk batasan dan pengecualiannya. Edukasi lebih penting daripada promosi.', 'Every product we recommend is fully explained — including its limitations. Education over promotion.'),       items: [t('Penjelasan klausa penting', 'Important clause explanations'), t('Tidak ada biaya tersembunyi', 'No hidden fees'), t('Laporan berkala yang jelas', 'Clear periodic reports')] },
    { n: '03', Icon: Leaf,            accent: accent, title: t('Mitra Jangka Panjang', 'Long-Term Partner'),  desc: t('Pendampingan tidak berhenti saat polis terbit. Kami mengingatkan perpanjangan dan membantu menyesuaikan perlindungan.', "Our relationship doesn't end when the policy is issued. We grow with you and ensure your protection stays relevant."), items: [t('Review polis berkala', 'Periodic policy review'), t('Notifikasi sebelum jatuh tempo', 'Pre-expiry notifications'), t('Adaptasi sesuai perubahan hidup', 'Adapts to life changes')] },
  ];

  return (
    <SiteLayout {...props} active="how-it-works">

      <PageHero
        eyebrow={t('Cara kerja', 'How it works')}
        title={config?.headline || t('Tiga langkah menuju ketenangan pikiran.', 'Three steps to peace of mind.')}
        lead={config?.subtitle || t('Proses yang sederhana, transparan, dan berpihak ke kamu dari awal sampai akhir.', "A simple, transparent process that's on your side from start to finish.")}
        video="bg2"
        videoLabel={t('Jalan berliku di perbukitan hijau', 'A winding road through green hills')}
      />

      {/* ─── Steps ─── */}
      <section className="pb-28 px-5" style={{ background: videoBg2, borderTop: `1px solid ${cardBorder}` }}>
        <div className="max-w-6xl mx-auto pt-8">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {STEPS.map((step, i) => (
              <SkReveal key={step.n} delay={i * 90}>
                <div className="sk-card p-3 h-full">
                  <PaperStage name={(['jual', 'penawaran', 'pasang'] as const)[i]} />
                  <div className="px-3 pt-5 pb-3">
                    <span className="text-sm font-semibold" style={{ color: '#187038' }}>{t('Langkah', 'Step')} {i + 1}</span>
                    <h3 className="sk-h3 mt-1">{step.title}</h3>
                    <p className="sk-body" style={{ margin: '8px 0 0' }}>{step.desc}</p>
                  </div>
                </div>
              </SkReveal>
            ))}
          </div>
        </div>
      </section>

      {/* ─── Pillars / Values ─── */}
      <section className="py-24 px-5" style={{ background: videoBg3, borderTop: `1px solid ${cardBorder}` }}>
        <div className="max-w-7xl mx-auto">
          <Reveal>
            <div className="text-center mb-16">
              <SectionLabel darkMode={props.darkMode}>{t('Nilai Kami', 'Our Values')}</SectionLabel>
              <h2 className="font-bold leading-tight tracking-tight" style={{ fontSize: 'clamp(1.75rem,4vw,3rem)', color: textMain }}>
                {t('Cara kami ', 'The way we ')}{t('bekerja berbeda', 'work differently')}
              </h2>
            </div>
          </Reveal>
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            {PILLARS.map((p, i) => (
              <Reveal key={p.title} delay={i * 100}>
                <div className="spx-card spx-sheen p-8 rounded-2xl h-full flex flex-col"
                  style={{ background: cardBg, boxShadow: cardShadow, ['--spx-accent' as string]: p.accent }}>
                  <div className="w-11 h-11 rounded-full flex items-center justify-center mb-5 flex-shrink-0"
                    style={{ background: p.accent }}>
                    <p.Icon size={20} color="#fff" />
                  </div>
                  <h3 className="text-lg font-bold mb-3" style={{ color: textMain }}>{p.title}</h3>
                  <p className="text-sm leading-relaxed mb-5 flex-1" style={{ color: textMuted }}>{p.desc}</p>
                  <ul className="space-y-2">
                    {p.items.map(item => (
                      <li key={item} className="flex items-center gap-2.5 text-sm">
                        <div className="w-1.5 h-1.5 rounded-full flex-shrink-0" style={{ background: p.accent }} />
                        <span style={{ color: textMuted }}>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* ─── Offers / Promo ─── */}
      <section className="py-24 px-5" style={{ background: videoBg2, borderTop: `1px solid ${cardBorder}` }}>
        <div className="max-w-7xl mx-auto">
          <Reveal>
            <div className="text-center mb-14">
              <SectionLabel darkMode={props.darkMode}>{t('Penawaran & Promosi', 'Offers & Promotions')}</SectionLabel>
              <h2 className="font-bold leading-tight tracking-tight" style={{ fontSize: 'clamp(1.75rem,4vw,3rem)', color: textMain }}>
                {t('Program eksklusif ', 'Exclusive programs ')}{t('untuk nasabah kami', 'for our clients')}
              </h2>
            </div>
          </Reveal>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Reveal delay={0}><PromoBanners onSignIn={onSignIn} /></Reveal>
            <Reveal delay={100}>
              <div className="spx-card spx-grid spx-sheen rounded-2xl h-full flex flex-col overflow-hidden" style={{ minHeight: 300, background: accent, ['--spx-accent' as string]: accent }}>
                <div className="spx-grid-tex" style={{ ['--spx-accent' as string]: '#ffffff' }} />
                <div className="p-8 flex flex-col flex-1 justify-center">
                  <p style={{ fontSize: '0.6875rem', fontWeight: 800, color: 'rgba(255,255,255,0.6)', marginBottom: 14 }}>
                    {t('MULAI SEKARANG', 'START NOW')}
                  </p>
                  <h3 className="text-2xl font-bold leading-tight mb-4" style={{ color: '#ffffff' }}>
                    {t('Pertama kali', 'First time')}{' '}
                    <span style={{ color: 'rgba(255,255,255,0.75)' }}>{t('bersama SurePath?', 'with SurePath?')}</span>
                  </h3>
                  <p className="text-sm leading-relaxed mb-6" style={{ color: 'rgba(255,255,255,0.8)' }}>
                    {t('Mulai dengan konsultasi gratis bersama agen kami. Tanpa tekanan penjualan dan tanpa kewajiban membeli.', 'Start with a free 30-minute consultation. No commitment, no pressure.')}
                  </p>
                  <ul className="space-y-2 mb-7">
                    {[t('Analisis kebutuhan perlindunganmu', 'Analyze your protection needs'), t('Perbandingan produk yang relevan', 'Relevant product comparison'), t('Estimasi biaya yang transparan', 'Transparent cost estimate')].map(item => (
                      <li key={item} className="flex items-center gap-2 text-sm" style={{ color: 'rgba(255,255,255,0.85)' }}>
                        <div className="w-1.5 h-1.5 rounded-full flex-shrink-0" style={{ background: 'rgba(255,255,255,0.6)' }} />
                        {item}
                      </li>
                    ))}
                  </ul>
                  <button onClick={onSignIn}
                    className="self-start flex items-center gap-2 px-6 py-3 rounded-xl text-sm font-bold transition-all hover:scale-[1.03]"
                    style={{ background: 'rgba(255,255,255,0.2)', color: '#ffffff', backdropFilter: 'blur(8px)' }}>
                    {t('Jadwalkan Konsultasi', 'Schedule Consultation')} <ArrowRight size={14} />
                  </button>
                </div>
              </div>
            </Reveal>
          </div>
        </div>
      </section>

    </SiteLayout>
  );
};

export default HowItWorksPage;
