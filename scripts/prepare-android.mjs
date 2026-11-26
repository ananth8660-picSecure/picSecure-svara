import {existsSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
const win=process.platform==='win32';
function run(cmd,args){
 // Windows: npm/npx are .cmd shims, which Node 22 only runs through a shell (CVE-2024-27980). Args are fixed literals.
 const r=spawnSync(cmd,args,{stdio:'inherit',shell:win&&(cmd==='npm'||cmd==='npx')});
 if(r.error){console.error(r.error.message);process.exit(1)}
 if(r.status!==0)process.exit(r.status||1);
}
if(!existsSync('node_modules/@capacitor/cli')){
 console.error('Dependencies missing. Run npm install (or npm ci when package-lock.json is available).');
 process.exit(1);
}
run('npm',['run','build']);
if(!existsSync('android'))run('npx',['--no-install','cap','add','android']);
run('npm',['run','android:bridge']);
run('npx',['--no-install','cap','sync','android']);
// versionCode/versionName from package.json, and record this native build for live-update compatibility.
run(process.execPath,['scripts/sync-version.mjs','--android']);
function python(script){
 if(win){
  const probe=spawnSync('py',['-3','--version'],{stdio:'ignore'});
  if(probe.status===0)run('py',['-3',script]);else run('python',[script]);
 }else run('python3',[script]);
}
python('scripts/apply-svara-branding.py');
python('scripts/install-bundled-vosk-models.py');
run(process.execPath,['scripts/android-build-preflight.mjs']);
