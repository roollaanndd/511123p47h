// Menyamarkan keterangan mutasi sebelum boleh keluar dari server SurePath.
// Daftar izin, bukan daftar larangan: kata yang tidak dikenal dianggap nama orang.
const BOLEH = new Set(('TRSF TRANSFER E BANKING EBANKING CR DB DARI KE BIAYA ADM ADMIN ADMINISTRASI BUNGA PAJAK PPH PPN GIRO JASA SETORAN TUNAI TARIKAN ATM SWITCHING QRIS QR DEBIT KREDIT KARTU SETTLEMENT XENDIT DOKU '
  + 'PEMBAYARAN BAYAR PREMI POLIS ASURANSI KOMISI SEWA LISTRIK PLN INTERNET TELKOM GAJI PAYROLL THR BPJS MPN DJP BILLING PEMBELIAN TOKEN PULSA PINDAH BUKU OVERBOOKING BI FAST RTGS SKN KLIRING VA VIRTUAL ACCOUNT ORDER INVOICE REFUND '
  + 'SERVER HOSTING DOMAIN IKLAN KANTOR LANGGANAN BULANAN JANUARI FEBRUARI MARET APRIL MEI JUNI JULI AGUSTUS SEPTEMBER OKTOBER NOVEMBER DESEMBER UNTUK DAN').split(' '));
export function samarkan(teks: string): string {
  return teks.toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim().split(' ').filter(Boolean)
    .map((k) => (BOLEH.has(k) ? k : /^\d+$/.test(k) || /\d/.test(k) ? '#' : 'NAMA')).join(' ').replace(/(NAMA)( NAMA)+/g, '$1').replace(/(#)( #)+/g, '$1');
}
