// Type-checks the audio/people Kotlin (MicStream, Tones, OnDeviceListener, RnNoise, AudioDsp, People, WakeDecision)
// against minimal Android API stubs (test/android-stubs), so a typo there is caught without the Android SDK.
// Requires kotlinc (or KOTLINC=…) and a JDK. The real check is still the Gradle build.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url));
const src = join(here, '../android/src/main/java/in/picsecure/svara/voice');
const out = mkdtempSync(join(tmpdir(), 'svara-stub-'));
const java = []; (function walk(d) { for (const f of readdirSync(d)) { const p = join(d, f); statSync(p).isDirectory() ? walk(p) : p.endsWith('.java') && java.push(p); } })(join(here, 'android-stubs'));
const win = process.platform === 'win32';
const j = spawnSync('javac', ['-d', join(out, 'stubs'), ...java], { stdio: 'inherit', shell: win });
if (j.status !== 0) process.exit(1);
const files = ['MicStream.kt', 'Tones.kt', 'OnDeviceListener.kt', 'RnNoise.kt', 'AudioDsp.kt', 'People.kt', 'WakeDecision.kt', 'VoiceprintMath.kt', 'WakeMatcher.kt'].map(f => join(src, f));
const kotlinc = process.env.KOTLINC || 'kotlinc';
const k = spawnSync(win ? `"${kotlinc}"` : kotlinc, ['-cp', join(out, 'stubs'), ...files, '-d', join(out, 'kt')], { stdio: 'inherit', shell: win });
if (k.status !== 0) process.exit(1);
console.log('PASS native type-check (audio, on-device recogniser, people)');
