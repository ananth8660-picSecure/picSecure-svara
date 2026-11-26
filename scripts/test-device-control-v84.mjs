// v8.4 guard: spoken device control — alarm off, call / end call, media, volume, close app, notification announcements.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';
const root = fileURLToPath(new URL('../', import.meta.url));
const read = p => readFileSync(join(root, p), 'utf8');
const plugin = read('android-native/kotlin/SvaraAndroidPlugin.kt'), listener = read('android-native/kotlin/SvaraNotificationListener.kt');
const install = read('scripts/install-android-bridge.mjs'), voice = read('src/app/core/voice.service.ts'), desk = read('desktop/device-control.cjs');

// 1. Android native: each control exists and uses the public, documented API.
for (const m of ['dismissAlarm', 'placeCall', 'endCall', 'findContacts', 'mediaControl', 'setVolume', 'setNotificationAnnouncements', 'readNotification'])
  assert.match(plugin, new RegExp('@PluginMethod fun ' + m + '\\('), m);
assert.match(plugin, /AlarmClock\.ACTION_DISMISS_ALARM/); assert.match(plugin, /AlarmClock\.ACTION_SNOOZE_ALARM/);
assert.match(plugin, /Intent\.ACTION_CALL else Intent\.ACTION_DIAL/, 'direct call only with CALL_PHONE, otherwise the dialer');
assert.match(plugin, /telecom\.endCall\(\)/); assert.match(plugin, /SDK_INT < 28/, 'endCall needs Android 9+');
assert.match(plugin, /dispatchMediaKeyEvent/); assert.match(plugin, /STREAM_MUSIC/);
for (const p of ['CALL_PHONE', 'ANSWER_PHONE_CALLS', 'READ_CONTACTS']) assert.match(install, new RegExp(`addPermission\\('${p}'\\)`), p);
assert.match(install, /SET_ALARM/); assert.match(install, /SvaraNotificationActionReceiver/);
assert.doesNotMatch(install, /addPermission\('(?:READ_SMS|SEND_SMS|READ_CALL_LOG|MODIFY_PHONE_STATE|QUERY_ALL_PACKAGES)'\)|android\.permission\.(?:READ_SMS|SEND_SMS|READ_CALL_LOG|MODIFY_PHONE_STATE|QUERY_ALL_PACKAGES)"/, 'no restricted permissions');
// `in` is a Kotlin keyword: every native file must escape it or the APK does not compile.
for (const f of ['SvaraAndroidPlugin', 'SvaraNotificationListener', 'SvaraInCallService', 'SvaraReminderReceiver', 'SvaraReminderStore', 'SvaraBootReceiver', 'SvaraCallActivity', 'SvaraOfflineSpeechPlugin'])
  assert.match(read(`android-native/kotlin/${f}.kt`), /^package `in`\.picsecure\.svara$/m, f);

// 2. Notifications: announced by sender/app only, text read only after "yes" / "Read aloud", never stored.
assert.match(listener, /onNotificationPosted/); assert.match(listener, /SvaraAndroidPlugin\.announceEnabled/);
assert.match(listener, /sbn\.isOngoing/, 'music/download/ongoing notifications are not announced');
assert.match(listener, /"Read aloud"/); assert.match(listener, /"Stay silent"/);
assert.doesNotMatch(listener, /SharedPreferences|SQLiteDatabase|FileOutputStream|Log\.[dive]\(/);
assert.match(voice, /dc\('newNotification'/); assert.match(voice, /dc\('silent',lang\)\)/, '"no" keeps it silent');

// 3. Confirm first for calls, ending calls and closing apps; then "Anything else?" and listen once for spoken commands.
assert.match(voice, /dc\('confirmCall'/); assert.match(voice, /dc\('confirmEndCall'/); assert.match(voice, /dc\('confirmClose'/);
assert.match(voice, /dc\('anythingElse',lang\)/); assert.match(voice, /listenAgain\(\)/);
assert.match(voice, /if\(android\)\{const name=d\.app[^}]*NativeActions\.closeApp\(\{name\}\)/, 'Android: "close YouTube" really closes it (native closeApp)');
assert.match(voice, /this\.pendingConfirm&&yesNo\(normalize\(text\)\)/, 'a stranger’s "yes" is refused, a short owner "yes" is accepted');

// 4. Windows: media/volume keys, graceful close of a known app only (no /F, no user text on the command line).
assert.match(desk, /keybd_event/); assert.match(desk, /\['\/IM', exe\]/); assert.doesNotMatch(desk, /'\/F'/);
assert.match(desk, /const EXE = \/\^\[A-Za-z0-9 \._-\]\{1,40\}\\\.\(\?:exe\|EXE\)\$\//);
assert.match(read('desktop/main.cjs'), /if \(method === 'deviceControl'\) \{\n    const r = await deviceControl\(options\);/); assert.match(read('desktop/main.cjs'), /\/\^ms-settings:\[a-z-\]\+\$\/\.test\(r\.settingsUri\)/, 'only fixed ms-settings pages');
const { deviceControl } = await import(pathToFileURL(join(root, 'desktop/device-control.cjs')).href);
if (process.platform !== 'win32') assert.deepEqual(await deviceControl({ action: 'pause' }), { done: false, reason: 'unsupported' });
else assert.deepEqual(await deviceControl({ action: 'close-app', exe: 'calc.exe & del' }), { done: false, reason: 'unknown_app' });

// 5. Parser (EN/TE/HI). Needs Node's TypeScript type stripping (22.6+); skipped with a note on older Node.
const probe = `import { parseDeviceCommand as p } from ${JSON.stringify(pathToFileURL(join(root, 'src/app/core/device-control.ts')).href)};
const cases = ${JSON.stringify([
  ['Hey Svara, stop the alarm', { type: 'alarm-off' }], ['అలారం ఆపు', { type: 'alarm-off' }], ['अलार्म बंद करो', { type: 'alarm-off' }],
  ['cut the call', { type: 'end-call' }], ['కాల్ కట్ చేయి', { type: 'end-call' }], ['फोन काटो', { type: 'end-call' }],
  ['call 9848012345', { type: 'call-number', number: '9848012345' }], ['call Ravi', { type: 'call-contact', name: 'ravi' }],
  ['రవి కి కాల్ చేయి', { type: 'call-contact', name: 'రవి' }], ['राहुल को कॉल करो', { type: 'call-contact', name: 'राहुल' }],
  ['pause the video', { type: 'media', action: 'pause' }], ['వీడియో ఆపు', { type: 'media', action: 'pause' }], ['next song', { type: 'media', action: 'next' }],
  ['mute the app', { type: 'volume', action: 'mute' }], ['volume up', { type: 'volume', action: 'up' }], ['set volume to 40', { type: 'volume-set', percent: 40 }],
  ['close whatsapp', { type: 'close-app', app: 'whatsapp' }], ['announce notifications', { type: 'announce', enabled: true }],
  ['stop announcing notifications', { type: 'announce', enabled: false }],
  ['what is the time', null], ['call cut and message 98480 saying busy', null], ['stop', null], ['call the selected contact', null]
])};
let bad = 0; for (const [q, want] of cases) { const got = p(q); if (JSON.stringify(got) !== JSON.stringify(want)) { bad++; console.error('MISMATCH', q, JSON.stringify(got)); } }
process.exit(bad ? 1 : 0);`;
const r = spawnSync(process.execPath, ['--experimental-strip-types', '--no-warnings', '--input-type=module', '-e', probe], { encoding: 'utf8' });
if (/bad option|strip-types/.test(r.stderr || '') && r.status !== 0 && !/MISMATCH/.test(r.stderr)) console.log('  (parser cases skipped: this Node has no TypeScript stripping)');
else { if (r.status !== 0) console.error(r.stderr); assert.equal(r.status, 0, 'device command parser'); }
console.log('PASS v8.4 device control: alarm, calls, media, volume, close app, notification announcements (EN/TE/HI)');
