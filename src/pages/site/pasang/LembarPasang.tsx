import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowRight, Check, Copy, Download, X } from 'lucide-react';
import InstallArt, { type InstallArtName } from '../../../../components/shared/InstallArt';
import { alamatBukaChrome, type JalurPasang } from '../../../../services/ajakanPasang';
import HpKertas, { gerakDikurangi } from './HpKertas';
import '../../../styles/site-pasang.css';

/* Lembar pasang SurePath Mitra di website (v2.101.0). Tiga tampilan:
 *   awal     ajakan dengan HP kertas yang bisa dimainkan;
 *   panduan  langkah bergerak untuk browser yang tidak punya pemasangan langsung;
 *   berhasil browser baru saja memasangnya.
 * Aturan kapan lembar ini terbuka ada di services/ajakanPasang.ts. */

export type HasilPasang = 'accepted' | 'dismissed' | 'unavailable';
type Tampilan = 'awal' | 'panduan' | 'berhasil';
interface Langkah { gambar: InstallArtName; judul: string; isi: string }

interface Props {
  en: boolean;
  jalur: JalurPasang;
  mulai: 'awal' | 'panduan';
  onTutup: () => void;
  onPasang: () => Promise<HasilPasang>;
}

type T = (id: string, en: string) => string;

function panduan(jalur: JalurPasang, t: T): { judul: string; langkah: Langkah[] } {
  const tambah: Langkah = {
    gambar: 'ios-add',
    judul: t('Pilih "Tambahkan ke Layar Utama"', 'Choose “Add to Home Screen”'),
    isi: t('Gulir ke bawah kalau belum terlihat', 'Scroll down if you don’t see it'),
  };
  if (jalur === 'safari-titik') return {
    judul: t('Cara pasang di iPhone', 'Install on iPhone'),
    langkah: [
      { gambar: 'ios-more', judul: t('Buka titik tiga, lalu Bagikan', 'Open the three dots, then Share'), isi: t('Ada di pojok kanan bawah Safari', 'At the bottom right of Safari') },
      tambah,
      { gambar: 'ios-confirm', judul: t('Pilih "Tambah"', 'Choose “Add”'), isi: t('Biarkan "Buka sebagai Apl Web" menyala', 'Keep “Open as Web App” on') },
    ],
  };
  if (jalur === 'safari-bagikan' || jalur === 'ios-bagikan') return {
    judul: t('Cara pasang di iPhone', 'Install on iPhone'),
    langkah: [
      jalur === 'safari-bagikan'
        ? { gambar: 'ios-share', judul: t('Pilih tombol Bagikan', 'Tap the Share button'), isi: t('Kotak dengan panah ke atas, di bawah layar', 'The square with an arrow, at the bottom') }
        : { gambar: 'ios-share-atas', judul: t('Pilih tombol Bagikan', 'Tap the Share button'), isi: t('Kotak dengan panah ke atas, di dekat alamat', 'The square with an arrow, next to the address') },
      tambah,
      { gambar: 'ios-confirm-legacy', judul: t('Pilih "Tambah"', 'Choose “Add”'), isi: t('Ada di pojok kanan atas', 'At the top right') },
    ],
  };
  if (jalur === 'pindah-safari') return {
    judul: t('Buka di Safari dulu', 'Open it in Safari first'),
    langkah: [
      { gambar: 'in-app', judul: t('Buka menu di pojok layar', 'Open the menu in the corner'), isi: t('Pilih "Buka di browser" atau ikon Safari', 'Choose “Open in browser” or the Safari icon') },
      { gambar: 'ios-share-atas', judul: t('Tidak ada menunya? Salin tautan', 'No menu? Copy the link'), isi: t('Lalu tempel di Safari, panduannya lanjut di sana', 'Paste it in Safari and carry on there') },
    ],
  };
  return {
    judul: t('Pasang lewat menu Chrome', 'Install from the Chrome menu'),
    langkah: [
      { gambar: 'android-menu', judul: t('Buka titik tiga di kanan atas', 'Open the three dots, top right'), isi: t('Pilih "Instal aplikasi" atau "Tambahkan ke layar utama"', 'Choose “Install app” or “Add to Home screen”') },
      { gambar: 'android-dialog', judul: t('Pilih "Instal"', 'Choose “Install”'), isi: t('Chrome yang memasangnya, tanpa Play Store', 'Chrome installs it, no Play Store needed') },
      { gambar: 'home', judul: t('Buka dari layar utama', 'Open it from your home screen'), isi: t('Cari ikon SurePath Mitra', 'Look for the SurePath Mitra icon') },
    ],
  };
}

/** Langkah yang berjalan sendiri. Memilih satu langkah menghentikannya di situ. */
const Pemutar: React.FC<{ langkah: Langkah[] }> = ({ langkah }) => {
  const [i, setI] = useState(0);
  const [jalan, setJalan] = useState(() => !gerakDikurangi());
  useEffect(() => {
    if (!jalan) return;
    const id = window.setTimeout(() => setI((i + 1) % langkah.length), 3200);
    return () => window.clearTimeout(id);
  }, [i, jalan, langkah.length]);
  return (
    <>
      <div className="ps-peraga">
        <div key={i} className="ps-peraga__isi"><InstallArt name={langkah[i].gambar} appName="SurePath Mitra" className="ps-peraga__gambar" /></div>
      </div>
      <ol className="ps-langkah">
        {langkah.map((l, n) => (
          <li key={l.judul}>
            <button type="button" aria-current={n === i ? 'step' : undefined} className={n === i ? 'is-aktif' : ''} onClick={() => { setJalan(false); setI(n); }}>
              <span className="ps-nomor">{n + 1}</span>
              <span className="ps-langkah__teks"><b>{l.judul}</b><span>{l.isi}</span></span>
              {n === i && jalan && <i className="ps-garis" aria-hidden="true" />}
            </button>
          </li>
        ))}
      </ol>
    </>
  );
};

const Panah: React.FC<{ jalur: JalurPasang }> = ({ jalur }) => {
  const letak = jalur === 'safari-titik' ? 'kanan-bawah' : jalur === 'safari-bagikan' ? 'tengah-bawah' : jalur === 'menu-chrome' ? 'kanan-atas' : null;
  if (!letak) return null;
  return (
    <svg className={`ps-panah ps-panah--${letak}`} viewBox="0 0 44 48" aria-hidden="true">
      <path d="M16 3h12v24h11L22 45 5 27h11Z" fill="#7DB843" stroke="#fff" strokeWidth="3" strokeLinejoin="round" />
    </svg>
  );
};

const LembarPasang: React.FC<Props> = ({ en, jalur, mulai, onTutup, onPasang }) => {
  const t: T = (id, enStr) => (en ? enStr : id);
  const [tampilan, setTampilan] = useState<Tampilan>(mulai);
  const [sibuk, setSibuk] = useState(false);
  const [tersalin, setTersalin] = useState(false);
  const [pergi, setPergi] = useState(false);
  const kartu = useRef<HTMLDivElement>(null);
  const tarik = useRef<{ y: number; d: number } | null>(null);

  const tutup = useCallback(() => {
    setPergi(true);
    window.setTimeout(onTutup, gerakDikurangi() ? 0 : 260);
  }, [onTutup]);

  // Fokus masuk ke lembar dan kembali ke pemicunya; halaman di belakang diam,
  // termasuk videonya, supaya latar yang diburamkan tidak dihitung ulang terus.
  useEffect(() => {
    const asal = document.activeElement as HTMLElement | null;
    kartu.current?.focus({ preventScroll: true });
    const akar = document.documentElement;
    const lama = akar.style.overflow;
    akar.style.overflow = 'hidden';
    const video = Array.from(document.querySelectorAll('video')).filter(v => !v.paused);
    video.forEach(v => v.pause());
    return () => {
      akar.style.overflow = lama;
      video.forEach(v => { v.play().catch(() => {}); });
      asal?.focus?.({ preventScroll: true });
    };
  }, []);

  useEffect(() => {
    const tekan = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { tutup(); return; }
      if (e.key !== 'Tab' || !kartu.current) return;
      const isi = Array.from(kartu.current.querySelectorAll<HTMLElement>('button:not([tabindex="-1"]):not(:disabled), a[href]'));
      if (!isi.length) return;
      const pertama = isi[0], akhir = isi[isi.length - 1];
      if (e.shiftKey && (document.activeElement === pertama || document.activeElement === kartu.current)) { e.preventDefault(); akhir.focus(); }
      else if (!e.shiftKey && document.activeElement === akhir) { e.preventDefault(); pertama.focus(); }
    };
    window.addEventListener('keydown', tekan);
    return () => window.removeEventListener('keydown', tekan);
  }, [tutup]);

  // iPhone menyimpan alamat halaman yang sedang terbuka bila manifest tidak
  // sempat dibaca. Selama panduannya tampil, alamatnya menunjuk ke Apps Mitra,
  // jadi ikon yang ditambahkan pasti membuka aplikasinya, bukan beranda website.
  const iosTambah = tampilan === 'panduan' && /^(safari-titik|safari-bagikan|ios-bagikan)$/.test(jalur);
  useEffect(() => {
    if (!iosTambah) return;
    const asal = window.location.pathname + window.location.search + window.location.hash;
    try { window.history.replaceState(window.history.state, '', '/agapps'); } catch { return; }
    return () => {
      if (window.location.pathname === '/agapps') window.history.replaceState(window.history.state, '', asal);
    };
  }, [iosTambah]);

  const pasang = async () => {
    if (jalur !== 'langsung') { setTampilan('panduan'); return; }
    setSibuk(true);
    const hasil = await onPasang();
    setSibuk(false);
    if (hasil === 'accepted') setTampilan('berhasil');
    else if (hasil === 'dismissed') tutup();
    else setTampilan('panduan');
  };

  const salin = async () => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/pasang`);
      setTersalin(true);
      window.setTimeout(() => setTersalin(false), 2400);
    } catch { /* papan klip ditolak: alamatnya tetap tertulis di layar */ }
  };

  // Tarik ke bawah untuk menutup, hanya dari pegangannya.
  const mulaiTarik = (e: React.PointerEvent) => { tarik.current = { y: e.clientY, d: 0 }; e.currentTarget.setPointerCapture?.(e.pointerId); };
  const geser = (e: React.PointerEvent) => {
    if (!tarik.current || !kartu.current) return;
    tarik.current.d = Math.max(0, e.clientY - tarik.current.y);
    kartu.current.style.transform = `translateY(${tarik.current.d}px)`;
    kartu.current.style.transition = 'none';
  };
  const lepas = () => {
    if (!tarik.current || !kartu.current) return;
    const { d } = tarik.current;
    tarik.current = null;
    kartu.current.style.transition = '';
    kartu.current.style.transform = '';
    if (d > 90) tutup();
  };

  const siap = tampilan === 'panduan' && jalur === 'langsung';
  const mode: Tampilan = siap ? 'awal' : tampilan;
  const p = panduan(jalur, t);
  const pindahChrome = jalur === 'pindah-chrome';
  const nanti = (label: string) => <button type="button" className="ps-nanti" onClick={tutup}>{label}</button>;

  return createPortal(
    <div className={`ps-tirai${pergi ? ' is-pergi' : ''}${mode === 'panduan' ? ` ps-tirai--${jalur}` : ''}`} onClick={e => { if (e.target === e.currentTarget) tutup(); }}>
      {mode === 'panduan' && <Panah jalur={jalur} />}
      <div ref={kartu} className="ps-lembar" role="dialog" aria-modal="true" aria-labelledby="ps-judul" tabIndex={-1}>
        <div className="ps-pegangan" onPointerDown={mulaiTarik} onPointerMove={geser} onPointerUp={lepas} onPointerCancel={lepas} aria-hidden="true"><i /></div>
        <button type="button" className="ps-tutup" onClick={tutup} aria-label={t('Tutup', 'Close')}><X size={18} /></button>

        <div className="ps-gulir">
          {mode === 'awal' && (
            <div key="awal" className="ps-tampil">
              <HpKertas en={en} />
              <div className="ps-isi">
                <h2 id="ps-judul">{siap ? t('Siap, tinggal satu tombol', 'Ready, just one tap') : t('Pasang SurePath Apps di HP Anda', 'Get SurePath Apps on your phone')}</h2>
                <p>{t('Daftar jadi mitra, hitung premi, dan pantau komisi dari satu aplikasi.', 'Join as a partner, price premiums, and follow your commission in one app.')}</p>
                <ul className="ps-poin">
                  <li><Check size={13} strokeWidth={3} />{t('Gratis', 'Free')}</li>
                  <li><Check size={13} strokeWidth={3} />{t('Tanpa Play Store', 'No app store')}</li>
                  <li><Check size={13} strokeWidth={3} />{t('Hemat memori', 'Light on storage')}</li>
                </ul>
              </div>
            </div>
          )}

          {mode === 'panduan' && !pindahChrome && (
            <div key="panduan" className="ps-tampil ps-isi ps-isi--panduan">
              <h2 id="ps-judul">{p.judul}</h2>
              <Pemutar key={jalur} langkah={p.langkah} />
              {jalur === 'menu-chrome' && <p className="ps-catatan">{t('Chrome sedang menyiapkan pemasangan langsung. Begitu siap, tombolnya muncul di sini.', 'Chrome is preparing one-tap install. The button appears here as soon as it is ready.')}</p>}
            </div>
          )}

          {mode === 'panduan' && pindahChrome && (
            <div key="pindah" className="ps-tampil">
              <HpKertas en={en} />
              <div className="ps-isi">
                <h2 id="ps-judul">{t('Satu langkah lagi, buka di Chrome', 'One more step, open it in Chrome')}</h2>
                <p>{t('Browser ini belum bisa memasang aplikasi. Kami pindahkan Anda ke Chrome, lalu lanjut memasang di sana.', 'This browser can’t install apps. We’ll take you to Chrome and carry on there.')}</p>
              </div>
            </div>
          )}

          {mode === 'berhasil' && (
            <div key="berhasil" className="ps-tampil">
              <HpKertas en={en} berhasil />
              <div className="ps-isi" role="status">
                <h2 id="ps-judul">{t('SurePath Mitra masuk ke HP Anda', 'SurePath Mitra is on its way')}</h2>
                <p>{t('Ikonnya muncul di layar utama sebentar lagi. Buka dari sana, lalu daftar atau masuk.', 'The icon appears on your home screen in a moment. Open it there, then join or sign in.')}</p>
              </div>
            </div>
          )}
        </div>

        <div className="ps-kaki">
          {mode === 'awal' && (
            <>
              <button type="button" className="sk-btn sk-btn--primary ps-utama" onClick={pasang} disabled={sibuk}>
                <Download size={19} />{sibuk ? t('Membuka pemasangan', 'Opening the installer') : t('Pasang sekarang', 'Install now')}
              </button>
              {nanti(t('Lihat website dulu', 'See the website first'))}
            </>
          )}
          {mode === 'panduan' && pindahChrome && (
            <>
              <a className="sk-btn sk-btn--primary ps-utama" href={alamatBukaChrome(window.location.host)}>{t('Buka di Chrome', 'Open in Chrome')}<ArrowRight size={19} /></a>
              <button type="button" className="ps-nanti" onClick={salin}><Copy size={16} />{tersalin ? t('Tautan tersalin', 'Link copied') : t('Salin tautan', 'Copy link')}</button>
            </>
          )}
          {mode === 'panduan' && jalur === 'pindah-safari' && (
            <>
              <button type="button" className="sk-btn sk-btn--primary ps-utama" onClick={salin}><Copy size={18} />{tersalin ? t('Tersalin, tempel di Safari', 'Copied, paste it in Safari') : t('Salin tautan', 'Copy link')}</button>
              {nanti(t('Lihat website dulu', 'See the website first'))}
            </>
          )}
          {mode === 'panduan' && !pindahChrome && jalur !== 'pindah-safari' && nanti(t('Nanti saja', 'Not now'))}
          {mode === 'berhasil' && <button type="button" className="sk-btn sk-btn--primary ps-utama" onClick={tutup}>{t('Selesai', 'Done')}</button>}
        </div>
      </div>
    </div>,
    document.body,
  );
};

export default LembarPasang;
