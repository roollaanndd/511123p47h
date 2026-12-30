// Log pendaftaran Admin (v2.99.0): sampai langkah mana calon mitra mendaftar di
// Apps Mitra, dan kenapa ditolak. Yang tercatat hanya langkah, cara masuk,
// alasan, jenis perangkat, dan jam. Orang yang belum masuk tampil sebagai kode
// acak, dan catatannya hilang sendiri setelah 90 hari.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { kalimatGalat, mintaLogPendaftaran } from '../../../services/adminBerkas';
import {
  alasanDitolak, CARA, corongPendaftaran, kalimatKejadian, PERANGKAT, RENTANG_LOG, susunKunjungan, tahapTersendat,
  type Kunjungan, type LogPendaftaran, type RentangLog,
} from '../../../services/logPendaftaran';
import { AngkaRingkas, Baris, BatangNama, GagalSegar, Grup, Kerangka, Kosong, SaringKeping, type BarisIsi } from '../../shared/meja/Halaman';
import Lembar from '../../shared/meja/Lembar';
import { Data, Riwayat, Tombol } from '../../shared/meja/Meja';
import { kapan, tanggalJam } from '../../shared/meja/format';

type Saring = 'semua' | Kunjungan['hasil'];
const NADA: Record<Kunjungan['hasil'], BarisIsi['nada']> = { sampai: 'ok', tolak: 'merah', berhenti: 'emas', jalan: undefined };
const LANGKAH = 20;

const LogPendaftaranAdmin: React.FC = () => {
  const [rentang, setRentang] = useState<RentangLog>(30);
  const [isi, setIsi] = useState<{ log: LogPendaftaran; pada: number; rentang: RentangLog } | null>(null);
  const [gagal, setGagal] = useState('');
  const [sibuk, setSibuk] = useState(true);
  const [saring, setSaring] = useState<Saring>('semua');
  const [batas, setBatas] = useState(LANGKAH);
  const [pilih, setPilih] = useState<Kunjungan | null>(null);
  const [buka, setBuka] = useState(false);
  const permintaan = useRef(0);

  const muat = useCallback(async (hari: RentangLog) => {
    const nomor = ++permintaan.current;
    setSibuk(true);
    try {
      const log = await mintaLogPendaftaran(hari);
      // Rentang diganti selagi memuat: jawaban yang lama tidak dipakai.
      if (nomor !== permintaan.current) return;
      setIsi({ log, pada: Date.now(), rentang: hari });
      setGagal('');
    } catch (e) {
      if (nomor !== permintaan.current) return;
      setGagal(kalimatGalat(e, 'Periksa koneksi internet Anda, lalu coba lagi.'));
    }
    setSibuk(false);
  }, []);
  useEffect(() => { void muat(rentang); }, [muat, rentang]);

  const kunjungan = useMemo(() => (isi ? susunKunjungan(isi.log, isi.pada) : []), [isi]);
  const corong = useMemo(() => corongPendaftaran(kunjungan), [kunjungan]);
  const alasan = useMemo(() => alasanDitolak(kunjungan), [kunjungan]);
  const terlihat = useMemo(() => kunjungan.filter((k) => saring === 'semua' || k.hasil === saring), [kunjungan, saring]);
  const hitung = (h: Kunjungan['hasil']) => kunjungan.filter((k) => k.hasil === h).length;
  const ditolak = kunjungan.filter((k) => k.alasan.length > 0).length;
  const tersendat = tahapTersendat(corong);

  const kepala = (
    <div className="mj-saring-alat">
      <div className="mj-srg mj-rentang" role="group" aria-label="Rentang waktu">
        {RENTANG_LOG.map((r) => <button key={r.id} type="button" aria-pressed={rentang === r.id} onClick={() => { setRentang(r.id); setBatas(LANGKAH); }}>{r.label}</button>)}
      </div>
      <div className="mj-kepala__alat">
        <button type="button" className="mj-bulat" onClick={() => void muat(rentang)} disabled={sibuk} aria-label="Perbarui"><RefreshCw size={18} className={sibuk ? 'mj-putar' : ''} aria-hidden /></button>
      </div>
    </div>
  );

  if (!isi) {
    return (
      <div className="mj-wadah mj-hal">
        {gagal && !sibuk
          ? <Grup><Kosong gagal ikon="clients" judul="Log pendaftaran belum bisa dimuat" isi={gagal} tombol={{ label: 'Coba lagi', onPilih: () => void muat(rentang), utama: true }} /></Grup>
          : <Kerangka angka baris={4} label="Memuat log pendaftaran" />}
      </div>
    );
  }
  const rentangIsi = RENTANG_LOG.find((r) => r.id === isi.rentang)!.label;
  return (
    <div className="mj-wadah mj-hal">
      {kepala}
      {gagal && <GagalSegar isi="Data terbaru belum bisa dimuat. Yang tampil adalah data terakhir." label="Coba lagi" onUlang={() => void muat(rentang)} />}
      {!kunjungan.length ? (
        <Grup><Kosong ikon="clients" judul={`Belum ada catatan dalam ${rentangIsi} terakhir`} isi="Catatan muncul begitu ada yang membuka halaman masuk Agent App." /></Grup>
      ) : (
        <>
          <AngkaRingkas label="Ringkasan log pendaftaran" angka={[
            { id: 'baru', label: 'Calon mitra baru', nilai: String(corong[0].jumlah), ket: `${rentangIsi} terakhir` },
            { id: 'sampai', label: 'Sampai di Beranda', nilai: String(corong[3].jumlah), ket: `${corong[3].persen}% dari calon mitra baru`, nada: corong[3].jumlah ? 'ok' : undefined },
            { id: 'tolak', label: 'Pernah ditolak', nilai: String(ditolak), ket: 'Termasuk mitra lama', nada: ditolak ? 'merah' : undefined },
          ]} />
          <div className="mj-kolom" data-kolom={alasan.length ? 'rata' : undefined}>
            <section className="mj-lbr" aria-labelledby="log-langkah">
              <header><div><h2 id="log-langkah">Sampai langkah mana</h2><p>{tersendat || 'Mitra yang sudah punya akun tidak dihitung.'}</p></div></header>
              <BatangNama puncak={corong[0].jumlah} isi={corong.map((c, i) => ({ id: String(i), nama: c.nama, nilai: c.jumlah, teks: i ? `${c.jumlah} (${c.persen}%)` : String(c.jumlah) }))} />
            </section>
            {alasan.length > 0 && (
              <section className="mj-lbr" aria-labelledby="log-alasan">
                <header><div><h2 id="log-alasan">Kenapa ditolak</h2><p>Satu orang dihitung sekali untuk tiap alasan.</p></div></header>
                <BatangNama isi={alasan.map((a) => ({ id: a.id, nama: a.nama, nilai: a.jumlah, teks: `${a.jumlah} orang`, nada: 'merah' }))} />
              </section>
            )}
          </div>
          <SaringKeping<Saring>
            label="Saring kunjungan" nilai={saring} semua="semua" onPilih={(s) => { setSaring(s); setBatas(LANGKAH); }}
            pilihan={[
              { id: 'semua', label: 'Semua' }, { id: 'tolak', label: 'Ditolak', hitung: hitung('tolak') }, { id: 'berhenti', label: 'Berhenti', hitung: hitung('berhenti') },
              { id: 'sampai', label: 'Sampai di Beranda', hitung: hitung('sampai') }, { id: 'jalan', label: 'Sedang berjalan', hitung: hitung('jalan') },
            ]}
          />
          <Grup judul="Kunjungan terbaru" hitung={terlihat.length}>
            {terlihat.slice(0, batas).map((k) => (
              <Baris
                key={k.id} ikon={k.dikenal ? 'profile' : 'phone'} judul={k.nama}
                ket={[k.cara && CARA[k.cara], PERANGKAT[k.perangkat], kapan(k.akhir, false, isi.pada)].filter(Boolean).join(', ')}
                status={k.kalimat} nada={NADA[k.hasil]} onBuka={() => { setPilih(k); setBuka(true); }}
              />
            ))}
            {!terlihat.length && <Kosong ikon="document" judul="Tidak ada kunjungan di saringan ini" tombol={{ label: 'Tampilkan semua', onPilih: () => setSaring('semua') }} />}
          </Grup>
          {terlihat.length > batas && <Tombol onClick={() => setBatas((n) => n + LANGKAH)}>Tampilkan lebih banyak</Tombol>}
        </>
      )}
      {!isi.log.full && <p className="mj-hal__catatan">Catatannya sangat banyak, jadi yang dihitung hanya 5.000 catatan terbaru.</p>}
      <p className="mj-hal__catatan">Kata sandi, kode, email, nomor HP, dan NIK yang diketik tidak dicatat. Orang yang belum masuk tampil sebagai kode acak. Catatan dihapus setelah 90 hari.</p>
      <Lembar buka={buka} onTutup={() => setBuka(false)} judul={pilih?.nama ?? ''} labelTutup="Tutup" sisi>
        {pilih && (
          <>
            <Data baris={[
              ['Hasil', pilih.kalimat], ['Akun', pilih.dikenal ? (pilih.lama ? 'Mitra lama' : 'Mitra baru') : 'Belum masuk'],
              ['Perangkat', PERANGKAT[pilih.perangkat]], ['Versi aplikasi', pilih.versi], ['Mulai', tanggalJam(pilih.mulai)],
            ]} />
            <Riwayat kosong="Belum ada langkah" kejadian={pilih.kejadian.map((k, i) => ({ id: String(i), siapa: kalimatKejadian(k), apa: '', kapan: tanggalJam(k.at) }))} />
          </>
        )}
      </Lembar>
    </div>
  );
};

export default LogPendaftaranAdmin;
