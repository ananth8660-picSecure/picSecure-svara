// One-time Android toolchain without Android Studio: JDK 21 (if you have no JDK 17+) and the Android SDK command-line
// tools, platform 35, build-tools 35 and platform-tools (adb), installed into ~/.svara. Then: npm run android:apk
// Re-running is safe: anything already installed is kept. Licences are shown by Google's sdkmanager and accepted for you.
import { existsSync, mkdirSync, rmSync, renameSync, writeFileSync, readdirSync, createWriteStream } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { win, svaraHome, sdkDir, jdkRoot, SDK_PACKAGES, bundledJavaHome, javaMajor, androidEnv, androidHome, javaReady } from './lib/android-env.mjs';

// --check: used before a build, so a missing toolchain is reported in seconds instead of after the web build.
if (process.argv.includes('--check')) {
  if (androidHome() && javaReady()) process.exit(0);
  console.error(`✖ ${!javaReady() ? 'Java 17+' : 'Android SDK'} not found. Run once:  npm run android:sdk   (no Android Studio needed)`);
  process.exit(1);
}

const os = win ? 'win' : process.platform === 'darwin' ? 'mac' : 'linux';
const arch = process.arch === 'arm64' ? 'aarch64' : 'x64';
// Google's command-line tools builds, newest first (the first one that downloads is used).
const CMDLINE_BUILDS = ['13114758', '11076708'];
const JDK_URL = process.env.SVARA_JDK_URL || `https://aka.ms/download-jdk/microsoft-jdk-21-${os === 'win' ? 'windows' : os === 'mac' ? 'macos' : 'linux'}-${arch}.${os === 'win' ? 'zip' : 'tar.gz'}`;

const step = m => console.log('\n▶ ' + m);
const fail = m => { console.error('✖ ' + m); process.exit(1); };

async function download(url, file) {
  const res = await fetch(url, { redirect: 'follow' });
  if (!res.ok || !res.body) throw new Error(`${res.status} ${url}`);
  await pipeline(Readable.fromWeb(res.body), createWriteStream(file));
}
/** Windows 10+ and macOS tar read zip files; Linux uses unzip for zips. */
function unpack(archive, dest) {
  mkdirSync(dest, { recursive: true });
  const zip = archive.endsWith('.zip');
  const r = zip && os === 'linux' ? spawnSync('unzip', ['-q', '-o', archive, '-d', dest], { stdio: 'inherit' })
    : spawnSync('tar', ['-xf', archive, '-C', dest], { stdio: 'inherit' });
  if (r.error || r.status !== 0) fail(`Could not unpack ${archive}${zip && os === 'linux' ? ' (install unzip)' : ''}`);
}

mkdirSync(svaraHome, { recursive: true });

// 1. Java 17+ (Gradle needs it). Use yours if you have one, else Microsoft OpenJDK 21 into ~/.svara/jdk-21.
step('Java');
const own = process.env.JAVA_HOME && javaMajor(process.env.JAVA_HOME) >= 17 ? process.env.JAVA_HOME : null;
if (own || bundledJavaHome()) console.log('  ok:', own ?? bundledJavaHome());
else if (javaMajor(null) >= 17) console.log('  ok: java on PATH (version ' + javaMajor(null) + ')');
else {
  const file = join(svaraHome, JDK_URL.split('/').pop());
  console.log('  downloading Microsoft OpenJDK 21 …');
  try { await download(JDK_URL, file); } catch (e) { fail(`JDK download failed (${e.message}). Install JDK 21 yourself (Windows: winget install Microsoft.OpenJDK.21) and run again.`); }
  rmSync(jdkRoot, { recursive: true, force: true }); unpack(file, jdkRoot); rmSync(file, { force: true });
  if (!bundledJavaHome()) fail('JDK unpacked but java was not found in ' + jdkRoot);
  console.log('  ok:', bundledJavaHome());
}

// 2. Command-line tools → ~/.svara/android-sdk/cmdline-tools/latest
step('Android SDK command-line tools');
const latest = join(sdkDir, 'cmdline-tools', 'latest');
const sdkmanager = join(latest, 'bin', win ? 'sdkmanager.bat' : 'sdkmanager');
if (existsSync(sdkmanager)) console.log('  ok:', latest);
else {
  const tmp = join(svaraHome, 'cmdline-tools-download');
  let file = null;
  for (const b of CMDLINE_BUILDS) {
    const url = `${process.env.SVARA_SDK_MIRROR || 'https://dl.google.com/android/repository'}/commandlinetools-${os}-${b}_latest.zip`;
    const f = join(svaraHome, `commandlinetools-${b}.zip`);
    try { console.log('  downloading', url); await download(url, f); file = f; break; } catch (e) { console.log('  not available:', e.message); }
  }
  if (!file) fail('Could not download the Android command-line tools. Check your internet connection and run again.');
  rmSync(tmp, { recursive: true, force: true }); unpack(file, tmp); rmSync(file, { force: true });
  const inner = readdirSync(tmp).includes('cmdline-tools') ? join(tmp, 'cmdline-tools') : tmp;
  mkdirSync(join(sdkDir, 'cmdline-tools'), { recursive: true });
  rmSync(latest, { recursive: true, force: true });
  renameSync(inner, latest);
  rmSync(tmp, { recursive: true, force: true });
  if (!existsSync(sdkmanager)) fail('sdkmanager missing after unpacking');
  console.log('  ok:', latest);
}

// 3. Licences + packages. sdkmanager asks y/N for each licence: answered "y" through stdin.
const env = { ...androidEnv(), ANDROID_HOME: sdkDir, ANDROID_SDK_ROOT: sdkDir };
// quiet: the licence texts are long; they are accepted without printing them (the final line still shows).
const sdk = (args, input, quiet = false) => {
  const out = quiet ? 'pipe' : 'inherit';
  const r = win ? spawnSync(`"${sdkmanager}"`, [`--sdk_root="${sdkDir}"`, ...args.map(a => `"${a}"`)], { env, shell: true, input, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: [input ? 'pipe' : 'inherit', out, 'inherit'] })
    : spawnSync(sdkmanager, [`--sdk_root=${sdkDir}`, ...args], { env, input, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: [input ? 'pipe' : 'inherit', out, 'inherit'] });
  if (quiet && r.stdout) console.log('  ' + (r.stdout.trim().split(/\r?\n/).filter(l => /licen[sc]es? accepted|accepted/i.test(l)).pop() ?? 'done'));
  if (r.error || r.status !== 0) fail('sdkmanager ' + args.join(' ') + ' failed');
};
step('Accepting Android SDK licences');
sdk(['--licenses'], 'y\n'.repeat(40), true);
step('Installing ' + SDK_PACKAGES.join(', ') + ' (about 300 MB, first time only)');
sdk(SDK_PACKAGES);

// 4. Point an existing android/ project at this SDK too (Gradle also reads ANDROID_HOME from our build scripts).
const local = join('android', 'local.properties');
if (existsSync('android')) writeFileSync(local, `sdk.dir=${sdkDir.replace(/\\/g, '\\\\').replace(/:/g, '\\:')}\n`);

console.log(`\n✔ Android toolchain ready in ${svaraHome}\n  Next: npm run android:apk   (builds the APK)\n        npm run android:install (installs it on a phone connected by USB)`);
