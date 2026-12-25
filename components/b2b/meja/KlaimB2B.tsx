// Berkas klaim di Portal B2B (v2.90.0): panel aksi dan isi tabnya. Permintaan
// asuransi dijawab di tempat, dan percakapannya tersimpan di berkas yang sama.
import React, { useState } from 'react';
import { answerB2BClaim, getB2BClaimPhotos, type B2BClaim } from '../../../services/b2bClaims';
import { BATAS_KLAIM_B2B } from '../../../supabase/functions/_shared/b2bClaim';
import type { Berkas } from '../../../services/berkas';
import { Data, Galat, Kertas, PanelMenunggu, PihakTerlibat, Riwayat, Seksi, Tombol, useMeja, type KejadianBerkas, type TabBerkas } from '../../shared/meja/Meja';
import { FotoKlaim, KronologiKlaim } from '../../shared/meja/Klaim';
import { rupiah, tanggal, tanggalJam } from '../../shared/meja/format';
import UnggahFoto, { useFotoKlaim } from './UnggahFoto';

const JawabPermintaan: React.FC<{ c: B2BClaim }> = ({ c }) => {
  const { lang, selesai } = useMeja();
  const en = lang === 'EN';
  const t = (id: string, eng: string) => (en ? eng : id);
  const [teks, setTeks] = useState('');
  const [sibuk, setSibuk] = useState(false);
  const [galat, setGalat] = useState('');
  const foto = useFotoKlaim(Math.max(0, BATAS_KLAIM_B2B.fotoTotal - c.photo_count));
  const peminta = c.di_asuransi ? c.insurer_name ?? t('Asuransi', 'The insurer') : 'SurePath';
  const siap = !foto.sibuk && (teks.trim().length >= BATAS_KLAIM_B2B.jawabMin || foto.urls.length > 0);
  const kirim = async () => {
    setSibuk(true); setGalat('');
    try {
      await answerB2BClaim(c.id, teks.trim(), foto.urls);
      selesai({ judul: t('Jawaban terkirim', 'Answer sent'), isi: t(`${peminta} membacanya di klaim ini dan melanjutkan pemeriksaan.`, `${peminta} will read it on this claim and carry on with the review.`) });
    } catch (e) {
      setGalat(e instanceof Error && e.message ? e.message : t('Jawaban belum terkirim. Coba lagi.', 'The answer was not sent. Try again.'));
    } finally { setSibuk(false); }
  };
  return (
    <Kertas lapis judul={t(`${peminta} butuh jawaban Anda`, `${peminta} needs your answer`)}>
      <blockquote>{c.adjuster_notes}</blockquote>
      <label className="mj-isian"><span className="mj-isian__k">{t('Jawaban Anda', 'Your answer')}<i>{teks.trim().length}/{BATAS_KLAIM_B2B.jawabMaks}</i></span>
        <textarea rows={3} maxLength={BATAS_KLAIM_B2B.jawabMaks} value={teks} onChange={(e) => setTeks(e.target.value)} placeholder={t('Tulis jawaban, atau cukup tambahkan fotonya', 'Write an answer, or just add the photos')} />
      </label>
      {foto.sisa + foto.foto.length > 0
        ? <UnggahFoto kumpulan={foto} en={en} judul={t('Tambah foto atau foto dokumen', 'Add photos or photos of documents')} petunjuk={t('JPG, PNG, atau WebP', 'JPG, PNG, or WebP')} />
        : <p><small>{t(`Klaim ini sudah memuat ${BATAS_KLAIM_B2B.fotoTotal} foto, jumlah terbanyak.`, `This claim already has ${BATAS_KLAIM_B2B.fotoTotal} photos, the maximum.`)}</small></p>}
      <Galat>{galat}</Galat>
      <div className="mj-aksi"><Tombol jenis="utama" onClick={() => void kirim()} disabled={!siap} sibuk={sibuk}>{t('Kirim jawaban', 'Send answer')}</Tombol></div>
    </Kertas>
  );
};

export const PanelKlaimB2B: React.FC<{ b: Berkas<B2BClaim> }> = ({ b }) => {
  const { lang, sisi } = useMeja();
  const t = (id: string, en: string) => (lang === 'EN' ? en : id);
  const c = b.sumber;
  if (b.batal) {
    return (
      <Kertas judul={t('Klaim ini tidak disetujui', 'This claim was not approved')}>
        {c.adjuster_notes ? <blockquote><small>{t('Alasannya', 'The reason')}</small>{c.adjuster_notes}</blockquote> : <p>{t('Alasannya belum ditulis. Tanyakan ke SurePath.', 'No reason was given. Please ask SurePath.')}</p>}
        <p>{t('Bila ada data yang belum terbaca, hubungi SurePath lewat Pathy.', 'If something was missed, contact SurePath through Pathy.')}</p>
      </Kertas>
    );
  }
  if (!b.giliran) return <Kertas judul={c.status === 'PAID' ? t(`Klaim sudah dibayar ${rupiah(c.amount_approved)}`, `Claim paid ${rupiah(c.amount_approved)}`) : t('Klaim sudah selesai', 'Claim closed')}><p>{t('Tidak ada lagi yang perlu Anda lakukan.', 'There is nothing left for you to do.')}</p></Kertas>;
  if (b.perlu === 'jawab-klaim' && sisi === 'b2b') return <JawabPermintaan key={`${c.id}:${c.updated_at}`} c={c} />;
  if (c.status === 'APPROVED') {
    return (
      <PanelMenunggu b={b} isi={t(`Klaim disetujui ${rupiah(c.amount_approved)}. SurePath mengurus pembayarannya.`, `The claim was approved for ${rupiah(c.amount_approved)}. SurePath is arranging the payment.`)}>
        {c.adjuster_notes && <blockquote><small>{t('Catatan asuransi', 'Note from the insurer')}</small>{c.adjuster_notes}</blockquote>}
      </PanelMenunggu>
    );
  }
  const isi = b.giliran === 'b2b' ? t('Klien diminta melengkapi klaim ini.', 'The client was asked to complete this claim.')
    : b.giliran === 'ins' ? t(`${c.insurer_name ?? 'Asuransi'} memeriksa data dan foto Anda. Bila ada yang kurang, permintaannya muncul di sini.`, `${c.insurer_name ?? 'The insurer'} is checking your data and photos. If anything is missing, the request will appear here.`)
      : sisi === 'pantau' ? t('Order ini belum punya asuransi, jadi klaimnya diperiksa SurePath di CMS, menu Klaim.', 'This order has no insurer yet, so SurePath reviews the claim in CMS, Claims.')
        : t('SurePath memeriksa klaim ini. Bila ada yang kurang, permintaannya muncul di sini.', 'SurePath is reviewing this claim. If anything is missing, the request will appear here.');
  return (
    <PanelMenunggu b={b} isi={isi}>
      {b.giliran === 'b2b' && c.adjuster_notes && <blockquote>{c.adjuster_notes}</blockquote>}
    </PanelMenunggu>
  );
};

function riwayatKlaim(c: B2BClaim, en: boolean, sisi: 'b2b' | 'pantau'): KejadianBerkas[] {
  const t = (id: string, eng: string) => (en ? eng : id);
  const anda = sisi === 'b2b' ? t('Anda', 'You') : c.company_name ?? t('Klien', 'Client');
  const pemeriksa = c.di_asuransi ? c.insurer_name ?? t('Asuransi', 'Insurer') : 'SurePath';
  const akhir: Record<string, [string, string]> = {
    APPROVED: [pemeriksa, t(`Klaim disetujui ${rupiah(c.amount_approved)}.`, `Claim approved for ${rupiah(c.amount_approved)}.`)],
    PAID: ['SurePath', t(`Klaim dibayar ${rupiah(c.amount_approved)}.`, `Claim paid ${rupiah(c.amount_approved)}.`)],
    REJECTED: [pemeriksa, t('Klaim tidak disetujui.', 'Claim not approved.')],
    UNDER_REVIEW: [pemeriksa, c.adjuster_notes ? t('Meminta data tambahan.', 'Asked for more information.') : t('Klaim sedang diperiksa.', 'Claim under review.')],
  };
  const x = akhir[c.status];
  return [
    ...(x && c.updated_at ? [{ id: 'kini', siapa: x[0], apa: x[1], kapan: tanggalJam(c.updated_at, en) }] : []),
    { id: 'lapor', siapa: anda, apa: t('Klaim dilaporkan.', 'Claim reported.'), kapan: tanggalJam(c.created_at, en) },
  ];
}

export function tabKlaimB2B(b: Berkas<B2BClaim>, en: boolean, sisi: 'b2b' | 'pantau'): TabBerkas[] {
  const t = (id: string, eng: string) => (en ? eng : id);
  const c = b.sumber;
  const u = c.unit;
  return [
    {
      id: 'data', label: t('Kejadian', 'Incident'),
      isi: (
        <>
          <KronologiKlaim kronologi={c.chronology} siapa={(s) => (s === 'klien' ? (sisi === 'b2b' ? t('Anda', 'You') : c.company_name ?? t('Klien', 'Client')) : s === 'surepath' ? 'SurePath' : c.insurer_name ?? t('Asuransi', 'Insurer'))} />
          <Seksi judul={t('Rincian', 'Details')}>
            <Data baris={[
              [t('Tanggal kejadian', 'Date'), tanggal(c.incident_date, en)], [t('Lokasi', 'Location'), c.location],
              [t('Perkiraan kerugian', 'Estimated loss'), c.amount_estimated ? rupiah(c.amount_estimated) : null],
              c.amount_approved ? [t('Disetujui', 'Approved'), <b key="d">{rupiah(c.amount_approved)}</b>] : null,
            ]} />
          </Seksi>
          <Seksi judul={t('Unit dan polis', 'Unit and policy')}>
            <Data baris={[
              [t('Pelat', 'Plate'), u?.pelat], [t('Kendaraan', 'Vehicle'), u?.kendaraan], [t('Nama', 'Name'), u?.nama],
              [t('Nomor polis', 'Policy no.'), c.policy_number], [t('Order', 'Order'), c.batch_number], [t('Asuransi', 'Insurer'), c.insurer_name],
              u?.mulai && u.akhir ? [t('Berlaku', 'Period'), `${tanggal(u.mulai, en)} ${t('sampai', 'to')} ${tanggal(u.akhir, en)}`] : null,
            ]} />
          </Seksi>
          <div style={{ marginTop: 16 }}><PihakTerlibat berkas={b} pihak={['b2b', 'ins', 'sp']} /></div>
        </>
      ),
    },
    { id: 'foto', label: t('Foto', 'Photos'), hitung: c.photo_count, isi: <FotoKlaim key={`${b.id}:${c.photo_count}`} jumlah={c.photo_count} ambil={() => getB2BClaimPhotos(c.id)} kosong={t('Belum ada foto di klaim ini.', 'No photos on this claim yet.')} /> },
    { id: 'riwayat', label: t('Riwayat', 'History'), isi: <Riwayat kejadian={riwayatKlaim(c, en, sisi)} kosong={t('Belum ada kejadian.', 'No events yet.')} /> },
  ];
}
