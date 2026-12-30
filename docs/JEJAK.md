# Jejak aktivitas

Satu jejak untuk semua yang penting: email keluar, pengajuan, uang, akses, pengaturan, dan data yang dibuka atau diunduh. Berlaku sejak v2.107.0. Layarnya di **Admin > Jejak dan keamanan > Jejak aktivitas**, hanya untuk MASTER_ADMIN dan ADMIN.

## Satu kejadian

Setiap baris `sp_trail` menjawab: kapan, siapa, peran apa, melakukan apa, pada order atau mitra atau asuransi mana, dari apa menjadi apa, dan lewat mana.

| Kolom | Isi |
|---|---|
| `at`, `recorded_at` | Waktu kejadian dan waktu dicatat |
| `kind`, `event` | Jenis (`EMAIL`, `PENGAJUAN`, `UANG`, `AKSES`, `PENGATURAN`, `EKSPOR`, `BACA`, `SISTEM`) dan nama kejadian. Nama kejadian uang mengikuti kontrak data keuangan |
| `actor_id`, `actor_role`, `actor_label` | Pelaku. Kosong berarti sistem |
| `order_id`, `order_number`, `batch_id`, `agent_id`, `insurer_id`, `email` | Pengikat, supaya satu order bisa dibaca dari awal sampai akhir |
| `before`, `after`, `detail` | Yang berubah. Untuk data pribadi hanya nama kolomnya |
| `source` | Lewat mana: `app:admin`, `app:agent`, `app:insurer`, `fn:<fungsi>`, `cron:<jadwal>`, `resend`, `auth`, `db:<peran>`, atau `salinan` untuk catatan lama yang disalin |

Kalimat di layar ada di `services/jejak.ts`. Kejadian baru tanpa kalimat membuat uji `jejak.test.ts` gagal.

## Dari mana kejadian datang

1. **Pemicu database** (`20261231010100_sp_trail_triggers.sql`) untuk order, pembayaran, komisi, dompet, koin, penarikan, akun, login, order korporat, klaim, endorsemen, dokumen, perjanjian, pengaturan, dan `sp_email_log`. Dicatat dalam transaksi yang sama dengan perubahannya.
2. **Server** untuk hal yang tidak mengubah data: membuka atau mengunduh data (`TRAIL_READS` di `_shared/trail.ts`), permintaan yang ditolak, dan galat.
3. **Resend** lewat fungsi `resend-webhook`: dikirim, sampai, tertunda, ditolak, ditandai spam, gagal.

Pencatatan yang gagal tidak menggagalkan pekerjaannya, tetapi meninggalkan kejadian `trail_gap`, dan layar menampilkan "Perlu dicek".

### Menyebut pelaku

Klien database di server membawa header pelaku. Database hanya membacanya bila pemanggilnya kunci server.

```ts
import { trailCaller, trailHeaders } from '../_shared/trail.ts';
createClient(url, key, trailCaller('fn:nama-fungsi', caller));                          // ada pemanggil
createClient(url, key, { global: { headers: trailHeaders({ source: 'cron:nama' }) } }); // jadwal atau webhook
```

### Tabel baru

- Punya `status`: `CREATE TRIGGER sp_trail_on AFTER INSERT OR UPDATE OR DELETE ON public.<tabel> FOR EACH ROW EXECUTE FUNCTION public.sp_trail_file('<jenis>')`, lalu tambahkan `<jenis>` ke `BERKAS` di `services/jejak.ts`.
- Pengaturan: pemicu yang sama dengan `sp_trail_setting()`. Kolom rahasia disamarkan otomatis menurut namanya.
- Email baru: kirim `no_order` di `vars` `sendCatalogEmail`, supaya emailnya terikat ke order.

## Tidak bisa diubah

- `sp_trail` dan `sp_trail_seals` hanya bisa ditambah. Pemicu menolak UPDATE, DELETE, dan TRUNCATE untuk semua peran, dan hak tulisnya dicabut dari peran aplikasi.
- Setiap 10 menit baris baru **disegel**: sidik SHA-256 atas isinya dan segel sebelumnya. Mengubah atau menghapus satu baris membuat segel itu dan semua segel sesudahnya tidak cocok.
- Setiap hari pukul 02.35 WIB seluruh segel dihitung ulang (`sp_trail_check`). Hasilnya tampil di layar dan di laporan harian.
- Sidik terakhir ikut di email laporan harian, jadi ada salinannya di luar database.

Memeriksa sendiri: `SELECT * FROM public.sp_trail_verify();` (satu baris per lama simpan, `reason` kosong berarti utuh).

## Yang tidak pernah dicatat

Kata sandi, kode, PIN, token, tautan pribadi, isi dokumen, serta nomor KTP, NPWP, kartu, dan rekening. Teks bebas dilewatkan `sp_trail_clean`, judul email dilewatkan `sp_trail_subject`. Ketentuan pendapatan SurePath hanya disebut berubah, angkanya tetap di Admin > Keuangan.

## Lama simpan

| `keep` | Lama | Untuk |
|---|---|---|
| `panjang` | 10 tahun | Pengajuan dan uang |
| `sedang` | 5 tahun | Email, akses, pengaturan, unduhan, sistem |
| `pendek` | 2 tahun | Data yang dibuka |

`sp_trail_prune` menghapus per segel utuh dan meninggalkan kejadian `trail_pruned`, jadi rantainya tetap bisa diperiksa.

## Kabar pengiriman dari Resend

- `resend-webhook` dideklarasikan `verify_jwt = false`. Tanda tangan Svix diperiksa di database (`sp_trail_resend`), tempat rahasianya disimpan, dengan batas waktu 5 menit. Kiriman ulang tercatat sekali.
- Pemasangan: `SELECT public.sp_cron_call('resend-webhook', '{"action":"setup"}');`. Fungsinya mendaftarkan alamatnya ke Resend sekali, lalu menyimpan tanda tangannya di Vault.
- Tag `order` dan `design` di setiap email mengikat kabarnya ke order.

## Jadwal server

`daily-report`, `insurer-reminder-cron`, dan `renewal-reminder-cron` dipanggil lewat `sp_cron_call('<fungsi>')`. Rahasianya dibuat database, tinggal di Vault, dan dibandingkan di database (`_shared/cronAuth.ts`).

Mengganti rahasia: `SELECT vault.update_secret((SELECT id FROM vault.secrets WHERE name = 'SUREPATH_CRON_SECRET'), encode(extensions.gen_random_bytes(32), 'hex'));`

## Uji

- `services/__tests__/jejak.test.ts`, `jejakBerkas.test.tsx`: kalimat, pelaku, penggabungan email, pintu jadwal, bentuk migrasi.
- `tests/adminJejak.spec.ts`: layar di HP dan laptop.
