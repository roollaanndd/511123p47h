# Living Terrace

> **Catatan v2.33.0.** Untuk Apps Mitra (`/agapps`), dokumen ini sudah diarsipkan; panduan yang berlaku `docs/design/AGENT_APP_STANDARD.md` §0. Untuk B2B dan Insurer dokumen ini masih berlaku.

*Filosofi visual SurePath untuk Agent, B2B, dan Insurer apps (v2.13).*

Living Terrace adalah gerakan visual tentang lahan berundak yang dirawat bertahun-tahun: setiap
garis kontur adalah satu musim kerja, setiap lapisan menopang lapisan di atasnya. Bentuk dasarnya
selalu lengkung yang sabar, bukan sudut yang tergesa. Komposisi dibangun dari tumpukan pita
horizontal yang bergeser sedikit demi sedikit, sehingga mata naik dari bawah ke atas seperti
mendaki sawah: tenang di bawah, terang di puncak. Karya ini harus tampak dikerjakan berjam-jam
oleh tangan yang sangat terlatih; tidak ada lengkung yang kebetulan.

Warna bekerja seperti cuaca di lahan itu. Hijau hutan memikul massa, hijau daun membawa cahaya,
dan putih bukan "kosong" melainkan kabut pagi yang memberi napas. Hanya satu aksen hangat yang
boleh muncul sekali, seperti matahari terbit di ujung bukit. Latar tidak pernah kebiruan. Setiap
transisi warna dikalibrasi dengan teliti, hasil kerja pelan yang dipertahankan sampai tepi
terakhir.

Skala dipakai untuk membedakan peran: satu bentuk besar yang jelas sebagai jangkar, lalu
pengulangan kecil yang rapat (titik, garis tipis, kotak) sebagai tekstur pengamatan. Ritme lahir
dari pengulangan yang disengaja, dengan spasi mengikuti kelipatan delapan. Ruang kosong dijaga
sama seriusnya dengan ruang terisi. Eksekusi harus setingkat master: tepi bersih, jarak seragam,
tidak ada elemen yang bertabrakan.

Kata-kata hampir tidak ada. Bila perlu, satu frasa pendek seperti label pada diagram lapangan,
tipis dan tenang. Informasi hidup di bentuk, bukan di paragraf. Gerak mengikuti hukum yang sama:
muncul pelan, mendarat dengan pegas yang ringan, dan diam ketika pengguna meminta ketenangan.
Setiap detail adalah hasil ketelitian yang dikerjakan dengan penuh perhatian.

## Terjemahan ke produk
- **Agent (tenaga penjual):** bukit berundak + koin dan perisai yang melayang; hangat, bersemangat.
- **B2B (armada/korporat):** deretan gedung dan kendaraan dalam ritme grid; tertata, terpercaya.
- **Insurer (penanggung):** tumpukan dokumen, cap, dan perisai; teliti, tenang.
- **Gerak:** spinner, centang tergambar, hold-to-fill, slide-to-confirm, shake saat gagal, heart pop,
  grow-to-screen (`components/ui/motion`). Semuanya mematuhi `prefers-reduced-motion`.
- **Spasi:** kelipatan 8 px (4 untuk detail halus); radius 16-24 px; satu fokus per layar.
- **Referensi pola superapp Indonesia:** kartu saldo ringkas ala DANA/OVO, grid layanan bulat ala
  Gojek, kartu pasar/performa ala Pluang. Yang diambil hanya pola interaksi, bukan aset merek.
