import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Capacitor } from '@capacitor/core';
import { PreferencesService, Theme } from '../core/preferences.service';
import { VoiceService } from '../core/voice.service';
import { WakeService } from '../core/wake.service';
import { AppPinService, pinProblem } from '../core/app-pin.service';
import { BubbleService } from '../core/bubble.service';
import { SearchKeyService } from '../core/search-key.service';
import { AnswerCache } from '../core/answer-cache';
import { SvaraVoice, type AudioOptions } from '@picsecure/svara-voice';
import { BackupService } from '../core/backup.service';
import { ElementRef, viewChild } from '@angular/core';
import { DeviceAuthService } from '../core/device-auth.service';
import { UpdateService } from '../core/update.service';
import { UiLanguageService } from '../core/ui-language.service';
import { SvaraLanguage } from '../core/language-switch';
import { APP_VERSION } from '../core/version';
import { fmt, UiText } from '../core/ui-text';
import { LEGAL_NAV } from '../core/app-nav';
import { IconComponent } from '../shared/icon.component';
import { ConfirmService } from '../shared/confirm.service';
import { tap } from '../shared/haptics';

/** What a voice says when previewed, in the voice's own language. */
const VOICE_SAMPLE={en:'Hello, I am Svara. How can I help you?',te:'నమస్కారం, నేను స్వర. మీకు ఎలా సహాయం చేయగలను?',hi:'नमस्ते, मैं स्वरा हूँ. मैं आपकी कैसे मदद करूँ?'} as const;

@Component({standalone:true,imports:[RouterLink,IconComponent],template:`
<section class="screen settings">
 <header class="screen-header"><h1>{{t().settingsTitle}}</h1><p>{{t().settingsSubtitle}}</p></header>

 <section class="settings-group"><h2 class="section-label">{{t().appearance}}</h2>
  <div class="card"><div class="setting"><div class="setting-text"><strong>{{t().theme}}</strong></div>
   <div class="segmented" role="radiogroup" [attr.aria-label]="t().theme">@for(mode of themes;track mode.value){<button type="button" role="radio" [attr.aria-checked]="prefs.theme()===mode.value" [class.selected]="prefs.theme()===mode.value" (click)="setTheme(mode.value)">{{t()[mode.label]}}</button>}</div></div></div>
 </section>

 <section class="settings-group"><h2 class="section-label">{{t().languageSection}}</h2>
  <div class="card">
   <div class="setting"><div class="setting-text"><strong>{{t().appLanguage}}</strong></div>
    <div class="segmented" role="radiogroup" [attr.aria-label]="t().appLanguage">@for(l of uiLangs;track l.code){<button type="button" role="radio" [attr.aria-checked]="lang.language()===l.code" [class.selected]="lang.language()===l.code" (click)="lang.set(l.code)">{{l.label}}</button>}</div></div>
   <div class="setting"><div class="setting-text"><strong>{{t().voiceLanguage}}</strong></div>
    <div class="segmented" role="radiogroup" [attr.aria-label]="t().voiceLanguage">@for(l of voiceLangs;track l.value){<button type="button" role="radio" [attr.aria-checked]="prefs.language()===l.value" [class.selected]="prefs.language()===l.value" (click)="voice.setVoiceLanguage(l.value)">{{l.label}}</button>}</div></div>
  </div>
 </section>

 <section class="settings-group"><h2 class="section-label">{{t().voiceSection}}</h2>
  <div class="card"><div class="setting"><div class="setting-text"><strong id="speak-label">{{t().speakReplies}}</strong><small>{{t().speakRepliesDesc}}</small></div>
   <button class="switch" type="button" role="switch" aria-labelledby="speak-label" [attr.aria-checked]="prefs.speakReplies()" [class.on]="prefs.speakReplies()" (click)="prefs.speakReplies.set(!prefs.speakReplies())"><span></span></button></div>
   <div class="setting"><div class="setting-text"><strong id="online-label">{{t().onlineAnswers}}</strong><small>{{t().onlineAnswersDesc}}</small></div>
    <button class="switch" type="button" role="switch" aria-labelledby="online-label" [attr.aria-checked]="prefs.onlineAnswers()" [class.on]="prefs.onlineAnswers()" (click)="prefs.onlineAnswers.set(!prefs.onlineAnswers())"><span></span></button></div>
   @if(prefs.onlineAnswers()){<div class="setting stacked"><div class="setting-text"><strong><label for="home-town">{{t().homeTown}}</label></strong><small>{{t().homeTownDesc}}</small></div>
    <input id="home-town" type="text" autocomplete="address-level2" maxlength="60" [value]="prefs.homeTown()" (change)="prefs.homeTown.set($any($event.target).value.trim().slice(0,60))" [placeholder]="t().homeTownPlaceholder"/></div>}
   @if(prefs.onlineAnswers()){<div class="setting stacked"><div class="setting-text"><strong>{{t().webSearchKey}} @if(searchKey.hasKey()){<span class="muted small">· {{t().webSearchKeySaved}}</span>}</strong><small>{{t().webSearchKeyDesc}}</small></div>
    @if(searchKey.hasKey()){<div class="button-row"><button class="secondary-button" type="button" (click)="removeSearchKey()">{{t().webSearchKeyRemove}}</button></div>}
    @else{<form class="inline-form" (submit)="$event.preventDefault();saveSearchKey()"><label class="sr-only" for="brave-key">{{t().webSearchKeyPlaceholder}}</label>
     <input id="brave-key" type="password" autocomplete="off" spellcheck="false" maxlength="128" [value]="keyDraft()" (input)="keyDraft.set($any($event.target).value)" [placeholder]="t().webSearchKeyPlaceholder"/>
     <button class="secondary-button" type="submit" [disabled]="!keyDraft().trim()">{{t().webSearchKeySave}}</button></form>}
    @if(keyError()){<p class="inline-error" role="alert">{{keyError()}}</p>}</div>}
   <div class="setting"><div class="setting-text"><strong>{{t().speechSpeed}}</strong></div>
    <div class="segmented" role="radiogroup" [attr.aria-label]="t().speechSpeed">@for(r of speeds;track r.value){<button type="button" role="radio" [attr.aria-checked]="prefs.speechRate()===r.value" [class.selected]="prefs.speechRate()===r.value" (click)="prefs.speechRate.set(r.value);voice.speak(t().speechSpeed)">{{t()[r.label]}}</button>}</div></div>
   <div class="setting"><div class="setting-text"><strong id="owner-label">{{t().ownerVoiceOnly}}</strong><small>{{t().ownerVoiceOnlyDesc}}</small></div>
    <button class="switch" type="button" role="switch" aria-labelledby="owner-label" [attr.aria-checked]="prefs.ownerVoiceOnly()" [class.on]="prefs.ownerVoiceOnly()" (click)="prefs.ownerVoiceOnly.set(!prefs.ownerVoiceOnly());wake.applyOwnerRule()"><span></span></button></div>
   @if(native&&audio()){<div class="setting stacked"><div class="setting-text"><strong>{{t().noiseTitle}}</strong><small>{{t().noiseDesc}}</small>
     <small class="muted">{{audio()!.headset?t().noiseHeadsetOn.replace('{name}',audio()!.headset):t().noiseHeadsetOff}}</small></div></div>
    <div class="setting"><div class="setting-text"><strong id="denoise-label">{{t().noiseFilter}}</strong><small>{{audio()!.denoiseAvailable?t().noiseFilterDesc:t().noiseFilterMissing}}</small></div>
     <button class="switch" type="button" role="switch" aria-labelledby="denoise-label" [disabled]="!audio()!.denoiseAvailable" [attr.aria-checked]="audio()!.denoise" [class.on]="audio()!.denoise" (click)="setAudio({denoise:!audio()!.denoise})"><span></span></button></div>
    @if(audio()!.denoise!==audio()!.wakeDenoise&&wake.status()?.setUp){<p class="small muted" role="status">{{t().noiseResetupWake}}</p>}
    <div class="setting"><div class="setting-text"><strong id="ondevice-label">{{t().noiseOnDevice}}</strong><small>{{audio()!.onDeviceAvailable?t().noiseOnDeviceDesc:t().noiseOnDeviceMissing}}</small></div>
     <button class="switch" type="button" role="switch" aria-labelledby="ondevice-label" [disabled]="!audio()!.onDeviceAvailable" [attr.aria-checked]="audio()!.engine==='auto'" [class.on]="audio()!.engine==='auto'&&audio()!.onDeviceAvailable" (click)="setAudio({engine:audio()!.engine==='auto'?'vosk':'auto'})"><span></span></button></div>
    <div class="setting"><div class="setting-text"><strong id="headset-label">{{t().noiseHeadset}}</strong><small>{{t().noiseHeadsetDesc}}</small></div>
     <button class="switch" type="button" role="switch" aria-labelledby="headset-label" [attr.aria-checked]="audio()!.headsetMic" [class.on]="audio()!.headsetMic" (click)="setAudio({headsetMic:!audio()!.headsetMic})"><span></span></button></div>
    <div class="setting"><div class="setting-text"><strong id="wakeheadset-label">{{t().noiseWakeHeadset}}</strong><small>{{t().noiseWakeHeadsetDesc}}</small></div>
     <button class="switch" type="button" role="switch" aria-labelledby="wakeheadset-label" [attr.aria-checked]="audio()!.wakeHeadset" [class.on]="audio()!.wakeHeadset" (click)="setAudio({wakeHeadset:!audio()!.wakeHeadset})"><span></span></button></div>
    <div class="setting"><div class="setting-text"><strong id="tones-label">{{t().noiseTones}}</strong><small>{{t().noiseTonesDesc}}</small></div>
     <button class="switch" type="button" role="switch" aria-labelledby="tones-label" [attr.aria-checked]="audio()!.tones" [class.on]="audio()!.tones" (click)="setAudio({tones:!audio()!.tones})"><span></span></button></div>}
   <div class="setting stacked"><div class="setting-text"><strong>{{t().voicePick}}</strong><small>{{t().voicePickDesc}}</small></div>
    @if(voices().length){<div class="voice-list" role="radiogroup" [attr.aria-label]="t().voicePick">
     <label class="voice-option"><input type="radio" name="tts-voice" [checked]="!chosenVoice()" (change)="chooseVoice('')"/><span>{{t().voiceAuto}}</span></label>
     @for(v of voices();track v.name;let i=$index){<div class="voice-option"><label><input type="radio" name="tts-voice" [checked]="chosenVoice()===v.name" (change)="chooseVoice(v.name)"/>
      <span>{{t().voiceN.replace('{n}',''+(i+1))}}@if(v.gender){ · {{v.gender==='female'?t().voiceWoman:t().voiceMan}}}@if(v.offline){ · <small class="muted">{{t().voiceOffline}}</small>}</span></label>
      <button class="icon-button" type="button" (click)="previewVoice(v.name)" [attr.aria-label]="t().voiceListen+' '+(i+1)"><svara-icon name="volume" [size]="18"/></button></div>}
    </div>}@else{<p class="muted small">{{t().voiceNone}}</p>}</div>
   <a class="link-row" routerLink="/voice-profiles"><svara-icon name="shield" [size]="20"/><span>{{t().voiceId}}</span><svara-icon name="chevronRight" [size]="18"/></a>
   <a class="link-row" routerLink="/wake-word"><svara-icon name="mic" [size]="20"/><span>{{t().heySvara}}</span>@if(wake.native){<span class="muted small">{{wake.pref().on?t().wakeStatusListening:t().wakeStatusOff}}</span>}<svara-icon name="chevronRight" [size]="18"/></a>
   <div class="setting"><div class="setting-text"><strong>{{t().pinSection}} <span class="muted small">· {{pin.isSet()?t().pinOn:t().pinOff}}</span></strong><small>{{t().pinDesc}}</small></div></div>
   <div class="button-row">@if(pin.isSet()){<button class="secondary-button" type="button" (click)="changePin()">{{t().pinChange}}</button><button class="secondary-button" type="button" (click)="removePin()">{{t().pinRemove}}</button>}
    @else{<button class="primary-button" type="button" (click)="setPin()">{{t().pinSet}}</button>}</div></div>
 </section>

 <section class="settings-group"><h2 class="section-label">{{t().packsSection}}</h2>
  <div class="card">@if(native){
   <p class="muted">{{t().packsBody}}</p>
   <div class="button-row"><button class="secondary-button" type="button" (click)="voice.checkAllOfflinePacks()">{{t().checkPacks}}</button>
    <button class="primary-button" type="button" (click)="voice.requestAllOfflineLanguagePacks()">{{t().downloadPacks}}</button>
    <button class="text-button" type="button" (click)="voice.openOfflineSpeechSettings()">{{t().androidVoiceSettings}}</button></div>
   @if(voice.offlinePackStatus()!=='Not checked'){<p class="muted small" aria-live="polite">{{voice.offlinePackStatus()}}</p>}
  } @else {<p class="muted">{{t().packsWebOnly}}</p>}</div>
 </section>

 <section class="settings-group"><h2 class="section-label">{{t().privacySection}}</h2>
  <div class="card">
   <div class="setting"><div class="setting-text"><strong id="history-label">{{t().keepHistory}}</strong><small>{{t().keepHistoryDesc}}</small></div>
    <button class="switch" type="button" role="switch" aria-labelledby="history-label" [attr.aria-checked]="prefs.saveHistory()" [class.on]="prefs.saveHistory()" (click)="prefs.saveHistory.set(!prefs.saveHistory())"><span></span></button></div>
   <button class="link-row" type="button" (click)="clearHistory()"><svara-icon name="trash" [size]="20"/><span>{{t().clearHistory}}</span></button>
   <a class="link-row" routerLink="/recordings"><svara-icon name="recordings" [size]="20"/><span>{{t().manageRecordings}}</span><svara-icon name="chevronRight" [size]="18"/></a>
   @if(notice()){<p class="muted small" role="status">{{notice()}}</p>}
  </div>
 </section>

 <section class="settings-group"><h2 class="section-label">{{t().extrasSection}}</h2>
  <div class="card">
   <div class="setting"><div class="setting-text"><strong>{{t().phoneControls}}</strong><small>{{t().phoneControlsDesc}}</small></div></div>
   <div class="setting"><div class="setting-text"><strong id="bubble-label">{{t().bubbleTitle}}</strong><small>{{bubble.kind==='web'?t().bubbleWebDesc:t().bubbleDesc}}</small></div>
    <button class="switch" type="button" role="switch" aria-labelledby="bubble-label" [attr.aria-checked]="bubble.enabled()" [class.on]="bubble.enabled()" (click)="toggleBubble()"><span></span></button></div>
   <div class="setting"><div class="setting-text"><strong>{{t().backupTitle}}</strong><small>{{t().backupDesc}}</small></div></div>
   <div class="button-row"><button class="secondary-button" type="button" (click)="createBackup()">{{t().backupCreate}}</button>
    <button class="secondary-button" type="button" (click)="restoreBackup()">{{t().backupRestore}}</button>
    <input #restoreFile type="file" accept=".svarabackup,application/octet-stream,application/json" hidden (change)="restoreFrom(restoreFile)"/></div>
  </div>
 </section>

 <section class="settings-group"><h2 class="section-label">{{t().helpLegal}}</h2>
  <div class="card">
   <a class="link-row" routerLink="/help"><svara-icon name="help" [size]="20"/><span>{{t().navHelp}}</span><svara-icon name="chevronRight" [size]="18"/></a>
   @for(item of legal;track item.path){<a class="link-row" [routerLink]="item.path"><svara-icon [name]="item.icon" [size]="20"/><span>{{t()[item.label]}}</span><svara-icon name="chevronRight" [size]="18"/></a>}
   <a class="link-row" routerLink="/about"><svara-icon name="info" [size]="20"/><span>{{t().navAbout}}</span><span class="muted small">{{version()}}</span></a>
   @if(update.state()!=='off'){<button class="link-row" type="button" (click)="update.check(true)" [disabled]="update.state()==='checking'||update.state()==='downloading'"><svara-icon name="download" [size]="20"/><span>{{t().updateCheck}}</span><span class="muted small" aria-live="polite">{{updateText()}}</span></button>
    @if(update.state()==='ready'){<button class="primary-button" type="button" (click)="update.restart()">{{t().updateRestart}}</button>}
    @if(update.state()==='apkAvailable'||update.state()==='apkError'){<button class="primary-button" type="button" (click)="update.updateApp()">{{t().apkUpdate}}</button>}}
  </div>
 </section>
</section>`})
export class SettingsComponent {
 readonly prefs=inject(PreferencesService);readonly voice=inject(VoiceService);readonly wake=inject(WakeService);readonly update=inject(UpdateService);readonly lang=inject(UiLanguageService);private confirm=inject(ConfirmService);readonly pin=inject(AppPinService);private auth=inject(DeviceAuthService);readonly bubble=inject(BubbleService);private backup=inject(BackupService);readonly searchKey=inject(SearchKeyService);private answers=inject(AnswerCache);readonly keyDraft=signal('');readonly keyError=signal('');
 private restoreInput=viewChild<ElementRef<HTMLInputElement>>('restoreFile');
 readonly t=this.lang.ui;readonly native=Capacitor.getPlatform()==='android';
 /** Listening in noise (Android): noise filter, on-device recogniser, headset microphone, start tone. */
 readonly audio=signal<AudioOptions|null>(null);
 async setAudio(o:Partial<Pick<AudioOptions,'denoise'|'headsetMic'|'wakeHeadset'|'engine'|'tones'>>){tap();this.audio.set(await SvaraVoice.setAudioOptions(o).catch(()=>this.audio()));}
readonly legal=LEGAL_NAV;readonly notice=signal('');
 readonly version=computed(()=>fmt(this.t().versionLabel,{v:APP_VERSION}));
 readonly themes:{value:Theme;label:keyof UiText}[]=[{value:'dark',label:'themeDark'},{value:'light',label:'themeLight'},{value:'system',label:'themeSystem'}];
 readonly uiLangs=[{code:'en',label:'English'},{code:'te',label:'తెలుగు'},{code:'hi',label:'हिन्दी'}] as const;
 readonly voiceLangs:{value:SvaraLanguage;label:string}[]=[{value:'English',label:'English'},{value:'Telugu',label:'తెలుగు'},{value:'Hindi',label:'हिन्दी'}];
 readonly speeds:{value:'slow'|'normal'|'fast';label:keyof UiText}[]=[{value:'slow',label:'speedSlow'},{value:'normal',label:'speedNormal'},{value:'fast',label:'speedFast'}];
 readonly updateText=computed(()=>{const t=this.t(),u=this.update;switch(u.state()){
  case 'checking':return t.updateChecking;case 'upToDate':return t.updateUpToDate;case 'downloading':return fmt(t.updateDownloading,{p:u.progress()});
  case 'ready':return fmt(t.updateReadyBody,{v:u.readyVersion()});case 'needsStore':return t.updateNeedsStore;case 'apkAvailable':case 'apkPermission':case 'apkError':return fmt(t.apkAvailable,{v:u.readyVersion()});case 'apkDownloading':return t.apkDownloading.replace('{n}',''+u.progress());case 'apkInstalling':return t.apkInstalling;case 'error':return t.updateError;default:return '';}});
 setTheme(v:Theme){tap();this.prefs.theme.set(v);}
 constructor(){if(this.native)void SvaraVoice.getAudioOptions().then(a=>this.audio.set(a)).catch(()=>undefined);void this.pin.init();void this.bubble.init();void this.searchKey.get().catch(()=>undefined);
  // The voice list follows the chosen language.
  effect(()=>{const lang=this.voiceCode();untracked(()=>void this.loadVoices(lang));});}
 readonly voices=signal<{name:string;offline:boolean;gender:string}[]>([]);readonly chosenVoice=signal('');
 private voiceCode():'en'|'te'|'hi'{return ({English:'en',Telugu:'te',Hindi:'hi'} as const)[this.prefs.language() as 'English'|'Telugu'|'Hindi']??'en';}
 private async loadVoices(lang:'en'|'te'|'hi'){const r=await SvaraVoice.listVoices({language:lang}).catch(()=>({voices:[],selected:''}));if(lang!==this.voiceCode())return;this.voices.set(r.voices);this.chosenVoice.set(r.selected);}
 async chooseVoice(name:string){tap();this.chosenVoice.set(name);await SvaraVoice.setVoice({language:this.voiceCode(),voice:name}).catch(()=>undefined);if(name)this.previewVoice(name);}
 previewVoice(name:string){const lang=this.voiceCode();void SvaraVoice.speak({text:VOICE_SAMPLE[lang],language:lang,voice:name,rate:{slow:0.8,normal:0.95,fast:1.15}[this.prefs.speechRate()]}).catch(()=>undefined);}
 async saveSearchKey(){tap();this.keyError.set('');try{await this.searchKey.set(this.keyDraft());this.keyDraft.set('');}catch{this.keyError.set(this.t().webSearchKeyInvalid);}}
 async removeSearchKey(){tap();if(await this.auth.available()&&!await this.auth.authenticate(this.t().webSearchKey))return;await this.searchKey.clear().catch(()=>undefined);}
 async toggleBubble(){tap();const r=await this.bubble.set(!this.bubble.enabled());if(r==='needs_permission')this.notice.set(this.t().bubbleNeedsPermission);else if(r==='failed')this.notice.set(this.t().wakeError);}
 /** Passphrase twice, then the encrypted file is saved where the owner chooses. */
 async createBackup(){tap();const t=this.t();let error='';
  for(;;){const a=await this.pin.ask('passNew',t.backupTitle,error);if(a===null)return;if(a.length<8){error=t.passWeak;continue;}
   const b=await this.pin.ask('passConfirm',t.backupTitle);if(b===null)return;if(a!==b){error=t.passMismatch;continue;}
   try{const ok=await this.backup.save(await this.backup.create(a));if(ok)this.notice.set(t.backupSaved);}catch{this.notice.set(t.backupFailed);}return;}}
 async restoreBackup(){tap();
  if(Capacitor.getPlatform()==='android'){try{await this.restoreBytes(await this.backup.pickAndroid());}catch(e){if(!String(e).includes('CANCELLED'))this.notice.set(this.t().backupFailed);}return;}
  this.restoreInput()?.nativeElement.click();}
 async restoreFrom(input:HTMLInputElement){const f=input.files?.[0];input.value='';if(!f)return;if(f.size>20_000_000){this.notice.set(this.t().backupNotFile);return;}await this.restoreBytes(new Uint8Array(await f.arrayBuffer()));}
 private async restoreBytes(bytes:Uint8Array){const t=this.t();let error='';
  for(;;){const pass=await this.pin.ask('passEnter',t.backupTitle,error);if(pass===null)return;
   try{await this.backup.restore(bytes,pass);this.notice.set(t.backupRestored);setTimeout(()=>location.reload(),900);return;}
   catch(e){const m=(e as Error).message;if(m==='WRONG_PASSPHRASE'){error=t.backupWrong;continue;}this.notice.set(m==='NOT_A_BACKUP'?t.backupNotFile:t.backupFailed);return;}}}
 /** New PIN typed twice; weak or mismatched PINs are explained in the sheet, nothing is saved until both agree. */
 async setPin(){tap();const t=this.t();let error='';
  for(;;){const first=await this.pin.ask('new',t.pinSection,error);if(first===null)return;
   const problem=pinProblem(first);if(problem){error=problem==='format'?t.pinFormat:t.pinWeak;continue;}
   const again=await this.pin.ask('confirm',t.pinSection);if(again===null)return;
   if(again!==first){error=t.pinMismatch;continue;}
   try{await this.pin.set(first);this.notice.set(t.pinSaved);}catch{this.notice.set(t.pinFormat);}return;}}
 async changePin(){tap();if(!await this.auth.authenticate(this.t().pinSection))return;await this.setPin();}
 async removePin(){tap();const t=this.t();if(!await this.confirm.ask({title:t.pinRemoveQ,message:t.pinRemoveMsg,confirmLabel:t.pinRemove,cancelLabel:t.cancel,danger:true}))return;
  if(!await this.auth.authenticate(t.pinSection))return;await this.pin.remove();this.notice.set(t.pinRemoved);}
 async clearHistory(){const t=this.t();if(!await this.confirm.ask({title:t.clearHistoryQ,message:t.clearHistoryMsg,confirmLabel:t.clear,cancelLabel:t.cancel,danger:true}))return;this.prefs.clearHistory();void this.answers.clear();this.notice.set(t.historyCleared);}
}
