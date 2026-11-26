// v8.7.2: the 12 phone-test fixes — notification access in this build, "no notifications" + "clear" follow-up,
// Tirupati / Ongole answered (no false "sorry"), one "Thinking", a small pill under the camera that closes itself,
// "Hey Svara" answered with the app closed (nothing opens), soft and loud calls, apps / play / stop, all languages,
// no extra notifications.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
const root = fileURLToPath(new URL('..', import.meta.url));
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

// --- 1, 2: notification access — the screen says when this install has no notification reading, never a dead "Grant" ---
const msgs = read('src/app/features/messages.component.ts');
assert.match(msgs, /inBuild\(\)===false\?nt\(\)\.statusNotInBuild/, 'pill says "Not in this install"');
assert.match(msgs, /@if\(native&&inBuild\(\)!==false\)\{<div class="button-row">/, 'no Grant button that opens a list without Svara');
assert.match(msgs, /nt\(\)\.notifRestricted/, 'Android 13 "Allow restricted settings" step shown');
assert.match(msgs, /appInfo\(\)\{tap\(\);await this\.device\.settings\('app'\);\}/);
const plugin = read('android-native/kotlin/SvaraAndroidPlugin.kt');
assert.match(plugin, /o\.put\("notificationInBuild", listenerInBuild\(\)\)/);
for (const k of ['statusNotInBuild', 'notifNotInBuild', 'notifRestricted', 'openAppInfo']) assert.match(msgs, new RegExp(`  ${k}: \\{ en: '[^']+', te: '[^']+', hi: '[^']+' \\}`), k + ' in en/te/hi (on this screen only)');
assert.match(read('package.json'), /"android:phone": "npm run android:debug-apk -- --notifications && node scripts\/install-apk\.mjs"/, 'one command: your phone over USB, with notification reading');

// --- 4: "any notifications is there" → notifications; then "clear" means those notifications ---
execFileSync(process.execPath, ['-e', `require('esbuild').buildSync({ entryPoints: ['src/app/core/device-control.ts'], bundle: true, format: 'esm', outfile: 'node_modules/.cache/v872/dc.mjs', platform: 'node', logLevel: 'error' });`], { cwd: root });
const D = await import(pathToFileURL(root + 'node_modules/.cache/v872/dc.mjs').href);
for (const q of ['any notifications is there', 'is there any notifications', 'notifications emaina vachaya', 'ఏమైనా నోటిఫికేషన్లు వచ్చాయా']) assert.equal(D.parseDeviceCommand(q)?.type, 'notifications', q);
const last = { type: 'notifications' };
for (const q of ['clear', 'Clear them', 'clear all', 'clear chey', 'క్లియర్ చేయి', 'అన్నీ తీసేయి', 'हटाओ', 'sab hatao', 'Svara clear']) assert.deepEqual(D.followUpCommand(q, last), { type: 'notifications-clear' }, q);
assert.deepEqual(D.followUpCommand('clear', { type: 'notifications-read', app: 'whatsapp' }), { type: 'notifications-clear', app: 'whatsapp' }, 'WhatsApp ones');
assert.equal(D.followUpCommand('clear', { type: 'media', action: 'pause' }), null, 'only after a notifications question');
assert.equal(D.followUpCommand('clear', null), null);
assert.equal(D.followUpCommand('what is the weather', last), null, 'a new question is a new question');
const voice = read('src/app/core/voice.service.ts');
assert.match(voice, /const recent=this\.lastDevice&&Date\.now\(\)-this\.lastDevice\.at<120000\?this\.lastDevice\.d:null;/);
assert.match(voice, /followUpCommand\(command,recent\)\?\?parseDeviceCommand\(command\)/);
assert.match(voice, /if\(!r\.total\)return dc\('noNotifications',lang\);/, '"No new notifications right now."');
assert.match(D.dc('playOnly', 'te'), /USB/, 'honest reason in Telugu');

// --- 3: Tirupati / Ongole: innocent words never refuse a town (both guards, app and server) ---
for (const f of ['src/app/core/answer-guard.ts', 'cloud/svara-ask/src/guard.js']) {
  const g = read(f);
  assert.match(g, /sex\(\?!\[\\s-\]\*\(\?:ratios\?\|wise/, f + ': "sex ratio" is census data');
  assert.match(g, /naked\(\?!\\s\+eyes\?\)/, f + ': "naked eye"');
  assert.match(g, /'సెక్స్\|శృంగార\\\\s\*\(\?:వీడియో/, f + ': శృంగార only with video/photo (Annamayya\'s శృంగార కీర్తనలు are fine)');
}
const G = await import(pathToFileURL(root + 'cloud/svara-ask/src/guard.js').href);
for (const t of ['Ongole: sex ratio 1015 females per 1000 males', 'అన్నమయ్య శృంగార, ఆధ్యాత్మిక కీర్తనలు', 'visible to the naked eye', 'Tirupati gurinchi chepu', 'ఒంగోలు గురించి చెప్పు']) assert.equal(G.isExplicit(t), false, t);
for (const t of ['sex videos', 'nude photos', 'శృంగార వీడియోలు', 'naked pics']) assert.equal(G.isExplicit(t), true, t);
const core = read('cloud/svara-ask/src/core.js');
assert.match(core, /crimeHowTo\(parsed\.spoken\)\)\)\) return \{ out: \{ blocked: true \}, ttl: HOUR \}/, 'a block is never cached for a week');
assert.match(core, /return \['v(?:2|3)', lang,/, 'old wrong blocks are not served again');

// --- 10: "stop" pauses what plays; "play song" with no music app open starts one ---
assert.match(voice, /mediaControl\(\{action:'pause',onlyIfPlaying:true\}\)/);
assert.match(plugin, /call\.getBoolean\("onlyIfPlaying", false\) == true && !wasPlaying/);
assert.match(plugin, /if \(!started\) started = playSomething\(\)/);
assert.match(voice, /if\(d\.action==='play'&&r\.started===false\)return dc\('noMusicApp',lang\);/);

// --- 7, 9, 10, 11: "Hey Svara" with the app closed is answered natively (no app opening, no "tap" notification) ---
const svc = read('packages/svara-voice/android/src/main/java/in/picsecure/svara/voice/SvaraWakeService.kt');
assert.match(svc, /if \(BackgroundAssistant\.supported\(this\)\) \{ BackgroundAssistant\.start\(this, config\.language, person(?:, quiet = !sure)?\); return \}/);
assert.doesNotMatch(svc, /setContentText\(text\(WakeText\.Key\.READY_TEXT\)\)/, 'the "Svara is ready — tap" notification is gone');
assert.match(svc, /NotificationManager\.IMPORTANCE_MIN/, 'listening notification: minimum (no status-bar icon)');
assert.match(svc, /level\.apply\(chunk, levelled\)[\s\S]{0,200}val score = net\?\.push\(levelled/, 'soft / far and loud calls levelled before the network');
const bg = read('packages/svara-voice/android/src/main/java/in/picsecure/svara/voice/BackgroundAssistant.kt');
assert.match(bg, /const val IDLE_CLOSE_MS = 20_000L/, '12: closes after 20 s without a word');
assert.match(bg, /WakeState\.pause\(PAUSE, 0\)/); assert.match(bg, /WakeState\.resume\(PAUSE\)/);
assert.match(bg, /"com\.google\.android\.tts"/, 'Telugu / Hindi voice for the answer');
assert.match(bg, /OnDeviceListener\.usable\(c, lang\)/, 'on-device recogniser first (noise)');
assert.match(read('packages/svara-voice/test/run-kotlin-tests.mjs'), /NativeCommandsTest\.kt/);
assert.match(read('packages/svara-voice/test/run-kotlin-tests.mjs'), /LevelControlTest\.kt/);
assert.match(read('packages/svara-voice/android/src/main/java/in/picsecure/svara/voice/SvaraVoicePlugin.kt'), /BackgroundAssistant\.saveAskUrl\(context, call\.getString\("askUrl"\)\)/);
assert.match(read('src/app/core/wake.service.ts'), /askUrl: AI_SERVER \|\| undefined/);
assert.match(read('src/app/app.component.ts'), /if\(command\)\{this\.voice\.doRequest\(command\);return;\}/, 'calls / WhatsApp said with the app closed: done at once');

// --- 5, 6, 12: one "Thinking", stage never squeezed, a pill under the camera that closes itself ---
const css = read('src/styles.scss');
assert.match(css, /\.voice-stage \{ position: relative; display: (?:grid; grid-template-columns: minmax\(0, 1fr\)|flex; flex-direction: column; flex-wrap: nowrap; align-items: center); width: 100%;/);
assert.match(css, /\.greeting\.quiet(?:, \.hint\.quiet)? \{ visibility: hidden; \}/);
assert.match(css, /@media \(max-height: 560px\)/, 'keyboard open');
assert.match(read('src/app/features/assistant.component.ts'), /\[class\.quiet\]="voice\.state\(\)==='thinking'&&turns\(\)\.length>0"/);
assert.match(css, /width: max-content; max-width: min\(420px, calc\(100vw - 32px\)\)/, 'pill, not full width');
const pop = read('src/app/shared/wake-popup.component.ts');
assert.match(pop, /export const IDLE_CLOSE_MS = 20000;/);
const wp = read('packages/svara-voice/android/src/main/java/in/picsecure/svara/voice/WakePopup.kt');
assert.match(wp, /gravity = Gravity\.TOP or Gravity\.CENTER_HORIZONTAL; y = statusBar\(c\) \+ dp\(c, 6f\)/, 'top centre, under the camera');
assert.match(wp, /WindowManager\.LayoutParams\.WRAP_CONTENT, WindowManager\.LayoutParams\.WRAP_CONTENT, type,/);
console.log('PASS v8.7.2: phone-test fixes (notifications, follow-ups, towns answered, pill card, app-closed answers, wake levels, media)');
