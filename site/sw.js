const CACHE="goldtrader-shell-v3";
const BASE="/GoldTrader-AI/";
const FILES=[BASE,BASE+"index.html",BASE+"styles.css",BASE+"app.js",BASE+"manifest.json",BASE+"assets/goldtrader-mark.svg"];
self.addEventListener("install",event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(FILES)).then(()=>self.skipWaiting())));
self.addEventListener("activate",event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith("goldtrader-shell-")&&key!==CACHE).map(key=>caches.delete(key)))).then(()=>self.clients.claim())));
self.addEventListener("fetch",event=>{
 const request=event.request,url=new URL(request.url);
 if(url.origin!==self.location.origin||request.method!=="GET")return;
 const shellFiles=[BASE,BASE+"index.html",BASE+"styles.css",BASE+"app.js",BASE+"manifest.json"];
 if(shellFiles.includes(url.pathname)){
  event.respondWith(fetch(request,{cache:"no-store"}).then(response=>{if(response.ok){const copy=response.clone();caches.open(CACHE).then(cache=>cache.put(request,copy));}return response;}).catch(()=>caches.match(request).then(cached=>cached||caches.match(BASE+"index.html"))));
  return;
 }
 event.respondWith(caches.match(request).then(cached=>cached||fetch(request).then(response=>{if(response.ok){const copy=response.clone();caches.open(CACHE).then(cache=>cache.put(request,copy));}return response;})));
});
