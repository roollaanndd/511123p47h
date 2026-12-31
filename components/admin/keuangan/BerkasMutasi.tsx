// Berkas mutasi yang sudah diunggah. Orang kedua membuka berkas asli dari bank
// dan memastikan isinya; yang salah unggah dibatalkan lewat persetujuan.
import React, { useState } from 'react';
import { FileDown } from 'lucide-react';
import { buatPermintaan, bukaBerkas, mintaBerkas, pastikanBerkas } from '../../../services/akuntansi/api';
import type { BerkasMutasi as Berkas, Rekening } from '../../../services/akuntansi/tipe';
import { hariIniWib, namaTanggal } from '../../../services/akuntansi/periode';
import { kapan } from '../../shared/meja/format';
import Lembar from '../../shared/meja/Lembar';
import { Data, Tombol } from '../../shared/meja/Meja';
import { BelumAda, kunciBaru, useMuat, useTindakan, useUang } from './bersama';

const Satu: React.FC<{ b: Berkas; rekening?: Rekening; saya: string; tingkat: number; onBerubah: () => void }> = ({ b, rekening, saya, tingkat, onBerubah }) => {
  const uang = useUang();
  const { sibuk, lakukan } = useTindakan();
  const [terbuka, setTerbuka] = useState(false), [batal, setBatal] = useState(false), [alasan, setAlasan] = useState(''), [kunci] = useState(kunciBaru);
  const giliran = !b.voided_at && !b.confirmed_at && b.uploaded_by !== saya && tingkat >= 3;
  const keadaan = b.voided_at ? 'Dibatalkan' : b.confirmed_at ? `Dipastikan ${b.confirmed_by_name ?? ''}` : b.uploaded_by === saya ? 'Menunggu dipastikan orang lain' : 'Belum dipastikan';
  return (
    <div className="mj-kertas" data-tenang="">
      <h3>{b.file_name}</h3>
      <p>{rekening ? `${rekening.name}, ${rekening.bank_code} ${rekening.last4}` : ''}</p>
      <Data baris={[['Periode', `${namaTanggal(b.period_from)} sampai ${namaTanggal(b.period_to)}`], ['Saldo awal', uang.penuh(b.opening)], ['Saldo akhir', uang.penuh(b.closing)], ['Transaksi', String(b.line_count)], ['Diunggah', `${b.uploaded_by_name ?? 'Tidak dikenal'}, ${kapan(b.uploaded_at).toLowerCase()}`], ['Keadaan', keadaan]]} />
      <div className="mj-aksi">
        <Tombol kecil sibuk={sibuk === 'buka'} onClick={async () => { const u = await lakukan('buka', () => bukaBerkas(b.id)); if (u) { setTerbuka(true); window.open(u.url, '_blank', 'noopener,noreferrer'); } }}><FileDown size={16} aria-hidden />Unduh berkas aslinya</Tombol>
        {giliran && <Tombol kecil jenis="utama" disabled={!terbuka} sibuk={sibuk === 'pasti'} onClick={async () => { if (await lakukan('pasti', () => pastikanBerkas(b.id).then(() => true), 'Isi mutasi dipastikan')) onBerubah(); }}>Isinya sama</Tombol>}
        {b.last && !b.booked && tingkat >= 2 && !batal && <Tombol kecil jenis="polos" onClick={() => setBatal(true)}>Salah unggah</Tombol>}
      </div>
      {giliran && !terbuka && <p>Buka dulu berkas aslinya. Bandingkan periode, saldo awal, dan saldo akhirnya dengan yang tertulis di sini.</p>}
      {batal && (
        <div className="ku-form">
          <label className="mj-isian">Apa yang salah?<input value={alasan} maxLength={200} onChange={(e) => setAlasan(e.target.value)} placeholder="Contoh: berkas rekening lain" /></label>
          <Tombol kecil sibuk={sibuk === 'batal'} disabled={alasan.trim().length < 5} onClick={async () => { if (await lakukan('batal', () => buatPermintaan({ kind: 'BATAL_MUTASI', date: hariIniWib(), memo: alasan.trim(), payload: { statement_id: b.id }, client_key: kunci }), 'Dikirim untuk disetujui')) { setBatal(false); onBerubah(); } }}>Minta dibatalkan</Tombol>
        </div>
      )}
    </div>
  );
};

const BerkasMutasi: React.FC<{ buka: boolean; onTutup: () => void; rekening: Rekening[]; saya: string; tingkat: number; onBerubah: () => void }> = ({ buka, onTutup, rekening, saya, tingkat, onBerubah }) => {
  const m = useMuat(() => (buka ? mintaBerkas() : Promise.resolve([])), buka ? 'buka' : 'tutup');
  const urut = [...(m.data ?? [])].sort((a, b) => Number(!!a.confirmed_at || !!a.voided_at) - Number(!!b.confirmed_at || !!b.voided_at));
  return (
    <Lembar buka={buka} onTutup={onTutup} judul="Berkas mutasi" labelTutup="Tutup">
      {!m.data ? <BelumAda m={m} label="Memuat berkas" baris={3} /> : !urut.length ? <p className="mj-sepi">Belum ada berkas yang diunggah.</p>
        : urut.map((b) => <Satu key={b.id} b={b} rekening={rekening.find((r) => r.id === b.bank_account_id)} saya={saya} tingkat={tingkat} onBerubah={() => { void m.ulang(); onBerubah(); }} />)}
    </Lembar>
  );
};
export default BerkasMutasi;
