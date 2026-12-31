// Potongan yang dipakai semua layar pembukuan: memuat data, masuk ulang untuk
// langkah penting, pilihan periode, dan susunan jurnal.
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { supabase } from '../../../services/db';
import { GalatKeuangan } from '../../../services/akuntansi/api';
import type { BarisSusunan, SaldoAkun } from '../../../services/akuntansi/tipe';
import { geserBulan, hariIniWib, namaBulan, rentangBulan, rentangKuartal, rentangTahun, type Rentang } from '../../../services/akuntansi/periode';
import { useToast } from '../../ui/Toast';
import Lembar from '../../shared/meja/Lembar';
import { Tombol } from '../../shared/meja/Meja';
import { Grup, Kerangka, Kosong } from '../../shared/meja/Halaman';
import { maskAmount } from '../../../services/opsInsurerSecurity';
import { rupiah, rupiahRingkas } from '../../shared/meja/format';
import { useSamarAdmin } from '../meja/samarAdmin';
import '../../../src/styles/keuangan.css';

export const kalimat = (e: unknown) => (e instanceof Error && e.message ? e.message : 'Belum berhasil. Coba lagi.');

export interface Muatan<T> { data: T | null; memuat: boolean; gagal: string; pada: number | null; ulang: () => Promise<void> }
/** Memuat data dan menyimpan yang terakhir. Jawaban yang datang terlambat dibuang. */
export function useMuat<T>(ambil: () => Promise<T>, kunci: string): Muatan<T> {
  const [isi, setIsi] = useState<{ data: T; kunci: string; pada: number } | null>(null);
  const [memuat, setMemuat] = useState(true);
  const [gagal, setGagal] = useState('');
  const nomor = useRef(0), fungsi = useRef(ambil);
  fungsi.current = ambil;
  const ulang = useCallback(async () => {
    const n = ++nomor.current;
    setMemuat(true);
    try {
      const data = await fungsi.current();
      if (n !== nomor.current) return;
      setIsi({ data, kunci, pada: Date.now() }); setGagal('');
    } catch (e) { if (n === nomor.current) setGagal(kalimat(e)); }
    if (n === nomor.current) setMemuat(false);
  }, [kunci]);
  useEffect(() => { const n = nomor; void ulang(); return () => { n.current++; }; }, [ulang]);
  return { data: isi?.kunci === kunci ? isi.data : null, memuat, gagal, pada: isi?.pada ?? null, ulang };
}
export const BelumAda: React.FC<{ m: Pick<Muatan<unknown>, 'gagal' | 'memuat' | 'ulang'>; label: string; angka?: boolean; baris?: number }> = ({ m, label, angka, baris }) => (
  m.gagal && !m.memuat
    ? <Grup><Kosong gagal ikon="wallet" judul="Belum bisa dimuat" isi={m.gagal} tombol={{ label: 'Coba lagi', onPilih: () => void m.ulang(), utama: true }} /></Grup>
    : <Kerangka angka={angka} baris={baris} label={label} />
);

/** Angka yang ikut disembunyikan saat layar dibagikan. */
export function useUang() {
  const [samar] = useSamarAdmin();
  return useMemo(() => ({ penuh: (n: number) => maskAmount(n < 0 ? `-${rupiah(-n)}` : rupiah(n), samar), ringkas: (n: number) => maskAmount(n < 0 ? `-${rupiahRingkas(-n)}` : rupiahRingkas(n), samar) }), [samar]);
}

// ── Masuk ulang ─────────────────────────────────────────────────────────────
type Jalan = <T>(kerja: () => Promise<T>) => Promise<T>;
const MasukUlang = createContext<Jalan>((k) => k());
/** Menjalankan langkah penting. Bila server minta masuk ulang, kata sandi ditanya lalu langkahnya diulang sekali. */
export const useLangkahPenting = () => useContext(MasukUlang);
export const PenyediaMasukUlang: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [tunggu, setTunggu] = useState<{ lanjut: () => void; batal: () => void } | null>(null);
  const [sandi, setSandi] = useState('');
  const [sibuk, setSibuk] = useState(false);
  const [galat, setGalat] = useState('');
  const jalan = useCallback<Jalan>(async (kerja) => {
    try { return await kerja(); } catch (e) {
      if (!(e instanceof GalatKeuangan) || e.kode !== 'REAUTH_REQUIRED') throw e;
      await new Promise<void>((lanjut, tolak) => setTunggu({ lanjut, batal: () => tolak(new Error('Dibatalkan. Belum ada yang berubah.')) }));
      return kerja();
    }
  }, []);
  const tutup = (jadi: boolean) => { const t = tunggu; setTunggu(null); setSandi(''); setGalat(''); if (jadi) t?.lanjut(); else t?.batal(); };
  const masuk = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sandi || sibuk) return;
    setSibuk(true); setGalat('');
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user?.email) throw new Error();
      const { error } = await supabase.auth.signInWithPassword({ email: user.email, password: sandi });
      if (error) setGalat('Kata sandinya belum cocok.'); else tutup(true);
    } catch { setGalat('Belum bisa diperiksa. Periksa koneksi Anda, lalu coba lagi.'); }
    setSibuk(false);
  };
  return (
    <MasukUlang.Provider value={jalan}>
      {children}
      <Lembar buka={!!tunggu} onTutup={() => tutup(false)} judul="Pastikan ini Anda" labelTutup="Batal">
        <form className="ku-form" onSubmit={(e) => void masuk(e)}>
          <p>Langkah ini mengubah pembukuan. Masukkan kata sandi Anda untuk melanjutkan.</p>
          <label className="mj-isian">Kata sandi<input type="password" autoComplete="current-password" value={sandi} onChange={(e) => setSandi(e.target.value)} /></label>
          {galat && <div className="mj-galat" role="alert">{galat}</div>}
          <Tombol jenis="utama" type="submit" sibuk={sibuk} disabled={!sandi}>Lanjutkan</Tombol>
          <small>Biasa masuk dengan Google? Keluar lalu masuk lagi, kemudian ulangi langkah ini dalam 15 menit.</small>
        </form>
      </Lembar>
    </MasukUlang.Provider>
  );
};

/** Menjalankan satu tindakan: tombol sibuk, galat jadi kalimat, dan kabar bila berhasil. */
export function useTindakan() {
  const toast = useToast();
  const penting = useLangkahPenting();
  const [sibuk, setSibuk] = useState('');
  const lakukan = useCallback(async <T,>(id: string, kerja: () => Promise<T>, berhasil?: string | ((x: T) => string)): Promise<T | null> => {
    setSibuk(id);
    try { const x = await penting(kerja); if (berhasil) toast.success(typeof berhasil === 'string' ? berhasil : berhasil(x)); return x; } catch (e) { toast.error(kalimat(e)); return null; } finally { setSibuk(''); }
  }, [penting, toast]);
  return { sibuk, lakukan };
}

// ── Periode ─────────────────────────────────────────────────────────────────
type Jenis = 'bulan' | 'kuartal' | 'tahun';
export function usePeriode(awal: Jenis = 'bulan') {
  const hariIni = hariIniWib();
  const [jenis, setJenis] = useState<Jenis>(awal);
  const [bulan, setBulan] = useState(hariIni.slice(0, 7));
  const y = +bulan.slice(0, 4), q = Math.ceil(+bulan.slice(5, 7) / 3);
  const rentang: Rentang = jenis === 'bulan' ? rentangBulan(bulan, hariIni) : jenis === 'kuartal' ? rentangKuartal(y, q, hariIni) : rentangTahun(y, hariIni);
  const geser = (n: number) => setBulan((b) => geserBulan(b, n * (jenis === 'bulan' ? 1 : jenis === 'kuartal' ? 3 : 12)));
  const bisaMaju = rentang.to < hariIni;
  return { jenis, setJenis, rentang, geser, bisaMaju, setBulan };
}
export const PilihPeriode: React.FC<{ p: ReturnType<typeof usePeriode>; tanpaKuartal?: boolean }> = ({ p, tanpaKuartal }) => (
  <div className="mj-saring-alat">
    <div className="mj-srg" role="group" aria-label="Panjang periode">
      {([['bulan', 'Bulan'], ...(tanpaKuartal ? [] : [['kuartal', 'Kuartal']]), ['tahun', 'Tahun']] as Array<[Jenis, string]>).map(([id, label]) => <button key={id} type="button" aria-pressed={p.jenis === id} onClick={() => p.setJenis(id)}>{label}</button>)}
    </div>
    <div className="ku-periode">
      <button type="button" className="mj-bulat" onClick={() => p.geser(-1)} aria-label="Periode sebelumnya"><ChevronLeft size={18} aria-hidden /></button>
      <b aria-live="polite">{p.rentang.label}</b>
      <button type="button" className="mj-bulat" onClick={() => p.geser(1)} disabled={!p.bisaMaju} aria-label="Periode berikutnya"><ChevronRight size={18} aria-hidden /></button>
    </div>
  </div>
);
export { namaBulan };

// ── Jurnal ──────────────────────────────────────────────────────────────────
/** Debit dan kredit berdampingan, dengan jumlahnya. */
export const SusunanJurnal: React.FC<{ baris: Array<{ nama: string; debit: number; kredit: number }> }> = ({ baris }) => {
  const uang = useUang();
  const n = (k: 'debit' | 'kredit') => baris.reduce((a, b) => a + b[k], 0);
  return (
    <div className="ku-susun" role="table" aria-label="Susunan jurnal">
      <div data-kepala role="row"><span role="columnheader">Akun</span><span role="columnheader">Debit</span><span role="columnheader">Kredit</span></div>
      {baris.map((b, i) => <div key={i} role="row"><span role="cell" data-kredit={b.kredit ? '' : undefined}>{b.nama}</span><span role="cell">{b.debit ? uang.penuh(b.debit) : ''}</span><span role="cell">{b.kredit ? uang.penuh(b.kredit) : ''}</span></div>)}
      <div data-jumlah role="row"><span role="cell">Jumlah</span><span role="cell">{uang.penuh(n('debit'))}</span><span role="cell">{uang.penuh(n('kredit'))}</span></div>
    </div>
  );
};
export const keSusunan = (lines: BarisSusunan[], akun: SaldoAkun[] | null) => lines.map((l) => ({ nama: akun?.find((a) => a.code === l.a)?.name ?? `Akun ${l.a}`, debit: l.d ?? 0, kredit: l.c ?? 0 }));

/** Isian rupiah: titik ribuan saat mengetik, angka bulat saat dikirim. */
export const IsianUang: React.FC<{ label: string; nilai: number | null; onUbah: (n: number | null) => void; ket?: string; wajib?: boolean }> = ({ label, nilai, onUbah, ket, wajib }) => (
  <label className="mj-isian">{label}
    <input inputMode="numeric" autoComplete="off" placeholder="Rp 0" required={wajib} value={nilai === null ? '' : `Rp ${nilai.toLocaleString('id-ID')}`} onChange={(e) => { const d = e.target.value.replace(/\D/g, '').slice(0, 13); onUbah(d ? Number(d) : null); }} />
    {ket && <small>{ket}</small>}
  </label>
);
export const kunciBaru = () => crypto.randomUUID();

/** Baris jurnal yang ditulis orang. `ins` dan `ref` hanya untuk utang premi dan piutang komisi, supaya umurnya terbaca per order. */
export interface BarisTulis { a: string; d: number | null; c: number | null; ins?: string; ref?: string }
export const barisKosong = (): BarisTulis[] => [{ a: '', d: null, c: null }, { a: '', d: null, c: null }];
const PER_ORDER = new Set(['2120', '1210']);
export const barisKirim = (b: BarisTulis[]) => b.filter((x) => x.a && (x.d || x.c)).map((x) => ({ a: x.a, ...(x.d ? { d: x.d } : {}), ...(x.c ? { c: x.c } : {}), ...(PER_ORDER.has(x.a) && x.ins ? { insurer_id: x.ins } : {}), ...(PER_ORDER.has(x.a) && x.ref?.trim() ? { ref: x.ref.trim() } : {}) }));
export const EditorJurnal: React.FC<{ akun: SaldoAkun[]; baris: BarisTulis[]; onUbah: (b: BarisTulis[]) => void; asuransi?: Array<{ id: string; nama: string }>; batas?: number }> = ({ akun, baris, onUbah, asuransi, batas = 20 }) => {
  const uang = useUang();
  const ubah = (i: number, x: Partial<BarisTulis>) => onUbah(baris.map((b, n) => (n === i ? { ...b, ...x } : b)));
  const n = (k: 'd' | 'c') => baris.reduce((a, b) => a + (b[k] ?? 0), 0), beda = n('d') - n('c');
  return (
    <>
      {baris.map((b, i) => (
        <div key={i} className="ku-form">
          <label className="mj-isian">Akun {i + 1}<select value={b.a} onChange={(e) => ubah(i, { a: e.target.value })}><option value="">Pilih akun</option>{akun.map((a) => <option key={a.code} value={a.code}>{a.code} {a.name}</option>)}</select></label>
          {asuransi && PER_ORDER.has(b.a) && (
            <div className="ku-form__dua">
              <label className="mj-isian">Asuransi<select value={b.ins ?? ''} onChange={(e) => ubah(i, { ins: e.target.value })}><option value="">Pilih asuransi</option>{asuransi.map((a) => <option key={a.id} value={a.id}>{a.nama}</option>)}</select></label>
              <label className="mj-isian">Nomor polis atau order<input value={b.ref ?? ''} maxLength={60} onChange={(e) => ubah(i, { ref: e.target.value })} /></label>
            </div>
          )}
          <div className="ku-form__dua"><IsianUang label="Debit" nilai={b.d} onUbah={(x) => ubah(i, { d: x, ...(x ? { c: null } : {}) })} /><IsianUang label="Kredit" nilai={b.c} onUbah={(x) => ubah(i, { c: x, ...(x ? { d: null } : {}) })} /></div>
        </div>
      ))}
      {baris.length < batas && <Tombol kecil onClick={() => onUbah([...baris, { a: '', d: null, c: null }])}><Plus size={16} aria-hidden />Tambah baris</Tombol>}
      {beda !== 0 && <p aria-live="polite">{beda > 0 ? 'Debit' : 'Kredit'} masih lebih {uang.penuh(Math.abs(beda))}.</p>}
    </>
  );
};
