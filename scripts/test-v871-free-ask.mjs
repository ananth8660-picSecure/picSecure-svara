// v8.7.1: free ask-anything (Cloudflare Worker + D1 SQL answer store + Gemini free / Workers AI, several sources, no
// card anywhere), offline panchangam on the phone, the thinking animation, tap-an-answer-to-hear-it and the
// "answers on screen only" switch.
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
const root = fileURLToPath(new URL('..', import.meta.url));
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

// --- panchangam: the real TypeScript, run ---
execFileSync(process.execPath, ['-e', `require('esbuild').buildSync({ entryPoints: ['src/app/core/panchangam.ts'], bundle: true, format: 'esm', outfile: 'node_modules/.cache/v871/panchangam.mjs', platform: 'node', logLevel: 'error' });`], { cwd: root });
const P = await import(pathToFileURL(root + 'node_modules/.cache/v871/panchangam.mjs').href);
const nellore = P.findPlace('', 'నెల్లూరు');
assert.deepEqual(nellore, { name: 'Nellore', lat: 14.443, lon: 79.987 }, 'home town in Telugu script');
assert.equal(P.findPlace('guntur lo panchangam', 'nellore').name, 'Guntur', 'a town in the question wins');
const day = P.panchangam(Date.UTC(2026, 10, 24, 6), nellore.lat, nellore.lon, 'te');
assert.equal(day.tithi.name, 'పౌర్ణమి'); assert.equal(day.masa, 'కార్తీకం'); assert.equal(day.nakshatra.name, 'కృత్తిక'); assert.equal(day.vaara, 'మంగళవారం');
assert.equal(day.samvatsara, 'పరాభవ');
assert.equal(P.panchangam(Date.UTC(2026, 2, 15, 6), 17.385, 78.487, 'te').samvatsara, 'విశ్వావసు', 'before Ugadi 2026: Vishvavasu');
const rise = new Date(day.sunrise + 5.5 * 3600000); assert.ok(rise.getUTCHours() === 6 && rise.getUTCMinutes() >= 5 && rise.getUTCMinutes() <= 25, 'Nellore sunrise ~6:15');
assert.ok(day.rahu[0] > day.sunrise && day.rahu[1] < day.sunset, 'rahu kalam inside the day');
const ans = P.panchangamAnswer({ kind: 'day', offset: 0 }, Date.UTC(2026, 10, 24, 6), nellore, 'te', 'ee roju panchangam');
assert.match(ans.spoken, /పౌర్ణమి/); assert.match(ans.detail, /\| రాహుకాలం \|/);
assert.match(P.panchangamAnswer({ kind: 'next', what: 'amavasya' }, Date.UTC(2026, 10, 24, 6), nellore, 'en').spoken, /December 2026/);

// --- understanding panchangam questions (always loaded, small) ---
execFileSync(process.execPath, ['-e', `require('esbuild').buildSync({ entryPoints: ['src/app/core/panchangam-ask.ts'], bundle: true, format: 'esm', outfile: 'node_modules/.cache/v871/ask.mjs', platform: 'node', logLevel: 'error' });`], { cwd: root });
const A = await import(pathToFileURL(root + 'node_modules/.cache/v871/ask.mjs').href);
assert.deepEqual(A.panchangamAsk('ee roju panchangam'), { kind: 'day', offset: 0 });
assert.deepEqual(A.panchangamAsk('repu tithi enti'), { kind: 'day', offset: 1 });
assert.deepEqual(A.panchangamAsk('next amavasya eppudu'), { kind: 'next', what: 'amavasya' });
assert.deepEqual(A.panchangamAsk('పౌర్ణమి ఎప్పుడు'), { kind: 'next', what: 'purnima' });
assert.deepEqual(A.panchangamAsk('आज का पंचांग'), { kind: 'day', offset: 0 });
assert.equal(A.panchangamAsk('what is the time'), null);
const voice = read('src/app/core/voice.service.ts');
assert.match(voice, /await import\('\.\/panchangam'\)/, 'the calculation loads only when asked (small start-up)');
assert.ok(voice.indexOf('const pa=panchangamAsk(asked)') < voice.indexOf('this.pref.onlineAnswers()&&hasAi()'), 'panchangam answered on the phone before any server');

// --- the free server ---
for (const f of ['cloud/svara-ask/src/core.js', 'cloud/svara-ask/src/index.js', 'cloud/svara-ask/test/core.test.mjs', 'scripts/ai-cloudflare.mjs']) assert.ok(existsSync(new URL('../' + f, import.meta.url)), f);
const core = read('cloud/svara-ask/src/core.js');
// v8.7.5: Google Search grounding only on Gemini 2.5 Flash / Flash-Lite, which include it free (500 a day, shared; no
// card on the account → over the limit it refuses, never charges).
assert.match(core, /for \(const model of \['gemini-2\.5-flash', 'gemini-2\.5-flash-lite'\]\)[\s\S]{0,600}tools: \[\{ google_search: \{\} \}\]/, 'live search only on the free-grounding models');
assert.match(core, /api\.tavily\.com/); assert.match(core, /api\.firecrawl\.dev/); assert.match(core, /wikipedia\.org/); assert.match(core, /api\.duckduckgo\.com/);
assert.match(core, /env\.AI\.run/, 'Workers AI backup writer');
assert.match(core, /CREATE TABLE IF NOT EXISTS answers/, 'D1 SQL answer store');
assert.match(core, /privateParts/, 'phone numbers / e-mails removed before anything leaves');
const pkg = read('package.json');
assert.match(pkg, /"ai:deploy:free": "node scripts\/ai-cloudflare\.mjs"/); assert.match(pkg, /"test:ask-server"/);
const cf = await import(pathToFileURL(root + 'scripts/ai-cloudflare.mjs').href);
assert.ok(cf.ASK_URL.test('https://svara-ask.ananth.workers.dev/ask') && !cf.ASK_URL.test('https://evil.example/ask'));
assert.equal(cf.workerUrl('Deployed svara-ask\n  https://svara-ask.ab-c.workers.dev\n'), 'https://svara-ask.ab-c.workers.dev');
assert.throws(() => cf.wranglerToml('bad id'));
assert.ok(cf.keyOk('AQ.Ab8RN6LtC4SiQl3wLD_rGMqMZfx34PQj7E42Wd') && cf.keyOk('tvly-dev-abc123XYZ') && cf.keyOk('fc-8c28b27dd5ba4bf9') && !cf.keyOk('tvly key with spaces')
  && cf.keyOk('rqsty-sk-Abc12+De/fGh34+IjK56/Lm78==') && !cf.keyOk('"rqsty-sk-quoted"') && !cf.keyOk('rqsty sk spaced key'));
assert.equal(cf.mask('tvly-dev-abc123XYZ'), 'tvly…XYZ', 'only a hint of the key is printed');
const cfSrc = read('scripts/ai-cloudflare.mjs');
assert.ok(cfSrc.indexOf('values[name] = v;') < cfSrc.indexOf("must(['secret', 'put', name]"), 'every key is read before any is saved (Windows paste bug)');
const err = "X [ERROR] More than one account available\n    `Ananth8660@gmail.com's Account`: `afebc094a24c6cb2dbc02c5220848af5`\n    `PG Management`: `c719a806b79fc5dd08d34a322c354552`\n";
assert.deepEqual(cf.accountsFrom(err).map(a => a.name), ["Ananth8660@gmail.com's Account", 'PG Management'], 'several Cloudflare accounts: listed to choose');
assert.equal(cf.accountsFrom('│ Account Name │ Account ID │\n│ PicSecure HealthOps │ c8a51156bbb07616934fdcb5489aae88 │')[0].id, 'c8a51156bbb07616934fdcb5489aae88');
assert.match(cf.wranglerToml('0f2c1d7e-1111-4222-8333-444455556666', undefined, 'afebc094a24c6cb2dbc02c5220848af5'), /account_id = "afebc094a24c6cb2dbc02c5220848af5"/);
assert.match(read('.gitignore'), /\/cloud\/svara-ask\/\.account/);
assert.equal(cf.jsonArray('▲ [WARNING] update available\n[{"uuid":"0f2c1d7e-1111-4222-8333-444455556666","name":"svara-answers"}]')[0].name, 'svara-answers', 'wrangler warnings before the JSON');
assert.deepEqual(cf.jsonArray('[WARNING] nothing'), []);
assert.match(cf.deployHint('You need to register a workers.dev subdomain'), /workers\.dev name/);
assert.match(cf.deployHint('Authentication error [code: 10000]'), /wrangler logout/);
assert.match(read('.gitignore'), /\/cloud\/svara-ask\/wrangler\.toml/, 'generated config (database id) not committed');
assert.match(read('desktop/main.cjs'), /ASK_SERVER_HOST = \/\^svara-ask\\\.\[a-z0-9-\]\+\\\.workers\\\.dev\$\//, 'Windows app may reach the Worker');
const test = execFileSync(process.execPath, ['--test', 'cloud/svara-ask/test/core.test.mjs'], { cwd: root, encoding: 'utf8' });
assert.match(test, /# fail 0/);

// --- thinking, tap to hear, on-screen only ---
const asst = read('src/app/features/assistant.component.ts');
assert.match(asst, /<svara-thinking\/>/); assert.match(asst, /\(click\)="hear\(\$event,turn\.reply\)"/); assert.match(asst, /voice\.toggleSpeaking\(\)/);
assert.match(voice, /readAloud\(text:string\)\{/); assert.match(voice, /toggleSpeaking\(\)\{/);
const popup = read('src/app/shared/wake-popup.component.ts');
assert.match(popup, /wake-popup-speak/); assert.match(popup, /<svara-thinking \[compact\]="true"\/>/);
assert.match(read('packages/svara-voice/android/src/main/java/in/picsecure/svara/voice/WakePopup.kt'), /tell\("speak"\)/, 'card over other apps: 🔊');
assert.match(read('src/app/app.component.ts'), /action==='speak'\)this\.voice\.readAloud/);
const ui = read('src/app/core/ui-text.ts');
for (const k of ['thinkingSvara', 'readAloudOn', 'readAloudOff', 'tapToHear', 'stopReading']) assert.equal(ui.split(`  ${k}: '`).length - 1, 3, k + ' in EN/TE/HI');
assert.match(read('src/styles.scss'), /prefers-reduced-motion: reduce\) \{ \.think-(?:orbit|mark)/);

// --- policy says what really happens ---
const legal = read('src/app/core/legal-content.ts');
assert.equal((legal.match(/Cloudflare/g) ?? []).length >= 3, true); assert.match(legal, /free tier: Google may use these questions/);
assert.match(read('src/app/core/legal-entity.ts'), /version: '(?:1\.[7-9]|[2-9]\.\d)'/);
// Terms and capabilities also say what v8.7 does, in all three languages.
for (const w of ['Tavily, Exa, Firecrawl', 'Open-Meteo', 'openWakeWord', 'LibriTTS']) assert.equal(legal.split(w).length - 1 >= 3, true, w + ' in EN/TE/HI');
assert.equal((legal.match(/name: '(Panchangam|పంచాంగం|पंचांग)'/g) ?? []).length, 3, 'panchangam capability in EN/TE/HI');
assert.match(legal, /Panchangam times are calculated on your phone and can differ/);
// --- the mark, alive: animated splash (Android 12+) and in-app states from one geometry ---
assert.match(read('branding/android/res/drawable-anydpi-v31/svara_splash_anim.xml'), /<animated-vector[\s\S]*android:name="top"[\s\S]*translateX/);
assert.match(read('branding/android/res/drawable/svara_splash_anim.xml'), /@drawable\/svara_splash_icon/, 'still mark before Android 12');
assert.match(read('scripts/apply-svara-branding.py'), /windowSplashScreenAnimationDuration">700/);
const markCmp = read('src/app/shared/svara-mark.component.ts');
assert.match(markCmp, /'intro' \| 'idle' \| 'listening' \| 'thinking' \| 'speaking'/);
assert.match(read('src/app/app.component.ts'), /<svara-mark state="intro" \[size\]="148"\/>/);
assert.match(read('src/app/features/assistant.component.ts'), /<svara-mark \[state\]="markState\(\)"/);
assert.match(read('src/app/shared/wake-popup.component.ts'), /<svara-mark \[state\]="markState\(\)" \[size\]="(?:40|32)"\/>/);
assert.match(read('src/styles.scss'), /prefers-reduced-motion: reduce\) \{ \.svara-mark/);
// --- Chrome: mic stays listening; English always has a voice ---
assert.match(read('src/app/core/audio-level.service.ts'), /Browser tab: the browser's own speech recognition owns the microphone[\s\S]*return false;/, 'no second mic capture next to browser recognition');
assert.match(voice, /r\.onerror=\(e:any\)=>\{\n    if\(this\.recognition!==r\)return;/); assert.match(voice, /r\.onend=\(\)=>\{clearTimeout\(silence\);clearTimeout\(cap\);if\(this\.recognition!==r\)return;/);
execFileSync(process.execPath, ['-e', `require('esbuild').buildSync({ entryPoints: ['packages/svara-voice/src/web.ts'], bundle: true, format: 'esm', outfile: 'node_modules/.cache/v871/web.mjs', platform: 'node', logLevel: 'error', external: ['@capacitor/core'] });`], { cwd: root });
const W = await import(pathToFileURL(root + 'node_modules/.cache/v871/web.mjs').href).catch(() => null);
if (W?.pickIndianVoice) {
  const synth = vs => ({ getVoices: () => vs });
  const v = (name, lang, localService = false) => ({ name, lang, localService });
  const chrome = [v('Microsoft David - English (United States)', 'en-US', true), v('Google US English', 'en-US'), v('Google UK English Female', 'en-GB'), v('Google हिन्दी', 'hi-IN')];
  assert.equal((await W.pickIndianVoice(synth(chrome), 'en-IN')).name, 'Google UK English Female', 'English: a clear voice, not silence');
  assert.equal((await W.pickIndianVoice(synth(chrome), 'hi-IN')).name, 'Google हिन्दी');
  assert.equal(await W.pickIndianVoice(synth(chrome), 'te-IN'), null, 'Telugu is never read by another language voice');
  assert.equal((await W.pickIndianVoice(synth([...chrome, v('Microsoft Heera - English (India)', 'en-IN', true)]), 'en-IN')).name, 'Microsoft Heera - English (India)', 'Indian voice first');
}
assert.match(voice, /if\(Capacitor\.getPlatform\(\)!=='android'&&this\.voiceMissing\(\)===lang\)\{this\.listenAgain\(\);return;\}/, 'no speaking→idle flash when the browser has no voice for the language');
assert.match(voice, /\.then\(\(\)=>\{if\(this\.voiceMissing\(\)===lang\)this\.voiceMissing\.set\(null\);\}\)/, 'the note goes only after a reply was really spoken');
// --- adult / crime guard on the server is word-for-word the app's ---
{ const app = read('src/app/core/answer-guard.ts'), srv = read('cloud/svara-ask/src/guard.js');
  const block = (t, name) => t.slice(t.indexOf(`const ${name} = new RegExp([`), t.indexOf("].join('|'), 'iu');", t.indexOf(`const ${name} = new RegExp([`)));
  for (const n of ['EXPLICIT', 'CRIME']) assert.equal(block(srv, n), block(app, n), n + ' lists must match (app ↔ server)');
  const intl = t => t.slice(t.indexOf('export const INTERNALS = new RegExp(['), t.indexOf("].join('|'), 'iu');", t.indexOf('export const INTERNALS')));
  assert.ok(intl(app).length > 100 && intl(srv) === intl(app), 'INTERNALS (how Svara works is private) must match (app ↔ server)');
  assert.match(read('src/app/core/voice.service.ts'), /if\(asksForSource\(command\)\|\|asksInternals\(command\)\)/);
  assert.match(core, /import \{ NO_SOURCE, asksForSource, asksInternals, isCrime, isExplicit(?:, mediaTopic, refuse, PORN)? \} from '\.\/guard\.js'/); assert.match(core, /isExplicit\(parsed\.spoken \+ ' ' \+ parsed\.detail\)/); }
console.log('PASS v8.7.1: free ask-anything server (D1 + several sources), offline panchangam, thinking, tap to hear, on-screen only');
