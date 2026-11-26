// Regressions from a real phone test: (1) shared APKs showed "App not installed" (Play Protect blocks sideloads that
// declare a notification listener); (2) "Allow microphone" did nothing in onboarding; (3) "Hey Svara" gave no hint
// that it needs setup; (4) every phone said "Could not check for updates" (manifest fetch blocked by CORS).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { withListener } from './lib/notification-listener.mjs';
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

// 1. Listener in/out of the manifest
const base = '<manifest><application>\n        <activity android:name=".MainActivity"></activity>\n    </application></manifest>';
const withL = withListener(base, true);
assert.match(withL, /SvaraNotificationListener[\s\S]*BIND_NOTIFICATION_LISTENER_SERVICE/);
assert.equal(withListener(withL, true), withL, 'idempotent add');
const without = withListener(withL, false);
assert.doesNotMatch(without, /SvaraNotificationListener|BIND_NOTIFICATION_LISTENER_SERVICE/, 'removed for sideload APKs');
assert.match(without, /MainActivity[\s\S]*<\/application>/, 'rest of the manifest intact');
assert.match(read('scripts/build-debug-apk.mjs'), /setListener\(resolve\(android,'app\/src\/main\/AndroidManifest\.xml'\),opts\.notifications\)/, 'android:apk drops it unless --notifications');
assert.match(read('scripts/live-update.mjs'), /setListener\([^)]*AndroidManifest\.xml'\), flag\('--notifications'\) \|\| lastChoice\(android\)\)/, 'release:live follows the last APK build');
assert.match(read('scripts/build-debug-apk.mjs'), /rememberChoice\(android,opts\.notifications\)/, 'android:apk remembers the choice');
assert.match(read('scripts/build-release-aab.mjs'), /setListener\(manifestPath, true\)/, 'Play build keeps it');
assert.match(read('scripts/install-android-bridge.mjs'), /xml=withListener\(xml,true\)/);
const plugin = read('android-native/kotlin/SvaraAndroidPlugin.kt');
assert.match(plugin, /fun listenerInBuild\(\)[\s\S]{0,200}getServiceInfo/, 'native knows when the feature is not in this build');
assert.equal((plugin.match(/if \(!listenerInBuild\(\)\) \{ call\.resolve\(JSObject\(\)\.put\("access", false\)\.put\("available", false\)/g) || []).length, 3); // summary, read, clear
const voice = read('src/app/core/voice.service.ts');
assert.equal((voice.match(/if\(r\.available===false\)return dc\('playOnly',lang\);/g) || []).length, 3, 'clear answer instead of an empty settings screen');
assert.match(read('src/app/core/device-control.ts'), /playOnly: \{ en: [^}]*te: [^}]*hi: /);

// 2. Onboarding microphone
const ob = read('src/app/features/onboarding.component.ts');
assert.doesNotMatch(ob, /navigator\.mediaDevices/, 'no WebView prompt on Android');
assert.match(ob, /SvaraVoice\.requestPermissions\(\{permissions:\['microphone'\]\}\)/);
assert.match(ob, /p\.microphone==='granted'\)\{this\.micState\.set\('granted'\);setTimeout\(\(\)=>\{if\(this\.step\(\)===3\)this\.next\(\);\},700\)/, 'Allow moves on by itself');
assert.match(ob, /'blocked'[\s\S]*openWakeSettings\(\{panel:'microphone'\}\)/, '"Don\'t ask again" → settings');
assert.match(ob, /SvaraVoice\.checkPermissions\(\)/, 'already allowed → Continue');
const defs = read('packages/svara-voice/src/definitions.ts');
assert.match(defs, /requestPermissions\(options\?: \{ permissions\?: \('microphone' \| 'notifications'\)\[\] \}\): Promise<VoicePermissions>/);
assert.match(read('packages/svara-voice/src/web.ts'), /async requestPermissions\(/);

// 3. "Hey Svara" discoverability
assert.match(ob, /finish\('\/wake-word'\)/, 'onboarding offers Hey Svara setup');
assert.match(read('src/app/features/assistant.component.ts'), /wake\.status\(\)\?\.supported&&!wake\.pref\(\)\.on[\s\S]{0,120}routerLink="\/wake-word"/, 'home links to setup until done');
const ui = read('src/app/core/ui-text.ts');
for (const k of ['micBlocked', 'openMicSettings', 'obHeyHint', 'setUpHeySvara']) assert.equal((ui.match(new RegExp(`\\b${k}:`, 'g')) || []).length, 3, `${k} in EN/TE/HI`);

// 4. Update check
assert.match(read('scripts/live-update.mjs'), /manifest\.json', headers: \[[^\]]*Access-Control-Allow-Origin', value: '\*'/, 'manifest readable from the app WebView');
assert.match(read('src/app/core/update.service.ts'), /res\.status === 404\)[\s\S]{0,120}'upToDate'/, 'nothing published yet is not an error');
console.log('PASS install/onboarding: shareable APKs, working mic step, Hey Svara setup link, update checks');
