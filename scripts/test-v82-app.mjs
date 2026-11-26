// v8.2 guard: Android voice path (noise-suppressed capture, audible replies, owner-only spoken commands), one brand
// mark everywhere (adaptive + themed icon, branded splash), and Play-size-safe release packaging.
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
const root = fileURLToPath(new URL('../', import.meta.url));
const read = p => readFileSync(join(root, p), 'utf8');

// 1. Voice on Android.
const voice = read('src/app/core/voice.service.ts');
assert.match(voice, /SvaraVoice\.listen\(\{language:VOICE_CODE/, 'Android listening must use svara-voice (noise suppression, soft-voice gain)');
assert.match(voice, /verifySpeaker:enrolled/, 'Voice ID must be checked when enrolled');
assert.match(voice, /SvaraVoice\.speak\(\{text/, 'Android replies must use device text-to-speech (WebView has no speechSynthesis)');
assert.match(voice, /PUBLIC_INTENTS=new Set\(\['time','date','wake','offline-help','battery-help','cancel'\]\)/);
assert.match(voice, /speaker\.checked&&!speaker\.matched/, 'unrecognised voices must be refused for non-public commands');
assert.match(voice, /voiceLockedUntil=Date\.now\(\)\+60_000/, 'lockout after repeated mismatches');
assert.match(voice, /this\.handleSpoken\(heard,result\.speaker\)/);
assert.match(read('src/app/core/audio-level.service.ts'), /SvaraVoice\.addListener\('level'/, 'orb must react to the real mic level on Android');

// 2. One brand mark.
for (const f of ['mipmap-anydpi-v26/ic_launcher.xml', 'mipmap-anydpi-v26/ic_launcher_round.xml', 'values/ic_launcher_background.xml', 'drawable/splash.xml'].concat(
  ['mdpi', 'hdpi', 'xhdpi', 'xxhdpi', 'xxxhdpi'].flatMap(d => [`mipmap-${d}/ic_launcher.png`, `mipmap-${d}/ic_launcher_round.png`, `mipmap-${d}/ic_launcher_foreground.png`, `mipmap-${d}/ic_launcher_monochrome.png`, `drawable-${d}/svara_splash_icon.png`])))
  assert.ok(existsSync(join(root, 'branding/android/res', f)), 'missing brand resource ' + f);
assert.match(read('branding/android/res/mipmap-anydpi-v26/ic_launcher.xml'), /<monochrome android:drawable="@mipmap\/ic_launcher_monochrome"\/>/);
const web = ['src/index.html', 'src/sw.js', 'src/assets/manifest.webmanifest', 'src/app/app.component.ts', 'src/app/features/onboarding.component.ts', 'src/app/features/account-pages.component.ts'].map(read).join('\n');
assert.ok(!/svara-mark(\.svg|-\d+\.png)|svara-app-icon|svara-splash-logo|icon\.svg/.test(web), 'old logo files must not return');
assert.match(read('src/assets/manifest.webmanifest'), /"purpose": "maskable"/);
const prep = read('scripts/prepare-android.mjs');
assert.ok(prep.indexOf('apply-svara-branding.py') > prep.indexOf("'cap','sync'") && prep.indexOf('apply-svara-branding.py') < prep.indexOf('install-bundled-vosk-models.py'), 'branding must be applied after cap sync');
assert.match(read('scripts/apply-svara-branding.py'), /windowSplashScreenAnimatedIcon">@drawable\/svara_splash_anim/);
const app = read('src/app/app.component.ts');
assert.match(app, /prefers-reduced-motion: reduce/, 'brand reveal must respect reduced motion');
assert.match(app, /setTimeout\(\(\)=>this\.endIntro\(\),1050\)/, 'brand reveal must never hold the app longer than ~1.3 s');

// 3. Branding installer works on a real Capacitor template (when Python is available).
const py = spawnSync(process.platform === 'win32' ? 'py' : 'python3', ['--version']).status === 0 ? (process.platform === 'win32' ? 'py' : 'python3') : null;
const tpl = join(root, 'node_modules/@capacitor/cli/assets/android-template.tar.gz');
if (py && existsSync(tpl) && spawnSync('tar', ['--version']).status === 0) {
  const dir = mkdtempSync(join(tmpdir(), 'svara-brand-'));
  try {
    assert.equal(spawnSync('tar', ['-xzf', tpl, '-C', dir]).status, 0);
    const r = spawnSync(py, [join(root, 'scripts/apply-svara-branding.py'), '--android', dir], { encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    const styles = readFileSync(join(dir, 'app/src/main/res/values/styles.xml'), 'utf8');
    assert.match(styles, /svara_splash_anim/);
    assert.ok(!existsSync(join(dir, 'app/src/main/res/drawable/splash.png')), 'template splash.png must be removed (clashes with splash.xml)');
  } finally { rmSync(dir, { recursive: true, force: true }); }
} else console.warn('python3/tar or Capacitor template missing: branding installer run skipped');

// 4. Play size: Voice ID model in an install-time pack, each language in its own on-demand pack.
const dir = mkdtempSync(join(tmpdir(), 'svara-pack-'));
try {
  mkdirSync(join(dir, 'app'), { recursive: true });
  writeFileSync(join(dir, 'settings.gradle'), "include ':app'\n");
  writeFileSync(join(dir, 'app/build.gradle'), "apply plugin: 'com.android.application'\nandroid {\n    namespace 'x'\n}\n");
  for (const f of ['en/am/final.mdl', 'hi/am/final.mdl', 'te/am/final.mdl', 'spk/final.ext.raw']) {
    mkdirSync(join(dir, 'app/src/main/assets/vosk-models', f, '..'), { recursive: true });
    writeFileSync(join(dir, 'app/src/main/assets/vosk-models', f), 'x');
  }
  for (let i = 0; i < 2; i++) assert.equal(spawnSync(process.execPath, [join(root, 'scripts/configure-play-asset-pack.mjs'), '--android', dir]).status, 0);
  assert.ok(!existsSync(join(dir, 'app/src/main/assets/vosk-models')), 'models must leave the base module');
  assert.ok(existsSync(join(dir, 'svara_voice_models/src/main/assets/vosk-models/spk/final.ext.raw')));
  assert.match(readFileSync(join(dir, 'svara_voice_models/build.gradle'), 'utf8'), /deliveryType = "install-time"/);
  assert.equal((readFileSync(join(dir, 'settings.gradle'), 'utf8').match(/include ':svara_voice_models'/g) || []).length, 1);
  assert.equal((readFileSync(join(dir, 'app/build.gradle'), 'utf8').match(/assetPacks = \[':svara_voice_models', ':svara_lang_en', ':svara_lang_te', ':svara_lang_hi'\]/g) || []).length, 1);
  // Each language is its own on-demand pack: a phone downloads only the language its owner uses.
  for (const l of ['en', 'te', 'hi']) {
    assert.ok(existsSync(join(dir, `svara_lang_${l}/src/main/assets/vosk-models/${l}/am/final.mdl`)));
    assert.match(readFileSync(join(dir, `svara_lang_${l}/build.gradle`), 'utf8'), /deliveryType = "on-demand"/);
    assert.ok(!existsSync(join(dir, `svara_voice_models/src/main/assets/vosk-models/${l}`)));
  }
} finally { rmSync(dir, { recursive: true, force: true }); }
assert.match(read('package.json'), /"android:release-aab": "node scripts\/android-sdk-setup.mjs --check && node scripts\/build-release-aab.mjs"/);
console.log('PASS v8.2 app: Android voice + Voice ID gate + TTS, single brand mark with themed icon and splash, Play asset pack');
