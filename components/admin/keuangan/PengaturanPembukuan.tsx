// Pengaturan pembukuan: rekening, aturan tiap asuransi, tutup bulan, batas
// persetujuan, dan jejak siapa melakukan apa.
import React, { useState } from 'react';
import { Lock, Plus } from 'lucide-react';
import { buatPermintaan, mintaPengaturan, mintaRingkasan, simpanAturanAsuransi, tambahRekening, tutupBulan } from '../../../services/akuntansi/api';
import type { AturanAsuransi, Setelan } from '../../../services/akuntansi/tipe';
import { JEJAK } from '../../../services/akuntansi/kalimat';
import { geserBulan, hariIniWib, namaBulan, namaTanggal } from '../../../services/akuntansi/periode';
import { Baris, Grup } from '../../shared/meja/Halaman';
import { kapan } from '../../shared/meja/format';
import Lembar from '../../shared/meja/Lembar';
import { Data, Riwayat, Tombol } from '../../shared/meja/Meja';
import { BelumAda, IsianUang, kunciBaru, PenyediaMasukUlang, useMuat, useTindakan, useUang } from './bersama';

const persen = (n: number) => (n ? `${(n * 100).toLocaleString('id-ID', { maximumFractionDigits: 2 })}%` : '');
const SENIOR = ['MASTER_ADMIN', 'FINANCE_DIRECTOR'];
const SISA: Record<string, (n: unknown) => string> = {
  bulan_belum_selesai: () => 'Bulannya belum selesai.', bulan_sebelumnya_terbuka: (n) => `Tutup ${namaBulan(String(n))} dulu.`, kejadian: (n) => `${n} transaksi belum bisa dibukukan.`, mutasi: (n) => `${n} mutasi bank belum dicocokkan.`,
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
  const [isi, setIsi] = useState({ ...a, pph: a.pph23_rate ? String(a.pph23_rate * 100).replace('.', ',') : '', ppn: a.vat_rate ? String(a.vat_rate * 100).replace('.', ',') : '' });
  const angka = (s: string) => { const n = Number(s.replace(',', '.')); return Number.isFinite(n) && n >= 0 && n <= 20 ? n / 100 : 0; };
  const hari = (s: string) => { const n = parseInt(s, 10); return Number.isFinite(n) && n > 0 ? Math.min(n, 180) : null; };
  return (
    <form className="ku-form" onSubmit={async (e) => { e.preventDefault(); if (await lakukan('as', () => simpanAturanAsuransi({ insurer_id: a.insurer_id, premium_to: isi.premium_to, commission_mode: isi.commission_mode, remit_days: isi.remit_days, commission_days: isi.commission_days, pph23_rate: angka(isi.pph), vat_rate: angka(isi.ppn) }).then(() => true), 'Aturan tersimpan')) onSelesai(); }}>
      <fieldset className="mj-isian"><legend>Premi nasabah dibayar ke</legend><div className="mj-keping">{([['SUREPATH', 'Rekening SurePath'], ['INSURER', 'Langsung ke asuransi']] as const).map(([id, l]) => <button key={id} type="button" aria-pressed={isi.premium_to === id} onClick={() => setIsi({ ...isi, premium_to: id })}>{l}</button>)}</div></fieldset>
      <fieldset className="mj-isian"><legend>Komisi SurePath</legend><div className="mj-keping">{([['TERPISAH', 'Dibayar asuransi terpisah'], ['DIPOTONG', 'Dipotong dari setoran']] as const).map(([id, l]) => <button key={id} type="button" aria-pressed={isi.commission_mode === id} onClick={() => setIsi({ ...isi, commission_mode: id })}>{l}</button>)}</div></fieldset>
      <div className="ku-form__dua">
        <label className="mj-isian">Tenggat setor premi<input inputMode="numeric" value={isi.remit_days ?? ''} onChange={(e) => setIsi({ ...isi, remit_days: hari(e.target.value) })} /><small>Hari setelah polis terbit, sesuai perjanjian</small></label>
        <label className="mj-isian">Tenggat bayar komisi<input inputMode="numeric" value={isi.commission_days ?? ''} onChange={(e) => setIsi({ ...isi, commission_days: hari(e.target.value) })} /><small>Hari setelah polis terbit</small></label>
        <label className="mj-isian">PPh 23 atas komisi, %<input inputMode="decimal" value={isi.pph} onChange={(e) => setIsi({ ...isi, pph: e.target.value })} /><small>Isi sesuai arahan konsultan pajak</small></label>
        <label className="mj-isian">PPN atas komisi, %<input inputMode="decimal" value={isi.ppn} onChange={(e) => setIsi({ ...isi, ppn: e.target.value })} /><small>Isi sesuai arahan konsultan pajak</small></label>
      </div>
      <Tombol jenis="utama" type="submit" sibuk={sibuk === 'as'}>Simpan</Tombol>
    </form>
  );
};

const FormSetelan: React.FC<{ s: Setelan; onSelesai: () => void }> = ({ s, onSelesai }) => {
  const { sibuk, lakukan } = useTindakan();
  const [batas, setBatas] = useState<number | null>(s.second_approval_from), [kecil, setKecil] = useState<number | null>(s.direct_bank_limit), [kunci] = useState(kunciBaru);
  const ubah = { ...(batas && batas !== s.second_approval_from ? { second_approval_from: batas } : {}), ...(kecil !== null && kecil !== s.direct_bank_limit ? { direct_bank_limit: kecil } : {}) };
  return (
    <div className="ku-form">
      <IsianUang label="Dua penyetuju mulai dari" nilai={batas} onUbah={setBatas} ket="Salah satunya harus Master Admin atau direktur keuangan." />
      <IsianUang label="Batas biaya kecil dari mutasi bank" nilai={kecil} onUbah={setKecil} ket="Biaya dan bunga bank sampai nilai ini boleh dibukukan satu orang." />
      <p>Perubahan ini berlaku setelah disetujui Master Admin.</p>
      <Tombol jenis="utama" sibuk={sibuk === 'set'} disabled={!Object.keys(ubah).length} onClick={async () => { if (await lakukan('set', () => buatPermintaan({ kind: 'SETELAN', date: hariIniWib(), memo: 'Ubah batas persetujuan', payload: ubah, client_key: kunci }), 'Dikirim untuk disetujui')) onSelesai(); }}>Kirim untuk disetujui</Tombol>
    </div>
  );
};

const FormTutup: React.FC<{ bulan: string; peran: string; onSelesai: () => void }> = ({ bulan, peran, onSelesai }) => {
  const { sibuk, lakukan } = useTindakan();
  const [sisa, setSisa] = useState<Record<string, unknown> | null>(null), [alasan, setAlasan] = useState('');
  const keras = !!sisa && ('bulan_belum_selesai' in sisa || 'bulan_sebelumnya_terbuka' in sisa);
  const tutup = async () => { const h = await lakukan('tutup', () => tutupBulan(`${bulan}-01`, alasan.trim() || undefined)); if (!h) return; if (h.closed) onSelesai(); else setSisa(h.blockers ?? {}); };
  return (
    <div className="ku-form">
      <p>Setelah ditutup, tidak ada jurnal baru yang masuk ke {namaBulan(bulan)}. Transaksi yang datang terlambat masuk ke bulan berikutnya. Membukanya lagi butuh persetujuan orang lain.</p>
      {sisa && <div className="mj-kertas" data-tenang=""><h3>Masih ada yang belum selesai</h3><ul className="ku-cek">{Object.entries(sisa).map(([k, v]) => <li key={k}>{SISA[k]?.(v) ?? k}</li>)}</ul></div>}
      {sisa && !keras && SENIOR.includes(peran) && <label className="mj-isian">Alasan tetap menutup<textarea rows={2} maxLength={300} value={alasan} onChange={(e) => setAlasan(e.target.value)} /></label>}
      {!keras && (!sisa || SENIOR.includes(peran)) && <Tombol jenis="utama" sibuk={sibuk === 'tutup'} disabled={!!sisa && alasan.trim().length < 15} onClick={() => void tutup()}>{sisa ? 'Tetap tutup' : `Tutup ${namaBulan(bulan)}`}</Tombol>}
    </div>
  );
};

const Isi: React.FC = () => {
  const uang = useUang();
  const m = useMuat(async () => { const [r, p] = await Promise.all([mintaRingkasan(), mintaPengaturan()]); return { r, p }; }, 'pengaturan');
  const [buka, setBuka] = useState<{ jenis: 'rekening' | 'setelan' | 'tutup' } | { jenis: 'asuransi'; a: AturanAsuransi } | null>(null);
  if (!m.data) return <div className="mj-wadah mj-hal"><BelumAda m={m} label="Memuat pengaturan" /></div>;
  const { r, p } = m.data, s = r.settings, selesai = () => { setBuka(null); void m.ulang(); };
  const tutupSampai = r.closed_until?.slice(0, 7) ?? null, berikut = tutupSampai ? geserBulan(tutupSampai, 1) : s.books_start.slice(0, 7);
  const bisaTutup = berikut < r.today.slice(0, 7), setuju = r.role !== 'FINANCE', atur = SENIOR.includes(r.role);
  return (
    <div className="mj-wadah mj-hal">
      <div className="mj-kolom" data-kolom="rata">
        <div className="mj-tumpuk">
          <Grup judul="Rekening bank" alat={atur && <Tombol kecil onClick={() => setBuka({ jenis: 'rekening' })}><Plus size={16} aria-hidden />Tambah</Tombol>}>
            {r.banks.length ? r.banks.map((b) => <Baris key={b.id} ikon="bank" judul={b.name} ket={`${b.bank_code} berakhiran ${b.last4}, ${b.purpose === 'TITIPAN' ? 'uang premi nasabah' : 'uang SurePath sendiri'}`} kanan={b.balance === null ? undefined : uang.ringkas(b.balance)} />) : <p className="mj-sepi">Belum ada rekening.</p>}
          </Grup>
          <Grup judul="Aturan tiap asuransi">
            {p.insurers.map((a) => <Baris key={a.insurer_id} ikon="endorsements" judul={a.insurer_name} ket={[a.premium_to === 'INSURER' ? 'Premi langsung ke asuransi' : 'Premi lewat SurePath', a.commission_mode === 'DIPOTONG' ? 'komisi dipotong dari setoran' : 'komisi dibayar terpisah', persen(a.pph23_rate) && `PPh ${persen(a.pph23_rate)}`, persen(a.vat_rate) && `PPN ${persen(a.vat_rate)}`].filter(Boolean).join(', ')} status={a.remit_days ? `Setor ${a.remit_days} hari` : 'Tenggat belum diisi'} nada={a.remit_days ? undefined : 'emas'} onBuka={setuju ? () => setBuka({ jenis: 'asuransi', a }) : undefined} />)}
          </Grup>
        </div>
        <div className="mj-tumpuk">
          <section className="mj-lbr"><header><div><h2>Tutup bulan</h2><p>{tutupSampai ? `Sudah ditutup sampai ${namaBulan(tutupSampai)}` : `Pembukuan dimulai ${namaTanggal(s.books_start)}`}</p></div>{setuju && bisaTutup && <Tombol kecil onClick={() => setBuka({ jenis: 'tutup' })}><Lock size={16} aria-hidden />Tutup {namaBulan(berikut).split(' ')[0]}</Tombol>}</header></section>
          <section className="mj-lbr"><header><div><h2>Persetujuan</h2></div><Tombol kecil onClick={() => setBuka({ jenis: 'setelan' })}>Ubah</Tombol></header><Data baris={[['Dua penyetuju mulai dari', uang.penuh(s.second_approval_from)], ['Biaya kecil dari mutasi bank', `Sampai ${uang.penuh(s.direct_bank_limit)}`], ['Pencatat menyetujui sendiri', 'Tidak pernah bisa']]} /></section>
          <section className="mj-lbr"><header><div><h2>Jejak</h2><p>Tidak bisa diubah atau dihapus</p></div></header><Riwayat kosong="Belum ada kegiatan." kejadian={p.audit.map((a) => ({ id: String(a.no), siapa: a.name ?? 'Sistem', apa: `${JEJAK[a.action] ?? 'Kegiatan pembukuan'}${a.target ? ` ${a.target.length === 10 ? namaBulan(a.target) : a.target}` : ''}`, kapan: kapan(a.at) }))} /></section>
        </div>
      </div>
      <Lembar buka={!!buka} onTutup={() => setBuka(null)} judul={buka?.jenis === 'rekening' ? 'Tambah rekening' : buka?.jenis === 'asuransi' ? buka.a.insurer_name : buka?.jenis === 'tutup' ? `Tutup ${namaBulan(berikut)}` : 'Batas persetujuan'} labelTutup="Tutup">
        {buka?.jenis === 'rekening' && <FormRekening onSelesai={selesai} />}
        {buka?.jenis === 'asuransi' && <FormAsuransi a={buka.a} onSelesai={selesai} />}
        {buka?.jenis === 'setelan' && <FormSetelan s={s} onSelesai={selesai} />}
        {buka?.jenis === 'tutup' && <FormTutup bulan={berikut} peran={r.role} onSelesai={selesai} />}
      </Lembar>
    </div>
  );
};
const PengaturanPembukuan: React.FC = () => <PenyediaMasukUlang><Isi /></PenyediaMasukUlang>;
export default PengaturanPembukuan;
