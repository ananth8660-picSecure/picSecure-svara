import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const voice=readFileSync(new URL('../src/app/core/voice.service.ts', import.meta.url),'utf8');
assert.match(voice,/this\.awaitingRejectMessageNumber/);
assert.match(voice,/selected contact\|the selected contact/);
assert.match(voice,/this\.selectedContact\.number/);
assert.match(voice,/this\.pendingRejectMessage/);
assert.match(voice,/NativeActions\.composeSms/);
console.log('Call reply selected-contact source checks passed');
