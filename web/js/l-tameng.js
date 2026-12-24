/* Layar Tameng Jalan. Bahaya mendekat = waktu. Hanya transform yang bergerak,
 * jadi tetap halus di HP lama; semua berhenti saat dijeda. */
(() => {
  const { $, $$, aman, gambar, ikon, simpan, ambil, tenang, tunggu, getar, LAYAR, lembar, G } = App;
  const P = 'M16 2.5l11 3.7v8.600c0 7-4.600 12-11 14.700C9.600 26.800 5 21.800 5 14.800V6.200z';
  const ISI = {
    dasar: ['#187038', '<path d="M11 15.500l3.600 3.600 6.600-7"/>'],
    banjir: ['#1C7F78', '<path d="M9.500 13c2-2 3.500 1.500 5.500 0s4-1.500 7 0M9.500 18c2-2 3.500 1.500 5.500 0s4-1.500 7 0"/>'],
    gempa: ['#8A5A33', '<path d="M17.500 8.500l-3.500 5 4.500 2.500-3.500 6"/>'],
    huru: ['#C2512B', '<path d="M16 23c-3.500 0-5.200-2.300-5.200-4.900 0-3.200 3.200-4.300 3.600-8.300 3 1.700 3.200 4 3.200 5.200.8-.4 1.300-1.200 1.400-2 1.500 1.500 2.200 3.200 2.200 5C21.200 20.700 19.500 23 16 23z"/>'],
    pihak3: ['#4C7A1E', '<circle cx="12.800" cy="12.500" r="2.200"/><circle cx="19.200" cy="12.500" r="2.200"/><path d="M9.200 20c.3-2.500 1.700-3.800 3.600-3.800s3 1 3.200 2.800c.2-1.800 1.400-2.800 3.200-2.800s3.300 1.300 3.600 3.800"/>'],
    tidak: ['#676C69', '<path d="M11.500 11l9 9M20.500 11l-9 9"/>'],
  };
  const tameng = k => `<svg viewBox="0 0 32 32" aria-hidden="true"><path d="${P}" fill="${ISI[k][0]}"/><g fill="none" stroke="#fff" stroke-width="2.200" stroke-linecap="round" stroke-linejoin="round">${ISI[k][1]}</g></svg>`;
  const nyawa = '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="' + P + '" fill="#A9D568"/><path d="M16 9c-4.500 2.500-5 7.500-2.500 11.500 5-1 6.500-6 2.500-11.500z" fill="#14532F"/></svg>';
  const LANGIT = { pagi: ['#0F4728', '#1C6B41'], siang: ['#0F4A2B', '#1F7A45'], sore: ['#1B4327', '#6B7A35'], malam: ['#0A2B1D', '#124A30'] };

  LAYAR.tameng = (root, arg = {}) => {
    root.classList.add('tj');
    root.innerHTML = `${App.atas('<span class="nyawa" role="img"></span>', 'gelap', `<span class="skor">0</span><button type="button" class="bulat kaca tekan" data-a="jeda" aria-label="Jeda">${ikon('jeda')}</button>`)}
      <div class="dunia"><div class="cakrawala"></div><svg class="orb" viewBox="0 0 104 104" aria-hidden="true"><circle cx="52" cy="52" r="51" fill="#fff" opacity=".05"/><circle cx="52" cy="52" r="40" fill="#fff" opacity=".07"/><circle cx="54" cy="56" r="26" fill="#000" opacity=".18"/><circle cx="52" cy="52" r="26" fill="#F2C14E"/></svg><div class="lap l1"></div><div class="lap l2"></div><div class="lap l3"></div><div class="lap l4"></div>
        <div class="bhy"><img width="300" height="300" alt="" draggable="false"></div><div class="mobil">${gambar('mobil-putih', 420, 240)}</div><div class="prs">${gambar('tameng', 264, 288)}</div><div class="plus"></div>
        <div class="papan-atas"><div class="rute"><span class="kota"></span><span class="titik"></span></div><div class="kasus" aria-live="polite"><p></p><span class="waktu"></span></div></div></div>
      <div class="pilihan"></div>`;
    const dunia = $('.dunia', root), bhy = $('.bhy', root), mobil = $('.mobil', root), prs = $('.prs', root), plus = $('.plus', root), kasus = $('.kasus', root), waktu = $('.waktu', root), pil = $('.pilihan', root), lap = $$('.lap', root);
    let santai = ambil('tameng.santai', false), hidup = true, jeda = true, antre = [], terima = false, sisa = 1, T = 8000, geser = 0, laju = 0, akhir = 0, lebar = dunia.clientWidth;
    let st = { kota: 0, no: 0, nyawa: Tameng.NYAWA, skor: 0, runtun: 0, benar: 0, jumlah: 0, luput: [], sudah: [] };

    const ukur = new ResizeObserver(() => { lebar = dunia.clientWidth; }); ukur.observe(dunia);
    function gambarStatus() {
      const k = Tameng.KOTA[st.kota];
      $('.nyawa', root).innerHTML = Array.from({ length: Tameng.NYAWA }, (_, i) => nyawa.replace('<svg', `<svg${i < st.nyawa ? '' : ' class="hilang"'}`)).join('');
      $('.nyawa', root).setAttribute('aria-label', `Sisa ${st.nyawa} tameng cadangan`);
      $('.skor', root).textContent = st.skor.toLocaleString('id-ID');
      $('.kota', root).textContent = k.nama;
      $('.titik', root).innerHTML = Array.from({ length: Tameng.PER_KOTA }, (_, i) => `<i class="${i < st.no ? 'sudah' : i === st.no ? 'kini' : ''}"></i>`).join('');
    }
    function gambarKota() {
      const k = Tameng.KOTA[st.kota], [a, b] = LANGIT[k.langit];
      $('.cakrawala', root).style.background = `linear-gradient(180deg,${a},${b} 78%)`; root.style.background = a;
      $('.orb', root).style.filter = k.langit === 'malam' ? 'saturate(.25) brightness(1.250)' : '';
      pil.dataset.n = k.tameng.length;
      pil.innerHTML = k.tameng.map(t => `<button type="button" data-t="${t}">${tameng(t)}<b>${Tameng.PILIHAN[t].nama}</b><small>${Tameng.PILIHAN[t].kecil}</small></button>`).join('');
    }
    function catat() { simpan('tameng', { main: true, label: `Lanjut di ${Tameng.KOTA[st.kota].nama}`, st: { ...st, antre: antre.map(c => c.id) } }); }
    function letak() {
      lap[0].style.transform = `translate3d(${-(geser * .08) % 780}px,0,0)`; lap[1].style.transform = `translate3d(${-(geser * .18) % 780}px,0,0)`;
      lap[2].style.transform = `translate3d(${-(geser * .45) % 780}px,0,0)`; lap[3].style.transform = `translate3d(${-geser % 780}px,0,0)`;
      const kena = 134, x = kena + (lebar + 14 - kena) * sisa; bhy.style.transform = `translate3d(${x.toFixed(1)}px,0,0)`;
      waktu.style.transform = `scaleX(${santai ? 0 : sisa.toFixed(4)})`; waktu.classList.toggle('genting', !santai && sisa < .3);
    }
    function detak(t) {
      if (!hidup) return; const d = Math.min(50, t - (akhir || t)); akhir = t;
      const mau = jeda ? 0 : 1; laju += (mau - laju) * Math.min(1, d / 160);
      if (laju > .01) { if (!tenang.matches) geser += d * .13 * laju; if (terima && !jeda) { sisa = santai ? Math.max(.42, sisa - d / 2600) : sisa - d / T; if (sisa <= 0) { sisa = 0; jawab(null); } } letak(); }
      requestAnimationFrame(detak);
    }
    function mulaiKasus() {
      const c = antre[0]; if (!c) return kotaSelesai();
      gambarStatus(); catat(); bhy.classList.remove('lempar'); prs.classList.remove('ada'); plus.classList.remove('ada');
      $('img', bhy).src = G('bahaya-' + c.gambar); $('p', kasus).textContent = c.teks; kasus.classList.remove('baru'); void kasus.offsetWidth; kasus.classList.add('baru');
      $$('button', pil).forEach(b => { b.className = ''; b.disabled = false; });
      T = Tameng.KOTA[st.kota].detik * 1000; sisa = 1; terima = true; jeda = false; letak();
    }
    async function jawab(t) {
      if (!terima) return; terima = false; const c = antre.shift(), benar = t === c.jawab; st.jumlah++; st.no++;
      const tb = k => $(`[data-t="${k}"]`, pil); tb(c.jawab)?.classList.add('betul'); if (t && !benar) tb(t).classList.add('salah'); $$('button', pil).forEach(b => { b.disabled = true; });
      if (benar) {
        const n = Tameng.poin(santai ? 0 : sisa, st.runtun); st.runtun++; st.benar++; st.skor += n; getar(12);
        sisa = Math.min(sisa, .22); letak(); plus.textContent = `+${n}`; prs.classList.add('ada'); plus.classList.add('ada'); bhy.classList.add('lempar'); gambarStatus();
        await tunggu(780); if (hidup) (jeda ? (nanti = mulaiKasus) : mulaiKasus()); return;
      }
      st.nyawa--; st.runtun = 0; st.luput.push(c.id); getar([30, 40, 30]); jeda = true; sisa = 0; letak(); mobil.classList.remove('kena'); void mobil.offsetWidth; mobil.classList.add('kena'); gambarStatus();
      await tunggu(620); if (!hidup) return;
      await lembar(`<h2>${t ? 'Belum tepat' : 'Tamengnya terlambat'}</h2><p>${aman(c.teks)}</p><div class="jawab">${tameng(c.jawab)}<span>${Tameng.PILIHAN[c.jawab].nama}${c.jawab === 'dasar' ? ' (All Risk)' : ''}</span></div><p>${aman(c.sebab)}</p><div class="tombol"><button type="button" class="btn" data-j="ya">${st.nyawa ? 'Lanjut jalan' : 'Lihat hasil'}</button></div>`);
      if (!hidup) return; mobil.classList.remove('kena'); if (st.nyawa) mulaiKasus(); else selesai(false);
    }
    let nanti = null;
    async function kotaSelesai() {
      if (st.kota === Tameng.KOTA.length - 1) return selesai(true);
      jeda = true; const lama = Tameng.KOTA[st.kota].tameng; st.kota++; st.no = 0; const k = Tameng.KOTA[st.kota], baru = k.tameng.filter(x => !lama.includes(x));
      const s = new Set(st.sudah); antre = Tameng.susun(st.kota, s); st.sudah = [...s]; catat();
      const ket = { gempa: 'Untuk gempa, tsunami, dan letusan gunung berapi.', huru: 'Untuk huru-hara, kerusuhan, dan pemogokan.', pihak3: 'Untuk kerugian orang lain yang jadi tanggung jawab klien.' };
      await lembar(`<h2>Berikutnya ${k.nama}</h2>${baru.length ? baru.map(b => `<div class="jawab">${tameng(b)}<span>Tameng baru: ${Tameng.PILIHAN[b].nama}</span></div><p>${ket[b]}</p>`).join('') : '<p>Tamengnya sama, bahayanya datang lebih cepat.</p>'}<div class="tombol"><button type="button" class="btn" data-j="ya">Jalan ke ${k.nama}</button></div>`);
      if (!hidup) return; gambarKota(); mulaiKasus();
    }
    async function selesai(tamat) {
      jeda = true; simpan('tameng', { main: false }); const lama = ambil('tameng.terbaik', 0), baik = Math.max(lama, st.skor); simpan('tameng.terbaik', baik);
      const lihat = new Map(); for (const id of st.luput) { const c = Tameng.KASUS[id]; lihat.set(c.k, c); }
      const j = await lembar(`<h2>${tamat ? 'Sampai di Denpasar' : `Perjalanan berhenti di ${Tameng.KOTA[st.kota].nama}`}</h2><div class="angka"><div><b>${st.skor.toLocaleString('id-ID')}</b><small>Skor</small></div><div><b>${st.benar}/${st.jumlah}</b><small>Jawaban tepat</small></div><div><b>${baik.toLocaleString('id-ID')}</b><small>Terbaik Anda</small></div></div>
        ${lihat.size ? `<h3 style="margin-top:20px;font-size:17px">Yang perlu diingat</h3><div class="ingat">${[...lihat.values()].map(c => `<div><b>${aman(c.teks)}: ${Tameng.PILIHAN[c.jawab].nama.toLowerCase()}</b>${aman(c.sebab)}</div>`).join('')}</div>` : ''}
        <p style="font-size:13.5px;color:var(--ink3)">Acuannya PSAKBI, sama dengan tabel jaminan Pathy. Keputusan klaim tetap di perusahaan asuransi.</p>
        <div class="tombol"><button type="button" class="btn" data-j="lagi">Main lagi</button><button type="button" class="btn dua" data-j="keluar">Selesai</button></div>`, { wajib: true });
      if (!hidup) return; if (j === 'lagi') baru(); else App.kembali();
    }
    function baru() { st = { kota: 0, no: 0, nyawa: Tameng.NYAWA, skor: 0, runtun: 0, benar: 0, jumlah: 0, luput: [], sudah: [] }; const s = new Set(); antre = Tameng.susun(0, s); st.sudah = [...s]; gambarKota(); mulaiKasus(); }
    const pilihWaktu = b => { const isi = () => $$('.segmen button', b).forEach(x => x.setAttribute('aria-pressed', String((x.dataset.w === 'santai') === santai))); isi(); $('.segmen', b).onclick = e => { const x = e.target.closest('[data-w]'); if (!x) return; santai = x.dataset.w === 'santai'; simpan('tameng.santai', santai); isi(); }; };
    const segmen = `<div class="segmen" role="group" aria-label="Waktu"><button type="button" data-w="waktu">Pakai waktu</button><button type="button" data-w="santai">Tanpa waktu</button></div>`;
    async function buatJeda() {
      if (jeda && !terima) return; jeda = true;
      const j = await lembar(`<h2>Dijeda</h2><p>Perjalanan tersimpan di HP ini.</p>${segmen}<div class="tombol"><button type="button" class="btn" data-j="ya">Lanjut jalan</button><button type="button" class="btn dua" data-j="ulang">Mulai dari Jakarta</button></div>`, { siap: pilihWaktu });
      if (!hidup) return; if (j === 'ulang') baru(); else lanjut();
    }
    function lanjut() { if (!hidup) return; if (nanti) { const f = nanti; nanti = null; f(); } else if (terima) { akhir = 0; jeda = false; } }
    pil.addEventListener('click', e => { const b = e.target.closest('[data-t]'); if (b && !jeda) jawab(b.dataset.t); });
    root.addEventListener('click', e => { const a = e.target.closest('[data-a]')?.dataset.a; if (a === 'kembali') App.kembali(); if (a === 'jeda') buatJeda(); });
    const lihat = () => { if (document.hidden && !jeda) buatJeda(); }; document.addEventListener('visibilitychange', lihat);

    const lama = ambil('tameng'); requestAnimationFrame(detak); gambarKota(); gambarStatus(); sisa = 1; letak();
    if (lama?.main && lama.st) { st = lama.st; antre = st.antre.map(i => Tameng.KASUS[i]); delete st.antre; gambarKota(); gambarStatus(); if (arg.contoh) mulaiKasus(); else { $('p', kasus).textContent = antre[0]?.teks ?? ''; lembar(`<h2>Lanjut di ${Tameng.KOTA[st.kota].nama}</h2><p>Skor ${st.skor.toLocaleString('id-ID')}, sisa ${st.nyawa} tameng cadangan.</p>${segmen}<div class="tombol"><button type="button" class="btn" data-j="ya">Lanjut jalan</button><button type="button" class="btn dua" data-j="ulang">Mulai dari Jakarta</button></div>`, { siap: pilihWaktu }).then(j => { if (!hidup) return; if (j === 'ulang') baru(); else mulaiKasus(); }); } }
    else if (arg.contoh) baru();
    else { $('p', kasus).textContent = 'Bahaya apa yang datang?'; lembar(`<div class="gb">${gambar('tameng', 264, 288)}</div><h2 style="text-align:center">Pilih tameng sebelum bahaya sampai</h2><p style="text-align:center">Mobil klien punya All Risk dan semua perluasan. Pilih bagian polis yang menjamin kejadiannya.</p>${segmen}<div class="tombol"><button type="button" class="btn" data-j="ya">Mulai dari Jakarta</button></div>`, { siap: pilihWaktu }).then(() => hidup && baru()); }

    return { jeda() { jeda = true; }, lanjut, tutup() { hidup = false; ukur.disconnect(); document.removeEventListener('visibilitychange', lihat); App.bersihKerja(); } };
  };
})();
