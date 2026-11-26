// Google Play upload signing.
//   npm run android:keystore     one time: creates your upload key (outside the project) and its password file
//   (android:release-aab then signs automatically)
//
// Files (back both up — without them you cannot publish updates to the same Play listing):
//   ~/.svara/svara-upload.p12                 upload key (PKCS12)
//   ~/.svara/upload-keystore.properties       its location and password (read by Gradle; never in the project)
// SVARA_SIGNING_PROPERTIES may point to another properties file (e.g. on a build server).
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const propsPath = () => process.env.SVARA_SIGNING_PROPERTIES || join(homedir(), '.svara', 'upload-keystore.properties');
const MARK = '// svara-release-signing';

export function readProps(path = propsPath()) {
  if (!existsSync(path)) return null;
  const out = {};
  for (const line of readFileSync(path, 'utf8').split(/\r?\n/)) { const m = /^\s*([\w.]+)\s*=\s*(.*)$/.exec(line); if (m) out[m[1]] = m[2].trim(); }
  return out.storeFile && out.storePassword && out.keyAlias && out.keyPassword ? out : null;
}

/** Creates the upload key with the JDK's keytool. Never overwrites an existing key. */
export function createKeystore(path = propsPath()) {
  if (readProps(path)) return { created: false, path };
  const dir = dirname(path);
  mkdirSync(dir, { recursive: true });
  // Forward slashes: backslashes are escape characters in .properties files (Windows paths).
  const store = join(dir, 'svara-upload.p12').split('\\').join('/');
  if (existsSync(store)) throw new Error(`${store} exists but ${path} is missing. Restore your properties file instead of creating a new key.`);
  const password = randomBytes(24).toString('base64url');
  const r = spawnSync('keytool', ['-genkeypair', '-keystore', store, '-storetype', 'PKCS12', '-alias', 'svara-upload', '-keyalg', 'RSA', '-keysize', '4096',
    '-validity', '10000', '-storepass', password, '-keypass', password, '-dname', 'CN=PicSecure Svara, O=PicSecure, C=IN'], { encoding: 'utf8' });
  if (r.error || r.status !== 0) throw new Error('keytool failed (install JDK 17+ and make sure keytool is on PATH): ' + (r.stderr || r.error?.message || ''));
  writeFileSync(path, `# Svara Google Play upload key. Back up this file together with svara-upload.p12.\nstoreFile=${store}\nstorePassword=${password}\nkeyAlias=svara-upload\nkeyPassword=${password}\n`, { mode: 0o600 });
  try { chmodSync(path, 0o600); chmodSync(store, 0o600); } catch { /* Windows */ }
  return { created: true, path, store };
}

const DEBUG_MARK = '// svara-debug-signing';
/**
 * Debug builds (npm run android:apk) sign with the same upload key when it exists, so an installed test build can be
 * updated in place by a release APK from "npm run release:live" (Android only updates an app signed with the same key).
 */
function patchDebug(s) {
  if (s.includes(DEBUG_MARK) || !/^\s+buildTypes \{$/m.test(s)) return s;
  return s.replace(/^(\s+)buildTypes \{$/m, `$1buildTypes {\n$1    debug { ${DEBUG_MARK}\n$1        if (svaraSigning['storeFile']) { signingConfig signingConfigs.svaraUpload }\n$1    }`);
}

/** Makes the release (and debug) builds of android/app/build.gradle sign with the upload key. Idempotent. */
export function patchGradle(gradlePath) {
  let s = readFileSync(gradlePath, 'utf8');
  if (s.includes(MARK)) { const d = patchDebug(s); if (d !== s) { writeFileSync(gradlePath, d); return true; } return false; }
  const loader = `${MARK}: upload key from ~/.svara/upload-keystore.properties (or SVARA_SIGNING_PROPERTIES); never stored in the project
def svaraSigning = new Properties()
def svaraSigningFile = new File(System.getenv('SVARA_SIGNING_PROPERTIES') ?: (System.getProperty('user.home') + '/.svara/upload-keystore.properties'))
if (svaraSigningFile.exists()) { svaraSigningFile.withInputStream { svaraSigning.load(it) } }

`;
  if (!/^android \{$/m.test(s) || !/^\s+release \{$/m.test(s)) throw new Error('android/app/build.gradle does not look like the Capacitor template; add the signing config by hand');
  s = s.replace(/^android \{$/m, `${loader}android {
    signingConfigs {
        svaraUpload {
            if (svaraSigning['storeFile']) {
                storeFile file(svaraSigning['storeFile'])
                storePassword svaraSigning['storePassword']
                keyAlias svaraSigning['keyAlias']
                keyPassword svaraSigning['keyPassword']
            }
        }
    }`);
  s = s.replace(/^(\s+)release \{$/m, `$1release {\n$1    if (svaraSigning['storeFile']) { signingConfig signingConfigs.svaraUpload }`);
  s = patchDebug(s);
  writeFileSync(gradlePath, s);
  return true;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  try {
    const r = createKeystore();
    if (r.created) console.log(`Created upload key ${r.store}\nPassword file ${r.path}\nBACK UP BOTH FILES. Without them you cannot publish new versions to the same Play listing.`);
    else console.log('Upload key already set up:', r.path);
    console.log('Next: npm run android:release-aab (signed automatically). In Play Console use Play App Signing with this as the upload key.');
  } catch (e) { console.error('✖', e.message); process.exit(1); }
}
