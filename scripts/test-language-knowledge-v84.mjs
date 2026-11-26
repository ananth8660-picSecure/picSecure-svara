// v8.4 guard: the chosen voice language is the language Svara answers and speaks in; general questions get answers.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { runProbe } from './lib/ts-probe.mjs';
const root = fileURLToPath(new URL('../', import.meta.url));
const read = p => readFileSync(join(root, p), 'utf8');
const voice = read('src/app/core/voice.service.ts'), know = read('src/app/core/knowledge.ts');

// 1. Settings language drives answers: SDK follows it, every reply goes through the translator, speech too.
assert.match(read('packages/svara-sdk/src/assistant.ts'), /setLanguage\(lang: Lang\): void \{ this\.lang = lang; \}/);
assert.match(voice, /effect\(\(\)=>this\.core\.assistant\.setLanguage\(this\.voiceLang\(\)\)\)/);
assert.doesNotMatch(voice, /this\.reply\.set\((?!localizeReply)/, 'all replies pass through setReply/localizeReply');
assert.match(voice, /speak\(input:string\)\{const text=localizeReply\(input,this\.voiceLang\(\)\);/);

// 2. General questions: Wikipedia over HTTPS, topic words only, no cookies/referrer, timeout, can be turned off.
assert.match(know, /https:\/\/\$\{host\}\.wikipedia\.org\/w\/api\.php/);
assert.match(know, /credentials: 'omit', referrerPolicy: 'no-referrer'/);
assert.match(know, /navigator\.onLine === false/); assert.match(know, /ctrl\.abort\(\), timeoutMs/);
assert.match(voice, /this\.pref\.onlineAnswers\(\)\?queryOf\(asked\):null/);
assert.match(read('src/app/features/settings.component.ts'), /prefs\.onlineAnswers\.set\(!prefs\.onlineAnswers\(\)\)/);
assert.match(read('src/app/core/legal-content.ts'), /only the words of a general question are sent over HTTPS, without your account, voice, contacts or history, to Wikipedia, DuckDuckGo and MDN/);

// 3. Behaviour (Node with TypeScript stripping).
const probe = `
import { topicOf } from ${JSON.stringify(pathToFileURL(join(root, 'src/app/core/knowledge.ts')).href)};
import { localizeReply } from ${JSON.stringify(pathToFileURL(join(root, 'src/app/core/reply-i18n.ts')).href)};
const eq = (a, b, m) => { if (a !== b) { console.error('MISMATCH', m, JSON.stringify(a)); process.exitCode = 1; } };
for (const [q, t] of [['who is APJ Abdul Kalam','APJ Abdul Kalam'],['Hyderabad ante enti','Hyderabad'],['హైదరాబాద్ అంటే ఏమిటి','హైదరాబాద్'],['ताजमहल क्या है','ताजमहल'],['Modi evaru','Modi'],['tell me about Mahatma Gandhi','Mahatma Gandhi'],['who are you',null],['what is the time',null],['what is your name',null]]) eq(topicOf(q), t, q);
eq(localizeReply('Opening the phone dialer for 98480. Confirm the call yourself. No call has been placed by Svara.', 'te'), '98480 కోసం డయలర్ తెరుస్తున్నాను. కాల్ మీరే నొక్కండి.', 'dialer te');
eq(localizeReply('You have no upcoming alarms to cancel.', 'hi'), 'कोई आने वाला अलार्म नहीं है.', 'alarms hi');
eq(localizeReply('Some reply', 'en'), 'Some reply', 'english unchanged');
eq(localizeReply('ఇప్పుడు సమయం 9:00', 'hi'), 'ఇప్పుడు సమయం 9:00', 'already localized');`;
const r = runProbe(probe, root);
if (/bad option/.test(r.stderr || '')) console.log('  (behaviour cases skipped: this Node has no TypeScript stripping)');
else { if (r.status !== 0) console.error(r.stderr); assert.equal(r.status, 0); }
// 4. Anything not understood goes to Wikipedia (whole question when it isn't framed), in the chosen language via
//    Wikipedia's own language links; the whole intro is read aloud, sentence by sentence, in an Indian voice.
assert.match(voice, /queryOf\(asked\)/); assert.match(know, /&lllang=\$\{other\}/); assert.match(know, /byTitle\(want, en\.link/);
assert.match(know, /text\.length <= 1500/);
const web = read('packages/svara-voice/src/web.ts');
assert.match(web, /export function splitForSpeech/); assert.match(web, /u\.onend = next;/);
assert.match(web, /export async function pickIndianVoice/); assert.match(web, /en: 'en-IN', te: 'te-IN', hi: 'hi-IN'/);
assert.match(read('packages/svara-voice/android/src/main/java/in/picsecure/svara/voice/SvaraVoicePlugin.kt'), /v\.locale\.country == "IN"/);
assert.match(voice, /void SvaraVoice\.speak\(\{text,language:lang,rate\}\)/, 'one speech path on every platform');
assert.match(read('packages/svara-sdk/src/skills/chat.ts'), /was founded and built by \$\{founder\}/, 'who built PicSecure');
console.log('PASS v8.4 language + knowledge: answers and voice follow the chosen language, Wikipedia for general questions');
