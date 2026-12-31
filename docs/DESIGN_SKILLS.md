# SurePath Installed Design Skills Catalog

Dokumen ini mencatat lima suite skill desain resmi dari GitHub yang telah dipasang di ekosistem agen SurePath dan harus dijalankan otomatis sesuai konteks pekerjaan UI/UX, gerak, Figma, dan audit sebelum merge.

Semua skill ini bekerja **di bawah** aturan SurePath di [`docs/DESIGN_SYSTEM.md`](DESIGN_SYSTEM.md) (keputusan pemilik §11, bahan §3, dan aturan tetap §12–§16) dan [`AGENTS.md`](../AGENTS.md). Jika ada konflik dengan kebijakan SurePath (mis. larangan warna biru, larangan emoji di UI, lantai teks `11px`, atau izin akses), aturan SurePath selalu menang.

---

## 1. Daftar 5 Skill Desain Terpasang

| # | Skill Terpasang | Sumber Resmi GitHub | Kapan Dijalankan Otomatis |
|---|---|---|---|
| **1** | `impeccable` | [`pbakaus/impeccable`](https://github.com/pbakaus/impeccable) | Audit desain, skor kualitas UI, critique, polish, hardening, dan perbaikan hirarki sebelum rilis. |
| **2** | `emil-design-eng` & `review-animations` | [`emilkowalski/skills`](https://github.com/emilkowalski/skills) | Saat membangun atau mereview animasi, press/hover states, popover origin, spring physics, dan transisi sebelum ship. |
| **3** | `design-taste-frontend` *(Taste Skill)* | [`Leonxlnx/taste-skill`](https://github.com/Leonxlnx/taste-skill) | Saat membangun atau meredesain landing page / marketing site: plain copy, satu sistem desain, foto nyata, cek lintas ukuran layar. |
| **4** | `figma-design-to-code` & `figma-use` | [`figma/mcp-server-guide`](https://github.com/figma/mcp-server-guide) | Wajib dipanggil sebelum `get_design_context` atau `use_figma` untuk mengubah frame Figma ke kode atau menulis kembali ke Figma. |
| **5** | `frontend-design` | [`anthropics/skills`](https://github.com/anthropics/skills/tree/main/skills/frontend-design) | Saat membangun tampilan atau komponen frontend baru agar memiliki arah visual yang khas dan tidak terlihat generik / AI-slop. |

---

## 2. Alur Eksekusi Otomatis Untuk Setiap Tugas UI

1. **Membangun halaman / landing page baru:** muat `frontend-design` + `design-taste-frontend` bersama `docs/DESIGN_SYSTEM.md` §16.
2. **Bekerja dengan frame Figma:** muat `figma-design-to-code` sebelum `get_design_context`, dan `figma-use` sebelum `use_figma`.
3. **Menambah atau mengubah animasi / interaksi:** muat `emil-design-eng`, lalu jalankan review menggunakan `review-animations` sebelum commit.
4. **Audit & polish sebelum rilis:** jalankan `impeccable` (audit/critique/polish) + `node scripts/check-design-polish.mjs` untuk memverifikasi seluruh gerbang kualitas.

---

## 3. Baseline Audit Awal (15 Des 2026)

Hasil pemeriksaan otomatis lintas skill terhadap codebase SurePath saat pemasangan:

| Pemeriksaan | Sumber Skill | Hasil | Status |
|---|---|---|---|
| 22 Aturan Polish Guard (`check-design-polish.mjs`) | SurePath + Impeccable | 332 berkas lolos | **PASS** |
| Penggunaan `ease-linear` pada UI motion | Emil Kowalski (`review-animations`) | 0 temuan | **PASS** |
| Guard `prefers-reduced-motion` / `useReducedMotion` | Emil Kowalski + §12 | 170 guard aktif | **PASS** |
| Warna hitam murni `#000000` di `src/styles/` | Taste Skill + §16.1/#3 + §16.4/#1 | 0 temuan | **PASS** |
| Durasi panjang `duration-700` / `duration-1000` | Emil Kowalski + §16.2/#4 | 14 temuan legacy | Pantau & rapikan bertahap |
| Bayangan berat `shadow-2xl` di portal | Impeccable + §16.1/#1 | 15 temuan legacy | Pantau & rapikan bertahap |
| `transition-all` legacy di komponen lama | Emil Kowalski (`review-animations`) | 407 temuan legacy | Dilarang tambah baru; ganti bertahap saat menyentuh file |
