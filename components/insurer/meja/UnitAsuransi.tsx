// Tab Unit di berkas armada B2B, Portal Asuransi (v2.89.0). Data risiko tiap
// unit untuk menyusun polis induk, bisa dicari dan diunduh. Kontak dan nomor
// identitas nasabah tidak dikirim ke portal ini.
import React, { useEffect, useMemo, useState } from 'react';
import { Download, Search } from 'lucide-react';
import { listInsurerBatchUnits, type InsurerBatchUnit, type InsurerBulkBatch } from '../../../services/insurerService';
import { sanitizeCsvCell } from '../../../services/b2bSecurity';
import { Data, Galat, Tombol, useMeja } from '../../shared/meja/Meja';
import { rupiah, tanggal } from '../../shared/meja/format';

const rapat = (v: string) => v.toLowerCase().replace(/[\s.-]+/g, '');
const lama = (bulan: number) => (bulan % 12 === 0 ? `${bulan / 12} tahun` : `${bulan} bulan`);
const KELAS: Record<InsurerBatchUnit['vehicle_class'], string> = { CAR: 'Mobil', MOTORCYCLE: 'Motor', HEAVY_EQUIPMENT: 'Alat berat' };
const PERLUASAN: Record<string, string> = {
  flood: 'Banjir', earthquake: 'Gempa', srcc: 'Kerusuhan', terrorism: 'Terorisme', authorizedWorkshop: 'Bengkel resmi', paDriver: 'Kecelakaan pengemudi',
};
const jaminan = (u: InsurerBatchUnit) => (u.coverage_type === 'COMPREHENSIVE' ? 'Komprehensif' : 'Kehilangan total (TLO)');
const perluasan = (u: InsurerBatchUnit) => Object.entries(u.addons ?? {}).map(([k, v]) => (
  k === 'tplLimit' ? `Tanggung jawab pihak ketiga ${rupiah(Number(v))}` : k === 'paPassengerSeats' ? `Kecelakaan ${v} penumpang` : PERLUASAN[k]
)).filter(Boolean).join(', ');

const KOLOM: Array<[string, (u: InsurerBatchUnit) => string | number | null, boolean?]> = [
  ['No', (u) => u.row_no], ['Tertanggung', (u) => u.nasabah_name, true], ['Jenis', (u) => KELAS[u.vehicle_class] ?? u.vehicle_class], ['Merek', (u) => u.make, true],
  ['Model', (u) => u.model, true], ['Tahun', (u) => u.model_year], ['Pelat', (u) => u.plate_no], ['Nomor rangka', (u) => u.chassis_no], ['Nomor mesin', (u) => u.engine_no],
  ['Wilayah', (u) => u.region_text, true], ['Zona', (u) => u.zone], ['Jaminan', jaminan], ['Perluasan', perluasan], ['Nilai pertanggungan', (u) => u.sum_insured],
  ['Mulai', (u) => u.coverage_start_date], ['Berakhir', (u) => u.coverage_end_date], ['Bulan', (u) => u.tenor_months], ['Premi', (u) => u.total_premium], ['Nomor polis', (u) => u.policy_number],
];
/** Isi file unduhan. Sel yang diawali rumus dibuat aman untuk Excel. */
export const csvUnitAsuransi = (units: InsurerBatchUnit[]): string => [
  KOLOM.map(([nama]) => nama).join(','),
  ...units.map((u) => KOLOM.map(([, nilai, kutip]) => sanitizeCsvCell(nilai(u) ?? '', kutip ?? true)).join(',')),
].join('\n');

const unduh = (b: InsurerBulkBatch, units: InsurerBatchUnit[]) => {
  const url = URL.createObjectURL(new Blob([`\uFEFF${csvUnitAsuransi(units)}`], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url; a.download = `${b.batch_number}-unit.csv`; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
};

const BarisUnit: React.FC<{ u: InsurerBatchUnit }> = ({ u }) => {
  // Mengikuti tombol "sembunyikan angka" portal ini.
  const { uang } = useMeja();
  return (
    <details className="mj-unit">
      <summary className="mj-ur">
        <b>{u.plate_no || 'Belum berpelat'}</b>
        <span>{[u.make, u.model, u.model_year].filter(Boolean).join(' ') || u.nasabah_name}</span>
        <span className="mj-ur__angka">{uang(Number(u.total_premium))}</span>
        <span className="mj-pil">{lama(Number(u.tenor_months) || 12)}</span>
      </summary>
      <div>
        <Data baris={[
          ['Tertanggung', u.nasabah_name], ['Jenis', `${KELAS[u.vehicle_class] ?? u.vehicle_class}, ${u.vehicle_condition === 'BARU' ? 'baru' : 'bekas'}`],
          u.chassis_no ? ['Nomor rangka', u.chassis_no] : null, u.engine_no ? ['Nomor mesin', u.engine_no] : null,
          ['Wilayah', [u.region_text, `zona ${u.zone}`].filter(Boolean).join(', ')], ['Jaminan', jaminan(u)], perluasan(u) ? ['Perluasan', perluasan(u)] : null,
          ['Nilai pertanggungan', uang(Number(u.sum_insured))],
          Number(u.depreciation_rate) > 0 ? ['Penyusutan', `${Number((Number(u.depreciation_rate) * 100).toFixed(2))}% per tahun`] : null,
          u.coverage_start_date && u.coverage_end_date ? ['Berlaku', `${tanggal(u.coverage_start_date)} sampai ${tanggal(u.coverage_end_date)}`] : null,
          ['Premi', <b key="p">{uang(Number(u.total_premium))}</b>], u.policy_number ? ['Nomor polis', u.policy_number] : null,
        ]} />
      </div>
    </details>
  );
};

type Hasil = { keadaan: 'muat' } | { keadaan: 'ada'; units: InsurerBatchUnit[] } | { keadaan: 'gagal' } | { keadaan: 'belum' };

export const UnitAsuransi: React.FC<{ b: InsurerBulkBatch; token: string; memuat: React.ReactNode }> = ({ b, token, memuat }) => {
  const [hasil, setHasil] = useState<Hasil>({ keadaan: 'muat' });
  const [versi, setVersi] = useState(0);
  const [kata, setKata] = useState('');
  const [semua, setSemua] = useState(false);
  useEffect(() => {
    let hidup = true;
    setHasil({ keadaan: 'muat' });
    listInsurerBatchUnits(token, b.id)
      .then((units) => { if (hidup) setHasil(units ? { keadaan: 'ada', units } : { keadaan: 'belum' }); })
      .catch(() => { if (hidup) setHasil({ keadaan: 'gagal' }); });
    return () => { hidup = false; };
  }, [token, b.id, b.status, versi]);
  const units = hasil.keadaan === 'ada' ? hasil.units : null;
  const cocok = useMemo(() => {
    const q = rapat(kata);
    return (units ?? []).filter((u) => !q || rapat([u.plate_no, u.make, u.model, u.nasabah_name, u.chassis_no, u.engine_no, u.policy_number].filter(Boolean).join('')).includes(q));
  }, [units, kata]);

  if (hasil.keadaan === 'muat') return <>{memuat}</>;
  if (hasil.keadaan === 'belum') return <p className="mj-sepi">Daftar unitnya belum tampil di portal ini. Minta ke tim SurePath bila Anda membutuhkannya.</p>;
  if (hasil.keadaan === 'gagal') return <><Galat>Daftar unit belum bisa dimuat.</Galat><div className="mj-aksi" style={{ marginTop: 10 }}><Tombol kecil onClick={() => setVersi((v) => v + 1)}>Coba lagi</Tombol></div></>;
  if (!hasil.units.length) return <p className="mj-sepi">Belum ada unit di order ini.</p>;
  const tampil = semua ? cocok : cocok.slice(0, 50);
  return (
    <>
      <div className="mj-unduh"><Tombol kecil onClick={() => unduh(b, hasil.units)}><Download size={16} aria-hidden />Unduh daftar unit</Tombol></div>
      {hasil.units.length > 6 && (
        <div className="mj-cari-k"><Search size={17} aria-hidden /><input type="search" value={kata} onChange={(e) => setKata(e.target.value)} placeholder="Cari pelat, nama, atau nomor rangka" aria-label="Cari unit" /></div>
      )}
      {!cocok.length && <p className="mj-sepi">Tidak ada unit dengan kata itu.</p>}
      {tampil.map((u) => <BarisUnit key={u.id} u={u} />)}
      {cocok.length > tampil.length && <button type="button" className="mj-lagi" onClick={() => setSemua(true)}>Lihat semua {cocok.length} unit</button>}
    </>
  );
};
