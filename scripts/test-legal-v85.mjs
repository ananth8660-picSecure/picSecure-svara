// v8.5 guard: FAQ, Privacy Policy, Terms and "What Svara can do" describe what the app really does now, in all three
// languages, with no outdated or untrue statements left.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../', import.meta.url));
const src = readFileSync(join(root, 'src/app/core/legal-content.ts'), 'utf8');
const block = n => src.slice(src.indexOf(`const ${n}:`), src.indexOf(n === 'EN' ? 'const TE:' : n === 'TE' ? 'const HI:' : 'export const LEGAL_TEXT'));
const count = (b, re) => (b.match(re) ?? []).length;
const [en, te, hi] = ['EN', 'TE', 'HI'].map(block);

// Same shape in every language.
for (const b of [te, hi]) {
  assert.equal(count(b, /^    \['/gm), count(en, /^    \['/gm), 'same number of FAQ/privacy/terms entries');
  assert.equal(count(b, /\{ name: '/g), count(en, /\{ name: '/g), 'same capabilities');
}
// No duplicate FAQ, no removed feature, no untrue server claim, no "coming soon" for what ships.
const titles = [...en.matchAll(/^    \['([^']+)'/gm)].map(m => m[1]);
assert.equal(new Set(titles).size, titles.length, 'no duplicate entries');
for (const b of [en, te, hi]) {
  assert.doesNotMatch(b, /Search on Google|Googleలో వెతుకు|Google पर खोजें/, 'removed feature');
  assert.doesNotMatch(b, /keeps no record/, 'the search server does cache answers');
  assert.doesNotMatch(b, /state: 'Coming soon'/, 'everything listed ships');
}
// Every new feature is disclosed in every language.
const must = {
  en: [/Tele-MANAS 14416/, /Install unknown apps/, /Location \(approximate or precise/, /one-way code of the question/, /Saved answers/, /Only my voice/, /approximate/, /Google Firebase Hosting/, /refuses requests for sexual content/],
  te: [/Tele-MANAS 14416/, /తెలియని యాప్‌లు ఇన్‌స్టాల్ చేయి/, /లొకేషన్ \(అంచనా లేదా ఖచ్చితం/, /ఒకవైపు కోడ్‌/, /సేవ్ చేసిన సమాధానాలు/, /నా వాయిస్ మాత్రమే/, /Google Firebase Hosting/, /లైంగిక కంటెంట్/],
  hi: [/Tele-MANAS 14416/, /अनजान ऐप इंस्टॉल करें/, /लोकेशन \(अनुमानित या सटीक/, /एकतरफ़ा कोड/, /सेव किए जवाब/, /सिर्फ़ मेरी आवाज़/, /Google Firebase Hosting/, /यौन सामग्री/]
};
for (const [l, b] of [['en', en], ['te', te], ['hi', hi]]) for (const re of must[l]) assert.match(b, re, `${l} missing ${re}`);
assert.match(readFileSync(join(root, 'src/app/core/legal-entity.ts'), 'utf8'), /version: '(?:1\.[2-9]|[2-9]\.\d)'/, 'policy version raised for material changes');
// Existing users are told when the policy changes; new users accept the current version at onboarding.
const shell = readFileSync(join(root, 'src/app/app.component.ts'), 'utf8');
assert.match(shell, /legalChanged=computed\(\(\)=>this\.prefs\.onboarded\(\)&&this\.seenLegal\(\)!==this\.legalVersion\)/, 'banner shows only after a version change');
assert.match(shell, /svara:legal-version/, 'acknowledgement is stored');
assert.match(shell, /router\.navigateByUrl\('\/privacy-policy'\)/, 'Review opens the policy');
assert.match(readFileSync(join(root, 'src/app/features/onboarding.component.ts'), 'utf8'), /svara:legal-version['"],\s*LEGAL\.version/, 'onboarding records accepted version');
const uit = readFileSync(join(root, 'src/app/core/ui-text.ts'), 'utf8');
assert.equal((uit.match(/legalUpdated:/g) || []).length, 3, 'banner text in EN/TE/HI');
console.log('PASS legal v8.5: FAQ, privacy, terms and capabilities match the app in EN/TE/HI');
