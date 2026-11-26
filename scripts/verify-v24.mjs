import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(p,'utf8');
const routes=read('src/app/app.routes.ts'), app=read('src/app/app.component.ts'), voice=read('src/app/core/voice.service.ts'), data=read('src/app/core/assistant-disclosures.ts');
const appNav=read('src/app/core/app-nav.ts');assert.match(app,/@for\(item of legal;/);
for(const route of ['capabilities','faq','privacy-policy','terms']){assert.ok(routes.includes(route));assert.ok(appNav.includes("path: '/"+route+"'"));}
for(const label of ['CAPABILITIES','FAQ','PRIVACY','TERMS']){assert.ok(data.includes('export const '+label));assert.ok(voice.includes(label));}
assert.match(routes,/loadComponent:.*disclosures\.component/);
assert.match(read('src/app/features/disclosures.component.ts'),/summary/);
console.log('PASS v2.4: 4 lazy Trust Center routes, nav links, FAQ/legal data and voice intents');
