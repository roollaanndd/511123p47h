// Meja — daftar pekerjaan di kiri, berkas yang terbuka di kanan (v2.86.0).
//
// Dipakai Beranda Portal B2B dan Portal Asuransi, dan sejak v2.87.0 juga setiap
// menu yang isinya berkas (order, pengajuan, penawaran, klaim): lihat `menu`.
// Komponen ini hanya tahu tentang "berkas" (services/berkas.ts): giliran siapa, tahap mana, terlambat
// atau tidak. Panel aksi dan isi tab diberikan oleh masing-masing portal.
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, ArrowLeft, Check, Link2, Loader2, Search, X } from 'lucide-react';
import { useReducedMotion } from 'motion/react';
import { useToast } from '../../ui/Toast';
import {
  BATAS_JAM, berjalan, cariBerkas, jamBerkas, kelompokkan, lamaBerkas, namaPihak, telatBerkas, urutkanBerkas,
  type Berkas, type KelompokBerkas, type LangBerkas, type PihakBerkas, type SaringBerkas, type SisiMeja,
} from '../../../services/berkas';
import { PaperIcon } from './ikon';
import { rupiah } from './format';
import { maskAmount } from '../../../services/opsInsurerSecurity';
import '../../../src/styles/meja.css';

/** Kabar setelah sebuah aksi berhasil: apa yang terjadi dan siapa berikutnya. */
export interface KabarSelesai { judul: string; isi: string }

interface MejaCtx {
  lang: LangBerkas;
  sisi: SisiMeja;
  /** Aksi berhasil: tampilkan kabar, muat ulang data, tawarkan tugas berikutnya. */
  selesai: (kabar: KabarSelesai) => void;
  /** Muat ulang tanpa kabar, mis. saat berkas masih di giliran yang sama. */
  muatUlang: () => void;
  /** Nominal rupiah; tersamar bila pengguna menyembunyikan angka. */
  uang: (n: number | null | undefined) => string;
}
const Ctx = createContext<MejaCtx>({ lang: 'ID', sisi: 'b2b', selesai: () => { /* di luar Meja */ }, muatUlang: () => { /* di luar Meja */ }, uang: rupiah });
export const useMeja = () => useContext(Ctx);

export interface AngkaMeja {
  id: string;
  label: string;
  nilai: string;
  nada?: 'emas' | 'merah';
  /** Berkas yang dihitung angka ini; memilih angkanya menyaring daftar. */
  cocok?: (b: Berkas) => boolean;
  /** Dipakai bila angkanya membuka menu lain. */
  onBuka?: () => void;
}

export interface TabBerkas { id: string; label: string; hitung?: number; isi: React.ReactNode }

/** Saringan milik satu menu, mis. "Harus dibayar" di menu Order. */
export interface SaringMenu { id: string; label: string; cocok: (b: Berkas) => boolean }
export interface MenuMeja {
  judul: string;
  petunjukCari: string;
  saring: SaringMenu[];
  /** Saringan kedua yang berdiri sendiri, mis. sumber order: mitra atau nasabah. */
  sumber?: { label: string; opsi: SaringMenu[] };
  /** Tab yang terbuka lebih dulu di berkas, bila ada. */
  tabAwal?: string;
}
type UrutMenu = 'giliran' | 'terbaru' | 'nilai';

const BATAS_SELESAI = 5;
/** Daftar panjang tampil bertahap supaya HP tetap lancar. */
const BATAS_BARIS = 40;

/** Isi meja dianggap lebar bila daftar dan berkas muat berdampingan. */
function useLebar(batas = 860): [(el: HTMLElement | null) => void, boolean] {
  const [lebar, setLebar] = useState(false);
  // Elemennya, bukan ref: wadahnya berganti dari kerangka muat ke daftar.
  const [el, setEl] = useState<HTMLElement | null>(null);
  useEffect(() => {
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ukur = () => setLebar(el.getBoundingClientRect().width >= batas);
    ukur();
    const ro = new ResizeObserver(ukur);
    ro.observe(el);
    return () => ro.disconnect();
  }, [el, batas]);
  return [setEl, lebar];
}

const waktuHari = (): 'siang' | 'sore' | 'malam' => {
  const jam = new Date().getHours();
  return jam >= 5 && jam < 15 ? 'siang' : jam >= 15 && jam < 18 ? 'sore' : 'malam';
};

/* ── Bagian kecil yang dipakai panel portal ─────────────────────────────── */

export const Tombol: React.FC<React.ButtonHTMLAttributes<HTMLButtonElement> & { jenis?: 'utama' | 'bahaya' | 'polos'; sibuk?: boolean; kecil?: boolean }> = ({
  jenis, sibuk, kecil, disabled, children, ...rest
}) => (
  <button type="button" className="mj-b" data-jenis={jenis} data-kecil={kecil || undefined} disabled={disabled || sibuk} aria-busy={sibuk || undefined} {...rest}>
    {sibuk && <Loader2 size={17} className="mj-putar" aria-hidden />}
    {children}
  </button>
);

/** Panel aksi. `lapis` = giliran pihak yang melihat, jadi kertasnya menonjol. */
export const Kertas: React.FC<{ lapis?: boolean; judul: string; children?: React.ReactNode }> = ({ lapis, judul, children }) => (
  <section className="mj-tdk" data-lapis={lapis || undefined} aria-label={judul}>
    <div className="mj-kertas" data-tenang={!lapis || undefined}>
      <h3>{judul}</h3>
      {children}
    </div>
  </section>
);

export const Galat: React.FC<{ children?: React.ReactNode }> = ({ children }) => (
  children ? <p className="mj-galat" role="alert"><AlertCircle size={16} aria-hidden /><span>{children}</span></p> : null
);

export const Data: React.FC<{ baris: Array<[string, React.ReactNode] | null | false | undefined> }> = ({ baris }) => (
  <dl className="mj-data">
    {baris.filter((b): b is [string, React.ReactNode] => !!b && b[1] !== null && b[1] !== undefined && b[1] !== '').map(([k, v]) => (
      <div key={k}><dt>{k}</dt><dd>{v}</dd></div>
    ))}
  </dl>
);

export const Seksi: React.FC<{ judul?: string; children: React.ReactNode }> = ({ judul, children }) => (
  <section className="mj-seksi">{judul && <h3>{judul}</h3>}{children}</section>
);

export interface KejadianBerkas { id: string; siapa: string; apa: string; kapan: string }
export const Riwayat: React.FC<{ kejadian: KejadianBerkas[]; kosong: string }> = ({ kejadian, kosong }) => (
  kejadian.length
    ? <ol className="mj-wkt">{kejadian.map((k) => <li key={k.id}><i aria-hidden="true" /><b>{k.siapa}</b><p>{k.apa}</p><small>{k.kapan}</small></li>)}</ol>
    : <p className="mj-sepi">{kosong}</p>
);

export const JalurTahap: React.FC<{ berkas: Berkas; label: string }> = ({ berkas, label }) => (
  <ol className="mj-jalur" aria-label={label} data-batal={berkas.batal || undefined}>
    {berkas.tahapan.map((t, i) => {
      const di = i < berkas.tahap ? 'lewat' : i === berkas.tahap ? 'kini' : undefined;
      return <li key={t} data-di={di} aria-current={di === 'kini' ? 'step' : undefined}><i aria-hidden="true" /><span>{t}</span></li>;
    })}
  </ol>
);

const HURUF: Record<PihakBerkas, string> = { b2b: 'K', ins: 'A', sp: 'S', admin: 'S', mitra: 'M', nasabah: 'N', bank: 'B' };
/** Siapa saja yang terlibat dan siapa yang sedang memegang giliran. */
export const PihakTerlibat: React.FC<{ berkas: Berkas; pihak: PihakBerkas[] }> = ({ berkas, pihak }) => {
  const { sisi, lang } = useMeja();
  return (
    <ul className="mj-pihak" aria-label={lang === 'EN' ? 'Who is involved' : 'Yang terlibat'}>
      {pihak.map((p) => {
        const nama = namaPihak(p, sisi, lang);
        const giliran = berkas.giliran === p && !berkas.batal;
        return (
          <li key={p} data-giliran={giliran || undefined}>
            <i className="mj-av" data-pihak={p} aria-hidden="true">{HURUF[p]}</i>
            <span>{nama.charAt(0).toUpperCase() + nama.slice(1)}{giliran && (lang === 'EN' ? ', now' : ', giliran sekarang')}</span>
          </li>
        );
      })}
    </ul>
  );
};

/** Berkas sedang dipegang pihak lain: siapa, sejak kapan, dan apa sesudahnya. */
export const PanelMenunggu: React.FC<{ b: Berkas; isi: string; children?: React.ReactNode }> = ({ b, isi, children }) => {
  const { lang, sisi } = useMeja();
  const t = (id: string, en: string) => (lang === 'EN' ? en : id);
  const jam = jamBerkas(b);
  const nama = namaPihak(b.giliran, sisi, lang);
  const sudah = jam < 1 ? '' : t(` Sudah ${lamaBerkas(jam).toLowerCase()}.`, ` It has been ${lamaBerkas(jam, 'EN')}.`);
  const telat = telatBerkas(b) && sisi !== 'ins' && sisi !== 'sp' ? t(` Lebih dari batas ${BATAS_JAM} jam. SurePath bisa Anda hubungi lewat Pathy.`, ` That is past the ${BATAS_JAM} hour limit. You can reach SurePath through Pathy.`) : '';
  return (
    <Kertas judul={sisi === 'pantau' && b.giliran === 'sp' ? t('Sekarang giliran SurePath', "It is SurePath's turn") : t(`Sekarang giliran ${nama}`, `Waiting on ${nama}`)}>
      <p>{isi}{sudah}{telat}</p>
      {children}
    </Kertas>
  );
};

/* ── Daftar ─────────────────────────────────────────────────────────────── */

const BarisBerkas: React.FC<{ b: Berkas; sisi: SisiMeja; lang: LangBerkas; aktif: boolean; onBuka: (id: string) => void }> = ({ b, sisi, lang, aktif, onBuka }) => {
  const telat = telatBerkas(b);
  const jam = jamBerkas(b);
  const punyaAnda = berjalan(b) && (sisi === 'pantau' ? b.giliran === 'sp' : b.giliran === sisi);
  const waktu = !berjalan(b)
    ? lamaBerkas(jam, lang)
    : telat ? (jam < BATAS_JAM + 1 ? (lang === 'EN' ? 'Just late' : 'Baru telat') : lang === 'EN' ? `${lamaBerkas(jam - BATAS_JAM, 'EN')} late` : `Telat ${lamaBerkas(jam - BATAS_JAM)}`)
      : b.baru ?? lamaBerkas(jam, lang);
  return (
    <button type="button" className="mj-brs" data-berkas={b.id} aria-current={aktif ? 'true' : undefined} onClick={() => onBuka(b.id)}>
      <PaperIcon name={b.ikon} size={36} />
      <span className="mj-brs__b">
        <span><b>{b.judul}</b><small className={telat ? 'mj-telat' : undefined}>{waktu}</small></span>
        <span><small>{b.ket}</small><em data-abu={!punyaAnda || undefined}>{b.status}</em></span>
      </span>
    </button>
  );
};

const PilGiliran: React.FC<{ b: Berkas; sisi: SisiMeja; lang: LangBerkas }> = ({ b, sisi, lang }) => {
  const en = lang === 'EN';
  if (b.batal) return <span className="mj-pil" data-nada="merah">{b.status}</span>;
  if (!b.giliran) return <span className="mj-pil" data-nada="ok">{en ? 'Done' : 'Selesai'}</span>;
  const anda = b.giliran === sisi;
  if (sisi === 'pantau' && b.giliran === 'sp') return <span className="mj-pil" data-nada="anda">{en ? "SurePath's turn" : 'Giliran SurePath'}</span>;
  if (anda) return <span className="mj-pil" data-nada="anda">{en ? 'Your turn' : 'Giliran Anda'}</span>;
  const nama = namaPihak(b.giliran, sisi, lang);
  return <span className="mj-pil" data-nada={telatBerkas(b) ? 'merah' : undefined}>{en ? `Waiting on ${nama}` : `Menunggu ${nama}`}</span>;
};

/* ── Meja ───────────────────────────────────────────────────────────────── */

export interface MejaProps {
  sisi: SisiMeja;
  lang: LangBerkas;
  berkas: Berkas[];
  /** Berkas dari alamat halaman; null = belum ada yang dibuka. */
  buka: string | null;
  onBuka: (id: string | null) => void;
  nama: string;
  idJudul?: string;
  angka?: AngkaMeja[];
  /** Diisi bila Meja dipakai sebagai menu, bukan Beranda: kepala ringkas, cari, saring, urut. */
  menu?: MenuMeja;
  /** Tombol kecil di kanan atas kepala halaman; menerima berkas yang sedang tersaring. */
  alat?: React.ReactNode | ((terlihat: Berkas[]) => React.ReactNode);
  memuat: boolean;
  gagal?: string | null;
  /** Pengumuman di atas daftar bila yang gagal hanya sebagian; tanpa ini dipakai kalimat umum. */
  ketGagal?: string;
  onUlang: () => void;
  /** Tampil saat belum ada satu pun berkas. */
  kosong: React.ReactNode;
  panel: (b: Berkas) => React.ReactNode;
  tab: (b: Berkas) => TabBerkas[];
  /** Alamat berkas untuk disalin. */
  alamat: (id: string) => string;
  /** Pengumuman di atas daftar. */
  atas?: React.ReactNode;
  /** Semua nominal disamarkan (dipakai saat layar dilihat orang lain). */
  samar?: boolean;
}

const Meja: React.FC<MejaProps> = ({
  sisi, lang, berkas, buka, onBuka, nama, idJudul, angka = [], menu, alat, memuat, gagal, ketGagal, onUlang, kosong, panel, tab, alamat, atas, samar,
}) => {
  const t = useCallback((id: string, en: string) => (lang === 'EN' ? en : id), [lang]);
  const toast = useToast();
  const tenang = useReducedMotion();
  const kepala = useRef<HTMLHeadingElement>(null);
  const [wadah, lebar] = useLebar();
  const [saring, setSaring] = useState<SaringBerkas>('semua');
  const [angkaPilih, setAngkaPilih] = useState<string | null>(null);
  const [semuaSelesai, setSemuaSelesai] = useState(false);
  const [kabar, setKabar] = useState<({ id: string } & KabarSelesai) | null>(null);
  const [tabPilih, setTabPilih] = useState<string | null>(null);
  const [kata, setKata] = useState('');
  const [keping, setKeping] = useState<string | null>(null);
  const [sumber, setSumber] = useState('');
  const [urut, setUrut] = useState<UrutMenu>('giliran');
  const [banyak, setBanyak] = useState(BATAS_BARIS);

  const saringAngka = angka.find((a) => a.id === angkaPilih && a.cocok);
  const saringKeping = menu?.saring.find((k) => k.id === keping);
  const saringSumber = menu?.sumber?.opsi.find((o) => o.id === sumber);
  const terlihat = useMemo(
    () => cariBerkas(berkas.filter((b) => [saringAngka, saringKeping, saringSumber].every((s) => !s?.cocok || s.cocok(b))), kata),
    // Fungsi `cocok` dibuat ulang tiap render; id-nya cukup.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [berkas, kata, saringAngka?.id, saringKeping?.id, saringSumber?.id],
  );
  const kelompok = useMemo(() => kelompokkan(terlihat, sisi), [terlihat, sisi]);
  const datar = useMemo(() => (urut === 'nilai'
    ? [...terlihat].sort((a, b) => (b.nilai ?? 0) - (a.nilai ?? 0))
    : urutkanBerkas(terlihat, 'selesai')), [terlihat, urut]);
  const jumlah = { anda: kelompok.anda.length, menunggu: kelompok.menunggu.length, selesai: kelompok.selesai.length };
  const semuaAnda = useMemo(() => kelompokkan(berkas, sisi).anda, [berkas, sisi]);

  const pertama = (urut === 'giliran' ? null : datar[0]) ?? kelompok.anda[0] ?? kelompok.menunggu[0] ?? kelompok.selesai[0] ?? null;
  const dibuka = buka ? berkas.find((b) => b.id === buka) ?? null : null;
  const tidakAda = !!buka && !dibuka && !memuat && !gagal;
  const tampil = dibuka ?? (lebar && !tidakAda ? pertama : null);

  // Berkas baru dibuka: mulai dari tab pertama, dan di HP dari atas halaman.
  const sebelumnya = useRef<string | null>(null);
  useEffect(() => {
    if (sebelumnya.current === (tampil?.id ?? null)) return;
    const pertamaKali = sebelumnya.current === null;
    sebelumnya.current = tampil?.id ?? null;
    setTabPilih(null);
    if (!buka || !tampil) return;
    if (!lebar) window.scrollTo({ top: 0 });
    if (!pertamaKali || !lebar) kepala.current?.focus({ preventScroll: true });
  }, [tampil, buka, lebar]);

  const pergi = useCallback((id: string | null) => { setKabar(null); onBuka(id); }, [onBuka]);

  const idTampil = tampil?.id ?? null;
  const ctx = useMemo<MejaCtx>(() => ({
    lang, sisi,
    selesai: (k) => {
      if (idTampil) { setKabar({ id: idTampil, ...k }); onBuka(idTampil); }
      onUlang();
    },
    muatUlang: onUlang,
    uang: (n) => maskAmount(rupiah(n), !!samar),
  }), [lang, sisi, idTampil, onBuka, onUlang, samar]);

  const salin = async (id: string) => {
    try {
      await navigator.clipboard.writeText(alamat(id));
      toast.success(t('Alamat berkas disalin.', 'Record address copied.'));
    } catch {
      toast.error(t('Alamat belum bisa disalin dari browser ini.', 'This browser could not copy the address.'));
    }
  };

  const panahDaftar = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    const baris = Array.from(e.currentTarget.querySelectorAll<HTMLButtonElement>('.mj-brs'));
    const i = baris.indexOf(document.activeElement as HTMLButtonElement);
    if (i < 0) return;
    e.preventDefault();
    baris[Math.min(baris.length - 1, Math.max(0, i + (e.key === 'ArrowDown' ? 1 : -1)))]?.focus();
  };

  if (memuat && !berkas.length) {
    return (
      <div ref={wadah} className="mj-wadah">
        {menu && <header className="mj-kepala"><div><h1 id={idJudul}>{menu.judul}</h1></div></header>}
        <div className="mj-skel" role="status" aria-busy="true" aria-label={menu ? t(`Memuat ${menu.judul}`, `Loading ${menu.judul}`) : t('Memuat Beranda', 'Loading home')}>
          {!menu && <i style={{ height: 180 }} />}
          <div className="mj-skel__dua">
            <div>{[0, 1, 2, 3, 4].map((i) => <i key={i} style={{ height: 66 }} />)}</div>
            <div><i style={{ height: 78 }} /><i style={{ height: 200 }} /><i style={{ height: 220 }} /></div>
          </div>
        </div>
      </div>
    );
  }

  const n = semuaAnda.length;
  const judulHero = gagal && !berkas.length
    ? t('Data belum bisa dimuat', 'Data could not load')
    : sisi === 'pantau'
      ? (n ? t(`${n} hal menunggu SurePath`, `${n} ${n === 1 ? 'item needs' : 'items need'} SurePath`) : t('SurePath sudah beres', 'SurePath is all caught up'))
      : (n ? t(`${n} hal menunggu Anda`, `${n} ${n === 1 ? 'item needs' : 'items need'} you`) : t('Semua sudah beres', 'You are all caught up'));

  const isiAlat = typeof alat === 'function' ? alat(terlihat) : alat;
  const hero = menu ? (
    <header className="mj-kepala" data-buka={buka ? '' : undefined}>
      <div>
        <h1 id={idJudul}>{menu.judul}</h1>
        {!(gagal && !berkas.length) && (
          <p>{berkas.length
            ? [t(`${berkas.length} berkas`, `${berkas.length} ${berkas.length === 1 ? 'record' : 'records'}`), n ? (sisi === 'pantau' ? t(`${n} menunggu SurePath`, `${n} waiting on SurePath`) : t(`${n} menunggu Anda`, `${n} waiting on you`)) : ''].filter(Boolean).join(', ')
            : t('Belum ada berkas', 'No records yet')}</p>
        )}
      </div>
      {isiAlat && <div className="mj-kepala__alat">{isiAlat}</div>}
    </header>
  ) : (
    <section className="mj-hero" data-waktu={waktuHari()} data-buka={buka ? '' : undefined} data-alat={isiAlat ? '' : undefined}>
      <div className="mj-hero__latar" aria-hidden="true">
      <img className="mj-hero__orb" src={`/art/bukit/${waktuHari() === 'malam' ? 'bulan' : 'matahari'}.webp`} alt="" />
      <div className="mj-hero__bukit">
        <svg viewBox="0 0 400 504" preserveAspectRatio="none">
          <path d="M0 172C140 158 280 214 401 199V504H0z" fill="#15552F" /><path d="M0 236C120 252 270 210 401 225V504H0z" fill="#1C703B" />
          <path d="M0 268C150 240 270 270 401 259V504H0z" fill="#3E9546" /><path d="M0 330C120 344 260 326 401 317V504H0z" fill="#80BA4A" />
          <path d="M0 372C130 352 280 366 401 361V504H0z" fill="#CBE69D" />
        </svg>
        <img src="/art/bukit/bukit-1170.webp" alt="" />
      </div>
      </div>
      <div className="mj-hero__atas">
        <div><p>{nama}</p><h1 id={idJudul}>{judulHero}</h1></div>
        {isiAlat && <div className="mj-hero__alat">{isiAlat}</div>}
      </div>
      {!(gagal && !berkas.length) && berkas.length > 0 && (
        <div className="mj-angka">
          {angka.map((a) => (
            <button
              key={a.id} type="button" data-nada={a.nada}
              aria-pressed={a.cocok ? angkaPilih === a.id : undefined}
              onClick={() => { if (a.onBuka) { a.onBuka(); return; } setSaring('semua'); setAngkaPilih((v) => (v === a.id ? null : a.id)); }}
            >
              <span>{a.label}</span><b>{a.nilai}</b>
            </button>
          ))}
        </div>
      )}
    </section>
  );

  if (gagal && !berkas.length) {
    return (
      <div ref={wadah} className="mj-wadah">
        {hero}
        <div className="mj-meja" style={{ display: 'block' }}>
          <div className="mj-kosong" role="alert">
            <PaperIcon name="history" size={76} />
            <h2>{t('Data Anda aman, hanya belum bisa ditampilkan', 'Your data is safe, it just could not load')}</h2>
            <p>{gagal}</p>
            <div className="mj-aksi"><Tombol jenis="utama" onClick={onUlang} sibuk={memuat}>{t('Coba lagi', 'Try again')}</Tombol></div>
          </div>
        </div>
      </div>
    );
  }

  if (!berkas.length) {
    return (
      <div ref={wadah} className="mj-wadah">
        {hero}{atas}
        <div className="mj-meja" style={{ display: 'block' }}>{kosong}</div>
      </div>
    );
  }

  const NAMA: Record<KelompokBerkas, string> = {
    anda: sisi === 'pantau' ? t('Giliran SurePath', "SurePath's turn") : t('Giliran Anda', 'Your turn'),
    menunggu: t('Menunggu pihak lain', 'Waiting on others'),
    selesai: t('Selesai', 'Done'),
  };
  const rata = !!menu && urut !== 'giliran';
  const grupTampil = rata ? [] : (['anda', 'menunggu', 'selesai'] as const).filter((k) => (saring === 'semua' || saring === k) && kelompok[k].length);
  const tabs = tampil ? tab(tampil) : [];
  const tabAktif = tabs.find((x) => x.id === (tabPilih ?? menu?.tabAwal)) ?? tabs[0];
  const adaHasil = rata ? datar.length > 0 : grupTampil.length > 0;
  const lagi = (total: number) => <button type="button" className="mj-lagi" onClick={() => setBanyak((v) => v + BATAS_BARIS)}>{t(`Tampilkan lagi (${total - banyak} tersisa)`, `Show more (${total - banyak} left)`)}</button>;
  const bersihkan = () => { setSaring('semua'); setAngkaPilih(null); setKata(''); setKeping(null); setSumber(''); };
  // Saringan tanpa isi tidak ditawarkan, supaya barisnya pendek.
  const kepingAda = menu ? menu.saring.map((k) => ({ ...k, hitung: berkas.filter(k.cocok).length })).filter((k) => k.hitung > 0 || k.id === keping) : [];
  const kabarTampil = kabar && tampil && kabar.id === tampil.id ? kabar : null;
  const berikutnya = kabarTampil ? semuaAnda.find((b) => b.id !== kabarTampil.id) ?? null : null;

  return (
    <Ctx.Provider value={ctx}>
      <div ref={wadah} className="mj-wadah">
        {hero}
        {!buka || lebar ? atas : null}
        <div className="mj-meja" data-buka={buka ? '' : undefined}>
          <div className="mj-kiri" onKeyDown={panahDaftar}>
            {gagal && <Galat>{ketGagal ?? t('Data terbaru belum bisa dimuat. Yang tampil adalah data terakhir.', 'Latest data could not load. Showing the last known data.')}</Galat>}
            {menu ? (
              <div className="mj-alat-daftar">
                <div className="mj-cari-k">
                  <Search size={17} aria-hidden />
                  <input type="search" value={kata} onChange={(e) => setKata(e.target.value)} placeholder={menu.petunjukCari} aria-label={menu.petunjukCari} />
                  {kata && <button type="button" className="mj-cari-k__x" onClick={() => setKata('')} aria-label={t('Hapus kata pencarian', 'Clear search')}><X size={16} aria-hidden /></button>}
                </div>
                {kepingAda.length > 1 && (
                  <div className="mj-geser" role="group" aria-label={t('Saring berkas', 'Filter records')}>
                    <button type="button" aria-pressed={!keping} onClick={() => setKeping(null)}>{t('Semua', 'All')}</button>
                    {kepingAda.map((k) => <button key={k.id} type="button" aria-pressed={keping === k.id} onClick={() => setKeping((v) => (v === k.id ? null : k.id))}>{k.label}<i>{k.hitung}</i></button>)}
                  </div>
                )}
                <div className="mj-pilih">
                  {menu.sumber && (
                    <select value={sumber} onChange={(e) => setSumber(e.target.value)} aria-label={menu.sumber.label}>
                      <option value="">{menu.sumber.label}</option>
                      {menu.sumber.opsi.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
                    </select>
                  )}
                  <select value={urut} onChange={(e) => setUrut(e.target.value as UrutMenu)} aria-label={t('Urutkan', 'Sort')}>
                    <option value="giliran">{t('Urut giliran', 'By turn')}</option>
                    <option value="terbaru">{t('Terbaru dulu', 'Newest first')}</option>
                    <option value="nilai">{t('Nilai terbesar', 'Largest amount')}</option>
                  </select>
                </div>
              </div>
            ) : saringAngka ? (
              <div className="mj-aksi" style={{ alignItems: 'center' }}>
                <Tombol kecil onClick={() => setAngkaPilih(null)} aria-label={t(`Hapus saringan ${saringAngka.label}`, `Clear filter ${saringAngka.label}`)}>
                  {saringAngka.label}<X size={15} aria-hidden />
                </Tombol>
              </div>
            ) : (
              <div className="mj-srg" role="group" aria-label={t('Saring berkas', 'Filter records')}>
                {([['semua', t('Semua', 'All'), 0], ['anda', sisi === 'pantau' ? 'SurePath' : t('Anda', 'You'), jumlah.anda], ['menunggu', t('Menunggu', 'Waiting'), jumlah.menunggu], ['selesai', t('Selesai', 'Done'), 0]] as const).map(([k, label, hitung]) => (
                  <button key={k} type="button" aria-pressed={saring === k} onClick={() => setSaring(k)}>{label}{hitung > 0 && <i>{hitung}</i>}</button>
                ))}
              </div>
            )}
            {rata && datar.length > 0 && (
              <div className="mj-kartu">
                {datar.slice(0, banyak).map((b) => <BarisBerkas key={b.id} b={b} sisi={sisi} lang={lang} aktif={tampil?.id === b.id} onBuka={pergi} />)}
                {datar.length > banyak && lagi(datar.length)}
              </div>
            )}
            {grupTampil.map((k) => {
              const isi = kelompok[k];
              const potong = k === 'selesai' && saring === 'semua' && !keping && !kata && !semuaSelesai && isi.length > BATAS_SELESAI;
              return (
                <section key={k} className="mj-grp" aria-label={NAMA[k]}>
                  <h2>{NAMA[k]}<span>{isi.length}</span></h2>
                  <div className="mj-kartu">
                    {isi.slice(0, potong ? BATAS_SELESAI : banyak).map((b) => (
                      <BarisBerkas key={b.id} b={b} sisi={sisi} lang={lang} aktif={tampil?.id === b.id} onBuka={pergi} />
                    ))}
                    {potong && <button type="button" className="mj-lagi" onClick={() => setSemuaSelesai(true)}>{t(`Lihat semua (${isi.length})`, `Show all (${isi.length})`)}</button>}
                    {!potong && isi.length > banyak && lagi(isi.length)}
                  </div>
                </section>
              );
            })}
            {!adaHasil && (
              <div className="mj-kosong">
                <PaperIcon name={saring === 'anda' ? 'check' : 'document'} size={64} />
                <h2>{saring === 'anda' ? t('Tidak ada yang menunggu Anda', 'Nothing is waiting on you') : kata ? t(`Tidak ada yang cocok dengan "${kata}"`, `Nothing matches "${kata}"`) : t('Tidak ada berkas di saringan ini', 'No records in this filter')}</h2>
                <Tombol kecil onClick={bersihkan}>{t('Tampilkan semua', 'Show all')}</Tombol>
              </div>
            )}
          </div>

          <div className="mj-kanan">
            {!tampil && !tidakAda && menu && lebar ? (
              <div className="mj-berkas"><div className="mj-kosong"><PaperIcon name="document" size={70} /><h2>{t('Pilih berkas di daftar', 'Choose a record from the list')}</h2></div></div>
            ) : tidakAda ? (
              <div className="mj-berkas">
                <div className="mj-kosong" role="alert">
                  <PaperIcon name="lock" size={70} />
                  <h2>{t('Berkas ini tidak bisa dibuka', 'This record cannot be opened')}</h2>
                  <p>{t('Berkas ini tidak ada atau bukan milik akun Anda. Periksa kembali alamatnya.', 'It does not exist or does not belong to your account. Please check the address.')}</p>
                  <Tombol jenis="utama" onClick={() => pergi(null)}>{t('Kembali ke daftar', 'Back to the list')}</Tombol>
                </div>
              </div>
            ) : tampil ? (
              <article key={tampil.id} className={`mj-berkas${tenang ? '' : ' mj-masuk'}`} aria-label={`${tampil.judul}, ${tampil.nomor}`}>
                <header className="mj-kpl">
                  <button type="button" className="mj-bulat mj-kpl__kbl" data-polos onClick={() => pergi(null)} aria-label={t('Kembali ke daftar', 'Back to the list')}><ArrowLeft size={21} aria-hidden /></button>
                  <PaperIcon name={tampil.ikon} size={46} />
                  <div className="mj-kpl__t">
                    <h2 ref={kepala} tabIndex={-1}>{tampil.judul}</h2>
                    <p>{[tampil.ket.includes(tampil.nomor) ? tampil.ket : `${tampil.ket} · ${tampil.nomor}`, tampil.nilai ? ctx.uang(tampil.nilai) : ''].filter(Boolean).join(' · ')}</p>
                  </div>
                  <PilGiliran b={tampil} sisi={sisi} lang={lang} />
                  <button type="button" className="mj-bulat" data-polos onClick={() => void salin(tampil.id)} aria-label={t('Salin alamat berkas', 'Copy record address')}><Link2 size={19} aria-hidden /></button>
                </header>
                <JalurTahap berkas={tampil} label={t('Tahap berkas', 'Record stages')} />
                {kabarTampil ? (
                  <section className="mj-tdk" data-lapis aria-live="polite">
                    <div className="mj-kertas">
                      <span className="mj-cap" aria-hidden="true"><Check size={26} strokeWidth={2.6} /></span>
                      <h3>{kabarTampil.judul}</h3>
                      <p>{kabarTampil.isi}</p>
                      <div className="mj-aksi">
                        {berikutnya
                          ? <Tombol jenis="utama" onClick={() => pergi(berikutnya.id)}>{t('Berikutnya', 'Next')}: {berikutnya.judul}</Tombol>
                          : <Tombol jenis="utama" onClick={() => pergi(null)}>{t('Kembali ke daftar', 'Back to the list')}</Tombol>}
                        <Tombol jenis="polos" onClick={() => setKabar(null)}>{t('Tetap di berkas ini', 'Stay on this record')}</Tombol>
                      </div>
                    </div>
                  </section>
                ) : panel(tampil)}
                {tabs.length > 0 && tabAktif && (
                  <div>
                    <div className="mj-tabs" role="tablist" aria-label={t('Isi berkas', 'Record content')}>
                      {tabs.map((x) => (
                        <button
                          key={x.id} type="button" role="tab" id={`tab-${x.id}`} aria-controls={`isi-${x.id}`} aria-selected={x.id === tabAktif.id}
                          tabIndex={x.id === tabAktif.id ? 0 : -1} onClick={() => setTabPilih(x.id)}
                          onKeyDown={(e) => {
                            const arah = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
                            if (!arah) return;
                            e.preventDefault();
                            const i = tabs.findIndex((y) => y.id === tabAktif.id);
                            const tuju = tabs[(i + arah + tabs.length) % tabs.length];
                            setTabPilih(tuju.id);
                            document.getElementById(`tab-${tuju.id}`)?.focus();
                          }}
                        >
                          {x.label}{typeof x.hitung === 'number' && <i>{x.hitung}</i>}
                        </button>
                      ))}
                    </div>
                    <div role="tabpanel" id={`isi-${tabAktif.id}`} aria-labelledby={`tab-${tabAktif.id}`} style={{ paddingTop: 12 }}>{tabAktif.isi}</div>
                  </div>
                )}
              </article>
            ) : null}
          </div>
        </div>
      </div>
    </Ctx.Provider>
  );
};

export default Meja;
