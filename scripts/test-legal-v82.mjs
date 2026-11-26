// v8.2 guard: Trust Center content is final, numbered, complete in EN/TE/HI, DPDP-aligned and consistent with the app.
import { fileURLToPath, pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
const root = fileURLToPath(new URL('../', import.meta.url));
const read = p => readFileSync(join(root, p), 'utf8');
const ts = createRequire(import.meta.url)('typescript');
const dir = mkdtempSync(join(tmpdir(), 'svara-legal-'));
for (const name of ['legal-entity', 'legal-content']) {
  const out = ts.transpileModule(read(`src/app/core/${name}.ts`), { compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 } }).outputText
    .replace(/from '\.\/(legal-entity)'/g, "from './$1.mjs'").replace(/import type[^;]+;/g, '');
  writeFileSync(join(dir, name + '.mjs'), out);
}
// pathToFileURL: on Windows import('C:\\...') is rejected (ERR_UNSUPPORTED_ESM_URL_SCHEME).
const { LEGAL_TEXT } = await import(pathToFileURL(join(dir, 'legal-content.mjs')).href);
const { LEGAL } = await import(pathToFileURL(join(dir, 'legal-entity.mjs')).href);

const langs = ['en', 'te', 'hi'];
for (const doc of ['privacySections', 'termsSections']) {
  const n = LEGAL_TEXT.en[doc].length;
  for (const l of langs) {
    const nums = LEGAL_TEXT[l][doc].map(([h]) => Number(h.split('.')[0]));
    assert.deepEqual(nums, Array.from({ length: n }, (_, i) => i + 1), `${l} ${doc} must be numbered 1..${n} with no duplicates`);
    for (const [h, b] of LEGAL_TEXT[l][doc]) assert.ok(h.trim() && b.trim().length > 25, `${l} ${doc} "${h}" is empty`);
  }
}
for (const l of langs) {
  assert.equal(LEGAL_TEXT[l].questions.length, LEGAL_TEXT.en.questions.length, `${l} FAQ count`);
  assert.equal(LEGAL_TEXT[l].capabilities.length, LEGAL_TEXT.en.capabilities.length, `${l} capability count`);
  const all = JSON.stringify(LEGAL_TEXT[l]);
  for (const must of [LEGAL.grievanceOfficer, LEGAL.grievanceEmail, LEGAL.version]) assert.ok(all.includes(must), `${l} missing ${must}`);
  assert.ok(!/draft|preview|source project|PG Management|placeholder|TODO|\[FILL/i.test(all), `${l} contains draft/developer wording`);
}
const en = JSON.stringify(LEGAL_TEXT.en);
for (const topic of ['Digital Personal Data Protection Act, 2023', 'Data Protection Board of India', 'nominate', 'withdraw consent', 'Grievance Officer', 'Children', 'effective', 'Voice ID', 'AES-256-GCM', 'www.gstatic.com', 'No sale or misuse', 'governed by the laws of India', 'Limitation of liability', 'call 112'])
  assert.ok(en.includes(topic), 'English legal text must cover: ' + topic);
// FAQ, Privacy and Capabilities agree with the code about the background wake word (v8.3: available, opt-in).
for (const lang of ['en', 'te', 'hi']) {
  const wake = LEGAL_TEXT[lang].capabilities.find(c => /Hey Svara|హే స్వర|हे स्वरा/.test(c.name));
  assert.equal(wake?.state, 'Available', lang + ': wake capability state');
  assert.ok(!JSON.stringify(LEGAL_TEXT[lang]).includes('ఈ వెర్షన్ బ్యాక్‌గ్రౌండ్‌లో వినదు') && !JSON.stringify(LEGAL_TEXT[lang]).includes('does not listen in the background') && !JSON.stringify(LEGAL_TEXT[lang]).includes('बैकग्राउंड में नहीं सुनता'), lang + ': no stale "does not listen in background" claim');
}
assert.ok(LEGAL_TEXT.en.questions.some(([q, a]) => /always listening/.test(q) && /notification/.test(a) && /nothing is recorded or sent/.test(a)), 'FAQ explains opt-in background listening');
assert.ok(LEGAL_TEXT.en.privacySections.some(([h, b]) => /Permissions/.test(h) && /“Hey Svara”/.test(b) && /visible notification/.test(b)), 'Privacy discloses background microphone use');
assert.ok(read('packages/svara-voice/android/src/main/AndroidManifest.xml').includes('FOREGROUND_SERVICE_MICROPHONE'), 'disclosed background microphone matches the manifest');
// Disclosed behaviour matches the code.
assert.match(read('src/app/core/connectivity.service.ts'), /www\.gstatic\.com/);
assert.match(read('src/app/core/preferences.service.ts'), /slice\(0,80\)/);
const disclosures = read('src/app/features/disclosures.component.ts');
assert.ok(!/draft/i.test(disclosures + read('src/app/core/trust-i18n.ts')), 'draft banner must stay removed');
assert.match(disclosures, /legal\(\)\.meta/);
assert.match(read('src/app/core/assistant-disclosures.ts'), /LEGAL_TEXT\.en/);
console.log('PASS v8.2 legal: numbered EN/TE/HI Privacy + Terms, DPDP rights, grievance officer, consistent FAQ and capabilities');
