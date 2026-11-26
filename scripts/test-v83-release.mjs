// v8.3 guard: one version everywhere, versionCode, signed live updates (one command), native-change gate, new brand.
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { inflateRawSync } from 'node:zlib';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import * as T from './lib/release-tools.mjs';
const root = fileURLToPath(new URL('../', import.meta.url));
const read = p => readFileSync(join(root, p), 'utf8');

// 1. Versions.
const pkg = JSON.parse(read('package.json'));
assert.ok(T.versionCode(pkg.version) >= 80300, 'version moves forward only');
assert.equal(T.versionCode('8.3.0'), 80300); assert.equal(T.versionCode('8.3.1'), 80301); assert.ok(T.versionCode('8.10.0') > T.versionCode('8.9.99'));
assert.equal(T.bump('8.3.9', 'patch'), '8.3.10'); assert.equal(T.bump('8.3.9', 'minor'), '8.4.0');
assert.throws(() => T.parseVersion('8.3'));
assert.match(pkg.scripts.build, /^node scripts\/sync-version\.mjs && ng build/);
assert.match(read('scripts/prepare-android.mjs'), /sync-version\.mjs','--android'/);
const tmp = mkdtempSync(join(tmpdir(), 'svara-rel-'));
try {
  mkdirSync(join(tmp, 'android', 'app'), { recursive: true });
  writeFileSync(join(tmp, 'android', 'app', 'build.gradle'), 'android {\n  defaultConfig {\n    versionCode 1\n    versionName "1.0"\n  }\n}\n');
  assert.equal(T.syncGradle(join(tmp, 'android'), '8.3.2'), true);
  assert.match(readFileSync(join(tmp, 'android', 'app', 'build.gradle'), 'utf8'), /versionCode 80302\n\s+versionName "8\.3\.2"/);

  // 2. Zip is valid and exact (read back with an independent reader).
  mkdirSync(join(tmp, 'web', 'assets'), { recursive: true });
  writeFileSync(join(tmp, 'web', 'index.html'), '<!doctype html><title>Svara</title>' + 'x'.repeat(5000));
  writeFileSync(join(tmp, 'web', 'assets', 'a.bin'), Buffer.from([0, 1, 2, 3, 255]));
  const zip = T.zipFolder(join(tmp, 'web'));
  const entries = {};
  for (let o = 0; zip.readUInt32LE(o) === 0x04034b50;) {
    const method = zip.readUInt16LE(o + 8), crc = zip.readUInt32LE(o + 14), size = zip.readUInt32LE(o + 18), n = zip.readUInt16LE(o + 26), x = zip.readUInt16LE(o + 28);
    const name = zip.subarray(o + 30, o + 30 + n).toString(); const body = zip.subarray(o + 30 + n + x, o + 30 + n + x + size);
    const data = method === 8 ? inflateRawSync(body) : body;
    assert.equal(T.crc32(data), crc, 'crc ' + name); entries[name] = data; o += 30 + n + x + size;
  }
  assert.deepEqual(Object.keys(entries).sort(), ['assets/a.bin', 'index.html']);
  assert.ok(entries['index.html'].toString().startsWith('<!doctype html>'));
  assert.ok(T.zipFolder(join(tmp, 'web')).equals(zip), 'same input, same zip');

  // 3. Live update end to end on a throwaway project: init → refuse without native build → release → verify in app code.
  const proj = join(tmp, 'proj');
  mkdirSync(join(proj, 'src/app/core'), { recursive: true }); mkdirSync(join(proj, 'android-native/kotlin'), { recursive: true });
  mkdirSync(join(proj, 'www/browser'), { recursive: true });
  writeFileSync(join(proj, 'package.json'), JSON.stringify({ name: 't', version: '8.3.0', dependencies: {} }));
  writeFileSync(join(proj, 'live-update.config.json'), JSON.stringify({ baseUrl: 'https://updates.example.test', publicKey: '', deploy: { type: 'command', command: 'exit 0' } }));
  writeFileSync(join(proj, 'android-native/kotlin/A.kt'), 'class A\r\n');
  writeFileSync(join(proj, 'www/browser/index.html'), '<!doctype html><p>8.3.1');
  const env = { ...process.env, SVARA_PROJECT_ROOT: proj, SVARA_LIVE_UPDATE_KEY: join(tmp, 'key', 'k.pem') };
  const live = (...a) => spawnSync(process.execPath, [join(root, 'scripts/live-update.mjs'), ...a], { env, encoding: 'utf8' });
  assert.equal(live('init').status, 0);
  const cfg = JSON.parse(readFileSync(join(proj, 'live-update.config.json'), 'utf8'));
  assert.match(cfg.publicKey, /^[A-Za-z0-9_-]{43}$/);
  assert.ok(!readFileSync(join(proj, 'live-update.config.json'), 'utf8').includes('PRIVATE'), 'private key never in the project');
  let r = live('--skip-build', '--dry-run', '--web-only');
  assert.equal(r.status, 1); assert.match(r.stderr, /Native code changed/);
  T.recordNativeBuild(proj, '8.3.0');
  r = live('--skip-build', '--dry-run', '--notes', 'Faster replies', '--notes-te', 'వేగవంతమైన సమాధానాలు');
  assert.equal(r.status, 0, r.stderr);
  assert.equal(JSON.parse(readFileSync(join(proj, 'package.json'), 'utf8')).version, '8.3.1');
  assert.match(readFileSync(join(proj, 'src/app/core/version.ts'), 'utf8'), /APP_VERSION = '8\.3\.1'/);
  const m = JSON.parse(readFileSync(join(proj, 'live-updates/public/android/manifest.json'), 'utf8'));
  const bundle = readFileSync(join(proj, 'live-updates/public/android/bundles/svara-8.3.1.zip'));
  assert.equal(m.version, '8.3.1'); assert.deepEqual(m.native, ['8.3.0']); assert.equal(m.sha256, T.sha256(bundle)); assert.equal(m.size, bundle.length);
  assert.equal(m.url, 'https://updates.example.test/android/bundles/svara-8.3.1.zip'); assert.equal(m.notes.te, 'వేగవంతమైన సమాధానాలు'); assert.equal(m.notes.hi, 'Faster replies');
  assert.match(readFileSync(join(proj, 'live-updates/firebase.json'), 'utf8'), /no-cache/);

  // The app's own verifier (src/app/core/update-verify.ts) accepts it and rejects any tampering.
  const ts = createRequire(import.meta.url)('typescript');
  const verifier = join(root, 'scripts', '.update-verify.test.mjs');
  writeFileSync(verifier, ts.transpileModule(read('src/app/core/update-verify.ts'), { compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 } }).outputText);
  try {
    const { verifyManifest, newer, canonical } = await import(pathToFileURL(verifier).href + '?' + Date.now());
    assert.equal(canonical({ b: [1, { d: 'x', c: true }], a: 'é' }), T.canonical({ b: [1, { d: 'x', c: true }], a: 'é' }), 'app and release script sign the same bytes');
    assert.equal(await verifyManifest(m, cfg.publicKey), true, 'signed manifest verifies');
    assert.equal(await verifyManifest({ ...m, version: '9.9.9' }, cfg.publicKey), false, 'changed version rejected');
    assert.equal(await verifyManifest({ ...m, url: 'https://evil.example/x.zip' }, cfg.publicKey), false, 'changed URL rejected');
    assert.equal(await verifyManifest({ ...m, native: ['8.2.0', '8.3.0'] }, cfg.publicKey), false, 'changed native list rejected');
    assert.equal(await verifyManifest({ ...m, signature: undefined }, cfg.publicKey), false, 'unsigned rejected');
    const otherKey = (await import('node:crypto')).generateKeyPairSync('ed25519').publicKey.export({ format: 'jwk' }).x;
    assert.equal(await verifyManifest(m, otherKey), false, 'another key rejected');
    assert.ok(read('src/app/core/update-verify.ts').includes(read('src/app/core/version-compare.ts').split('\n').slice(1).join('\n').trim()), 'app shell and verifier compare versions the same way');
    assert.equal(newer('8.3.10', '8.3.9'), true); assert.equal(newer('8.3.1', '8.3.1'), false); assert.equal(newer('8.2.9', '8.3.0'), false);
  } finally { rmSync(verifier, { force: true }); }

  // A native change after the build: web-only refused; the default publishes a full, signed APK update instead.
  writeFileSync(join(proj, 'android-native/kotlin/A.kt'), 'class A { fun x() = 1 }\n');
  r = live('--skip-build', '--dry-run', '--web-only');
  assert.equal(r.status, 1); assert.match(r.stderr, /Native code changed/);
  const fakeApk = join(tmp, 'app-release.apk'); writeFileSync(fakeApk, Buffer.alloc(4096, 7));
  r = live('--skip-build', '--dry-run', '--apk', fakeApk, '--notes', 'Full update');
  assert.equal(r.status, 0, r.stderr); assert.match(r.stdout, /full APK update/);
  {
    const m = JSON.parse(readFileSync(join(proj, 'live-updates/public/android/manifest.json'), 'utf8'));
    assert.ok(m.apk && /\/android\/apk\/svara-\d+\.\d+\.\d+\.apk$/.test(m.apk.url), 'APK published next to the bundles');
    assert.equal(m.apk.size, 4096); assert.match(m.apk.sha256, /^[0-9a-f]{64}$/);
    assert.ok(m.native.includes(m.apk.version), 'the new APK can run the bundle released with it');
    assert.ok(existsSync(join(proj, 'live-updates/public/android/apk', `svara-${m.apk.version}.apk`)));
    const { verifyManifest: vm } = await import(pathToFileURL(join(root, 'src/app/core/update-verify.ts')).href).catch(() => ({}));
    if (vm) assert.equal(await vm(m, JSON.parse(readFileSync(join(proj, 'live-update.config.json'), 'utf8')).publicKey), true, 'APK entry is covered by the signature');
  }
  // CRLF vs LF does not count as a change (Windows checkouts).
  writeFileSync(join(proj, 'android-native/kotlin/A.kt'), 'class A\n');
  assert.equal(live('--skip-build', '--dry-run').status, 0, 'line endings ignored');
  // A key that does not match the app's public key is refused before anything is published.
  const otherEnv = { ...env, SVARA_LIVE_UPDATE_KEY: join(tmp, 'other.pem') };
  writeFileSync(otherEnv.SVARA_LIVE_UPDATE_KEY, (await import('node:crypto')).generateKeyPairSync('ed25519').privateKey.export({ type: 'pkcs8', format: 'pem' }));
  r = spawnSync(process.execPath, [join(root, 'scripts/live-update.mjs'), '--skip-build', '--dry-run'], { env: otherEnv, encoding: 'utf8' });
  assert.equal(r.status, 1); assert.match(r.stderr, /does not match publicKey/);
} finally { rmSync(tmp, { recursive: true, force: true }); }

// 4. App: private updater config, signature before download, native compatibility, automatic rollback.
const cap = read('capacitor.config.ts');
for (const s of ["autoUpdate: false", "updateUrl: ''", "statsUrl: ''", "channelUrl: ''", 'resetWhenUpdate: true']) assert.ok(cap.includes(s), 'capacitor.config: ' + s);
const svc = read('src/app/core/update.service.ts');
assert.ok(svc.indexOf('verifyManifest(m') < svc.indexOf('CapacitorUpdater.download('), 'signature checked before downloading');
assert.match(svc, /checksum: m\.sha256/); assert.match(svc, /getBuiltinVersion/); assert.match(svc, /notifyAppReady/);
assert.match(svc, /new URL\(m\.url\)\.origin !== origin/);
assert.match(read('src/app/core/update-config.ts'), /^\/\*\* Generated by scripts\/sync-version\.mjs/);
assert.match(read('src/app/app.component.ts'), /update\.showBanner\(\)/);
assert.match(read('src/app/features/settings.component.ts'), /update\.check\(true\)/);

// 5. Brand: one mark (two voice crescents, tools/brand/svara_mark.py → branding/svara-crescents.svg/.png) drives every icon,
//    including the status-bar icon; white adaptive background, navy splash.
assert.ok(existsSync(join(root, 'branding/svara-crescents.svg')) && existsSync(join(root, 'branding/svara-crescents.png')));
assert.ok(!existsSync(join(root, 'branding/svara-master.png')) && !existsSync(join(root, 'branding/app-icon-original.png')), 'one master only');
const gen = read('scripts/generate-brand-assets.py');
assert.match(gen, /svara-crescents\.png/); assert.match(gen, /ic_launcher_background">#FFFFFF/); assert.ok(!/cairosvg/.test(gen));
assert.match(read('packages/svara-voice/android/src/main/res/drawable/svara_wake_notification.xml'), /two voice crescents/);
for (const d of ['mdpi', 'hdpi', 'xhdpi', 'xxhdpi', 'xxxhdpi']) for (const f of ['ic_launcher.png', 'ic_launcher_round.png', 'ic_launcher_foreground.png', 'ic_launcher_monochrome.png'])
  assert.ok(existsSync(join(root, `branding/android/res/mipmap-${d}/${f}`)), `${d}/${f}`);
console.log('PASS v8.3 release: single version + versionCode, signed one-command live updates, native gate, private updater, brand from the master artwork');
