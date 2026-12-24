// Lembar poster promosi (v2.80.0): lihat, bagikan, atau simpan. Gambarnya dibuat
// di HP mitra (services/promoPoster.ts), jadi tidak ada data yang dikirim.
import React, { useEffect, useRef, useState } from 'react';
import { AgBottomSheet, AgButton, AgLoadError, AgSwitch } from '../ui/kit';
import PaperIcon from '../ui/PaperIcon';
import { drawPoster, posterBlob, posterCaption, savePoster, sharePoster, type PosterOwner, type PosterSpec } from '../../../services/promoPoster';

const PHONE_KEY = 'surepath:agent-poster-phone';

/** Markup ikon tanpa variabel CSS, supaya bisa dipakai sebagai gambar. */
function iconMarkup(host: HTMLElement | null): string {
  const svg = host?.querySelector('svg');
  if (!svg) return '';
  const color = (name: string) => svg.style.getPropertyValue(name).trim();
  const clone = svg.cloneNode(true) as SVGSVGElement;
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('width', '800');
  clone.setAttribute('height', '800');
  clone.removeAttribute('style');
  return new XMLSerializer().serializeToString(clone)
    .split('var(--p1)').join(color('--p1'))
    .split('var(--p2)').join(color('--p2'))
    .split('var(--p3)').join(color('--p3-day'));
}

const PosterSheet: React.FC<{
  spec: PosterSpec | null;
  onClose: () => void;
  owner: PosterOwner;
  en: boolean;
}> = ({ spec, onClose, owner, en }) => {
  const t = (e: string, id: string) => (en ? e : id);
  const canvas = useRef<HTMLCanvasElement>(null);
  const iconHost = useRef<HTMLSpanElement>(null);
  // Isi terakhir tetap tampil selama lembarnya menutup.
  const [shown, setShown] = useState<PosterSpec | null>(spec);
  useEffect(() => { if (spec) setShown(spec); }, [spec]);
  const [withPhone, setWithPhone] = useState(() => { try { return localStorage.getItem(PHONE_KEY) === '1'; } catch { return false; } });
  const [blob, setBlob] = useState<Blob | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [note, setNote] = useState('');
  const { name, code, phone } = owner;
  const open = spec !== null;

  useEffect(() => {
    if (!open || !shown) return undefined;
    let cancelled = false;
    setBlob(null);
    setFailed(false);
    setNote('');
    void (async () => {
      try {
        const el = canvas.current;
        if (!el) return;
        await drawPoster(el, shown, { name, code, phone: withPhone ? phone : undefined }, iconMarkup(iconHost.current));
        const made = await posterBlob(el);
        if (!cancelled) setBlob(made);
      } catch {
        if (!cancelled) setFailed(true);
      }
    })();
    return () => { cancelled = true; };
  }, [open, shown, name, code, phone, withPhone, attempt]);

  const changePhone = (next: boolean) => {
    setWithPhone(next);
    try { localStorage.setItem(PHONE_KEY, next ? '1' : '0'); } catch { /* pilihan ini boleh tidak tersimpan */ }
  };

  if (!shown) return null;
  const fileName = `SurePath-poster-${shown.id}.jpg`;
  const caption = posterCaption(shown, { name, code });
  const share = async () => {
    if (!blob) return;
    const result = await sharePoster(blob, fileName, caption);
    setNote(result === 'saved' ? t('Image saved to this phone.', 'Gambar tersimpan di HP ini.')
      : result === 'failed' ? t('Could not share it. Try Save image.', 'Belum bisa dibagikan. Coba Simpan gambar.') : '');
  };
  const save = () => {
    if (!blob) return;
    setNote(savePoster(blob, fileName) === 'saved' ? t('Image saved to this phone.', 'Gambar tersimpan di HP ini.') : t('Could not save the image.', 'Gambar belum bisa disimpan.'));
  };

  return (
    <AgBottomSheet open={open} onClose={onClose} title={`${t('Poster', 'Poster')} ${shown.title.toLowerCase()}`} subtitle={t('Your name and code are on it', 'Nama dan kode Anda sudah tercantum')}>
      <div className="space-y-4">
        <span ref={iconHost} hidden aria-hidden="true"><PaperIcon name={shown.icon} size={32} /></span>
        {failed && (
          <AgLoadError title={t('The poster could not be made', 'Poster belum bisa dibuat')} retryLabel={t('Try again', 'Coba lagi')} onRetry={() => setAttempt(n => n + 1)} />
        )}
        <canvas
          ref={canvas} width={1080} height={1350} role="img"
          aria-label={`${shown.headline} ${shown.body} ${name}${code ? `, ${code}` : ''}`}
          className="agb-poster" data-ready={blob ? 'true' : undefined} hidden={failed}
        />
        {phone && (
          <div className="flex items-center justify-between gap-4">
            <span className="min-w-0">
              <span className="block text-[0.9375rem] font-semibold" style={{ color: 'var(--spc-text)' }}>{t('Show my phone number', 'Tampilkan nomor HP saya')}</span>
              <span className="block text-[0.8125rem] ag-num" style={{ color: 'var(--spc-text-2)' }}>{phone}</span>
            </span>
            <AgSwitch on={withPhone} onChange={changePhone} label={t('Show my phone number', 'Tampilkan nomor HP saya')} />
          </div>
        )}
        <div className="grid grid-cols-2 gap-3">
          <AgButton variant="glass" icon="download" onClick={save} disabled={!blob}>{t('Save', 'Simpan')}</AgButton>
          <AgButton icon="share" onClick={() => void share()} disabled={!blob}>{t('Share', 'Bagikan')}</AgButton>
        </div>
        <p role="status" className="min-h-[1.25rem] text-center text-[0.875rem]" style={{ color: 'var(--spc-text-2)' }}>{note}</p>
      </div>
    </AgBottomSheet>
  );
};

export default PosterSheet;
