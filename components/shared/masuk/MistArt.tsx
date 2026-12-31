// Hutan berkabut di belakang layar masuk admin (v2.106.0). Tenang, dan sengaja
// tidak bercerita apa pun tentang isi portalnya. Kabutnya menipis saat kolom
// diisi, bergerak selagi menunggu server, terbuka saat berhasil, dan menutup
// lagi bila ditolak.
import React, { useEffect, useState } from 'react';
import { PortalPhotoLayer } from './PortalStage';

export const MistArt: React.FC = () => (
  <>
    <PortalPhotoLayer scene="kabut" />
    <span className="pm-mist pm-mist--far"><i /></span>
    <span className="pm-mist"><i /></span>
    <span className="pm-mist__shade" />
  </>
);

const TIME = new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const DAY = new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

/** Jam Jakarta, berganti tepat di pergantian menit. */
export const JakartaClock: React.FC = () => {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = window.setTimeout(() => setNow(new Date()), 60_000 - (Date.now() % 60_000) + 20);
    return () => window.clearTimeout(id);
  }, [now]);
  return (
    <p className="pm-clock">
      <time dateTime={now.toISOString()}>{TIME.format(now)}</time>
      <span>{DAY.format(now)}, WIB</span>
    </p>
  );
};
