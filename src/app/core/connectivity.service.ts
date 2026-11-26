import { Injectable, signal } from '@angular/core';
/** Connectivity is advisory: navigator.onLine does not guarantee an Internet connection. */
@Injectable({providedIn:'root'})
export class ConnectivityService {
 readonly online=signal(typeof navigator==='undefined'?true:navigator.onLine);
 readonly status=signal('Checking connectivity…');
 readonly checking=signal(false);
 readonly connectionType=signal('unknown');
 readonly lastChecked=signal<string>('');
 constructor(){if(typeof window==='undefined')return;
  window.addEventListener('offline',()=>this.setOffline());
  window.addEventListener('online',()=>void this.check());
  if(!navigator.onLine)this.setOffline();else void this.check();
 }
 private setOffline(){this.online.set(false);this.connectionType.set('offline');this.status.set('Your device reports no network connection. Turn on Wi-Fi or mobile data. Local Svara features remain available.');}
 async check(){if(typeof navigator==='undefined')return;if(!navigator.onLine){this.setOffline();return;}
  this.checking.set(true);
  const connection=(navigator as Navigator & {connection?:{type?:string;effectiveType?:string}}).connection;
  this.connectionType.set(connection?.type||connection?.effectiveType||'unknown');
  const controller=new AbortController();const timeout=setTimeout(()=>controller.abort(),4500);
  try{const response=await fetch('https://www.gstatic.com/generate_204',{method:'GET',mode:'no-cors',cache:'no-store',signal:controller.signal});
   if(response.type!=='opaque'&&!response.ok)throw new Error('Connectivity probe failed');
   this.online.set(true);this.status.set('A network probe completed. Individual online services may still be unavailable.');
  }catch{this.online.set(false);this.status.set('Network interface is on, but internet access could not be verified. Check Wi-Fi or mobile data and retry. Offline features remain available.');}
  finally{clearTimeout(timeout);this.lastChecked.set(new Date().toISOString());this.checking.set(false);}
 }
}
