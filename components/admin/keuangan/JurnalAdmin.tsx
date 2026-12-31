// Jurnal: semua yang pernah dibukukan, terbaru di atas. Tidak ada tombol ubah
// atau hapus, karena databasenya memang tidak mengizinkan. Yang keliru dibalik.
import React, { useDeferredValue, useState } from 'react';
import { FileSpreadsheet } from 'lucide-react';
import { buatPermintaan, catatUnduhan, mintaJurnal } from '../../../services/akuntansi/api';
import type { Jurnal } from '../../../services/akuntansi/tipe';
import { bolehCatat, NAMA_JURNAL } from '../../../services/akuntansi/kalimat';
import { hariIniWib, namaTanggal, tanggalPendek } from '../../../services/akuntansi/periode';
import { Baris, GagalSegar, Grup, Kosong, KotakCari, SaringKeping } from '../../shared/meja/Halaman';
import { tanggalJam } from '../../shared/meja/format';
import Lembar from '../../shared/meja/Lembar';
import { Data, Tombol } from '../../shared/meja/Meja';
import type { PaperIconName } from '../../shared/meja/ikon';
import { BelumAda, kunciBaru, PenyediaMasukUlang, PilihPeriode, SusunanJurnal, useMuat, usePeriode, useTindakan, useUang } from './bersama';

const IKON: Record<string, PaperIconName> = { PREMIUM_RECEIVED: 'wallet', PREMIUM_REFUNDED: 'wallet', POLICY_EARNED: 'policy', COMMISSION_DUE: 'commission', AGENT_WALLET: 'network', COIN: 'coin', AGENT_PAID_OUT: 'withdraw', BANK_LINE: 'bank', BANK_UNDO: 'history', REVERSAL: 'history', PROVIDER_EVENT: 'calculator' };
const LANGKAH = 50;
type Saring = 'SEMUA' | 'OTOMATIS' | 'BANK' | 'MANUAL' | 'PEMBALIK';

const RincianJurnal: React.FC<{ j: Jurnal; bisa: boolean; onBerubah: () => void }> = ({ j, bisa, onBerubah }) => {
  const { sibuk, lakukan } = useTindakan();
  const [balik, setBalik] = useState(false), [alasan, setAlasan] = useState('');
  const [kunci] = useState(kunciBaru);
  const bisaBalik = !j.reversal_of && !j.reversed_by && j.kind !== 'BANK' && !['AGENT_WALLET', 'COIN', 'AGENT_PAID_OUT'].includes(j.source_type);
  return (
    <>
      <SusunanJurnal baris={j.lines.map((l) => ({ nama: l.name, debit: l.debit, kredit: l.credit }))} />
      <Data baris={[['Tanggal buku', namaTanggal(j.entry_date)], j.event_date !== j.entry_date && ['Tanggal kejadian', namaTanggal(j.event_date)], ['Asal', NAMA_JURNAL[j.kind]], j.created_by && ['Dicatat oleh', j.created_by], j.approved_by.length > 0 && j.kind !== 'BANK' && ['Disetujui oleh', j.approved_by.join(', ')], ['Dibukukan', tanggalJam(j.posted_at)], j.reversed_by && ['Dibalik oleh', j.reversed_by], ['Sidik jari', j.row_hash]]} />
      {bisaBalik && bisa && (balik
        ? <div className="ku-form"><label className="mj-isian">Kenapa dibalik?<textarea rows={2} maxLength={200} value={alasan} onChange={(e) => setAlasan(e.target.value)} placeholder="Contoh: polis dibatalkan nasabah" /></label><Tombol jenis="utama" sibuk={sibuk === 'balik'} disabled={alasan.trim().length < 5} onClick={async () => { if (await lakukan('balik', () => buatPermintaan({ kind: 'PEMBALIK', date: hariIniWib(), memo: `Pembalik ${j.journal_no}: ${alasan.trim()}`.slice(0, 300), payload: { journal_id: j.id }, client_key: kunci }), 'Dikirim untuk disetujui')) onBerubah(); }}>Minta jurnal pembalik</Tombol></div>
        : <Tombol onClick={() => setBalik(true)}>Balik jurnal ini</Tombol>)}
      {!bisaBalik && !j.reversed_by && !j.reversal_of && <p>Jurnal ini mengikuti {j.kind === 'BANK' ? 'mutasi bank' : 'dompet mitra'}, jadi koreksinya dilakukan di sana.</p>}
    </>
  );
};

const Isi: React.FC = () => {
  const uang = useUang();
  const p = usePeriode();
  const [saring, setSaring] = useState<Saring>('SEMUA'), [kata, setKata] = useState(''), [batas, setBatas] = useState(LANGKAH), [buka, setBuka] = useState<Jurnal | null>(null);
  const cari = useDeferredValue(kata.trim());
  const m = useMuat(() => mintaJurnal({ from: p.rentang.from, to: p.rentang.to, kind: saring === 'SEMUA' ? undefined : saring, search: cari || undefined, limit: batas }), [p.rentang.from, p.rentang.to, saring, cari, batas].join('|'));
  const { sibuk, lakukan } = useTindakan();
  /** Semua jurnal di periode ini, tiap baris akunnya, untuk akuntan. Diambil halaman demi halaman. */
  const unduh = () => lakukan('unduh', async () => {
    const { from, to } = p.rentang, semua: Jurnal[] = []; let total = 1;
    while (semua.length < total) { const h = await mintaJurnal({ from, to, limit: 500, offset: semua.length }); total = h.total; if (!h.rows.length) break; semua.push(...h.rows); }
    if (new Set(semua.map((j) => j.id)).size !== total) throw new Error('Jurnalnya bertambah saat diunduh. Coba lagi.');
    const e = await import('../../../services/akuntansi/ekspor');
    await e.unduhExcel({ judul: 'Jurnal', waktu: `${namaTanggal(from)} sampai ${namaTanggal(to)}`, slug: `jurnal-${from}-${to}`, kolom: ['Nomor', 'Tanggal buku', 'Tanggal kejadian', 'Keterangan', 'Asal', 'Dicatat oleh', 'Disetujui oleh', 'Kode akun', 'Akun', 'Debit', 'Kredit'],
      baris: semua.reverse().flatMap((j) => j.lines.map((l) => ({ gaya: 'isi' as const, sel: [j.journal_no, j.entry_date, j.event_date, j.memo, NAMA_JURNAL[j.kind], j.created_by ?? 'Sistem', j.approved_by.join(', '), l.code, l.name, l.debit || undefined, l.credit || undefined] }))) });
    void catatUnduhan('jurnal', from, to, 'XLSX'); return true;
  }, 'Jurnal terunduh');
  const hari = m.data ? [...new Set(m.data.rows.map((j) => j.entry_date))] : [];
  return (
    <div className="mj-wadah mj-hal">
      <div className="mj-saring-alat ku-alat"><PilihPeriode p={p} /><div className="mj-kepala__alat"><Tombol kecil sibuk={sibuk === 'unduh'} disabled={!m.data?.rows.length} onClick={() => void unduh()}><FileSpreadsheet size={16} aria-hidden />Unduh Excel</Tombol></div></div>
      <div className="mj-hal__saring"><KotakCari nilai={kata} onUbah={setKata} petunjuk="Cari nomor jurnal atau keterangan" labelHapus="Hapus kata pencarian" />
        <SaringKeping<Saring> label="Asal jurnal" nilai={saring} semua="SEMUA" onPilih={setSaring} pilihan={[{ id: 'SEMUA', label: 'Semua' }, { id: 'OTOMATIS', label: 'Otomatis' }, { id: 'BANK', label: 'Mutasi bank' }, { id: 'MANUAL', label: 'Dicatat orang' }, { id: 'PEMBALIK', label: 'Pembalik' }]} /></div>
      {m.gagal && m.data && <GagalSegar isi={m.gagal} label="Coba lagi" onUlang={() => void m.ulang()} />}
      {!m.data ? <BelumAda m={m} label="Memuat jurnal" /> : !m.data.rows.length ? <Grup><Kosong ikon="document" judul="Tidak ada jurnal di periode ini" /></Grup> : hari.map((h) => (
        <Grup key={h} judul={namaTanggal(h)}>
          {m.data!.rows.filter((j) => j.entry_date === h).map((j) => <Baris key={j.id} ikon={IKON[j.source_type] ?? 'document'} judul={j.memo} ket={[j.journal_no, j.event_date !== j.entry_date && `kejadian ${tanggalPendek(j.event_date)}`].filter(Boolean).join(', ')} kanan={uang.penuh(j.total)} status={j.reversed_by ? 'Sudah dibalik' : NAMA_JURNAL[j.kind]} onBuka={() => setBuka(j)} />)}
        </Grup>
      ))}
      {m.data && m.data.total > m.data.rows.length && <Tombol sibuk={m.memuat} onClick={() => setBatas((n) => n + LANGKAH)}>Tampilkan lebih banyak dari {m.data.total.toLocaleString('id-ID')} jurnal</Tombol>}
      <Lembar buka={!!buka} onTutup={() => setBuka(null)} judul={buka ? `${buka.journal_no}` : ''} labelTutup="Tutup">{buka && <RincianJurnal key={buka.id} j={buka} bisa={bolehCatat(m.data?.my_level ?? 0)} onBerubah={() => { setBuka(null); void m.ulang(); }} />}</Lembar>
    </div>
  );
};

const JurnalAdmin: React.FC = () => <PenyediaMasukUlang><Isi /></PenyediaMasukUlang>;
export default JurnalAdmin;
