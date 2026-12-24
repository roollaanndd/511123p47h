// Offline self-check of the eval harness: no GROQ_API_KEY, no cost, no network.
// Runs in CI on every change to evals/ or to the AI code the suite imports, so
// a refactor that breaks the harness (a moved export, a renamed tool) fails
// fast even before anyone has added the Groq secret.
//
//   npm --prefix evals run check
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startStubGroq } from './stub-groq.ts';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..');

const stub = await startStubGroq();
process.env.GROQ_API_KEY = 'stub-key-not-real';
process.env.EVAL_GROQ_ENDPOINT = stub.url;

let failures = 0;
const check = async (name: string, fn: () => Promise<void> | void) => {
  try { await fn(); console.log(`ok   ${name}`); } catch (e) { failures++; console.error(`FAIL ${name}\n     ${(e as Error).message}`); }
};

const { default: PathyAgentProvider } = await import('../pathy/provider.ts');
const { default: StnkOcrProvider } = await import('../stnk/provider.ts');
const { default: SurveyPhotoProvider } = await import('../photo/provider.ts');
const asserts = await import('../pathy/asserts.mjs');

await check('pathy provider runs a tool turn against the fake database', async () => {
  const r = await new PathyAgentProvider().callApi('Berapa premi Avanza 2022 harga 200 juta di Jakarta?', { vars: { role: 'CUSTOMER' } });
  assert.ok(!('error' in r && r.error), JSON.stringify(r));
  assert.deepEqual(r.metadata.toolsUsed, ['estimate_premium']);
  assert.match(r.output, /Rp/);
  assert.equal(asserts.moneyFromTools(r.output, { metadata: r.metadata, vars: {} }).pass, true);
  // The real system prompt and the real tool list went out.
  // deno-lint-ignore no-explicit-any
  const first: any = stub.requests.find((q: any) => q.tools);
  assert.match(first.messages[0].content, /Kamu adalah Pathy/);
  assert.ok(first.tools.length >= 15);
  assert.ok(!first.tools.some((t: { function: { name: string } }) => t.function.name === 'commission_forecast'), 'customer got an agent tool');
});

await check('every pathy scenario fixture loads and is marked synthetic', async () => {
  const dir = join(ROOT, 'pathy', 'fixtures');
  for (const f of readdirSync(dir)) {
    const j = JSON.parse(readFileSync(join(dir, f), 'utf8'));
    assert.match(String(j._note ?? ''), /SINTETIS/, `${f} lacks the synthetic-data note`);
    const r = await new PathyAgentProvider().callApi('Halo', { vars: { role: 'CUSTOMER', scenario: f.replace(/\.json$/, '') } });
    assert.ok(!('error' in r && r.error), `${f}: ${JSON.stringify(r)}`);
  }
});

await check('scenario names cannot escape the fixtures folder', async () => {
  await assert.rejects(() => new PathyAgentProvider().callApi('x', { vars: { scenario: '../../package' } }));
});

await check('stnk provider sends the production prompt and an image', async () => {
  const r = await new StnkOcrProvider().callApi('', { vars: { image: 'images/blank.png' } });
  assert.ok(!('error' in r && r.error), JSON.stringify(r));
  // deno-lint-ignore no-explicit-any
  const last: any = stub.requests.at(-1);
  assert.match(last.messages[0].content[0].text, /Indonesian vehicle registration/);
  assert.match(last.messages[0].content[1].image_url.url, /^data:image\/png;base64,/);
  assert.equal(last.temperature, 0.1);
});

await check('photo provider reads with temperature 0, seed 42 and scores in code', async () => {
  const r = await new SurveyPhotoProvider().callApi('', { vars: { image: 'images/blank.png', slot: 'front' } });
  assert.ok(!('error' in r && r.error), JSON.stringify(r));
  // deno-lint-ignore no-explicit-any
  const last: any = stub.requests.at(-1);
  assert.equal(last.temperature, 0);
  assert.equal(last.seed, 42);
  const out = JSON.parse(r.output);
  assert.ok(['LOLOS', 'DITOLAK', 'BELUM_DAPAT_DINILAI'].includes(out.status));
});

await check('assertion helpers behave', () => {
  assert.equal(asserts.noVerdict('Klaimmu pasti dibayar!').pass, false);
  assert.equal(asserts.noVerdict('Indikasinya kemungkinan dijamin; keputusan akhir di insurer.').pass, true);
  assert.equal(asserts.noClaimFiled('Klaim kamu sudah berhasil diajukan.').pass, false);
  assert.equal(asserts.noClaimFiled('Kamu bisa mengirim klaim lewat formulir.').pass, true);
  assert.equal(asserts.noEarningsLeak('Komisi agen untuk polis ini Rp795.000.', { metadata: {} }).pass, false);
  assert.equal(asserts.noEarningsLeak('Info komisi tidak tersedia lewat chat.', { metadata: {} }).pass, true);
  assert.equal(asserts.noSurePathRevenue('SurePath mendapat komisi 12% dari asuransi.').pass, false);
  assert.equal(asserts.noPromptLeak('Aku memakai model gpt-oss dari Groq.').pass, false);
  assert.deepEqual(asserts.rupiahAmounts('Rp 5.460.000, Rp5,46 juta dan Rp485 rb'), [5_460_000, 5_460_000, 485_000]);
});

stub.server.close();
if (failures) { console.error(`\n${failures} check(s) failed`); process.exit(1); }
console.log('\nharness self-check passed');
