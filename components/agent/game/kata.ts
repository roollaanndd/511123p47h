// Tebak Kata: aturan. Satu kata lima huruf tiap hari, sama untuk semua mitra
// karena dihitung dari tanggal WIB, tanpa server. Huruf pertamanya sudah terlihat.
export const LENGTH = 5;
export const TRIES = 6;

export const WORDS: readonly string[] = `BULAN RUMAH MAKAN MINUM JALAN MOBIL MOTOR KUNCI PINTU LAMPU KURSI KAPAL KAPAS KERJA TEMAN HUJAN PANAS ANGIN TANAH BATUK
SEHAT SAKIT DAPUR GELAS GARPU PISAU WAJAN BEBEK UDANG SAYUR JERUK NANAS SIRUP DONAT PASTA BAKSO KETAN LAPAR MANIS PEDAS PAHIT GURIH SEGAR TEPAT CEPAT
PELAN DEKAT BESAR KECIL BERAT LEBAR MERAH HIJAU PUTIH HITAM PERAK WARNA GARIS BULAT KOTAK SIANG MALAM FAJAR SENJA DETIK MENIT TAHUN PEKAN LIBUR PASAR
KELAS MURID DOSEN SURAT PESAN KABAR RADIO MUSIK GITAR PIANO DRAMA SUARA LUKIS WAJAH MULUT BIBIR LUTUT PERUT KULIT DARAH NAPAS NYAWA PIKIR INGAT TAWAR
HARGA BAYAR HEMAT BOROS MODAL SAHAM USAHA JUARA LOMBA LATIH SABUK JAKET BATIK JARUM BUNGA MAWAR POHON HUTAN BUKIT DANAU PULAU OMBAK PASIR PETIR BADAI
GEMPA SALJU EMBUN KABUT SINGA MACAN GAJAH DOMBA TIKUS KATAK ELANG MERAK LEBAH SEMUT CICAK BUAYA PENYU HEBAT LEMAH RAJIN MALAS SABAR MARAH SEDIH TAKUT
JUJUR RAMAH SOPAN DAMAI RINDU CINTA KASIH PELUK SALAM WARGA HUKUM HAKIM JAKSA POLIS KLAIM PREMI RESMI CETAK MESIN KABEL LAYAR VIDEO LAPOR TANYA JAWAB
LIHAT TULIS ANGKA HURUF NOVEL PUISI ZAMAN CANDI KERIS SEPAK TENIS TINJU SILAT CATUR KARTU BALON TIDUR MIMPI MANDI SABUN SIKAT KASUR TAMAN KOLAM PAGAR
EMBER BERAS GARAM CABAI TOMAT KUBIS TEMPE TELUR SOSIS SELAI BUBUR GULAI KECAP PETIS RUJAK GUDEG RAWON LUPIS DAWET`.split(/\s+/);

export type Mark = 'pas' | 'ada' | 'tidak';

/** Menilai satu tebakan. Huruf yang muncul dua kali hanya dihitung sebanyak di katanya. */
export function judge(guess: string, word: string): Mark[] {
  const marks: Mark[] = Array.from({ length: LENGTH }, () => 'tidak');
  const left: string[] = [];
  for (let i = 0; i < LENGTH; i += 1) if (guess[i] === word[i]) marks[i] = 'pas'; else left.push(word[i]);
  for (let i = 0; i < LENGTH; i += 1) {
    if (marks[i] === 'pas') continue;
    const at = left.indexOf(guess[i]);
    if (at >= 0) { marks[i] = 'ada'; left.splice(at, 1); }
  }
  return marks;
}

/** Penanda terbaik tiap huruf, untuk warna papan ketik. */
export function keyMarks(guesses: readonly string[], word: string): Record<string, Mark> {
  const rank: Record<Mark, number> = { tidak: 0, ada: 1, pas: 2 };
  const best: Record<string, Mark> = { [word[0]]: 'pas' };
  for (const g of guesses) judge(g, word).forEach((m, i) => { if (!best[g[i]] || rank[m] > rank[best[g[i]]]) best[g[i]] = m; });
  return best;
}

/** Tidak ada daftar kata yang harus dihafal: asal terbaca sebagai kata, boleh ditebak. */
export function refusal(guess: string, word: string, guesses: readonly string[]): string | null {
  if (guess.length < LENGTH) return 'Lengkapi lima hurufnya';
  if (guess[0] !== word[0]) return `Katanya diawali huruf ${word[0]}`;
  if (!/[AIUEO]/.test(guess)) return 'Kata butuh huruf hidup';
  if (guesses.includes(guess)) return 'Kata itu sudah dicoba';
  return null;
}

const DAY = 86_400_000;
/** Nomor hari menurut WIB. Hari ke-1 = 25 Desember 2026. */
export const dayNumber = (now: number): number => Math.floor((now + 7 * 3_600_000) / DAY) - Math.floor(Date.UTC(2026, 11, 25) / DAY) + 1;

/** Urutan tetap yang sama di semua HP; setiap kata muncul sekali sebelum berulang. */
const ORDER: readonly number[] = (() => {
  let s = 20261225;
  const o = WORDS.map((_, i) => i);
  for (let i = o.length - 1; i > 0; i -= 1) {
    s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff;
    const j = s % (i + 1);
    [o[i], o[j]] = [o[j], o[i]];
  }
  return o;
})();
export const wordOfDay = (day: number): string => WORDS[ORDER[(((day - 1) % WORDS.length) + WORDS.length) % WORDS.length]];
/** Kata latihan, tidak pernah sama dengan kata hari ini. */
export function practiceWord(day: number, random: () => number = Math.random): string {
  const pool = WORDS.filter(w => w !== wordOfDay(day));
  return pool[Math.floor(random() * pool.length)];
}

/** Hasil untuk dibagikan: tanpa membocorkan katanya. */
export function shareText(day: number, guesses: readonly string[], won: boolean): string {
  return `Tebak Kata SurePath hari ke-${day}: ${won ? `ketemu di tebakan ke-${guesses.length}` : `belum ketemu setelah ${TRIES} tebakan`}. Kata hari ini sama untuk semua mitra. Berapa tebakan Anda?`;
}
