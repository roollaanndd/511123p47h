import React from 'react';

/* ─── Mitra promo banner artwork ─────────────────────────────────────────────
   Wide (16:7) vector scenes drawn for the Beranda promo carousel. Vector, not
   raster: they ship inside the bundle (no extra request, no hotlinked stock
   photography — the same rule the customer onboarding already follows), stay
   sharp on every screen, and follow SurePath Clear: neutral slate backdrops,
   brand green only on small accents (no large green or blue fields).
   Purely presentational — no logic, no external assets. */

export const PromoArtKeyframes: React.FC = () => (
  <style>{`
    @keyframes spp-float { 0%,100% { transform: translateY(0); } 50% { transform: translateY(-6px); } }
    @keyframes spp-drift { 0%,100% { transform: translateX(0); } 50% { transform: translateX(8px); } }
    @keyframes spp-pulse { 0%,100% { opacity: .45; transform: scale(1); } 50% { opacity: .85; transform: scale(1.06); } }
    @media (prefers-reduced-motion: reduce) { .spp * { animation: none !important; } }
  `}</style>
);

const float = (dur: string, delay = '0s'): React.CSSProperties => ({
  animation: `spp-float ${dur} ease-in-out ${delay} infinite`,
  transformOrigin: 'center',
  transformBox: 'fill-box',
});

const Canvas: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <svg
    className="spp absolute inset-0 h-full w-full"
    viewBox="0 0 320 140"
    // xMax: subjek tiap adegan digambar di sisi kanan; di potongan tiket yang
    // sempit (v2.9.0) sisi kanan itulah yang harus tetap terlihat.
    preserveAspectRatio="xMaxYMid slice"
    fill="none"
    aria-hidden="true"
    focusable="false"
  >
    {children}
  </svg>
);

/* Shared soft background furniture so every scene reads as one family. */
const Backdrop: React.FC<{ from: string; to: string; id: string }> = ({ from, to, id }) => (
  <>
    <defs>
      <linearGradient id={`${id}-bg`} x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stopColor={from} />
        <stop offset="100%" stopColor={to} />
      </linearGradient>
    </defs>
    <rect width="320" height="140" fill={`url(#${id}-bg)`} />
    <circle cx="286" cy="16" r="58" fill="rgba(255,255,255,0.08)" style={{ animation: 'spp-pulse 7s ease-in-out infinite' }} />
    <circle cx="252" cy="126" r="40" fill="rgba(255,255,255,0.06)" />
    <circle cx="26" cy="124" r="30" fill="rgba(255,255,255,0.05)" />
  </>
);

/* Scene 4 — Pendaftaran mitra: kartu identitas mitra + perisai verifikasi.
   Dipakai sebagai pita hero di layar pendaftaran Mitra. */
export const PromoArtSignup: React.FC = () => (
  <Canvas>
    <Backdrop id="pps" from="#343A46" to="#0A0D12" />
    <g style={float('4.4s')}>
      {/* kartu mitra */}
      <rect x="146" y="30" width="118" height="80" rx="16" fill="#FFFFFF" />
      <rect x="146" y="30" width="118" height="24" rx="16" fill="#0B6844" />
      <rect x="158" y="39" width="50" height="6" rx="3" fill="rgba(255,255,255,0.85)" />
      <circle cx="176" cy="80" r="16" fill="#ECEEF2" />
      <circle cx="176" cy="74" r="6" fill="#0B6844" />
      <path d="M164 90c2-7 6-10 12-10s10 3 12 10h-24Z" fill="#0B6844" />
      <rect x="200" y="66" width="52" height="7" rx="3.5" fill="#141414" />
      <rect x="200" y="80" width="38" height="5" rx="2.5" fill="#C6CBD4" />
      <rect x="200" y="92" width="26" height="5" rx="2.5" fill="#DFE2E8" />
    </g>
    <g style={float('3.6s', '.5s')}>
      <path d="M288 22l30 11v26c0 19-12 32-30 39-18-7-30-20-30-39V33l30-11Z" fill="#FFFFFF" />
      <path d="M288 31l22 9v19c0 13-9 23-22 29-13-6-22-16-22-29V40l22-9Z" fill="#E3F7EC" />
      <path d="M278 61.5l6.5 6.5L299 53" stroke="#0B6844" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
    </g>
    <g style={{ animation: 'spp-drift 6.5s ease-in-out infinite' }}>
      <circle cx="134" cy="34" r="3.5" fill="#FDE047" />
      <circle cx="140" cy="112" r="3" fill="#8FE3BC" />
      <circle cx="268" cy="124" r="4" fill="rgba(255,255,255,.55)" />
    </g>
  </Canvas>
);

/* Kunci kartu promo bawaan Beranda. Adegan gelap car/commission/ai sudah
   diganti ilustrasi Terrace di AgentPromoBanner (v2.15.0) dan dihapus di
   v2.33.0; kuncinya tetap dipakai untuk memilih ilustrasi itu. */
export type PromoArtKey = 'car' | 'commission' | 'ai';
