// Installs the debug APK on a phone connected by USB (USB debugging on) and, when Android refuses, says exactly why and
// fixes what can be fixed: an older build on the phone (version downgrade) is replaced; a Svara signed with another
// key is replaced with --replace (removes Svara's data on that phone — Android allows nothing else).
//   npm run android:install
//   npm run android:install -- --replace
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { adbPath, androidEnv } from './lib/android-env.mjs';

/** Android's install failure codes → what it means and what to do (also used by tests). */
export const REASONS = {
  INSTALL_FAILED_UPDATE_INCOMPATIBLE: 'Svara on this phone was signed with a different key (another computer or build). Android only lets the same key update it. Run: npm run android:install -- --replace   (removes Svara and its data on this phone, then installs).',
  INSTALL_FAILED_VERSION_DOWNGRADE: 'The phone has a newer Svara version. Installing this one over it…',
  INSTALL_FAILED_INSUFFICIENT_STORAGE: 'Not enough free space on the phone. Free about 600 MB and try again.',
  INSTALL_FAILED_NO_MATCHING_ABIS: 'This APK has no code for this phone\'s CPU. Build without --abi: npm run android:apk',
  INSTALL_FAILED_OLDER_SDK: 'This phone\'s Android is older than Svara supports (Android 6 or newer is needed).',
  INSTALL_FAILED_TEST_ONLY: 'This APK is marked test-only. Build it again with npm run android:apk.',
  INSTALL_FAILED_USER_RESTRICTED: 'The phone refused USB installs. On the phone: Developer options → turn on "Install via USB" (Xiaomi/Redmi/Poco: also sign in to a Mi account), then try again.',
  INSTALL_FAILED_VERIFICATION_FAILURE: 'Play Protect blocked it. On the phone: Play Store → profile → Play Protect → settings → turn off "Scan apps" for a moment, install, then turn it back on.',
  INSTALL_PARSE_FAILED_NO_CERTIFICATES: 'The APK file is damaged or unsigned. Build it again: npm run android:apk',
  INSTALL_FAILED_CONFLICTING_PROVIDER: 'Another app on the phone uses the same internal name as Svara. Uninstall older Svara/test copies and try again.',
  INSTALL_FAILED_DUPLICATE_PERMISSION: 'Another app on the phone declares the same permission as Svara. Uninstall older Svara/test copies and try again.',
};
export const reasonOf = out => (String(out).match(/INSTALL_[A-Z_]+/) || [''])[0];

const isMain = !!process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href;
if (isMain) {
  const replace = process.argv.includes('--replace');
  const apk = resolve('android/app/build/outputs/apk/debug/app-debug.apk');
  if (!existsSync(apk)) { console.error('✖ No APK yet. Run: npm run android:apk'); process.exit(1); }
  const adb = adbPath(), env = androidEnv();
  const devices = spawnSync(adb, ['devices'], { encoding: 'utf8', env });
  if (devices.error) { console.error('✖ adb not found. Run: npm run android:sdk'); process.exit(1); }
  const list = devices.stdout.split('\n').slice(1).filter(l => /\tdevice$/.test(l.trim().replace(/\s+/, '\t')));
  if (!list.length) {
    console.error('✖ No phone found. On the phone: Settings → About phone → tap “Build number” 7 times, then Developer options → USB debugging ON. Connect the cable and tap “Allow”.');
    if (/unauthorized/.test(devices.stdout)) console.error('  The phone is connected but not allowed yet: unlock it and tap “Allow USB debugging”.');
    process.exit(1);
  }
  const install = extra => spawnSync(adb, ['install', '-r', ...extra, apk], { encoding: 'utf8', env });
  const pkg = 'in.picsecure.svara';
  if (replace) { console.log('Removing Svara from the phone (its data on the phone is removed too)…'); spawnSync(adb, ['uninstall', pkg], { stdio: 'inherit', env }); }
  let r = install([]);
  let why = reasonOf(r.stdout + r.stderr);
  if (why === 'INSTALL_FAILED_VERSION_DOWNGRADE') { console.log(REASONS[why]); r = install(['-d']); why = reasonOf(r.stdout + r.stderr); }
  if (r.status === 0 && !why) { console.log('✔ Installed. Open Svara on the phone.'); process.exit(0); }
  console.error(`✖ Android refused the install${why ? ` (${why})` : ''}.`);
  console.error('  ' + (REASONS[why] || (r.stdout + r.stderr).trim() || 'Unknown reason.'));
  process.exit(1);
}
