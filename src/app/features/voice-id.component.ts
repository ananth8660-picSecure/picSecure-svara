import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { Capacitor, type PluginListenerHandle } from '@capacitor/core';
import { VoiceIdSetup, type Lang, type VoiceIdStep } from '@picsecure/svara-sdk';
import { ON_DEVICE_VOICE } from '../core/platform';
import { SvaraCoreService } from '../core/svara-core.service';
import { PreferencesService } from '../core/preferences.service';
import { UiLanguageService } from '../core/ui-language.service';
import { fmt, type UiText } from '../core/ui-text';
import { IconComponent } from '../shared/icon.component';
import { ConfirmService } from '../shared/confirm.service';
import { tap } from '../shared/haptics';

type View = 'loading' | 'unsupported' | 'no-model' | 'no-lang' | 'off' | 'on' | 'enrolling' | 'done';
const VOICE_LANG: Record<string, Lang> = { English: 'en', Telugu: 'te', Hindi: 'hi' };

/** Voice ID: enroll, re-enroll or delete the owner's encrypted voiceprint (Android). */
@Component({standalone:true,imports:[IconComponent],template:`
<section class="screen">
 <header class="screen-header"><h1>{{t().voiceId}}</h1><p>{{t().voiceIdSubtitle}}</p></header>

 @switch(view()){
  @case('loading'){<div class="card"><p class="muted">{{t().checking}}</p></div>}
  @case('unsupported'){<div class="empty-state"><span class="empty-icon"><svara-icon name="lock" [size]="32"/></span><p>{{t().voiceIdAndroidOnly}}</p></div>}
  @case('no-model'){<div class="empty-state"><span class="empty-icon"><svara-icon name="download" [size]="32"/></span><p>{{t().voiceIdNoModel}}</p></div>}
  @case('no-lang'){<div class="empty-state"><span class="empty-icon"><svara-icon name="globe" [size]="32"/></span><p>{{t().voiceIdNoLang}}</p></div>}
  @case('off'){
   <section class="card"><div class="card-title"><span class="tile-icon"><svara-icon name="user"/></span><div><h2>{{t().voiceIdOff}}</h2><p>{{t().voiceIdOffBody}}</p></div></div>
    <button class="primary-button" type="button" (click)="begin()">{{t().voiceIdSetup}}</button></section>
  }
  @case('on'){
   <section class="card"><div class="card-title"><span class="tile-icon"><svara-icon name="shield"/></span><div><h2>{{t().voiceIdOn}}</h2><p>{{t().voiceIdOnBody}}</p></div></div>
    <div class="button-row"><button class="secondary-button" type="button" (click)="begin()">{{t().voiceIdRedo}}</button>
     <button class="text-button danger" type="button" (click)="remove()">{{t().voiceIdDelete}}</button></div></section>
  }
  @case('enrolling'){
   @if(step(); as s){
   <section class="card enroll">
    <div class="enroll-progress" role="img" [attr.aria-label]="progressLabel()">@for(i of dots();track i){<i [class.on]="i < s.collected"></i>}</div>
    <p class="section-label center">{{progressLabel()}}</p>
    <blockquote class="phrase" lang="{{lang()}}">“{{s.phrase}}”</blockquote>
    @if(retryText()){<p class="banner warn" role="alert">{{retryText()}}</p>}
    <div class="enroll-mic"><div class="level-ring" [style.--level]="level()"></div>
     <button class="mic-button" type="button" [class.active]="recording()" [disabled]="recording()" (click)="record()" [attr.aria-label]="t().voiceIdReadAloud"><svara-icon name="mic" [size]="30" [stroke]="2.1"/></button></div>
    <p class="muted center" aria-live="polite">{{recording()?t().voiceIdListening:t().voiceIdReadAloud}}</p>
    <p class="muted small center">{{t().voiceIdTip}}</p>
    <button class="text-button" type="button" (click)="cancel()">{{t().cancel}}</button>
   </section>}
  }
  @case('done'){
   <div class="empty-state"><span class="empty-icon"><svara-icon name="check" [size]="32"/></span><h2>{{t().voiceIdDone}}</h2><p>{{t().voiceIdDoneBody}}</p>
    <button class="primary-button" type="button" (click)="view.set('on')">{{t().done}}</button></div>
  }
 }
 @if(peopleAvailable()){<section class="card"><div class="card-title"><span class="tile-icon"><svara-icon name="mic"/></span><div><h2>{{t().peopleTitle}}</h2><p>{{t().peopleBody}}</p></div></div>
  @if(people().length){<ul class="people-list">@for(p of people();track p.id){<li><span>{{p.name}}</span><button class="text-button danger" type="button" (click)="forget(p)">{{t().peopleForget}}</button></li>}</ul>}
  @else{<p class="muted small">{{t().peopleEmpty}}</p>}</section>}
 @if(notice()){<p class="muted small" role="status">{{notice()}}</p>}
 <p class="muted small"><svara-icon name="lock" [size]="14"/> {{t().voiceIdPrivacy}}</p>
</section>`})
export class VoiceIdComponent implements OnInit, OnDestroy {
 private core=inject(SvaraCoreService);private prefs=inject(PreferencesService);private confirm=inject(ConfirmService);
 readonly t=inject(UiLanguageService).ui;
 readonly view=signal<View>('loading');readonly step=signal<VoiceIdStep & {kind:'say'|'retry'}|null>(null);
 readonly recording=signal(false);readonly level=signal(0);readonly notice=signal('');readonly retryText=signal('');
 readonly lang=computed<Lang>(()=>VOICE_LANG[String(this.prefs.language())]??'en');
 readonly dots=computed(()=>Array.from({length:this.step()?.required??5},(_,i)=>i));
 readonly progressLabel=computed(()=>{const s=this.step();return s?fmt(this.t().voiceIdProgress,{n:Math.min(s.collected+1,s.required),total:s.required}):'';});
 private setup?:VoiceIdSetup;private levelHandle?:PluginListenerHandle;

 /** People who introduced themselves by voice ("Hey Svara, this is Ananth"); names only, deletable one by one. */
 readonly people=signal<{id:string;name:string;createdAt:number}[]>([]);readonly peopleAvailable=signal(false);
 private async loadPeople(){try{const r=await this.core.voicePlugin.listPeople({userKey:await this.core.userKey()});this.people.set(r.people);this.peopleAvailable.set(r.available||r.people.length>0);}catch{this.peopleAvailable.set(false);}}
 async forget(p:{id:string;name:string}){const t=this.t();
  if(!await this.confirm.ask({title:fmt(t.peopleForgetQ,{name:p.name}),message:t.peopleForgetMsg,confirmLabel:t.delete,cancelLabel:t.cancel,danger:true}))return;
  await this.core.voicePlugin.deletePerson({userKey:await this.core.userKey(),id:p.id}).catch(()=>undefined);await this.loadPeople();}

 async ngOnInit(){await this.refresh();if(ON_DEVICE_VOICE)void this.loadPeople();}

 private async refresh(){
  if(!ON_DEVICE_VOICE){this.view.set('unsupported');return;}
  try{const status=await this.core.voicePlugin.getStatus({userKey:await this.core.userKey(),language:this.lang()});
   this.view.set(!status.speakerModel?'no-model':!status.languageModel?'no-lang':status.enrolled?'on':'off');}
  catch{this.view.set('unsupported');}
 }

 async begin(){tap();this.notice.set('');this.retryText.set('');
  try{this.setup=new VoiceIdSetup(this.core.voicePlugin,this.core.assistant,this.lang());const s=await this.setup.start();
   if(s.kind==='done')return;this.step.set(s);this.view.set('enrolling');
   this.levelHandle=await this.core.voicePlugin.addListener('level',e=>this.level.set(e.level));}
  catch{this.notice.set(this.t().voiceIdError);await this.refresh();}}

 async record(){if(!this.setup||this.recording())return;tap();this.recording.set(true);this.retryText.set('');
  try{const next=await this.setup.next();
   if(next.kind==='done'){tap(20);await this.stopLevels();this.step.set(null);this.view.set('done');return;}
   if(next.kind==='retry')this.retryText.set(this.retryMessage(next.reason));
   this.step.set(next);}
  catch{this.notice.set(this.t().voiceIdError);}
  finally{this.recording.set(false);this.level.set(0);}}

 private retryMessage(reason:string):string{const k:keyof UiText=reason==='no_speech'?'voiceIdRetryNoSpeech':reason==='inconsistent'?'voiceIdRetryInconsistent':'voiceIdRetryShort';return this.t()[k];}

 async cancel(){await this.setup?.cancel().catch(()=>undefined);await this.stopLevels();this.step.set(null);this.retryText.set('');await this.refresh();}

 async remove(){const t=this.t();
  if(!await this.confirm.ask({title:t.voiceIdDeleteQ,message:t.voiceIdDeleteMsg,confirmLabel:t.delete,cancelLabel:t.cancel,danger:true}))return;
  try{await this.core.voicePlugin.deleteVoiceProfile({userKey:await this.core.userKey()});this.notice.set(t.voiceIdDeleted);}catch{this.notice.set(t.voiceIdError);}
  await this.refresh();}

 private async stopLevels(){await this.levelHandle?.remove().catch(()=>undefined);this.levelHandle=undefined;}
 ngOnDestroy(){void this.setup?.cancel().catch(()=>undefined);void this.stopLevels();}
}
