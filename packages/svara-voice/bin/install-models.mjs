#!/usr/bin/env node
// Copy licensed, already-extracted Vosk models into a Capacitor Android app:
//   npx svara-install-models --en ./vosk-model-small-en-in-0.4 --te ./vosk-model-small-te-0.42 --spk ./vosk-model-spk-0.4 [--app ./android]
// No network access. Each model is validated, staged, then swapped in, so a failed copy never replaces a working one.
import { cpSync, existsSync, mkdirSync, readdirSync, renameSync, rmSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';

const args = Object.fromEntries(process.argv.slice(2).reduce((acc, a, i, all) => (a.startsWith('--') ? [...acc, [a.slice(2), all[i + 1]]] : acc), []));
const app = resolve(args.app || 'android');
const assets = join(app, 'app', 'src', 'main', 'assets', 'vosk-models');
const REQUIRED = { lang: ['am/final.mdl', 'conf/model.conf'], spk: ['mfcc.conf', 'final.ext.raw', 'mean.vec', 'transform.mat'] };
const size = p => statSync(p).isDirectory() ? readdirSync(p).reduce((n, f) => n + size(join(p, f)), 0) : statSync(p).size;

if (!existsSync(join(app, 'app', 'src', 'main'))) { console.error(`Android project not found at ${app}. Run "npx cap add android" first or pass --app.`); process.exit(1); }
const jobs = ['en', 'te', 'hi', 'spk'].filter(k => args[k]);
if (!jobs.length) { console.error('Nothing to install. Pass --en/--te/--hi <dir> and/or --spk <dir>.'); process.exit(1); }
let total = 0;
for (const code of jobs) {
  const src = resolve(args[code]);
  const need = code === 'spk' ? REQUIRED.spk : REQUIRED.lang;
  const missing = need.filter(f => !existsSync(join(src, f)));
  if (missing.length) { console.error(`${code}: ${src} is not a valid ${code === 'spk' ? 'speaker' : 'language'} model (missing ${missing.join(', ')}).`); process.exit(1); }
  mkdirSync(assets, { recursive: true });
  const staging = join(assets, `${code}.installing`), dest = join(assets, code);
  rmSync(staging, { recursive: true, force: true });
  cpSync(src, staging, { recursive: true, dereference: false, filter: p => !/\.(zip|tar|gz)$/i.test(p) });
  if (need.some(f => !existsSync(join(staging, f)))) { rmSync(staging, { recursive: true, force: true }); console.error(`${code}: copy incomplete; nothing changed.`); process.exit(1); }
  rmSync(dest, { recursive: true, force: true });
  renameSync(staging, dest);
  const mb = size(dest) / 1048576; total += mb;
  console.log(`${code}: installed (${mb.toFixed(1)} MB)`);
}
console.log(`Done. ${total.toFixed(1)} MB added to the APK assets.`);
if (total > 150) console.warn('Warning: Play limits the base download to 200 MB. Ship large language packs with Play Asset Delivery or as an in-app download.');
