import { Component, DestroyRef, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { UiLanguageService } from '../core/ui-language.service';
import { IconComponent } from '../shared/icon.component';
import { ConfirmService } from '../shared/confirm.service';
import { tap } from '../shared/haptics';
import { SecureRecordingsService, type RecordingMeta } from '../core/secure-recordings.service';
import type { UiText } from '../core/ui-text';

type Rec = RecordingMeta;
const mmss = (ms: number) => { const s = Math.max(0, Math.round(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

/** Recorder + library in one place. Audio and names are AES-256-GCM encrypted on this device; nothing is uploaded. */
@Component({standalone:true,imports:[DatePipe,IconComponent],template:`
<section class="screen">
 <header class="screen-header"><h1>{{t().recordingsTitle}}</h1><p>{{t().recordingsSubtitle}}</p></header>

 <section class="card recorder" [class.live]="recording()">
  <div class="rec-dot" aria-hidden="true"></div>
  <div class="rec-time" aria-live="off">{{elapsedLabel()}}</div>
  <p class="muted small" role="status">{{statusText()}}</p>
  <button class="mic-button rec" type="button" (click)="toggleRecord()" [attr.aria-label]="recording()?t().stopSave:t().record" [attr.aria-pressed]="recording()">
   <svara-icon [name]="recording()?'stop':'mic'" [size]="28" [stroke]="2.1"/></button>
  <span class="rec-label">{{recording()?t().stopSave:t().record}}</span>
 </section>

 <ul class="list card flush" [attr.aria-label]="t().recordingsTitle">
 @for(rec of recordings();track rec.id){
  <li class="list-row" [class.playing]="playingId()===rec.id">
   <button class="play-button" type="button" (click)="togglePlay(rec.id)" [attr.aria-label]="playingId()===rec.id&&!paused()?t().pause:t().play"><svara-icon [name]="playingId()===rec.id&&!paused()?'pause':'play'" [size]="18"/></button>
   @if(editingId()===rec.id){
    <form class="rename-form" (submit)="$event.preventDefault();saveName(rec.id)"><label class="sr-only" [attr.for]="'name-'+rec.id">{{t().nameLabel}}</label>
     <input [id]="'name-'+rec.id" [value]="draftName()" (input)="draftName.set($any($event.target).value)" maxlength="60" autocomplete="off"/>
     <button class="icon-button" type="submit" [attr.aria-label]="t().save"><svara-icon name="check" [size]="20"/></button>
     <button class="icon-button" type="button" (click)="editingId.set(null)" [attr.aria-label]="t().cancel"><svara-icon name="close" [size]="20"/></button></form>
   } @else {
    <div class="row-main"><strong>{{rec.name}}</strong><span>{{rec.createdAt|date:'d MMM, h:mm a':undefined:locale()}}@if(rec.durationMs){ · {{duration(rec.durationMs)}}}</span>
     @if(playingId()===rec.id){<div class="progress" role="progressbar" aria-valuemin="0" aria-valuemax="100" [attr.aria-valuenow]="progress()"><i [style.width.%]="progress()"></i></div>}</div>
    <div class="row-actions">
     <button class="icon-button" type="button" (click)="startRename(rec)" [attr.aria-label]="t().rename"><svara-icon name="pencil" [size]="18"/></button>
     <button class="icon-button" type="button" (click)="share(rec)" [attr.aria-label]="t().share"><svara-icon name="share" [size]="18"/></button>
     <button class="icon-button" type="button" (click)="deleteRecording(rec.id)" [attr.aria-label]="t().delete"><svara-icon name="trash" [size]="18"/></button>
    </div>
   }
  </li>
 }@empty{
  <li class="empty-state"><span class="empty-icon"><svara-icon name="recordings" [size]="32"/></span><h2>{{t().noRecordings}}</h2><p>{{t().noRecordingsHint}}</p></li>
 }
 </ul>
</section>`})
export class RecordingsComponent implements OnInit, OnDestroy {
 private lang=inject(UiLanguageService);private store=inject(SecureRecordingsService);private confirm=inject(ConfirmService);private destroyRef=inject(DestroyRef);
 readonly t=this.lang.ui;readonly locale=this.lang.locale;
 readonly recording=signal(false);readonly recordings=signal<Rec[]>([]);readonly status=signal<keyof UiText|''>('');
 readonly elapsed=signal(0);readonly playingId=signal<string|null>(null);readonly paused=signal(false);readonly progress=signal(0);
 readonly editingId=signal<string|null>(null);readonly draftName=signal('');
 readonly elapsedLabel=computed(()=>mmss(this.elapsed()));
 readonly statusText=computed(()=>{const s=this.status();return s?this.t()[s]:(this.recording()?this.t().recordingNow:'');});
 private recorder?:MediaRecorder;private stream?:MediaStream;private chunks:Blob[]=[];private playback?:HTMLAudioElement;private audioUrl?:string;
 private startedAt=0;private ticker?:ReturnType<typeof setInterval>;private shuttingDown=false;
 ngOnInit(){void this.loadRecordings();this.destroyRef.onDestroy(()=>this.shuttingDown=true);}
 duration(ms:number){return mmss(ms);}
 async toggleRecord(){tap();
  if(this.recording()){this.recorder?.stop();this.recording.set(false);this.stream?.getTracks().forEach(t=>t.stop());clearInterval(this.ticker);return;}
  this.status.set('');
  if(!navigator.mediaDevices?.getUserMedia||typeof MediaRecorder==='undefined'){this.status.set('recUnsupported');return;}
  try{this.stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true}});}
  catch{this.status.set('recDenied');return;}
  this.chunks=[];const r=new MediaRecorder(this.stream);this.recorder=r;
  r.ondataavailable=e=>{if(e.data.size)this.chunks.push(e.data);};
  r.onstop=async()=>{if(this.shuttingDown)return;const durationMs=Date.now()-this.startedAt;
   try{const blob=new Blob(this.chunks,{type:r.mimeType||'audio/webm'});this.chunks=[];
    await this.store.add(blob,{name:this.t().voiceNote+' '+(this.recordings().length+1),createdAt:Date.now(),durationMs});
    this.status.set('recSaved');void this.loadRecordings();}
   catch{this.status.set('recSaveFailed');}};
  r.start();this.startedAt=Date.now();this.elapsed.set(0);this.recording.set(true);
  this.ticker=setInterval(()=>this.elapsed.set(Date.now()-this.startedAt),250);
 }
 async loadRecordings(){try{this.recordings.set(await this.store.list());}catch{this.status.set('recStorageFailed');}}
 private async getBlob(id:string):Promise<{blob:Blob;name:string}|null>{const item=await this.store.audio(id);if(!item){this.status.set('recNotFound');return null;}return {blob:item.blob,name:item.meta.name};}
 /** One shared player: starting another recording stops the current one. */
 async togglePlay(id:string){tap();
  if(this.playingId()===id&&this.playback){if(this.playback.paused){void this.playback.play().catch(()=>this.status.set('recPlayFailed'));this.paused.set(false);}else{this.playback.pause();this.paused.set(true);}return;}
  this.stopPlayback();
  try{const item=await this.getBlob(id);if(!item)return;this.audioUrl=URL.createObjectURL(item.blob);const a=new Audio(this.audioUrl);this.playback=a;this.playingId.set(id);this.paused.set(false);this.progress.set(0);
   a.ontimeupdate=()=>{if(a.duration&&Number.isFinite(a.duration))this.progress.set(Math.round(a.currentTime/a.duration*100));};
   a.onended=()=>this.stopPlayback();
   void a.play().catch(()=>{this.status.set('recPlayFailed');this.stopPlayback();});}
  catch{this.status.set('recStorageFailed');}}
 private stopPlayback(){this.playback?.pause();this.playback=undefined;if(this.audioUrl)URL.revokeObjectURL(this.audioUrl);this.audioUrl=undefined;this.playingId.set(null);this.paused.set(false);this.progress.set(0);}
 startRename(rec:Rec){this.editingId.set(rec.id);this.draftName.set(rec.name);}
 async saveName(id:string){const name=this.draftName().trim().slice(0,60);if(!name){this.editingId.set(null);return;}
  try{await this.store.rename(id,name);this.editingId.set(null);await this.loadRecordings();}catch{this.status.set('recSaveFailed');}}
 async share(rec:Rec){tap();try{const item=await this.getBlob(rec.id);if(!item)return;
  const ext=item.blob.type.includes('mp4')?'m4a':item.blob.type.includes('ogg')?'ogg':'webm';const file=new File([item.blob],`${item.name}.${ext}`,{type:item.blob.type||'audio/webm'});
  const nav=navigator as Navigator&{canShare?:(d:ShareData)=>boolean};
  if(nav.share&&nav.canShare?.({files:[file]})){await nav.share({files:[file],title:item.name});return;}
  const url=URL.createObjectURL(file);const a=document.createElement('a');a.href=url;a.download=file.name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);this.status.set('shareFallback');}
  catch(e){if((e as DOMException)?.name!=='AbortError')this.status.set('recPlayFailed');}}
 async deleteRecording(id:string){
  const ok=await this.confirm.ask({title:this.t().deleteRecordingQ,message:this.t().deleteRecordingMsg,confirmLabel:this.t().delete,cancelLabel:this.t().cancel,danger:true});
  if(!ok)return;tap(12);if(this.playingId()===id)this.stopPlayback();
  try{await this.store.remove(id);await this.loadRecordings();}catch{this.status.set('recDeleteFailed');}}
 ngOnDestroy(){this.shuttingDown=true;clearInterval(this.ticker);if(this.recording())this.recorder?.stop();this.stream?.getTracks().forEach(t=>t.stop());this.stopPlayback();}
}
