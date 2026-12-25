// Formulir lapor klaim di Portal B2B (v2.90.0): pilih unit, isi kejadian,
// tambah foto, lalu periksa dan kirim. Isian tetap ada bila lembarnya ditutup
// sebelum dikirim, dan pemeriksaannya sama dengan server (_shared/b2bClaim.ts).
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Check, Search } from 'lucide-react';
import { Language } from '../../../types';
import {
  getB2BClaimUnits, periksaFotoKlaim, submitB2BClaim, type B2BClaim, type B2BClaimUnit, type IsianKlaim,
} from '../../../services/b2bClaims';
import { B2B_CLAIM_TYPES, BATAS_KLAIM_B2B, fotoWajib, periksaKejadian, type GalatKlaim } from '../../../supabase/functions/_shared/b2bClaim';
import { formatRupiahInput, parseRupiah, todayLocalIso } from '../../../lib/agentClaimFlow';
import Lembar from '../../shared/meja/Lembar';
import { Data, Galat, Tombol } from '../../shared/meja/Meja';
import { PaperIcon, type PaperIconName } from '../../shared/meja/ikon';
import { rupiah, tanggal } from '../../shared/meja/format';
import UnggahFoto, { useFotoKlaim } from './UnggahFoto';
import type { TujuanLapor } from './konteksKlaim';

interface Props {
  buka: boolean;
  tujuan: TujuanLapor;
  bahasa: Language;
  onTutup: () => void;
  onTerkirim: (k: B2BClaim) => void;
}

const IKON: Record<string, PaperIconName> = { TABRAKAN: 'car', PENCURIAN: 'lock', BENCANA: 'claims', KERUSAKAN_LAIN: 'settings' };
const KOSONG: IsianKlaim & { nilai: string } = { jenis: '', tanggal: '', jam: '', lokasi: '', cerita: '', perkiraan: null, nilai: '' };
const TAMPIL = 40;
const rapat = (v: string) => v.toLowerCase().replace(/[\s.-]+/g, '');
const namaUnit = (u: B2BClaimUnit, en: boolean) => u.pelat || u.kendaraan || (en ? `Unit ${u.row_no ?? ''}` : `Unit ${u.row_no ?? ''}`).trim();

/* ── 1. Unit ─────────────────────────────────────────────────────────────── */

const PilihUnit: React.FC<{ tujuan: TujuanLapor; dipilih: B2BClaimUnit | null; en: boolean; aktif: boolean; onPilih: (u: B2BClaimUnit) => void; onKosong: (kosong: boolean) => void }> = ({ tujuan, dipilih, en, aktif, onPilih, onKosong }) => {
  const t = (id: string, eng: string) => (en ? eng : id);
  const [hanyaOrder, setHanyaOrder] = useState(!!tujuan.batchId);
  const batch = hanyaOrder ? tujuan.batchId ?? null : null;
  const [kata, setKata] = useState('');
  const [data, setData] = useState<{ units: B2BClaimUnit[]; lengkap: boolean } | null>(null);
  const [cariServer, setCariServer] = useState<{ kata: string; units: B2BClaimUnit[] } | null>(null);
  const [gagal, setGagal] = useState(false);
  const [versi, setVersi] = useState(0);

  useEffect(() => {
    if (!aktif) return;
    let hidup = true;
    setData(null); setGagal(false); setCariServer(null); onKosong(false);
    getB2BClaimUnits({ batchId: batch })
      .then((r) => { if (hidup) { setData(r); onKosong(!r.units.length); } })
      .catch(() => { if (hidup) setGagal(true); });
    return () => { hidup = false; };
  }, [aktif, batch, versi, onKosong]);

  // Armada yang lebih besar dari sekali ambil dicari di server.
  const perluServer = !!data && !data.lengkap && rapat(kata).length >= 2;
  useEffect(() => {
    if (!perluServer) return;
    let hidup = true;
    const jeda = window.setTimeout(() => {
      getB2BClaimUnits({ batchId: batch, cari: kata })
        .then((r) => { if (hidup) setCariServer({ kata, units: r.units }); })
        .catch(() => { if (hidup) setCariServer({ kata, units: [] }); });
    }, 300);
    return () => { hidup = false; window.clearTimeout(jeda); };
  }, [perluServer, kata, batch]);

  const cocok = useMemo(() => {
    if (!data) return [];
    if (perluServer && cariServer?.kata === kata) return cariServer.units;
    const q = rapat(kata);
    return q ? data.units.filter((u) => rapat(`${u.pelat ?? ''}${u.kendaraan}${u.nama ?? ''}${u.policy_number ?? ''}${u.batch_number}`).includes(q)) : data.units;
  }, [data, kata, perluServer, cariServer]);

  if (gagal) return <><Galat>{t('Daftar unit belum bisa dimuat.', 'The unit list could not load.')}</Galat><div className="mj-aksi"><Tombol onClick={() => setVersi((v) => v + 1)}>{t('Coba lagi', 'Try again')}</Tombol></div></>;
  if (!data) return <div className="mj-skel" role="status" aria-label={t('Memuat unit', 'Loading units')}>{[0, 1, 2, 3, 4].map((i) => <i key={i} style={{ height: 58, borderRadius: 14 }} />)}</div>;
  if (!data.units.length) {
    return (
      <div className="mj-kosong" style={{ padding: '24px 8px' }}>
        <PaperIcon name="policy" size={72} />
        <h2>{t('Belum ada unit yang polisnya terbit', 'No unit has an issued policy yet')}</h2>
        <p>{t('Klaim bisa dilaporkan setelah order dibayar dan polis induknya terbit.', 'A claim can be reported once the order is paid and the master policy is issued.')}</p>
      </div>
    );
  }
  return (
    <>
      {data.units.length > 6 && (
        <div className="mj-cari-k" style={{ margin: 0 }}><Search size={17} aria-hidden /><input type="search" value={kata} onChange={(e) => setKata(e.target.value)} placeholder={t('Cari pelat, mobil, nama, atau polis', 'Search plate, vehicle, name, or policy')} aria-label={t('Cari unit', 'Search units')} autoComplete="off" /></div>
      )}
      {hanyaOrder && tujuan.nomor && (
        <p className="mj-saring-order"><span>{t(`Unit di order ${tujuan.nomor}`, `Units in order ${tujuan.nomor}`)}</span><Tombol kecil jenis="polos" onClick={() => setHanyaOrder(false)}>{t('Lihat semua unit', 'Show all units')}</Tombol></p>
      )}
      <div role="radiogroup" aria-label={t('Unit yang diklaim', 'Unit to claim for')}>
        {cocok.slice(0, TAMPIL).map((u) => {
          const pilih = dipilih?.id === u.id;
          const lewat = u.akhir && u.akhir < todayLocalIso();
          return (
            <button key={u.id} type="button" role="radio" aria-checked={pilih} className="mj-brs" data-pilih={pilih || undefined} onClick={() => onPilih(u)}>
              <PaperIcon name="car" size={36} />
              <span className="mj-brs__t">
                <b>{namaUnit(u, en)}</b>
                <small>{[u.pelat ? u.kendaraan : '', u.nama].filter(Boolean).join(' · ') || u.batch_number}</small>
                {lewat && <small>{t(`Polis berakhir ${tanggal(u.akhir)}`, `Cover ended ${tanggal(u.akhir, true)}`)}</small>}
              </span>
              {pilih && <Check size={20} aria-hidden />}
            </button>
          );
        })}
      </div>
      {!cocok.length && <p className="mj-sepi">{perluServer && cariServer?.kata !== kata ? t('Mencari unit.', 'Searching units.') : t('Tidak ada unit dengan kata itu.', 'No unit matches that.')}</p>}
      {cocok.length > TAMPIL && <p className="mj-sepi">{t(`Tampil ${TAMPIL} dari ${cocok.length.toLocaleString('id-ID')} unit. Ketik pelatnya untuk menemukan yang lain.`, `Showing ${TAMPIL} of ${cocok.length.toLocaleString('en-GB')} units. Type a plate to find the rest.`)}</p>}
    </>
  );
};

/* ── Formulir ────────────────────────────────────────────────────────────── */

const LaporKlaim: React.FC<Props> = ({ buka, tujuan, bahasa, onTutup, onTerkirim }) => {
  const en = bahasa === Language.EN;
  const t = (id: string, eng: string) => (en ? eng : id);
  const [langkah, setLangkah] = useState(0);
  const [tanpaUnit, setTanpaUnit] = useState(false);
  const [unit, setUnit] = useState<B2BClaimUnit | null>(null);
  const [isian, setIsian] = useState(KOSONG);
  const [galat, setGalat] = useState<GalatKlaim>({});
  const [gagal, setGagal] = useState('');
  const [sibuk, setSibuk] = useState(false);
  const foto = useFotoKlaim(BATAS_KLAIM_B2B.fotoMaks);
  const analisis = useRef<{ kunci: string; janji: Promise<string | null> } | null>(null);
  const atas = useRef<HTMLDivElement>(null);
  const kosongkanFoto = foto.kosongkan;

  // Dibuka dari order atau unit lain: mulai lagi dari sana.
  const kunciTujuan = `${tujuan.batchId ?? ''}/${tujuan.itemId ?? ''}`;
  const tujuanLama = useRef(kunciTujuan);
  const mulaiBaru = useCallback(() => {
    setLangkah(0); setUnit(null); setIsian(KOSONG); setGalat({}); setGagal(''); kosongkanFoto(); analisis.current = null;
  }, [kosongkanFoto]);
  useEffect(() => {
    if (!buka || tujuanLama.current === kunciTujuan) return;
    tujuanLama.current = kunciTujuan;
    if (tujuan.batchId) mulaiBaru();
  }, [buka, kunciTujuan, tujuan.batchId, mulaiBaru]);

  // Unit yang disebut tombolnya langsung terpilih.
  const itemId = tujuan.itemId;
  const batchId = tujuan.batchId;
  useEffect(() => {
    if (!buka || !itemId || unit) return;
    let hidup = true;
    getB2BClaimUnits({ batchId }).then((r) => {
      const u = r.units.find((x) => x.id === itemId);
      if (hidup && u) { setUnit(u); setLangkah((l) => Math.max(l, 1)); }
    }).catch(() => { /* daftar unitnya menampilkan galatnya sendiri */ });
    return () => { hidup = false; };
  }, [buka, itemId, batchId, unit]);

  useEffect(() => {
    const isi = atas.current?.closest('.mj-lembar__isi');
    if (isi) isi.scrollTop = 0;
  }, [langkah]);

  const ubah = <K extends keyof typeof KOSONG>(k: K, v: (typeof KOSONG)[K]) => {
    setIsian((p) => ({ ...p, [k]: v }));
    const g = k === 'nilai' ? 'perkiraan' : k;
    setGalat((p) => (g in p ? { ...p, [g]: undefined } : p));
  };
  const perkiraan = parseRupiah(isian.nilai);
  const lengkap: IsianKlaim = { ...isian, perkiraan };
  const wajib = fotoWajib(isian.jenis);
  const pesan = (k: keyof GalatKlaim) => galat[k]?.[en ? 'en' : 'id'];

  const maju = () => {
    setGagal('');
    if (langkah === 1) {
      const g = periksaKejadian(lengkap, unit, todayLocalIso());
      setGalat(g);
      const pertama = Object.keys(g)[0];
      if (pertama) { window.requestAnimationFrame(() => document.getElementById(`klaim-${pertama}`)?.focus()); return; }
    }
    if (langkah === 2) {
      // Pemeriksaan foto berjalan selagi klien membaca ringkasannya.
      const kunci = foto.urls.join('|');
      if (kunci && analisis.current?.kunci !== kunci) analisis.current = { kunci, janji: periksaFotoKlaim(foto.urls) };
    }
    setLangkah((l) => Math.min(3, l + 1));
  };

  const kirim = async () => {
    if (!unit) return;
    setSibuk(true); setGagal('');
    try {
      const a = analisis.current?.kunci === foto.urls.join('|') ? await analisis.current.janji : null;
      const klaim = await submitB2BClaim(unit, lengkap, foto.urls, a);
      mulaiBaru();
      onTerkirim(klaim);
    } catch (e) {
      setGagal(e instanceof Error && e.message ? e.message : t('Klaim belum terkirim. Coba lagi.', 'The claim was not sent. Try again.'));
    } finally { setSibuk(false); }
  };

  const NAMA = [t('Unit', 'Unit'), t('Kejadian', 'Incident'), t('Foto', 'Photos'), t('Periksa', 'Review')];
  const bolehMaju = langkah === 0 ? !!unit : langkah === 2 ? !foto.sibuk && (!wajib || foto.urls.length > 0) : true;
  const gagalFoto = foto.foto.filter((f) => f.keadaan === 'gagal').length;

  return (
    <Lembar
      buka={buka} onTutup={onTutup} judul={t('Lapor klaim', 'Report a claim')} labelTutup={t('Tutup', 'Close')}
      atas={(
        <ol className="mj-jalur mj-jalur--form" aria-label={t(`Langkah ${langkah + 1} dari 4`, `Step ${langkah + 1} of 4`)}>
          {NAMA.map((n, i) => <li key={n} data-di={i < langkah ? 'lewat' : i === langkah ? 'kini' : undefined} aria-current={i === langkah ? 'step' : undefined}><i aria-hidden="true" /><span>{n}</span></li>)}
        </ol>
      )}
      kaki={(
        <div className="mj-langkah">
          {langkah > 0 && <Tombol onClick={() => { setGagal(''); setLangkah((l) => l - 1); }} disabled={sibuk}><ArrowLeft size={18} aria-hidden />{t('Kembali', 'Back')}</Tombol>}
          {langkah === 0 && tanpaUnit
            ? <Tombol jenis="utama" onClick={onTutup}>{t('Mengerti', 'Got it')}</Tombol>
            : langkah < 3
            ? <Tombol jenis="utama" onClick={maju} disabled={!bolehMaju}>{langkah === 2 && !foto.foto.length && !wajib ? t('Lewati foto', 'Skip photos') : t('Lanjut', 'Continue')}</Tombol>
            : <Tombol jenis="utama" onClick={() => void kirim()} sibuk={sibuk}>{t('Kirim klaim', 'Send claim')}</Tombol>}
        </div>
      )}
    >
      <div ref={atas} className="mj-langkah__isi">
        {langkah === 0 && <PilihUnit key={kunciTujuan} tujuan={tujuan} dipilih={unit} en={en} aktif={buka} onPilih={setUnit} onKosong={setTanpaUnit} />}

        {langkah === 1 && (
          <div className="mj-form" style={{ gridTemplateColumns: '1fr' }}>
            {unit && <p className="mj-unit-pilih"><PaperIcon name="car" size={32} /><span><b>{namaUnit(unit, en)}</b><small>{[unit.pelat ? unit.kendaraan : '', unit.insurer_name].filter(Boolean).join(' · ')}</small></span></p>}
            <fieldset className="mj-isian">
              <legend>{t('Apa yang terjadi?', 'What happened?')}</legend>
              <div className="mj-jenis">
                {B2B_CLAIM_TYPES.map((j, i) => (
                  <button key={j.code} id={i === 0 ? 'klaim-jenis' : undefined} type="button" aria-pressed={isian.jenis === j.code} onClick={() => ubah('jenis', j.code)}>
                    <PaperIcon name={IKON[j.code]} size={34} /><span>{en ? j.en : j.id}</span>
                  </button>
                ))}
              </div>
              {pesan('jenis') && <em className="mj-salah" role="alert">{pesan('jenis')}</em>}
            </fieldset>
            <div className="mj-dua-isian">
              <label className="mj-isian">{t('Tanggal kejadian', 'Date')}
                <input id="klaim-tanggal" type="date" max={todayLocalIso()} min={unit?.mulai ?? undefined} value={isian.tanggal} onChange={(e) => ubah('tanggal', e.target.value)} aria-invalid={!!pesan('tanggal')} />
              </label>
              <label className="mj-isian">{t('Jam (boleh kosong)', 'Time (optional)')}
                <input id="klaim-jam" type="time" value={isian.jam} onChange={(e) => ubah('jam', e.target.value)} />
              </label>
            </div>
            {pesan('tanggal') && <em className="mj-salah" role="alert">{pesan('tanggal')}</em>}
            <label className="mj-isian">{t('Lokasi kejadian', 'Where it happened')}
              <input id="klaim-lokasi" type="text" maxLength={BATAS_KLAIM_B2B.lokasiMaks} value={isian.lokasi} onChange={(e) => ubah('lokasi', e.target.value)} placeholder={t('Contoh: Jl. Gatot Subroto, Jakarta Selatan', 'Example: Jl. Gatot Subroto, South Jakarta')} aria-invalid={!!pesan('lokasi')} />
              {pesan('lokasi') && <em className="mj-salah" role="alert">{pesan('lokasi')}</em>}
            </label>
            <label className="mj-isian"><span className="mj-isian__k">{t('Ceritakan kejadiannya', 'Describe what happened')}<i>{isian.cerita.trim().length}/{BATAS_KLAIM_B2B.ceritaMaks}</i></span>
              <textarea id="klaim-cerita" rows={5} maxLength={BATAS_KLAIM_B2B.ceritaMaks} value={isian.cerita} onChange={(e) => ubah('cerita', e.target.value)} placeholder={t('Siapa yang mengemudi, bagaimana kejadiannya, dan bagian mana yang rusak', 'Who was driving, how it happened, and which parts were damaged')} aria-invalid={!!pesan('cerita')} />
              {pesan('cerita') && <em className="mj-salah" role="alert">{pesan('cerita')}</em>}
            </label>
            <label className="mj-isian">{t('Perkiraan kerugian, Rp (boleh kosong)', 'Estimated loss, Rp (optional)')}
              <input id="klaim-perkiraan" inputMode="numeric" autoComplete="off" value={isian.nilai} onChange={(e) => ubah('nilai', formatRupiahInput(e.target.value))} placeholder="5.000.000" />
              {pesan('perkiraan') && <em className="mj-salah" role="alert">{pesan('perkiraan')}</em>}
            </label>
          </div>
        )}

        {langkah === 2 && (
          <>
            <p>{wajib
              ? t('Foto yang jelas mempercepat keputusan asuransi.', 'Clear photos help the insurer decide faster.')
              : t('Untuk kendaraan yang dicuri, foto surat laporan polisi sudah cukup. Bisa juga menyusul.', 'For a stolen vehicle, a photo of the police report is enough. You can also add it later.')}</p>
            {wajib && (
              <ul className="mj-panduan">
                {[
                  [t('Kerusakan dari dekat', 'Damage up close'), t('bagian yang rusak terlihat penuh', 'the damaged part fills the frame')],
                  [t('Kerusakan dari jauh', 'Damage from afar'), t('terlihat posisinya di kendaraan', 'its place on the vehicle is visible')],
                  [t('Pelat nomor', 'Number plate'), t('terbaca jelas', 'clearly readable')],
                  [t('Lokasi kejadian', 'The scene'), t('bila masih di sana', 'if you are still there')],
                ].map(([a, b]) => <li key={a}><b>{a}</b>, {b}</li>)}
              </ul>
            )}
            <UnggahFoto kumpulan={foto} en={en} judul={t('Ambil atau pilih foto', 'Take or choose photos')} petunjuk={t(`Paling banyak ${BATAS_KLAIM_B2B.fotoMaks} foto`, `Up to ${BATAS_KLAIM_B2B.fotoMaks} photos`)} />
          </>
        )}

        {langkah === 3 && unit && (
          <>
            <Data baris={[
              [t('Unit', 'Unit'), [unit.pelat, unit.kendaraan].filter(Boolean).join(', ') || namaUnit(unit, en)],
              unit.policy_number ? [t('Nomor polis', 'Policy no.'), unit.policy_number] : null,
              [t('Asuransi', 'Insurer'), unit.insurer_name],
              [t('Kejadian', 'Incident'), B2B_CLAIM_TYPES.find((j) => j.code === isian.jenis)?.[en ? 'en' : 'id']],
              [t('Tanggal', 'Date'), `${tanggal(isian.tanggal, en)}${isian.jam ? `, ${isian.jam}` : ''}`],
              [t('Lokasi', 'Location'), isian.lokasi],
              perkiraan ? [t('Perkiraan kerugian', 'Estimated loss'), rupiah(perkiraan)] : null,
            ]} />
            <p className="mj-cerita">{isian.cerita}</p>
            {foto.urls.length > 0 && <ul className="mj-muat-foto">{foto.foto.filter((f) => f.keadaan === 'ok').map((f, i) => <li key={f.kunci}><img src={f.lihat} alt={t(`Foto ${i + 1}`, `Photo ${i + 1}`)} /></li>)}</ul>}
            {gagalFoto > 0 && <p className="mj-catatan">{t(`${gagalFoto} foto gagal terkirim dan tidak ikut dilaporkan.`, `${gagalFoto} photos failed to upload and will not be included.`)}</p>}
            <p><small>{t('Siapkan STNK, SIM pengemudi, dan surat laporan polisi bila ada pihak lain. Asuransi bisa memintanya di klaim ini. Foto juga diperiksa keasliannya secara otomatis.', 'Keep the vehicle registration, the driver\'s licence, and the police report ready if others were involved. The insurer may ask for them on this claim. Photos are also checked automatically.')}</small></p>
            <Galat>{gagal}</Galat>
          </>
        )}
      </div>
    </Lembar>
  );
};

export default LaporKlaim;
