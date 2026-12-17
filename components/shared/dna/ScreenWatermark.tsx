// ScreenWatermark — tanda air SurePath untuk layar portal Insurer dan Admin (v2.48.0).
//
// Pola logo SurePath yang sangat samar, miring, diulang di seluruh layar, dengan
// identitas yang sedang masuk (nama insurer + penanda sesi, atau email admin) dan
// waktu. Tujuannya: tangkapan layar atau foto layar tetap membawa jejak siapa yang
// membukanya dan kapan, sehingga kebocoran bisa ditelusuri.
//
// Ini pencegah, bukan batas keamanan: tidak menghalangi klik (pointer-events: none),
// disembunyikan dari pembaca layar, dan tidak menyimpan apa pun. Ikut tercetak.
import React, { useEffect, useId, useState } from 'react';
import '../../../src/styles/sp-watermark.css';

export interface ScreenWatermarkProps {
  /** Identitas yang masuk, mis. "OONA · sesi 3fa9c1" atau email admin. */
  identity: string;
  /** Teks pendek tambahan, mis. "Rahasia". */
  note?: string;
  className?: string;
}

const formatStamp = (d: Date) =>
  new Intl.DateTimeFormat('id-ID', {
    day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
  }).format(d);

/** Waktu di tanda air, diperbarui tiap menit. */
function useMinuteStamp(): string {
  const [stamp, setStamp] = useState(() => formatStamp(new Date()));
  useEffect(() => {
    const id = window.setInterval(() => setStamp(formatStamp(new Date())), 60_000);
    return () => window.clearInterval(id);
  }, []);
  return stamp;
}

const TILE_W = 360;
const TILE_H = 170;
const HALF = TILE_W / 2;

const ScreenWatermark: React.FC<ScreenWatermarkProps> = ({ identity, note = 'Rahasia SurePath', className }) => {
  const stamp = useMinuteStamp();
  const pid = `spwm-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const raw = identity.trim() || 'SurePath';
  const line1 = raw.length > 34 ? `${raw.slice(0, 33)}…` : raw;
  const line2 = `${note} · ${stamp}`;

  return (
    <div aria-hidden="true" className={['sp-wm', className].filter(Boolean).join(' ')} data-testid="screen-watermark">
      <svg width="100%" height="100%" focusable="false">
        <defs>
          <pattern id={pid} width={TILE_W} height={TILE_H} patternUnits="userSpaceOnUse" patternTransform="rotate(-22)">
            <image href="/logo-sm.png" x="12" y="18" width="30" height="30" className="sp-wm__logo" preserveAspectRatio="xMidYMid meet" />
            <text x="50" y="32" className="sp-wm__text sp-wm__text--strong">{line1}</text>
            <text x="50" y="48" className="sp-wm__text">{line2}</text>
            {/* Baris kedua digeser setengah ubin; salinan di x - TILE_W menyambung
                teks yang terpotong di tepi ubin agar pola tetap utuh. */}
            {[HALF, HALF - TILE_W].map(x => (
              <g key={x} transform={`translate(${x} 85)`}>
                <image href="/logo-sm.png" x="12" y="18" width="30" height="30" className="sp-wm__logo" preserveAspectRatio="xMidYMid meet" />
                <text x="50" y="32" className="sp-wm__text sp-wm__text--strong">{line1}</text>
                <text x="50" y="48" className="sp-wm__text">{line2}</text>
              </g>
            ))}
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill={`url(#${pid})`} />
      </svg>
    </div>
  );
};

/**
 * Penanda sesi pendek dari token sesi (6 karakter pertama SHA-256). Token tidak
 * pernah ditampilkan; tim SurePath dapat mencocokkan penanda ini dengan hash token
 * di server bila ada kebocoran.
 */
export async function sessionMarker(token: string | null | undefined): Promise<string | null> {
  if (!token || typeof crypto === 'undefined' || !crypto.subtle) return null;
  try {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
    return Array.from(new Uint8Array(buf)).slice(0, 3).map(b => b.toString(16).padStart(2, '0')).join('');
  } catch {
    return null;
  }
}

export default ScreenWatermark;

/**
 * Samarkan identitas untuk watermark: cukup untuk melacak kebocoran, tanpa
 * menampilkan data pribadi utuh. Email jadi "ro***@g***", nama jadi
 * "Rol*** S.", sisanya dipotong.
 */
export function maskIdentity(value: string | null | undefined): string {
  const v = (value ?? '').trim();
  if (!v) return 'Pengguna';
  const at = v.indexOf('@');
  if (at > 0) {
    const local = v.slice(0, at);
    const domain = v.slice(at + 1);
    return `${local.slice(0, 2)}***@${domain.slice(0, 1)}***`;
  }
  const words = v.split(/\s+/).filter(Boolean);
  const first = words[0] ?? '';
  const head = first.length > 3 ? `${first.slice(0, 3)}***` : first;
  const tail = words.length > 1 ? ` ${words[words.length - 1][0]?.toUpperCase() ?? ''}.` : '';
  return `${head}${tail}`;
}
