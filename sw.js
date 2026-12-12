// Service worker versi HP: simpan file app supaya cepat & tetap bisa dibuka tanpa sinyal
// (data terakhir yang pernah diambil).
const C='auto-order-hp';
self.addEventListener('install',e=>self.skipWaiting());
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);
  if(e.request.method!=='GET'||u.origin!==location.origin)return;
  // jaringan dulu, kalau gagal pakai simpanan
  e.respondWith(fetch(e.request).then(r=>{
    if(r.ok){const k=r.clone();caches.open(C).then(c=>c.put(e.request,k))}
    return r;
  }).catch(()=>caches.match(e.request,{ignoreSearch:false})));
});
