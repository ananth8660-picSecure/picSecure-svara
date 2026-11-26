import { existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
const checks = [
  ['npm lockfile', existsSync('package-lock.json'), 'Run npm install with registry access'],
  ['Android Gradle project', existsSync('android/gradlew') || existsSync('android/gradlew.bat'), 'Run npm run android:prepare'],
  ['English Vosk model', existsSync('offline-models/en/am/final.mdl'), 'Restore bundled English model'],
  ['Hindi Vosk model', existsSync('offline-models/hi/am/final.mdl'), 'Restore bundled Hindi model'],
  ['Telugu Vosk model', existsSync('offline-models/te/am/final.mdl'), 'Restore bundled Telugu model'],
  ['Voice ID speaker model', existsSync('offline-models/spk/final.ext.raw') && existsSync('offline-models/spk/SHA256SUMS'), 'Restore offline-models/spk (vosk-model-spk-0.4)'],
  ['Debug APK', existsSync('android/app/build/outputs/apk/debug/app-debug.apk'), 'Run npm run android:debug-apk']
];
const sdk = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT;
checks.push(['Android SDK configured', Boolean(sdk && existsSync(sdk)), 'Set ANDROID_HOME to your Android SDK directory']);
const adb = spawnSync('adb', ['devices'], {encoding:'utf8',timeout:5000});
checks.push(['ADB available', !adb.error && adb.status === 0, 'Install Android platform-tools']);
// Legal publisher details: shown in the Privacy Policy and Terms (src/app/core/legal-entity.ts).
const legal = (await import('node:fs')).readFileSync('src/app/core/legal-entity.ts', 'utf8');
checks.push(['Legal: registered address', !/registeredAddress: ''/.test(legal), 'Add your registered postal address in src/app/core/legal-entity.ts and have the legal text reviewed by a lawyer']);
// Google Play needs a signed bundle: upload key created by npm run android:keystore (kept outside the project).
const { readProps, propsPath } = await import('./release-signing.mjs');
checks.push(['Play upload key', Boolean(readProps()), `Run npm run android:keystore (expected at ${propsPath()})`]);
// Live updates are optional: ship app changes without reinstalling (npm run live:init, then npm run release:live).
const live = JSON.parse((await import('node:fs')).readFileSync('live-update.config.json', 'utf8'));
const liveReady = Boolean(live.baseUrl && live.publicKey && (live.deploy?.type === 'command' ? live.deploy.command : live.deploy?.project));
console.log(`${liveReady ? 'PASS' : 'OPTIONAL'} Live updates configured${liveReady ? '' : ' — npm run live:init -- --project <firebase-project-id> --site <hosting-site> (before the build you publish)'}`);
for (const [name, ok, hint] of checks) console.log(`${ok?'PASS':'BLOCKED'} ${name}${ok?'':` — ${hint}`}`);
const blocked = checks.filter(c=>!c[1]);
console.log(`\n${checks.length-blocked.length}/${checks.length} release prerequisites present`);
if(blocked.length) process.exitCode=1;
