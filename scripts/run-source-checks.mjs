import {readdirSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {existsSync,rmSync} from 'node:fs';
import {STALE_FILES} from './lib/stale-files.mjs';
// fileURLToPath, not URL.pathname: on Windows .pathname gives "/C:/..." which Node resolves to "C:\\C:\\...".
const here=fileURLToPath(new URL('./',import.meta.url));
// Files from older Svara versions (left when a new zip is extracted over an old folder) are removed first, so their
// outdated checks do not run. Only this exact list is touched.
const root=join(here,'..');
for(const f of STALE_FILES){const p=join(root,...f.split('/'));if(existsSync(p)){rmSync(p,{force:true});console.log('removed old file:',f);}}
const files=readdirSync(here).filter(x=>/^(verify|test-).*\.mjs$/.test(x)).sort();
let failures=0;
for(const file of files){
  const r=spawnSync(process.execPath,[join(here,file)],{stdio:'inherit'});
  if(r.status!==0){console.error('FAILED:',file);failures++}
}
console.log(`${files.length-failures}/${files.length} source checks passed`);
if(failures)process.exit(1);
