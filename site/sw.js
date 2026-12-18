const CACHE="goldtrader-shell-v6";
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

// Receive server-sent Web Push messages even when no app page is open.
self.addEventListener("push",event=>{
 let payload={title:"GoldTrader AI",body:"A new market update is available.",url:"./#signals",tag:"goldtrader-push"};
 try{if(event.data){const incoming=event.data.json();payload={...payload,...incoming}}}catch(_){if(event.data)payload.body=event.data.text()}
 event.waitUntil(self.registration.showNotification(payload.title||"GoldTrader AI",{
  body:payload.body||"A new XAUUSD update is available.",
  icon:"./assets/goldtrader-mark.svg",
  badge:"./assets/goldtrader-mark.svg",
  tag:payload.tag||"goldtrader-push",
  data:{url:payload.url||"./#signals"},
  renotify:true
 }));
});
self.addEventListener("notificationclick",event=>{
 event.notification.close();
 const target=new URL(event.notification.data?.url||"./#signals",self.registration.scope).href;
 event.waitUntil(clients.matchAll({type:"window",includeUncontrolled:true}).then(list=>{
  for(const client of list){if("focus"in client)return client.navigate(target).then(()=>client.focus())}
  return clients.openWindow(target);
 }));
});
