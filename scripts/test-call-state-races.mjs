import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const source = readFileSync(new URL('../android-native/kotlin/SvaraInCallService.kt', import.meta.url), 'utf8');
assert.match(source, /activeCalls\.firstOrNull \{ it\.state == Call\.STATE_RINGING \}/);
assert.match(source, /if \(call\.state != Call\.STATE_RINGING\) return RejectedCall\(false, null\)/);
assert.match(source, /if \(call\.state != Call\.STATE_RINGING\) return false/);
assert.match(source, /catch \(_: SecurityException\)/);
assert.match(source, /catch \(_: IllegalStateException\)/);
console.log('PASS: ringing-call state guards and Android Telecom race handling');
