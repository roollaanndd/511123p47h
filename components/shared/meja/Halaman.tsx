// Halaman — bagian bersama untuk menu yang isinya bukan berkas (v2.88.0):
// Pembayaran, Dokumen, Riwayat Aktivitas, Kalender Armada, Analitik, Profil.
//
// Kepala, angka ringkas, kotak cari, keping saring, daftar, dan keadaan muat,
// kosong, serta gagal memakai gaya yang sama dengan Meja (src/styles/meja.css).
// Isi dan kalimatnya tetap milik masing-masing halaman.
import React from 'react';
import { Search, X } from 'lucide-react';
import { PaperIcon, type PaperIconName } from './ikon';
import { Tombol } from './Meja';
import '../../../src/styles/meja.css';

export const Halaman: React.FC<{ judul: string; ket?: string; idJudul?: string; alat?: React.ReactNode; children: React.ReactNode }> = ({
  judul, ket, idJudul, alat, children,
}) => (
  <div className="mj-wadah mj-hal">
    <header className="mj-kepala">
      <div><h1 id={idJudul}>{judul}</h1>{ket && <p>{ket}</p>}</div>
      {alat && <div className="mj-kepala__alat">{alat}</div>}
    </header>
    {children}
  </div>
);

export interface AngkaBaris { id: string; label: string; nilai: string; ket?: string; nada?: 'emas' | 'merah' | 'ok'; aktif?: boolean; onPilih?: () => void }
/** Angka ringkas dalam satu kertas. Angka yang bisa menyaring adalah tombol. */
export const AngkaRingkas: React.FC<{ angka: AngkaBaris[]; label: string }> = ({ angka, label }) => (
  <div className="mj-ringkas" role="group" aria-label={label}>
    {angka.map((a) => {
      const isi = <><span>{a.label}</span><b data-nada={a.nada}>{a.nilai}</b>{a.ket && <small>{a.ket}</small>}</>;
      return a.onPilih
        ? <button key={a.id} type="button" aria-pressed={!!a.aktif} onClick={a.onPilih}>{isi}</button>
        : <div key={a.id}>{isi}</div>;
    })}
  </div>
);

export const KotakCari: React.FC<{ nilai: string; onUbah: (v: string) => void; petunjuk: string; labelHapus: string }> = ({ nilai, onUbah, petunjuk, labelHapus }) => (
  <div className="mj-cari-k">
    <Search size={17} aria-hidden />
    <input type="search" value={nilai} onChange={(e) => onUbah(e.target.value)} placeholder={petunjuk} aria-label={petunjuk} />
    {nilai && <button type="button" className="mj-cari-k__x" onClick={() => onUbah('')} aria-label={labelHapus}><X size={16} aria-hidden /></button>}
  </div>
);

export interface Keping<T extends string> { id: T; label: string; hitung?: number }
/** Saringan. Keping tanpa isi tidak ditampilkan, kecuali yang sedang dipilih. */
export function SaringKeping<T extends string>({ pilihan, nilai, semua, onPilih, label }: { pilihan: Array<Keping<T>>; nilai: T; semua: T; onPilih: (v: T) => void; label: string }) {
  const ada = pilihan.filter((k) => k.id === semua || k.id === nilai || (k.hitung ?? 1) > 0);
  if (ada.length < 3) return null;
  return (
    <div className="mj-geser" role="group" aria-label={label}>
      {ada.map((k) => (
        <button key={k.id} type="button" aria-pressed={nilai === k.id} onClick={() => onPilih(nilai === k.id ? semua : k.id)}>
          {k.label}{k.id !== semua && k.hitung !== undefined && <i>{k.hitung}</i>}
        </button>
      ))}
    </div>
  );
}

export const Grup: React.FC<{ judul?: string; hitung?: number; alat?: React.ReactNode; children: React.ReactNode }> = ({ judul, hitung, alat, children }) => (
  <section className="mj-grp" aria-label={judul}>
    {judul && <h2>{judul}{hitung !== undefined && <span>{hitung}</span>}{alat && <div className="mj-grp__alat">{alat}</div>}</h2>}
    <div className="mj-kartu">{children}</div>
  </section>
);

export interface BarisIsi {
  ikon: PaperIconName;
  judul: React.ReactNode;
  ket?: React.ReactNode;
  kanan?: React.ReactNode;
  status?: string;
  nada?: 'ok' | 'emas' | 'merah';
  /** Tombol kecil di bawah isinya, mis. "Bayar" atau "Unduh". */
  aksi?: React.ReactNode;
  /** Di HP tombolnya tinggal ikon di samping baris. Beri aria-label pada tombolnya. */
  samping?: boolean;
  onBuka?: () => void;
}
/** Satu baris daftar: apa, keterangannya, nilainya, dan statusnya. */
export const Baris: React.FC<BarisIsi> = ({ ikon, judul, ket, kanan, status, nada, aksi, samping, onBuka }) => {
  const isi = (
    <>
      <PaperIcon name={ikon} size={36} />
      <span className="mj-brs__b">
        <span><b>{judul}</b>{kanan !== undefined && <strong className="mj-brs__n">{kanan}</strong>}</span>
        <span><small className="mj-brs__k">{ket}</small>{status && <em data-abu={!nada || undefined} data-nada={nada}>{status}</em>}</span>
      </span>
    </>
  );
  return (
    <div className="mj-brs-w" data-samping={(samping && !!aksi) || undefined}>
      {onBuka ? <button type="button" className="mj-brs" onClick={onBuka}>{isi}</button> : <div className="mj-brs" data-diam>{isi}</div>}
      {aksi && <div className="mj-brs__aksi">{aksi}</div>}
    </div>
  );
};

export const Kosong: React.FC<{ ikon: PaperIconName; judul: string; isi?: string; tombol?: { label: string; onPilih: () => void; utama?: boolean; sibuk?: boolean }; gagal?: boolean }> = ({ ikon, judul, isi, tombol, gagal }) => (
  <div className="mj-kosong" role={gagal ? 'alert' : undefined}>
    <PaperIcon name={ikon} size={76} />
    <h2>{judul}</h2>
    {isi && <p>{isi}</p>}
    {tombol && <Tombol jenis={tombol.utama ? 'utama' : undefined} onClick={tombol.onPilih} sibuk={tombol.sibuk}>{tombol.label}</Tombol>}
  </div>
);

export interface BatangIsi { id: string; nama: string; nilai: number; teks: string; nada?: 'merah' | 'emas' }
/** Batang mendatar untuk membandingkan beberapa nama. Yang nol tidak diberi batang. */
export const BatangNama: React.FC<{ isi: BatangIsi[]; puncak?: number }> = ({ isi, puncak }) => {
  const atas = Math.max(1, puncak ?? 0, ...isi.map((x) => x.nilai));
  return (
    <ul className="mj-bnama">
      {isi.map((x) => (
        <li key={x.id} data-nada={x.nada}><span><b>{x.nama}</b><strong>{x.teks}</strong></span><i aria-hidden="true">{x.nilai > 0 && <i style={{ width: `${Math.max(3, (x.nilai / atas) * 100)}%` }} />}</i></li>
      ))}
    </ul>
  );
};

export interface BatangBulan { kunci: string; pendek: string; panjang: string; nilai: number }
/** Batang per bulan yang bisa dipilih. Angkanya dibacakan, tidak hanya digambar. */
export const GrafikBulan: React.FC<{ bulan: BatangBulan[]; aktif: string; onPilih: (kunci: string) => void; label: string; teks: (n: number) => string }> = ({ bulan, aktif, onPilih, label, teks }) => {
  const puncak = Math.max(1, ...bulan.map((m) => m.nilai));
  return (
    <div className="mj-batang" role="group" aria-label={label}>
      {bulan.map((m) => (
        <button key={m.kunci} type="button" aria-pressed={m.kunci === aktif} aria-label={`${m.panjang}: ${teks(m.nilai)}`} onClick={() => onPilih(m.kunci)}>
          <i aria-hidden="true"><i data-nol={!m.nilai || undefined} style={{ height: m.nilai ? `${Math.max(4, (m.nilai / puncak) * 100)}%` : undefined }} /></i>
          <span aria-hidden="true">{m.pendek}</span>
        </button>
      ))}
    </div>
  );
};

export const Kerangka: React.FC<{ label: string; baris?: number; angka?: boolean }> = ({ label, baris = 5, angka }) => (
  <div className="mj-skel" role="status" aria-busy="true" aria-label={label}>
    {angka && <i style={{ height: 92 }} />}
    {Array.from({ length: baris }, (_, i) => <i key={i} style={{ height: 66 }} />)}
  </div>
);

/** Data terakhir tetap tampil saat penyegaran gagal; ini pengumumannya. */
export const GagalSegar: React.FC<{ isi: string; label: string; onUlang: () => void }> = ({ isi, label, onUlang }) => (
  <div className="mj-galat mj-galat--segar" role="alert"><span>{isi}</span><button type="button" onClick={onUlang}>{label}</button></div>
);
