import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { svaraAndroid } from '../core/android-bridge';
import { DeviceCapabilitiesService } from '../core/device-capabilities.service';
import { VoiceService } from '../core/voice.service';
import { UiLanguageService } from '../core/ui-language.service';
import { IconComponent } from '../shared/icon.component';
import { tap } from '../shared/haptics';

const CallBridge = svaraAndroid<{
 getCallControlStatus():Promise<{isDefaultDialer:boolean;incomingCallControlAvailable:boolean}>;
 openDefaultDialerSettings():Promise<{opened:boolean;changedRole:boolean}>;
}>();

/** Permission-first hub for notifications, calls and audio output. Nothing shown here is persisted. */
/** This screen's own text (kept out of the start-up bundle). */
const NOTIF_TEXT = {
  callsBody: { en: 'Say “call Amma” or “call 98…” — that works now, no setup. Making Svara the default phone app is optional: only needed to answer or decline calls by voice.', te: '“అమ్మకి కాల్ చేయి” లేదా “98… కి కాల్ చేయి” అనండి — ఇది ఇప్పుడే పనిచేస్తుంది, సెటప్ అవసరం లేదు. స్వరను డిఫాల్ట్ ఫోన్ యాప్ చేయడం ఐచ్ఛికం: వాయిస్‌తో కాల్ ఎత్తడానికి/కట్ చేయడానికి మాత్రమే.', hi: '“अम्मा को कॉल करो” या “98… पर कॉल करो” कहें — यह अभी चलता है, कोई सेटअप नहीं. स्वरा को डिफ़ॉल्ट फ़ोन ऐप बनाना वैकल्पिक है: सिर्फ़ आवाज़ से कॉल उठाने/काटने के लिए.' },
  notifAccessBody: { en: 'Lets Svara read your current notifications aloud. Older chats cannot be read, and nothing is saved.', te: 'ప్రస్తుత నోటిఫికేషన్లను స్వర చదివి వినిపిస్తుంది. పాత చాట్‌లు చదవలేదు, ఏదీ సేవ్ కాదు.', hi: 'स्वरा आपके मौजूदा नोटिफ़िकेशन पढ़कर सुनाता है. पुरानी चैट नहीं पढ़ी जा सकतीं और कुछ भी सेव नहीं होता.' },
  messagesSubtitle: { en: 'Hear notifications and manage calls — only with your permission.', te: 'మీ అనుమతితోనే నోటిఫికేషన్లు వినండి, కాల్స్ నిర్వహించండి.', hi: 'सिर्फ़ आपकी अनुमति से नोटिफ़िकेशन सुनें और कॉल संभालें.' },
  callsNotDefault: { en: 'Answering by voice is off (optional)', te: 'వాయిస్‌తో కాల్ ఎత్తడం ఆఫ్‌లో ఉంది (ఐచ్ఛికం)', hi: 'आवाज़ से कॉल उठाना बंद है (वैकल्पिक)' },
  audioBody: { en: 'Check where Svara’s voice will play.', te: 'స్వర గొంతు ఎక్కడ వినిపిస్తుందో చూడండి.', hi: 'देखें कि स्वरा की आवाज़ कहाँ सुनाई देगी.' },
  showNotifications: { en: 'Show current notifications', te: 'ప్రస్తుత నోటిఫికేషన్లు చూపించు', hi: 'मौजूदा नोटिफ़िकेशन दिखाएँ' },
  callsDefault: { en: 'Svara is your default phone app', te: 'స్వర మీ డిఫాల్ట్ ఫోన్ యాప్', hi: 'स्वरा आपका डिफ़ॉल्ट फ़ोन ऐप है' },
  callsChoose: { en: 'Turn on answering by voice', te: 'వాయిస్‌తో కాల్ ఎత్తడం ఆన్ చేయండి', hi: 'आवाज़ से कॉल उठाना चालू करें' },
  clearFromScreen: { en: 'Clear from screen', te: 'స్క్రీన్ నుండి తొలగించు', hi: 'स्क्रीन से हटाएँ' },
  audioCheck: { en: 'Check audio output', te: 'ఆడియో అవుట్‌పుట్ చూడండి', hi: 'ऑडियो आउटपुट जाँचें' },
  statusNotInBuild: { en: 'Not in this install', te: 'ఈ ఇన్‌స్టాల్‌లో లేదు', hi: 'इस इंस्टॉल में नहीं' },
  notifNotInBuild: { en: 'This copy of Svara was installed from a shared file, and Android blocks notification reading for such installs. The Play Store version (or a USB install) has it.', te: 'ఈ స్వర షేర్ చేసిన ఫైల్ నుండి ఇన్‌స్టాల్ అయింది; అలాంటి ఇన్‌స్టాల్‌లకు Android నోటిఫికేషన్లు చదవడాన్ని అడ్డుకుంటుంది. Play Store వెర్షన్‌లో (లేదా USB ఇన్‌స్టాల్‌లో) ఇది ఉంటుంది.', hi: 'यह स्वरा शेयर की गई फ़ाइल से इंस्टॉल हुआ है, और ऐसे इंस्टॉल के लिए Android नोटिफ़िकेशन पढ़ना रोकता है. Play Store वर्ज़न (या USB इंस्टॉल) में यह मिलता है.' },
  notifRestricted: { en: 'Svara greyed out in the list? Open App info → ⋮ (top right) → Allow restricted settings, then grant access again.', te: 'లిస్ట్‌లో స్వర బూడిద రంగులో ఉందా? App info → ⋮ (పై కుడి) → Allow restricted settings నొక్కి, మళ్లీ అనుమతి ఇవ్వండి.', hi: 'लिस्ट में स्वरा धूसर दिख रहा है? App info → ⋮ (ऊपर दाएँ) → Allow restricted settings दबाएँ, फिर दोबारा अनुमति दें.' },
  openAppInfo: { en: 'Open App info', te: 'App info తెరవండి', hi: 'App info खोलें' },
} as const;

@Component({standalone:true,imports:[IconComponent],template:`
<section class="screen">
 <header class="screen-header"><h1>{{t().messagesTitle}}</h1><p>{{nt().messagesSubtitle}}</p></header>

 <section class="card">
  <div class="card-title"><span class="tile-icon"><svara-icon name="bell"/></span><div><h2>{{t().notifAccessTitle}}</h2><span class="status-pill" [class.ok]="notifAllowed()===true" [class.warn]="notifAllowed()===false">{{!native?t().statusAndroidOnly:inBuild()===false?nt().statusNotInBuild:notifAllowed()?t().statusAllowed:t().statusNotAllowed}}</span><p>{{inBuild()===false?nt().notifNotInBuild:nt().notifAccessBody}}</p>@if(inBuild()!==false&&notifAllowed()===false){<p class="muted small">{{nt().notifRestricted}}</p>}</div></div>
  @if(native&&inBuild()!==false){<div class="button-row">
   @if(notifAllowed()===false){<button class="primary-button" type="button" (click)="grant()">{{t().grantAccess}}</button><button class="secondary-button" type="button" (click)="appInfo()">{{nt().openAppInfo}}</button>}
   <button class="secondary-button" type="button" (click)="show()">{{nt().showNotifications}}</button>
  </div>}
  @if(device.notice()){<p class="muted small" role="status">{{device.notice()}}</p>}
  @if(shown()){
   <ul class="list">@for(n of device.notifications();track $index){
    <li class="list-row"><div class="row-main"><strong>{{n.app}} · {{n.title}}</strong><span>{{n.text}}</span></div>
     <button class="icon-button" type="button" (click)="voice.speak(n.title+'. '+n.text)" [attr.aria-label]="t().readAloud"><svara-icon name="volume" [size]="20"/></button></li>
   }@empty{<li class="empty-inline">{{t().noNotifications}}</li>}</ul>
   @if(device.notifications().length){<button class="text-button" type="button" (click)="clear()">{{nt().clearFromScreen}}</button>}
  }
 </section>

 <section class="card">
  <div class="card-title"><span class="tile-icon"><svara-icon name="phone"/></span><div><h2>{{t().callsTitle}}</h2><span class="status-pill" [class.ok]="isDefault()===true">{{!native?t().statusAndroidOnly:isDefault()?t().statusAllowed:t().statusOptional}}</span><p>{{nt().callsBody}}</p></div></div>
  @if(native){
   <p class="muted small">{{isDefault()?nt().callsDefault:nt().callsNotDefault}}</p>
   @if(!isDefault()){<div class="button-row"><button class="secondary-button" type="button" (click)="chooseDialer()">{{nt().callsChoose}}</button></div>}
  }
 </section>

 <section class="card">
  <div class="card-title"><span class="tile-icon"><svara-icon name="headphones"/></span><div><h2>{{t().audioTitle}}</h2><p>{{nt().audioBody}}</p></div></div>
  <div class="button-row"><button class="secondary-button" type="button" (click)="device.checkAudioRoute()">{{nt().audioCheck}}</button></div>
 </section>
</section>`})
export class MessagesComponent implements OnInit, OnDestroy {
 readonly device=inject(DeviceCapabilitiesService);readonly voice=inject(VoiceService);private readonly ui=inject(UiLanguageService);readonly t=this.ui.ui;
 readonly nt=computed(()=>{const l=this.ui.language();return Object.fromEntries(Object.entries(NOTIF_TEXT).map(([k,v])=>[k,v[l]])) as Record<keyof typeof NOTIF_TEXT,string>;});
 readonly native=Capacitor.getPlatform()==='android';
 readonly notifAllowed=signal<boolean|null>(null);readonly inBuild=signal<boolean|null>(null);readonly isDefault=signal<boolean|null>(null);readonly shown=signal(false);
 private onResume=()=>{if(document.visibilityState==='visible')void this.refresh();};
 ngOnInit(){this.device.clearSensitive();this.device.notice.set('');void this.refresh();document.addEventListener('visibilitychange',this.onResume);}
 /** Re-read status when the user returns from Android Settings. */
 async refresh(){if(!this.native)return;
  try{const p=await this.device.status();this.notifAllowed.set(p?p.notificationListener:null);this.inBuild.set(p?.notificationInBuild??null);}catch{this.notifAllowed.set(null);}
  try{const c=await CallBridge.getCallControlStatus();this.isDefault.set(c.isDefaultDialer);}catch{this.isDefault.set(null);}}
 async grant(){tap();await this.device.settings('notifications');}
 /** Android 13+: a sideloaded app's notification access stays greyed until "Allow restricted settings" in App info. */
 async appInfo(){tap();await this.device.settings('app');}
 async show(){tap();this.shown.set(true);await this.device.readNotifications();await this.refresh();}
 clear(){this.device.clearSensitive();this.shown.set(false);}
 async chooseDialer(){tap();try{await CallBridge.openDefaultDialerSettings();}catch{this.device.notice.set('Could not open Android default-app settings.');}}
 ngOnDestroy(){document.removeEventListener('visibilitychange',this.onResume);this.device.clearSensitive();}
}
