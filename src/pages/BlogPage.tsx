import React from 'react';
import { ArrowLeft, ArrowRight, Clock, Calendar } from 'lucide-react';
import { PaperLeaves } from './site/kertas';
import SiteLayout from './site/SiteLayout';
import { SitePageProps } from './site/siteKit';

interface Props extends SitePageProps { slug?: string; onBack: () => void; }

type IlloKey = 'shieldCar' | 'claim' | 'tariff' | 'agent' | 'travel';

interface Article {
  slug: string; title: string; category: string; readTime: string;
  date: string; excerpt: string; illo: IlloKey; tint: string;
  sections: { h: string; p: string }[];
}

// Hijau daun logo (hex agar sufiks alpha `${GREEN}22` valid; dulu hsl() → CSS tidak valid).
const GREEN = '#8DC63F';
// Teks hijau di latar putih: hijau hutan logo (kontras AA).
const INK_GREEN = '#187038';

/* ── Illustrated SVG covers (self-contained, no external images) ─────────────── */
const Illo: React.FC<{ kind: IlloKey; tint: string }> = ({ kind, tint }) => {
  const S = { width: '100%', height: '100%', display: 'block' } as React.CSSProperties;
  const stroke = '#ffffff';
  const wrap = (children: React.ReactNode) => (
    <div style={{ position: 'absolute', inset: 0, background: `linear-gradient(135deg, ${tint}, rgba(8,12,10,0.92))` }}>
      {/* dot texture */}
      <div style={{ position: 'absolute', inset: 0, opacity: 0.5,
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
    category: 'Edukasi', readTime: '5 menit', date: '28 Mei 2025', illo: 'shieldCar', tint: 'rgba(22,163,74,0.35)',
    excerpt: 'Bingung memilih All Risk atau TLO? Ini perbedaannya, lengkap dengan tarif OJK, supaya Anda bisa memilih yang pas.',
    sections: [
      { h: 'Apa itu All Risk?', p: 'All Risk (komprehensif) menanggung kerusakan sebagian maupun total, dari lecet sampai tabrakan besar, serta kehilangan. Banjir, kerusuhan, dan tanggung jawab ke pihak ketiga biasanya berupa perluasan yang dipilih terpisah.' },
      { h: 'Apa itu TLO?', p: 'TLO (Total Loss Only) hanya cair kalau kerugian ≥75% dari nilai kendaraan atau kendaraan dicuri dan tidak ditemukan. Preminya jauh lebih murah, tapi perlindungan terbatas.' },
      { h: 'Tarif Resmi OJK', p: 'Untuk mobil, tarif All Risk berada di 1,05% sampai 4,20% dari harga pertanggungan per tahun, dan TLO di 0,20% sampai 0,78%, tergantung harga mobil dan wilayah. Selisihnya bisa jutaan rupiah.' },
      { h: 'Kapan Pilih yang Mana?', p: 'Mobil baru atau masih kredit biasanya memakai All Risk, karena kerusakan sebagian pun ditanggung. Mobil yang lebih tua atau sudah lunas sering cukup dengan TLO yang preminya lebih ringan. Kalkulator SurePath menunjukkan selisih keduanya.' },
    ],
  },
  {
    slug: 'cara-klaim-asuransi-mobil',
    title: 'Cara Klaim Asuransi Mobil yang Cepat dan Mudah',
    category: 'Panduan', readTime: '4 menit', date: '20 Mei 2025', illo: 'claim', tint: 'rgba(78,154,58,0.32)',
    excerpt: 'Klaim asuransi lebih lancar bila dokumennya lengkap sejak awal. Ini tujuh langkah yang biasanya dilalui.',
    sections: [
      { h: '7 Langkah Klaim', p: '1) Foto kejadian dari berbagai sudut. 2) Buat laporan polisi jika ada pihak ketiga atau pencurian. 3) Hubungi insurer dalam 3×24 jam. 4) Isi formulir klaim digital. 5) Survei kendaraan dijadwalkan. 6) Perbaikan di bengkel rekanan resmi. 7) Kendaraan selesai diperbaiki & diserahkan.' },
      { h: 'Dokumen yang Dibutuhkan', p: 'SIM & STNK yang masih berlaku, polis asuransi, foto kerusakan, dan (jika ada) surat keterangan dari polisi.' },
      { h: 'Tips Klaim Lebih Cepat via SurePath', p: 'Bila polis Anda diajukan lewat SurePath, laporkan klaim lewat Apps Mitra atau Portal Perusahaan dan unggah fotonya di sana. Foto klaim diperiksa sebelum diteruskan, dan setiap tahap terlihat sampai perusahaan asuransi memutuskan. Lama prosesnya bergantung pada kelengkapan dokumen dan perusahaan asuransi.' },
    ],
  },
  {
    slug: 'premi-asuransi-mobil-2025',
    title: 'Berapa Premi Asuransi Mobil 2025? Panduan Tarif OJK',
    category: 'Info Tarif', readTime: '6 menit', date: '12 Mei 2025', illo: 'tariff', tint: 'rgba(5,150,105,0.34)',
    excerpt: 'OJK menetapkan batas tarif premi menurut harga mobil dan wilayah. Ini rentangnya, dan cara menghitung estimasi premi mobil Anda.',
    sections: [
      { h: 'Tarif Wilayah 1 (Sumatera & Kepulauan)', p: 'All Risk: 1,05% sampai 4,20% | TLO: 0,20% sampai 0,69%. Tarif tertinggi berlaku untuk mobil seharga sampai Rp 125 juta.' },
      { h: 'Tarif Wilayah 2 (DKI Jakarta, Jabar, Banten)', p: 'All Risk: 1,05% sampai 3,59% | TLO: 0,20% sampai 0,78%. Jabodetabek termasuk wilayah ini.' },
      { h: 'Tarif Wilayah 3 (Selain W1 & W2)', p: 'All Risk: 1,05% sampai 2,96% | TLO: 0,20% sampai 0,56%. Sebagai contoh, mobil seharga Rp 200 juta di Jabodetabek (wilayah 2) dengan All Risk dikenai 2,47% sampai 2,72%, atau sekitar Rp 4,9 juta sampai Rp 5,4 juta per tahun sebelum perluasan.' },
      { h: 'Cara Kurangi Premi', p: 'Sesuaikan nilai pertanggungan dengan harga pasar kendaraan, pilih perluasan yang memang perlu, dan bandingkan penawaran dari beberapa perusahaan asuransi.' },
    ],
  },
  {
    slug: 'cara-daftar-mitra-asuransi',
    title: 'Cara Daftar Jadi Mitra Asuransi — Panduan Lengkap',
    category: 'Karir', readTime: '4 menit', date: '5 Mei 2025', illo: 'agent', tint: 'rgba(34,197,94,0.32)',
    excerpt: 'Ingin menawarkan asuransi kendaraan dari HP? Ini cara mendaftar sebagai mitra SurePath, tanpa biaya pendaftaran.',
    sections: [
      { h: 'Syarat & Sertifikasi OJK', p: 'Penjualan asuransi jiwa memerlukan sertifikasi AAJI, sedangkan asuransi umum, termasuk kendaraan, memerlukan sertifikasi AAUI. Periksa syarat yang berlaku untuk produk yang ingin Anda tawarkan.' },
      { h: 'Langkah Daftar di SurePath', p: '1) Buka SurePath Mitra dari browser dan daftar dengan email atau akun Google. 2) Data diri diminta saat dipakai: nama dan WhatsApp saat penawaran pertama, NIK dan perjanjian sebelum order pertama, foto KTP saat komisi pertama dicairkan. 3) Perusahaan asuransi hanya menerima kode mitra Anda, bukan data pribadi Anda.' },
      { h: 'Potensi Penghasilan', p: 'Komisi dihitung per polis yang diterbitkan, dan besarannya tergantung produk serta perusahaan asuransi. Penghasilan tiap mitra berbeda, tergantung berapa polis yang berhasil terjual.' },
      { h: 'Keuntungan Bergabung', p: 'Jadwal Anda atur sendiri. Di aplikasi ada pembaca STNK, perbandingan penawaran, pemeriksaan foto oleh Pathy, dan Dompet untuk komisi.' },
    ],
  },
  {
    slug: 'manfaat-asuransi-perjalanan',
    title: 'Manfaat Asuransi Perjalanan yang Perlu Anda Tahu',
    category: 'Edukasi', readTime: '3 menit', date: '28 Apr 2025', illo: 'travel', tint: 'rgba(20,184,166,0.32)',
    excerpt: 'Perjalanan bisa berubah mendadak. Asuransi perjalanan membantu menanggung biaya tak terduga di jalan.',
    sections: [
      { h: 'Apa yang Ditanggung?', p: 'Kecelakaan & sakit di luar negeri, pembatalan / penundaan penerbangan, kehilangan bagasi, dan evakuasi medis darurat — semuanya ter-cover dalam satu polis.' },
      { h: 'Berapa Biayanya?', p: 'Premi bergantung pada tujuan, lama perjalanan, dan manfaat yang dipilih. Bandingkan dengan biaya rawat inap di luar negeri, yang bisa mencapai puluhan juta rupiah.' },
      { h: 'Kenapa Wajib, Terutama ke Luar Negeri?', p: 'Banyak negara (termasuk Schengen) mewajibkan asuransi perjalanan. Tanpa itu, satu kali dirawat di luar negeri bisa menguras tabungan bertahun-tahun.' },
      { h: 'Beli di SurePath — Semudah Itu', p: 'Asuransi perjalanan di SurePath sedang kami siapkan bersama perusahaan asuransi mitra. Daftar minat di halaman produk, dan kami kabari saat sudah bisa dibeli.' },
    ],
  },
];

/* ── helpers ──────────────────────────────────────────────────────────────── */
const BLOG_CSS = `
@keyframes blogfade { from { opacity:0; transform: translateY(16px); } to { opacity:1; transform: none; } }
.blog-card { transition: transform .35s cubic-bezier(.22,1,.36,1), box-shadow .35s ease, border-color .35s ease; }
.blog-card:hover { transform: translateY(-4px); box-shadow: 0 2px 4px rgba(16,24,20,.05), 0 24px 48px -16px rgba(16,24,20,.20) !important; }
.blog-card:active { transform: scale(.98); transition-duration: .1s; }
.blog-card:hover .blog-illo { transform: scale(1.06); }
.blog-illo { transition: transform .5s cubic-bezier(.22,1,.36,1); }
.blog-readmore { transition: gap .25s ease; }
.blog-card:hover .blog-readmore { gap: 10px; }
.blog-featured { display: grid; grid-template-columns: minmax(0,1.05fr) minmax(0,1fr); }
@media (max-width: 720px) {
  .blog-featured { grid-template-columns: 1fr; }
  .blog-featured > .blog-featured-illo { min-height: 170px !important; }
}
@media (prefers-reduced-motion: reduce) { .blog-card, .blog-illo { transition: none; } .blog-card:hover { transform: none; } }
`;

function CategoryBadge({ cat }: { cat: string }) {
  return (
    <span style={{ background: 'rgba(141,198,63,0.12)', color: INK_GREEN, border: `1px solid rgba(141,198,63,0.3)`, borderRadius: 6, padding: '3px 11px', fontSize: 12, fontWeight: 600 }}>
      {cat}
    </span>
  );
}

function SchemaScript({ a }: { a: Article }) {
  const schema = {
    '@context': 'https://schema.org', '@type': 'BlogPosting',
    headline: a.title, datePublished: a.date, author: { '@type': 'Organization', name: 'SurePath' },
    publisher: { '@type': 'Organization', name: 'SurePath', url: 'https://myinsurepath.com' },
    description: a.excerpt, inLanguage: 'id',
  };
  // Escape '<' so a title/excerpt containing "</script>" can't break out of
  // the JSON-LD block — JSON.stringify does not escape it by default.
  const json = JSON.stringify(schema).replace(/</g, '\\u003c');
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: json }} />;
}

/* ── Article Detail ───────────────────────────────────────────────────────── */
function ArticleView({ a, onBack, onSignIn }: { a: Article; onBack: () => void; onSignIn: () => void }) {
  return (
    <div style={{ minHeight: '100vh', background: '#ffffff', color: '#141816', fontFamily: 'Inter, sans-serif', position: 'relative', isolation: 'isolate' }}>

      <style>{BLOG_CSS}</style>
      <SchemaScript a={a} />

      <div style={{ position: 'relative', zIndex: 10 }}>
      {/* Illustrated hero banner */}
      <div style={{ position: 'relative', height: 260, overflow: 'hidden' }}>
        <Illo kind={a.illo} tint={a.tint} />
        <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(to bottom, rgba(10,10,10,0.1), rgba(10,10,10,0.95))' }} />
        <div style={{ position: 'absolute', inset: 0, maxWidth: 720, margin: '0 auto', padding: '0 24px', display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', paddingBottom: 28 }}>
          <button onClick={onBack} style={{ position: 'absolute', top: 24, left: 24, display: 'flex', alignItems: 'center', gap: 6, color: '#fff', background: 'rgba(0,0,0,0.4)', border: '1px solid rgba(255,255,255,0.15)', cursor: 'pointer', fontWeight: 600, fontSize: 13, borderRadius: 10, padding: '8px 14px', backdropFilter: 'blur(8px)' }}>
            <ArrowLeft size={15} /> Kembali ke Blog
          </button>
          <div style={{ animation: 'blogfade .6s cubic-bezier(.22,1,.36,1) both' }}>
            <CategoryBadge cat={a.category} />
            <h1 style={{ fontSize: 'clamp(24px,5vw,34px)', fontWeight: 800, color: '#fff', margin: '14px 0 0', lineHeight: 1.2, letterSpacing: '-0.02em' }}>{a.title}</h1>
          </div>
        </div>
      </div>

      <div style={{ maxWidth: 720, margin: '0 auto', padding: '28px 24px 80px' }}>
        <div style={{ display: 'flex', gap: 16, color: '#4A504C', fontSize: 13, marginBottom: 28, paddingBottom: 24, borderBottom: '1px solid #E6E8E6' }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}><Clock size={14} />{a.readTime}</span>
          <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}><Calendar size={14} />{a.date}</span>
        </div>
        <p style={{ color: '#2E3430', fontSize: 17, lineHeight: 1.7, marginBottom: 36, fontWeight: 500 }}>{a.excerpt}</p>
        {a.sections.map((s, i) => (
          <div key={i} style={{ marginBottom: 30 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
              <span style={{ width: 26, height: 26, flexShrink: 0, borderRadius: 8, background: 'rgba(141,198,63,0.12)', color: INK_GREEN, border: '1px solid rgba(141,198,63,0.3)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, fontWeight: 800 }}>{i + 1}</span>
              <h2 style={{ fontSize: 20, fontWeight: 700, color: '#141816', margin: 0 }}>{s.h}</h2>
            </div>
            <p style={{ color: '#2E3430', lineHeight: 1.78, fontSize: 15, paddingLeft: 36 }}>{s.p}</p>
          </div>
        ))}
        {/* CTA */}
        <div style={{ marginTop: 48, background: 'linear-gradient(135deg,rgba(141,198,63,0.14),rgba(141,198,63,0.04))', border: '1px solid rgba(141,198,63,0.25)', borderRadius: 18, padding: 36, textAlign: 'center' }}>
          <h3 style={{ color: '#141816', fontSize: 22, fontWeight: 800, marginBottom: 8, letterSpacing: '-0.02em' }}>Mau coba menghitung premi?</h3>
          <p style={{ color: '#4A504C', marginBottom: 22, fontSize: 14 }}>Bandingkan penawaran dari perusahaan asuransi berizin OJK, gratis dan tanpa daftar dulu.</p>
          <button onClick={onSignIn} style={{ display: 'inline-flex', alignItems: 'center', gap: 8, background: '#187038', color: '#fff', border: 'none', borderRadius: 12, padding: '13px 30px', fontWeight: 800, fontSize: 15, cursor: 'pointer' }}>
            Hitung Sekarang <ArrowRight size={16} />
          </button>
        </div>
      </div>
      </div>
    </div>
  );
}

/* ── Blog Listing ─────────────────────────────────────────────────────────── */
function FeaturedCard({ a, onSelect }: { a: Article; onSelect: () => void }) {
  return (
    <a href={`/blog/${a.slug}`} onClick={e => { e.preventDefault(); onSelect(); }} className="blog-card blog-featured"
      style={{ cursor: 'pointer', background: '#ffffff', border: '1px solid #E6E8E6', boxShadow: '0 1px 2px rgba(16,24,20,.05), 0 10px 30px -10px rgba(16,24,20,.14)', borderRadius: 20, overflow: 'hidden', textDecoration: 'none', color: 'inherit' }}>
      <div className="blog-featured-illo" style={{ position: 'relative', minHeight: 240, overflow: 'hidden' }}>
        <div className="blog-illo" style={{ position: 'absolute', inset: 0 }}><Illo kind={a.illo} tint={a.tint} /></div>
      </div>
      <div style={{ padding: 32, display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 14 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <CategoryBadge cat={a.category} />
          <span style={{ fontSize: 11, fontWeight: 700, color: INK_GREEN, letterSpacing: 0.5, textTransform: 'uppercase' }}>★ Unggulan</span>
        </div>
        <h2 style={{ fontSize: 'clamp(20px,3vw,26px)', fontWeight: 800, color: '#141816', lineHeight: 1.25, margin: 0, letterSpacing: '-0.02em' }}>{a.title}</h2>
        <p style={{ color: '#4A504C', fontSize: 14.5, lineHeight: 1.65, margin: 0 }}>{a.excerpt}</p>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginTop: 4 }}>
          <span style={{ fontSize: 12, color: '#6B716D', display: 'flex', alignItems: 'center', gap: 5 }}><Clock size={13} />{a.readTime}</span>
          <span style={{ fontSize: 12, color: '#6B716D', display: 'flex', alignItems: 'center', gap: 5 }}><Calendar size={13} />{a.date}</span>
          <span className="blog-readmore" style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 6, color: INK_GREEN, fontWeight: 700, fontSize: 14 }}>
            Baca <ArrowRight size={15} />
          </span>
        </div>
      </div>
    </a>
  );
}

function ArticleCard({ a, onSelect }: { a: Article; onSelect: () => void }) {
  return (
    <a href={`/blog/${a.slug}`} onClick={e => { e.preventDefault(); onSelect(); }} className="blog-card"
      style={{ cursor: 'pointer', background: '#ffffff', border: '1px solid #E6E8E6', boxShadow: '0 1px 2px rgba(16,24,20,.05), 0 10px 30px -10px rgba(16,24,20,.14)', borderRadius: 16, overflow: 'hidden', display: 'flex', flexDirection: 'column', textDecoration: 'none', color: 'inherit' }}>
      <div style={{ position: 'relative', height: 150, overflow: 'hidden' }}>
        <div className="blog-illo" style={{ position: 'absolute', inset: 0 }}><Illo kind={a.illo} tint={a.tint} /></div>
        <div style={{ position: 'absolute', top: 12, left: 12 }}><CategoryBadge cat={a.category} /></div>
      </div>
      <div style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 10, flex: 1 }}>
        <h2 style={{ fontSize: 16.5, fontWeight: 700, color: '#141816', lineHeight: 1.35, margin: 0, letterSpacing: '-0.01em' }}>{a.title}</h2>
        <p style={{ color: '#4A504C', fontSize: 13.5, lineHeight: 1.6, margin: 0, flex: 1 }}>{a.excerpt}</p>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 4, paddingTop: 12, borderTop: '1px solid #E6E8E6' }}>
          <span style={{ fontSize: 12, color: '#6B716D', display: 'flex', alignItems: 'center', gap: 5 }}><Clock size={12} />{a.readTime}</span>
          <span className="blog-readmore" style={{ display: 'flex', alignItems: 'center', gap: 5, color: INK_GREEN, fontSize: 13, fontWeight: 700 }}>
            Baca <ArrowRight size={13} />
          </span>
        </div>
      </div>
    </a>
  );
}

function BlogListing({ onSelect }: { onBack: () => void; onSelect: (slug: string) => void }) {
  const [featured, ...rest] = ARTICLES;
  return (
    <div style={{ minHeight: '100vh', background: 'radial-gradient(60% 420px at 90% 0%, rgba(255,228,140,.5) 0%, rgba(255,228,140,0) 70%), linear-gradient(180deg, #EAF6DA 0px, #F6FBEC 340px, #FFFFFF 640px)', color: '#141816', fontFamily: 'Inter, sans-serif', position: 'relative', isolation: 'isolate', overflow: 'hidden' }}>

      <style>{BLOG_CSS}</style>
      <PaperLeaves set="hero" />
      <div style={{ position: 'relative', zIndex: 10, maxWidth: 1040, margin: '0 auto', padding: '104px 20px 80px' }}>

        {/* Header */}
        <div style={{ marginBottom: 36, maxWidth: 640 }}>
          <span style={{ fontSize: 14, fontWeight: 600, color: INK_GREEN }}>SurePath Journal</span>
          <h1 style={{ fontSize: 'clamp(30px,6vw,42px)', fontWeight: 700, color: '#141816', margin: '8px 0 12px', letterSpacing: '-0.025em', lineHeight: 1.05, fontFamily: 'Sora, Inter, sans-serif' }}>
            Tips dan panduan asuransi yang gampang dipahami.
          </h1>
          <p style={{ color: '#4A504C', fontSize: 16, lineHeight: 1.6 }}>Edukasi, tarif resmi OJK, dan cara klaim — semuanya dijelaskan supaya Anda yakin sebelum memilih.</p>
        </div>

        {/* Featured */}
        <div style={{ marginBottom: 28 }}>
          <FeaturedCard a={featured} onSelect={() => onSelect(featured.slug)} />
        </div>

        {/* Grid */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 20 }}>
          {rest.map(a => (
            <ArticleCard key={a.slug} a={a} onSelect={() => onSelect(a.slug)} />
          ))}
        </div>
      </div>
    </div>
  );
}

/* ── Main Export ──────────────────────────────────────────────────────────── */
// Which article is shown is driven by the URL, never by local state. Selecting an
// article used to call setCurrentSlug, which left the pathname at /blog — so the
// router never re-ran, resolveSeo() never saw the article path, and every article
// was indexed and shared under the listing's title, description and JSON-LD. The
// per-article metadata in src/seo/seo.ts (BLOG_POSTS) was written but unreachable.
const BlogPage: React.FC<Props> = (props) => {
  const { slug, onBack, onSignIn, navigate } = props;
  const article = slug ? ARTICLES.find(a => a.slug === slug) : undefined;
  return (
    <SiteLayout {...props} active="blog">
      {article
        ? <div style={{ paddingTop: 64 }}><ArticleView a={article} onBack={() => navigate('/blog')} onSignIn={onSignIn} /></div>
        : <BlogListing onBack={onBack} onSelect={s => navigate(`/blog/${s}`)} />}
    </SiteLayout>
  );
};

export default BlogPage;
