import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const s = readFileSync(new URL('../android-native/kotlin/SvaraOfflineSpeechPlugin.kt', import.meta.url), 'utf8');
assert.match(s, /override fun onResult\(hypothesis: String\?\)[\s\S]{0,450}resolveStandaloneHypothesis\(hypothesis\)/);
assert.match(s, /override fun onFinalResult\(hypothesis: String\?\)[\s\S]{0,450}resolveStandaloneHypothesis\(hypothesis\)/);
assert.match(s, /if \(words\.isNotEmpty\(\)\) finish\(words, null\)/);
console.log('PASS: Vosk result and final-result callbacks wired');
