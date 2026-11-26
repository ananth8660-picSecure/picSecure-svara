/* App-shell caching only. No messages, coordinates, recordings, API responses, or auth data. */
const VERSION='svara-shell-v12';
// Only content-hashed build files (main-AB12CD34.js) are served from cache; anything else always comes from the network,
// so a changed file with the same name can never be stuck on an old copy.
const HASHED=/-[A-Z0-9]{8}\.(?:js|css)$/;
const SHELL=/*__PRECACHE__*/['/','/index.html','/assets/manifest.webmanifest','/assets/brand/svara-icon-192.png','/assets/brand/svara-emblem-96.webp','/assets/brand/svara-emblem-256.webp'];
self.addEventListener('install',event=>event.waitUntil(caches.open(VERSION).then(async cache=>{
  // Cache each asset separately so one optional failure does not break install.
  await Promise.allSettled(SHELL.map(url=>cache.add(url)));
  await self.skipWaiting();
})));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith('svara-shell-')&&key!==VERSION).map(key=>caches.delete(key)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',event=>{
 const request=event.request;if(request.method!=='GET')return;
 const url=new URL(request.url);
 if(url.origin!==self.location.origin||url.pathname.startsWith('/api/')||/auth|token|callback|message|recording|location/i.test(url.pathname))return;
 if(request.mode==='navigate'){
  event.respondWith(fetch(request).then(response=>response.ok?response:Promise.reject(new Error('Navigation unavailable'))).catch(async()=>await caches.match('/index.html')||Response.error()));return;
 }
 if(/\.(js|css)$/.test(url.pathname)&&!HASHED.test(url.pathname)){
  event.respondWith(fetch(request).catch(async()=>await caches.match(request)||Response.error()));return;
 }
 if(/\.(js|css|svg|png|woff2?|webmanifest)$/.test(url.pathname)){
  event.respondWith(caches.match(request).then(hit=>hit||fetch(request).then(response=>{
    if(response.ok&&response.type==='basic'){const copy=response.clone();event.waitUntil(caches.open(VERSION).then(cache=>cache.put(request,copy)));}
    return response;
  })));
 }
});
