// Biaya yang ditagihkan di alur pembelian Apps Mitra.
//
// Satu sumber untuk wizard pembelian (VehicleUnderwritingWizard) dan Hitung
// cepat (services/quickQuote.ts), supaya angka "Biaya layanan aplikasi" di
// hitungan cepat selalu sama dengan yang ditagihkan saat polis dibeli.
// Server menghitung ulang total dari `application_fee` di payload order
// (create_policy_order), jadi nilai ini wajib ikut dikirim di order.

/** Biaya layanan aplikasi per order kendaraan dari Apps Mitra (rupiah). */
export const AGENT_APPLICATION_FEE = 6000;
