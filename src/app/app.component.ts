import { Component, inject, computed, signal, effect, HostListener } from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { filter } from 'rxjs';
import { UiLanguageService } from './core/ui-language.service';
import { ConnectivityService } from './core/connectivity.service';
import { PreferencesService } from './core/preferences.service';
import { PRIMARY_NAV, SECONDARY_NAV, LEGAL_NAV } from './core/app-nav';
import { APP_VERSION } from './core/version';
import { fmt } from './core/ui-text';
import { IconComponent } from './shared/icon.component';
import { ConfirmService } from './shared/confirm.service';
import { WakeService } from './core/wake.service';
import { UpdateService } from './core/update.service';
import { LEGAL } from './core/legal-entity';
import { VoiceService } from './core/voice.service';
import { AppPinService } from './core/app-pin.service';
import { BubbleService } from './core/bubble.service';
import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';
import { SvaraMarkComponent } from './shared/svara-mark.component';
import { WakePopupComponent } from './shared/wake-popup.component';
import { svaraAndroid } from './core/android-bridge';

const SystemBars=svaraAndroid<{setSystemBars(o:{light:boolean}):Promise<void>}>();

@Component({selector:'app-root',standalone:true,imports:[RouterOutlet,RouterLink,RouterLinkActive,IconComponent,WakePopupComponent,SvaraMarkComponent],template:`
<a class="skip-link" href="#main">{{t().skipToContent}}</a>
@if(intro()){<div class="intro" [class.leaving]="introLeaving()" (click)="endIntro()" aria-hidden="true">
 <div class="intro-mark"><i class="ripple r1"></i><i class="ripple r2"></i><i class="ripple r3"></i><svara-mark state="intro" [size]="148"/></div>
 <div class="intro-word">Svara</div><div class="intro-sub">by PicSecure</div></div>}
<div class="app-shell" [class.light]="light()" [class.bare]="bare()">
 @if(!bare()){
 <aside class="sidebar" [class.open]="menuOpen()" [attr.aria-label]="t().navMore">
  <div class="brand"><img class="brand-mark" src="assets/brand/svara-emblem-96.webp" width="44" height="44" alt=""/><div><strong>Svara</strong><small>{{t().tagline}}</small></div>
   <button class="icon-button drawer-close" type="button" (click)="menuOpen.set(false)" [attr.aria-label]="t().closeMenu"><svara-icon name="close"/></button></div>
  <nav class="side-nav primary-side" [attr.aria-label]="t().navAssistant">@for(item of primary;track item.path){<a [routerLink]="item.path" routerLinkActive="active" (click)="menuOpen.set(false)"><svara-icon [name]="item.icon"/><span>{{t()[item.label]}}</span></a>}</nav>
  <div class="nav-label">{{t().navMore}}</div>
  <nav class="side-nav" [attr.aria-label]="t().navMore">@for(item of secondary;track item.path){<a [routerLink]="item.path" routerLinkActive="active" (click)="menuOpen.set(false)"><svara-icon [name]="item.icon"/><span>{{t()[item.label]}}</span></a>}</nav>
  <div class="nav-label">{{t().navLegal}}</div>
  <nav class="side-nav" [attr.aria-label]="t().navLegal">@for(item of legal;track item.path){<a [routerLink]="item.path" routerLinkActive="active" (click)="menuOpen.set(false)"><svara-icon [name]="item.icon"/><span>{{t()[item.label]}}</span></a>}</nav>
  <div class="sidebar-foot">{{versionLabel()}}</div>
 </aside>
 }
 <div class="workspace">
  @if(!bare()){
  <header class="topbar">
   <button class="icon-button menu-button" type="button" (click)="menuOpen.set(true)" [attr.aria-label]="t().openMenu" [attr.aria-expanded]="menuOpen()"><svara-icon name="menu"/></button>
   <a class="topbar-brand" routerLink="/home"><img src="assets/brand/svara-emblem-96.webp" width="32" height="32" alt=""/><strong>Svara</strong></a>
   <div class="top-actions"><button class="icon-button" type="button" (click)="toggleTheme()" [attr.aria-label]="light()?t().toDark:t().toLight"><svara-icon [name]="light()?'moon':'sun'"/></button></div>
  </header>
  @if(!network.online()){<div class="offline-banner" role="status"><svara-icon name="offline" [size]="18"/><span>{{t().offlineBanner}}</span><button type="button" [disabled]="network.checking()" (click)="network.check()">{{network.checking()?t().checking:t().retry}}</button></div>}
  }
  @if(legalChanged()){<div class="update-banner" role="status"><svara-icon name="shield" [size]="18"/><span><strong>{{t().legalUpdated}}</strong>{{fmtV(t().legalUpdatedBody,legalVersion)}}</span>
   <div class="update-actions"><button type="button" class="primary" (click)="reviewLegal()">{{t().legalReview}}</button><button type="button" (click)="ackLegal()">{{t().legalOk}}</button></div></div>}
    @if(update.showApkBanner()){<div class="update-banner" role="status" aria-live="polite"><svara-icon name="download" [size]="18"/>
   <span><strong>{{fmtV(t().apkAvailable,update.readyVersion())}}</strong>
    @switch(update.state()){
     @case('apkPermission'){{{t().apkPermission}}}
     @case('apkDownloading'){{{t().apkDownloading.replace('{n}',''+update.progress())}}<progress max="100" [value]="update.progress()"></progress>}
     @case('apkInstalling'){{{t().apkInstalling}}}
     @case('apkError'){{{update.apkError()==='SIGNATURE_MISMATCH'?t().apkKeyMismatch:t().apkFailed}}}
     @default{{{t().apkAvailableBody}}@if(noteText(); as n){<small>{{n}}</small>}}
    }</span>
   <div class="update-actions">
    @if(update.state()==='apkAvailable'||update.state()==='apkError'){<button type="button" class="primary" (click)="update.updateApp()">{{update.state()==='apkError'?t().apkRetry:t().apkUpdate}}</button>}
    @if(update.state()==='apkPermission'){<button type="button" class="primary" (click)="update.updateApp()">{{t().apkAllow}}</button>}
    @if(update.state()!=='apkDownloading'&&update.state()!=='apkInstalling'){<button type="button" (click)="update.later()">{{t().updateLater}}</button>}
   </div></div>}
  @if(update.showBanner()){<div class="update-banner" role="status"><svara-icon name="download" [size]="18"/><span><strong>{{t().updateReady}}</strong>{{fmtV(t().updateReadyBody,update.readyVersion())}}@if(noteText(); as n){<small>{{n}}</small>}</span><div class="update-actions"><button type="button" class="primary" (click)="update.restart()">{{t().updateRestart}}</button><button type="button" (click)="update.later()">{{t().updateLater}}</button></div></div>}
  @if(update.justUpdated()){<div class="update-banner done" role="status"><svara-icon name="check" [size]="18"/><span><strong>{{fmtV(t().updateDone,update.justUpdated())}}</strong>@if(noteText(); as n){<small>{{n}}</small>}</span><button type="button" (click)="update.closeUpdated()" [attr.aria-label]="t().updateClose"><svara-icon name="close" [size]="16"/></button></div>}
  <main id="main" tabindex="-1"><router-outlet/></main>
  <svara-wake-popup/>
  @if(exitToast()){<div class="exit-toast" role="status" aria-live="polite"><img src="assets/brand/svara-emblem-256.webp" width="22" height="22" alt=""/><span>{{t().backToExit}}</span></div>}
 </div>
 @if(!bare()){
 <nav class="tab-bar" [attr.aria-label]="t().navAssistant">@for(item of primary;track item.path){<a [routerLink]="item.path" routerLinkActive="active" #rla="routerLinkActive" [attr.aria-current]="rla.isActive?'page':null"><svara-icon [name]="item.icon" [size]="22"/><span>{{t()[item.short||item.label]}}</span></a>}</nav>
 }
 @if(menuOpen()){<button class="mobile-scrim" type="button" [attr.aria-label]="t().closeMenu" (click)="menuOpen.set(false)"></button>}
 @if(confirm.current(); as c){
 <div class="dialog-scrim" (click)="confirm.answer(false)"></div>
 <div class="dialog" role="alertdialog" aria-modal="true" aria-labelledby="dialog-title" [attr.aria-describedby]="c.message?'dialog-message':null">
  <h2 id="dialog-title">{{c.title}}</h2>@if(c.message){<p id="dialog-message">{{c.message}}</p>}
  <div class="dialog-actions"><button class="secondary-button" type="button" (click)="confirm.answer(false)">{{c.cancelLabel}}</button><button type="button" [class]="c.danger?'danger-button':'primary-button'" (click)="confirm.answer(true)" autofocus>{{c.confirmLabel}}</button></div>
 </div>}
 @if(bubble.kind==='web'&&bubble.enabled()&&!bare()&&!onHome()){<button class="floating-mic" type="button" [attr.aria-label]="t().bubbleTitle" (click)="bubbleTalk()"></button>}
 @if(pin.prompt(); as p){
 <div class="dialog-scrim" (click)="pin.answer(null)"></div>
 <form class="dialog pin-dialog" role="dialog" aria-modal="true" aria-labelledby="pin-title" (submit)="$event.preventDefault();submitPin($any($event.target))">
  <h2 id="pin-title">{{p.mode==='new'?t().pinTitleNew:p.mode==='confirm'?t().pinTitleConfirm:p.mode==='passNew'?t().passTitleNew:p.mode==='passConfirm'?t().passTitleConfirm:p.mode==='passEnter'?t().passTitleEnter:t().pinTitleVerify}}</h2>
  @if(p.mode==='verify'){<p class="muted">{{p.reason}}</p>}
  @if(p.mode.startsWith('pass')){<input class="pin-input pass-input" type="password" autocomplete="off" maxlength="128" [attr.aria-label]="t().passHint" [placeholder]="t().passHint" autofocus/>}
  @else{<input class="pin-input" type="password" inputmode="numeric" pattern="[0-9]*" autocomplete="off" maxlength="8" [attr.aria-label]="t().pinHint" [placeholder]="t().pinHint" autofocus/>}
  @if(p.error){<p class="field-error" role="alert">{{p.error}}</p>}
  <div class="dialog-actions"><button class="secondary-button" type="button" (click)="pin.answer(null)">{{t().cancel}}</button><button class="primary-button" type="submit">{{t().continue}}</button></div>
 </form>}
</div>`})
export class AppComponent{
 readonly ui=inject(UiLanguageService);readonly prefs=inject(PreferencesService);readonly network=inject(ConnectivityService);readonly confirm=inject(ConfirmService);readonly pin=inject(AppPinService);readonly bubble=inject(BubbleService);private router=inject(Router);private wake=inject(WakeService);readonly update=inject(UpdateService);private voice=inject(VoiceService);
 readonly primary=PRIMARY_NAV;readonly secondary=SECONDARY_NAV;readonly legal=LEGAL_NAV;
 readonly t=this.ui.ui;readonly menuOpen=signal(false);
 /** Onboarding renders full-screen without navigation chrome. */
 readonly bare=signal(false);
 readonly versionLabel=computed(()=>fmt(this.t().versionLabel,{v:APP_VERSION}));
 /** Brand reveal: once per app session, skipped for reduced motion; tap to skip. Never delays the app by more than 1.3 s. */
 readonly intro=signal(this.shouldIntro());readonly introLeaving=signal(false);
 private shouldIntro():boolean{try{if(typeof window==='undefined'||sessionStorage.getItem('svara:intro'))return false;sessionStorage.setItem('svara:intro','1');return !window.matchMedia('(prefers-reduced-motion: reduce)').matches;}catch{return false;}}
 endIntro(){if(!this.intro()||this.introLeaving())return;this.introLeaving.set(true);setTimeout(()=>this.intro.set(false),260);}
 private media=typeof window!=='undefined'?window.matchMedia('(prefers-color-scheme: light)'):null;
 private systemLight=signal(!!this.media?.matches);
 readonly light=computed(()=>this.prefs.theme()==='light'||(this.prefs.theme()==='system'&&this.systemLight()));
 constructor(){
  if(this.intro())setTimeout(()=>this.endIntro(),1050);
  this.media?.addEventListener('change',e=>this.systemLight.set(e.matches));
  this.router.events.pipe(filter(e=>e instanceof NavigationEnd),takeUntilDestroyed()).subscribe(e=>{if(this.seenFirstNav)this.navigatedInApp=true;this.seenFirstNav=true;const url=(e as NavigationEnd).urlAfterRedirects;this.bare.set(url.startsWith('/welcome'));this.onHome.set(url==='/'||url.startsWith('/home'));this.menuOpen.set(false);});
  void this.update.init();
  // "Hey Svara" heard (app closed or open): show the assistant and listen, exactly like tapping the mic.
  void this.bubble.init();
  // "Hey Svara": a small card over the current screen answers and listens (no jump to Home).
  // In the background (Home/Back left the app running) it answers in the card over other apps; nothing opens.
  // "Hey Svara, call Amma" said with the app closed (only the app can call): Svara opens and does it at once.
  void this.wake.init((person,background,command)=>{if(!this.prefs.onboarded())return;this.endIntro();if(command){this.voice.doRequest(command);return;}void this.voice.answerWake(person,background);},
   action=>{if(action==='hidden')return;if(action==='closed')this.voice.closePopup();else if(action==='speak')this.voice.readAloud(this.voice.reply());else{this.voice.popup.set(false);void this.router.navigateByUrl('/home');}});
  // Android status bar: dark icons on the light theme, light icons on the dark theme (they were white on white).
  if(Capacitor.getPlatform()==='android')effect(()=>{const light=this.light();void SystemBars.setSystemBars({light}).catch(()=>undefined);});
  if(Capacitor.getPlatform()==='android')void App.addListener('backButton',()=>this.onBack());
 }
 /** "Press back again to close Svara" — shown for 2 s after the first back press on Home. */
 readonly exitToast=signal(false);
 private lastBack=0;private toastTimer?:ReturnType<typeof setTimeout>;
 /**
  * Android back, like Google apps: closes an open dialog/menu or stops listening first; on another page goes back
  * (or Home); on Home the first press shows a toast and only a second press within 2 s closes the app.
  */
 private onBack(){
  if(this.pin.prompt()){this.pin.answer(null);return;}
  if(this.confirm.current()){this.confirm.answer(false);return;}
  if(this.menuOpen()){this.menuOpen.set(false);return;}
  if(this.voice.popup()){this.voice.stop();this.voice.popup.set(false);return;}
  const s=this.voice.state();if(s==='listening'||s==='speaking'){this.voice.stop();return;}
  if(!this.onHome()&&!this.bare()){if(window.history.length>1&&this.navigatedInApp)window.history.back();else void this.router.navigateByUrl('/home');return;}
  const now=Date.now();
  if(now-this.lastBack<2000){clearTimeout(this.toastTimer);this.exitToast.set(false);// Leave like Home does (the app keeps running), so "Hey Svara" can still answer in its small card without reopening.
   void App.minimizeApp();return;}
  this.lastBack=now;this.exitToast.set(true);clearTimeout(this.toastTimer);this.toastTimer=setTimeout(()=>this.exitToast.set(false),2000);
 }
 /** True once the user has moved between pages in this session (so history.back stays inside Svara). */
 private navigatedInApp=false;private seenFirstNav=false;
 readonly onHome=signal(false);
 bubbleTalk(){void this.router.navigateByUrl('/home').then(()=>this.voice.talk());}
 submitPin(form:HTMLFormElement){const input=form.querySelector('input');if(!input)return;const value=input.value;input.value='';const p=this.pin.prompt();const v=p?.mode.startsWith('pass')?value:value.replace(/\D/g,'');if(v)this.pin.answer(v);}
 @HostListener('document:keydown.escape') onEscape(){if(this.pin.prompt())this.pin.answer(null);else if(this.confirm.current())this.confirm.answer(false);else this.menuOpen.set(false);}
 fmtV(text:string,v:string){return fmt(text,{v});}
 /** Privacy Policy / Terms changed since this user last saw them (the policy promises a notice). New users accept the current one at onboarding. */
 readonly legalVersion=LEGAL.version;
 private seenLegal=signal((()=>{try{return localStorage.getItem('svara:legal-version');}catch{return null;}})());
 readonly legalChanged=computed(()=>this.prefs.onboarded()&&this.seenLegal()!==this.legalVersion);
 ackLegal(){try{localStorage.setItem('svara:legal-version',this.legalVersion);}catch{/* storage blocked */}this.seenLegal.set(this.legalVersion);}
 reviewLegal(){this.ackLegal();void this.router.navigateByUrl('/privacy-policy');}
 /** "What's new" in the app language. */
 readonly noteText=computed(()=>{const n=this.update.notes();if(!n)return '';return (n as Record<string,string>)[this.ui.language()]||n.en||'';});
 toggleTheme(){this.prefs.theme.set(this.light()?'dark':'light');}
}
