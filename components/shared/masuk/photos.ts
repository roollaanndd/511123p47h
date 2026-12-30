// Foto di belakang layar masuk B2B, asuransi, dan admin (v2.105.0).
// Dipisah dari komponennya supaya unduhannya mulai bersamaan dengan kodenya.
// Asal, lisensi, dan perubahannya: public/art/LICENSE.md.
export type PortalScene = 'armada' | 'meja' | 'kabut';

interface PortalPhoto {
  /** AVIF dalam tiga lebar; webp untuk browser yang belum mengenalnya. */
  avif: string;
  webp: string;
  /** Lebar fotonya di layar, supaya browser memilih ukuran yang pas. */
  sizes: string;
  width: number;
  height: number;
  /** Dua puluh empat piksel fotonya: tampil sebelum berkas aslinya sampai. */
  glimpse: string;
}

const set = (name: string, widths: number[]) =>
  widths.map(w => `/art/masuk/${name}-${w}.avif ${w}w`).join(', ');

export const PORTAL_PHOTOS: Record<PortalScene, PortalPhoto> = {
  armada: {
    avif: set('armada', [1000, 1600, 2400]),
    webp: '/art/masuk/armada-1600.webp',
    sizes: '(max-width: 599px) 330vw, (max-width: 899px) 172vw, max(100vw, 178vh)',
    width: 1600,
    height: 900,
    glimpse: 'data:image/webp;base64,UklGRkgAAABXRUJQVlA4IDwAAADwAgCdASoYAA4APu1iqU2ppaQmMAgBMB2JZwDGfC0kAAD+6HbORjf8Ge3KxiL9CtfUHYBMbPENMP4MAAA=',
  },
  meja: {
    avif: set('meja', [1000, 1600, 2400]),
    webp: '/art/masuk/meja-1600.webp',
    sizes: '(max-width: 899px) 230vw, max(108vw, 153vh)',
    width: 1600,
    height: 1048,
    glimpse: 'data:image/webp;base64,UklGRoYAAABXRUJQVlA4IHoAAACQBACdASoYABAAPu1iqk4ppaQiMAgBMB2JYgCdMoR4GB6xnCpJEHIaiTmpAAAA/u7ezzO8AcM4jTUxtsyZ99HNSl1vByGsa87OXQNKBhPuPzDeuo530SMmObYp+TPVq+qXaEePtgkYRWiDGfPIY/i9Mdnkgo3ONwwAAA==',
  },
  kabut: {
    avif: set('kabut', [900, 1500, 2200]),
    webp: '/art/masuk/kabut-1500.webp',
    sizes: 'max(100vw, 153vh)',
    width: 1500,
    height: 984,
    glimpse: 'data:image/webp;base64,UklGRlYAAABXRUJQVlA4IEoAAACQAwCdASoYABAAPu1kq04ppaQiMAgBMB2JZQC/OCHDI31w9igAAP6h+4o485XwG02SMxYgVDFd7L36GAiRDPs4nZXDCNsEhAAAAA==',
  },
};

/** Mulai unduh fotonya bersama kode layarnya. Browser tanpa AVIF melewatinya. */
export function warmPortalPhoto(scene: PortalScene): void {
  if (typeof document === 'undefined') return;
  const id = `foto-masuk-${scene}`;
  if (document.getElementById(id)) return;
  const photo = PORTAL_PHOTOS[scene];
  const link = document.createElement('link');
  link.id = id;
  link.rel = 'preload';
  link.setAttribute('as', 'image');
  link.type = 'image/avif';
  link.setAttribute('imagesrcset', photo.avif);
  link.setAttribute('imagesizes', photo.sizes);
  document.head.appendChild(link);
}
