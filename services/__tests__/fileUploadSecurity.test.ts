// Gambar yang diunggah disusun ulang tanpa metadata (lokasi GPS, komentar, data
// tempelan) dan tanpa pustaka luar, supaya selalu jalan di server.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { normalizeRasterImage } from '../../supabase/functions/_shared/fileUploadSecurity';

const teks = (s: string) => Uint8Array.from(s, (c) => c.charCodeAt(0));
const gabung = (...p: Array<Uint8Array | number[]>) => Uint8Array.from(p.flatMap((x) => [...x]));
const segmen = (marker: number, isi: Uint8Array | number[]) => gabung([0xff, marker, (isi.length + 2) >> 8, (isi.length + 2) & 0xff], isi);

const EXIF = gabung(teks('Exif\0\0'), [0x4d, 0x4d, 0, 0x2a, 0, 0, 0, 8, 0, 1, 0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, 6, 0, 0, 0, 0, 0, 0], teks('GPS-6.2,106.8'));
const jpeg = (sisipan: Uint8Array[] = [], ekor: Uint8Array = new Uint8Array()) => gabung(
  [0xff, 0xd8], ...sisipan, segmen(0xdb, new Array(65).fill(1)), segmen(0xc0, [8, 0, 4, 0, 6, 1, 1, 0x11, 0]),
  segmen(0xc4, new Array(20).fill(0)), segmen(0xda, [1, 1, 0, 0, 63, 0]), [0x12, 0xff, 0x00, 0x34], [0xff, 0xd9], ekor,
);
/** WebP dengan kanvas 16×16 dan gambar selebar `lebar`. */
const potong = (nama: string, isiPotong: number[]) => gabung(teks(nama), [isiPotong.length, 0, 0, 0], isiPotong, isiPotong.length % 2 ? [0] : []);
const webp = (lebar: number) => {
  const badan = gabung(teks('WEBP'), potong('VP8X', [0, 0, 0, 0, 15, 0, 0, 15, 0, 0]), potong('VP8 ', [0x10, 0, 0, 0x9d, 0x01, 0x2a, lebar & 0xff, lebar >> 8, 16, 0, 0, 0]));
  return gabung(teks('RIFF'), [badan.length, 0, 0, 0], badan);
};
const isi = (b: Uint8Array) => String.fromCharCode(...b);

describe('normalizeRasterImage', () => {
  it('JPEG: GPS, komentar dan tempelan hilang, arah foto dan piksel tetap', async () => {
    const out = await normalizeRasterImage(jpeg([segmen(0xe1, EXIF), segmen(0xfe, teks('komentar rahasia'))], teks('<script>x</script>')), 'image/jpeg');
    expect(out).toMatchObject({ mime: 'image/jpeg', ext: 'jpg', width: 6, height: 4 });
    const hasil = isi(out!.bytes);
    expect(hasil).not.toMatch(/GPS|rahasia|script/);
    expect(hasil).toContain('\x12\xff\x00\x34\xff\xd9');
    // Arah 6 (diputar 90 derajat) ditulis ulang sebagai satu-satunya isi EXIF.
    expect(hasil).toContain('\x01\x12\x00\x03\x00\x00\x00\x01\x00\x06');
  });

  it('JPEG tanpa arah khusus tidak membawa EXIF sama sekali', async () => {
    expect(isi((await normalizeRasterImage(jpeg(), 'image/jpeg'))!.bytes)).not.toContain('Exif');
  });

  it('hasilnya stabil bila diproses dua kali', async () => {
    const sekali = (await normalizeRasterImage(jpeg([segmen(0xe1, EXIF)]), 'image/jpeg'))!.bytes;
    expect([...(await normalizeRasterImage(sekali, 'image/jpeg'))!.bytes]).toEqual([...sekali]);
  });

  it('PNG: teks dibuang, CRC salah ditolak', async () => {
    const png = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='), (c) => c.charCodeAt(0));
    const tEXt = gabung([0, 0, 0, 7], teks('tEXtRahasia'), [0, 0, 0, 0]);
    const out = await normalizeRasterImage(gabung(png.subarray(0, 33), tEXt, png.subarray(33)), 'image/png');
    expect([...out!.bytes]).toEqual([...png]);
    const rusak = png.slice(); rusak[30] ^= 1;
    expect(await normalizeRasterImage(rusak, 'image/png')).toBeNull();
  });

  it('WebP yang ukurannya cocok diterima', async () => {
    expect(await normalizeRasterImage(webp(16), 'image/webp')).toMatchObject({ width: 16, height: 16 });
  });

  it.each([
    ['jenis tidak sesuai', jpeg(), 'image/png'],
    ['terpotong', jpeg().subarray(0, 60), 'image/jpeg'],
    ['bukan gambar', teks('<html>halo</html>'), 'image/jpeg'],
    ['ribuan potongan kosong', jpeg(new Array(5000).fill(segmen(0xfe, []))), 'image/jpeg'],
    ['tabel kosong', jpeg([segmen(0xdb, [])]), 'image/jpeg'],
    ['WebP yang isinya lebih besar dari ukuran di kepalanya', webp(3000), 'image/webp'],
    ['kepala JPEG lalu HTML', gabung([0xff, 0xd8, 0xff], teks('<html>')), 'image/jpeg'],
  ] as Array<[string, Uint8Array, string]>)('menolak %s', async (_nama, bytes, mime) => {
    expect(await normalizeRasterImage(bytes, mime)).toBeNull();
  });

  it('tidak mengimpor apa pun: impor lewat variabel pernah membuat semua unggahan foto gagal di server', () => {
    const src = readFileSync(join(__dirname, '../../supabase/functions/_shared/fileUploadSecurity.ts'), 'utf8');
    expect(src).not.toMatch(/^\s*import\b|\bimport\(/m);
  });
});
