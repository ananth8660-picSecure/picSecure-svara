import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const native=readFileSync(new URL('../android-native/kotlin/SvaraOfflineSpeechPlugin.kt',import.meta.url),'utf8');
const web=readFileSync(new URL('../src/app/core/voice.service.ts',import.meta.url),'utf8');
assert.match(native,/mainHandler\.postDelayed\(timeout, 20_000L\)/);
assert.match(native,/if \(token == generation\)/);
assert.match(native,/speechTimeout\?\.let \{ mainHandler\.removeCallbacks\(it\) \}/);
assert.match(web,/RECOGNITION_TIMEOUT/);
console.log('PASS offline speech timeout and cancellation source contracts');
