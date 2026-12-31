// v2.114.0 — kata yang dibaca mitra adalah kata sehari-hari. Istilah kantor
// asuransi tidak boleh kembali ke layar Apps Mitra (docs/DESIGN_SYSTEM.md §26).
import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import ts from 'typescript';

const ROOT = join(__dirname, '..', '..');
const TERLARANG = /\b(override|downline|upline|pipeline|outstanding|termin|endors\w*|follow[- ]?up|underwriting|invoice|gwp)\b/i;
// Naskah perjanjian mitra, produk yang belum dijual, dan alur beli mobil punya aturannya sendiri.
const LEWATI = /Agreement|agreementContent|LifeInsuranceWizard|VehicleUnderwritingWizard|AgentQuoteBuilder/;
const jalan = (d: string): string[] => readdirSync(d).flatMap((f) => {
  const p = join(d, f);
  return statSync(p).isDirectory() ? jalan(p) : /\.tsx?$/.test(p) && !LEWATI.test(p) ? [p] : [];
});

/** Teks yang tampil: isi JSX, dan argumen Indonesia di t(en, id) atau t(id, en) milik Pathy. */
function teksTampil(file: string): string[] {
  const src = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const indonesia = file.includes('shared') ? 0 : 1;
  const hasil: string[] = [];
  const isi = (n: ts.Node): string => ts.isStringLiteralLike(n) ? n.text
    : ts.isTemplateExpression(n) ? [n.head.text, ...n.templateSpans.map((s) => s.literal.text)].join(' ') : '';
  const lihat = (n: ts.Node) => {
    if (ts.isJsxText(n)) hasil.push(n.text);
    if (ts.isCallExpression(n) && n.expression.getText(src) === 't' && n.arguments[indonesia]) hasil.push(isi(n.arguments[indonesia]));
    ts.forEachChild(n, lihat);
  };
  lihat(src);
  return hasil;
}

describe('Istilah di Apps Mitra', () => {
  it('tidak memakai istilah kantor asuransi', () => {
    const berkas = [...jalan(join(ROOT, 'components/agent')), join(ROOT, 'components/shared/PathyChat.tsx'), join(ROOT, 'components/shared/pathy/PathyInsights.tsx')];
    expect(berkas.length).toBeGreaterThan(40);
    const temuan = berkas.flatMap((f) => teksTampil(f).filter((x) => TERLARANG.test(x)).map((x) => `${relative(ROOT, f)}: ${x.trim().slice(0, 90)}`));
    expect(temuan).toEqual([]);
  });
});
