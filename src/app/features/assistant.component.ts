import { isMarkdown, markdownHtml, plainText } from '../core/ai';
import { ON_DEVICE_VOICE } from '../core/platform';
import { Component, ElementRef, OnDestroy, computed, effect, inject, signal, untracked, viewChild } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { VoiceService } from '../core/voice.service';
import { DeviceCapabilitiesService } from '../core/device-capabilities.service';
import { UiLanguageService } from '../core/ui-language.service';
import { AudioLevelService } from '../core/audio-level.service';
import { IconComponent } from '../shared/icon.component';
import { ThinkingComponent } from '../shared/thinking.component';
import { SvaraMarkComponent, type MarkState } from '../shared/svara-mark.component';
import { PreferencesService } from '../core/preferences.service';
import { tap } from '../shared/haptics';
import { RouterLink } from '@angular/router';
import { WakeService } from '../core/wake.service';
import type { UiText } from '../core/ui-text';

interface Turn { id: number; command: string; reply: string; actions?: { label: string; url: string }[]; images?: string[] }

@Component({standalone:true,imports:[IconComponent,RouterLink,ThinkingComponent,SvaraMarkComponent],template:`
<section class="screen assistant">
 <div class="voice-stage" [class.listening]="voice.state()==='listening'" [class.speaking]="voice.state()==='speaking'" [class.thinking]="voice.state()==='thinking'">
  <span class="platform-badge"><svara-icon [name]="onDevice?'lock':'globe'" [size]="14"/>{{onDevice?t().badgeOnDevice:t().badgeWeb}}</span>
  <div class="orb-wrap" aria-hidden="true">
   <div class="orb-halo" [style.--level]="level()"></div>
   <div class="orb" [style.--level]="level()"><svara-mark [state]="markState()" [size]="100" [style.--level]="level()"/></div>
  </div>
  <div class="wave" aria-hidden="true">@for(b of bars;track b){<i [style.--h]="barHeight(b)"></i>}</div>
  <h1 class="greeting" [class.quiet]="voice.state()==='thinking'&&turns().length>0" aria-live="polite">{{greeting()}}</h1>
  <p class="hint" [class.quiet]="voice.state()==='thinking'&&turns().length>0">{{voice.transcript()&&voice.state()!=='idle'?voice.transcript():t().assistantHint}}</p>
  @if(voice.error()){<p class="inline-error" role="alert">{{voice.error()}}</p>}
  @if(wake.status()?.supported&&!wake.pref().on&&voice.state()==='idle'){<a class="hey-setup" routerLink="/wake-word"><svara-icon name="mic" [size]="16"/>{{t().setUpHeySvara}}</a>}
  @if(voice.packProgress();as p){<p class="muted small pack-progress" role="status"><progress max="100" [value]="p.percent"></progress> {{p.percent}}%</p>}
  @if(voice.voiceMissing();as miss){<div class="voice-missing" role="status"><p>{{(isAndroid?t().voiceMissingAndroid:t().voiceMissingOther).replaceAll('{lang}',miss==='te'?t().langTelugu:miss==='hi'?t().langHindi:t().langEnglish)}}</p>
   @if(isAndroid){<button class="secondary-button" type="button" (click)="voice.installVoice()">{{t().voiceInstall.replaceAll('{lang}',miss==='te'?t().langTelugu:miss==='hi'?t().langHindi:t().langEnglish)}}</button>}</div>}
  <button class="mic-button" type="button" [class.active]="voice.state()==='listening'" (click)="toggleMic()" [attr.aria-label]="voice.state()==='listening'?t().micStop:t().micStart" [attr.aria-pressed]="voice.state()==='listening'">
   <svara-icon [name]="voice.state()==='listening'||voice.state()==='speaking'?'stop':'mic'" [size]="30" [stroke]="2.1"/>
  </button>
 </div>

 @if(turns().length){
 <section class="conversation" aria-live="polite" [attr.aria-label]="t().assistantTitle">
  @for(turn of turns();track turn.id){
   <div class="bubble you"><span class="who">{{t().you}}</span>{{turn.command}}</div>
   @if(isThinking(turn)){<div class="bubble svara thinking-bubble"><span class="who">{{t().svara}}</span><svara-thinking/></div>}@else{
   <div class="bubble svara tappable" [class.reading]="voice.reading()===plain(turn.reply)" (click)="hear($event,turn.reply)" (keydown.enter)="hear($event,turn.reply)" tabindex="0" [attr.title]="t().tapToHear">
    <span class="who">{{t().svara}}</span>@if(md(turn.reply);as html){<div class="md" [innerHTML]="html"></div>}@else{{{turn.reply}}}
    <button class="bubble-action" type="button" (click)="$event.stopPropagation();voice.readAloud(turn.reply)" [attr.aria-label]="voice.reading()===plain(turn.reply)?t().stopReading:t().readAloud"><svara-icon [name]="voice.reading()===plain(turn.reply)?'stop':'volume'" [size]="16"/></button>
    @if(turn.images?.length){<div class="bubble-images">@for(src of turn.images;track src){<img [src]="src" alt="" loading="lazy" referrerpolicy="no-referrer"/>}</div>}
    @if(turn.actions?.length){<div class="bubble-actions">@for(a of turn.actions;track a.url){<button class="chip" type="button" (click)="open(a.url)">{{a.label}}</button>}</div>}</div>}
  }
  <div class="conversation-foot"><button class="speak-toggle" type="button" role="switch" [attr.aria-checked]="prefs.speakReplies()" [class.off]="!prefs.speakReplies()" (click)="voice.toggleSpeaking()"><svara-icon [name]="prefs.speakReplies()?'volume':'mute'" [size]="16"/>{{prefs.speakReplies()?t().readAloudOn:t().readAloudOff}}</button><span>{{t().conversationNote}}</span><button class="text-button" type="button" (click)="turns.set([]);voice.forgetConversation()">{{t().clearConversation}}</button></div>
  <p class="ai-note">{{t().mistakesNote}}</p>
 </section>
 } @else {
 <section class="chips" [attr.aria-label]="t().tryAsking"><span class="section-label">{{t().tryAsking}}</span>
  <div class="chip-row scroll">@for(p of prompts;track p.key){<button class="chip" type="button" (click)="send(p.command(t()))">{{t()[p.key]}}</button>}</div>
 </section>
 }

 <form class="composer" (submit)="$event.preventDefault();submit()">
  <label class="sr-only" for="command">{{t().askPlaceholder}}</label>
  <input #input id="command" [value]="typed()" (input)="typed.set($any($event.target).value)" [placeholder]="t().askPlaceholder" autocomplete="off" enterkeyhint="send" maxlength="500"/>
  <button class="send-button" type="submit" [disabled]="!typed().trim()" [attr.aria-label]="t().send"><svara-icon name="send" [size]="20"/></button>
 </form>

 <section class="card directions">
  <div class="card-title"><span class="tile-icon"><svara-icon name="map"/></span><div><h2>{{t().directionsTitle}}</h2><p>{{t().directionsBody}}</p></div></div>
  <form class="inline-form" (submit)="$event.preventDefault();device.openMaps(destination())">
   <label class="sr-only" for="destination">{{t().directionsPlaceholder}}</label>
   <input id="destination" [value]="destination()" (input)="destination.set($any($event.target).value)" [placeholder]="t().directionsPlaceholder" autocomplete="off" maxlength="120"/>
   <button class="secondary-button" type="submit" [disabled]="!destination().trim()">{{t().openInMaps}}</button>
  </form>
  @if(device.notice()){<p class="muted small" role="status">{{device.notice()}}</p>}
 </section>
</section>`})
export class AssistantComponent implements OnDestroy {
 readonly voice=inject(VoiceService);readonly device=inject(DeviceCapabilitiesService);private lang=inject(UiLanguageService);private meter=inject(AudioLevelService);
 readonly t=this.lang.ui;readonly native=Capacitor.getPlatform()==='android';
 /** Voice is processed on this device in the Android and Windows apps. */
 readonly onDevice=ON_DEVICE_VOICE;
 readonly typed=signal('');readonly destination=signal('');readonly turns=signal<Turn[]>([]);
 readonly bars=Array.from({length:21},(_,i)=>i);
 private input=viewChild<ElementRef<HTMLInputElement>>('input');private host=inject(ElementRef<HTMLElement>);
 readonly prompts:{key:keyof UiText;command:(t:UiText)=>string}[]=[
  {key:'promptTime',command:t=>t.promptTime},{key:'promptDate',command:t=>t.promptDate},
  {key:'promptAlarms',command:t=>t.promptAlarms},{key:'promptHello',command:()=>'Hello Svara'}];
 readonly greeting=computed(()=>{const t=this.t();switch(this.voice.state()){case 'listening':return t.greetingListening;case 'thinking':return t.greetingThinking;case 'speaking':return t.greetingSpeaking;default:return t.greetingIdle;}});
 /** Real loudness on desktop browsers; a gentle state pulse elsewhere (CSS). */
 readonly level=computed(()=>this.meter.live()?this.meter.level():0);
 readonly markState=computed<MarkState>(()=>{const s=this.voice.state();return s==='listening'||s==='thinking'||s==='speaking'?s:'idle';});
 private skipFirst=true;
 constructor(){
  this.device.clearSensitive();
  // Pair every reply with the command that produced it; follow-up replies to the same command replace the earlier one.
  effect(()=>{const reply=this.voice.reply();if(this.skipFirst){this.skipFirst=false;return;}if(!reply)return;
   const cmd=untracked(this.voice.lastCommand);if(!cmd.text)return;
   untracked(()=>this.turns.update(list=>{const i=list.findIndex(x=>x.id===cmd.id);const x=untracked(this.voice.extras);const turn:Turn={id:cmd.id,command:cmd.text,reply,...(x&&x.id===cmd.id?{actions:x.actions,images:x.images}:{})};return i>=0?list.map((x,j)=>j===i?turn:x):[...list,turn].slice(-20);}));
   // Keep the newest reply visible above the composer.
   requestAnimationFrame(()=>[...this.host.nativeElement.querySelectorAll('.bubble.svara')].pop()?.scrollIntoView({block:'center',behavior:'smooth'}));});
  // Buttons/pictures that arrive after the reply (loaded on demand) are added to that reply.
  effect(()=>{const x=this.voice.extras();if(!x)return;untracked(()=>this.turns.update(list=>list.map(t=>t.id===x.id?{...t,actions:x.actions,images:x.images}:t)));});
  effect(()=>{const listening=this.voice.state()==='listening';untracked(()=>{if(listening)void this.meter.start();else this.meter.stop();});});
 }
 barHeight(i:number){const shape=Math.sin((i/20)*Math.PI);return (0.18+shape*(0.25+this.level()*0.9)).toFixed(3);}
 toggleMic(){tap();if(this.voice.state()==='listening'||this.voice.state()==='speaking')this.voice.stop();else void this.voice.talk();}
 send(text:string){tap();this.voice.handle(text);}
 readonly isAndroid=Capacitor.getPlatform()==='android';
 /** Rich answers (ask-anything server) come as Markdown: headings, lists, tables — rendered safely (escaped first). */
 md(text:string){return isMarkdown(text)?markdownHtml(text):'';}
 plain(text:string){return (isMarkdown(text)?plainText(text):text).trim();}
 readonly prefs=inject(PreferencesService);
 /** The newest reply while Svara is still looking it up: the thinking animation instead of a placeholder line. */
 isThinking(turn:Turn){return this.voice.state()==='thinking'&&turn.id===this.voice.lastCommand().id;}
 /** Tap anywhere on an answer to hear it (links and buttons inside keep their own action); tap again to stop. */
 hear(e:Event,reply:string){if((e.target as HTMLElement).closest('a,button,input'))return;if(getSelection()?.toString())return;tap();this.voice.readAloud(reply);}
 /** "Hey Svara" isn't set up yet (Android): a one-tap link, since nothing happens when you say it before setup. */
 readonly wake=inject(WakeService);
 /** Buttons under a reply open in the phone's app or browser (https only). */
 open(url:string){if(/^https:\/\//.test(url))window.open(url,'_blank','noopener,noreferrer');}
 submit(){const text=this.typed().trim();if(!text)return;this.send(text);this.typed.set('');this.input()?.nativeElement.focus();}
 ngOnDestroy(){this.meter.stop();this.device.clearSensitive();}
}
