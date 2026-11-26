// npm run clean:stale — removes files left over from older Svara versions (after extracting a new zip over an old folder).
import { existsSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { STALE_FILES } from './lib/stale-files.mjs';
const root = fileURLToPath(new URL('../', import.meta.url));
let n = 0;
for (const f of STALE_FILES) { const p = join(root, ...f.split('/')); if (existsSync(p)) { rmSync(p, { force: true }); console.log('removed', f); n++; } }
console.log(n ? `Removed ${n} old file(s). Now run: npm run verify:all` : 'No old files found.');
