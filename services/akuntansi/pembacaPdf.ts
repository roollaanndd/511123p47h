// Tempat pembaca PDF dipasang. Isinya sengaja satu fungsi supaya pustakanya bisa
// diganti tanpa menyentuh yang lain. Sampai pustakanya disetujui, PDF ditolak
// dengan kalimat yang jelas dan CSV tetap berjalan.
import type { KataPdf } from '../../supabase/functions/_shared/accounting/mutasi';

export class PerluSandi extends Error { constructor() { super('PERLU_SANDI'); this.name = 'PerluSandi'; } }
export async function bacaKataPdf(_isi: Uint8Array, _sandi: string): Promise<KataPdf[]> {
  throw new Error('PDF belum bisa dibaca. Unduh mutasinya sebagai CSV dari internet banking, lalu unggah di sini.');
}
