// Offline cache for the BACs & Hills Training Plan.
// The app shell, photos, videos and GPX files are cached on install. Map tiles go in a separate
// cache ("bhp-maps") when you view them or tap "Save for offline", and survive app updates.
const CACHE='bhp-v4', MAPS='bhp-maps';
const FILES=["./", "index.html", "manifest.webmanifest", "icon-192.png", "icon-512.png", "lib/leaflet.js", "lib/leaflet.css", "img/back_ext_0.jpg", "img/back_ext_1.jpg", "img/back_squat_0.jpg", "img/back_squat_1.jpg", "img/band_walk_0.jpg", "img/band_walk_1.jpg", "img/bench_0.jpg", "img/bench_1.jpg", "img/bent_row_0.jpg", "img/bent_row_1.jpg", "img/box_jump_0.jpg", "img/box_jump_1.jpg", "img/calf_0.jpg", "img/calf_1.jpg", "img/db_bench_0.jpg", "img/db_bench_1.jpg", "img/db_incline_0.jpg", "img/db_incline_1.jpg", "img/face_pull_0.jpg", "img/face_pull_1.jpg", "img/farmer_0.jpg", "img/farmer_1.jpg", "img/front_squat_0.jpg", "img/front_squat_1.jpg", "img/ham_curl_0.jpg", "img/ham_curl_1.jpg", "img/incline_bench_0.jpg", "img/incline_bench_1.jpg", "img/kb_swing_0.jpg", "img/kb_swing_1.jpg", "img/lat_pulldown_0.jpg", "img/lat_pulldown_1.jpg", "img/lateral_raise_0.jpg", "img/lateral_raise_1.jpg", "img/leg_raise_0.jpg", "img/leg_raise_1.jpg", "img/nordic_0.jpg", "img/nordic_1.jpg", "img/push_press_0.jpg", "img/push_press_1.jpg", "img/pushup_0.jpg", "img/pushup_1.jpg", "img/rdl_0.jpg", "img/rdl_1.jpg", "img/renegade_0.jpg", "img/renegade_1.jpg", "img/reverse_fly_0.jpg", "img/reverse_fly_1.jpg", "img/rfess_0.jpg", "img/rfess_1.jpg", "img/seated_row_0.jpg", "img/seated_row_1.jpg", "img/shoulder_press_0.jpg", "img/shoulder_press_1.jpg", "img/side_plank_0.jpg", "img/side_plank_1.jpg", "img/sl_rdl_0.jpg", "img/sl_rdl_1.jpg", "img/sled_push_0.jpg", "img/sled_push_1.jpg", "img/split_squat_0.jpg", "img/split_squat_1.jpg", "img/step_up_0.jpg", "img/step_up_1.jpg", "img/trap_bar_0.jpg", "img/trap_bar_1.jpg", "img/weighted_pullup_0.jpg", "img/weighted_pullup_1.jpg", "video/back_squat.mp4", "video/bench.mp4", "video/bent_row.mp4", "video/farmer.mp4", "video/incline_bench.mp4", "video/kb_swing.mp4", "video/lat_pulldown.mp4", "video/leg_raise.mp4", "video/push_press.mp4", "video/pushup.mp4", "video/shoulder_press.mp4", "video/split_squat.mp4", "video/trap_bar.mp4", "video/weighted_pullup.mp4", "video/back_squat.jpg", "video/bench.jpg", "video/bent_row.jpg", "video/farmer.jpg", "video/incline_bench.jpg", "video/kb_swing.jpg", "video/lat_pulldown.jpg", "video/leg_raise.jpg", "video/push_press.jpg", "video/pushup.jpg", "video/shoulder_press.jpg", "video/split_squat.jpg", "video/trap_bar.jpg", "video/weighted_pullup.jpg", "routes/beacons-horseshoe.gpx", "routes/fairfield.gpx", "routes/fan-dance.gpx", "routes/fan-fawr.gpx", "routes/north-moor.gpx", "routes/princetown.gpx", "routes/scafell.gpx"];
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==CACHE&&k!==MAPS).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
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
    if((res.ok&&res.status===200)||res.type==='opaque'){const copy=res.clone();caches.open(isTile?MAPS:CACHE).then(c=>c.put(e.request,copy))}
    return res}).catch(()=>isTile?new Response('',{status:404}):caches.match('index.html'))));
});
async function rangeReply(req,range){
  let hit=await caches.match(req.url,{ignoreSearch:true});
  if(!hit){try{return await fetch(req)}catch(err){return new Response('',{status:404})}}
  const buf=await hit.arrayBuffer(),m=/bytes=(\d*)-(\d*)/.exec(range)||[],size=buf.byteLength;
  let start=m[1]===''||m[1]===undefined?0:+m[1],end=m[2]?Math.min(+m[2],size-1):size-1;
  if(m[1]===''&&m[2]){start=size-(+m[2]);end=size-1}
  return new Response(buf.slice(start,end+1),{status:206,headers:{'Content-Type':'video/mp4','Content-Range':`bytes ${start}-${end}/${size}`,'Content-Length':String(end-start+1),'Accept-Ranges':'bytes'}});
}
