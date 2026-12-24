// Bilingual content for product detail pages (/product/:slug).
// Loc tuple = [Bahasa Indonesia, English]. Resolved at render time via lang.

export type Loc = readonly [id: string, en: string];

export interface ProductContent {
  name: Loc;
  tagline: Loc;
  color: string;
  description: Loc;
  features: Loc[];
  coverageItems: { title: Loc; desc: Loc }[];
  startingPrice: Loc;
  highlights: Loc[];
  /** Pre-launch product: renders a "Segera Hadir" badge and a waitlist CTA
   *  instead of a purchase CTA, plus a mandatory disclaimer block. */
  comingSoon?: boolean;
  /** Target segments, rendered as an extra section above Coverage. */
  segments?: { title: Loc; desc: Loc }[];
  /** Shown verbatim under the CTA when comingSoon is set. */
  disclaimer?: Loc;
}

export const PRODUCT_CONTENT: Record<string, ProductContent> = {
  car: {
    name: ['Asuransi Kendaraan', 'Car Insurance'],
    tagline: ['Komprehensif & TLO', 'Comprehensive & TLO'],
    color: '#22c55e',
    description: [
      'Perlindungan menyeluruh untuk kendaraan Anda dari berbagai risiko — dari goresan ringan hingga kecelakaan besar. Dengan teknologi AI SurePath, klaim bisa diajukan hanya dengan foto dari HP Anda.',
      'Complete protection for your vehicle against every risk — from light scratches to major accidents. With SurePath AI technology, you can file a claim using just a photo from your phone.',
    ],
    features: [
      ['Ajukan klaim lewat aplikasi dengan foto kerusakan dari HP', 'Submit claims in the app with damage photos from your phone'],
      ['Perbaikan di bengkel rekanan perusahaan asuransi penerbit polis', 'Repairs at workshops partnered with the insurer that issues your policy'],
      ['AI membantu memeriksa foto dan memperkirakan kerusakan; keputusan klaim tetap di perusahaan asuransi', 'AI helps check photos and estimate damage; the claim decision stays with the insurer'],
      ['Perluasan banjir, gempa, dan risiko alam lainnya bisa ditambahkan', 'Flood, earthquake, and other natural-risk extensions can be added'],
    ],
    coverageItems: [
      { title: ['Komprehensif (All Risk)', 'Comprehensive (All Risk)'], desc: ['Kerusakan akibat tabrakan, terbalik, tergelincir, perbuatan jahat, dan kebakaran', 'Damage from collision, rollover, skidding, malicious acts, and fire'] },
      { title: ['Total Loss Only (TLO)', 'Total Loss Only (TLO)'], desc: ['Ganti rugi bila kendaraan hilang atau rusak parah (≥75% dari nilai pasar)', 'Compensation when the vehicle is lost or severely damaged (≥75% of market value)'] },
      { title: ['Pencurian Kendaraan', 'Vehicle Theft'], desc: ['Kehilangan akibat pencurian atau percobaan pencurian yang disertai laporan polisi', 'Loss from theft or attempted theft accompanied by a police report'] },
      { title: ['Tanggung Jawab Pihak Ketiga', 'Third-Party Liability'], desc: ['Kerugian material/fisik yang diderita pihak ketiga akibat kendaraan Anda', 'Material or physical loss suffered by third parties caused by your vehicle'] },
    ],
    startingPrice: ['Rp 500.000/tahun', 'Rp 500,000/year'],
    highlights: [['Klaim lewat HP', 'Claim by Phone'], ['Asuransi Mitra Berizin OJK', 'OJK-Licensed Insurers'], ['Dibantu AI', 'AI-Assisted']],
  },

  travel: {
    name: ['Asuransi Perjalanan', 'Travel Insurance'],
    tagline: ['Dalam & Luar Negeri', 'Domestic & International'],
    color: '#1f8f80',
    comingSoon: true,
    description: [
      'Nikmati setiap perjalanan dengan tenang — dari perjalanan bisnis internasional hingga wisata keluarga dalam negeri. Asuransi Perjalanan yang sedang kami siapkan bersama perusahaan asuransi mitra melindungi dari keterlambatan pesawat hingga darurat medis.',
      'Enjoy every trip with peace of mind — from international business travel to domestic family holidays. The Travel insurance we are preparing with partner insurers covers flight delays through to medical emergencies.',
    ],
    features: [
      ['Perlindungan biaya medis darurat selama perjalanan', 'Emergency medical cover while you travel'],
      ['Perlindungan untuk keterlambatan penerbangan sesuai ketentuan polis', 'Cover for flight delays under the policy terms'],
      ['Evakuasi medis bila diperlukan, sesuai ketentuan polis', 'Medical evacuation when needed, under the policy terms'],
      ['Perlindungan bagasi hilang, tertunda, atau rusak', 'Cover for lost, delayed, or damaged baggage'],
      ['Pembatalan perjalanan akibat force majeure', 'Trip cancellation due to force majeure'],
    ],
    coverageItems: [
      { title: ['Darurat Medis', 'Medical Emergency'], desc: ['Biaya rumah sakit, dokter, dan perawatan medis darurat selama perjalanan', 'Hospital, doctor, and emergency medical costs during your trip'] },
      { title: ['Keterlambatan Penerbangan', 'Flight Delay'], desc: ['Santunan bila penerbangan tertunda melewati batas waktu yang tertulis di polis', 'A benefit when a flight is delayed beyond the time stated in the policy'] },
      { title: ['Kehilangan Bagasi', 'Lost Baggage'], desc: ['Penggantian barang berharga yang hilang atau rusak akibat maskapai', 'Reimbursement for valuables lost or damaged by the airline'] },
      { title: ['Pembatalan Perjalanan', 'Trip Cancellation'], desc: ['Pengembalian biaya tiket dan akomodasi akibat pembatalan mendadak', 'Refund of ticket and accommodation costs due to sudden cancellation'] },
    ],
    startingPrice: ['Belum tersedia', 'Not yet available'],
    highlights: [['Segera Hadir', 'Coming Soon'], ['Domestik & Internasional', 'Domestic & International'], ['Asuransi Mitra Berizin OJK', 'OJK-Licensed Insurers']],
    disclaimer: [
      'Asuransi Perjalanan masih kami siapkan bersama perusahaan asuransi mitra berizin OJK dan belum dapat dibeli. Manfaat, ketentuan, dan premi di halaman ini bersifat gambaran umum, dapat berubah, dan belum mengikat; yang berlaku nanti adalah polis dari perusahaan asuransi penerbit. Dengan mendaftar minat, Anda hanya akan kami hubungi saat produk tersedia, tanpa biaya dan tanpa kewajiban apa pun.',
      'Travel insurance is still being prepared with OJK-licensed partner insurers and cannot be purchased yet. The benefits, terms, and premiums on this page are a general outline, subject to change, and not binding; what applies later is the policy issued by the insurer. By joining the waitlist you will only be contacted once the product is available, at no cost and with no obligation.',
    ],
  },

  pa: {
    name: ['Kecelakaan Diri', 'Personal Accident'],
    tagline: ['Personal Accident', 'Personal Accident'],
    color: '#a855f7',
    comingSoon: true,
    description: [
      'Kecelakaan bisa terjadi kapan saja dan di mana saja. Asuransi Kecelakaan Diri yang sedang kami siapkan bersama perusahaan asuransi mitra memberikan santunan untuk Anda dan keluarga, agar kehidupan tetap berjalan meski menghadapi kejadian tak terduga.',
      'Accidents can happen anytime, anywhere. The Personal Accident cover we are preparing with partner insurers pays benefits to you and your family, so life can go on even in the face of the unexpected.',
    ],
    features: [
      ['Pendaftaran online singkat, cukup dari HP tanpa dokumen fisik', 'A short online sign-up, straight from your phone with no physical paperwork'],
      ['Santunan meninggal dunia akibat kecelakaan', 'Death benefit due to an accident'],
      ['Penggantian biaya perawatan medis akibat kecelakaan', 'Reimbursement of medical treatment costs from accidents'],
      ['Santunan cacat tetap total maupun sebagian', 'Benefits for total or partial permanent disability'],
      ['Perlindungan 24 jam sesuai wilayah yang tertulis di polis', '24-hour cover within the territory stated in the policy'],
    ],
    coverageItems: [
      { title: ['Meninggal Dunia', 'Death'], desc: ['Santunan penuh kepada ahli waris bila tertanggung meninggal akibat kecelakaan', 'Full benefit to beneficiaries if the insured dies from an accident'] },
      { title: ['Cacat Tetap Total', 'Total Permanent Disability'], desc: ['Santunan 100% uang pertanggungan bila mengalami cacat permanen total', '100% of the sum insured for total permanent disability'] },
      { title: ['Cacat Tetap Sebagian', 'Partial Permanent Disability'], desc: ['Santunan proporsional sesuai tabel manfaat yang tertera pada polis', 'Proportional benefit according to the benefit table stated in the policy'] },
      { title: ['Biaya Perawatan Medis', 'Medical Treatment Costs'], desc: ['Penggantian biaya rumah sakit dan tindakan medis akibat kecelakaan', 'Reimbursement of hospital and medical treatment costs from accidents'] },
    ],
    startingPrice: ['Belum tersedia', 'Not yet available'],
    highlights: [['Segera Hadir', 'Coming Soon'], ['Daftar Online', 'Online Sign-Up'], ['Asuransi Mitra Berizin OJK', 'OJK-Licensed Insurers']],
    disclaimer: [
      'Asuransi Kecelakaan Diri masih kami siapkan bersama perusahaan asuransi mitra berizin OJK dan belum dapat dibeli. Manfaat, ketentuan, dan premi di halaman ini bersifat gambaran umum, dapat berubah, dan belum mengikat; yang berlaku nanti adalah polis dari perusahaan asuransi penerbit. Dengan mendaftar minat, Anda hanya akan kami hubungi saat produk tersedia, tanpa biaya dan tanpa kewajiban apa pun.',
      'Personal Accident insurance is still being prepared with OJK-licensed partner insurers and cannot be purchased yet. The benefits, terms, and premiums on this page are a general outline, subject to change, and not binding; what applies later is the policy issued by the insurer. By joining the waitlist you will only be contacted once the product is available, at no cost and with no obligation.',
    ],
  },

  property: {
    name: ['Proteksi Barang', 'Property Protection'],
    tagline: ['Gadget & Elektronik', 'Gadget & Electronics'],
    color: '#f59e0b',
    comingSoon: true,
    description: [
      'Dari smartphone mahal hingga laptop kerja, perangkat elektronik Anda adalah investasi berharga. Proteksi Barang yang sedang kami siapkan bersama perusahaan asuransi mitra melindungi dari kerusakan tak terduga, jatuh, terkena air, hingga pencurian.',
      'From an expensive smartphone to your work laptop, your electronic devices are valuable investments. The Item Protection we are preparing with partner insurers covers unexpected damage, drops, water exposure, and theft.',
    ],
    features: [
      ['Klaim mudah cukup unggah foto kerusakan via aplikasi', 'Easy claims — just upload a damage photo via the app'],
      ['Perlindungan dari jatuh, terkena cairan, dan kerusakan fisik', 'Protection from drops, liquid exposure, and physical damage'],
      ['Perbaikan di teknisi rekanan perusahaan asuransi', 'Repairs by technicians partnered with the insurer'],
      ['Periode perlindungan sesuai yang tertulis di polis', 'Protection period as stated in the policy'],
    ],
    coverageItems: [
      { title: ['Kerusakan Fisik', 'Physical Damage'], desc: ['Layar retak, casing pecah, atau kerusakan fisik akibat jatuh dan benturan', 'Cracked screen, broken casing, or physical damage from drops and impacts'] },
      { title: ['Kerusakan Akibat Cairan', 'Liquid Damage'], desc: ['Kerusakan akibat terkena air, minuman, hujan, atau terendam banjir', 'Damage from water, drinks, rain, or flood submersion'] },
      { title: ['Pencurian', 'Theft'], desc: ['Kehilangan perangkat akibat pencurian disertai bukti laporan polisi resmi', 'Loss of a device from theft with an official police report'] },
      { title: ['Kerusakan Komponen Internal', 'Internal Component Damage'], desc: ['Kerusakan IC, baterai kembung, atau komponen akibat lonjakan listrik', 'IC damage, swollen battery, or component failure from power surges'] },
    ],
    startingPrice: ['Belum tersedia', 'Not yet available'],
    highlights: [['Segera Hadir', 'Coming Soon'], ['Klaim Lewat Foto', 'Photo Claim'], ['Asuransi Mitra Berizin OJK', 'OJK-Licensed Insurers']],
    disclaimer: [
      'Proteksi Barang masih kami siapkan bersama perusahaan asuransi mitra berizin OJK dan belum dapat dibeli. Manfaat, ketentuan, dan premi di halaman ini bersifat gambaran umum, dapat berubah, dan belum mengikat; yang berlaku nanti adalah polis dari perusahaan asuransi penerbit. Dengan mendaftar minat, Anda hanya akan kami hubungi saat produk tersedia, tanpa biaya dan tanpa kewajiban apa pun.',
      'Item Protection is still being prepared with OJK-licensed partner insurers and cannot be purchased yet. The benefits, terms, and premiums on this page are a general outline, subject to change, and not binding; what applies later is the policy issued by the insurer. By joining the waitlist you will only be contacted once the product is available, at no cost and with no obligation.',
    ],
  },

  health: {
    name: ['Kesehatan Keluarga', 'Family Health'],
    tagline: ['Individu & Keluarga', 'Individual & Family'],
    color: '#ef4444',
    comingSoon: true,
    description: [
      'Kesehatan adalah aset terbesar Anda dan keluarga. Asuransi Kesehatan yang sedang kami siapkan bersama perusahaan asuransi mitra akan membantu biaya perawatan di rumah sakit dan klinik rekanan.',
      'Health is your and your family’s greatest asset. The Health insurance we are preparing with partner insurers will help with care costs at partner hospitals and clinics.',
    ],
    features: [
      ['Rencana manfaat rawat inap dan rawat jalan', 'Planned inpatient and outpatient benefits'],
      ['Jaringan rumah sakit dan klinik mengikuti perusahaan asuransi penerbit polis', 'The hospital and clinic network follows the insurer that issues the policy'],
      ['Masa tunggu dan pengecualian mengikuti ketentuan polis', 'Waiting periods and exclusions follow the policy terms'],
    ],
    coverageItems: [
      { title: ['Rawat Inap', 'Inpatient Care'], desc: ['Biaya kamar, dokter, obat-obatan, dan semua tindakan medis selama dirawat', 'Room, doctor, medication, and all medical procedures during hospitalization'] },
      { title: ['Rawat Jalan', 'Outpatient Care'], desc: ['Konsultasi dokter umum dan spesialis, laboratorium, dan apotek rekanan', 'GP and specialist consultations, labs, and partner pharmacies'] },
      { title: ['Gawat Darurat', 'Emergency Care'], desc: ['Penanganan medis darurat di IGD sesuai ketentuan polis', 'Emergency room care under the policy terms'] },
      { title: ['Kesehatan Gigi', 'Dental Care'], desc: ['Perawatan gigi dasar meliputi scaling, pencabutan, dan penambalan gigi', 'Basic dental care including scaling, extraction, and fillings'] },
    ],
    startingPrice: ['Belum tersedia', 'Not yet available'],
    highlights: [['Segera Hadir', 'Coming Soon'], ['Rawat Inap & Jalan', 'Inpatient & Outpatient'], ['Asuransi Mitra Berizin OJK', 'OJK-Licensed Insurers']],
    disclaimer: [
      'Asuransi Kesehatan masih kami siapkan bersama perusahaan asuransi mitra berizin OJK dan belum dapat dibeli. Manfaat, ketentuan, dan premi di halaman ini bersifat gambaran umum, dapat berubah, dan belum mengikat; yang berlaku nanti adalah polis dari perusahaan asuransi penerbit. Dengan mendaftar minat, Anda hanya akan kami hubungi saat produk tersedia, tanpa biaya dan tanpa kewajiban apa pun.',
      'Health insurance is still being prepared with OJK-licensed partner insurers and cannot be purchased yet. The benefits, terms, and premiums on this page are a general outline, subject to change, and not binding; what applies later is the policy issued by the insurer. By joining the waitlist you will only be contacted once the product is available, at no cost and with no obligation.',
    ],
  },

  climate: {
    name: ['Proteksi Iklim', 'Climate Shield'],
    tagline: ['Climate Shield — Segera Hadir', 'Climate Shield — Coming Soon'],
    color: '#14776b',
    comingSoon: true,
    description: [
      'Banjir, angin kencang, dan cuaca ekstrem makin sering terjadi di Indonesia — dan proses klaim konvensional sering kali paling lambat justru saat Anda paling butuh. Climate Shield adalah produk proteksi iklim yang sedang kami siapkan bersama mitra asuransi berizin OJK, dengan pendekatan parametrik: santunan dihitung dari data cuaca terukur, bukan dari penilaian kerugian di lokasi.',
      'Floods, high winds, and extreme weather are increasingly frequent in Indonesia — and conventional claims tend to be slowest exactly when you need them most. Climate Shield is a climate protection product we are preparing together with OJK-licensed insurance partners, using a parametric approach: benefits are calculated from measured weather data rather than an on-site loss assessment.',
    ],
    features: [
      ['Pendekatan parametrik — santunan dihitung dari data indeks cuaca, bukan survei lokasi', 'Parametric approach — benefits calculated from weather index data, not a site survey'],
      ['Ambang pemicu tertulis jelas di polis, sehingga Anda tahu persis kapan santunan berlaku', 'Trigger thresholds stated plainly in the policy, so you know exactly when a benefit applies'],
      ['Dirancang untuk premi terjangkau dan periode perlindungan yang fleksibel', 'Designed for affordable premiums and flexible protection periods'],
      ['Rencana notifikasi peringatan dini cuaca ekstrem untuk pemegang polis', 'Planned early-warning notifications for extreme weather to policyholders'],
      ['Terintegrasi dengan dompet dan riwayat polis SurePath yang sudah Anda pakai', 'Integrated with the SurePath wallet and policy history you already use'],
      ['Untuk kendaraan, perluasan risiko banjir dan angin topan sudah tersedia hari ini', 'For vehicles, flood and windstorm extensions are already available today'],
    ],
    segments: [
      { title: ['Rumah & UMKM', 'Home & Small Business'], desc: ['Untuk rumah tinggal, warung, toko, dan gudang kecil di wilayah rawan genangan', 'For homes, kiosks, shops, and small warehouses in flood-prone areas'] },
      { title: ['Pertanian & Perikanan', 'Agriculture & Fisheries'], desc: ['Untuk petani, pekebun, dan pembudidaya tambak yang terdampak kekeringan atau hujan ekstrem', 'For farmers, growers, and aquaculture operators affected by drought or extreme rainfall'] },
      { title: ['Bisnis & Korporat', 'Business & Corporate'], desc: ['Untuk usaha yang operasionalnya terganggu cuaca ekstrem — logistik, acara, dan ritel', 'For businesses whose operations are disrupted by extreme weather — logistics, events, and retail'] },
      { title: ['Kendaraan', 'Vehicles'], desc: ['Perluasan banjir dan angin topan pada polis kendaraan — sudah bisa dibeli sekarang', 'Flood and windstorm extensions on vehicle policies — available to buy today'] },
    ],
    coverageItems: [
      { title: ['Banjir & Genangan', 'Flood & Inundation'], desc: ['Rencana santunan saat curah hujan atau ketinggian genangan di wilayah tertanggung melewati ambang yang disepakati', 'Planned benefit when rainfall or inundation depth in the insured area passes an agreed threshold'] },
      { title: ['Angin Kencang & Badai', 'High Winds & Storms'], desc: ['Rencana santunan saat kecepatan angin di wilayah tertanggung melewati ambang yang disepakati', 'Planned benefit when wind speed in the insured area passes an agreed threshold'] },
      { title: ['Curah Hujan Ekstrem & Kekeringan', 'Extreme Rainfall & Drought'], desc: ['Indeks curah hujan musiman untuk segmen pertanian dan perikanan', 'Seasonal rainfall index for the agriculture and fisheries segment'] },
      { title: ['Gangguan Operasional', 'Business Interruption'], desc: ['Opsi tambahan untuk pelaku usaha yang terhenti operasionalnya akibat kejadian cuaca ekstrem', 'Optional add-on for businesses whose operations halt due to an extreme weather event'] },
    ],
    startingPrice: ['Belum tersedia', 'Not yet available'],
    highlights: [['Segera Hadir', 'Coming Soon'], ['Parametrik', 'Parametric'], ['Mitra Berizin OJK', 'OJK-Licensed Partners']],
    disclaimer: [
      'Climate Shield masih dalam tahap pengembangan dan belum dapat dibeli. Cakupan, ambang pemicu, besaran santunan, dan premi di halaman ini bersifat rencana dan dapat berubah, serta belum mengikat. Produk baru akan dipasarkan setelah bekerja sama dengan perusahaan asuransi berizin OJK dan memenuhi ketentuan yang berlaku. Dengan mendaftar minat, Anda hanya akan kami hubungi saat produk tersedia — tanpa biaya dan tanpa kewajiban apa pun.',
      'Climate Shield is still in development and cannot be purchased yet. The coverage, trigger thresholds, benefit amounts, and premiums on this page are indicative plans, subject to change, and not binding. The product will only be marketed after we partner with an OJK-licensed insurance company and meet the applicable requirements. By joining the waitlist you will only be contacted once the product is available — at no cost and with no obligation.',
    ],
  },
};
