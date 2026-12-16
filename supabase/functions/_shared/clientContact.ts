// clientContact.ts — kontak agen tidak boleh tersimpan sebagai kontak nasabah.
//
// Data nasabah (nama, telepon, email) dikirim ke asuransi. Bila agen mengisi
// nomor atau emailnya sendiri di kolom nasabah, asuransi menerima kontak agen,
// padahal asuransi hanya boleh tahu kode agen (lihat insurerView.ts). Ini
// juga membuat pemberitahuan polis untuk nasabah terkirim ke agen.
//
// Pengecualian: agen yang mengasuransikan dirinya sendiri (nama nasabah sama
// dengan nama akun agen) boleh memakai kontaknya sendiri.
//
// Murni, tanpa Deno/Supabase, diuji di services/__tests__/insurerView.test.ts.

/** Nomor Indonesia ke bentuk 8xxxxxxxx (tanpa 0, 62 atau +62). */
export function normalizeIdPhone(raw: unknown): string {
  let d = String(raw ?? '').replace(/\D/g, '');
  if (d.startsWith('62')) d = d.slice(2);
  while (d.startsWith('0')) d = d.slice(1);
  return d;
}

function normalizeEmail(raw: unknown): string {
  return String(raw ?? '').trim().toLowerCase();
}

function normalizeName(raw: unknown): string {
  return String(raw ?? '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function normalizeKtp(raw: unknown): string {
  return String(raw ?? '').replace(/\D/g, '');
}

export interface ContactInput {
  agent: { name?: unknown; phone?: unknown; email?: unknown; ktp?: unknown };
  client: { name?: unknown; phone?: unknown; email?: unknown; ktp?: unknown };
}

export interface CleanClientContact {
  phone: unknown;
  email: unknown;
  ktp: unknown;
  /** Kolom nasabah yang dikosongkan karena berisi data agen. */
  dropped: Array<'phone' | 'email' | 'ktp'>;
}

/**
 * Kosongkan telepon, email dan NIK nasabah yang ternyata milik agen.
 *
 * Sengaja tidak menolak order: wizard Travel, PA dan MPAR di aplikasi agen
 * masih mengisi kontak akun yang sedang masuk sebagai kontak nasabah, jadi
 * menolak akan memutus penjualan produk itu. Mengosongkan menutup kebocoran
 * ke asuransi tanpa menghentikan agen. Agen yang mengasuransikan dirinya
 * sendiri (nama nasabah = nama akun) tidak diubah. Nomor pendek (< 8 digit)
 * dan NIK pendek (< 10 digit) tidak dibandingkan.
 */
export function stripAgentContactFromClient({ agent, client }: ContactInput): CleanClientContact {
  const out: CleanClientContact = { phone: client.phone, email: client.email, ktp: client.ktp, dropped: [] };
  const agentName = normalizeName(agent.name);
  if (agentName && agentName === normalizeName(client.name)) return out;

  const agentPhone = normalizeIdPhone(agent.phone);
  if (agentPhone.length >= 8 && agentPhone === normalizeIdPhone(client.phone)) {
    out.phone = null;
    out.dropped.push('phone');
  }
  const agentEmail = normalizeEmail(agent.email);
  if (agentEmail && agentEmail === normalizeEmail(client.email)) {
    out.email = null;
    out.dropped.push('email');
  }
  const agentKtp = normalizeKtp(agent.ktp);
  if (agentKtp.length >= 10 && agentKtp === normalizeKtp(client.ktp)) {
    out.ktp = null;
    out.dropped.push('ktp');
  }
  return out;
}
