import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const text=readFileSync(new URL('../src/app/core/trust-i18n.ts',import.meta.url),'utf8')+readFileSync(new URL('../src/app/core/legal-content.ts',import.meta.url),'utf8');
for(const [lang,marker] of [['en','No sale or misuse'],['te','డేటా అమ్మకం'],['hi','डेटा की बिक्री']]) {
 assert.ok(text.includes(marker), `${lang}: no-sale statement missing`);
}
for(const marker of ['localStorage','saveHistory','svara-alarms']) {
 const source=marker==='svara-alarms'?readFileSync(new URL('../src/app/core/alarms.service.ts',import.meta.url),'utf8'):readFileSync(new URL('../src/app/core/preferences.service.ts',import.meta.url),'utf8');
 assert.ok(source.includes(marker),`local storage behavior changed: ${marker}`);
}
for(const marker of ['Privacy Policy','Terms & Conditions','FAQs','గోప్యత','गोपनीयता']) assert.ok(text.includes(marker));
console.log('PASS: English/Telugu/Hindi privacy statements, legal routes and local-storage disclosure');
