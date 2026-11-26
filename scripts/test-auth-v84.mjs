// v8.4 guard: when Voice ID can't decide, the owner confirms with fingerprint/screen lock (Android) or the Svara PIN.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../', import.meta.url));
const read = p => readFileSync(join(root, p), 'utf8');
const plugin = read('packages/svara-voice/android/src/main/java/in/picsecure/svara/voice/SvaraVoicePlugin.kt');
const pin = read('src/app/core/app-pin.service.ts'), auth = read('src/app/core/device-auth.service.ts'), voice = read('src/app/core/voice.service.ts');

// 1. Android: system prompt only (Svara never sees the fingerprint or the phone PIN); works from Android 6.
assert.match(plugin, /@PluginMethod fun authenticate\(call: PluginCall\)/);
assert.match(plugin, /BIOMETRIC_WEAK or BiometricManager\.Authenticators\.DEVICE_CREDENTIAL/, 'fingerprint/face or screen lock (API 30+)');
assert.match(plugin, /setDeviceCredentialAllowed\(true\)/, 'API 29');
assert.match(plugin, /createConfirmDeviceCredentialIntent/, 'API 23–28');
assert.match(plugin, /isDeviceSecure/, 'no screen lock → not_secure, so the app falls back to the PIN');
assert.match(read('packages/svara-voice/android/build.gradle'), /androidx\.activity:activity/);
assert.match(read('packages/svara-voice/src/definitions.ts'), /authenticate\(options: \{ reason: string \}\)/);

// 2. Svara PIN: only a salted PBKDF2 hash inside the encrypted vault; constant-time compare; lockout survives restarts.
assert.match(pin, /ITERATIONS = 310_000/); assert.match(pin, /name: 'PBKDF2', hash: 'SHA-256'/);
assert.match(pin, /getRandomValues\(new Uint8Array\(16\)\)/);
assert.match(pin, /diff \|= a\[i\] \^ b\[i\]/, 'constant-time comparison');
assert.match(pin, /MAX_FAILURES = 5/); assert.match(pin, /LOCK_MS = 5 \* 60_000/);
assert.match(pin, /core\.vault\(\)\)\.set\(KEY/, 'stored in the per-user encrypted vault');
assert.ok(!/localStorage/.test(pin), 'never in localStorage');
assert.ok(!/pin\s*:\s*pin\b|\bpin\b\s*}\s*\)/.test(pin.slice(pin.indexOf('async set('), pin.indexOf('async remove'))), 'the PIN itself is never saved');
const problem = new Function(pin.match(/export function pinProblem[\s\S]*?\n\}/)[0].replace('export function pinProblem(pin: string): \'format\' | \'weak\' | null', 'return function(pin)').replace(/const d = \[\.\.\.pin\]\.map\(Number\);/, 'const d=[...pin].map(Number);'))();
for (const [p, want] of [['1234', 'weak'], ['9876', 'weak'], ['0000', 'weak'], ['12', 'format'], ['12a4', 'format'], ['123456789', 'format'], ['4826', null], ['135790', null]]) assert.equal(problem(p), want, p);

// 3. Spoken commands: a voice that doesn't match, is too short, or is locked out gets a device check, then runs.
assert.match(voice, /void this\.confirmOwner\(text,'notRecognised'\)/);
assert.match(voice, /void this\.confirmOwner\(text,'locked'\)/);
assert.match(voice, /void this\.confirmOwner\(text,'sayAgainLonger'\)/);
assert.match(voice, /if\(await this\.auth\.authenticate\(\)\)\{this\.voiceFailures=0;this\.voiceLockedUntil=0;this\.voiceTurn=true;this\.handle\(text\);return;\}/);
assert.match(auth, /if \(r\.reason === 'cancelled'\) return false;/, 'cancelling the fingerprint prompt runs nothing');
assert.match(read('src/app/core/svara-core.service.ts'), /security: \{ authenticate: reason => this\.authHook/, 'SDK skills use the same check');
assert.match(read('src/app/app.component.ts'), /class="dialog pin-dialog"/);
assert.match(read('src/app/app.component.ts'), /inputmode="numeric"[^>]*autocomplete="off"/);
console.log('PASS v8.4 owner check: fingerprint/screen lock on Android, Svara PIN elsewhere, lockout, never stored in clear');
