const cacheName = 'superstar-passing-2.0.1';
const launch = './Superstar-3D-2.0.html';
const files = [launch, './manifest.webmanifest', '../icon-192.png', '../icon-512.png', '../apple-touch-icon.png'];
self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(store => store.addAll(files)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(self.clients.claim());
});
self.addEventListener('fetch', event => {
  if(event.request.method !== 'GET' || new URL(event.request.url).origin !== self.location.origin)return;
  event.respondWith((async()=>{
    const store=await caches.open(cacheName);
    const hit=await store.match(event.request,{ignoreSearch:true});
    if(hit)return hit;
    try{return await fetch(event.request);}
    catch(error){if(event.request.mode==='navigate')return await store.match(launch);throw error;}
  })());
});
