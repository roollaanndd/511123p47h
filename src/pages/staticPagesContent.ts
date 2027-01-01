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
    title: ['Karier di SurePath', 'Careers at SurePath'],
    subtitle: [
      'Saat ini belum ada lowongan terbuka.',
      'There are no open roles right now.',
    ],
    sections: [
      {
        heading: ['Ingin dikabari?', 'Want to hear first?'],
        body: [
          'Kirim CV dan contoh pekerjaan Anda ke halo@myinsurepath.com dengan subjek "Karier". Kami menghubungi Anda bila ada posisi yang cocok.',
          'Send your CV and a sample of your work to halo@myinsurepath.com with the subject "Careers". We will contact you when a suitable role opens.',
        ],
      },
      {
        heading: ['Ingin menjual asuransi?', 'Want to sell insurance?'],
        body: [
          'Itu bukan lowongan kerja, tetapi Program Mitra. Anda bisa mendaftar kapan saja lewat aplikasi SurePath Mitra.',
          'That is not a job opening but the Partner Program. You can sign up any time through the SurePath Mitra app.',
        ],
      },
    ],
    ctaLabel: ['Kirim CV', 'Send your CV'],
  },

  agents: {
    title: ['Jadi mitra SurePath', 'Become a SurePath partner'],
    subtitle: [
      'Tawarkan asuransi kendaraan dari perusahaan asuransi berizin OJK lewat aplikasi SurePath Mitra. Pendaftarannya gratis.',
      'Offer vehicle insurance from OJK-licensed insurers through the SurePath Mitra app. Signing up is free.',
    ],
    sections: [
      {
        heading: ['Cara menjual dari HP', 'Selling from your phone'],
        body: [
          ['Foto STNK nasabah. Merek, tipe, tahun, dan pelat terisi sendiri', 'Snap the customer\u2019s STNK. Make, model, year, and plate fill themselves in'],
          ['Bandingkan penawaran dari perusahaan asuransi mitra dan kirim penawarannya ke nasabah', 'Compare offers from partner insurers and send the quotation to the customer'],
          ['Ajukan dengan foto kendaraan. Pathy memeriksa fotonya sebelum berkas dikirim', 'Submit with vehicle photos. Pathy checks them before the file is sent'],
          ['Ikuti berkas sampai e-polis terbit. Bila ditolak, alasannya tertulis dan berkas bisa diperbaiki', 'Follow the file until the e-policy is issued. If it is declined, the reason is written down and you can fix it'],
        ],
      },
      {
        heading: ['Komisi dan dompet', 'Commission and wallet'],
        body: [
          ['Besaran komisi terlihat di aplikasi sebelum Anda menjual', 'The commission rate shows in the app before you sell'],
          ['Komisi tercatat di setiap polis yang terbit dan masuk ke Dompet', 'Commission is recorded on every issued policy and goes into your Wallet'],
          ['Pencairan dilindungi PIN yang Anda buat sendiri', 'Withdrawals are protected by a PIN you set yourself'],
        ],
      },
      {
        heading: ['Data Anda', 'Your data'],
        body: [
          ['Mendaftar cukup dengan email atau akun Google', 'Sign up with just an email or a Google account'],
          ['Data diri diminta saat dipakai: nama dan WhatsApp saat penawaran pertama, NIK dan perjanjian sebelum order pertama, foto KTP saat komisi pertama dicairkan', 'Personal details are asked when needed: name and WhatsApp at the first quotation, NIK and agreement before the first order, an ID photo at the first withdrawal'],
          ['Perusahaan asuransi hanya menerima kode mitra Anda, bukan nama atau kontak Anda', 'Insurers only receive your partner code, not your name or contact details'],
        ],
      },
      {
        heading: ['Yang perlu diingat', 'Keep in mind'],
        body: [
          'SurePath adalah platform teknologi. Penerimaan risiko, penerbitan polis, dan keputusan klaim tetap di perusahaan asuransi.',
          'SurePath is a technology platform. Risk acceptance, policy issuance, and claim decisions stay with the insurer.',
        ],
      },
    ],
    ctaLabel: ['Daftar jadi mitra', 'Sign up as a partner'],
  },

  partnership: {
    title: ['Untuk perusahaan asuransi', 'For insurers'],
    subtitle: [
      'Pengajuan kendaraan dari perusahaan dan mitra SurePath sampai di Portal Asuransi dengan data lengkap dan foto yang sudah diperiksa.',
      'Vehicle submissions from SurePath companies and partners reach the Insurer Portal with complete data and checked photos.',
    ],
    sections: [
      {
        heading: ['Yang Anda terima', 'What you receive'],
        body: [
          ['Data kendaraan yang dibaca dari STNK dan dicek ulang oleh pengaju', 'Vehicle data read from the STNK and checked again by the submitter'],
          ['Hasil pemeriksaan foto: skor dari aturan tetap, pelat dan nomor rangka dicocokkan dengan STNK, dan foto yang pernah dipakai ditandai', 'Photo check results: a score from fixed rules, plate and chassis matched with the STNK, and reused photos flagged'],
          ['Hanya pengajuan untuk perusahaan Anda. Mitra tampil dengan kodenya, bukan nama atau kontaknya', 'Only submissions for your company. Partners appear by code, not by name or contact'],
        ],
      },
      {
        heading: ['Yang Anda lakukan di Portal Asuransi', 'What you do in the Insurer Portal'],
        body: [
          ['Meninjau data, dokumen, dan foto setiap berkas', 'Review the data, documents, and photos of each file'],
          ['Meminta foto tambahan atau foto ulang', 'Ask for extra photos or a retake'],
          ['Menyetujui dan mengunggah e-polis', 'Approve and upload the e-policy'],
          ['Menolak dengan alasan tertulis, supaya pengaju bisa memperbaiki dan mengirim ulang', 'Decline with a written reason, so the submitter can fix and resend'],
        ],
      },
      {
        heading: ['Mulai bekerja sama', 'Starting to work together'],
        body: [
          'Hubungi tim SurePath di halo@myinsurepath.com. Kami membahas produk, tarif, dan aturan penerimaan Anda, lalu membuka akun Portal Asuransi untuk tim Anda.',
          'Contact the SurePath team at halo@myinsurepath.com. We go through your products, rates, and acceptance rules, then open Insurer Portal accounts for your team.',
        ],
      },
    ],
    ctaLabel: ['Hubungi tim SurePath', 'Contact the SurePath team'],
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
