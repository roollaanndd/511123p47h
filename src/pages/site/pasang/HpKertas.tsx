import React, { useCallback, useEffect, useRef, useState } from 'react';

/* HP kertas berlapis di lembar pasang. Hidup, tetapi ringan: hanya transform dan
 * opacity yang bergerak, tanpa pustaka animasi.
 *   • miring mengikuti jari (dan gerak HP, di browser yang mengizinkan tanpa izin);
 *   • ikon SurePath Mitra jatuh ke layar utama, tempatnya nanti setelah dipasang;
 *   • ikonnya bisa dibuka: tiga layar asli aplikasinya bergantian di dalam HP.
 * Bila pengunjung meminta gerak dikurangi, semuanya diam di keadaan akhirnya. */

const LAYAR = [1, 2, 3].map(n => `/art/situs/app-mitra-kecil-${n}.webp`);

export const gerakDikurangi = (): boolean => {
  try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; }
};

interface Props { en: boolean; /** Aplikasi baru saja dipasang: ikonnya merayakan. */ berhasil?: boolean }

const HpKertas: React.FC<Props> = ({ en, berhasil }) => {
  const panggung = useRef<HTMLDivElement>(null);
  const [terbuka, setTerbuka] = useState(false);
  const [pernah, setPernah] = useState(false);
  const [layar, setLayar] = useState(0);

  // Miring: sasaran diperbarui oleh jari atau sensor, nilainya menyusul halus
  // di rAF, dan putarannya berhenti begitu sampai supaya tidak memakan baterai.
  useEffect(() => {
    const el = panggung.current;
    if (!el || gerakDikurangi()) return;
    let tx = 0, ty = 0, x = 0, y = 0, raf = 0;
    const langkah = () => {
      x += (tx - x) * 0.14; y += (ty - y) * 0.14;
      el.style.setProperty('--mx', x.toFixed(3));
      el.style.setProperty('--my', y.toFixed(3));
      raf = Math.abs(tx - x) + Math.abs(ty - y) > 0.004 ? requestAnimationFrame(langkah) : 0;
    };
    const ke = (nx: number, ny: number) => {
      tx = Math.max(-1, Math.min(1, nx)); ty = Math.max(-1, Math.min(1, ny));
      if (!raf) raf = requestAnimationFrame(langkah);
    };
    const jari = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      ke(((e.clientX - r.left) / r.width) * 2 - 1, ((e.clientY - r.top) / r.height) * 2 - 1);
    };
    const lepas = () => ke(0, 0);
    let awal: { b: number; g: number } | null = null;
    const sensor = (e: DeviceOrientationEvent) => {
      if (e.beta === null || e.gamma === null) return;
      awal ??= { b: e.beta, g: e.gamma };
      ke((e.gamma - awal.g) / 22, (e.beta - awal.b) / 22);
    };
    el.addEventListener('pointermove', jari);
    el.addEventListener('pointerdown', jari);
    el.addEventListener('pointerleave', lepas);
    el.addEventListener('pointercancel', lepas);
    // iPhone meminta izin untuk sensor ini; jendela izin tidak pantas muncul di sini.
    const D = window.DeviceOrientationEvent as unknown as { requestPermission?: unknown } | undefined;
    const pakaiSensor = !!D && typeof D.requestPermission !== 'function';
    if (pakaiSensor) window.addEventListener('deviceorientation', sensor);
    return () => {
      cancelAnimationFrame(raf);
      el.removeEventListener('pointermove', jari);
      el.removeEventListener('pointerdown', jari);
      el.removeEventListener('pointerleave', lepas);
      el.removeEventListener('pointercancel', lepas);
      if (pakaiSensor) window.removeEventListener('deviceorientation', sensor);
    };
  }, []);

  // Di dalam aplikasi: layarnya berganti sendiri, lalu kembali ke layar utama.
  useEffect(() => {
    if (!terbuka) return;
    const id = window.setTimeout(() => {
      if (layar < LAYAR.length - 1) setLayar(layar + 1);
      else if (!gerakDikurangi()) setTerbuka(false);
    }, 1900);
    return () => window.clearTimeout(id);
  }, [terbuka, layar]);

  const buka = useCallback(() => { setLayar(0); setPernah(true); setTerbuka(t => !t); }, []);

  // Ubin lain melompat kecil saat disentuh: mainan, bukan tombol.
  const lompat = (e: React.PointerEvent<HTMLElement>) => {
    const u = e.currentTarget;
    u.classList.remove('is-lompat');
    void u.offsetWidth;
    u.classList.add('is-lompat');
  };

  return (
    <div ref={panggung} className={`ps-panggung${terbuka ? ' is-buka' : ''}${berhasil ? ' is-berhasil' : ''}`}>
      <svg className="ps-bukit" viewBox="0 0 390 60" preserveAspectRatio="none" aria-hidden="true">
        <path d="M0 26C90 20 140 38 196 38S320 20 390 26V60H0Z" fill="#fff" />
        <path d="M0 34C90 28 140 46 196 46S320 28 390 34" fill="none" stroke="#7DB843" strokeWidth="5" vectorEffect="non-scaling-stroke" />
      </svg>
      <div className="ps-hp">
        <div className="ps-hp__badan">
          <i className="ps-lapis ps-lapis--0" />
          <i className="ps-lapis ps-lapis--1" />
          <i className="ps-lapis ps-lapis--2" />
          <i className="ps-lapis ps-lapis--3" />
          <div className="ps-layar">
            <svg viewBox="0 0 92 174" preserveAspectRatio="none" aria-hidden="true">
              <rect width="92" height="174" fill="#E3EFD0" />
              <circle cx="70" cy="34" r="17" fill="#F3DFA6" /><circle cx="70" cy="34" r="11" fill="#EDB73C" />
              <path d="M0 88C24 72 48 80 92 70V174H0Z" fill="#BFDD8E" />
              <path d="M0 116C30 100 54 116 92 100V174H0Z" fill="#8CC152" />
              <path d="M0 142C26 130 60 146 92 128V174H0Z" fill="#2B8040" />
              <path d="M0 162C30 152 62 164 92 154V174H0Z" fill="#187038" />
            </svg>
            {[0, 1, 2, 3, 4, 5].map(i => <span key={i} className={`ps-ubin ps-ubin--${i}`} onPointerDown={lompat} aria-hidden="true" />)}
            <span className="ps-riak" aria-hidden="true" />
            <button type="button" className="ps-ikon" onClick={buka} aria-label={en ? 'Preview the SurePath Mitra app' : 'Lihat isi aplikasi SurePath Mitra'} aria-pressed={terbuka}>
              <img src="/logo-sm.png" alt="" width={40} height={46} draggable={false} />
            </button>
            <button type="button" className="ps-app" onClick={() => setTerbuka(false)} tabIndex={terbuka ? 0 : -1} aria-hidden={!terbuka} aria-label={en ? 'Close the preview' : 'Tutup pratinjau'}>
              {pernah && LAYAR.map((src, i) => <img key={src} src={src} alt="" className={i === layar ? 'is-aktif' : ''} draggable={false} />)}
            </button>
          </div>
          <i className="ps-poni" />
        </div>
      </div>
      {!pernah && !berhasil && <span className="ps-ajak" aria-hidden="true">{en ? 'Try opening it' : 'Coba buka ikonnya'}</span>}
      {berhasil && Array.from({ length: 12 }, (_, i) => <i key={i} className="ps-daun" style={{ '--i': i } as React.CSSProperties} aria-hidden="true" />)}
    </div>
  );
};

export default HpKertas;
