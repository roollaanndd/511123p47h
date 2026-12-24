/* Kerangka contoh: membuka layar di atas halaman, lembar bawah, pesan singkat,
 * simpanan di HP, dan contoh order yang masuk saat sedang bermain. */
const App = (() => {
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const el = html => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
  const aman = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const G = n => `gambar/${n}.webp`;
  const gambar = (n, w, h, kls = '', alt = '') => `<img src="${G(n)}" width="${w}" height="${h}" alt="${alt}"${kls ? ` class="${kls}"` : ''} decoding="async" draggable="false">`;
  const GARIS = {
    kembali: '<path d="M15 5l-7 7 7 7"/>', tutup: '<path d="M6 6l12 12M18 6L6 18"/>', jeda: '<path d="M9 5v14M15 5v14"/>',
    robot: '<rect x="4" y="8" width="16" height="11" rx="3"/><path d="M12 8V4M9 13h.01M15 13h.01M2 13v2M22 13v2"/>',
    berdua: '<circle cx="8" cy="8" r="3"/><circle cx="17" cy="9" r="2.4"/><path d="M2.5 19c.5-3.5 2.7-5 5.5-5s5 1.500 5.500 5M15 14.200c3-.6 5.700.8 6.500 4"/>',
    kirim: '<path d="M21 3L10 14M21 3l-7 18-4-7-7-4z"/>', undo: '<path d="M8 5L3.500 9.500 8 14"/><path d="M4 9.500h10a6 6 0 010 12h-3"/>',
    putar: '<path d="M4 12a8 8 0 0114-5.300L20 9M20 4v5h-5M20 12a8 8 0 01-14 5.300L4 15M4 20v-5h5"/>',
    bendera: '<path d="M6 21V4M6 5c4-2.500 7 2 12 0v9c-5 2-8-2.500-12 0"/>', senyum: '<circle cx="12" cy="12" r="9"/><path d="M8.500 14.500c1.800 2.300 5.200 2.300 7 0M9 9.500h.01M15 9.500h.01"/>',
    menu: '<path d="M4 7h16M4 12h16M4 17h10"/>', bintang: '<path d="M12 3.500l2.600 5.400 5.900.8-4.300 4.100 1 5.900-5.200-2.800-5.200 2.800 1-5.900L3.500 9.700l5.900-.8z"/>',
    palu: '<path d="M14 6l4 4M12 8l5-5 4 4-5 5zM13 9L4 18l2 2 9-9"/>', berkas: '<path d="M7 3h7l4 4v14H7zM14 3v4h4M10 12h5M10 16h5"/>', tanya: '<circle cx="12" cy="12" r="9"/><path d="M9.500 9.300a2.600 2.600 0 115 .8c0 1.700-2.500 2-2.500 3.600M12 17h.01"/>',
  };
  const ikon = n => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${GARIS[n]}</svg>`;
  const simpan = (k, v) => { try { v === null ? localStorage.removeItem('spg.' + k) : localStorage.setItem('spg.' + k, JSON.stringify(v)); } catch { /* mode privat */ } mem[k] = v; };
  const mem = {};
  const ambil = (k, d = null) => { if (k in mem) return mem[k] ?? d; try { const v = localStorage.getItem('spg.' + k); return v === null ? d : JSON.parse(v); } catch { return d; } };
  const tenang = matchMedia('(prefers-reduced-motion:reduce)');
  const tunggu = ms => new Promise(r => setTimeout(r, tenang.matches ? Math.min(ms, 120) : ms));
  const getar = n => { try { navigator.vibrate?.(n); } catch { /* tidak didukung */ } };

  const app = $('#app'), hp = $('.hp'), layar = $('.layar'), latar = $('.lembar-latar'), pesanEl = $('.pesan');
  const LAYAR = {}; let kini = null, nama = null, asal = null;
  const jejak = [];

  function pasang(n, arg) {
    kini?.tutup?.(); tutupLembar(); nama = n;
    const l = el(`<div class="lyr" data-layar="${n}"></div>`); layar.replaceChildren(l); kini = LAYAR[n](l, arg) || {};
    $('button,[tabindex]', l)?.focus({ preventScroll: true });
  }
  function buka(n, arg) {
    if (app.hidden) { asal = document.activeElement; app.hidden = false; document.body.classList.add('main'); jejak.length = 0; }
    else if (nama) jejak.push(nama);
    pasang(n, arg);
  }
  function kembali() { const n = jejak.pop(); if (n) pasang(n); else keluar(); }
  function keluar() { kini?.tutup?.(); kini = null; nama = null; tutupLembar(); $('.kerja', hp)?.remove(); layar.replaceChildren(); app.hidden = true; document.body.classList.remove('main'); asal?.focus?.({ preventScroll: true }); }

  let batal = null, fokusLama = null;
  /** Lembar bawah. isi = HTML; tombol dengan data-j menutup lembar dan mengembalikan nilainya. */
  function lembar(isi, { wajib = false, siap } = {}) {
    tutupLembar(); fokusLama = document.activeElement;
    return new Promise(r => {
      const b = el(`<div class="lembar" role="dialog" aria-modal="true" tabindex="-1">${isi}</div>`);
      pesanEl.classList.remove('ada'); latar.replaceChildren(b); latar.hidden = false; layar.inert = true;
      const akhiri = v => { if (batal !== akhiri) return; batal = null; latar.hidden = true; layar.inert = false; latar.replaceChildren(); fokusLama?.isConnected && fokusLama.focus({ preventScroll: true }); r(v); };
      batal = akhiri; b.focus({ preventScroll: true });
      const buka0 = Date.now(); latar.onclick = e => { if (Date.now() - buka0 < 320 && e.detail) return; // klik susulan dari sentuhan yang membuka lembar
        const j = e.target.closest('[data-j]'); if (j) return akhiri(j.dataset.j); if (e.target === latar && !wajib) akhiri(null); };
      siap?.(b, akhiri);
    });
  }
  function tutupLembar() { batal?.(null); }
  let jp; function pesan(t, ms = 2600) { pesanEl.textContent = t; pesanEl.classList.add('ada'); clearTimeout(jp); jp = setTimeout(() => pesanEl.classList.remove('ada'), ms); }
  document.addEventListener('keydown', e => { if (e.key !== 'Escape' || app.hidden) return; if (!latar.hidden) latar.click(); else kembali(); });

  /** Contoh order masuk: game dijeda dan tersimpan, pekerjaan ada di atas. */
  function kerja() {
    if ($('.kerja', hp)) return; kini?.jeda?.();
    const k = el(`<div class="kerja" role="alert"><div><b>Order Avanza 2019 perlu foto</b><small>Asuransi minta foto sisi kiri. Game dijeda.</small></div><button type="button" class="btn">Buka</button></div>`);
    hp.append(k);
    $('.btn', k).onclick = async () => {
      k.remove();
      await lembar(`<h2>Anda pindah ke order</h2><p>Di aplikasi, layar order terbuka di sini. Game tersimpan dan menunggu di "Sambil menunggu".</p><div class="tombol"><button type="button" class="btn" data-j="ya">Kembali ke game</button></div>`);
      kini?.lanjut?.();
    };
  }
  const bersihKerja = () => $('.kerja', hp)?.remove();

  /* ── Bidak bersama ── */
  const atas = (judul, kls = '', kanan = '') => `<div class="atas ${kls}"><button type="button" class="bulat ${kls ? 'kaca' : ''} tekan" data-a="kembali" aria-label="Kembali">${ikon('kembali')}</button><h1>${judul}</h1>${kanan}</div>`;
  const NAMA = [['Elang', 'Rusa', 'Kancil', 'Merak', 'Banteng', 'Jalak', 'Komodo', 'Cendrawasih'], ['Hijau', 'Lembah', 'Rimba', 'Fajar', 'Senja', 'Gunung', 'Teduh', 'Lincah']];
  const namaMain = () => ambil('nama') || (simpan('nama', 'Elang Hijau'), 'Elang Hijau');
  const gantiNama = () => { const p = a => a[Math.floor(Math.random() * a.length)]; let n; do n = `${p(NAMA[0])} ${p(NAMA[1])}`; while (n === ambil('nama')); simpan('nama', n); return n; };

  /* ── Bergantian lewat tautan: seluruh permainan ada di teks tautannya ── */
  const LAWAN = 'Rusa Lembah';
  const REAKSI = ['Langkah bagus', 'Sebentar, ada klien', 'Giliran Anda', 'Main lagi?', 'Terima kasih'];
  const surat = (judul, no, teks) => lembar(`<h2>Kirim giliran ke ${LAWAN}</h2><p>WhatsApp terbuka dengan pesan ini. Anda yang menekan kirim.</p><div class="suratwa">Giliran Anda di ${judul}, langkah ke-${no}. Balas kapan sempat.<br><span style="color:var(--hijau);text-decoration:underline">myinsurepath.com/main/${aman(teks.length > 34 ? teks.slice(0, 34) + '…' : teks)}</span><small>Di contoh ini pesannya tidak benar-benar dikirim.</small></div><div class="tombol"><button type="button" class="btn" data-j="ya">Mengerti</button></div>`);
  const diam = () => lembar(`<h2>${LAWAN} belum membalas</h2><p>Ini yang bisa Anda pilih setelah 24 jam. Skor tidak berkurang, apa pun pilihannya.</p><div class="opsi"><button type="button" class="tekan" data-j="ingat">${ikon('kirim')}<span class="k"><b>Ingatkan sekali</b><small>Satu pesan WhatsApp yang sopan, tidak berulang</small></span></button><button type="button" class="tekan" data-j="robot">${ikon('robot')}<span class="k"><b>Lanjut lawan komputer</b><small>Posisinya tetap, komputer menggantikan</small></span></button><button type="button" class="tekan" data-j="tutup">${ikon('tutup')}<span class="k"><b>Tutup permainan</b><small>Tidak ada yang menang atau kalah</small></span></button></div>`);
  const pilihReaksi = () => lembar(`<h2>Kirim reaksi</h2><div class="opsi">${REAKSI.map(r => `<button type="button" class="tekan" data-j="${r}"><span class="k"><b>${r}</b></span></button>`).join('')}</div><p style="font-size:14px">Hanya kalimat siap pakai, jadi tidak ada obrolan yang perlu diawasi.</p>`);
  /** Pilih lawan. Mengembalikan {mode, tingkat} atau null. */
  async function pilihLawan(judul, tingkat, menit) {
    const m = await lembar(`<h2>${judul}</h2><div class="opsi"><button type="button" class="tekan" data-j="robot">${ikon('robot')}<span class="k"><b>Lawan komputer</b><small>Langsung main, juga tanpa sinyal</small></span></button><button type="button" class="tekan" data-j="berdua">${ikon('berdua')}<span class="k"><b>Berdua di satu HP</b><small>Bergantian di kantor atau bengkel, sekitar ${menit}</small></span></button><button type="button" class="tekan" data-j="wa">${ikon('kirim')}<span class="k"><b>Bergantian lewat WhatsApp</b><small>Balas kapan sempat, tidak perlu online bersamaan</small></span></button></div>`);
    if (m !== 'robot') return m && { mode: m };
    const t = await lembar(`<h2>Seberapa kuat komputernya?</h2><div class="opsi">${tingkat.map(([k, b, c]) => `<button type="button" class="tekan" data-j="${k}"><span class="k"><b>${b}</b><small>${c}</small></span></button>`).join('')}</div>`);
    return t && { mode: 'robot', tingkat: t };
  }

  /* ── Beranda contoh: tampilan asli v2.78.0 dengan satu kartu baru ── */
  LAYAR.beranda = root => {
    root.innerHTML = `<div class="kerangka" aria-hidden="true"><i></i><b></b><b></b><b></b></div><iframe src="beranda.html" title="Beranda Apps Mitra"></iframe>`;
    const f = $('iframe', root); f.onload = () => f.classList.add('jadi');
    const dengar = e => { if (e.source === f.contentWindow && e.data === 'spg:main') buka('ruang'); if (e.source === f.contentWindow && e.data === 'spg:lain') pesan('Di contoh ini hanya kartu "Sambil menunggu" yang bisa dibuka.'); if (e.source === f.contentWindow && e.data === 'spg:tutup') keluar(); };
    addEventListener('message', dengar); return { tutup: () => removeEventListener('message', dengar) };
  };

  /* ── Ruang tunggu: daftar game ── */
  const DAFTAR = [
    { id: 'tameng', nama: 'Tameng Jalan', ket: 'Hafal jaminan mobil', meta: 'Sendiri, 2 menit, bisa tanpa sinyal', panjang: 'Bahaya datang di jalan. Pilih bagian polis yang menjaminnya sebelum sampai ke mobil klien.' },
    { id: 'catur', nama: 'Catur', ket: 'Lawan komputer atau rekan', meta: 'Tiga tingkat, atau berdua', panjang: 'Catur lengkap dengan komputer tiga tingkat. Dengan rekan, gilirannya boleh berjam-jam.' },
    { id: 'juragan', nama: 'Juragan Jalur', ket: 'Bangun usaha, pasang tameng', meta: 'Papan orisinal, 8 menit', panjang: 'Keliling jalur, buka warung, dan lindungi usaha sebelum cuaca datang. Tanpa dadu dan tanpa uang.' },
  ];
  LAYAR.ruang = root => {
    root.classList.add('ruang');
    const lanjut = d => { const s = ambil(d.id); return s && s.main ? s.label : ''; };
    root.innerHTML = `<div class="langit gelap"><div class="atas gelap"><button type="button" class="bulat kaca tekan" data-a="kembali" aria-label="Kembali">${ikon('kembali')}</button></div>
      <h1>Sambil menunggu</h1><p>Main sebentar. Order dan klaim tetap didahulukan.</p>
      <div class="seni" aria-hidden="true"><svg class="srg" viewBox="0 0 104 104"><circle cx="52" cy="52" r="51" fill="#fff" opacity=".05"/><circle cx="52" cy="52" r="40" fill="#fff" opacity=".07"/><circle cx="54" cy="56" r="26" fill="#000" opacity=".18"/><circle cx="52" cy="52" r="26" fill="#F2C14E"/></svg><i class="s1"></i><i class="s2"></i><i class="s3"></i>${gambar('mobil-putih', 420, 240, 'm')}${gambar('tameng', 264, 288, 't')}${gambar('catur-putih-n', 180, 180, 'k')}${gambar('warung-hijau', 240, 240, 'w')}</div>
      <svg class="tepi" viewBox="0 0 390 34" preserveAspectRatio="none" aria-hidden="true"><path d="M0 34V16C70 2 120 8 200 18s130 8 190-8v24z" fill="var(--bg)"/></svg></div>
      <div class="daftar">${DAFTAR.map(d => `<button type="button" class="kartu tekan" data-main="${d.id}"><img src="${G('sampul-' + d.id)}" width="900" height="554" alt="" draggable="false"><span><b>${d.nama}</b><small>${d.ket}</small><small style="color:var(--ink3)">${d.meta}</small>${lanjut(d) ? `<em>${aman(lanjut(d))}</em>` : ''}</span></button>`).join('')}
      <h2>Main dengan rekan</h2>
      <div class="panelkecil"><div class="baris"><div><b class="nm">${aman(namaMain())}</b><small>Nama yang dilihat lawan. Nama asli tidak pernah tampil.</small></div><button type="button" class="pil tekan" data-a="nama">Ganti</button></div>
      <div class="baris"><div><b>Boleh diajak main</b><small>Mati sampai Anda menyalakannya. Mencari lawan di aplikasi menunggu server.</small></div><button type="button" class="saklar" role="switch" aria-checked="${!!ambil('ajak')}" aria-label="Boleh diajak main" data-a="ajak"></button></div></div>
      <p style="color:var(--ink3);font-size:14px;padding:0 4px">Tidak ada hadiah uang, koin, atau komisi.</p>
      <button type="button" class="tautan" style="justify-self:start;padding:0 4px;font-size:14.5px" data-a="kerja">Lihat contoh saat ada order masuk</button></div>`;
    root.onclick = e => {
      const m = e.target.closest('[data-main]'); if (m) return buka(m.dataset.main);
      const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return;
      if (a === 'kembali') kembali();
      if (a === 'nama') $('.nm', root).textContent = gantiNama();
      if (a === 'ajak') { const b = $('.saklar', root), v = b.getAttribute('aria-checked') !== 'true'; b.setAttribute('aria-checked', v); simpan('ajak', v); }
      if (a === 'kerja') contohKerja();
    };
    return {};
  };
  function contohKerja() { buka('tameng', { contoh: true }); setTimeout(() => nama === 'tameng' && kerja(), 2600); }

  /* ── Halaman usulan ── */
  $('.rak').innerHTML = DAFTAR.map(d => `<article class="kotak"><img src="${G('sampul-' + d.id)}" width="900" height="554" alt="" draggable="false"><div><h2>${d.nama}</h2><span class="meta">${d.meta}</span><p>${d.panjang}</p><button type="button" class="btn" data-buka="${d.id}">Mainkan ${d.nama}</button></div></article>`).join('');
  $('#usulan').addEventListener('click', e => { const b = e.target.closest('[data-buka]'); if (!b) return; if (b.dataset.buka === 'kerja') contohKerja(); else buka(b.dataset.buka); });

  // Gambar game disiapkan saat HP sedang santai, supaya layar pertama langsung penuh.
  const SIAP = ['tameng', 'mobil-putih', 'latar-1', 'latar-2', 'latar-3', 'latar-jalan', 'papan', 'peti', 'mobil-hijau', 'mobil-oranye', 'catur-putih-k', 'catur-hijau-n', ...'prnbqk'.split('').flatMap(k => [`catur-putih-${k}`, `catur-hijau-${k}`])];
  const siapkan = () => SIAP.forEach(n => { const i = new Image(); i.src = G(n); });
  addEventListener('load', () => (window.requestIdleCallback ? requestIdleCallback(siapkan, { timeout: 2500 }) : setTimeout(siapkan, 700)));

  return { $, $$, el, aman, G, gambar, ikon, simpan, ambil, tenang, tunggu, getar, LAYAR, buka, kembali, keluar, lembar, tutupLembar, pesan, kerja, bersihKerja, atas, namaMain, gantiNama, LAWAN, surat, diam, pilihReaksi, pilihLawan, hp, get nama() { return nama; }, get kini() { return kini; } };
})();
window.App = App;
// Halaman contoh dimuat ulang saat versinya berganti; layar yang sedang dibuka dikembalikan (permainannya sendiri tersimpan di HP).
addEventListener('load', () => {
  const h = window.claude?.hot, mulai = d => { if (d?.layar && App.LAYAR[d.layar]) App.buka(d.layar); };
  h?.snapshot?.(() => ({ layar: App.nama })); if (h?.ready) h.ready(mulai); else mulai(h?.data);
});
