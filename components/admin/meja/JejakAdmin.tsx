// Jejak aktivitas Admin (v2.107.0): satu jejak untuk email keluar, pengajuan,
// uang, akses, pengaturan, dan data yang dibuka atau diunduh. Dicari dengan
// nomor order, nama mitra, asuransi, atau alamat email. Catatannya hanya bisa
// ditambah; layar ini hanya membaca.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDownUp, RefreshCw, X } from 'lucide-react';
import { kalimatGalat, mintaJejak } from '../../../services/adminBerkas';
import {
  ambilTitipan, gabungEmail, jam, jamLengkap, kalimatJejak, keteranganBaris, lewatMana, nadaJejak, namaStatus, pelaku, perHari, perubahan, SARING_JEJAK, SASARAN, sasaranDari,
  type BarisJejak, type HalamanJejak, type JenisJejak, type JenisSasaran, type KejadianJejak, type RingkasanJejak, type SaringJejak, type SasaranJejak,
} from '../../../services/jejak';
import { namaPeran } from '../../../lib/namaAdmin';
import { AngkaRingkas, Baris, GagalSegar, Grup, Kerangka, KotakCari, Kosong, SaringKeping } from '../../shared/meja/Halaman';
import type { PaperIconName } from '../../shared/meja/ikon';
import Lembar from '../../shared/meja/Lembar';
import { Data, Riwayat, Seksi, Tombol } from '../../shared/meja/Meja';
import { tanggalJam } from '../../shared/meja/format';
import ActivityLogView from '../ActivityLogView';

const IKON: Record<JenisJejak, PaperIconName> = {
  EMAIL: 'share', PENGAJUAN: 'document', UANG: 'wallet', AKSES: 'lock', PENGATURAN: 'settings', EKSPOR: 'download', BACA: 'help', SISTEM: 'history',
};
const IKON_SASARAN: Record<JenisSasaran, PaperIconName> = { order: 'policy', b2b: 'bag', mitra: 'network', asuransi: 'bank', email: 'share', pengguna: 'profile' };
const ikonKejadian = (k: KejadianJejak): PaperIconName => (/^document_/.test(k.event) && k.kind !== 'BACA' ? 'camera' : k.event === 'policy_issued' ? 'policy' : IKON[k.kind]);

type Tampilan = 'kejadian' | 'pengguna';
interface Cari { kata: string; sasaran: SasaranJejak | null; jenis: SaringJejak }

const JejakAdmin: React.FC = () => {
  const [tampilan, setTampilan] = useState<Tampilan>('kejadian');
  const [ketik, setKetik] = useState('');
  const [cari, setCari] = useState<Cari>(() => ({ kata: '', sasaran: ambilTitipan(), jenis: 'SEMUA' }));
  const [isi, setIsi] = useState<HalamanJejak | null>(null);
  const [angka, setAngka] = useState<RingkasanJejak | null>(null);
  const [gagal, setGagal] = useState('');
  const [sibuk, setSibuk] = useState(true);
  const [terbalik, setTerbalik] = useState(false);
  const [pilih, setPilih] = useState<BarisJejak | null>(null);
  const [buka, setBuka] = useState(false);
  const permintaan = useRef(0);

  const muat = useCallback(async (c: Cari, sebelum?: number) => {
    const nomor = ++permintaan.current;
    setSibuk(true);
    try {
      const h = await mintaJejak({ q: c.sasaran ? '' : c.kata, sasaran: c.sasaran, jenis: c.jenis, sebelum });
      if (nomor !== permintaan.current) return;
      // Satu order dibaca seperti cerita: dari awal, selama semuanya sudah tampil.
      if (!sebelum) setTerbalik(!!h.focus && !h.more);
      setIsi((lama) => (sebelum && lama ? { ...h, rows: [...lama.rows, ...h.rows] } : h));
      if (h.summary) setAngka(h.summary);
      setGagal('');
    } catch (e) {
      if (nomor !== permintaan.current) return;
      setGagal(kalimatGalat(e, 'Periksa koneksi internet Anda, lalu coba lagi.'));
    }
    setSibuk(false);
  }, []);
  useEffect(() => { void muat(cari); }, [muat, cari]);
  // Yang diketik baru dicari setelah jari berhenti sebentar.
  useEffect(() => {
    const kata = ketik.trim();
    if (kata === cari.kata || (kata.length > 0 && kata.length < 3)) return;
    const t = window.setTimeout(() => setCari((c) => ({ ...c, kata, sasaran: null })), 350);
    return () => window.clearTimeout(t);
  }, [ketik, cari.kata]);

  const telusuri = (s: SasaranJejak) => { setBuka(false); setKetik(''); setCari({ kata: '', sasaran: s, jenis: 'SEMUA' }); window.scrollTo({ top: 0 }); };
  const semula = () => { setKetik(''); setCari({ kata: '', sasaran: null, jenis: 'SEMUA' }); };

  const fokus = isi?.focus ?? cari.sasaran;
  const rows = useMemo(() => {
    const r = gabungEmail(isi?.rows ?? []);
    return terbalik ? [...r].reverse() : r;
  }, [isi, terbalik]);
  const kelompok = useMemo(() => perHari(rows), [rows]);

  const kepala = (
    <div className="mj-saring-alat">
      <div className="mj-srg mj-rentang" role="group" aria-label="Tampilan jejak">
        <button type="button" aria-pressed={tampilan === 'kejadian'} onClick={() => setTampilan('kejadian')}>Kejadian</button>
        <button type="button" aria-pressed={tampilan === 'pengguna'} onClick={() => setTampilan('pengguna')}>Per pengguna</button>
      </div>
      {tampilan === 'kejadian' && (
        <div className="mj-kepala__alat">
          <button type="button" className="mj-bulat" onClick={() => void muat(cari)} disabled={sibuk} aria-label="Perbarui"><RefreshCw size={18} className={sibuk ? 'mj-putar' : ''} aria-hidden /></button>
        </div>
      )}
    </div>
  );
  if (tampilan === 'pengguna') return <><div className="mj-wadah mj-hal">{kepala}</div><ActivityLogView /></>;

  const segel = angka?.seal;
  return (
    <div className="mj-wadah mj-hal">
      {kepala}
      <KotakCari nilai={ketik} onUbah={setKetik} petunjuk="Nomor order, mitra, asuransi, atau email" labelHapus="Hapus pencarian" />
      {gagal && isi && <GagalSegar isi="Jejak terbaru belum bisa dimuat. Yang tampil adalah data terakhir." label="Coba lagi" onUlang={() => void muat(cari)} />}
      {!isi ? (
        gagal && !sibuk
          ? <Grup><Kosong gagal ikon="history" judul="Jejak belum bisa dimuat" isi={gagal} tombol={{ label: 'Coba lagi', onPilih: () => void muat(cari), utama: true }} /></Grup>
          : <Kerangka angka baris={6} label="Memuat jejak aktivitas" />
      ) : (
        <>
          {!fokus && !cari.kata && angka && (
            <AngkaRingkas label="Ringkasan jejak" angka={[
              { id: 'hari', label: 'Kejadian hari ini', nilai: angka.today.toLocaleString('id-ID') },
              { id: 'email', label: 'Email tidak sampai', nilai: String(angka.email_failed), ket: '7 hari terakhir', nada: angka.email_failed ? 'merah' : undefined },
              { id: 'segel', label: 'Keutuhan catatan', nilai: segel?.intact ? 'Utuh' : 'Perlu dicek', nada: segel?.intact ? 'ok' : 'merah', ket: segel?.checked_at ? `Dicek ${tanggalJam(segel.checked_at)}` : 'Belum pernah dicek' },
            ]} />
          )}
          {fokus && (
            <section className="mj-lbr mj-jejak" aria-label={`Jejak ${fokus.title}`}>
              <header>
                <div><p>{SASARAN[fokus.type]}</p><h2>{fokus.title}</h2>{fokus.note && <p>{fokus.note}</p>}</div>
                <button type="button" className="mj-bulat" onClick={semula} aria-label="Kembali ke semua jejak"><X size={18} aria-hidden /></button>
              </header>
              <div className="mj-aksi"><Tombol kecil onClick={() => setTerbalik((v) => !v)}><ArrowDownUp size={16} aria-hidden /> {terbalik ? 'Urutkan dari yang terbaru' : 'Urutkan dari awal'}</Tombol></div>
            </section>
          )}
          {!fokus && isi.choices.length > 0 && (
            <Grup judul="Yang cocok" hitung={isi.choices.length}>
              {isi.choices.map((s) => <Baris key={`${s.type}-${s.id}`} ikon={IKON_SASARAN[s.type]} judul={s.title} ket={s.note ?? undefined} status={SASARAN[s.type]} onBuka={() => telusuri(s)} />)}
            </Grup>
          )}
          <SaringKeping<SaringJejak> label="Saring jenis kejadian" nilai={cari.jenis} semua="SEMUA" onPilih={(jenis) => setCari((c) => ({ ...c, jenis }))} pilihan={SARING_JEJAK} />
          {kelompok.map((h) => (
            <Grup key={h.hari} judul={h.hari} hitung={h.isi.length}>
              {h.isi.map((b) => (
                <Baris
                  key={b.k.id} ikon={ikonKejadian(b.k)} judul={kalimatJejak(b.k)}
                  ket={[keteranganBaris(b.k), !fokus && b.k.order_number].filter(Boolean).join(', ')}
                  kanan={jam(b.k.at)} status={tanda(b.k)} nada={nadaJejak(b.k)} onBuka={() => { setPilih(b); setBuka(true); }}
                />
              ))}
            </Grup>
          ))}
          {!rows.length && (
            <Grup><Kosong ikon="history" judul={cari.kata ? `Tidak ada jejak untuk "${cari.kata}"` : 'Belum ada kejadian di sini'} isi={cari.kata ? 'Coba nomor order lengkap, nama mitra, atau alamat email.' : undefined} tombol={cari.kata || fokus || cari.jenis !== 'SEMUA' ? { label: 'Tampilkan semua', onPilih: semula } : undefined} /></Grup>
          )}
          {isi.more && <Tombol sibuk={sibuk} onClick={() => void muat(cari, isi.rows[isi.rows.length - 1]?.id)}>Tampilkan yang lebih lama</Tombol>}
          <p className="mj-hal__catatan">Catatan hanya bisa ditambah, tidak bisa diubah atau dihapus dari aplikasi. Kata sandi, kode, isi dokumen, serta nomor KTP, NPWP, dan rekening tidak pernah dicatat.</p>
        </>
      )}
      <Lembar buka={buka} onTutup={() => setBuka(false)} judul={pilih ? kalimatJejak(pilih.k) : ''} labelTutup="Tutup" sisi>
        {pilih && <Rincian b={pilih} segel={segel?.sealed_at ?? null} onTelusuri={fokus ? undefined : telusuri} />}
      </Lembar>
    </div>
  );
};

const tanda = (k: KejadianJejak): string | undefined => {
  if (/^db/.test(k.source) && k.kind !== 'SISTEM') return 'Langsung di database';
  if (k.kind === 'EMAIL') return { email_delivered: 'Sampai', email_sent: 'Terkirim', email_requested: 'Diserahkan', email_delayed: 'Tertunda', email_scheduled: 'Dijadwalkan', email_skipped: 'Tidak dikirim' }[k.event] ?? 'Tidak sampai';
  return typeof k.after?.status === 'string' ? namaStatus(k.after.status, k.kind) : undefined;
};

const Rincian: React.FC<{ b: BarisJejak; segel: string | null; onTelusuri?: (s: SasaranJejak) => void }> = ({ b: { k, langkah }, segel, onTelusuri }) => {
  const ubah = perubahan(k);
  const sasaran = sasaranDari(k);
  return (
    <>
      <Data baris={[
        ['Waktu', jamLengkap(k.at)],
        ['Pelaku', pelaku(k)],
        k.actor.role && k.actor.name ? ['Peran', namaPeran(k.actor.role)] : null,
        ['Order', k.order_number],
        ['Email', k.email],
        ['Lewat', lewatMana(k.source)],
      ]} />
      {k.detail && <Seksi judul="Keterangan"><p className="mj-jejak__ket">{k.detail}</p></Seksi>}
      {ubah.length > 0 && (
        <Seksi judul={k.before ? 'Yang berubah' : 'Yang dicatat'}>
          <Data baris={ubah.map((u): [string, React.ReactNode] => [u.nama, u.dari === null ? u.ke : <><s>{u.dari}</s> {u.ke}</>])} />
        </Seksi>
      )}
      {langkah.length > 1 && (
        <Seksi judul="Perjalanan email"><Riwayat kosong="" kejadian={langkah.map((l) => ({ id: String(l.id), siapa: tanda(l) ?? '', apa: '', kapan: jamLengkap(l.at) }))} /></Seksi>
      )}
      {onTelusuri && sasaran && <div className="mj-aksi"><Tombol jenis="utama" onClick={() => onTelusuri(sasaran)}>{sasaran.type === 'email' ? 'Lihat semua email ke alamat ini' : `Lihat seluruh jejak ${{ order: 'order ini', b2b: 'order korporat ini', mitra: 'mitra ini', asuransi: 'asuransi ini', pengguna: 'pengguna ini' }[sasaran.type]}`}</Tombol></div>}
      <p className="mj-hal__catatan">{k.sealed ? `Catatan nomor ${k.id.toLocaleString('id-ID')}, sudah disegel.` : `Catatan nomor ${k.id.toLocaleString('id-ID')}, disegel pada putaran berikutnya${segel ? ` (terakhir ${tanggalJam(segel)})` : ''}.`}</p>
    </>
  );
};

export default JejakAdmin;
