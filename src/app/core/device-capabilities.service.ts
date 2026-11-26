import { Injectable, signal } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { svaraAndroid } from './android-bridge';

/** No message text, coordinates, or notification content is persisted by this service. */
type SvaraAndroid = {
  getPermissionStatus(): Promise<{notificationListener:boolean; notificationInBuild?:boolean; smsRead:boolean; location:boolean}>;
  openPermissionSettings(input:{target:'notifications'|'sms'|'location'|'app'}):Promise<void>;
  readRecentNotifications(input:{limit:number}):Promise<{items:{app:string;title:string;text:string}[]}>;
  readRecentSms(input:{limit:number}):Promise<{items:{sender:string;body:string}[]}>;
  getAudioRoute():Promise<{route:string;note:string}>;
};
const Android = svaraAndroid<SvaraAndroid>();
@Injectable({providedIn:'root'})
export class DeviceCapabilitiesService {
 readonly notice=signal('');
 readonly notifications=signal<{app:string;title:string;text:string}[]>([]);
 readonly sms=signal<{sender:string;body:string}[]>([]);
 readonly distance=signal('');
 readonly audioRoute=signal('Unknown');
 get native(){return Capacitor.getPlatform()==='android';}
 async status(){if(!this.native){this.notice.set('This permission is available only in the installed Android app.');return null;}
 try{return await Android.getPermissionStatus();}catch{this.notice.set('Native bridge is not installed yet. Android setup is required.');return null;}}
 async settings(target:'notifications'|'sms'|'location'|'app'){
  if(!this.native){this.notice.set('Open the installed Android app to manage this permission.');return;}
  try{await Android.openPermissionSettings({target});this.notice.set('I opened Android Settings. Please grant the permission yourself, then return to Svara.');}
  catch{this.notice.set('Could not open Android Settings. Open Settings → Apps → PicSecure Svara → Permissions.');}
 }
 async readNotifications(){this.notifications.set([]);const p=await this.status();if(!p)return;
  if(!p.notificationListener){this.notice.set('I cannot read WhatsApp or other notifications because Notification access is off. Please enable it in Settings.');await this.settings('notifications');return;}
  try{const result=await Android.readRecentNotifications({limit:10});this.notifications.set(result.items);this.notice.set(result.items.length?'Showing currently accessible notifications. They are not saved.':'No accessible notifications right now. Older WhatsApp chats cannot be read through notification access.');}
  catch{this.notice.set('Notification access is enabled, but the listener is unavailable.');}}
 async readSms(){this.sms.set([]);const p=await this.status();if(!p)return;
  if(!p.smsRead){this.notice.set('I cannot read SMS because SMS permission is off. You can review it in Android Settings.');await this.settings('sms');return;}
  try{const result=await Android.readRecentSms({limit:10});this.sms.set(result.items);this.notice.set('SMS is shown temporarily and not saved by Svara.');}
  catch{this.notice.set('SMS access is unavailable. Android and Play Store policies may restrict it.');}}
 async checkAudioRoute(){if(!this.native){this.notice.set('Android app required to inspect headset availability.');return;}try{const r=await Android.getAudioRoute();this.audioRoute.set(r.route);this.notice.set(r.note);}catch{this.notice.set('Audio route detection is unavailable until native setup is complete.');}}
 clearSensitive(){this.notifications.set([]);this.sms.set([]);this.distance.set('');}
 /** Opens Google Maps to calculate actual routes. Never substitutes straight-line estimates for road distance. */
 openMaps(destination:string){const q=destination.trim();if(!q){this.notice.set('Tell me the destination first.');return;}
  const url='https://www.google.com/maps/dir/?api=1&destination='+encodeURIComponent(q)+'&travelmode=driving';
  window.open(url,'_blank','noopener,noreferrer');this.notice.set('Google Maps will calculate the live route and distance. Svara does not store your location.');}
}
