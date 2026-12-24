/* Layar Juragan Jalur: papan kertas, tiga kartu langkah, bangun, tameng, cuaca. */
(() => {
  const { $, $$, el, aman, gambar, ikon, simpan, ambil, tenang, tunggu, getar, LAYAR, lembar, G, pesan } = App;
  const J = Juragan, WARNA = ['#187038', '#B4560F'], TEKS = ['var(--hijau)', 'var(--oranye)'], RUPA = ['hijau', 'oranye'], GB = { banjir: 'bahaya-banjir', huru: 'bahaya-massa', gempa: 'bahaya-gempa' };
  const PUSAT = [[34, 73], [47, 34], [69, 70]], TINGKAT = [['santai', 'Santai', 'Kadang lupa membangun atau memasang tameng'], ['sedang', 'Sedang', 'Menghitung cuaca dan jalur sambung']];
  const NAMA_T = ['', 'warung', 'toko'];

  LAYAR.juragan = root => {
    root.classList.add('jj');
    root.innerHTML = `${App.atas('Juragan Jalur<small class="put"></small>', '', `<button type="button" class="bulat tekan" data-a="aturan" aria-label="Cara main">${ikon('tanya')}</button>`)}<div class="chip2"><div class="pmn"></div><div class="pmn"></div></div><button type="button" class="ramal tekan" data-a="cuaca"></button><div class="bungkus"><div class="peta"></div></div><div class="bawah"></div>`;
    const peta = $('.peta', root), bungkus = $('.bungkus', root), bawah = $('.bawah', root), ramal = $('.ramal', root), chip = $$('.pmn', root);
    let hidup = true, g = null, s = J.mulai(1), gil = [], kini = null, langkahKe = 0, kunciUI = false, bidik = null;
    const { petak, jalur } = window.PAPAN;
    const letak = (e, [x, y]) => { e.style.left = `${x}%`; e.style.top = `${y}%`; };

    J.ZONA.forEach((z, i) => { const e = el(`<span class="zona" data-z="${i}">${z.nama}</span>`); letak(e, PUSAT[i]); peta.append(e); });
    const ptk = petak.map((p, i) => { const e = el(`<button type="button" class="ptk" tabindex="-1" data-p="${i}" aria-hidden="true"></button>`); letak(e, p); peta.append(e); return e; });
    const mobil = [0, 1].map(p => { const e = el(`<div class="mbl">${gambar('mobil-' + RUPA[p], 264, 156)}</div>`); peta.append(e); return e; });
    const usahaEl = {};
    const ukur = new ResizeObserver(() => { const W = bungkus.clientWidth - 16, H = bungkus.clientHeight - 8; if (W > 0 && H > 0) { const w = Math.min(W, H * 358 / 450, 520); peta.style.width = `${w}px`; peta.style.height = `${w * 450 / 358}px`; } }); ukur.observe(bungkus);

    function taruhMobil(p, idx, arah) { const k = ((idx % 144) + 144) % 144, turun = Number.isInteger(k) && s.usaha[k / 8] ? 3.6 : 0, a = jalur[Math.floor(k)], b = jalur[(Math.floor(k) + 1) % 144], f = k % 1, dua = s.orang[0].di === s.orang[1].di && Number.isInteger(k) ? (p ? 3.4 : -3.4) : 0; letak(mobil[p], [a[0] + (b[0] - a[0]) * f + dua, a[1] + (b[1] - a[1]) * f + dua * .5 + turun]); if (arah) mobil[p].style.setProperty('--ar', arah); const im = $('img', mobil[p]); if (arah) im.style.transform = `scaleX(${arah})`; }
    async function jalanMobil(p, dari, n) {
      const a = dari * 8, z = a + n * 8, lama = tenang.matches ? 1 : 230 * n + 120, t0 = performance.now(); mobil[p].style.zIndex = 6;
      await new Promise(r => { const f = t => { if (!hidup) return r(); const x = Math.min(1, (t - t0) / lama), e = x < .5 ? 2 * x * x : 1 - (-2 * x + 2) ** 2 / 2, k = a + (z - a) * e, q = jalur[Math.floor(k) % 144], w = jalur[(Math.floor(k) + 2) % 144], dx = w[0] - q[0]; taruhMobil(p, k + (x < 1 ? .0001 : 0), Math.abs(dx) > .35 ? (dx > 0 ? 1 : -1) : 0); if (x < 1) requestAnimationFrame(f); else { taruhMobil(p, z % 144); r(); } }; requestAnimationFrame(f); });
      mobil[p].style.zIndex = ''; taruhMobil(1 - p, s.orang[1 - p].di * 8);
    }
    function usaha() {
      for (const i of J.LAHAN) {
        const u = s.usaha[i], k = u ? `${u.p}${u.t}${u.rusak ? 'x' : ''}${u.tameng ? 't' : ''}` : ''; let e = usahaEl[i];
        if (!u) { e?.remove(); delete usahaEl[i]; continue; } if (e?.dataset.k === k) continue;
        const sama = e && e.dataset.k.slice(0, 2) === k.slice(0, 2); e?.remove();
        e = el(`<div class="ush${u.rusak ? ' rusak' : ''}" data-k="${k}">${gambar(`${NAMA_T[u.t]}-${RUPA[u.p]}`, u.t === 1 ? 240 : 264, u.t === 1 ? 240 : 312, 'u')}${u.tameng ? gambar('tameng', 264, 288, 'tm') : ''}${u.rusak ? `<span class="rt">${ikon('palu')}</span>` : ''}</div>`); if (sama) $('.u', e).style.animation = 'none';
        letak(e, petak[i]); peta.append(e); usahaEl[i] = e;
      }
      [0, 1].forEach(p => taruhMobil(p, s.orang[p].di * 8));
    }
    const namaP = p => (!g ? (p ? 'Lawan' : App.namaMain()) : g?.mode === 'berdua' ? ['Hijau', 'Oranye'][p] : p === g?.saya ? (g.tukar ? App.LAWAN : App.namaMain()) : g?.mode === 'robot' ? 'Komputer' : g?.tukar ? App.namaMain() : App.LAWAN);
    function papanAtas() {
      chip.forEach((c, p) => { const o = s.orang[p], k = J.skor(s, p); c.style.setProperty('--w', TEKS[p]); c.dataset.giliran = String(!s.selesai && !!g && s.giliran === p); c.innerHTML = `${gambar('mobil-' + RUPA[p], 264, 156)}<div><b>${aman(namaP(p))}</b><div class="n"><span aria-label="${k.total} poin">${ikon('bintang')}${k.total}</span><span aria-label="${o.bahan} bahan">${gambar('peti', 132, 132)}${o.bahan}</span></div></div>`; });
      const r = J.ramalan(s); if (!r || s.selesai) { ramal.innerHTML = '<span>Musim selesai</span>'; ramal.dataset.dekat = 'false'; $('.put', root).textContent = ''; return; } $('.put', root).textContent = g ? `Putaran ${s.putaran} dari ${J.PUTARAN}` : '';
      const z = r.zona.map(i => J.ZONA[i]); ramal.dataset.dekat = String(r.sisa === 0);
      ramal.innerHTML = `<span class="dadu">${z.map(x => gambar(GB[x.cuaca], 300, 300)).join('')}</span><span><b>${z[0].judul} di ${z[0].nama} atau ${z[1].judul.toLowerCase()} di ${z[1].nama}</b><br>${r.sisa === 0 ? 'Datang di akhir putaran ini' : `Datang ${r.sisa} putaran lagi`}</span>`;
    }
    const bersih = () => { ptk.forEach(e => { e.classList.remove('tuju'); }); $$('.no', peta).forEach(e => e.remove()); bidik = null; };
    function apung(teks, i, gb) { const e = el(`<div class="naikan">${gb ? gambar(gb, 132, 132) : ''}${teks}</div>`); letak(e, [Math.max(14, Math.min(86, petak[i][0])), Math.max(7, petak[i][1] - 6)]); peta.append(e); setTimeout(() => e.remove(), 1300); }
    const giliranOrang = () => g && !s.selesai && (g.mode === 'berdua' || s.giliran === g.saya);
    const petakApa = i => { const j = J.JENIS[i], u = s.usaha[i]; if (j === 'G') return 'Gerbang'; if (j === 'g') return `Gudang +${J.GUDANG}`; if (j === 'K') return 'Kios, 1 tameng'; if (!u) return 'Lahan kosong'; return u.p === s.giliran ? `${NAMA_T[u.t][0].toUpperCase()}${NAMA_T[u.t].slice(1)} sendiri` : u.rusak ? 'Usaha lawan, rusak' : 'Usaha lawan, +1'; };
    const nunggu = t => { bawah.innerHTML = `<div class="menunggu">${t}<span class="tiga" aria-hidden="true"><i></i><i></i><i></i></span></div>`; };

    function giliran() {
      if (!hidup) return; papanAtas(); bersih(); usaha(); if (s.selesai) return akhiri();
      if (!giliranOrang()) { if (g.mode === 'robot') return robot(); return panelWA(); }
      const p = s.giliran, o = s.orang[p]; root.style.setProperty('--w', TEKS[p]); peta.style.setProperty('--w', WARNA[p]);
      o.kartu.forEach(n => { const e = ptk[(o.di + n) % J.N]; e.classList.add('tuju'); const b = el(`<span class="no">${n}</span>`); letak(b, petak[(o.di + n) % J.N]); peta.append(b); });
      bawah.innerHTML = `<p>${g.mode === 'berdua' ? `Giliran ${namaP(p)}, pilih` : 'Pilih'} langkah</p><div class="krt">${o.kartu.map((n, i) => `<button type="button" data-k="${i}"><b>${n}</b><small>${petakApa((o.di + n) % J.N)}</small></button>`).join('')}</div>`;
    }
    async function main(ix) {
      const p = s.giliran, r = J.gerak(s, ix); if (!r) return; kini = { kartu: ix, aksi: [] }; bersih(); getar(8);
      bawah.innerHTML = '<p>&nbsp;</p>'; await jalanMobil(p, r.dari, r.n); if (!hidup) return;
      for (const k of r.kabar) { const t = k.j === 'gerbang' ? [`+${k.n}`, 'peti'] : k.j === 'gudang' ? [`+${k.n}`, 'peti'] : k.j === 'kios' ? ['+1', 'tameng'] : ['Mampir +1', 'peti']; apung(t[0], k.j === 'gerbang' ? 0 : r.ke, t[1]); await tunggu(420); }
      papanAtas();
    }
    const JUDUL = { b: 'Buka warung', n: 'Jadikan toko', t: 'Pasang tameng', r: 'Perbaiki' };
    function bangun() {
      if (!hidup) return; bersih(); usaha(); papanAtas(); const a = J.boleh(s), jenis = ['b', 'n', 't', 'r'].filter(k => a.some(x => x[0] === k));
      if (!jenis.length) { bawah.innerHTML = `<p>${s.orang[s.giliran].bahan < J.HARGA.tameng ? 'Bahan belum cukup untuk membangun.' : 'Belum ada yang bisa dibangun di sini.'}</p>`; kunciUI = true; tunggu(950).then(() => { kunciUI = false; hidup && tutup(); }); return; }
      const di = s.orang[s.giliran].di; bawah.innerHTML = `<p>${s.usaha[di]?.p === s.giliran || jenis.includes('b') ? 'Bangun dulu, atau langsung selesai' : 'Lindungi usaha Anda, atau langsung selesai'}</p><div class="aks">${jenis.map(k => { const h = a.find(x => x[0] === k)[2]; return `<button type="button" data-b="${k}">${JUDUL[k]}<span class="harga">${h ? `${gambar('peti', 132, 132)}${h}` : 'gratis'}</span></button>`; }).join('')}<button type="button" class="tutup" data-b="x">Selesai</button></div>`;
    }
    function lakukan(k, i) { if (!J.aksi(s, k, i)) return; kini.aksi.push([k, i]); getar(14); if (k === 'b') apung('+2 poin', i); if (k === 'n') apung('+3 poin', i); if (k === 't') apung('Terlindungi', i); if (k === 'r') apung('Buka lagi', i); }
    async function tutup() {
      const p = s.giliran, sebelum = J.sambung(s, p), r = J.tutup(s); if (!r) return; gil.push(kini); kini = null; bersih(); catat(); void sebelum;
      if (r.cuaca) { bawah.innerHTML = '<p>Cuaca datang</p>'; await badai(r.cuaca); } if (!hidup) return; giliran();
    }
    async function badai(c) {
      const z = J.ZONA[c.zona]; await tunggu(350); if (!hidup) return; const e = el(`<div class="badai">${gambar(GB[z.cuaca], 300, 300)}</div>`); letak(e, PUSAT[c.zona]); peta.append(e); getar([40, 60, 40]);
      if (z.cuaca === 'gempa') { peta.classList.add('guncang'); setTimeout(() => peta.classList.remove('guncang'), 640); }
      await tunggu(800); usaha(); c.selamat.forEach(i => apung('Selamat', i, 'tameng')); papanAtas(); await tunggu(850); e.remove(); if (!hidup) return;
      const n = c.rusak.length, m = c.selamat.length; pesan(`${z.judul} di ${z.nama}. ${n ? `${n} usaha rusak` : m ? '' : 'Tidak ada usaha di sana'}${n && m ? ', ' : ''}${m ? `${m} selamat karena tameng` : ''}.`.replace('. .', '.'), 3400); await tunggu(500);
    }
    async function robot() {
      const no = ++langkahKe; nunggu('Komputer memilih langkah'); await tunggu(700); if (!hidup || no !== langkahKe) return; const r = J.pilih(s, g.tingkat); await main(r.kartu); if (!hidup || no !== langkahKe) return; nunggu('Komputer membangun');
      for (const [k, i] of r.aksi) { await tunggu(480); if (!hidup || no !== langkahKe) return; lakukan(k, i); usaha(); papanAtas(); } await tunggu(550); if (hidup && no === langkahKe) tutup();
    }
    function panelWA() { bawah.innerHTML = `<p>Kirim giliran ke ${g.tukar ? aman(App.namaMain()) : App.LAWAN}. <button type="button" class="tautan" data-a="diam" style="min-height:0">Kalau tidak dibalas?</button></p><div style="display:flex;gap:8px"><button type="button" class="btn" style="flex:1;padding-inline:10px;font-size:15px" data-a="kirim">Kirim giliran</button><button type="button" class="btn dua" style="flex:1;padding-inline:10px;font-size:15px" data-a="tukar">Lihat HP lawan</button></div>`; }
    const catat = () => g && simpan('juragan', { main: !s.selesai, label: `Lanjut, putaran ${s.putaran}`, g, teks: J.tulis(s.biji, gil) });
    async function akhiri() {
      const m = J.menang(s), k = [J.skor(s, 0), J.skor(s, 1)]; simpan('juragan', { main: false }); bawah.innerHTML = '<p>Musim selesai</p>'; await tunggu(500); if (!hidup) return;
      const judul = m < 0 ? 'Seri' : g.mode === 'berdua' ? `${namaP(m)} menang` : m === g.saya ? 'Anda menang' : `${namaP(m)} menang`;
      const seri = k[0].total === k[1].total && m >= 0 ? `<p>Poinnya sama, sisa bahan yang menentukan.</p>` : '';
      const j = await lembar(`<h2>${judul}</h2>${seri}<table class="papanskor"><tr><th></th><th>${aman(namaP(0))}</th><th>${aman(namaP(1))}</th></tr><tr><td>Warung dan toko</td><td>${k[0].usaha}</td><td>${k[1].usaha}</td></tr><tr><td>Jalur sambung</td><td>${k[0].jalur}</td><td>${k[1].jalur}</td></tr><tr><td>Total</td><td>${k[0].total}</td><td>${k[1].total}</td></tr></table><div class="tombol"><button type="button" class="btn" data-j="lagi">Main lagi</button><button type="button" class="btn dua" data-j="lihat">Lihat papan</button></div>`);
      if (!hidup) return; if (j === 'lagi') mulai({ ...g, tukar: false, saya: 0 }); else bawah.innerHTML = '<button type="button" class="btn" data-a="baru">Main lagi</button>';
    }
    function mulai(baru, teks) {
      langkahKe++; g = baru; const p = teks && J.putar(teks); if (p) { s = p.s; gil = p.gil; } else { s = J.mulai(Math.floor(Math.random() * 2 ** 31)); gil = []; }
      kini = null; Object.values(usahaEl).forEach(e => e.remove()); for (const k in usahaEl) delete usahaEl[k]; [0, 1].forEach(p => taruhMobil(p, s.orang[p].di * 8, 1)); catat(); giliran();
    }
    const aturan = () => lembar(`<div class="gb" style="width:112px">${gambar('toko-hijau', 264, 312)}</div><h2 style="text-align:center">Bangun usaha, jaga sebelum cuaca datang</h2><div class="ingat"><div><b>Pilih satu dari tiga kartu</b>Tanpa dadu. Angkanya jumlah langkah, dan papan menandai tujuannya.</div><div><b>Warung 2 poin, toko 5 poin</b>Dibayar dengan bahan. Lahan milik sendiri yang bersebelahan menambah poin.</div><div><b>Cuaca datang tiap 3 putaran</b>Dua daerah diramalkan, satu yang kena. Usaha bertameng selamat, yang lain rusak sampai diperbaiki.</div></div><div class="tombol"><button type="button" class="btn" data-j="ya">Mengerti</button></div>`);
    async function pilihan(pertama) { if (pertama) { await aturan(); simpan('juragan.aturan', 1); if (!hidup) return; } const j = await App.pilihLawan('Main Juragan Jalur dengan siapa?', TINGKAT, '8 menit'); if (!hidup) return; if (!j) { if (!g) App.kembali(); return; } mulai({ ...j, saya: 0 }); }

    bawah.addEventListener('click', async e => {
      const k = e.target.closest('[data-k]'); if (k && !kunciUI && giliranOrang() && s.tahap === 'kartu') { kunciUI = true; await main(+k.dataset.k); kunciUI = false; if (hidup) bangun(); return; }
      const b = e.target.closest('[data-b]')?.dataset.b; if (!b || kunciUI || s.tahap !== 'bangun') return;
      if (b === 'x') return tutup(); if (b === 'batal') return bangun();
      const a = J.boleh(s).filter(x => x[0] === b); if (a.length === 1) { lakukan(b, a[0][1]); return bangun(); }
      bersih(); $('.pesan', App.hp).classList.remove('ada'); bidik = b; a.forEach(([, i]) => { ptk[i].classList.add('tuju'); ptk[i].style.zIndex = 8; }); bawah.innerHTML = `<p>${b === 't' ? 'Pilih usaha yang mau dipasangi tameng' : b === 'n' ? 'Pilih warung yang mau jadi toko' : 'Pilih usaha yang mau diperbaiki'}</p><button type="button" class="btn dua" data-b="batal">Batal</button>`;
    });
    peta.addEventListener('click', e => {
      const q = e.target.closest('.ptk.tuju'); if (!q || kunciUI) return; const i = +q.dataset.p;
      if (bidik) { ptk.forEach(x => { x.style.zIndex = ''; }); lakukan(bidik, i); return bangun(); }
      if (giliranOrang() && s.tahap === 'kartu') { const o = s.orang[s.giliran], ix = o.kartu.findIndex(n => (o.di + n) % J.N === i); if (ix >= 0) $(`[data-k="${ix}"]`, bawah)?.click(); }
    });
    root.addEventListener('click', async e => {
      const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return;
      if (a === 'kembali') App.kembali(); if (a === 'aturan') { await aturan(); }
      if (a === 'cuaca') { const r = J.ramalan(s); if (!r) return; lembar(`<h2>Ramalan putaran ${r.putaran}</h2><p>Salah satu dari dua ini yang datang.</p><div class="ingat">${r.zona.map(i => `<div><b>${J.ZONA[i].judul} di ${J.ZONA[i].nama}</b>${J.ZONA[i].polis}</div>`).join('')}</div><div class="tombol"><button type="button" class="btn" data-j="ya">Mengerti</button></div>`); }
      if (a === 'baru') pilihan(); if (a === 'kirim') App.surat('Juragan Jalur', gil.length, J.tulis(s.biji, gil));
      if (a === 'diam') { const j = await App.diam(); if (!hidup) return; if (j === 'ingat') pesan('Pengingat disiapkan satu kali, Anda yang mengirim.'); if (j === 'robot') { g = { mode: 'robot', tingkat: 'sedang', saya: g.saya }; catat(); giliran(); } if (j === 'tutup') { simpan('juragan', { main: false }); App.kembali(); } }
      if (a === 'tukar') { const lama = g, teks = J.tulis(s.biji, gil); mulai({ ...lama, saya: 1 - lama.saya, tukar: !lama.tukar }, teks); pesan(`HP ${lama.tukar ? App.namaMain() : App.LAWAN}: ${gil.length} giliran diperiksa, semua sah.`, 3400); }
    });

    const lama = ambil('juragan'); [0, 1].forEach(p => taruhMobil(p, 0, 1)); papanAtas();
    if (lama?.main && lama.g && J.putar(lama.teks)) mulai(lama.g, lama.teks); else pilihan(!ambil('juragan.aturan'));
    return { tutup() { hidup = false; langkahKe++; ukur.disconnect(); App.bersihKerja(); }, coba: { get s() { return s; }, get g() { return g; } } };
  };
})();
