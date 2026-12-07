const CACHE="superstar-root-5.4-defending-rosters", LAUNCH="./index.html", FILES=["./index.html","./match-3.0.html","./match-3.1.html","./match-3.2.html","./match-3.2.1.html","./match-3.3.html","./match-3.4.html","./match-3.5.html","./match-3.6.html","./match-3.7.html","./match-3.8.html","./match-3.9.html","./match-3.10.html","./match-4.0.html","./match-4.1.html","./match-4.2.html","./match-4.3.html","./match-4.4.html","./match-4.5.html","./match-4.6.html","./match-4.7.html","./match-4.7.1.html","./match-4.8.html","./match-4.9.html","./match-5.0.html","./match-5.1.html","./match-5.2.html","./match-5.3.html","./match-5.4.html", "./manifest.webmanifest", "./apple-touch-icon.png", "./icon-192.png", "./icon-512.png"];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',e=>{
 if(e.request.method!=='GET'||new URL(e.request.url).origin!==self.location.origin)return;
 e.respondWith((async()=>{const c=await caches.open(CACHE);
 if(e.request.mode==='navigate'){try{const r=await fetch(e.request,{cache:'no-store'});if(r.ok)await c.put(e.request,r.clone());return r;}catch{return await c.match(e.request,{ignoreSearch:true})||await c.match(LAUNCH)||new Response('Offline',{status:503});}}
 const hit=await c.match(e.request);if(hit)return hit;return fetch(e.request);
 })());
});
