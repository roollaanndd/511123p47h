/**
 * Klik kiri biasa tanpa tombol pengubah. Klik lain (Ctrl/Cmd/Shift/Alt atau
 * tombol tengah) diserahkan ke browser supaya "buka di tab baru" tetap jalan.
 */
export function isPlainLeftClick(event: {
  button: number; metaKey: boolean; ctrlKey: boolean; shiftKey: boolean; altKey: boolean;
  defaultPrevented?: boolean;
}): boolean {
  return !event.defaultPrevented && event.button === 0
    && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
}
