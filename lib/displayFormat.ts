// Angka dan tanggal dari payload lama (teks bebas) ke bentuk yang dibaca orang.
import { formatIDR } from '../src/i18n';

/** "4729386", "4.729.386,00", "4,729,386.00", 4729386 → "Rp 4.729.386". Selain angka dibiarkan. */
export function displayRupiah(value: unknown): string {
  if (typeof value === 'number') return Number.isFinite(value) ? formatIDR(Math.round(value)) : '-';
  const raw = String(value ?? '').trim();
  if (!raw) return '-';
  const m = raw.match(/^([-–(]?)\s*(?:IDR|Rp\.?)?\s*([-–]?)\s*(\d[\d.,]*)\)?$/i);
  if (!m) return raw;
  // Dua angka di belakang pemisah terakhir adalah sen, selain itu pemisah ribuan.
  const amount = Number(m[3].replace(/[.,]\d{1,2}$/, '').replace(/[.,]/g, ''));
  if (!Number.isFinite(amount)) return raw;
  return `${m[1] || m[2] ? '- ' : ''}${formatIDR(amount)}`;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

/** "2026-12-27" → "27 Des 2026", tanpa geser zona waktu. Selain tanggal ISO dibiarkan. */
export function displayDate(value: unknown): string {
  const raw = String(value ?? '').trim();
  const m = raw.match(/^(\d{4})-(\d{2})-(\d{2})(?:$|T00:00:00)/);
  if (m) return `${Number(m[3])} ${MONTHS[Number(m[2]) - 1] ?? m[2]} ${m[1]}`;
  if (/^\d{4}-\d{2}-\d{2}T/.test(raw)) {
    const d = new Date(raw);
    if (!Number.isNaN(d.getTime())) {
      return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Jakarta' });
    }
  }
  return raw || '-';
}
