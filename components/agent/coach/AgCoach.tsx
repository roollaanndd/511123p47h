// Panduan penunjuk Apps Mitra (v2.107.0, permintaan pemilik 30 Des 2026):
// mitra yang baru pertama menjual melihat sorotan di tombol yang sebenarnya,
// satu kalimat di sebelahnya, lalu sorotannya pindah sendiri ke tempat
// berikutnya setelah langkah itu dikerjakan.
//
// Aturannya (docs/design/AGENT_APP_STANDARD.md §0.0.12):
// - Satu titik di Beranda, paling banyak lima titik di alur beli.
// - Penanda ada di elemen aslinya (`data-coach="<id>"`; wilayah yang ikut
//   menyelesaikan titiknya diberi `data-coach-done`). Panduan tidak pernah
//   menekan, mengisi, atau membuat order; ia hanya menunjuk.
// - Gelembungnya tidak pernah menutupi elemen yang dijelaskan, dan sembunyi
//   saat papan ketik terbuka atau saat ada lembar/dialog.
// - Bisa dilewati, tampil sekali per akun di HP ini, dan bisa diulang lewat
//   "Lihat panduan" di daftar langkah.
// - Tanpa gerak bila HP meminta gerak dikurangi. Teksnya diumumkan pembaca
//   layar tanpa merebut fokus.
import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { useReducedMotion } from 'motion/react';
import { OverlayPortal } from '../../ui/OverlayPortal';
import { markCoachDone, nextStop, readCoach, skipCoach, type CoachMemory } from './coachState';

export interface CoachStop {
  /** Id tetap, disimpan di HP. Jangan diganti setelah rilis. */
  id: string;
  /** Nilai `data-coach` pada elemen yang disorot. */
  anchor: string;
  /** Satu kalimat. Elemen bisa menggantinya lewat `data-coach-text`. */
  text: string;
  /** Sisi gelembung bila keduanya muat. Bawaan di bawah. */
  prefer?: 'above' | 'below';
}

/** Titik panduan jual mobil, urut seperti alurnya. */
export const SELL_CAR_STOPS: CoachStop[] = [
  { id: 'home-start', anchor: 'home-start', text: 'Mulai di sini. Foto STNK klien, data kendaraannya terisi sendiri.' },
  { id: 'stnk-camera', anchor: 'stnk-camera', text: 'Pilih bingkai ini untuk memotret STNK. Tanpa STNK, isi data kendaraan sendiri di bawahnya.', prefer: 'above' },
  { id: 'to-insurer', anchor: 'to-insurer', text: 'Data kendaraan sudah lengkap. Pilih ini untuk melihat asuransi dan harganya.' },
  { id: 'insurer-list', anchor: 'insurer-list', text: 'Pilih satu asuransi. Total bayarnya sudah termasuk semua biaya.' },
  { id: 'vehicle-docs', anchor: 'vehicle-docs', text: 'Lengkapi dokumen kendaraan di sini. Pathy menilai fotonya otomatis.' },
  { id: 'holder', anchor: 'holder', text: 'Isi data pemegang polis. Untuk PT atau CV, pilih Perusahaan lalu isi NPWP.' },
];

const GAP = 12;
const EDGE = 12;
/** Bilah bawah alur (total bayar + tombol) dan dock: gelembung tidak boleh di sana. */
const BOTTOM_RESERVED = 96;
const TOP_RESERVED = 64;

interface Placed {
  ring: { top: number; left: number; width: number; height: number };
  bubble: { top: number; left: number; width: number } | null;
}

const findAnchor = (anchor: string): HTMLElement | null => {
  if (typeof document === 'undefined') return null;
  const all = document.querySelectorAll<HTMLElement>(`[data-coach="${anchor}"]`);
  for (const el of Array.from(all)) {
    // Tombol yang belum bisa ditekan belum giliran: isian di atasnya dulu,
    // dan gelembungnya tidak menutupi isian itu.
    if ((el as HTMLButtonElement).disabled || el.getAttribute('aria-disabled') === 'true') continue;
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden') return el;
  }
  return null;
};

/** Ada lembar, laci, atau dialog terbuka: panduan menunggu. */
const overlayOpen = (): boolean =>
  typeof document !== 'undefined' && Boolean(document.querySelector('[aria-modal="true"]:not([data-coach-bubble])'));

/** Papan ketik terbuka: tinggi layar yang terlihat jauh lebih kecil. */
const keyboardOpen = (): boolean => {
  if (typeof window === 'undefined' || !window.visualViewport) return false;
  return window.visualViewport.height < window.innerHeight * 0.72;
};

export function placeBubble(
  rect: { top: number; left: number; width: number; height: number },
  bubbleH: number,
  vw: number,
  vh: number,
  prefer: 'above' | 'below' = 'below',
): Placed['bubble'] {
  const width = Math.min(320, vw - EDGE * 2);
  const left = Math.min(Math.max(EDGE, rect.left + rect.width / 2 - width / 2), vw - EDGE - width);
  const below = rect.top + rect.height + GAP;
  const above = rect.top - GAP - bubbleH;
  const fitsBelow = below + bubbleH <= vh - BOTTOM_RESERVED;
  const fitsAbove = above >= TOP_RESERVED;
  if (prefer === 'above' && fitsAbove) return { top: above, left, width };
  if (fitsBelow) return { top: below, left, width };
  if (fitsAbove) return { top: above, left, width };
  // Tidak muat di atas atau di bawah tanpa menutupi: tunggu sampai digulir.
  return null;
}

interface Props {
  accountId: string;
  stops?: CoachStop[];
  lang?: 'id' | 'en';
}

const AgCoach: React.FC<Props> = ({ accountId, stops = SELL_CAR_STOPS }) => {
  const reduce = useReducedMotion();
  const textId = useId();
  const [mem, setMem] = useState<CoachMemory>(() => readCoach(accountId));
  const [stop, setStop] = useState<CoachStop | null>(null);
  const [placed, setPlaced] = useState<Placed | null>(null);
  const [text, setText] = useState('');
  const bubbleRef = useRef<HTMLDivElement | null>(null);
  const anchorRef = useRef<HTMLElement | null>(null);
  const scrolledFor = useRef<string | null>(null);

  // Ingatan bisa berubah dari layar lain (Beranda menandai mitra baru,
  // "Lihat panduan" memulai ulang).
  useEffect(() => {
    setMem(readCoach(accountId));
    const onChange = () => setMem(readCoach(accountId));
    window.addEventListener('sp-coach-change', onChange);
    window.addEventListener('storage', onChange);
    return () => {
      window.removeEventListener('sp-coach-change', onChange);
      window.removeEventListener('storage', onChange);
    };
  }, [accountId]);

  const measure = useCallback(() => {
    const s = nextStop(stops, mem, (x) => findAnchor(x.anchor) !== null);
    if (!s || overlayOpen() || keyboardOpen() || document.visibilityState === 'hidden') {
      setStop(null);
      setPlaced(null);
      return;
    }
    const el = findAnchor(s.anchor);
    if (!el) { setStop(null); setPlaced(null); return; }
    anchorRef.current = el;
    setStop((prev) => (prev?.id === s.id ? prev : s));
    setText(el.dataset.coachText || s.text);

    if (scrolledFor.current !== s.id) {
      scrolledFor.current = s.id;
      const r0 = el.getBoundingClientRect();
      const vh0 = window.innerHeight;
      if (r0.top < TOP_RESERVED || r0.bottom > vh0 - BOTTOM_RESERVED) {
        el.scrollIntoView({ block: 'center', behavior: reduce ? 'auto' : 'smooth' });
      }
    }

    const r = el.getBoundingClientRect();
    const pad = 6;
    const ring = { top: r.top - pad, left: r.left - pad, width: r.width + pad * 2, height: r.height + pad * 2 };
    const h = bubbleRef.current?.offsetHeight ?? 132;
    const bubble = placeBubble(ring, h, window.innerWidth, window.innerHeight, s.prefer);
    setPlaced({ ring, bubble });
  }, [stops, mem, reduce]);

  // Cari ulang saat layar berubah: digulir, diputar, isi baru muncul.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    let raf = 0;
    const schedule = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(measure); };
    schedule();
    // Perubahan di dalam panduan sendiri (letak cincin) tidak dihitung.
    const mo = new MutationObserver((records) => {
      if (records.some((r) => !(r.target instanceof Element && r.target.closest('.agc-coach')))) schedule();
    });
    mo.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['aria-modal', 'data-coach', 'class', 'style'] });
    window.addEventListener('scroll', schedule, { passive: true, capture: true });
    window.addEventListener('resize', schedule);
    window.visualViewport?.addEventListener('resize', schedule);
    document.addEventListener('visibilitychange', schedule);
    const tick = window.setInterval(schedule, 800);
    return () => {
      cancelAnimationFrame(raf);
      mo.disconnect();
      window.removeEventListener('scroll', schedule, { capture: true } as EventListenerOptions);
      window.removeEventListener('resize', schedule);
      window.visualViewport?.removeEventListener('resize', schedule);
      document.removeEventListener('visibilitychange', schedule);
      window.clearInterval(tick);
    };
  }, [measure]);

  // Gelembung baru terukur setelah tampil: tempatkan sekali lagi.
  useLayoutEffect(() => { if (stop) measure(); }, [stop?.id, text]); // eslint-disable-line react-hooks/exhaustive-deps

  // Langkah dikerjakan (elemennya ditekan atau diisi): titik berikutnya.
  useEffect(() => {
    if (!stop) return;
    const onAct = (e: Event) => {
      const t = e.target as Element | null;
      if (t?.closest?.(`[data-coach="${stop.anchor}"], [data-coach-done="${stop.anchor}"]`)) markCoachDone(accountId, stop.id);
    };
    document.addEventListener('click', onAct, true);
    document.addEventListener('focusin', onAct, true);
    return () => {
      document.removeEventListener('click', onAct, true);
      document.removeEventListener('focusin', onAct, true);
    };
  }, [stop, accountId]);

  // Pembaca layar: elemen yang disorot menyebut kalimat panduannya.
  useEffect(() => {
    const el = anchorRef.current;
    if (!stop || !el) return;
    const before = el.getAttribute('aria-describedby');
    el.setAttribute('aria-describedby', [before, textId].filter(Boolean).join(' '));
    return () => {
      if (before) el.setAttribute('aria-describedby', before);
      else el.removeAttribute('aria-describedby');
    };
  }, [stop, textId]);

  if (!stop || !placed) return null;
  const index = stops.findIndex((s) => s.id === stop.id);
  const { ring, bubble } = placed;

  return (
    <OverlayPortal layer="sheet">
      <div className="agc-coach" data-reduce={reduce ? 'true' : undefined}>
        <svg className="agc-coach__veil" aria-hidden="true" width="100%" height="100%">
          <defs>
            <mask id={`${textId}-m`}>
              <rect width="100%" height="100%" fill="white" />
              <rect x={ring.left} y={ring.top} width={ring.width} height={ring.height} rx={16} fill="black" />
            </mask>
          </defs>
          <rect width="100%" height="100%" mask={`url(#${textId}-m)`} />
        </svg>
        <span
          className="agc-coach__ring"
          aria-hidden="true"
          style={{ top: ring.top, left: ring.left, width: ring.width, height: ring.height }}
        />
        {bubble && (
          <div
            ref={bubbleRef}
            className="agc-coach__bubble"
            // Bukan dialog: petunjuk ini tidak menahan halaman dan tidak merebut
            // fokus, jadi pembaca layar mengenalnya sebagai wilayah "Panduan".
            role="region"
            aria-label="Panduan"
            data-coach-bubble=""
            style={{ top: bubble.top, left: bubble.left, width: bubble.width }}
          >
            <p className="agc-coach__count">Panduan · {index + 1} dari {stops.length}</p>
            <p id={textId} className="agc-coach__text" aria-live="polite">{text}</p>
            <div className="agc-coach__actions">
              <button type="button" className="agc-coach__skip ag-press" onClick={() => skipCoach(accountId)}>
                Lewati panduan
              </button>
              <button type="button" className="agc-coach__ok ag-press" onClick={() => markCoachDone(accountId, stop.id)}>
                Oke
              </button>
            </div>
          </div>
        )}
      </div>
    </OverlayPortal>
  );
};

export default AgCoach;
