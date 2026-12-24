/* Tameng Jalan: kejadian dan bagian polis yang menjaminnya.
 * Sumber: tabel PERILS di supabase/functions/pathy-agent/serviceTools.ts (PSAKBI),
 * tabel yang sama dengan yang dipakai Pathy menjawab "apakah ini dijamin?".
 * k = kunci di tabel itu. Mengubah tabel berarti mengubah game ini juga. */
const Tameng = (() => {
  const PILIHAN = {
    dasar: { nama: 'Jaminan dasar', kecil: 'All Risk' },
    banjir: { nama: 'Banjir', kecil: 'Banjir & angin topan' },
    gempa: { nama: 'Gempa', kecil: 'Gempa & tsunami' },
    huru: { nama: 'Huru-hara', kecil: 'SRCC' },
    pihak3: { nama: 'Pihak ketiga', kecil: 'TPL' },
    tidak: { nama: 'Tidak dijamin', kecil: 'Dikecualikan' },
  };
  const BUKTI = {
    collision: ['dasar', 'Tabrakan, benturan, terbalik, dan tergelincir termasuk jaminan dasar All Risk. TLO hanya mengganti bila rusaknya total, 75% atau lebih.'],
    vandalism: ['dasar', 'Perbuatan jahat orang lain termasuk jaminan dasar All Risk. Baret karena pemakaian wajar tidak termasuk.'],
    fire: ['dasar', 'Kebakaran dan sambaran petir termasuk jaminan dasar All Risk.'],
    glass: ['dasar', 'Kaca, lampu, dan spion pecah ikut jaminan dasar bila akibat risiko yang dijamin. Tetap ada risiko sendiri per kejadian.'],
    theft: ['dasar', 'Pencurian mobil dijamin All Risk maupun TLO. Klien wajib punya laporan polisi.'],
    theft_parts: ['dasar', 'Pencurian bagian mobil dijamin All Risk bila ada kerusakan akibat pembongkaran. TLO tidak menjaminnya.'],
    flood: ['banjir', 'Banjir, badai, angin topan, dan tanah longsor bukan jaminan dasar. Perlu perluasan Banjir & Angin Topan.'],
    earthquake: ['gempa', 'Gempa, tsunami, dan letusan gunung berapi bukan jaminan dasar. Perlu perluasan Gempa Bumi.'],
    riot: ['huru', 'Huru-hara, kerusuhan, dan pemogokan bukan jaminan dasar. Perlu perluasan Huru-hara (SRCC).'],
    third_party: ['pihak3', 'Kerugian orang lain bukan jaminan dasar. Perlu perluasan Tanggung Jawab Hukum Pihak Ketiga, dan gantinya sampai batas yang dibeli.'],
    tyre_only: ['tidak', 'Ban atau pelek saja, tanpa kerusakan lain yang dijamin, dikecualikan.'],
    mechanical: ['tidak', 'Kerusakan mesin atau listrik, aus, dan karat dikecualikan. Itu urusan garansi atau servis berkala.'],
    no_licence: ['tidak', 'Pengemudi tanpa SIM yang sah atau mabuk dikecualikan. Ingatkan klien memeriksa masa berlaku SIM.'],
    illegal_use: ['tidak', 'Balapan, menarik kendaraan lain, dan kelebihan muatan dikecualikan. Begitu juga pemakaian komersial bila polisnya bukan untuk itu.'],
    abroad: ['tidak', 'Polis kendaraan Indonesia hanya berlaku di wilayah Indonesia.'],
  };
  const KASUS = [
    ['collision', 'Menabrak pagar rumah sendiri', 'tabrak'], ['collision', 'Tergelincir di jalan basah', 'tabrak'], ['collision', 'Ditabrak dari belakang', 'tabrak'], ['collision', 'Terbalik di tikungan', 'tabrak'], ['collision', 'Membentur tiang parkir', 'tabrak'],
    ['vandalism', 'Bodi sengaja dibaret orang', 'maling'], ['vandalism', 'Pintu sengaja dipenyokkan orang', 'maling'],
    ['fire', 'Mobil tersambar petir', 'api'], ['fire', 'Mobil terbakar di garasi', 'api'],
    ['glass', 'Kaca depan pecah saat tabrakan', 'kaca'], ['glass', 'Lampu pecah karena benturan', 'kaca'],
    ['theft', 'Mobil dicuri dari tempat parkir', 'maling'], ['theft', 'Mobil dirampas di jalan', 'maling'], ['theft_parts', 'Aki dicuri, kap mesin dirusak', 'maling'],
    ['flood', 'Terendam banjir di parkiran bawah', 'banjir'], ['flood', 'Tertimpa pohon saat badai', 'pohon'], ['flood', 'Tertimbun tanah longsor', 'gempa'], ['flood', 'Atap rumah menimpa mobil saat angin topan', 'pohon'], ['flood', 'Terseret arus banjir', 'banjir'],
    ['earthquake', 'Tertimpa tembok saat gempa', 'gempa'], ['earthquake', 'Terseret gelombang tsunami', 'banjir'], ['earthquake', 'Tertimpa batu letusan gunung api', 'gempa'],
    ['riot', 'Dirusak massa saat kerusuhan', 'massa'], ['riot', 'Dirusak saat aksi mogok kerja', 'massa'], ['riot', 'Dibakar saat huru-hara', 'api'],
    ['third_party', 'Mobil orang lain penyok, Anda yang menabrak', 'tabrak'], ['third_party', 'Pengendara motor luka, Anda yang menabrak', 'motor'], ['third_party', 'Motor orang rusak karena Anda tabrak', 'motor'],
    ['tyre_only', 'Ban pecah saja, bodi tidak rusak', 'ban'], ['tyre_only', 'Pelek penyok kena lubang, bodi aman', 'ban'],
    ['mechanical', 'Mesin aus karena usia', 'mesin'], ['mechanical', 'Bodi berkarat', 'mesin'], ['mechanical', 'Kelistrikan rusak karena umur', 'mesin'],
    ['no_licence', 'Menabrak, SIM pengemudi sudah mati', 'sim'], ['no_licence', 'Menabrak saat pengemudi mabuk', 'sim'],
    ['illegal_use', 'Menabrak saat balapan liar', 'balap'], ['illegal_use', 'Rusak karena kelebihan muatan', 'mesin'], ['illegal_use', 'Rusak saat menarik mobil lain', 'tabrak'],
    ['abroad', 'Kecelakaan di Malaysia', 'tabrak'],
  ].map(([k, teks, gambar], id) => ({ id, k, teks, gambar, jawab: BUKTI[k][0], sebab: BUKTI[k][1] }));
  // Tameng bertambah tiap kota, supaya yang pertama kali main tidak kewalahan.
  const KOTA = [
    { nama: 'Jakarta', langit: 'pagi', tameng: ['dasar', 'banjir', 'tidak'], detik: 9 },
    { nama: 'Bandung', langit: 'siang', tameng: ['dasar', 'banjir', 'gempa', 'tidak'], detik: 8 },
    { nama: 'Semarang', langit: 'siang', tameng: ['dasar', 'banjir', 'gempa', 'huru', 'tidak'], detik: 7.4 },
    { nama: 'Yogyakarta', langit: 'sore', tameng: ['dasar', 'banjir', 'gempa', 'huru', 'pihak3', 'tidak'], detik: 7 },
    { nama: 'Surabaya', langit: 'sore', tameng: ['dasar', 'banjir', 'gempa', 'huru', 'pihak3', 'tidak'], detik: 6.2 },
    { nama: 'Denpasar', langit: 'malam', tameng: ['dasar', 'banjir', 'gempa', 'huru', 'pihak3', 'tidak'], detik: 5.5 },
  ];
  const PER_KOTA = 5, NYAWA = 3;
  /** Kasus untuk satu kota: hanya yang jawabannya tersedia, tidak berulang, tidak satu jenis berderet. */
  function susun(kota, sudah = new Set(), rnd = Math.random) {
    const boleh = KOTA[Math.min(kota, KOTA.length - 1)].tameng, out = []; let lalu = '';
    for (let n = 0; n < PER_KOTA; n++) {
      let a = KASUS.filter(c => boleh.includes(c.jawab) && !sudah.has(c.id)); if (!a.length) { sudah.clear(); a = KASUS.filter(c => boleh.includes(c.jawab)); }
      const jenis = [...new Set(a.map(c => c.jawab))]; const pilih = jenis.length > 1 ? jenis.filter(j => j !== lalu) : jenis; const j = n === 0 && kota > 0 && kota < 4 ? (boleh.find(x => !KOTA[kota - 1].tameng.includes(x) && jenis.includes(x)) ?? pilih[0]) : pilih[Math.floor(rnd() * pilih.length)];
      const b = a.filter(c => c.jawab === j), c = b[Math.floor(rnd() * b.length)]; out.push(c); sudah.add(c.id); lalu = c.jawab;
    }
    return out;
  }
  const poin = (sisa, runtun) => 100 + Math.round(sisa * 100) + Math.min(runtun, 10) * 10;
  return { PILIHAN, KASUS, KOTA, PER_KOTA, NYAWA, susun, poin };
})();
if (typeof self !== 'undefined') self.Tameng = Tameng;
