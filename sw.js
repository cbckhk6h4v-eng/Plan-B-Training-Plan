// Offline cache for Bergen (TAB Prep).
// The cache name carries a hash of the app's files (set by tools/build.py), so every published change
// installs a fresh copy and the open app reloads itself onto it.
// The app shell (page, fonts, banners, GPX files) is cached on install under a name that changes with
// every update. Photos and videos go in a separate media cache named by a hash of the media alone, so
// an ordinary update downloads only the small shell and the media is fetched again only when it changes. Map tiles go in a separate
// cache ("bhp-maps") when you view them or tap "Save for offline", and survive app updates.
const CACHE='bhp-ef7af3b3b5', MAPS='bhp-maps', MEDIA='bhp-media-7b491e8394';
const FILES=["./", "index.html", "manifest.webmanifest", "icon-192.png", "icon-512.png", "apple-touch-icon.png", "lib/leaflet.js", "lib/leaflet.css", "download.html", "qr.svg", "qr.png", "fonts/barlow-condensed-500.woff2", "fonts/barlow-condensed-600.woff2", "fonts/barlow-condensed-700.woff2", "fonts/source-sans-3.woff2", "img/bg/cardiff.jpg", "img/bg/jungle.jpg", "img/bg/malaya.jpg", "img/bg/oman.jpg", "img/bg/today.jpg", "routes/beacons-horseshoe.gpx", "routes/bleaklow.gpx", "routes/butser.gpx", "routes/carmarthen-fans.gpx", "routes/carneddau.gpx", "routes/elan-reservoirs.gpx", "routes/fairfield.gpx", "routes/fan-dance.gpx", "routes/fan-fawr.gpx", "routes/glyderau.gpx", "routes/gorllwyn.gpx", "routes/kinder.gpx", "routes/mourne-wall.gpx", "routes/north-moor.gpx", "routes/princetown.gpx", "routes/ridgeway.gpx", "routes/scafell.gpx", "routes/three-peaks.gpx"];
const MEDIAFILES=["img/back_ext_0.jpg", "img/back_ext_1.jpg", "img/back_squat_0.jpg", "img/back_squat_1.jpg", "img/band_walk_0.jpg", "img/band_walk_1.jpg", "img/bench_0.jpg", "img/bench_1.jpg", "img/bent_row_0.jpg", "img/bent_row_1.jpg", "img/box_jump_0.jpg", "img/box_jump_1.jpg", "img/calf_0.jpg", "img/calf_1.jpg", "img/db_bench_0.jpg", "img/db_bench_1.jpg", "img/db_incline_0.jpg", "img/db_incline_1.jpg", "img/face_pull_0.jpg", "img/face_pull_1.jpg", "img/farmer_0.jpg", "img/farmer_1.jpg", "img/front_squat_0.jpg", "img/front_squat_1.jpg", "img/ham_curl_0.jpg", "img/ham_curl_1.jpg", "img/incline_bench_0.jpg", "img/incline_bench_1.jpg", "img/kb_swing_0.jpg", "img/kb_swing_1.jpg", "img/lat_pulldown_0.jpg", "img/lat_pulldown_1.jpg", "img/lateral_raise_0.jpg", "img/lateral_raise_1.jpg", "img/leg_raise_0.jpg", "img/leg_raise_1.jpg", "img/nordic_0.jpg", "img/nordic_1.jpg", "img/push_press_0.jpg", "img/push_press_1.jpg", "img/pushup_0.jpg", "img/pushup_1.jpg", "img/rdl_0.jpg", "img/rdl_1.jpg", "img/renegade_0.jpg", "img/renegade_1.jpg", "img/reverse_fly_0.jpg", "img/reverse_fly_1.jpg", "img/rfess_0.jpg", "img/rfess_1.jpg", "img/seated_row_0.jpg", "img/seated_row_1.jpg", "img/shoulder_press_0.jpg", "img/shoulder_press_1.jpg", "img/side_plank_0.jpg", "img/side_plank_1.jpg", "img/sl_rdl_0.jpg", "img/sl_rdl_1.jpg", "img/sled_push_0.jpg", "img/sled_push_1.jpg", "img/split_squat_0.jpg", "img/split_squat_1.jpg", "img/step_up_0.jpg", "img/step_up_1.jpg", "img/trap_bar_0.jpg", "img/trap_bar_1.jpg", "img/weighted_pullup_0.jpg", "img/weighted_pullup_1.jpg", "img/heritage/e21337.jpg", "img/heritage/geilen.jpg", "img/heritage/italy.jpg", "img/heritage/sas2001.jpg", "img/heritage/sbs1944.jpg", "img/heritage/sfsg2014.jpg", "img/heritage/stirling.jpg", "img/heritage/vet-jellicoe.jpg", "img/heritage/vet-mayne.jpg", "img/heritage/vet-stirling.jpg", "video/ankle_mob.mp4", "video/back_ext.mp4", "video/back_squat.mp4", "video/band_walk.mp4", "video/bench.mp4", "video/bent_row.mp4", "video/bergen_fit.mp4", "video/bergen_on.mp4", "video/box_jump.mp4", "video/broad_jump.mp4", "video/burpee.mp4", "video/calf.mp4", "video/calf_stretch.mp4", "video/casualty_drag.mp4", "video/casualty_lift.mp4", "video/cat_camel.mp4", "video/chest_stretch.mp4", "video/childs_pose.mp4", "video/db_bench.mp4", "video/db_incline.mp4", "video/face_pull.mp4", "video/farmer.mp4", "video/fm_carry.mp4", "video/front_squat.mp4", "video/glute_stretch.mp4", "video/goblet_squat.mp4", "video/ham_curl.mp4", "video/ham_stretch.mp4", "video/hip_flexor.mp4", "video/hip_switch.mp4", "video/inchworm.mp4", "video/incline_bench.mp4", "video/inverted_row.mp4", "video/kb_swing.mp4", "video/lat_pulldown.mp4", "video/lateral_raise.mp4", "video/leg_raise.mp4", "video/leg_swing.mp4", "video/lift_carry.mp4", "video/lunge_rotation.mp4", "video/mb_throw.mp4", "video/nordic.mp4", "video/plank.mp4", "video/push_press.mp4", "video/pushup.mp4", "video/quad_stretch.mp4", "video/rdl.mp4", "video/renegade.mp4", "video/reverse_fly.mp4", "video/rfess.mp4", "video/roll_calf.mp4", "video/roll_foot.mp4", "video/roll_glute.mp4", "video/roll_ham.mp4", "video/rope_climb.mp4", "video/sandbag_carry.mp4", "video/seated_row.mp4", "video/shin_stretch.mp4", "video/shoulder_press.mp4", "video/shoulder_stretch.mp4", "video/shuttle.mp4", "video/side_plank.mp4", "video/sl_rdl.mp4", "video/sled_push.mp4", "video/spinal_twist.mp4", "video/split_squat.mp4", "video/step_up.mp4", "video/tab_down.mp4", "video/tab_flat.mp4", "video/tab_up.mp4", "video/trap_bar.mp4", "video/water_can.mp4", "video/weighted_pullup.mp4", "video/ankle_mob.jpg", "video/back_ext.jpg", "video/back_squat.jpg", "video/band_walk.jpg", "video/bench.jpg", "video/bent_row.jpg", "video/bergen_fit.jpg", "video/bergen_on.jpg", "video/box_jump.jpg", "video/broad_jump.jpg", "video/burpee.jpg", "video/calf.jpg", "video/calf_stretch.jpg", "video/casualty_drag.jpg", "video/casualty_lift.jpg", "video/cat_camel.jpg", "video/chest_stretch.jpg", "video/childs_pose.jpg", "video/db_bench.jpg", "video/db_incline.jpg", "video/face_pull.jpg", "video/farmer.jpg", "video/fm_carry.jpg", "video/front_squat.jpg", "video/glute_stretch.jpg", "video/goblet_squat.jpg", "video/ham_curl.jpg", "video/ham_stretch.jpg", "video/hip_flexor.jpg", "video/hip_switch.jpg", "video/inchworm.jpg", "video/incline_bench.jpg", "video/inverted_row.jpg", "video/kb_swing.jpg", "video/lat_pulldown.jpg", "video/lateral_raise.jpg", "video/leg_raise.jpg", "video/leg_swing.jpg", "video/lift_carry.jpg", "video/lunge_rotation.jpg", "video/mb_throw.jpg", "video/nordic.jpg", "video/plank.jpg", "video/push_press.jpg", "video/pushup.jpg", "video/quad_stretch.jpg", "video/rdl.jpg", "video/renegade.jpg", "video/reverse_fly.jpg", "video/rfess.jpg", "video/roll_calf.jpg", "video/roll_foot.jpg", "video/roll_glute.jpg", "video/roll_ham.jpg", "video/rope_climb.jpg", "video/sandbag_carry.jpg", "video/seated_row.jpg", "video/shin_stretch.jpg", "video/shoulder_press.jpg", "video/shoulder_stretch.jpg", "video/shuttle.jpg", "video/side_plank.jpg", "video/sl_rdl.jpg", "video/sled_push.jpg", "video/spinal_twist.jpg", "video/split_squat.jpg", "video/step_up.jpg", "video/tab_down.jpg", "video/tab_flat.jpg", "video/tab_up.jpg", "video/trap_bar.jpg", "video/water_can.jpg", "video/weighted_pullup.jpg"];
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
    miss=await missing();
  }
  return {total:FILES.length+MEDIAFILES.length,missing:miss.length};
}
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
