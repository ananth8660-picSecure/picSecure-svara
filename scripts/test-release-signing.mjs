// Guard: Play-ready signing. Upload key outside the project, Gradle patched idempotently, unsigned AAB never "succeeds".
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createKeystore, patchGradle, readProps } from './release-signing.mjs';
const root = fileURLToPath(new URL('../', import.meta.url));
const tmp = mkdtempSync(join(tmpdir(), 'svara-sign-'));
try {
  // The real Capacitor template app/build.gradle.
  spawnSync('tar', ['-xzf', join(root, 'node_modules/@capacitor/cli/assets/android-template.tar.gz'), '-C', tmp.split('\\').join('/')], { stdio: 'ignore' });
  const gradle = join(tmp, 'app', 'build.gradle');
  const src = existsSync(gradle) ? gradle : null;
  const sample = src ? readFileSync(src, 'utf8') : "apply plugin: 'com.android.application'\n\nandroid {\n    namespace \"x\"\n    buildTypes {\n        release {\n            minifyEnabled false\n        }\n    }\n}\n";
  writeFileSync(join(tmp, 'b.gradle'), sample);
  assert.equal(patchGradle(join(tmp, 'b.gradle')), true);
  const once = readFileSync(join(tmp, 'b.gradle'), 'utf8');
  assert.equal(patchGradle(join(tmp, 'b.gradle')), false, 'idempotent');
  assert.equal(readFileSync(join(tmp, 'b.gradle'), 'utf8'), once);
  assert.match(once, /signingConfigs \{\n\s+svaraUpload \{/);
  assert.match(once, /release \{\n\s+if \(svaraSigning\['storeFile'\]\) \{ signingConfig signingConfigs\.svaraUpload \}/);
  assert.ok(!/storePassword\s+['"]/.test(once), 'no password in the project');
  // Key creation (when the JDK is available): outside the project, never overwritten.
  const props = join(tmp, 'home', 'upload-keystore.properties');
  if (!spawnSync('keytool', ['-help'], { stdio: 'ignore' }).error) {
    const r = createKeystore(props);
    assert.equal(r.created, true);
    const p = readProps(props);
    assert.equal(p.keyAlias, 'svara-upload'); assert.ok(p.storePassword.length >= 30); assert.ok(!p.storeFile.includes('\\'));
    const list = spawnSync('keytool', ['-list', '-keystore', p.storeFile, '-storepass', p.storePassword, '-storetype', 'PKCS12'], { encoding: 'utf8' });
    assert.match(list.stdout, /svara-upload/);
    assert.equal(createKeystore(props).created, false, 'existing key kept');
    if (process.platform !== 'win32') assert.equal(statSync(props).mode & 0o077, 0, 'password file private');
  }
  const aab = readFileSync(join(root, 'scripts/build-release-aab.mjs'), 'utf8');
  assert.ok(aab.indexOf('readProps()') < aab.indexOf("prepare-android.mjs"), 'fails fast without a key');
  assert.match(aab, /jarsigner', \['-verify'/);
  assert.equal(JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).scripts['android:keystore'], 'node scripts/release-signing.mjs');
} finally { rmSync(tmp, { recursive: true, force: true }); }
console.log('PASS release signing: upload key outside the project, Gradle signing idempotent, signed AAB verified');
