/* Layar catur: komputer (di worker), berdua di satu HP, atau bergantian lewat tautan. */
(() => {
  const { $, $$, el, aman, gambar, ikon, simpan, ambil, tunggu, getar, LAYAR, lembar, G, pesan } = App;
  const C = Catur, JENIS = ' pnbrqk', NAMA = ['', 'pion', 'kuda', 'gajah', 'benteng', 'menteri', 'raja'], NILAI = [0, 1, 3, 3, 5, 9, 0];
  const berkas = c => `catur-${c & 8 ? 'hijau' : 'putih'}-${JENIS[c & 7]}`, sebut = q => 'abcdefgh'[q & 7] + (8 - (q >> 4));
  const TINGKAT = [['santai', 'Santai', 'Sering memberi celah, enak sambil menunggu'], ['sedang', 'Sedang', 'Melihat beberapa langkah ke depan'], ['serius', 'Serius', 'Berpikir penuh sekitar satu detik']];
  const SERI = { pat: 'Pat, tidak ada langkah tersisa.', 'lima puluh': 'Lima puluh langkah tanpa makan atau pion maju.', 'kurang bidak': 'Bidak yang tersisa tidak cukup untuk skakmat.', 'tiga kali': 'Posisi yang sama terjadi tiga kali.' };

  LAYAR.catur = root => {
    root.classList.add('ct');
    root.innerHTML = `<div class="bukit" aria-hidden="true"><svg class="srg" viewBox="0 0 104 104"><circle cx="52" cy="52" r="51" fill="#fff" opacity=".05"/><circle cx="52" cy="52" r="40" fill="#fff" opacity=".07"/><circle cx="54" cy="56" r="26" fill="#000" opacity=".18"/><circle cx="52" cy="52" r="26" fill="#F2C14E"/></svg><i class="s1"></i><i class="s2"></i><i class="s3"></i></div>${App.atas('Catur', 'gelap', `<button type="button" class="bulat kaca tekan" data-a="menu" aria-label="Menu permainan">${ikon('menu')}</button>`)}<div class="orang" data-o="lawan"></div><div class="papanbungkus"><div class="papan"></div></div><div class="orang" data-o="saya"></div><div class="tunggu" hidden></div><div class="alat"></div>`;
    const papan = $('.papan', root), bungkus = $('.papanbungkus', root), panel = $('.tunggu', root), alat = $('.alat', root);
    let hidup = true, g = null, s = C.baca(), ms = [], riwayat = [C.kunci(s)], bidak = [], kotak = {}, sah = [], pilih = -1, putarPapan = false, sibuk = false, sisi = 0, tamat = null, pekerja = null, nomor = 0;

    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { const b = el(`<button type="button" class="q ${(x + y) % 2 ? '' : 't'}"></button>`); papan.append(b); kotak[y * 16 + x] = b; b.dataset.q = y * 16 + x; }
    const xy = q => (putarPapan ? [7 - (q & 7), 7 - (q >> 4)] : [q & 7, q >> 4]);
    function susunKotak() {
      for (const [q, b] of Object.entries(kotak)) { const [x, y] = xy(+q); b.style.left = `${x * 12.5}%`; b.style.top = `${y * 12.5}%`; b.innerHTML = (y === 7 ? `<span class="h">${'abcdefgh'[q & 7]}</span>` : '') + (x === 0 ? `<span class="a">${8 - (q >> 4)}</span>` : ''); }
      bidak.forEach(taruh);
    }
    const taruh = p => { const [x, y] = xy(p.q); p.el.style.transform = `translate(${x * 100}%,${y * 100}%)`; };
    function susunBidak() { bidak.forEach(p => p.el.remove()); bidak = []; for (const q of Object.keys(kotak)) { const c = s.b[q]; if (!c) continue; const e = el(`<div class="bd">${gambar(berkas(c), 180, 180)}</div>`); papan.append(e); const p = { q: +q, c, el: e }; bidak.push(p); taruh(p); } }
    const ukur = new ResizeObserver(() => { const n = Math.floor(Math.min(bungkus.clientWidth - 22, bungkus.clientHeight - 14, 560) / 8) * 8; if (n > 0) { papan.style.width = papan.style.height = `${n}px`; sisi = n; const hl = Math.round(papan.getBoundingClientRect().top - root.getBoundingClientRect().top + n * .16); root.style.setProperty('--hl', `${hl}px`); root.dataset.pendek = String(hl < 250); } }); ukur.observe(bungkus);

    const giliranSaya = () => !tamat && g && (g.mode === 'berdua' || s.g === g.saya);
    function tanda() {
      const akhir = ms.at(-1), sk = !tamat || tamat.akhir === 'mat' ? C.sekak(s) : false;
      for (const [q, b] of Object.entries(kotak)) {
        const c = s.b[q], n = +q, tuju = pilih >= 0 && sah.some(m => C.dari(m) === pilih && C.ke(m) === n);
        b.classList.toggle('lalu', akhir !== undefined && (C.dari(akhir) === n || C.ke(akhir) === n)); b.classList.toggle('dari', pilih === n);
        b.classList.toggle('bisa', tuju && !c); b.classList.toggle('makan', tuju && !!c); b.classList.toggle('sekak', sk && n === s.raja[s.g >> 3]);
        b.setAttribute('aria-label', `${sebut(n)}${c ? `, ${NAMA[c & 7]} ${c & 8 ? 'hijau' : 'putih'}` : ''}${tuju ? ', bisa dituju' : ''}`);
      }
      bidak.forEach(p => p.el.classList.toggle('pilih', p.q === pilih));
    }
    function orang() {
      const lawan = g ? g.saya ^ 8 : 8, hidupC = {}; for (const q of Object.keys(kotak)) { const c = s.b[q]; if (c) hidupC[c] = (hidupC[c] || 0) + 1; }
      const makan = w => { let h = ''; for (const [t, n] of [[5, 1], [4, 2], [3, 2], [2, 2], [1, 8]]) h += `<img src="${G(berkas(t | w))}" width="19" height="19" alt="">`.repeat(Math.max(0, n - (hidupC[t | w] || 0))); return h; };
      const baris = (o, w, nama, ket) => { const r = $(`[data-o=${o}]`, root); r.dataset.giliran = String(!tamat && s.g === w); r.innerHTML = `<span class="av">${gambar(`catur-${w ? 'hijau' : 'putih'}-${w ? 'n' : 'k'}`, 180, 180)}</span><div><b>${aman(nama)}</b><small>${ket}</small></div><span class="makan" aria-hidden="true">${makan(w ^ 8)}</span>`; };
      const sk = !tamat && C.sekak(s) ? 'Raja terancam. ' : '', giliran = w => (tamat || s.g !== w ? '' : `${sk}${g?.mode === 'berdua' ? 'Giliran jalan' : w === g?.saya ? 'Giliran Anda' : g?.mode === 'robot' ? 'Sedang berpikir' : 'Menunggu balasan'}`);
      if (!g) { baris('lawan', 8, 'Lawan', ''); baris('saya', 0, App.namaMain(), ''); return; }
      const n = g.mode === 'berdua' ? w => (w ? 'Hijau' : 'Putih') : w => (w === g.saya ? (g.tukar ? App.LAWAN : App.namaMain()) : g.mode === 'robot' ? 'Komputer' : g.tukar ? App.namaMain() : App.LAWAN);
      const kosong = w => (w === lawan && g.mode === 'robot' ? `Tingkat ${TINGKAT.find(t => t[0] === g.tingkat)[1].toLowerCase()}` : w ? 'Bidak hijau' : 'Bidak putih');
      baris('lawan', lawan, n(lawan), giliran(lawan) || kosong(lawan)); baris('saya', g.saya, n(g.saya), giliran(g.saya) || kosong(g.saya));
    }
    function bawah() {
      const wa = g?.mode === 'wa', nunggu = wa && !tamat && s.g !== g.saya;
      alat.innerHTML = `${wa ? `<button type="button" class="tekan" data-a="reaksi">${ikon('senyum')}Reaksi</button>` : `<button type="button" class="tekan" data-a="undo"${ms.length ? '' : ' disabled'}>${ikon('undo')}Urungkan</button>`}<button type="button" class="tekan" data-a="putar">${ikon('putar')}Putar papan</button>${tamat ? `<button type="button" class="tekan" data-a="baru">${ikon('bintang')}Main baru</button>` : `<button type="button" class="tekan" data-a="serah">${ikon('bendera')}Menyerah</button>`}`;
      panel.hidden = !nunggu; if (nunggu) panel.innerHTML = `<b>Kirim langkah ini ke ${g.tukar ? aman(App.namaMain()) : App.LAWAN}</b><small>Tidak perlu dibalas sekarang. <button type="button" class="tautan" data-a="diam" style="min-height:0">Kalau tidak dibalas?</button></small><div class="tombol"><button type="button" class="btn" data-a="kirim">Kirim giliran</button><button type="button" class="btn dua" data-a="tukar">Lihat HP lawan</button></div>`;
    }
    function segar() { sah = tamat ? [] : C.langkah(s); tanda(); orang(); bawah(); }
    function catat() { if (!g) return; simpan('catur', { main: !tamat, label: `Lanjut, langkah ke-${(ms.length >> 1) + 1}`, g, teks: C.tulis(ms) }); }

    function gerakkan(m) {
      const f = C.dari(m), t = C.ke(m), x = C.tanda(m), w = s.g, p = bidak.find(b => b.q === f), kena = bidak.find(b => b.q === (x === 3 ? t + (w ? -16 : 16) : t) && b !== p);
      if (kena) { bidak = bidak.filter(b => b !== kena); setTimeout(() => kena.el.classList.add('hapus'), 110); setTimeout(() => kena.el.remove(), 330); }
      p.q = t; p.el.style.zIndex = 5; taruh(p); setTimeout(() => { p.el.style.zIndex = ''; }, 280);
      if (x === 4) { const b = bidak.find(k => k.q === (t > f ? t + 1 : t - 2)); b.q = t > f ? t - 1 : t + 1; taruh(b); }
      if (C.jadi(m)) { p.c = C.jadi(m) | w; setTimeout(() => { $('img', p.el).src = G(berkas(p.c)); }, 180); }
      C.jalan(s, m); ms.push(m); riwayat.push(C.kunci(s)); pilih = -1; getar(kena ? 18 : 8);
      tamat = C.hasil(s, riwayat); segar(); catat();
      if (tamat) return setTimeout(() => hidup && akhiri(), 650);
      if (g.mode === 'robot' && s.g !== g.saya) robot();
    }
    async function robot() {
      const id = ++nomor, mula = Date.now(); let m;
      try { m = await new Promise((r, x) => { pekerja ??= new Worker('js/catur-lawan.js'); pekerja.onmessage = e => { if (e.data.id === id) r(e.data.m); }; pekerja.onerror = x; pekerja.postMessage({ id, langkah: C.tulis(ms), tingkat: g.tingkat }); setTimeout(() => x(new Error('lama')), 9000); }); }
      catch { pekerja?.terminate(); pekerja = null; if (id !== nomor || !hidup) return; await tunggu(60); m = C.pilih({ ...s, b: s.b.slice(), raja: [...s.raja] }, g.tingkat, riwayat); }
      const kurang = 480 - (Date.now() - mula); if (kurang > 0) await tunggu(kurang);
      if (!hidup || id !== nomor || tamat || !m) return; gerakkan(m);
    }
    async function coba(f, t) {
      const a = sah.filter(m => C.dari(m) === f && C.ke(m) === t); if (!a.length) return false; let m = a[0];
      if (a.length > 1) { const w = s.g, j = await lembar(`<h2>Pion sampai di ujung</h2><p>Pilih gantinya.</p><div class="promosi">${[5, 4, 3, 2].map(k => `<button type="button" class="tekan" data-j="${k}" aria-label="${NAMA[k]}">${gambar(berkas(k | w), 180, 180)}</button>`).join('')}</div>`); if (!j) { pilih = -1; bidak.forEach(taruh); tanda(); return true; } m = a.find(x => C.jadi(x) === +j); }
      gerakkan(m); return true;
    }
    function sentuh(q) { if (!giliranSaya() || sibuk) return; if (pilih >= 0 && q !== pilih) { const f = pilih; if (sah.some(m => C.dari(m) === f && C.ke(m) === q)) { coba(f, q); return; } } const c = s.b[q]; pilih = c && (c & 8) === s.g && q !== pilih ? q : -1; tanda(); }

    let tarik = null;
    const petak = e => { const r = papan.getBoundingClientRect(), x = Math.floor((e.clientX - r.left) / r.width * 8), y = Math.floor((e.clientY - r.top) / r.height * 8); if (x < 0 || y < 0 || x > 7 || y > 7) return -1; return putarPapan ? (7 - y) * 16 + 7 - x : y * 16 + x; };
    papan.addEventListener('pointerdown', e => {
      if (!giliranSaya() || e.button) return; const q = petak(e); if (q < 0) return; const c = s.b[q];
      if (c && (c & 8) === s.g) { const baru = pilih !== q; if (baru) { pilih = q; tanda(); } tarik = { q, p: bidak.find(b => b.q === q), x: e.clientX, y: e.clientY, baru, geser: false }; papan.setPointerCapture(e.pointerId); }
      else sentuh(q);
    });
    papan.addEventListener('pointermove', e => { if (!tarik) return; const dx = e.clientX - tarik.x, dy = e.clientY - tarik.y; if (!tarik.geser && Math.hypot(dx, dy) < 7) return; tarik.geser = true; tarik.p.el.classList.add('angkat'); const [x, y] = xy(tarik.q); tarik.p.el.style.transform = `translate(${x * sisi / 8 + dx}px,${y * sisi / 8 + dy}px)`; });
    const lepas = async e => { if (!tarik) return; const t = tarik; tarik = null; t.p.el.classList.remove('angkat'); if (!t.geser) { if (!t.baru) { pilih = -1; tanda(); } return; } const q = e.type === 'pointerup' ? petak(e) : -1; if (q >= 0 && q !== t.q && sah.some(m => C.dari(m) === t.q && C.ke(m) === q)) return void coba(t.q, q); taruh(t.p); };
    papan.addEventListener('pointerup', lepas); papan.addEventListener('pointercancel', lepas);
    papan.addEventListener('click', e => { if (e.detail === 0) { const b = e.target.closest('.q'); if (b) sentuh(+b.dataset.q); } });

    function mulai(baru, teks = '') {
      nomor++; g = baru; const p = C.putar(teks) ?? C.putar(''); s = p.s; ms = p.ms; riwayat = p.riwayat; pilih = -1; tamat = null; putarPapan = g.saya === 8; susunKotak(); susunBidak(); segar(); catat();
      if (g.mode === 'robot' && s.g !== g.saya) robot();
    }
    async function pilihan() {
      const j = await App.pilihLawan('Main catur dengan siapa?', TINGKAT, '15 menit'); if (!hidup) return; if (!j) { if (!g) App.kembali(); return; }
      mulai({ ...j, saya: 0 }); if (j.mode === 'wa') pesan(`${App.LAWAN} jadi lawan contoh. Jalan duluan, Anda putih.`, 3600);
    }
    async function akhiri(serah) {
      const mat = tamat?.akhir === 'mat', siapa = serah !== undefined ? serah ^ 8 : mat ? tamat.menang : null; tamat ??= { akhir: 'serah' }; simpan('catur', { main: false }); segar();
      const judul = siapa === null ? 'Remis' : g.mode === 'berdua' ? `${siapa ? 'Hijau' : 'Putih'} menang` : siapa === g.saya ? 'Anda menang' : g.mode === 'robot' ? 'Komputer menang kali ini' : `${App.LAWAN} menang`;
      const sebab = siapa === null ? SERI[tamat.akhir] : mat ? `Skakmat dalam ${Math.ceil(ms.length / 2)} langkah.` : 'Permainan ditutup karena menyerah.';
      const j = await lembar(`<div class="gb">${gambar(`catur-${siapa === 8 ? 'hijau' : 'putih'}-k`, 180, 180)}</div><h2 style="text-align:center">${judul}</h2><p style="text-align:center">${sebab}</p><div class="tombol"><button type="button" class="btn" data-j="lagi">Main lagi${g.mode === 'berdua' ? '' : ', tukar warna'}</button><button type="button" class="btn dua" data-j="lihat">Lihat papan</button></div>`);
      if (j === 'lagi' && hidup) mulai({ ...g, tukar: false, saya: g.mode === 'berdua' ? 0 : g.saya ^ 8 });
    }
    function reaksi(t, o = 'saya') { $('.gelembung', root)?.remove(); const r = $(`[data-o=${o}]`, root), b = el(`<div class="gelembung">${aman(t)}</div>`); b.style.top = `${r.offsetTop - (o === 'saya' ? 34 : -46)}px`; root.append(b); setTimeout(() => b.remove(), 2400); }
    root.addEventListener('click', async e => {
      const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return;
      if (a === 'kembali') return App.kembali();
      if (a === 'putar') { putarPapan = !putarPapan; susunKotak(); }
      if (a === 'undo' && ms.length) { nomor++; let n = 1; if (g.mode === 'robot' && s.g === g.saya && ms.length > 1) n = 2; if (g.mode === 'robot' && ms.length - n === 0 && g.saya === 8) return; mulaiUlang(ms.slice(0, ms.length - n)); }
      if (a === 'serah') { const j = await lembar('<h2>Menyerah?</h2><p>Permainan ini selesai dan lawan yang menang.</p><div class="tombol"><button type="button" class="btn dua" data-j="ya">Menyerah</button><button type="button" class="btn" data-j="tidak">Lanjut main</button></div>'); if (j === 'ya' && hidup) { nomor++; akhiri(g.mode === 'berdua' ? s.g : g.saya); } }
      if (a === 'baru') pilihan();
      if (a === 'menu') { const j = await lembar(`<h2>Permainan ini</h2><div class="opsi"><button type="button" class="tekan" data-j="baru">${ikon('bintang')}<span class="k"><b>Mulai permainan baru</b><small>Pilih lawan dan tingkat lagi</small></span></button><button type="button" class="tekan" data-j="keluar">${ikon('kembali')}<span class="k"><b>Simpan dan keluar</b><small>Bisa dilanjutkan dari daftar game</small></span></button></div>`); if (j === 'baru') pilihan(); if (j === 'keluar') App.kembali(); }
      if (a === 'reaksi') { const r = await App.pilihReaksi(); if (r && hidup) reaksi(r); }
      if (a === 'kirim') App.surat('Catur', ms.length, C.tulis(ms));
      if (a === 'diam') { const j = await App.diam(); if (!hidup) return; if (j === 'ingat') pesan('Pengingat disiapkan satu kali, Anda yang mengirim.'); if (j === 'robot') { const w = g.saya; g = { mode: 'robot', tingkat: 'sedang', saya: w }; segar(); catat(); robot(); } if (j === 'tutup') { simpan('catur', { main: false }); App.kembali(); } }
      if (a === 'tukar') { const teks = C.tulis(ms), p = C.putar(teks); const lama = g; mulai({ ...lama, saya: lama.saya ^ 8, tukar: !lama.tukar }, teks); pesan(`HP ${lama.tukar ? App.namaMain() : App.LAWAN}: ${p.ms.length} langkah diperiksa, semua sah.`, 3400); }
    });
    function mulaiUlang(m) { mulai(g, C.tulis(m)); }

    const lama = ambil('catur'); susunKotak(); susunBidak(); segar();
    if (lama?.main && lama.g) mulai(lama.g, lama.teks); else pilihan();
    return { tutup() { hidup = false; nomor++; pekerja?.terminate(); ukur.disconnect(); App.bersihKerja(); }, coba: { get s() { return s; }, get g() { return g; }, get ms() { return ms; } } };
  };
})();
