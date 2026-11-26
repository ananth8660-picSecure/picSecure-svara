// "Hey Svara" for anyone without setup (Android), personal recording optional and never stuck, and APKs that install
// on any phone with exact reasons when Android refuses.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const kt = 'packages/svara-voice/android/src/main/java/in/picsecure/svara/voice/';

// Native: no recording needed; personal templates when recorded.
const svc = read(kt + 'SvaraWakeService.kt');
assert.ok(!/return fail\("WAKE_NOT_SET_UP"\)/.test(svc), 'service starts without a recording');
// v8.6: the Vosk grammar can't hear "Svara" (not in the English model); Svara's own wake network decides.
assert.match(svc, /if \(p == null\) \{[\s\S]{0,120}if \(!netWake\) continue/, 'anyone: Svara wake network decides');
assert.match(svc, /speakerAccepted\(models, phrase, p\?\.speakerThreshold(?:, noisy = [^)]*)?\)/, '"Only my voice" still checks Voice ID in anyone mode');
const plugin = read(kt + 'SvaraVoicePlugin.kt');
assert.ok(!/call\.reject\("Set up “Hey Svara” first", "WAKE_NOT_SET_UP"\)/.test(plugin));
assert.match(read(kt + 'WakeMatcher.kt'), /if \(finalTake && group\.size >= need && bestScore > RELAXED_DISTANCE\) return Selection\(group, RELAXED_MAX_THRESHOLD, bestScore, true\)/, 'three takes always finish setup');

// App: on without setup (Android), personal setup is an optional card, home offers "Turn on".
const ws = read('src/app/core/wake.service.ts');
assert.match(ws, /if \(this\.pref\(\)\.on && \(s\?\.setUp \|\| this\.anyoneMode\) && (?:!s\?\.running|\(!s\?\.running \|\| !this\.applied\))\)/);
const wc = read('src/app/features/wake.component.ts');
assert.match(wc, /this\.view\.set\(s\.setUp\|\|\(!this\.wake\.web&&!this\.wake\.desktop&&!this\.wake\.needsSetup\)\?'ready':'off'\)/);
assert.match(wc, /\{\{t\(\)\.wakePersonalTitle\}\}[\s\S]{0,300}\(click\)="begin\(\)">\{\{t\(\)\.wakePersonalSetup\}\}/);
const ui = read('src/app/core/ui-text.ts');
for (const k of ['wakePersonalTitle', 'wakePersonalBody', 'wakePersonalSetup']) assert.equal((ui.match(new RegExp(`\\b${k}:`, 'g')) || []).length, 3, k);
assert.match(ui, /setUpHeySvara: 'Turn on “Hey Svara”'/);

// APK: both CPU types by default, named copy to share, warnings, installer with reasons and fixes.
const b = read('scripts/build-debug-apk.mjs');
assert.match(b, /const abi=opts\.abi==='phone'\?\(phoneAbi\(env\)\|\|'arm64-v8a,armeabi-v7a'\):opts\.abi&&opts\.abi!=='all'\?opts\.abi:'arm64-v8a,armeabi-v7a';/);
assert.match(b, /Svara-\$\{version\}\.apk/);
assert.match(b, /No upload key[\s\S]{0,200}uninstall that first/);
assert.match(b, /Includes notification reading: Play Protect blocks installing this file from WhatsApp\/Files\/browser/);
const inst = await import(new URL('./install-apk.mjs', import.meta.url));
for (const code of ['INSTALL_FAILED_UPDATE_INCOMPATIBLE', 'INSTALL_FAILED_VERSION_DOWNGRADE', 'INSTALL_FAILED_NO_MATCHING_ABIS', 'INSTALL_FAILED_USER_RESTRICTED', 'INSTALL_FAILED_VERIFICATION_FAILURE', 'INSTALL_FAILED_INSUFFICIENT_STORAGE']) assert.ok(inst.REASONS[code], code);
assert.equal(inst.reasonOf('adb: failed to install x: Failure [INSTALL_FAILED_UPDATE_INCOMPATIBLE: Package in.picsecure.svara signatures do not match]'), 'INSTALL_FAILED_UPDATE_INCOMPATIBLE');
const src = read('scripts/install-apk.mjs');
assert.match(src, /why === 'INSTALL_FAILED_VERSION_DOWNGRADE'\) \{ console\.log\(REASONS\[why\]\); r = install\(\['-d'\]\)/, 'downgrade fixed automatically');
assert.match(src, /if \(replace\)[\s\S]{0,200}'uninstall', pkg/, '--replace for a different signing key');
console.log('PASS wake for anyone + optional personal setup that never gets stuck + APKs that install everywhere');
