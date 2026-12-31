// Membuka berkas mutasi di browser. PDF dari bank biasanya bersandi: sandinya
// dipakai di perangkat ini saja dan tidak pernah dikirim. Berkas diperlakukan
// sebagai data asing: ukurannya dibatasi dan isinya dicek dari byte pertamanya.
import { bacaCsv, bacaMutasi, GalatMutasi, KALIMAT_MUTASI, tabelDariPdf, type HasilMutasi } from '../../supabase/functions/_shared/accounting/mutasi';
import { bacaKataPdf } from './pembacaPdf';

const BATAS = 10 * 1024 * 1024;
export async function bacaBerkasMutasi(file: File, sandi = ''): Promise<HasilMutasi> {
  if (file.size > BATAS) throw new Error('Berkas paling besar 10 MB.');
  const byte = new Uint8Array(await file.arrayBuffer());
  const pdf = String.fromCharCode(...byte.slice(0, 5)) === '%PDF-';
  try {
    if (pdf) { const h = bacaMutasi(tabelDariPdf(await bacaKataPdf(byte, sandi))); return { ...h, format: `${h.bank ?? 'UMUM'}_PDF` }; }
    if (!/\.csv$/i.test(file.name) || byte.slice(0, 2000).some((b) => b === 0)) throw new Error('Berkas ini bukan PDF atau CSV yang bisa dibaca.');
    return bacaMutasi(bacaCsv(new TextDecoder().decode(byte)));
  } catch (e) {
    if (e instanceof GalatMutasi) throw new Error(`${KALIMAT_MUTASI[e.kode]}${e.baris ? ` Periksa sekitar baris ${e.baris}.` : ''}`, { cause: e });
    throw e;
  }
}
