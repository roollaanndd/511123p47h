// pathy-agent/disclaimers.ts — disclaimer server-side per giliran Pathy.
//
// Disclaimer selalu dihitung di server dari tool yang berjalan + teks
// jawaban, lalu dikirim sebagai `data.disclaimer`. Klien merendernya di
// bawah gelembung. Artinya disclaimer tetap muncul meski model lupa
// menulisnya — prompt itu permintaan, bukan jaminan.

export function turnDisclaimer(reply: string, toolsUsed: string[]): string {
  const lower = reply.toLowerCase();

  const hasClaim =
    toolsUsed.includes('check_coverage') ||
    toolsUsed.includes('start_claim') ||
    toolsUsed.includes('claim_status') ||
    /klaim|claim|tanggung|liable/i.test(lower);
  const hasPremium =
    toolsUsed.includes('estimate_premium') ||
    toolsUsed.includes('compare_offers') ||
    toolsUsed.includes('build_quotation') ||
    /premi|tarif|harga/i.test(lower);
  const hasMedical =
    /cedera|penyakit|obat|rawat|diagnosa|medis|kesehatan/i.test(lower);
  const hasLegal =
    /sengketa|hukum|ojk|polisi|pengadilan|peraturan/i.test(lower);

  const parts: string[] = [];

  if (hasClaim) {
    parts.push(
      'Keputusan klaim dan nominal ganti rugi adalah kewenangan pihak asuransi (insurer) melalui surveyor/adjuster dan pemeriksaan berkas — bukan kami.',
    );
  }
  if (hasPremium) {
    parts.push(
      'Angka premi adalah estimasi berdasarkan tarif OJK yang aktif; premi final ditetapkan setelah underwriting insurer.',
    );
  }
  if (hasMedical) {
    parts.push(
      'Untuk hal medis (diagnosa, obat, kelayakan rawat), yang berwenang adalah dokter atau tenaga kesehatan.',
    );
  }
  if (hasLegal) {
    parts.push(
      'Untuk hal hukum atau sengketa, silakan hubungi OJK, kepolisian, atau penasihat hukum.',
    );
  }

  parts.push(
    'Aku adalah asisten AI SurePath dan jawabanku bisa keliru. Untuk data akun dan transaksi, hubungi tim SurePath.',
  );

  return parts.join(' ');
}
