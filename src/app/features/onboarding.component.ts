import { LEGAL } from '../core/legal-entity';
import { Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { PreferencesService } from '../core/preferences.service';
import { UiLanguageService } from '../core/ui-language.service';
import { SvaraLanguage } from '../core/language-switch';
import { fmt } from '../core/ui-text';
import type { UiLang } from '../core/trust-i18n';
import { IconComponent } from '../shared/icon.component';
import { tap } from '../shared/haptics';
import { Capacitor } from '@capacitor/core';
import { SvaraVoice } from '@picsecure/svara-voice';

/** One-time first-run flow: welcome → language → privacy → microphone → ready. */
@Component({standalone:true,imports:[IconComponent],template:`
<section class="onboarding">
 <div class="ob-top">
  @if(step()>0&&step()<last){<button class="icon-button" type="button" (click)="step.set(step()-1)" [attr.aria-label]="t().back"><svara-icon name="chevronLeft"/></button>}@else{<span></span>}
  <div class="dots" role="img" [attr.aria-label]="stepLabel()">@for(i of steps;track i){<i [class.on]="i<=step()"></i>}</div>
  @if(step()<last){<button class="text-button" type="button" (click)="finish()">{{t().skip}}</button>}@else{<span></span>}
 </div>

 <div class="ob-body" aria-live="polite">
 @switch(step()){
  @case(0){<img class="ob-logo" src="assets/brand/svara-emblem-256.webp" width="128" height="128" alt="Svara"/>
   <h1>{{t().obWelcomeTitle}}</h1><p>{{t().obWelcomeBody}}</p>}
  @case(1){<span class="ob-icon"><svara-icon name="globe" [size]="36"/></span><h1>{{t().obLangTitle}}</h1><p>{{t().obLangBody}}</p>
   <div class="choice-list" role="radiogroup" [attr.aria-label]="t().obLangTitle">@for(l of langs;track l.code){
    <button type="button" role="radio" class="choice" [attr.aria-checked]="lang.language()===l.code" [class.selected]="lang.language()===l.code" (click)="choose(l.code,l.voice)">
     <span><strong>{{l.label}}</strong><small>{{l.sub}}</small></span>@if(lang.language()===l.code){<svara-icon name="check" [size]="20"/>}</button>}</div>}
  @case(2){<span class="ob-icon"><svara-icon name="shield" [size]="36"/></span><h1>{{t().obPrivacyTitle}}</h1>
   <ul class="ob-points"><li><svara-icon name="mic" [size]="20"/>{{t().obPrivacy1}}</li><li><svara-icon name="lock" [size]="20"/>{{t().obPrivacy2}}</li><li><svara-icon name="check" [size]="20"/>{{t().obPrivacy3}}</li></ul>}
  @case(3){<span class="ob-icon"><svara-icon name="mic" [size]="36"/></span><h1>{{t().obMicTitle}}</h1><p>{{t().obMicBody}}</p>
   @if(micState()){<p class="ob-status" role="status">{{micState()==='granted'?t().micGranted:micState()==='blocked'?t().micBlocked:t().micDenied}}</p>}}
  @case(4){<img class="ob-logo" src="assets/brand/svara-emblem-256.webp" width="128" height="128" alt=""/><h1>{{t().obDoneTitle}}</h1><p>{{t().obDoneBody}}</p>@if(native){<p>{{t().obHeyHint}}</p>}}
 }
 </div>

 <div class="ob-actions">
 @switch(step()){
  @case(0){<button class="primary-button wide" type="button" (click)="next()">{{t().getStarted}}</button>}
  @case(3){@if(micState()==='blocked'){<button class="primary-button wide" type="button" (click)="openMicSettings()">{{t().openMicSettings}}</button><button class="text-button" type="button" (click)="next()">{{t().notNow}}</button>}
   @else if(micState()!=='granted'){<button class="primary-button wide" type="button" (click)="askMic()">{{t().allowMic}}</button><button class="text-button" type="button" (click)="next()">{{t().notNow}}</button>}
   @else{<button class="primary-button wide" type="button" (click)="next()">{{t().continue}}</button>}}
  @case(4){<button class="primary-button wide" type="button" (click)="finish()">{{t().startUsing}}</button>@if(native){<button class="text-button" type="button" (click)="finish('/wake-word')">{{t().setUpHeySvara}}</button>}}
  @default{<button class="primary-button wide" type="button" (click)="next()">{{t().continue}}</button>}
 }
 </div>
</section>`})
export class OnboardingComponent {
 readonly lang=inject(UiLanguageService);private prefs=inject(PreferencesService);private router=inject(Router);
 readonly t=this.lang.ui;readonly step=signal(0);readonly last=4;readonly steps=[0,1,2,3,4];readonly micState=signal<'granted'|'denied'|'blocked'|''>('');readonly native=Capacitor.isNativePlatform();
 readonly stepLabel=computed(()=>fmt(this.t().stepOf,{n:this.step()+1,total:this.steps.length}));
 readonly langs:{code:UiLang;voice:SvaraLanguage;label:string;sub:string}[]=[
  {code:'en',voice:'English',label:'English',sub:'English'},{code:'te',voice:'Telugu',label:'తెలుగు',sub:'Telugu'},{code:'hi',voice:'Hindi',label:'हिन्दी',sub:'Hindi'}];
 next(){tap();this.step.set(Math.min(this.last,this.step()+1));if(this.step()===3)void this.readMic();}
 choose(code:UiLang,voice:SvaraLanguage){tap();this.lang.set(code);this.prefs.language.set(voice);}
 /** Already allowed (e.g. reinstall, or back from settings): show Continue instead of asking again. */
 private async readMic(){try{if((await SvaraVoice.checkPermissions()).microphone==='granted')this.micState.set('granted');}catch{/* ask on tap */}}
 /**
  * Android's own permission dialog through the voice plugin (the WebView getUserMedia prompt can stay silent after
  * "Allow"). Nothing is recorded. Allowed → moves on by itself; "Don't ask again" → offers the app's settings.
  */
 async askMic(){
  tap();
  try{
   const p=await SvaraVoice.requestPermissions({permissions:['microphone']});
   if(p.microphone==='granted'){this.micState.set('granted');setTimeout(()=>{if(this.step()===3)this.next();},700);return;}
   this.micState.set(this.native&&p.microphone==='denied'?'blocked':'denied');
  }catch{this.micState.set('denied');}
 }
 async openMicSettings(){tap();await SvaraVoice.openWakeSettings({panel:'microphone'}).catch(()=>undefined);const back=()=>{if(document.visibilityState!=='visible')return;document.removeEventListener('visibilitychange',back);void this.readMic();};document.addEventListener('visibilitychange',back);}
 finish(to='/home'){try{localStorage.setItem('svara:legal-version',LEGAL.version);}catch{/* storage blocked */}this.prefs.onboarded.set(true);void this.router.navigateByUrl(to,{replaceUrl:true});}
}
