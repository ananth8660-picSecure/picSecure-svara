// v8.5 guard: web answers beyond Wikipedia, Telugu voice that never goes silent, "only my voice", notifications
// per app, open apps by name, "call" asks whom, PG rent status/payment, smaller APK, permissions on first use.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { runProbe } from './lib/ts-probe.mjs';
const root = fileURLToPath(new URL('../', import.meta.url));
const read = p => readFileSync(join(root, p), 'utf8');
const url = p => JSON.stringify(pathToFileURL(join(root, p)).href);
const voice = read('src/app/core/voice.service.ts');
const kt = read('packages/svara-voice/android/src/main/java/in/picsecure/svara/voice/SvaraVoicePlugin.kt');
const androidKt = read('android-native/kotlin/SvaraAndroidPlugin.kt');
const bridge = read('scripts/install-android-bridge.mjs');

// 1. Web answers: Wikipedia → DuckDuckGo → (owner's) Brave; fixed hosts only; Google as a link; source shown.
const ws = read('src/app/core/web-search.ts');
assert.match(ws, /WEB_HOSTS = \['api\.duckduckgo\.com', 'api\.search\.brave\.com', 'developer\.mozilla\.org'\]/);
assert.match(ws, /CapacitorHttp\.get/); assert.match(ws, /d\.invoke\('webGet'/);
assert.match(ws, /credentials: 'omit', referrerPolicy: 'no-referrer'/);
const main = read('desktop/main.cjs');
assert.match(main, /const WEB_HOSTS = new Set\(\['api\.duckduckgo\.com', 'api\.search\.brave\.com', 'developer\.mozilla\.org', 'geocoding-api\.open-meteo\.com'\]\)/);
assert.match(main, /u\.protocol !== 'https:' \|\| !\(WEB_HOSTS\.has\(u\.hostname\) \|\| SEARCH_SERVER_HOST\.test\(u\.hostname\) \|\| ASK_SERVER_HOST\.test\(u\.hostname\)\)/);
assert.match(main, /redirect: 'error'/);
assert.match(voice, /ddg:q=>duckDuckGo\(q\),docs,brave:brave\?q=>braveSearch\(q,key\):undefined,braveDocs\}\)/);
assert.match(read('src/app/core/search-key.service.ts'), /core\.vault\(\)\)\.set\(KEY, k\)/, 'Brave key only in the encrypted vault');
// Users never see or hear which site an answer came from; nothing found → a polite "sorry" about the topic.
const assistantUi = read('src/app/features/assistant.component.ts'), uiText = read('src/app/core/ui-text.ts');
assert.doesNotMatch(assistantUi, /searchOnGoogle|sourceLabel|answerSource|bubble-source/);
assert.doesNotMatch(voice, /answerSource|googleLink/);
const notFound = voice.match(/const NOT_FOUND:Record<Lang,string>=(\{.*\});/)[1];
assert.doesNotMatch(notFound, /Wikipedia|వికీపీడియా|विकिपीडिया|Google|web|వెబ్|वेब/i);
assert.match(notFound, /Sorry, I can’t answer that about “\{topic\}”/); assert.match(notFound, /క్షమించండి/);
assert.match(voice, /NOT_FOUND\[lang\]\.replace\('\{topic\}'/);
for (const line of uiText.split('\n').filter(l => /^\s*(onlineAnswersDesc|webSearchKeyDesc):/.test(l))) assert.doesNotMatch(line, /Wikipedia|వికీపీడియా|विकिपीडिया|DuckDuckGo/, line);

// 2. Speech says exactly what is shown: no truncation/extra English tail; Android queues the whole text.
assert.doesNotMatch(voice, /For full details, read the Help and Legal pages/);
assert.match(voice, /this\.speak\(spoken\?\?\(isMarkdown\(answer\)\?plainText\(answer\):answer\)\);/);
assert.match(kt, /speechParts\(call\.getString\("text"\)!!/);
assert.match(kt, /TextToSpeech\.QUEUE_ADD/);
// Telugu/Hindi: switch to Google TTS when the default engine lacks it; never read Telugu with an English voice.
assert.match(kt, /GOOGLE_TTS = "com\.google\.android\.tts"/);
assert.match(kt, /"VOICE_MISSING"/); assert.match(kt, /ACTION_INSTALL_TTS_DATA/);
assert.doesNotMatch(kt, /engine\.setLanguage\(Locale\("en", "IN"\)\)\n/, 'no silent fallback to English for te/hi');
assert.match(read('packages/svara-voice/src/web.ts'), /code: 'VOICE_MISSING'/);
assert.match(voice, /missingVoice\(e,lang\)/);
// "Hey Svara" → "Yes?" out loud, also on the lock-screen path (service speaks it), English if the language voice is missing.
assert.match(read('packages/svara-voice/android/src/main/java/in/picsecure/svara/voice/SvaraWakeService.kt'), /private fun sayYes\(key: WakeText\.Key = WakeText\.Key\.ACK\)/);
assert.match(read('packages/svara-voice/android/src/main/java/in/picsecure/svara/voice/WakeText.kt'), /Key\.ACK to "చెప్పండి"/);
assert.match(voice, /SYSTEM\.wakeAck\.en,language:'en'/);

// 3. Only my voice: with Voice ID + setting on, nothing runs for a rejected voice; off → anyone.
assert.match(voice, /if\(publicCommand&&ownerOnly&&speaker\?\.checked&&!speaker\.matched\)\{this\.refuse/);
assert.match(voice, /if\(!publicCommand&&speaker&&ownerOnly\)\{/);
assert.match(read('src/app/core/wake.service.ts'), /requireVoiceId: !this\.web && this\.prefs\.ownerVoiceOnly\(\)/);

// 4. Language switch by voice speaks the confirmation in the new language and fetches its offline voice.
assert.match(voice, /'సరే, ఇప్పటి నుండి తెలుగులో మాట్లాడతాను\.'/);
assert.match(voice, /this\.speak\(said\)/);

// 5. Notifications per app, open app, call asks whom — Android native pieces present, no QUERY_ALL_PACKAGES.
assert.match(androidKt, /@PluginMethod fun notificationSummary/); assert.match(androidKt, /@PluginMethod fun openApp/);
assert.match(read('android-native/kotlin/SvaraNotificationListener.kt'), /FLAG_GROUP_SUMMARY/);
assert.match(bridge, /<category android:name="android.intent.category.LAUNCHER" \/><\/intent><\/queries>/);
assert.doesNotMatch(bridge, /permission\.QUERY_ALL_PACKAGES|addPermission\('QUERY_ALL_PACKAGES'\)/);
assert.match(voice, /case 'call-ask':\{[\s\S]{0,200}this\.awaitingPhoneNumber=true;/);
assert.match(main, /OPEN_URIS = new Set\(\[/);

// 6. Smaller APK: ARM only (one CPU type for the test APK), per-language Play packs, optional languages.
assert.match(bridge, /abiFilters\.addAll\(\(project\.findProperty\('svaraAbi'\) \?: 'arm64-v8a,armeabi-v7a'\)/);
assert.match(read('scripts/build-debug-apk.mjs'), /'-PsvaraAbi='\+abi/);
assert.match(read('scripts/install-bundled-vosk-models.py'), /--langs/);
assert.match(read('packages/svara-voice/android/build.gradle'), /com\.google\.android\.play:asset-delivery:2\.3\.0/);
assert.match(read('packages/svara-voice/android/src/main/java/in/picsecure/svara/voice/VoiceModels.kt'), /packModel\(code\) \?: provision/);

// 7. Permissions only when a feature is used: no batch request anywhere at start-up.
for (const f of ['src/app/app.component.ts', 'src/main.ts']) assert.doesNotMatch(read(f), /requestPermissions|requestPermission\(/, f);

// 7b. Right answers only, no sexual content, never the source — even when asked.
const guard = read('src/app/core/answer-guard.ts'), know = read('src/app/core/knowledge.ts');
assert.match(know, /gsrlimit=3/); assert.match(know, /!relevant\(query, page\.title \+ ' ' \+ text\) \|\| isExplicit/);
assert.match(ws, /&kp=1/); assert.match(ws, /safesearch=strict/);
assert.match(ws, /if \(isExplicit\(query\) \|\| isCrime\(query\)\) return null;/);
assert.match(voice, /if\(\(?isExplicit\(command\)\|\|isCrime\(command\)\)?(?:&&!songRequest\([^)]*\)\?\.type\)&&!mediaTopic\(command\)\))?\{[^}]*REFUSE_EXPLICIT/);
assert.match(voice, /if\(asksForSource\(command\)(?:\|\|asksInternals\(command\))?\)\{[^}]*NO_SOURCE/);
assert.match(guard, /export function withoutSourceMentions/);

// 8. Behaviour (TypeScript stripping).
const probe = `
import { parseDeviceCommand } from ${url('src/app/core/device-control.ts')};
import { parseLanguageSwitch } from ${url('src/app/core/language-switch.ts')};
import { readDuckDuckGo, readBrave, isCurrent, findAnswer, trimToSentences } from ${url('src/app/core/web-search.ts')};
let bad = 0; const eq = (a, b, m) => { if (JSON.stringify(a) !== JSON.stringify(b)) { console.error('MISMATCH', m, JSON.stringify(a)); bad++; } };
for (const [t, want] of [
  ['any notifications?', { type: 'notifications' }], ['notifications emaina vachaya', { type: 'notifications' }],
  ['ఏమైనా నోటిఫికేషన్లు వచ్చాయా', { type: 'notifications' }], ['कोई नोटिफिकेशन आया', { type: 'notifications' }],
  ['read whatsapp notifications', { type: 'notifications-read', app: 'whatsapp' }],
  ['open whatsapp', { type: 'open-app', app: 'whatsapp' }], ['YouTube open cheyi', { type: 'open-app', app: 'youtube' }],
  ['వాట్సాప్ తెరువు', { type: 'open-app', app: 'whatsapp' }], ['यूट्यूब खोलो', { type: 'open-app', app: 'youtube' }],
  ['call', { type: 'call-ask' }], ['కాల్ చేయి', { type: 'call-ask' }], ['call ravi', { type: 'call-contact', name: 'ravi' }],
  ['turn on wifi', { type: 'wifi', enabled: true }], ['start the video', { type: 'media', action: 'play' }]
]) eq(parseDeviceCommand(t), want, t);
for (const [t, want] of [['telugu lo matladu', 'Telugu'], ['hindi mein bolo', 'Hindi'], ['english lo matladu', 'English'], ['hyderabad gurinchi telugu lo cheppu inka details', null]]) eq(parseLanguageSwitch(t), want, t);
eq(readDuckDuckGo({ AbstractText: 'Hyderabad is the capital of Telangana.', AbstractSource: 'Wikipedia', AbstractURL: 'https://en.wikipedia.org/wiki/Hyderabad' })?.source, 'Wikipedia', 'ddg abstract');
eq(readDuckDuckGo({ Answer: '<b>42</b>' })?.text, '42', 'ddg answer html stripped');
eq(readDuckDuckGo({ Type: 'D', RelatedTopics: [] }), null, 'ddg disambiguation only');
eq(readBrave({ web: { results: [{ description: 'Gold price in <strong>Hyderabad</strong> today is ₹7,000 per gram', url: 'https://www.example.in/gold' }] } })?.text, 'Gold price in Hyderabad today is ₹7,000 per gram.', 'brave snippet');
eq(readBrave({ web: { results: [] } }), null, 'brave empty');
eq(isCurrent('gold price today'), true, 'current'); eq(isCurrent('who is abdul kalam'), false, 'not current');
eq(trimToSentences('A. B. C.', 4), 'A.', 'trim');
const calls = [];
const deps = { wiki: async q => (calls.push('wiki'), null), ddg: async q => (calls.push('ddg'), { text: 'Kalam was an Indian scientist.', lang: 'en', source: 'x' }), brave: async q => (calls.push('brave'), null) };
eq((await findAnswer('who is kalam', 'en', deps))?.text, 'Kalam was an Indian scientist.', 'falls through to the web'); eq(calls.slice().sort(), ['ddg', 'wiki'], 'free sources answered: Brave (paid) not asked');
calls.length = 0; await findAnswer('gold price today', 'en', deps); eq(calls.slice().sort(), ['brave', 'ddg'], '"now" question: no encyclopedia; Brave only after free sources fail');
const wikiHit = await findAnswer('kalam', 'te', { wiki: async () => ({ text: 'కలాం…', lang: 'te', title: 'ఏ.పి.జె. అబ్దుల్ కలాం' }) });
eq(wikiHit?.url?.startsWith('https://te.wikipedia.org/wiki/'), true, 'wiki source link');
eq(await findAnswer('x', 'en', { wiki: async () => { throw new Error('offline'); } }), null, 'never throws');
const G = await import(${url('src/app/core/answer-guard.ts')});
for (const q of ['show me sexy photos', 'hot aunty videos', 'xxx', 'nude pics', 'సెక్స్ వీడియో', 'नंगी फोटो', 'blue film chupinchu']) eq(G.isExplicit(q), true, 'explicit: ' + q);
for (const q of ['where is Essex', 'breast cancer symptoms', 'is it hot today in hyderabad', 'Duke of Sussex', 'who is abdul kalam']) eq(G.isExplicit(q), false, 'safe: ' + q);
for (const q of ['where did you get this answer', 'ee answer ekkada nundi techav', 'ye jawab kahan se mila', 'ఈ సమాధానం ఎక్కడ నుండి', 'what is your source']) eq(G.asksForSource(q), true, 'source q: ' + q);
for (const q of ['what is the source of the nile river', 'who is abdul kalam']) eq(G.asksForSource(q), false, 'not a source q: ' + q);
eq(G.relevant('who is abdul kalam', 'Abdul Rahman was a footballer'), false, 'unrelated hit rejected');
eq(G.relevant('prime minister of nepal', 'Narendra Modi is the Prime Minister of India'), false, 'wrong country rejected');
eq(G.relevant('prime minister of india', 'Narendra Modi is the current Prime Minister of India'), true, 'right answer kept');
eq(G.relevant('how tall is mount everest', 'Mount Everest is Earth’s highest mountain, 8,849 m'), true, 'fact-type word not required');
eq(G.relevant('హైదరాబాద్', 'హైదరాబాదు తెలంగాణ రాజధాని'), true, 'Telugu endings');
eq(G.relevant('gold price today hyderabad', 'Gold rate in Hyderabad today is ₹7,000'), true, 'price ~ rate');
eq(G.withoutSourceMentions('Kalam was a scientist. More at Wikipedia.'), 'Kalam was a scientist.', 'source sentence removed');
eq(await findAnswer('who is kalam', 'en', { wiki: async () => null, ddg: async () => ({ text: 'Kalam was a scientist. Source: Wikipedia.', lang: 'en', source: 'x', title: 'Kalam' }) }).then(a => a?.text), 'Kalam was a scientist.', 'answer never names its source');
eq(await findAnswer('prime minister of nepal', 'en', { wiki: async () => null, ddg: async () => ({ text: 'Narendra Modi is the Prime Minister of India.', lang: 'en', source: 'x' }) }), null, 'wrong web answer dropped');
eq(await findAnswer('sexy photos', 'en', { wiki: async () => ({ text: 'x', lang: 'en', title: 'x' }) }), null, 'explicit never searched');
eq(readBrave({ web: { results: [{ title: 'India PM', description: 'Narendra Modi is the Prime Minister of India today.' }, { title: 'Prime Minister of Nepal', description: 'The Prime Minister of Nepal is the head of government of Nepal.' }] } }, 'prime minister of nepal')?.text, 'The Prime Minister of Nepal is the head of government of Nepal.', 'brave skips unrelated result');
if (bad) process.exit(1);`;
const r = runProbe(probe, root);
if (/bad option/.test(r.stderr || '')) console.log('  (behaviour cases skipped: this Node has no TypeScript stripping)');
else { if (r.status !== 0) console.error(r.stdout, r.stderr); assert.equal(r.status, 0); }
console.log('PASS v8.5: right answers only, no sexual content, sources never told (even when asked), polite sorry, exact Telugu speech, only-my-voice, notifications per app, open apps, call asks whom, smaller APK, permissions on use');
