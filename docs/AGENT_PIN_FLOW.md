# Alur PIN Agen SurePath (v2.9.16)

## Ringkas

Portal agen dikunci dengan PIN 6 digit. PIN diminta saat agen membuka portal
dalam sesi baru dan setiap kali perangkat sudah 30 menit tanpa aktivitas.
Login email/password tetap berlaku seperti biasa — PIN adalah lapisan kedua
yang melindungi perangkat yang sudah login dan ditinggalkan.

## Status dan transisi

| Kondisi | Layar | Aksi gateway |
| --- | --- | --- |
| `pin_configured = false` | Setup PIN (PIN + konfirmasi) | `set_pin` |
| `pin_configured = true`, kunci masih berlaku | Portal normal | — |
| `pin_configured = true`, idle ≥ 30 menit / kunci dipaksa | Unlock | `verify_pin` |
| Lupa PIN | Request OTP → reset | `request_pin_reset`, `reset_pin` |
| PWA/native standalone dibuka | Penanda sekali per akun | `mark_app_downloaded` |

`pin_configured` dibaca dari `get_my_profile`. Field `pin_hash`, `pin_salt`
sengaja **tidak** dikirim ke klien.

## Penyimpanan

**Server (sumber kebenaran)**

- `sp_users.pin_hash` (format v2, lihat di bawah), `pin_salt`, `pin_set_at`, `pin_failed_attempts`,
  `pin_locked_until`, `app_downloaded_at`.
- `sp_pin_resets` — OTP reset dalam bentuk hash, `expires_at`, `attempts`,
  `used_at`. RLS deny-all; semua akses lewat service-role `data-gateway`.
- Trigger `guard_sp_users_sensitive_self_updates()` menolak perubahan kolom
  tersebut lewat PostgREST oleh user biasa.

**Klien (hanya status UI, per akun)**

- `sp_pin_last_activity:<userId>` — cap waktu aktivitas terakhir (ms).
- `sp_pin_unlocked:<userId>` — `1` / `0`.
- `sp_pin_configured:<userId>` — cache hasil gateway, bukan rahasia.
- `sp_pin_app_downloaded_reported:<userId>` — penanda sudah melapor.

Mencuri localStorage tidak memberi PIN yang bisa dipakai: verifikasi tetap
terjadi di gateway dengan JWT pengguna yang sedang login.

## Kripto dan pembatasan

- PBKDF2-HMAC-SHA256, 210.000 iterasi, salt acak 16 byte, turunan 32 byte —
  identik dengan `services/authService.ts`.
- Hash dan perbandingan memakai WebCrypto satu implementasi
  (`supabase/functions/_shared/pin.ts`) agar Deno dan Vitest identik.
- 5 PIN salah → kunci 15 menit (`pin_locked_until`).
- Rate limit DB-backed via `sp_rate_limits`: set 10/jam, verify 20/jam,
  request reset 3/jam, verifikasi OTP 10/jam (per akun).
- OTP reset: 6 digit, TTL 10 menit, maksimal 5 attempt, sekali pakai.
- Jejak di `sp_activity_log` hanya nama aksi + status + HTTP status + kunci
  parameter. Nilai `pin` dan `code` tidak pernah masuk kolom `detail`.

### Format hash dan kunci server

Pemilik sesi bisa membaca `pin_hash` dan `pin_salt` barisnya sendiri lewat REST
(izin SELECT tabel tidak diubah karena klien memakai `select('*')`). Enam digit
hanya sejuta kemungkinan, jadi hash biasa bisa ditebak di luar server tanpa kena
batas 5 kali salah. Karena itu:

| Format | Isi `pin_hash` (selalu 44 karakter) | Ciri |
| --- | --- | --- |
| v1, lama | base64 PBKDF2 | berakhir `=` |
| v2, sekarang | `2` + base64 HMAC-SHA256(kunci lada, v1) tanpa `=` | tidak berakhir `=` |

- Kunci lada diturunkan dari `SUPABASE_SERVICE_ROLE_KEY` dengan label
  `pin-pepper-v1` (cara yang sama dengan tautan SPPA, label berbeda). Tidak
  pernah disimpan di database.
- Hash v1 dinaikkan ke v2 saat agen membuka aplikasi (`get_my_profile`, tanpa
  PIN) atau saat PIN benar dimasukkan. `pin_set_at` tidak berubah.
- **Sisa risiko:** hash v1 yang sudah terbaca orang lain sebelum dinaikkan tetap
  bisa ditebak. Bila ada dugaan kebocoran, minta agen membuat ulang PIN lewat
  kode email. Yang belum dinaikkan: `select count(*) from sp_users where pin_hash like '%='`.
- **Rollback kode:** gateway versi lama tidak mengenal v2 dan akan menjawab "PIN
  salah". Agen yang sudah dinaikkan harus membuat ulang PIN lewat kode email.

### Rotasi kunci

Mengganti service-role key ikut mengganti kunci lada. Tanpa langkah di bawah,
semua PIN dijawab "salah" lalu terkunci.

1. Sebelum mengganti kunci, simpan service-role key yang lama sebagai secret
   edge function `PIN_PEPPER_PREVIOUS`.
2. Ganti service-role key. PIN dicek dengan kunci baru, lalu kunci lama; yang
   cocok dengan kunci lama langsung ditulis ulang dengan kunci baru.
3. Setelah 30 hari, hapus `PIN_PEPPER_PREVIOUS`. Agen yang belum membuka
   aplikasi selama itu membuat ulang PIN lewat kode email.

Bila kunci lama diganti karena **bocor**, jangan pakai langkah 1: kosongkan PIN
(`update sp_users set pin_hash=null, pin_salt=null, pin_set_at=null`) supaya
setiap agen membuat PIN baru.

## Penahanan 24 jam untuk PIN pertama

`set_pin` hanya butuh sesi, jadi sesi yang dicuri bisa membuat PIN sendiri.
Karena itu PIN yang dibuat lewat `set_pin` belum bisa dipakai menarik dana atau
menukar koin selama 24 jam sejak `pin_set_at`: 403 `PIN_HOLD` dengan `opens_at`.
Membuka kunci aplikasi (`verify_pin`) tidak ditahan.

PIN dari kode email tidak ditahan. Pembedanya tanpa kolom baru: `reset_pin`
menulis `sp_pin_resets.used_at` sama persis dengan `sp_users.pin_set_at`. Bila
riwayat itu gagal dibaca, aksi uang ditolak. Kode email diklaim lebih dulu dan
hanya bisa dipakai sekali.

## Idle watcher

`App.tsx` memasang pendengar `pointerdown`, `keydown`, `scroll`, `focus`,
`visibilitychange`, plus timer 30 detik. Setiap event:

1. Jika idle ≥ 30 menit → tandai kunci, tampilkan gate, **lalu** baru catat
   waktu. Urutan ini penting agar klik pertama setelah kembali tidak
   menghapus penanda idle.
2. Jika belum idle → perbarui cap waktu.

Saat logout, seluruh state PIN akun tersebut dihapus.

## Catatan operasional

- Setiap perubahan `supabase/functions/**` wajib di-deploy ulang
  `data-gateway` lewat `.github/workflows/deploy-edge-functions.yml`.
- Migrasi: `supabase/migrations/20261119130000_agent_pin_idle.sql`.
- `RESEND_API_KEY` (atau `RESEND_KEY`) harus tersedia di edge function untuk
  fitur lupa PIN. Tanpa itu, `request_pin_reset` menolak dengan 503.
- Token Supabase/GitHub hanya lewat GitHub Secrets — tidak pernah ditulis ke
  berkas repo.

## Tampilan (v2.25.0)

- `components/agent/AgentPinGate.tsx` memakai `CodeDigits` (6 kotak) dan `PinKeypad`.
  Begitu digit ke-6 diisi, PIN langsung dikirim ke `verify_pin` / `set_pin` /
  `reset_pin` tanpa tombol.
- PIN salah: pesan dari gateway ("PIN salah. Sisa N percobaan."), kotak bergetar,
  lalu kosong. Status 423 atau `locked_until` menampilkan hitung mundur dan
  menonaktifkan keypad; jalan keluarnya "Reset PIN lewat email".
- Setup menolak PIN lemah (`isWeakPin`) sebelum dikirim.
- `services/db.ts` meneruskan field tambahan dari body error (`remaining`,
  `locked_until`) dan hanya mengulang 401 yang berarti sesi ditolak
  (`isSessionRejection`), jadi satu PIN salah tidak lagi terhitung dua kali.


### Animasi (v2.25.1)

- `CodeDigits` (motion/react): digit/titik masuk dengan pegas, prop `checking`
  (gelombang pelan saat server memeriksa) dan `success` (kotak hijau berurutan,
  memantul, kilau). Getar salah tetap lewat `errorKey`.
- `PinKeypad`: `whileTap` skala 0.9, riak dari titik sentuh, getar `useHaptic`
  (`tap` untuk angka, `selection` untuk hapus; hormati `sp_haptics_off`).
- `AgentPinGate`: langkah (`enter`/`confirm`/`pin`/`forgot`/`code`/`newPin`/
  `confirmNew`) berganti lewat `AnimatePresence mode="wait"` geser 28px;
  sukses mengganti ikon dengan `AnimatedCheck` dan membuka portal setelah 650 ms.
- Semua gerak mati bila `prefers-reduced-motion`.
