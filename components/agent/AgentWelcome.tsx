// Sambutan Apps Mitra sebelum masuk atau mendaftar (v2.74.0).
//
// Pertanyaan pertama orang yang baru memasang aplikasi adalah "ini untuk apa?",
// bukan "berapa kata sandi saya?". Tiga layar yang bisa digeser menjawabnya:
// jual dari HP, foto STNK jadi premi, komisi tercatat per polis. Tombol daftar
// dan masuk selalu terlihat di semua layar, jadi tidak ada langkah wajib.
//
// Gambarnya set kertas berlapis buatan sendiri (ui/PaperScene), pilihan pemilik
// 24 Desember 2026.
import React, { useEffect, useRef, useState } from 'react';
import '../../src/styles/agent-welcome.css';
import { isNativeShell } from '../../services/appViewport';
import PaperScene, { type PaperSceneName } from './ui/PaperScene';
import { markWelcomeSeen } from './welcomeState';

export interface AgentWelcomeProps {
  lang: 'ID' | 'EN';
  onLogin: () => void;
  onRegister: () => void;
}

const AgentWelcome: React.FC<AgentWelcomeProps> = ({ lang, onLogin, onRegister }) => {
  const t = (en: string, id: string) => (lang === 'EN' ? en : id);
  const railRef = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);

  // Gambar kedua dan ketiga baru diunduh setelah layar pertama tampil.
  const [restReady, setRestReady] = useState(false);
  useEffect(() => {
    const id = window.setTimeout(() => setRestReady(true), 600);
    return () => window.clearTimeout(id);
  }, []);

  const slides: { scene: PaperSceneName; alt: string; title: string; text: string }[] = [
    {
      scene: 'jual',
      alt: t('Paper illustration of a phone with a road leading out of it', 'Ilustrasi kertas: HP dengan jalan yang keluar dari layarnya'),
      title: t('Sell insurance from your phone', 'Jual asuransi dari HP Anda'),
      text: t('Calculate premiums, send quotes, and follow your commission in one app.', 'Hitung premi, kirim penawaran, dan pantau komisi di satu aplikasi.'),
    },
    {
      scene: 'stnk',
      alt: t('Paper illustration of a car inside a camera frame', 'Ilustrasi kertas: mobil di dalam bingkai kamera'),
      title: t('Photograph the STNK, see the premium', 'Foto STNK, premi langsung terhitung'),
      text: t('Make, year, and region are filled in for you. You only need to check them.', 'Merek, tahun, dan wilayah terisi sendiri. Anda tinggal memeriksa.'),
    },
    {
      scene: 'komisi',
      alt: t('Paper illustration of a shield with a growing plant and a coin', 'Ilustrasi kertas: perisai berisi tanaman yang tumbuh dan koin'),
      title: t('Commission recorded on every policy', 'Komisi tercatat di setiap polis'),
      text: t('See when your client pays, when commission comes in, and when you can withdraw.', 'Lihat kapan klien membayar, komisi masuk, dan kapan siap ditarik.'),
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
  const leave = (next: () => void) => { markWelcomeSeen(); next(); };

  return (
    <main className="agx" data-testid="agent-welcome" aria-label={t('Welcome to SurePath Partner', 'Selamat datang di SurePath Mitra')}>
      <div className="agx__brand"><img src="/logo-sm.png" alt="" width={28} height={28} />SurePath Mitra</div>

      <div ref={railRef} className="agx__rail" onScroll={onScroll} tabIndex={0} role="group"
        aria-label={t('What you can do, swipe to see more', 'Yang bisa Anda lakukan, geser untuk melihat')}>
        {slides.map((s, i) => (
          <section key={s.scene} className="agx__slide" aria-label={`${i + 1} / ${slides.length}`}>
            <PaperScene name={s.scene} alt={s.alt} ready={i === 0 || restReady} className="agx__art" />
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
            <button key={s.scene} type="button" className="agx__dot" aria-current={i === index}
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

export default AgentWelcome;
