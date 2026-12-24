// Contoh yang bisa diketuk. HTML dan CSS tiap layar disalin dari aplikasi asli
// dengan data contoh (layar.json); skrip ini hanya memindahkan layar.
(async () => {
  const root = document.getElementById('root');
  const pesan = document.getElementById('pesan');
  const tenang = matchMedia('(prefers-reduced-motion: reduce)');
  const HALUS = 'cubic-bezier(0.22, 1, 0.36, 1)';
  const PEGAS = 'cubic-bezier(0.34, 1.3, 0.64, 1)';
  const SAPA = { pagi: 'Selamat pagi,', siang: 'Selamat siang,', sore: 'Selamat sore,', malam: 'Selamat malam,' };
  const URUT = ['beranda', 'polis', 'stnk', 'komisi', 'dompet', 'profil'];
  const kini = { layar: 'beranda', menu: false, hari: 'siang', gelap: false, sembunyi: false };
  const sudah = new Set();
  let tunggu = 0;
  let tutup = 0;

  const LAYAR = await fetch('layar.json').then(r => r.json());

  const kabari = teks => {
    pesan.textContent = teks;
    pesan.classList.add('tampil');
    clearTimeout(tutup);
    tutup = setTimeout(() => pesan.classList.remove('tampil'), 2200);
  };

  const pasangHari = () => {
    const app = root.querySelector('.ag-app');
    for (const el of root.querySelectorAll('.agb-hero, .ag-stage-backdrop')) el.dataset.part = kini.hari;
    if (app.dataset.hero) app.dataset.hero = kini.hari;
    const orb = root.querySelector('.agb-scene__orb');
    if (orb) orb.src = `art/bukit/${kini.hari === 'malam' ? 'bulan' : 'matahari'}.webp`;
    const sapa = root.querySelector('.ag-topbar__eyebrow');
    if (sapa?.textContent.startsWith('Selamat')) sapa.textContent = SAPA[kini.hari];
  };

  const pasangSembunyi = () => {
    const app = root.querySelector('.ag-app');
    for (const el of app.querySelectorAll('.agb-amount .ag-amount, .agb-layer__value .ag-amount')) {
      el.dataset.asli ??= el.innerHTML;
      el.innerHTML = kini.sembunyi ? 'Rp •••••' : el.dataset.asli;
    }
    const mata = app.querySelector('.agb-eye');
    if (mata) mata.setAttribute('aria-pressed', String(kini.sembunyi));
  };

  // Bar atas: hijau di puncak, putih setelah digulir, judul melipat pelan.
  const saatGulir = () => {
    const bar = root.querySelector('.ag-topbar');
    if (!bar) return;
    const y = scrollY;
    const maju = Math.min(1, y / 72);
    bar.dataset.scrolled = String(y > 10);
    if (root.querySelector('.agb-hero')) bar.dataset.heroStage = String(y <= 10);
    const judul = bar.querySelector('.ag-topbar__title');
    if (judul && !tenang.matches) judul.style.transform = `scale(${(1.22 - 0.22 * maju).toFixed(3)})`;
    const dock = root.querySelector('.ag-dock-wrap');
    if (dock) dock.dataset.scrolled = String(y > 10);
  };
  addEventListener('scroll', saatGulir, { passive: true });

  const PIL = ['.ag-dock__pill', '.ag-seg__pill', '.ag-segbar__thumb'];
  const letak = () => PIL.map(s => root.querySelector(s)?.getBoundingClientRect() ?? null);
  const geserPil = lama => PIL.forEach((s, i) => {
    const el = root.querySelector(s);
    if (!el || !lama[i] || tenang.matches) return;
    const r = el.getBoundingClientRect();
    if (Math.abs(r.top - lama[i].top) > 4 || (Math.abs(r.left - lama[i].left) < 1 && Math.abs(r.width - lama[i].width) < 1)) return;
    el.animate([
      { transform: `translateX(${lama[i].left - r.left}px) scaleX(${lama[i].width / r.width})`, transformOrigin: 'left' },
      { transform: 'none', transformOrigin: 'left' },
    ], { duration: 420, easing: PEGAS });
  });

  const gambar = (kunci, { arah = 0, diam = false } = {}) => {
    const lama = letak();
    root.innerHTML = LAYAR[kunci];
    if (diam) root.querySelectorAll('.agb-scene, .agb-strata').forEach(el => { el.dataset.still = 'true'; });
    pasangHari();
    pasangSembunyi();
    saatGulir();
    geserPil(lama);
    const isi = root.querySelector('main');
    if (isi && !tenang.matches) {
      isi.animate(arah ? [{ opacity: 0, transform: `translateX(${arah * 20}px)` }, { opacity: 1, transform: 'none' }] : [{ opacity: 0.35 }, { opacity: 1 }], { duration: arah ? 280 : 220, easing: HALUS });
    }
  };

  const kunciIsi = () => (kini.layar === 'beranda' && kini.menu ? 'berandaMenu' : kini.layar);
  const buka = (layar, { muat = !sudah.has(layar), arah = Math.sign(URUT.indexOf(layar) - URUT.indexOf(kini.layar)) } = {}) => {
    kini.layar = layar;
    clearTimeout(tunggu);
    scrollTo(0, 0);
    const kerangka = LAYAR[`${layar}-muat`];
    if (muat && kerangka) {
      gambar(`${layar}-muat`, { arah });
      tunggu = setTimeout(() => { sudah.add(layar); gambar(kunciIsi(), { diam: true }); }, 1100);
    } else {
      gambar(kunciIsi(), { arah });
    }
  };

  const gelapkan = nyala => {
    kini.gelap = nyala;
    document.documentElement.classList.toggle('dark', nyala);
  };

  const pindai = () => {
    const bingkai = root.querySelector('.aqq-scan--tap');
    if (!bingkai) return;
    bingkai.classList.remove('aqq-scan--tap');
    bingkai.querySelector('.aqq-scan__hint').remove();
    bingkai.insertAdjacentHTML('beforeend', '<span class="aqq-scan__laser" aria-hidden="true"></span><span class="aqq-scan__status"><span class="aqq-scan__dot" aria-hidden="true"></span>Pathy sedang membaca STNK…</span>');
    setTimeout(() => { if (kini.layar === 'stnk') { gambar('stnk'); kabari('Di aplikasi, kamera terbuka dan harga langsung muncul.'); } }, 2400);
  };

  const DOCK = { Beranda: 'beranda', Polis: 'polis', Buat: 'stnk', Dompet: 'komisi', Profil: 'profil' };
  const BAGIAN = { Komisi: 'komisi', 'Tarik dana': 'dompet' };
  const AKSI = { 'Jual polis': 'stnk', Tarik: 'dompet', Komisi: 'komisi', 'Hitung cepat': 'stnk', Mobil: 'stnk', Dompet: 'komisi' };

  // Riak kecil dari titik sentuh, sama dengan aplikasi.
  const riak = (el, e) => {
    if (!el.classList.contains('ag-ripple')) return;
    const r = el.getBoundingClientRect();
    el.style.setProperty('--ag-ripple-x', `${e.clientX - r.left}px`);
    el.style.setProperty('--ag-ripple-y', `${e.clientY - r.top}px`);
    el.classList.remove('is-rippling');
    void el.offsetWidth;
    el.classList.add('is-rippling');
  };

  document.addEventListener('click', e => {
    const el = e.target.closest('button, a, [role="tab"]');
    if (!el) return;
    e.preventDefault();
    riak(el, e);
    const nama = (el.getAttribute('aria-label') || el.textContent).replace(/\s+/g, ' ').trim();
    const nav = el.closest('nav')?.getAttribute('aria-label');
    // Tekanan terlihat dulu, baru layarnya berpindah.
    const lalu = f => setTimeout(f, tenang.matches ? 0 : 90);
    if (nav === 'Navigasi utama' && DOCK[nama]) return lalu(() => buka(DOCK[nama]));
    if (nav === 'Bagian Dompet' && BAGIAN[nama]) return lalu(() => buka(BAGIAN[nama]));
    if (el.matches('.agb-eye')) { kini.sembunyi = !kini.sembunyi; return pasangSembunyi(); }
    if (el.matches('.agb-amount')) return lalu(() => buka('dompet'));
    if (el.matches('.agb-pending')) return lalu(() => buka('komisi'));
    if (nama === 'Ganti tema') { gelapkan(!kini.gelap); return parent.postMessage({ gelap: kini.gelap }, '*'); }
    if (kini.layar === 'beranda' && el.getAttribute('role') === 'tab') {
      const menu = nama === 'Menu cepat';
      if (menu !== kini.menu) { const y = scrollY; kini.menu = menu; gambar(kunciIsi(), { diam: true }); scrollTo(0, y); }
      return undefined;
    }
    if (kini.layar === 'stnk') {
      if (el.matches('.aqq-scan--tap') || nama === 'Foto STNK') return pindai();
      if (/^(Tutup|Kembali)/.test(nama)) return lalu(() => buka('beranda'));
    }
    if (kini.layar === 'beranda' && AKSI[nama]) return lalu(() => buka(AKSI[nama]));
    if (kini.layar === 'komisi' && nama === 'Tarik dana') return lalu(() => buka('dompet'));
    if (kini.layar === 'profil' && nama === 'Dompet') return lalu(() => buka('komisi'));
    return kabari('Bagian ini tidak ikut di contoh.');
  });
  // Supaya efek tekan juga tampil di Safari iPhone.
  document.addEventListener('touchstart', () => {}, { passive: true });

  addEventListener('message', e => {
    const p = e.data ?? {};
    if (p.hari in SAPA) { kini.hari = p.hari; if (root.firstElementChild) pasangHari(); }
    if (typeof p.gelap === 'boolean') gelapkan(p.gelap);
    if (p.muat) { sudah.clear(); buka(kini.layar, { muat: true, arah: 0 }); }
  });

  buka('beranda', { muat: true, arah: 0 });
  if (parent !== window) parent.postMessage({ siap: true }, '*');
})();
