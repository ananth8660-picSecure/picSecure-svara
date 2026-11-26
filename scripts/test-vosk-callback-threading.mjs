import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const s = readFileSync(new URL('../android-native/kotlin/SvaraOfflineSpeechPlugin.kt', import.meta.url), 'utf8');
for (const event of ['onResult', 'onFinalResult']) {
 const part = s.split(`override fun ${event}(`)[1]?.split('override fun ')[0] || '';
 assert.match(part, /mainHandler\.post\s*\{\s*if \(token == generation\) resolveStandaloneHypothesis\(hypothesis\)/);
}
for (const event of ['onError', 'onTimeout']) {
 const part = s.split(`override fun ${event}(`)[1]?.split('override fun ')[0] || '';
 assert.match(part, /mainHandler\.post/);
}
console.log('PASS: Vosk callbacks marshalled to main thread');
