import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const s=readFileSync(new URL('../src/app/core/voice.service.ts',import.meta.url),'utf8');
assert.match(s,/if\(!r\.rejected\)\{this\.setReply\('No incoming call was rejected\. No SMS draft opened\.'/);
assert.match(s,/this\.replyAfterRejectedCall=true/);
assert.match(s,/command=\(this\.replyAfterRejectedCall\?'compose message '/);
assert.match(s,/^.*else if\(\/\^compose message /m);
console.log('Call reject and reply fail-safe contract passed');
