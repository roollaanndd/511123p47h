// Bilingual content for footer / static info pages.
// Loc tuple = [Bahasa Indonesia, English]. Resolved at render time via lang.

import { SUREPATH_WHATSAPP_ON } from '../../constants';

// Ajakan WhatsApp di teks hukum mengikuti saklar WhatsApp website (constants.ts).
const WA_ID = SUREPATH_WHATSAPP_ON ? ' atau WhatsApp SurePath' : '';
const WA_EN = SUREPATH_WHATSAPP_ON ? ' or SurePath WhatsApp' : '';
const WA_MSG_ID = SUREPATH_WHATSAPP_ON ? ' atau pesan WhatsApp SurePath' : '';
const WA_MSG_EN = SUREPATH_WHATSAPP_ON ? ' or send a SurePath WhatsApp message' : '';

export type Loc = readonly [id: string, en: string];

export interface StaticSection {
  heading: Loc;
  body: Loc | Loc[];
}

export interface StaticContent {
  title: Loc;
  subtitle: Loc;
  sections: StaticSection[];
  ctaLabel?: Loc;
}

export const STATIC_CONTENT: Record<string, StaticContent> = {
  careers: {
    title: ['Karir di SurePath', 'Careers at SurePath'],
    subtitle: [
      'Bergabunglah dengan tim yang sedang membangun masa depan asuransi Indonesia.',
      'Join the team building the future of insurance in Indonesia.',
    ],
    sections: [
      {
        heading: ['Kenapa SurePath?', 'Why SurePath?'],
        body: [
          'Kami adalah startup insurtech yang bergerak cepat dengan kultur kerja terbuka, menghargai setiap ide, dan memberdayakan setiap anggota tim untuk membuat dampak nyata bagi jutaan orang.',
          'We are a fast-moving insurtech startup with an open culture that values every idea and empowers each team member to make a real impact for millions of people.',
        ],
      },
      {
        heading: ['Posisi Terbuka', 'Open Positions'],
        body: [
          ['Frontend Engineer (React / TypeScript)', 'Frontend Engineer (React / TypeScript)'],
          ['Backend Engineer (Node.js / Supabase)', 'Backend Engineer (Node.js / Supabase)'],
          ['AI & Machine Learning Engineer', 'AI & Machine Learning Engineer'],
          ['Product Manager', 'Product Manager'],
          ['Mitra Asuransi — berbagai kota di Indonesia', 'Insurance Partner — various cities across Indonesia'],
          ['Customer Success Specialist', 'Customer Success Specialist'],
        ],
      },
      {
        heading: ['Benefit Kami', 'Our Benefits'],
        body: [
          ['Gaji kompetitif & paket equity', 'Competitive salary & equity package'],
          ['Ramah remote dengan jam kerja fleksibel', 'Remote-friendly with flexible working hours'],
          ['BPJS Kesehatan & Ketenagakerjaan penuh', 'Full BPJS health & employment coverage'],
          ['Asuransi kesehatan premium untuk karyawan & keluarga', 'Premium health insurance for employees & family'],
          ['Anggaran pembelajaran & pengembangan per tahun', 'Annual learning & development budget'],
          ['Team retreat tahunan dan acara kebersamaan perusahaan', 'Annual team retreat and company gatherings'],
        ],
      },
      {
        heading: ['Cara Melamar', 'How to Apply'],
        body: [
          'Kirimkan CV dan portofolio terbaru Anda ke halo@myinsurepath.com dengan subjek: [Posisi Dilamar] — Nama Anda. Tim HR SurePath akan menghubungi dalam 5 hari kerja.',
          'Send your latest CV and portfolio to halo@myinsurepath.com with the subject: [Role Applied] — Your Name. The SurePath HR team will reach out within 5 business days.',
        ],
      },
    ],
    ctaLabel: ['Kirim Lamaran', 'Send Application'],
  },

  agents: {
    title: ['Program Mitra SurePath', 'SurePath Partner Program'],
    subtitle: [
      'Jual asuransi dari perusahaan asuransi berizin OJK lewat aplikasi SurePath.',
      'Sell insurance from OJK-licensed insurers through the SurePath app.',
    ],
    sections: [
      {
        heading: ['Apa Itu Program Mitra?', 'What Is the Partner Program?'],
        body: [
          'Program Mitra SurePath membuka peluang bagi Anda untuk memasarkan produk dari beberapa perusahaan asuransi berizin OJK yang bekerja sama dengan SurePath, dengan dukungan aplikasi Mitra. Perlu diingat: keputusan akseptasi risiko, penerbitan polis, dan klaim tetap sepenuhnya berada pada wewenang masing-masing perusahaan asuransi.',
          'The SurePath Partner Program lets you market products from several OJK-licensed insurers that work with SurePath, supported by the Partner app. Note: decisions on risk acceptance, policy issuance, and claims remain entirely the authority of each insurance company.',
        ],
      },
      {
        heading: ['Keunggulan Menjadi Mitra SurePath', 'Benefits of Being a SurePath Partner'],
        body: [
          ['Komisi untuk setiap polis yang diterbitkan, dengan besaran yang terlihat di aplikasi sebelum menjual', 'Commission on every issued policy, with the rate shown in the app before you sell'],
          ['Dashboard digital real-time untuk kelola klien, polis, dan komisi', 'Real-time digital dashboard to manage clients, policies, and commissions'],
          ['Panduan produk dan proses penjualan di aplikasi Mitra', 'Product and sales guides in the Partner app'],
          ['Tanpa modal awal — pendaftaran sepenuhnya gratis', 'No upfront capital — registration is completely free'],
          ['Fleksibel: bisa paruh waktu sambil pekerjaan utama', 'Flexible: work part-time alongside your main job'],
        ],
      },
      {
        heading: ['Syarat Bergabung', 'Requirements to Join'],
        body: [
          ['WNI, usia minimal 21 tahun', 'Indonesian citizen, minimum age 21'],
          ['Pendidikan minimal SMA / sederajat', 'Minimum high school education or equivalent'],
          ['Memiliki KTP dan NPWP aktif', 'Have an active national ID (KTP) and tax ID (NPWP)'],
          ['Berkomitmen tinggi, jujur, dan berintegritas', 'Highly committed, honest, and with strong integrity'],
          ['Bersedia memberikan data yang benar dan akurat. Data pribadi Anda tidak dibagikan ke perusahaan asuransi; asuransi hanya menerima kode agen Anda', 'Willing to provide true and accurate data. Your personal data is not shared with insurance companies; insurers only receive your agent code'],
        ],
      },
      {
        heading: ['Proses Pendaftaran', 'Registration Process'],
        body: [
          'Klik tombol "Daftar Jadi Mitra", isi formulir pendaftaran mitra, lalu ikuti proses onboarding dan pelatihan online. Akses penuh ke portal mitra dibuka setelah data Anda diverifikasi.',
          'Click "Register as Partner", fill in the partner registration form, then complete onboarding and online training. Full access to the partner portal opens once your details are verified.',
        ],
      },
    ],
    ctaLabel: ['Daftar Jadi Mitra', 'Register as Partner'],
  },

  partnership: {
    title: ['Kemitraan SurePath', 'SurePath Partnerships'],
    subtitle: [
      'Kolaborasi strategis untuk memperluas jangkauan perlindungan di seluruh Indonesia.',
      'Strategic collaboration to expand protection coverage across Indonesia.',
    ],
    sections: [
      {
        heading: ['Model Kemitraan', 'Partnership Models'],
        body: [
          ['Insurer Partnership — Integrasi produk asuransi ke ekosistem platform SurePath', 'Insurer Partnership — Integrate insurance products into the SurePath platform ecosystem'],
          ['B2B Embedded Insurance — Solusi asuransi white-label untuk bisnis Anda', 'B2B Embedded Insurance — White-label insurance solutions for your business'],
          ['Integrasi API & Teknologi — Platform digital terhubung langsung ke sistem SurePath', 'API & Technology Integration — Connect your digital platform directly to SurePath'],
          ['Channel Partnership — Distribusi produk melalui jaringan dan basis data Anda', 'Channel Partnership — Distribute products through your network and database'],
        ],
      },
      {
        heading: ['Kenapa Bermitra dengan SurePath?', 'Why Partner with SurePath?'],
        body: [
          ['Infrastruktur teknologi AI dan Computer Vision yang siap pakai', 'Ready-to-use AI and Computer Vision technology infrastructure'],
          ['Proses onboarding mitra yang terarah', 'A guided partner onboarding process'],
          ['Tim teknis, legal, dan kepatuhan yang berpengalaman', 'Experienced technical, legal, and compliance teams'],
          ['Bekerja sama dengan perusahaan asuransi berizin OJK', 'We work with OJK-licensed insurance companies'],
        ],
      },
      {
        heading: ['Hubungi Tim Kami', 'Contact Our Team'],
        body: [
          'Untuk diskusi kemitraan strategis lebih lanjut, silakan hubungi tim Business Development kami di halo@myinsurepath.com atau isi formulir kemitraan online dan tim kami akan menghubungi dalam 2 hari kerja.',
          'For further strategic partnership discussions, contact our Business Development team at halo@myinsurepath.com or fill in the online partnership form and our team will reach out within 2 business days.',
        ],
      },
    ],
    ctaLabel: ['Diskusi Kemitraan', 'Discuss Partnership'],
  },

  // ── Dokumen hukum ──────────────────────────────────────────────────────────
  // Draf 2026-12-16 (v2.31.0) disusun dari kondisi kode yang sebenarnya:
  // daftar pemroses, lokasi server dan masa simpan di sini harus diperbarui
  // setiap kali ada layanan pihak ketiga baru. Lihat docs/COMPLIANCE_SECURITY.md.
  // Teks ini belum ditinjau pengacara.
  privacy: {
    title: ['Kebijakan Privasi', 'Privacy Policy'],
    subtitle: [
      'Data apa yang kami kumpulkan, untuk apa, dengan siapa dibagikan, dan bagaimana Anda mengaturnya. Berlaku sejak 16 Desember 2026.',
      'What data we collect, why, who we share it with, and how you control it. Effective 16 December 2026.',
    ],
    sections: [
      {
        heading: ['1. Siapa Kami', '1. Who We Are'],
        body: [
          'SurePath (myinsurepath.com dan aplikasinya) dijalankan oleh PT Ruang Proteksi Indonesia sebagai pengendali data pribadi menurut Undang-Undang No. 27 Tahun 2022 tentang Pelindungan Data Pribadi (UU PDP). SurePath memasarkan produk asuransi dari perusahaan asuransi berizin dan diawasi OJK. Untuk semua urusan data pribadi, hubungi halo@myinsurepath.com.',
          'SurePath (myinsurepath.com and its apps) is run by PT Ruang Proteksi Indonesia as the personal data controller under Indonesia’s Personal Data Protection Law No. 27 of 2022 (UU PDP). SurePath markets insurance products from licensed insurers supervised by OJK. For any personal data matter, contact halo@myinsurepath.com.',
        ],
      },
      {
        heading: ['2. Data yang Kami Kumpulkan', '2. Data We Collect'],
        body: [
          ['Data akun: nama, email, nomor telepon, peran (nasabah atau mitra), dan kode referral', 'Account data: name, email, phone number, role (customer or partner), and referral code'],
          ['Data untuk polis: NIK dan foto KTP, data dan foto kendaraan atau objek pertanggungan, alamat, serta jawaban formulir pengajuan', 'Policy data: national ID number and ID photo, vehicle or insured object data and photos, address, and application answers'],
          ['Data pembayaran: nominal, status, dan referensi transaksi. Nomor kartu tidak kami simpan; kartu diproses oleh penyedia pembayaran', 'Payment data: amount, status, and transaction reference. We do not store card numbers; cards are processed by the payment provider'],
          ['Data mitra: data rekening untuk pencairan komisi dan dokumen KYC', 'Partner data: bank account details for commission payouts and KYC documents'],
          ['Data teknis: log akses, jenis perangkat dan browser, serta alamat IP untuk keamanan dan pembatasan percobaan masuk', 'Technical data: access logs, device and browser type, and IP address for security and sign-in rate limiting'],
          ['Data analitik: halaman yang dibuka, hanya kalau Anda mengizinkan cookie analitik', 'Analytics data: pages viewed, only if you allow analytics cookies'],
        ],
      },
      {
        heading: ['3. Untuk Apa dan Dasar Hukumnya', '3. Why We Use It and the Legal Basis'],
        body: [
          ['Membuat penawaran, mengajukan polis ke perusahaan asuransi, menagih premi, dan membantu klaim. Dasarnya: pelaksanaan perjanjian dengan Anda', 'Preparing quotes, submitting policies to the insurer, collecting premiums, and supporting claims. Basis: performance of our agreement with you'],
          ['Memeriksa identitas, foto survei, dan mencegah penipuan. Dasarnya: kewajiban hukum dan kepentingan yang sah', 'Verifying identity, survey photos, and preventing fraud. Basis: legal obligation and legitimate interest'],
          ['Mengirim info layanan seperti status polis, tagihan, dan pengingat perpanjangan. Dasarnya: pelaksanaan perjanjian', 'Sending service messages such as policy status, bills, and renewal reminders. Basis: performance of the agreement'],
          ['Mengirim pengumuman dan penawaran lewat email. Dasarnya: persetujuan Anda, dan Anda bisa berhenti kapan saja lewat tautan di setiap email', 'Sending announcements and offers by email. Basis: your consent, which you can withdraw at any time through the link in every email'],
          ['Menyimpan catatan polis, transaksi, dan komisi. Dasarnya: kewajiban hukum di bidang perasuransian dan perpajakan', 'Keeping policy, transaction, and commission records. Basis: legal obligations in insurance and tax law'],
        ],
      },
      {
        heading: ['4. Dengan Siapa Data Dibagikan', '4. Who We Share Data With'],
        body: [
          ['Perusahaan asuransi yang Anda pilih, untuk menilai risiko, menerbitkan polis, dan memproses klaim. Keputusannya ada di perusahaan asuransi', 'The insurer you choose, to assess risk, issue the policy, and handle claims. Those decisions rest with the insurer'],
          ['Penyedia layanan yang bekerja atas perintah kami: Supabase (database dan login, server di Singapura), Vercel (hosting web), Cloudflare R2 (penyimpanan dokumen), DOKU dan Xendit (pembayaran dan pencairan), Resend (email), Fonnte (WhatsApp), Sentry (pencatat error), Google Analytics dan Vercel Analytics (statistik kunjungan)', 'Service providers acting on our instructions: Supabase (database and sign-in, servers in Singapore), Vercel (web hosting), Cloudflare R2 (document storage), DOKU and Xendit (payments and payouts), Resend (email), Fonnte (WhatsApp), Sentry (error logging), Google Analytics and Vercel Analytics (visit statistics)'],
          ['Penyedia AI untuk asisten Pathy dan pemeriksaan foto survei: Groq, OpenRouter, dan Anthropic. Kami hanya mengirim data yang dibutuhkan untuk pertanyaan atau foto tersebut', 'AI providers for the Pathy assistant and survey photo checks: Groq, OpenRouter, and Anthropic. We only send what that question or photo needs'],
          ['Instansi yang berwenang, kalau diwajibkan oleh hukum', 'Authorities, when required by law'],
          ['Kami tidak menjual data pribadi Anda', 'We do not sell your personal data'],
        ],
      },
      {
        heading: ['5. Transfer ke Luar Indonesia', '5. Transfers Outside Indonesia'],
        body: [
          'Sebagian penyedia di atas memproses data di luar Indonesia, termasuk server database di Singapura dan penyedia AI serta email di Amerika Serikat. Kami memilih penyedia yang menerapkan perlindungan data setara atau lebih tinggi, dan transfer ini dilakukan sesuai Pasal 56 UU PDP.',
          'Some of the providers above process data outside Indonesia, including the database servers in Singapore and AI and email providers in the United States. We choose providers with equal or higher data protection, and these transfers follow Article 56 of the UU PDP.',
        ],
      },
      {
        heading: ['6. Berapa Lama Disimpan', '6. How Long We Keep It'],
        body: [
          ['Data akun: selama akun aktif. Setelah Anda meminta hapus akun, data akun dihapus dalam 30 hari', 'Account data: while the account is active. After you ask to delete your account, account data is deleted within 30 days'],
          ['Foto KTP, foto profil, dan dokumen KYC: ikut dihapus saat penghapusan akun disetujui', 'ID photos, profile photos, and KYC documents: deleted when the account deletion is approved'],
          ['Catatan polis, pembayaran, klaim, dan komisi: disimpan selama yang diwajibkan peraturan perasuransian dan perpajakan, lalu dihapus', 'Policy, payment, claim, and commission records: kept as long as insurance and tax rules require, then deleted'],
          ['Log keamanan: disimpan seperlunya untuk menyelidiki penyalahgunaan', 'Security logs: kept only as long as needed to investigate misuse'],
        ],
      },
      {
        heading: ['7. Hak Anda', '7. Your Rights'],
        body: [
          ['Mendapat informasi dan salinan data pribadi Anda', 'Get information about, and a copy of, your personal data'],
          ['Memperbaiki data yang salah atau tidak lengkap', 'Correct data that is wrong or incomplete'],
          ['Menghapus akun dan data Anda lewat halaman myinsurepath.com/hapus-akun atau menu akun di aplikasi', 'Delete your account and data through myinsurepath.com/hapus-akun or the account menu in the app'],
          ['Menarik persetujuan, misalnya berhenti menerima email penawaran atau menolak cookie analitik', 'Withdraw consent, for example stop marketing emails or decline analytics cookies'],
          ['Mengajukan keberatan atas pemrosesan otomatis, misalnya hasil pemeriksaan foto oleh AI. Foto yang ditolak AI tetap bisa ditinjau ulang oleh tim kami', 'Object to automated processing, such as AI photo checks. A photo rejected by AI can still be reviewed again by our team'],
          ['Kirim permintaan ke halo@myinsurepath.com dari email akun Anda. Kami menjawab paling lambat 3 x 24 jam sesuai UU PDP', 'Send requests to halo@myinsurepath.com from your account email. We reply within 3 x 24 hours as the UU PDP requires'],
        ],
      },
      {
        heading: ['8. Keamanan dan Kebocoran Data', '8. Security and Data Breaches'],
        body: [
          'Penjelasan pengamanan kami ada di halaman Keamanan Data. Kalau terjadi kegagalan pelindungan data pribadi, kami memberi tahu Anda dan Komdigi paling lambat 3 x 24 jam setelah mengetahuinya, sesuai Pasal 46 UU PDP.',
          'Our safeguards are described on the Data Security page. If a personal data protection failure happens, we notify you and the Ministry of Communication and Digital Affairs within 3 x 24 hours of learning about it, as Article 46 of the UU PDP requires.',
        ],
      },
      {
        heading: ['9. Anak', '9. Children'],
        body: [
          'Akun SurePath hanya untuk orang berusia 17 tahun ke atas, dan kami meminta konfirmasi usia saat pendaftaran. Data anak, misalnya anggota keluarga yang ikut ditanggung, hanya diproses atas persetujuan orang tua atau wali yang mendaftarkannya.',
          'SurePath accounts are only for people aged 17 or older, and we ask you to confirm your age when you sign up. Children’s data, such as family members covered by a policy, is only processed with the consent of the parent or guardian who adds it.',
        ],
      },
      {
        heading: ['10. Perubahan Kebijakan', '10. Changes to This Policy'],
        body: [
          'Kalau kebijakan ini berubah, kami memperbarui tanggal berlakunya di atas dan memberi tahu pengguna terdaftar lewat email atau aplikasi sebelum perubahan penting berlaku.',
          'If this policy changes, we update the effective date above and tell registered users by email or in the app before an important change takes effect.',
        ],
      },
    ],
  },

  terms: {
    title: ['Syarat & Ketentuan', 'Terms & Conditions'],
    subtitle: [
      'Ketentuan penggunaan platform dan layanan SurePath. Berlaku sejak 16 Desember 2026.',
      'The terms for using SurePath’s platform and services. Effective 16 December 2026.',
    ],
    sections: [
      {
        heading: ['1. Penerimaan Ketentuan', '1. Acceptance of Terms'],
        body: [
          'Dengan membuat akun atau membeli produk lewat SurePath (website atau aplikasi), Anda menyatakan sudah membaca dan menyetujui ketentuan ini serta Kebijakan Privasi. Kalau tidak setuju, jangan gunakan platform ini. SurePath dijalankan oleh PT Ruang Proteksi Indonesia.',
          'By creating an account or buying a product through SurePath (website or app), you confirm that you have read and agree to these terms and the Privacy Policy. If you do not agree, do not use the platform. SurePath is run by PT Ruang Proteksi Indonesia.',
        ],
      },
      {
        heading: ['2. Siapa yang Boleh Memakai', '2. Who May Use It'],
        body: [
          'Anda harus berusia minimal 17 tahun atau sudah menikah, dan cakap secara hukum untuk membuat perjanjian. Satu akun untuk satu orang, dan data akun harus milik Anda sendiri.',
          'You must be at least 17 years old or married, and legally able to enter into an agreement. One account per person, and the account details must be your own.',
        ],
      },
      {
        heading: ['3. Layanan yang Disediakan', '3. Services Provided'],
        body: [
          'SurePath adalah platform teknologi yang memasarkan produk asuransi dari perusahaan asuransi berizin dan diawasi OJK. SurePath bukan penanggung dan tidak menerbitkan polis. Keputusan menerima pengajuan, isi polis, premi, serta persetujuan dan pembayaran klaim ada di perusahaan asuransi yang menerbitkan polis.',
          'SurePath is a technology platform that markets insurance products from licensed insurers supervised by OJK. SurePath is not an insurer and does not issue policies. Decisions to accept an application, policy terms, premiums, and claim approval and payment rest with the insurer that issues the policy.',
        ],
      },
      {
        heading: ['4. Harga dan Biaya', '4. Prices and Fees'],
        body: [
          'Sebelum Anda membayar, kami menampilkan rincian lengkap: premi dasar, perluasan jaminan, biaya polis, meterai, biaya administrasi, dan biaya pengiriman kalau ada, beserta totalnya. Tidak ada biaya lain yang ditagihkan di luar rincian itu.',
          'Before you pay, we show the full breakdown: base premium, add-on covers, policy fee, stamp duty, administration fee, and delivery fee if any, with the total. No other charge is billed outside that breakdown.',
        ],
      },
      {
        heading: ['5. Kewajiban Pengguna', '5. User Obligations'],
        body: [
          ['Memberikan informasi yang benar dan lengkap, termasuk fakta penting yang memengaruhi penilaian risiko', 'Provide true and complete information, including material facts that affect the risk assessment'],
          ['Menjaga kerahasiaan password, PIN, dan kode OTP Anda', 'Keep your password, PIN, and OTP codes confidential'],
          ['Tidak memakai platform untuk kegiatan yang melanggar hukum atau merugikan orang lain', 'Not use the platform for unlawful activity or to harm others'],
          ['Membayar premi sesuai tagihan dan batas waktunya', 'Pay premiums according to the bill and its due date'],
          ['Memberi tahu kami kalau ada perubahan data yang penting', 'Tell us about any important change in your details'],
        ],
      },
      {
        heading: ['6. Pembatalan dan Pengembalian Dana', '6. Cancellation and Refunds'],
        body: [
          'Ketentuan pembatalan polis dan pengembalian premi dijelaskan di halaman Pembatalan & Refund, dan untuk polis yang sudah terbit mengikuti ketentuan dalam polis dari perusahaan asuransi.',
          'Policy cancellation and premium refunds are explained on the Cancellation & Refunds page, and for an issued policy follow the policy terms from the insurer.',
        ],
      },
      {
        heading: ['7. Batas Tanggung Jawab', '7. Limitation of Liability'],
        body: [
          'SurePath tidak bertanggung jawab atas penolakan atau penundaan klaim yang disebabkan data yang tidak benar dari pengguna, pengecualian dalam polis, atau pelanggaran ketentuan polis. SurePath tetap bertanggung jawab atas kesalahan kami sendiri dalam meneruskan data atau pembayaran Anda.',
          'SurePath is not liable for claim rejections or delays caused by incorrect data from the user, policy exclusions, or breaches of policy terms. SurePath remains responsible for our own mistakes in passing on your data or payment.',
        ],
      },
      {
        heading: ['8. Pengaduan dan Penyelesaian Sengketa', '8. Complaints and Dispute Resolution'],
        body: [
          `Sampaikan pengaduan ke halo@myinsurepath.com${WA_ID}. Untuk hal yang menyangkut polis atau klaim, kami teruskan ke perusahaan asuransi dan ikut memantau jawabannya. Kalau tidak selesai, Anda bisa mengadu ke OJK atau ke Lembaga Alternatif Penyelesaian Sengketa Sektor Jasa Keuangan (LAPS SJK). Ketentuan ini tunduk pada hukum Republik Indonesia, dan pengadilan negeri di Jakarta Selatan berwenang untuk sengketa yang tidak selesai lewat jalur tersebut.`,
          `Send complaints to halo@myinsurepath.com${WA_EN}. For matters about a policy or claim, we pass them to the insurer and follow up on the reply. If it is not resolved, you can complain to OJK or to the Financial Services Alternative Dispute Resolution Institution (LAPS SJK). These terms are governed by the laws of the Republic of Indonesia, and the South Jakarta District Court has jurisdiction over disputes not resolved through those channels.`,
        ],
      },
    ],
  },

  refund: {
    title: ['Pembatalan & Pengembalian Dana', 'Cancellation & Refunds'],
    subtitle: [
      'Kapan uang Anda bisa kembali, cara mengajukan, dan siapa yang memutuskan. Berlaku sejak 16 Desember 2026.',
      'When you can get money back, how to ask, and who decides. Effective 16 December 2026.',
    ],
    sections: [
      {
        heading: ['1. Sebelum Polis Terbit', '1. Before the Policy Is Issued'],
        body: [
          'Kalau Anda sudah membayar tapi perusahaan asuransi menolak pengajuan, atau Anda membatalkan sebelum polis terbit, seluruh pembayaran dikembalikan, termasuk biaya administrasi dan pengiriman.',
          'If you have paid but the insurer declines the application, or you cancel before the policy is issued, the full payment is refunded, including administration and delivery fees.',
        ],
      },
      {
        heading: ['2. Setelah Polis Terbit', '2. After the Policy Is Issued'],
        body: [
          ['Pembatalan polis mengikuti ketentuan dalam polis dari perusahaan asuransi. Biasanya premi untuk sisa masa pertanggungan dikembalikan setelah dipotong biaya yang diatur polis', 'Cancelling a policy follows the terms in the insurer’s policy. Usually the premium for the remaining period is refunded after deducting charges set in the policy'],
          ['Polis yang sudah pernah diklaim pada masa pertanggungan berjalan umumnya tidak mendapat pengembalian premi', 'A policy that already had a claim in the current period usually gets no premium refund'],
          ['Besaran pengembalian dihitung dan diputuskan oleh perusahaan asuransi, bukan oleh SurePath', 'The refund amount is calculated and decided by the insurer, not by SurePath'],
          ['Biaya polis, meterai, administrasi, dan pengiriman sudah terpakai saat polis terbit, sehingga tidak dikembalikan', 'Policy fee, stamp duty, administration, and delivery fees are used up when the policy is issued, so they are not refunded'],
        ],
      },
      {
        heading: ['3. Pembayaran Ganda atau Salah Nominal', '3. Double or Wrong Payments'],
        body: [
          'Kalau Anda membayar dua kali atau lebih dari tagihan, kelebihannya dikembalikan penuh ke rekening atau metode bayar Anda setelah kami cocokkan dengan catatan penyedia pembayaran.',
          'If you paid twice or more than the bill, the excess is refunded in full to your account or payment method after we match it with the payment provider’s records.',
        ],
      },
      {
        heading: ['4. Cara Mengajukan', '4. How to Ask'],
        body: [
          `Kirim email ke halo@myinsurepath.com${WA_MSG_ID} dengan nomor order atau nomor polis, alasan pembatalan, dan rekening tujuan pengembalian atas nama Anda. Kami teruskan ke perusahaan asuransi, lalu memberi tahu Anda hasil dan perkiraan waktunya. Dana dikirim ke rekening atas nama pemegang polis atau ke metode bayar asal.`,
          `Email halo@myinsurepath.com${WA_MSG_EN} with the order or policy number, the reason for cancelling, and a refund bank account in your name. We pass it to the insurer, then tell you the result and the expected timing. Money is sent to an account in the policyholder’s name or back to the original payment method.`,
        ],
      },
      {
        heading: ['5. Kalau Tidak Setuju', '5. If You Disagree'],
        body: [
          'Anda bisa mengajukan pengaduan seperti dijelaskan di Syarat & Ketentuan bagian 8, termasuk ke OJK atau LAPS SJK.',
          'You can file a complaint as described in section 8 of the Terms & Conditions, including to OJK or LAPS SJK.',
        ],
      },
    ],
  },

  security: {
    title: ['Keamanan Data', 'Data Security'],
    subtitle: [
      'Cara kami menjaga data dan transaksi Anda, dijelaskan apa adanya.',
      'How we protect your data and transactions, described as it actually is.',
    ],
    sections: [
      {
        heading: ['Enkripsi', 'Encryption'],
        body: [
          'Semua koneksi ke SurePath memakai HTTPS, dan browser diwajibkan memakai HTTPS lewat HSTS. Database dan penyimpanan file dienkripsi saat disimpan oleh penyedia infrastruktur kami (Supabase dan Cloudflare).',
          'All connections to SurePath use HTTPS, and browsers are required to use HTTPS through HSTS. The database and file storage are encrypted at rest by our infrastructure providers (Supabase and Cloudflare).',
        ],
      },
      {
        heading: ['Login dan Akses', 'Sign-in and Access'],
        body: [
          ['Password disimpan sebagai hash bcrypt oleh Supabase Auth, tidak pernah dalam bentuk asli', 'Passwords are stored as bcrypt hashes by Supabase Auth, never in plain form'],
          ['Password baru minimal 8 karakter dengan huruf dan angka', 'New passwords need at least 8 characters with letters and numbers'],
          ['Percobaan login dan pendaftaran dibatasi untuk menahan tebak-tebakan password', 'Sign-in and sign-up attempts are rate limited to slow down password guessing'],
          ['Tabel data sensitif tidak bisa dibuka langsung dari browser. Setiap permintaan diperiksa ulang di server: siapa Anda dan apakah data itu milik Anda', 'Sensitive tables cannot be opened directly from the browser. Every request is checked again on the server: who you are and whether the data is yours'],
          ['Foto KTP dan dokumen disimpan privat dan hanya dibuka lewat tautan sementara', 'ID photos and documents are stored privately and only opened through temporary links'],
        ],
      },
      {
        heading: ['Pembayaran', 'Payments'],
        body: [
          'Pembayaran diproses oleh DOKU dan Xendit, penyedia pembayaran berlisensi Bank Indonesia yang bersertifikat PCI-DSS. SurePath tidak menyimpan nomor kartu.',
          'Payments are processed by DOKU and Xendit, Bank Indonesia–licensed payment providers certified under PCI-DSS. SurePath does not store card numbers.',
        ],
      },
      {
        heading: ['Server dan Pemantauan', 'Servers and Monitoring'],
        body: [
          'Database SurePath berada di Supabase dengan server di Singapura, dan backup dikelola penyedia tersebut. Error aplikasi dicatat lewat Sentry tanpa password atau dokumen. Sertifikasi pada lapisan infrastruktur adalah milik penyedianya, bukan sertifikasi atas nama SurePath.',
          'The SurePath database runs on Supabase with servers in Singapore, and backups are managed by that provider. App errors are logged through Sentry without passwords or documents. Certifications at the infrastructure layer belong to the providers, not to SurePath.',
        ],
      },
      {
        heading: ['Melaporkan Celah Keamanan', 'Reporting a Vulnerability'],
        body: [
          'Kalau Anda menemukan celah keamanan, kirim detailnya ke security@myinsurepath.com. Mohon jangan membuka data orang lain atau mengganggu layanan saat menguji. Kami membalas dan menindaklanjuti setiap laporan yang bisa kami ulangi.',
          'If you find a security vulnerability, send the details to security@myinsurepath.com. Please do not access other people’s data or disrupt the service while testing. We reply to and follow up on every report we can reproduce.',
        ],
      },
    ],
  },

  cookie: {
    title: ['Kebijakan Cookie', 'Cookie Policy'],
    subtitle: [
      'Cookie dan penyimpanan apa yang dipakai SurePath, dan cara Anda mengaturnya. Berlaku sejak 16 Desember 2026.',
      'Which cookies and storage SurePath uses, and how you control them. Effective 16 December 2026.',
    ],
    sections: [
      {
        heading: ['Apa Itu Cookie?', 'What Are Cookies?'],
        body: [
          'Cookie dan penyimpanan lokal (localStorage) adalah data kecil yang disimpan browser di perangkat Anda. SurePath memakainya supaya Anda tetap masuk dan pengaturan Anda diingat.',
          'Cookies and local storage (localStorage) are small pieces of data your browser keeps on your device. SurePath uses them to keep you signed in and remember your settings.',
        ],
      },
      {
        heading: ['Yang Selalu Aktif', 'Always On'],
        body: [
          ['Sesi login dari Supabase Auth, supaya Anda tidak perlu masuk lagi di setiap halaman', 'Sign-in session from Supabase Auth, so you do not have to sign in again on every page'],
          ['Pilihan bahasa, tema, dan ukuran tampilan', 'Language, theme, and display size choices'],
          ['Pilihan Anda soal cookie analitik', 'Your choice about analytics cookies'],
          ['Vercel Web Analytics, yang menghitung kunjungan tanpa cookie dan tanpa pengenal pribadi', 'Vercel Web Analytics, which counts visits without cookies and without personal identifiers'],
        ],
      },
      {
        heading: ['Yang Butuh Izin Anda', 'Needs Your Permission'],
        body: [
          'Google Analytics 4 (cookie _ga) untuk melihat halaman mana yang membantu. Skripnya baru dimuat setelah Anda memilih Izinkan di banner cookie. Kami tidak memakai cookie iklan atau pelacakan untuk iklan.',
          'Google Analytics 4 (the _ga cookie) to see which pages help. Its script only loads after you choose Allow in the cookie banner. We do not use advertising cookies or ad tracking.',
        ],
      },
      {
        heading: ['Cara Mengubah Pilihan', 'Changing Your Choice'],
        body: [
          'Buka tautan Pengaturan Cookie di bagian bawah website untuk mengizinkan atau menolak kapan saja. Kalau Anda menolak, cookie Google Analytics yang sudah ada kami hapus. Anda juga bisa menghapus cookie lewat pengaturan browser, tapi menghapus sesi login akan membuat Anda keluar.',
          'Open the Cookie Settings link at the bottom of the website to allow or decline at any time. If you decline, we delete existing Google Analytics cookies. You can also clear cookies in your browser settings, but clearing the sign-in session will sign you out.',
        ],
      },
      {
        heading: ['Pertanyaan', 'Questions'],
        body: [
          'Hubungi halo@myinsurepath.com.',
          'Contact halo@myinsurepath.com.',
        ],
      },
    ],
  },
};
