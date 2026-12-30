import React from 'react';

// ─── Ilustrasi langkah pemasangan ────────────────────────────────────────────
//
// Gambar kecil yang meniru bagian layar yang harus diketuk: bilah Safari, menu
// Bagikan, dialog Chrome. Orang mengenali bentuk tombol jauh lebih cepat
// daripada membaca nama menunya — apalagi nama menu iOS berbeda antar versi.
//
// Semua inline SVG (tanpa unduhan, ikut tema), dekoratif (aria-hidden): teks
// langkah di sebelahnya selalu memuat informasi yang sama. Bentuknya digambar
// ulang secara generik, bukan tangkapan layar Apple/Google.

export type InstallArtName =
  | 'ios-share'       // Safari ≤ 18: tombol Bagikan di bilah bawah
  | 'ios-more'        // Safari 26: tombol ⋯ di bilah bawah → Bagikan
  | 'ios-share-atas'  // iPad dan Chrome di iPhone: Bagikan di sebelah alamat
  | 'ios-add'         // lembar Bagikan → "Tambahkan ke Layar Utama"
  | 'ios-confirm'     // layar konfirmasi iOS 26 (dengan sakelar Apl Web) → "Tambah"
  | 'ios-confirm-legacy' // layar konfirmasi iOS ≤ 18 → "Tambah"
  | 'home'            // ikon SurePath Mitra di layar utama
  | 'android-dialog'  // dialog pasang Chrome → "Instal"
  | 'android-menu'    // menu ⋮ Chrome → "Instal aplikasi"
  | 'in-app';         // browser dalam aplikasi → "Buka di browser"

const FOREST = '#187038';
const LEAF = '#8DC63F';
const INK = '#14281C';
const MUTE = '#9AA79F';
const LINE = '#E3E8E4';
const SURFACE = '#FFFFFF';
const CANVAS = '#EEF3EF';

/** Lingkar sorot + denyut lembut pada target ketukan. */
const Tap: React.FC<{ cx: number; cy: number; r?: number }> = ({ cx, cy, r = 13 }) => (
  <g>
    <circle cx={cx} cy={cy} r={r} fill="none" stroke={LEAF} strokeWidth="2.5" />
    <circle cx={cx} cy={cy} r={r} fill="none" stroke={LEAF} strokeWidth="2" className="sp-iart-pulse" style={{ transformOrigin: `${cx}px ${cy}px` }} />
    {/* jari */}
    <g transform={`translate(${cx + r * 0.35} ${cy + r * 0.35})`}>
      <path d="M6 0c2 0 3 1.4 3 3v7l4.2.9c1.6.4 2.6 1.9 2.3 3.5l-1.3 6.2c-.3 1.4-1.6 2.4-3 2.4H5.8c-1 0-1.9-.5-2.5-1.3L-1.5 15c-.8-1.1-.5-2.6.6-3.3 1-.6 2.2-.4 3 .4L3 13V3c0-1.6 1.3-3 3-3z"
        fill={SURFACE} stroke={INK} strokeWidth="1.4" strokeLinejoin="round" />
    </g>
  </g>
);

/** Bingkai ponsel terpotong: hanya bagian layar yang relevan. */
const Phone: React.FC<{ children: React.ReactNode; clipId: string; top?: boolean }> = ({ children, clipId, top }) => (
  <>
    <defs>
      <clipPath id={clipId}>
        {top
          ? <path d="M40 160V22a18 18 0 0 1 18-18h124a18 18 0 0 1 18 18v138z" />
          : <path d="M40 0h160v138a18 18 0 0 1-18 18H58a18 18 0 0 1-18-18z" />}
      </clipPath>
    </defs>
    {top
      ? <path d="M36 160V22A22 22 0 0 1 58 0h124a22 22 0 0 1 22 22v138" fill={INK} />
      : <path d="M36 0v138a22 22 0 0 0 22 22h124a22 22 0 0 0 22-22V0" fill={INK} />}
    <g clipPath={`url(#${clipId})`}>
      <rect x="40" y="0" width="160" height="160" fill={CANVAS} />
      {children}
    </g>
  </>
);

/** Isi halaman samar di belakang bilah browser. */
const PageGhost: React.FC<{ y?: number }> = ({ y = 10 }) => (
  <g opacity="0.9">
    <rect x="52" y={y} width="136" height="34" rx="10" fill={FOREST} />
    <rect x="60" y={y + 9} width="54" height="6" rx="3" fill="#ffffff" opacity="0.85" />
    <rect x="60" y={y + 20} width="34" height="5" rx="2.5" fill={LEAF} />
    <rect x="52" y={y + 42} width="64" height="26" rx="8" fill={SURFACE} />
    <rect x="124" y={y + 42} width="64" height="26" rx="8" fill={SURFACE} />
  </g>
);

const ShareGlyph: React.FC<{ x: number; y: number; color?: string; s?: number }> = ({ x, y, color = FOREST, s = 1 }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`} fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M0 2V-8" /><path d="M-3.5 -4.5 0 -8l3.5 3.5" /><path d="M-6 -1v6.5a1.5 1.5 0 0 0 1.5 1.5h9A1.5 1.5 0 0 0 6 5.5V-1" />
  </g>
);

const PlusSquare: React.FC<{ x: number; y: number; color?: string }> = ({ x, y, color = INK }) => (
  <g transform={`translate(${x} ${y})`} fill="none" stroke={color} strokeWidth="1.6" strokeLinecap="round">
    <rect x="-6" y="-6" width="12" height="12" rx="3" /><path d="M0 -3v6M-3 0h6" />
  </g>
);

const AppIcon: React.FC<{ x: number; y: number; size: number }> = ({ x, y, size }) => (
  <g>
    <rect x={x} y={y} width={size} height={size} rx={size * 0.24} fill={SURFACE} stroke={LINE} />
    <image href="/pwa-192x192.png" x={x + size * 0.1} y={y + size * 0.1} width={size * 0.8} height={size * 0.8} preserveAspectRatio="xMidYMid meet" />
  </g>
);

const Row: React.FC<{ y: number; label: string; hot?: boolean; icon?: React.ReactNode; x?: number; w?: number }> = ({ y, label, hot, icon, x = 50, w = 140 }) => (
  <g>
    <rect x={x} y={y} width={w} height="22" rx="7" fill={hot ? '#EEF7E3' : SURFACE} stroke={hot ? LEAF : 'none'} strokeWidth={hot ? 1.5 : 0} />
    <text x={x + 8} y={y + 14.5} fontSize={label.length > 20 ? 7.4 : 8.5} fontWeight={hot ? 700 : 500} fill={hot ? FOREST : INK}>{label}</text>
    {icon}
  </g>
);

const confirmArt = (id: string, n: string, webAppToggle: boolean) => (
    <Phone clipId={id} top>
      <rect x="40" y="4" width="160" height="156" fill="#F2F4F2" />
      <text x="54" y="28" fontSize="8.5" fill={FOREST}>Batal</text>
      <text x="120" y="28" fontSize="8" fontWeight="700" fill={INK} textAnchor="middle">Layar Utama</text>
      <rect x="152" y="17" width="40" height="17" rx="8.5" fill={FOREST} />
      <text x="172" y="28.5" fontSize="8" fontWeight="700" fill="#fff" textAnchor="middle">Tambah</text>
      <rect x="50" y="44" width="140" height="48" rx="10" fill={SURFACE} />
      <AppIcon x={58} y={52} size={32} />
      <text x="98" y="64" fontSize="9" fontWeight="700" fill={INK}>{n}</text>
      <line x1="98" y1="70" x2="182" y2="70" stroke={LINE} />
      <text x="98" y="82" fontSize="7" fill={MUTE}>myinsurepath.com</text>
      {webAppToggle && (
        <g>
          <rect x="50" y="100" width="140" height="26" rx="10" fill={SURFACE} />
          <text x="60" y="116" fontSize="8" fill={INK}>Buka sebagai Apl Web</text>
          <rect x="164" y="106" width="20" height="13" rx="6.5" fill={LEAF} />
          <circle cx="177.5" cy="112.5" r="5" fill="#fff" />
        </g>
      )}
      <Tap cx={172} cy={25} r={12} />
    </Phone>
);

const arts: Record<InstallArtName, (id: string, n: string) => React.ReactNode> = {
  'ios-share': id => (
    <Phone clipId={id}>
      <PageGhost />
      <rect x="40" y="96" width="160" height="64" fill="#F7F8F7" />
      <rect x="54" y="102" width="132" height="18" rx="9" fill={SURFACE} stroke={LINE} />
      <text x="120" y="114" fontSize="7.5" fill={MUTE} textAnchor="middle">myinsurepath.com</text>
      {/* bilah alat: ‹ › Bagikan Buku Tab */}
      <g fill="none" stroke={MUTE} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M62 132l-4 4 4 4" /><path d="M84 132l4 4-4 4" />
        <path d="M146 132h7a2 2 0 0 1 2 2v8h-7a2 2 0 0 0-2 2zM155 134h7v10h-7" />
        <rect x="170" y="131" width="11" height="11" rx="2" />
      </g>
      <ShareGlyph x={120} y={137} />
      <Tap cx={120} cy={135} />
    </Phone>
  ),
  'ios-share-atas': id => (
    <Phone clipId={id} top>
      <PageGhost y={44} />
      <rect x="40" y="4" width="160" height="34" fill="#F7F8F7" />
      <rect x="50" y="11" width="112" height="19" rx="9.5" fill={SURFACE} stroke={LINE} />
      <text x="106" y="23.5" fontSize="7.5" fill={MUTE} textAnchor="middle">myinsurepath.com</text>
      <ShareGlyph x={180} y={22} />
      <Tap cx={180} cy={21} />
    </Phone>
  ),
  'ios-more': id => (
    <Phone clipId={id}>
      <PageGhost />
      {/* menu ⋯ terbuka */}
      <rect x="96" y="44" width="96" height="74" rx="12" fill={SURFACE} stroke={LINE} />
      <text x="106" y="60" fontSize="8.5" fill={INK}>Tambah Penanda</text>
      <line x1="104" y1="67" x2="184" y2="67" stroke={LINE} />
      <rect x="100" y="72" width="88" height="20" rx="7" fill="#EEF7E3" stroke={LEAF} strokeWidth="1.5" />
      <text x="108" y="85" fontSize="8.5" fontWeight="700" fill={FOREST}>Bagikan</text>
      <ShareGlyph x={178} y={84} s={0.8} />
      <text x="106" y="108" fontSize="8.5" fill={INK}>Cari di Halaman</text>
      {/* bilah bawah Safari 26 */}
      <circle cx="62" cy="138" r="11" fill={SURFACE} stroke={LINE} />
      <path d="M64 134l-4 4 4 4" fill="none" stroke={MUTE} strokeWidth="1.8" strokeLinecap="round" />
      <rect x="78" y="127" width="86" height="22" rx="11" fill={SURFACE} stroke={LINE} />
      <text x="121" y="141" fontSize="7.5" fill={MUTE} textAnchor="middle">myinsurepath.com</text>
      <circle cx="178" cy="138" r="11" fill={SURFACE} stroke={LEAF} strokeWidth="1.5" />
      <g fill={FOREST}><circle cx="173.5" cy="138" r="1.6" /><circle cx="178" cy="138" r="1.6" /><circle cx="182.5" cy="138" r="1.6" /></g>
      <Tap cx={178} cy={82} r={10} />
    </Phone>
  ),
  'ios-add': (id, n) => (
    <Phone clipId={id}>
      <rect x="40" y="0" width="160" height="160" fill="#DCE3DE" />
      <rect x="40" y="18" width="160" height="150" rx="16" fill="#F2F4F2" />
      <rect x="114" y="24" width="12" height="3" rx="1.5" fill={MUTE} opacity="0.6" />
      <g>
        <AppIcon x={52} y={34} size={22} />
        <text x="82" y="44" fontSize="8.5" fontWeight="700" fill={INK}>{n}</text>
        <text x="82" y="54" fontSize="7" fill={MUTE}>myinsurepath.com</text>
      </g>
      <Row y={66} label="Salin" icon={<g transform="translate(176 77)" fill="none" stroke={INK} strokeWidth="1.5"><rect x="-5" y="-4" width="8" height="9" rx="1.5" /><path d="M-2 -6h6a1.5 1.5 0 0 1 1.5 1.5V3" /></g>} />
      <Row y={92} label="Tambahkan ke Layar Utama" hot icon={<PlusSquare x={176} y={103} color={FOREST} />} />
      <Row y={118} label="Tambah ke Daftar Bacaan" icon={<g transform="translate(176 129)" fill="none" stroke={INK} strokeWidth="1.5"><circle cx="-2" cy="0" r="4" /><circle cx="3" cy="0" r="4" /></g>} />
      <Tap cx={176} cy={103} r={10} />
    </Phone>
  ),
  'ios-confirm': (id, n) => confirmArt(id, n, true),
  'ios-confirm-legacy': (id, n) => confirmArt(id, n, false),
  home: (id, n) => (
    <Phone clipId={id} top>
      <rect x="40" y="4" width="160" height="156" fill={`url(#${id}-wall)`} />
      <defs>
        <linearGradient id={`${id}-wall`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#0F4724" /><stop offset="1" stopColor="#2B8040" />
        </linearGradient>
      </defs>
      {[0, 1, 2, 3].map(c => [0, 1, 2].map(r => {
        const x = 54 + c * 35; const y = 22 + r * 44;
        if (c === 1 && r === 1) return null;
        return <rect key={`${c}-${r}`} x={x} y={y} width="26" height="26" rx="7" fill="#ffffff" opacity="0.18" />;
      }))}
      <AppIcon x={86} y={63} size={30} />
      <text x="101" y="104" fontSize="6.5" fontWeight="700" fill="#fff" textAnchor="middle">{n}</text>
      <circle cx="101" cy="78" r="21" fill="none" stroke={LEAF} strokeWidth="2.5" />
      <circle cx="101" cy="78" r="21" fill="none" stroke={LEAF} strokeWidth="2" className="sp-iart-pulse" style={{ transformOrigin: '101px 78px' }} />
    </Phone>
  ),
  'android-dialog': (id, n) => (
    <Phone clipId={id}>
      <rect x="40" y="0" width="160" height="160" fill="#C9D2CC" />
      <rect x="52" y="22" width="136" height="104" rx="18" fill={SURFACE} />
      <text x="64" y="44" fontSize="10" fontWeight="700" fill={INK}>Instal aplikasi?</text>
      <AppIcon x={64} y={54} size={28} />
      <text x="100" y="66" fontSize="8.5" fontWeight="700" fill={INK}>{n}</text>
      <text x="100" y="77" fontSize="7" fill={MUTE}>myinsurepath.com</text>
      <text x="124" y="110" fontSize="8.5" fontWeight="600" fill={FOREST} textAnchor="middle">Batal</text>
      <rect x="146" y="98" width="34" height="18" rx="9" fill={FOREST} />
      <text x="163" y="110" fontSize="8.5" fontWeight="700" fill="#fff" textAnchor="middle">Instal</text>
      <Tap cx={163} cy={107} r={13} />
    </Phone>
  ),
  'android-menu': id => (
    <Phone clipId={id} top>
      <PageGhost y={40} />
      <rect x="40" y="4" width="160" height="28" fill="#F7F8F7" />
      <rect x="50" y="10" width="118" height="16" rx="8" fill={CANVAS} />
      <text x="62" y="21" fontSize="7" fill={MUTE}>myinsurepath.com</text>
      <g fill={FOREST}><circle cx="184" cy="13" r="1.6" /><circle cx="184" cy="18" r="1.6" /><circle cx="184" cy="23" r="1.6" /></g>
      <rect x="98" y="30" width="96" height="98" rx="10" fill={SURFACE} stroke={LINE} />
      <text x="108" y="48" fontSize="8.5" fill={INK}>Tab baru</text>
      <text x="108" y="66" fontSize="8.5" fill={INK}>Histori</text>
      <rect x="102" y="74" width="88" height="20" rx="7" fill="#EEF7E3" stroke={LEAF} strokeWidth="1.5" />
      <text x="110" y="87" fontSize="8.5" fontWeight="700" fill={FOREST}>Instal aplikasi</text>
      <text x="108" y="112" fontSize="8.5" fill={INK}>Setelan</text>
      <Tap cx={178} cy={84} r={10} />
    </Phone>
  ),
  'in-app': id => (
    <Phone clipId={id} top>
      <PageGhost y={40} />
      <rect x="40" y="4" width="160" height="28" fill="#F7F8F7" />
      <path d="M54 14l8 8M62 14l-8 8" stroke={MUTE} strokeWidth="1.8" strokeLinecap="round" />
      <text x="120" y="21" fontSize="7.5" fill={INK} textAnchor="middle">myinsurepath.com</text>
      <g fill={FOREST}><circle cx="178" cy="18" r="1.6" /><circle cx="183" cy="18" r="1.6" /><circle cx="188" cy="18" r="1.6" /></g>
      <rect x="92" y="30" width="102" height="62" rx="10" fill={SURFACE} stroke={LINE} />
      <text x="102" y="48" fontSize="8.5" fill={INK}>Salin tautan</text>
      <rect x="96" y="56" width="94" height="20" rx="7" fill="#EEF7E3" stroke={LEAF} strokeWidth="1.5" />
      <text x="104" y="69" fontSize="8.5" fontWeight="700" fill={FOREST}>Buka di browser</text>
      <Tap cx={178} cy={66} r={10} />
    </Phone>
  ),
};


export const InstallArt: React.FC<{ name: InstallArtName; appName?: string; className?: string }> = ({ name, appName = 'SurePath', className }) => {
  // id unik per instans: dua ilustrasi di satu halaman tidak boleh berbagi clipPath.
  const id = `sp-iart-${React.useId().replace(/:/g, "")}`;
  return (
    <svg viewBox="0 0 240 160" className={className} aria-hidden="true" focusable="false"
      style={{ fontFamily: 'inherit' }}>
      <style>{`
        .sp-iart-pulse { animation: sp-iart-pulse 1.6s cubic-bezier(.22,1,.36,1) infinite; }
        @keyframes sp-iart-pulse { from { transform: scale(1); opacity: .9; } to { transform: scale(1.7); opacity: 0; } }
        @media (prefers-reduced-motion: reduce) { .sp-iart-pulse { animation: none; opacity: 0; } }
      `}</style>
      {arts[name](id, appName)}
    </svg>
  );
};

export default InstallArt;
