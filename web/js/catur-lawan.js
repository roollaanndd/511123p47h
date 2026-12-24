/* Lawan komputer berpikir di worker supaya papan tetap halus. */
importScripts('catur.js');
onmessage = e => {
  const { id, langkah, tingkat } = e.data;
  const p = Catur.putar(langkah);
  postMessage({ id, m: p ? Catur.pilih(p.s, tingkat, p.riwayat) : null });
};
