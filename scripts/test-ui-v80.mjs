// v5.8 UI regression guard: every item fixed in the UI audit stays fixed.
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync,statSync} from 'node:fs';
import {join,relative} from 'node:path';
import {spawnSync} from 'node:child_process';
const root=fileURLToPath(new URL('../', import.meta.url));
const read=p=>readFileSync(join(root,p),'utf8');
const walk=d=>readdirSync(d).flatMap(f=>{const p=join(d,f);return statSync(p).isDirectory()?walk(p):[p];});
const appFiles=walk(join(root,'src/app')).filter(f=>f.endsWith('.ts'));
const rel=f=>relative(root,f);

// 1. The whole app must type-check: two malformed regexes once broke the build while every source check still passed.
//    (Regex grammar errors are reported by the type checker, not the parser, so a full tsc run is required.)
const tscBin=join(root,'node_modules/typescript/bin/tsc');
if(existsSafe('node_modules/typescript/bin/tsc')){const r=spawnSync(process.execPath,[tscBin,'-p',join(root,'tsconfig.app.json'),'--noEmit'],{encoding:'utf8'});
 assert.equal(r.status,0,'TypeScript errors:\n'+(r.stdout||'')+(r.stderr||''));}
else console.warn('typescript not installed: type-check step skipped (run npm install)');

// 2. Fonts are bundled locally; no runtime call to Google Fonts (offline rule + privacy).
const css=read('src/styles.scss');const angular=JSON.parse(read('angular.json'));
assert.ok(!/fonts\.googleapis|fonts\.gstatic/.test(css+read('src/index.html')),'external font import found');
const styles=angular.projects.svara.architect.build.options.styles.join(' ');
for(const f of ['@fontsource/inter','@fontsource/noto-sans-telugu','@fontsource/noto-sans-devanagari'])assert.ok(styles.includes(f),f+' not bundled');

// 3. One version everywhere.
const pkg=JSON.parse(read('package.json'));
assert.match(read('src/app/core/version.ts'),new RegExp(`APP_VERSION = '${pkg.version.replace(/\./g,'\\.')}'`),'APP_VERSION must equal package.json version');
for(const f of appFiles.filter(f=>!f.endsWith('version.ts')))assert.ok(!readFileSync(f,'utf8').includes(`'${pkg.version}'`),`hard-coded version in ${rel(f)}`);
assert.ok(!read('src/app/app.component.ts').includes('v2.6'));
assert.ok(!Object.keys(pkg.dependencies).some(d=>d.startsWith('@ionic')||d==='ionicons'),'unused Ionic dependency returned');

// 4. Navigation: 24 deep-link routes kept, 5 primary tabs, duplicates redirect to real screens.
const nav=read('src/app/core/navigation.ts');const screens=JSON.parse(nav.match(/= (\[.*\]);/s)[1]);
assert.equal(screens.length,24);
const canonical=new Set(screens.filter(s=>!s.redirect).map(s=>s.path));
for(const s of screens.filter(s=>s.redirect))assert.ok(canonical.has(s.redirect)||['profile','about'].includes(s.redirect),`${s.path} redirects to unknown ${s.redirect}`);
assert.deepEqual([...canonical].sort(),['activity','automations','help','home','messages','recordings','settings','voice-profiles','wake-word','welcome']);
const appNav=read('src/app/core/app-nav.ts');const primary=appNav.split('SECONDARY_NAV')[0];
assert.equal((primary.match(/path: '/g)||[]).length,5,'exactly 5 primary tabs');
assert.ok(!/'\/welcome'|'\/sign-in'/.test(appNav),'onboarding/sign-in must not be in the menu');
const routes=read('src/app/app.routes.ts');assert.match(routes,/onboardingDone/);assert.match(routes,/redirectTo: '\/' \+ s\.redirect/);
for(const c of canonical)assert.ok(routes.includes(`${c}: {`)||routes.includes(`'${c}': {`),`no lazy feature component for ${c}`);

// 5. User-facing copy: no developer/status jargon, no fake controls, no glyph icons, no blocking dialogs.
const ui=appFiles.filter(f=>/features|app\.component|shared/.test(f)).map(f=>[rel(f),readFileSync(f,'utf8')]);
for(const [f,src] of ui){
 for(const bad of [/BROWSER PREVIEW/,/INTEGRATION REQUIRED/,/Native module pending/i,/Firebase project not connected/i,/Read SMS/,/[◈✦◉⌘✧◎☰☀☾]/,/\bconfirm\(['"`]/,/<audio\b/])
  assert.ok(!bad.test(src),`${f} contains ${bad}`);
}
assert.ok(!existsSafe('src/app/features/screen.component.ts'),'monolithic screen component must stay split');
function existsSafe(p){try{statSync(join(root,p));return true;}catch{return false;}}

// 6. Translations complete: te/hi carry every English key, none empty; templates only use known keys.
const text=read('src/app/core/ui-text.ts');
const block=name=>text.split(`const ${name}`)[1].split('\n};')[0];
const keys=b=>[...b.matchAll(/^\s{2}(\w+):/gm)].map(m=>m[1]);
const en=keys(block('EN = {'));assert.ok(en.length>150,'UI text dictionary unexpectedly small');
for(const lang of ['TE: UiText = {','HI: UiText = {']){const k=keys(block(lang));assert.deepEqual([...k].sort(),[...en].sort(),`${lang} keys differ from English`);assert.ok(!/:\s*''/.test(block(lang)),`${lang} has empty strings`);}
const enSet=new Set(en);
for(const [f,src] of ui.filter(([f])=>!/account-pages|disclosures/.test(f)))for(const m of src.matchAll(/\bt\(\)\.(\w+)/g))assert.ok(enSet.has(m[1]),`${f} uses unknown text key ${m[1]}`);

// 7. Native plugin registered once (duplicate registration warns and risks divergent proxies).
const regs=appFiles.map(f=>readFileSync(f,'utf8')).join('\n').match(/registerPlugin[^(]*\(\s*'SvaraAndroid'/g)||[];
assert.equal(regs.length,1,'SvaraAndroid must be registered exactly once');

// 8. Mobile polish: safe areas, 12px minimum text, reduced motion, light theme, one icon set.
assert.match(css,/safe-area-inset-top/);assert.match(css,/safe-area-inset-bottom/);
assert.ok(!/font-size:\s*(?:[0-9]|1[01])(?:\.\d+)?px/.test(css),'text smaller than 12px');
assert.match(css,/prefers-reduced-motion/);assert.match(css,/\.app-shell\.light/);
assert.match(read('src/app/shared/icon.component.ts'),/selector: 'svara-icon'/);

// 9. Recordings: one shared player, delete errors surfaced, rename/share present.
const rec=read('src/app/features/recordings.component.ts');
for(const m of ['stopPlayback()','recDeleteFailed','saveName(','navigator','durationMs'])assert.ok(rec.includes(m),'recordings missing '+m);

// 10. History stays opt-in and the toggle is reachable.
assert.match(read('src/app/core/preferences.service.ts'),/saveHistory=signal<boolean>\(this\.load\('saveHistory',false\)\)/);
assert.match(read('src/app/features/settings.component.ts'),/prefs\.saveHistory\.set\(!prefs\.saveHistory\(\)\)/);
console.log('PASS v5.8 UI: parse-clean sources, local fonts, single version, 5-tab IA with redirects, clean copy, full EN/TE/HI text, single native bridge, mobile polish, recordings and opt-in history');

// 11. Every suggestion chip on the Assistant screen must resolve to the intended offline intent in all three languages.
{
 const source=read('src/app/core/offline-intents.ts');
 const runtime=source.replace(/export type OfflineIntent =[\s\S]*?;\n/,'').replace('input:string):OfflineIntent','input)');
 const {parseOfflineIntent:parse}=await import('data:text/javascript;charset=utf-8,'+encodeURIComponent(runtime));
 const prompt=(lang,key)=>text.split(lang)[1].match(new RegExp(`\\n\\s{2}${key}: '([^']+)'`))[1];
 for(const lang of ['EN = {','TE: UiText = {','HI: UiText = {']){
  assert.equal(parse(prompt(lang,'promptTime')).type,'time',lang+' promptTime');
  assert.equal(parse(prompt(lang,'promptDate')).type,'date',lang+' promptDate');
  assert.equal(parse(prompt(lang,'promptAlarms')).type,'alarm-list',lang+' promptAlarms');
 }
 assert.equal(parse('What time is it?').type,'time');assert.equal(parse('What is today’s date?').type,'date');
 console.log('PASS v5.8 Assistant suggestion chips resolve to time/date/alarm intents in EN/TE/HI');
}
