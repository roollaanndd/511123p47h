-- v2.34.1 — Batasi jenis file bucket insurer-logos.
--
-- Di produksi bucket publik ini tidak punya allowed_mime_types (NULL, cek
-- 16 Des 2026), jadi file apa pun termasuk SVG dan HTML bisa disimpan dan
-- disajikan publik. Migrasi 20261207100000 bermaksud membatasinya tetapi tidak
-- berlaku di produksi. Logo cukup PNG, JPG atau WebP; klien dan gateway juga
-- sudah menolak SVG sejak v2.34.1.

UPDATE storage.buckets
SET
  file_size_limit = 2097152,
  allowed_mime_types = ARRAY['image/png', 'image/jpeg', 'image/webp']
WHERE id = 'insurer-logos';
