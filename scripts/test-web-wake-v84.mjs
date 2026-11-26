// v8.4 guard: "Hey Svara" in a browser tab — the same matcher as Android/Windows, sealed storage, honest scope.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
const root = fileURLToPath(new URL('../', import.meta.url));
const read = p => readFileSync(join(root, p), 'utf8');

// 1. Generated from desktop/voice/core.cjs and current.
const { generate } = await import(pathToFileURL(join(root, 'scripts/gen-web-wake.mjs')).href);
assert.equal(read('packages/svara-voice/src/wake-core.generated.ts').replace(/\r\n/g, '\n'), generate(), 'run: node scripts/gen-web-wake.mjs');

// 2. Same numbers as the desktop engine (which matches Android's WakeMatcher) on the shared fixtures.
execFileSync(process.execPath, [join(root, 'node_modules/typescript/bin/tsc'), '-p', join(root, 'packages/svara-voice/tsconfig.json')], { stdio: 'inherit' });
const { wakeCore: W } = await import(pathToFileURL(join(root, 'packages/svara-voice/dist/wake-core.generated.js')).href);
const C = createRequire(import.meta.url)(join(root, 'desktop/voice/core.cjs'));
const fx = n => { const b = readFileSync(join(root, 'packages/svara-voice/test/fixtures/wake', n + '.raw')); return new Int16Array(b.buffer, b.byteOffset, b.length / 2).slice(); };
const T = [140, 155, 170].map(s => W.prepare(fx('enroll-' + s)));
const D = [140, 155, 170].map(s => C.wake.prepare(fx('enroll-' + s)));
assert.equal(W.calibrate(T).threshold, C.wake.calibrate(D).threshold);
for (const n of ['pos-slow', 'pos-white-10db', 'neg-hey-sahara', 'neg-call-amma']) assert.equal(W.bestDistance(T, W.prepare(fx(n))), C.wake.bestDistance(D, C.wake.prepare(fx(n))), n);
assert.deepEqual(W.select(T, 3, false).indices, [0, 1, 2]);

// 3. Browser plumbing: real microphone + segmenter, encrypted per-user store, PIN instead of Voice ID.
const web = read('packages/svara-voice/src/web.ts'), ww = read('packages/svara-voice/src/web-wake.ts'), svc = read('src/app/core/wake.service.ts');
for (const m of ['startEnrollment', 'recordSample', 'finishEnrollment', 'start(', 'stop(', 'delete(']) assert.ok(web.includes('this.webWake.' + m), m);
assert.match(ww, /generateKey\(\{ name: 'AES-GCM', length: 256 \}, false/, 'non-extractable key');
assert.match(ww, /additionalData: this\.aad\(userKey\)/); assert.doesNotMatch(ww, /localStorage/);
assert.match(ww, /quietUntil = Date\.now\(\) \+ 4000/, 'the spoken "Yes?" cannot re-trigger');
assert.match(ww, /sampleRate \/ 16000/, 'resamples any microphone rate to 16 kHz');
assert.match(svc, /readonly web = !ON_DEVICE_VOICE;/); assert.match(svc, /requireVoiceId: !this\.web/);
assert.match(svc, /async pauseWeb\(\)/); assert.match(read('src/app/core/voice.service.ts'), /await this\.wake\.pauseWeb\(\)/);
assert.match(read('src/app/features/wake.component.ts'), /wake\.web\?t\(\)\.wakeListenDescWeb/);
console.log('PASS v8.4 web "Hey Svara": identical matcher, sealed browser storage, tab-open scope, PIN for personal commands');
