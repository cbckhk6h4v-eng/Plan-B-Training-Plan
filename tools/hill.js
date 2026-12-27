/* ================= hill days: follow a route in the recorder, the "expected back" message, and route cards =================
   Everything here works on the map grid (metres east and north), which is the Irish Grid for the Mournes and the National Grid elsewhere. */

/* ---------- shared: bearings, grid references and ground heights ---------- */
const gDist=(a,b)=>Math.hypot(b[0]-a[0],b[1]-a[1]);
const gBrg=(a,b)=>(Math.atan2(b[0]-a[0],b[1]-a[1])*180/Math.PI+360)%360;
const deg3=b=>String(((Math.round(b)%360)+360)%360).padStart(3,"0")+"°";
const gRef=(p,ie,n=6)=>(ie?OSGB.refIE:OSGB.ref)(p[0],p[1],n);
const gLen=L=>L.reduce((s,p,i)=>i?s+gDist(L[i-1],p):0,0);
/* Grid to latitude and longitude, by stepping towards the point with the forward conversion */
function gWGS(E,N,ie){const f=ie?OSGB.fromWGSie:OSGB.fromWGS;let la=54,lo=ie?-6:-3;
  for(let i=0;i<20;i++){const [e,n]=f(la,lo),dn=N-n,de=E-e;la+=dn/111250;lo+=de/(111320*Math.cos(la*Math.PI/180));if(Math.abs(dn)+Math.abs(de)<.05)break}return [la,lo]}
/* Reads "SO 012 215" or, inside a map area, just "012 215". A 6-figure reference means the middle of its 100 m square. */
function gParse(txt,a){const ie=mapGrid(a).ie,m=/^\s*([A-Za-z]{0,2})[\s,]*(\d[\d\s]*)$/.exec(txt||"");if(!m)return null;
  const d=m[2].replace(/\s/g,""),l=m[1].toUpperCase(),k=d.length/2;if(d.length<4||d.length>10||d.length%2)return null;
  const u=10**(5-k),e=+d.slice(0,k)*u+u/2,n=+d.slice(k)*u+u/2;
  for(let i=0;i<7;i++)for(let j=0;j<13;j++){const p=[i*1e5+e,j*1e5+n];if(l?gRef(p,ie,2).split(" ")[0]===l:mapHas(a,[p]))return p.map(Math.floor)}return null}
/* Heights on a 50 m grid, made by tools/maps/heights.py. They are kept with the saved map tiles. */
const hgt={},hgtURL=a=>`maps/${a}/heights.bin`;
async function hgtLoad(a){if(hgt[a])return;const m=MAPS[a],r=await fetchT(hgtURL(a),20000);if(!r.ok)throw 0;const b=await r.arrayBuffer(),nx=(m.x1-m.x0)/50+1,ny=(m.y1-m.y0)/50+1;if(b.byteLength!==nx*ny*2)throw 0;hgt[a]={v:new Uint16Array(b),nx,ny}}
function hgtAt(a,E,N){const g=hgt[a],m=MAPS[a];if(!g)return null;const x=(E-m.x0)/50,y=(N-m.y0)/50;if(x<0||y<0||x>g.nx-1||y>g.ny-1)return null;
  const i=Math.min(Math.floor(x),g.nx-2),j=Math.min(Math.floor(y),g.ny-2),u=x-i,v=y-j,h=(p,q)=>g.v[q*g.nx+p]/10-100;
  return h(i,j)*(1-u)*(1-v)+h(i+1,j)*u*(1-v)+h(i,j+1)*(1-u)*v+h(i+1,j+1)*u*v}
/* Climb and drop along a line. The height data flattens summits, so a checkpoint's known height is blended in over the 300 m around it. Rises and dips under 10 m are ignored, because the height data can't tell them from noise. */
function hgtClimb(a,line,h0,h1){const H=[],D=[];let s=0;for(let i=1;i<line.length;i++){const p=line[i-1],q=line[i],n=Math.max(1,Math.ceil(gDist(p,q)/50));for(let k=i>1?1:0;k<=n;k++){H.push(hgtAt(a,p[0]+(q[0]-p[0])*k/n,p[1]+(q[1]-p[1])*k/n));D.push(s+gDist(p,q)*k/n)}s+=gDist(p,q)}
  if(H.some(h=>h==null))return null;const w=Math.min(300,s/2||1),o0=h0!=null?h0-H[0]:0,o1=h1!=null?h1-H[H.length-1]:0;H.forEach((h,i)=>H[i]=h+o0*Math.max(0,1-D[i]/w)+o1*Math.max(0,1-(s-D[i])/w));let ref=H[0],up=0,dn=0;
  H.forEach((h,i)=>{const d=h-ref;if(Math.abs(d)>=10||i===H.length-1){if(d>0)up+=d;else dn-=d;ref=h}});return {up:Math.round(up),dn:Math.round(dn)}}
async function hillFile(text,name,type,title){const file=new File([text],name,{type});
  if(navigator.canShare&&navigator.canShare({files:[file]})){try{await navigator.share({files:[file],title});return "shared"}catch(e){if(e&&e.name==="AbortError")return ""}}
  const u=URL.createObjectURL(file),a=document.createElement("a");a.href=u;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),4000);return "saved"}

/* ---------- one shape for every route that can be followed: Bergen's routes, your route cards and your GPX files ----------
   line: the points on the ground. cps: checkpoints in walking order, each with s, its distance in metres along the line. */
function hillRoute(id,rev){let r=null;const R=ROUTES.find(x=>x.id===id);
  if(R){const at=Object.fromEntries(R.cps.map(c=>[c.name,c]));r={name:R.name,ie:R.grid==="ie",a:R.mapid||null,line:R.track,kinds:[...R.leg_kinds],cps:R.pts.map(n=>{const c=at[n];return {n,E:c.E,N:c.N,h:c.h||null,gr:c.gr}})};const c=hillCum(r.line),ix=hillIndex(r.line,r.cps);r.cps.forEach((x,i)=>x.s=c[ix[i]])}
  else if(/^card:/.test(id)){const c=cards().find(x=>"card:"+x.id===id);if(!c||c.cps.length<2)return null;const ie=mapGrid(c.a).ie;r={name:c.name||"Route card",ie,a:c.a,line:[[c.cps[0].E,c.cps[0].N]],kinds:[],cps:[]};let s=0;
    c.cps.forEach((p,i)=>{if(i){const L=rcLine(c,i);s+=gLen(L);r.line.push(...L.slice(1));r.kinds.push(p.via?"path":"straight")}r.cps.push({n:rcName(c,i),E:p.E,N:p.N,h:p.h==null?null:p.h,gr:gRef([p.E,p.N],ie),s})})}
  else if(/^gpx:/.test(id)){const g=mapGpx().find(x=>x.id===id);if(!g)return null;const ie=mapHas("mourne",g.pie)>0,line=ie?g.pie:g.pts,w=(ie?g.cpsie:g.cps)||[],C=hillCum(line),end=C[C.length-1];
    r={name:g.name,ie,a:Object.keys(MAPS).find(a=>mapGrid(a).ie===ie&&mapHas(a,line))||null,line,kinds:[],cps:[]};
    const add=(n,p,s)=>r.cps.push({n,E:p[0],N:p[1],h:null,gr:gRef(p,ie),s});add("Start",line[0],0);
    w.map(c=>({c,m:hillNear(line,C,[c.E,c.N],0,end)})).filter(x=>x.m.d<250&&x.m.s>150&&x.m.s<end-150).sort((a,b)=>a.m.s-b.m.s).forEach(x=>{if(x.m.s-r.cps[r.cps.length-1].s>100)add(x.c.name,[x.c.E,x.c.N],x.m.s)});
    add("Finish",line[line.length-1],end);r.kinds=r.cps.slice(1).map(()=>"path")}
  if(!r||r.line.length<2)return null;
  if(rev){const end=gLen(r.line);r.line=[...r.line].reverse();r.cps=r.cps.map(c=>({...c,s:end-c.s})).reverse();r.kinds.reverse()}
  return {...r,id,rev:!!rev,km:gLen(r.line)/1000}}
const hillCum=L=>{const c=[0];for(let i=1;i<L.length;i++)c.push(c[i-1]+gDist(L[i-1],L[i]));return c};
/* Which point of the line is each checkpoint, in order? Out-and-back routes pass the same place twice, so all of them are matched together. */
function hillIndex(L,cps){const n=L.length,m=cps.length,cost=(i,j)=>gDist(L[j],[cps[i].E,cps[i].N])**2;let best=Array.from({length:n},(_,j)=>j?Infinity:cost(0,0));const from=[];
  for(let i=1;i<m;i++){const nb=Array(n).fill(Infinity),fr=Array(n).fill(0);let b=Infinity,bj=0;for(let j=1;j<n;j++){if(best[j-1]<b){b=best[j-1];bj=j-1}nb[j]=b+cost(i,j);fr[j]=bj}best=nb;from.push(fr)}
  const ix=[n-1];for(let i=m-1;i>0;i--)ix.unshift(from[i-1][ix[0]]);return ix}
/* Nearest place on the line between two distances along it. Where the line doubles back, it prefers the place closest to where you last were. */
function hillNear(L,C,p,a,b,last=null){let best={d:Infinity,s:a,q:L[0]},score=Infinity;
  for(let i=1;i<L.length;i++){if(C[i]<a||C[i-1]>b)continue;const A=L[i-1],B=L[i],len=C[i]-C[i-1];if(!len)continue;let t=((p[0]-A[0])*(B[0]-A[0])+(p[1]-A[1])*(B[1]-A[1]))/(len*len);
    t=Math.max(Math.max(0,(a-C[i-1])/len),Math.min(1,(b-C[i-1])/len,t));const q=[A[0]+(B[0]-A[0])*t,A[1]+(B[1]-A[1])*t],d=gDist(p,q),s=C[i-1]+len*t,k=d+(last==null?0:Math.abs(s-last)*.02);if(k<score){score=k;best={d,s,q}}}
  return best}
function hillOpts(sel,area){const g=(n,L)=>L.length?`<optgroup label="${n}">${L.map(([id,t])=>`<option value="${esc(id)}"${id===sel?" selected":""}>${esc(t)}</option>`).join("")}</optgroup>`:"";
  return g("Bergen's routes",ROUTES.filter(r=>!area||r.mapid===area).map(r=>[r.id,area?r.name:`${r.name}, ${r.area}`]))+(area?"":g("Your route cards",cards().filter(c=>c.cps.length>1).map(c=>["card:"+c.id,c.name||"Route card"])))+g("Your GPX files",mapGpx().filter(x=>!area||mapHas(area,onGrid(area,x))).map(x=>[x.id,x.name]))}

/* ---------- 1. follow a route in the tab recorder ----------
   The route is kept in bhp:nav. trk.nav is where you are on it: k the next checkpoint, s metres along the line, off when you've drifted. */
let nvPick={id:"",rev:false},nvCache=null,nvQ=[],nvOpen=false;
const NV_AT=75,NV_PATH=100,NV_OPEN=200; /* metres: close enough to a checkpoint; adrift from a path; adrift from a straight line over open ground */
const nvD=m=>m<995?`${Math.round(m/10)*10} m`:isKm()?`${(m/1000).toFixed(1)} km`:`${(m/M_PER_MI).toFixed(1)} miles`;
const nvSay=m=>m<995?`${Math.round(m/10)*10} metres`:`${(m/(isKm()?1000:M_PER_MI)).toFixed(1)} ${isKm()?"kilometres":"miles"}`;
const nvBrgSay=b=>deg3(b).slice(0,3).split("").join(" ");
function nvGet(){if(!trk||!trk.nav)return null;if(!nvCache){nvCache=store.get("nav",null);if(nvCache)nvCache.C=hillCum(nvCache.line)}return nvCache}
function nvStart(id,rev){const r=id?hillRoute(id,rev):null;nvCache=null;nvQ=[];if(!trk)return;if(!r){trk.nav=null;store.set("nav",null);return}
  store.set("nav",r);trk.nav={k:1,s:0,on:false,off:false,out:0,warned:0,d:null,p:null,done:[]};store.set("trk",trk)}
function nvStop(){nvCache=null;nvQ=[];store.set("nav",null);if(trk){trk.nav=null;store.set("trk",trk)}}
const nvThr=(r,k,acc)=>(r.kinds[k-1]==="straight"?NV_OPEN:NV_PATH)+Math.min(acc||0,40);
function nvNext(st,r){if(st.k>=r.cps.length)return "That's the last checkpoint. Route finished.";const c=r.cps[st.k],d=Math.max(0,c.s-st.s),e=nvEta(d,r);return `Next, ${c.n}. ${nvSay(d)}, grid bearing ${nvBrgSay(gBrg(st.p,[c.E,c.N]))}${e?`, about ${spkT(e*60000)}`:""}.`}
/* Minutes to walk d metres of this leg at your pace so far, with Naismith's minute for every 10 m of climb where the heights are known */
function nvEta(d,r){const st=trk.nav,mi=trk.dist/M_PER_MI,el=trkElapsed()/60000,a=r.cps[st.k-1],b=r.cps[st.k],known=a.h!=null&&b.h!=null,leg=b.s-a.s;
  const flat=mi>.3?(known?Math.max((el-(trk.asc||0)/10)/mi,el/mi*.6):el/mi):(trk.target&&trk.target.pace)||+S.pace||15;
  return Math.max(1,Math.round(d/M_PER_MI*flat+(known&&leg>0?Math.max(0,b.h-a.h)*Math.min(1,d/leg)/10:0)))}
function nvFix(c,t){const r=nvGet(),st=trk&&trk.nav;if(!r||!st||!trk.running||c.accuracy>60)return;
  const p=(r.ie?OSGB.fromWGSie:OSGB.fromWGS)(c.latitude,c.longitude);st.p=p.map(Math.round);if(st.k>=r.cps.length)return;
  if(!st.on){let near=null; /* not on the route yet: join it at the first leg you're close to */
    for(let k=st.k;k<r.cps.length;k++){const m=hillNear(r.line,r.C,p,r.cps[k-1].s,r.cps[k].s,r.cps[k-1].s);if(!near||m.d<near.d)near=m;if(m.d<=nvThr(r,k,c.accuracy)){Object.assign(st,{on:true,k,s:m.s,d:m.d,q:m.q.map(Math.round)});nvQ.push(`On route. ${nvNext(st,r)}`);break}}
    if(!st.on){st.d=near.d;st.q=near.q.map(Math.round);return}}
  const cp=r.cps[st.k],m=hillNear(r.line,r.C,p,r.cps[st.k-1].s,cp.s,st.s),nx=r.cps[st.k+1];st.d=m.d;st.s=m.s;st.q=m.q.map(Math.round);
  const mark=skip=>{st.done.push({i:st.k,ms:trkElapsed(),...(skip?{skip:1}:{})});st.k++;st.s=cp.s;st.off=false;st.out=0};
  if(gDist(p,[cp.E,cp.N])<=NV_AT&&cp.s-m.s<=300){mark();try{navigator.vibrate&&navigator.vibrate([200,100,200])}catch(e){}nvQ.push(`Checkpoint. ${cp.n}. ${nvNext(st,r)}`);return}
  if(nx&&m.d>80){const m2=hillNear(r.line,r.C,p,cp.s,nx.s,cp.s);if(m2.d<40&&m2.s>cp.s+150){mark(true);st.s=m2.s;st.d=m2.d;nvQ.push(`You've gone past ${cp.n}. ${nvNext(st,r)}`);return}}
  const thr=nvThr(r,st.k,c.accuracy);
  if(m.d>thr){if(!st.out)st.out=t;const due=st.off?t-st.warned>=180000:t-st.out>=15000; /* 15 seconds outside, so one bad fix doesn't set it off; then every 3 minutes */
    if(due){st.off=true;st.warned=t;beep();nvQ.unshift(`Warning. You're ${nvSay(m.d)} off the route. The route is on grid bearing ${nvBrgSay(gBrg(p,m.q))}.`)}}
  else{st.out=0;if(st.off&&m.d<thr*.7){st.off=false;nvQ.push("Back on the route.")}}}
/* Spoken lines join whatever else is due (see voiceCues), or are said on their own */
function nvTake(){const q=nvQ;nvQ=[];return q}
function nvFlush(){const q=nvTake();if(q.length&&trk&&trk.voice)say(q.join(" "))}
function nvStep(n){const r=nvGet(),st=trk&&trk.nav;if(!r||!st)return;st.k=Math.max(1,Math.min(r.cps.length,st.k+n));if(n<0)st.done=st.done.filter(x=>x.i<st.k);else st.done.push({i:st.k-1,ms:trkElapsed(),skip:1});
  st.on=st.k>=r.cps.length||n>0&&st.on;st.s=r.cps[st.k-1].s;st.off=false;st.out=0;nvQ=[];store.set("trk",trk)}
function nvSVG(r,st){const P=r.line,x=P.map(p=>p[0]),y=P.map(p=>p[1]);let x0=Math.min(...x)-200,x1=Math.max(...x)+200,y0=Math.min(...y)-200,y1=Math.max(...y)+200;const W=360,H=Math.max(140,Math.min(260,W*(y1-y0)/(x1-x0))),s=Math.min(W/(x1-x0),H/(y1-y0)),ox=(W-(x1-x0)*s)/2,oy=(H-(y1-y0)*s)/2,X=e=>(ox+(e-x0)*s).toFixed(1),Y=n=>(H-oy-(n-y0)*s).toFixed(1),me=st.p&&st.p[0]>x0-300&&st.p[0]<x1+300&&st.p[1]>y0-300&&st.p[1]<y1+300;
  return `<svg class="nvmap" viewBox="0 0 ${W} ${H.toFixed(0)}" role="img" aria-label="The route, its checkpoints and where you are, north up"><polyline points="${P.map(p=>X(p[0])+","+Y(p[1])).join(" ")}" fill="none" stroke="var(--key)" stroke-width="2.5" stroke-linejoin="round"/>${r.cps.map((c,i)=>`<circle cx="${X(c.E)}" cy="${Y(c.N)}" r="${i===st.k?7:4.5}" fill="${i<st.k?"var(--sup)":i===st.k?"var(--key)":"var(--surface)"}" stroke="var(--key)" stroke-width="1.5"/>`).join("")}${me?`<circle cx="${X(st.p[0])}" cy="${Y(st.p[1])}" r="6.5" fill="#1e6fd9" stroke="#fff" stroke-width="2.5"/>`:""}</svg>`}
function nvHTML(){const r=nvGet();if(!r)return "";const st=trk.nav,n=r.cps.length,end=st.k>=n,c=end?null:r.cps[st.k],tm=x=>hms(x.ms);
  const list=`<details class="nvlist"${nvOpen?" open":""}><summary class="sum">All checkpoints</summary><ol start="0">${r.cps.map((x,i)=>{const d=st.done.find(z=>z.i===i);return `<li${i===st.k?' class="on"':""}><span>${esc(x.n)}<small class="mono">${esc(x.gr)}</small></span><b>${d?d.skip?"Skipped":tm(d):i===st.k?"Next":""}</b></li>`}).join("")}</ol></details>`;
  let body;
  if(end)body=`<h3>Route finished</h3><p>That's every checkpoint on ${esc(r.name)}. Finish &amp; save when you're ready.</p>`;
  else{const left=Math.max(0,c.s-st.s),away=!st.on||st.off,d=!st.p?null:away?gDist(st.p,[c.E,c.N]):left,e=st.p&&st.on?nvEta(d,r):null;
    body=`<h3>${esc(c.n)}</h3><p class="mono muted">${esc(c.gr)}${c.h?` · ${c.h} m`:""}</p>
      ${st.p?`<div class="nvbig"><div><b>${nvD(d)}</b><span>${away?"Straight line":"Along the route"}</span></div><div><b>${deg3(gBrg(st.p,[c.E,c.N]))}</b><span>Grid bearing</span></div><div><b>${e?e<60?`${e} min`:hm(e):"–"}</b><span>${e?`Arrive ${hhmm(new Date(Date.now()+e*60000))}`:"Time"}</span></div></div>`:`<p class="muted">${trk.running?"Waiting for GPS to work out the distance and bearing.":"Paused."}</p>`}
      ${st.off?`<div class="warn cutwarn" role="alert"><b>Off route by ${nvD(st.d)}.</b> The nearest part of the route is on grid bearing ${deg3(gBrg(st.p,st.q))}. Stop and check your map before you cut back: there may be crags or water in between.</div>`
        :!st.on&&st.p?`<div class="warn">You're ${nvD(st.d)} from the route, on grid bearing ${deg3(gBrg(st.p,st.q))} to the nearest part. Guidance starts when you reach it.</div>`:""}`}
  return `<div class="card nv" data-nounit><div class="ch"><span class="eyebrow">${end?esc(r.name):`Checkpoint ${st.k} of ${n-1} · ${esc(r.name)}`}</span></div>${body}${nvSVG(r,st)}
    <div class="nvacts"><button class="btn" data-nv="back"${st.k<2?" disabled":""}>Previous</button><button class="btn" data-nv="skip"${end?" disabled":""}>Skip</button>${r.a?`<button class="btn" data-nv="map">Map</button>`:""}<button class="btn" data-nv="stop">Stop guiding</button></div>${list}</div>`}
function nvPickHTML(live){const o=hillOpts(live?"":nvPick.id);return `<div class="field" style="margin-top:6px"><label for="nvSel">Follow a route (optional)</label><select id="nvSel"><option value="">No route</option>${o}</select></div>
  ${!live&&nvPick.id?`<label class="tog"><input type="checkbox" id="nvRev" ${nvPick.rev?"checked":""}><span><b>Walk it in reverse</b></span></label><p class="muted" style="font-size:var(--t2)" data-nounit>Shows the distance, grid bearing and time to each checkpoint, and warns you if you drift more than about 100 m from a path or 200 m from a straight leg. It works while the screen is on, including the battery screen, but not when the phone is locked, so keep checking your map. <a href="#back">Going alone? Leave your route with someone.</a></p>`:""}`}
/* Checkpoint times on a saved tab */
function nvSaved(x){return x&&x.nav&&x.nav.cps.length?`<details><summary class="sum">Checkpoint times: ${esc(x.nav.name)}</summary><div class="tbl"><table><tbody>${x.nav.cps.map(c=>`<tr><td>${esc(c.n)}</td><td class="num">${hms(c.ms)}</td></tr>`).join("")}</tbody></table></div></details>`:""}
function nvRec(){const r=nvGet();return r?{name:r.name,cps:trk.nav.done.filter(d=>!d.skip).map(d=>({n:r.cps[d.i].n,ms:d.ms}))}:undefined}
/* The three buttons on each hill route */
const hillActs=r=>`<div class="acts"><a class="btn" href="#track" data-nvgo="${esc(r.id)}">Follow with GPS</a>${r.mapid?`<a class="btn" href="#routecard" data-rcfrom="${esc(r.id)}">Make a route card</a>`:""}<a class="btn" href="#back" data-ebroute="${esc(r.id)}">Expected back message</a></div>`;

/* ---------- 2. "expected back" message ----------
   bhp:backForm is what you typed, kept for next time. bhp:back is the outing you're on, until you say you're down. */
const EBKIT=["Map and compass","Head torch and spare batteries","Survival bag or shelter","Waterproofs and warm layer","First aid kit","Whistle","Food and water","Phone and power bank"];
const EB0=()=>({me:"",who:"",phone:"",route:"",txt:"",start:"",party:"On my own",car:"",kit:[],other:"",out:"",back:"",late:120,auto:true});
let ebF=null,ebMsg="",ebLate=0;
const ebOut=()=>store.get("back",null);
const p2=n=>String(n).padStart(2,"0"),ebIn=d=>`${isoLocal(d)}T${p2(d.getHours())}:${p2(d.getMinutes())}`,ebQ=ms=>new Date(Math.ceil(ms/9e5)*9e5);
const ebAt=t=>{const d=new Date(t);return `${d.toLocaleDateString("en-GB",{weekday:"short",day:"numeric",month:"short"})}, ${p2(d.getHours())}:${p2(d.getMinutes())}`};
const ebTime=t=>new Date(t).toDateString()===new Date().toDateString()?`${p2(new Date(t).getHours())}:${p2(new Date(t).getMinutes())}`:ebAt(t);
const ebWho=o=>(o.who||"").trim()||"your friend";
function ebForm(){if(!ebF){ebF={...EB0(),...store.get("backForm",{})};if(!Array.isArray(ebF.kit))ebF.kit=[]}
  if(ebF.route&&!hillRoute(ebF.route))ebF.route="";
  if(!(new Date(ebF.out)>=Date.now()-72e5)){ebF.out=ebIn(ebQ(Date.now()));ebF.auto=true}if(ebF.auto)ebAuto();return ebF}
/* Walking time for a route at your pace, plus 10 minutes' rest an hour */
function ebMins(id){const R=ROUTES.find(x=>x.id===id),r=R?null:hillRoute(id);if(R)return routeSplits(R,+S.pace||15).mins*7/6;if(!r)return 0;
  if(/^card:/.test(id))return rcCalc(cards().find(x=>"card:"+x.id===id)).mins;return r.km/1.609*(+S.pace||15)*7/6}
function ebAuto(){const m=ebF.route?ebMins(ebF.route):360,o=new Date(ebF.out);if(!isNaN(o))ebF.back=ebIn(ebQ(+o+m*60000))}
function ebText(){const f=ebF,r=f.route?hillRoute(f.route):null,L=[],o=new Date(f.out),b=new Date(f.back),al=new Date(+b+f.late*60000),me=f.me.trim();
  L.push(`EXPECTED BACK${me?` from ${me}`:""}. Please keep this until I tell you I'm down safe.`,"");
  if(r){const seen=new Set();L.push(`Route: ${r.name} (${uText(r.km.toFixed(1)+" km")}). ${r.cps.map(c=>{const k=c.n+c.gr,s=seen.has(k)?c.n:`${c.n} (${c.gr})`;seen.add(k);return s}).join(", ")}.${r.ie?" Irish grid references.":""}`)}
  if(f.txt.trim())L.push(`${r?"Route notes":"Route"}: ${f.txt.trim()}`);
  const c=r&&r.cps[0],w=c&&gWGS(c.E,c.N,r.ie);if(f.start.trim()||c)L.push(`Starting from: ${f.start.trim()||c.n}${c?` (${c.gr}, ${w[0].toFixed(4)}, ${w[1].toFixed(4)})`:""}`);
  L.push(`Setting off: ${ebAt(o)}`,`Expected back: ${ebAt(b)}`,`Who's going: ${f.party.trim()||"On my own"}`);if(f.car.trim())L.push(`Car: ${f.car.trim()}`);
  const k=[...EBKIT.filter(x=>f.kit.includes(x)),f.other.trim()].filter(Boolean);if(k.length)L.push(`Kit: ${k.join(", ")}`);
  L.push("",`If you haven't heard from me by ${ebAt(al)}:`,"1. Ring me. I may just be out of signal or running late.","2. If you can't reach me, call 999, ask for Police, then Mountain Rescue, and read them this message.","","Nothing will alert you automatically, so please set yourself a reminder.");return L.join("\n")}
function ebProblem(){const f=ebF,o=new Date(f.out),b=new Date(f.back);if(!f.route&&!f.txt.trim())return "Choose a route or describe where you're going.";if(isNaN(o)||isNaN(b))return "Add the time you're setting off and the time you expect to be back.";if(b<=o)return "The time you expect to be back is before you set off.";if(+b+f.late*60000<Date.now())return "The time to raise the alarm has already passed.";return ""}
const ebSMS=(ph,t)=>`sms:${String(ph||"").replace(/[^\d+]/g,"")}?&body=${encodeURIComponent(t)}`;
const ebSend=(k,t,ph)=>`<div class="ci-acts"><a class="btn solid" href="${esc(ebSMS(ph,t))}" data-ebsend="${k}:sms">Text it</a>${navigator.share?`<button class="btn" data-ebsend="${k}:share">Share it</button>`:""}<button class="btn" data-ebsend="${k}:copy">Copy it</button></div>`;
const ebDownText=o=>`I'm down safe${o.name?` from ${o.name}`:""} at ${ebTime(Date.now())}. Thanks for looking out for me.`;
const ebLateText=(o,m)=>`Running late, but I'm OK. I now expect to be back by ${ebAt(o.back+m*60000)}. Please don't raise the alarm until ${ebAt(o.alarm+m*60000)}.`;
/* One place decides what a sent message changes. The app can't see whether a text really went, so every screen says to check. */
function ebDid(k,how){const v={sms:"opened in Messages",share:"shared",copy:"copied"}[how];
  if(k==="go"){const f=ebF,b=+new Date(f.back),r=f.route?hillRoute(f.route):null;store.set("back",{id:Date.now(),who:f.who,phone:f.phone,name:r?r.name:"",route:f.route,back:b,alarm:b+f.late*60000,sent:Date.now(),how:v,text:ebText(),seq:0});ebMsg=how==="copy"?"Copied. Paste it into a message and send it.":""}
  const o=ebOut();if(k==="late"&&o){o.back+=ebLate*60000;o.alarm+=ebLate*60000;o.seq++;o.told=0;store.set("back",o);ebMsg=`Message ${v}. Check it shows as sent: until ${ebWho(o)} has it, they'll still go by the old time. If you set a calendar reminder, add it again.`;ebLate=0}
  if(k==="down"&&o){o.down=Date.now();store.set("back",o);ebMsg=""}renderBack();window.scrollTo(0,0)}
async function ebDo(k,how,ev){const o=ebOut(),t=k==="go"?ebText():k==="late"?ebLateText(o,ebLate):ebDownText(o);
  if(k==="go"){const p=ebProblem();if(p){ev.preventDefault();ebMsg=p;ebStatus();return}}
  if(how==="sms"){setTimeout(()=>ebDid(k,how),300);return} /* leave the link in place until the phone has opened it */
  if(how==="share"){try{await navigator.share({text:t});ebDid(k,how)}catch(e){if(!e||e.name!=="AbortError"){ebMsg="Sharing didn't open. Use Text it or Copy it.";ebStatus()}}return}
  try{await navigator.clipboard.writeText(t);ebDid(k,how)}catch(e){ebMsg="Copy was blocked. Use Text it instead.";ebStatus()}}
function ebStatus(){const m=$("#ebMsg");if(m)m.textContent=ebMsg}
/* A phone calendar can remind you even with Bergen closed. Same UID each time, so adding it again moves the old one. */
function ebICS(o){const z=t=>new Date(t).toISOString().replace(/[-:]/g,"").replace(/\.\d+/,""),e=s=>String(s).replace(/\\/g,"\\\\").replace(/;/g,"\\;").replace(/,/g,"\\,"),fold=l=>{let x="";while(l.length>70){x+=l.slice(0,70)+"\r\n ";l=l.slice(70)}return x+l},s=`Tell ${ebWho(o)} you're down safe`,early=Math.max(0,Math.round((o.alarm-o.back)/60000)-20);
  const al=m=>["BEGIN:VALARM","ACTION:DISPLAY",`DESCRIPTION:${e(s)}`,`TRIGGER:PT${m}M`,"END:VALARM"];
  return ["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//Bergen TAB Prep//EN","CALSCALE:GREGORIAN","BEGIN:VEVENT",`UID:back-${o.id}@bacs-hills-plan`,`SEQUENCE:${o.seq}`,`DTSTAMP:${z(Date.now())}`,`DTSTART:${z(o.back)}`,`DTEND:${z(o.back+9e5)}`,`SUMMARY:${e(s)}`,`DESCRIPTION:${e(`They'll raise the alarm at ${ebAt(o.alarm)} if they haven't heard from you.`)}`,...al(0),...(early?al(early):[]),"END:VEVENT","END:VCALENDAR"].map(fold).join("\r\n")}
function ebActive(o){const now=Date.now(),who=esc(ebWho(o)),late=now>o.back;
  if(o.down)return `<div class="card"><div class="ch"><h3>Has ${who} got it?</h3></div><p>Check your message shows as sent. If it didn't go, send it again or ring them, so they don't call out Mountain Rescue.</p>${ebSend("down",ebDownText(o),o.phone)}<button class="btn go" data-eb="done">Yes, ${who} knows I'm down</button></div>`;
  return `<div class="card eback${late?" late":""}"><div class="ch"><h3>${late?"You're past your return time":"You're due back"}</h3></div>
      <div class="nvbig two"><div><b>${ebTime(o.back)}</b><span>Expected back</span></div><div><b>${ebTime(o.alarm)}</b><span>${now>o.alarm?"Alarm time has passed":`${who} raises the alarm`}</span></div></div>
      ${now>o.alarm?`<div class="warn cutwarn" role="alert"><b>${who} may already have called for help.</b> If you're safe, ring them now. If they've called 999, tell the police you're safe too.</div>`:""}
      <h4>I'm down safe</h4><p class="muted">Tell ${who} as soon as you're off the hill and have signal.</p>${ebSend("down",ebDownText(o),o.phone)}</div>
    <div class="card"><div class="ch"><h3>Remind me to check in</h3></div><p>Your calendar can remind you at ${ebTime(o.back)}, even with Bergen closed.</p><button class="btn solid" data-eb="ics" style="justify-self:start">Add a calendar reminder</button><p class="muted" id="ebIcs" role="status" style="font-size:var(--t3)">If nothing opens, set an alarm on your phone for ${ebTime(o.back)}.</p></div>
    <div class="card"><div class="ch"><h3>Running late?</h3></div><div class="ci-acts" role="group" aria-label="How much later">${[[30,"30 min"],[60,"1 hour"],[120,"2 hours"]].map(([m,l])=>`<button class="btn${ebLate===m?" solid":""}" data-eblate="${m}" aria-pressed="${ebLate===m}">${l}</button>`).join("")}</div>${ebLate?`<p class="ebtext">${esc(ebLateText(o,ebLate))}</p>${ebSend("late",ebLateText(o,ebLate),o.phone)}`:""}</div>
    <div class="card"><p class="muted">Your message was ${esc(o.how)} at ${ebTime(o.sent)}. Check it shows as sent and that ${who} has seen it. Bergen can't tell, and can't alert them for you.</p><details><summary class="sum">See the message</summary><p class="ebtext" data-nounit>${esc(o.text)}</p></details><button class="btn" data-eb="cancel" style="justify-self:start">Cancel this outing</button></div>`}
function ebSun(){const r=ebF.route&&hillRoute(ebF.route);if(!r)return "";const c=r.cps[0],[la,lo]=gWGS(c.E,c.N,r.ie),b=new Date(ebF.back),s=isNaN(b)?null:sunTimes(b,la,lo);return s&&b>s.set?`<p class="dl">☾ Sunset is ${hhmm(s.set)} that day, so you'd finish in the dark. Pack a head torch and spare batteries, or start earlier.</p>`:""}
function ebFormHTML(){const f=ebForm(),i=(k,l,x="")=>`<div class="field"><label for="eb-${k}">${l}</label><input id="eb-${k}" data-eb-f="${k}" value="${esc(f[k])}" ${x||'type="text" maxlength="120"'}></div>`;
  return `<div class="card"><div class="ch"><h3>Where and when</h3></div><div class="field"><label for="eb-route">Route</label><select id="eb-route" data-eb-f="route"><option value="">I'll describe it</option>${hillOpts(f.route)}</select></div>
      <div class="field"><label for="eb-txt">${f.route?"Changes or escape routes (optional)":"Where you're going"}</label><textarea id="eb-txt" data-eb-f="txt" maxlength="600" style="min-height:76px;font-size:var(--t5)">${esc(f.txt)}</textarea></div>
      <div class="ci-grid">${i("out","Setting off",'type="datetime-local"')}${i("back","Expected back",'type="datetime-local"')}
      <div class="field"><label for="eb-late">Raise the alarm</label><select id="eb-late" data-eb-f="late">${[[30,"30 minutes after that"],[60,"1 hour after that"],[120,"2 hours after that"],[180,"3 hours after that"],[240,"4 hours after that"]].map(([v,l])=>`<option value="${v}"${+f.late===v?" selected":""}>${l}</option>`).join("")}</select></div></div>
      <p class="muted" style="font-size:var(--t3)" id="ebEst">${ebEst()}</p><div id="ebSun">${ebSun()}</div></div>
    <div class="card"><div class="ch"><h3>Who</h3></div><div class="ci-grid">${i("who","Friend's name",'type="text" maxlength="40" autocomplete="off"')}${i("phone","Their mobile (optional)",'type="tel" maxlength="20" autocomplete="off"')}${i("me","Your name",'type="text" maxlength="40" autocomplete="name"')}${i("party","Who's going")}</div></div>
    <div class="card"><div class="ch"><h3>Car and kit</h3></div><div class="ci-grid">${i("start","Where you're parked or starting")}${i("car","Car make, colour and registration")}</div>
      <fieldset class="ebkit"><legend>What you're carrying</legend>${EBKIT.map((k,j)=>`<label><input type="checkbox" data-ebkit="${j}" ${f.kit.includes(k)?"checked":""}><span>${k}</span></label>`).join("")}</fieldset>${i("other","Anything else")}</div>
    <div class="card"><div class="ch"><h3>Your message</h3></div><p class="ebtext" id="ebPrev" data-nounit>${esc(ebText())}</p><div id="ebSendBox">${ebSend("go",ebText(),f.phone)}</div><p class="warn" style="font-size:var(--t3)">Bergen has no server, so it can't tell your friend if you're late. They have to act when the time comes. Make sure they've read this and agreed.</p></div>`}
const ebEst=()=>!ebF.route?"":ebF.auto?`Worked out from the route at ${/^card:/.test(ebF.route)?"your route card's speed":`${ebF.route&&+S.pace||15} min/mile, with climb and 10 minutes' rest an hour`}. Change it if you know better.`:"";
function renderBack(){const box=$("#backBox");if(!box)return;const o=ebOut();box.innerHTML=`<p class="muted" id="ebMsg" role="status">${esc(ebMsg)}</p>`+(o?ebActive(o):ebFormHTML())}
function ebRefresh(){const t=ebText(),e=$("#ebPrev");if(!e)return;e.textContent=t;$("#ebSendBox").innerHTML=ebSend("go",t,ebF.phone);$("#ebEst").textContent=ebEst();$("#ebSun").innerHTML=ebSun();ebMsg="";ebStatus()}
function ebChange(t){const k=t.dataset.ebF;ebF[k]=k==="late"?+t.value:t.value;if(k==="back")ebF.auto=false;if(k==="route")ebF.auto=true;if((k==="out"||k==="route")&&ebF.auto){ebAuto();const b=$("#eb-back");if(b)b.value=ebF.back}store.set("backForm",ebF);if(k==="route"){renderBack();$("#eb-route").focus()}else ebRefresh()}
/* Shown on Today and in the recorder while you're out */
function ebBanner(){const o=ebOut();if(!o)return "";const now=Date.now(),who=esc(ebWho(o));
  return `<a class="card ebnote${now>o.back&&!o.down?" late":""}" href="#back"><b>${o.down?`Did ${who} get your message?`:now>o.alarm?`${who} may be raising the alarm`:now>o.back?`You were due back at ${ebTime(o.back)}`:`Due back at ${ebTime(o.back)}`}</b><span>${o.down?"Tap to confirm, or send it again.":now>o.back?`Tell ${who} you're safe now.`:`Tell ${who} when you're down safe.`}</span></a>`}
function ebTick(){const o=ebOut();if(!o||o.down)return;const now=Date.now(),lvl=now>o.alarm-12e5?2:now>o.back?1:0;if(lvl<=(o.told||0))return;o.told=lvl;store.set("back",o);beep();toast(`Tell ${ebWho(o)} you're down safe`);
  try{if("Notification" in window&&Notification.permission==="granted"&&navigator.serviceWorker)navigator.serviceWorker.ready.then(r=>r.showNotification(`Tell ${ebWho(o)} you're down safe`,{body:`They'll raise the alarm at ${ebTime(o.alarm)}.`,tag:"bergen-back",icon:"icon-192.png"})).catch(()=>{})}catch(e){}
  if(!$("#v-today").hidden)renderToday();if(!$("#v-back").hidden)renderBack()}
setInterval(ebTick,30000);setTimeout(ebTick,3000);document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible")ebTick()});

/* ---------- 3. route card builder ----------
   bhp:cards. Each card: area a, checkpoints cps [{E,N,name,h,note,via}] on that area's grid, speed on the flat, stops and magnetic angle.
   via is the mapped path from the checkpoint before, on cards made from a Bergen route or a GPX file. Without it a leg is a straight line. */
const RCSPD=[["3","3 km/h: heavy bergen, rough ground or night"],["4","4 km/h: loaded, on paths"],["5","5 km/h: light kit (Naismith)"]];
let rcMap=null,rcArea=null,rcLayer=null,rcMsg="",rcFit=true;
/* Cards can come back from a backup file, so every value is checked on the way in */
function cards(){const num=(v,lo,hi,d)=>{v=+v;return isFinite(v)&&v>=lo&&v<=hi?v:d},str=(v,n)=>String(v==null?"":v).slice(0,n),L=store.get("cards",[]);if(!Array.isArray(L))return [];
  return L.filter(c=>c&&MAPS[c.a]&&Array.isArray(c.cps)).map(c=>({id:String(c.id).replace(/\W/g,""),name:str(c.name,60),a:c.a,spd:num(c.spd,1,8,4),stop:num(c.stop,0,120,5),out:/^\d\d:\d\d$/.test(c.out)?c.out:"08:00",date:/^\d{4}-\d\d-\d\d$/.test(c.date)?c.date:"",mag:c.mag===""||c.mag==null?"":num(c.mag,0,30,""),we:c.we==="e"?"e":"w",
    cps:c.cps.slice(0,40).filter(p=>p&&isFinite(p.E)&&isFinite(p.N)).map(p=>({E:+p.E,N:+p.N,name:str(p.name,60),h:p.h==null||!isFinite(p.h)?null:+p.h,note:str(p.note,300),via:Array.isArray(p.via)&&p.via.length>1&&p.via.every(q=>Array.isArray(q)&&isFinite(q[0])&&isFinite(q[1]))?p.via.map(q=>[+q[0],+q[1]]):null}))}))}
const rcCur=()=>{const L=cards();return L.find(c=>c.id===store.get("cardOpen",""))||L[0]||null};
function rcSave(c){const L=cards(),i=L.findIndex(x=>x.id===c.id);if(i<0)L.unshift(c);else L[i]=c;store.set("cards",L.slice(0,40));store.set("cardOpen",c.id)}
function rcNew(a){const c={id:"c"+Date.now(),name:"",a:MAPS[a]?a:"brecon",cps:[],spd:4,stop:5,out:"08:00",date:"",mag:"",we:"w"};rcSave(c);rcFit=true;return c}
const rcName=(c,i)=>c.cps[i].name||(i?i===c.cps.length-1?"Finish":`Checkpoint ${i}`:"Start");
const rcLine=(c,i)=>c.cps[i].via||[[c.cps[i-1].E,c.cps[i-1].N],[c.cps[i].E,c.cps[i].N]];
const rcMag=(c,b)=>c.mag===""?null:Math.round(b)+(c.we==="w"?c.mag:-c.mag);
function rcCalc(c){let t=0,km=0,up=0,dn=0,known=true;const [h,m]=c.out.split(":").map(Number),H=p=>p.h!=null?p.h:hgtAt(c.a,p.E,p.N);
  const legs=c.cps.slice(1).map((p,j)=>{const i=j+1,a=c.cps[j],L=rcLine(c,i),d=gLen(L)/1000,k=hgtClimb(c.a,L,a.h,p.h),b=gBrg([a.E,a.N],[p.E,p.N]),min=d/c.spd*60+(k?k.up/10:0);if(!k)known=false;
    t+=min;const at=t;km+=d;up+=k?k.up:0;dn+=k?k.dn:0;if(i<c.cps.length-1)t+=c.stop;return {i,km:d,brg:b,mag:rcMag(c,b),up:k?k.up:null,dn:k?k.dn:null,min,at,clock:rcClock(h*60+m+at),path:!!p.via}});
  return {legs,km,up,dn,known,mins:t,h:c.cps.map(H),end:rcClock(h*60+m+t)}}
const rcClock=m=>{m=Math.round(m);const d=Math.floor(m/1440);return `${p2(Math.floor(m/60)%24)}:${p2(m%60)}${d?` +${d}d`:""}`};
const rcMin=m=>m<60?`${Math.round(m)} min`:hm(Math.round(m));
/* Changing a checkpoint breaks the mapped path on either side of it, so those legs go back to straight lines */
const rcCut=(c,i)=>{[i,i+1].forEach(j=>{if(c.cps[j])c.cps[j].via=null})};
const rcIn=(c,p)=>mapHas(c.a,[p]);
function rcAdd(p,known){const had=rcCur(),c=had||rcNew(S.marea);if(!rcIn(c,p)){rcMsg="That's off the edge of this map.";rcStat();return}if(c.cps.length>=40){rcMsg="A card can hold 40 checkpoints.";rcStat();return}
  c.cps.push({E:Math.round(p[0]),N:Math.round(p[1]),name:known?known.name:"",h:known&&known.h||null,note:"",via:null});rcSave(c);rcMsg=`Added ${gRef(p,mapGrid(c.a).ie)}.`;if(had)rcBody();else renderCard()}
function rcFrom(id){const r=hillRoute(id);if(!r)return;const a=r.a||S.marea,inside=r.cps.filter(p=>mapHas(a,[[p.E,p.N]])).length;const c=rcNew(a);c.name=r.name;const C=hillCum(r.line);
  c.cps=r.cps.map((p,i)=>({E:p.E,N:p.N,name:p.n,h:p.h,note:"",via:!i||r.kinds[i-1]==="straight"?null:[[r.cps[i-1].E,r.cps[i-1].N],...r.line.filter((_,j)=>C[j]>r.cps[i-1].s&&C[j]<p.s),[p.E,p.N]]}));rcSave(c);
  rcMsg=inside<r.cps.length?"Part of this route runs off the edge of the map, so some climbs can't be worked out.":""}
function rcStat(){const m=$("#rcMsg");if(m)m.textContent=rcMsg}
function renderCard(){const box=$("#rcTop");if(!box)return;const L=cards(),c=rcCur();
  box.innerHTML=`<div class="card"><div class="ci-grid">${L.length?`<div class="field"><label for="rcSel">Your route cards</label><select id="rcSel">${L.map(x=>`<option value="${x.id}"${x.id===c.id?" selected":""}>${esc(x.name||"Untitled card")}</option>`).join("")}</select></div>`:""}
      <div class="field"><label for="rcA">Map area</label><select id="rcA">${Object.entries(MAPS).map(([a,m])=>`<option value="${a}"${a===(c?c.a:S.marea)?" selected":""}>${esc(m.name)}</option>`).join("")}</select></div>
      <div class="field"><label for="rcFrom">Start from a route</label><select id="rcFrom"><option value="">Blank card</option>${hillOpts("",c?c.a:S.marea)}</select></div>
      ${c?`<div class="field"><label for="rcName">Card name</label><input id="rcName" type="text" maxlength="60" value="${esc(c.name)}" placeholder="Name this route"></div>`:""}</div>
    <div class="ci-acts"><button class="btn" data-rc="new">New card</button>${c?`<button class="btn" data-rc="del">Delete this card</button>`:""}</div></div>`;
  const go=()=>{rcDraw(true);rcBody()};if(window.L)go();else window.addEventListener("load",go,{once:true});
  const a=c?c.a:S.marea;if(!hgt[a])hgtLoad(a).then(()=>{if(!$("#v-routecard").hidden)rcBody()}).catch(()=>{rcNoH=a;rcBody()})}
let rcNoH="";
function rcDraw(fit){const c=rcCur(),a=c?c.a:MAPS[S.marea]?S.marea:"brecon";if(!window.L||$("#v-routecard").hidden)return;
  if(!rcMap||rcArea!==a){if(rcMap)rcMap.remove();rcMap=areaMap("rcMap",a);rcArea=a;rcLayer=null;rcMap.doubleClickZoom.disable();rcMap.on("click",e=>rcAdd([e.latlng.lng,e.latlng.lat]));
    const seen=new Set();ROUTES.filter(r=>r.mapid===a).forEach(r=>r.cps.forEach(p=>{const k=p.E+":"+p.N;if(seen.has(k)||!mapHas(a,[[p.E,p.N]]))return;seen.add(k);L.circleMarker([p.N,p.E],{radius:9,color:"#1e4d9c",weight:2.5,fillColor:"#fff",fillOpacity:.75,bubblingMouseEvents:false}).bindTooltip(p.name).on("click",()=>rcAdd([p.E,p.N],p)).addTo(rcMap)}))}
  rcMap.invalidateSize();if(rcLayer)rcLayer.remove();rcLayer=L.layerGroup().addTo(rcMap);if(!c)return;
  const pts=c.cps.slice(1).flatMap((p,i)=>rcLine(c,i+1));if(pts.length){const ll=pts.map(([E,N])=>[N,E]);L.polyline(ll,{color:"#fff",weight:8,opacity:.75,interactive:false}).addTo(rcLayer);L.polyline(ll,{color:"#bf5418",weight:4.5,interactive:false}).addTo(rcLayer)}
  c.cps.forEach((p,i)=>L.marker([p.N,p.E],{draggable:true,keyboard:false,icon:L.divIcon({className:"cpicon"+(i?"":" s"),html:i?String(i):"S",iconSize:[22,22]})}).on("dragend",e=>{const q=e.target.getLatLng(),d=rcCur(),x=d.cps[i];if(rcIn(d,[q.lng,q.lat])){if(ROUTES.some(r=>r.cps.some(k=>k.name===x.name)))x.name="";x.E=Math.round(q.lng);x.N=Math.round(q.lat);x.h=null;rcCut(d,i);rcSave(d);rcMsg=`Moved to ${gRef([x.E,x.N],mapGrid(d.a).ie)}.`}else rcMsg="That's off the edge of this map.";rcBody()}).addTo(rcLayer));
  if(fit&&rcFit&&c.cps.length>1){rcMap.fitBounds(L.latLngBounds((pts.length?pts:c.cps.map(p=>[p.E,p.N])).map(([E,N])=>[N,E])).pad(.12));rcFit=false}}
function rcBody(){rcDraw();const c=rcCur(),n=c?c.cps.length:0,ie=c&&mapGrid(c.a).ie,k=c?rcCalc(c):null;rcStat();$("#rcUndo").hidden=!n;
  $("#rcPts").innerHTML=!n?`<p class="empty">Tap the map to add your start point, then each checkpoint in the order you'll walk them. The blue rings are known checkpoints: tap one to use its name and exact position.</p>`
    :`<h3>Checkpoints</h3><ol class="rcpts">${c.cps.map((p,i)=>`<li class="card"><div class="rcrow"><span class="cpn">${i||"S"}</span><input type="text" maxlength="60" data-rcf="name:${i}" value="${esc(p.name)}" placeholder="${esc(rcName(c,i))}" aria-label="Name of checkpoint ${i||"S, the start"}">
      <button class="iconbtn" data-rcmv="${i}:-1" ${i?"":"disabled"} aria-label="Move ${esc(rcName(c,i))} earlier">↑</button><button class="iconbtn" data-rcmv="${i}:1" ${i<n-1?"":"disabled"} aria-label="Move ${esc(rcName(c,i))} later">↓</button><button class="iconbtn" data-rcrm="${i}" aria-label="Remove ${esc(rcName(c,i))}">✕</button></div>
      <span class="mono muted">${gRef([p.E,p.N],ie)}${k.h[i]!=null?` · ${p.h!=null?"":"about "}${Math.round(k.h[i])} m`:""}</span>
      ${i?`<input type="text" maxlength="300" data-rcf="note:${i}" value="${esc(p.note)}" placeholder="Notes: handrails, hazards, escape route" aria-label="Notes for the leg to ${esc(rcName(c,i))}">`:""}</li>`).join("")}</ol>`;
  $("#rcTime").innerHTML=n<2?"":`<div class="card"><h3>Timings</h3><div class="ci-grid"><div class="field" style="grid-column:1/-1"><label for="rcSpd">Speed on the flat</label><select id="rcSpd" data-rcs="spd">${RCSPD.map(([v,l])=>`<option value="${v}"${+v===c.spd?" selected":""}>${l}</option>`).join("")}</select></div>
      <div class="field"><label for="rcStop">Stop at each checkpoint (min)</label><input id="rcStop" data-rcs="stop" type="number" inputmode="numeric" min="0" max="120" value="${c.stop}"></div>
      <div class="field"><label for="rcDate">Date</label><input id="rcDate" data-rcs="date" type="date" value="${c.date}"></div><div class="field"><label for="rcOut">Set off</label><input id="rcOut" data-rcs="out" type="time" value="${c.out}"></div>
      <div class="field"><label for="rcM">Magnetic angle on your map (°)</label><input id="rcM" data-rcs="mag" type="number" inputmode="decimal" min="0" max="30" step="0.5" value="${c.mag}" placeholder="Blank for grid only"></div><div class="field"><label for="rcWE">Magnetic north is</label><select id="rcWE" data-rcs="we"><option value="w"${c.we==="w"?" selected":""}>West of grid north</option><option value="e"${c.we==="e"?" selected":""}>East of grid north</option></select></div></div></div>`;rcLegs()}
/* The table is redrawn on its own after a change, so the field you're typing in keeps the keyboard */
function rcLegs(){const c=rcCur(),n=c?c.cps.length:0,k=c?rcCalc(c):null;
  $("#rcLegs").innerHTML=n<2?"":`<div class="card"><h3>Route card</h3><div class="stat"><div><b>${k.km.toFixed(1)} km</b><span>Distance</span></div><div><b>${k.known?k.up+" m":"–"}</b><span>Climb</span></div><div><b>${hm(Math.round(k.mins))}</b><span>With stops</span></div><div><b>${k.end}</b><span>Finish</span></div></div>
      ${rcTable(c,k,false)}${k.known?"":`<p class="warn">${rcNoH===c.a?"Climb needs the height data for this area, which isn't saved on this phone. Open this screen once with signal, or save the area on the Maps screen.":"Some of this route is off the edge of the map, or the height data is still loading, so climb and times leave those legs out."}</p>`}
      <p class="muted" style="font-size:var(--t3)">${rcRule(c)}</p>
      <div class="ci-acts"><button class="btn solid" data-rc="print">Print or save as PDF</button><button class="btn" data-rc="share">${navigator.share?"Share as text":"Copy as text"}</button><button class="btn" data-rc="gpx">GPX file</button><a class="btn" href="#track" data-nvgo="card:${c.id}">Follow with GPS</a><a class="btn" href="#back" data-ebroute="card:${c.id}">Expected back message</a></div>
      <p class="muted" id="rcOutMsg" role="status" style="font-size:var(--t3)">Saved on this phone. It opens with no signal.</p></div>`}
const rcRule=c=>`${c.spd} km/h on the flat plus 1 minute for every 10 m of climb (Naismith's rule), and ${c.stop} minutes at each checkpoint. ${c.cps.some((p,i)=>i&&!p.via)?"Straight legs are measured point to point, so the ground you walk will be longer: add checkpoints where the path bends. ":""}Climb comes from 30 m height data and misses small ups and downs. Check every leg against your map for crags, water and firing ranges.`;
function rcTable(c,k,print){const m=c.mag!=="";
  return `<div class="tbl"><table class="rctab"><thead><tr><th>Leg</th><th>To</th><th>${m?"Grid / mag":"Grid"}</th><th>Dist</th><th>Climb</th><th>${print?"Time":"Time, arrive"}</th>${print?"<th>Arrive</th>":""}${print?"<th class=\"rcnote\">Notes</th>":""}</tr></thead><tbody>${k.legs.map(l=>`<tr><td class="num">${l.i}</td><td>${esc(rcName(c,l.i))}<br><small class="mono">${gRef([c.cps[l.i].E,c.cps[l.i].N],mapGrid(c.a).ie)}</small></td><td class="num">${deg3(l.brg)}${m?`<br>${deg3(l.mag)} M`:""}</td><td class="num">${l.km.toFixed(1)} km${l.path?"<br><small>by path</small>":""}</td><td class="num">${l.up==null?"–":`+${l.up} m<br><small>−${l.dn} m</small>`}</td><td class="num">${rcMin(l.min)}${print?`</td><td class="num">${l.clock}`:`<br><b>${l.clock}</b>`}</td>${print?`<td class="rcnote">${esc(c.cps[l.i].note)}</td>`:""}</tr>`).join("")}</tbody></table></div>`}
function rcPrint(){const c=rcCur(),k=rcCalc(c),ie=mapGrid(c.a).ie,s=c.cps[0],d=parseD(c.date),[la,lo]=gWGS(s.E,s.N,ie),sun=d?sunTimes(d,la,lo):null;let o=$("#cardPrint");if(!o){o=document.createElement("div");o.id="cardPrint";o.dataset.nounit="";document.body.append(o)}
  const names=c.cps.map((_,i)=>"p"+i),sk={name:c.name||"route",cps:c.cps.map((p,i)=>({E:p.E,N:p.N,name:names[i]})),pts:names,track:c.cps.slice(1).flatMap((p,i)=>rcLine(c,i+1))};
  o.innerHTML=`<h1>${esc(c.name||"Route card")}</h1><p><b>${esc(MAPS[c.a].name)}</b> · ${ie?"Irish Grid":"National Grid"}${d?` · ${fmtDY(d)}`:""} · Set off ${c.out} · Finish ${k.end}${sun?` · Sunrise ${hhmm(sun.rise)}, sunset ${hhmm(sun.set)}`:""}</p>
    <p>Start: <b>${esc(rcName(c,0))}</b>, ${gRef([s.E,s.N],ie)} · ${k.km.toFixed(1)} km${k.known?` · ${k.up} m climb`:""} · ${hm(Math.round(k.mins))} with stops${c.mag!==""?` · Magnetic north ${c.mag}° ${c.we==="w"?"west":"east"} of grid`:""}</p>
    ${rcTable(c,k,true)}<div class="rcsk">${mapSVG(sk)}</div><p><small>${rcRule(c)} Sketch on the 1 km grid, north up. In an emergency call 999, ask for Police, then Mountain Rescue. Made with Bergen.</small></p>`;
  document.body.classList.add("printcard");window.print()}
function rcText(c){const k=rcCalc(c),ie=mapGrid(c.a).ie;return [`Route card: ${c.name||"Untitled"} (${MAPS[c.a].name})`,`${k.km.toFixed(1)} km, ${k.known?k.up+" m climb, ":""}${hm(Math.round(k.mins))} with stops. Set off ${c.out}, finish ${k.end}.`,`S ${rcName(c,0)}, ${gRef([c.cps[0].E,c.cps[0].N],ie)}`,...k.legs.map(l=>`${l.i} ${rcName(c,l.i)}, ${gRef([c.cps[l.i].E,c.cps[l.i].N],ie)}: ${deg3(l.brg)} grid${l.mag==null?"":`, ${deg3(l.mag)} magnetic`}, ${l.km.toFixed(1)} km, ${l.up==null?"":`+${l.up} m, `}${rcMin(l.min)}, arrive ${l.clock}${c.cps[l.i].note?`. ${c.cps[l.i].note}`:""}`)].join("\n")}
function rcGPX(c){const r=hillRoute("card:"+c.id),at=(E,N)=>{const [a,b]=gWGS(E,N,r.ie);return `lat="${a.toFixed(6)}" lon="${b.toFixed(6)}"`},pt=(t,p)=>`<${t} ${at(p.E,p.N)}>${p.h?`<ele>${p.h}</ele>`:""}<name>${esc(p.n)}</name><desc>${r.ie?"Irish grid":"OS grid"} ${esc(p.gr)}</desc></${t}>`;
  return `<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="Bergen: TAB Prep" xmlns="http://www.topografix.com/GPX/1/1"><metadata><name>${esc(r.name)}</name></metadata>${r.cps.map(p=>pt("wpt",p)).join("")}<rte><name>${esc(r.name)}</name>${r.cps.map(p=>pt("rtept",p)).join("")}</rte><trk><name>${esc(r.name)}</name><trkseg>${r.line.map(p=>`<trkpt ${at(p[0],p[1])}/>`).join("")}</trkseg></trk></gpx>`}
async function rcAct(a){const c=rcCur(),say=t=>{const m=$("#rcOutMsg");if(m)m.textContent=t};
  if(a==="new"){rcNew(c?c.a:S.marea);rcMsg="";renderCard();return}
  if(a==="undo"&&c){c.cps.pop();rcSave(c);rcMsg="";rcBody();return}
  if(a==="fit"){rcFit=true;rcDraw(true);return}
  if(a==="ref"){const i=$("#rcRef"),ar=c?c.a:S.marea,p=gParse(i.value,ar);if(!p||!mapHas(ar,[p])){rcMsg=p?`That's outside the ${MAPS[ar].name} map.`:"Type a grid reference with an even number of figures, such as 012 215.";rcStat();return}i.value="";rcAdd(p);if(rcMap)rcMap.panTo([p[1],p[0]]);return}
  if(!c)return;
  if(a==="del"){if(!armed("rcdel")){rcMsg="Tap Delete again to remove this card.";rcStat();return}store.set("cards",cards().filter(x=>x.id!==c.id));rcMsg="Card deleted.";rcFit=true;renderCard();return}
  if(a==="print")rcPrint();
  if(a==="gpx"){const r=await hillFile(rcGPX(c),`${(c.name||"route-card").toLowerCase().replace(/[^a-z0-9]+/g,"-")}.gpx`,"application/gpx+xml",c.name||"Route card");if(r)say(r==="shared"?"GPX shared.":"GPX saved to your downloads.")}
  if(a==="share"){const t=rcText(c);if(navigator.share){try{await navigator.share({text:t})}catch(e){}}else{try{await navigator.clipboard.writeText(t);say("Copied.")}catch(e){say("Copy was blocked. Use Print instead.")}}}}
window.addEventListener("afterprint",()=>document.body.classList.remove("printcard"));

/* ---------- events for hill days ---------- */
document.addEventListener("click",ev=>{const t=ev.target;
  const g=t.closest("[data-nvgo]");if(g){const id=g.dataset.nvgo;if(!trk)nvPick={id,rev:false};else if(!trk.nav)nvStart(id,false);else toast("You're already following a route");return}
  const n=t.closest("[data-nv]");if(n){const a=n.dataset.nv,r=nvGet();unlockAudio();
    if(a==="map"&&r){S.marea=r.a;S.mroute=r.id;save();location.hash="#maps";setTimeout(()=>{if(locWatch===null)toggleLocate();document.querySelector("#v-maps .mapwrap").scrollIntoView({block:"center"})},400);return}
    if(a==="stop"){if(!armed("nvstop")){toast("Tap again to stop guiding");return}nvStop()}
    if(a==="back")nvStep(-1);if(a==="skip")nvStep(1);renderTrack();return}
  const e=t.closest("[data-ebroute]");if(e){if(!ebOut()){ebForm();Object.assign(ebF,{route:e.dataset.ebroute,auto:true});ebAuto();store.set("backForm",ebF)}ebMsg="";return}
  const s=t.closest("[data-ebsend]");if(s){const [k,h]=s.dataset.ebsend.split(":");ebDo(k,h,ev);return}
  const l=t.closest("[data-eblate]");if(l){ebLate=ebLate===+l.dataset.eblate?0:+l.dataset.eblate;ebMsg="";renderBack();return}
  const b=t.closest("[data-eb]");if(b){const a=b.dataset.eb,o=ebOut();if(!o)return;
    if(a==="ics"){hillFile(ebICS(o),"check-in-reminder.ics","text/calendar","Check in").then(r=>{const m=$("#ebIcs");if(r&&m)m.textContent=`Open the file and add it to your calendar. If nothing opens, set an alarm on your phone for ${ebTime(o.back)}.`});return}
    if(a==="cancel"&&!armed("ebcancel")){ebMsg=`Tap Cancel again to clear this. Tell ${ebWho(o)} too, or they'll still raise the alarm.`;ebStatus();window.scrollTo(0,0);return}
    store.set("back",null);ebF=null;ebLate=0;ebMsg=a==="done"?"Good. Welcome back.":"Cancelled.";renderBack();window.scrollTo(0,0);return}
  const f=t.closest("[data-rcfrom]");if(f){rcFrom(f.dataset.rcfrom);return}
  const a=t.closest("[data-rc]");if(a){rcAct(a.dataset.rc);return}
  const mv=t.closest("[data-rcmv]");if(mv){const c=rcCur(),[i,d]=mv.dataset.rcmv.split(":").map(Number),j=i+d;if(!c.cps[j])return;[c.cps[i],c.cps[j]]=[c.cps[j],c.cps[i]];rcCut(c,Math.min(i,j));rcCut(c,Math.max(i,j));rcSave(c);rcBody();const x=document.querySelector(`[data-rcmv="${j}:${d}"]`);if(x)x.focus();return}
  const rm=t.closest("[data-rcrm]");if(rm){const c=rcCur(),i=+rm.dataset.rcrm;c.cps.splice(i,1);if(c.cps[i])c.cps[i].via=null;if(c.cps[0])c.cps[0].via=null;rcSave(c);rcBody()}});
document.addEventListener("toggle",e=>{if(e.target.classList&&e.target.classList.contains("nvlist"))nvOpen=e.target.open},true);
document.addEventListener("input",ev=>{const t=ev.target;if(t.dataset.ebF&&t.tagName!=="SELECT"&&ebF)ebChange(t)});
document.addEventListener("keydown",e=>{if(e.key==="Enter"&&e.target.id==="rcRef"){e.preventDefault();rcAct("ref")}});
document.addEventListener("change",ev=>{const t=ev.target;
  if(t.id==="nvSel"){if(trk){nvStart(t.value,false)}else nvPick={id:t.value,rev:false};renderTrack();const s=$("#nvSel");if(s)s.focus();return}
  if(t.id==="nvRev"){nvPick.rev=t.checked;return}
  if(t.dataset.ebF&&t.tagName==="SELECT"&&ebF){ebChange(t);return}
  if(t.dataset.ebkit&&ebF){const k=EBKIT[+t.dataset.ebkit];ebF.kit=t.checked?[...ebF.kit,k]:ebF.kit.filter(x=>x!==k);store.set("backForm",ebF);ebRefresh();return}
  if(t.id==="rcSel"){store.set("cardOpen",t.value);rcFit=true;rcMsg="";renderCard();return}
  if(t.id==="rcFrom"&&t.value){rcFrom(t.value);renderCard();return}
  if(t.id==="rcA"){const c=rcCur();rcMsg="";if(c&&!c.cps.length){c.a=t.value;rcSave(c)}else rcNew(t.value);renderCard();return}
  if(t.id==="rcName"){const c=rcCur();c.name=t.value.trim();rcSave(c);const o=$("#rcSel");if(o&&o.selectedOptions[0])o.selectedOptions[0].textContent=c.name||"Untitled card";return}
  if(t.dataset.rcf){const [k,i]=t.dataset.rcf.split(":"),c=rcCur();c.cps[+i][k]=t.value.trim();rcSave(c);rcLegs();return}
  if(t.dataset.rcs){const c=rcCur(),k=t.dataset.rcs;c[k]=k==="spd"||k==="stop"?+t.value||(k==="spd"?4:0):k==="mag"?t.value===""?"":+t.value:t.value;rcSave(c);rcLegs()}});
