// PortalFrame — rangka bersama Portal B2B dan Portal Asuransi (v2.86.0).
//
// Layar lebar: rel menu di kiri dan bar atas berisi pencarian, Pathy,
// notifikasi, tema dan akun. HP: bar atas ringkas dan menu bawah yang sama
// dengan Agent App (geser antar menu, tahan untuk pintasan, "Lainnya" membuka
// semua menu). Gaya: src/styles/meja.css, dokumentasi DESIGN_SYSTEM.md §18.
import React, { useEffect, useRef, useState } from 'react';
import { Bell, ChevronRight, LogOut, MessageCircle, Moon, Search, Sun } from 'lucide-react';
import { SwipeEdgeIndicator, neighbourTab, useMediaQuery, useNavHistory, useSwipeNavigation } from '../nav';
import { B2BMobileTabBar, type B2BMobileNavLabels, type B2BMobileTab } from '../../b2b/dashboard/mobileNav';
import type { B2BNavItem } from '../../b2b/dashboard/ui';
import '../../../src/styles/b2b-craft.css';
import '../../../src/styles/sp-icy-glass.css';
import '../../../src/styles/nav-patterns.css';
import '../../../src/styles/meja.css';

export interface LabelRangka {
  menu: string;
  beranda: string;
  cari: string;
  cariPendek: string;
  kabar: (baru: number) => string;
  temaTerang: string;
  temaGelap: string;
  akun: string;
  tanya: string;
  keluar: string;
}

export interface PortalFrameProps {
  /** Nama portal di bawah logo, mis. "Portal B2B". */
  portal: string;
  menu: B2BNavItem[];
  aktif: string;
  onPilih: (id: string) => void;
  tabs: B2BMobileTab[];
  labelTab: B2BMobileNavLabels;
  label: LabelRangka;
  akun: { nama: string; ket: string; inisial: string; logo?: string | null; pihak?: 'b2b' | 'ins' | 'sp' };
  onAkun: () => void;
  onKeluar?: () => void;
  onCari: () => void;
  onKabar: () => void;
  kabarBaru: number;
  gelap: boolean;
  onTema: () => void;
  onTanya?: () => void;
  /** Formulir panjang: geseran jari tidak boleh membuang isian. */
  tanpaGeser?: string[];
  /** Ada lapisan di atas halaman (berkas terbuka di HP): geser kanan menutupnya. */
  onKembali?: (() => void) | null;
  children: React.ReactNode;
}

const Inisial: React.FC<{ akun: PortalFrameProps['akun'] }> = ({ akun }) => {
  const [rusak, setRusak] = useState(false);
  useEffect(() => { setRusak(false); }, [akun.logo]);
  return akun.logo && !rusak
    ? <img className="mj-av" src={akun.logo} alt="" onError={() => setRusak(true)} />
    : <i className="mj-av" data-pihak={akun.pihak ?? 'b2b'} aria-hidden="true">{akun.inisial}</i>;
};

const ItemRel: React.FC<{ item: B2BNavItem; aktif: string; onPilih: (id: string) => void }> = ({ item, aktif, onPilih }) => {
  const Ikon = item.icon;
  const anakAktif = !!item.children?.some((c) => c.id === aktif);
  const [terbuka, setTerbuka] = useState(anakAktif);
  useEffect(() => { if (anakAktif) setTerbuka(true); }, [anakAktif]);
  const punyaAnak = !!item.children?.length;
  return (
    <>
      <button
        type="button" className="mj-rel__item"
        aria-current={item.id === aktif ? 'page' : undefined}
        aria-expanded={punyaAnak ? terbuka : undefined}
        onClick={() => (punyaAnak ? setTerbuka((v) => !v) : onPilih(item.id))}
      >
        <Ikon size={20} />
        <span>{item.label}</span>
        {!!item.badge && <b>{item.badge > 99 ? '99+' : item.badge}</b>}
        {punyaAnak && <ChevronRight size={15} aria-hidden />}
      </button>
      {punyaAnak && terbuka && (
        <div className="mj-rel__anak">
          {item.children!.map((c) => {
            const IkonAnak = c.icon ?? item.icon;
            return (
              <button key={c.id} type="button" className="mj-rel__item" aria-current={c.id === aktif ? 'page' : undefined} onClick={() => onPilih(c.id)}>
                <IkonAnak size={17} />
                <span>{c.label}</span>
              </button>
            );
          })}
        </div>
      )}
    </>
  );
};

const PortalFrame: React.FC<PortalFrameProps> = ({
  portal, menu, aktif, onPilih, tabs, labelTab, label, akun, onAkun, onKeluar, onCari, onKabar, kabarBaru,
  gelap, onTema, onTanya, tanpaGeser, onKembali, children,
}) => {
  const lebar = useMediaQuery('(min-width: 1024px)');
  const muka = useRef<HTMLDivElement>(null);
  const kiri = useRef<HTMLDivElement>(null);
  const kanan = useRef<HTMLDivElement>(null);
  const { popBack } = useNavHistory(aktif);

  const akar = tabs.filter((t) => !t.featured && !t.opensMenu);
  const urutan = akar.map((t) => t.id);
  const kini = akar.find((t) => t.matches.includes(aktif))?.id ?? null;
  const berikut = kini ? neighbourTab(urutan, kini, 'left') : null;
  const sebelum = kini ? neighbourTab(urutan, kini, 'right') : null;
  useSwipeNavigation(muka, {
    enabled: !lebar && !tanpaGeser?.includes(aktif),
    onSwipeLeft: onKembali ? null : berikut ? () => onPilih(berikut) : null,
    onSwipeRight: onKembali
      ?? (kini ? (sebelum ? () => onPilih(sebelum) : null) : () => onPilih(popBack() ?? urutan[0])),
    indicators: { left: kiri, right: kanan },
  });

  let grup = '';
  return (
    <div className="mj">
      <nav className="mj-rel" aria-label={label.menu}>
        <button type="button" className="mj-rel__logo" onClick={() => onPilih(urutan[0])} aria-label={label.beranda}>
          <img src="/logo-sm.png" alt="" width={32} height={36} />
          <span><b>Sure<em>Path</em></b>{portal}</span>
        </button>
        {menu.map((item) => {
          const judul = item.groupLabel && item.groupLabel !== grup ? item.groupLabel : '';
          grup = item.groupLabel ?? grup;
          return (
            <React.Fragment key={item.id}>
              {judul && <p className="mj-rel__grup">{judul}</p>}
              <ItemRel item={item} aktif={aktif} onPilih={onPilih} />
            </React.Fragment>
          );
        })}
        {onKeluar && (
          <div className="mj-rel__kaki">
            <button type="button" className="mj-rel__item" onClick={onKeluar}><LogOut size={18} aria-hidden /><span>{label.keluar}</span></button>
          </div>
        )}
      </nav>

      <div ref={muka} className="mj-kerja nav-push-layer">
        <header className="mj-atas">
          <button type="button" className="mj-atas__logo" onClick={() => onPilih(urutan[0])} aria-label={label.beranda}>
            <img src="/logo-sm.png" alt="" width={30} height={34} />
          </button>
          <button type="button" className="mj-cari" onClick={onCari} aria-keyshortcuts="Control+K Meta+K">
            <Search size={18} aria-hidden />
            <span>{lebar ? label.cari : label.cariPendek}</span>
            <kbd>Ctrl K</kbd>
          </button>
          {onTanya && lebar && (
            <button type="button" className="mj-b" data-kecil onClick={onTanya}><MessageCircle size={17} aria-hidden />{label.tanya}</button>
          )}
          {onTanya && !lebar && (
            <button type="button" className="mj-bulat" onClick={onTanya} aria-label={label.tanya}><MessageCircle size={20} aria-hidden /></button>
          )}
          <button type="button" className="mj-bulat" onClick={onKabar} aria-label={label.kabar(kabarBaru)}>
            <Bell size={20} aria-hidden />
            {kabarBaru > 0 && <i>{kabarBaru > 9 ? '9+' : kabarBaru}</i>}
          </button>
          {/* Di HP dengan Pathy, tema diganti lewat pencarian supaya bar tidak sesak. */}
          {(lebar || !onTanya) && (
            <button type="button" className="mj-bulat" onClick={onTema} aria-label={gelap ? label.temaTerang : label.temaGelap}>
              {gelap ? <Sun size={19} aria-hidden /> : <Moon size={19} aria-hidden />}
            </button>
          )}
          <button type="button" className="mj-akun" onClick={onAkun} aria-label={label.akun}>
            <Inisial akun={akun} />
            <span><b>{akun.nama}</b><small>{akun.ket}</small></span>
          </button>
        </header>
        <main className="mj-utama">{children}</main>
      </div>

      <B2BMobileTabBar tabs={tabs} nav={menu} activeId={aktif} onSelect={onPilih} onOpenPalette={onCari} labels={labelTab} />
      <SwipeEdgeIndicator ref={kiri} side="left" />
      <SwipeEdgeIndicator ref={kanan} side="right" />
    </div>
  );
};

export default PortalFrame;
