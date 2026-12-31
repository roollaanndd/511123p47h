# Polis manual

Untuk polis yang ditutup lewat telepon, kunjungan, atau email, lalu diproses admin di luar aplikasi. Setelah disetujui, polisnya menjadi satu order terbit seperti order lain: masuk produksi, tier, peringkat, laporan, dan pengingat perpanjangan mitra, beserta komisi dan koinnya.

Jangan memakai "Tambah komisi manual" untuk kasus ini. Menu itu hanya menambah uang, tanpa polis dan tanpa produksi.

## Alur

1. **Dicatat.** Admin atau keuangan mengisi menu Polis manual dan mengunggah berkas polisnya. Foto polis dibaca Pathy sebagai usulan, orang yang memeriksa.
2. **Diajukan.** Isian terkunci. Nomor polis yang sudah ada di SurePath ditolak, dibandingkan tanpa spasi, tanda baca, dan besar kecil huruf.
3. **Disetujui orang kedua.** Siapa pun yang membuat, mengubah, atau mengajukan tidak bisa menyetujui. Saat disetujui, database membuat ordernya.
4. **Premi dicatat.** Siapa yang membayar, kapan, berapa, ke mana, dan buktinya. Cicilan dicatat satu per satu. Setiap pembayaran dipastikan orang lain sebelum dihitung.
5. **Komisi dan koin cair** satu kali, lewat pemicu yang sama dengan order biasa, saat polis terbit dan premi lunas.
6. **Ditarik.** Penarikan dompet dipasangkan dengan komisi yang masuk lebih dulu, jadi linimasa polis menunjukkan kapan komisinya ditarik dan kapan sampai di rekening.

## Aturan uang

- Rumusnya `computeAgentEarnings`, sama dengan order di aplikasi: premi pokok ditambah perluasan, dikali tarif, dikurangi diskon ke nasabah. Biaya polis dan materai tidak dihitung.
- Tarif diambil dari menu Produk. Bila belum ada, atau sengaja berbeda, tarifnya diajukan dengan alasan dan hanya Master Admin atau Direktur Keuangan yang bisa menyetujui. Batasnya 30%.
- Tidak ada layar yang menerima nominal komisi atau koin.
- Bila nasabah membayar langsung ke asuransi, komisi mitra bisa ditahan sampai komisi dari asuransi masuk ke SurePath (`earnings_hold`).

## Koreksi

Tidak ada yang dihapus. Pembatalan diminta satu orang dan disetujui orang lain, lalu komisi dan koin dibalik dengan baris baru. "Salah catat" menandai pembayarannya `VOID` dan membuka catatan pengganti. Komisi yang sudah terlanjur ditarik tercatat sebagai kekurangan yang harus diselesaikan dengan mitra.

## Data

| Tempat | Isi |
|---|---|
| `sp_offline_policies` | Isian, tarif, status, versi, dan siapa melakukan apa |
| `sp_offline_policy_documents` | Berkas di bucket privat `offline-policy-docs` |
| `sp_offline_policy_events` | Linimasa, hanya bertambah |
| `sp_policy_orders` | Order hasilnya, `entry_source = 'OFFLINE'` |
| `sp_payments` | Satu baris per pembayaran, `external_id = 'MANUAL-<uuid>'` |
| `sp_policy_revenue` | Pendapatan SurePath, `source = 'OFFLINE'` |

Tabelnya tertutup untuk pengguna biasa. Semua langkah yang menyentuh uang atau status dikerjakan fungsi `sp_offline_*` dalam satu transaksi.

## Siapa yang mencatat

Hanya admin dan keuangan SurePath yang membuat catatan, atas keputusan pemilik 31 Desember 2026. Mitra tidak bisa membuat, melapor, mengubah, atau mengunggah. Server menolaknya, dan database menolak catatan yang pembuatnya bukan peran pencatat.

Yang mitra lihat di Apps Mitra, menu Polis:

- Setelah diajukan: polisnya dengan status "Sedang diperiksa", tanpa nominal komisi dan koin karena angkanya masih bisa berubah.
- Setelah disetujui: order biasa bertanda "Dicatat SurePath", lengkap dengan premi, komisi, koin, dan linimasanya.
- Draf, catatan yang ditolak, dan catatan yang ditutup tidak terlihat mitra.

Draf yang tidak jadi dipakai ditutup dengan `sp_offline_close` dan alasannya. Catatannya tetap tersimpan, dan nomor polisnya bebas lagi.

## Memasang

1. Migrasi `20270101090000_offline_policies.sql`.
2. Deploy `data-gateway`.
3. Gabungkan web.

Menu tetap aman bila web lebih dulu tayang: daftarnya menampilkan "belum bisa dimuat", dan layar mitra tidak berubah.

## Uji

- `supabase/tests/offline-policies/jalankan.sh`: aturan database di PostgreSQL lokal, jalankan bukan sebagai root.
- `services/__tests__/offlinePolicy.test.ts` dan `offlinePolicyScreens.test.tsx`.

Pathy belum membaca PDF di menu ini, baru foto. PDF tetap bisa diunggah dan dibuka.
