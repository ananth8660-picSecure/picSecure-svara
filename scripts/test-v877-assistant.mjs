// v8.7.7: close apps on Android, "Telugulo cheppu" re-asks without AI history, "Svara can make mistakes" note,
// Privacy 2.2 names every answer writer and the English fallback, self-healing Gemini models.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const r = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const voice = r('src/app/core/voice.service.ts'), dc = r('src/app/core/device-control.ts'), plugin = r('android-native/kotlin/SvaraAndroidPlugin.kt');
const bridge = r('scripts/install-android-bridge.mjs'), bg = r('packages/svara-voice/android/src/main/java/in/picsecure/svara/voice/BackgroundAssistant.kt');
const ui = r('src/app/core/ui-text.ts'), page = r('src/app/features/assistant.component.ts'), legal = r('src/app/core/legal-content.ts');

// Close app: native, JS, app-closed path, permission; the old "Android can't close apps" reply is gone.
assert.match(plugin, /@PluginMethod fun closeApp\(call: PluginCall\)/);
assert.match(plugin, /CATEGORY_HOME[\s\S]{0,400}SDK_INT < 34[\s\S]{0,300}killBackgroundProcesses\(pkg\)/);
assert.match(bridge, /addPermission\('KILL_BACKGROUND_PROCESSES'\)/);
assert.match(voice, /closeApp\(input:\{name:string\}\)/);
assert.match(voice, /NativeActions\.closeApp\(\{name\}\)[\s\S]{0,120}dc\('closedApp'/);
assert.doesNotMatch(dc + voice, /androidClose/);
assert.match(dc, /closedApp: \{ en: 'Closed \{app\}\.', te: '\{app\} మూసేశాను\.', hi: '\{app\} बंद कर दिया\.' \}/);
assert.match(bg, /is NativeCommands\.Cmd\.Close ->[\s\S]{0,300}closeApp\(c, cmd\.app\)/);
assert.match(bg, /private fun closeApp\(c: Context, name: String\): String\?[\s\S]{0,700}killBackgroundProcesses/);
const { parseDeviceCommand } = await import('../src/app/core/device-control.ts').catch(() => ({}));
if (parseDeviceCommand) {
  assert.deepEqual(parseDeviceCommand('youtube band cheyi'), { type: 'close-app', app: 'youtube' });
  assert.notEqual(parseDeviceCommand('close it')?.type, 'close-app');
  for (const q of ['close youtube', 'YouTube close cheyi', 'యూట్యూబ్ మూసేయి', 'यूट्यूब बंद करो']) assert.deepEqual(parseDeviceCommand(q), { type: 'close-app', app: 'youtube' }, q);
  for (const q of ['song band cheyi', 'video band', 'गाना बंद करो']) assert.deepEqual(parseDeviceCommand(q), { type: 'media', action: 'pause' }, q);
}

// "Telugulo cheppu" after an answer: same question, the requested language, no conversation sent.
const m = voice.match(/export const LANGUAGE_ONLY=(\/.+\/iu);/);
assert.ok(m, 'LANGUAGE_ONLY exported');
const LANGUAGE_ONLY = eval(m[1]);
for (const q of ['Telugulo cheppu', 'telugu lo chepu', 'in Hindi', 'hindi me batao', 'adi english lo cheppu', 'తెలుగులో చెప్పు', 'हिंदी में बताओ', 'in english please'.replace(' please', '')]) assert.ok(LANGUAGE_ONLY.test(q), q);
for (const q of ['Tirupati gurinchi telugulo cheppu', 'adi ekkada', 'how far is it from there']) assert.ok(!LANGUAGE_ONLY.test(q), q);
assert.match(voice, /const askQ=prev&&LANGUAGE_ONLY\.test\(asked\.trim\(\)\)\?prev\.q:asked;/);
assert.match(voice, /askAi\(askQ,al,[^;]*askQ!==asked\?\[\]:this\.chat\)/);

// The professional "can make mistakes" note, all three languages, shown with the conversation.
assert.match(page, /<p class="ai-note">\{\{t\(\)\.mistakesNote\}\}<\/p>/);
assert.equal((ui.match(/mistakesNote: '/g) ?? []).length, 3);
assert.match(ui, /mistakesNote: 'Svara can make mistakes\. Check important info\.'/);

// Privacy 2.2: every writer named in all languages, the English fallback and the accuracy note.
assert.match(r('src/app/core/legal-entity.ts'), /version: '2\.3'/);
assert.equal((legal.match(/Google Gemma, Groq, Mistral AI, SambaNova, Requesty, OpenRouter, Z\.ai/g) ?? []).length, 6);
assert.match(legal, /answers correctly in English/); assert.match(legal, /ఇంగ్లీష్‌లో సరైన సమాధానం/); assert.match(legal, /अंग्रेज़ी में सही जवाब/);

// Gemini models heal themselves when Google retires one.
for (const f of ['scripts/ai-cloudflare.mjs']) assert.match(r(f), /gemini-2\.5-flash,gemini-flash-latest,gemini-flash-lite-latest,gemini-2\.5-flash-lite/);
assert.match(r('cloud/svara-ask/src/core.js'), /PicSecureSvara\/8\.7\.7/);
console.log('v8.7.7 assistant: all passed');

// ── Never "Listening…" without hearing (phone) ──
const od = r('packages/svara-voice/android/src/main/java/in/picsecure/svara/voice/OnDeviceListener.kt');
// The Android phone uses the same listener as Windows: phone recogniser after "Hey Svara", time limit, "nothing heard" said.
const nativeStart = voice.slice(voice.indexOf(' async startNativeOffline(){'), voice.indexOf('  }catch(e){', voice.indexOf(' async startNativeOffline(){')));
assert.match(nativeStart, /await this\.svaraListen\(token\);\s*return;/, 'Android listens through svaraListen');
assert.doesNotMatch(nativeStart, /SvaraVoice\.listen\(/, 'no second, unguarded listener on Android');
const shared = voice.slice(voice.indexOf(' private async svaraListen(token:number){'), voice.indexOf(' async startDesktop(){'));
assert.match(shared, /phoneEngine:true/); assert.match(shared, /Promise\.race\(\[listening,/); assert.match(shared, /sayStopped\(afterAnswer\)/);
assert.doesNotMatch(shared, /startNativeOffline\(\)/, 'asking again uses start(), right on every platform');
assert.match(voice, /const LISTEN_LIMIT_MS=30000;/);
// Phone recogniser: hand over when it never starts, keep the words already heard, retry once when busy, hard cap.
assert.match(od, /if \(!ready\) end \{ cb\.failed\("ONDEVICE_HANG"\) \}/);
assert.match(od, /ERROR_NO_MATCH, SpeechRecognizer\.ERROR_SPEECH_TIMEOUT, SpeechRecognizer\.ERROR_CLIENT ->\s*end \{ cb\.done\(if \(heard\.isBlank\(\)\) null else Result\(heard/);
assert.match(od, /ERROR_RECOGNIZER_BUSY -> if \(busyRetry\)/);
assert.match(od, /TALK_LIMIT_MS = 15_000L/); assert.match(od, /fun stop\(\) \{\s*main\.removeCallbacksAndMessages\(timers\)/);
// App closed: no silent loop — no internet / mic trouble said out loud, then Svara opens to listen with its own engine.
assert.match(bg, /if \(emptyFast >= 3\) \{ trouble\(id, NativeCommands\.Say\.MIC_TROUBLE\)/);
assert.match(bg, /ERROR_NETWORK, SpeechRecognizer\.ERROR_NETWORK_TIMEOUT[\s\S]{0,200}trouble\(id, NativeCommands\.Say\.NO_INTERNET\)/);
assert.match(bg, /onResults\(results: Bundle\?\) \{ end\([^\n]*\?: heard\.ifBlank \{ null \}\)/);
assert.equal((r('packages/svara-voice/android/src/main/java/in/picsecure/svara/voice/NativeCommands.kt').match(/Say\.MIC_TROUBLE to "/g) ?? []).length, 3);
console.log('v8.7.7 listening: all passed');
assert.match(legal, /Mistral AI’s free plan, like Google’s, may use these questions/);
assert.match(r('docs/FREE-SETUP.md'), /SambaNova — skip \(needs a card now\)/);
console.log('v8.7.7 keys: all passed');
const core877 = r('cloud/svara-ask/src/core.js'), check877 = r('scripts/ai-check.mjs');
assert.match(core877, /GEMMA_MODELS = 'gemma-4-26b-a4b-it,gemma-4-31b-it'/, 'Gemma 4 only (Gemma 3 is 404 on the Gemini API)');
assert.match(check877, /console\.log\('      reason:', why\[k\]/); assert.match(check877, /HTTP 40\[13\]/);
console.log('v8.7.7 health reasons: all passed');
assert.match(core877, /if \(res\.status === 404\) \{ retire\(model\); break; \}/); assert.match(check877, /HTTP 402/);
console.log('v8.7.7 retired models: all passed');
assert.match(check877, /HTTP 50\[0-9\]/); console.log('v8.7.7 busy: all passed');

// ── "Hey Svara" heard, then the command in Telugu / Hindi letters (the phone-test failure: type works, voice didn't) ──
const { romanize, letters } = await import('../src/app/core/romanize.ts');
const { parseDeviceCommand: pdc } = await import('../src/app/core/device-control.ts');
assert.equal(letters('ఫ్లిప్‌కార్ట్'), 'phlipkaart'); assert.equal(romanize('ఓపెన్ ది యూట్యూబ్'), 'open the yootyoob');
assert.deepEqual(pdc(romanize('స్విచ్ ఆన్ ది టార్చ్ లైట్')), { type: 'flashlight', enabled: true });
assert.deepEqual(pdc(romanize('स्विच ऑफ द टॉर्च')), { type: 'flashlight', enabled: false });
assert.deepEqual(pdc(romanize('ఫ్లిప్‌కార్ట్ ఓపెన్ చై')), { type: 'open-app', app: 'phlipkaart' });
assert.deepEqual(pdc('flipkart open chai'), { type: 'open-app', app: 'flipkart' });
assert.deepEqual(pdc(romanize('ఓపెన్ ది యూట్యూబ్').replace('yootyoob', 'youtube')), { type: 'open-app', app: 'youtube' });
// Kotlin and TypeScript romanizers use the same word list.
const kt = r('packages/svara-voice/android/src/main/java/in/picsecure/svara/voice/Romanize.kt'), ts = r('src/app/core/romanize.ts');
const ktWords = [...kt.slice(kt.indexOf('private val WORDS'), kt.indexOf('private val TE_CONS')).matchAll(/"([^"]+)" to "([^"]+)"/g)].map(m => m[1] + '=' + m[2]).sort();
const tsWords = [...ts.slice(ts.indexOf('const WORDS'), ts.indexOf('const TE_CONS')).matchAll(/'([^']+)': '([^']+)'/g)].map(m => m[1] + '=' + m[2]).sort();
assert.ok(ktWords.length > 60); assert.deepEqual(tsWords, ktWords, 'same command words in the app and with the app closed');
// Voice path: every Telugu / Hindi-letter option is also tried in English letters (app names first); background
// requests that open the app go through the same choice; "Hey Svara" again = "Yes?" + listening; mic uses the phone recogniser.
assert.match(voice, /const options=heard\.flatMap\(o=>INDIC\.test\(o\.text\)&&this\.latin\(o\.text\)!==o\.text\?\[o,\{text:this\.latin\(o\.text\)/); assert.match(voice, /void import\('\.\/romanize'\)\.then\(m=>this\.rz=m\)/);
assert.match(voice, /doRequest\(text:string\)\{[^}]*this\.handle\(this\.pickHeard\(\{text\}\)\)/);
assert.match(voice, /VoiceService\.WAKE_ONLY\.test\([^;]+\)\)\{this\.state\.set\('idle'\);void this\.answerWake\(undefined,this\.background\(\)\);return;\}/);
assert.match(voice, /phoneEngine:true,/);
assert.match(voice, /stop\)\\s\+\(\?:the\\s\+\)\?listen/);
assert.match(bg, /NativeCommands\.Cmd\.Wake -> reply\(id, text, WakeText\.get\(l, WakeText\.Key\.ACK\), l, end = false\)/);
assert.match(plugin, /NativeCommands\.pickApp\(raw, apps\)/);
console.log('v8.7.7 spoken commands: all passed');
const deploy877 = r('scripts/ai-cloudflare.mjs');
assert.match(deploy877, /rl\._writeToOutput = s => \{\s*if \(!hidden\) return rl\.output\.write\(s\);/, 'keys are never echoed while typed');
assert.match(deploy877, /rl\.output\.write\('\*'\.repeat\(\[\.\.\.s\]\.length\)\)/);
console.log('v8.7.7 hidden keys: all passed');
// App closed: all the recogniser's guesses are used (a command among them wins), 5 guesses asked for.
assert.match(bg, /once\(result\?\.let \{ NativeCommands\.best\(listOf\(it\.text\) \+ it\.alternatives\) \}\)/);
assert.match(bg, /end\(NativeCommands\.best\(results\?\.getStringArrayList/); assert.match(bg, /EXTRA_MAX_RESULTS, 5\)/);
// Exa web notes after Tavily; Brave is not used (card on every plan).
assert.match(core877, /https:\/\/api\.exa\.ai\/search/); assert.doesNotMatch(core877, /api\.search\.brave\.com/);
assert.equal((legal.match(/\(Tavily, Exa, Firecrawl\)/g) ?? []).length, 6);
console.log('v8.7.7 guesses + Exa: all passed');

// ── Phone test (v8.7.7 round 3): opens really open, "Svara" while it speaks, × hides only, one-line pill ──
const pop = r('packages/svara-voice/android/src/main/java/in/picsecure/svara/voice/WakePopup.kt');
assert.match(pop, /private fun addAnchor\(c: Context\)[\s\S]{0,700}WindowManager\.LayoutParams\(1, 1, type,[\s\S]{0,200}FLAG_NOT_TOUCHABLE/, '1-px overlay keeps background app launches allowed (Android 14/15)');
assert.match(pop, /if \(anchor == null\) addAnchor\(app\)\s*main\.removeCallbacks\(autoHide\); main\.postDelayed\(autoHide, FAILSAFE_MS\)\s*if \(userHidden\) return@post/, 'anchor also while the pill is hidden');
assert.match(pop, /setOnClickListener \{ collapse\(\) \}/); assert.match(pop, /tell\("hidden"\)/);
assert.match(pop, /heard\?\.visibility = View\.GONE\s*body\?\.visibility = View\.GONE/, 'state only, no heard text / answer printed');
assert.match(bg, /"hidden" -> \{\}/);
assert.match(bg, /WakeState\.resume\(PAUSE\)\s*speak\(text, l\) \{\s*if \(id != session\) return@speak\s*WakeState\.pause\(PAUSE, 0\)/, '"Svara" heard while it speaks');
assert.match(bg, /main\.postDelayed\(\{ if \(id == session\) turn\(id\) \}, MIC_HANDOVER_MS\)/);
assert.match(bg, /if \(active\) \{ finishNow\(\); WakeState\.quietUntil = 0L; WakeState\.pause\(PAUSE, 0\) \}/, 'mic stays Svara\'s on a second wake');
assert.match(r('src/app/app.component.ts'), /action=>\{if\(action==='hidden'\)return;/, '× in the app path doesn\'t open or stop anything');
console.log('v8.7.7 open / barge-in / hide: all passed');
assert.match(core877, /every\(x => \/\^HTTP 402/); assert.match(check877, /\(v === 'off' \|\| v === 'busy'\) && why\[k\]/); console.log('v8.7.7 off/busy: all passed');
assert.match(core877, /WEB_BUDGET_MS = 6000/); assert.match(core877, /const until = Date\.now\(\) \+ \(hard \? 21000 : 15000\);\s*const written = live/); console.log('v8.7.7 web budget: all passed');
assert.match(core877, /if \(hit && !RAW_NOTE\.test/); console.log('v8.7.7 raw cache: all passed');

// ── App closed: "Yes?" then silence (recogniser got silenced audio in the background) → Svara comes in front ──
const assist = r('packages/svara-voice/android/src/main/java/in/picsecure/svara/voice/AssistActivity.kt');
const vman = r('packages/svara-voice/android/src/main/AndroidManifest.xml');
assert.match(assist, /class AssistActivity : Activity\(\)/);
assert.match(assist, /FLAG_NOT_TOUCHABLE or WindowManager\.LayoutParams\.FLAG_NOT_TOUCH_MODAL/, 'touches pass to the screen below');
assert.match(assist, /width = 1; height = 1/);
assert.match(vman, /android:name="in\.picsecure\.svara\.voice\.AssistActivity"[\s\S]{0,200}Theme\.Translucent\.NoTitleBar[\s\S]{0,80}android:taskAffinity=""[\s\S]{0,80}singleInstance[\s\S]{0,60}excludeFromRecents="true"/);
assert.match(bg, /if \(!AssistActivity\.open\(c\) \{ front = true; go\(\) \}\) \{ front = true; go\(\) \}/, 'listening starts once Svara is in front');
assert.match(bg, /speak\(ack, language\) \{ ackDone = true; go\(\) \}/);
assert.match(bg, /WakePopup\.hide\(\)\s*AssistActivity\.close\(\)/, 'closed with the conversation');

console.log('v8.7.7 assist screen: all passed');

// ── False "Yes" / sleep after silence / docs ──
const wn = r('packages/svara-voice/android/src/main/java/in/picsecure/svara/voice/WakeNet.kt'), svc = r('packages/svara-voice/android/src/main/java/in/picsecure/svara/voice/SvaraWakeService.kt');
assert.match(wn, /fun sure\(average: Float, th: Thresholds, clear: Boolean, playing: Boolean\) = clear && !playing && average >= minOf\(0\.97f, th\.score \+ SURE_MARGIN\)/);
assert.match(svc, /BackgroundAssistant\.start\(this, config\.language, person, quiet = !sure\)/);
assert.match(bg, /if \(quiet\) \{ ackDone = true; go\(\) \} else speak\(ack, language\)/, 'no "Yes?" out loud on a wake it isn\'t sure of');
assert.match(bg, /QUIET_IDLE_MS else IDLE_CLOSE_MS\)\) \{\s*finishNow\(\)\s*\}/, 'sleeps silently after the silence');
assert.doesNotMatch(bg, /if \(!heardAny\)[^\n]*Say\.DIDNT_HEAR/, 'never talks after a (possibly false) wake with nothing said');
assert.match(legal, /goes back to sleep after about 20 seconds of silence/); assert.match(legal, /20 సెకన్లు/); assert.match(legal, /20 सेकंड/);
assert.match(legal, /see-through one-pixel screen/); assert.match(legal, /పిక్సెల్ పారదర్శక/); assert.match(legal, /पिक्सेल की पारदर्शी/);
console.log('v8.7.7 sure wakes + sleep + docs: all passed');
// Personal setup: TV / other people no longer wake it through the network alone.
assert.match(svc, /if \(!WakeNet\.certain\(trigger\.lastAverage, clearNow, playingNow\)\) \{[\s\S]{0,400}WakeMatcher\.bestDistance\(p\.templates, query\)[\s\S]{0,200}PERSONAL_ASSIST[\s\S]{0,300}if \(distance > limit\) continue/);
assert.doesNotMatch(svc, /that is enough \(said\s*\n?\s*\/\/ differently/);
console.log('v8.7.7 personal + network: all passed');
assert.match(legal, /fewest false wakes, do the personal setup/); console.log('v8.7.7 personal FAQ: all passed');
// Health token: deep check only for the owner (Renewal app / ai:check); the token is never printed or committed.
const cf = r('scripts/ai-cloudflare.mjs'), tok = r('scripts/ai-token.mjs'), chk = r('scripts/ai-check.mjs'), gi = r('.gitignore');
assert.match(gi, /^\/cloud\/svara-ask\/\.health-token$/m, '.health-token is gitignored');
assert.match(cf, /secret', 'put', 'HEALTH_TOKEN'/); assert.match(cf, /randomBytes\(32\)/);
assert.doesNotMatch(cf, /console\.log\([^)]*readFileSync\(HEALTH_TOKEN_FILE/, 'deploy never prints the token');
assert.doesNotMatch(tok, /console\.\w+\([^\n]*(\(\s*token\b|[+,]\s*token\b|\$\{token)/, 'ai:token never prints the token');
assert.match(chk, /Authorization: 'Bearer ' \+ token/);
assert.match(r('package.json'), /"ai:token": "node scripts\/ai-token\.mjs"/);
console.log('v8.7.7 health token: all passed');
