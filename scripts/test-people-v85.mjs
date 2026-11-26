// "Hey Svara, this is Ananth" → Svara learns that voice and from then on answers "Yes, Ananth?"; "who am I?"; people
// list with forget; never confuses two people (no name rather than a wrong one).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { runProbe } from './lib/ts-probe.mjs';
const root = fileURLToPath(new URL('..', import.meta.url));
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const kt = 'packages/svara-voice/android/src/main/java/in/picsecure/svara/voice/';

const r = runProbe(`import {introName,asksWhoIAm} from './src/app/core/people-intro.ts';
console.log(JSON.stringify({names:['Hey Svara this is Ananth','my name is Ravi Teja','call me Ammu','nenu Ananth','naa peru Ananth','నా పేరు అనంత్','mera naam Priya hai','main Priya hoon','मैं प्रिया हूँ',
 'i am hungry','I am going to market','I am from Hyderabad','nenu market ki veltunna','main ghar par hoon','I am fine','nenu evaru'].map(introName),
 who:['who am I','nenu evaru','मैं कौन हूँ','who are you'].map(asksWhoIAm)}));`, root);
assert.equal(r.status, 0, r.stderr);
const g = JSON.parse(r.stdout);
assert.deepEqual(g.names, ['Ananth', 'Ravi Teja', 'Ammu', 'Ananth', 'Ananth', 'అనంత్', 'Priya', 'Priya', 'प्रिया', null, null, null, null, null, null, null]);
assert.deepEqual(g.who, [true, true, true, false]);

const voice = read('src/app/core/voice.service.ts');
assert.match(voice, /const intro=introName\(command\);\n if\(intro\)\{void this\.learnPerson\(intro,command\);return;\}/);
assert.match(voice, /SvaraVoice\.startEnrollment\(\{userKey,language:lang,personName:name\}\)/);
assert.match(voice, /async answerWake\(person\?:string(?:,background=false)?\)[\s\S]{0,600}PEOPLE_TEXT\.wake\[lang\]/, '"Yes, Ananth?"');
assert.match(voice, /this\.speakerName\.set\(result\.person\|\|null\)/);
assert.match(voice, /const PEOPLE_TEXT:Record<'start'[^\n]*,Record<Lang,string>>=\{/);
assert.match(read('src/app/core/wake.service.ts'), /addListener\('wake', e => this\.onWake\?\.\(e\.person \|\| undefined(?:, e\.source === 'background')?(?:, e\.command \|\| undefined)?\)\)/);
assert.match(read('src/app/app.component.ts'), /this\.voice\.answerWake\(person(?:,background)?\)/);
assert.match(read('src/app/features/voice-id.component.ts'), /@for\(p of people\(\);track p\.id\)[\s\S]{0,200}forget\(p\)/);

const plugin = read(kt + 'SvaraVoicePlugin.kt');
assert.match(plugin, /if \(session\.person != null\) \{[\s\S]{0,300}savePeople\(session\.userKey, People\.upsert\(loadPeople/, 'named voices go to the people list, not Voice ID');
assert.match(plugin, /store\.saveSealed\(userKey, PEOPLE_BLOB, People\.encode\(people\)\)/, 'encrypted with the phone key');
assert.match(plugin, /People\.identify\(people, v, outcome\.frames, MIN_PERSON_FRAMES\)/);
assert.match(plugin, /@PluginMethod fun listPeople[\s\S]{0,400}put\("name", it\.name\)/);
assert.ok(!/put\("centroid"|put\("vector"/.test(plugin), 'voice numbers never leave native code');
assert.match(plugin, /!knowsPeople && OnDeviceListener\.usable/, 'Svara\'s own audio when it must tell who speaks');
const svc = read(kt + 'SvaraWakeService.kt');
assert.match(svc, /onWake\(whoSaid\(models, phrase\)(?:, sureWake)?\)/);
assert.match(svc, /WakeState\.woke\("service", person\)/);
assert.match(read(kt + 'People.kt'), /if \(scored\.size > 1 && best\.score - scored\[1\]\.score < MARGIN\) return null/);
assert.match(read('packages/svara-voice/test/run-kotlin-tests.mjs'), /PeopleTest\.kt/);
const ui = read('src/app/core/ui-text.ts');
for (const k of ['peopleTitle', 'peopleBody', 'peopleEmpty', 'peopleForget', 'peopleForgetQ', 'peopleForgetMsg']) assert.equal((ui.match(new RegExp(`\\b${k}:`, 'g')) || []).length, 3, k);
assert.match(read('src/app/core/legal-content.ts'), /People who introduce themselves/);
console.log('PASS people: introduce by voice, greeted by name, who am I, forget, never a wrong name');
