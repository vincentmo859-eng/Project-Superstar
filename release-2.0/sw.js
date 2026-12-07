const CACHE="superstar-release-4.8-precision-passing", LAUNCH="./Superstar-3D-2.0.html", FILES=["./Superstar-3D-2.0.html", "./manifest.webmanifest", "../apple-touch-icon.png", "../icon-192.png", "../icon-512.png"];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',e=>{
 if(e.request.method!=='GET'||new URL(e.request.url).origin!==self.location.origin)return;
 e.respondWith((async()=>{const c=await caches.open(CACHE);
 if(e.request.mode==='navigate'){try{const r=await fetch(e.request,{cache:'no-store'});if(r.ok)await c.put(e.request,r.clone());return r;}catch{return await c.match(e.request,{ignoreSearch:true})||await c.match(LAUNCH)||new Response('Offline',{status:503});}}
 const hit=await c.match(e.request);if(hit)return hit;return fetch(e.request);
 })());
});
