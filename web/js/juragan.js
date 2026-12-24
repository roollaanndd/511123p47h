/* Juragan Jalur: aturan permainan papan orisinal SurePath untuk dua orang.
 * Tanpa dadu, tanpa uang: pemain memilih kartu langkah, membangun usaha dengan
 * bahan, dan memasang tameng sebelum cuaca datang. Semua acak berasal dari satu
 * angka awal (biji), jadi HP lawan atau server bisa memutar ulang dan memeriksa
 * setiap giliran. */
const Juragan = (() => {
  // G gerbang, L lahan, g gudang bahan, K kios tameng. Zona: 0 Lembah, 1 Kota, 2 Lereng.
  const JENIS = [...'GLLgLLKLLgLLKLLgLL'], N = JENIS.length;
  const zona = i => (i < 6 ? 0 : i < 12 ? 1 : 2);
  const LAHAN = JENIS.map((j, i) => (j === 'L' ? i : -1)).filter(i => i >= 0);
  const ZONA = [
    { nama: 'Lembah', cuaca: 'banjir', judul: 'Banjir', polis: 'Di polis mobil, banjir bukan jaminan dasar. Perlu perluasan Banjir & Angin Topan.' },
    { nama: 'Kota', cuaca: 'huru', judul: 'Huru-hara', polis: 'Di polis mobil, huru-hara bukan jaminan dasar. Perlu perluasan Huru-hara (SRCC).' },
    { nama: 'Lereng', cuaca: 'gempa', judul: 'Gempa', polis: 'Di polis mobil, gempa bukan jaminan dasar. Perlu perluasan Gempa Bumi & Tsunami.' },
  ];
  const HARGA = { bangun: 3, naik: 5, tameng: 2, perbaiki: 2 }, AWAL = 5, UPAH = 2, GERBANG = 3, GUDANG = 3, PUTARAN = 12, TIAP = 3;
  const POIN = [0, 2, 5];
  const acak = b => { let a = b >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  const kocok = (a, r) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

  function mulai(biji, pertama = 0) {
    const r = acak(biji), dek = () => kocok([1, 1, 1, 2, 2, 2, 3, 3, 3, 4, 4, 4, 5, 5, 5], r);
    const orang = [0, 1].map(() => { const d = dek(); return { di: 0, bahan: AWAL, kartu: d.splice(0, 3), dek: d }; });
    orang[1 - pertama].bahan += 1; // yang jalan kedua dapat satu bahan lebih
    const z = kocok([0, 1, 2], r); z.push(Math.floor(r() * 3)); if (z[3] === z[2]) z[3] = z[0];
    // Ramalan menyebut dua zona, hanya satu yang kena. Itulah gunanya tameng.
    const dua = z.map(a => { const b = (a + 1 + Math.floor(r() * 2)) % 3; return r() < .5 ? [a, b] : [b, a]; });
    return { biji, pertama, giliran: pertama, putaran: 1, orang, usaha: {}, cuaca: z, dua, tahap: 'kartu', selesai: false };
  }
  const salin = s => ({ ...s, orang: s.orang.map(o => ({ ...o, kartu: [...o.kartu], dek: [...o.dek] })), usaha: Object.fromEntries(Object.entries(s.usaha).map(([k, v]) => [k, { ...v }])) });
  /** Cuaca berikutnya: putaran datangnya dan zonanya, diumumkan sejak awal musim. */
  const ramalan = s => { const n = Math.ceil(s.putaran / TIAP); return n * TIAP > PUTARAN ? null : { putaran: n * TIAP, sisa: n * TIAP - s.putaran, zona: s.dua[n - 1] }; };

  function gerak(s, ix) {
    if (s.selesai || s.tahap !== 'kartu') return null;
    const o = s.orang[s.giliran], n = o.kartu[ix]; if (!n) return null;
    const kabar = [], dari = o.di; o.kartu.splice(ix, 1); if (o.dek.length) o.kartu.push(o.dek.shift());
    if (dari + n >= N) { o.bahan += GERBANG; kabar.push({ j: 'gerbang', n: GERBANG }); }
    o.di = (dari + n) % N; const j = JENIS[o.di], u = s.usaha[o.di];
    if (j === 'g') { o.bahan += GUDANG; kabar.push({ j: 'gudang', n: GUDANG }); }
    if (j === 'K') { s.gratis = 1; kabar.push({ j: 'kios' }); }
    if (u && u.p !== s.giliran && !u.rusak) { s.orang[u.p].bahan += 2; o.bahan += 1; kabar.push({ j: 'mampir', p: u.p }); }
    s.tahap = 'bangun'; return { dari, ke: o.di, n, kabar };
  }
  /** Semua yang boleh dilakukan sesudah berjalan: [aksi, petak, harga] */
  function boleh(s) {
    if (s.selesai || s.tahap !== 'bangun') return [];
    const p = s.giliran, o = s.orang[p], a = [], u = s.usaha[o.di];
    if (JENIS[o.di] === 'L' && !u && o.bahan >= HARGA.bangun) a.push(['b', o.di, HARGA.bangun]);
    for (const i of LAHAN) { const x = s.usaha[i]; if (!x || x.p !== p) continue; const h = s.gratis ? 0 : HARGA.tameng; if (x.rusak && o.bahan >= HARGA.perbaiki) a.push(['r', i, HARGA.perbaiki]); if (!x.rusak && x.t === 1 && o.bahan >= HARGA.naik) a.push(['n', i, HARGA.naik]); if (!x.rusak && !x.tameng && o.bahan >= h) a.push(['t', i, h]); }
    return a;
  }
  function aksi(s, k, i) {
    const a = boleh(s).find(x => x[0] === k && x[1] === i); if (!a) return false;
    const o = s.orang[s.giliran]; o.bahan -= a[2];
    if (k === 'b') s.usaha[i] = { p: s.giliran, t: 1, tameng: false, rusak: false };
    if (k === 'n') s.usaha[i].t = 2; if (k === 'r') s.usaha[i].rusak = false;
    if (k === 't') { s.usaha[i].tameng = true; s.gratis = 0; }
    return true;
  }
  /** Menutup giliran. Mengembalikan cuaca yang terjadi, bila ada. */
  function tutup(s) {
    if (s.selesai || s.tahap !== 'bangun') return null;
    s.gratis = 0; s.tahap = 'kartu'; s.giliran = 1 - s.giliran; let c = null;
    if (s.giliran === s.pertama) {
      if (s.putaran % TIAP === 0) {
        const z = s.cuaca[s.putaran / TIAP - 1]; c = { zona: z, rusak: [], selamat: [] };
        for (const i of LAHAN) { const u = s.usaha[i]; if (!u || zona(i) !== z || u.rusak) continue; if (u.tameng) { u.tameng = false; c.selamat.push(i); } else { u.rusak = true; c.rusak.push(i); } }
      }
      if (s.putaran === PUTARAN) s.selesai = true; else { s.putaran++; for (const o of s.orang) o.bahan += UPAH; }
    }
    return { cuaca: c };
  }
  /** Jalur sambung: deret lahan berurutan milik sendiri yang utuh. */
  function sambung(s, p) {
    const m = LAHAN.map(i => { const u = s.usaha[i]; return !!u && u.p === p && !u.rusak; }); let best = 0;
    for (let a = 0; a < m.length; a++) { let n = 0; while (n < m.length && m[(a + n) % m.length]) n++; best = Math.max(best, n); }
    return best >= 2 ? best : 0;
  }
  function skor(s, p) { let usaha = 0; for (const u of Object.values(s.usaha)) if (u.p === p && !u.rusak) usaha += POIN[u.t]; const jalur = sambung(s, p); return { usaha, jalur, total: usaha + jalur }; }
  const menang = s => { const [a, b] = [skor(s, 0).total, skor(s, 1).total]; if (a !== b) return a > b ? 0 : 1; const [x, y] = s.orang.map(o => o.bahan); return x === y ? -1 : x > y ? 0 : 1; };

  /* ── Lawan komputer: mencoba tiap kartu dan memilih posisi terbaik ─────── */
  function duga(s, p) {
    const lawan = 1 - p, r = ramalan(s), sisa = PUTARAN - s.putaran; let v = 0;
    for (const q of [p, lawan]) {
      const a = q === p ? 1 : -1, k = skor(s, q); let x = k.total + Math.min(7, s.orang[q].bahan) * (.05 + .035 * sisa);
      for (const [i, u] of Object.entries(s.usaha)) if (u.p === q) {
        if (u.rusak) x += sisa > 0 ? POIN[u.t] * .55 : 0;
        else if (!u.tameng) { const kena = r && r.zona.includes(zona(+i)) ? .5 : 0, nanti = Math.min(.2, Math.floor(sisa / TIAP) * .08); x -= (POIN[u.t] + .6) * (kena || nanti); }
      }
      v += a * x;
    }
    return v;
  }
  function rakus(s, p) {
    const out = [];
    for (let n = 0; n < 6; n++) { const v0 = duga(s, p); let best = null, bv = v0 + .05; for (const [k, i] of boleh(s)) { const t = salin(s); aksi(t, k, i); const v = duga(t, p); if (v > bv) { bv = v; best = [k, i]; } } if (!best) break; aksi(s, ...best); out.push(best); }
    return out;
  }
  function pilih(s, tingkat = 'sedang', rnd = Math.random) {
    const p = s.giliran, opsi = s.orang[p].kartu.map((_, ix) => { const t = salin(s); gerak(t, ix); const a = rakus(t, p); return [duga(t, p) + (tingkat === 'santai' ? rnd() * 3 : rnd() * .2), ix, a]; });
    opsi.sort((a, b) => b[0] - a[0]); return { kartu: opsi[0][1], aksi: tingkat === 'santai' ? opsi[0][2].filter(() => rnd() > .25) : opsi[0][2] };
  }

  /* ── Teks pendek untuk tautan: "k" nomor kartu, lalu aksi + petak ──────── */
  const AB = 'abcdefghijklmnopqr';
  const tulis = (biji, gil) => `${biji.toString(36)}~${gil.map(g => g.kartu + g.aksi.map(([k, i]) => k.toUpperCase() + AB[i]).join('')).join('.')}`;
  function putar(teks) {
    const m = /^([0-9a-z]{1,8})~([0-2A-Za-r.]*)$/.exec(teks); if (!m) return null;
    const s = mulai(parseInt(m[1], 36)), gil = [];
    for (const g of m[2] ? m[2].split('.') : []) {
      if (!/^[0-2]([BNTR][a-r]){0,14}$/.test(g) || !gerak(s, +g[0])) return null;
      const a = []; for (let i = 1; i < g.length; i += 2) { const x = [g[i].toLowerCase(), AB.indexOf(g[i + 1])]; if (!aksi(s, ...x)) return null; a.push(x); }
      if (!tutup(s)) return null; gil.push({ kartu: +g[0], aksi: a });
    }
    return { s, gil };
  }
  return { JENIS, N, zona, ZONA, LAHAN, HARGA, POIN, PUTARAN, TIAP, GERBANG, GUDANG, mulai, salin, ramalan, gerak, boleh, aksi, tutup, sambung, skor, menang, pilih, tulis, putar };
})();
if (typeof self !== 'undefined') self.Juragan = Juragan;
