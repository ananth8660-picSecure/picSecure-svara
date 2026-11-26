// Listening in noise (traffic, bike, crowds): neural noise filter, headset microphone, Android on-device recogniser,
// adaptive speech detection, "say again" when unclear, start tone, live diagnostics. Native behaviour is tested on
// the JVM (packages/svara-voice/test/NoiseTest.kt runs the real RNNoise network); this checks the wiring.
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const kt = 'packages/svara-voice/android/src/main/java/in/picsecure/svara/voice/';

// RNNoise vendored, built and kept.
for (const f of ['denoise.c', 'rnn.c', 'rnn_data.c', 'pitch.c', 'kiss_fft.c', 'celt_lpc.c', 'rnnoise.h', 'COPYING']) assert.ok(existsSync(new URL('../packages/svara-voice/android/src/main/cpp/rnnoise/' + f, import.meta.url)), f);
const jni = read('packages/svara-voice/android/src/main/cpp/svara_denoise_jni.c');
for (const fn of ['Java_in_picsecure_svara_voice_RnNoise_nativeCreate', 'Java_in_picsecure_svara_voice_RnNoise_nativeDestroy', 'Java_in_picsecure_svara_voice_RnNoise_nativeProcess']) assert.ok(jni.includes(fn), fn);
assert.match(read('packages/svara-voice/android/src/main/cpp/CMakeLists.txt'), /max-page-size=16384/, '16 KB page devices');
assert.match(read('packages/svara-voice/android/build.gradle'), /externalNativeBuild \{ cmake \{ path 'src\/main\/cpp\/CMakeLists\.txt'/);
assert.match(read('packages/svara-voice/android/proguard-rules.pro'), /-keep class in\.picsecure\.svara\.voice\.RnNoise \{ native <methods>; \}/);
assert.match(read(kt + 'RnNoise.kt'), /System\.loadLibrary\("svara_denoise"\); true \} catch \(_: Throwable\) \{ false \}/, 'missing library → listens without it');

// One microphone set-up for commands, setup and the wake service.
const mic = read(kt + 'MicStream.kt');
assert.match(mic, /TYPE_WIRED_HEADSET \|\| it\.type == AudioDeviceInfo\.TYPE_USB_HEADSET/, 'wired headset mic');
assert.match(mic, /setCommunicationDevice\(bt\)/, 'Bluetooth headset mic (Android 12+)');
assert.match(mic, /startBluetoothSco\(\)/, 'Bluetooth headset mic (older Android)');
assert.match(mic, /route == "bluetooth" -> MediaRecorder\.AudioSource\.VOICE_COMMUNICATION/);
assert.match(mic, /purpose == Purpose\.COMMAND && AudioOptions\.noisyRecently\(context\) -> MediaRecorder\.AudioSource\.VOICE_COMMUNICATION/, 'multi-mic call mode in loud places');
assert.match(mic, /val wantFilter = if \(purpose == Purpose\.WAKE\) opts\.wakeDenoise else opts\.denoise/, 'wake audio matches its setup recordings');
assert.match(mic, /useHeadset = opts\.headsetMic && \(purpose != Purpose\.WAKE \|\| opts\.wakeHeadset\)/);
const plugin = read(kt + 'SvaraVoicePlugin.kt');
assert.equal((plugin.match(/MicStream\.open\(context, MicStream\.Purpose\.(COMMAND|SETUP)\)/g) || []).length, 2);
assert.ok(!/AudioRecord\(MediaRecorder/.test(plugin), 'no direct microphone opening left in the plugin');
assert.match(plugin, /AudioOptions\.setWakeDenoise\(context, setupDenoised\)/);
assert.match(plugin, /AudioOptions\.noteNoise\(context, endpointer\.noiseFloor\)/);
assert.match(plugin, /SpeechEndpointer\(maxMs = maxMs, noSpeechMs = waitMs/);
assert.match(plugin, /if \(opts\.engine == "auto" && !verify && !knowsPeople && OnDeviceListener\.usable\(context, language\)\) \{ startOnDevice/, 'on-device engine unless Voice ID is needed');
assert.match(plugin, /override fun failed\(code: String\)[\s\S]{0,600}captureInner\(language, withSpeaker = false/, 'on-device failure continues with Vosk, no repeat needed');
assert.match(plugin, /@PluginMethod fun getAudioOptions/); assert.match(plugin, /@PluginMethod fun setAudioOptions/);
const svc = read(kt + 'SvaraWakeService.kt');
assert.match(svc, /mic = MicStream\.open\(this, MicStream\.Purpose\.WAKE\)/);
assert.ok(!/AudioRecord\(MediaRecorder/.test(svc));
assert.match(svc, /if \(WakeState\.appVisible\) WakeState\.heard\(woke, distance, limit, now - lastNetHigh < NET_RECENT_MS, segmenter\.noiseFloor\)/, 'live feedback on the setup screen');
const od = read(kt + 'OnDeviceListener.kt');
assert.match(od, /SpeechRecognizer\.createOnDeviceSpeechRecognizer\(context\)/, 'on-device only: audio never leaves the phone');
// v8.7.5: the phone's speech service (online) only for a request after "Hey Svara" (cloud = true), and only when there
// is no on-device recogniser for the language; disclosed in the privacy policy (section 3).
assert.match(od, /if \(onDevice\) SpeechRecognizer\.createOnDeviceSpeechRecognizer\(context\) else SpeechRecognizer\.createSpeechRecognizer\(context\)/);
assert.match(od, /if \(!onDevice && !\(cloud && SpeechRecognizer\.isRecognitionAvailable\(context\)\)\)/, 'cloud only when asked for');
assert.match(read(kt + 'SpeechEndpointer.kt'), /noiseFloor >= 1_200 -> 1\.6/);
assert.match(read(kt + 'WakeSegmenter.kt'), /noiseFloor >= 1_200 -> 1\.6/);
assert.match(read(kt + 'Tones.kt'), /ToneGenerator\.TONE_PROP_BEEP/);
assert.match(read('packages/svara-voice/android/src/main/AndroidManifest.xml'), /MODIFY_AUDIO_SETTINGS[\s\S]*android\.speech\.RecognitionService/);
assert.match(read('packages/svara-voice/test/run-kotlin-tests.mjs'), /NoiseTest\.kt/);

// App: Voice ID only when "Only my voice", longer wait after Hey Svara, say-again, diagnostics, settings.
const voice = read('src/app/core/voice.service.ts');
assert.match(voice, /verifySpeaker:enrolled&&this\.pref\.ownerVoiceOnly\(\)(?:&&!wakeTurn,phoneEngine:(?:wakeTurn|true))?,waitSeconds:10/);
assert.match(voice, /result\.confidence<VoiceService\.UNCLEAR_BELOW&&this\.reprompts<1/);
assert.match(voice, /const UNCLEAR:Record<Lang,string>=\{en:'[^']*',te:'[^']*',hi:'[^']*'\}/);
assert.match(voice, /readonly heardLog=signal/);
assert.match(read('src/app/features/wake.component.ts'), /@for\(e of voice\.heardLog\(\);track e\.at\)/);
const settings = read('src/app/features/settings.component.ts');
for (const k of ['denoise', 'engine', 'headsetMic', 'wakeHeadset', 'tones']) assert.match(settings, new RegExp(`setAudio\\(\\{${k}:`), k);
const ui = read('src/app/core/ui-text.ts');
for (const k of ['noiseTitle', 'noiseFilter', 'noiseOnDevice', 'noiseHeadset', 'noiseWakeHeadset', 'noiseTones', 'noiseResetupWake', 'diagTitle', 'wakeHeardDetail']) assert.equal((ui.match(new RegExp(`\\b${k}:`, 'g')) || []).length, 3, k);

// Start-up download: the long legal text loads only on the pages / answers that use it.
assert.ok(!read('src/app/core/trust-i18n.ts').includes("from './legal-content'"));
assert.ok(!/^import .*assistant-disclosures/m.test(voice));
assert.match(voice, /await import\('\.\/assistant-disclosures'\)/);
assert.match(read('angular.json'), /"maximumWarning": "900kb"/);
// Spoken instead of a beep; 10 s of silence is announced, a short goodbye after an answer.
assert.match(voice, /const LISTENING:Record<'prompt'\|'stopped'\|'stoppedShort',Record<Lang,string>>=\{/);
assert.match(voice, /const ackText=person\?PEOPLE_TEXT\.wake\[lang\]\.split\('\{name\}'\)\.join\(person\):LISTENING\.prompt\[lang\]/);
assert.match(voice, /if\(!result\.cancelled&&token===this\.speechRequestToken\)void this\.sayStopped\(afterAnswer\)/);
assert.match(voice, /async talk\(\)\{[\s\S]{0,400}LISTENING\.prompt\[lang\]/);
assert.match(read('src/app/features/assistant.component.ts'), /else void this\.voice\.talk\(\);/);
assert.match(mic, /p\.getBoolean\("tones", false\)/, 'beep off by default (spoken prompt instead)');
console.log('PASS noise: RNNoise, headset mic, on-device engine, adaptive detection, say-again, tone, diagnostics');
