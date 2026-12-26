// Lembar poster promosi (v2.80.0): lihat, ganti gaya, bagikan, atau simpan.
// Gambarnya dibuat di HP mitra (services/promoPoster.ts), jadi tidak ada data
// yang dikirim.
import React, { useEffect, useRef, useState } from 'react';
import { AgBottomSheet, AgButton, AgLoadError, AgSwitch } from '../ui/kit';
import { drawPoster, drawVersion, posterBlob, posterCaption, savePoster, sharePoster, type PosterOwner, type PosterSpec, type PosterVersion } from '../../../services/promoPoster';

export interface PosterChoice { spec: PosterSpec; version: PosterVersion }

const PHONE_KEY = 'surepath:agent-poster-phone';

const PosterSheet: React.FC<{
  choice: PosterChoice | null;
  onClose: () => void;
  owner: PosterOwner;
  en: boolean;
}> = ({ choice, onClose, owner, en }) => {
  const t = (e: string, id: string) => (en ? e : id);
  const canvas = useRef<HTMLCanvasElement>(null);
  // Isi terakhir tetap tampil selama lembarnya menutup.
  const [shown, setShown] = useState<PosterChoice | null>(choice);
  const seen = useRef<PosterVersion[]>([]);
  useEffect(() => {
    if (!choice) return;
    seen.current = [choice.version];
    setShown(choice);
  }, [choice]);
  const [withPhone, setWithPhone] = useState(() => { try { return localStorage.getItem(PHONE_KEY) === '1'; } catch { return false; } });
  const [blob, setBlob] = useState<Blob | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [note, setNote] = useState('');
  const { name, code, phone } = owner;
  const open = choice !== null;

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
        await drawPoster(el, shown.spec, shown.version, { name, code, phone: withPhone ? phone : undefined });
        if (cancelled) return;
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
  const { spec, version } = shown;
  const fileName = `SurePath-poster-${spec.id}.jpg`;
  const caption = posterCaption(version.copy, { name, code });
  const restyle = () => {
    const next = drawVersion(spec, seen.current);
    seen.current = [...seen.current, next].slice(-24);
    setShown({ spec, version: next });
  };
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
    <AgBottomSheet open={open} onClose={onClose} title={en ? `Poster: ${spec.titleEn}` : `Poster ${spec.title.toLowerCase()}`} subtitle={t('With your name and code', 'Memuat nama dan kode Anda')}>
      <div className="space-y-4">
        {failed && (
          <AgLoadError title={t('The poster could not be made', 'Poster belum bisa dibuat')} retryLabel={t('Try again', 'Coba lagi')} onRetry={() => setAttempt(n => n + 1)} />
        )}
        <canvas
          ref={canvas} width={1080} height={1350} role="img"
          aria-label={`${version.copy.headline} ${version.copy.body} ${name}${code ? `, ${code}` : ''}`}
          className="agb-poster" data-ready={blob ? 'true' : undefined} hidden={failed}
        />
        {!failed && (
          <div className="flex justify-center">
            <AgButton variant="quiet" icon="spark" onClick={restyle}>{t('Try another style', 'Ganti gaya')}</AgButton>
          </div>
        )}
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
