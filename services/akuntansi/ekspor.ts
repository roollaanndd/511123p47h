// Unduhan laporan ke Excel dan PDF. Isinya sudah tersusun di layar; di sini
// hanya bentuk berkasnya. Teks yang mirip rumus dinetralkan sebelum masuk Excel.
import { sanitizeSpreadsheetCell } from '../policyReportExport';

export interface BarisEkspor { gaya: 'judul' | 'isi' | 'jumlah' | 'akhir'; sel: Array<string | number | undefined> }
export interface IsiLaporan { judul: string; waktu: string; slug: string; kolom: string[]; baris: BarisEkspor[] }
const PERUSAHAAN = 'SurePath';
const dicetak = () => new Date().toLocaleString('id-ID', { timeZone: 'Asia/Jakarta', dateStyle: 'long', timeStyle: 'short' });

export async function bukuExcel(isi: IsiLaporan) {
  const XLSX = await import('xlsx');
  const ws = XLSX.utils.aoa_to_sheet([[`${PERUSAHAAN}, ${isi.judul}`], [isi.waktu], [`Diunduh ${dicetak()} WIB`], [], isi.kolom, ...isi.baris.map((b) => isi.kolom.map((_, i) => sanitizeSpreadsheetCell(b.gaya === 'isi' && i === 0 && typeof b.sel[0] === 'string' ? `  ${b.sel[0]}` : b.sel[i])))]);
  for (const alamat of Object.keys(ws)) { const c = ws[alamat]; if (c && typeof c === 'object' && c.t === 'n') c.z = '#,##0;[Red]-#,##0'; }
  ws['!cols'] = isi.kolom.map((k, i) => ({ wch: Math.min(48, Math.max(k.length + 2, ...isi.baris.map((b) => (typeof b.sel[i] === 'number' ? 16 : String(b.sel[i] ?? '').length + 3)))) }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, isi.judul.replace(/[\\/?*[\]:]/g, ' ').slice(0, 31));
  return { XLSX, wb };
}
export async function unduhExcel(isi: IsiLaporan) { const { XLSX, wb } = await bukuExcel(isi); XLSX.writeFile(wb, `SurePath-${isi.slug}.xlsx`); }

export async function dokumenPdf(isi: IsiLaporan) {
  const { jsPDF } = await import('jspdf');
  const lebar = isi.kolom.length > 4;
  const doc = new jsPDF({ unit: 'pt', format: 'a4', orientation: lebar ? 'landscape' : 'portrait' });
  const W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight(), kiri = 44, kanan = W - 44;
  const angkaMulai = isi.kolom.findIndex((_, i) => isi.baris.some((b) => typeof b.sel[i] === 'number'));
  const jmlAngka = angkaMulai < 0 ? 0 : isi.kolom.length - angkaMulai, lebarAngka = Math.min(116, (kanan - kiri) * 0.5 / Math.max(1, jmlAngka));
  const teksLebar = kanan - kiri - lebarAngka * jmlAngka, jmlTeks = isi.kolom.length - jmlAngka;
  // Kolom teks terakhir (keterangan) mendapat sisa ruangnya.
  const x = (i: number) => (i < jmlTeks ? kiri + (jmlTeks > 1 ? Math.min(i, jmlTeks - 1) * 92 : 0) : kanan - lebarAngka * (isi.kolom.length - 1 - i));
  const muat = (i: number) => (i === jmlTeks - 1 ? teksLebar - (jmlTeks > 1 ? (jmlTeks - 1) * 92 : 0) - 10 : 86);
  let y = 0, hal = 0;
  const kepala = () => {
    if (hal++) doc.addPage();
    doc.setFillColor(24, 112, 56); doc.rect(0, 0, W, 6, 'F');
    doc.setTextColor(23, 25, 24); doc.setFont('helvetica', 'bold'); doc.setFontSize(16); doc.text(isi.judul, kiri, 46);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(10); doc.setTextColor(102, 106, 104); doc.text(`${PERUSAHAAN}. ${isi.waktu}`, kiri, 62);
    y = 90; doc.setFontSize(9); isi.kolom.forEach((k, i) => doc.text(k, x(i), y, { align: i < jmlTeks ? 'left' : 'right' })); y += 6;
    doc.setDrawColor(214, 216, 215); doc.line(kiri, y, kanan, y); y += 15;
  };
  kepala();
  for (const b of isi.baris) {
    if (y > H - 58) kepala();
    if (b.gaya === 'judul') y += 6;
    doc.setFont('helvetica', b.gaya === 'isi' ? 'normal' : 'bold'); doc.setFontSize(10); doc.setTextColor(23, 25, 24);
    if (b.gaya === 'akhir') { doc.setFillColor(243, 248, 236); doc.rect(kiri - 6, y - 12, kanan - kiri + 12, 18, 'F'); }
    b.sel.forEach((s, i) => {
      if (s === undefined || s === '') return;
      if (typeof s === 'number') doc.text(`${s < 0 ? '-' : ''}${Math.round(Math.abs(s)).toLocaleString('id-ID')}`, x(i), y, { align: 'right' });
      else doc.text((doc.splitTextToSize(s, muat(i)) as string[])[0], x(i) + (b.gaya === 'isi' && i === 0 && jmlTeks === 1 ? 12 : 0), y);
    });
    y += b.gaya === 'akhir' ? 24 : 16;
  }
  for (let i = 1; i <= hal; i++) { doc.setPage(i); doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.setTextColor(102, 106, 104); doc.text(`Dalam rupiah. Diunduh ${dicetak()} WIB`, kiri, H - 24); doc.text(`${i} dari ${hal}`, kanan, H - 24, { align: 'right' }); }
  return doc;
}
export async function unduhPdf(isi: IsiLaporan) { (await dokumenPdf(isi)).save(`SurePath-${isi.slug}.pdf`); }
