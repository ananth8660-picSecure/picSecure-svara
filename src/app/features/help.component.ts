import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { UiLanguageService } from '../core/ui-language.service';
import { LEGAL_NAV } from '../core/app-nav';
import { IconComponent } from '../shared/icon.component';
import type { UiText } from '../core/ui-text';

@Component({standalone:true,imports:[RouterLink,IconComponent],template:`
<section class="screen">
 <header class="screen-header"><h1>{{t().helpTitle}}</h1><p>{{t().helpSubtitle}}</p></header>
 <section class="settings-group"><h2 class="section-label">{{t().trySaying}}</h2>
  <ul class="card command-list">@for(c of commands;track c){<li><svara-icon name="mic" [size]="18"/><span>{{t()[c]}}</span></li>}</ul></section>
 <section class="settings-group"><h2 class="section-label">{{t().troubleshooting}}</h2>
  <div class="faq-list">@for(f of fixes;track f[0]){<details class="card faq-item"><summary><span>{{t()[f[0]]}}</span><svara-icon name="chevronRight" [size]="18"/></summary><p>{{t()[f[1]]}}</p></details>}</div></section>
 <section class="settings-group"><h2 class="section-label">{{t().contactSupport}}</h2>
  <div class="card"><p class="muted">{{t().contactBody}}</p><a class="primary-button" href="mailto:hello.team@picsecure.in">hello.team&#64;picsecure.in</a></div></section>
 <section class="settings-group"><h2 class="section-label">{{t().navLegal}}</h2>
  <div class="card">@for(item of legal;track item.path){<a class="link-row" [routerLink]="item.path"><svara-icon [name]="item.icon" [size]="20"/><span>{{t()[item.label]}}</span><svara-icon name="chevronRight" [size]="18"/></a>}</div></section>
</section>`})
export class HelpComponent {
 readonly t=inject(UiLanguageService).ui;readonly legal=LEGAL_NAV;
 readonly commands:(keyof UiText)[]=['cmd1','cmd2','cmd3','cmd4','cmd5','cmd6'];
 readonly fixes:[keyof UiText,keyof UiText][]=[['fix1Title','fix1Body'],['fix2Title','fix2Body'],['fix3Title','fix3Body']];
}
