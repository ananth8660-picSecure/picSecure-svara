import { Component, DestroyRef, computed, effect, inject } from '@angular/core';
import { Router } from '@angular/router';
import { VoiceService } from '../core/voice.service';
import { UiLanguageService } from '../core/ui-language.service';
import { IconComponent } from './icon.component';
import { ThinkingComponent } from './thinking.component';
import { SvaraMarkComponent, type MarkState } from './svara-mark.component';
import { isMarkdown, plainText } from '../core/ai';
import { PreferencesService } from '../core/preferences.service';

/** How long the card stays after the conversation ends, so the last answer can be read (longer when it isn't spoken). */
const LINGER_MS = 5000, LINGER_SILENT_MS = 12000;
/** Nothing new for this long (no words heard, no answer, no change): the card stops listening and goes away. */
export const IDLE_CLOSE_MS = 20000;

/**
 * "Hey Svara" answered: a small card at the top of whatever screen is open (no jump to Home), like a phone
 * assistant. Shows "Yes? I'm listening", what Svara heard, and the answer. 🔊 reads the answer (tap again: stop);
 * tap the card for the full assistant; × stops.
 */
@Component({selector:'svara-wake-popup',standalone:true,imports:[IconComponent,ThinkingComponent,SvaraMarkComponent],template:`
@if(voice.popup()){
<div class="wake-popup" [class.listening]="voice.state()==='listening'" [class.thinking]="voice.state()==='thinking'" role="dialog" aria-modal="false" [attr.aria-label]="t().popupLabel">
 <button class="wake-popup-body" type="button" (click)="openAssistant()" [attr.aria-label]="t().popupOpen">
  <span class="wake-popup-mark" aria-hidden="true"><i></i><svara-mark [state]="markState()" [size]="32"/></span>
  <span class="wake-popup-text">
   @if(voice.state()==='thinking'){<svara-thinking [compact]="true"/>}@else{<strong aria-live="polite">{{title()}}</strong>}
   @if(voice.transcript()){<span class="wake-popup-heard">“{{voice.transcript()}}”</span>}
   @if(answer()&&voice.state()!=='thinking'){<span class="wake-popup-reply">{{answer()}}</span>}
  </span>
  @if(voice.state()==='listening'){<span class="wake-popup-bars" aria-hidden="true"><i></i><i></i><i></i><i></i></span>}
 </button>
 @if(answer()&&voice.state()!=='listening'&&voice.state()!=='thinking'){<button class="wake-popup-speak" type="button" [class.on]="voice.reading()!==null" (click)="voice.readAloud(voice.reply())" [attr.aria-label]="voice.reading()?t().stopReading:t().readAloud"><svara-icon [name]="voice.reading()?'stop':'volume'" [size]="18"/></button>}
 <button class="wake-popup-close" type="button" (click)="close()" [attr.aria-label]="t().popupClose"><svara-icon name="close" [size]="18"/></button>
</div>}`})
export class WakePopupComponent {
 readonly voice=inject(VoiceService);readonly t=inject(UiLanguageService).ui;private prefs=inject(PreferencesService);private router=inject(Router);
 private timer?:ReturnType<typeof setTimeout>;private idle?:ReturnType<typeof setTimeout>;
 readonly title=computed(()=>{const t=this.t();switch(this.voice.state()){case 'listening':return t.popupListening;case 'thinking':return t.popupThinking;default:return 'Svara';}});
 /** The answer (or "Yes? I'm listening") once Svara has something to say; hidden while the user is still talking. */
 readonly markState=computed<MarkState>(()=>{const s=this.voice.state();return s==='listening'||s==='thinking'||s==='speaking'?s:'idle';});
 readonly answer=computed(()=>{const r=this.voice.state()==='listening'&&this.voice.transcript()?'':this.voice.reply();return isMarkdown(r)?plainText(r):r;});
 constructor(){
  // Closes itself a few seconds after the conversation is over; any new listening/answer keeps it open.
  effect(()=>{const s=this.voice.state();const open=this.voice.popup();clearTimeout(this.timer);if(open&&s==='idle')this.timer=setTimeout(()=>this.voice.popup.set(false),this.prefs.speakReplies()?LINGER_MS:LINGER_SILENT_MS);});
  // Watchdog: listening with nobody talking (or a recogniser that never answers) never keeps the card on screen.
  effect(()=>{const open=this.voice.popup();this.voice.state();this.voice.transcript();this.voice.reply();this.voice.reading();clearTimeout(this.idle);
   if(open)this.idle=setTimeout(()=>{if(this.voice.reading()===null&&this.voice.state()!=='speaking')this.close();},IDLE_CLOSE_MS);});
  inject(DestroyRef).onDestroy(()=>{clearTimeout(this.timer);clearTimeout(this.idle);});
 }
 openAssistant(){this.voice.popup.set(false);void this.router.navigateByUrl('/home');}
 close(){this.voice.stop();this.voice.popup.set(false);}
}
