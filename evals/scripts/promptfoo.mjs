#!/usr/bin/env node
// Runs the promptfoo CLI with everything that would send data to promptfoo's
// own servers switched off: telemetry, update checks, sharing, and the remote
// red-team generator. Our prompts, fixtures and results stay on this machine
// (or the CI runner) and the model provider (Groq) only.
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const evalsDir = join(dirname(fileURLToPath(import.meta.url)), '..');

const OFF = {
  PROMPTFOO_DISABLE_TELEMETRY: '1',
  PROMPTFOO_DISABLE_UPDATE: '1',
  PROMPTFOO_DISABLE_SHARING: '1',
  PROMPTFOO_DISABLE_REMOTE_GENERATION: '1',
  PROMPTFOO_DISABLE_REDTEAM_REMOTE_GENERATION: '1',
  PROMPTFOO_DISABLE_SHARE_EMAIL_REQUEST: '1',
  // Results go to evals/.promptfoo (gitignored), not the user's home folder.
  PROMPTFOO_CONFIG_DIR: join(evalsDir, '.promptfoo'),
};

const pkgDir = join(evalsDir, 'node_modules', 'promptfoo');
const pkg = JSON.parse(readFileSync(join(pkgDir, 'package.json'), 'utf8'));
const binRel = typeof pkg.bin === 'string' ? pkg.bin : (pkg.bin.promptfoo ?? Object.values(pkg.bin)[0]);

const guard = join(evalsDir, 'scripts', 'no-phone-home.mjs');
const child = spawn(process.execPath, ['--import', guard, '--import', 'tsx', join(pkgDir, binRel), ...process.argv.slice(2)], {
  stdio: 'inherit',
  env: { ...process.env, ...OFF },
});
child.on('exit', (code, signal) => process.exit(signal ? 1 : (code ?? 1)));
