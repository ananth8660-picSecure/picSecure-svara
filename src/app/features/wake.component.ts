import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { type PluginListenerHandle } from '@capacitor/core';
import type { WakeRunState, WakeSensitivity } from '@picsecure/svara-voice';
import { SvaraCoreService } from '../core/svara-core.service';
import { PreferencesService } from '../core/preferences.service';
import { UiLanguageService } from '../core/ui-language.service';
import { WakeService } from '../core/wake.service';
import { AppPinService } from '../core/app-pin.service';
import { fmt, type UiText } from '../core/ui-text';
import { IconComponent } from '../shared/icon.component';
import { ConfirmService } from '../shared/confirm.service';
import { tap } from '../shared/haptics';
import { DatePipe } from '@angular/common';
import { VoiceService } from '../core/voice.service';

type View = 'loading' | 'unsupported' | 'off' | 'enrolling' | 'ready';
const VOICE_LANG: Record<string, 'en' | 'te' | 'hi'> = { English: 'en', Telugu: 'te', Hindi: 'hi' };
const STATUS_TEXT: Record<WakeRunState, keyof UiText> = {
  listening: 'wakeStatusListening', paused_call: 'wakeStatusPausedCall', paused_battery: 'wakeStatusPausedBattery', paused_saver: 'wakeStatusPausedSaver',
  paused_mic: 'wakeStatusPausedMic', paused_app: 'wakeStatusPausedApp', paused_locked: 'wakeStatusPausedLocked', stopped: 'wakeStatusOff', error: 'wakeStatusError'
};
const RETRY: Record<string, keyof UiText> = { no_speech: 'wakeRetryNoSpeech', too_short: 'wakeRetryShort', too_long: 'wakeRetryLong', one_more: 'wakeRetryOneMore', restart: 'wakeRetryRestart' };

/** "Hey Svara": record the owner's phrase, then turn background listening on or off (Android). */
/** "Keep listening with the screen off" (on by default since v8.7.4). */
const SCREEN_OFF_TEXT = {
 en: 'On (default): “Hey Svara” works with the screen off and locked too, like Google Assistant — uses a little more battery. Off: the microphone rests while the screen is off and listens again when you turn it on (always while charging).',
 te: 'ఆన్ (డిఫాల్ట్): స్క్రీన్ ఆఫ్‌లో, లాక్‌లో ఉన్నా “హే స్వర” పనిచేస్తుంది — కొంచెం ఎక్కువ బ్యాటరీ. ఆఫ్: స్క్రీన్ ఆఫ్‌లో మైక్ విశ్రాంతి తీసుకుంటుంది, స్క్రీన్ ఆన్ చేయగానే మళ్లీ వింటుంది (ఛార్జింగ్‌లో ఎప్పుడూ వింటుంది).',
 hi: 'चालू (डिफ़ॉल्ट): स्क्रीन बंद और लॉक होने पर भी “हे स्वरा” काम करता है — थोड़ी ज़्यादा बैटरी. बंद: स्क्रीन बंद होने पर माइक आराम करता है, स्क्रीन चालू करते ही फिर सुनता है (चार्जिंग पर हमेशा).',
} as const;
const NOTICE_TEXT = {
 en: { title: 'Hide the “Listening” notification', body: 'Android shows it while any app listens in the background. Turn it off on the next screen (or swipe it away): “Hey Svara” keeps working.', button: 'Hide it' },
 te: { title: '“వింటోంది” నోటిఫికేషన్ దాచండి', body: 'ఏ యాప్ అయినా బ్యాక్‌గ్రౌండ్‌లో వింటుంటే Android దాన్ని చూపిస్తుంది. తర్వాతి స్క్రీన్‌లో ఆఫ్ చేయండి (లేదా స్వైప్ చేయండి): “హే స్వర” పనిచేస్తూనే ఉంటుంది.', button: 'దాచండి' },
 hi: { title: '“सुन रहा है” नोटिफ़िकेशन छिपाएँ', body: 'कोई भी ऐप बैकग्राउंड में सुने तो Android इसे दिखाता है. अगली स्क्रीन पर बंद करें (या स्वाइप करें): “हे स्वरा” काम करता रहेगा.', button: 'छिपाएँ' },
} as const;

@Component({standalone:true,imports:[IconComponent,RouterLink,DatePipe],template:`
<section class="screen">
 <header class="screen-header"><h1>{{t().heySvara}}</h1><p>{{wake.web?t().wakeSubtitleWeb:t().wakeSubtitle}}</p></header>

 @switch(view()){
  @case('loading'){<div class="card"><p class="muted">{{t().checking}}</p></div>}
  @case('unsupported'){<div class="empty-state"><span class="empty-icon"><svara-icon name="mic" [size]="32"/></span><p>{{wake.status()?.error==='INSECURE_CONTEXT'?t().wakeInsecure:t().wakeAndroidOnly}}</p></div>}
  @case('off'){
   <section class="card"><div class="card-title"><span class="tile-icon"><svara-icon name="mic"/></span><div><h2>{{t().wakeOff}}</h2><p>{{t().wakeOffBody}}</p></div></div>
    @if(!wake.web&&!wake.desktop){<p class="muted small">{{t().wakeNeedsSetupAndroid}}</p>}
    <button class="primary-button" type="button" (click)="begin()">{{t().wakeSetup}}</button></section>
  }
  @case('enrolling'){
   <section class="card enroll">
    <div class="enroll-progress" role="img" [attr.aria-label]="progressLabel()">@for(i of dots();track i){<i [class.on]="i < collected()"></i>}</div>
    <p class="section-label center">{{progressLabel()}}</p>
    <blockquote class="phrase" [attr.lang]="lang()">{{t().heySvara}}</blockquote>
    @if(retryText()){<p class="banner warn" role="alert">{{retryText()}}</p>}
    <div class="enroll-mic"><div class="level-ring" [style.--level]="level()"></div>
     <button class="mic-button" type="button" [class.active]="recording()" [disabled]="recording()" (click)="record()" [attr.aria-label]="t().wakeSay"><svara-icon name="mic" [size]="30" [stroke]="2.1"/></button></div>
    <p class="muted center" aria-live="polite">{{recording()?t().voiceIdListening:t().wakeSay}}</p>
    <p class="muted small center">{{t().wakeTip}}</p>
    <button class="text-button" type="button" (click)="cancel()">{{t().cancel}}</button>
   </section>
  }
  @case('ready'){
   @if(justDone()){<p class="banner ok" role="status"><svara-icon name="check" [size]="16"/><span>{{t().wakeDone}}. {{t().wakeDoneBody}}@if(relaxed()){ {{t().wakeSavedRelaxed}}}</span></p>}
   @if(!wake.desktop&&!wake.web&&wake.status()&&!wake.status()?.openOverApps){<div class="banner warn" role="alert"><svara-icon name="info" [size]="16"/><span>{{t().wakeNeedOverlay}}</span><button class="secondary-button small" type="button" (click)="open('overlay')">{{t().wakeAllow}}</button></div>}
   <section class="card">
    <div class="setting"><div class="setting-text"><strong id="wake-label">{{t().wakeListen}}</strong><small>{{wake.desktop?t().wakeListenDescDesktop:wake.web?t().wakeListenDescWeb:t().wakeListenDesc}}</small></div>
     <button class="switch" type="button" role="switch" aria-labelledby="wake-label" [attr.aria-checked]="wake.pref().on" [class.on]="wake.pref().on" [disabled]="busy()" (click)="toggle()"><span></span></button></div>
    @if(wake.pref().on){<p class="muted small" aria-live="polite"><span class="status-dot" [class.on]="wake.status()?.status==='listening'"></span> {{statusText()}}</p>
     @if(heard()){<p class="small" [class.muted]="heard()==='yes'" role="status">{{heard()==='yes'?t().wakeHeardMatch:t().wakeHeardNoMatch}}@if(heardDetail()){<br/><small class="muted">{{heardDetail()}}</small>}</p>}}
    <div class="setting"><div class="setting-text"><strong>{{t().wakeSensitivity}}</strong><small>{{t().wakeSensHint}}</small></div>
     <div class="segmented" role="radiogroup" [attr.aria-label]="t().wakeSensitivity">@for(s of sensitivities;track s.value){<button type="button" role="radio" [attr.aria-checked]="wake.pref().sensitivity===s.value" [class.selected]="wake.pref().sensitivity===s.value" (click)="setSensitivity(s.value)">{{t()[s.label]}}</button>}</div></div>
    @if(!wake.web&&!wake.desktop){<div class="setting"><div class="setting-text"><strong id="screenoff-label">{{t().wakeScreenOffTitle}}</strong><small>{{screenOffBody()}}</small></div>
     <button class="switch" type="button" role="switch" aria-labelledby="screenoff-label" [attr.aria-checked]="wake.pref().screenOff!=='pause'" [class.on]="wake.pref().screenOff!=='pause'" (click)="toggleScreenOff()"><span></span></button></div>
    <div class="setting"><div class="setting-text"><strong>{{listenNotice().title}}</strong><small>{{listenNotice().body}}</small></div>
     <button class="secondary-button" type="button" (click)="open('listeningNotice')">{{listenNotice().button}}</button></div>}
   </section>
   @if(!wake.web){<section class="card"><h2 class="card-title">{{t().diagTitle}}</h2>
    @if(voice.heardLog().length){<ul class="diag-log">@for(e of voice.heardLog();track e.at){<li><small class="muted">{{e.at|date:'HH:mm:ss'}}</small> {{e.text}}</li>}</ul>}
    @else{<p class="muted small">{{t().diagEmpty}}</p>}</section>}
   @if(wake.web){@if(!pin.isSet()){<a class="banner warn link" routerLink="/settings"><svara-icon name="lock" [size]="16"/><span>{{t().wakeNeedPinWeb}}</span></a>}}
   @else if(!voiceId()){<a class="banner warn link" routerLink="/voice-profiles"><svara-icon name="shield" [size]="16"/><span>{{t().wakeNeedVoiceId}}</span></a>}
   @if(wake.desktop){<section class="card">
    <div class="setting"><div class="setting-text"><strong id="startup-label">{{t().wakeStartWindows}}</strong><small>{{t().wakeStartWindowsDesc}}</small></div>
     <button class="switch" type="button" role="switch" aria-labelledby="startup-label" [attr.aria-checked]="!!wake.status()?.startWithSystem" [class.on]="!!wake.status()?.startWithSystem" (click)="toggleStartup()"><span></span></button></div>
    <p class="muted small">{{t().wakeBatteryNoteDesktop}}</p>
   </section>}@else{<section class="card">
    @for(r of helpers();track r.panel){
     <div class="setting"><div class="setting-text"><strong>{{t()[r.title]}}</strong><small>{{t()[r.desc]}}</small></div>
      @if(r.ok){<span class="tag ok">{{t().wakeAllowed}}</span>}@else{<button class="secondary-button small" type="button" (click)="open(r.panel)">{{t().wakeAllow}}</button>}</div>}
    <p class="muted small">{{t().wakeBatteryNote}}</p>
   </section>}
   @if(wake.web||wake.desktop||wake.status()?.setUp){<div class="button-row"><button class="secondary-button" type="button" (click)="begin()">{{t().wakeRedo}}</button>
    <button class="text-button danger" type="button" (click)="remove()">{{t().wakeDelete}}</button></div>}
   @else{<section class="card"><div class="card-title"><span class="tile-icon"><svara-icon name="shield"/></span><div><h2>{{t().wakePersonalTitle}}</h2><p>{{t().wakePersonalBody}}</p></div></div>
    <button class="secondary-button" type="button" (click)="begin()">{{t().wakePersonalSetup}}</button></section>}
  }
 }
 @if(notice()){<p class="muted small" role="status">{{notice()}}</p>}
 <p class="muted small"><svara-icon name="lock" [size]="14"/> {{wake.web?t().wakePrivacyWeb:t().wakePrivacy}}</p>
</section>`})
export class WakeComponent implements OnInit, OnDestroy {
 private core=inject(SvaraCoreService);private prefs=inject(PreferencesService);private confirm=inject(ConfirmService);
 readonly wake=inject(WakeService);readonly pin=inject(AppPinService);readonly t=inject(UiLanguageService).ui;private readonly uiLang=inject(UiLanguageService).language;
 /** Android shows a notification while any app's microphone listens in the background; it can be hidden. */
 readonly listenNotice=computed(()=>NOTICE_TEXT[this.uiLang()]);
 readonly screenOffBody=computed(()=>SCREEN_OFF_TEXT[this.uiLang()]);
 readonly view=signal<View>('loading');readonly collected=signal(0);readonly required=signal(3);readonly recording=signal(false);readonly busy=signal(false);
 readonly level=signal(0);readonly notice=signal('');readonly retryText=signal('');readonly justDone=signal(false);readonly voiceId=signal(true);
 readonly lang=computed(()=>VOICE_LANG[String(this.prefs.language())]??'en');
 readonly relaxed=signal(false);
 readonly dots=computed(()=>Array.from({length:this.required()},(_,i)=>i));
 readonly progressLabel=computed(()=>fmt(this.t().wakeProgress,{n:Math.min(this.collected()+1,this.required()),total:this.required()}));
 readonly statusText=computed(()=>this.t()[STATUS_TEXT[this.wake.status()?.status??'stopped']??'wakeStatusOff']);
 readonly sensitivities:{value:WakeSensitivity;label:keyof UiText}[]=[{value:'low',label:'wakeSensLow'},{value:'normal',label:'wakeSensNormal'},{value:'high',label:'wakeSensHigh'}];
 readonly helpers=computed(()=>{const s=this.wake.status();return [
  {panel:'overlay' as const,title:'wakeOpenInstantly' as keyof UiText,desc:'wakeOpenInstantlyDesc' as keyof UiText,ok:!!s?.openOverApps},
  {panel:'battery' as const,title:'wakeBattery' as keyof UiText,desc:'wakeBatteryDesc' as keyof UiText,ok:!!s?.batteryUnrestricted},
  {panel:'notifications' as const,title:'wakeNotifications' as keyof UiText,desc:'wakeNotificationsDesc' as keyof UiText,ok:!!s?.notifications}];});
 private levelHandle?:PluginListenerHandle;private heardHandle?:PluginListenerHandle;private heardTimer?:ReturnType<typeof setTimeout>;
 readonly heard=signal<''|'yes'|'no'>('');
 readonly voice=inject(VoiceService);
 /** Numbers behind "heard you" / "not quite": how close the phrase was, the limit, the background noise. */
 readonly heardDetail=signal('');
 private onVisible=()=>{if(document.visibilityState==='visible')void this.wake.refresh();};

 async ngOnInit(){document.addEventListener('visibilitychange',this.onVisible);void this.pin.init();
  // Browser: show that the microphone heard something, matched or not, so a silent failure is visible.
  this.heardHandle=await this.core.voicePlugin.addListener('wakeHeard',e=>{this.heard.set(e.matched?'yes':'no');const x=e as {distance?:number;limit?:number;noise?:number;words?:boolean;reason?:string};if(x.reason==='net'&&typeof x.distance==='number')this.heardDetail.set(fmt(this.t().wakeHeardScore,{d:x.distance.toFixed(2),l:(x.limit??0).toFixed(2),n:String(x.noise??0)}));else if(typeof x.distance==='number')this.heardDetail.set(fmt(this.t().wakeHeardDetail,{d:x.distance.toFixed(3),l:(x.limit??0).toFixed(3),n:String(x.noise??0),w:x.words?' · “hey svara” heard':x.reason==='voice_id'?' · not your voice':x.reason?.startsWith('heard:')?' · heard “'+x.reason.slice(6)+'”':''}));clearTimeout(this.heardTimer);this.heardTimer=setTimeout(()=>this.heard.set(''),4000);}).catch(()=>undefined);
  await this.refresh();}

 private async refresh(){
  if(!this.wake.native){this.view.set('unsupported');return;}
  const s=await this.wake.refresh();
  if(!s?.supported){this.view.set('unsupported');return;}
  this.voiceId.set(await this.core.voicePlugin.isEnrolled({userKey:await this.core.userKey()}).then(r=>r.enrolled).catch(()=>false));
  // Android: "Hey Svara" works for anyone without setup where the phone has an on-device recogniser; recording your
  // voice is optional there (only you can wake it). Other phones need the 3 recordings first.
  this.view.set(s.setUp||(!this.wake.web&&!this.wake.desktop&&!this.wake.needsSetup)?'ready':'off');
 }

 async begin(){tap();this.notice.set('');this.retryText.set('');this.justDone.set(false);
  try{const r=await this.core.voicePlugin.startWakeEnrollment({userKey:await this.core.userKey(),language:this.lang()});
   this.required.set(r.required);this.collected.set(0);this.view.set('enrolling');
   this.levelHandle=await this.core.voicePlugin.addListener('level',e=>this.level.set(e.level));}
  catch{this.notice.set(this.t().wakeError);}}

 async record(){if(this.recording())return;tap();this.recording.set(true);this.retryText.set('');
  try{const r=await this.core.voicePlugin.recordWakeSample();this.collected.set(r.collected);
   if(!r.accepted){if(r.reason&&r.reason!=='cancelled')this.retryText.set(this.t()[RETRY[r.reason]]);return;}
   if(r.collected<r.required)return;
   const f=await this.core.voicePlugin.finishWakeEnrollment();
   if(!f.enrolled){this.collected.set(f.collected??this.collected());this.retryText.set(this.t()[RETRY[f.reason??'']??'wakeRetryOneMore']);return;}
   tap(20);await this.stopLevels();this.justDone.set(true);this.relaxed.set(!!f.relaxed);
   // Ready means listening: turn it on right away (it was the next thing everyone had to find and tap).
   await this.wake.setOn(true).catch(()=>undefined);
   await this.refresh();}
  catch{this.notice.set(this.t().wakeError);}
  finally{this.recording.set(false);this.level.set(0);}}

 async cancel(){await this.core.voicePlugin.cancelWakeEnrollment().catch(()=>undefined);await this.stopLevels();this.retryText.set('');await this.refresh();}

 async toggle(){tap();this.busy.set(true);this.notice.set('');
  try{await this.wake.setOn(!this.wake.pref().on);}
  catch(e){await this.wake.refresh();
   // This phone can't hear anyone's "Hey Svara": go straight to the 3 recordings instead of a vague error.
   if((e as {code?:string}).code==='SETUP_NEEDED'){this.busy.set(false);await this.refresh();await this.begin();return;}
   this.notice.set(this.t().wakeStatusError);}
  finally{this.busy.set(false);}}

 async toggleScreenOff(){tap();await this.wake.setScreenOff(this.wake.pref().screenOff!=='pause'?'pause':'listen').catch(()=>this.notice.set(this.t().wakeError));}
 async setSensitivity(v:WakeSensitivity){tap();await this.wake.setSensitivity(v).catch(()=>this.notice.set(this.t().wakeError));}

 async open(panel:'overlay'|'battery'|'notifications'|'listeningNotice'){tap();await this.core.voicePlugin.openWakeSettings({panel}).catch(()=>undefined);}

 async toggleStartup(){tap();try{await this.wake.setStartWithSystem(!this.wake.status()?.startWithSystem);}catch{this.notice.set(this.t().wakeError);}}

 async remove(){const t=this.t();
  if(!await this.confirm.ask({title:t.wakeDeleteQ,message:t.wakeDeleteMsg,confirmLabel:t.delete,cancelLabel:t.cancel,danger:true}))return;
  try{await this.wake.remove();this.notice.set(t.wakeDeleted);}catch{this.notice.set(t.wakeError);}
  this.justDone.set(false);await this.refresh();}

 private async stopLevels(){await this.levelHandle?.remove().catch(()=>undefined);this.levelHandle=undefined;}
 ngOnDestroy(){document.removeEventListener('visibilitychange',this.onVisible);clearTimeout(this.heardTimer);void this.heardHandle?.remove().catch(()=>undefined);void this.core.voicePlugin.cancelWakeEnrollment().catch(()=>undefined);void this.stopLevels();}
}
