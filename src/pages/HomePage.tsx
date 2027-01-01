import React from 'react';
import { ArrowRight, Check } from 'lucide-react';
import SiteLayout from './site/SiteLayout';
import { trackEvent } from '../analytics';
import PremiumCalcWidget from './site/PremiumCalcWidget';
import { SitePageProps, useT, useWebsiteConfig } from './site/siteKit';
import { PaperVideo, PaperIkon, PaperStage, SkReveal, JalurLine, AppPhone, PaperHills, PaperLeaves, PaperSun, IkonName, SceneName } from './site/kertas';

/* Beranda website pemasaran (v2.95, "kertas berlapis" dengan warna).
 *
 * Isinya mengikuti yang benar-benar dikerjakan SurePath sekarang: perusahaan
 * mengajukan asuransi kendaraan armada lewat Portal Perusahaan, mitra lewat
 * Apps Mitra, dan perusahaan asuransi meninjau di Portal Asuransi. Portal
 * nasabah ditutup sementara (v2.100.1), jadi beranda tidak menjual ke nasabah.
 *
 * Urutan: hero, tiga pintu, alur satu berkas, kalkulator, pemeriksaan AI,
 * aplikasi, ajakan terakhir. Tanpa angka, ulasan, atau logo karangan, dan
 * tanpa janji yang belum jalan (pembayaran online menunggu penyedia baru). */

const HomePage: React.FC<SitePageProps> = (props) => {
  const { onSignIn, navigate, lang } = props;
  const t = useT(lang);
  const heroConfig = useWebsiteConfig('hero');

  const go = (path: string) => (e: React.MouseEvent) => { e.preventDefault(); navigate(path); };

  const doors: { href: string; ikon: IkonName; tint: string; title: string; desc: string; cta: string }[] = [
    {
      href: '/perusahaan', ikon: 'toko', tint: 'linear-gradient(135deg,#E4F4D0,#F3FAEA)',
      title: t('Untuk perusahaan', 'For companies'),
      desc: t('Untuk bank, fintech, perusahaan pembiayaan, dan pemilik armada: hitung premi, ajukan banyak unit sekaligus, dan pantau polis serta klaim di Portal Perusahaan.', 'For banks, fintechs, finance companies, and fleet owners: price vehicles, submit many at once, and track policies and claims in the Company Portal.'),
      cta: t('Lihat Portal Perusahaan', 'See the Company Portal'),
    },
    {
      href: '/agents', ikon: 'gadget', tint: 'linear-gradient(135deg,#FFF0C2,#FFF8E2)',
      title: t('Untuk mitra', 'For partners'),
      desc: t('Foto STNK nasabah, bandingkan penawaran, dan ajukan dari HP. Komisi tercatat di setiap polis.', 'Snap the customer\u2019s STNK, compare offers, and submit from your phone. Commission is recorded on every policy.'),
      cta: t('Jadi mitra', 'Become a partner'),
    },
    {
      href: '/partnership', ikon: 'diri', tint: 'linear-gradient(135deg,#D8EEC0,#EEF8E2)',
      title: t('Untuk perusahaan asuransi', 'For insurers'),
      desc: t('Terima pengajuan yang datanya lengkap dan fotonya sudah diperiksa, lalu setujui atau tolak dengan alasan.', 'Receive submissions with complete data and checked photos, then approve or decline with a reason.'),
      cta: t('Lihat Portal Asuransi', 'See the Insurer Portal'),
    },
  ];

  const steps: { scene: SceneName; title: string; desc: string }[] = [
    { scene: 'stnk', title: t('Anda mengajukan', 'You submit'), desc: t('Foto STNK atau unggah daftar kendaraan dari Excel. Data kendaraan terisi sendiri dan premi tiap unit langsung terhitung.', 'Snap an STNK or upload a vehicle list from Excel. The vehicle data fills itself in and the premium for each vehicle appears at once.') },
    { scene: 'verifikasi', title: t('SurePath memeriksa', 'SurePath checks'), desc: t('Pathy menilai foto kendaraan dengan aturan tetap, dan tim SurePath memastikan dokumennya lengkap.', 'Pathy scores the vehicle photos against fixed rules, and the SurePath team makes sure the documents are complete.') },
    { scene: 'pasang', title: t('Perusahaan asuransi memutuskan', 'The insurer decides'), desc: t('Polis diterbitkan perusahaan asuransi mitra. Bila ditolak, alasannya tertulis dan berkas bisa Anda perbaiki.', 'The partner insurer issues the policy. If it declines, the reason is written down and you can fix the file.') },
  ];

  const checks = [
    t('Membaca foto STNK dan mengisi data kendaraan', 'Reads the STNK photo and fills in the vehicle data'),
    t('Mencocokkan pelat dan nomor rangka di foto dengan STNK', 'Matches the plate and chassis number in the photos with the STNK'),
    t('Menolak foto buatan AI atau foto yang pernah dipakai untuk kendaraan atau klaim lain', 'Rejects AI-made photos and photos already used for another vehicle or claim'),
    t('Menjawab pertanyaan tentang produk dan berkas Anda', 'Answers questions about products and your files'),
  ];

  return (
    <SiteLayout {...props} active="home">

      {/* ═══ Hero ═══ */}
      <section className="sk-sky" style={{ paddingTop: 92, paddingBottom: 'clamp(110px, 13vw, 170px)' }}>
        <PaperLeaves set="hero" />
        <PaperSun className="hidden lg:block" style={{ width: 230, right: '3%', top: 64 }} />
        <div className="sk-wrap grid items-center gap-6 lg:gap-14 lg:grid-cols-[1.05fr_1fr]">
          <div className="lg:pb-10">
            <span className="sk-eyebrow">{t('Asuransi kendaraan untuk perusahaan dan mitra', 'Vehicle insurance for companies and partners')}</span>
            <h1 className="sk-h1">
              {heroConfig?.headline?.replace(/\n/g, ' ') || t('Premi armada terhitung dalam hitungan detik.', 'Fleet premiums, worked out in seconds.')}
            </h1>
            <p className="sk-lead mt-5 max-w-xl">
              {heroConfig?.subtitle || t(
                'Unggah daftar kendaraan atau foto STNK. SurePath menghitung premi tiap unit dari tarif OJK, Pathy memeriksa fotonya, lalu perusahaan asuransi mitra yang menerbitkan polis.',
                'Upload a vehicle list or an STNK photo. SurePath prices each vehicle from OJK rates, Pathy checks the photos, and a partner insurer issues the policy.',
              )}
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <a href="/perusahaan" onClick={e => { trackEvent('hero_cta_click', { label: 'perusahaan' }); go('/perusahaan')(e); }} className="sk-btn sk-btn--primary">
                {heroConfig?.cta_text || t('Untuk perusahaan', 'For companies')} <ArrowRight size={18} />
              </a>
              <a href="/agents" onClick={e => { trackEvent('hero_cta_click', { label: 'mitra' }); go('/agents')(e); }} className="sk-btn sk-btn--ghost">
                {heroConfig?.cta_secondary_text || t('Jadi mitra', 'Become a partner')}
              </a>
            </div>
            <ul className="mt-7 flex flex-col sm:flex-row sm:flex-wrap gap-x-6 gap-y-2" style={{ listStyle: 'none', padding: 0 }}>
              {[t('Tarif batas bawah OJK per zona', 'OJK floor rates by zone'), t('Banyak unit sekaligus dari Excel', 'Many vehicles at once from Excel'), t('Foto diperiksa sebelum diajukan', 'Photos checked before submission')].map(x => (
                <li key={x} className="inline-flex items-center gap-2 text-[15px]" style={{ color: '#4A504C' }}>
                  <span className="grid place-items-center w-5 h-5 rounded-full" style={{ background: '#fff', boxShadow: '0 1px 3px rgba(15,71,36,.15)' }}><Check size={13} color="#187038" strokeWidth={3} /></span>{x}
                </li>
              ))}
            </ul>
          </div>
          <PaperVideo name="bg2" priority label={t('Jalan berliku di perbukitan hijau', 'A winding road through green hills')} className="max-w-[560px] w-full mx-auto lg:mx-0 lg:ml-auto">
            <div className="sk-frame__chip hidden sm:flex" style={{ left: '2%', top: '62%' }}>
              <PaperIkon name="ai" size="sm" />
              <span><b>Pathy</b>{t('Memeriksa setiap foto', 'Checks every photo')}</span>
            </div>
          </PaperVideo>
        </div>
        <PaperHills tone="sky" />
      </section>

      {/* ═══ Tiga pintu ═══ */}
      <section style={{ paddingBottom: 72, marginTop: -40, position: 'relative', zIndex: 3 }}>
        <div className="sk-wrap grid gap-3 md:grid-cols-3">
          {doors.map((d, i) => (
            <SkReveal key={d.href} delay={i * 70}>
              <a href={d.href} onClick={go(d.href)} className="sk-card sk-card--tint sk-card__pad h-full flex flex-col gap-4 items-start" style={{ ['--tint' as string]: d.tint } as React.CSSProperties}>
                <PaperIkon name={d.ikon} size="sm" />
                <span className="flex-1">
                  <span className="sk-h3 block">{d.title}</span>
                  <span className="sk-small block mt-1.5">{d.desc}</span>
                </span>
                <span className="sk-link">{d.cta} <ArrowRight size={16} /></span>
              </a>
            </SkReveal>
          ))}
        </div>
      </section>

      {/* ═══ Alur satu berkas ═══ */}
      <section className="sk-section sk-forest" style={{ paddingTop: 'clamp(110px, 12vw, 170px)', paddingBottom: 'clamp(110px, 12vw, 170px)' }}>
        <PaperHills tone="forest" top />
        <PaperLeaves set="dark" />
        <div className="sk-wrap">
          <SkReveal className="sk-head sk-on-dark">
            <span className="sk-eyebrow">{t('Cara kerjanya', 'How it works')}</span>
            <h2 className="sk-h2">{t('Satu berkas, tiga pihak, selalu jelas giliran siapa.', 'One file, three parties, always clear whose turn it is.')}</h2>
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

      {/* ═══ Kalkulator ═══ */}
      <section id="hitung" className="sk-section sk-sun" style={{ scrollMarginTop: 72 }}>
        <PaperLeaves set="band" />
        <div className="sk-wrap grid gap-10 lg:grid-cols-[0.8fr_1.2fr] items-center">
          <SkReveal>
            <span className="sk-eyebrow">{t('Hitung premi', 'Premium calculator')}</span>
            <h2 className="sk-h2">{t('Coba hitung satu mobil.', 'Try pricing one car.')}</h2>
            <p className="sk-body mt-4">{t('Geser harga mobil, pilih wilayah dan perlindungan. Hasilnya estimasi dari tarif OJK; premi akhir ditetapkan perusahaan asuransi. Di Portal Perusahaan, hitungan yang sama berjalan untuk setiap unit armada Anda.', 'Slide the car price, pick a region and cover type. The result is an estimate from OJK rates; the insurer sets the final premium. In the Company Portal the same calculation runs for every vehicle in your fleet.')}</p>
            <a href="/kalkulator" onClick={go('/kalkulator')} className="sk-link mt-6">
              {t('Buka kalkulator lengkap', 'Open the full calculator')} <ArrowRight size={16} />
            </a>
          </SkReveal>
          <SkReveal delay={80}>
            <PremiumCalcWidget lang={lang} darkMode={false} onSignIn={onSignIn} onDetail={() => navigate('/kalkulator')} />
          </SkReveal>
        </div>
      </section>

      {/* ═══ Pemeriksaan AI ═══ */}
      <section className="sk-section sk-leafband">
        <PaperLeaves set="band" />
        <div className="sk-wrap grid gap-10 lg:grid-cols-2 items-center">
          <SkReveal className="order-2 lg:order-1">
            <PaperVideo name="hero" label={t('Perisai SurePath dari garis cahaya', 'The SurePath shield drawn in light')} className="max-w-[480px] w-full mx-auto" />
          </SkReveal>
          <SkReveal className="order-1 lg:order-2">
            <span className="sk-eyebrow">{t('Pathy dan pemeriksaan AI', 'Pathy and AI checks')}</span>
            <h2 className="sk-h2">{t('Setiap berkas diperiksa sebelum sampai ke perusahaan asuransi.', 'Every file is checked before it reaches the insurer.')}</h2>
            <ul className="mt-6 space-y-3" style={{ listStyle: 'none', padding: 0 }}>
              {checks.map(x => (
                <li key={x} className="flex items-start gap-3 sk-body">
                  <span className="mt-1 grid place-items-center w-6 h-6 rounded-full flex-shrink-0" style={{ background: '#EEF6E2' }}><Check size={14} color="#187038" strokeWidth={3} /></span>{x}
                </li>
              ))}
            </ul>
            <p className="sk-small mt-5">{t('Keputusan polis dan klaim tetap di perusahaan asuransi.', 'Policy and claim decisions stay with the insurer.')}</p>
            <a href="/ai" onClick={go('/ai')} className="sk-link mt-4">{t('Lihat cara kerja AI kami', 'See how our AI works')} <ArrowRight size={16} /></a>
          </SkReveal>
        </div>
      </section>

      {/* ═══ Aplikasi ═══ */}
      <section className="sk-section overflow-hidden">
        <div className="sk-wrap grid gap-10 lg:grid-cols-[1fr_auto] items-center">
          <SkReveal>
            <span className="sk-eyebrow">{t('Aplikasi', 'Apps')}</span>
            <h2 className="sk-h2">{t('SurePath Mitra dipasang dari browser.', 'SurePath Mitra installs from your browser.')}</h2>
            <p className="sk-body mt-4 max-w-lg">{t('Tanpa toko aplikasi. Terbuka seperti aplikasi biasa dan selalu versi terbaru. Perusahaan dan perusahaan asuransi masuk ke portalnya dari komputer atau HP.', 'No app store. It opens like any app and is always up to date. Companies and insurers sign in to their portals from a computer or phone.')}</p>
            <div className="mt-7 grid gap-3 sm:grid-cols-2 max-w-xl">
              <a href="/agapps" onClick={go('/agapps')} className="sk-card flex items-center gap-4" style={{ padding: 18 }}>
                <PaperIkon name="gadget" size="sm" />
                <span><span className="sk-h3 block" style={{ fontSize: 16 }}>SurePath Mitra</span><span className="sk-small">{t('Buka dan pasang', 'Open and install')}</span></span>
              </a>
              <a href="/b2bapps" onClick={go('/b2bapps')} className="sk-card flex items-center gap-4" style={{ padding: 18 }}>
                <PaperIkon name="toko" size="sm" />
                <span><span className="sk-h3 block" style={{ fontSize: 16 }}>{t('Portal Perusahaan', 'Company Portal')}</span><span className="sk-small">{t('Masuk', 'Sign in')}</span></span>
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
                <h2 className="sk-h2">{t('Punya armada yang perlu diasuransikan?', 'Have a fleet that needs cover?')}</h2>
                <p className="sk-body mt-4">{t('Ceritakan jumlah dan jenis kendaraan Anda. Tim SurePath menyiapkan akun Portal Perusahaan dan membantu pengajuan pertama.', 'Tell us how many vehicles you have and what kind. The SurePath team sets up your Company Portal account and helps with the first submission.')}</p>
                <div className="mt-7 flex flex-wrap gap-3">
                  <a href="/perusahaan" onClick={e => { trackEvent('final_cta_click', { label: 'perusahaan' }); go('/perusahaan')(e); }} className="sk-btn sk-btn--primary">{t('Mulai sebagai perusahaan', 'Start as a company')} <ArrowRight size={18} /></a>
                  <button onClick={() => { trackEvent('final_cta_click', { label: 'masuk' }); onSignIn(); }} className="sk-btn sk-btn--ghost">{t('Masuk', 'Sign in')}</button>
                </div>
              </div>
              <div className="p-3 lg:p-5" style={{ position: 'relative', zIndex: 2 }}><PaperStage name="klien" /></div>
            </div>
          </SkReveal>
        </div>
      </section>

    </SiteLayout>
  );
};

export default HomePage;
