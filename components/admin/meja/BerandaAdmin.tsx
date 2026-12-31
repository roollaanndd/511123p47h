// Beranda Admin sebagai Meja kerja (v2.94.0): order, klaim, penarikan, perubahan
// polis, tier, mitra baru dan B2B dalam satu daftar, diurutkan menurut giliran
// dan lamanya menunggu. Setiap berkas diputuskan di tempat, tanpa pindah menu.
// Angka bisnis (grafik dan laporan) ada di balik tombol di kepala halaman.
import React, { useMemo } from 'react';
import { BarChart3, Eye, EyeOff, RefreshCw } from 'lucide-react';
import { maskAmount } from '../../../services/opsInsurerSecurity';
import { telatBerkas, type Berkas } from '../../../services/berkas';
import { menungguAdmin, perluDibayar, type BerkasAdmin } from '../../../services/berkasAdmin';
import type { KunciSumber } from '../../../services/adminBerkas';
import Meja, { Tombol, type AngkaMeja } from '../../shared/meja/Meja';
import { PaperIcon } from '../../shared/meja/ikon';
import { rupiahRingkas } from '../../shared/meja/format';
import { PanelAdmin, useOperator } from './PanelAdmin';
import { tabAdmin } from './IsiAdmin';
import { tulisAlamatAdmin } from './alamatAdmin';
import { useSamarAdmin } from './samarAdmin';
import type { GagalMuat } from './useBerkasAdmin';

interface Props {
  nama: string;
  berkas: BerkasAdmin[];
  buka: string | null;
  onBuka: (id: string | null) => void;
  memuat: boolean;
  menyegarkan: boolean;
  gagal: GagalMuat | null;
  belum: ReadonlySet<KunciSumber>;
  diperbarui: number | null;
  onUlang: () => void;
  onAngka: () => void;
}

const nilai = (list: Berkas[]) => list.reduce((n, b) => n + (Number(b.nilai) || 0), 0);

export const AlatAdmin: React.FC<{ menyegarkan: boolean; diperbarui?: number | null; onUlang: () => void }> = ({ menyegarkan, diperbarui, onUlang }) => {
  const [samar, gantiSamar] = useSamarAdmin();
  const jam = diperbarui ? new Date(diperbarui).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) : '';
  const labelSamar = samar ? 'Tampilkan nominal' : 'Sembunyikan nominal';
  return (
    <>
      <button type="button" className="mj-bulat" onClick={gantiSamar} aria-pressed={samar} aria-label={labelSamar} title={labelSamar}>{samar ? <Eye size={18} aria-hidden /> : <EyeOff size={18} aria-hidden />}</button>
      <button type="button" className="mj-bulat" onClick={onUlang} disabled={menyegarkan} title={jam ? `Diperbarui ${jam}` : undefined} aria-label={jam ? `Perbarui, terakhir ${jam}` : 'Perbarui'}>
        <RefreshCw size={18} className={menyegarkan ? 'mj-putar' : ''} aria-hidden />
      </button>
    </>
  );
};

const BerandaAdmin: React.FC<Props> = ({ nama, berkas, buka, onBuka, memuat, menyegarkan, gagal, belum, diperbarui, onUlang, onAngka }) => {
  const [samar] = useSamarAdmin();
  const operator = useOperator();
  const angka = useMemo<AngkaMeja[]>(() => {
    const anda = menungguAdmin(berkas);
    const telat = anda.filter((b) => telatBerkas(b));
    const terbit = berkas.filter((b) => b.perlu === 'terbitkan' || b.perlu === 'tugaskan');
    const keluar = berkas.filter(perluDibayar);
    // Klaim atau penarikan yang belum termuat bukan berarti tidak ada uang yang harus keluar.
    const kurang = belum.has('klaim') || belum.has('penarikan');
    const lewat: AngkaMeja = { id: 'telat', label: 'Lewat 24 jam', nilai: String(telat.length), nada: telat.length ? 'merah' : undefined, cocok: (b) => telatBerkas(b) && anda.some((x) => x.id === b.id) };
    // Operator: tanpa angka uang, dan yang di tangan Admin disebut namanya.
    if (operator) {
      return ([
        lewat, ['mitra', 'Mitra perlu diperiksa', (b) => b.perlu === 'verifikasi'], ['admin', 'Menunggu Admin', (b) => b.giliran === 'admin'],
        ['luar', 'Menunggu pihak lain', (b) => !!b.giliran && b.giliran !== 'sp' && b.giliran !== 'admin'],
      ] as Array<AngkaMeja | [string, string, (b: Berkas) => boolean]>)
        .map((x) => (Array.isArray(x) ? { id: x[0], label: x[1], nilai: String(berkas.filter(x[2]).length), cocok: x[2] } : x));
    }
    const semua: Array<AngkaMeja | null> = [
      lewat,
      berkas.some((b) => b.jenis === 'order' || b.jenis === 'batch') ? { id: 'terbit', label: 'Siap diproses', nilai: String(terbit.length), cocok: (b) => b.perlu === 'terbitkan' || b.perlu === 'tugaskan' } : null,
      { id: 'keluar', label: 'Perlu dibayar', nilai: kurang ? 'Belum lengkap' : maskAmount(rupiahRingkas(nilai(keluar)), samar), cocok: perluDibayar },
      { id: 'luar', label: 'Menunggu pihak lain', nilai: String(berkas.filter((b) => b.giliran && b.giliran !== 'sp' && b.perlu !== 'kejar').length), cocok: (b) => !!b.giliran && b.giliran !== 'sp' && b.perlu !== 'kejar' },
    ];
    return semua.filter((x): x is AngkaMeja => x !== null);
  }, [berkas, samar, belum, operator]);

  return (
    <Meja
      sisi="sp" lang="ID" berkas={berkas} buka={buka} onBuka={onBuka} nama={nama.split(/\s+/)[0]} idJudul="admin-dash-title" samar={samar}
      angka={angka} memuat={memuat} gagal={gagal?.isi} ketGagal={gagal?.sebagian ? gagal.isi : undefined} onUlang={onUlang}
      alamat={(id) => `${window.location.origin}${tulisAlamatAdmin('dashboard', { berkas: id })}`}
      alat={(
        <>
          <AlatAdmin menyegarkan={menyegarkan} diperbarui={diperbarui} onUlang={onUlang} />
          {!operator && <button type="button" className="mj-b" data-kecil onClick={onAngka}><BarChart3 size={17} aria-hidden />Angka bisnis</button>}
        </>
      )}
      kosong={(
        <div className="mj-kosong">
          <PaperIcon name="check" size={84} />
          <h2>Belum ada berkas</h2>
          <p>{operator ? 'Order, klaim, dan pendaftaran mitra langsung muncul di halaman ini.' : 'Order, klaim, penarikan, dan permintaan dari mitra atau klien langsung muncul di halaman ini.'}</p>
          <div className="mj-aksi"><Tombol onClick={onUlang} sibuk={menyegarkan}>Periksa lagi</Tombol>{!operator && <Tombol onClick={onAngka}>Lihat angka bisnis</Tombol>}</div>
        </div>
      )}
      panel={(b) => <PanelAdmin key={`${b.id}:${b.perlu ?? ''}:${b.status}`} b={b} />}
      tab={(b) => tabAdmin(b, { semua: berkas, onBuka, muatUlang: onUlang, operator })}
    />
  );
};

export default BerandaAdmin;
