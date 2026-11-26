import { fileURLToPath } from 'node:url';
// Compiles the pure Kotlin classes and runs their JVM tests. Requires `kotlinc` on PATH (or KOTLINC=/path/to/kotlinc) and Java 17+.
import { spawnSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
const here = dirname(fileURLToPath(import.meta.url));
const src = join(here, '../android/src/main/java/in/picsecure/svara/voice');
const kotlinc = process.env.KOTLINC || 'kotlinc';
const out = mkdtempSync(join(tmpdir(), 'svara-kt-'));
const win = process.platform === 'win32';
const suites = [
  [['VoiceprintMath.kt'], 'VoiceprintMathTest.kt', 'VoiceprintMathTestKt'],
  [['VoiceprintMath.kt', 'People.kt'], 'PeopleTest.kt', 'PeopleTestKt'],
  [['SpeechEndpointer.kt'], 'SpeechEndpointerTest.kt', 'SpeechEndpointerTestKt'],
  [['SpeechText.kt'], 'SpeechTextTest.kt', 'SpeechTextTestKt'],
  // "Hey Svara" with the app closed: open apps, play / stop / next, volume, time … in English, Telugu, Hindi.
  [['NativeCommands.kt', 'Romanize.kt'], 'NativeCommandsTest.kt', 'NativeCommandsTestKt'],
  // Soft / far and shouted "Hey Svara" both reach the wake network at a normal level.
  [['AudioDsp.kt'], 'LevelControlTest.kt', 'LevelControlTestKt'],
  [['WakeMatcher.kt', 'WakeSegmenter.kt'], 'WakeMatcherTest.kt', 'WakeMatcherTestKt', [join(here, 'fixtures', 'wake')]],
  [['WakeMatcher.kt', 'WakeSegmenter.kt', 'WakeDecision.kt'], 'WakeDecisionTest.kt', 'WakeDecisionTestKt', [join(here, 'fixtures', 'wake')]],
  [['AudioDsp.kt', 'RnNoise.kt', 'SpeechEndpointer.kt', 'WakeSegmenter.kt', 'WakeMatcher.kt'], 'NoiseTest.kt', 'NoiseTestKt', [join(here, 'fixtures', 'wake')], true],
  // Svara's own wake network (C, same build as the phone's) on held-out voices: "Hey Svara" wakes, look-alikes don't.
  [['RnNoise.kt', 'WakeNet.kt', 'AudioDsp.kt', 'WakeSegmenter.kt', 'WakeMatcher.kt'], 'WakeNetTest.kt', 'WakeNetTestKt', [join(here, '../android/src/main/assets/svara-wake.bin'), join(here, 'fixtures', 'wakenet')], true],
];
// The RNNoise filter (src/main/cpp) is built for this computer too, so the noise test runs the real network. No C
// compiler (e.g. Windows without one): the test still checks everything else and says the filter was skipped.
const cpp = join(here, '../android/src/main/cpp');
const javaHome = process.env.JAVA_HOME || dirname(dirname(spawnSync(win ? 'where' : 'readlink', win ? ['java'] : ['-f', spawnSync('which', ['java']).stdout?.toString().trim() || 'java']).stdout?.toString().trim() || ''));
const native = !win && spawnSync('cc', ['-shared', '-fPIC', '-O3', `-I${javaHome}/include`, `-I${javaHome}/include/linux`, `-I${javaHome}/include/darwin`, `-I${cpp}/rnnoise`,
  join(cpp, 'svara_denoise_jni.c'), ...['denoise', 'rnn', 'rnn_data', 'rnn_reader', 'pitch', 'kiss_fft', 'celt_lpc'].map(f => join(cpp, 'rnnoise', f + '.c')),
  `-I${cpp}/wakenet`, join(cpp, 'svara_wakenet_jni.c'), join(cpp, 'wakenet', 'wakenet.c'),
  '-lm', '-o', join(out, process.platform === 'darwin' ? 'libsvara_denoise.dylib' : 'libsvara_denoise.so')], { stdio: 'inherit' }).status === 0;
// -include-runtime bundles kotlin-stdlib into the jar, so no stdlib path lookup or classpath separator is needed.
// Windows: kotlinc is a .bat, which Node 22 only starts through a shell (CVE-2024-27980).
let failed = 0;
for (const [mains, testFile, cls, args = [], usesNative = false] of suites) {
  const sources = [...mains.map(m => join(src, m)), join(here, testFile)];
  const jar = join(out, cls + '.jar');
  const c = win
    ? spawnSync(`"${kotlinc}"`, [...sources.map(f => `"${f}"`), '-include-runtime', '-d', `"${jar}"`], { stdio: 'inherit', shell: true })
    : spawnSync(kotlinc, [...sources, '-include-runtime', '-d', jar], { stdio: 'inherit' });
  if (c.status !== 0) { failed++; continue; }
  const r = spawnSync('java', [...(usesNative && native ? [`-Djava.library.path=${out}`] : []), '-cp', jar, cls, ...args], { stdio: 'inherit' });
  if (r.status !== 0) failed++;
}
if (failed) process.exit(1);
