// Isi berkas klaim yang sama di Portal B2B dan Portal Asuransi (v2.90.0):
// kronologi beserta tanya jawabnya, dan foto kejadian.
import React, { useCallback, useEffect, useState } from 'react';
import { safeExternalUrl } from '../../../services/b2bSecurity';
import { pecahKronologi, type UcapanKlaim } from '../../../supabase/functions/_shared/b2bClaim';
import { Galat, Riwayat, Seksi, Tombol, useMeja } from './Meja';
import { FotoPenuh } from './Lembar';
import { tanggalJam } from './format';

export type AmbilFoto = () => Promise<Array<{ index: number; signed_url: string | null }>>;

/** Alamat foto berlaku lima menit, jadi diambil lagi setiap kali tab dibuka. */
export const FotoKlaim: React.FC<{ jumlah: number; ambil: AmbilFoto; kosong: string }> = ({ jumlah, ambil, kosong }) => {
  const { lang } = useMeja();
  const t = (id: string, en: string) => (lang === 'EN' ? en : id);
  const [foto, setFoto] = useState<Array<{ index: number; url: string }> | null>(null);
  const [gagal, setGagal] = useState(false);
  const [buka, setBuka] = useState<{ url: string; nama: string } | null>(null);
  const [versi, setVersi] = useState(0);
  useEffect(() => {
    let hidup = true;
    setGagal(false); setFoto(null);
    if (!jumlah) { setFoto([]); return; }
    ambil()
      .then((r) => { if (hidup) setFoto(r.map((f) => ({ index: f.index, url: safeExternalUrl(f.signed_url) ?? '' })).filter((f) => f.url)); })
      .catch(() => { if (hidup) setGagal(true); });
    return () => { hidup = false; };
    // `ambil` dibuat ulang tiap render; jumlah dan versi yang menentukan.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jumlah, versi]);
  const tutup = useCallback(() => setBuka(null), []);
  if (gagal || (foto && jumlah > 0 && !foto.length)) {
    return <><Galat>{t('Foto klaim belum bisa dimuat.', 'The claim photos could not load.')}</Galat><div className="mj-aksi" style={{ marginTop: 10 }}><Tombol kecil onClick={() => setVersi((v) => v + 1)}>{t('Coba lagi', 'Try again')}</Tombol></div></>;
  }
  if (!foto) return <div className="mj-foto mj-skel" role="status" aria-label={t('Memuat foto', 'Loading photos')}>{Array.from({ length: Math.min(jumlah, 6) }, (_, i) => <i key={i} style={{ aspectRatio: '4 / 3', borderRadius: 14 }} />)}</div>;
  if (!foto.length) return <p className="mj-sepi">{kosong}</p>;
  return (
    <>
      <div className="mj-foto">
        {foto.map((f) => {
          const nama = t(`Foto ${f.index}`, `Photo ${f.index}`);
          return <button key={f.index} type="button" onClick={() => setBuka({ url: f.url, nama })} aria-label={t(`Lihat foto ${f.index}`, `View photo ${f.index}`)}><img src={f.url} alt="" loading="lazy" /><span>{nama}</span></button>;
        })}
      </div>
      <FotoPenuh foto={buka} onTutup={tutup} labelTutup={t('Tutup foto', 'Close photo')} />
    </>
  );
};

/** Cerita kejadian, lalu permintaan dan jawaban sesudahnya. */
export const KronologiKlaim: React.FC<{ kronologi: string | null; siapa: (u: UcapanKlaim['siapa']) => string }> = ({ kronologi, siapa }) => {
  const { lang } = useMeja();
  const en = lang === 'EN';
  const { cerita, ucapan } = pecahKronologi(kronologi);
  return (
    <>
      {cerita && <Seksi judul={en ? 'What happened' : 'Kronologi'}><p style={{ whiteSpace: 'pre-line' }}>{cerita}</p></Seksi>}
      {ucapan.length > 0 && (
        <Seksi judul={en ? 'Questions and answers' : 'Tanya jawab'}>
          <Riwayat kosong="" kejadian={ucapan.map((u, i) => ({ id: `${u.pada}-${i}`, siapa: siapa(u.siapa), apa: u.teks, kapan: tanggalJam(u.pada, en) }))} />
        </Seksi>
      )}
    </>
  );
};
