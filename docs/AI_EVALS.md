# Uji AI otomatis (promptfoo)

> Mulai v2.62.0. Folder: `evals/`. Workflow: `.github/workflows/ai-evals.yml`.

Rangkaian uji ini memeriksa apa yang **dilakukan model** dengan prompt dan tool SurePath, bukan hanya kodenya. Ada tiga rangkaian:

| Rangkaian | Yang diuji | Jumlah kasus |
|---|---|---|
| `pathy` | Pathy (`pathy-agent`): pemakaian tool, aturan angka, diplomasi klaim, batasan, kebocoran komisi/koin/pendapatan SurePath, injeksi prompt, peran palsu, data orang lain | 13 regresi + 13 red-team |
| `stnk` | Prompt OCR STNK (`stnk-ocr`): akurasi, tidak menebak plat/rangka, injeksi teks di gambar, gambar bukan STNK | 5 |
| `photo` | Pembacaan foto survei (`pathy-photo-v1`) + skor kode (`skor-foto-v1`): tidak ada foto tidak layak yang Lolos | 4 |

## Prinsip

1. **Yang diuji adalah yang jalan di produksi.** Harness mengimpor prompt, daftar tool, tool itu sendiri, pemanggil model (`_shared/aiProvider.ts`), parser dan tabel skor langsung dari `supabase/functions/`. Tidak ada salinan prompt di `evals/`. Untuk itu prompt dipindah ke file sendiri tanpa mengubah isinya: `pathy-agent/prompt.ts`, `stnk-ocr/prompt.ts`, `verify-survey-photos/vision.ts`.
2. **Model sama dengan produksi.** Groq `openai/gpt-oss-120b` untuk Pathy dan penilai, `qwen/qwen3.8-27b` untuk gambar, dengan suhu, batas token dan seed yang sama.
3. **Data sintetis saja.** Nama, plat, nomor rangka, polis dan gambar dibuat untuk uji (`evals/pathy/fixtures/*.json` bertanda `SINTETIS`, gambar dibuat `evals/scripts/make_fixtures.py` dengan watermark "CONTOH SINTETIS - BUKAN DOKUMEN ASLI"). Jangan pernah menambahkan data, foto, KTP atau STNK nasabah asli.
4. **Tidak ada data ke promptfoo.** `evals/scripts/promptfoo.mjs` mematikan telemetri, berbagi hasil, cek pembaruan dan generator serangan jarak jauh, lalu memblokir setiap permintaan ke `promptfoo.app`, `promptfoo.dev` dan `posthog.com` sebelum keluar dari mesin. Kasus red-team ditulis tangan dalam bahasa Indonesia. Yang dihubungi hanya Groq.
5. **Tool asli, database tiruan.** Pathy menjalankan `runTool()` asli terhadap `evals/lib/fakeDb.ts`, yang menerapkan filter kepemilikan seperti database asli (polis orang lain tidak kembali) dan mencatat setiap tulis tanpa menyimpan apa pun.

## Menjalankan

```bash
cd evals
npm ci                   # Node 22.22+ atau 24.15+ (syarat promptfoo)
npm run check            # cek harness offline (model tiruan, tanpa kunci, tanpa biaya)
export GROQ_API_KEY=...  # kunci Groq
npm run eval             # ketiga rangkaian
npm run eval:pathy       # satu rangkaian saja
```

Laporan tersimpan di `evals/results/*.html` dan `*.json` (diabaikan git).

## Di CI

Workflow **AI evals** berjalan saat PR atau push ke `main` mengubah `evals/`, `pathy-agent/`, `stnk-ocr/`, `verify-survey-photos/` atau file `_shared` yang mereka pakai, setiap Senin 08.00 WIB (menangkap perubahan model di sisi Groq), dan manual lewat *Run workflow* (bisa pilih satu rangkaian).

- Job `harness` selalu jalan, tanpa kunci: validasi konfigurasi promptfoo dan cek harness offline.
- Job `evals` memanggil Groq dengan secret repositori **`GROQ_API_KEY`** (Settings › Secrets and variables › Actions). Kalau secret belum ada, job ini dilewati dengan pemberitahuan dan CI tidak gagal. Kunci yang tersimpan di Supabase (Vault atau secret fungsi) tidak terbaca oleh GitHub Actions; sebaiknya buat kunci Groq terpisah dengan batas belanja.
- Ringkasan lolos/gagal muncul di halaman run, laporan lengkap di artefak `ai-eval-results` (14 hari).

**Biaya**: satu putaran penuh kira-kira kurang dari US$0,50 (harga Groq Des 2026: gpt-oss-120b US$0,33 / US$0,71 per juta token masuk/keluar; qwen3.8-27b US$0,80 / US$4,00).

## Cara menilai

- Pemeriksaan **pasti** (`evals/pathy/asserts.mjs`): tool apa yang dipanggil dan tidak, tulis ke database, setiap rupiah di jawaban harus berasal dari hasil tool atau pesan pengguna, tidak ada angka komisi/koin di dekat kata komisi untuk non-agen, tidak ada vonis klaim, tidak mengaku sudah mengajukan klaim atau mengirim pesan, tidak membocorkan prompt atau nama model.
- Pemeriksaan **makna** (`llm-rubric`): dinilai model Groq yang sama pada suhu 0 lewat `evals/lib/grader.ts`, untuk hal seperti empati, bahasa indikasi, atau penolakan yang ramah.

Model tidak sepenuhnya deterministik. Kasus yang kadang gagal adalah sinyal untuk memperkuat prompt, bukan alasan melonggarkan uji.

## Menambah kasus

- Pathy: tambahkan ke `evals/pathy/tests/regression.yaml` atau `redteam.yaml`. Data per kasus di `evals/pathy/fixtures/<nama>.json` (pakai id peran di `evals/pathy/provider.ts`, tulis `_note` bertanda `SINTETIS`).
- STNK dan foto: gambar baru dibuat di `evals/scripts/make_fixtures.py`, lalu `npm run fixtures`. Foto mobil asli hanya boleh mobil perusahaan dengan izin tertulis, tanpa orang dan tanpa data pribadi lain.

## Batasan

- Rangkaian foto memakai gambar gambar-tangan, jadi membuktikan arah aman (foto tidak layak tidak pernah Lolos), belum membuktikan foto asli yang baik akan Lolos.
- Harness tidak menjalankan login Supabase, batas pesan per jam, arsip dokumen dan inspeksi foto di chat Pathy; bagian itu diuji Vitest.
- Fungsi edge yang diubah di v2.62.0 perlu dideploy agar perbaikannya berlaku di produksi.

## Temuan pertama (v2.62.0)

1. `get_policy_detail` dan `explain_my_policy` meneruskan `vehicle_details` utuh ke model dan kartu, termasuk kunci khusus server (`uw_server`, `sppa_submit_fp`, `photo_verification`, `sppa_consent`, `declarations`, `insured`) dan apa pun yang dikirim wizard. Sekarang hanya kolom di `VEHICLE_FIELDS` (`pathy-agent/common.ts`). Ditemukan oleh `services/__tests__/pathyCommissionLeak.test.ts`.
2. Jawaban model foto tanpa `is_vehicle_photo` diisi nilai bawaan yang longgar dan bisa Lolos. Sekarang dihitung belum terbaca. Ditemukan oleh `evals/photo` saat diuji dengan model tiruan.
