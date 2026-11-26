import {existsSync,readFileSync,writeFileSync,mkdirSync,copyFileSync,rmSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {withListener} from './lib/notification-listener.mjs';
const root=resolve(import.meta.dirname,'..');
const android=join(root,'android');
if(!existsSync(join(android,'app','src','main','AndroidManifest.xml'))){console.error('Android project not generated. Run npm install && npm run build && npx cap add android first.');process.exit(1)}
const java=join(android,'app','src','main','java','in','picsecure','svara');mkdirSync(java,{recursive:true});
for(const name of ['SvaraBubbleService.kt','SvaraAndroidPlugin.kt','SvaraAppUpdater.kt','SvaraNotificationListener.kt','SvaraOfflineSpeechPlugin.kt','SvaraReminderReceiver.kt','SvaraReminderStore.kt','SvaraBootReceiver.kt','SvaraInCallService.kt','SvaraCallActivity.kt'])copyFileSync(join(root,'android-native','kotlin',name),join(java,name));
// The old app-level wake service (replaced by the plugin's SvaraWakeService) must not linger in generated projects.
rmSync(join(java,'SvaraWakeService.kt'),{force:true});
// Capacitor 7 generates MainActivity.java by default; support both Java and Kotlin.
const activityKt=join(java,'MainActivity.kt');
const activityJava=join(java,'MainActivity.java');
const pluginNames=['SvaraAndroidPlugin','SvaraOfflineSpeechPlugin'];
if(existsSync(activityJava)){
 let code=readFileSync(activityJava,'utf8');
 if(!/^package in\.picsecure\.svara\s*;/m.test(code))throw new Error('Unexpected Java package: expected in.picsecure.svara');
 if(!/extends\s+BridgeActivity/.test(code))throw new Error('Expected Capacitor BridgeActivity in MainActivity.java');
 if(!code.includes('void onCreate(')){
  if(!/public\s+class\s+MainActivity\s+extends\s+BridgeActivity\s*\{\s*\}/s.test(code))
   throw new Error('Custom MainActivity.java detected. Register native plugins manually to preserve custom code.');
  code=code.replace(/\{\s*\}\s*$/,`{
    @Override public void onCreate(android.os.Bundle savedInstanceState) {
      registerPlugin(SvaraAndroidPlugin.class);
      registerPlugin(SvaraOfflineSpeechPlugin.class);
      super.onCreate(savedInstanceState);
    }
  }`);
 }else if(!pluginNames.every(name=>code.includes('registerPlugin('+name+'.class)'))){
  if(!/super\.onCreate\(savedInstanceState\)/.test(code))
   throw new Error('Custom Java onCreate; register plugins manually.');
  for(const name of pluginNames){
   if(!code.includes('registerPlugin('+name+'.class)'))
    code=code.replace(/super\.onCreate\(savedInstanceState\)/,'registerPlugin('+name+'.class);\n      super.onCreate(savedInstanceState)');
  }
 }
 writeFileSync(activityJava,code);
}else if(existsSync(activityKt)){
 let code=readFileSync(activityKt,'utf8');
 if(!/^package (?:in|`in`)\.picsecure\.svara/m.test(code)||!/BridgeActivity/.test(code))
  throw new Error('Unexpected Kotlin MainActivity');
 if(!code.includes('onCreate(')){
  if(!/class MainActivity\s*:\s*BridgeActivity\(\)\s*\{?\s*\}?\s*$/.test(code.trim()))
   throw new Error('Custom Kotlin MainActivity; register plugins manually.');
  // `in` is a Kotlin keyword: the package must be escaped or the app does not compile.
  code=`package \`in\`.picsecure.svara

import android.os.Bundle
import com.getcapacitor.BridgeActivity

class MainActivity : BridgeActivity() {
 override fun onCreate(savedInstanceState: Bundle?) {
  registerPlugin(SvaraAndroidPlugin::class.java)
  registerPlugin(SvaraOfflineSpeechPlugin::class.java)
  super.onCreate(savedInstanceState)
 }
}
`;
 }else{
  if(!/super\.onCreate\(savedInstanceState\)/.test(code))
   throw new Error('Custom Kotlin onCreate; register plugins manually.');
  for(const name of pluginNames){
   if(!code.includes('registerPlugin('+name+'::class.java)'))
    code=code.replace('super.onCreate(savedInstanceState)','registerPlugin('+name+'::class.java)\n  super.onCreate(savedInstanceState)');
  }
 }
 writeFileSync(activityKt,code);
}else throw new Error('Neither MainActivity.java nor MainActivity.kt found. Check Capacitor package.');

const appGradle=join(android,'app','build.gradle');
if(!existsSync(appGradle))throw new Error('Android app/build.gradle missing');
let gradle=readFileSync(appGradle,'utf8');
if(!gradle.includes('com.alphacephei:vosk-android')) {
 gradle += "\n// Fully local Vosk recognition, requires separately provisioned language models.\ndependencies { implementation 'com.alphacephei:vosk-android:0.3.47' }\n";
 writeFileSync(appGradle,gradle);
}
// Kotlin for the native files. Kotlin 2.0.21 (the same compiler the sources are checked with) — it also reads the
// metadata of current AndroidX libraries. The Kotlin plugin must be applied AFTER com.android.application, and its
// JVM target must match the Java 21 that Capacitor 7 compiles with, or Gradle stops with a JVM-target mismatch.
const KOTLIN='2.0.21';
{
 const projectGradle=join(android,'build.gradle');
 let project=readFileSync(projectGradle,'utf8');
 if(/org\.jetbrains\.kotlin:kotlin-gradle-plugin:[\d.]+/.test(project))project=project.replace(/org\.jetbrains\.kotlin:kotlin-gradle-plugin:[\d.]+/,'org.jetbrains.kotlin:kotlin-gradle-plugin:'+KOTLIN);
 else{
  const match=project.match(/classpath\s+['"]com\.android\.tools\.build:gradle:[^'"]+['"]/);
  if(!match)throw new Error('Cannot locate Android Gradle buildscript dependencies; configure Kotlin manually');
  project=project.replace(match[0],match[0]+"\n        classpath 'org.jetbrains.kotlin:kotlin-gradle-plugin:"+KOTLIN+"'");
 }
 // The voice plugin reads kotlin_version from the root project, so both use the same compiler.
 if(!/ext\.kotlin_version\s*=/.test(project))project=project.replace(/buildscript\s*\{/,"buildscript {\n    ext.kotlin_version = '"+KOTLIN+"'");
 else project=project.replace(/ext\.kotlin_version\s*=\s*['"][\d.]+['"]/,"ext.kotlin_version = '"+KOTLIN+"'");
 writeFileSync(projectGradle,project);
 const KOTLIN_APPLY="apply plugin: 'org.jetbrains.kotlin.android'";
 gradle=gradle.split('\n').filter(l=>l.trim()!==KOTLIN_APPLY).join('\n');   // also repairs older runs that put it first
 const androidApply=gradle.match(/^apply plugin:\s*['"]com\.android\.application['"]\s*$/m);
 if(!androidApply)throw new Error("android/app/build.gradle has no \"apply plugin: 'com.android.application'\" line; add Kotlin manually");
 gradle=gradle.replace(androidApply[0],androidApply[0]+'\n'+KOTLIN_APPLY);
 if(!/kotlinOptions\s*\{[^}]*jvmTarget/.test(gradle))gradle+="\n// Same JVM target as Capacitor's Java 21 compile options.\nandroid { kotlinOptions { jvmTarget = '21' } }\n";
 // Release builds run "lintVital", which crashes inside AndroidX lifecycle's lint check (NullSafeMutableLiveData was
 // compiled for an older Kotlin analysis API: "KaCallableMemberCall, but interface was expected"). That is a tool
 // bug, not a code problem: the check is turned off and a lint crash no longer stops the release build.
 if(!/lint\s*\{[^}]*checkReleaseBuilds/.test(gradle))gradle+="\n// Lint tool crash workaround (AndroidX lifecycle lint vs Kotlin 2 analysis API).\nandroid { lint { checkReleaseBuilds = false\n abortOnError = false\n disable += 'NullSafeMutableLiveData' } }\n";
 // Phones only: ARM native code (no x86 emulator libraries). The debug APK can be cut to one CPU type with
 // -PsvaraAbi=arm64-v8a (scripts/build-debug-apk.mjs picks the connected phone's); Play splits by CPU itself.
 if(!gradle.includes('svaraAbi'))gradle+="\n// Svara: ARM phones only (Play delivers one CPU type per phone; see scripts/build-debug-apk.mjs).\nandroid { defaultConfig { ndk { abiFilters.clear(); abiFilters.addAll((project.findProperty('svaraAbi') ?: 'arm64-v8a,armeabi-v7a').toString().split(',').collect { it.trim() }) } } }\n";
 writeFileSync(appGradle,gradle);
}
const manifest=join(android,'app','src','main','AndroidManifest.xml');
let xml=readFileSync(manifest,'utf8');
if(!/<manifest\b/.test(xml)||!/<application\b/.test(xml)||!/<\/application>/.test(xml))
 throw new Error('Unexpected AndroidManifest.xml');
function insertBeforeApplication(fragment){xml=xml.replace(/<application\b/,fragment+'\n    <application')}
function addPermission(name){
 if(!xml.includes('android.permission.'+name))
  insertBeforeApplication('<uses-permission android:name="android.permission.'+name+'" />');
}
addPermission('RECORD_AUDIO');
// Routing the microphone to a Bluetooth/wired headset (helmet headset on a bike). A normal, install-time permission.
addPermission('MODIFY_AUDIO_SETTINGS');
// "Close YouTube": after sending it to the background, Android 13 and older let Svara end its background process.
// A normal, install-time permission (Android 14+ allows it only for Svara itself, so there it is just sent away).
addPermission('KILL_BACKGROUND_PROCESSES');
addPermission('WAKE_LOCK');
addPermission('FOREGROUND_SERVICE');
addPermission('FOREGROUND_SERVICE_MICROPHONE');
addPermission('POST_NOTIFICATIONS');
// v8.4 device control, each asked for by the owner: place calls, end/decline calls (Android 9+), find a contact by name.
addPermission('CALL_PHONE');
addPermission('ANSWER_PHONE_CALLS');
addPermission('READ_CONTACTS');
// v8.4 phone controls: Wi-Fi state (direct switch only on Android 9 and older), Bluetooth, brightness, Do Not Disturb.
addPermission('ACCESS_WIFI_STATE');
addPermission('CHANGE_WIFI_STATE');
addPermission('BLUETOOTH_CONNECT');
addPermission('ACCESS_NOTIFICATION_POLICY');
// v8.5 "how far is Tirupati" (from where I am): location is asked for only then, by the WebView, once.
// "New version — Update" inside the app for sideloaded installs (scripts/build-release-aab.mjs removes this for Play,
// which updates the app itself).
addPermission('REQUEST_INSTALL_PACKAGES');
addPermission('ACCESS_COARSE_LOCATION');
addPermission('ACCESS_FINE_LOCATION');
if(!xml.includes('android.permission.BLUETOOTH"'))
 insertBeforeApplication('<uses-permission android:name="android.permission.BLUETOOTH" android:maxSdkVersion="30" />');
if(!xml.includes('android.permission.BLUETOOTH_ADMIN'))
 insertBeforeApplication('<uses-permission android:name="android.permission.BLUETOOTH_ADMIN" android:maxSdkVersion="30" />');
if(!xml.includes('android.permission.WRITE_SETTINGS'))
 insertBeforeApplication('<uses-permission android:name="android.permission.WRITE_SETTINGS" tools:ignore="ProtectedPermissions" />');
if(!/xmlns:tools=/.test(xml)) xml=xml.replace(/<manifest\b/,'<manifest xmlns:tools="http://schemas.android.com/tools"');
if(!xml.includes('com.android.alarm.permission.SET_ALARM'))
 insertBeforeApplication('<uses-permission android:name="com.android.alarm.permission.SET_ALARM" />');
if(!xml.includes('android.speech.RecognitionService'))
 insertBeforeApplication('<queries><intent><action android:name="android.speech.RecognitionService" /></intent></queries>');
// "Open WhatsApp": Android 11+ only shows apps a package declares it looks for. Launcher apps are enough
// (no QUERY_ALL_PACKAGES, which Play restricts).
// One <queries> element: the launcher intent joins the speech-service one.
if(!xml.includes('<category android:name="android.intent.category.LAUNCHER" /></intent></queries>')&&!/<queries>[\s\S]*?android\.intent\.category\.LAUNCHER[\s\S]*?<\/queries>/.test(xml))
 xml=xml.replace('</queries>','<intent><action android:name="android.intent.action.MAIN" /><category android:name="android.intent.category.LAUNCHER" /></intent></queries>');
// v8.3: "Hey Svara" moved into the svara-voice plugin (its manifest merges in). Remove the old app-level service.
xml=xml.replace(/\s*<service android:name="\.SvaraWakeService"[^>]*\/>/g,'');
// Kept for the Play Store build; APK builds drop it again (scripts/lib/notification-listener.mjs).
xml=withListener(xml,true);
if(!xml.includes('SvaraInCallService'))
 xml=xml.replace('</application>',`        <service android:name=".SvaraInCallService" android:permission="android.permission.BIND_INCALL_SERVICE" android:exported="true">
            <meta-data android:name="android.telecom.IN_CALL_SERVICE_UI" android:value="true" />
            <intent-filter><action android:name="android.telecom.InCallService" /></intent-filter>
        </service>\n    </application>`);
if(!xml.includes('SvaraCallActivity'))
 xml=xml.replace('</application>', '        <activity android:name=".SvaraCallActivity" android:exported="false" android:showWhenLocked="true" android:turnScreenOn="true" />\n    </application>');
// Fail closed when the generated Activity is missing or cannot accept an intent filter.
// A silent no-op here would leave an apparently configured but ineligible dialer.
if(!xml.includes('android.intent.action.DIAL')) {
 const activity=/<activity\b(?=[^>]*\bandroid:name\s*=\s*["']\.MainActivity["'])[^>]*>/s;
 const match=xml.match(activity);
 if(!match || match[0].endsWith('/>'))
  throw new Error('MainActivity must be a non-self-closing manifest activity for ACTION_DIAL');
 xml=xml.replace(activity,match[0]+'\n            <intent-filter><action android:name="android.intent.action.DIAL" /><category android:name="android.intent.category.DEFAULT" /><data android:scheme="tel" /></intent-filter>');
}
// v8.4 floating bubble: over other apps, with a quiet "bubble is on" notification (special-use foreground service).
addPermission('SYSTEM_ALERT_WINDOW');
addPermission('FOREGROUND_SERVICE_SPECIAL_USE');
if(!xml.includes('SvaraBubbleService'))
 xml=xml.replace('</application>','        <service android:name=".SvaraBubbleService" android:exported="false" android:foregroundServiceType="specialUse">\n            <property android:name="android.app.PROPERTY_SPECIAL_USE_FGS_SUBTYPE" android:value="Floating assistant button the user turned on; tap opens the voice assistant" />\n        </service>\n    </application>');
if(!xml.includes('SvaraNotificationActionReceiver'))
 xml=xml.replace('</application>','        <receiver android:name=".SvaraNotificationActionReceiver" android:exported="false" />\n    </application>');
if(!xml.includes('SvaraReminderReceiver'))
 xml=xml.replace('</application>','        <receiver android:name=".SvaraReminderReceiver" android:exported="false" />\n    </application>');
if(!xml.includes('SvaraBootReceiver'))
 xml=xml.replace('</application>', '        <receiver android:name=".SvaraBootReceiver" android:enabled="true" android:exported="true"><intent-filter><action android:name="android.intent.action.BOOT_COMPLETED" /><action android:name="android.intent.action.MY_PACKAGE_REPLACED" /></intent-filter></receiver>\n    </application>');
if(!xml.includes('android.permission.RECEIVE_BOOT_COMPLETED'))
 insertBeforeApplication('<uses-permission android:name="android.permission.RECEIVE_BOOT_COMPLETED" />');
// Explicitly opt out of platform backup for local reminder labels and private app data.
if(!/android:allowBackup=/.test(xml)) xml=xml.replace(/<application\b/,'<application android:allowBackup="false"');
writeFileSync(manifest,xml);
console.log('Svara native bridge registered. Manifest entries inserted in valid locations. No READ_SMS or background microphone.');
