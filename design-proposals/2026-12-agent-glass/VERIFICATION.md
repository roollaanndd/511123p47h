# Verifikasi — Kaca Pagi v2 (semua layar apps mitra)

Dijalankan pada mockup `agent-glass.html` (headless Chromium, viewport 900×980;
regenerasi dengan `node verify.mjs`). Mengikuti design.md §13.6 — klaim visual
disertai verifikasi.

## Hasil

| Layar | Mode | Hasil |
|---|---|---|
| home | light | ok |
| policy | light | ok |
| quotes | light | ok |
| clients | light | ok |
| claims | light | ok |
| commission | light | ok |
| wallet | light | ok |
| leaderboard | light | ok |
| renewals | light | ok |
| network | light | ok |
| endorsements | light | ok |
| profile | light | ok |
| home | dark | ok |
| notif-drawer | light | ok |

**Kesalahan JS (pageerror): 0.**

## Temuan revisi QA (sudah diterapkan sebelum commit)

1. **Keterbacaan kaca** — aurora hijau diperkuat (blob lebih besar + opasitas)
   agar `backdrop-filter` terbaca sebagai kedalaman, bukan kartu putih datar.
2. **Jarak bawah** — padding bawah layar dinaikkan agar konten terakhir tidak
   tertutup dock (dock mengambang, `env(safe-area-inset-bottom)` di produk).
3. **Bar premi lengket** — label "Estimasi premi · th 1" + angka `white-space:nowrap`
   (sebelumnya patah "Rp" sendirian).
4. **Chip klaim** — "Butuh foto tambahan" dipendekkan menjadi "Perlu foto"
   (sebelumnya wrap dan menabrak judul kartu).
5. **Kartu penarikan Dompet** — judul + nominal dipisah dua baris, nominal
   diringkas ("Rp 5.000.000 · BCA ****4412").
6. **Mode gelap** — token `--green-ink`/`--orange-ink` diberi kembaran terang
   (`#34e39a`/`#fdba74`); ikon pada tile jelas terbaca.
7. **Emoji medali podium** diganti tile peringkat bernomor (aturan design.md §6).

## Checklist QA design.md §14

- Teks terkecil = 11px (chip/label kecil) — lulus
- Target sentuh ≥ 44px (tombol 46px, pil 38px+area, dock 54px) — lulus
- Fokus keyboard `:focus-visible` ring hijau — lulus
- `prefers-reduced-motion` mematikan semua animasi — lulus
- Mode gelap lengkap & teruji — lulus
- Tanpa emoji sebagai ikon; satu bahasa ikon SVG — lulus
- Copy Indonesia, disclaimer Pathy dipertahankan — lulus
