// Pencarian portal (Ctrl K): berkas, unit, menu, lalu aksi, dalam satu kotak.
import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Search } from 'lucide-react';
import Lembar from './Lembar';
import { PaperIcon, type IkonMenu } from './ikon';
import { cariBerkas, kelompokBerkas, urutkanBerkas, type Berkas, type LangBerkas, type SisiMeja } from '../../../services/berkas';

export interface UnitDitemukan { id: string; pelat: string; nama: string; ket: string; berkas: string }
export interface MenuCari { id: string; label: string; grup: string; ikon: IkonMenu; kata?: string }
export interface AksiCari { id: string; label: string; ikon: IkonMenu; onPilih: () => void }

interface Hasil { kunci: string; grup: string; judul: string; ket?: string; ikon: React.ReactNode; onPilih: () => void }

const rapat = (v: string) => v.toLowerCase().replace(/[\s.-]+/g, '');

const LembarCari: React.FC<{
  buka: boolean;
  onTutup: () => void;
  sisi: SisiMeja;
  lang: LangBerkas;
  berkas: Berkas[];
  menu: MenuCari[];
  aksi?: AksiCari[];
  /** Dipanggil saat dibuka; hasilnya dicari menurut pelat dan nama mobil. */
  muatUnit?: () => Promise<UnitDitemukan[]>;
  onBerkas: (id: string) => void;
  onMenu: (id: string) => void;
}> = ({ buka, onTutup, sisi, lang, berkas, menu, aksi = [], muatUnit, onBerkas, onMenu }) => {
  const t = (id: string, en: string) => (lang === 'EN' ? en : id);
  const [kata, setKata] = useState('');
  const [pilih, setPilih] = useState(0);
  const [unit, setUnit] = useState<UnitDitemukan[]>([]);
  const daftar = useRef<HTMLDivElement>(null);
  const idDaftar = useId();
  const terakhir = useRef<{ fn: unknown; pada: number }>({ fn: null, pada: 0 });
  const muat = useRef(muatUnit);
  muat.current = muatUnit;

  useEffect(() => {
    if (!buka) { setKata(''); setPilih(0); return; }
    const fn = muat.current;
    // Data unit yang sama dipakai lagi selama dua menit.
    if (!fn || (terakhir.current.fn === fn && Date.now() - terakhir.current.pada < 120_000)) return;
    let hidup = true;
    fn().then((u) => { if (!hidup) return; setUnit(u); terakhir.current = { fn, pada: Date.now() }; }).catch(() => { /* berkas dan menu tetap bisa dicari */ });
    return () => { hidup = false; };
  }, [buka]);

  const hasil = useMemo<Hasil[]>(() => {
    const q = kata.trim().toLowerCase();
    const pilihBerkas = q
      ? cariBerkas(berkas, q).slice(0, 6)
      : urutkanBerkas(berkas.filter((b) => kelompokBerkas(b, sisi) === 'anda'), 'anda').slice(0, 4);
    const kataMenu = q.split(/\s+/).filter(Boolean);
    const cocokMenu = q ? menu.filter((m) => { const isi = `${m.label} ${m.grup} ${m.kata ?? ''}`.toLowerCase(); return kataMenu.every((k) => isi.includes(k)); }).slice(0, 5) : [];
    const cocokUnit = q.length > 1 ? unit.filter((u) => rapat(`${u.pelat} ${u.nama}`).includes(rapat(q))).slice(0, 5) : [];
    const cocokAksi = (q ? aksi.filter((a) => a.label.toLowerCase().includes(q)) : aksi).slice(0, 5);
    const pergi = (fn: () => void) => () => { onTutup(); fn(); };
    return [
      ...pilihBerkas.map((b): Hasil => ({
        kunci: b.id, grup: q ? t('Berkas', 'Records') : t('Giliran Anda', 'Your turn'), judul: b.judul,
        ket: [b.ket, b.status].filter(Boolean).join(' · '), ikon: <PaperIcon name={b.ikon} size={34} />, onPilih: pergi(() => onBerkas(b.id)),
      })),
      ...cocokUnit.map((u): Hasil => ({
        kunci: `unit-${u.id}`, grup: t('Unit', 'Units'), judul: u.pelat || u.nama, ket: [u.pelat ? u.nama : '', u.ket].filter(Boolean).join(' · '),
        ikon: <PaperIcon name="car" size={34} />, onPilih: pergi(() => onBerkas(u.berkas)),
      })),
      ...cocokMenu.map((m): Hasil => ({ kunci: `menu-${m.id}`, grup: 'Menu', judul: m.label, ket: m.grup, ikon: <m.ikon size={26} />, onPilih: pergi(() => onMenu(m.id)) })),
      ...cocokAksi.map((a): Hasil => ({ kunci: `aksi-${a.id}`, grup: t('Aksi cepat', 'Quick actions'), judul: a.label, ikon: <a.ikon size={26} />, onPilih: pergi(a.onPilih) })),
    ];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kata, berkas, menu, aksi, unit, sisi, lang]);

  useEffect(() => { setPilih(0); }, [kata]);
  useEffect(() => { daftar.current?.querySelector('[data-pilih]')?.scrollIntoView({ block: 'nearest' }); }, [pilih]);

  const onKey = (e: React.KeyboardEvent) => {
    if (!hasil.length) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); setPilih((i) => (i + 1) % hasil.length); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setPilih((i) => (i - 1 + hasil.length) % hasil.length); }
    else if (e.key === 'Enter') { e.preventDefault(); hasil[pilih]?.onPilih(); }
  };

  const grup = [...new Set(hasil.map((h) => h.grup))];
  return (
    <Lembar
      buka={buka} onTutup={onTutup} lapis="palette" judul={t('Cari', 'Search')} labelTutup={t('Tutup', 'Close')}
      atas={(
        <div className="mj-cari-b">
          <Search size={20} aria-hidden />
          <input
            data-autofocus type="search" autoComplete="off" enterKeyHint="go" value={kata}
            onChange={(e) => setKata(e.target.value)} onKeyDown={onKey}
            placeholder={sisi === 'ins' ? 'Pelat, nomor, nama, atau menu' : t('Pelat, nomor berkas, atau menu', 'Plate, record number, or menu')}
            aria-label={t('Cari berkas, unit, atau menu', 'Search records, units, or menus')}
            role="combobox" aria-expanded="true" aria-controls={idDaftar}
            aria-activedescendant={hasil[pilih] ? `${idDaftar}-${pilih}` : undefined}
          />
        </div>
      )}
    >
      <div ref={daftar} id={idDaftar} role="listbox" aria-label={t('Hasil pencarian', 'Search results')} style={{ display: 'grid', gap: 14 }}>
        {!hasil.length && (
          <div className="mj-kosong">
            <PaperIcon name="document" size={64} />
            <h2>{t('Tidak ada yang cocok', 'Nothing matches')}</h2>
            <p>{t(`Belum ada berkas atau menu untuk "${kata.trim()}". Coba nomor pelat atau nomor berkas.`, `No record or menu for "${kata.trim()}". Try a plate or record number.`)}</p>
          </div>
        )}
        {grup.map((g) => (
          <section key={g} className="mj-grp" role="group" aria-label={g}>
            <h2>{g}</h2>
            <div className="mj-kartu" data-rata>
              {hasil.map((h, i) => (h.grup !== g ? null : (
                <button
                  key={h.kunci} id={`${idDaftar}-${i}`} type="button" role="option" aria-selected={i === pilih} data-pilih={i === pilih || undefined}
                  tabIndex={-1} className="mj-brs" onClick={h.onPilih} onPointerMove={() => { if (i !== pilih) setPilih(i); }}
                >
                  {h.ikon}
                  <span className="mj-brs__t"><b>{h.judul}</b>{h.ket && <small>{h.ket}</small>}</span>
                </button>
              )))}
            </div>
          </section>
        ))}
      </div>
    </Lembar>
  );
};

export default LembarCari;

/** Ctrl K, ⌘ K, atau "/" di luar isian membuka pencarian. */
export function usePintasanCari(onBuka: () => void) {
  const ref = useRef(onBuka);
  ref.current = onBuka;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      const mengetik = !!el?.closest?.('input, textarea, select, [contenteditable="true"]');
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); ref.current(); }
      else if (e.key === '/' && !mengetik && !e.metaKey && !e.ctrlKey && !e.altKey) { e.preventDefault(); ref.current(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}
