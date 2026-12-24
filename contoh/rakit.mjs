import { readFileSync, writeFileSync, mkdirSync, copyFileSync } from 'node:fs';
import { dirname } from 'node:path';
const [,, src, repo] = process.argv;
const { snap, css } = JSON.parse(readFileSync(src, 'utf8'));
const files = new Set();
const lokal = s => s.replace(/(["'(\s,])\/(art\/[\w./-]+)/g, (_, a, p) => { files.add(p); return a + p; });
for (const k of Object.keys(snap)) {
  snap[k] = lokal(snap[k].replace(/href="[^"]*"/g, 'href="#"').replace(/ target="_blank"/g, '')).replace(/art\/bukit\/bukit-780\.webp 780w, art\/bukit\/bukit-1170\.webp 1170w/g, m => m);
}
for (const f of ['bukit-780', 'bukit-1170', 'matahari', 'bulan', 'koin', 'lencana-1']) files.add(`art/bukit/${f}.webp`);
const huruf = ['inter-latin-var', 'sora-latin-var', 'jetbrains-mono-latin-var'];
const muka = `@font-face{font-family:Inter;src:url(fonts/inter-latin-var.woff2) format("woff2");font-weight:100 900;font-display:swap}
@font-face{font-family:Sora;src:url(fonts/sora-latin-var.woff2) format("woff2");font-weight:100 800;font-display:swap}
@font-face{font-family:"JetBrains Mono";src:url(fonts/jetbrains-mono-latin-var.woff2) format("woff2");font-weight:100 800;font-display:swap}\n`;
// Penyaring CSS hanya menyimpan keadaan yang ada saat disalin. Lapisan terakhir
// disalin utuh supaya waktu hari lain, dan saat memindai, ikut bergaya.
const quick = readFileSync(`${repo}/src/styles/agent-quick.css`, 'utf8');
const pindai = [...quick.matchAll(/^(?:@keyframes aqq-(?:laser|pulse)[^\n]*|\.aqq-scan__(?:laser|status|dot) \{[^}]*\})/gm)].map(m => m[0]).join('\n');
writeFileSync('app.css', muka + lokal(css) + '\n' + pindai + '\n' + readFileSync(`${repo}/src/styles/agent-bukit.css`, 'utf8'));
writeFileSync('layar.json', JSON.stringify(snap, null, 1));
for (const f of [...files, ...huruf.map(h => `fonts/${h}.woff2`)]) { mkdirSync(dirname(f), { recursive: true }); copyFileSync(`${repo}/public/${f}`, f); }
console.log([...files]);
