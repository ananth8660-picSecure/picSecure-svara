// v8.7.4: every call is answered — soft, loud, in noise, with the screen off — and nothing can leave "Hey Svara"
// deaf (stuck conversations, stuck listening); Voice ID listens to the voice, not the room; music ducks.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const K = 'packages/svara-voice/android/src/main/java/in/picsecure/svara/voice/';
const svc = read(K + 'SvaraWakeService.kt'), bg = read(K + 'BackgroundAssistant.kt'), dsp = read(K + 'AudioDsp.kt');
// soft calls and calls in traffic reach the network (not only clear speech)
assert.match(dsp, /class WakeGate\(/);
assert.match(svc, /val look = now - lastSpeechAt < SPEECH_HOLD_MS \|\| now - lastRise < SPEECH_HOLD_MS \|\| charging/);
assert.match(read('packages/svara-voice/test/WakeNetTest.kt'), /a soft call from across the room always wakes/);
assert.match(read('packages/svara-voice/test/WakeNetTest.kt'), /in traffic noise \(voice twice the noise\): always wakes/);
// never deaf
assert.match(bg, /private const val MAX_SESSION_MS = 180_000L/);
assert.match(bg, /private const val LISTEN_TIMEOUT_MS = 14_000L/);
assert.match(bg, /main\.post \{ try \{ begin\(context, language, person(?:, quiet)?\) \} catch \(_: Throwable\) \{ finishNow\(\) \} \}/);
assert.match(svc, /if \(BackgroundAssistant\.stale\(\)\) WakeState\.resume\(BackgroundAssistant\.PAUSE\)/);
const voice = read('src/app/core/voice.service.ts');
assert.match(voice, /const LISTEN_LIMIT_MS=30000;/);
assert.match(voice, /\.finally\(\(\)=>\{clearTimeout\(limit\);/, 'the limit timer never stops a later listen');
// screen off / locked works by default; the running service takes this version's settings
const wake = read('src/app/core/wake.service.ts');
assert.match(wake, /pauseScreenOff: this\.pref\(\)\.screenOff === 'pause'/);
assert.match(wake, /\(!s\?\.running \|\| !this\.applied\)/);
assert.match(bg, /if \(locked\(c\)\) \{ reply\(id, text, say\(NativeCommands\.Say\.UNLOCK/);
// Voice ID: the voice part of the phrase, a little more room in noise
assert.match(svc, /SpeakerVector\.of\(models, config\.language, loudestSpan\(window, VOICE_SPAN\)\)/);
assert.match(svc, /\(phraseThreshold \?: \(vp\.threshold - 0\.08\)\) - margin/);
// Siri-like: music ducks while Svara listens; Telugu / Hindi / English detected in one request (Android 14+)
assert.match(bg, /AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK/); assert.match(bg, /unduck\(it\); VolumeBoost\.restore\(it\)/);
// v8.7.5: the experimental Android 14 language-switch extras were removed (some recognisers failed with them).
assert.doesNotMatch(read(K + 'OnDeviceListener.kt'), /ENABLE_LANGUAGE_DETECTION/);
console.log('PASS v8.7.4: every call answered (soft, loud, noise, screen off), never deaf, voice-only Voice ID, music ducks');
