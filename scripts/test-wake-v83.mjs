// v8.3 guard: "Hey Svara" with the app closed. Visible, user-started, battery-aware, owner-only, nothing recorded.
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../', import.meta.url));
const read = p => readFileSync(join(root, p), 'utf8');
const dir = 'packages/svara-voice/android/src/main/java/in/picsecure/svara/voice/';
const service = read(dir + 'SvaraWakeService.kt'), plugin = read(dir + 'SvaraVoicePlugin.kt'), matcher = read(dir + 'WakeMatcher.kt');
const state = read(dir + 'WakeState.kt'), store = read(dir + 'VoiceprintStore.kt'), text = read(dir + 'WakeText.kt'), models = read(dir + 'VoiceModels.kt');
const manifest = read('packages/svara-voice/android/src/main/AndroidManifest.xml');

// 1. Android rules: visible microphone service, never restarted silently, no hidden start after reboot.
assert.match(manifest, /android:foregroundServiceType="microphone"/);
for (const p of ['FOREGROUND_SERVICE', 'FOREGROUND_SERVICE_MICROPHONE', 'POST_NOTIFICATIONS', 'RECEIVE_BOOT_COMPLETED']) assert.ok(manifest.includes('android.permission.' + p), 'manifest: ' + p);
assert.ok(!manifest.includes('WAKE_LOCK') && !service.includes('PARTIAL_WAKE_LOCK'), 'no wake lock: an active recording keeps itself running');
assert.ok(service.includes('START_NOT_STICKY') && !service.includes('START_STICKY\n'), 'never restarted silently');
assert.match(service, /FOREGROUND_SERVICE_TYPE_MICROPHONE/);
assert.match(service, /START_NOT_ALLOWED/);
assert.ok(!read(dir + 'WakeBootReceiver.kt').includes('startForegroundService'), 'reboot only offers a tap-to-turn-on notification');
assert.match(plugin, /fun startWake\(call: PluginCall\)/);

// 2. Battery: pauses for calls, low battery (with hysteresis), battery saver, other apps and the app's own recording.
for (const s of ['paused_call', 'paused_battery', 'paused_saver', 'paused_mic', 'paused_app', 'isClientSilenced', 'LOW_BATTERY + 5', 'isPowerSaveMode']) assert.ok(service.includes(s), 'service: ' + s);
assert.match(plugin, /WakeState\.pause\(IN_USE\)/);
assert.match(plugin, /finally \{ WakeState\.resume\(IN_USE\) \}/);
assert.match(state, /while \(running && micHeld\)/, 'the app waits until the service has released the microphone');
assert.ok(read(dir + 'WakeSegmenter.kt').includes('only computes an RMS per frame'), 'matcher runs only when someone speaks');

// 3. Owner only: personal phrase templates + Voice ID; the command after waking is Voice ID-checked by the app as before.
assert.match(service, /speakerAccepted/);
assert.match(service, /VoiceprintMath\.cosine\(vp\.centroid, v\.vector\) >= \(phraseThreshold \?: \(vp\.threshold - 0\.0[58]\)\)/);
assert.match(matcher, /subsequenceDtw/);
assert.ok(matcher.includes('power domain before comparing'), 'noise compensation');
assert.match(read('src/app/core/wake.service.ts'), /requireVoiceId: !this\.web/);

// 4. Privacy: audio only in memory; phrase templates sealed per user and deleted with the voice profile.
assert.ok(!/FileOutputStream|MediaRecorder\(/.test(service), 'service never writes audio');
assert.match(store, /fun saveSealed/);
assert.match(store, /"svara\.\$name\.v1:\$userKey"/, 'templates bound to the user via GCM additional data');
assert.match(store, /startsWith\("\$userKey\."\)/, 'deleting Voice ID deletes "Hey Svara" too');
assert.match(plugin, /if \(WakeState\.config\(context\)\?\.userKey == userKey\) stopWakeService\(\)/);

// 5. One shared model: the service and the app lease it, nothing is closed while in use.
assert.match(models, /fun acquire\(code: String\): Model/);
assert.match(models, /fun shared\(context: Context\)/);
assert.ok(!plugin.includes('models.language('), 'plugin leases models');

// 6. Notification text in English, Telugu and Hindi with the same keys.
const keys = block => [...block.matchAll(/Key\.(\w+) to/g)].map(m => m[1]).sort();
const parts = text.split(/private val (?:en|te|hi) = mapOf\(/).slice(1).map(p => p.split('\n    )')[0]);
assert.equal(parts.length, 3);
assert.deepEqual(keys(parts[1]), keys(parts[0])); assert.deepEqual(keys(parts[2]), keys(parts[0]));

// 7. App: setup screen, toggle, auto-resume when the app is opened, "Hey Svara" starts a normal listen.
const nav = read('src/app/core/navigation.ts');
assert.match(nav, /"path": "wake-word", "title": "Hey Svara", "icon": "mic"\}/);
assert.match(read('src/app/app.routes.ts'), /'wake-word': \{ titleKey: 'heySvara'/);
const wakeSvc = read('src/app/core/wake.service.ts');
assert.match(wakeSvc, /consumeWakeLaunch/); assert.match(wakeSvc, /visibilitychange/);
assert.match(read('src/app/app.component.ts'), /this\.wake\.init\(/);
assert.ok(!read('src/app/features/settings.component.ts').includes('soonWake'), 'no longer listed as coming soon');

// 8. The old app-level service is gone and stripped from generated projects.
assert.ok(!existsSync(join(root, 'android-native/kotlin/SvaraWakeService.kt')));
const bridge = read('scripts/install-android-bridge.mjs');
assert.match(bridge, /rmSync\(join\(java,'SvaraWakeService\.kt'\)/);
assert.match(bridge, /SvaraWakeService"\[\^>\]\*\\\/>\/g,''/);
assert.ok(!read('android-native/kotlin/SvaraAndroidPlugin.kt').includes('SvaraWakeService'));

// 9. Matcher fixtures for the JVM tests ship with the plugin.
const fixtures = readdirSync(join(root, 'packages/svara-voice/test/fixtures/wake'));
assert.ok(fixtures.filter(f => f.startsWith('enroll-')).length === 3 && fixtures.some(f => f.startsWith('neg-')) && fixtures.some(f => f.startsWith('pos-')));
assert.match(read('packages/svara-voice/test/run-kotlin-tests.mjs'), /WakeMatcherTest\.kt/);
// 10. v8.4 setup tolerance: an odd take never fails setup (Android + Windows identical).
const engine = read('desktop/voice/engine.cjs'), wakeUi = read('src/app/features/wake.component.ts');
for (const [name, src] of [['android', plugin], ['desktop', engine]]) {
  assert.ok(!/reason["']?\)?\s*[,:(]\s*["']inconsistent/.test(src.slice(src.indexOf('finishWakeEnrollment'))), name + ': wake setup never reports "inconsistent"');
  assert.match(src, /MAX_WAKE_TAKES = 6/, name + ': up to six takes');
  assert.match(src, /one_more/); assert.match(src, /restart/);
}
assert.match(plugin, /WakeMatcher\.select\(templates, WAKE_SAMPLES/); assert.match(engine, /C\.wake\.select\(s\.templates, WAKE_SAMPLES/);
assert.match(matcher, /RELAXED_MAX_THRESHOLD = 0\.155/, 'relaxed profiles stay below the closest negative ("Hey Sahara" 0.178)');
assert.ok(/one_more: 'wakeRetryOneMore'/.test(wakeUi) && /restart: 'wakeRetryRestart'/.test(wakeUi));
console.log('PASS v8.3 "Hey Svara": visible opt-in service, battery pauses, owner-only, in-memory audio, sealed templates, EN/TE/HI');
