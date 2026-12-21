// Offline cache for Bergen (Hills & BACs prep).
// The cache name carries a hash of the app's files (set by tools/build.py), so every published change
// installs a fresh copy and the open app reloads itself onto it.
// The app shell (page, fonts, banners, GPX files) is cached on install under a name that changes with
// every update. Photos and videos go in a separate media cache named by a hash of the media alone, so
// an ordinary update downloads only the small shell and the media is fetched again only when it changes. Map tiles go in a separate
// cache ("bhp-maps") when you view them or tap "Save for offline", and survive app updates.
const CACHE='bhp-__VER__', MAPS='bhp-maps', MEDIA='bhp-media-__MVER__';
const FILES=/*__FILES__*/[];
const MEDIAFILES=/*__MEDIA__*/[];
self.addEventListener('install',e=>{e.waitUntil(Promise.all([
  caches.open(CACHE).then(c=>c.addAll(FILES.map(f=>new Request(f,{cache:'reload'})))),
  caches.open(MEDIA).then(c=>Promise.allSettled(MEDIAFILES.map(f=>c.match(f).then(hit=>hit||c.add(new Request(f,{cache:'reload'}))))))
]).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==CACHE&&k!==MAPS&&k!==MEDIA).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET')return;
  const url=new URL(e.request.url);
  // Only this app's own files are cached. Spotify players and anything else from another site are left alone.
  if(url.origin!==self.location.origin)return;
  const isTile=url.pathname.includes('/maps/');
  // Safari asks for videos in byte ranges and won't play a full 200 reply, so answer ranges from the cache.
  const range=e.request.headers.get('range');
  if(range&&url.pathname.endsWith('.mp4')){e.respondWith(rangeReply(e.request,range));return}
  e.respondWith(caches.match(e.request,{ignoreSearch:true}).then(hit=>hit||fetch(e.request).then(res=>{
    if((res.ok&&res.status===200)||res.type==='opaque'){const copy=res.clone();caches.open(isTile?MAPS:/\/(video|img)\//.test(url.pathname)?MEDIA:CACHE).then(c=>c.put(e.request,copy))}
    return res}).catch(()=>isTile?new Response('',{status:404}):caches.match('index.html'))));
});
// Tapping a session notification opens the app on Today.
self.addEventListener('notificationclick',e=>{e.notification.close();e.waitUntil(clients.matchAll({type:'window',includeUncontrolled:true}).then(cs=>cs.length?cs[0].focus():clients.openWindow('./#today')))});
async function rangeReply(req,range){
  let hit=await caches.match(req.url,{ignoreSearch:true});
  if(!hit){try{return await fetch(req)}catch(err){return new Response('',{status:404})}}
  const buf=await hit.arrayBuffer(),m=/bytes=(\d*)-(\d*)/.exec(range)||[],size=buf.byteLength;
  let start=m[1]===''||m[1]===undefined?0:+m[1],end=m[2]?Math.min(+m[2],size-1):size-1;
  if(m[1]===''&&m[2]){start=size-(+m[2]);end=size-1}
  return new Response(buf.slice(start,end+1),{status:206,headers:{'Content-Type':'video/mp4','Content-Range':`bytes ${start}-${end}/${size}`,'Content-Length':String(end-start+1),'Accept-Ranges':'bytes'}});
}
