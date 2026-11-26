import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
// Run actual parser implementation without relying on experimental Node TS loaders.
const source=readFileSync(new URL('../src/app/core/offline-intents.ts',import.meta.url),'utf8');
const runtime=source.replace(/export type OfflineIntent =[\s\S]*?;\n/,'').replace('input:string):OfflineIntent','input)');
const {parseOfflineIntent:parse}=await import('data:text/javascript;charset=utf-8,'+encodeURIComponent(runtime));
const cases=[
 ['svara','wake'],['Hey Svara','wake'],['స్వరా','wake'],['हे स्वरा','wake'],
 ['hey svara call 9876543210','dial'],['call +919876543210','dial'],
 ['call','call-clarify'],['hey svara call my brother','call-clarify'],
 ['show my alarms','alarm-list'],['cancel alarm','alarm-cancel'],
 ['set alarm tomorrow 7 am','alarm'],['today date','date'],
 ['what is the time','time'],['no internet','offline-help'],
 ['directions to Hyderabad railway station','maps'],['navigate to','maps-clarify'],['రూట్ హైదరాబాద్','maps'],['रास्ता दिखाओ दिल्ली','maps'],['battery','battery-help'],['cancel','cancel'],['వద్దు','cancel'],
 ['call 123','call-clarify'],['stop','cancel'],['unrecognized request','unknown']
];
for(const [phrase,type] of cases){const result=parse(phrase);assert.equal(result.type,type,`${phrase}: expected ${type}, got ${result.type}`)}
assert.equal(parse('directions to Hyderabad railway station').destination,'hyderabad railway station');
assert.equal(parse('call +919876543210').number,'+919876543210');
console.log(`PASS: ${cases.length} executable offline intent cases`);
