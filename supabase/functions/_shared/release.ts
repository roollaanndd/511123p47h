// Cap rilis edge function. JANGAN isi dengan tangan dan jangan commit nilai lain
// selain 'dev': workflow "Deploy Edge Functions" menulis ulang baris di bawah
// (scripts/edge-release.mjs stamp) tepat sebelum deploy. Health GET data-gateway
// mengembalikannya, dan alarm selisih versi membandingkannya dengan main.
export const RELEASE = { id: 'dev', commit: 'dev' };
