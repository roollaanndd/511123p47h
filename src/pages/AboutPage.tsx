import React from 'react';
import { ArrowRight, ChevronDown } from 'lucide-react';
import SiteLayout from './site/SiteLayout';
import { SitePageProps, useT, useSiteTheme, Reveal, SectionLabel, useWebsiteConfig, SITE_ICON_STROKE } from './site/siteKit';
import InsurerPartners from './site/InsurerPartners.tsx';

const AboutPage: React.FC<SitePageProps> = (props) => {
  const { onSignIn, lang } = props;
  const t = useT(lang);
  const th = useSiteTheme(props.darkMode);
  const { cardBorder, textMuted, textMain, videoBg2, videoBg3, accent } = th;

  const config = useWebsiteConfig('about');

  const VALUES = [
    { title: t('Transparansi', 'Transparency'), desc: t('Tidak ada biaya tersembunyi, tidak ada klausul yang membingungkan.', 'No hidden fees, no confusing clauses.') },
    { title: t('Humanis', 'Human-Centered'),    desc: t('Di balik teknologi canggih, ada agen nyata yang siap mendampingi.', 'Behind advanced technology, real agents ready to support you.') },
    { title: t('Inovatif', 'Innovative'),        desc: t('Klaim dibantu AI, proses digital dari awal sampai akhir.', 'AI-assisted claims, digital from start to finish.') },
    { title: t('Terpercaya', 'Trusted'),         desc: t('Bekerja sama dengan perusahaan asuransi berizin OJK.', 'Partnered with insurers fully registered and supervised by OJK.') },
  ];

  const FAQS = [
    {
      q: t('Cara beli asuransi mobil online di SurePath?', 'How do I buy car insurance online on SurePath?'),
      a: t('Daftar akun, masukkan data kendaraan (atau foto STNK dengan Smart Scan), pilih perlindungan All Risk atau TLO, bandingkan mitra insurer, lalu selesaikan pembayaran online.', 'Sign up, enter your vehicle details (or scan your registration with Smart Scan), choose All Risk or TLO, compare partner insurers, and pay online.'),
    },
    {
      q: t('Berapa premi asuransi kendaraan bermotor di SurePath?', 'How much is motor vehicle insurance on SurePath?'),
      a: t('Premi mengikuti tarif resmi OJK (SEOJK No. 6/SEOJK.05/2017) berdasarkan harga kendaraan, wilayah plat, dan tipe perlindungan. Gunakan Kalkulator Premi gratis kami untuk simulasi instan.', 'Premiums follow official OJK tariff bands (SEOJK No. 6/SEOJK.05/2017) based on vehicle value, plate zone, and coverage type. Try our free Premium Calculator for an instant estimate.'),
    },
    {
      q: t('Apa perbedaan asuransi All Risk dan TLO?', 'What is the difference between All Risk and TLO?'),
      a: t('All Risk (Comprehensive) menanggung kerusakan ringan hingga kecelakaan berat, sedangkan TLO (Total Loss Only) menanggung kerugian total (kerusakan ≥75% atau pencurian).', 'All Risk (Comprehensive) covers minor scratches through major collisions, while TLO (Total Loss Only) covers total loss (≥75% damage or theft).'),
    },
    {
      q: t('Bagaimana cara mengajukan klaim di SurePath?', 'How do I submit a claim on SurePath?'),
      a: t('Laporkan kejadian langsung lewat aplikasi SurePath atau WhatsApp 24/7, unggah foto & dokumen, dan tim kami akan memantau proses hingga keputusan diterbitkan oleh perusahaan asuransi mitra.', 'Report incidents through the SurePath app or 24/7 WhatsApp, upload photos and documents, and our team tracks progress until the partner insurer issues a decision.'),
    },
    {
      q: t('Apakah SurePath bekerja sama dengan perusahaan asuransi berizin OJK?', 'Does SurePath partner with OJK-licensed insurers?'),
      a: t('Ya, PT Ruang Proteksi Indonesia bekerja sama dengan perusahaan asuransi yang berizin dan diawasi OJK. Seluruh polis diterbitkan langsung oleh mitra insurer berlisensi.', 'Yes, PT Ruang Proteksi Indonesia partners with insurers licensed and supervised by OJK. All policies are issued directly by licensed partner insurers.'),
    },
    {
      q: t('Bagaimana cara daftar jadi mitra asuransi di SurePath?', 'How do I join as an insurance agent partner?'),
      a: t('Buka halaman Program Mitra kami. Syarat utama: usia minimal 21 tahun, KTP aktif, bersedia mengikuti pelatihan sertifikasi (AAUI/AAJI), dan memberikan data yang benar untuk verifikasi.', 'Visit our Partner Program page. Requirements: minimum age 21, valid ID, willingness to complete certification training (AAUI/AAJI), and accurate verification details.'),
    },
    {
      q: t('Apa manfaat asuransi perjalanan SurePath?', 'What does SurePath travel insurance cover?'),
      a: t('Menanggung biaya medis darurat, pembatalan/keterlambatan penerbangan, kehilangan bagasi, dan evakuasi medis untuk perjalanan domestik maupun internasional.', 'Covers emergency medical costs, flight delays/cancellations, lost baggage, and medical evacuation for both domestic and international trips.'),
    },
  ];

  return (
    <SiteLayout {...props} active="about" bgVideo="/bg3.mp4">

      {/* ─── Story ─── */}
      <section className="pt-36 pb-20 px-5" style={{ background: videoBg2 }}>
        <div className="max-w-4xl mx-auto text-center">
          <Reveal>
            <SectionLabel darkMode={props.darkMode}>{t('Tentang Kami', 'About Us')}</SectionLabel>
            <h1 className="font-bold leading-tight tracking-tight mb-5" style={{ fontSize: 'clamp(2rem,5vw,3.5rem)', color: textMain }}>
              {config?.headline || <>{t('Asuransi yang ', "Insurance that's ")}<span style={{ color: accent }}>{t('berpihak ke kamu', 'on your side')}</span></>}
            </h1>
            <p className="text-base leading-relaxed max-w-2xl mx-auto" style={{ color: textMuted }}>
              {config?.subtitle || t('SurePath adalah platform insurtech Indonesia yang menggabungkan teknologi AI mutakhir dengan sentuhan manusiawi. Didirikan pada 2023, kami hadir untuk menyederhanakan pengalaman asuransi yang selama ini terasa rumit dan tidak transparan.', 'SurePath is an Indonesian insurtech platform combining cutting-edge AI technology with a human touch. Founded in 2023, we simplify an insurance experience that has long felt complex and opaque.')}
            </p>
          </Reveal>
        </div>
      </section>

      {/* ─── Mission + Values ─── */}
      <section className="py-20 px-5" style={{ background: videoBg3, borderTop: `1px solid ${cardBorder}` }}>
        <div className="max-w-5xl mx-auto">
          <Reveal>
            <div className="site-shell spx-grid spx-sheen p-8 md:p-12 mb-12 text-center overflow-hidden"
              style={{ background: `linear-gradient(135deg, ${accent}18 0%, ${accent}05 100%)`, borderColor: `${accent}30`, ['--spx-accent' as string]: accent }}>
              <div className="spx-grid-tex" />
              <div style={{ position: 'absolute', top: -30, right: -10, fontSize: '10rem', fontWeight: 900, lineHeight: 1, color: accent, opacity: 0.04, pointerEvents: 'none', userSelect: 'none', fontFamily: 'Georgia, serif' }}>M</div>
              <p style={{ fontSize: '0.6875rem', fontWeight: 800, color: accent, letterSpacing: '0.3em', marginBottom: 14 }}>
                {t('MISI KAMI', 'OUR MISSION')}
              </p>
              <p className="text-lg leading-relaxed max-w-2xl mx-auto font-medium relative" style={{ color: textMain }}>
                {t('Menjadikan perlindungan finansial mudah diakses oleh semua orang Indonesia — dengan proses yang transparan, cepat, dan dapat dipercaya penuh.', 'Making financial protection accessible to all Indonesians — with a transparent, fast, and fully trustworthy process.')}
              </p>
            </div>
          </Reveal>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {VALUES.map((v, i) => (
              <Reveal key={v.title} delay={i * 65}>
                <div className="site-card spx-sheen p-6 h-full overflow-hidden"
                  style={{ borderLeft: `4px solid ${accent}`, ['--spx-accent' as string]: accent }}>
                  <div style={{ position: 'absolute', top: -8, right: 12, fontSize: '4.5rem', fontWeight: 900, lineHeight: 1, color: accent, opacity: 0.06, pointerEvents: 'none', userSelect: 'none' }}>
                    {String(i + 1).padStart(2, '0')}
                  </div>
                  <p style={{ fontSize: '0.6875rem', fontWeight: 800, color: accent, letterSpacing: '0.3em', marginBottom: 10 }}>
                    {String(i + 1).padStart(2, '0')}
                  </p>
                  <h3 className="font-bold text-base mb-2 relative" style={{ color: textMain }}>{v.title}</h3>
                  <p className="text-sm leading-relaxed relative" style={{ color: textMuted }}>{v.desc}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* ─── Live OJK Insurer Partners ─── */}
      <InsurerPartners lang={lang} darkMode={props.darkMode} background={videoBg2} />

      {/* ─── FAQ (Bilingual) ─── */}
      <section className="py-24 px-5" style={{ background: videoBg2, borderTop: `1px solid ${cardBorder}` }}>
        <div className="max-w-3xl mx-auto">
          <Reveal>
            <div className="text-center mb-12">
              <SectionLabel darkMode={props.darkMode}>FAQ</SectionLabel>
              <h2 className="font-bold leading-tight tracking-tight" style={{ fontSize: 'clamp(1.75rem,4vw,2.75rem)', color: textMain }}>
                {t('Pertanyaan yang ', 'Questions ')}<span style={{ color: accent }}>{t('sering ditanyakan', 'often asked')}</span>
              </h2>
            </div>
          </Reveal>
          <div itemScope itemType="https://schema.org/FAQPage" style={{ borderTop: `1px solid ${cardBorder}` }}>
            {FAQS.map((item, i) => (
              <Reveal key={i} delay={i * 35}>
                <div itemScope itemProp="mainEntity" itemType="https://schema.org/Question"
                  style={{ borderBottom: `1px solid ${cardBorder}` }}>
                  <details className="group spx-faq">
                    <summary className="flex items-center justify-between gap-4 py-5 cursor-pointer list-none select-none" style={{ color: textMain }}>
                      <span itemProp="name" className="text-sm font-semibold leading-snug transition-colors group-hover:opacity-90">{item.q}</span>
                      <ChevronDown size={15} strokeWidth={SITE_ICON_STROKE} className="flex-shrink-0 transition-transform duration-300 group-open:rotate-180 group-hover:translate-y-0.5" style={{ color: accent }} />
                    </summary>
                    <div itemScope itemProp="acceptedAnswer" itemType="https://schema.org/Answer">
                      <p itemProp="text" className="pb-5 text-sm leading-relaxed" style={{ color: textMuted }}>{item.a}</p>
                    </div>
                  </details>
                </div>
              </Reveal>
            ))}
          </div>
          <Reveal>
            <div className="text-center mt-12">
              <button type="button" data-pressable onClick={onSignIn}
                className="inline-flex items-center gap-2 px-8 py-4 rounded-xl text-sm font-bold text-white transition-all hover:brightness-110"
                style={{ background: accent }}>
                {t('Mulai Sekarang', 'Get Started')} <ArrowRight size={16} strokeWidth={SITE_ICON_STROKE} />
              </button>
            </div>
          </Reveal>
        </div>
      </section>

    </SiteLayout>
  );
};

export default AboutPage;
