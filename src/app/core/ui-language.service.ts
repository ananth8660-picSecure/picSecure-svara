import {Injectable,signal,effect,computed} from '@angular/core';
import {TEXT,UiLang} from './trust-i18n';
import {UI_TEXT,UI_LOCALE} from './ui-text';
@Injectable({providedIn:'root'}) export class UiLanguageService {
 readonly language=signal<UiLang>(this.read());
 readonly content=()=>TEXT[this.language()];
 /** Interface text for the app chrome and feature screens. */
 readonly ui=computed(()=>UI_TEXT[this.language()]);
 readonly locale=computed(()=>UI_LOCALE[this.language()]);
 constructor(){effect(()=>{const lang=this.language();try{localStorage.setItem('svara:ui-language',lang);}catch{}if(typeof document!=='undefined')document.documentElement.lang=lang;});}
 private read():UiLang {try{const v=localStorage.getItem('svara:ui-language');return v==='te'||v==='hi'?v:'en';}catch{return 'en';}}
 set(v:string){if(v==='en'||v==='te'||v==='hi')this.language.set(v);}
}
