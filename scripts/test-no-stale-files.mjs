// Guard: no leftovers from older versions (they break old checks and confuse builds). Fix: npm run clean:stale
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { STALE_FILES } from './lib/stale-files.mjs';
const root = fileURLToPath(new URL('../', import.meta.url));
const left = STALE_FILES.filter(f => existsSync(join(root, ...f.split('/'))));
assert.ok(!left.length, `Old files from a previous Svara version are still in this folder:\n  ${left.join('\n  ')}\nRun "npm run clean:stale" (or delete the folder and extract the zip fresh), then npm run verify:all again.`);
console.log('PASS no leftover files from older versions');
