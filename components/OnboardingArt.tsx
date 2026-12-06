import React from 'react';

/* ─── Illustrative onboarding scenes — AVG-style Polished White layered SVG ──
   Each scene is a self-contained animated SVG composition (no external assets)
   crafted for light, luminous alabaster/mint backdrops with high-contrast
   emerald #00C16A protection rings, crisp white floating cards, and subtle
   slate depth shadows. Shared canvas: 300×300. */

const Canvas: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <svg className="oa" viewBox="0 0 300 300" width="300" height="300" fill="none" style={{ maxWidth: '78vw', height: 'auto' }}>
    {children}
  </svg>
);

const anim = (name: string, dur: string, delay = '0s') =>
  ({ animation: `${name} ${dur} ease-in-out ${delay} infinite`, transformOrigin: 'center', transformBox: 'fill-box' } as React.CSSProperties);

export const ArtKeyframes = () => (
  <style>{`
    @keyframes oa-float { 0%,100% { transform: translateY(0); } 50% { transform: translateY(-8px); } }
    @keyframes oa-drift { 0%,100% { transform: translateX(0); } 50% { transform: translateX(7px); } }
    @keyframes oa-pop { 0%,100% { transform: scale(1); } 50% { transform: scale(1.06); } }
    @keyframes oa-blink { 0%,86%,100% { opacity: 1; } 91%,95% { opacity: 0.35; } }
    @keyframes oa-dash { to { stroke-dashoffset: -160; } }
    @keyframes oa-spin { to { transform: rotate(360deg); } }
    @media (prefers-reduced-motion: reduce) { .oa * { animation: none !important; } }
  `}</style>
);

/* Slide C1 — protection umbrella: AVG-style glowing shield + floating product cards */
export const ArtProtection = () => (
  <Canvas>
    {/* Concentric AVG radar rings */}
    <circle cx="150" cy="144" r="116" fill="rgba(0,193,106,0.06)" stroke="rgba(0,193,106,0.14)" strokeWidth="1.5" />
    <circle cx="150" cy="144" r="88" fill="rgba(0,193,106,0.08)" stroke="rgba(0,193,106,0.22)" strokeWidth="1.5" strokeDasharray="6 6" />
    <circle cx="150" cy="144" r="62" fill="#FFFFFF" filter="url(#oa-shadow)" />

    {/* Center luminous emerald shield */}
    <g style={anim('oa-float', '3.4s')}>
      <path d="M150 58l52 20v38c0 39-30 62-52 71-22-9-52-32-52-71V78l52-20z" fill="url(#oa-g1)" filter="url(#oa-shadow)" />
      <path d="M150 58l52 20v38c0 39-30 62-52 71V58z" fill="rgba(255,255,255,0.16)" />
      <path d="M124 126l18 18 36-38" stroke="#FFFFFF" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" />
    </g>

    {/* Floating elevated white product tiles */}
    <g style={anim('oa-float', '3s', '0.35s')} filter="url(#oa-card)">
      <rect x="34" y="192" width="66" height="48" rx="16" fill="#FFFFFF" stroke="#E2E8F0" strokeWidth="1.2" />
      <rect x="44" y="201" width="46" height="30" rx="10" fill="#ECFDF5" />
      <path d="M53 221h28M56 215l4-6h14l4 6" stroke="#059669" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="58" cy="222" r="2.8" fill="#0F172A" />
      <circle cx="76" cy="222" r="2.8" fill="#0F172A" />
    </g>

    <g style={anim('oa-float', '3.3s', '0.8s')} filter="url(#oa-card)">
      <rect x="200" y="192" width="66" height="48" rx="16" fill="#FFFFFF" stroke="#E2E8F0" strokeWidth="1.2" />
      <rect x="210" y="201" width="46" height="30" rx="10" fill="#EFF6FF" />
      <path d="M233 209c-5-5.5-14-2-14 5 0 6.5 8 10.5 14 15 6-4.5 14-8.5 14-15 0-7-9-10.5-14-5z" fill="#0EA5E9" />
    </g>

    <g style={anim('oa-float', '2.9s', '1.2s')} filter="url(#oa-card)">
      <rect x="115" y="224" width="70" height="46" rx="16" fill="#FFFFFF" stroke="#E2E8F0" strokeWidth="1.2" />
      <circle cx="136" cy="247" r="11" fill="#FEF3C7" />
      <path d="M132 247l3 3 6-6" stroke="#D97706" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="153" y="241" width="22" height="5" rx="2.5" fill="#0F172A" />
      <rect x="153" y="249" width="16" height="4" rx="2" fill="#94A3B8" />
    </g>

    {/* OJK Verified floating pill */}
    <g style={anim('oa-pop', '2.8s', '0.5s')} filter="url(#oa-card)">
      <rect x="184" y="48" width="78" height="28" rx="14" fill="#FFFFFF" stroke="#A7F3D0" strokeWidth="1.2" />
      <circle cx="198" cy="62" r="5" fill="#00C16A" />
      <text x="229" y="66" textAnchor="middle" fontSize="10" fontWeight="800" fill="#065F46" fontFamily="Sora, sans-serif">TARIF OJK</text>
    </g>

    <defs>
      <linearGradient id="oa-g1" x1="98" y1="58" x2="202" y2="187">
        <stop stopColor="#00C46C" /><stop offset="1" stopColor="#059669" />
      </linearGradient>
      <filter id="oa-shadow" x="60" y="38" width="180" height="190" filterUnits="userSpaceOnUse">
        <feDropShadow dx="0" dy="14" stdDeviation="14" floodColor="#059669" floodOpacity="0.24" />
      </filter>
      <filter id="oa-card" x="0" y="0" width="300" height="300" filterUnits="userSpaceOnUse">
        <feDropShadow dx="0" dy="8" stdDeviation="8" floodColor="#0F172A" floodOpacity="0.09" />
      </filter>
    </defs>
  </Canvas>
);

/* Slide C2 — photo claim: smartphone scanning car with AI precision badge */
export const ArtClaim = () => (
  <Canvas>
    <circle cx="150" cy="150" r="116" fill="rgba(14,165,233,0.06)" stroke="rgba(14,165,233,0.14)" strokeWidth="1.5" />
    <circle cx="150" cy="150" r="84" fill="rgba(0,193,106,0.06)" />

    {/* Modern vehicle silhouette */}
    <g style={anim('oa-drift', '4s')} filter="url(#oac-card)">
      <path d="M44 196h136c8 0 13-5 13-12v-15c0-6-4-11-10-12l-24-4-17-17c-3-3-8-6-13-6H80c-5 0-9 3-11 7l-10 19c-6 2-15 6-15 14v14c0 7 4 12 12 12h-12z" fill="url(#oa-g2)" />
      <path d="M88 147l8-13h32l13 13z" fill="#FFFFFF" fillOpacity="0.88" />
      <circle cx="78" cy="197" r="16" fill="#0F172A" />
      <circle cx="78" cy="197" r="7" fill="#E2E8F0" />
      <circle cx="162" cy="197" r="16" fill="#0F172A" />
      <circle cx="162" cy="197" r="7" fill="#E2E8F0" />
      {/* AI detected dent target */}
      <g style={anim('oa-blink', '2.5s')}>
        <circle cx="174" cy="162" r="14" fill="#FEF3C7" fillOpacity="0.85" stroke="#F59E0B" strokeWidth="2.5" strokeDasharray="4 4" />
        <path d="M169 162l4 4 7-7" stroke="#B45309" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
      </g>
    </g>

    {/* Elevated white smartphone with emerald viewfinder */}
    <g style={anim('oa-float', '3.2s', '0.3s')} filter="url(#oac-card)">
      <rect x="190" y="54" width="68" height="118" rx="18" fill="#0F172A" />
      <rect x="196" y="64" width="56" height="86" rx="11" fill="#ECFDF5" />
      <circle cx="224" cy="160" r="4.5" fill="#334155" />
      {/* Viewfinder corners */}
      <path d="M204 76h10M204 76v10M244 76h-10M244 76v10M204 138h10M204 138v-10M244 138h-10M244 138v-10"
        stroke="#059669" strokeWidth="3" strokeLinecap="round" />
      <circle cx="224" cy="107" r="13" fill="#FFFFFF" stroke="#00C16A" strokeWidth="3" style={anim('oa-pop', '2.1s')} />
      <path d="M219 107l3.5 3.5 6.5-7" stroke="#059669" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
    </g>

    {/* AI Scan beam */}
    <path d="M206 144L180 166" stroke="#00C16A" strokeWidth="3.2" strokeLinecap="round" strokeDasharray="6 7" style={{ animation: 'oa-dash 1.6s linear infinite' }} />

    {/* Floating AI instant score pill */}
    <g style={anim('oa-float', '2.8s', '0.6s')} filter="url(#oac-card)">
      <rect x="46" y="70" width="110" height="36" rx="14" fill="#FFFFFF" stroke="#E2E8F0" strokeWidth="1.2" />
      <circle cx="66" cy="88" r="10" fill="#ECFDF5" />
      <path d="M62 88l3 3 5-5.5" stroke="#00C16A" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      <text x="112" y="85" textAnchor="middle" fontSize="9.5" fontWeight="800" fill="#0F172A" fontFamily="Sora, sans-serif">AI Vision Scan</text>
      <text x="112" y="97" textAnchor="middle" fontSize="8.5" fontWeight="700" fill="#059669" fontFamily="Sora, sans-serif">Estimasi &lt; 30 dtk</text>
    </g>

    <defs>
      <linearGradient id="oa-g2" x1="44" y1="130" x2="196" y2="198">
        <stop stopColor="#10B981" /><stop offset="1" stopColor="#047857" />
      </linearGradient>
      <filter id="oac-card" x="0" y="0" width="300" height="300" filterUnits="userSpaceOnUse">
        <feDropShadow dx="0" dy="10" stdDeviation="10" floodColor="#0F172A" floodOpacity="0.1" />
      </filter>
    </defs>
  </Canvas>
);

/* Slide C3 — human support + Pathy AI 24/7 on crisp white backdrop */
export const ArtSupport = () => (
  <Canvas>
    <circle cx="150" cy="150" r="116" fill="rgba(0,193,106,0.06)" stroke="rgba(0,193,106,0.15)" strokeWidth="1.5" />
    <circle cx="150" cy="150" r="82" fill="#FFFFFF" filter="url(#oas-card)" />

    {/* Friendly specialist avatar */}
    <g style={anim('oa-float', '3.5s')}>
      <circle cx="150" cy="122" r="32" fill="url(#oa-g3)" />
      <path d="M100 222c6-32 25-48 50-48s44 16 50 48" fill="url(#oa-g3)" />
      {/* Headset */}
      <path d="M120 118c0-17 13-30 30-30s30 13 30 30" stroke="#0F172A" strokeWidth="6" strokeLinecap="round" />
      <rect x="112" y="114" width="11" height="22" rx="5.5" fill="#0F172A" />
      <rect x="177" y="114" width="11" height="22" rx="5.5" fill="#0F172A" />
      <path d="M182 136c0 11-12 18-22 18" stroke="#0F172A" strokeWidth="4.5" strokeLinecap="round" />
      <circle cx="158" cy="154" r="4.5" fill="#00C16A" />
      {/* Smile */}
      <circle cx="140" cy="122" r="3.6" fill="#064E3B" />
      <circle cx="160" cy="122" r="3.6" fill="#064E3B" />
      <path d="M141 134q9 7 18 0" stroke="#064E3B" strokeWidth="3.4" strokeLinecap="round" />
    </g>

    {/* Chat bubble left */}
    <g style={anim('oa-float', '3s', '0.4s')} filter="url(#oas-card)">
      <rect x="30" y="66" width="84" height="42" rx="16" fill="#FFFFFF" stroke="#E2E8F0" strokeWidth="1.2" />
      <path d="M54 114l6-8h-12z" fill="#FFFFFF" />
      <circle cx="56" cy="87" r="4" fill="#00C16A" style={anim('oa-blink', '1.8s')} />
      <circle cx="72" cy="87" r="4" fill="#00C16A" style={anim('oa-blink', '1.8s', '0.2s')} />
      <circle cx="88" cy="87" r="4" fill="#00C16A" style={anim('oa-blink', '1.8s', '0.4s')} />
    </g>

    {/* 24/7 Live Care badge right */}
    <g style={anim('oa-float', '3.3s', '0.85s')} filter="url(#oas-card)">
      <rect x="188" y="54" width="82" height="44" rx="16" fill="#ECFDF5" stroke="#A7F3D0" strokeWidth="1.2" />
      <path d="M210 72c-3.5-4.5-10-1.8-10 3.5 0 4.5 6 8 10 11 4-3 10-6.5 10-11 0-5.3-6.5-8-10-3.5z" fill="#00C16A" style={anim('oa-pop', '2.2s')} />
      <text x="244" y="75" textAnchor="middle" fontSize="11" fontWeight="900" fill="#065F46" fontFamily="Sora, sans-serif">24/7</text>
      <text x="244" y="88" textAnchor="middle" fontSize="8.5" fontWeight="700" fill="#059669" fontFamily="Sora, sans-serif">Pathy AI</text>
    </g>

    <defs>
      <linearGradient id="oa-g3" x1="100" y1="90" x2="200" y2="222">
        <stop stopColor="#6EE7B7" /><stop offset="1" stopColor="#10B981" />
      </linearGradient>
      <filter id="oas-card" x="0" y="0" width="300" height="300" filterUnits="userSpaceOnUse">
        <feDropShadow dx="0" dy="10" stdDeviation="10" floodColor="#0F172A" floodOpacity="0.09" />
      </filter>
    </defs>
  </Canvas>
);

/* Legacy named exports preserved for compatibility */
export const ArtQuote = ArtProtection;
export const ArtCommission = ArtClaim;
export const ArtNetwork = ArtSupport;
