// v8.4 guard: Svara understands people as they actually speak — any of its languages, misheard words, slow speech.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../', import.meta.url));
const read = p => readFileSync(join(root, p), 'utf8');
const kt = read('packages/svara-voice/android/src/main/java/in/picsecure/svara/voice/SvaraVoicePlugin.kt');
const eng = read('desktop/voice/engine.cjs'), voice = read('src/app/core/voice.service.ts'), router = read('packages/svara-sdk/src/router.ts');

// 1. One sentence, every installed language (Android + Windows), and the app keeps the reading it understands.
assert.match(kt, /call\.getArray\("alsoLanguages"\)/); assert.match(kt, /put\("alternatives", alternatives\)/); assert.match(kt, /lowMemory\(\)\) 1 else 2/);
assert.match(eng, /alsoLanguages = \[\]/); assert.match(eng, /alternatives: outcome\.alternatives/);
assert.equal((voice.match(/alsoLanguages:this\.others\(\)/g) || []).length, 1, 'the one shared listener (phone and Windows) asks for the other languages');
assert.match(voice, /const command=options\.find\(o=>understood\(o\.text\)\);\s*if\(command\)return command\.text;/);
assert.equal((voice.match(/handleSpoken\(heard,result\.speaker\)/g) || []).length, 1, "one shared listener hands what it heard to handleSpoken");

// 2. Slow speech: pauses up to 1.5 s stay in one sentence; quieter laptop microphones still start a sentence.
assert.match(kt, /SpeechEndpointer\(maxMs = maxMs, noSpeechMs = waitMs, endSilenceMs = 1_500, minSpeechRms = 80\.0\)/);
assert.match(eng, /new C\.SpeechEndpointer\(\{ maxMs, endSilenceMs: 1500, minSpeechRms: 80 \}\)/);
assert.match(voice, /r\.continuous=true;r\.maxAlternatives=3;/, 'browser keeps listening through pauses');
assert.match(voice, /silence=setTimeout\(finish,1800\)/);

// 3. Misheard words and other scripts reach the right skill by sound; answers follow the asker's language.
assert.match(router, /return this\.soundMatch\(text\)/); assert.match(router, /SOUND_THRESHOLD = 0\.8/);
assert.match(read('packages/svara-sdk/src/assistant.ts'), /const lang = match\.lang !== 'en' && !match\.fuzzy \? match\.lang : baseLang;/);
assert.match(voice, /intent\.type==='time'\|\|intent\.type==='date'/, 'time/date answered by the localized SDK skill');

// 4. Slower, clearer voice by default; adjustable.
assert.match(read('src/app/core/preferences.service.ts'), /speechRate=signal<'slow'\|'normal'\|'fast'>/);
assert.match(voice, /\{slow:0\.8,normal:0\.95,fast:1\.15\}/); assert.match(kt, /setSpeechRate\(/);
assert.match(read('packages/svara-voice/src/web.ts'), /const r = Math\.min\(1\.5, Math\.max\(0\.5, rate \?\? 0\.9\)\);/);
assert.match(read('src/app/features/settings.component.ts'), /prefs\.speechRate\.set\(r\.value\)/);

// 5. Browser "Hey Svara" resumes audio on the first tap if the browser paused it after a reload.
assert.match(read('packages/svara-voice/src/web-wake.ts'), /addEventListener\(e, wake, true\)/);
console.log('PASS v8.4 understanding: all languages at once, sound-alike words, slow speech, slower voice');
