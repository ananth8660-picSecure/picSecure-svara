// Google Play release bundle: prepare (web build, sync, branding, hash-verified models), move models into the
// install-time asset pack, then a signed bundleRelease (upload key from npm run android:keystore).
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { patchGradle, propsPath, readProps } from './release-signing.mjs';
import { androidEnv, androidHome } from './lib/android-env.mjs';
import { setListener } from './lib/notification-listener.mjs';
const win = process.platform === 'win32';
const env = androidEnv();
const run = (cmd, args, cwd, shell = false) => { const r = spawnSync(cmd, args, { cwd, stdio: 'inherit', shell, env }); if (r.error) console.error(r.error.message); if (r.error || r.status !== 0) process.exit(r.status || 1); };
// Play rejects unsigned bundles: stop before the long build if the upload key is not set up.
if (!androidHome()) { console.error('✖ Android SDK not found. Run once: npm run android:sdk   (no Android Studio needed)'); process.exit(1); }
if (!readProps()) { console.error(`✖ No upload key (${propsPath()}). Run: npm run android:keystore`); process.exit(1); }
run(process.execPath, ['scripts/prepare-android.mjs']);
run(process.execPath, ['scripts/configure-play-asset-pack.mjs']);
const android = resolve('android');
if (patchGradle(resolve(android, 'app/build.gradle'))) console.log('Release signing added to android/app/build.gradle');
// Google Play updates the app itself: a Play bundle must not be able to install APKs (Play policy).
const manifestPath = resolve(android, 'app/src/main/AndroidManifest.xml');
// Play installs are not sideloads: the Play build keeps notification reading (declared in the Play Console).
setListener(manifestPath, true);
writeFileSync(manifestPath, readFileSync(manifestPath, 'utf8').replace(/\s*<uses-permission android:name="android\.permission\.REQUEST_INSTALL_PACKAGES"\s*\/>/g, ''));
const wrapper = resolve(android, win ? 'gradlew.bat' : 'gradlew');
if (!existsSync(wrapper)) { console.error('Missing Gradle wrapper'); process.exit(1); }
// Windows: gradlew.bat needs a shell on Node 22 (CVE-2024-27980); path quoted for spaces.
if (win) run(`"${wrapper}"`, ['bundleRelease', '--stacktrace'], android, true);
else run('sh', [wrapper, 'bundleRelease', '--stacktrace'], android);
const aab = resolve(android, 'app/build/outputs/bundle/release/app-release.aab');
if (!existsSync(aab)) { console.error('Gradle returned success but the bundle is missing'); process.exit(1); }
// Confirm the bundle really is signed (jarsigner ships with the JDK).
const v = spawnSync('jarsigner', ['-verify', aab], { encoding: 'utf8', env });
if (!v.error && !/jar verified/.test(v.stdout)) { console.error('✖ The bundle is not signed:', v.stdout || v.stderr); process.exit(1); }
console.log('Built (signed):', aab);
