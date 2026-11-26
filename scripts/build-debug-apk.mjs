// Test APK for sideloading. Smaller than a "fat" APK:
//   • Both ARM CPU types by default, so the APK installs on ANY phone it is shared to (many phones run 32-bit Android
//     even on a 64-bit CPU; an APK without their type shows "App not installed"). --abi phone = only the connected
//     phone's type (smaller, for your own phone); --abi arm64-v8a / armeabi-v7a picks one.
//   • --langs te,en bundles only those offline voice models (Telugu 123 MB, Hindi 79 MB, English 55 MB unpacked).
//     Default: all three, so every language works offline.
// The Play Store build (npm run android:release-aab) is smaller still: Play sends one CPU type, and each phone downloads
// only the voice language its owner uses.
import {spawnSync} from 'node:child_process';
import {copyFileSync,existsSync,readFileSync,statSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {adbPath,androidEnv,androidHome} from './lib/android-env.mjs';
import {patchGradle,readProps} from './release-signing.mjs';
import {setListener,rememberChoice} from './lib/notification-listener.mjs';

export function parseArgs(argv){
  const get=name=>{const i=argv.indexOf('--'+name);if(i>=0&&argv[i+1]&&!argv[i+1].startsWith('--'))return argv[i+1];const eq=argv.find(a=>a.startsWith('--'+name+'='));return eq?eq.slice(name.length+3):null;};
  const langs=get('langs');const abi=get('abi');
  const wanted=langs?langs.split(',').map(s=>s.trim()).filter(Boolean):null;
  if(wanted&&(!wanted.length||wanted.some(l=>!['en','te','hi'].includes(l))))throw new Error('--langs takes en, te and/or hi, e.g. --langs te,en');
  if(abi&&!['all','phone','arm64-v8a','armeabi-v7a'].includes(abi))throw new Error('--abi takes all, phone, arm64-v8a or armeabi-v7a');
  return {langs:wanted,abi,notifications:argv.includes('--notifications')};
}

/** The phone's CPU type, if exactly one ARM phone is connected and allowed. */
function phoneAbi(env){
  const adb=adbPath();const d=spawnSync(adb,['devices'],{encoding:'utf8',env});
  if(d.error||d.status!==0)return null;
  const ids=d.stdout.split('\n').slice(1).map(l=>l.trim().split(/\s+/)).filter(p=>p[1]==='device').map(p=>p[0]);
  if(ids.length!==1)return null;
  const r=spawnSync(adb,['-s',ids[0],'shell','getprop','ro.product.cpu.abi'],{encoding:'utf8',env});
  const abi=(r.stdout||'').trim();
  return ['arm64-v8a','armeabi-v7a'].includes(abi)?abi:null;
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  let opts;
  try{opts=parseArgs(process.argv.slice(2));}catch(e){console.error('✖',e.message);process.exit(1);}
  const android=resolve('android');
  const win=process.platform==='win32';
  const wrapper=resolve(android,win?'gradlew.bat':'gradlew');
  if(!existsSync(wrapper)){console.error('Missing Gradle wrapper; run npm run android:prepare');process.exit(1)}
  if(!androidHome()){console.error('✖ Android SDK not found. Run once: npm run android:sdk   (no Android Studio needed)');process.exit(1)}
  const env=androidEnv();
  // Signed with your upload key when it exists, so later "npm run release:live" APK updates install over this build.
  if(readProps()&&patchGradle(resolve(android,'app/build.gradle')))console.log('Signing with your upload key (in-app updates can replace this build).');
  // Without the upload key Android signs with this computer's debug key: such an APK can't update a Svara installed
  // from another build (Android says "App not installed"). Say so up front.
  else if(!readProps())console.log('⚠ No upload key (npm run android:keystore). This APK is signed with this computer\'s debug key: on a phone that already has Svara from another build, uninstall that first.');
  if(opts.langs){
    const py=spawnSync(win?'python':'python3',['scripts/install-bundled-vosk-models.py','--langs',opts.langs.join(',')],{stdio:'inherit'});
    if(py.status!==0)process.exit(py.status||1);
  }
  // Installs from WhatsApp/Files/browser are blocked by Play Protect when the notification listener is declared.
  rememberChoice(android,opts.notifications);
  if(!setListener(resolve(android,'app/src/main/AndroidManifest.xml'),opts.notifications))console.log('Notification reading left out (any phone can install this APK; adb install only? add --notifications).');
  const abi=opts.abi==='phone'?(phoneAbi(env)||'arm64-v8a,armeabi-v7a'):opts.abi&&opts.abi!=='all'?opts.abi:'arm64-v8a,armeabi-v7a';
  console.log(`Building for ${abi}${opts.langs?`, voices: ${opts.langs.join(', ')}`:', voices: en, te, hi'}`);
  const args=['assembleDebug','--stacktrace','-PsvaraAbi='+abi];
  // Windows: gradlew.bat must run through a shell on Node 22 (CVE-2024-27980); quote the path for spaces.
  const r=win?spawnSync(`"${wrapper}"`,args,{cwd:android,stdio:'inherit',shell:true,env}):spawnSync('sh',[wrapper,...args],{cwd:android,stdio:'inherit',shell:false,env});
  if(r.error){console.error(r.error.message);process.exit(1)}
  if(r.status!==0)process.exit(r.status||1);
  const apk=resolve(android,'app/build/outputs/apk/debug/app-debug.apk');
  if(!existsSync(apk)){console.error('Gradle returned success but debug APK missing');process.exit(1)}
  // A clearly named copy to share (Android 6+, every ARM phone).
  const version=JSON.parse(readFileSync('package.json','utf8')).version;
  const share=resolve(android,`app/build/outputs/apk/debug/Svara-${version}.apk`);copyFileSync(apk,share);
  console.log(`Built: ${share} (${Math.round(statSync(share).size/1048576)} MB)`);
  if(!abi.includes(','))console.log(`  Built only for ${abi} (this phone). To share with other phones build without --abi.`);
  if(opts.notifications)console.log('  ⚠ Includes notification reading: Play Protect blocks installing this file from WhatsApp/Files/browser ("App not installed"). Install it over USB: npm run android:install');
  else console.log('  Share this file (WhatsApp, Drive, Files): installs on any Android 6+ phone. Your own phone over USB: npm run android:install');
}
