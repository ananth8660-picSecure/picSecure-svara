import { isDevMode } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { provideRouter, TitleStrategy, withInMemoryScrolling } from '@angular/router';
import { AppComponent } from './app/app.component';
import { routes } from './app/app.routes';
import { SvaraTitleStrategy } from './app/core/title.strategy';
bootstrapApplication(AppComponent, { providers: [provideRouter(routes, withInMemoryScrolling({scrollPositionRestoration:'top'})), { provide: TitleStrategy, useClass: SvaraTitleStrategy }] }).catch(console.error);

// Offline app shell only for real builds. During `npm start` (dev server) file names are not hashed, so a worker left
// from an earlier session would keep serving old code: remove it and its caches instead.
if(typeof window!=='undefined'&&'serviceWorker' in navigator&&location.protocol!=='file:'){
 if(isDevMode()){void navigator.serviceWorker.getRegistrations().then(rs=>Promise.all(rs.map(r=>r.unregister()))).catch(()=>{});void caches?.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith('svara-shell-')).map(k=>caches.delete(k)))).catch(()=>{});}
 else window.addEventListener('load',()=>navigator.serviceWorker.register('/sw.js').catch(()=>{}));
}
