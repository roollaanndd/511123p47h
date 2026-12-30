// orderParties.ts — siapa yang menerima email tentang sebuah order.
//
// Asuransi: alamat PIC/admin di menu Asuransi (sp_insurers) DITAMBAH akun Admin
// Perusahaan Asuransi yang ditautkan ke asuransi itu (app_metadata.insurer_id,
// hanya bisa ditulis server). Dulu hanya kolom sp_insurers yang dibaca, jadi
// asuransi yang adminnya terdaftar sebagai akun tidak pernah menerima email.
// Admin SurePath: sp_bot_config.admin_email (boleh lebih dari satu, dipisah koma).
//
// Alamat tidak pernah dicetak ke log.

// deno-lint-ignore no-explicit-any
type Db = any;

const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,24}$/;
const MAX_RECIPIENTS = 5;

/** Alamat unik yang bentuknya benar, huruf kecil, dari teks berpemisah koma/titik koma/spasi. */
export function parseEmails(...raw: unknown[]): string[] {
  const all = raw.flatMap((r) => String(r ?? '').split(/[,;\s]+/)).map((e) => e.trim().toLowerCase());
  return [...new Set(all.filter((e) => EMAIL_RE.test(e)))].slice(0, MAX_RECIPIENTS);
}

/**
 * Email akun INSURANCE_ADMIN aktif yang ditautkan ke asuransi ini. Tautan
 * dibaca dari app_metadata, bukan user_metadata yang bisa diubah pemilik akun.
 */
export async function linkedInsurerEmails(db: Db, insurerId: string): Promise<string[]> {
  try {
    const { data, error } = await db.from('sp_users').select('id, email, is_suspended')
      .eq('role', 'INSURANCE_ADMIN').limit(100);
    if (error) return [];
    const active = ((data ?? []) as Array<{ id: string; email?: string | null; is_suspended?: boolean | null }>)
      .filter((u) => u.is_suspended !== true && u.email);
    const matches = await Promise.all(active.map(async (u) => {
      const { data: au } = await db.auth.admin.getUserById(String(u.id));
      return String(au?.user?.app_metadata?.insurer_id ?? '') === insurerId ? String(u.email) : null;
    }));
    return parseEmails(...matches.filter(Boolean));
  } catch {
    return [];
  }
}

export interface InsurerContact {
  name: string;
  picName: string;
  whatsapp: string | null;
  emails: string[];
}

export async function insurerContact(db: Db, insurerId: unknown): Promise<InsurerContact | null> {
  const id = String(insurerId ?? '');
  if (!id) return null;
  const { data: ins } = await db.from('sp_insurers')
    .select('name, pic_name, pic_email, admin_email, pic_phone, contact_whatsapp')
    .eq('id', id).maybeSingle();
  if (!ins) return null;
  const name = String(ins.name ?? '').trim() || 'Asuransi';
  const linked = await linkedInsurerEmails(db, id);
  return {
    name,
    picName: String(ins.pic_name ?? '').trim() || `Tim ${name}`,
    whatsapp: ins.contact_whatsapp || ins.pic_phone || null,
    emails: parseEmails(ins.pic_email || ins.admin_email, ...linked),
  };
}

export async function adminEmails(db: Db): Promise<string[]> {
  try {
    const { data } = await db.from('sp_bot_config').select('value').eq('key', 'admin_email').maybeSingle();
    return parseEmails(data?.value);
  } catch {
    return [];
  }
}

/** Penanda pengajuan di setiap email: nomor order, nama tertanggung, plat. */
export function submissionVars(order: {
  order_number?: unknown; client_name?: unknown; vehicle_details?: unknown;
} | null | undefined): { no_order: string; nasabah: string; plat: string } {
  const vd = (order?.vehicle_details && typeof order.vehicle_details === 'object' ? order.vehicle_details : {}) as Record<string, unknown>;
  return {
    no_order: String(order?.order_number ?? ''),
    nasabah: String(order?.client_name ?? ''),
    plat: String(vd.plate ?? '').trim().toUpperCase().slice(0, 15),
  };
}
