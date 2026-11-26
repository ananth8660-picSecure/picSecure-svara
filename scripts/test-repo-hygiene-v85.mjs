// The generated Android project (/android) is ignored, but the plugin's own Android sources must never be: a bare
// "android/" rule silently left new plugin Kotlin files (and the RNNoise sources) out of version control.
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
const gi = readFileSync(new URL('../.gitignore', import.meta.url), 'utf8').split(/\r?\n/).map(l => l.trim());
assert.ok(gi.includes('/android/'), 'only the root android project is ignored');
assert.ok(!gi.includes('android/') && !gi.includes('android'), 'no rule that matches packages/*/android');
assert.ok(existsSync(new URL('../packages/svara-voice/test/run-native-typecheck.mjs', import.meta.url)), 'native type-check harness present');
console.log('PASS repo hygiene: plugin Android sources are tracked');
