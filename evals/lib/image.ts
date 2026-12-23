// Loads a committed synthetic image from evals/fixtures/images as a data URI.
import { readFileSync } from 'node:fs';
import { dirname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const FIXTURES = join(dirname(fileURLToPath(import.meta.url)), '..', 'fixtures');

export function fixtureDataUrl(rel: string): string {
  const path = normalize(join(FIXTURES, rel));
  if (!path.startsWith(FIXTURES + sep)) throw new Error(`Image outside evals/fixtures: ${rel}`);
  const ext = path.split('.').pop()?.toLowerCase();
  const mime = ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : 'image/jpeg';
  return `data:${mime};base64,${readFileSync(path).toString('base64')}`;
}
