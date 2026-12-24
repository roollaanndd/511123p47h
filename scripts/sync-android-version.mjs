#!/usr/bin/env node
// Keep android/app/build.gradle, the iOS Xcode project AND package.json in
// step with src/version.ts.
//
// Why: the Android versionName sat at "1.0.1" while the app shipped 2.5.11 —
// twenty-odd releases of drift. A Play Store upload carrying the wrong version
// cannot be correlated with a crash report, a changelog entry, or a bug a user
// reports by version, and nothing in the build surfaced the mismatch.
// package.json had its own drift (still "2.7.17" while the app shipped 2.8.6),
// so it is synced here too — one APP_VERSION, three files, zero drift.
//
// versionName mirrors APP_VERSION exactly.
//
// versionCode is DERIVED from APP_VERSION (v2.25 store-readiness fix):
//   major * 1_000_000 + minor * 1_000 + patch   →   2.24.0 = 2024000
// The old rule ("current code + 1 whenever the name drifts") ran only inside
// CI and was never committed, so every CI build started from the same stale
// file and produced the SAME versionCode (89) for every release. Play rejects
// a second upload with a versionCode it has already seen, so the second store
// release would have failed. A derived code is identical on every machine for
// the same version, always grows when APP_VERSION grows, and never needs a
// commit back from CI. It is never lowered: if the file already holds a
// larger code (a manual bump), that one is kept.
//
// iOS (v2.67.0): MARKETING_VERSION mirrors APP_VERSION and
// CURRENT_PROJECT_VERSION (the build number App Store Connect requires to grow)
// uses the same derived code as Android, in both build configurations of
// ios/App/App.xcodeproj/project.pbxproj.
//
//   node scripts/sync-android-version.mjs          # apply
//   node scripts/sync-android-version.mjs --check  # fail if out of step (CI)

import { readFileSync, writeFileSync } from 'node:fs';

const GRADLE = 'android/app/build.gradle';
const VERSION_TS = 'src/version.ts';
const PACKAGE_JSON = 'package.json';
const PBXPROJ = 'ios/App/App.xcodeproj/project.pbxproj';
const checkOnly = process.argv.includes('--check');

/** Play's hard ceiling for versionCode. */
const MAX_VERSION_CODE = 2_100_000_000;

export function versionCodeFor(version) {
  const m = /^(\d+)\.(\d+)\.(\d+)$/.exec(version);
  if (!m) throw new Error(`APP_VERSION "${version}" bukan format x.y.z`);
  const [major, minor, patch] = m.slice(1).map(Number);
  if (minor > 999 || patch > 999) {
    throw new Error(`APP_VERSION "${version}": minor/patch maksimal 999 untuk versionCode`);
  }
  const code = major * 1_000_000 + minor * 1_000 + patch;
  if (code > MAX_VERSION_CODE) throw new Error(`versionCode ${code} melebihi batas Play`);
  return code;
}

const appVersion = readFileSync(VERSION_TS, 'utf8').match(
  /APP_VERSION\s*=\s*['"]([^'"]+)['"]/,
)?.[1];
if (!appVersion) {
  console.error(`✗ APP_VERSION tidak ditemukan di ${VERSION_TS}`);
  process.exit(1);
}

const gradle = readFileSync(GRADLE, 'utf8');
const nameMatch = gradle.match(/versionName\s+"([^"]+)"/);
const codeMatch = gradle.match(/versionCode\s+(\d+)/);
if (!nameMatch || !codeMatch) {
  console.error(`✗ versionName/versionCode tidak ditemukan di ${GRADLE}`);
  process.exit(1);
}

const pkg = JSON.parse(readFileSync(PACKAGE_JSON, 'utf8'));
const currentName = nameMatch[1];
const currentCode = Number(codeMatch[1]);
const derivedCode = versionCodeFor(appVersion);
const targetCode = Math.max(currentCode, derivedCode);
const oldPkgVersion = pkg.version;

let pbx = null;
try {
  pbx = readFileSync(PBXPROJ, 'utf8');
} catch {
  pbx = null; // no iOS project in this checkout
}
const pbxMarketing = pbx ? [...pbx.matchAll(/MARKETING_VERSION = ([^;]+);/g)].map(m => m[1]) : [];
const pbxBuild = pbx ? [...pbx.matchAll(/CURRENT_PROJECT_VERSION = ([^;]+);/g)].map(m => Number(m[1])) : [];
if (pbx && (pbxMarketing.length === 0 || pbxBuild.length === 0)) {
  console.error(`✗ MARKETING_VERSION/CURRENT_PROJECT_VERSION tidak ditemukan di ${PBXPROJ}`);
  process.exit(1);
}
const iosTargetBuild = Math.max(derivedCode, ...pbxBuild.filter(Number.isFinite));

const drifts = [];
if (currentName !== appVersion) drifts.push(`${GRADLE} versionName "${currentName}"`);
if (currentCode !== targetCode) drifts.push(`${GRADLE} versionCode ${currentCode} (harusnya ${targetCode})`);
if (oldPkgVersion !== appVersion) drifts.push(`${PACKAGE_JSON} "${oldPkgVersion}"`);
if (pbx && pbxMarketing.some(v => v !== appVersion)) drifts.push(`${PBXPROJ} MARKETING_VERSION ${pbxMarketing.join('/')}`);
if (pbx && pbxBuild.some(v => v !== iosTargetBuild)) {
  drifts.push(`${PBXPROJ} CURRENT_PROJECT_VERSION ${pbxBuild.join('/')} (harusnya ${iosTargetBuild})`);
}

if (drifts.length === 0) {
  console.log(`✓ Semua sumber versi selaras: ${appVersion} (versionCode ${currentCode}${pbx ? `, build iOS ${iosTargetBuild}` : ''})`);
  process.exit(0);
}

if (checkOnly) {
  console.error(
    `✗ Versi melenceng dari ${VERSION_TS} "${appVersion}":\n` +
    drifts.map(d => `  - ${d}`).join('\n') +
    `\n  Jalankan: node scripts/sync-android-version.mjs`,
  );
  process.exit(1);
}

if (currentName !== appVersion || currentCode !== targetCode) {
  const updated = gradle
    .replace(/versionName\s+"[^"]+"/, `versionName "${appVersion}"`)
    .replace(/versionCode\s+\d+/, `versionCode ${targetCode}`);
  writeFileSync(GRADLE, updated);
  console.log(
    `✓ Versi Android disinkronkan: ${currentName} → ${appVersion} ` +
    `(versionCode ${currentCode} → ${targetCode})`,
  );
}

if (pbx && (pbxMarketing.some(v => v !== appVersion) || pbxBuild.some(v => v !== iosTargetBuild))) {
  const updated = pbx
    .replace(/MARKETING_VERSION = [^;]+;/g, `MARKETING_VERSION = ${appVersion};`)
    .replace(/CURRENT_PROJECT_VERSION = [^;]+;/g, `CURRENT_PROJECT_VERSION = ${iosTargetBuild};`);
  writeFileSync(PBXPROJ, updated);
  console.log(`✓ Versi iOS disinkronkan: ${appVersion} (build ${iosTargetBuild})`);
}

if (oldPkgVersion !== appVersion) {
  pkg.version = appVersion;
  writeFileSync(PACKAGE_JSON, JSON.stringify(pkg, null, 2) + '\n');
  console.log(`✓ package.json disinkronkan: ${oldPkgVersion} → ${appVersion}`);
}
