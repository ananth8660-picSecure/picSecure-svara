// Live updates: ship a new version of the app's screens and logic to installed phones without reinstalling.
//
//   npm run live:init                         one time: signing key + where updates are hosted
//   npm run release:live -- --notes "…"       every release: version +1, build, zip, sign, upload
//
// Options: --minor | --major | --version 8.4.0   which version to release (default: next patch)
//          --notes "text"  --notes-te "…"  --notes-hi "…"   "What's new" shown in the app
//          --dry-run      everything except the upload (output stays in live-updates/public)
//          --skip-build   use the existing www/browser (tests)       --out <dir>   output folder (tests)
//          --no-bump      keep the current version (tests)
//
// Safety: updates are signed (Ed25519) with a private key that stays on this computer; the app refuses anything not
// signed by it, checks the SHA-256 of the download, and rolls back automatically if the new version does not start.
// If native code changed since the last APK build (new permission, plugin, Kotlin), the same command also builds a
// signed APK (your upload key) and publishes it: sideloaded phones show "New version — Update", download it (SHA-256
// checked), and Android's installer updates the app. Play installs are updated by Play instead (npm run android:release-aab).
//   --web-only     never build an APK (refuse if native code changed)
import { generateKeyPairSync, createPrivateKey, createPublicKey, sign } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync, chmodSync, readdirSync, rmSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { patchGradle, readProps } from './release-signing.mjs';
import { androidEnv } from './lib/android-env.mjs';
import { setListener, lastChoice } from './lib/notification-listener.mjs';
import { fileURLToPath } from 'node:url';
import { SIGNING_CONTEXT, bump, canonical, compareVersions, compatibleNatives, readJson, setVersion, sha256, zipFolder } from './lib/release-tools.mjs';

// SVARA_PROJECT_ROOT: only for the automated test, which releases a small throwaway project.
const root = process.env.SVARA_PROJECT_ROOT || fileURLToPath(new URL('../', import.meta.url));
const args = process.argv.slice(2);
const flag = name => args.includes(name);
const opt = name => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
const win = process.platform === 'win32';
const cfgPath = join(root, 'live-update.config.json');
const keyPath = process.env.SVARA_LIVE_UPDATE_KEY || join(homedir(), '.svara', 'live-update-ed25519.pem');
const fail = msg => { console.error('\n✖ ' + msg + '\n'); process.exit(1); };
const run = (cmd, a, cwd = root) => {
  const r = spawnSync(cmd, a, { cwd, stdio: 'inherit', shell: win && /^(npm|npx|firebase)$/.test(cmd) });
  if (r.error || r.status !== 0) fail(`${cmd} ${a.join(' ')} failed`);
};

const cfg = existsSync(cfgPath) ? readJson(cfgPath) : fail('live-update.config.json is missing');

if (args[0] === 'init') {
  if (!existsSync(keyPath)) {
    const { privateKey } = generateKeyPairSync('ed25519');
    mkdirSync(dirname(keyPath), { recursive: true });
    writeFileSync(keyPath, privateKey.export({ type: 'pkcs8', format: 'pem' }), { mode: 0o600 });
    try { chmodSync(keyPath, 0o600); } catch { /* Windows */ }
    console.log('Created signing key:', keyPath, '\n  Back it up somewhere safe. Without it you cannot publish updates to installed apps.');
  } else console.log('Using existing signing key:', keyPath);
  const pub = createPublicKey(createPrivateKey(readFileSync(keyPath))).export({ format: 'jwk' }).x;
  cfg.publicKey = pub;
  const project = opt('--project'), site = opt('--site');
  if (project) cfg.deploy = { ...cfg.deploy, type: 'firebase', project };
  if (site) { cfg.deploy = { ...cfg.deploy, type: 'firebase', site }; cfg.baseUrl = `https://${site}.web.app`; }
  if (opt('--base-url')) cfg.baseUrl = opt('--base-url');
  writeFileSync(cfgPath, JSON.stringify(cfg, null, 2) + '\n');
  console.log('Public key saved in live-update.config.json.');
  if (!cfg.baseUrl || (cfg.deploy?.type === 'firebase' && !cfg.deploy.project)) {
    console.log('\nNext: tell it where updates are hosted, e.g. a Firebase Hosting site in your PicSecure project:\n  npm run live:init -- --project <firebase-project-id> --site <hosting-site-name>\n  (then once: npx firebase-tools login)');
  }
  console.log('\nThen build and install the app once (npm run android:debug-apk or android:release-aab). From then on: npm run release:live');
  process.exit(0);
}

// ───────── release ─────────
if (!cfg.publicKey) fail('Run "npm run live:init" first (creates the signing key).');
if (!existsSync(keyPath)) fail(`Signing key not found at ${keyPath}. Restore your backup or set SVARA_LIVE_UPDATE_KEY.`);
const privateKey = createPrivateKey(readFileSync(keyPath));
if (createPublicKey(privateKey).export({ format: 'jwk' }).x !== cfg.publicKey) fail('This signing key does not match publicKey in live-update.config.json; installed apps would reject the update.');
const base = String(cfg.baseUrl ?? '').replace(/\/+$/, '');
if (!/^https:\/\//.test(base)) fail('Set baseUrl (https://…) in live-update.config.json, or run: npm run live:init -- --project <id> --site <site>');

// Native gate: the installed APK must already contain every native piece this version needs — otherwise a full APK.
let native = compatibleNatives(root);
const apkMode = !native.versions.length;
if (apkMode && flag('--web-only')) fail('Native code changed since the last APK/AAB build (or none was built yet). Live updates cannot change native code:\n  run without --web-only to publish a full APK update, or build with "npm run android:release-aab" for Play.');
if (apkMode && !flag('--skip-build') && !readProps()) fail(`Native code changed, so this release is a full APK, which must be signed with your upload key.\n  Run once: npm run android:keystore   (then build + install the app once with npm run android:apk, so it carries the same key)`);

const pkg = readJson(join(root, 'package.json'));
let version = pkg.version;
if (!flag('--no-bump')) {
  version = opt('--version') ?? bump(pkg.version, flag('--major') ? 'major' : flag('--minor') ? 'minor' : 'patch');
  if (compareVersions(version, pkg.version) <= 0) fail(`New version ${version} must be higher than ${pkg.version}`);
  setVersion(root, version);
}
const out = opt('--out') ?? join(root, 'live-updates');
const pub = join(out, 'public', 'android');
mkdirSync(join(pub, 'bundles'), { recursive: true });
mkdirSync(join(pub, 'apk'), { recursive: true });
const apkRecordPath = join(out, 'apk.json');
let apkRecord = existsSync(apkRecordPath) ? readJson(apkRecordPath) : null;

if (apkMode) {
  console.log(`\nNative code changed: releasing ${version} as a full APK update (and its live bundle).`);
  let apkFile = opt('--apk');
  if (!flag('--skip-build')) {
    run(process.execPath, ['scripts/prepare-android.mjs']); // web build, sync, records this native build for `version`
    const android = join(root, 'android');
    patchGradle(join(android, 'app', 'build.gradle'));
    // Same as android:apk: no notification listener unless --notifications (Play Protect blocks sideloads that declare it).
    // Same choice as the APK last built with android:apk (remembered), so an update never removes a feature.
    setListener(join(android, 'app', 'src', 'main', 'AndroidManifest.xml'), flag('--notifications') || lastChoice(android));
    const wrapper = join(android, win ? 'gradlew.bat' : 'gradlew');
    const r = win ? spawnSync(`"${wrapper}"`, ['assembleRelease', '--stacktrace', '-PsvaraAbi=arm64-v8a,armeabi-v7a'], { cwd: android, stdio: 'inherit', shell: true, env: androidEnv() })
      : spawnSync('sh', [wrapper, 'assembleRelease', '--stacktrace', '-PsvaraAbi=arm64-v8a,armeabi-v7a'], { cwd: android, stdio: 'inherit', env: androidEnv() });
    if (r.error || r.status !== 0) fail('Gradle assembleRelease failed');
    apkFile = join(android, 'app', 'build', 'outputs', 'apk', 'release', 'app-release.apk');
  }
  if (!apkFile || !existsSync(apkFile)) fail('Release APK missing after the build');
  const apk = readFileSync(apkFile);
  if (apk.length > 600 * 1024 * 1024) fail('APK is larger than 600 MB');
  const apkName = `svara-${version}.apk`;
  writeFileSync(join(pub, 'apk', apkName), apk);
  apkRecord = { version, url: `${base}/android/apk/${apkName}`, sha256: sha256(apk), size: apk.length };
  writeFileSync(apkRecordPath, JSON.stringify(apkRecord, null, 2) + '\n');
  // Keep the last 2 APKs on the host.
  readdirSync(join(pub, 'apk')).filter(f => /^svara-\d+\.\d+\.\d+\.apk$/.test(f)).sort((a, b) => compareVersions(a.slice(6, -4), b.slice(6, -4))).slice(0, -2).forEach(f => rmSync(join(pub, 'apk', f)));
  native = compatibleNatives(root);
  if (!native.versions.includes(version)) native = { ...native, versions: [...native.versions, version] };
  console.log(`APK ${apkName}: ${(apk.length / 1048576).toFixed(1)} MB, sha256 ${apkRecord.sha256.slice(0, 16)}…`);
} else {
  console.log(`\nReleasing ${version} as a live update (for installed app versions ${native.versions.join(', ')})`);
  if (!flag('--skip-build')) run('npm', ['run', 'build']);
}
const web = join(root, 'www', 'browser');
if (!existsSync(join(web, 'index.html'))) fail('www/browser/index.html missing; the build did not run');

const zip = zipFolder(web);
const zipName = `svara-${version}.zip`;
writeFileSync(join(pub, 'bundles', zipName), zip);

const notes = { en: opt('--notes') ?? '', te: opt('--notes-te') ?? opt('--notes') ?? '', hi: opt('--notes-hi') ?? opt('--notes') ?? '' };
const body = {
  app: 'in.picsecure.svara', version, native: native.versions, url: `${base}/android/bundles/${zipName}`,
  sha256: sha256(zip), size: zip.length, notes, released: new Date().toISOString(),
  // Newest full APK: phones whose installed native code can't run this bundle offer "New version — Update" with it.
  ...(apkRecord && /^https:\/\//.test(apkRecord.url) ? { apk: apkRecord } : {})
};
const signature = sign(null, Buffer.from(SIGNING_CONTEXT + canonical(body)), privateKey).toString('base64url');
writeFileSync(join(pub, 'manifest.json'), JSON.stringify({ ...body, signature }, null, 2) + '\n');
// Keep the last 5 bundles on the host (phones only ever fetch the newest).
const old = readdirSync(join(pub, 'bundles')).filter(f => /^svara-\d+\.\d+\.\d+\.zip$/.test(f))
  .sort((a, b) => compareVersions(a.slice(6, -4), b.slice(6, -4))).slice(0, -5);
old.forEach(f => rmSync(join(pub, 'bundles', f)));
writeFileSync(join(out, 'firebase.json'), JSON.stringify({ hosting: {
  ...(cfg.deploy?.site ? { site: cfg.deploy.site } : {}), public: 'public',
  headers: [
    // The app reads the manifest with fetch() from its own origin (https://localhost): without CORS the WebView blocks
    // it and every phone shows "Could not check for updates". It is public, signed data, so any origin may read it.
    { source: '**/manifest.json', headers: [{ key: 'Cache-Control', value: 'no-cache, max-age=0' }, { key: 'Access-Control-Allow-Origin', value: '*' }] },
    { source: '**/*.zip', headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }] },
    { source: '**/*.apk', headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }, { key: 'Content-Type', value: 'application/vnd.android.package-archive' }] }
  ]
} }, null, 2) + '\n');
console.log(`Bundle ${zipName}: ${(zip.length / 1024).toFixed(0)} KB, sha256 ${body.sha256.slice(0, 16)}…, signed.`);

if (flag('--dry-run')) { console.log('Dry run: not uploaded. Files are in', out); process.exit(0); }
const deploy = cfg.deploy ?? {};
if (deploy.type === 'firebase') {
  if (!deploy.project) fail('Set deploy.project (your Firebase project id) in live-update.config.json');
  run('npx', ['--yes', 'firebase-tools@13', 'deploy', '--only', 'hosting', '--project', deploy.project, '--non-interactive'], out);
} else if (deploy.type === 'command' && deploy.command) {
  const r = spawnSync(deploy.command, { cwd: out, stdio: 'inherit', shell: true });
  if (r.status !== 0) fail('Upload command failed');
} else fail('Set deploy.type to "firebase" (with project and site) or "command" (with your own upload command) in live-update.config.json');
console.log(apkMode
  ? `\n✔ ${version} is live as a full update. Phones with Svara show “New version — Update” the next time they open the app;\n  a tap downloads it and opens Android's installer (Update → Open/Done).`
  : `\n✔ ${version} is live. Phones with Svara get “Update ready” the next time they open the app.`);
