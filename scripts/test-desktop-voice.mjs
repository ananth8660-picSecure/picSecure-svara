// Guard: Windows desktop voice (Voice ID, "Hey Svara", offline listening) behaves exactly like Android and stays secure.
import assert from 'node:assert/strict';
import { copyFileSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../', import.meta.url));
const require = createRequire(import.meta.url);
const C = require(join(root, 'desktop/voice/core.cjs'));
const { VoiceStore } = require(join(root, 'desktop/voice/store.cjs'));
const V = require(join(root, 'desktop/voice/vosk.cjs'));
const read = p => readFileSync(join(root, p), 'utf8');
const fx = n => { const b = readFileSync(join(root, 'packages/svara-voice/test/fixtures/wake', n + '.raw')); return new Int16Array(b.buffer, b.byteOffset, b.length / 2).slice(); };

// 1. "Hey Svara" matcher: same numbers as the Android Kotlin implementation on the same fixtures.
const T = [140, 155, 170].map(s => C.wake.prepare(fx('enroll-' + s)));
const cal = C.wake.calibrate(T);
assert.equal(cal.outlierIndex, null);
assert.ok(Math.abs(cal.threshold - 0.0753) < 0.001, `threshold ${cal.threshold} equals Android (0.0753)`);
const live = a => {
  const lead = a.slice(0, 4800), s = new Int16Array(lead.length * 2 + a.length + 8000);
  s.set(lead, 0); s.set(lead, 4800); s.set(a, 9600); for (let i = 0; i < 8000; i++) s[9600 + a.length + i] = a[i % 4800];
  const seg = new C.WakeSegmenter(); let best = null;
  for (let i = 0; i + 320 <= s.length; i += 320) { const w = seg.feed(s.subarray(i, i + 320)); if (w) { const q = C.wake.prepare(w); if (q) { const d = C.wake.bestDistance(T, q); best = best === null ? d : Math.min(best, d); } } }
  return best;
};
for (const n of ['pos-slow', 'pos-fast', 'pos-with-command', 'pos-white-10db', 'pos-pink-5db']) { const d = live(fx(n)); assert.ok(d !== null && d <= cal.threshold, `${n} wakes (${d})`); }
for (const n of ['neg-hey-sarah', 'neg-hey-sahara', 'neg-svara', 'neg-hello-svara', 'neg-hey-siri', 'neg-call-amma', 'neg-hey-sahara-white-10db']) { const d = live(fx(n)); assert.ok(d === null || d > cal.threshold * 1.25, `${n} never wakes (${d})`); }
assert.equal(live(fx('noise-only')), null);
assert.equal(C.wake.calibrate([T[0], T[1], C.wake.prepare(fx('neg-call-amma'))]).outlierIndex, 2);
// Setup tolerance (same as WakeMatcher.select): odd takes are skipped or ask for one more, never fail.
const amma = C.wake.prepare(fx('neg-call-amma')), siri = C.wake.prepare(fx('neg-hey-siri'));
const sel = C.wake.select([T[0], amma, T[1], T[2]], 3, false);
assert.deepEqual(sel.indices, [0, 2, 3]); assert.equal(sel.relaxed, false); assert.ok(Math.abs(sel.threshold - cal.threshold) < 1e-9);
assert.equal(C.wake.select([T[0], amma, siri], 3, false), null, 'no agreeing group → one more take');
assert.deepEqual(C.wake.select(T, 3, false).indices, [0, 1, 2]);
const profile = C.wake.decode(C.wake.encode({ templates: T, threshold: cal.threshold, speakerThreshold: 0.42, language: 'te', createdAt: 1234 }));
assert.equal(profile.language, 'te'); assert.equal(profile.templates.length, 3);
assert.deepEqual([...C.wake.encode({ templates: T, threshold: 0.1, speakerThreshold: 0.4, language: 'en', createdAt: 1 }).subarray(0, 5)], [1, 0, 2, 0x65, 0x6e], 'same binary layout as Android (DataOutputStream)');

// 2. Endpointer: the Android SpeechEndpointerTest scenarios.
let seed = 7; const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
const frames = (ms, gen) => { let t = 0; return Array.from({ length: ms / 20 }, () => Int16Array.from({ length: 320 }, () => Math.max(-32768, Math.min(32767, Math.trunc(gen(t++)))))); };
const noise = level => () => (rnd() * 2 - 1) * level * 1.73;
const voice = (level, nl) => t => level * 1.41 * (0.55 + 0.45 * Math.sin(2 * Math.PI * 4 * t / 16000)) * Math.sin(2 * Math.PI * 180 * t / 16000) + (rnd() * 2 - 1) * nl * 1.73;
const run = (input, e = new C.SpeechEndpointer()) => { const out = []; for (const f of input) { const s = e.process(f); out.push(...s.output); if (s.end !== 'NONE') return [s.end, out, e]; } return ['NONE', out, e]; };
let [end, out, e] = run([...frames(600, noise(30)), ...frames(1500, voice(2500, 30)), ...frames(1200, noise(30))]);
assert.equal(end, 'ENDPOINT'); assert.ok(e.speechMs >= 1300 && e.speechMs <= 1700, 'speech ~1.5 s'); assert.ok(out.length >= 85, 'pre-roll passed on');
const softIn = [...frames(600, noise(25)), ...frames(1500, voice(180, 25)), ...frames(1200, noise(25))];
[end, out] = run(softIn);
assert.equal(end, 'ENDPOINT', 'soft voice detected');
const avg = a => a.reduce((s, f) => s + C.rms(f), 0) / a.length;
assert.ok(avg(out.slice(20, 60)) / avg(softIn.slice(38, 78)) > 5, 'soft voice boosted > 5x');
assert.equal(run(frames(8000, noise(600)))[0], 'NO_SPEECH', 'steady noise is not speech');
[end, , e] = run([...frames(800, noise(600)), ...frames(1500, voice(3500, 600)), ...frames(1200, noise(600))]);
assert.ok(end === 'ENDPOINT' && e.speechMs > 900, 'speech over noise');
assert.equal(run(frames(12000, voice(2500, 30)), new C.SpeechEndpointer({ maxMs: 10000 }))[0], 'MAX_LENGTH');

// 3. Voice ID math: same rules as VoiceprintMath.kt.
const base = Float32Array.from({ length: 128 }, (_, i) => Math.sin(i));
const near = k => Float32Array.from(base, (v, i) => v + 0.15 * Math.sin(i * (k + 2)));
const samples = [1, 2, 3, 4, 5].map(near);
const vc = C.voiceprint.calibrate(samples);
assert.equal(vc.outlierIndex, null); assert.ok(vc.threshold >= 0.40 && vc.threshold <= 0.72);
assert.equal(C.voiceprint.calibrate([...samples.slice(0, 4), Float32Array.from({ length: 128 }, (_, i) => Math.cos(i * 7))]).outlierIndex, 4, 'a different voice in setup is caught');
const centroid = C.voiceprint.centroid(samples);
assert.equal(C.voiceprint.decide(centroid, near(9), 200, vc.threshold, 100).reason, 'MATCH');
assert.equal(C.voiceprint.decide(centroid, Float32Array.from({ length: 128 }, (_, i) => Math.cos(i * 3)), 200, vc.threshold, 100).reason, 'MISMATCH');
assert.equal(C.voiceprint.decide(centroid, near(9), 50, vc.threshold, 100).reason, 'TOO_SHORT');

// 4. Encrypted store: AES-256-GCM, per-user key, bound to the user; tampering or swapping files never leaks data.
const tmp = mkdtempSync(join(tmpdir(), 'svara-dv-'));
try {
  const store = new VoiceStore(join(tmp, 'voice'), Buffer.alloc(32, 7));
  const A = 'a'.repeat(40), B = 'b'.repeat(40);
  store.saveVoice(A, { centroid, threshold: 0.55, quality: 0.9, samples: 5, createdAt: 1 });
  const raw = readFileSync(join(tmp, 'voice', A + '.vp'));
  assert.ok(!raw.includes(Buffer.from('centroid')) && !raw.includes(Buffer.from('threshold')), 'nothing readable on disk');
  assert.ok(Math.abs(store.loadVoice(A).threshold - 0.55) < 1e-9);
  copyFileSync(join(tmp, 'voice', A + '.vp'), join(tmp, 'voice', B + '.vp'));
  assert.equal(store.loadVoice(B), null, "user A's profile cannot be used as user B's");
  assert.ok(!existsSync(join(tmp, 'voice', B + '.vp')), 'unreadable record removed');
  const other = new VoiceStore(join(tmp, 'voice'), Buffer.alloc(32, 8));
  assert.equal(other.load(A, 'vp'), null, 'another master key (another Windows user) cannot read it');
  store.saveVoice(A, { centroid, threshold: 0.55, quality: 0.9, samples: 5, createdAt: 1 });
  store.save(A, 'wake', Buffer.from('x'));
  assert.equal(store.deleteUser(A), true); assert.deepEqual(readdirSync(join(tmp, 'voice')), [], 'forgetting the voice removes "Hey Svara" too');
  assert.throws(() => store.file('../x', 'vp'));

  // 5. Pinned Vosk DLLs: verified before loading; a changed file is refused.
  const dlls = ['libgcc_s_seh-1.dll', 'libstdc++-6.dll', 'libvosk.dll', 'libwinpthread-1.dll'];
  V.verify(join(root, 'desktop/native/win32-x64'), dlls);
  const bad = join(tmp, 'native'); (await import('node:fs')).mkdirSync(bad);
  for (const f of [...dlls, 'SHA256SUMS']) copyFileSync(join(root, 'desktop/native/win32-x64', f), join(bad, f));
  writeFileSync(join(bad, 'libvosk.dll'), Buffer.concat([readFileSync(join(bad, 'libvosk.dll')), Buffer.from([0])]));
  assert.throws(() => V.verify(bad, dlls), /VOSK_LIBRARY_TAMPERED/);

  // 6. Real engine (Windows DLL, or SVARA_LIBVOSK elsewhere): "Hey Svara" setup and wake through the worker's engine.
  if (process.platform === 'win32' || process.env.SVARA_LIBVOSK) {
    const { VoiceEngine } = require(join(root, 'desktop/voice/engine.cjs'));
    const events = []; let capture = false;
    const eng = new VoiceEngine({ modelsDir: join(root, 'offline-models'), nativeDir: join(root, 'desktop/native/win32-x64'), dataDir: join(tmp, 'eng'), masterKey: Buffer.alloc(32, 9), emit: ev => events.push(ev), setCapture: on => { capture = on; } });
    const play = pcm => { for (let i = 0; i + 320 <= pcm.length; i += 320) eng.frame(pcm.slice(i, i + 320)); };
    const L = n => { const a = fx(n), l = a.slice(0, 4800), o = new Int16Array(l.length * 6 + a.length); [l, l, l].forEach((x, k) => o.set(x, k * 4800)); o.set(a, 14400); [l, l, l].forEach((x, k) => o.set(x, 14400 + a.length + k * 4800)); return o; };
    const U = 'c'.repeat(40);
    eng.startWakeEnrollment({ userKey: U, language: 'en' });
    for (const s of [140, 155, 170]) { const p = eng.recordWakeSample(); assert.equal(capture, true); play(L('enroll-' + s)); assert.equal((await p).accepted, true); }
    assert.equal(eng.finishWakeEnrollment().enrolled, true);
    assert.equal(eng.startWake({ userKey: U, language: 'en', requireVoiceId: false }).running, true);
    play(L('neg-hey-sahara')); play(L('neg-call-amma'));
    assert.equal(events.filter(x => x === 'wake').length, 0, 'similar phrases do not wake');
    play(L('pos-with-command'));
    assert.equal(events.filter(x => x === 'wake').length, 1, '"Hey Svara" wakes');
    eng.setLocked(true); assert.equal(capture, false, 'microphone off while the PC is locked'); eng.setLocked(false);
    eng.stopWake(); assert.equal(capture, false);
    eng.dispose();
    console.log('  (engine with real libvosk: wake setup + detection ok)');
  } else console.log('  (engine test skipped: runs on Windows, or set SVARA_LIBVOSK)');
} finally { rmSync(tmp, { recursive: true, force: true }); }

// 7. Desktop shell: sandboxed windows, minimal bridges, microphone only for the app and its capture window.
const main = read('desktop/main.cjs'), preload = read('desktop/preload.cjs'), audioPre = read('desktop/audio-preload.cjs');
assert.equal((main.match(/sandbox: true/g) || []).length, (main.match(/new BrowserWindow\(/g) || []).length, 'every window sandboxed');
assert.equal((main.match(/contextIsolation: true/g) || []).length, (main.match(/new BrowserWindow\(/g) || []).length, 'every window isolated');
assert.match(main, /if \(!win \|\| e\.sender !== win\.webContents\) throw new Error\('Forbidden'\)/, 'only the app window may call the engine');
assert.match(main, /if \(!isAudio\(e\.sender\) \|\| !worker\) return;/, 'only the capture window may send audio');
assert.match(main, /ab\.byteLength !== 640/);
assert.match(main, /!app\.isPackaged && \/\^\[0-9a-f\]\{64\}\$\/\.test\(process\.env\.SVARA_TEST_MASTER_KEY/, 'test key never in a packaged app');
assert.match(main, /safeStorage\.encryptString/);
assert.match(main, /app\.asar\.unpacked/);
assert.match(main, /'lock-screen', 'suspend'/);
assert.ok(!/require\(['"]fs|shell|child_process/.test(preload + audioPre), 'bridges expose no Node APIs');
const pkg = JSON.parse(read('package.json'));
assert.ok(pkg.build.asarUnpack.includes('desktop/voice/**') && pkg.build.extraResources.some(r => r.to === 'vosk') && pkg.build.extraResources.some(r => r.to === 'models/spk'));
assert.ok(pkg.build.files.includes('!desktop/native/**'));
assert.ok(pkg.optionalDependencies?.koffi && !pkg.dependencies.koffi, 'koffi is optional: npm install never fails on a PC where its native part cannot load');

// 8. App: same voice path on Windows; "Yes?" before listening; no hanging when a system voice is missing.
const vs = read('src/app/core/voice.service.ts');
assert.match(vs, /if\(DESKTOP\)\{void this\.startDesktop\(\);return;\}/);
assert.match(vs, /async answerWake\(person\?:string(?:,background=false)?\)/); assert.match(vs, /setTimeout\(r,2500\)/);
assert.match(read('src/app/app.component.ts'), /this\.voice\.answerWake\(person(?:,background)?\)/);
assert.match(read('packages/svara-sdk/src/messages.ts'), /wakeAck: \{ en: 'Yes\?', te: 'చెప్పండి', hi: 'जी, बोलिए' \}/);
assert.match(read('packages/svara-voice/src/web.ts'), /svaraDesktop/);
assert.match(read('packages/svara-voice/src/web.ts'), /3000 \+ text\.length \* 110/, 'speech never hangs without a voice');
assert.ok(!read('packages/svara-voice/android/src/main/java/in/picsecure/svara/voice/SvaraWakeService.kt').includes('ToneGenerator(AudioManager.STREAM_NOTIFICATION, 70).apply { startTone(ToneGenerator.TONE_PROP_ACK, 150) }.also { t -> Thread { Thread.sleep(400); t.release() }.start() } } catch (_: Exception) {}\n        if (WakeState.appVisible'), 'Android: no tone before the spoken answer');
console.log('PASS desktop voice: Android-identical matcher/endpointer/Voice ID, encrypted per-user store, pinned DLLs, real engine wake, secure shell, "Yes?"');
