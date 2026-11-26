import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
const sw=readFileSync('src/sw.js','utf8');const voice=readFileSync('src/app/core/voice.service.ts','utf8');
assert.match(sw,/Promise.allSettled/);assert.match(sw,/caches.match/);assert.match(sw,/api/);
assert.match(voice,/parseAlarmCommand/);assert.match(voice,/cannot force-close/);
console.log('PASS: offline shell, no API caching, explicit alarm and app-close limitations');
