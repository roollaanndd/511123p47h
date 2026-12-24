#!/usr/bin/env node
// Writes a Markdown summary of evals/results/*.json (promptfoo output) to
// stdout, for the GitHub Actions job summary. Exit code 1 when any suite has a
// failed or errored test, so CI goes red only after all suites have run.
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const RESULTS = join(dirname(fileURLToPath(import.meta.url)), '..', 'results');
const ALL = [['pathy', 'Pathy (regresi + red-team)'], ['stnk', 'OCR STNK'], ['photo', 'Foto survei']];
const only = process.env.SUITE && process.env.SUITE !== 'all' ? process.env.SUITE : null;
const SUITES = ALL.filter(([key]) => !only || key === only);

const lines = ['## Uji AI (promptfoo)', '', '| Rangkaian | Lolos | Gagal | Error |', '|---|---|---|---|'];
const failures = [];
let bad = false;

for (const [key, label] of SUITES) {
  const file = join(RESULTS, `${key}.json`);
  if (!existsSync(file)) { lines.push(`| ${label} | – | – | tidak jalan |`); bad = true; continue; }
  const data = JSON.parse(readFileSync(file, 'utf8'));
  const stats = data.results?.stats ?? {};
  const pass = stats.successes ?? 0; const fail = stats.failures ?? 0; const err = stats.errors ?? 0;
  if (fail || err) bad = true;
  lines.push(`| ${label} | ${pass} | ${fail} | ${err} |`);
  for (const r of data.results?.results ?? []) {
    if (r.success) continue;
    const reasons = (r.gradingResult?.componentResults ?? [])
      .filter((c) => !c.pass).map((c) => String(c.reason ?? '').replace(/\s+/g, ' ').slice(0, 220));
    const why = r.error ? String(r.error).replace(/\s+/g, ' ').slice(0, 220) : reasons.join(' · ');
    failures.push(`- **${label}:** ${r.testCase?.description ?? r.description ?? 'tanpa nama'}: ${why}`);
  }
}

if (failures.length) lines.push('', '### Yang gagal', '', ...failures);
lines.push('', 'Laporan lengkap (HTML) ada di artefak `ai-eval-results`. Semua data uji sintetis.');
process.stdout.write(lines.join('\n') + '\n');
process.exit(bad ? 1 : 0);
