// clientContactForm.ts — data kontak nasabah saat Mitra menjual untuk orang lain.
//
// Wizard Travel, PA dan MPAR dipakai di dua tempat: /custapp (nasabah membeli
// untuk dirinya, data diisi dari akunnya) dan Apps Mitra (Mitra menjual untuk
// nasabah). Dulu di Apps Mitra form terisi data Mitra sendiri, sehingga telepon,
// email dan KTP Mitra tercatat sebagai milik nasabah. Modul ini memisahkan dua
// keadaan itu. Server tetap mengosongkan kontak Mitra yang terbawa
// (supabase/functions/_shared/clientContact.ts) sebagai lapisan kedua.

export interface ContactUser {
  role?: string | null;
  name?: string | null;
  phone?: string | null;
  email?: string | null;
  ktp?: string | null;
}

/** Benar bila akun yang sedang memakai wizard adalah Mitra yang menjual untuk nasabah. */
export function sellsForClient(user: ContactUser | null | undefined): boolean {
  return user?.role === 'AGENT';
}

/** Nilai awal form: kosong untuk Mitra, data akun sendiri untuk nasabah. */
export function initialContact(user: ContactUser | null | undefined): {
  name: string; phone: string; email: string; ktp: string;
} {
  if (!user || sellsForClient(user)) return { name: '', phone: '', email: '', ktp: '' };
  return {
    name: user.name ?? '',
    phone: user.phone ?? '',
    email: user.email ?? '',
    ktp: user.ktp ?? '',
  };
}

/** Hanya angka, dengan + di depan dipertahankan. */
export function cleanPhoneInput(raw: string): string {
  const trimmed = raw.trim();
  const plus = trimmed.startsWith('+') ? '+' : '';
  return plus + trimmed.replace(/\D/g, '').slice(0, 15);
}

export function isValidIdPhone(raw: string | null | undefined): boolean {
  const digits = String(raw ?? '').replace(/\D/g, '').replace(/^62/, '').replace(/^0+/, '');
  return digits.length >= 9 && digits.length <= 13 && digits.startsWith('8');
}

export function isValidEmail(raw: string | null | undefined): boolean {
  const s = String(raw ?? '').trim();
  return s === '' || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);
}

/**
 * Data nasabah cukup untuk dikirim: nama minimal 3 huruf dan nomor HP valid.
 * Email boleh kosong, tapi bila diisi harus benar.
 */
export function isClientContactComplete(c: { name?: string; phone?: string; email?: string }): boolean {
  return (c.name ?? '').trim().length >= 3 && isValidIdPhone(c.phone) && isValidEmail(c.email);
}

/**
 * Kolom kontak untuk createPolicyOrder. Untuk Mitra, tidak ada cadangan dari
 * akun Mitra: yang kosong tetap kosong. Untuk nasabah, akun sendiri jadi cadangan.
 */
export function orderContactFields(
  user: ContactUser | null | undefined,
  form: { name?: string; phone?: string; email?: string; ktp?: string },
): { client_name: string; client_phone?: string; client_email?: string; client_ktp?: string } {
  const forClient = sellsForClient(user);
  const pick = (v: string | undefined, fallback: string | null | undefined) => {
    const s = (v ?? '').trim();
    if (s) return s;
    if (forClient) return undefined;
    const f = (fallback ?? '').trim();
    return f || undefined;
  };
  return {
    client_name: pick(form.name, user?.name) ?? 'Nasabah',
    client_phone: pick(form.phone, user?.phone),
    client_email: pick(form.email, user?.email),
    client_ktp: pick(form.ktp, user?.ktp),
  };
}
