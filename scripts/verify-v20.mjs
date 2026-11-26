import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
// Load executable parser on Node versions without built-in TypeScript support.
const source=readFileSync(new URL('../src/app/core/offline-intents.ts',import.meta.url),'utf8');
const runtime=source.replace(/export type OfflineIntent =[\s\S]*?;\n/,'').replace('input:string):OfflineIntent','input)');
const {parseOfflineIntent}=await import('data:text/javascript;charset=utf-8,'+encodeURIComponent(runtime));
const cases=[
 ['Svara',{type:'wake'}],['Hey Svara',{type:'wake'}],['Hey Svara, call 9876543210',{type:'dial',number:'9876543210'}],
 ['Svara show my alarms',{type:'alarm-list'}],['Svara cancel alarm',{type:'alarm-cancel'}],
 ['స్వరా అలారాలు చూపించు',{type:'alarm-list'}],['स्वरा अलार्म हटाओ',{type:'alarm-cancel'}],
 ['Hey Svara what is the time',{type:'time'}],['Svara call',{type:'call-clarify'}],
 ['Svara alarm tomorrow at 7 AM',{type:'alarm',command:'Svara alarm tomorrow at 7 AM'}]
];
for(const [q,expected] of cases)assert.deepEqual(parseOfflineIntent(q),expected,q);
const voice=readFileSync('src/app/core/voice.service.ts','utf8');
assert.match(voice,/No call has been placed by Svara/);
assert.match(voice,/No call was placed/);
console.log('PASS v2.0: 10 offline intent regression cases and dialer truthfulness');
