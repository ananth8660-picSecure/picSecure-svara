import { existsSync, statSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
const root=resolve(import.meta.dirname,'..');
const android=join(root,'android');
const missing=[];
function check(relative){const packed=relative.replace('app/src/main/assets/vosk-models','svara_voice_models/src/main/assets/vosk-models');if(packed!==relative&&existsSync(join(android,packed))&&statSync(join(android,packed)).size>0)return;const p=join(android,relative);if(!existsSync(p)||!statSync(p).isFile()||statSync(p).size===0)missing.push(relative);}
check('app/src/main/AndroidManifest.xml');
check('app/build.gradle');
for(const lang of ['en','hi','te'])for(const name of ['am/final.mdl','conf/model.conf'])check(`app/src/main/assets/vosk-models/${lang}/${name}`);
for(const name of ['mfcc.conf','final.ext.raw','mean.vec','transform.mat'])check(`app/src/main/assets/vosk-models/spk/${name}`);
for(const name of ['res/mipmap-anydpi-v26/ic_launcher.xml','res/mipmap-xxxhdpi/ic_launcher_monochrome.png','res/drawable-xxxhdpi/svara_splash_icon.png','res/drawable-anydpi-v31/svara_splash_anim.xml'])check(`app/src/main/${name}`);
if(existsSync(join(android,'app/src/main/res/values/styles.xml'))&&!readFileSync(join(android,'app/src/main/res/values/styles.xml'),'utf8').includes('svara_splash_anim'))missing.push('styles.xml: Svara splash theme (run scripts/apply-svara-branding.py)');
const manifest=join(android,'app/src/main/AndroidManifest.xml');
if(existsSync(manifest)){
 const xml=readFileSync(manifest,'utf8');
 for(const name of ['SvaraInCallService','SvaraNotificationListener','SvaraBootReceiver','SvaraNotificationActionReceiver'])if(!xml.includes(name))missing.push('manifest:'+name);
}
// "Hey Svara" runs in the voice plugin's own service: it is declared in the plugin's manifest and merged into the app
// at build time, so it is checked there (the app manifest never contains it).
const pluginManifest=join(root,'packages/svara-voice/android/src/main/AndroidManifest.xml');
if(!existsSync(pluginManifest)||!readFileSync(pluginManifest,'utf8').includes('in.picsecure.svara.voice.SvaraWakeService'))missing.push('svara-voice plugin manifest: SvaraWakeService');
if(missing.length){console.error('Android build prerequisites missing:\n'+missing.map(x=>' - '+x).join('\n'));process.exit(1)}
console.log('PASS: Android native bridge manifest, 3 offline language models and the Voice ID speaker model present');
