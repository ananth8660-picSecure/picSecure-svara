// Regression: a release published with `npm run release:live` reaches an open phone within minutes, without
// breaking a download/installer in progress and without re-showing a banner the user closed for the same version.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const s = readFileSync(new URL('../src/app/core/update.service.ts', import.meta.url), 'utf8');
assert.doesNotMatch(s, /6 \* 3600_000/, 'no 6-hour wait');
assert.match(s, /visibilitychange[\s\S]{0,300}due\(60_000\)/, 'checked on every return to the app (1-minute floor)');
assert.match(s, /setInterval\([\s\S]{0,300}due\(5 \* 60_000\)/, 'checked every 5 minutes while open');
assert.match(s, /cache: 'no-cache'/, 'ETag revalidation keeps unchanged checks tiny');
assert.match(s, /\['off', 'checking', 'downloading', 'apkPermission', 'apkDownloading', 'apkInstalling'\]\.includes\(this\.state\(\)\)/, 'never interrupts an install');
assert.doesNotMatch(s, /this\.state\(\) === 'ready' && !manual\) return/, 'a newer build replaces a ready one');
assert.match(s, /before === 'ready' && !newer\(m\.version, this\.readyVersion\(\)\)/, 'same ready version is kept');
assert.match(s, /this\.dismissed\.set\(this\.snoozed\(apk\.version\)\)/, 'Later is honoured for that version');
// "Later" is a 4-hour snooze, not forever: the reminder returns until the user updates.
assert.match(s, /SNOOZE_MS = 4 \* 3600_000/, '4-hour snooze');
assert.match(s, /later\(\) \{ this\.dismissed\.set\(true\); store\.set\(SNOOZE/, 'snooze persists across restarts');
assert.equal((s.match(/!this\.snoozed\(this\.readyVersion\(\)\)\) this\.dismissed\.set\(false\)/g) || []).length, 2, 'banner returns on resume and while open');
assert.match(s, /hasUpdate = computed/, 'pending update stays reachable');
const about = readFileSync(new URL('../src/app/features/account-pages.component.ts', import.meta.url), 'utf8');
assert.match(about, /@if\(update\.hasUpdate\(\)\)[\s\S]{0,300}update\.updateNow\(\)/, 'About offers the waiting update');
const tr = readFileSync(new URL('../src/app/core/trust-i18n.ts', import.meta.url), 'utf8');
assert.equal((tr.match(/"updateNow":/g) || []).length, 3, 'About update text in EN/TE/HI');
console.log('PASS update freshness: new versions show within minutes, installs never interrupted');
