// v8.7.5: answers like a real assistant — today's facts (live search), follow-ups ("Telugulo cheppu"), the reply
// language, no false "sorry", distances for any town, "No, clear", one premium "Svara is thinking", and the voice side:
// commands after "Hey Svara" heard by the phone's recogniser, "silent avvu", fewer false wakes, a hideable notice.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
const root = fileURLToPath(new URL('..', import.meta.url));
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const K = 'packages/svara-voice/android/src/main/java/in/picsecure/svara/voice/';

// --- app ↔ server: same reply-language and follow-up rules ---
const ai = read('src/app/core/ai.ts'), core = read('cloud/svara-ask/src/core.js');
const body = (t, start) => { const i = t.indexOf(start); return t.slice(t.indexOf('{', i), t.indexOf('\n}\n', i)); };
assert.equal(body(ai, 'export function answerLang('), body(core, 'export function answerLang('), 'answerLang identical (app ↔ server)');
const fu = t => t.slice(t.indexOf('export const FOLLOW_UP ='), t.indexOf('\n', t.indexOf('export const FOLLOW_UP =')));
assert.equal(fu(ai), fu(core), 'FOLLOW_UP identical (app ↔ server)');
const voice = read('src/app/core/voice.service.ts');
assert.match(voice, /const prev=this\.lastAsk&&(?:Date\.now\(\)-this\.lastAsk\.at<120000&&)?FOLLOW_UP\.test\(asked\)\?this\.lastAsk:null;/);
assert.match(voice, /await askAi\(askQ,al,this\.pref\.homeTown\(\)\.trim\(\)\|\|undefined,30000,askQ!==asked\?\[\]:this\.chat\)/);
assert.match(voice, /const requestedLanguage=answerAgain\?null:parseLanguageSwitch\(command\)/, '"Telugu lo cheppu" after an answer re-answers, does not switch the app');
// --- server: live search, refusals passed over, time limit, search words ---
assert.match(core, /const \[live, notes\] = await Promise\.all\(\[fresh \? writeLive\(asks, sys, deps\.env, deps\.fetch, liveUntil\) : null/);
assert.match(core, /if \(raw\.trim\(\) && !REFUSAL\.test\(raw\)\) return raw;/);
assert.doesNotMatch(core, /finishReason === 'SAFETY'[^\n]*return 'blocked'/, "a writer's own safety stop never becomes Svara's \"sorry\"");
assert.match(core, /threshold: category === 'HARM_CATEGORY_SEXUALLY_EXPLICIT' \? 'BLOCK_LOW_AND_ABOVE' : 'BLOCK_MEDIUM_AND_ABOVE'/);
assert.match(core, /DEFAULT_MODELS = 'gemini-2\.5-flash,gemini-flash-latest,gemini-flash-lite-latest,gemini-2\.5-flash-lite'/);
assert.match(read('scripts/ai-cloudflare.mjs'), /models = 'gemini-2\.5-flash,gemini-flash-latest,gemini-flash-lite-latest,gemini-2\.5-flash-lite'/);
// --- distance: instructions stripped, unknown towns asked of the server ---
execFileSync(process.execPath, ['-e', `require('esbuild').buildSync({ entryPoints: ['src/app/core/geo.ts'], bundle: true, format: 'esm', outfile: 'node_modules/.cache/v875/geo.mjs', platform: 'node', logLevel: 'error', loader: { '.json': 'json' } });`], { cwd: root });
const G = await import(pathToFileURL(root + 'node_modules/.cache/v875/geo.mjs').href);
assert.deepEqual(G.parseTrip('Chimakurthy nundi ongole ki entha distance Ikkade chepu maps open cheyaku'), { from: 'Chimakurthy', to: 'ongole', how: false });
assert.match(voice, /if\(\(!to\|\|\(trip\.from&&!from\)\)&&online&&hasAi\(\)\)\{/);
// --- "No, clear": no to the question, then "clear" for the same notifications ---
assert.match(voice, /const both=command\.trim\(\)\.match\(\/\^\(no\|nope/);
// --- one premium "Svara is thinking" ---
const think = read('src/app/shared/thinking.component.ts');
assert.match(think, /<svara-mark state="thinking"/); assert.match(think, /t\(\)\.thinkingSvara/); assert.doesNotMatch(think, /steps/);
assert.match(read('src/app/features/assistant.component.ts'), /<p class="hint" \[class\.quiet\]="voice\.state\(\)==='thinking'&&turns\(\)\.length>0">/);
assert.match(read('src/styles.scss'), /\.voice-stage \{ position: relative; display: flex; flex-direction: column;/, 'the stage is always one column');
// --- voice: phone recogniser after "Hey Svara", quiet words, false wakes, the notice ---
assert.match(voice, /verifySpeaker:enrolled&&this\.pref\.ownerVoiceOnly\(\)&&!wakeTurn,phoneEngine:true/);
assert.match(read(K + 'SvaraVoicePlugin.kt'), /val phone = call\.getBoolean\("phoneEngine", false\) == true && !verify/);
assert.match(read(K + 'OnDeviceListener.kt'), /SpeechRecognizer\.createSpeechRecognizer\(context\)/);
assert.doesNotMatch(read(K + 'OnDeviceListener.kt'), /LANGUAGE_SWITCH/, 'no experimental language-switch extras');
assert.match(voice, /\|silent\|be silent\|silent \(\?:avvu/); assert.match(voice, /DONE=\/\^\(\?:ok\|okay\|/);
assert.match(read(K + 'SvaraWakeService.kt'), /netWake = trigger\.feed\(score, if \(audio\.isMusicActive \|\| !clear\) thPlaying else th\)/);
assert.match(read('packages/svara-voice/test/WakeNetTest.kt'), /a minute of faint talking far away never wakes it/);
assert.match(read(K + 'SvaraWakeService.kt'), /\.setOngoing\(false\)/);
assert.match(read(K + 'SvaraVoicePlugin.kt'), /"listeningNotice" -> /);
assert.match(read('src/app/features/wake.component.ts'), /open\('listeningNotice'\)/);
console.log('PASS v8.7.5: live facts, follow-ups, reply language, no false sorry, any distance, No-clear, Svara is thinking, phone recogniser after the wake, silent, fewer false wakes');
