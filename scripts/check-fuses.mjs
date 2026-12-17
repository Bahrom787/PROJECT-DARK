#!/usr/bin/env node
/**
 * Checks the Electron fuses of every packaged app under release/ (Windows .exe in
 * win-*-unpacked, macOS .app bundles, Linux linux-*-unpacked) against electron-builder.yml.
 * Run after `electron-builder`; exits with 1 if a fuse is not as expected or no app is found.
 * Uses the @electron/fuses CLI that electron-builder already installs. It is run with this Node
 * and no shell, so a path with spaces ("Aether Browser.exe") reaches it as one argument.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

const require = createRequire(import.meta.url);
const pkg = require.resolve('@electron/fuses/package.json');
const fusesCli = join(dirname(pkg), require(pkg).bin['electron-fuses']);

const EXPECTED = {
  RunAsNode: 'Disabled',
  EnableCookieEncryption: 'Enabled',
  EnableNodeOptionsEnvironmentVariable: 'Disabled',
  EnableNodeCliInspectArguments: 'Disabled',
  EnableEmbeddedAsarIntegrityValidation: 'Enabled',
  OnlyLoadAppFromAsar: 'Enabled',
};

const root = process.argv[2] ?? 'release';
const apps = [];
const walk = (dir, depth) => {
  if (depth > 3 || !existsSync(dir)) return;
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (!statSync(path).isDirectory()) continue;
    if (name.endsWith('.app')) apps.push(path);
    else if (/^(win|linux)-.*unpacked$/.test(name)) {
      const exe = readdirSync(path).find((f) => f.endsWith('.exe')) ?? readdirSync(path).find((f) => f === 'aether-browser');
      if (exe) apps.push(join(path, exe));
    } else walk(path, depth + 1);
  }
};
walk(root, 0);
if (!apps.length) {
  console.error(`No packaged app found under ${root}/`);
  process.exit(1);
}

let failed = false;
for (const app of apps) {
  const out = execFileSync(process.execPath, [fusesCli, 'read', '--app', app], { encoding: 'utf8' });
  for (const [fuse, want] of Object.entries(EXPECTED)) {
    const got = new RegExp(`${fuse} is (Enabled|Disabled)`).exec(out)?.[1] ?? 'missing';
    if (got !== want) {
      console.error(`${app}: ${fuse} is ${got}, expected ${want}`);
      failed = true;
    }
  }
  console.warn(`${app}: fuses checked`);
}
process.exit(failed ? 1 : 0);
