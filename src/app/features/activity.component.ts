import { AnswerCache } from '../core/answer-cache';
import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DatePipe } from '@angular/common';
import { HistoryEntry, PreferencesService } from '../core/preferences.service';
import { UiLanguageService } from '../core/ui-language.service';
import { IconComponent } from '../shared/icon.component';
import { ConfirmService } from '../shared/confirm.service';

interface Day { label: string; items: HistoryEntry[] }

@Component({standalone:true,imports:[RouterLink,DatePipe,IconComponent],template:`
<section class="screen">
 <header class="screen-header"><h1>{{t().activityTitle}}</h1><p>{{t().activitySubtitle}}</p></header>
 @if(prefs.history().length){
  <label class="search"><svara-icon name="search" [size]="18"/><span class="sr-only">{{t().searchActivity}}</span>
   <input type="search" [value]="query()" (input)="query.set($any($event.target).value)" [placeholder]="t().searchActivity" autocomplete="off"/></label>
  @for(day of days();track day.label){
   <section class="list-group"><h2 class="section-label">{{day.label}}</h2>
    <ul class="list card flush">@for(entry of day.items;track $index){
     <li class="list-row stacked"><div class="row-main"><strong>{{entry.command}}</strong><span>{{entry.reply}}</span></div>
      <time class="muted small">{{entry.at?(entry.at|date:'shortTime':undefined:locale()):entry.time}}</time></li>}</ul>
   </section>
  }@empty{<p class="empty-inline">{{t().noMatches}}</p>}
  <button class="secondary-button" type="button" (click)="clear()"><svara-icon name="trash" [size]="18"/>{{t().clearHistory}}</button>
 } @else {
  <div class="empty-state"><span class="empty-icon"><svara-icon name="history" [size]="32"/></span>
   <h2>{{prefs.saveHistory()?t().noActivity:t().historyOff}}</h2><p>{{prefs.saveHistory()?t().noActivityHint:t().historyOffHint}}</p>
   @if(!prefs.saveHistory()){<a class="secondary-button" routerLink="/settings">{{t().openSettings}}</a>}</div>
 }
</section>`})
export class ActivityComponent {
 private answers=inject(AnswerCache);
 readonly prefs=inject(PreferencesService);private lang=inject(UiLanguageService);private confirm=inject(ConfirmService);
 readonly t=this.lang.ui;readonly locale=this.lang.locale;readonly query=signal('');
 readonly days=computed<Day[]>(()=>{
  const q=this.query().trim().toLowerCase();const t=this.t();
  const list=this.prefs.history().filter(e=>!q||e.command.toLowerCase().includes(q)||e.reply.toLowerCase().includes(q));
  const start=new Date();start.setHours(0,0,0,0);const today=start.getTime();const day=86_400_000;
  const fmt=new Intl.DateTimeFormat(this.locale(),{weekday:'long',day:'numeric',month:'long'});
  const groups=new Map<string,HistoryEntry[]>();
  for(const e of list){const label=e.at===undefined?t.earlier:e.at>=today?t.groupToday:e.at>=today-day?t.yesterday:fmt.format(e.at);
   groups.set(label,[...(groups.get(label)||[]),e]);}
  return [...groups].map(([label,items])=>({label,items}));
 });
 async clear(){const t=this.t();if(await this.confirm.ask({title:t.clearHistoryQ,message:t.clearHistoryMsg,confirmLabel:t.clear,cancelLabel:t.cancel,danger:true}))this.prefs.clearHistory();void this.answers.clear();}
}
