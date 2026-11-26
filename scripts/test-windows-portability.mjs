// Windows guard: the project is developed on Windows, so every script must resolve paths and start processes there.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../', import.meta.url));
const scripts = [
  ...readdirSync(join(root, 'scripts')).filter(f => f.endsWith('.mjs')).map(f => join('scripts', f)),
  ...['svara-voice', 'svara-sdk'].flatMap(pkg => ['bin', 'test'].flatMap(d => { try { return readdirSync(join(root, 'packages', pkg, d)).filter(f => f.endsWith('.mjs')).map(f => join('packages', pkg, d, f)); } catch { return []; } })),
];
for (const f of scripts) {
  const src = readFileSync(join(root, f), 'utf8').split('\n').filter(l => !/^\s*\/\//.test(l)).join('\n');
  // URL.pathname on Windows is "/C:/…", which Node turns into "C:\C:\…" (every check failed with MODULE_NOT_FOUND).
  assert.ok(!/import\.meta\.url\)\s*\)?\s*\.pathname/.test(src), `${f}: use fileURLToPath(import.meta.url), not .pathname`);
  // import() of a plain path breaks on Windows ("C:" is read as a URL scheme): use pathToFileURL(...).href.
  assert.ok(!/import\(\s*(join|resolve|path\.join|path\.resolve)\(/.test(src), `${f}: dynamic import needs pathToFileURL(...).href`);
  // Node 22 refuses to start .cmd/.bat without a shell (CVE-2024-27980): npm, npx and gradlew.bat.
  assert.ok(!/`\$\{cmd\}\.cmd`/.test(src), `${f}: .cmd shim spawned without a shell`);
  if (/gradlew\.bat/.test(src) && /\bwrapper\b/.test(src)) assert.ok(/shell:\s*true|run\([^\n]*android, true\)/.test(src), `${f}: gradlew.bat must run with shell:true on Windows`);
  // "node" may not be on PATH inside npm scripts on Windows the same way; always reuse the running Node.
  assert.ok(!/run\('node',/.test(src), `${f}: spawn process.execPath instead of 'node'`);
  // POSIX-only shell must be guarded by a platform check.
  if (/spawnSync\('sh'|run\('sh'/.test(src)) assert.ok(/win32|\bwin\b/.test(src), `${f}: 'sh' used without a Windows branch`);
}
const offline = readFileSync(join(root, 'scripts/prepare-offline.mjs'), 'utf8');
assert.ok(!offline.includes("endsWith('/sw.js')"), 'prepare-offline must exclude sw.js with either path separator');
console.log('PASS Windows portability guard:', scripts.length, 'scripts');
