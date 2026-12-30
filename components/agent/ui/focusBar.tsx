// Bar atas milik alur fokus (v2.76.0).
//
// Alur beli polis, penawaran, dan hitung cepat dulu punya kepala sendiri di
// bawah bar atas: judul tampil dua kali dan ada tiga jalan mundur (X, panah di
// kartu, tombol "Kembali" di kaki layar). Sekarang alur itu menitipkan judul dan
// tombol kembalinya ke bar atas lewat kait ini, jadi hanya ada satu.
//
//   langkah pertama  → X, menutup alur
//   langkah berikut  → panah, mundur satu langkah
//
// v2.80.0: langkahnya ikut di bar itu, sebagai "Langkah 2 dari 5" dan satu garis
// tipis di tepi bawahnya. Rel lima nama yang dulu memakan satu baris penuh di
// atas isi layar pindah ke lembar, dibuka dengan mengetuk judulnya.
//
// Tanpa penyedia (mis. saat komponennya dirender sendiri) kait ini
// mengembalikan false, dan alurnya menampilkan judul serta panahnya sendiri.
import React, { createContext, useContext, useEffect, useRef } from 'react';

export interface AgFlowSteps {
  labels: string[];
  /** Indeks langkah aktif, mulai dari 0. */
  current: number;
  /** Kembali ke langkah yang sudah selesai. Kosong = hanya bisa dilihat. */
  onSelect?: (index: number) => void;
  /** v2.106.0 — "Lihat panduan" di daftar langkah: memulai lagi panduan penunjuk. */
  onGuide?: () => void;
}

export interface AgFocusBarState {
  title: string;
  /** Baris kecil di atas judul, mis. kendaraan yang sedang diproses. */
  eyebrow?: string;
  /** Mundur satu langkah. Kosong = tombol kiri menutup alur. */
  onBack?: () => void;
  /** Layar ini punya kepala bukit, jadi bar atas ikut hijau. */
  hero?: boolean;
  /** Langkah alur ini, kalau bertahap. */
  steps?: AgFlowSteps;
}

const FocusBarContext = createContext<((bar: AgFocusBarState | null) => void) | null>(null);

export const AgFocusBarProvider: React.FC<{
  onChange: (bar: AgFocusBarState | null) => void;
  children: React.ReactNode;
}> = ({ onChange, children }) => <FocusBarContext.Provider value={onChange}>{children}</FocusBarContext.Provider>;

/** `null` = layar anak yang sedang tampil sudah mengisi bar ini. */
export function useFocusBar(bar: AgFocusBarState | null): boolean {
  const publish = useContext(FocusBarContext);
  const back = useRef(bar?.onBack);
  const select = useRef(bar?.steps?.onSelect);
  useEffect(() => { back.current = bar?.onBack; select.current = bar?.steps?.onSelect; });

  const active = bar !== null;
  const title = bar?.title ?? '';
  const eyebrow = bar?.eyebrow;
  const canGoBack = Boolean(bar?.onBack);
  const hero = bar?.hero === true;
  const labels = bar?.steps?.labels.join('\n') ?? '';
  const current = bar?.steps?.current ?? 0;
  const canSelect = Boolean(bar?.steps?.onSelect);
  useEffect(() => {
    if (!publish || !active) return;
    publish({
      title, eyebrow, hero,
      onBack: canGoBack ? () => back.current?.() : undefined,
      steps: labels ? { labels: labels.split('\n'), current, onSelect: canSelect ? (i) => select.current?.(i) : undefined } : undefined,
    });
  }, [publish, active, title, eyebrow, canGoBack, hero, labels, current, canSelect]);
  useEffect(() => () => publish?.(null), [publish]);

  return publish !== null;
}
