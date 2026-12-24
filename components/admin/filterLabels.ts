// Label filter daftar pesanan.
//
// Filter "PENDING" adalah gabungan SUBMITTED + UNDER_REVIEW dan TIDAK punya
// entri di STATUS_META (yang berisi status satu per satu). Membacanya dari
// STATUS_META membuat PolicyOrdersAdmin crash tepat saat menu Antrean Review
// dibuka — halaman putih, bukan pesan error yang bisa ditindaklanjuti.

const FILTER_LABELS: Record<string, string> = {
  ALL: 'Semua',
  PENDING: 'Perlu Keputusan',
  PHOTO_REVIEW: 'Foto Ditolak / Belum Dinilai',
  SUBMITTED: 'Diajukan',
  UNDER_REVIEW: 'Ditinjau',
  APPROVED: 'Disetujui',
  ISSUED: 'Terbit',
  REJECTED: 'Ditolak',
  CANCELLED: 'Dibatalkan',
};

export function filterLabel(filter: string): string {
  return FILTER_LABELS[filter] ?? filter;
}
