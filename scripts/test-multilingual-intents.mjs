import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const source=readFileSync(new URL('../src/app/core/offline-intents.ts',import.meta.url),'utf8');
const runtime=source.replace(/export type OfflineIntent =[\s\S]*?;\n/,'').replace('input:string):OfflineIntent','input)');
const {parseOfflineIntent}=await import('data:text/javascript;charset=utf-8,'+encodeURIComponent(runtime));
const cases=[
 ['టైమ్ ఎంత','time'],['ఎన్ని గంటలు','time'],['कितने बजे','time'],
 ['ఈరోజు ఏ తేదీ','date'],['आज कौन सी तारीख','date'],
 ['నా రిమైండర్లు','alarm-list'],['मेरे रिमाइंडर','alarm-list'],
 ['రిమైండర్ రద్దు','alarm-cancel'],['रिमाइंडर रद्द','alarm-cancel'],
 ['ఫోన్ చేయి 9876543210','dial'],['फोन लगाओ 9876543210','dial'],
 ['స్వరా','wake'],['हे स्वरा','wake']
];
for(const [input,expected] of cases)assert.equal(parseOfflineIntent(input).type,expected,input);
console.log(`PASS: ${cases.length} multilingual offline intent scenarios`);
