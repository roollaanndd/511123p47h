// waReady.ts — ada tidaknya pengirim WhatsApp yang tersambung: server wacrm,
// atau Fonnte sebagai cadangan (urutannya sama dengan fungsi send-whatsapp).
// Murni: pembaca pengaturannya diberikan pemanggil, jadi bisa diuji di vitest.

// deno-lint-ignore no-explicit-any
export async function whatsappReady(db: any, env: (key: string) => string | undefined): Promise<boolean> {
  if ((env('WACRM_BASE_URL') ?? '').trim() && (env('WACRM_API_KEY') ?? '').trim()) return true;
  if (env('FONNTE_TOKEN')) return true;
  try {
    const { data } = await db.rpc('get_app_secret', { secret_name: 'FONNTE_TOKEN' });
    return Boolean(data);
  } catch { return false; }
}
