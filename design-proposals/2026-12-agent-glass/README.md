# Kaca Pagi v2 — "Light Frost" · Redesign UI semua halaman apps mitra (Agent)

> Proposal arah visual (mockup interaktif, **bukan implementasi**). Dibuat mengikuti
> konvensi `design-proposals/` dan aturan `design.md` §16: tidak mengubah perilaku
> apa pun — ini bahan keputusan owner, bukan klaim "sudah dirilis".

## Cara melihat

Buka **`agent-glass.html`** (mandiri, tanpa dependensi) di browser — idealnya
lebar layar ≥ 420px. Semua layar bisa diklik:

- **Dock bawah**: Beranda · Polis · **Buat** (oranye) · Dompet · Profil
- **Menu pil di topbar**: Ringkasan · Klien · Klaim · Perpanjangan · Jaringan ·
  Peringkat · Endorsemen · Tarik Dana · Komisi · Pathy
- **Kartu aksi di Beranda** juga menavigasi ke tiap layar
- **Lonceng** membuka drawer notifikasi kaca; **Pathy** membuka lapisan chat mengambang
- **Mode gelap**: Profil → "Ganti tema" (mengikuti `sp_dark_mode`)

Cakupan: **semua 12 layar** apps mitra + drawer notifikasi + Pathy overlay.
`VERIFICATION.md` = hasil verifikasi visual otomatis (headless Chromium): 14
tangkapan layar semua layar, terang + gelap — regenerasi dengan
`node design-proposals/2026-12-agent-glass/verify.mjs`.

## Arah desain — minimalisme + glassmorphism

Kelanjutan langsung bahasa **"Kaca Pagi"** (`src/styles/agent-glass.css`, v2.9.0)
yang hari ini baru menutupi shell (topbar, dock) + lapisan penyelaras CSS untuk
layar dalam. Proposal ini menuntaskan arah itu **per layar**, dengan dua aturan:

1. **Minimalisme**: kanvas hampir polos, tanpa garis pemisah tebal, hierarki lewat
   tipografi + whitespace; satu aksen oranye yang hemat (aksi "Buat", penanda
   belum dibaca, momen perlu perhatian) — persis ranking warna `design.md` §2.
2. **Glassmorphism**: panel kaca `rgba(255,255,255,.58)` + `backdrop-filter:
   blur(24px) saturate(160%)`, tepi kaca 1px, bayangan hijau lembut — dan
   **cahaya aurora hijau di belakang kaca** supaya blur terbaca sebagai
   kedalaman, bukan dekorasi. Fallback `@supports` → opasitas naik (WebView lama).

Resep inti (semua sudah menjadi token di `agent-glass.html`, siap dipindah ke
`agent-glass.css` produk):

| Peran | Nilai |
|---|---|
| Kanvas | `#f6f9f8` + aurora radial (hijau merek + semburat oranye samar) |
| Kaca | `rgba(255,255,255,.58)` / kuat `.84` · blur `24px` saturasi `160%` |
| Tepi | `rgba(255,255,255,.9)` + hairline `rgba(4,120,87,.10)` |
| Bayangan | inset 1px putih + `0 22px 44px -28px rgba(0,56,44,.30)` |
| Kartu utama | gradasi hijau tua `#00382c → #067a55` + panel kaca putih di atasnya |
| Aksen | oranye `#f97316` — hanya tombol "Buat", badge belum dibaca, momen "segera" |
| Mode gelap | kembaran token lengkap (`--green-ink:#34e39a`, kaca gelap `rgba(24,36,31,.6)`) |

## Inventaris layar (12 + 2 lapisan)

| Layar | Isi pokok | Resep kaca khas |
|---|---|---|
| Beranda | dompet hero + target, grid aksi 8, KPI, tugas, komisi terbaru | hero hijau + kartu kaca + aurora |
| Polis & Penawaran | pil filter, daftar pesanan berstatus, alur pesanan 4-node | baris kaca + titik status |
| Buat Penawaran | wizard 4 langkah, deteksi plat (AI), kartu jaminan, bar premi lengket | input kaca + bar premi hijau berkaca |
| Klien | pencarian, pil filter, daftar klien berstatus | baris kaca + chip status |
| Klaim | kartu klaim + alur 4-node + panggilan aksi foto | kartu kaca per klaim |
| Komisi | hero bulan ini + riwayat + catatan settle | hero hijau + baris kaca |
| Dompet | saldo hero, penarikan berjalan, tier persetujuan L1/L2/L3, ledger | hero + panel kaca putih di atas hijau |
| Peringkat | hero peringkat, podium 3, papan nasional | tile peringkat di atas kaca |
| Perpanjangan | statistik, kartu jatuh tempo + tombol Kirim/Chat | kartu kaca + chip "segera" |
| Jaringan | hero jaringan, kode referral, downline | kartu kode putus-putus di atas tint |
| Endorsemen | daftar permintaan + edukasi arti endorsemen | baris kaca |
| Profil | kartu profil, pengaturan (tema!), dokumen, keluar | setrow kaca + toggle |
| + Notifikasi | drawer sheet kaca dengan item belum-dibaca oranye | sheet kaca kuat |
| + Pathy | overlay chat mengambang + disclaimer wajib | sheet kaca di atas veil blur |

## Kepatuhan design.md (checklist QA §14)

- [x] Semua teks ≥ 11px (lapisan `text-2xs` setara)
- [x] Tidak ada hex liar di komponen — semua warna lewat token `--*-`
- [x] Mode gelap tersedia dan teruji (apps mitra memang mendukung `sp_dark_mode`)
- [x] Fokus keyboard terlihat (ring hijau `:focus-visible`), target sentuh ≥ 44px
- [x] `prefers-reduced-motion` mematikan semua animasi
- [x] Ikon satu bahasa goresan SVG; **tanpa emoji** sebagai ikon
- [x] Copy Bahasa Indonesia, diagnostik, disclaimer Pathy tidak dihapus
- [x] Angka uang format `Rp x.xxx.xxx` konsisten
- [x] Verifikasi visual melekat: `VERIFICATION.md` (14 tangkapan layar via `verify.mjs`)

## Rencana implementasi (setelah arah disetujui owner)

1. **Token**: pindahkan token proposal ke `src/styles/agent-glass.css` (ganti nilai
   `--ag-*` lama; sepenuhnya kompatibel — nama kelas tidak berubah).
2. **Primitive**: perluas `components/agent/ui/kit` dengan `AgGlassCard`,
   `AgHeroCard`, `AgFlowTracker`, `AgStatusChip`, `AgSettingRow` (semua sudah
   dipetakan 1:1 dari mockup) — jangan duplikasi, komponen lama dipindah ke
   primitive baru satu per satu.
3. **Per layar**: urutan migrasi disarankan Beranda → Dompet → Polis → Buat →
   Klien → Klaim → Komisi → Perpanjangan → Jaringan → Peringkat → Endorsemen →
   Profil (dari yang paling sering dilihat).
4. **Verifikasi**: Playwright screenshot per layar, terang + gelap, 360px & 390px.

Mockup ini tidak menyentuh logika bisnis apa pun: alur pesanan, tier persetujuan
penarikan, perhitungan komisi, dan gerbang verifikasi tetap sebagaimana adanya —
yang diubah hanya lapisan visual.
