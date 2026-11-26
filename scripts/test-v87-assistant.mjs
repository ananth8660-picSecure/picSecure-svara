// v8.7: Svara's own wake model (also "Svara" alone; personal setup no longer blocks it), battery (rest with the screen
// off), the "Hey Svara" card over other apps + volume raise, "don't listen", Telugu/Hindi/Tenglish music + calls +
// other apps (music app, YouTube, Maps, WhatsApp), and ask-anything answers from several web sources (Gemini).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const K = 'packages/svara-voice/android/src/main/java/in/picsecure/svara/voice/';

// --- parsing: run the real TypeScript through esbuild ---
const out = execFileSync(process.execPath, ['-e', `
  require('esbuild').buildSync({ entryPoints: ['src/app/core/device-control.ts','src/app/core/translit.ts','src/app/core/ai.ts','src/app/core/ai-config.ts'], bundle: false, format: 'cjs', outdir: 'node_modules/.cache/v87', platform: 'node', logLevel: 'error' });
`], { cwd: fileURLToPath(new URL('..', import.meta.url)) });
void out;
const req = (await import('node:module')).createRequire(import.meta.url);
const dc = req('../node_modules/.cache/v87/device-control.js');
const tr = req('../node_modules/.cache/v87/translit.js');
const cases = {
  'music off chai': { type: 'media', action: 'pause' }, 'next song play chai': { type: 'media', action: 'next' },
  'పాట ఆపు': { type: 'media', action: 'pause' }, 'తర్వాతి పాట పెట్టు': { type: 'media', action: 'next' },
  'अगला गाना चलाओ': { type: 'media', action: 'next' }, 'previous song': { type: 'media', action: 'previous' },
  'naatu naatu song pettu': { type: 'play-search', query: 'naatu naatu song' }, 'youtube lo naatu naatu pettu': { type: 'youtube-search', query: 'naatu naatu' },
  'amma ki call chai': { type: 'call-contact', name: 'amma' }, 'amma ku phone chey': { type: 'call-contact', name: 'amma' },
  'అమ్మకి కాల్ చెయ్యి': { type: 'call-contact', name: 'అమ్మ' }, 'ఫోన్ చేయి అమ్మకి': { type: 'call-contact', name: 'అమ్మ' },
  'रवि को फोन लगाओ': { type: 'call-contact', name: 'रवि' }, 'call 9876543210': { type: 'call-number', number: '9876543210' },
  'call chey': { type: 'call-ask' }, 'navigate to hyderabad': { type: 'navigate', place: 'hyderabad' },
  'amma ki whatsapp lo nenu vastunna ani pampu': { type: 'whatsapp-message', name: 'amma', text: 'nenu vastunna' }
};
for (const [q, want] of Object.entries(cases)) assert.deepEqual(dc.parseDeviceCommand(q), want, q);
for (const q of ['phone lo music pettu', 'open phone', 'missed calls', 'turn off wifi']) assert.notEqual(dc.parseDeviceCommand(q)?.type, 'call-contact', q);
assert.equal(tr.romanize('అమ్మ'), 'amma'); assert.equal(tr.romanize('రవి'), 'ravi');
assert.ok(tr.nameMatch('శ్రీను', 'Srinu') >= 0.9 && tr.nameMatch('లక్ష్మి', 'Laxmi') >= 0.9 && tr.nameMatch('सुरेश', 'Ramesh') < 0.75);
assert.ok(tr.contactQueries('అమ్మ').includes('mom'), 'relations: amma ↔ Mom');
const ai = req('../node_modules/.cache/v87/ai.js');
assert.equal(ai.markdownHtml('<b>x</b>'), '<p>&lt;b&gt;x&lt;/b&gt;</p>', 'markdown is escaped');
assert.match(ai.markdownHtml('## Title\n| a | b |\n|---|---|\n| 1 | 2 |'), /<h4>Title<\/h4><div class="md-table"><table><thead><tr><th>a<\/th><th>b<\/th><\/tr><\/thead><tbody><tr><td>1<\/td><td>2<\/td><\/tr>/);

// --- wake service ---
const svc = read(K + 'SvaraWakeService.kt');
assert.match(svc, /\} else if \(netWake\) \{[\s\S]{0,900}if \(!WakeNet\.certain\([\s\S]{0,900}phrase = heard/, 'personal setup: the network alone wakes only when certain, else the owner\'s recordings must agree (v8.7.7)');
assert.match(svc, /config\.pauseScreenOff && !power\.isInteractive && !charging -> "paused_screen"/, 'battery: rest with the screen off');
assert.match(svc, /VolumeBoost\.raise\(this, noisy = segmenter\.noiseFloor > NOISY_FLOOR\)/);
// v8.7.2: not on screen → Svara itself answers in the card over other apps (the app may be gone); nothing opens.
assert.match(svc, /if \(WakeState\.appVisible && WakeState\.sink != null\) \{ WakeState\.woke\("service", person\); return \}\s*\/\/[^\n]*\n[^\n]*\n\s*if \(BackgroundAssistant\.supported\(this\)\) \{ BackgroundAssistant\.start/, 'answers in a card over other apps, nothing opens');
assert.match(read(K + 'VolumeBoost.kt'), /if \(cur >= target\) return/, 'never lowers the volume');
assert.match(read(K + 'WakePopup.kt'), /TYPE_APPLICATION_OVERLAY/);
assert.match(read(K + 'WakeState.kt'), /val pauseScreenOff: Boolean = true/);
const plugin = read(K + 'SvaraVoicePlugin.kt');
for (const m of ['wakePopup', 'restoreVolume', 'boostVolume']) assert.match(plugin, new RegExp(`@PluginMethod fun ${m}\\(`));
const nat = read('android-native/kotlin/SvaraAndroidPlugin.kt');
assert.match(nat, /@PluginMethod fun launchAction\(/); assert.match(nat, /INTENT_ACTION_MEDIA_PLAY_FROM_SEARCH/); assert.match(nat, /google\.navigation:q=/); assert.match(nat, /https:\/\/wa\.me\//);
assert.match(nat, /@PluginMethod fun listContacts\(/);
assert.match(read('src/app/app.component.ts'), /void App\.minimizeApp\(\)/, 'leaving keeps the app alive for the card');
const voice = read('src/app/core/voice.service.ts');
assert.match(voice, /async answerWake\(person\?:string,background=false\)/);
assert.match(voice, /void SvaraVoice\.wakePopup\(\{show:true/);
assert.match(voice, /effect\(\(\)=>\{if\(!this\.popup\(\)\)void SvaraVoice\.restoreVolume\(\)/);
assert.match(voice, /private async resolveContact\(name:string\)/);
assert.match(voice, /const ai=cachedAi\?JSON\.parse\(cachedAi\) as AiAnswer:await askAi\(/, 'ask-anything first when configured');
assert.match(voice, /this\.speak\(spoken\?\?\(isMarkdown\(answer\)\?plainText\(answer\):answer\)\)/, 'speaks the short version, shows the full one');
assert.match(read('src/app/features/wake.component.ts'), /toggleScreenOff\(\)/);
// --- server ---
const core = read('functions/ai-core.js');
assert.match(core, /tools: \[\{ google_search: \{\} \}\]/); assert.match(core, /Never mention websites, sources/);
assert.match(read('functions/index.js'), /exports\.ask = onRequest\(\{ region: 'asia-south1', secrets: \[GEMINI_KEY\]/);
assert.match(read('package.json'), /"ai:deploy": "node scripts\/ai-server\.mjs"/);
// v8.7.5: the screen-off description lives on the Hey Svara screen itself (SCREEN_OFF_TEXT, EN/TE/HI).
assert.match(read('src/app/features/wake.component.ts'), /const SCREEN_OFF_TEXT = \{\n en: '[^']+',\n te: '[^']+',\n hi: '[^']+',/);
for (const k of ['wakeScreenOffTitle', 'homeTown', 'homeTownDesc']) assert.equal((read('src/app/core/ui-text.ts').match(new RegExp('\\b' + k + ':', 'g')) || []).length, 3, k);
console.log('PASS v8.7: own wake model, battery, card over apps, volume, music/calls/apps in TE/HI/EN, ask-anything');
