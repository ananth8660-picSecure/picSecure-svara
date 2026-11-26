import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { AlarmsService } from '../core/alarms.service';
import { NativeRemindersService } from '../core/native-reminders.service';
import { UiLanguageService } from '../core/ui-language.service';
import { IconComponent } from '../shared/icon.component';
import { ConfirmService } from '../shared/confirm.service';
import { tap } from '../shared/haptics';

interface Item { id: string; nativeId?: number; label: string; at: number; enabled: boolean }
interface Group { key: 'groupToday'|'groupTomorrow'|'groupLater'|'groupPast'; items: Item[] }
const pad = (n: number) => String(n).padStart(2, '0');
const localDate = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const localTime = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;

@Component({standalone:true,imports:[DatePipe,IconComponent],template:`
<section class="screen">
 <header class="screen-header row"><div><h1>{{t().remindersTitle}}</h1><p>{{nativeReminders.supported?t().remindersNative:t().remindersWeb}}</p></div>
  @if(nativeReminders.supported){<button class="icon-button" type="button" (click)="nativeReminders.refresh()" [disabled]="nativeReminders.busy()" [attr.aria-label]="t().refresh"><svara-icon name="history"/></button>}</header>

 @if(notificationsOff()){<div class="banner warn" role="status"><svara-icon name="bell" [size]="18"/><span>{{t().notificationsOff}}</span>
  <button class="text-button" type="button" (click)="enableNotifications()">{{t().enableNotifications}}</button>
  @if(nativeReminders.supported){<button class="text-button" type="button" (click)="nativeReminders.openSettings()">{{t().openSettings}}</button>}</div>}

 @if(status()){<p class="muted small" role="status">{{status()}}</p>}

 @for(group of groups();track group.key){
  <section class="list-group"><h2 class="section-label">{{t()[group.key]}}</h2>
   <ul class="list card flush">@for(alarm of group.items;track alarm.id){
    <li class="list-row swipeable" [class.dim]="!alarm.enabled" [style.--dx.px]="dragId()===alarm.id?dragX():0"
        (pointerdown)="dragStart($event,alarm)" (pointermove)="dragMove($event,alarm)" (pointerup)="dragEnd(alarm)" (pointercancel)="dragReset()">
     <span class="tile-icon small"><svara-icon name="alarm" [size]="18"/></span>
     <div class="row-main"><strong>{{alarm.label}}</strong><span>{{alarm.at | date:(group.key==='groupToday'||group.key==='groupTomorrow'?'shortTime':'EEE d MMM, h:mm a'):undefined:locale()}}</span></div>
     @if(alarm.nativeId!==undefined){<button class="icon-button" type="button" [disabled]="nativeReminders.busy()" (click)="cancel(alarm)" [attr.aria-label]="t().cancelReminder"><svara-icon name="trash" [size]="20"/></button>}
     @else{<button class="switch" type="button" role="switch" [attr.aria-checked]="alarm.enabled" [class.on]="alarm.enabled" (click)="alarms.toggle(alarm.id)" [attr.aria-label]="alarm.enabled?t().turnOff:t().turnOn"><span></span></button>
      <button class="icon-button" type="button" (click)="cancel(alarm)" [attr.aria-label]="t().delete"><svara-icon name="trash" [size]="20"/></button>}
    </li>}</ul>
  </section>
 }@empty{
  <div class="empty-state"><span class="empty-icon"><svara-icon name="alarm" [size]="32"/></span><h2>{{t().noReminders}}</h2><p>{{t().noRemindersHint}}</p></div>
 }
 @if(groups().length){<p class="muted small center">{{t().swipeHint}}</p>}

 <button class="fab" type="button" (click)="openSheet()" [attr.aria-label]="t().newReminder"><svara-icon name="plus" [size]="26" [stroke]="2.2"/></button>

 @if(sheetOpen()){
  <div class="sheet-scrim" (click)="sheetOpen.set(false)"></div>
  <form class="sheet" role="dialog" aria-modal="true" aria-labelledby="sheet-title" (submit)="$event.preventDefault();addAlarm()">
   <span class="sheet-grip" aria-hidden="true"></span>
   <h2 id="sheet-title">{{t().newReminder}}</h2>
   <label class="field"><span>{{t().reminderWhat}}</span><input [value]="alarmName()" (input)="alarmName.set($any($event.target).value)" maxlength="160" autocomplete="off" [placeholder]="t().reminderDefault"/></label>
   <div class="chip-row">
    <button class="chip" type="button" (click)="quick(15)">{{t().in15}}</button>
    <button class="chip" type="button" (click)="quick(60)">{{t().in60}}</button>
    <button class="chip" type="button" (click)="tomorrowNine()">{{t().tomorrow9}}</button>
   </div>
   <div class="field-pair">
    <label class="field"><span>{{t().date}}</span><input type="date" [min]="today()" [value]="date()" (input)="setDate($any($event.target).value)" required/></label>
    <label class="field"><span>{{t().time}}</span><input type="time" [value]="time()" (input)="setTime($any($event.target).value)" required/></label>
   </div>
   <div class="sheet-actions"><button class="secondary-button" type="button" (click)="sheetOpen.set(false)">{{t().cancel}}</button>
    <button class="primary-button" type="submit" [disabled]="nativeReminders.busy()||!alarmAt()">{{t().saveReminder}}</button></div>
  </form>
 }
</section>`})
export class RemindersComponent implements OnInit {
 readonly alarms=inject(AlarmsService);readonly nativeReminders=inject(NativeRemindersService);private lang=inject(UiLanguageService);private confirm=inject(ConfirmService);
 readonly t=this.lang.ui;readonly locale=this.lang.locale;
 readonly alarmName=signal('');readonly alarmAt=signal('');readonly date=signal('');readonly time=signal('');readonly sheetOpen=signal(false);
 readonly dragId=signal<string|null>(null);readonly dragX=signal(0);private startX=0;private startY=0;
 private webPermission=signal(typeof Notification==='undefined'?'unsupported':Notification.permission);
 readonly status=computed(()=>this.nativeReminders.supported?this.nativeReminders.status():this.alarms.alert());
 readonly notificationsOff=computed(()=>this.nativeReminders.supported?this.nativeReminders.notificationEnabled()===false:this.webPermission()==='default'||this.webPermission()==='denied');
 readonly items=computed<Item[]>(()=>this.nativeReminders.supported
  ? this.nativeReminders.items().map(r=>({id:'n'+r.id,nativeId:r.id,label:r.label,at:r.atEpochMillis,enabled:true}))
  : this.alarms.alarms().map(a=>({id:a.id,label:a.label,at:Date.parse(a.at),enabled:a.enabled})));
 readonly groups=computed<Group[]>(()=>{
  const start=new Date();start.setHours(0,0,0,0);const day=86_400_000;const t0=start.getTime();const now=Date.now();
  const buckets:Record<Group['key'],Item[]>={groupToday:[],groupTomorrow:[],groupLater:[],groupPast:[]};
  for(const it of [...this.items()].sort((a,b)=>a.at-b.at)){
   if(it.at<now)buckets.groupPast.push(it);else if(it.at<t0+day)buckets.groupToday.push(it);else if(it.at<t0+2*day)buckets.groupTomorrow.push(it);else buckets.groupLater.push(it);}
  buckets.groupPast.reverse();
  return (['groupToday','groupTomorrow','groupLater','groupPast'] as const).filter(k=>buckets[k].length).map(key=>({key,items:buckets[key]}));
 });
 ngOnInit(){if(this.nativeReminders.supported)void this.nativeReminders.refresh();}
 today(){return localDate(new Date());}
 openSheet(){tap();this.alarmName.set('');this.quick(60);this.sheetOpen.set(true);}
 private setAt(d:Date){d.setSeconds(0,0);this.date.set(localDate(d));this.time.set(localTime(d));this.alarmAt.set(`${this.date()}T${this.time()}`);}
 quick(minutes:number){this.setAt(new Date(Date.now()+minutes*60_000));}
 tomorrowNine(){const d=new Date();d.setDate(d.getDate()+1);d.setHours(9,0,0,0);this.setAt(d);}
 setDate(v:string){this.date.set(v);this.alarmAt.set(v&&this.time()?`${v}T${this.time()}`:'');}
 setTime(v:string){this.time.set(v);this.alarmAt.set(this.date()&&v?`${this.date()}T${v}`:'');}
 async addAlarm(){tap();const name=this.alarmName().trim()||this.t().reminderDefault;this.alarmName.set(name);
  if(this.nativeReminders.supported){if(await this.nativeReminders.add(this.alarmName(),this.alarmAt()))this.sheetOpen.set(false);}
  else if(this.alarms.add(this.alarmName(),this.alarmAt()))this.sheetOpen.set(false);}
 async cancel(alarm:Item){
  const ok=await this.confirm.ask({title:this.t().cancelReminderQ,message:alarm.label,confirmLabel:alarm.nativeId!==undefined?this.t().cancelReminder:this.t().delete,cancelLabel:this.t().back,danger:true});
  if(!ok)return;tap(12);
  if(alarm.nativeId!==undefined)await this.nativeReminders.remove(alarm.nativeId);else this.alarms.remove(alarm.id);
 }
 async enableNotifications(){if(this.nativeReminders.supported){await this.nativeReminders.requestNotifications();return;}await this.alarms.enableNotifications();this.webPermission.set(typeof Notification==='undefined'?'unsupported':Notification.permission);}
 // Swipe left to cancel (touch and mouse). Vertical scrolling is left alone.
 dragStart(e:PointerEvent,alarm:Item){if((e.target as HTMLElement).closest('button'))return;this.startX=e.clientX;this.startY=e.clientY;this.dragId.set(alarm.id);this.dragX.set(0);}
 dragMove(e:PointerEvent,alarm:Item){if(this.dragId()!==alarm.id)return;const dx=e.clientX-this.startX;if(Math.abs(e.clientY-this.startY)>Math.abs(dx)){this.dragReset();return;}this.dragX.set(Math.max(-140,Math.min(0,dx)));}
 dragEnd(alarm:Item){const triggered=this.dragId()===alarm.id&&this.dragX()<=-90;this.dragReset();if(triggered)void this.cancel(alarm);}
 dragReset(){this.dragId.set(null);this.dragX.set(0);}
}
