// Foto di belakang layar depan, masuk, dan daftar mitra. Dipisah dari
// komponennya supaya unduhannya bisa dimulai bersamaan dengan kodenya.
// Asal dan lisensinya: public/art/LICENSE.md.
export const STAGE_PHOTO = {
  src: '/art/masuk/jalan-senja-900.webp',
  srcSet: '/art/masuk/jalan-senja-900.webp 900w, /art/masuk/jalan-senja-1500.webp 1500w',
  sizes: 'max(100vw, 80vh)',
  width: 1500,
  height: 1871,
} as const;

export function warmStagePhoto(): void {
  if (typeof Image === 'undefined') return;
  const img = new Image();
  img.sizes = STAGE_PHOTO.sizes;
  img.srcset = STAGE_PHOTO.srcSet;
}
