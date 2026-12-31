import React from 'react';
import { ArrowRight, ChevronDown } from 'lucide-react';
import SiteLayout from './site/SiteLayout';
import { PageHero } from './site/kertas';
import { SitePageProps, useT, useSiteTheme, Reveal, SectionLabel, useWebsiteConfig } from './site/siteKit';
import InsurerPartners from './site/InsurerPartners.tsx';

const AboutPage: React.FC<SitePageProps> = (props) => {
  const { lang } = props;
  const t = useT(lang);
  const th = useSiteTheme(props.darkMode);
  const { cardBorder, textMuted, textMain, videoBg2, videoBg3, accent } = th;

  const config = useWebsiteConfig('about');

  // DIHAPUS 31 Okt 2026 atas perintah roland: empat statistik ("12.400+ Nasabah
  // Aktif", "98% Tingkat Kepuasan", "18+ Mitra Insurer", "200+ Kota Jangkauan")
  // dan tiga testimoni bernama (Rafi A., Dewi S., Hendra K.). Tidak satu pun
  // bisa dibuktikan; angka yang sama sudah dinonaktifkan di beranda justru
  // karena itu, tapi masih tayang di sini. Untuk perantara produk keuangan,
  // angka dan testimoni karangan adalah risiko pengawasan, bukan sekadar
  // pemasaran yang lemah.
  //
  // Penggantinya: <InsurerPartners /> — enam mitra asuransi berizin OJK yang
  // nyata, bersumber dari `sp_insurers`. Lihat site/insurerPartners.ts.

  const VALUES = [
    { title: t('Jelas', 'Clear'),          desc: t('Premi, biaya admin, dan diskon terlihat sebelum berkas dikirim.', 'Premium, admin fee, and discount show before a file is sent.') },
    { title: t('Teliti', 'Careful'),       desc: t('Foto dan dokumen diperiksa dengan aturan yang sama untuk semua berkas.', 'Photos and documents are checked by the same rules for every file.') },
    { title: t('Digital', 'Digital'),      desc: t('Dari pengajuan sampai e-polis, semuanya di portal dan aplikasi.', 'From submission to e-policy, everything happens in the portal and app.') },
    { title: t('Terpercaya', 'Trusted'),   desc: t('Polis diterbitkan perusahaan asuransi berizin OJK.', 'Policies are issued by OJK-licensed insurers.') },
  ];

  // Sama dengan HOME_FAQ di src/seo/seo.ts, supaya jawaban di halaman dan di
  // hasil pencarian tidak berbeda. Tanpa angka premi rata-rata dan tanpa produk
  // yang belum bisa dibeli.
  const FAQS = [
    { q: 'Apa itu SurePath?', a: 'SurePath adalah platform teknologi dari PT Ruang Proteksi Indonesia untuk mengajukan asuransi kendaraan bagi perusahaan dan mitra. SurePath bukan perusahaan asuransi dan bukan pialang asuransi; polis diterbitkan dan klaim diputuskan oleh perusahaan asuransi mitra yang berizin dan diawasi OJK.' },
    { q: 'Bagaimana perusahaan mengasuransikan armada lewat SurePath?', a: 'Lewat Portal Perusahaan. Anda memasukkan kendaraan satu per satu atau mengunggah daftar dari Excel, premi tiap unit terhitung dari tarif armada perusahaan Anda, lalu berkas diteruskan ke perusahaan asuransi mitra. Akun Portal Perusahaan dibuka oleh tim SurePath setelah data perusahaan diperiksa.' },
    { q: 'Berapa premi asuransi kendaraan di SurePath?', a: 'Premi mengikuti tarif batas bawah OJK (SEOJK No. 6/SEOJK.05/2017) menurut jenis kendaraan, harga, wilayah (zona 1 sampai 3), dan perlindungan (komprehensif atau TLO). Kalkulator di halaman Kalkulator Premi memberi estimasi; premi akhir ditetapkan perusahaan asuransi.' },
    { q: 'Apa yang diperiksa AI SurePath?', a: 'Pathy membaca foto STNK untuk mengisi data kendaraan, mencocokkan pelat dan nomor rangka di foto dengan STNK, dan menolak foto yang ditandai dibuat AI atau pernah dipakai untuk kendaraan atau klaim lain. Hasilnya ikut di berkas, sedangkan keputusannya tetap di perusahaan asuransi.' },
    { q: 'Bagaimana cara menjadi mitra SurePath?', a: 'Pasang aplikasi SurePath Mitra dari browser, daftar, dan lengkapi data Anda. Akses penuh dibuka setelah data diverifikasi. Besaran komisi terlihat di aplikasi sebelum menjual, dan perusahaan asuransi hanya menerima kode mitra Anda, bukan data pribadi Anda.' },
    { q: 'Bagaimana perusahaan asuransi bekerja sama dengan SurePath?', a: 'Perusahaan asuransi mitra menerima pengajuan di Portal Asuransi, hanya untuk perusahaannya sendiri. Dari sana mereka meninjau data dan foto, meminta foto ulang, menyetujui dan mengunggah e-polis, atau menolak dengan alasan yang tertulis.' },
    { q: 'Apa perbedaan asuransi komprehensif dan TLO?', a: 'Komprehensif (all risk) menanggung kerusakan sebagian maupun total, dari goresan sampai kecelakaan besar. TLO hanya menanggung kerugian total, yaitu kendaraan hilang atau biaya perbaikannya 75% atau lebih dari nilai kendaraan. Komprehensif lebih lengkap dan preminya lebih tinggi.' },
  ];

  return (
    <SiteLayout {...props} active="about">

      <PageHero
        eyebrow={t('Tentang kami', 'About us')}
        title={config?.headline || t('Asuransi kendaraan yang dikerjakan dengan teliti.', 'Vehicle insurance, handled with care.')}
        lead={config?.subtitle || t('SurePath adalah platform teknologi dari PT Ruang Proteksi Indonesia. Kami menghubungkan perusahaan dan mitra yang membutuhkan asuransi kendaraan dengan perusahaan asuransi berizin OJK, dengan premi yang terhitung dan berkas yang sudah diperiksa.', 'SurePath is a technology platform from PT Ruang Proteksi Indonesia. We connect companies and partners who need vehicle insurance with OJK-licensed insurers, with premiums already worked out and files already checked.')}
        video="bg4"
        videoLabel={t('Meja resepsionis kantor dengan logo SurePath', 'An office reception desk with the SurePath logo')}
      />

      {/* ─── Mission + Values ─── */}
      <section className="py-20 px-5" style={{ background: videoBg3, borderTop: `1px solid ${cardBorder}` }}>
        <div className="max-w-5xl mx-auto">
          <Reveal>
            {/* Mission — accent gradient bg */}
            <div className="spx-card spx-grid spx-sheen rounded-2xl p-8 md:p-12 mb-12 text-center overflow-hidden"
              style={{ background: '#ffffff', boxShadow: 'inset 0 0 0 1px #E6E8E6, 0 10px 30px -10px rgba(16,24,20,.14)' }}>
              <p className="text-sm font-semibold" style={{ color: accent, marginBottom: 12 }}>
                {t('Misi kami', 'Our mission')}
              </p>
              <p className="text-lg leading-relaxed max-w-2xl mx-auto font-medium relative" style={{ color: textMain }}>
                {t('Membuat pengajuan asuransi kendaraan cepat dan teliti, dari satu mobil sampai satu armada.', 'Making vehicle insurance quick to submit and carefully checked, from one car to a whole fleet.')}
              </p>
            </div>
          </Reveal>
          {/* Values — left border cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {VALUES.map((v, i) => (
              <Reveal key={v.title} delay={i * 70}>
                <div className="sk-card sk-card__pad h-full">
                  <h3 className="font-bold text-base mb-2 relative" style={{ color: textMain }}>{v.title}</h3>
                  <p className="text-sm leading-relaxed relative" style={{ color: textMuted }}>{v.desc}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* ─── Mitra asuransi — menggantikan statistik & testimoni karangan ─── */}
      <InsurerPartners lang={lang} darkMode={props.darkMode} background={videoBg2} />

      {/* ─── FAQ — editorial dividers ─── */}
      <section className="py-24 px-5" style={{ background: videoBg2, borderTop: `1px solid ${cardBorder}` }}>
        <div className="max-w-3xl mx-auto">
          <Reveal>
            <div className="text-center mb-12">
              <SectionLabel darkMode={props.darkMode}>FAQ</SectionLabel>
              <h2 className="font-bold leading-tight tracking-tight" style={{ fontSize: 'clamp(1.75rem,4vw,2.75rem)', color: textMain }}>
                {t('Pertanyaan yang ', 'Questions ')}{t('sering ditanyakan', 'often asked')}
              </h2>
            </div>
          </Reveal>
          <div itemScope itemType="https://schema.org/FAQPage" style={{ borderTop: `1px solid ${cardBorder}` }}>
            {FAQS.map((item, i) => (
              <Reveal key={i} delay={i * 40}>
                <div itemScope itemProp="mainEntity" itemType="https://schema.org/Question"
                  style={{ borderBottom: `1px solid ${cardBorder}` }}>
                  <details className="group spx-faq">
                    <summary className="flex items-center justify-between gap-4 py-5 cursor-pointer list-none select-none" style={{ color: textMain }}>
                      <span itemProp="name" className="text-sm font-semibold leading-snug transition-colors group-hover:opacity-90">{item.q}</span>
                      <ChevronDown size={15} className="flex-shrink-0 transition-transform duration-300 group-open:rotate-180 group-hover:translate-y-0.5" style={{ color: accent }} />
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
              <button onClick={() => props.navigate('/perusahaan')}
                className="inline-flex items-center gap-2 px-8 py-4 rounded-xl text-sm font-bold text-white transition-all hover:scale-[1.02]"
                style={{ background: accent }}>
                {t('Untuk perusahaan', 'For companies')} <ArrowRight size={16} />
              </button>
            </div>
          </Reveal>
        </div>
      </section>

    </SiteLayout>
  );
};

export default AboutPage;
