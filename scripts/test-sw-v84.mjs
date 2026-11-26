// v8.4 guard: a browser never keeps running old Svara code (the "Hello! I am Svara" after an update bug).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../', import.meta.url));
const sw = readFileSync(join(root, 'src/sw.js'), 'utf8'), main = readFileSync(join(root, 'src/main.ts'), 'utf8');
assert.match(sw, /const HASHED=\/-\[A-Z0-9\]\{8\}\\\.\(\?:js\|css\)\$\/;/, 'only content-hashed bundles may come from cache');
assert.match(sw, /!HASHED\.test\(url\.pathname\)\)\{\n\s*event\.respondWith\(fetch\(request\)/, 'unhashed js/css: network first');
assert.match(sw, /request\.mode==='navigate'\)\{\n\s*event\.respondWith\(fetch\(request\)/, 'pages: network first');
assert.match(sw, /key\.startsWith\('svara-shell-'\)&&key!==VERSION/, 'old caches deleted on update');
assert.match(main, /if\(isDevMode\(\)\)\{[^\n]*unregister\(\)/, 'npm start removes a leftover worker');
assert.match(main, /else window\.addEventListener\('load',\(\)=>navigator\.serviceWorker\.register/);
console.log('PASS v8.4 service worker: no stale code in dev or after updates');
