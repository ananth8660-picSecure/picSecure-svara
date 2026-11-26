// Regression: an APK built with no phone connected must install on any ARM phone (32-bit Android included).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const s = readFileSync(new URL('./build-debug-apk.mjs', import.meta.url), 'utf8');
assert.match(s, /const abi=opts\.abi==='phone'\?\(phoneAbi\(env\)\|\|'arm64-v8a,armeabi-v7a'\):opts\.abi&&opts\.abi!=='all'\?opts\.abi:'arm64-v8a,armeabi-v7a';/, 'both ARM types unless --abi phone/one type');
assert.doesNotMatch(s, /phoneAbi\(env\)\|\|'arm64-v8a';/, 'never arm64-only by default');
console.log('PASS apk abi: shared APKs install on 32-bit and 64-bit ARM phones');
