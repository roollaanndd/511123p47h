/* Aturan catur dan lawan komputer, ditulis sendiri untuk SurePath.
 * Papan 0x88: petak = baris * 16 + kolom, baris 0 = baris 8 (atas, sisi hijau).
 * Dipakai di layar, di worker, dan nanti di server untuk memeriksa langkah. */
const Catur = (() => {
  const P = 1, N = 2, B = 3, R = 4, Q = 5, K = 6, W = 0, H = 8; // H = hijau (hitam)
  const LUAR = 0x88;
  const ARAH = { [N]: [-33, -31, -18, -14, 14, 18, 31, 33], [B]: [-17, -15, 15, 17], [R]: [-16, -1, 1, 16], [Q]: [-17, -16, -15, -1, 1, 15, 16, 17], [K]: [-17, -16, -15, -1, 1, 15, 16, 17] };
  const AWAL = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
  const HURUF = { p: P, n: N, b: B, r: R, q: Q, k: K };
  const NAMA = ' pnbrqk';

  function baca(fen = AWAL) {
    const [papan, giliran, rokade, ep, jam, no] = fen.split(' ');
    const s = { b: new Uint8Array(128), g: giliran === 'w' ? W : H, r: 0, ep: -1, jam: +jam || 0, no: +no || 1, raja: [0, 0] };
    papan.split('/').forEach((baris, y) => { let x = 0; for (const c of baris) { if (c >= '1' && c <= '8') x += +c; else { const t = HURUF[c.toLowerCase()], w = c === c.toLowerCase() ? H : W; s.b[y * 16 + x] = t | w; if (t === K) s.raja[w >> 3] = y * 16 + x; x++; } } });
    for (const [c, v] of [['K', 1], ['Q', 2], ['k', 4], ['q', 8]]) if (rokade.includes(c)) s.r |= v;
    if (ep && ep !== '-') s.ep = (8 - +ep[1]) * 16 + ep.charCodeAt(0) - 97;
    return s;
  }
  const kunci = s => { let k = ''; for (let i = 0; i < 128; i++) { if (i & LUAR) { i += 7; continue; } k += s.b[i].toString(16); } return `${k}${s.g}${s.r}${s.ep}`; };

  function diserang(s, q, oleh) {
    const b = s.b, a = oleh === W ? [15, 17] : [-15, -17]; // asal pion penyerang
    for (const d of a) if (!((q + d) & LUAR) && b[q + d] === (P | oleh)) return true;
    for (const d of ARAH[N]) if (!((q + d) & LUAR) && b[q + d] === (N | oleh)) return true;
    for (const d of ARAH[K]) if (!((q + d) & LUAR) && b[q + d] === (K | oleh)) return true;
    for (const d of ARAH[B]) for (let t = q + d; !(t & LUAR); t += d) { const c = b[t]; if (c) { if (c === (B | oleh) || c === (Q | oleh)) return true; break; } }
    for (const d of ARAH[R]) for (let t = q + d; !(t & LUAR); t += d) { const c = b[t]; if (c) { if (c === (R | oleh) || c === (Q | oleh)) return true; break; } }
    return false;
  }
  const sekak = (s, w = s.g) => diserang(s, s.raja[w >> 3], w ^ 8);

  /* langkah = asal | tujuan << 7 | promosi << 14 | tanda << 17 (1 makan, 2 ep, 4 rokade, 8 pion dua petak) */
  const dari = m => m & 127, ke = m => (m >> 7) & 127, jadi = m => (m >> 14) & 7, tanda = m => m >> 17;
  const buat = (f, t, p = 0, x = 0) => f | (t << 7) | (p << 14) | (x << 17);

  function calon(s, makanSaja = false) {
    const o = [], b = s.b, w = s.g;
    for (let f = 0; f < 128; f++) {
      if (f & LUAR) { f += 7; continue; }
      const c = b[f]; if (!c || (c & 8) !== w) continue;
      const t = c & 7;
      if (t === P) {
        const d = w === W ? -16 : 16, akhir = w === W ? 0 : 7, mula = w === W ? 6 : 1;
        for (const e of [d - 1, d + 1]) {
          const q = f + e; if (q & LUAR) continue;
          if (b[q] && (b[q] & 8) !== w) { if (q >> 4 === akhir) for (const p of [Q, N, R, B]) o.push(buat(f, q, p, 1)); else o.push(buat(f, q, 0, 1)); }
          else if (q === s.ep) o.push(buat(f, q, 0, 3));
        }
        const q = f + d;
        if (!b[q]) {
          if (q >> 4 === akhir) for (const p of [Q, N, R, B]) o.push(buat(f, q, p));
          else if (!makanSaja) { o.push(buat(f, q)); if (f >> 4 === mula && !b[q + d]) o.push(buat(f, q + d, 0, 8)); }
        }
      } else {
        for (const d of ARAH[t]) for (let q = f + d; !(q & LUAR); q += d) {
          const x = b[q];
          if (x) { if ((x & 8) !== w) o.push(buat(f, q, 0, 1)); break; }
          if (!makanSaja) o.push(buat(f, q));
          if (t === N || t === K) break;
        }
      }
    }
    if (!makanSaja) {
      const y = w === W ? 112 : 0, l = w ^ 8, [rk, rq] = w === W ? [1, 2] : [4, 8];
      if (s.r & rk && !b[y + 5] && !b[y + 6] && !diserang(s, y + 4, l) && !diserang(s, y + 5, l) && !diserang(s, y + 6, l)) o.push(buat(y + 4, y + 6, 0, 4));
      if (s.r & rq && !b[y + 1] && !b[y + 2] && !b[y + 3] && !diserang(s, y + 4, l) && !diserang(s, y + 3, l) && !diserang(s, y + 2, l)) o.push(buat(y + 4, y + 2, 0, 4));
    }
    return o;
  }
  const HAK = new Uint8Array(128).fill(15); HAK[0] = 7; HAK[4] = 3; HAK[7] = 11; HAK[112] = 13; HAK[116] = 12; HAK[119] = 14;
  function jalan(s, m) {
    const b = s.b, f = dari(m), t = ke(m), x = tanda(m), c = b[f], w = s.g;
    const u = [m, b[t], s.r, s.ep, s.jam, c];
    b[f] = 0; b[t] = jadi(m) ? jadi(m) | w : c;
    if (x === 3) b[t + (w === W ? 16 : -16)] = 0;
    if (x === 4) { const [a, z] = t > f ? [t + 1, t - 1] : [t - 2, t + 1]; b[z] = b[a]; b[a] = 0; }
    if ((c & 7) === K) s.raja[w >> 3] = t;
    s.r &= HAK[f] & HAK[t]; s.ep = x === 8 ? (f + t) >> 1 : -1;
    s.jam = (c & 7) === P || u[1] || x === 3 ? 0 : s.jam + 1; s.g = w ^ 8; if (w === H) s.no++;
    return u;
  }
  function balik(s, u) {
    const [m, isi, r, ep, jam, c] = u, b = s.b, f = dari(m), t = ke(m), x = tanda(m), w = s.g ^ 8;
    b[f] = c; b[t] = isi;
    if (x === 3) b[t + (w === W ? 16 : -16)] = P | (w ^ 8);
    if (x === 4) { const [a, z] = t > f ? [t + 1, t - 1] : [t - 2, t + 1]; b[a] = b[z]; b[z] = 0; }
    if ((c & 7) === K) s.raja[w >> 3] = f;
    s.r = r; s.ep = ep; s.jam = jam; s.g = w; if (w === H) s.no--;
  }
  function langkah(s) { return calon(s).filter(m => { const u = jalan(s, m), ok = !sekak(s, s.g ^ 8); balik(s, u); return ok; }); }
  function perft(s, d) { if (!d) return 1; let n = 0; for (const m of calon(s)) { const u = jalan(s, m); if (!sekak(s, s.g ^ 8)) n += perft(s, d - 1); balik(s, u); } return n; }

  function kurangBidak(s) {
    const isi = []; for (let i = 0; i < 128; i++) { if (i & LUAR) { i += 7; continue; } const t = s.b[i] & 7; if (t && t !== K) isi.push([t, (i + (i >> 4)) & 1]); }
    if (!isi.length) return true;
    if (isi.length === 1) return isi[0][0] === N || isi[0][0] === B;
    return isi.every(([t, w]) => t === B && w === isi[0][1]);
  }
  /** null bila permainan masih jalan */
  function hasil(s, riwayat = []) {
    if (!langkah(s).length) return sekak(s) ? { akhir: 'mat', menang: s.g ^ 8 } : { akhir: 'pat' };
    if (s.jam >= 100) return { akhir: 'lima puluh' };
    if (kurangBidak(s)) return { akhir: 'kurang bidak' };
    const k = kunci(s); if (riwayat.filter(x => x === k).length >= 3) return { akhir: 'tiga kali' };
    return null;
  }

  /* ── Lawan komputer: alpha-beta, quiescence, tabel transposisi ─────────── */
  const NILAI = [0, 100, 320, 335, 500, 950, 0];
  const baris = a => a.trim().split(/\s+/).map(Number);
  const TEMPAT = {
    [P]: baris('0 0 0 0 0 0 0 0 50 50 50 50 50 50 50 50 12 14 22 32 32 22 14 12 5 6 12 27 27 12 6 5 0 0 4 24 24 -6 0 0 5 -4 -8 2 2 -12 -4 5 4 10 10 -22 -22 12 10 4 0 0 0 0 0 0 0 0'),
    [N]: baris('-50 -38 -30 -30 -30 -30 -38 -50 -38 -18 0 4 4 0 -18 -38 -30 4 12 16 16 12 4 -30 -30 4 16 22 22 16 4 -30 -30 2 16 20 20 16 2 -30 -30 6 12 14 14 12 6 -30 -38 -18 0 6 6 0 -18 -38 -50 -36 -28 -28 -28 -28 -36 -50'),
    [B]: baris('-18 -10 -10 -10 -10 -10 -10 -18 -10 2 0 0 0 0 2 -10 -10 0 6 10 10 6 0 -10 -10 6 6 12 12 6 6 -10 -10 2 12 12 12 12 2 -10 -10 10 10 8 8 10 10 -10 -10 12 2 4 4 2 12 -10 -18 -10 -14 -10 -10 -14 -10 -18'),
    [R]: baris('4 4 6 8 8 6 4 4 10 14 16 16 16 16 14 10 -4 0 2 4 4 2 0 -4 -4 0 2 4 4 2 0 -4 -4 0 2 4 4 2 0 -4 -4 0 2 4 4 2 0 -4 -6 0 2 6 6 2 0 -6 -4 -4 4 12 12 6 -4 -4'),
    [Q]: baris('-18 -8 -8 -4 -4 -8 -8 -18 -8 0 0 2 2 0 0 -8 -8 0 5 6 6 5 0 -8 -4 0 6 7 7 6 0 -4 -4 0 6 7 7 6 0 -4 -8 4 5 5 5 5 2 -8 -8 0 4 3 3 0 0 -8 -18 -8 -8 -2 -4 -8 -8 -18'),
    [K]: baris('-30 -40 -40 -50 -50 -40 -40 -30 -30 -40 -40 -50 -50 -40 -40 -30 -30 -40 -40 -50 -50 -40 -40 -30 -30 -40 -40 -50 -50 -40 -40 -30 -20 -30 -30 -40 -40 -30 -30 -20 -10 -20 -20 -22 -22 -20 -20 -10 16 16 -4 -8 -8 -6 18 18 18 32 12 -4 2 8 36 22'),
  };
  const RAJA_AKHIR = baris('-50 -36 -28 -20 -20 -28 -36 -50 -28 -16 -6 2 2 -6 -16 -28 -26 -4 22 30 30 22 -4 -26 -26 -4 30 38 38 30 -4 -26 -26 -6 28 36 36 28 -6 -26 -26 -8 18 26 26 18 -8 -26 -28 -24 0 2 2 0 -24 -28 -50 -30 -26 -24 -24 -26 -30 -50');
  function nilai(s) {
    let v = 0, berat = 0, ra = 0, rt = 0, gajah = [0, 0]; const b = s.b, pion = [new Int8Array(8), new Int8Array(8)];
    for (let i = 0; i < 128; i++) {
      if (i & LUAR) { i += 7; continue; }
      const c = b[i]; if (!c) continue; const t = c & 7, w = c & 8, y = i >> 4, x = i & 7, k = w ? (7 - y) * 8 + x : y * 8 + x, a = w ? -1 : 1;
      if (t === K) { ra += a * RAJA_AKHIR[k]; rt += a * TEMPAT[K][k]; continue; }
      v += a * (NILAI[t] + TEMPAT[t][k]); if (t !== P) berat += NILAI[t]; else pion[w >> 3][x]++; if (t === B) gajah[w >> 3]++;
    }
    const f = Math.min(1, berat / 5200); v += rt * f + ra * (1 - f);
    if (gajah[0] > 1) v += 28; if (gajah[1] > 1) v -= 28;
    for (let x = 0; x < 8; x++) for (const w of [0, 1]) { const n = pion[w][x]; if (n > 1) v += (w ? 1 : -1) * 14 * (n - 1); if (n && !pion[w][x - 1] && !pion[w][x + 1]) v += (w ? 1 : -1) * 11; }
    return Math.round(s.g === W ? v : -v) + 8;
  }
  const urut = (s, ms, tt) => ms.map(m => [m === tt ? 1e6 : (tanda(m) & 1 ? 1e4 + 10 * NILAI[s.b[ke(m)] & 7 || P] - NILAI[s.b[dari(m)] & 7] / 10 : 0) + (jadi(m) ? 9e3 + jadi(m) : 0), m]).sort((a, b) => b[0] - a[0]).map(x => x[1]);
  let batas = 0, simpul = 0, tabel = new Map(), habis = false;
  function tenang(s, a, b) {
    let v = nilai(s); if (v >= b) return b; if (v > a) a = v;
    for (const m of urut(s, calon(s, true))) { const u = jalan(s, m); if (sekak(s, s.g ^ 8)) { balik(s, u); continue; } v = -tenang(s, -b, -a); balik(s, u); if (v >= b) return b; if (v > a) a = v; }
    return a;
  }
  function cari(s, d, a, b, ply, jejak) {
    if (!(++simpul & 1023) && Date.now() > batas) habis = true;
    if (habis) return 0;
    const k = kunci(s); if (ply && (jejak.includes(k) || s.jam >= 100)) return 0;
    const cek = sekak(s); if (cek) d++;
    if (d <= 0) return tenang(s, a, b);
    const e = tabel.get(k); if (e && ply && e.d >= d) { if (e.j === 0) return e.v; if (e.j === 1 && e.v >= b) return e.v; if (e.j === 2 && e.v <= a) return e.v; }
    let sah = 0, best = -1e9, bm = 0; const a0 = a; jejak.push(k);
    for (const m of urut(s, calon(s), e?.m)) {
      const u = jalan(s, m); if (sekak(s, s.g ^ 8)) { balik(s, u); continue; }
      sah++; let v;
      if (sah === 1) v = -cari(s, d - 1, -b, -a, ply + 1, jejak);
      else { const r = sah > 6 && d > 2 && !cek && !(tanda(m) & 1) ? 1 : 0; v = -cari(s, d - 1 - r, -a - 1, -a, ply + 1, jejak); if (v > a && (r || v < b)) v = -cari(s, d - 1, -b, -a, ply + 1, jejak); }
      balik(s, u); if (habis) break;
      if (v > best) { best = v; bm = m; } if (v > a) a = v; if (a >= b) break;
    }
    jejak.pop(); if (habis) return 0;
    if (!sah) return cek ? -1e5 + ply : 0;
    if (tabel.size > 2e5) tabel.clear();
    tabel.set(k, { d, v: best, m: bm, j: best <= a0 ? 2 : best >= b ? 1 : 0 });
    return best;
  }
  const TINGKAT = { santai: { d: 1, ms: 250, acak: 130 }, sedang: { d: 3, ms: 900, acak: 28 }, serius: { d: 12, ms: 1100, acak: 0 } };
  function pilih(s, tingkat = 'sedang', riwayat = [], rnd = Math.random) {
    const T = TINGKAT[tingkat], sah = langkah(s); if (!sah.length) return null; if (sah.length === 1) return sah[0];
    batas = Date.now() + T.ms; simpul = 0; habis = false; tabel.clear();
    const jejak = riwayat.slice(-12); let hasilnya = null;
    for (let d = 1; d <= T.d; d++) {
      const skor = []; let a = -1e9; const urutan = hasilnya ? hasilnya.map(x => x[1]) : urut(s, sah);
      for (const m of urutan) { const u = jalan(s, m); const lebar = T.acak ? 1e9 : -a; const v = -cari(s, d - 1, -1e9, T.acak ? 1e9 : lebar, 1, jejak); balik(s, u); if (habis) break; skor.push([v, m]); if (v > a) a = v; }
      if (habis && d > 1) { if (skor.length && !T.acak && skor[0][0] >= Math.max(...skor.map(x => x[0]))) hasilnya = [...skor.sort((p, q) => q[0] - p[0]), ...hasilnya.filter(x => !skor.some(y => y[1] === x[1]))]; break; }
      hasilnya = skor.sort((p, q) => q[0] - p[0]); if (hasilnya[0][0] > 9e4) break;
    }
    if (T.acak) { const g = hasilnya.map(([v, m]) => [v + rnd() * T.acak, m]).sort((p, q) => q[0] - p[0]); return hasilnya[0][0] > 9e4 ? hasilnya[0][1] : g[0][1]; }
    return hasilnya[0][1];
  }

  /* ── Langkah sebagai teks pendek untuk tautan: dua huruf per langkah ───── */
  const AB = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  const k64 = q => (q >> 4) * 8 + (q & 7);
  const tulis = ms => ms.map(m => AB[k64(dari(m))] + AB[k64(ke(m))] + (jadi(m) ? `.${NAMA[jadi(m)]}` : '')).join('');
  /** Memutar ulang dari awal; null bila ada satu saja langkah yang tidak sah. */
  function putar(teks) {
    const s = baca(), ms = [], riwayat = [kunci(s)];
    for (let i = 0; i < teks.length;) {
      const f = AB.indexOf(teks[i]), t = AB.indexOf(teks[i + 1] ?? '?'); i += 2; let p = 0;
      if (teks[i] === '.') { p = HURUF[teks[i + 1]] ?? 0; i += 2; }
      if (hasil(s, riwayat)) return null;
      const m = langkah(s).find(x => k64(dari(x)) === f && k64(ke(x)) === t && jadi(x) === p); if (!m) return null;
      jalan(s, m); ms.push(m); riwayat.push(kunci(s));
    }
    return { s, ms, riwayat };
  }
  return { P, N, B, R, Q, K, W, H, NAMA, AWAL, baca, kunci, sekak, dari, ke, jadi, tanda, langkah, jalan, balik, perft, hasil, pilih, nilai, tulis, putar };
})();
if (typeof self !== 'undefined') self.Catur = Catur;
