import {Component,inject,signal} from '@angular/core';
import {RouterLink,ActivatedRoute} from '@angular/router';
import {UiLanguageService} from '../core/ui-language.service';
import {TEXT} from '../core/trust-i18n';
import {APP_VERSION} from '../core/version';
import {UpdateService} from '../core/update.service';
@Component({standalone:true,imports:[RouterLink],template:`
<section class="screen-content"><div class="page-heading"><div><div class="eyebrow">PICSECURE / SVARA</div><h1>{{isAbout()?t().about:t().profile}}</h1><p>{{isAbout()?'Your Voice. Your Control.':t().local}}</p></div></div>
<div class="account-layout"><article class="glass-card account-card">@if(isAbout()){<img class="account-logo" src="assets/brand/svara-emblem-256.webp" width="76" height="76" alt=""/>}@else{<div class="account-mark">{{initial()}}</div>}<h2>{{isAbout()?'PicSecure Svara':(displayName()||t().profile)}}</h2><p>{{isAbout()?'Your Voice. Your Control.':t().local}}</p>
@if(!isAbout()){<label class="account-label" for="display-name">{{t().name}}</label><input id="display-name" class="account-input" maxlength="60" [value]="displayName()" (input)="changeName($event)" autocomplete="nickname"/><button class="account-save" (click)="save()">{{t().save}}</button>@if(saved()){<p role="status">✓ {{t().local}}</p>}}
@else{<div class="account-facts"><span>{{t().version}}</span><strong>{{version}}</strong>@if(update.hasUpdate()){<span>{{t().newVersion}}</span><span class="about-update"><strong>{{update.readyVersion()}}</strong><button class="primary-button" type="button" (click)="update.updateNow()">{{update.state()==='ready'?t().updateRestart:t().updateNow}}</button></span>}<span>{{t().developer}}</span><strong>PicSecure</strong><span>{{t().support}}</span><a href="mailto:hello.team@picsecure.in">hello.team@picsecure.in</a></div>}
</article><article class="glass-card account-card"><h2>{{isAbout()?t().legal:t().account}}</h2>@if(!isAbout()){<p>{{t().notConnected}}</p><h3>{{t().connect}}</h3><p>{{t().notLinked}}</p>}<label class="account-label" for="account-language">{{t().language}}</label><select id="account-language" class="account-input" [value]="lang.language()" (change)="changeLanguage($event)"><option value="en">English</option><option value="te">తెలుగు</option><option value="hi">हिन्दी</option></select><nav class="account-links"><a routerLink="/profile">{{t().profile}}</a><a routerLink="/about">{{t().about}}</a><a routerLink="/faq">{{t().faq}}</a><a routerLink="/privacy-policy">{{t().privacy}}</a><a routerLink="/terms">{{t().terms}}</a></nav></article></div></section>`})
export class AccountPagesComponent {
 readonly lang=inject(UiLanguageService);private route=inject(ActivatedRoute);readonly version=APP_VERSION;readonly update=inject(UpdateService);readonly displayName=signal(this.readName());readonly saved=signal(false);
 t(){return TEXT[this.lang.language()];}isAbout(){return this.route.snapshot.data['page']==='about';}
 initial(){return (this.displayName().trim()[0]||'S').toUpperCase();}
 private readName(){try{return localStorage.getItem('svara:display-name')||'';}catch{return '';}}
 changeName(e:Event){this.displayName.set((e.target as HTMLInputElement).value);this.saved.set(false);}
 save(){try{localStorage.setItem('svara:display-name',this.displayName().trim().slice(0,60));this.saved.set(true);}catch{this.saved.set(false);}}
 changeLanguage(e:Event){this.lang.set((e.target as HTMLSelectElement).value);}
}
