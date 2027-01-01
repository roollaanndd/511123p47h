// Menyimpan atau membagikan gambar yang dibuat di HP pengguna sendiri: poster
// promosi dan lembar rincian premi. Tidak ada unggahan.
import { isNativeShell } from './appViewport';
import { shareFile } from './nativeBridge';

export type ImageShareResult = 'shared' | 'saved' | 'cancelled' | 'failed';

export function saveImage(blob: Blob, fileName: string): ImageShareResult {
  try {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 30_000);
    return 'saved';
  } catch {
    return 'failed';
  }
}

/** Lembar bagikan HP bisa menerima berkas ini. */
export function canShareImage(blob: Blob, fileName: string): boolean {
  if (isNativeShell()) return true;
  if (typeof navigator === 'undefined' || typeof navigator.canShare !== 'function' || typeof File === 'undefined') return false;
  try {
    return navigator.canShare({ files: [new File([blob], fileName, { type: blob.type })] });
  } catch {
    return false;
  }
}

/** Lembar bagikan HP saja; 'failed' bila tidak ada, supaya pemanggil memilih jalan lain. */
export async function openShareSheet(blob: Blob, fileName: string, text?: string): Promise<ImageShareResult> {
  if (isNativeShell()) return (await shareFile(blob, fileName)) ? 'shared' : 'failed';
  if (!canShareImage(blob, fileName)) return 'failed';
  try {
    await navigator.share({ files: [new File([blob], fileName, { type: blob.type })], ...(text ? { text } : {}) });
    return 'shared';
  } catch (err) {
    return (err as { name?: string })?.name === 'AbortError' ? 'cancelled' : 'failed';
  }
}

/** Lembar bagikan HP bila ada; kalau tidak, gambarnya diunduh. */
export async function shareImage(blob: Blob, fileName: string, text: string): Promise<ImageShareResult> {
  const result = await openShareSheet(blob, fileName, text);
  return result === 'failed' && !isNativeShell() ? saveImage(blob, fileName) : result;
}
