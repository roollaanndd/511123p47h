// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  parseDeclaredFunctions, selectFunctions, computeReleaseId, compareRelease,
} from '../../scripts/edge-release.mjs';

// PLT-01/04/06: workflow deploy dulu mengambil daftar dari `ls`, sehingga
// perubahan di _shared/ ikut menghidupkan fungsi yang ditandai #!undeclared.

const ROOT = resolve(__dirname, '../..');
const read = (p: string) => readFileSync(resolve(ROOT, p), 'utf8');

const TOML = `project_id = "x"
[functions.data-gateway]
verify_jwt = false
# catatan
[functions.pathy-agent]
verify_jwt = true
[functions.pathy-agent-proxy]
verify_jwt = true
#!undeclared xendit-webhook — belum diputuskan
`;
const declared = parseDeclaredFunctions(TOML);
const imports = new Map([['pathy-agent-proxy', new Set(['pathy-agent'])]]);
const pick = (changed: string[] | null, over: object = {}) =>
  selectFunctions({ changed, base: declared, head: declared, imports, ...over });

describe('selectFunctions', () => {
  it('perubahan _shared men-deploy semua yang dideklarasikan, tidak pernah yang #!undeclared', () => {
    expect(pick(['supabase/functions/_shared/auth.ts', 'supabase/functions/xendit-webhook/index.ts']))
      .toEqual(['pathy-agent', 'pathy-agent-proxy', 'data-gateway']);
  });

  it('hanya fungsi yang berubah, dan data-gateway selalu terakhir sebagai cap rilis', () => {
    expect(pick(['supabase/functions/pathy-agent-proxy/index.ts'])).toEqual(['pathy-agent-proxy', 'data-gateway']);
  });

  it('fungsi yang mengimpor berkas fungsi lain ikut di-deploy', () => {
    expect(pick(['supabase/functions/pathy-agent/disclaimers.ts']))
      .toEqual(['pathy-agent', 'pathy-agent-proxy', 'data-gateway']);
  });

  it('fungsi yang tidak dideklarasikan saja berubah: tidak ada yang di-deploy', () => {
    expect(pick(['supabase/functions/xendit-webhook/index.ts'])).toEqual([]);
  });

  it('perubahan berkas akar seperti deno.json berlaku untuk semua, bukan nama fungsi', () => {
    expect(pick(['supabase/functions/deno.json'])).toHaveLength(3);
  });

  it('perubahan verify_jwt di config.toml men-deploy fungsi itu; komentar saja tidak', () => {
    const base = parseDeclaredFunctions(TOML.replace('[functions.pathy-agent]\nverify_jwt = true', '[functions.pathy-agent]\nverify_jwt = false'));
    expect(pick(['supabase/config.toml'], { base })).toEqual(['pathy-agent', 'data-gateway']);
    expect(pick(['supabase/config.toml'], { base: parseDeclaredFunctions(TOML.replace('# catatan', '# lain')) })).toEqual([]);
  });

  it('versi live tidak diketahui: semua yang dideklarasikan', () => {
    expect(pick(null)).toHaveLength(3);
  });

  it('permintaan manual ditambahkan, dan menolak nama yang tidak dideklarasikan', () => {
    expect(pick([], { extra: ['pathy-agent-proxy'] })).toEqual(['pathy-agent-proxy', 'data-gateway']);
    expect(pick([], { extra: ['all'] })).toHaveLength(3);
    expect(() => pick([], { extra: ['xendit-webhook'] })).toThrow(/xendit-webhook/);
  });
});

describe('computeReleaseId', () => {
  const files = [
    { path: 'supabase/functions/_shared/a.ts', content: '1' },
    { path: 'supabase/functions/data-gateway/index.ts', content: '2' },
  ];
  const id = computeReleaseId(files, declared);

  it('sama untuk isi yang sama, apa pun urutannya, dan berubah bila isi atau verify_jwt berubah', () => {
    expect(id).toMatch(/^[0-9a-f]{16}$/);
    expect(computeReleaseId([...files].reverse(), declared)).toBe(id);
    expect(computeReleaseId([{ ...files[0], content: '9' }, files[1]], declared)).not.toBe(id);
    expect(computeReleaseId(files, parseDeclaredFunctions(TOML.replace('verify_jwt = false', 'verify_jwt = true')))).not.toBe(id);
  });

  it('mengabaikan berkas cap itu sendiri dan fungsi yang tidak dideklarasikan', () => {
    expect(computeReleaseId([
      ...files,
      { path: 'supabase/functions/_shared/release.ts', content: 'cap' },
      { path: 'supabase/functions/xendit-webhook/index.ts', content: 'x' },
    ], declared)).toBe(id);
  });
});

describe('compareRelease', () => {
  it('sama = lulus', () => {
    expect(compareRelease({ status: 200, body: { release: 'aaaa' } }, 'aaaa').state).toBe('same');
  });
  it('beda, tanpa cap, dan tidak menjawab masing-masing punya pesan sendiri', () => {
    expect(compareRelease({ status: 200, body: { release: 'bbbb', commit: 'c' } }, 'aaaa').state).toBe('stale');
    expect(compareRelease({ status: 200, body: { version: '1.33.1' } }, 'aaaa').state).toBe('unstamped');
    expect(compareRelease({ status: 200, body: { release: 'dev' } }, 'aaaa').state).toBe('unstamped');
    expect(compareRelease({ status: 0, body: null, error: 'timeout' }, 'aaaa').state).toBe('down');
    expect(compareRelease({ status: 503, body: null }, 'aaaa').state).toBe('down');
  });
});

describe('terpasang di repo', () => {
  const wf = read('.github/workflows/deploy-edge-functions.yml');

  it('gateway GET mengembalikan cap dari _shared/release.ts, dan cap di repo tetap penanda dev', () => {
    const gw = read('supabase/functions/data-gateway/index.ts');
    expect(gw).toContain("from '../_shared/release.ts'");
    expect(gw).toMatch(/release: RELEASE\.id, commit: RELEASE\.commit/);
    expect(gw).not.toContain("version: '1.33.1'");
    expect(read('supabase/functions/_shared/release.ts')).toContain("id: 'dev'");
  });

  it('workflow deploy: daftar dari skrip, antre tanpa batal, versi CLI terkunci, izin minimal, uji asap', () => {
    expect(wf).toContain('node scripts/edge-release.mjs plan');
    expect(wf).toContain('node scripts/edge-release.mjs stamp');
    expect(wf).toContain('node scripts/edge-release.mjs smoke');
    expect(wf).toMatch(/cancel-in-progress: false/);
    expect(wf).toMatch(/permissions:\n {2}contents: read/);
    expect(wf).toMatch(/version: \d+\.\d+\.\d+/);
    expect(wf).not.toMatch(/version: latest/);
    expect(wf).toContain('SUPABASE_ACCESS_TOKEN is invalid or revoked');
  });

  it('alarm selisih versi terjadwal dan jalan sesudah deploy, tanpa secret', () => {
    const drift = read('.github/workflows/edge-version-drift.yml');
    expect(drift).toMatch(/schedule:/);
    expect(drift).toMatch(/workflow_run:/);
    expect(drift).toContain('node scripts/edge-release.mjs drift');
    expect(drift).not.toContain('secrets.');
  });
});

describe('fungsi uang di config.toml asli', () => {
  const real = parseDeclaredFunctions(read('supabase/config.toml'));
  const XENDIT = ['create-xendit-invoice', 'xendit-disburse', 'xendit-webhook'];

  it('ketiga fungsi Xendit ikut deploy berikutnya, menimpa versi lama tanpa sakelar', () => {
    const live = new Map([...real].filter(([name]) => !XENDIT.includes(name)));
    const next = selectFunctions({ changed: ['supabase/config.toml'], base: live, head: real });
    expect(next).toEqual([...XENDIT, 'data-gateway']);
    expect(real.get('xendit-webhook')).toBe('verify_jwt=false');
    expect(real.get('xendit-disburse')).toBe('verify_jwt=true');
  });

  it('versi yang di-deploy berhenti di sakelar sebelum menyentuh kunci atau uang', () => {
    const disburse = read('supabase/functions/xendit-disburse/index.ts');
    expect(disburse.indexOf('payoutAvailable(settingReader')).toBeGreaterThan(0);
    expect(disburse.indexOf('payoutAvailable(settingReader')).toBeLessThan(disburse.indexOf("get('XENDIT_SECRET_KEY')"));
  });
});
