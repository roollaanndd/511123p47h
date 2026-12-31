// ─────────────────────────────────────────────────────────────────────────────
// SurePath SEO — per-route document head management (v1.54.0)
//
// The app is a client-rendered SPA on a custom pathname router (App.tsx). Before
// this module every route shared index.html's homepage <title>/description/
// canonical/OG — so Google saw 20+ pages of duplicate metadata and no per-page
// keyword targeting. `applyDocumentHead(resolveSeo(pathname))` gives each route a
// unique, crawlable title, meta description, canonical, robots directive, Open
// Graph / Twitter card, and (where useful) a page-level JSON-LD block.
//
// No dependency (no react-helmet) — a few idempotent DOM writes on route change.
// Googlebot renders JS and indexes the resulting DOM, so this is picked up.
// ─────────────────────────────────────────────────────────────────────────────

export const SITE = {
  origin: 'https://myinsurepath.com',
  name: 'SurePath',
  defaultOgImage: 'https://myinsurepath.com/og-banner.png',
  twitter: '@SurePathID',
} as const;

export interface SeoDescriptor {
  title: string;
  description: string;
  /** Path only (leading slash). Canonical is built as origin + path. */
  path: string;
  keywords?: string;
  ogImage?: string;
  /** Default true. When false, emits robots "noindex, follow". */
  index?: boolean;
  ogType?: 'website' | 'article' | 'product';
  /** Optional page-scoped JSON-LD object(s). Injected under a dedicated node. */
  jsonLd?: Record<string, unknown> | Record<string, unknown>[];
}

// ── Static per-route metadata ────────────────────────────────────────────────
// Titles kept in Bahasa Indonesia regardless of UI language — the indexed
// market is Indonesia. Titles target the primary keyword for each page; kept
// under ~60 chars where possible; descriptions under ~160.

// Homepage FAQ. This block used to live in index.html's static @graph, which the
// SPA never tears down on navigation — so /privacy, /product/car and every other
// route carried the homepage's FAQPage alongside their own schema. Keeping it here
// means it renders on '/' only, under the same managed node as every other page's
// JSON-LD. index.html keeps the two genuinely site-wide nodes (Organization,
// WebSite). SurePath is a technology platform, not an insurer or broker, so it
// is described as an Organization only — never InsuranceAgency or FinancialService.
const HOME_FAQ: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    "mainEntity": [
      {
        "@type": "Question",
        "name": "Apa itu SurePath?",
        "acceptedAnswer": {
          "@type": "Answer",
          "text": "SurePath adalah platform teknologi dari PT Ruang Proteksi Indonesia untuk mengajukan asuransi kendaraan bagi perusahaan dan mitra. SurePath bukan perusahaan asuransi dan bukan pialang asuransi; polis diterbitkan dan klaim diputuskan oleh perusahaan asuransi mitra yang berizin dan diawasi OJK."
        }
      },
      {
        "@type": "Question",
        "name": "Bagaimana perusahaan mengasuransikan armada lewat SurePath?",
        "acceptedAnswer": {
          "@type": "Answer",
          "text": "Lewat Portal Perusahaan. Anda memasukkan kendaraan satu per satu atau mengunggah daftar dari Excel, premi tiap unit terhitung dari tarif armada perusahaan Anda, lalu berkas diteruskan ke perusahaan asuransi mitra. Akun Portal Perusahaan dibuka oleh tim SurePath setelah data perusahaan diperiksa."
        }
      },
      {
        "@type": "Question",
        "name": "Berapa premi asuransi kendaraan di SurePath?",
        "acceptedAnswer": {
          "@type": "Answer",
          "text": "Premi mengikuti tarif batas bawah OJK (SEOJK No. 6/SEOJK.05/2017) menurut jenis kendaraan, harga, wilayah (zona 1 sampai 3), dan perlindungan (komprehensif atau TLO). Kalkulator di /kalkulator memberi estimasi; premi akhir ditetapkan perusahaan asuransi."
        }
      },
      {
        "@type": "Question",
        "name": "Apa yang diperiksa AI SurePath?",
        "acceptedAnswer": {
          "@type": "Answer",
          "text": "Pathy membaca foto STNK untuk mengisi data kendaraan, mencocokkan pelat dan nomor rangka di foto dengan STNK, dan menolak foto yang ditandai dibuat AI atau pernah dipakai untuk kendaraan atau klaim lain. Hasilnya ikut di berkas, sedangkan keputusannya tetap di perusahaan asuransi."
        }
      },
      {
        "@type": "Question",
        "name": "Bagaimana cara menjadi mitra SurePath?",
        "acceptedAnswer": {
          "@type": "Answer",
          "text": "Pasang aplikasi SurePath Mitra dari browser, daftar, dan lengkapi data Anda. Akses penuh dibuka setelah data diverifikasi. Besaran komisi terlihat di aplikasi sebelum menjual, dan perusahaan asuransi hanya menerima kode mitra Anda, bukan data pribadi Anda."
        }
      },
      {
        "@type": "Question",
        "name": "Bagaimana perusahaan asuransi bekerja sama dengan SurePath?",
        "acceptedAnswer": {
          "@type": "Answer",
          "text": "Perusahaan asuransi mitra menerima pengajuan di Portal Asuransi, hanya untuk perusahaannya sendiri. Dari sana mereka meninjau data dan foto, meminta foto ulang, menyetujui dan mengunggah e-polis, atau menolak dengan alasan yang tertulis."
        }
      }
    ]
  };

const HOME: SeoDescriptor = {
  title: 'SurePath | Asuransi Kendaraan Armada untuk Perusahaan dan Mitra',
  description:
    'Portal untuk mengajukan asuransi kendaraan armada: premi tiap unit dari tarif OJK, STNK dibaca AI, foto diperiksa, dan polis dari perusahaan asuransi mitra berizin OJK.',
  path: '/',
  ogType: 'website',
  jsonLd: HOME_FAQ,
};

const breadcrumb = (items: { name: string; path: string }[]): Record<string, unknown> => ({
  '@context': 'https://schema.org',
  '@type': 'BreadcrumbList',
  itemListElement: items.map((it, i) => ({
    '@type': 'ListItem',
    position: i + 1,
    name: it.name,
    item: `${SITE.origin}${it.path}`,
  })),
});

const service = (name: string, description: string): Record<string, unknown> => ({
  '@context': 'https://schema.org',
  '@type': 'Service',
  serviceType: name,
  provider: { '@type': 'Organization', name: 'SurePath', url: SITE.origin },
  areaServed: { '@type': 'Country', name: 'Indonesia' },
  name,
  description,
});

// Product detail pages (/product/:slug)
const PRODUCTS: Record<string, SeoDescriptor> = {
  car: {
    path: '/product/car',
    ogType: 'product',
    title: 'Asuransi Mobil All Risk & TLO Online | Premi Tarif OJK — SurePath',
    description:
      'Asuransi mobil All Risk & TLO dengan premi resmi OJK. Polis dari asuransi mitra berizin OJK, klaim lewat foto HP, perluasan banjir & gempa. Hitung premi & beli online.',
    keywords: 'asuransi mobil, asuransi mobil all risk, asuransi mobil tlo, premi asuransi mobil, klaim asuransi mobil, asuransi kendaraan',
    jsonLd: [
      service('Asuransi Mobil All Risk & TLO', 'Perlindungan kendaraan bermotor dari perusahaan asuransi mitra berizin OJK — tabrakan, kehilangan, dan perluasan banjir atau gempa, dengan pengajuan klaim lewat aplikasi.'),
      breadcrumb([{ name: 'Beranda', path: '/' }, { name: 'Produk', path: '/products' }, { name: 'Asuransi Mobil', path: '/product/car' }]),
    ],
  },
  travel: {
    path: '/product/travel',
    index: false,
    ogType: 'product',
    title: 'Asuransi Perjalanan — Domestik & Internasional (Segera Hadir) | SurePath',
    description:
      'Asuransi perjalanan domestik & internasional yang sedang disiapkan bersama asuransi mitra berizin OJK: darurat medis, delay pesawat, bagasi & pembatalan trip. Daftar minat.',
    keywords: 'asuransi perjalanan, travel insurance indonesia, asuransi trip, asuransi perjalanan internasional',
    jsonLd: [
      service('Asuransi Perjalanan', 'Rencana produk proteksi perjalanan domestik dan internasional: darurat medis, keterlambatan penerbangan, kehilangan bagasi, dan pembatalan trip. Sedang disiapkan bersama mitra asuransi berizin OJK.'),
      breadcrumb([{ name: 'Beranda', path: '/' }, { name: 'Produk', path: '/products' }, { name: 'Asuransi Perjalanan', path: '/product/travel' }]),
    ],
  },
  pa: {
    path: '/product/pa',
    index: false,
    ogType: 'product',
    title: 'Asuransi Kecelakaan Diri (PA) — Segera Hadir | SurePath',
    description:
      'Asuransi Kecelakaan Diri (Personal Accident) yang sedang disiapkan bersama asuransi mitra berizin OJK: santunan meninggal, cacat tetap & biaya medis akibat kecelakaan. Daftar minat.',
    keywords: 'asuransi kecelakaan diri, personal accident, asuransi PA, santunan kecelakaan',
    jsonLd: [
      service('Asuransi Kecelakaan Diri (Personal Accident)', 'Rencana produk santunan meninggal dunia, cacat tetap total/sebagian, dan biaya perawatan medis akibat kecelakaan. Sedang disiapkan bersama mitra asuransi berizin OJK.'),
      breadcrumb([{ name: 'Beranda', path: '/' }, { name: 'Produk', path: '/products' }, { name: 'Asuransi Kecelakaan Diri', path: '/product/pa' }]),
    ],
  },
  property: {
    path: '/product/property',
    index: false,
    ogType: 'product',
    title: 'Proteksi Barang & Gadget — Segera Hadir | SurePath',
    description:
      'Proteksi barang & gadget yang sedang disiapkan bersama asuransi mitra berizin OJK: kerusakan fisik, cairan, pencurian & komponen internal. Daftar minat.',
    keywords: 'asuransi properti, asuransi rumah, asuransi gadget, asuransi barang, proteksi properti',
    jsonLd: [
      service('Asuransi Properti & Barang', 'Rencana produk perlindungan barang dan gadget dari kerusakan fisik, cairan, pencurian, dan kerusakan komponen internal. Sedang disiapkan bersama mitra asuransi berizin OJK.'),
      breadcrumb([{ name: 'Beranda', path: '/' }, { name: 'Produk', path: '/products' }, { name: 'Asuransi Properti', path: '/product/property' }]),
    ],
  },
  health: {
    path: '/product/health',
    index: false,
    ogType: 'product',
    title: 'Asuransi Kesehatan Keluarga — Segera Hadir | SurePath',
    description:
      'Asuransi kesehatan keluarga yang sedang disiapkan bersama asuransi mitra berizin OJK: rawat inap, rawat jalan & gawat darurat. Daftar minat.',
    keywords: 'asuransi kesehatan, asuransi kesehatan keluarga, asuransi rawat inap, asuransi rawat jalan',
    jsonLd: [
      service('Asuransi Kesehatan Keluarga', 'Rencana produk perlindungan kesehatan keluarga: rawat inap, rawat jalan, dan gawat darurat. Sedang disiapkan bersama mitra asuransi berizin OJK.'),
      breadcrumb([{ name: 'Beranda', path: '/' }, { name: 'Produk', path: '/products' }, { name: 'Asuransi Kesehatan', path: '/product/health' }]),
    ],
  },
  climate: {
    path: '/product/climate',
    index: false,
    ogType: 'product',
    title: 'Asuransi Iklim & Banjir (Climate Shield) — Segera Hadir | SurePath',
    description:
      'Climate Shield: proteksi iklim parametrik untuk banjir, angin kencang & cuaca ekstrem — untuk rumah, UMKM, pertanian & bisnis. Dalam pengembangan, daftar minat gratis.',
    keywords: 'asuransi banjir, asuransi iklim, asuransi cuaca ekstrem, asuransi parametrik, proteksi banjir rumah, asuransi bencana alam',
    jsonLd: [
      service('Proteksi Iklim (Climate Shield)', 'Rencana produk proteksi iklim parametrik untuk risiko banjir, angin kencang, dan cuaca ekstrem di Indonesia. Dalam tahap pengembangan bersama mitra asuransi berizin OJK.'),
      breadcrumb([{ name: 'Beranda', path: '/' }, { name: 'Produk', path: '/products' }, { name: 'Proteksi Iklim', path: '/product/climate' }]),
    ],
  },
};

// Blog posts (/blog/:slug) — mirrors src/pages/BlogPage.tsx post list.
const BLOG_POSTS: Record<string, { title: string; description: string; date: string; updated?: string }> = {
  'asuransi-all-risk-vs-tlo': {
    title: 'Asuransi All Risk vs TLO: Pilih yang Mana? | SurePath',
    description: 'Bingung memilih All Risk atau TLO? Ini perbedaan dan tarif OJK-nya, supaya Anda bisa memilih perlindungan mobil yang pas.',
    date: '2025-05-28',
  },
  'cara-klaim-asuransi-mobil': {
    title: 'Cara Klaim Asuransi Mobil yang Cepat dan Mudah | SurePath',
    description: 'Tujuh langkah klaim asuransi mobil dan dokumen yang perlu disiapkan supaya prosesnya lancar.',
    date: '2025-05-20',
  },
  'premi-asuransi-mobil-2025': {
    title: 'Berapa Premi Asuransi Mobil 2025? Panduan Tarif OJK | SurePath',
    description: 'OJK menetapkan batas tarif premi menurut harga mobil dan wilayah (zona 1 sampai 3). Ini rentang tarifnya dan cara menghitung estimasi premi.',
    date: '2025-05-12',
  },
  'cara-daftar-mitra-asuransi': {
    title: 'Cara Daftar Jadi Mitra Asuransi — Panduan Lengkap | SurePath',
    description: 'Cara mendaftar sebagai mitra SurePath untuk menawarkan asuransi kendaraan dari HP, tanpa biaya pendaftaran.',
    date: '2025-05-05',
  },
  'manfaat-asuransi-perjalanan': {
    title: 'Manfaat Asuransi Perjalanan yang Perlu Anda Tahu | SurePath',
    description: 'Perjalanan bisa berubah mendadak. Ini manfaat asuransi perjalanan dan hal yang perlu diperhatikan sebelum membelinya.',
    date: '2025-04-28',
  },
};

// Simple marketing pages keyed by exact path.
const PAGES: Record<string, SeoDescriptor> = {
  '/perusahaan': {
    path: '/perusahaan',
    title: 'Asuransi Kendaraan Armada untuk Perusahaan | SurePath',
    description:
      'Untuk bank, fintech, perusahaan pembiayaan, dan pemilik armada: premi tiap kendaraan dari tarif OJK saat Anda mengisi, impor armada dari Excel, STNK dibaca AI, foto diperiksa, dan polis dari perusahaan asuransi mitra.',
    keywords: 'asuransi armada, asuransi kendaraan perusahaan, asuransi kendaraan leasing, asuransi kendaraan pembiayaan, asuransi fleet, asuransi mobil perusahaan, asuransi alat berat',
    jsonLd: breadcrumb([{ name: 'Beranda', path: '/' }, { name: 'Untuk Perusahaan', path: '/perusahaan' }]),
  },
  '/products': {
    path: '/products',
    title: 'Produk Asuransi Online — Kendaraan & Produk Segera Hadir | SurePath',
    description:
      'Produk asuransi dari perusahaan asuransi mitra berizin OJK di SurePath: kendaraan (All Risk & TLO) bisa dibeli sekarang; perjalanan, kecelakaan diri, gadget, kesehatan & iklim segera hadir.',
    keywords: 'produk asuransi, asuransi online, beli asuransi, jenis asuransi',
    jsonLd: breadcrumb([{ name: 'Beranda', path: '/' }, { name: 'Produk Asuransi', path: '/products' }]),
  },
  '/ai': {
    path: '/ai',
    title: 'Teknologi AI SurePath — Cara Kami Memakai AI di Asuransi',
    description:
      'Bagaimana SurePath memakai AI: membaca STNK dari foto, menilai foto survei kendaraan dengan aturan tetap, mencari foto klaim yang dipakai ulang, dan Pathy. Keputusan tetap di perusahaan asuransi.',
    keywords: 'asuransi AI, teknologi asuransi, insurtech indonesia, klaim asuransi AI, OCR STNK',
    jsonLd: breadcrumb([{ name: 'Beranda', path: '/' }, { name: 'Teknologi AI', path: '/ai' }]),
  },
  '/how-it-works': {
    path: '/how-it-works',
    title: 'Cara Kerja SurePath — Dari Pengajuan sampai Polis',
    description:
      'Cara kerja SurePath untuk perusahaan, mitra, dan perusahaan asuransi: ajukan dengan foto STNK atau file armada, SurePath dan Pathy memeriksa, perusahaan asuransi memutuskan.',
    keywords: 'cara kerja surepath, cara mengajukan asuransi kendaraan, asuransi armada online',
    jsonLd: breadcrumb([{ name: 'Beranda', path: '/' }, { name: 'Cara Kerja', path: '/how-it-works' }]),
  },
  '/kalkulator': {
    path: '/kalkulator',
    title: 'Kalkulator Premi Asuransi Mobil — Tarif OJK 2025 | SurePath',
    description:
      'Hitung estimasi premi asuransi mobil sesuai tarif resmi OJK (SEOJK 6/2017). Masukkan jenis kendaraan, tahun & wilayah untuk cek harga All Risk atau TLO gratis.',
    keywords: 'kalkulator asuransi mobil, hitung premi asuransi, premi asuransi mobil, tarif OJK asuransi',
    jsonLd: breadcrumb([{ name: 'Beranda', path: '/' }, { name: 'Kalkulator Premi', path: '/kalkulator' }]),
  },
  '/about': {
    path: '/about',
    title: 'Tentang SurePath — Platform Teknologi Asuransi Kendaraan',
    description:
      'SurePath (PT Ruang Proteksi Indonesia) adalah platform teknologi untuk mengajukan asuransi kendaraan dari perusahaan asuransi berizin OJK, bagi perusahaan dan mitra.',
    keywords: 'tentang surepath, PT Ruang Proteksi Indonesia, platform beli asuransi online',
    jsonLd: breadcrumb([{ name: 'Beranda', path: '/' }, { name: 'Tentang Kami', path: '/about' }]),
  },
  '/contact': {
    path: '/contact',
    title: 'Kontak SurePath — Hubungi Layanan Pelanggan Asuransi',
    description:
      'Hubungi tim SurePath untuk pertanyaan seputar asuransi, klaim, atau kemitraan agen. Layanan pelanggan siap membantu lewat email dan formulir kontak.',
    keywords: 'kontak asuransi, hubungi surepath, customer service asuransi',
    jsonLd: breadcrumb([{ name: 'Beranda', path: '/' }, { name: 'Kontak', path: '/contact' }]),
  },
  '/agents': {
    path: '/agents',
    title: 'Daftar Jadi Mitra Agen Asuransi Online | SurePath',
    description:
      'Jadi mitra agen SurePath gratis. Jual polis dari asuransi mitra berizin OJK lewat aplikasi, dengan komisi per polis yang terlihat sebelum menjual.',
    keywords: 'agen asuransi, daftar agen asuransi, mitra asuransi, komisi agen asuransi, jual asuransi online',
    jsonLd: breadcrumb([{ name: 'Beranda', path: '/' }, { name: 'Mitra Agen', path: '/agents' }]),
  },
  '/partnership': {
    path: '/partnership',
    title: 'Untuk Perusahaan Asuransi — Portal Asuransi | SurePath',
    description:
      'Perusahaan asuransi mitra menerima pengajuan kendaraan yang datanya lengkap dan fotonya sudah diperiksa, lalu menyetujui, mengunggah e-polis, atau menolak dengan alasan di Portal Asuransi.',
    keywords: 'kerja sama asuransi, portal asuransi, distribusi asuransi kendaraan, insurtech indonesia',
    jsonLd: breadcrumb([{ name: 'Beranda', path: '/' }, { name: 'Untuk Perusahaan Asuransi', path: '/partnership' }]),
  },
  '/blog': {
    path: '/blog',
    title: 'Blog SurePath — Tips, Panduan & Info Tarif Asuransi',
    description:
      'Artikel dan panduan seputar asuransi: All Risk vs TLO, cara klaim, tarif premi OJK 2025, tips jadi agen, dan manfaat asuransi perjalanan. Belajar di blog SurePath.',
    keywords: 'blog asuransi, tips asuransi, info asuransi mobil, panduan asuransi',
    jsonLd: breadcrumb([{ name: 'Beranda', path: '/' }, { name: 'Blog', path: '/blog' }]),
  },
  '/careers': {
    path: '/careers',
    title: 'Karier di SurePath',
    description:
      'Belum ada lowongan terbuka di SurePath. Kirim CV ke halo@myinsurepath.com bila Anda ingin dikabari.',
    index: false,
    jsonLd: breadcrumb([{ name: 'Beranda', path: '/' }, { name: 'Karier', path: '/careers' }]),
  },
  '/privacy': {
    path: '/privacy',
    title: 'Kebijakan Privasi | SurePath',
    description: 'Kebijakan privasi SurePath — bagaimana kami mengumpulkan, menggunakan, dan melindungi data pribadi Anda sesuai peraturan yang berlaku di Indonesia.',
  },
  '/terms': {
    path: '/terms',
    title: 'Syarat & Ketentuan | SurePath',
    description: 'Syarat dan ketentuan penggunaan platform SurePath. Baca ketentuan layanan kami sebelum menggunakan aplikasi.',
  },
  '/security': {
    path: '/security',
    title: 'Keamanan Data & Sistem | SurePath',
    description: 'Bagaimana SurePath menjaga keamanan data dan transaksi Anda: koneksi terenkripsi, pembayaran lewat penyedia bersertifikat PCI-DSS, dan akses data yang diperiksa di server.',
  },
  '/cookie': {
    path: '/cookie',
    title: 'Kebijakan Cookie | SurePath',
    description: 'Kebijakan cookie SurePath: cookie yang dibutuhkan aplikasi, cookie analitik yang hanya dipasang dengan izin Anda, dan cara mengubah pilihan.',
  },
  '/refund': {
    path: '/refund',
    title: 'Pembatalan & Pengembalian Dana | SurePath',
    description: 'Kapan premi asuransi yang dibeli lewat SurePath bisa dikembalikan, cara mengajukan pembatalan, dan berapa lama prosesnya.',
  },
};

// ── Route inventory (sitemap source of truth) ────────────────────────────────
// public/sitemap.xml used to be hand-written, so it drifted from the routes in
// App.tsx and the descriptors above every time a page was added. scripts/
// generate-sitemap.mjs renders it from this list instead, which means a page
// cannot have metadata here and be missing from the sitemap.
//
// changefreq/priority are deliberately omitted — Google ignores both.
export interface SitemapEntry { path: string; lastmod: string }

/** Every indexable public URL, in crawl-priority order. */
export function indexablePaths(): SitemapEntry[] {
  const SITE_LASTMOD = '2026-12-31';
  const entries: SitemapEntry[] = [{ path: '/', lastmod: SITE_LASTMOD }];

  for (const key of ['/perusahaan', '/agents', '/partnership', '/ai', '/how-it-works', '/products', '/kalkulator'] as const) {
    entries.push({ path: PAGES[key].path, lastmod: SITE_LASTMOD });
  }
  // Produk yang masih "Segera hadir" tidak dimasukkan: halamannya tetap bisa
  // dibuka, tetapi isinya belum bisa dipakai, jadi tidak diminta diindeks.
  for (const slug of Object.keys(PRODUCTS)) {
    if (PRODUCTS[slug].index === false) continue;
    entries.push({ path: PRODUCTS[slug].path, lastmod: SITE_LASTMOD });
  }
  for (const key of ['/blog'] as const) {
    entries.push({ path: PAGES[key].path, lastmod: SITE_LASTMOD });
  }
  for (const [slug, post] of Object.entries(BLOG_POSTS)) {
    entries.push({ path: `/blog/${slug}`, lastmod: post.updated ?? post.date });
  }
  for (const key of ['/about', '/contact', '/privacy', '/terms', '/security', '/cookie', '/refund'] as const) {
    entries.push({ path: PAGES[key].path, lastmod: SITE_LASTMOD });
  }
  return entries;
}

// App/portal routes and private token pages — must NOT be indexed.
function noindexDescriptor(path: string): SeoDescriptor {
  return {
    path,
    index: false,
    title: 'SurePath — Platform Beli Asuransi Online',
    description: 'Platform teknologi untuk membeli asuransi online dari perusahaan asuransi mitra berizin OJK.',
  };
}

const NOINDEX_PREFIXES = [
  '/login', '/custapp', '/agapps', '/operatorapp', '/insurerapp', '/insurer-portal',
  '/admin', '/select-app', '/review/', '/q/', '/polis/', '/sppa/', '/payment', '/berhenti-langganan',
];

/** Resolve the SEO descriptor for a given pathname. Trailing slashes and an
 *  empty path are normalised here, not at the call site. */
export function resolveSeo(rawPathname: string): SeoDescriptor {
  const pathname = rawPathname.replace(/\/+$/, '') || '/';
  if (pathname === '/') return HOME;

  const productMatch = pathname.match(/^\/product\/(car|travel|pa|property|health|climate)$/);
  if (productMatch) return PRODUCTS[productMatch[1]];

  const blogMatch = pathname.match(/^\/blog\/([a-z0-9-]+)$/);
  if (blogMatch) {
    const post = BLOG_POSTS[blogMatch[1]];
    if (post) {
      return {
        path: pathname,
        title: post.title,
        description: post.description,
        ogType: 'article',
        jsonLd: [
          {
            '@context': 'https://schema.org',
            '@type': 'Article',
            headline: post.title.replace(/ \| SurePath$/, ''),
            description: post.description,
            datePublished: post.date,
            dateModified: post.updated ?? post.date,
            image: [SITE.defaultOgImage],
            inLanguage: 'id-ID',
            author: { '@type': 'Organization', name: 'SurePath' },
            publisher: { '@type': 'Organization', name: 'SurePath', logo: { '@type': 'ImageObject', url: `${SITE.origin}/logo.png` } },
            mainEntityOfPage: `${SITE.origin}${pathname}`,
          },
          breadcrumb([{ name: 'Beranda', path: '/' }, { name: 'Blog', path: '/blog' }, { name: post.title.replace(/ \| SurePath$/, ''), path: pathname }]),
        ],
      };
    }
    // Unknown blog slug — index the listing signal but keep generic.
    return { ...PAGES['/blog'], path: pathname };
  }

  if (PAGES[pathname]) return PAGES[pathname];

  if (NOINDEX_PREFIXES.some(p => pathname === p || pathname.startsWith(p))) {
    return noindexDescriptor(pathname);
  }

  // Unknown path — do not let a soft-404 shell get indexed under homepage meta.
  return noindexDescriptor(pathname);
}

// ── Head tags, as data ───────────────────────────────────────────────────────
//
// What tags a page gets is defined once, here, as a list. Two consumers render
// that list: applyDocumentHead() below writes it into the live DOM, and
// scripts/prerender.mjs writes it into static HTML at build time. Keeping it
// declarative is the whole point — a prerenderer that rebuilt this list in its
// own code would be a second source of truth, and the two would drift the way
// the hand-written sitemap drifted from the route list.

export type HeadTag =
  | { kind: 'title'; text: string }
  | { kind: 'meta'; attr: 'name' | 'property'; key: string; content: string }
  | { kind: 'link'; rel: string; href: string; hreflang?: string }
  | { kind: 'jsonLd'; json: string };

/** The canonical URL for a descriptor. Trailing slashes are already normalised
 *  by resolveSeo(), but a descriptor can also be built by hand. */
export function canonicalFor(d: SeoDescriptor): string {
  return `${SITE.origin}${d.path === '/' ? '/' : d.path.replace(/\/$/, '')}`;
}

/** Escape a JSON string for embedding inside a <script> element.
 *
 *  Escaping only `<` closes the obvious hole (`</script>`) and leaves two more.
 *  `<` and `>` together are what matter for `<!--` and `<script`, which end
 *  script content in the HTML parser even without a closing tag; U+2028 and
 *  U+2029 are valid in JSON strings but are line terminators in JavaScript, so
 *  a parser reading the block as a script sees a broken literal. `&` is escaped
 *  so the text cannot be reinterpreted through an HTML entity. The result is
 *  still valid JSON — these are all \\uXXXX escapes, which JSON.parse accepts.
 */
function escapeJsonForScript(json: string): string {
  return json
    .replace(/&/g, '\\u0026')
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

/** Every head tag a page needs, in document order. */
export function headTags(d: SeoDescriptor): HeadTag[] {
  const canonical = canonicalFor(d);
  const ogImage = d.ogImage ?? SITE.defaultOgImage;
  const indexable = d.index !== false;

  const tags: HeadTag[] = [
    { kind: 'title', text: d.title },
    { kind: 'meta', attr: 'name', key: 'description', content: d.description },
  ];

  if (d.keywords) {
    tags.push({ kind: 'meta', attr: 'name', key: 'keywords', content: d.keywords });
  }

  tags.push({
    kind: 'meta',
    attr: 'name',
    key: 'robots',
    content: indexable
      ? 'index, follow, max-snippet:-1, max-image-preview:large, max-video-preview:-1'
      : 'noindex, follow',
  });

  tags.push({ kind: 'link', rel: 'canonical', href: canonical });
  // The site serves one Indonesian URL set (the EN toggle is client-side, no
  // /en/ URLs), so each page's only alternate is itself.
  tags.push({ kind: 'link', rel: 'alternate', href: canonical, hreflang: 'id' });
  tags.push({ kind: 'link', rel: 'alternate', href: canonical, hreflang: 'x-default' });

  // Open Graph
  tags.push({ kind: 'meta', attr: 'property', key: 'og:title', content: d.title });
  tags.push({ kind: 'meta', attr: 'property', key: 'og:description', content: d.description });
  tags.push({ kind: 'meta', attr: 'property', key: 'og:url', content: canonical });
  tags.push({ kind: 'meta', attr: 'property', key: 'og:type', content: d.ogType ?? 'website' });
  tags.push({ kind: 'meta', attr: 'property', key: 'og:image', content: ogImage });

  // Twitter
  tags.push({ kind: 'meta', attr: 'name', key: 'twitter:title', content: d.title });
  tags.push({ kind: 'meta', attr: 'name', key: 'twitter:description', content: d.description });
  tags.push({ kind: 'meta', attr: 'name', key: 'twitter:image', content: ogImage });

  if (d.jsonLd) {
    tags.push({ kind: 'jsonLd', json: escapeJsonForScript(JSON.stringify(d.jsonLd)) });
  }

  return tags;
}

// ── DOM applier ──────────────────────────────────────────────────────────────


function upsertMeta(attr: 'name' | 'property', key: string, content: string): void {
  let el = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function upsertLink(rel: string, href: string, hreflang?: string): void {
  const selector = hreflang
    ? `link[rel="${rel}"][hreflang="${hreflang}"]`
    : `link[rel="${rel}"]:not([hreflang])`;
  let el = document.head.querySelector<HTMLLinkElement>(selector);
  if (!el) {
    el = document.createElement('link');
    el.setAttribute('rel', rel);
    if (hreflang) el.setAttribute('hreflang', hreflang);
    document.head.appendChild(el);
  }
  el.setAttribute('href', href);
}

const PAGE_JSONLD_ID = 'sp-page-jsonld';

/** Apply a descriptor to the live document head. Idempotent per route change. */
export function applyDocumentHead(d: SeoDescriptor): void {
  if (typeof document === 'undefined') return;

  // The page JSON-LD node is replaced wholesale rather than upserted: a route
  // with no JSON-LD must not inherit the previous route's.
  document.getElementById(PAGE_JSONLD_ID)?.remove();

  for (const tag of headTags(d)) {
    switch (tag.kind) {
      case 'title':
        document.title = tag.text;
        break;
      case 'meta':
        upsertMeta(tag.attr, tag.key, tag.content);
        break;
      case 'link':
        upsertLink(tag.rel, tag.href, tag.hreflang);
        break;
      case 'jsonLd': {
        const script = document.createElement('script');
        script.type = 'application/ld+json';
        script.id = PAGE_JSONLD_ID;
        // Already escaped by headTags().
        script.textContent = tag.json;
        document.head.appendChild(script);
        break;
      }
    }
  }
}
