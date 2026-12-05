import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, Clock, Calendar, Search, Sparkles } from 'lucide-react';
import { Language } from '../../types';
import SiteLayout from './site/SiteLayout';
import { Reveal, SectionLabel, SITE_ICON_STROKE, useSiteTheme } from './site/siteKit';

interface Props {
  slug?: string;
  lang?: Language;
  setLang?: (lang: Language) => void;
  darkMode?: boolean;
  setDarkMode?: (dark: boolean) => void;
  onBack: () => void;
  onSignIn: () => void;
  navigate: (path: string) => void;
}

type IlloKey = 'shieldCar' | 'claim' | 'tariff' | 'agent' | 'travel';

interface Article {
  slug: string;
  title: string;
  category: string;
  readTime: string;
  date: string;
  excerpt: string;
  illo: IlloKey;
  tint: string;
  sections: { h: string; p: string }[];
}

const GREEN = 'hsl(119,99%,46%)';

/* ── Illustrated SVG covers (self-contained, no external images) ─────────────── */
const Illo: React.FC<{ kind: IlloKey; tint: string }> = ({ kind, tint }) => {
  const S = { width: '100%', height: '100%', display: 'block' } as React.CSSProperties;
  const stroke = '#ffffff';
  const wrap = (children: React.ReactNode) => (
    <div style={{ position: 'absolute', inset: 0, background: `linear-gradient(135deg, ${tint}, rgba(8,14,12,0.92))` }}>
      <div style={{ position: 'absolute', inset: 0, opacity: 0.45,
        backgroundImage: `radial-gradient(${GREEN}22 1px, transparent 1px)`, backgroundSize: '18px 18px' }} />
      <svg viewBox="0 0 200 120" style={S} fill="none" xmlns="http://www.w3.org/2000/svg">{children}</svg>
    </div>
  );

  switch (kind) {
    case 'shieldCar':
      return wrap(<>
        <path d="M100 22 L138 36 V64 C138 86 121 100 100 108 C79 100 62 86 62 64 V36 Z"
          fill={`${GREEN}22`} stroke={GREEN} strokeWidth="2.2" strokeLinejoin="round" />
        <path d="M82 70 l5-14 q1-3 4-3 h18 q3 0 4 3 l5 14" stroke={stroke} strokeWidth="2" strokeLinecap="round" opacity="0.92"/>
        <rect x="82" y="70" width="36" height="13" rx="3" stroke={stroke} strokeWidth="2" opacity="0.92"/>
        <circle cx="90" cy="83" r="3.5" stroke={stroke} strokeWidth="2"/>
        <circle cx="110" cy="83" r="3.5" stroke={stroke} strokeWidth="2"/>
        <path d="M86 52 l9 9 16 -16" stroke={GREEN} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"/>
      </>);
    case 'claim':
      return wrap(<>
        <rect x="66" y="26" width="56" height="72" rx="7" fill={`${GREEN}1c`} stroke={GREEN} strokeWidth="2.2"/>
        <line x1="76" y1="44" x2="112" y2="44" stroke={stroke} strokeWidth="2.4" strokeLinecap="round" opacity="0.85"/>
        <line x1="76" y1="56" x2="112" y2="56" stroke={stroke} strokeWidth="2.4" strokeLinecap="round" opacity="0.55"/>
        <line x1="76" y1="68" x2="100" y2="68" stroke={stroke} strokeWidth="2.4" strokeLinecap="round" opacity="0.55"/>
        <circle cx="120" cy="82" r="20" fill="rgba(8,12,10,0.9)" stroke={GREEN} strokeWidth="2.4"/>
        <path d="M111 82 l6 6 12 -13" stroke={GREEN} strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round"/>
      </>);
    case 'tariff':
      return wrap(<>
        <line x1="58" y1="98" x2="146" y2="98" stroke={stroke} strokeWidth="2" opacity="0.4"/>
        <rect x="66" y="70" width="16" height="28" rx="3" fill={`${GREEN}30`} stroke={GREEN} strokeWidth="2"/>
        <rect x="92" y="54" width="16" height="44" rx="3" fill={`${GREEN}40`} stroke={GREEN} strokeWidth="2"/>
        <rect x="118" y="38" width="16" height="60" rx="3" fill={`${GREEN}55`} stroke={GREEN} strokeWidth="2"/>
        <path d="M64 64 l24 -16 l24 -8 l24 -14" stroke={stroke} strokeWidth="2.4" strokeLinecap="round" opacity="0.85"/>
        <path d="M136 26 l4 0 l0 4" stroke={stroke} strokeWidth="2.4" strokeLinecap="round" opacity="0.85"/>
      </>);
    case 'agent':
      return wrap(<>
        <circle cx="100" cy="46" r="16" fill={`${GREEN}22`} stroke={GREEN} strokeWidth="2.2"/>
        <path d="M72 100 c0 -18 13 -28 28 -28 c15 0 28 10 28 28" fill={`${GREEN}14`} stroke={GREEN} strokeWidth="2.2" strokeLinejoin="round"/>
        <path d="M88 44 l8 8 14 -14" stroke={stroke} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"/>
        <circle cx="146" cy="34" r="11" fill="rgba(8,12,10,0.9)" stroke={GREEN} strokeWidth="2"/>
        <path d="M141 34 l4 4 7 -8" stroke={GREEN} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"/>
      </>);
    case 'travel':
      return wrap(<>
        <circle cx="100" cy="60" r="34" fill={`${GREEN}14`} stroke={GREEN} strokeWidth="2.2"/>
        <ellipse cx="100" cy="60" rx="14" ry="34" stroke={stroke} strokeWidth="1.8" opacity="0.5"/>
        <line x1="66" y1="60" x2="134" y2="60" stroke={stroke} strokeWidth="1.8" opacity="0.5"/>
        <path d="M64 92 Q96 30 150 36" stroke={GREEN} strokeWidth="2.4" strokeDasharray="3 4" strokeLinecap="round"/>
        <path d="M150 30 l8 6 -8 6 2 -6 z" fill={GREEN}/>
      </>);
  }
};

const ARTICLES: Article[] = [
  {
    slug: 'asuransi-all-risk-vs-tlo',
    title: 'Asuransi All Risk vs TLO: Pilih yang Mana?',
    category: 'Edukasi', readTime: '5 menit', date: '18 Okt 2026', illo: 'shieldCar', tint: 'rgba(22,163,74,0.38)',
    excerpt: 'Bingung pilih All Risk atau TLO? Kita bedah perbedaannya lengkap dengan tarif OJK supaya kamu bisa pilih yang paling pas.',
    sections: [
      { h: 'Apa itu All Risk?', p: 'All Risk (Comprehensive) menanggung hampir semua risiko: benturan, lecet, banjir (dengan perluasan), kerusuhan, hingga tanggung jawab ke pihak ketiga. Cocok buat kamu yang mau ketenangan pikiran penuh.' },
      { h: 'Apa itu TLO?', p: 'TLO (Total Loss Only) hanya cair kalau kerugian ≥75% dari nilai kendaraan atau kendaraan dicuri dan tidak ditemukan. Preminya jauh lebih murah, tapi perlindungan terbatas.' },
      { h: 'Tarif Resmi OJK', p: 'Mengacu SEOJK No. 6/SEOJK.05/2017, tarif All Risk berada di rentang 1,05%–4,20% per tahun dan TLO 0,20%–0,78% tergantung kategori harga kendaraan dan wilayah plat.' },
      { h: 'Kapan Pilih yang Mana?', p: 'Mobil baru atau masih kredit → All Risk supaya kamu terlindungi dari kerusakan harian. Mobil berusia lebih tua atau sudah lunas → TLO bisa menjadi opsi hemat. Gunakan kalkulator SurePath untuk melihat selisihnya secara langsung.' },
    ],
  },
  {
    slug: 'cara-klaim-asuransi-mobil',
    title: 'Cara Klaim Asuransi Mobil yang Cepat dan Mudah',
    category: 'Panduan', readTime: '4 menit', date: '12 Okt 2026', illo: 'claim', tint: 'rgba(16,185,129,0.35)',
    excerpt: 'Klaim asuransi tidak harus ribet. Ikuti 7 langkah ini agar proses klaim lebih rapi, lengkap, dan cepat ditangani.',
    sections: [
      { h: '7 Langkah Klaim', p: '1) Foto kejadian dari berbagai sudut. 2) Buat laporan polisi jika ada pihak ketiga atau pencurian. 3) Laporkan kejadian dalam batas waktu polis (umumnya 3–5 hari kalender). 4) Isi formulir klaim digital. 5) Survei kendaraan dijadwalkan. 6) Perbaikan di bengkel rekanan resmi. 7) Kendaraan selesai diperbaiki & diserahkan.' },
      { h: 'Dokumen yang Dibutuhkan', p: 'SIM & STNK yang masih berlaku, polis asuransi, foto kerusakan asli, dan (jika ada) surat keterangan dari kepolisian.' },
      { h: 'Tips Klaim Lebih Rapi via SurePath', p: 'Upload dokumen langsung di aplikasi SurePath — tim kami membantu memantau kelengkapan berkas hingga status klaim diteruskan ke perusahaan asuransi mitra.' },
    ],
  },
  {
    slug: 'premi-asuransi-mobil-2025',
    title: 'Panduan Tarif OJK Asuransi Mobil: Cara Hitung Premi yang Benar',
    category: 'Info Tarif', readTime: '6 menit', date: '05 Okt 2026', illo: 'tariff', tint: 'rgba(5,150,105,0.36)',
    excerpt: 'OJK menetapkan rentang tarif premi resmi berdasarkan wilayah dan kategori harga. Cek panduan lengkapnya dan hitung estimasi mobilmu.',
    sections: [
      { h: 'Wilayah 1 (Sumatera & Kepulauan)', p: 'Wilayah 1 mencakup seluruh provinsi di Sumatera dan pulau sekitarnya, dengan tarif OJK yang dikelompokkan dalam 5 kategori nilai pertanggungan.' },
      { h: 'Wilayah 2 (DKI Jakarta, Jawa Barat, Banten)', p: 'Jabodetabek dan sekitarnya berada di Wilayah 2. Kepadatan lalu lintas serta risiko banjir membuat perluasan jaminan banjir dan TJH sangat disarankan.' },
      { h: 'Wilayah 3 (Jateng, Jatim, Bali, Kalimantan, Sulawesi & Timur)', p: 'Mencakup seluruh wilayah Indonesia selain Wilayah 1 dan 2. Kamu bisa melihat angka persis batas bawah, tengah, dan batas atas di Kalkulator Premi SurePath.' },
      { h: 'Cara Mengoptimalkan Premi', p: 'Sesuaikan uang pertanggungan dengan nilai pasar kendaraan, pilih perluasan yang benar-benar relevan dengan rute harianmu, dan bandingkan penawaran dari mitra asuransi berizin OJK di SurePath.' },
    ],
  },
  {
    slug: 'cara-daftar-mitra-asuransi',
    title: 'Cara Daftar Jadi Mitra Asuransi — Panduan Lengkap',
    category: 'Karir', readTime: '4 menit', date: '24 Sep 2026', illo: 'agent', tint: 'rgba(34,197,94,0.34)',
    excerpt: 'Ingin penghasilan fleksibel di industri insurtech? Jadi mitra asuransi berlisensi di SurePath bisa dimulai secara digital.',
    sections: [
      { h: 'Syarat & Sertifikasi OJK', p: 'Untuk asuransi umum (termasuk kendaraan & perjalanan) diperlukan sertifikasi AAUI; untuk asuransi jiwa diperlukan AAJI. SurePath menyediakan materi pembelajaran untuk membantumu mempersiapkan ujian.' },
      { h: 'Langkah Daftar di SurePath', p: '1) Masuk ke halaman Program Mitra. 2) Lengkapi data diri & dokumen identitas secara sukarela untuk proses verifikasi bersama perusahaan asuransi terkait. 3) Selesaikan pelatihan dasar. 4) Setelah diverifikasi, kamu siap membuat e-quotation dan mengelola portofolio nasabah.' },
      { h: 'Dukungan Teknologi SurePath', p: 'Mitra mendapat kalkulator OJK instan, Smart Scan STNK, e-quotation PDF siap kirim, serta pencatatan komisi yang transparan di satu aplikasi.' },
    ],
  },
  {
    slug: 'asuransi-perjalanan-tips',
    title: 'Tips Memilih Asuransi Perjalanan Domestik & Internasional',
    category: 'Perjalanan', readTime: '5 menit', date: '15 Sep 2026', illo: 'travel', tint: 'rgba(14,165,233,0.35)',
    excerpt: 'Dari keterlambatan pesawat hingga darurat medis di luar negeri — ketahui poin penting sebelum memilih polis perjalanan.',
    sections: [
      { h: 'Cek Plafon Biaya Medis Darurat', p: 'Untuk perjalanan ke negara dengan biaya rumah sakit tinggi (Jepang, Eropa, AS), pastikan batas manfaat medis darurat dan evakuasi medis memadai — termasuk syarat visa Schengen bila ke Eropa.' },
      { h: 'Perlindungan Keterlambatan & Bagasi', p: 'Periksa syarat minimal jam keterlambatan penerbangan dan batas santunan bagasi hilang atau rusak agar tidak kaget saat mengajukan klaim.' },
      { h: 'Beli Sebelum Keberangkatan', p: 'Polis perjalanan harus diterbitkan sebelum perjalanan dimulai agar perlindungan pembatalan perjalanan juga ikut berlaku.' },
    ],
  },
];

function ArticleView({
  a,
  onBack,
  onSignIn,
  navigate,
  siteProps,
}: {
  a: Article;
  onBack: () => void;
  onSignIn: () => void;
  navigate: (p: string) => void;
  siteProps: {
    onSignIn: () => void;
    navigate: (path: string) => void;
    lang: Language;
    setLang: (lang: Language) => void;
    darkMode: boolean;
    setDarkMode: (dark: boolean) => void;
  };
}) {
  const th = useSiteTheme(siteProps.darkMode);
  const { textMain, textMuted, videoBg2, accent } = th;
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    const onScroll = () => {
      const h = document.documentElement.scrollHeight - window.innerHeight;
      setProgress(h > 0 ? Math.min(100, Math.max(0, (window.scrollY / h) * 100)) : 0);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <SiteLayout {...siteProps} active="blog" bgVideo="/bg2.mp4">
      {/* Reading progress strip */}
      <div className="fixed top-0 left-0 right-0 h-0.5 z-[60] pointer-events-none" style={{ background: 'transparent' }}>
        <div style={{ width: `${progress}%`, height: '100%', background: accent, transition: 'width 90ms linear' }} />
      </div>

      <article className="pt-32 pb-24 px-5 site-dvh-full" style={{ background: videoBg2 }}>
        <div className="max-w-3xl mx-auto">
          <button
            type="button"
            data-pressable
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-xs font-bold mb-6 px-3 py-1.5 rounded-xl site-alpha-border transition-opacity hover:opacity-80"
            style={{ background: 'var(--site-surface)', color: textMuted }}
          >
            <ArrowLeft size={14} strokeWidth={SITE_ICON_STROKE} /> Semua Artikel
          </button>

          <div className="site-shell overflow-hidden mb-8">
            <div className="relative h-56 sm:h-64 w-full">
              <Illo kind={a.illo} tint={a.tint} />
            </div>
            <div className="p-6 sm:p-9">
              <div className="flex flex-wrap items-center gap-3 text-xs font-semibold mb-4" style={{ color: textMuted }}>
                <span className="px-2.5 py-1 rounded-full text-2xs font-black uppercase tracking-wider"
                  style={{ background: 'var(--site-accent-soft)', color: accent }}>
                  {a.category}
                </span>
                <span className="inline-flex items-center gap-1"><Calendar size={12} strokeWidth={SITE_ICON_STROKE} /> {a.date}</span>
                <span className="inline-flex items-center gap-1"><Clock size={12} strokeWidth={SITE_ICON_STROKE} /> {a.readTime}</span>
              </div>

              <h1 className="font-bold leading-tight tracking-tight mb-4" style={{ fontSize: 'clamp(1.6rem,4vw,2.45rem)', color: textMain }}>
                {a.title}
              </h1>
              <p className="text-base leading-relaxed pb-6 mb-6 border-b site-alpha-divider" style={{ color: textMuted }}>
                {a.excerpt}
              </p>

              <div className="space-y-7">
                {a.sections.map((s, i) => (
                  <section key={i}>
                    <h2 className="text-lg font-bold mb-2" style={{ color: textMain }}>{s.h}</h2>
                    <p className="text-sm sm:text-base leading-relaxed" style={{ color: textMuted }}>{s.p}</p>
                  </section>
                ))}
              </div>
            </div>
          </div>

          <div className="site-shell p-7 text-center" style={{ background: 'var(--site-accent-soft)', borderColor: 'var(--site-border-alpha-strong)' }}>
            <Sparkles size={22} strokeWidth={SITE_ICON_STROKE} className="mx-auto mb-3" style={{ color: accent }} />
            <h3 className="text-lg font-bold mb-2" style={{ color: textMain }}>Butuh simulasi premi mobil sesuai tarif OJK?</h3>
            <p className="text-sm mb-5 max-w-md mx-auto" style={{ color: textMuted }}>
              Cek estimasi premi All Risk & TLO dalam 30 detik tanpa daftar, atau langsung masuk ke portal SurePath.
            </p>
            <div className="flex flex-wrap gap-3 justify-center">
              <button type="button" data-pressable onClick={() => navigate('/kalkulator')}
                className="px-6 py-3 rounded-xl text-sm font-bold text-white"
                style={{ background: accent }}>
                Buka Kalkulator Premi
              </button>
              <button type="button" data-pressable onClick={onSignIn}
                className="px-6 py-3 rounded-xl text-sm font-bold site-alpha-border"
                style={{ background: 'var(--site-surface)', color: textMain }}>
                Masuk SurePath
              </button>
            </div>
          </div>
        </div>
      </article>
    </SiteLayout>
  );
}

function BlogListing({
  onSelect,
  siteProps,
}: {
  onSelect: (slug: string) => void;
  siteProps: {
    onSignIn: () => void;
    navigate: (path: string) => void;
    lang: Language;
    setLang: (lang: Language) => void;
    darkMode: boolean;
    setDarkMode: (dark: boolean) => void;
  };
}) {
  const th = useSiteTheme(siteProps.darkMode);
  const { textMain, textMuted, videoBg2, accent } = th;
  const [category, setCategory] = useState<string>('Semua');
  const [query, setQuery] = useState('');

  const categories = useMemo(
    () => ['Semua', ...Array.from(new Set(ARTICLES.map(a => a.category)))],
    [],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return ARTICLES.filter(a => {
      if (category !== 'Semua' && a.category !== category) return false;
      if (!q) return true;
      return a.title.toLowerCase().includes(q) || a.excerpt.toLowerCase().includes(q) || a.category.toLowerCase().includes(q);
    });
  }, [category, query]);

  const [featured, ...rest] = filtered;

  return (
    <SiteLayout {...siteProps} active="blog" bgVideo="/bg2.mp4">
      <section className="pt-32 pb-24 px-5 site-dvh-full" style={{ background: videoBg2 }}>
        <div className="max-w-6xl mx-auto">
          <Reveal>
            <div className="text-center max-w-2xl mx-auto mb-10">
              <SectionLabel darkMode={siteProps.darkMode}>Blog & Edukasi</SectionLabel>
              <h1 className="font-bold leading-tight tracking-tight mb-3" style={{ fontSize: 'clamp(2rem,5vw,3.1rem)', color: textMain }}>
                Panduan Asuransi yang <span style={{ color: accent }}>Jelas & Transparan</span>
              </h1>
              <p className="text-sm sm:text-base" style={{ color: textMuted }}>
                Artikel praktis seputar tarif OJK, cara klaim, proteksi kendaraan, dan peluang mitra berlisensi.
              </p>
            </div>
          </Reveal>

          {/* Search & Masked Horizontal Category Filter */}
          <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4 mb-10">
            <div className="site-mask-x flex items-center gap-2 overflow-x-auto no-scrollbar px-2 py-1">
              {categories.map(cat => {
                const active = category === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    data-pressable
                    onClick={() => setCategory(cat)}
                    className="px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all site-alpha-border"
                    style={{
                      background: active ? accent : 'var(--site-surface)',
                      color: active ? '#ffffff' : textMain,
                      borderColor: active ? accent : 'var(--site-border-alpha)',
                    }}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>

            <div className="relative md:w-72">
              <Search size={14} strokeWidth={SITE_ICON_STROKE} className="absolute left-3.5 top-1/2 -translate-y-1/2" style={{ color: textMuted }} />
              <input
                type="search"
                value={query}
                onChange={e => setQuery(e.target.value)}
                placeholder="Cari artikel..."
                aria-label="Cari artikel"
                className="w-full pl-9 pr-4 py-2.5 rounded-xl text-xs font-medium outline-none site-alpha-border"
                style={{ background: 'var(--site-surface)', color: textMain }}
              />
            </div>
          </div>

          {!featured ? (
            <div className="site-shell p-12 text-center">
              <p className="font-bold text-sm mb-2" style={{ color: textMain }}>Tidak ada artikel yang cocok.</p>
              <button type="button" data-pressable onClick={() => { setCategory('Semua'); setQuery(''); }}
                className="text-xs font-bold" style={{ color: accent }}>
                Tampilkan semua artikel
              </button>
            </div>
          ) : (
            <>
              {/* Featured article */}
              <Reveal>
                <a
                  href={`/blog/${featured.slug}`}
                  data-pressable
                  onClick={e => { e.preventDefault(); onSelect(featured.slug); }}
                  className="site-card group grid md:grid-cols-12 overflow-hidden mb-8"
                  style={{ textDecoration: 'none', color: 'inherit' }}
                >
                  <div className="relative md:col-span-5 min-h-[220px]">
                    <Illo kind={featured.illo} tint={featured.tint} />
                  </div>
                  <div className="md:col-span-7 p-7 flex flex-col justify-center">
                    <div className="flex items-center gap-3 text-xs font-semibold mb-3" style={{ color: textMuted }}>
                      <span className="px-2.5 py-0.5 rounded-full text-2xs font-black uppercase tracking-wider"
                        style={{ background: 'var(--site-accent-soft)', color: accent }}>
                        {featured.category}
                      </span>
                      <span>{featured.date}</span>
                      <span>· {featured.readTime}</span>
                    </div>
                    <h2 className="text-xl sm:text-2xl font-bold leading-snug mb-3 group-hover:opacity-85 transition-opacity" style={{ color: textMain }}>
                      {featured.title}
                    </h2>
                    <p className="text-sm leading-relaxed mb-5" style={{ color: textMuted }}>{featured.excerpt}</p>
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold" style={{ color: accent }}>
                      Baca Selengkapnya <ArrowRight size={13} strokeWidth={SITE_ICON_STROKE} className="group-hover:translate-x-1 transition-transform" />
                    </span>
                  </div>
                </a>
              </Reveal>

              {/* Remaining articles */}
              {rest.length > 0 && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  {rest.map((a, i) => (
                    <Reveal key={a.slug} delay={i * 55}>
                      <a
                        href={`/blog/${a.slug}`}
                        data-pressable
                        onClick={e => { e.preventDefault(); onSelect(a.slug); }}
                        className="site-card group overflow-hidden flex flex-col h-full"
                        style={{ textDecoration: 'none', color: 'inherit' }}
                      >
                        <div className="relative h-44 w-full">
                          <Illo kind={a.illo} tint={a.tint} />
                        </div>
                        <div className="p-6 flex flex-col flex-1">
                          <div className="flex items-center gap-2.5 text-2xs font-semibold mb-2.5" style={{ color: textMuted }}>
                            <span className="px-2 py-0.5 rounded-full font-black uppercase tracking-wider"
                              style={{ background: 'var(--site-accent-soft)', color: accent }}>
                              {a.category}
                            </span>
                            <span>{a.date}</span>
                            <span>· {a.readTime}</span>
                          </div>
                          <h3 className="text-base font-bold leading-snug mb-2" style={{ color: textMain }}>{a.title}</h3>
                          <p className="text-xs leading-relaxed mb-4 flex-1" style={{ color: textMuted }}>{a.excerpt}</p>
                          <span className="inline-flex items-center gap-1.5 text-xs font-bold" style={{ color: accent }}>
                            Baca Artikel <ArrowRight size={12} strokeWidth={SITE_ICON_STROKE} className="group-hover:translate-x-1 transition-transform" />
                          </span>
                        </div>
                      </a>
                    </Reveal>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </section>
    </SiteLayout>
  );
}

const BlogPage: React.FC<Props> = ({
  slug,
  lang = Language.ID,
  setLang = () => {},
  darkMode = false,
  setDarkMode = () => {},
  onSignIn,
  navigate,
}) => {
  const siteProps = { onSignIn, navigate, lang, setLang, darkMode, setDarkMode };
  const article = slug ? ARTICLES.find(a => a.slug === slug) : undefined;

  if (article) {
    return (
      <ArticleView
        a={article}
        onBack={() => navigate('/blog')}
        onSignIn={onSignIn}
        navigate={navigate}
        siteProps={siteProps}
      />
    );
  }
  return <BlogListing onSelect={s => navigate(`/blog/${s}`)} siteProps={siteProps} />;
};

export default BlogPage;
