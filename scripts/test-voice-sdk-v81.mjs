// v8.1 guard: Svara SDK behaviour (unit tests), native Voice ID invariants, and on-device encryption of app data.
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
const root = fileURLToPath(new URL('../', import.meta.url));
const read = p => readFileSync(join(root, p), 'utf8');
const run = (cmd, args, cwd) => spawnSync(cmd, args, { cwd: join(root, cwd ?? '.'), encoding: 'utf8' });

// 1. SDK unit tests (voice gate, isolation, skills, Voice ID setup) must pass.
const tsc = join(root, 'node_modules/typescript/bin/tsc');
if (existsSync(tsc)) {
  const b = run(process.execPath, [tsc, '-p', 'tsconfig.json'], 'packages/svara-sdk');
  assert.equal(b.status, 0, 'SDK build failed:\n' + b.stdout + b.stderr);
  const t = run(process.execPath, ['--test', 'test/sdk.test.mjs'], 'packages/svara-sdk');
  assert.equal(t.status, 0, 'SDK tests failed:\n' + t.stdout.split('\n').filter(l => /not ok|error|expected|actual/.test(l)).join('\n'));
} else console.warn('typescript not installed: SDK tests skipped (run npm install)');

// 2. Kotlin pure-logic tests when a Kotlin compiler is available.
const kotlinc = process.env.KOTLINC || (run(process.platform === 'win32' ? 'where' : 'sh', process.platform === 'win32' ? ['kotlinc'] : ['-c', 'command -v kotlinc']).stdout ?? '').trim().split(/\r?\n/)[0];
if (kotlinc) {
  const k = spawnSync(process.execPath, [join(root, 'packages/svara-voice/test/run-kotlin-tests.mjs')], { env: { ...process.env, KOTLINC: kotlinc }, encoding: 'utf8' });
  assert.equal(k.status, 0, 'Kotlin tests failed:\n' + k.stdout + k.stderr);
} else console.warn('kotlinc not found: Voice ID math/endpointer JVM tests skipped');

// 3. Native plugin invariants: voiceprints encrypted, bound to the user, never exposed to JavaScript; no audio on disk.
const dir = 'packages/svara-voice/android/src/main/java/in/picsecure/svara/voice/';
const plugin = read(dir + 'SvaraVoicePlugin.kt'), store = read(dir + 'VoiceprintStore.kt'), models = read(dir + 'VoiceModels.kt');
for (const s of ['AndroidKeyStore', 'AES/GCM/NoPadding', 'updateAAD', 'noBackupFilesDir', 'setIsStrongBoxBacked', 'deleteEntry']) assert.ok(store.includes(s), 'VoiceprintStore missing ' + s);
assert.ok(!/put\("(spk|vector|centroid|embedding)"/.test(plugin), 'voice vectors must never be returned to JavaScript');
assert.ok(!/FileOutputStream|writeBytes|MediaRecorder\.OutputFormat/.test(plugin), 'plugin must not write audio to disk');
assert.ok(/FileOutputStream/.test(models) && !/AudioRecord/.test(models), 'only model provisioning writes files');
for (const s of ['MicStream.open', 'SpeechEndpointer', 'VoiceprintMath.decide', 'MIN_VERIFY_FRAMES'])
  assert.ok(plugin.includes(s), 'plugin missing ' + s);
// Microphone set-up lives in MicStream (shared with the wake service): platform effects + recognition source.
const mic = read(dir + 'MicStream.kt');
for (const s of ['NoiseSuppressor', 'AutomaticGainControl', 'AcousticEchoCanceler', 'VOICE_RECOGNITION']) assert.ok(mic.includes(s), 'MicStream missing ' + s);
assert.ok(!/FileOutputStream|writeBytes/.test(mic), 'MicStream must not write audio to disk');
assert.match(read('packages/svara-voice/package.json'), /"capacitor":\s*\{\s*"android":\s*\{\s*"src":\s*"android"/, 'plugin must auto-register via cap sync');

// 4. SDK security invariants.
const assistant = read('packages/svara-sdk/src/assistant.ts');
assert.match(assistant, /The "yes" must come from someone allowed to run the original request/);
assert.match(assistant, /access === 'public' \? \{ text: text\.slice\(0, 200\) \} : \{\}/, 'personal/sensitive content must not be logged');
assert.match(read('packages/svara-sdk/src/vault.ts'), /additionalData: enc\.encode\(this\.id\(name\)\)/, 'vault records must be bound to user and name');

// 5. Svara app: history and recordings encrypted at rest; plain legacy data migrated then removed.
const prefs = read('src/app/core/preferences.service.ts');
assert.ok(!/store\('history'/.test(prefs), 'history must not be written to localStorage');
assert.match(prefs, /localStorage\.removeItem\('svara:history'\)/);
const rec = read('src/app/features/recordings.component.ts');
assert.ok(!/indexedDB\.open/.test(rec), 'recordings component must use the encrypted store');
const secure = read('src/app/core/secure-recordings.service.ts');
assert.match(secure, /Delete the plain copy only after its encrypted copy and index entry are saved/);
assert.match(read('src/app/app.routes.ts'), /'voice-profiles': \{ titleKey: 'voiceId'/);

// 5b. Voice ID speaker model bundled with pinned hashes, verified before it is staged into the APK.
const sums = read('offline-models/spk/SHA256SUMS');
for (const f of ['mfcc.conf', 'final.ext.raw', 'mean.vec', 'transform.mat']) {
  const line = sums.split('\n').find(l => l.trim().endsWith(' ' + f));
  assert.ok(line, 'SHA256SUMS must pin ' + f);
  const digest = createHash('sha256').update(readFileSync(join(root, 'offline-models/spk', f))).digest('hex');
  assert.equal(line.split(/\s+/)[0], digest, f + ' does not match its pinned hash');
}
assert.match(read('scripts/install-bundled-vosk-models.py'), /does not match its pinned SHA-256/);
assert.match(read('scripts/android-build-preflight.mjs'), /vosk-models\/spk\//);

// 6. Integration surface stays simple.
const index = read('packages/svara-sdk/src/index.ts');
for (const e of ['createSvara', 'coreSkill', 'messagesSkill', 'pgRentSkill', 'autoVoiceEngine', 'VoiceIdSetup', 'defineSkill']) assert.ok(index.includes(e), 'SDK must export ' + e);
assert.ok(existsSync(join(root, 'integrations/INTEGRATION.md')) && existsSync(join(root, 'integrations/angular/svara-mic-button.component.ts')));
console.log('PASS v8.1 Svara SDK + Voice ID: unit tests, native invariants, encrypted app data, integration surface');
