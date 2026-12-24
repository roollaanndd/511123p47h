// Layar sambutan berfoto Apps Mitra, sebelum masuk atau mendaftar (v2.73.0).
//
// Pertanyaan pertama orang yang baru memasang aplikasi adalah "ini untuk apa?",
// bukan "berapa kata sandi saya?". Tiga layar yang bisa digeser menjawabnya:
// jual dari HP, foto STNK jadi premi, komisi tercatat per polis. Tombol daftar
// dan masuk selalu terlihat di semua layar, jadi tidak ada langkah wajib.
//
// Foto berlisensi bebas pakai komersial (public/art/LICENSE.md). Orang di foto
// bukan mitra SurePath, jadi tidak diberi nama, kutipan, atau angka hasil.
import React, { useEffect, useRef, useState } from 'react';
import '../../src/styles/agent-photo-welcome.css';
import { isNativeShell } from '../../services/appViewport';
import { markPhotoWelcomeSeen } from './photoWelcomeState';

export interface AgentPhotoWelcomeProps {
  lang: 'ID' | 'EN';
  onLogin: () => void;
  onRegister: () => void;
}

const AgentPhotoWelcome: React.FC<AgentPhotoWelcomeProps> = ({ lang, onLogin, onRegister }) => {
  const t = (en: string, id: string) => (lang === 'EN' ? en : id);
  const railRef = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);

  // Foto kedua dan ketiga baru diunduh setelah layar pertama tampil.
  const [restReady, setRestReady] = useState(false);
  useEffect(() => {
    const id = window.setTimeout(() => setRestReady(true), 600);
    return () => window.clearTimeout(id);
  }, []);

  const slides = [
    {
      id: 'jual',
      photo: '/art/photo/mitra-1.webp',
      alt: t('A smiling woman wearing a hijab', 'Perempuan berhijab tersenyum'),
      title: t('Sell insurance from your phone', 'Jual asuransi dari HP Anda'),
      text: t('Calculate premiums, send quotes, and follow your commission in one app.', 'Hitung premi, kirim penawaran, dan pantau komisi di satu aplikasi.'),
      over: (
        <svg className="agx__line" viewBox="0 0 390 180" preserveAspectRatio="none" aria-hidden="true" focusable="false">
          <path d="M-10 150 C70 158 120 110 190 104 C260 98 320 70 400 26" fill="none" stroke="#8DC63F" strokeWidth="3" strokeLinecap="round" pathLength={1} />
        </svg>
      ),
    },
    {
      id: 'stnk',
      photo: '/art/photo/mitra-2.webp',
      alt: t('A laughing woman holding a phone', 'Perempuan tertawa sambil memegang HP'),
      title: t('Photograph the STNK, see the premium', 'Foto STNK, premi langsung terhitung'),
      text: t('Make, year, and region are filled in for you. You only need to check them.', 'Merek, tahun, dan wilayah terisi sendiri. Anda tinggal memeriksa.'),
      over: (
        <div className="agx__card">
          <p className="agx__cardlabel">{t('Example of a scanned STNK', 'Contoh STNK yang terbaca')}</p>
          <p className="agx__cardvalue">Toyota Avanza 1.5 G</p>
          <div className="agx__chips"><span>{t('Year 2021', 'Tahun 2021')}</span><span>{t('Plate B', 'Plat B')}</span><span>DKI Jakarta</span></div>
        </div>
      ),
    },
    {
      id: 'komisi',
      photo: '/art/photo/mitra-3.webp',
      alt: t('A smiling man at a market', 'Laki-laki tersenyum di pasar'),
      title: t('Commission recorded on every policy', 'Komisi tercatat di setiap polis'),
      text: t('See when your client pays, when commission comes in, and when you can withdraw.', 'Lihat kapan klien membayar, komisi masuk, dan kapan siap ditarik.'),
      over: (
        <div className="agx__card">
          <p className="agx__cardlabel">{t('Example of a commission', 'Contoh tampilan komisi')}</p>
          <p className="agx__cardvalue agx__cardvalue--money">Rp412.500</p>
          <div className="agx__steps"><span>{t('Client pays', 'Klien bayar')}</span><span>{t('Policy active', 'Polis aktif')}</span><span>{t('Ready', 'Siap ditarik')}</span></div>
        </div>
      ),
    },
  ];

  const onScroll = () => {
    const el = railRef.current;
    if (!el || !el.clientWidth) return;
    setIndex(Math.max(0, Math.min(slides.length - 1, Math.round(el.scrollLeft / el.clientWidth))));
  };
  const goTo = (i: number) => {
    const el = railRef.current;
    if (!el) return;
    setIndex(i);
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    el.scrollTo?.({ left: i * el.clientWidth, behavior: reduce ? 'auto' : 'smooth' });
  };
  const leave = (next: () => void) => { markPhotoWelcomeSeen(); next(); };

  return (
    <main className="agx" data-testid="agent-photo-welcome" aria-label={t('Welcome to SurePath Partner', 'Selamat datang di SurePath Mitra')}>
      <div className="agx__brand"><img src="/logo-sm.png" alt="" width={28} height={28} />SurePath Mitra</div>

      <div ref={railRef} className="agx__rail" onScroll={onScroll} tabIndex={0} role="group"
        aria-label={t('What you can do, swipe to see more', 'Yang bisa Anda lakukan, geser untuk melihat')}>
        {slides.map((s, i) => (
          <section key={s.id} className="agx__slide" aria-label={`${i + 1} / ${slides.length}`}>
            <div className="agx__photo">
              {(i === 0 || restReady) && (
                <img src={s.photo} alt={s.alt} width={780} height={1000} decoding="async" draggable={false} />
              )}
              {s.over}
            </div>
            <div className="agx__copy">
              {i === 0
                ? <h1 className="agx__title">{s.title}</h1>
                : <h2 className="agx__title">{s.title}</h2>}
              <p className="agx__text">{s.text}</p>
            </div>
          </section>
        ))}
      </div>

      <div className="agx__foot">
        <div className="agx__dots">
          {slides.map((s, i) => (
            <button key={s.id} type="button" className="agx__dot" aria-current={i === index}
              aria-label={t(`Screen ${i + 1} of ${slides.length}`, `Layar ${i + 1} dari ${slides.length}`)} onClick={() => goTo(i)} />
          ))}
        </div>
        <button type="button" className="agx__primary" onClick={() => leave(onRegister)}>{t('Become a partner', 'Daftar jadi mitra')}</button>
        {/* Aplikasi toko tidak memuat halaman situs, jadi tautan ini hanya di web. */}
        {!isNativeShell() && (
          <a className="agx__secondary" href="/kalkulator">{t('Try a premium first', 'Coba hitung premi dulu')}</a>
        )}
        <p className="agx__login">
          {t('Already have an account?', 'Sudah punya akun?')}
          <button type="button" onClick={() => leave(onLogin)}>{t('Sign in', 'Masuk')}</button>
        </p>
      </div>
    </main>
  );
};

export default AgentPhotoWelcome;
