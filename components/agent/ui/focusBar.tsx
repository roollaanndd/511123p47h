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
// Tanpa penyedia (mis. saat komponennya dirender sendiri) kait ini
// mengembalikan false, dan alurnya menampilkan judul serta panahnya sendiri.
import React, { createContext, useContext, useEffect, useRef } from 'react';

export interface AgFocusBarState {
  title: string;
  /** Baris kecil di atas judul, mis. kendaraan yang sedang diproses. */
  eyebrow?: string;
  /** Mundur satu langkah. Kosong = tombol kiri menutup alur. */
  onBack?: () => void;
  /** Layar ini punya kepala bukit, jadi bar atas ikut hijau. */
  hero?: boolean;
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
  useEffect(() => { back.current = bar?.onBack; });

  const active = bar !== null;
  const title = bar?.title ?? '';
  const eyebrow = bar?.eyebrow;
  const canGoBack = Boolean(bar?.onBack);
  const hero = bar?.hero === true;
  useEffect(() => {
    if (!publish || !active) return;
    publish({ title, eyebrow, hero, onBack: canGoBack ? () => back.current?.() : undefined });
  }, [publish, active, title, eyebrow, canGoBack, hero]);
  useEffect(() => () => publish?.(null), [publish]);

  return publish !== null;
}
