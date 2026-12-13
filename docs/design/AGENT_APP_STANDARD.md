# Standar Desain Apps Mitra (Agent) — Persyaratan Minimum

Status: berlaku mulai v2.14.0. Pelengkap `docs/DESIGN_SYSTEM.md` dan `docs/AGENT_UI_KIT.md`; bila bertentangan, dokumen ini yang berlaku untuk portal `/agapps`.

Dasar: perbandingan jujur layar Apps Mitra dengan aplikasi quick-commerce Astro (Desember 2026). Yang diambil adalah **pola informasi**, bukan warna, ilustrasi, atau aset merek mereka.

## 1. Prinsip

1. **Satu aksi dominan per layar.** Beranda: "Jual polis". Tidak ada dua tombol utama bersaing.
2. **Uang dan produk di atas lipatan.** Saldo/komisi dan rel produk harus terlihat tanpa menggulir di layar 390×844. Hero dekoratif berada di bawahnya, bukan di atasnya.
3. **Setiap kartu menjual.** Kartu produk menampilkan alasan bertindak (lencana komisi), bukan hanya nama.
4. **Hari ini dulu.** Hal yang butuh tindakan (draf penawaran, komisi menunggu bayar, perpanjangan jatuh tempo) muncul sebelum fitur umum.
5. **Tenang dan tepercaya.** Konteks OJK dan DOKU: tidak ada gaya stiker/starburst, tidak ada biru jenuh, tidak ada kepadatan ritel.

## 2. Persyaratan minimum (wajib lolos sebelum rilis)

| # | Persyaratan | Cara memeriksa |
|---|---|---|
| R1 | Di Beranda, saldo dan rel "Jual sekarang" terlihat penuh di 390×844 tanpa gulir | Screenshot Playwright |
| R2 | Kartu produk yang punya riwayat komisi menampilkan "Rata-rata Anda X%". Tanpa riwayat: **tidak ada lencana**. Tarif tidak boleh dikarang | Tinjau `ownRateByProduct` di `AgentHome.tsx` |
| R3 | Blok "Perlu ditindak hari ini" hanya tampil bila ada isi nyata; tiap baris membuka layar tujuan | Uji manual dengan draf/komisi PENDING |
| R4 | Tidak ada konten terbaca di celah bawah dock (scrim `.ag-dock-wrap::before`) | Screenshot setelah gulir |
| R5 | Asisten Pathy tidak menutupi nominal, tombol, atau lencana: peluncur melayang disembunyikan di Beranda (kartu Pathy sudah ada) dan menyingkir saat menggulir turun di layar lain | Gulir layar daftar |
| R6 | Angka uang memakai angka tabular (`ag-num`), bukan monospace | `grep "font-mono" components/agent` hanya boleh untuk kode/nomor dokumen |
| R7 | Satu sumber data untuk angka yang sama; tidak ada "0 polis" di sebelah daftar yang berisi | Bandingkan stat dan daftar |
| R8 | Palet dari logo: forest `#187038`, leaf `#8DC63F`, plus nada kategori sun/clay/jade/plum dari `agent-terrace.css`; kanvas `#F5F5F3` dengan pita kepala per layar (Beranda dan Profil: pita hutan); kartu konten putih; tanpa biru. Diubah v2.15.0 atas permintaan pemilik, lihat `AGENT_VISUAL_REFRESH.md` | Token `--agt-*`, `--sp-forest`, `--sp-leaf`; screenshot 13 layar terang dan gelap |
| R9 | Teks antarmuka Bahasa Indonesia; label tidak terpotong ("Perpanja…") | Tinjau di 360 px |
| R10 | Gerak menghormati `prefers-reduced-motion` dan `prefers-reduced-transparency` | Sudah ditangani di `agent-glass.css` |
| R11 | Rasa aplikasi: tidak bisa pinch/double-tap zoom di `/agapps` dalam konteks apa pun (termasuk setelah navigasi SPA dari `/`), dan kolom isian minimal 16 px | `claimPortalViewportLock` di `AgentPortal`; uji `pathyService.test.ts` ("locks a portal mounted inside the website document") |
| R12 | Dock selalu menunjukkan posisi: tab aktif punya pil tint di belakang ikon + label tebal; layar dari menu atas menyalakan tab induknya (`DOCK_PARENT`) | Screenshot Klien/Klaim: Beranda menyala |
| R14 | Dock menyingkir saat gulir turun dan kembali sebagai pil ringkas saat gulir naik (penuh di puncak); tidak menyingkir saat lembar menu atau pintasan terbuka (`useAutoHideNav`, v2.30.0) | `services/__tests__/navAutoHide.test.tsx` |
| R13 | Radius: kartu 20 px, kolom/tombol 12 px, chip penuh. Tidak ada kotak bersudut tajam | Screenshot 12 layar |

## 3. Urutan Beranda (baku)

1. Bilah atas
2. Kartu saldo (`ag-hero`): Jual polis, Tarik dana
3. Rel produk "Jual sekarang" + lencana komisi
4. "Perlu ditindak hari ini" (draf, komisi menunggu bayar)
5. Kartu "Pasang Apps Mitra di HP" (hanya ponsel, hilang setelah terpasang; v2.18.0)
6. Perpanjangan (`RenewalAlerts`)
7. Pintasan bundar (Kalkulator, Kutipan PDF, Komisi, Peringkat)
8. Kartu krem "Cara kerja komisi" (ilustrasi `banner-sell`, membuka panduan 4 langkah)
9. Kartu Pathy
10. Kinerja bulan ini, Fitur mitra, promo, Komisi terbaru

Layar baru mengikuti urutan ini: aksi dan uang dulu, edukasi belakangan.

## 4. Yang diadopsi dari Astro dan statusnya

| Pola | Status |
|---|---|
| Rel produk satu ketukan menuju penawaran | Ada; dinaikkan ke posisi 3 |
| Lencana komisi di kartu produk | Selesai (tarif riil milik mitra) |
| Blok "Perlu ditindak hari ini" | Selesai (draf, komisi PENDING; perpanjangan lewat `RenewalAlerts`) |
| Asisten berlabel yang tidak menutupi konten | Sebagian: peluncur menyingkir; label teks belum |
| Satu kolom cari di atas ("Cari klien, polis, plat") | **Belum**; kandidat PR berikutnya |
| Banner carousel kecil (target bulanan, tantangan tier) | **Belum**; kandidat PR berikutnya |

## 5. Yang sengaja tidak diadopsi

- Biru jenuh dan gaya stiker/starburst.
- Kepadatan ritel (banyak harga coret, kupon bertumpuk).
- Ilustrasi, ikon, dan aset merek Astro. Tidak boleh disalin.

## 6. Cara memperbarui standar ini

Ubah persyaratan hanya bersama bukti (screenshot atau uji). Tambahkan baris ke `docs/CHANGELOG.md` dan perbarui tabel R1–R10 di sini.
