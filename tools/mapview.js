/* ================= map options: looks, distance tool, your own GPX files and recorded tabs ================= */
const MLOOK=[["std","Standard"],["faded","Faded, so the route stands out"],["dark","Dark"],["night","Red night"]];
let mruler=null,mapMsg="";
const mapGpx=()=>store.get("mapgpx",[]);
function mapLook(){const l=store.get("mapLook","std");$("#lmap").dataset.look=l;const s=$("#mapLook");s.innerHTML=MLOOK.map(([k,n])=>`<option value="${k}"${k===l?" selected":""}>${n}</option>`).join("")}
const mapKm=pts=>pts.reduce((a,p,i)=>i?a+Math.hypot(p[0]-pts[i-1][0],p[1]-pts[i-1][1]):0,0)/1000;
const mapHas=(a,pts)=>{const m=MAPS[a];return (pts||[]).filter(([E,N])=>E>m.x0&&E<m.x1&&N>m.y0&&N<m.y1).length};
/* Imported files and recorded tabs keep points on both grids: pts (National Grid) and pie (Irish Grid, for the Mournes map) */
const onGrid=(a,g)=>mapGrid(a).ie?g.pie:g.pts;
const forArea=(a,L)=>L.filter(g=>mapHas(a,onGrid(a,g))).map(g=>mapGrid(a).ie?{...g,pts:g.pie,cps:(g.cpsie||[])}:g);
let trkEN={};
function mapTracks(){return store.get("tracks",[]).filter(t=>t.pts&&t.pts.length>1).map(t=>({id:"trk:"+t.id,name:`${fmtD(parseD(t.date))} ${(capTab(t.label)||"TAB").split(" · ")[0]}`,pts:trkEN[t.id]=trkEN[t.id]||t.pts.map(p=>OSGB.fromWGS(p[0],p[1]).map(Math.round)),pie:trkEN['ie'+t.id]=trkEN['ie'+t.id]||t.pts.map(p=>OSGB.fromWGSie(p[0],p[1]).map(Math.round)),cps:[]}))}
/* Everything that can be drawn on one map area: Bergen's routes, imported files and recorded tabs. */
function mapLines(a){return [["Bergen's routes",ROUTES.filter(r=>r.mapid===a).map(r=>({id:r.id,name:r.name,km:r.track_km,pts:r.track,cps:r.cps}))],
  ["Your route cards",cards().filter(c=>c.a===a&&c.cps.length>1).map(c=>({id:"card:"+c.id,name:c.name||"Route card",pts:hillRoute("card:"+c.id).line,cps:c.cps.map((p,i)=>({E:p.E,N:p.N,h:p.h,name:rcName(c,i),gr:gRef([p.E,p.N],mapGrid(a).ie)}))}))],
  ["Your GPX files",forArea(a,mapGpx())],["Your recorded TABs",forArea(a,mapTracks())]]}
const mapLine=id=>id?mapLines(S.marea).flatMap(x=>x[1]).find(x=>x.id===id):null;
function mapRouteOpts(){return `<option value="">None</option>`+mapLines(S.marea).filter(x=>x[1].length).map(([n,L])=>`<optgroup label="${n}">${L.map(r=>`<option value="${esc(r.id)}"${S.mroute===r.id?" selected":""}>${esc(r.name)} (${(r.km||mapKm(r.pts)).toFixed(1)} km)</option>`).join("")}</optgroup>`).join("")}
function mapOwnBar(){const own=S.mroute.startsWith("gpx:");$("#mapGpxRm").hidden=!own;$("#mapMsg").textContent=mapMsg}
function mapParse(txt){const doc=new DOMParser().parseFromString(txt,"application/xml");if(doc.querySelector("parsererror"))throw 0;
  const get=t=>[...doc.getElementsByTagName(t)].map(e=>{const la=+e.getAttribute("lat"),lo=+e.getAttribute("lon");return {p:OSGB.fromWGS(la,lo).map(Math.round),q:OSGB.fromWGSie(la,lo).map(Math.round),n:(e.getElementsByTagName("name")[0]||{}).textContent||""}}).filter(x=>x.p.every(isFinite)&&x.q.every(isFinite));
  let line=get("trkpt");if(line.length<2)line=get("rtept");const w=get("wpt");if(line.length<2)line=w;if(line.length<2)throw 0;
  const km=mapKm(line.map(x=>x.p)),st=Math.ceil(line.length/1500),nm=doc.getElementsByTagName("name")[0];
  return {name:nm?nm.textContent.trim().slice(0,50):"",km:+km.toFixed(2),pts:line.filter((x,i)=>i%st===0||i===line.length-1).map(x=>x.p),pie:line.filter((x,i)=>i%st===0||i===line.length-1).map(x=>x.q),cps:w.slice(0,60).map(x=>({E:x.p[0],N:x.p[1],name:x.n.slice(0,40)||"Waypoint",gr:OSGB.ref(x.p[0],x.p[1],6)})),cpsie:w.slice(0,60).map(x=>({E:x.q[0],N:x.q[1],name:x.n.slice(0,40)||"Waypoint",gr:OSGB.refIE(x.q[0],x.q[1],6)}))}}
async function mapOpenGpx(f){let g=null;try{g=mapParse(await f.text())}catch(e){mapMsg="That file didn't open as a GPX route or track.";mapOwnBar();return}
  g.id="gpx:"+Date.now();g.name=g.name||f.name.replace(/\.gpx$/i,"");
  const best=Object.keys(MAPS).map(a=>[a,mapHas(a,onGrid(a,g))]).sort((a,b)=>b[1]-a[1])[0];
  if(!best[1]){mapMsg=`${g.name} is outside all of Bergen's map areas, so it can't be shown.`;mapOwnBar();return}
  store.set("mapgpx",[g,...mapGpx()].slice(0,8));S.marea=best[0];S.mroute=g.id;save();
  const out=g.pts.length-best[1];mapMsg=`Showing ${g.name}.${out>g.pts.length*.02?" Part of it runs off the edge of this map.":""}`;renderMaps()}
/* Distance tool: tap points along the ground */
function rulerDraw(){if(!mruler||!lmap)return;const P=mruler.pts;mruler.g.clearLayers();
  L.polyline(P.map(([E,N])=>[N,E]),{color:"#1e4d9c",weight:3.5,dashArray:"7 5",interactive:false}).addTo(mruler.g);
  P.forEach(([E,N])=>L.circleMarker([N,E],{radius:5,color:"#fff",weight:2,fillColor:"#1e4d9c",fillOpacity:1,interactive:false}).addTo(mruler.g));
  const n=P.length,a=P[n-2],b=P[n-1],brg=n>1?String(Math.round((Math.atan2(b[0]-a[0],b[1]-a[1])*180/Math.PI+360)%360)).padStart(3,"0"):"";
  $("#gridref").textContent=n<2?`Distance: tap ${n?"the next point":"your first point"}`:`${mapKm(P).toFixed(2)} km · last leg ${brg}° grid`}
function rulerTap(E,N){if(!mruler)return false;mruler.pts.push([E,N]);rulerDraw();return true}
function rulerSet(on){if(mruler){mruler.g.remove();mruler=null}
  if(on&&lmap){mruler={pts:[],g:L.layerGroup().addTo(lmap)};lmap.closePopup();rulerDraw()}else $("#gridref").textContent="Tap the map for a grid reference";
  $("#rulerBtn").setAttribute("aria-pressed",String(!!mruler));$("#rulerUndo").hidden=!mruler}
document.addEventListener("click",ev=>{const t=ev.target;
  if(t.closest("#rulerBtn"))rulerSet(!mruler);
  if(t.closest("#rulerUndo")&&mruler){mruler.pts.pop();rulerDraw()}
  if(t.closest("#mapGpxRm")){if(!armed("mapgpx")){mapMsg="Tap Remove again to delete this file from Bergen.";mapOwnBar();return}
    store.set("mapgpx",mapGpx().filter(g=>g.id!==S.mroute));S.mroute="";save();mapMsg="Removed.";renderMaps()}});
document.addEventListener("change",ev=>{const t=ev.target;
  if(t.id==="mapLook"){store.set("mapLook",t.value);mapLook()}
  if(t.id==="mapGpxFile"&&t.files&&t.files[0]){mapOpenGpx(t.files[0]);t.value=""}});
