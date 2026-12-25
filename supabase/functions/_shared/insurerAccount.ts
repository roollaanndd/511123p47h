// insurerAccount.ts: gerbang akun Admin Perusahaan Asuransi (INSURANCE_ADMIN).
//
// Peran itu bukan staf SurePath. Mereka bekerja di /insurerapp dengan token
// asuransi (action publik yang divalidasi per insurer_id di actions/insurers.ts),
// jadi sesi Supabase-nya hanya boleh membaca profilnya sendiri. Tanpa gerbang
// ini, setiap action yang memeriksa caller.isAdmin (admin_list_users,
// admin_list_agents, admin_get_agent_detail, ...) menyerahkan nama, telepon dan
// NIK mitra kepada perusahaan asuransi. Aturan pemilik: asuransi hanya menerima
// kode agen.
//
// PR #585 membawa tabel akses lengkap untuk semua peran (_shared/actionAccess.ts)
// dengan keputusan yang sama untuk peran ini. Setelah itu digabung, berkas ini
// boleh dihapus.
//
// Modul murni, tanpa impor Deno, supaya bisa diuji di vitest.

export const INSURER_ACCOUNT_ROLE = 'INSURANCE_ADMIN';

/** Yang boleh dipanggil akun INSURANCE_ADMIN dengan sesi Supabase-nya. */
export const INSURER_ACCOUNT_ACTIONS: ReadonlySet<string> = new Set(['get_my_profile', 'ensure_profile']);

/** Jawaban 403 bila akun asuransi memanggil action di luar profilnya sendiri, atau null bila boleh lanjut. */
export function denyInsurerAccount(
  action: string,
  role: string | null | undefined,
): { error: string; code: string } | null {
  if (role !== INSURER_ACCOUNT_ROLE || INSURER_ACCOUNT_ACTIONS.has(action)) return null;
  return {
    error: 'Akun Admin Asuransi bekerja di Portal Asuransi. Buka myinsurepath.com/insurerapp dan masuk dengan email kantor.',
    code: 'USE_INSURER_APP',
  };
}
