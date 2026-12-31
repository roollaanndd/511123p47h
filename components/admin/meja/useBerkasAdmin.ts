// Memuat semua pekerjaan Admin sekali di satu tempat (v2.94.0), lalu menyusunnya
// menjadi berkas. Beranda, menu, hitungan di rel, pencarian dan notifikasi
// memakai hasil yang sama, jadi angkanya tidak bisa berbeda antar layar.
//
// Setiap sumber berdiri sendiri: yang gagal memakai data terakhirnya dan disebut
// namanya, yang lain tetap bisa dikerjakan. Sumber yang menunya tidak boleh
// dibuka peran ini tidak pernah diminta ke server.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { IZIN_SUMBER, NAMA_SUMBER, muatSumber, sumberUntuk, type KunciSumber } from '../../../services/adminBerkas';
import { susunBerkasAdmin, untukOperator, type BerkasAdmin, type SumberAdmin } from '../../../services/berkasAdmin';

// Pemuatan berkala sengaja jarang: notifikasi admin yang diperiksa tiap menit
// (AdminPortal) memicu pemuatan begitu ada yang baru. Server menghitung setiap
// pembacaan daftar nasabah, jadi memuat tanpa sebab hanya menambah alarm palsu.
const JEDA = 10 * 60_000;

export interface DataBerkasAdmin {
  berkas: BerkasAdmin[];
  /** Baris aslinya, untuk Angka bisnis. Sumber yang belum termuat tidak ada isinya. */
  data: SumberAdmin;
  /** false bila tidak satu pun sumber boleh dibuka peran ini. */
  punyaSumber: boolean;
  memuat: boolean;
  menyegarkan: boolean;
  /** Kegagalan yang menyangkut menu ini saja; Beranda menyangkut semua sumber. */
  gagalUntuk: (menu: string) => GagalMuat | null;
  /** Sumber yang belum pernah termuat, jadi jumlahnya tidak boleh ditulis nol. */
  belum: ReadonlySet<KunciSumber>;
  diperbarui: number | null;
  muat: () => void;
}

export interface GagalMuat {
  /** Kalimat siap tampil. */
  isi: string;
  /** Sebagian sumber lain berhasil dimuat. */
  sebagian: boolean;
}

export const kalimatGagal = (kunci: KunciSumber[], total: number): string | null => {
  if (!kunci.length) return null;
  if (kunci.length === total) return 'Periksa koneksi internet Anda, lalu coba lagi.';
  const nama = kunci.map((k) => NAMA_SUMBER[k]);
  return `Bagian ${nama.length > 1 ? `${nama.slice(0, -1).join(', ')} dan ${nama[nama.length - 1]}` : nama[0]} belum bisa dimuat. Yang lain tetap bisa dikerjakan.`;
};

/** Menu hanya mengabarkan sumbernya sendiri: penarikan yang gagal bukan urusan menu Klaim. */
export function gagalDiMenu(menu: string, sumber: KunciSumber[], rusak: KunciSumber[]): GagalMuat | null {
  const punya = menu === 'dashboard' ? sumber : sumber.filter((k) => IZIN_SUMBER[k].includes(menu));
  const isi = kalimatGagal(punya.filter((k) => rusak.includes(k)), punya.length);
  return isi ? { isi, sebagian: punya.some((k) => !rusak.includes(k)) } : null;
}

export function useBerkasAdmin(izin: ReadonlySet<string>, operator = false): DataBerkasAdmin {
  const kunciIzin = sumberUntuk(izin).join(',');
  const sumber = useMemo(() => (kunciIzin ? (kunciIzin.split(',') as KunciSumber[]) : []), [kunciIzin]);
  const [data, setData] = useState<SumberAdmin>({});
  const [memuat, setMemuat] = useState(true);
  const [menyegarkan, setMenyegarkan] = useState(false);
  const [gagal, setGagal] = useState<KunciSumber[]>([]);
  const [pernah, setPernah] = useState<ReadonlySet<KunciSumber>>(new Set());
  const [diperbarui, setDiperbarui] = useState<number | null>(null);
  const [kini, setKini] = useState(() => Date.now());
  const hidup = useRef(true);
  const giliran = useRef(0);
  const sedang = useRef(false);
  const lagi = useRef(false);
  const terakhir = useRef(0);
  const terbaru = useRef<() => void>(() => { /* diisi di bawah */ });
  useEffect(() => { hidup.current = true; return () => { hidup.current = false; }; }, []);

  const muat = useCallback(async () => {
    // Permintaan di tengah jalan tidak hilang: setelah keputusan tersimpan,
    // daftar harus dimuat ulang walaupun pemuatan berkala sedang berjalan.
    if (sedang.current) { lagi.current = true; return; }
    if (!sumber.length) { setMemuat(false); return; }
    sedang.current = true;
    terakhir.current = Date.now();
    const nomor = ++giliran.current;
    setMenyegarkan(true);
    const hasil = await Promise.allSettled(sumber.map((k) => muatSumber(k)));
    sedang.current = false;
    if (!hidup.current) return;
    if (nomor === giliran.current) {
      const isi: SumberAdmin = {};
      const rusak: KunciSumber[] = [];
      hasil.forEach((r, i) => {
        if (r.status === 'fulfilled') Object.assign(isi, r.value);
        else { rusak.push(sumber[i]); console.error(`useBerkasAdmin ${sumber[i]}:`, r.reason); }
      });
      setData((lama) => ({ ...lama, ...isi }));
      setGagal(rusak);
      setPernah((lama) => new Set([...lama, ...sumber.filter((k) => !rusak.includes(k))]));
      setKini(Date.now());
      if (rusak.length < sumber.length) setDiperbarui(Date.now());
    }
    if (lagi.current) { lagi.current = false; terbaru.current(); return; }
    setMemuat(false);
    setMenyegarkan(false);
  }, [sumber]);
  terbaru.current = () => { void muat(); };

  useEffect(() => {
    // Izin bisa berubah lewat Pengaturan: data menu yang dicabut ikut dibuang.
    giliran.current += 1;
    setData({}); setMemuat(sumber.length > 0); setGagal([]); setPernah(new Set());
    void muat();
    const jam = window.setInterval(() => { if (document.visibilityState === 'visible') void muat(); }, JEDA);
    const terlihat = () => { if (document.visibilityState === 'visible' && Date.now() - terakhir.current > 3 * 60_000) void muat(); };
    document.addEventListener('visibilitychange', terlihat);
    return () => { window.clearInterval(jam); document.removeEventListener('visibilitychange', terlihat); };
  }, [muat, sumber.length]);

  const berkas = useMemo(() => { const semua = susunBerkasAdmin(data, kini); return operator ? untukOperator(semua) : semua; }, [data, kini, operator]);
  const belum = useMemo(() => new Set(gagal.filter((k) => !pernah.has(k))), [gagal, pernah]);
  const gagalUntuk = useCallback((menu: string) => gagalDiMenu(menu, sumber, gagal), [sumber, gagal]);
  return { berkas, data, punyaSumber: sumber.length > 0, memuat, menyegarkan, gagalUntuk, belum, diperbarui, muat: useCallback(() => { void muat(); }, [muat]) };
}
