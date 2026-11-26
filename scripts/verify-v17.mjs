import assert from 'node:assert/strict';import{readFileSync}from'node:fs';
const a=readFileSync('src/app/core/alarms.service.ts','utf8');const v=readFileSync('src/app/core/voice.service.ts','utf8');
assert.match(a,/private processing = false/);assert.match(a,/if \(!this.processing\) this.schedule\(\)/);assert.match(a,/const saved = this.persist\(updated\)/);assert.match(a,/catch \{ this.alert.set/);assert.match(v,/code.includes\('MICROPHONE_PERMISSION_DENIED'\)/);
console.log('PASS v1.7 alarm reentrancy and native voice error checks');
