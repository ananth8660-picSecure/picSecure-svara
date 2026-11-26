// Regressions from a phone test: Hey Svara setup/recognition/conversation, "hello" answered as a song, natural phrasings
// of notifications/calls, permission guidance, confusing call card. Should behave like Siri / Google Assistant.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { runProbe } from './lib/ts-probe.mjs';
const root = fileURLToPath(new URL('..', import.meta.url));
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

// Natural phrasings → the right device command.
const r = runProbe(`import {parseDeviceCommand as p} from './src/app/core/device-control.ts';
console.log(JSON.stringify(['is there any notifications','hey svara is there any notifications','naaku emaina notifications vachaya','whatsapp lo emaina notifications vachaya','is there any whatsapp notifications','amma ki call cheyyi','amma ku phone chey','make a call to ravi','stop announcing notifications'].map(q=>p(q))));`, root);
assert.equal(r.status, 0, r.stderr);
const got = JSON.parse(r.stdout);
assert.deepEqual(got.map(c => c?.type), ['notifications', 'notifications', 'notifications', 'notifications-read', 'notifications-read', 'call-contact', 'call-contact', 'call-contact', 'announce']);
assert.equal(got[3].app, 'whatsapp'); assert.equal(got[5].name, 'amma');

// Bare words are not searched blindly; greetings (even repeated) are greetings.
const k = runProbe(`import {queryOf,bareSubject} from './src/app/core/knowledge.ts';
console.log(JSON.stringify([queryOf('hello hello'),queryOf('Ramayana'),bareSubject('Ramayana'),queryOf('who is Abdul Kalam'),bareSubject('who is Abdul Kalam'),queryOf('tell me about Ramayana')]));`, root);
assert.equal(k.status, 0, k.stderr);
assert.deepEqual(JSON.parse(k.stdout), [null, null, 'Ramayana', 'Abdul Kalam', null, 'Ramayana']);
const chat = read('packages/svara-sdk/src/skills/chat.ts');
assert.match(chat, /'\(hello\|hi\|hey\|hai\|hii\|namaste\) \(hello\|hi\|hey\|hai\|hii\|namaste\) \[svara\|swara\]'/, '"hello hello" is a greeting');
const voice = read('src/app/core/voice.service.ts');
assert.match(voice, /const CLARIFY:Record<Lang,string>=\{en:'[^']*',te:'[^']*',hi:'[^']*'\}/, 'asks what they want to know');
assert.match(voice, /if\(!found&&bare\)\{this\.pendingTopic=/);
assert.match(voice, /command='tell me about '\+asked\.topic/, '"yes" / "tell me" answers the asked topic');

// Conversation after "Hey Svara": keeps listening until silence / "thanks" / stop.
assert.match(voice, /this\.stop\(\);(?:const turn=this\.speechRequestToken;)?this\.conversation=true;(?:this\.wakeTurn=true;)?this\.log\('“Hey Svara” — answering'[^;]*\);this\.transcript\.set\(''\);this\.setReply\(ackText\)/);
assert.match(voice, /if\(this\.conversation&&this\.pref\.speakReplies\(\)&&this\.speakingSupported\)\{if\(VoiceService\.DONE\.test/);
assert.match(voice, /if\(!heard\)\{this\.log\([^;]*\);this\.conversation=false;/);
assert.match(voice, / stop\(\)\{this\.speechRequestToken\+\+;this\.conversation=false;/);

// Missing permission: say so, open the right settings, or say to do it by hand.
assert.match(voice, /private permissionMissing\([^)]*\):string\{void NativeActions\.openPermissionSettings\(\{target:'app'\}\)/);
assert.ok((voice.match(/this\.permissionMissing\('/g) || []).length >= 3);
const dcs = read('src/app/core/device-control.ts');
for (const key of ['contactsPermission', 'callPermission', 'btPermission']) assert.match(dcs, new RegExp(`${key}: \\{ en: 'I don’t have[^']*(?:yourself|say the number)`), `${key} explains and offers the manual way`);

// Call card: calling needs nothing; default phone app is optional.
assert.match(read('src/app/features/messages.component.ts'), /isDefault\(\)\?t\(\)\.statusAllowed:t\(\)\.statusOptional/);
const ui = read('src/app/core/ui-text.ts');
for (const key of ['statusOptional', 'wakeNeedOverlay']) assert.equal((ui.match(new RegExp(`\\b${key}:`, 'g')) || []).length, 3, `${key} EN/TE/HI`);

// Hey Svara: setup always completes from 3 similar takes, listening turns on, overlay needed is shown, backups in detection.
const plugin = read('packages/svara-voice/android/src/main/java/in/picsecure/svara/voice/SvaraVoicePlugin.kt');
assert.match(plugin, /WakeMatcher\.select\(templates, WAKE_SAMPLES, finalTake = true\)/);
const wake = read('src/app/features/wake.component.ts');
assert.match(wake, /await this\.wake\.setOn\(true\)\.catch\(\(\)=>undefined\);\n   await this\.refresh\(\);/, 'listening on right after setup');
assert.match(wake, /!wake\.status\(\)\?\.openOverApps\)\{<div class="banner warn"[\s\S]{0,200}open\('overlay'\)/);
const svc = read('packages/svara-voice/android/src/main/java/in/picsecure/svara/voice/SvaraWakeService.kt');
// v8.6: a near miss is double-checked by Svara's own wake network.
assert.match(svc, /limit = p\.threshold \* sensitivity\.factor[\s\S]{0,60}decision\.decide\(distance, limit, now\) \{ now - lastNetHigh < NET_RECENT_MS \}/);
// v8.7.2: the app closed (with or without "display over other apps") is answered right there — no "tap" notification.
assert.match(svc, /BackgroundAssistant\.start\(this, config\.language, person(?:, quiet = !sure)?\)/, 'closed app: answered by voice, nothing to tap');
assert.match(read('packages/svara-voice/test/run-kotlin-tests.mjs'), /WakeDecisionTest\.kt/);
console.log('PASS assistant feel: Hey Svara setup+backups+conversation, no blind answers, natural phrasings, permission help');
