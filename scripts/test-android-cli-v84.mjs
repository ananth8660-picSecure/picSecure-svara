// v8.4 guard: the APK builds from the project folder with commands only (no Android Studio), toolchain outside the repo.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
const root = fileURLToPath(new URL('../', import.meta.url));
const read = p => readFileSync(join(root, p), 'utf8');
const pkg = JSON.parse(read('package.json')).scripts, env = read('scripts/lib/android-env.mjs'), setup = read('scripts/android-sdk-setup.mjs');
assert.equal(pkg['android:sdk'], 'node scripts/android-sdk-setup.mjs');
assert.match(pkg['android:debug-apk'], /^node scripts\/android-sdk-setup\.mjs --check && /, 'fails fast without a toolchain');
assert.match(pkg['android:release-aab'], /--check && /);
assert.equal(pkg['android:install'], 'node scripts/install-apk.mjs');
assert.match(env, /join\(homedir\(\), '\.svara'\)/, 'toolchain in ~/.svara, never in the project');
assert.match(env, /'platforms;android-35', 'build-tools;35\.0\.0'/);
assert.match(setup, /dl\.google\.com\/android\/repository/); assert.match(setup, /aka\.ms\/download-jdk\/microsoft-jdk-21/);
assert.match(setup, /'--licenses'\], 'y\\n'\.repeat\(40\)/);
for (const f of ['scripts/build-debug-apk.mjs', 'scripts/build-release-aab.mjs']) assert.match(read(f), /androidEnv\(\)/, f + ' builds with the toolchain env');
assert.match(read('.gitignore'), /local\.properties|android\//, 'local SDK path is not committed');
const r = spawnSync(process.execPath, [join(root, 'scripts/android-sdk-setup.mjs'), '--check'], { env: { ...process.env, HOME: '/nonexistent', USERPROFILE: 'C:\\nonexistent', ANDROID_HOME: '', ANDROID_SDK_ROOT: '' }, encoding: 'utf8' });
assert.equal(r.status, 1); assert.match(r.stderr, /npm run android:sdk/);
// `npx cap sync` must be able to read the plugin's package: the Capacitor registration is Java (plain package line),
// the Kotlin implementation (package `in`.… — `in` is a Kotlin keyword) carries no @CapacitorPlugin.
const { readdirSync, statSync } = await import('node:fs');
const walk = d => readdirSync(d).flatMap(f => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; });
const classRegex = /^@(?:CapacitorPlugin|NativePlugin)[\s\S]+?class ([\w]+)/gm, packageRegex = /^package ([\w.]+);?$/gm;
const found = [];
for (const f of walk(join(root, 'packages/svara-voice/android/src/main')).filter(f => /\.(java|kt)$/.test(f))) {
  const s = readFileSync(f, 'utf8'); classRegex.lastIndex = 0; const c = classRegex.exec(s); if (!c) continue;
  packageRegex.lastIndex = 0; const p = packageRegex.exec(s.substring(0, c.index));
  assert.ok(p, 'Capacitor CLI cannot parse the package of ' + f); found.push(p[1] + '.' + c[1]);
}
assert.deepEqual(found, ['in.picsecure.svara.voice.SvaraVoiceCapacitorPlugin']);
assert.match(read('packages/svara-voice/android/src/main/java/in/picsecure/svara/voice/SvaraVoicePlugin.kt'), /^open class SvaraVoicePlugin : Plugin\(\)/m);
assert.match(setup, /sdk\(\['--licenses'\], 'y\\n'\.repeat\(40\), true\)/, 'licence texts not dumped on screen');
// The wake service lives in the voice plugin's manifest (merged at build); the preflight must look there.
const pre = read('scripts/android-build-preflight.mjs');
assert.doesNotMatch(pre, /\['SvaraWakeService',/, 'app manifest never contains the plugin service');
assert.match(pre, /in\.picsecure\.svara\.voice\.SvaraWakeService/);
assert.match(read('packages/svara-voice/android/src/main/AndroidManifest.xml'), /android:name="in\.picsecure\.svara\.voice\.SvaraWakeService"/);
// Gradle compiles the plugin against the real Capacitor, whose getActivity() returns AppCompatActivity: the plugin
// must declare AppCompat itself (Capacitor does not export it). Same for anything else the Kotlin code imports.
const pluginGradle = read('packages/svara-voice/android/build.gradle');
const pluginKt = readdirSync(join(root, 'packages/svara-voice/android/src/main/java/in/picsecure/svara/voice')).filter(f => f.endsWith('.kt')).map(f => read('packages/svara-voice/android/src/main/java/in/picsecure/svara/voice/' + f)).join('\n');
if (/\bactivity\b/.test(pluginKt)) assert.match(pluginGradle, /androidx\.appcompat:appcompat:/, 'plugin uses activity → needs AppCompat');
for (const [imp, dep] of [['androidx.activity', 'androidx.activity:activity:'], ['androidx.core', 'androidx.core:core:'], ['org.vosk', 'com.alphacephei:vosk-android:']])
  if (pluginKt.includes('import ' + imp)) assert.ok(pluginGradle.includes(dep), `plugin imports ${imp} → build.gradle must declare ${dep}`);
console.log('PASS v8.4 Android from the command line: npm run android:sdk → android:apk → android:install');
