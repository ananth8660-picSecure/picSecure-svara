// "Hey Svara" for real: anyone-mode used the Vosk English model, which has no word "Svara" (it decoded "hey [unk]"),
// so it never woke. v8.6: Svara's OWN wake network (WakeNet, native, on the phone; no Google recogniser) decides.
// The answer is a small card over the current screen; "don't listen" makes it quiet until "Hey Svara" again.
// Light theme: dark status-bar icons (they were white on white).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { readFileSync, existsSync, statSync } from 'node:fs';
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const K = 'packages/svara-voice/android/src/main/java/in/picsecure/svara/voice/';
assert.ok(!existsSync(new URL('../' + K + 'WakeAsr.kt', import.meta.url)), 'no Google recogniser for the wake word');
const net = read(K + 'WakeNet.kt');
assert.match(read(K + 'WakeNetAsset.kt'), /context\.assets\.open\(WakeNet\.ASSET\)/);
assert.match(net, /if \(sum \/ th\.steps >= th\.score\) \{ (?:lastAverage = sum \/ th\.steps; )?n = 0; return true \}/, 'average of the last steps must stay high');
assert.match(net, /NORMAL_SCORE = 0\.85f/);
assert.match(net, /else -> Thresholds\(NORMAL_SCORE, 4\)/, 'normal: average of 4 steps');
assert.ok(fs.readdirSync('packages/svara-voice/test/fixtures/wakenet').some(f => /^pos-\d+-alone-/.test(f)), '"Svara" alone is a tested wake phrase');
assert.ok(existsSync(new URL('../packages/svara-voice/test/fixtures/wakenet/neg-savaari.raw', import.meta.url)), 'look-alike "savaari" must stay asleep');
const c = read('packages/svara-voice/android/src/main/cpp/wakenet/wakenet.c');
assert.match(c, /float wakenet_push\(WakeNet \*n, const int16_t \*chunk, int compute\)/);
assert.match(c, /fill every missing embedding of the last 16 steps/, 'skipped silence is filled in when speech starts');
const cm = read('packages/svara-voice/android/src/main/cpp/CMakeLists.txt');
assert.match(cm, /svara_wakenet_jni\.c wakenet\/wakenet\.c/);
assert.match(cm, /-Wl,-z,max-page-size=16384/, '16 KB pages (Android 15+)');
const blob = new URL('../packages/svara-voice/android/src/main/assets/svara-wake.bin', import.meta.url);
assert.ok(existsSync(blob) && statSync(blob).size > 2_000_000, 'wake model shipped in the plugin assets');
assert.equal(readFileSync(blob).readUInt32LE(0), 0x4E575653, 'model blob magic');
const svc = read(K + 'SvaraWakeService.kt');
assert.match(svc, /net\?\.close\(\); net = WakeNetAsset\.open\(this\)/);
assert.match(svc, /if \(profile == null && net == null\) return fail\(SETUP_NEEDED\)/);
// v8.7.4: the network looks around speech or any rise above the room (soft calls, traffic), never in a quiet room.
assert.match(svc, /val look = now - lastSpeechAt < SPEECH_HOLD_MS \|\| now - lastRise < SPEECH_HOLD_MS \|\| charging\s+val score = net\?\.push\(levelled, look\)/, 'network runs only around sound (battery), on the levelled sound');
assert.match(svc, /if \(p == null\) \{\s*\/\/ Anyone: Svara's network decides\.\s*if \(!netWake\) continue/);
assert.match(svc, /decision\.decide\(distance, limit, now\) \{ now - lastNetHigh < NET_RECENT_MS \}/, 'personal: network backs a near miss');
assert.match(svc, /fun anyoneSupported\(context: Context\): Boolean = WakeNetAsset\.available\(context\)/);
assert.doesNotMatch(svc, /SpeechRecognizer|WakeAsr/);
const plugin = read(K + 'SvaraVoicePlugin.kt');
assert.match(plugin, /!SvaraWakeService\.anyoneSupported\(context\)\) \{ call\.reject\([^)]*SvaraWakeService\.SETUP_NEEDED\)/);
assert.match(plugin, /\.put\("anyone", SvaraWakeService\.anyoneSupported\(context\)\)/);
assert.match(read('packages/svara-voice/src/definitions.ts'), /anyone\?: boolean;/);
const wake = read('src/app/core/wake.service.ts');
assert.match(wake, /this\.status\(\)\?\.anyone !== false/);
assert.match(wake, /get needsSetup\(\)/);
const wc = read('src/app/features/wake.component.ts');
assert.match(wc, /code==='SETUP_NEEDED'\)\{[^\n]*await this\.begin\(\);return;\}/, 'toggle goes straight to the 3 recordings');
assert.match(wc, /!this\.wake\.needsSetup\)\?'ready':'off'/);
const app = read('src/app/app.component.ts');
assert.doesNotMatch(app, /navigateByUrl\('\/home'\)\.then\(\(\)=>this\.voice\.answerWake/, 'wake no longer jumps to Home');
assert.match(app, /void this\.voice\.answerWake\(person,background\);/);
assert.match(app, /<svara-wake-popup\/>/);
assert.match(app, /if\(this\.voice\.popup\(\)\)\{this\.voice\.stop\(\);this\.voice\.popup\.set\(false\);return;\}/, 'back closes the card');
assert.match(app, /effect\(\(\)=>\{const light=this\.light\(\);void SystemBars\.setSystemBars\(\{light\}\)/);
const popup = read('src/app/shared/wake-popup.component.ts');
assert.match(popup, /if\(open&&s==='idle'\)this\.timer=setTimeout\(\(\)=>this\.voice\.popup\.set\(false\),this\.prefs\.speakReplies\(\)\?LINGER_MS:LINGER_SILENT_MS\)/, 'closes itself after the answer');
assert.match(popup, /role="dialog" aria-modal="false"/);
assert.match(read('src/app/core/voice.service.ts'), /this\.transcript\.set\(''\);this\.setReply\(ackText\);[\s\S]{0,120}this\.popup\.set\(true\);/);
const css = read('src/styles.scss');
assert.match(css, /\.wake-popup \{[\s\S]{0,400}top: calc\(var\(--safe-top\) \+ (?:10|8)px\)/);
assert.match(css, /prefers-reduced-motion: reduce\) \{ \.wake-popup/);
const nat = read('android-native/kotlin/SvaraAndroidPlugin.kt');
assert.match(nat, /@PluginMethod fun setSystemBars\(call: PluginCall\)/);
assert.match(nat, /APPEARANCE_LIGHT_STATUS_BARS or android\.view\.WindowInsetsController\.APPEARANCE_LIGHT_NAVIGATION_BARS/);
assert.match(nat, /override fun handleOnResume\(\) \{ visible = this; applySystemBars\(\) \}/, 'kept after returning to the app');
const ui = read('src/app/core/ui-text.ts');
for (const k of ['wakeNeedsSetupAndroid', 'popupLabel', 'popupOpen', 'popupClose', 'popupListening', 'popupThinking'])
  assert.equal((ui.match(new RegExp('\\b' + k + ':', 'g')) || []).length, 3, k + ' in EN/TE/HI');
const legal = read('src/app/core/legal-content.ts');
assert.match(read('src/app/core/legal-entity.ts'), /version: '(?:1\.[5-9]|[2-9]\.\d)'/, 'policy notice for the on-device wake check');
assert.match(legal, /Svara’s own wake model, built into the app, which checks the sound in memory on the phone/);
assert.match(legal, /స్వర సొంత వేక్ మోడల్/);
assert.match(legal, /स्वरा का अपना वेक मॉडल/);
assert.doesNotMatch(legal, /Speech Services by Google|on-device speech recognition/);
// Release build: lintVital crashed inside AndroidX lifecycle's lint check (tool bug) and stopped release:live.
const bridge = read('scripts/install-android-bridge.mjs');
assert.match(bridge, /android \{ lint \{ checkReleaseBuilds = false\\n abortOnError = false\\n disable \+= 'NullSafeMutableLiveData' \} \}/);
const voice = read('src/app/core/voice.service.ts');
const quiet = new RegExp(voice.match(/private static readonly QUIET=\/(.*)\/iu;/)[1], 'iu');
for (const t of ["don't listen", 'Stop listening', 'please stop listening', 'vinaku', 'ఆపు', 'मत सुनो', 'be quiet', 'Svara, dont listen'])
  assert.ok(quiet.test(t), 'quiet: ' + t);
for (const t of ['listen to music', 'stop the alarm', 'what is the time']) assert.ok(!quiet.test(t), 'not quiet: ' + t);
assert.match(voice, /if\(VoiceService\.QUIET\.test\([\s\S]{0,80}\)\)\{this\.goQuiet\(\);return;\}/);
assert.match(voice, /private goQuiet\(\)\{[\s\S]{0,200}this\.stop\(\);/, 'quiet stops the conversation; only Hey Svara wakes it again');
console.log('PASS Hey Svara: Svara’s own wake network (anyone), setup fallback, popup card, status-bar icons follow theme');
