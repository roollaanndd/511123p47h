// Pengaturan pembukuan: rekening, aturan tiap asuransi, tutup bulan, batas
// persetujuan, dan jejak siapa melakukan apa.
import React, { useState } from 'react';
import { Lock, Plus } from 'lucide-react';
import { aturOrang, buatPermintaan, mintaJejak, mintaPengaturan, mintaRingkasan, mintaSaldo, tambahRekening, tutupBulan } from '../../../services/akuntansi/api';
import type { AturanAsuransi, OrangBuku, SaldoAkun, Setelan } from '../../../services/akuntansi/tipe';
import { bolehAtur, bolehSetuju, JEJAK, NAMA_PERAN, NAMA_TINGKAT, TINGKAT_PERAN } from '../../../services/akuntansi/kalimat';
import { geserBulan, hariIniWib, namaBulan, namaTanggal } from '../../../services/akuntansi/periode';
import { Baris, Grup } from '../../shared/meja/Halaman';
import { kapan } from '../../shared/meja/format';
import Lembar from '../../shared/meja/Lembar';
import { Data, Riwayat, Tombol } from '../../shared/meja/Meja';
import { barisKirim, barisKosong, BelumAda, EditorJurnal, IsianUang, kunciBaru, PenyediaMasukUlang, useMuat, useTindakan, useUang } from './bersama';

const persen = (n: number) => (n ? `${(n * 100).toLocaleString('id-ID', { maximumFractionDigits: 2 })}%` : '');
const isiPersen = (n: number) => (n ? String(Number((n * 100).toFixed(4))).replace('.', ',') : '');
const SISA: Record<string, (n: unknown) => string> = {
  bulan_belum_selesai: () => 'Bulannya belum selesai.', bulan_sebelumnya_terbuka: (n) => `Tutup ${namaBulan(String(n))} dulu.`, kejadian: (n) => `${n} transaksi belum bisa dibukukan.`, mutasi: (n) => `${n} mutasi bank belum dicocokkan.`,
  sebelum_buku: () => 'Bulan ini sebelum pembukuan dimulai.', mutasi_belum_dipastikan: (n) => `${n} berkas mutasi belum dipastikan orang kedua.`,
  permintaan: (n) => `${n} permintaan masih menunggu persetujuan.`, rekening_tanpa_mutasi: (n) => `${n} rekening belum punya mutasi sampai akhir bulan.`,
};

const FormRekening: React.FC<{ onSelesai: () => void }> = ({ onSelesai }) => {
  const { sibuk, lakukan } = useTindakan();
  const [nama, setNama] = useState(''), [bank, setBank] = useState('BCA'), [nomor, setNomor] = useState(''), [guna, setGuna] = useState<'TITIPAN' | 'OPERASIONAL'>('TITIPAN');
  return (
    <form className="ku-form" onSubmit={async (e) => { e.preventDefault(); if (await lakukan('rek', () => tambahRekening({ name: nama.trim(), bank_code: bank, number: nomor, purpose: guna }), 'Rekening terdaftar')) onSelesai(); }}>
      <label className="mj-isian">Nama untuk Anda kenali<input value={nama} maxLength={60} onChange={(e) => setNama(e.target.value)} placeholder="Contoh: Titipan premi" /></label>
      <label className="mj-isian">Bank<select value={bank} onChange={(e) => setBank(e.target.value)}>{['BCA', 'MANDIRI', 'BRI', 'BNI', 'CIMB', 'PERMATA', 'DANAMON', 'BSI', 'OCBC'].map((b) => <option key={b}>{b}</option>)}</select></label>
      <label className="mj-isian">Nomor rekening<input inputMode="numeric" autoComplete="off" value={nomor} onChange={(e) => setNomor(e.target.value.replace(/\D/g, '').slice(0, 20))} /><small>Yang disimpan hanya empat angka terakhir, ditambah sidik jarinya untuk mengenali berkas mutasi.</small></label>
      <fieldset className="mj-isian"><legend>Dipakai untuk</legend><div className="mj-keping">{([['TITIPAN', 'Uang premi nasabah'], ['OPERASIONAL', 'Uang SurePath sendiri']] as const).map(([id, l]) => <button key={id} type="button" aria-pressed={guna === id} onClick={() => setGuna(id)}>{l}</button>)}</div></fieldset>
      <Tombol jenis="utama" type="submit" sibuk={sibuk === 'rek'} disabled={nama.trim().length < 3 || nomor.length < 8}>Daftarkan rekening</Tombol>
    </form>
  );
};

const FormAsuransi: React.FC<{ a: AturanAsuransi; onSelesai: () => void }> = ({ a, onSelesai }) => {
  const { sibuk, lakukan } = useTindakan();
  const [kunci] = useState(kunciBaru);
  const [isi, setIsi] = useState({ ...a, pph: isiPersen(a.pph23_rate), ppn: isiPersen(a.vat_rate) });
  // Isian yang tidak terbaca tidak pernah diam-diam menjadi 0 persen.
  const angka = (s: string) => { const n = Number(s.trim().replace(',', '.')); return Number.isFinite(n) && n >= 0 && n <= 20 ? Number((n / 100).toFixed(6)) : null; };
  const salah = angka(isi.pph) === null || angka(isi.ppn) === null;
  const hari = (s: string) => { const n = parseInt(s, 10); return Number.isFinite(n) && n > 0 ? Math.min(n, 180) : null; };
  return (
    <form className="ku-form" onSubmit={async (e) => { e.preventDefault(); if (await lakukan('as', () => buatPermintaan({ kind: 'ATURAN_ASURANSI', date: hariIniWib(), memo: `Aturan ${a.insurer_name}`, client_key: kunci, payload: { insurer_id: a.insurer_id, premium_to: isi.premium_to, commission_mode: isi.commission_mode, ...(isi.remit_days ? { remit_days: isi.remit_days } : {}), ...(isi.commission_days ? { commission_days: isi.commission_days } : {}), pph23_rate: angka(isi.pph), vat_rate: angka(isi.ppn) } }), 'Dikirim untuk disetujui')) onSelesai(); }}>
      <fieldset className="mj-isian"><legend>Premi nasabah dibayar ke</legend><div className="mj-keping">{([['SUREPATH', 'Rekening SurePath'], ['INSURER', 'Langsung ke asuransi']] as const).map(([id, l]) => <button key={id} type="button" aria-pressed={isi.premium_to === id} onClick={() => setIsi({ ...isi, premium_to: id })}>{l}</button>)}</div></fieldset>
      <fieldset className="mj-isian"><legend>Komisi SurePath</legend><div className="mj-keping">{([['TERPISAH', 'Dibayar asuransi terpisah'], ['DIPOTONG', 'Dipotong dari setoran']] as const).map(([id, l]) => <button key={id} type="button" aria-pressed={isi.commission_mode === id} onClick={() => setIsi({ ...isi, commission_mode: id })}>{l}</button>)}</div></fieldset>
      <div className="ku-form__dua">
        <label className="mj-isian">Tenggat setor premi<input inputMode="numeric" value={isi.remit_days ?? ''} onChange={(e) => setIsi({ ...isi, remit_days: hari(e.target.value) })} /><small>Hari setelah polis terbit, sesuai perjanjian</small></label>
        <label className="mj-isian">Tenggat bayar komisi<input inputMode="numeric" value={isi.commission_days ?? ''} onChange={(e) => setIsi({ ...isi, commission_days: hari(e.target.value) })} /><small>Hari setelah polis terbit</small></label>
        <label className="mj-isian">PPh 23 atas komisi, %<input inputMode="decimal" value={isi.pph} onChange={(e) => setIsi({ ...isi, pph: e.target.value })} /><small>Isi sesuai arahan konsultan pajak</small></label>
        <label className="mj-isian">PPN atas komisi, %<input inputMode="decimal" value={isi.ppn} onChange={(e) => setIsi({ ...isi, ppn: e.target.value })} /><small>Isi sesuai arahan konsultan pajak</small></label>
      </div>
      {salah && <div className="mj-galat" role="alert">Persennya diisi angka, paling besar 20.</div>}
      <Tombol jenis="utama" type="submit" disabled={salah} sibuk={sibuk === 'as'}>Kirim untuk disetujui</Tombol>
    </form>
  );
};

const FormSetelan: React.FC<{ s: Setelan; onSelesai: () => void }> = ({ s, onSelesai }) => {
  const { sibuk, lakukan } = useTindakan();
  const [batas, setBatas] = useState<number | null>(s.second_approval_from), [kecil, setKecil] = useState<number | null>(s.direct_bank_limit), [bulanan, setBulanan] = useState<number | null>(s.direct_bank_monthly), [kunci] = useState(kunciBaru);
  const ubah = { ...(bulanan !== null && bulanan !== s.direct_bank_monthly ? { direct_bank_monthly: bulanan } : {}), ...(batas && batas !== s.second_approval_from ? { second_approval_from: batas } : {}), ...(kecil !== null && kecil !== s.direct_bank_limit ? { direct_bank_limit: kecil } : {}) };
  return (
    <div className="ku-form">
      <IsianUang label="Dua penyetuju mulai dari" nilai={batas} onUbah={setBatas} ket="Salah satunya harus Master Admin atau direktur keuangan." />
      <IsianUang label="Batas biaya kecil dari mutasi bank" nilai={kecil} onUbah={setKecil} ket="Per baris. Paling tinggi Rp 1.000.000." />
      <IsianUang label="Jumlahnya paling banyak per bulan" nilai={bulanan} onUbah={setBulanan} ket="Untuk tiap rekening. Lebih dari ini harus disetujui orang lain." />
      <p>Perubahan ini berlaku setelah disetujui orang lain, dengan Master Admin sebagai pengusul atau penyetujunya.</p>
      <Tombol jenis="utama" sibuk={sibuk === 'set'} disabled={!Object.keys(ubah).length} onClick={async () => { if (await lakukan('set', () => buatPermintaan({ kind: 'SETELAN', date: hariIniWib(), memo: 'Ubah batas persetujuan', payload: ubah, client_key: kunci }), 'Dikirim untuk disetujui')) onSelesai(); }}>Kirim untuk disetujui</Tombol>
    </div>
  );
};

const FormTutup: React.FC<{ bulan: string; tingkat: number; onSelesai: () => void }> = ({ bulan, tingkat, onSelesai }) => {
  const { sibuk, lakukan } = useTindakan();
  const [sisa, setSisa] = useState<Record<string, unknown> | null>(null), [alasan, setAlasan] = useState('');
  const keras = !!sisa && ['bulan_belum_selesai', 'bulan_sebelumnya_terbuka', 'sebelum_buku'].some((k) => k in sisa);
  const tutup = async () => { const h = await lakukan('tutup', () => tutupBulan(`${bulan}-01`, alasan.trim() || undefined)); if (!h) return; if (h.closed) onSelesai(); else setSisa(h.blockers ?? {}); };
  return (
    <div className="ku-form">
      <p>Setelah ditutup, tidak ada jurnal baru yang masuk ke {namaBulan(bulan)}. Transaksi yang datang terlambat masuk ke bulan berikutnya. Membukanya lagi butuh persetujuan orang lain.</p>
      {sisa && <div className="mj-kertas" data-tenang=""><h3>Masih ada yang belum selesai</h3><ul className="ku-cek">{Object.entries(sisa).map(([k, v]) => <li key={k}>{SISA[k]?.(v) ?? k}</li>)}</ul></div>}
      {sisa && !keras && bolehAtur(tingkat) && <label className="mj-isian">Alasan tetap menutup<textarea rows={2} maxLength={300} value={alasan} onChange={(e) => setAlasan(e.target.value)} /></label>}
      {!keras && (!sisa || bolehAtur(tingkat)) && <Tombol jenis="utama" sibuk={sibuk === 'tutup'} disabled={!!sisa && alasan.trim().length < 15} onClick={() => void tutup()}>{sisa ? 'Tetap tutup' : `Tutup ${namaBulan(bulan)}`}</Tombol>}
    </div>
  );
};

const FormBuka: React.FC<{ bulan: string; onSelesai: () => void }> = ({ bulan, onSelesai }) => {
  const { sibuk, lakukan } = useTindakan();
  const [alasan, setAlasan] = useState(''), [kunci] = useState(kunciBaru);
  return (
    <div className="ku-form">
      <p>{namaBulan(bulan)} dan semua bulan setelahnya terbuka lagi setelah disetujui orang lain. Sebaiknya hanya bila ada koreksi yang harus masuk ke bulan itu.</p>
      <label className="mj-isian">Alasannya<textarea rows={2} maxLength={300} value={alasan} onChange={(e) => setAlasan(e.target.value)} placeholder="Contoh: faktur November baru diterima" /></label>
      <Tombol jenis="utama" sibuk={sibuk === 'buka'} disabled={alasan.trim().length < 5} onClick={async () => { if (await lakukan('buka', () => buatPermintaan({ kind: 'BUKA_PERIODE', date: hariIniWib(), memo: alasan.trim(), payload: { month: `${bulan}-01` }, client_key: kunci }), 'Dikirim untuk disetujui')) onSelesai(); }}>Kirim untuk disetujui</Tombol>
    </div>
  );
};

/** Posisi semua akun pada hari pertama pembukuan. Dicatat sekali, dari akuntan. */
const FormSaldoAwal: React.FC<{ mulai: string; asuransi: AturanAsuransi[]; onSelesai: () => void }> = ({ mulai, asuransi, onSelesai }) => {
  const m = useMuat<SaldoAkun[]>(() => mintaSaldo(mulai, mulai), mulai);
  const { sibuk, lakukan } = useTindakan();
  const [baris, setBaris] = useState(barisKosong), [kunci] = useState(kunciBaru);
  const isi = barisKirim(baris), seimbang = isi.length >= 2 && isi.reduce((n, b) => n + (b.d ?? 0) - (b.c ?? 0), 0) === 0;
  if (!m.data) return <BelumAda m={m} label="Memuat akun" baris={3} />;
  return (
    <div className="ku-form">
      <p>Isi posisi per {namaTanggal(mulai)} dari akuntan Anda: saldo tiap rekening, utang, piutang, dan modal. Laba tahun-tahun lalu masuk ke Laba ditahan.</p>
      <EditorJurnal akun={m.data.filter((a) => a.active && ['ASET', 'KEWAJIBAN', 'EKUITAS'].includes(a.kind))} baris={baris} onUbah={setBaris} asuransi={asuransi.map((a) => ({ id: a.insurer_id, nama: a.insurer_name }))} batas={100} />
      <Tombol jenis="utama" sibuk={sibuk === 'awal'} disabled={!seimbang} onClick={async () => { if (await lakukan('awal', () => buatPermintaan({ kind: 'SALDO_AWAL', date: mulai, memo: `Saldo awal ${namaTanggal(mulai)}`, payload: { lines: isi }, client_key: kunci }), 'Dikirim untuk disetujui')) onSelesai(); }}>Kirim untuk disetujui</Tombol>
    </div>
  );
};

const FormOrang: React.FC<{ o: OrangBuku; onSelesai: () => void }> = ({ o, onSelesai }) => {
  const { sibuk, lakukan } = useTindakan();
  const pilihan = TINGKAT_PERAN[o.role] ?? ['LIHAT' as const];
  const [tingkat, setTingkat] = useState(o.active && o.level && pilihan.includes(o.level) ? o.level : pilihan[Math.min(1, pilihan.length - 1)]);
  const simpan = async (aktif: boolean) => { if (await lakukan(aktif ? 'simpan' : 'cabut', () => aturOrang(o.user_id, tingkat, aktif).then(() => true), aktif ? `Akses ${o.name} tersimpan` : `Akses ${o.name} dicabut`)) onSelesai(); };
  return (
    <div className="ku-form">
      <p>{NAMA_PERAN[o.role] ?? 'Admin'}. Pastikan Anda mengenal orangnya, karena akses ini menyentuh uang perusahaan.</p>
      <fieldset className="mj-isian"><legend>Yang boleh dilakukan</legend><div className="mj-keping">{pilihan.map((t) => <button key={t} type="button" aria-pressed={tingkat === t} onClick={() => setTingkat(t)}>{NAMA_TINGKAT[t]}</button>)}</div></fieldset>
      <div className="mj-aksi"><Tombol jenis="utama" sibuk={sibuk === 'simpan'} onClick={() => void simpan(true)}>Simpan</Tombol>{o.active && <Tombol sibuk={sibuk === 'cabut'} onClick={() => void simpan(false)}>Cabut aksesnya</Tombol>}</div>
    </div>
  );
};

const LANGKAH_JEJAK = 50;
const LembarJejak: React.FC<{ buka: boolean; onTutup: () => void }> = ({ buka, onTutup }) => {
  const [batas, setBatas] = useState(LANGKAH_JEJAK);
  const m = useMuat(() => (buka ? mintaJejak(batas) : Promise.resolve({ total: 0, rows: [] })), buka ? `buka${batas}` : 'tutup');
  return (
    <Lembar buka={buka} onTutup={onTutup} judul="Jejak pembukuan" labelTutup="Tutup">
      {!m.data ? <BelumAda m={m} label="Memuat jejak" baris={5} /> : <Riwayat kosong="Belum ada kegiatan." kejadian={m.data.rows.map((a) => ({ id: String(a.no), siapa: a.name ?? 'Sistem', apa: `${JEJAK[a.action] ?? 'Kegiatan pembukuan'}${a.target ? `, ${/^\d{4}-\d{2}$/.test(a.target) ? namaBulan(a.target) : a.target}` : ''}`, kapan: kapan(a.at) }))} />}
      {m.data && m.data.total > m.data.rows.length && batas < 500 && <Tombol sibuk={m.memuat} onClick={() => setBatas((n) => Math.min(500, n + LANGKAH_JEJAK))}>Tampilkan lebih banyak dari {m.data.total.toLocaleString('id-ID')}</Tombol>}
    </Lembar>
  );
};

const Isi: React.FC = () => {
  const uang = useUang();
  const m = useMuat(async () => { const [r, p] = await Promise.all([mintaRingkasan(), mintaPengaturan()]); return { r, p }; }, 'pengaturan');
  const [buka, setBuka] = useState<{ jenis: 'rekening' | 'setelan' | 'tutup' | 'buka' | 'awal' | 'jejak' } | { jenis: 'asuransi'; a: AturanAsuransi } | { jenis: 'orang'; o: OrangBuku } | null>(null);
  if (!m.data) return <div className="mj-wadah mj-hal"><BelumAda m={m} label="Memuat pengaturan" /></div>;
  const { r, p } = m.data, s = r.settings, selesai = () => { setBuka(null); void m.ulang(); };
  const tutupSampai = r.closed_until?.slice(0, 7) ?? null, berikut = tutupSampai ? geserBulan(tutupSampai, 1) : s.books_start.slice(0, 7);
  const bisaTutup = berikut < r.today.slice(0, 7), setuju = bolehSetuju(r.level), atur = bolehAtur(r.level), utama = r.role === 'MASTER_ADMIN';
  const adaSaldoAwal = Object.values(r.balances).some((n) => n !== 0);
  return (
    <div className="mj-wadah mj-hal">
      <div className="mj-kolom" data-kolom="rata">
        <div className="mj-tumpuk">
          <Grup judul="Rekening bank" alat={atur && <Tombol kecil onClick={() => setBuka({ jenis: 'rekening' })}><Plus size={16} aria-hidden />Tambah</Tombol>}>
            {r.banks.length ? r.banks.map((b) => <Baris key={b.id} ikon="bank" judul={b.name} ket={`${b.bank_code} berakhiran ${b.last4}, ${b.purpose === 'TITIPAN' ? 'uang premi nasabah' : 'uang SurePath sendiri'}`} kanan={b.balance === null ? undefined : uang.ringkas(b.balance)} />) : <p className="mj-sepi">Belum ada rekening.</p>}
          </Grup>
          <Grup judul="Aturan tiap asuransi">
            {p.insurers.map((a) => <Baris key={a.insurer_id} ikon="endorsements" judul={a.insurer_name} ket={[a.premium_to === 'INSURER' ? 'Premi langsung ke asuransi' : 'Premi lewat SurePath', a.commission_mode === 'DIPOTONG' ? 'komisi dipotong dari setoran' : 'komisi dibayar terpisah', persen(a.pph23_rate) && `PPh ${persen(a.pph23_rate)}`, persen(a.vat_rate) && `PPN ${persen(a.vat_rate)}`].filter(Boolean).join(', ')} status={a.remit_days ? `Setor ${a.remit_days} hari` : 'Tenggat belum diisi'} nada={a.remit_days ? undefined : 'emas'} onBuka={r.level >= 2 ? () => setBuka({ jenis: 'asuransi', a }) : undefined} />)}
          </Grup>
        </div>
        <div className="mj-tumpuk">
          <Grup judul="Yang boleh menyentuh buku">
            {p.people.map((o) => <Baris key={o.user_id} ikon="profile" judul={o.name} ket={NAMA_PERAN[o.role] ?? 'Admin'} status={o.role === 'MASTER_ADMIN' ? 'Penyetuju senior' : o.active && o.level ? NAMA_TINGKAT[o.level] : 'Tidak punya akses'} nada={o.effective ? 'ok' : undefined} onBuka={utama && o.role !== 'MASTER_ADMIN' ? () => setBuka({ jenis: 'orang', o }) : undefined} />)}
          </Grup>
          {!adaSaldoAwal && r.level >= 2 && <section className="mj-lbr"><header><div><h2>Saldo awal</h2><p>Posisi keuangan per {namaTanggal(s.books_start)}, dari akuntan Anda</p></div><Tombol kecil onClick={() => setBuka({ jenis: 'awal' })}>Isi</Tombol></header></section>}
          <section className="mj-lbr"><header><div><h2>Tutup bulan</h2><p>{tutupSampai ? `Sudah ditutup sampai ${namaBulan(tutupSampai)}` : `Pembukuan dimulai ${namaTanggal(s.books_start)}`}</p></div>{setuju && bisaTutup && <Tombol kecil onClick={() => setBuka({ jenis: 'tutup' })}><Lock size={16} aria-hidden />Tutup {namaBulan(berikut).split(' ')[0]}</Tombol>}</header>{tutupSampai && r.level >= 2 && <div className="mj-aksi"><Tombol kecil onClick={() => setBuka({ jenis: 'buka' })}>Buka lagi {namaBulan(tutupSampai).split(' ')[0]}</Tombol></div>}</section>
          <section className="mj-lbr"><header><div><h2>Persetujuan</h2></div><Tombol kecil onClick={() => setBuka({ jenis: 'setelan' })}>Ubah</Tombol></header><Data baris={[['Dua penyetuju mulai dari', uang.penuh(s.second_approval_from)], ['Biaya bank tanpa persetujuan', `Sampai ${uang.penuh(s.direct_bank_limit)}`], ['Jumlahnya sebulan', `Paling banyak ${uang.penuh(s.direct_bank_monthly)}`], ['Pencatat menyetujui sendiri', 'Tidak pernah bisa']]} /></section>
          {setuju && <section className="mj-lbr"><header><div><h2>Jejak</h2><p>Siapa melakukan apa. Tidak bisa diubah atau dihapus.</p></div><Tombol kecil onClick={() => setBuka({ jenis: 'jejak' })}>Lihat</Tombol></header></section>}
        </div>
      </div>
      <LembarJejak buka={buka?.jenis === 'jejak'} onTutup={() => setBuka(null)} />
      <Lembar buka={!!buka && buka.jenis !== 'jejak'} onTutup={() => setBuka(null)} judul={buka?.jenis === 'orang' ? buka.o.name : buka?.jenis === 'awal' ? 'Saldo awal' : buka?.jenis === 'buka' ? `Buka lagi ${tutupSampai ? namaBulan(tutupSampai) : ''}` : buka?.jenis === 'rekening' ? 'Tambah rekening' : buka?.jenis === 'asuransi' ? buka.a.insurer_name : buka?.jenis === 'tutup' ? `Tutup ${namaBulan(berikut)}` : 'Batas persetujuan'} labelTutup="Tutup">
        {buka?.jenis === 'rekening' && <FormRekening onSelesai={selesai} />}
        {buka?.jenis === 'asuransi' && <FormAsuransi a={buka.a} onSelesai={selesai} />}
        {buka?.jenis === 'setelan' && <FormSetelan s={s} onSelesai={selesai} />}
        {buka?.jenis === 'tutup' && <FormTutup bulan={berikut} tingkat={r.level} onSelesai={selesai} />}
        {buka?.jenis === 'buka' && tutupSampai && <FormBuka bulan={tutupSampai} onSelesai={selesai} />}
        {buka?.jenis === 'awal' && <FormSaldoAwal mulai={s.books_start} asuransi={p.insurers} onSelesai={selesai} />}
        {buka?.jenis === 'orang' && <FormOrang o={buka.o} onSelesai={selesai} />}
      </Lembar>
    </div>
  );
};
const PengaturanPembukuan: React.FC = () => <PenyediaMasukUlang><Isi /></PenyediaMasukUlang>;
export default PengaturanPembukuan;
