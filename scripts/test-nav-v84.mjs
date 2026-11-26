// v8.4 guard: the bottom navigation stays pinned while the page scrolls (no sideways scroll, no transformed ancestor).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../', import.meta.url));
const css = readFileSync(join(root, 'src/styles.scss'), 'utf8');
const rule = sel => (css.match(new RegExp('(?:^|\\n)' + sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*\\{([^}]*)\\}')) || [])[1] || '';
assert.match(rule('.tab-bar'), /position:\s*fixed/, 'tab bar is fixed');
assert.match(rule('.tab-bar'), /bottom:\s*0/);
assert.match(rule('main'), /overflow-x:\s*clip/, 'wide content (chip rows) can never scroll the page sideways and drag the nav');
assert.match(rule('main'), /min-width:\s*0/);
assert.match(rule('.tab-bar'), /color-mix\(in srgb, var\(--surface\) 9[5-9]%/, 'bar stays near-opaque so content never shows through as if the icons moved');
for (const sel of ['.app-shell', 'body', 'html']) assert.ok(!/transform\s*:|filter\s*:\s*(?!none)|will-change|contain\s*:/.test(rule(sel)), sel + ' must not create a containing block for the fixed nav');
console.log('nav v8.4: ok');
