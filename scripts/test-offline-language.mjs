import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
const kotlin=readFileSync(new URL('../android-native/kotlin/SvaraOfflineSpeechPlugin.kt',import.meta.url),'utf8');
const voice=readFileSync(new URL('../src/app/core/voice.service.ts',import.meta.url),'utf8');
for(const code of ['en-IN','hi-IN','te-IN'])assert.ok(kotlin.includes(code));
for(const name of ['checkLanguage','openSpeechSettings','RecognitionSupportCallback','installedOnDeviceLanguages'])assert.ok(kotlin.includes(name));
assert.match(voice,/OfflineSpeech.checkLanguage/);assert.match(voice,/diagnosticAvailable/);assert.match(voice,/openOfflineSpeechSettings/);
console.log('PASS offline language diagnostic source contracts');
