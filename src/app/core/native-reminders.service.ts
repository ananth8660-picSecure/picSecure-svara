import { Injectable, signal } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { svaraAndroid } from './android-bridge';

export interface NativeReminder { id:number; atEpochMillis:number; label:string }
interface ReminderBridge {
 scheduleCalendarReminder(input:{atEpochMillis:number;label:string}):Promise<{scheduled:boolean;id:number;notificationsEnabled:boolean}>;
 listCalendarReminders():Promise<{items:NativeReminder[]}>;
 cancelCalendarReminder(input:{id:number}):Promise<{cancelled:boolean}>;
 getReminderNotificationStatus():Promise<{enabled:boolean;permissionGranted:boolean}>;
 openReminderNotificationSettings():Promise<void>;
 requestReminderNotificationPermission():Promise<{enabled:boolean;permissionGranted:boolean}>;
}
const bridge=svaraAndroid<ReminderBridge>();
@Injectable({providedIn:'root'})
export class NativeRemindersService {
 readonly supported=Capacitor.getPlatform()==='android';
 readonly items=signal<NativeReminder[]>([]);
 readonly busy=signal(false);
 readonly status=signal('');
 readonly notificationEnabled=signal<boolean|null>(null);
 async refresh(){
  if(!this.supported)return;
  this.busy.set(true);
  try {
   const [list,notifications]=await Promise.all([bridge.listCalendarReminders(),bridge.getReminderNotificationStatus()]);
   this.items.set((list.items||[]).filter(x=>x.atEpochMillis>Date.now()).sort((a,b)=>a.atEpochMillis-b.atEpochMillis));
   this.notificationEnabled.set(notifications.enabled);
   this.status.set(notifications.enabled?'Android reminders loaded.':'Notifications are disabled. Reminders may not be visible until you enable notifications in Android settings.');
  }catch {this.status.set('Could not load native reminders. Existing reminders were not changed.');}
  finally {this.busy.set(false);}
 }
 async add(label:string,datetime:string){
  if(!this.supported){this.status.set('Native reminders require the Android app.');return false;}
  const at=new Date(datetime).getTime();
  if(!Number.isFinite(at)||at<=Date.now()+1000){this.status.set('Choose a valid future date and time.');return false;}
  this.busy.set(true);
  try {
   const result=await bridge.scheduleCalendarReminder({atEpochMillis:at,label:label.trim().slice(0,160)||'Svara reminder'});
   if(!result.scheduled)throw Error('Not scheduled');
   await this.refresh();
   this.status.set('Saved Android reminder #'+result.id+'. Timing may be delayed by Android.'+(result.notificationsEnabled?'':' Enable notifications to see alerts.'));
   return true;
  }catch {this.status.set('Android could not schedule the reminder.');return false;}
  finally {this.busy.set(false);}
 }
 async remove(id:number){
  if(!this.supported)return;
  this.busy.set(true);
  try {
   const result=await bridge.cancelCalendarReminder({id});
   await this.refresh();
   this.status.set(result.cancelled?'Android reminder cancelled.':'Reminder was already missing; no cancellation confirmed.');
  }catch {this.status.set('Could not cancel this reminder.');}
  finally {this.busy.set(false);}
 }
 async requestNotifications(){
  if(!this.supported)return;
  try {
   const result=await bridge.requestReminderNotificationPermission();
   this.notificationEnabled.set(result.enabled);
   this.status.set(result.enabled?'Android reminder notifications enabled.':'Notification permission was not enabled. You can enable it in Android settings.');
  }catch{this.status.set('Unable to request notification permission. Open Android settings instead.');}
 }
 async openSettings(){try{await bridge.openReminderNotificationSettings();}catch{this.status.set('Unable to open Android notification settings.');}}
}
