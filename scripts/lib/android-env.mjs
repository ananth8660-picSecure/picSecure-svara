// Where the command-line Android toolchain lives when it was installed by `npm run android:sdk` (no Android Studio):
// ~/.svara/android-sdk and ~/.svara/jdk-21 — outside the project, next to the signing keys, never committed.
import { existsSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, delimiter } from 'node:path';
import { spawnSync } from 'node:child_process';

export const win = process.platform === 'win32';
export const svaraHome = join(homedir(), '.svara');
export const sdkDir = join(svaraHome, 'android-sdk');
export const jdkRoot = join(svaraHome, 'jdk-21');
export const SDK_PACKAGES = ['platform-tools', 'platforms;android-35', 'build-tools;35.0.0'];

/** JAVA_HOME of the JDK we unpacked (the zip/tarball has one top folder; macOS adds Contents/Home). */
export function bundledJavaHome() {
  if (!existsSync(jdkRoot)) return null;
  for (const d of readdirSync(jdkRoot)) {
    for (const home of [join(jdkRoot, d), join(jdkRoot, d, 'Contents', 'Home')])
      if (existsSync(join(home, 'bin', win ? 'java.exe' : 'java'))) return home;
  }
  return null;
}

/** Major version of `java` at JAVA_HOME (or on PATH), or 0. */
export function javaMajor(javaHome) {
  const bin = javaHome ? join(javaHome, 'bin', win ? 'java.exe' : 'java') : 'java';
  const r = spawnSync(bin, ['-version'], { encoding: 'utf8' });
  const m = `${r.stderr || ''}${r.stdout || ''}`.match(/version "(\d+)(?:\.(\d+))?/);
  if (!m) return 0;
  return m[1] === '1' ? Number(m[2]) : Number(m[1]);
}

/** The SDK to build with: ANDROID_HOME/ANDROID_SDK_ROOT if it has platforms, else ours. */
export function androidHome() {
  for (const d of [process.env.ANDROID_HOME, process.env.ANDROID_SDK_ROOT, sdkDir]) if (d && existsSync(join(d, 'platforms'))) return d;
  return null;
}

/** Environment for Gradle/adb: JDK 17+ and the SDK, preferring what the owner already has. */
export function androidEnv() {
  const env = { ...process.env };
  const ownJava = env.JAVA_HOME && javaMajor(env.JAVA_HOME) >= 17 ? env.JAVA_HOME : null;
  const javaHome = ownJava ?? bundledJavaHome();
  if (javaHome) { env.JAVA_HOME = javaHome; env.PATH = join(javaHome, 'bin') + delimiter + (env.PATH ?? env.Path ?? ''); if (win) env.Path = env.PATH; }
  const sdk = androidHome();
  if (sdk) { env.ANDROID_HOME = sdk; env.ANDROID_SDK_ROOT = sdk; env.PATH = join(sdk, 'platform-tools') + delimiter + env.PATH; if (win) env.Path = env.PATH; }
  return env;
}

/** Java 17+ available (JAVA_HOME, ours, or on PATH). */
export function javaReady() {
  return (!!process.env.JAVA_HOME && javaMajor(process.env.JAVA_HOME) >= 17) || !!bundledJavaHome() || javaMajor(null) >= 17;
}

export function adbPath() {
  const sdk = androidHome();
  const p = sdk && join(sdk, 'platform-tools', win ? 'adb.exe' : 'adb');
  return p && existsSync(p) ? p : 'adb';
}
