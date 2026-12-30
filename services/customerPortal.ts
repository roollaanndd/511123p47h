// customerPortal.ts — satu setelan untuk membuka atau menutup portal nasabah.
//
// Ditutup sementara atas arahan pemilik (30 Des 2026). Untuk membukanya lagi:
// ubah CUSTOMER_PORTAL_OPEN menjadi true lalu rilis. Tidak ada berkas lain yang
// perlu diubah; semua pintu masuk membaca nilai ini lewat isCustomerPortalOpen().
//
// Yang ikut tertutup, yang tetap terbuka, dan cara mengujinya:
// docs/PORTAL_NASABAH.md. Tautan yang diterima klien (/q, /sppa, /payment,
// /polis, /review) dan /hapus-akun tidak pernah membaca setelan ini.

const CUSTOMER_PORTAL_OPEN: boolean = false;

export const isCustomerPortalOpen = (): boolean => CUSTOMER_PORTAL_OPEN;

/** Alamat portal nasabah, termasuk alamat di dalamnya. */
export const isCustomerPortalPath = (pathname: string): boolean =>
  pathname === '/custapp' || pathname.startsWith('/custapp/');
