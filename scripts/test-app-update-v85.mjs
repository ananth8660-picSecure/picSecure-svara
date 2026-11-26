// v8.5 guard: one command updates installed phones — web changes as live bundles, native changes as a full APK that
// the app offers ("New version — Update"), downloads (SHA-256 + same signing key + newer checked) and hands to
// Android's installer. Never for Play installs; never without the user's taps.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { runProbe } from './lib/ts-probe.mjs';
const root = fileURLToPath(new URL('../', import.meta.url));
const read = p => readFileSync(join(root, p), 'utf8');
const kt = read('android-native/kotlin/SvaraAppUpdater.kt');
const svc = read('src/app/core/update.service.ts');

assert.match(kt, /if \(got != sha256\) throw UpdateError\("BAD_CHECKSUM"/, 'download checked against the signed SHA-256');
assert.match(kt, /if \(done > size\) throw UpdateError\("BAD_SIZE"/, 'no oversized downloads');
assert.match(kt, /if \(!url\.startsWith\("https:\/\/"\)\)/); assert.match(kt, /instanceFollowRedirects = false/);
assert.match(kt, /archive\.packageName != ctx\.packageName/); assert.match(kt, /newCode <= installedVersionCode\(ctx\)/);
assert.match(kt, /"SIGNATURE_MISMATCH"/, 'same signing key as the installed app');
assert.match(kt, /installer == "com\.android\.vending"/, 'never for Play installs');
assert.match(kt, /FileProvider\.getUriForFile\(ctx, ctx\.packageName \+ "\.fileprovider", apk\)/);
assert.match(read('android-native/kotlin/SvaraAndroidPlugin.kt'), /@PluginMethod fun installAppUpdate/);
assert.match(read('scripts/install-android-bridge.mjs'), /'SvaraAppUpdater\.kt'/);
assert.match(read('scripts/install-android-bridge.mjs'), /addPermission\('REQUEST_INSTALL_PACKAGES'\)/);
assert.match(read('scripts/build-release-aab.mjs'), /REQUEST_INSTALL_PACKAGES/, 'Play bundles cannot install APKs');
assert.match(read('scripts/release-signing.mjs'), /debug \{ \$\{DEBUG_MARK\}/, 'test builds share the upload key, so updates install over them');
assert.match(read('scripts/build-debug-apk.mjs'), /patchGradle\(resolve\(android,'app\/build\.gradle'\)\)/);
const live = read('scripts/live-update.mjs');
assert.match(live, /assembleRelease/); assert.match(live, /apk: apkRecord/);
assert.match(svc, /if \(apk && st\?\.supported\)/); assert.match(svc, /await AppUpdate\.installAppUpdate\(\)/);
assert.match(svc, /openInstallPermission/); assert.match(read('src/app/app.component.ts'), /update\.showApkBanner\(\)/);

const probe = `
import { usableApk } from ${JSON.stringify(pathToFileURL(join(root, 'src/app/core/update-verify.ts')).href)};
let bad = 0; const eq = (a, b, m) => { if (JSON.stringify(a) !== JSON.stringify(b)) { console.error('MISMATCH', m, JSON.stringify(a)); bad++; } };
const base = { app: 'in.picsecure.svara', version: '8.5.2', native: ['8.5.2'], url: 'https://u.web.app/android/bundles/svara-8.5.2.zip', sha256: 'a'.repeat(64), size: 1, notes: { en: '', te: '', hi: '' }, released: '', signature: '' };
const apk = { version: '8.5.2', url: 'https://u.web.app/android/apk/svara-8.5.2.apk', sha256: 'b'.repeat(64), size: 150e6 };
eq(usableApk({ ...base, apk }, 'https://u.web.app', '8.5.0')?.version, '8.5.2', 'newer APK offered');
eq(usableApk({ ...base, apk }, 'https://u.web.app', '8.5.2'), null, 'same version not offered');
eq(usableApk({ ...base, apk: { ...apk, url: 'https://evil.example/x.apk' } }, 'https://u.web.app', '8.5.0'), null, 'other host refused');
eq(usableApk({ ...base, apk: { ...apk, sha256: 'xyz' } }, 'https://u.web.app', '8.5.0'), null, 'bad checksum refused');
eq(usableApk(base, 'https://u.web.app', '8.5.0'), null, 'no APK entry');
if (bad) process.exit(1);`;
const r = runProbe(probe, root);
if (r.status !== 0) console.error(r.stdout, r.stderr);
assert.equal(r.status, 0);
console.log('PASS app updates: one command → web bundle or full APK; in-app "Update" with checksum, same key, newer, Android installer; off for Play');
