import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,rmSync,copyFileSync} from 'node:fs';
import {tmpdir} from 'node:os';import {join} from 'node:path';import {spawnSync} from 'node:child_process';import assert from 'node:assert/strict';
const root=join(import.meta.dirname,'..');
const cases=[
 ['java','package in.picsecure.svara;\nimport com.getcapacitor.BridgeActivity;\npublic class MainActivity extends BridgeActivity {}\n'],
 ['kotlin','package in.picsecure.svara\nimport com.getcapacitor.BridgeActivity\nclass MainActivity : BridgeActivity() {}\n']
];
for(const [kind,content] of cases){
 const dir=mkdtempSync(join(tmpdir(),'svara-bridge-'));
 try{
  mkdirSync(join(dir,'scripts'),{recursive:true});
  mkdirSync(join(dir,'android-native','kotlin'),{recursive:true});
  mkdirSync(join(dir,'android','app','src','main','java','in','picsecure','svara'),{recursive:true});
  copyFileSync(join(root,'scripts','install-android-bridge.mjs'),join(dir,'scripts','install-android-bridge.mjs'));
  mkdirSync(join(dir,'scripts','lib'),{recursive:true});copyFileSync(join(root,'scripts','lib','notification-listener.mjs'),join(dir,'scripts','lib','notification-listener.mjs'));
  for(const name of ['SvaraBubbleService.kt','SvaraAndroidPlugin.kt','SvaraAppUpdater.kt','SvaraNotificationListener.kt','SvaraOfflineSpeechPlugin.kt','SvaraReminderReceiver.kt','SvaraReminderStore.kt','SvaraBootReceiver.kt','SvaraInCallService.kt','SvaraCallActivity.kt'])
   copyFileSync(join(root,'android-native','kotlin',name),join(dir,'android-native','kotlin',name));
  const main=join(dir,'android','app','src','main');
  writeFileSync(join(main,'AndroidManifest.xml'),'<manifest xmlns:android="http://schemas.android.com/apk/res/android"><application><activity android:exported="true" android:name=".MainActivity"></activity></application></manifest>');
  const ext=kind==='java'?'java':'kt';
  const path=join(main,'java','in','picsecure','svara','MainActivity.'+ext);
  writeFileSync(path,content);
  writeFileSync(join(dir,'android','build.gradle'),"buildscript { dependencies { classpath 'com.android.tools.build:gradle:8.7.2' } }");
  // An earlier installer put the Kotlin plugin first (Gradle rejects that): it must be repaired.
  writeFileSync(join(dir,'android','app','build.gradle'),"apply plugin: 'org.jetbrains.kotlin.android'\napply plugin: 'com.android.application'");
  for(let i=0;i<2;i++){
   const r=spawnSync(process.execPath,[join(dir,'scripts','install-android-bridge.mjs')],{encoding:'utf8'});
   assert.equal(r.status,0,r.stderr);
  }
  const updated=readFileSync(path,'utf8');
  for(const name of ['SvaraAndroidPlugin','SvaraOfflineSpeechPlugin'])
   assert.equal(updated.split('registerPlugin('+name+(kind==='java'?'.class)':'::class.java)')).length-1,1);
  const manifest=readFileSync(join(main,'AndroidManifest.xml'),'utf8');
  assert.match(manifest,/android.intent.action.DIAL/);assert.match(manifest,/SvaraNotificationListener/);assert.match(manifest,/SvaraReminderReceiver/);assert.match(manifest,/SvaraBootReceiver/);assert.match(manifest,/RECEIVE_BOOT_COMPLETED/);
  assert.match(manifest,/android.permission.RECORD_AUDIO/);
  assert.match(manifest,/android.speech.RecognitionService/);
  const appIndex=manifest.indexOf('<application');
  assert.ok(manifest.indexOf('<uses-permission android:name="android.permission.RECORD_AUDIO"')<appIndex);
  assert.ok(manifest.indexOf('<uses-permission android:name="android.permission.POST_NOTIFICATIONS"')<appIndex);
  assert.ok(manifest.indexOf('<queries>')<appIndex);
  assert.ok(manifest.indexOf('SvaraReminderReceiver')>appIndex);
  assert.equal(manifest.includes('\\n'),false,'manifest must contain real newlines');
  assert.equal((manifest.match(/<queries>/g)||[]).length,1);
  assert.match(manifest,/<queries>[\s\S]*android.intent.category.LAUNCHER[\s\S]*<\/queries>/,'launcher apps visible for "open WhatsApp"');
  assert.match(readFileSync(join(dir,'android','app','build.gradle'),'utf8'),/abiFilters.addAll/,'ARM-only native code');
  assert.equal((manifest.match(/<uses-permission android:name="android.permission.RECORD_AUDIO"/g)||[]).length,1);
  const gradle=readFileSync(join(dir,'android','app','build.gradle'),'utf8');
  assert.equal(gradle.split("apply plugin: 'org.jetbrains.kotlin.android'").length-1,1);
  assert.ok(gradle.indexOf("apply plugin: 'com.android.application'")<gradle.indexOf("apply plugin: 'org.jetbrains.kotlin.android'"),'Kotlin plugin after the Android plugin');
  assert.equal((gradle.match(/jvmTarget = '21'/g)||[]).length,1,'Kotlin JVM target matches Java 21');
  const project=readFileSync(join(dir,'android','build.gradle'),'utf8');
  assert.match(project,/kotlin-gradle-plugin:2\.0\.21/);assert.match(project,/ext\.kotlin_version = '2\.0\.21'/);
  console.log('PASS:',kind,'Capacitor MainActivity native bridge idempotence');
 }finally{rmSync(dir,{recursive:true,force:true})}
}
