// Rincian premi SurePath (v2.113.0): satu tampilan untuk kalkulator, penawaran,
// order polis, dan website.
//
//   PremiumSlipCard   lembarnya: logo asuransi, kendaraan, setiap komponen, total.
//   PremiumSlipViewer lembar yang sama memenuhi satu layar, dengan tombol unduh.
//   PremiumSlipPeek   ringkasnya untuk layar yang padat; dipilih, lembarnya terbuka.
//   PremiumSlipOpen   tombol "Lihat rincian" untuk kartu yang sudah punya total.
//
// Murni tampilan. Isinya dibuat buildPremiumSlip (services/premiumSlip.ts), dan
// gambar unduhannya memakai data yang sama (services/premiumSlipImage.ts).
import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { ChevronRight, Download, Share2, X } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { OverlayPortal } from '../../ui/OverlayPortal';
import { insurerInitials, slipFileName, slipShareText, type PremiumSlip, type PremiumSlipRow, type SlipInsurer, type SlipLang } from '../../../services/premiumSlip';
import { canShareImage, openShareSheet, saveImage } from '../../../services/shareImage';
import { isNativeShell } from '../../../services/appViewport';
import { isAndroid, isIos } from '../../../services/pwaInstall';
import { PAPER_EDGES } from '../paperEdges';
import './premium-slip.css';

const Edge: React.FC<{ shape: 0 | 1 | 2 | 3 }> = ({ shape }) => (
  <svg className="rp-edge" viewBox="0 0 390 40" preserveAspectRatio="none" aria-hidden="true" focusable="false">
    <path d={PAPER_EDGES[shape]} transform="translate(0 -5)" className="rp-edge__far" />
    <path d={PAPER_EDGES[shape]} transform="translate(0 -2)" className="rp-edge__near" />
    <path d={PAPER_EDGES[shape]} className="rp-edge__sheet" />
  </svg>
);

/** Logo asuransi yang dipilih; huruf depannya bila logonya belum ada atau gagal dimuat. */
export const SlipLogo: React.FC<{ insurer: SlipInsurer; small?: boolean }> = ({ insurer, small }) => {
  const [failed, setFailed] = useState<string | null>(null);
  const src = insurer.logoUrl && insurer.logoUrl !== failed ? insurer.logoUrl : null;
  return (
    <span className="rp-logo" data-small={small || undefined}>
      {src
        ? <img src={src} alt={`Logo ${insurer.name}`} decoding="async" draggable={false} onError={() => setFailed(src)} />
        : <span aria-hidden="true">{insurerInitials(insurer.name)}</span>}
    </span>
  );
};

/** Premi dan perluasannya satu blok; biaya dan diskon masing-masing dipisah garis. */
const blockOf = (row: PremiumSlipRow) => (row.group === 'extension' ? 'premium' : row.group);
const totalSize = (text: string) => (text.length > 16 ? 's' : text.length > 13 ? 'm' : undefined);

export const PremiumSlipCard: React.FC<{ slip: PremiumSlip; titleId?: string }> = ({ slip, titleId }) => {
  const ownId = useId();
  const id = titleId ?? ownId;
  return (
    <section className="rp" aria-labelledby={id} data-insurer={slip.insurer ? true : undefined} data-many={slip.rows.length > 9 || undefined}>
      <header className="rp__sky">
        <h3 id={id} className="rp__title">{slip.title}</h3>
        <p className="rp__date">{slip.date}</p>
        <img className="rp__sun" src="/art/bukit/matahari.webp" alt="" aria-hidden="true" width={44} height={44} decoding="async" />
        <span className="rp__hill" aria-hidden="true"><Edge shape={3} /></span>
        <span className="rp__hill" aria-hidden="true"><Edge shape={1} /></span>
      </header>
      <div className="rp__sheet">
        <Edge shape={0} />
        <div className="rp__who">
          {slip.insurer && <SlipLogo insurer={slip.insurer} />}
          {slip.insurer && <p className="rp__insurer">{slip.insurer.name}</p>}
          <p className={slip.insurer ? 'rp__subject' : 'rp__insurer'}>{slip.subject}</p>
          {slip.facts.map(fact => <p key={fact} className="rp__fact">{fact}</p>)}
        </div>
        <dl className="rp__rows">
          {slip.rows.map((row, i) => (
            <div key={row.key} data-first={i === 0 || blockOf(slip.rows[i - 1]) !== blockOf(row) || undefined} data-save={row.group === 'discount' || undefined}>
              <dt><span>{row.label}</span>{row.basis && <> <small>{row.basis}</small></>}</dt>
              <dd>{row.value}</dd>
            </div>
          ))}
        </dl>
      </div>
      <footer className="rp__foot">
        <Edge shape={2} />
        <p className="rp__total"><span>{slip.totalLabel}</span> <strong data-size={totalSize(slip.totalValue)}>{slip.totalValue}</strong></p>
        {slip.notes.map(note => <p key={note} className="rp__note">{note}</p>)}
        <p className="rp__brand"><img src="/logo-sm.png" alt="" aria-hidden="true" width={15} height={17} decoding="async" />{slip.madeWith}</p>
      </footer>
    </section>
  );
};

/** Di bawah ukuran ini hurufnya terlalu kecil: lebih baik lembarnya digulir. */
const SMALLEST = 0.85;

/**
 * Lembarnya muat satu layar: dirapatkan dulu, lalu diperkecil sedikit demi
 * sedikit. Lebarnya ikut ditambah supaya tepi lembar tetap di tempatnya.
 */
const OneScreen: React.FC<{ content: string; children: React.ReactNode }> = ({ content, children }) => {
  const frame = useRef<HTMLDivElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const [outer, inner] = [frame.current, sheet.current];
    const area = outer?.closest<HTMLElement>('.rp-view__scroll');
    if (!outer || !inner || !area) return undefined;
    const place = (scale: number) => {
      inner.style.width = scale < 1 ? `${100 / scale}%` : '';
      inner.style.transform = scale < 1 ? `scale(${scale})` : '';
      const height = inner.offsetHeight * scale;
      outer.style.height = scale < 1 ? `${Math.ceil(height)}px` : '';
      return height;
    };
    const settle = () => {
      const space = getComputedStyle(area);
      const room = area.clientHeight - (parseFloat(space.paddingTop) || 0) - (parseFloat(space.paddingBottom) || 0);
      outer.removeAttribute('data-tight');
      if (place(1) <= room) return;
      outer.setAttribute('data-tight', '');
      for (let step = 100; step >= SMALLEST * 100; step -= 1) if (place(step / 100) <= room) return;
      place(1);
    };
    settle();
    void document.fonts?.ready?.then(settle);
    if (typeof ResizeObserver === 'undefined') return undefined;
    const watch = new ResizeObserver(settle);
    watch.observe(area);
    return () => watch.disconnect();
  }, [content]);
  return <div ref={frame} className="rp-fit"><div ref={sheet} className="rp-fit__sheet">{children}</div></div>;
};

type Making = { blob: Blob | null; failed: boolean };

/** Lembar rincian memenuhi satu layar, dengan unduh dan bagikan. */
export const PremiumSlipViewer: React.FC<{ open: boolean; slip: PremiumSlip | null; onClose: () => void; lang?: SlipLang }> = ({ open, slip, onClose, lang = 'id' }) => {
  const t = (id: string, en: string) => (lang === 'en' ? en : id);
  const reduce = useReducedMotion();
  const titleId = useId();
  const panel = useRef<HTMLDivElement>(null);
  // Isi terakhir tetap tampil selama lembarnya menutup.
  const [shown, setShown] = useState<PremiumSlip | null>(slip);
  useEffect(() => { if (open && slip) setShown(slip); }, [open, slip]);
  // Gambarnya disiapkan begitu lembar terbuka: di iPhone lembar bagikan hanya
  // boleh dibuka langsung dari ketukan, jadi tidak bisa menunggu gambar dibuat.
  const [made, setMade] = useState<Making>({ blob: null, failed: false });
  const [attempt, setAttempt] = useState(0);
  const [note, setNote] = useState('');
  const [byHand, setByHand] = useState<string | null>(null);
  const key = open && slip ? JSON.stringify(slip) : '';

  useEffect(() => {
    if (!key) return undefined;
    let cancelled = false;
    setMade({ blob: null, failed: false });
    setNote('');
    const source = JSON.parse(key) as PremiumSlip;
    void import('../../../services/premiumSlipImage')
      .then(m => m.renderPremiumSlip(source))
      .then(blob => { if (!cancelled) setMade({ blob, failed: false }); })
      .catch(() => { if (!cancelled) setMade({ blob: null, failed: true }); });
    return () => { cancelled = true; };
  }, [key, attempt]);

  useEffect(() => () => { if (byHand) URL.revokeObjectURL(byHand); }, [byHand]);

  useEffect(() => {
    if (!open) { setByHand(null); return undefined; }
    const before = document.activeElement as HTMLElement | null;
    panel.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopPropagation(); onClose(); return; }
      if (e.key !== 'Tab' || !panel.current) return;
      const stops = [...panel.current.querySelectorAll<HTMLElement>('button:not(:disabled)')];
      if (!stops.length) return;
      const [first, last] = [stops[0], stops[stops.length - 1]];
      const at = document.activeElement;
      if (e.shiftKey ? at === first || at === panel.current : at === last) {
        e.preventDefault();
        (e.shiftKey ? last : first).focus();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => { window.removeEventListener('keydown', onKey, true); before?.focus?.({ preventScroll: true }); };
  }, [open, onClose]);

  const { blob, failed } = made;
  const fileName = shown ? slipFileName(shown) : 'Rincian-premi.png';
  // iPhone dan aplikasi toko menyimpan gambar lewat lembar bagikan ("Simpan Gambar").
  const viaSheet = isNativeShell() || isIos();
  const canShare = Boolean(blob && canShareImage(blob, fileName));

  const download = async () => {
    if (failed) { setAttempt(n => n + 1); return; }
    if (!blob || !shown) return;
    if (viaSheet) {
      const result = await openShareSheet(blob, fileName);
      if (result !== 'failed') { setNote(''); return; }
      if (isNativeShell()) { setNote(t('Gambar belum bisa disimpan. Coba lagi.', 'Could not save the image. Try again.')); return; }
      // iPhone tanpa lembar bagikan: tampilkan gambarnya, tekan lama untuk menyimpan.
      setByHand(URL.createObjectURL(blob));
      setNote(t('Tekan lama gambarnya, lalu pilih Simpan ke Foto.', 'Press and hold the image, then choose Save to Photos.'));
      return;
    }
    setNote(saveImage(blob, fileName) === 'saved'
      ? t(isAndroid() ? 'Gambar tersimpan di folder Download.' : 'Gambar tersimpan di folder unduhan.', 'Image saved to your downloads.')
      : t('Gambar belum bisa disimpan. Coba lagi.', 'Could not save the image. Try again.'));
  };
  const share = async () => {
    if (!blob || !shown) return;
    const result = await openShareSheet(blob, fileName, slipShareText(shown));
    setNote(result === 'failed' ? t('Belum bisa dibagikan. Unduh gambarnya dulu.', 'Could not share it. Download the image first.') : '');
  };

  return (
    <OverlayPortal>
      <AnimatePresence>
        {open && shown && (
          <motion.div
            ref={panel} tabIndex={-1} className="rp-view" role="dialog" aria-modal="true" aria-labelledby={titleId}
            initial={reduce ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            transition={{ duration: reduce ? 0 : 0.18 }}
          >
            <div className="rp-view__scroll">
              <motion.div
                className="rp-view__page"
                initial={reduce ? false : { y: 28, scale: 0.98 }} animate={{ y: 0, scale: 1 }} exit={reduce ? undefined : { y: 18 }}
                transition={{ duration: reduce ? 0 : 0.32, ease: [0.22, 1, 0.36, 1] }}
              >
                {byHand
                  ? <><h3 id={titleId} className="sr-only">{shown.title}</h3><img className="rp-view__image" src={byHand} alt={slipShareText(shown)} /></>
                  : <OneScreen content={JSON.stringify(shown)}><PremiumSlipCard slip={shown} titleId={titleId} /></OneScreen>}
              </motion.div>
            </div>
            <div className="rp-view__bar">
              <div className="rp-view__buttons">
                <button type="button" className="rp-btn" data-close onClick={onClose} aria-label={t('Tutup rincian premi', 'Close the breakdown')}>
                  <X size={20} strokeWidth={2} aria-hidden="true" />
                </button>
                <button type="button" className="rp-btn" onClick={() => void download()} disabled={!blob && !failed} aria-busy={!blob && !failed || undefined}>
                  <Download size={19} strokeWidth={2} aria-hidden="true" />{failed ? t('Buat gambar lagi', 'Make the image again') : t('Unduh gambar', 'Download image')}
                </button>
                {!viaSheet && canShare && (
                  <button type="button" className="rp-btn" data-quiet onClick={() => void share()}>
                    <Share2 size={18} strokeWidth={2} aria-hidden="true" /><span>{t('Bagikan', 'Share')}</span>
                  </button>
                )}
              </div>
              <p className="rp-view__note" role="status" data-hint={(!note && !failed) || undefined}>
                {note || (failed
                  ? t('Gambarnya belum bisa dibuat. Rinciannya tetap benar.', 'The image could not be made. The figures are still correct.')
                  : viaSheet ? t('Pilih Simpan Gambar, atau langsung kirim ke WhatsApp.', 'Choose Save Image, or send it straight to WhatsApp.') : '')}
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </OverlayPortal>
  );
};

/** Buka lembar satu layar dari tombol mana pun. */
export function usePremiumSlip(slip: PremiumSlip | null, lang?: SlipLang): { open: () => void; viewer: React.ReactNode } {
  const [shown, setShown] = useState(false);
  const close = useCallback(() => setShown(false), []);
  return { open: () => setShown(true), viewer: <PremiumSlipViewer open={shown && slip !== null} slip={slip} onClose={close} lang={lang} /> };
}

export const PremiumSlipOpen: React.FC<{ slip: PremiumSlip | null; label?: string; lang?: SlipLang; className?: string }> = ({ slip, label, lang = 'id', className = '' }) => {
  const { open, viewer } = usePremiumSlip(slip, lang);
  return (
    <>
      <button type="button" className={`rp-open ${className}`} onClick={open} disabled={!slip} aria-haspopup="dialog">
        <Download size={18} strokeWidth={2} aria-hidden="true" />{label ?? (lang === 'en' ? 'Full breakdown and image' : 'Rincian lengkap dan gambarnya')}
      </button>
      {viewer}
    </>
  );
};

/** Ringkasan satu kartu: logo, total, dan jalan ke rincian lengkapnya. */
export const PremiumSlipPeek: React.FC<{ slip: PremiumSlip; hint?: React.ReactNode; lang?: SlipLang }> = ({ slip, hint, lang = 'id' }) => {
  const { open, viewer } = usePremiumSlip(slip, lang);
  const count = slip.rows.length;
  return (
    <>
      <button type="button" className="rp-peek" onClick={open} aria-haspopup="dialog">
        <span className="rp-peek__top">
          {slip.insurer && <SlipLogo insurer={slip.insurer} small />}
          <span className="rp-peek__text">
            <span className="rp-peek__label">{slip.insurer?.name ?? slip.subject}</span>
            <strong className="rp-peek__total">{slip.totalValue}</strong>
            {hint && <span className="rp-peek__hint">{hint}</span>}
          </span>
        </span>
        <span className="rp-peek__more">
          {lang === 'en' ? `See all ${count} items, download as an image` : `Lihat ${count} komponen, unduh gambarnya`}
          <ChevronRight size={18} strokeWidth={2} aria-hidden="true" />
        </span>
      </button>
      {viewer}
    </>
  );
};
