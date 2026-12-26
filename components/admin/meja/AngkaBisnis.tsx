// Angka bisnis Admin (v2.95.0). Sampai v2.94.0 halaman ini berisi delapan
// dashboard peran yang menghitung sendiri-sendiri, sebagian tombolnya tidak
// membuka apa pun, dan sebagian angkanya selalu kosong. Sekarang satu halaman:
// dihitung dari baris yang sama dengan Beranda (services/angkaAdmin.ts), dan
// setiap baris membuka berkasnya.
//
// Peran tanpa akses order (keuangan) melihat ringkasan dari server dan bagian
// uang keluar. Sumber yang belum termuat disebut, tidak ditulis nol.
import React, { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, Download } from 'lucide-react';
import { UserRole } from '../../../types';
import { hitungAngka, kalimatTempo, kalimatUbah, lamaJam, RENTANG, type Rentang } from '../../../services/angkaAdmin';
import { perluDibayar, type BerkasAdmin, type SumberAdmin } from '../../../services/berkasAdmin';
import { mintaStatistik, mintaTimMarketing, profilMitra, type KunciSumber, type StatistikAdmin, type TimMarketing } from '../../../services/adminBerkas';
import { getOnlineUsers, type OnlineUsersResult } from '../../../services/supabaseService';
import { sanitizeCsvCell } from '../../../services/b2bSecurity';
import { maskAmount } from '../../../services/opsInsurerSecurity';
import { AngkaRingkas, Baris, BatangNama, GagalSegar, GrafikBulan, Grup, Kerangka, Kosong, type AngkaBaris, type BatangIsi } from '../../shared/meja/Halaman';
import { rupiah, rupiahRingkas, tanggal } from '../../shared/meja/format';
import { AlatAdmin } from './BerandaAdmin';
import { useSamarAdmin } from './samarAdmin';
import type { GagalMuat } from './useBerkasAdmin';

interface Props {
  peran: string;
  data: SumberAdmin;
  berkas: BerkasAdmin[];
  memuat: boolean;
  menyegarkan: boolean;
  gagal: GagalMuat | null;
  belum: ReadonlySet<KunciSumber>;
  diperbarui: number | null;
  onUlang: () => void;
  onBerkas: (id: string) => void;
  /** Kosong bagi peran yang tidak punya pekerjaan berkas. */
  onKembali?: () => void;
}

const NAMA_PERAN: Record<string, string> = {
  AGENT: 'mitra', CUSTOMER: 'nasabah', B2B_CLIENT: 'klien B2B', OPERATOR: 'operator', MARKETING: 'marketing', INSURANCE_ADMIN: 'asuransi',
  ADMIN: 'admin', MASTER_ADMIN: 'admin', FINANCE: 'keuangan', FINANCE_MANAGER: 'keuangan', FINANCE_DIRECTOR: 'keuangan',
};
/** "12 orang sedang membuka aplikasi: 8 mitra, 3 nasabah, 1 admin." */
export function kalimatOnline(o: OnlineUsersResult | null): string {
  if (!o || o.total < 1) return '';
  const peta = new Map<string, number>();
  for (const [peran, n] of Object.entries(o.byRole)) { const nama = NAMA_PERAN[peran] ?? 'lainnya'; peta.set(nama, (peta.get(nama) ?? 0) + n); }
  const rinci = [...peta].sort((a, b) => b[1] - a[1]).map(([nama, n]) => `${n} ${nama}`).join(', ');
  return `${o.total} orang sedang membuka aplikasi${rinci ? `: ${rinci}` : ''}.`;
}

const persen = (n: number, dari: number) => (dari > 0 ? Math.round((n / dari) * 100) : 0);
const TAMPIL_POLIS = 8;

const AngkaBisnis: React.FC<Props> = ({ peran, data, berkas, memuat, menyegarkan, gagal, belum, diperbarui, onUlang, onBerkas, onKembali }) => {
  const [samar] = useSamarAdmin();
  const uang = (n: number) => maskAmount(rupiahRingkas(n), samar);
  const penuh = (n: number) => maskAmount(rupiah(n), samar);
  const [rentang, setRentang] = useState<Rentang>(30);
  const [bulanPilih, setBulanPilih] = useState<string | null>(null);

  const [statistik, setStatistik] = useState<StatistikAdmin | null>(null);
  const [statistikGagal, setStatistikGagal] = useState(false);
  const [tim, setTim] = useState<TimMarketing[]>([]);
  const [online, setOnline] = useState<OnlineUsersResult | null>(null);
  const [namaMitra, setNamaMitra] = useState<Record<string, string>>({});
  const pimpinan = peran === UserRole.MASTER_ADMIN;

  // Tambahan dari server: komisi yang belum cair, tim marketing, dan siapa yang
  // sedang online. Ikut dimuat ulang bersama berkasnya.
  useEffect(() => {
    let hidup = true;
    mintaStatistik().then((s) => { if (hidup) { setStatistik(s); setStatistikGagal(false); } }).catch(() => { if (hidup) setStatistikGagal(true); });
    if (pimpinan) {
      mintaTimMarketing().then((t) => { if (hidup) setTim(t); }).catch(() => { /* bagian ini cukup tidak tampil */ });
      void getOnlineUsers().then((o) => { if (hidup) setOnline(o); }).catch(() => { /* idem */ });
    }
    return () => { hidup = false; };
  }, [pimpinan, diperbarui]);

  const punyaOrder = !!data.orders;
  const a = useMemo(() => hitungAngka(data, rentang), [data, rentang]);
  const dibayar = useMemo(() => berkas.filter(perluDibayar), [berkas]);

  // Nama mitra: dari ringkasan server bila ada, sisanya ditanyakan satu per satu (paling banyak lima).
  const idMitra = a.mitra.map((m) => m.id).join(',');
  useEffect(() => {
    const kenal: Record<string, string> = Object.fromEntries((statistik?.topAgents ?? []).map((m) => [m.agent_id, m.name]));
    const cari = idMitra.split(',').filter((id) => id && !kenal[id]);
    let hidup = true;
    setNamaMitra((lama) => ({ ...lama, ...kenal }));
    void Promise.all(cari.map(async (id) => [id, (await profilMitra(id))?.name] as const)).then((isi) => {
      if (hidup) setNamaMitra((lama) => ({ ...lama, ...Object.fromEntries(isi.filter((x): x is readonly [string, string] => !!x[1])) }));
    });
    return () => { hidup = false; };
  }, [idMitra, statistik]);

  const aktif = a.bulan.find((m) => m.kunci === bulanPilih) ?? [...a.bulan].reverse().find((m) => m.nilai > 0) ?? a.bulan[a.bulan.length - 1];
  const rentangPilih = RENTANG.find((r) => r.id === rentang)!;
  const lewat = a.tagihan.tempo[0];
  const uangKurang = belum.has('klaim') || belum.has('penarikan');

  const unduh = () => {
    const isi = ['bulan,premi_terbit_rupiah,jumlah_polis', ...a.bulan.map((m) => [sanitizeCsvCell(m.panjang, true), sanitizeCsvCell(m.nilai), sanitizeCsvCell(m.isi.reduce((n, x) => n + x.polis, 0))].join(','))].join('\n');
    const url = URL.createObjectURL(new Blob([isi], { type: 'text/csv;charset=utf-8' }));
    const tautan = document.createElement('a');
    tautan.href = url; tautan.download = `SurePath-Premi-${new Date().toISOString().slice(0, 10)}.csv`; tautan.click();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  };

  const kepala = (
    <>
      {onKembali && <button type="button" className="mj-b" data-kecil data-jenis="polos" onClick={onKembali}><ChevronLeft size={17} aria-hidden />Kembali ke pekerjaan</button>}
      <header className="mj-kepala">
        <div><h1 id="admin-angka-title">Angka bisnis</h1><p>Dihitung dari data yang sama dengan Beranda.</p></div>
        <div className="mj-kepala__alat">
          <AlatAdmin menyegarkan={menyegarkan} diperbarui={diperbarui} onUlang={onUlang} />
          {punyaOrder && !samar && a.bulan.some((m) => m.nilai > 0) && <button type="button" className="mj-bulat" onClick={unduh} aria-label="Unduh premi per bulan (CSV)" title="Unduh premi per bulan (CSV)"><Download size={18} aria-hidden /></button>}
        </div>
      </header>
      <div className="mj-srg mj-rentang" role="group" aria-label="Rentang waktu">
        {RENTANG.map((r) => <button key={r.id} type="button" aria-pressed={rentang === r.id} onClick={() => setRentang(r.id)}>{r.label}</button>)}
      </div>
    </>
  );

  if (memuat) return <div className="mj-wadah mj-hal mj-angka-hal">{kepala}<Kerangka angka baris={3} label="Memuat angka bisnis" /></div>;

  const ringkas: AngkaBaris[] = punyaOrder ? [
    { id: 'premi', label: 'Premi terbit', nilai: uang(a.premi), ket: kalimatUbah(a, rentang), nada: a.ubah !== null && a.ubah > 0 ? 'ok' : undefined },
    { id: 'polis', label: 'Polis terbit', nilai: String(a.polis), ket: `${a.polisDulu} di ${rentangPilih.dulu}` },
    { id: 'masuk', label: 'Order masuk', nilai: String(a.corong.masuk), ket: a.corong.batal ? `${a.corong.batal} ditolak atau batal` : 'Tidak ada yang batal' },
    { id: 'tagihan', label: 'Belum dibayar nasabah', nilai: uang(a.tagihan.nilai), ket: lewat.jumlah ? `${lewat.jumlah} lewat jatuh tempo` : `${a.tagihan.jumlah} tagihan`, nada: lewat.jumlah ? 'merah' : undefined },
  ] : statistik ? [
    { id: 'premi', label: 'Premi terbit', nilai: uang(statistik.totalPremiumIssued), ket: 'Sejak awal' },
    { id: 'masuk', label: 'Premi dibayar nasabah', nilai: uang(statistik.totalPremiumPaid), ket: 'Sejak awal' },
    { id: 'komisi', label: 'Komisi belum cair', nilai: uang(statistik.pendingCommissions), ket: 'Hak mitra' },
  ] : [];

  const corong: BatangIsi[] = [
    { id: 'masuk', nama: 'Masuk', nilai: a.corong.masuk, teks: String(a.corong.masuk) },
    ...([['disetujui', 'Disetujui', a.corong.disetujui], ['dibayar', 'Dibayar', a.corong.dibayar], ['terbit', 'Polis terbit', a.corong.terbit]] as const)
      .map(([id, nama, n]) => ({ id, nama, nilai: n, teks: `${n} (${persen(n, a.corong.masuk)}%)` })),
  ];
  const tempo: BatangIsi[] = a.tagihan.tempo.map((t) => ({ id: t.id, nama: `${t.label}, ${t.jumlah}`, nilai: t.nilai, teks: uang(t.nilai), nada: t.id === 'lewat' ? 'merah' : t.id === 'dekat' ? 'emas' : undefined }));
  const batangUang = (isi: typeof a.produk): BatangIsi[] => isi.map((x) => ({ id: x.id, nama: x.nama, nilai: x.nilai, teks: uang(x.nilai) }));

  const keluar: AngkaBaris[] = [
    ...(data.klaim || data.penarikan || uangKurang ? [{ id: 'tunggu', label: 'Perlu dibayar sekarang', nilai: uangKurang ? 'Belum lengkap' : uang(dibayar.reduce((n, b) => n + (Number(b.nilai) || 0), 0)), ket: `${dibayar.length} berkas di Beranda`, nada: dibayar.length ? 'emas' as const : undefined }] : []),
    ...(data.klaim ? [{ id: 'klaim', label: 'Klaim dibayar', nilai: uang(a.keluar.klaimDibayar), ket: `${a.keluar.klaimJumlah} klaim, ${rentangPilih.label}` }] : []),
    ...(data.penarikan ? [{ id: 'tarik', label: 'Penarikan cair', nilai: uang(a.keluar.tarikCair), ket: `${a.keluar.tarikJumlah} penarikan, ${rentangPilih.label}` }] : []),
    ...(statistik && punyaOrder ? [{ id: 'komisi', label: 'Komisi belum cair', nilai: uang(statistik.pendingCommissions), ket: 'Hak mitra' }] : []),
  ];

  const kosong = punyaOrder && !data.orders?.length && !data.batches?.length;
  const orang = kalimatOnline(online);

  return (
    <div className="mj-wadah mj-hal mj-angka-hal">
      {kepala}
      {gagal && <GagalSegar isi={gagal.sebagian ? gagal.isi : 'Data terbaru belum bisa dimuat. Yang tampil adalah data terakhir.'} label="Coba lagi" onUlang={onUlang} />}
      {!punyaOrder && !statistik && statistikGagal && <Grup><Kosong gagal ikon="trend" judul="Angka belum bisa dimuat" isi="Periksa koneksi internet Anda, lalu coba lagi." tombol={{ label: 'Coba lagi', onPilih: onUlang, utama: true, sibuk: menyegarkan }} /></Grup>}
      {ringkas.length > 0 && <AngkaRingkas label="Ringkasan" angka={ringkas} />}

      {kosong ? (
        <Grup><Kosong ikon="trend" judul="Belum ada yang bisa dihitung" isi="Grafiknya terisi setelah order pertama masuk." /></Grup>
      ) : punyaOrder && (
        <>
          <section className="mj-lbr" aria-labelledby="angka-premi">
            <header><div><h2 id="angka-premi">Premi terbit 12 bulan terakhir</h2><p>Pilih satu bulan untuk melihat polisnya.</p></div></header>
            <p className="mj-batang__baca" aria-live="polite"><b>{penuh(aktif.nilai)}</b><span>{aktif.panjang}, {aktif.isi.reduce((n, x) => n + x.polis, 0)} polis</span></p>
            <GrafikBulan bulan={a.bulan} aktif={aktif.kunci} onPilih={setBulanPilih} label="Premi per bulan" teks={penuh} />
          </section>
          {aktif.isi.length > 0 && (
            <Grup judul={`Polis ${aktif.panjang}`} hitung={aktif.isi.length}>
              {aktif.isi.slice(0, TAMPIL_POLIS).map((x) => <Baris key={x.id} ikon={x.jenis === 'batch' ? 'box' : 'car'} judul={x.judul} ket={x.ket} kanan={penuh(x.nilai)} status={x.asuransi} onBuka={() => onBerkas(`${x.jenis}-${x.id}`)} />)}
              {aktif.isi.length > TAMPIL_POLIS && <p className="mj-sepi">{aktif.isi.length - TAMPIL_POLIS} polis lainnya ada di menu Order polis.</p>}
            </Grup>
          )}

          <div className="mj-kolom" data-kolom="rata">
            <section className="mj-lbr" aria-labelledby="angka-corong">
              <header><div><h2 id="angka-corong">Perjalanan order</h2><p>{a.jamTerbit !== null ? `Dari masuk sampai polis terbit biasanya ${lamaJam(a.jamTerbit)}.` : `Order yang masuk dalam ${rentangPilih.label} terakhir.`}</p></div></header>
              {a.corong.masuk ? <BatangNama isi={corong} puncak={a.corong.masuk} /> : <p className="mj-sepi">Belum ada order dalam {rentangPilih.label} terakhir.</p>}
            </section>
            <section className="mj-lbr" aria-labelledby="angka-tagihan">
              <header><div><h2 id="angka-tagihan">Tagihan nasabah</h2><p>{a.tagihan.jumlah ? `${a.tagihan.jumlah} tagihan, dikelompokkan menurut jatuh temponya.` : 'Semua sudah dibayar.'}</p></div></header>
              {a.tagihan.jumlah > 0 && <BatangNama isi={tempo} />}
            </section>
          </div>

          {a.tagihan.teratas.length > 0 && (
            <Grup judul="Tagihan yang paling mendesak">
              {a.tagihan.teratas.map((x) => <Baris key={x.id} ikon={x.jenis === 'batch' ? 'box' : 'wallet'} judul={x.judul} ket={x.ket} kanan={penuh(x.nilai)} status={kalimatTempo(x.sisa)} nada={x.sisa < 0 ? 'merah' : x.sisa <= 7 ? 'emas' : undefined} onBuka={() => onBerkas(`${x.jenis}-${x.id}`)} />)}
            </Grup>
          )}

          <div className="mj-kolom" data-kolom="rata">
            <section className="mj-lbr" aria-labelledby="angka-produk">
              <header><div><h2 id="angka-produk">Premi per produk</h2><p>Polis terbit dalam {rentangPilih.label} terakhir</p></div></header>
              {a.produk.length ? <BatangNama isi={batangUang(a.produk)} /> : <p className="mj-sepi">Belum ada polis terbit.</p>}
            </section>
            <section className="mj-lbr" aria-labelledby="angka-asuransi">
              <header><div><h2 id="angka-asuransi">Premi per asuransi</h2><p>Polis terbit dalam {rentangPilih.label} terakhir</p></div></header>
              {a.asuransi.length ? <BatangNama isi={batangUang(a.asuransi)} /> : <p className="mj-sepi">Belum ada polis terbit.</p>}
            </section>
          </div>

          <div className="mj-kolom" data-kolom="rata">
            <Grup judul="Mitra dengan premi terbesar">
              {a.mitra.length ? a.mitra.map((m, i) => <Baris key={m.id} ikon={i === 0 ? 'rank' : 'profile'} judul={namaMitra[m.id] ?? 'Mitra'} ket={`${m.jumlah} polis terbit`} kanan={uang(m.nilai)} />)
                : <Kosong ikon="network" judul="Belum ada penjualan mitra" isi={`Belum ada polis mitra yang terbit dalam ${rentangPilih.label} terakhir.`} />}
            </Grup>
            <Grup judul="Polis yang segera habis" hitung={a.habis.length || undefined}>
              {a.habis.length ? a.habis.slice(0, 5).map((x) => <Baris key={x.id} ikon="calendar" judul={x.judul} ket={x.ket} kanan={penuh(x.nilai)} status={x.hari === 0 ? 'Habis hari ini' : `Habis ${x.hari} hari lagi, ${tanggal(x.berakhir)}`} nada={x.hari <= 14 ? 'emas' : undefined} onBuka={() => onBerkas(`order-${x.id}`)} />)
                : <Kosong ikon="calendar" judul="Tidak ada yang habis" isi="Belum ada polis yang berakhir dalam 60 hari ke depan." />}
            </Grup>
          </div>
        </>
      )}

      {keluar.length > 0 && <><h2 className="mj-hal__h2">Uang keluar</h2><AngkaRingkas label="Uang keluar" angka={keluar} /></>}

      {tim.length > 0 && (
        <Grup judul="Tim marketing" hitung={tim.length}>
          {tim.map((m) => <Baris key={m.id} ikon="profile" judul={m.name} ket={`${m.jumlah_agen} mitra dibina`} kanan={`${persen(m.agen_produktif, m.jumlah_agen)}% aktif menjual`} />)}
        </Grup>
      )}
      {orang && <p className="mj-hal__catatan">{orang}</p>}
    </div>
  );
};

export default AngkaBisnis;
