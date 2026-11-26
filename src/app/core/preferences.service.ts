import { Injectable, signal, effect, inject } from '@angular/core';
import { SvaraCoreService } from './svara-core.service';
export type Theme = 'dark'|'light'|'system';
export interface HistoryEntry { time:string; command:string; reply:string; /** epoch ms; absent on entries saved before v5.8 */ at?:number }
const HISTORY_RECORD='app.history';
@Injectable({providedIn:'root'}) export class PreferencesService {
 private core=inject(SvaraCoreService);
 private load<T>(key:string, fallback:T):T {try {const v=localStorage.getItem('svara:'+key);return v?JSON.parse(v) as T:fallback;}catch{return fallback;}}
 private store(key:string,value:unknown){try{localStorage.setItem('svara:'+key,JSON.stringify(value));}catch{/* storage unavailable: keep in memory */}}
 readonly theme=signal<Theme>(this.load('theme','dark'));readonly language=signal(this.load('language','English'));readonly speakReplies=signal(this.load('speakReplies',true));
 /** General questions looked up on Wikipedia (topic words only, HTTPS). */
 readonly onlineAnswers=signal(this.load('onlineAnswers',true));
 /** Optional town for local answers (today's panchangam, weather, prices); sent with such questions only. */
 readonly homeTown=signal<string>(this.load('homeTown',''));
 /** With Voice ID set up: only the owner's voice is obeyed (every command and "Hey Svara"). Off, or no Voice ID: anyone's voice. */
 readonly ownerVoiceOnly=signal<boolean>(this.load('ownerVoiceOnly',true));
 /** How fast Svara speaks: slow by default (clearer for Telugu/Hindi and for anyone not used to the voice). */
 readonly speechRate=signal<'slow'|'normal'|'fast'>(['slow','normal','fast'].includes(this.load('speechRate','slow'))?this.load('speechRate','slow'):'slow');
 /** Opt-in only: command history is never kept unless the user turns this on. */
 readonly saveHistory=signal<boolean>(this.load('saveHistory',false));
 readonly onboarded=signal<boolean>(this.load('onboarded',false));
 /** Command history lives in the owner's encrypted vault (AES-256-GCM), never in plain localStorage. */
 readonly history=signal<HistoryEntry[]>([]);
 readonly historyLoaded=signal(false);
 private writes:Promise<unknown>=Promise.resolve();
 constructor(){effect(()=>this.store('theme',this.theme()));effect(()=>this.store('language',this.language()));effect(()=>this.store('speakReplies',this.speakReplies()));effect(()=>this.store('speechRate',this.speechRate()));effect(()=>this.store('onlineAnswers',this.onlineAnswers()));effect(()=>this.store('homeTown',this.homeTown()));effect(()=>this.store('ownerVoiceOnly',this.ownerVoiceOnly()));effect(()=>this.store('saveHistory',this.saveHistory()));effect(()=>this.store('onboarded',this.onboarded()));
  effect(()=>{const items=this.history();if(!this.historyLoaded())return;this.writes=this.writes.then(async()=>(await this.core.vault()).set(HISTORY_RECORD,items)).catch(()=>undefined);});
  this.historyReady=this.loadHistory();}
 private historyReady:Promise<void>=Promise.resolve();
 whenHistoryLoaded(){return this.historyReady;}
 /** Restore from a backup: merged with what is here, newest first, saved encrypted. */
 async replaceHistory(items:HistoryEntry[]){await this.historyReady;const clean=items.filter(i=>i&&typeof i.command==='string'&&typeof i.reply==='string').map(i=>({time:String(i.time??''),at:Number(i.at)||0,command:i.command.slice(0,500),reply:i.reply.slice(0,2000)}));
  const all=[...clean,...this.history()].sort((a,b)=>(b.at||0)-(a.at||0));const seen=new Set<string>();this.history.set(all.filter(i=>{const k=i.at+'|'+i.command;if(seen.has(k))return false;seen.add(k);return true;}).slice(0,80));
  await this.core.vault().then(v=>v.set(HISTORY_RECORD,this.history()));}
 /** Loads encrypted history; moves any plain history left by older versions into the vault, then deletes the plain copy. */
 private async loadHistory(){
  let legacy:HistoryEntry[]=[];
  try{const raw=localStorage.getItem('svara:history');if(raw)legacy=JSON.parse(raw) as HistoryEntry[];}catch{legacy=[];}
  try{const vault=await this.core.vault();const stored=(await vault.get<HistoryEntry[]>(HISTORY_RECORD))??[];
   const merged=legacy.length?[...this.history(),...stored,...legacy].slice(0,80):[...this.history(),...stored].slice(0,80);
   if(legacy.length){await vault.set(HISTORY_RECORD,merged);try{localStorage.removeItem('svara:history');}catch{/* ignore */}}
   this.history.set(merged);}
  catch{this.history.set([...this.history(),...legacy].slice(0,80));}
  finally{this.historyLoaded.set(true);}}
 addHistory(command:string,reply:string){if(!this.saveHistory())return;this.history.update(items=>[{time:new Date().toLocaleString(),at:Date.now(),command,reply},...items].slice(0,80));}
 clearHistory(){this.history.set([]);}
}
