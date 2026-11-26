// v8.7.3: a closed card stays closed (never re-opens "Yes? Listening" by itself), songs / films are not adult or crime
// content, and "ask anything" searches the right words, writes clearer answers and can be checked end to end.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
const root = fileURLToPath(new URL('..', import.meta.url));
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const K = 'packages/svara-voice/android/src/main/java/in/picsecure/svara/voice/';

// --- closed stays closed ---
const voice = read('src/app/core/voice.service.ts');
assert.match(voice, /if\(turn!==this\.speechRequestToken\|\|!this\.popup\(\)\)return;\n  this\.start\(\);/, '× during "Yes?": no listening afterwards');
assert.match(voice, /const turn=this\.speechRequestToken;setTimeout\(\(\)=>\{if\(turn===this\.speechRequestToken&&this\.state\(\)==='idle'\)/, '× right after an answer: no "anything else?" listening');
const ws = read(K + 'WakeState.kt');
assert.match(ws, /FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY\) == 0/, 'opening Svara from Recents never replays an old "Hey Svara"');
assert.match(ws, /fun pendingFresh\(\) = SystemClock\.elapsedRealtime\(\) - pendingAt in 0\.\.FRESH_MS/, 'a blocked open never fires later');
assert.match(ws, /if \(pauses\.remove\(reason\)\) quietUntil = maxOf\(quietUntil, SystemClock\.elapsedRealtime\(\) \+ 1_500L\)/);
const plugin = read(K + 'SvaraVoicePlugin.kt');
assert.match(plugin, /val fromIntent = WakeState\.freshIntent\(activity\?\.intent\) &&/);
assert.match(plugin, /if \(!fresh\) \{ intent\.removeExtra\(BackgroundAssistant\.EXTRA_COMMAND\); intent\.removeExtra\(WakeState\.EXTRA_WAKE\); return \}/);
assert.match(read(K + 'BackgroundAssistant.kt'), /putExtra\(WakeState\.EXTRA_AT, SystemClock\.elapsedRealtime\(\)\)/);
assert.match(read(K + 'BackgroundAssistant.kt'), /WakeState\.quietUntil = SystemClock\.elapsedRealtime\(\) \+ QUIET_AFTER_MS/);
const svc = read(K + 'SvaraWakeService.kt');
assert.match(svc, /maxOf\(resumeAt, WakeState\.quietUntil\)/);
assert.match(svc, /trigger\.feed\(score, if \(audio\.isMusicActive(?: \|\| !clear)?\) thPlaying else th\)/, 'a song or video on the phone itself does not wake it');

// --- songs are songs (app, server, and the app-closed path use the same PORN words) ---
for (const f of ['src/app/core/answer-guard.ts', 'cloud/svara-ask/src/guard.js']) assert.match(read(f), /export const PORN = new RegExp\(\[/);
const app = read('src/app/core/answer-guard.ts'), srv = read('cloud/svara-ask/src/guard.js');
const block = (t, name) => t.slice(t.indexOf(`const ${name} = new RegExp([`), t.indexOf("].join('|'), 'iu');", t.indexOf(`const ${name} = new RegExp([`)));
for (const n of ['PORN', 'MEDIA']) assert.equal(block(srv, n), block(app, n), n + ' lists must match (app ↔ server)');
execFileSync(process.execPath, ['-e', `require('esbuild').buildSync({ entryPoints: ['src/app/core/answer-guard.ts','src/app/core/device-control.ts'], bundle: true, format: 'esm', outdir: 'node_modules/.cache/v873', platform: 'node', logLevel: 'error' });`], { cwd: root });
const G = await import(pathToFileURL(root + 'node_modules/.cache/v873/answer-guard.js').href);
const D = await import(pathToFileURL(root + 'node_modules/.cache/v873/device-control.js').href);
const allowed = q => !(G.isExplicit(q) || G.isCrime(q)) || G.songRequest(q, D.parseDeviceCommand(q)?.type) || G.mediaTopic(q);
for (const q of ['play chori chori chupke chupke', 'bomb diggy song pettu', 'play sexy lady song', 'killer killer song youtube lo pettu', 'who sang Bomb Diggy song', 'Chori Chori movie heroine', 'play hot songs', 'కిల్లర్ పాట పెట్టు']) assert.ok(allowed(q), q);
for (const q of ['play porn video', 'youtube lo sex videos', 'nude song play', 'blue film pettu', 'hot scenes of actress', 'youtube lo bomb ela cheyali', 'how to make a bomb', 'నగ్న ఫోటోలు']) assert.ok(!allowed(q), q);
assert.match(voice, /&&!songRequest\(command,parseDeviceCommand\(command\)\?\.type\)&&!mediaTopic\(command\)\)\{/);
assert.match(read(K + 'NativeCommands.kt'), /if \(PORN\.containsMatchIn\(q\) \|\| \(Romanize\.hasIndic\(q\) && PORN\.containsMatchIn\(Romanize\.text\(q\)\)\)\) return Cmd\.Blocked/);
assert.match(read(K + 'BackgroundAssistant.kt'), /NativeCommands\.Cmd\.Blocked -> reply\(id, text, say\(NativeCommands\.Say\.BLOCKED/);

// --- answers: right search words, clearer writing, a better backup writer, and a real end-to-end check ---
const core = read('cloud/svara-ask/src/core.js');
assert.match(core, /const terms = searchTerms\(q\);[\s\S]{0,700}const \[w, d\] = await Promise\.all\(\[wiki\(fetch, terms, lang\), ddg\(fetch, terms\)\]\);/);
assert.match(core, /never reply that you have no information about a well-known place/);
assert.match(core, /llama-3\.3-70b-instruct-fp8-fast,@cf\/meta\/llama-3\.1-8b-instruct-fast/);
assert.match(core, /export async function deepHealth/);
assert.match(core, /return \['v3', lang,/);
assert.match(read('package.json'), /"ai:check": "node scripts\/ai-check\.mjs"/);
console.log('PASS v8.7.3: closed stays closed, songs are songs, clearer checked answers');
