// Offline cache for Bergen (TAB Prep).
// The cache name carries a hash of the app's files (set by tools/build.py), so every published change
// installs a fresh copy and the open app reloads itself onto it.
// The app shell (page, fonts, banners, GPX files) is cached on install under a name that changes with
// every update. Photos and videos go in a separate media cache named by a hash of the media alone, so
// an ordinary update downloads only the small shell. When some of the media changes, the files that are the same are copied
// from the old cache and only the rest are downloaded, and the old cache stays until the new one is complete. Map tiles go in a separate
// cache ("bhp-maps") when you view them or tap "Save for offline", and survive app updates.
const CACHE='bhp-__VER__', MAPS='bhp-maps', MEDIA='bhp-media-__MVER__';
const FILES=/*__FILES__*/[];
const MEDIAHASH=/*__MEDIA__*/{}; // file: sha1 of its contents
const MEDIAFILES=Object.keys(MEDIAHASH);
self.addEventListener('install',e=>{e.waitUntil(Promise.all([
  caches.open(CACHE).then(c=>c.addAll(FILES.map(f=>new Request(f,{cache:'reload'})))),
  fillMedia()
]).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(tidy().then(()=>self.clients.claim()))});
const isMedia=k=>k.startsWith('bhp-media-');
const hex=b=>Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,'0')).join('');
async function fillMedia(){
  const c=await caches.open(MEDIA),olds=await Promise.all((await caches.keys()).filter(k=>isMedia(k)&&k!==MEDIA).map(k=>caches.open(k)));
  const one=async f=>{
    if(await c.match(f))return;
    for(const o of olds){const r=await o.match(f);if(!r)continue;const b=await r.clone().arrayBuffer();if(hex(await crypto.subtle.digest('SHA-1',b))===MEDIAHASH[f]){await c.put(f,r);return}}
    await c.add(new Request(f,{cache:'reload'}));
  };
  for(let i=0;i<MEDIAFILES.length;i+=8)await Promise.allSettled(MEDIAFILES.slice(i,i+8).map(one));
}
// Old shells go at once. An old media cache goes only when every file is in the new one.
async function tidy(){
  const c=await caches.open(MEDIA),n=(await Promise.all(MEDIAFILES.map(f=>c.match(f)))).filter(Boolean).length,full=n===MEDIAFILES.length;
  await Promise.all((await caches.keys()).filter(k=>k!==CACHE&&k!==MAPS&&k!==MEDIA&&(full||!isMedia(k))).map(k=>caches.delete(k)));
}
// This version's own files first. An older copy of a photo or film is only used when there's no signal.
async function saved(req){for(const k of [CACHE,MEDIA,MAPS]){const r=await (await caches.open(k)).match(req,{ignoreSearch:true});if(r)return r}}
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET')return;
  const url=new URL(e.request.url);
  // Only this app's own files are cached. Spotify players and anything else from another site are left alone.
  if(url.origin!==self.location.origin)return;
  // A saved map that's out of date is fetched past the cache.
  if(e.request.cache==='reload')return;
  const isTile=url.pathname.includes('/maps/');
  // Safari asks for videos in byte ranges and won't play a full 200 reply, so answer ranges from the cache.
  const range=e.request.headers.get('range');
  if(range&&url.pathname.endsWith('.mp4')){e.respondWith(rangeReply(e.request,range));return}
  e.respondWith(saved(e.request).then(hit=>hit||fetch(e.request).then(res=>{
    if((res.ok&&res.status===200)||res.type==='opaque'){const copy=res.clone();caches.open(isTile?MAPS:/\/(video|img)\//.test(url.pathname)?MEDIA:CACHE).then(c=>c.put(e.request,copy))}
    return res}).catch(()=>isTile?new Response('',{status:404}):caches.match(e.request,{ignoreSearch:true}).then(old=>old||caches.match('index.html')))));
});
// The app asks how much is saved for use with no signal, and can ask for anything missing to be fetched
// again (an install on a weak signal can skip videos without saying so).
self.addEventListener('message',e=>{
  if(e.data!=='offline-status'&&e.data!=='offline-fill')return;
  e.waitUntil(offlineStatus(e.data==='offline-fill').then(r=>e.source&&e.source.postMessage(Object.assign({type:'offline-status'},r))));
});
async function offlineStatus(fill){
  const lists=[[await caches.open(CACHE),FILES],[await caches.open(MEDIA),MEDIAFILES]];
  const missing=async()=>{const out=[];for(const [c,fs] of lists)for(const f of fs)if(!await c.match(f,{ignoreSearch:true}))out.push([c,f]);return out};
  let miss=await missing();
  if(fill&&miss.length){
    for(let i=0;i<miss.length;i+=6)await Promise.allSettled(miss.slice(i,i+6).map(([c,f])=>c.add(new Request(f,{cache:'reload'}))));
    miss=await missing();if(!miss.length)await tidy();
  }
  return {total:FILES.length+MEDIAFILES.length,missing:miss.length};
}
// Tapping a session notification opens the app on Today.
self.addEventListener('notificationclick',e=>{e.notification.close();e.waitUntil(clients.matchAll({type:'window',includeUncontrolled:true}).then(cs=>cs.length?cs[0].focus():clients.openWindow('./#today')))});
async function rangeReply(req,range){
  let hit=await saved(req.url);
  if(!hit){try{return await fetch(req)}catch(err){hit=await caches.match(req.url,{ignoreSearch:true});if(!hit)return new Response('',{status:404})}}
  const buf=await hit.arrayBuffer(),m=/bytes=(\d*)-(\d*)/.exec(range)||[],size=buf.byteLength;
  let start=m[1]===''||m[1]===undefined?0:+m[1],end=m[2]?Math.min(+m[2],size-1):size-1;
  if(m[1]===''&&m[2]){start=size-(+m[2]);end=size-1}
  return new Response(buf.slice(start,end+1),{status:206,headers:{'Content-Type':'video/mp4','Content-Range':`bytes ${start}-${end}/${size}`,'Content-Length':String(end-start+1),'Accept-Ranges':'bytes'}});
}
