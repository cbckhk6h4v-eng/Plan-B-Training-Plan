/* ================= added features: tracker, sets & rest timer, calendar, check-in, drills, missed sessions, kit ================= */
["sets","checkin","moves","kit","freetabs"].forEach(k=>{S[k]=store.get(k,k==="freetabs"?[]:{});KEYS.push(k)});
S.darea=store.get("darea","All");S.calTime=store.get("calTime","06:30");KEYS.push("darea","calTime");

/* ---------- shared helpers ---------- */
function blockWeekOn(d){ /* which phase/week a date falls in, like locateToday() */
  const p=plan();
  for(const id of ["bgpp","bspp","hgpp","spp1","spp2"]){if(p[id]){const w=Math.floor((d-p[id])/(7*864e5));if(w>=0&&w<8)return {id,week:w+1}}}
  if(p.maint&&p.maintWeeks>0){const w=Math.floor((d-p.maint)/(7*864e5));if(w>=0&&w<p.maintWeeks){const left=p.maintWeeks-w;return {id:"maint",week:8-((left-1)%8)}}}
  return null;
}
/* the week's layout with any missed-session moves applied */
function weekSched(ph,wk,opt){
  const sched=ph.sched[opt].map(d=>[d[0].slice(),d[1]]);
  (S.moves[`${ph.id}:${wk}:${opt}`]||[]).forEach(m=>{
    if(m.skip||m.to==null)return;
    const f=sched[m.from];f[0]=f[0].filter(k=>!m.ks.includes(k));if(!f[0].length)sched[m.from]=[["rest"]];
    sched[m.to]=[m.ks.slice(),m.join];
  });
  return sched;
}
const isKey=k=>SESS[k]&&SESS[k][1];
function exKg(ph,ex,w){
  const L=ex.load,bw=+S.bw||0;
  if(L.type==="pct"){const got=liftRM(ph.id,L.lift);return got?r25(got.rm*L.pct[w]/100):null}
  if(L.type==="bw"&&bw){const [a,b]=L.f[w].split("/").map(Number);return r25(bw*a/b)}
  return null;
}
const restSecs=ph=>Math.max(...(ph.rest.match(/\d+/g)||["2"]).map(Number))*60;
const mmss=s=>{s=Math.max(0,Math.round(s));return `${Math.floor(s/60)}:${String(s%60).padStart(2,"0")}`};
const hms=ms=>{const s=Math.floor(ms/1000);const h=Math.floor(s/3600),m=Math.floor(s%3600/60),x=s%60;return (h?h+":"+String(m).padStart(2,"0"):m)+":"+String(x).padStart(2,"0")};

/* ---------- 2. set-by-set logging + rest timer ---------- */
function setsBtn(ph,sk,i,ex){
  const k=logKey(ph.id,S.week,sk,i),n=ex.sets[S.week-1],got=(S.sets[k]||[]).filter(x=>x&&x.done).length;
  return `<button class="setbtn${got>=n?" full":""}" data-sets="${sk}:${i}">${got>=n?"✓ All sets done":`Log sets ${got}/${n}`}</button>`;
}
let setsCtx=null;
function openSets(sk,i){
  const ph=BYID[S.phase],ex=ph[sk].ex[i],w=S.week-1;setsCtx={sk,i};
  const k=logKey(ph.id,S.week,sk,i),n=ex.sets[w],reps=ex.reps[w],kg=exKg(ph,ex,w),arr=S.sets[k]||[];
  const weighted=!["corr","text"].includes(ex.load.type);
  $("#setsSheet").innerHTML=`<div class="top"><div><div class="eyebrow">${esc(ph.name)} · week ${S.week} · ${esc(ph[sk].title)}</div><h3 id="setsTitle" style="font-size:1.6rem">${esc(ex.name)}</h3>
    <p class="muted">Target ${n} × ${reps}${kg?` at ${fmtKg(kg)} kg`:""}. Rest ${esc(ph.rest)} between sets: tick a set and the timer starts.</p></div><button class="x" data-closesets aria-label="Close">✕</button></div>
    ${Array.from({length:n},(_,j)=>{const v=arr[j]||{};return `<div class="setrow${v.done?" done":""}"><span class="n">Set ${j+1}</span>
      ${weighted?`<input type="number" inputmode="decimal" step="0.5" min="0" data-setf="${j}:kg" value="${esc(v.kg??"")}" placeholder="${kg?fmtKg(kg):"kg"}" aria-label="Set ${j+1} kg"><span class="muted">×</span>`:`<span></span><span></span>`}
      <input type="number" inputmode="numeric" min="0" step="1" data-setf="${j}:reps" value="${esc(v.reps??"")}" placeholder="${reps==="max"?"max":reps}" aria-label="Set ${j+1} reps">
      <button class="ok" data-setok="${j}" aria-label="${v.done?"Undo set":"Set done"} ${j+1}">✓</button></div>`}).join("")}
    <p class="muted" style="font-size:.85rem">Leave a box empty to use the target. Your heaviest completed set fills in "Top set" for your progress charts.</p>`;
  $("#setsOverlay").hidden=false;document.body.style.overflow="hidden";
}
function closeSets(){$("#setsOverlay").hidden=true;document.body.style.overflow="";setsCtx=null;rerenderPhaseKeep()}
function setDone(j){
  const ph=BYID[S.phase],{sk,i}=setsCtx,ex=ph[sk].ex[i],w=S.week-1,k=logKey(ph.id,S.week,sk,i);
  const arr=S.sets[k]=S.sets[k]||[],v=arr[j]=arr[j]||{};
  if(v.done){v.done=false}else{
    const kgIn=$(`[data-setf="${j}:kg"]`),rIn=$(`[data-setf="${j}:reps"]`),kg=exKg(ph,ex,w);
    v.kg=kgIn?(kgIn.value||(kg?String(kg):"")):"";v.reps=rIn.value||(typeof ex.reps[w]==="number"?String(ex.reps[w]):"");v.done=true;v.date=isoLocal(today());
    if(j<ex.sets[w]-1)startRest(restSecs(ph),`Rest before set ${j+2}`);
  }
  const best=arr.filter(x=>x&&x.done&&+x.kg>0&&+x.reps>0).sort((a,b)=>oneRM(+b.kg,+b.reps)-oneRM(+a.kg,+a.reps))[0];
  if(best&&ex.load.type!=="corr"&&ex.load.type!=="text"&&ex.load.type!=="bw")S.log[k]={kg:best.kg,reps:best.reps,date:S.log[k]?.date||best.date};
  save();openSets(sk,i);
}
let restEnd=store.get("restEnd",0),restLbl=store.get("restLbl","Rest"),restTick=null,actx=null;
function unlockAudio(){try{actx=actx||new (window.AudioContext||window.webkitAudioContext)();if(actx.state==="suspended")actx.resume()}catch(e){}}
function beep(){try{if(!actx)return;[0,0.35,0.7].forEach(t=>{const o=actx.createOscillator(),g=actx.createGain();o.frequency.value=880;o.connect(g);g.connect(actx.destination);g.gain.setValueAtTime(.25,actx.currentTime+t);g.gain.exponentialRampToValueAtTime(.001,actx.currentTime+t+.25);o.start(actx.currentTime+t);o.stop(actx.currentTime+t+.3)})}catch(e){}try{navigator.vibrate&&navigator.vibrate([300,150,300])}catch(e){}}
function startRest(secs,lbl){unlockAudio();restEnd=Date.now()+secs*1000;restLbl=lbl||"Rest";store.set("restEnd",restEnd);store.set("restLbl",restLbl);runRest()}
function runRest(){
  const bar=$("#restBar");clearInterval(restTick);
  if(!restEnd){bar.hidden=true;return}
  const tick=()=>{const left=(restEnd-Date.now())/1000;
    if(left<=0){if(!bar.classList.contains("over")){beep();bar.classList.add("over");$("#restLbl").textContent="Rest over";$("#restTime").textContent="Next set";
        setTimeout(()=>{if(restEnd&&Date.now()>restEnd){restEnd=0;store.set("restEnd",0);bar.hidden=true;bar.classList.remove("over")}},8000)}return}
    bar.classList.remove("over");$("#restLbl").textContent=restLbl;$("#restTime").textContent=mmss(left)};
  bar.hidden=false;tick();restTick=setInterval(tick,250);
}

/* ---------- 1. tab tracker ---------- */
let trk=store.get("trk",null),watchId=null,wakeLock=null,trkTick=null,trkMsg="";
const M_PER_MI=1609.344;
function hav(a,b){const R=6371000,r=Math.PI/180,dla=(b[0]-a[0])*r,dlo=(b[1]-a[1])*r;const x=Math.sin(dla/2)**2+Math.cos(a[0]*r)*Math.cos(b[0]*r)*Math.sin(dlo/2)**2;return 2*R*Math.asin(Math.sqrt(x))}
const trkElapsed=()=>trk?trk.elapsed+(trk.running?Date.now()-trk.runStart:0):0;
function tabChoices(){
  const out=[],seen=new Set(),add=(id,wk)=>{const ph=BYID[id];if(!ph)return;Object.keys(ph.tabs).forEach(k=>{const t=ph.tabs[k].weeks[wk-1],key=`${id}:${wk}:${k}`;if(!t||seen.has(key))return;seen.add(key);
    out.push({key,label:`${ph.name} wk ${wk} · ${ph.tabs[k].title} · ${t.kg} kg, ${t.mi==="max"?"max distance":t.mi+" mi"}`,t})})};
  const loc=locateToday();if(loc&&loc.id)add(loc.id,loc.week);add(S.phase,S.week);
  out.push({key:"",label:"Free tab (not in the plan)",t:null});return out;
}
let trkPick=null;
function trkTarget(t){if(!t)return null;const r=paceRange(t.pace);return {kg:t.kg,mi:typeof t.mi==="number"?t.mi:null,pace:r?r[1]:null,paceTxt:paceText(t),test:typeof t.pace==="object"?t.pace.test:null}}
function renderTrack(){
  const box=$("#trackBox");if(!box)return;
  if(!trk){
    const ch=tabChoices();if(trkPick===null||!ch.some(c=>c.key===trkPick))trkPick=ch[0].key;
    const last=store.get("lasttrk",null);
    box.innerHTML=`<div class="card"><label for="trkSel" class="muted" style="font-size:.85rem">Which tab?</label><select id="trkSel">${ch.map(c=>`<option value="${c.key}"${c.key===trkPick?" selected":""}>${esc(c.label)}</option>`).join("")}</select>
      ${(()=>{const c=ch.find(x=>x.key===trkPick),tg=trkTarget(c&&c.t);return tg?`<div class="trk-target"><span class="fact">${tg.kg} kg</span>${tg.mi?`<span class="fact">${tg.mi} miles</span>`:""}<span class="fact">${esc(tg.paceTxt)}</span></div>`:""})()}
      <p class="muted" style="font-size:.88rem">Your phone will ask to use your location: allow it. Location is only used on this phone and never sent anywhere.</p></div>
      <div class="trk-acts"><button class="btn go" data-trkact="start">Start tab</button></div>
      ${trkMsg?`<p class="warn">${esc(trkMsg)}</p>`:""}
      ${last?`<div class="card"><div class="ch"><h3>Last tab</h3><span class="muted mono">${esc(last.date)}</span></div><div class="stat"><div><b>${last.mi.toFixed(2)} mi</b><span>Distance</span></div><div><b>${esc(last.time)}</b><span>Time</span></div>${last.mi>0?`<div><b>${(last.ms/60000/last.mi).toFixed(1)}</b><span>min/mile</span></div>`:""}</div>${trackSVG(last.pts)}<p class="muted" style="font-size:.85rem">${esc(last.saved)}</p></div>`:""}${tracksList()}`;
    return;
  }
  const tg=trk.target,el=trkElapsed(),mi=trk.dist/M_PER_MI,avg=mi>0.05?el/60000/mi:null;
  let cur=null;const rc=trk.recent||[];if(rc.length>1){const a=rc[0],b=rc[rc.length-1],dm=(b[1]-a[1])/M_PER_MI;if(dm>0.03)cur=(b[0]-a[0])/60000/dm}
  let ahead="";if(tg&&tg.pace&&mi>0.1){const diff=mi*tg.pace-el/60000;ahead=`<div><b class="${diff>=0?"ahead":"behind"}">${diff>=0?"+":"−"}${mmss(Math.abs(diff)*60)}</b><span>${diff>=0?"Ahead of":"Behind"} target pace</span></div>`}
  let proj="";if(tg&&tg.mi&&avg)proj=`<div><b>${hm(avg*tg.mi)}</b><span>Finish time for ${tg.mi} mi at this pace</span></div>`;
  const acc=trk.acc;
  $("#trackBox").innerHTML=`<div class="eyebrow">${esc(trk.label)}${tg?` · target ${esc(tg.paceTxt)}`:""}</div>
    <div class="gps"><i class="${acc==null?"":acc<=20?"ok":"weak"}"></i>${acc==null?"Waiting for GPS…":`GPS ±${Math.round(acc)} m`}${trk.running?"":" · paused"}</div>
    <div class="trk-big"><div class="main"><b id="trkTime">${hms(el)}</b><span>Time</span></div>
      <div><b>${mi.toFixed(2)}</b><span>Miles${tg&&tg.mi?` of ${tg.mi}`:""}</span></div>
      <div><b>${avg?avg.toFixed(1):"–"}</b><span>Average min/mile</span></div>
      <div><b>${cur?cur.toFixed(1):"–"}</b><span>Current min/mile</span></div>
      ${ahead||`<div><b>${(trk.dist/1000).toFixed(2)}</b><span>Kilometres</span></div>`}${proj}</div>
    <div class="trk-acts">${trk.running?`<button class="btn" data-trkact="pause">Pause</button>`:`<button class="btn go" data-trkact="resume">Resume</button>`}<button class="btn stop" data-trkact="finish">Finish &amp; save</button></div>
    ${trkMsg?`<p class="warn">${esc(trkMsg)}</p>`:""}
    ${trk.pts.length>1?trackSVG(trk.pts):""}
    <button class="btn" data-trkact="discard" style="justify-self:start">Discard this tab</button>`;
}
function trackSVG(pts){
  if(!pts||pts.length<2)return "";const la=pts.map(p=>p[0]),lo=pts.map(p=>p[1]),c=Math.cos(la[0]*Math.PI/180);
  const x0=Math.min(...lo),x1=Math.max(...lo),y0=Math.min(...la),y1=Math.max(...la),w=Math.max((x1-x0)*c,1e-5),h=Math.max(y1-y0,1e-5),s=280/Math.max(w,h);
  const P=pts.map(p=>`${(10+(p[1]-x0)*c*s).toFixed(1)},${(10+(y1-p[0])*s).toFixed(1)}`).join(" ");
  return `<svg class="trk-svg" viewBox="0 0 ${Math.ceil(w*s+20)} ${Math.ceil(h*s+20)}" role="img" aria-label="Shape of your route"><polyline points="${P}" fill="none" stroke="var(--key)" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/><circle cx="${P.split(" ")[0].split(",")[0]}" cy="${P.split(" ")[0].split(",")[1]}" r="5" fill="var(--sup)"/></svg>`;
}
async function keepAwake(on){try{if(on&&"wakeLock" in navigator&&!wakeLock){wakeLock=await navigator.wakeLock.request("screen");wakeLock.addEventListener("release",()=>{wakeLock=null})}if(!on&&wakeLock){await wakeLock.release();wakeLock=null}}catch(e){}}
document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible"&&trk&&trk.running)keepAwake(true)});
function watchGPS(on){
  if(on&&watchId==null&&navigator.geolocation){watchId=navigator.geolocation.watchPosition(onPos,err=>{trkMsg=err.code===1?"Location is blocked. On iPhone: Settings → Privacy & Security → Location Services → Safari Websites → While Using the App.":"GPS can't get a fix yet. Move into the open and wait a moment.";renderTrack()},{enableHighAccuracy:true,maximumAge:0,timeout:30000})}
  if(!on&&watchId!=null){navigator.geolocation.clearWatch(watchId);watchId=null}
}
function onPos(p){
  if(!trk)return;const c=p.coords;trk.acc=c.accuracy;trkMsg="";
  if(trk.running&&c.accuracy<=35){
    const pt=[c.latitude,c.longitude,p.timestamp||Date.now()];
    if(trk.last){const d=hav(trk.last,pt),dt=(pt[2]-trk.last[2])/1000;
      if(d>=5&&!(dt>0&&d/dt>7)){trk.dist+=d;trk.last=pt;(trk.recent=trk.recent||[]).push([trkElapsed(),trk.dist]);while(trk.recent.length>2&&trk.recent[trk.recent.length-1][0]-trk.recent[0][0]>300000)trk.recent.shift();
        const lp=trk.pts[trk.pts.length-1];if(!lp||hav(lp,pt)>=15)trk.pts.push([+pt[0].toFixed(5),+pt[1].toFixed(5),Math.round(pt[2]/1000)])}}
    else{trk.last=pt;trk.pts.push([+pt[0].toFixed(5),+pt[1].toFixed(5),Math.round(pt[2]/1000)])}
    store.set("trk",trk);
  }
  if(!$("#v-track").hidden)renderTrack();
}
function trkAction(a){
  if(a==="start"){if(!navigator.geolocation){trkMsg="This browser can't use GPS.";renderTrack();return}
    const c=tabChoices().find(x=>x.key===trkPick)||{key:"",label:"Free tab",t:null};
    trk={key:c.key,label:c.label,target:trkTarget(c.t),elapsed:0,runStart:Date.now(),running:true,dist:0,last:null,pts:[],recent:[],acc:null,date:isoLocal(today())};
    store.set("trk",trk);watchGPS(true);keepAwake(true);startTrkTick()}
  if(a==="pause"&&trk){trk.elapsed=trkElapsed();trk.running=false;trk.last=null;store.set("trk",trk);watchGPS(false);keepAwake(false)}
  if(a==="resume"&&trk){trk.running=true;trk.runStart=Date.now();trk.last=null;store.set("trk",trk);watchGPS(true);keepAwake(true);startTrkTick()}
  if(a==="discard"&&trk){if(!confirmDiscard())return renderTrack();trk=null;store.set("trk",null);watchGPS(false);keepAwake(false)}
  if(a==="finish"&&trk){
    if(trk.dist<80){if(!confirmDiscard("Under 0.05 miles recorded, so there's nothing to save. Tap Finish again to close it without saving."))return renderTrack();trk=null;store.set("trk",null);watchGPS(false);keepAwake(false);trkMsg="";return renderTrack()}
    const ms=trkElapsed(),mi=trk.dist/M_PER_MI,mins=ms/60000,time=`${Math.floor(mins/60)}:${String(Math.round(mins%60)).padStart(2,"0")}`;let saved;
    if(trk.key){const old=S.tablog[trk.key]||{};S.tablog[trk.key]={...old,mi:mi.toFixed(2),time,kg:old.kg||(trk.target?String(trk.target.kg):""),date:trk.date};saved=`Saved to your log for ${trk.label.split(" · ").slice(0,2).join(", ")}. Check the load in the Plan tab if you carried a different weight.`}
    else{S.freetabs.unshift({date:trk.date,mi:+mi.toFixed(2),time});S.freetabs=S.freetabs.slice(0,50);saved="Saved as a free tab."}
    const rec={id:Date.now(),date:trk.date,label:trk.label,mi,time,ms,pts:trk.pts,saved};store.set("lasttrk",rec);const hist=store.get("tracks",[]);hist.unshift(rec);store.set("tracks",hist.slice(0,15));save();
    trk=null;store.set("trk",null);watchGPS(false);keepAwake(false);if(S.phase)rerenderPhaseKeep();
  }
  renderTrack();
}
let discardArmed=0;
function confirmDiscard(m){if(Date.now()-discardArmed<4000){discardArmed=0;trkMsg="";return true}discardArmed=Date.now();trkMsg=m||"Tap Discard again to delete this tab.";return false}
function startTrkTick(){clearInterval(trkTick);trkTick=setInterval(()=>{if(!trk||!trk.running){clearInterval(trkTick);return}const e=$("#trkTime");if(e&&!$("#v-track").hidden)e.textContent=hms(trkElapsed())},1000)}
if(trk&&trk.running){watchGPS(true);keepAwake(true);startTrkTick()}

/* ---------- 3. calendar file ---------- */
function icsText(){
  const t=today(),stamp=new Date().toISOString().replace(/[-:]/g,"").replace(/\.\d+/,""),[hh,mm]=(S.calTime||"06:30").split(":").map(Number);
  const ymd=d=>isoLocal(d).replace(/-/g,""),e=s=>String(s).replace(/\\/g,"\\\\").replace(/;/g,"\\;").replace(/,/g,"\\,").replace(/\n/g,"\\n");
  const fold=l=>{let o="";while(l.length>73){o+=l.slice(0,73)+"\r\n ";l=l.slice(73)}return o+l};
  const ev=(d,uid,sum,desc)=>["BEGIN:VEVENT",`UID:${uid}@bacs-hills-plan`,`DTSTAMP:${stamp}`,`DTSTART;VALUE=DATE:${ymd(d)}`,`DTEND;VALUE=DATE:${ymd(addD(d,1))}`,`SUMMARY:${e(sum)}`,`DESCRIPTION:${e(desc)}`,"TRANSP:TRANSPARENT",
    "BEGIN:VALARM","ACTION:DISPLAY",`DESCRIPTION:${e(sum)}`,`TRIGGER:PT${hh}H${mm}M`,"END:VALARM","END:VEVENT"];
  const L=["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//BACs and Hills Training Plan//EN","CALSCALE:GREGORIAN","X-WR-CALNAME:BACs & Hills training"];let n=0;
  const p=plan(),end=p.selWeek||p.bacWeek;if(!end)return null;
  for(let d=monday(t);d<=end;d=addD(d,1)){
    if(d<t)continue;const loc=blockWeekOn(d);if(!loc)continue;const ph=BYID[loc.id],di=(d.getDay()+6)%7,day=weekSched(ph,loc.week,S.opt)[di];
    if(day[0].length===1&&day[0][0]==="rest")continue;
    const info=day[0].map(k=>sessInfo(k,ph,loc.week-1)),tg=weekTag(ph,loc.week);
    L.push(...ev(d,`${loc.id}-${loc.week}-${di}-${ymd(d)}`,`${info.map(x=>x.title).join(day[1]==="or"?" or ":" + ")}`,
      `${ph.name}, week ${loc.week}${tg?` (${tg.toLowerCase()} week)`:""}.\n${info.map(x=>`${x.title}: ${x.sub}`).join("\n")}\nDetails in the BACs & Hills app.`));n++}
  if(p.bacWeek&&p.bacWeek>=t){L.push(...ev(p.bacWeek,"bacs-start","BACs starts","Good luck."))}
  if(p.selWeek&&p.selWeek>=t){L.push(...ev(p.selWeek,"selection-start","Selection (Hills) starts","Good luck."))}
  L.push("END:VCALENDAR");return {text:L.map(fold).join("\r\n"),n};
}
function calCard(){
  return `<div class="card" id="calCard"><div class="ch"><h3>Calendar reminders</h3></div>
    <p class="muted" style="font-size:.9rem">Put every session from today to Selection into your phone's calendar, with an alert on the morning of each one. If you change your dates or week layout, delete the old events and add them again.</p>
    <div class="calrow"><div class="field"><label for="calTime">Alert time</label><input type="time" id="calTime" value="${esc(S.calTime)}"></div>
    <button class="btn solid" data-ics="open">Add to calendar</button>${navigator.canShare?`<button class="btn" data-ics="share">Share file</button>`:""}</div>
    <p class="muted" id="calMsg" role="status" style="font-size:.85rem"></p></div>`;
}
async function doICS(mode){
  const r=icsText(),msg=$("#calMsg");if(!r){msg.textContent="Add your BACs or Selection date first.";return}
  const name="bacs-hills-plan.ics",file=new File([r.text],name,{type:"text/calendar"});
  if(mode==="share"&&navigator.canShare&&navigator.canShare({files:[file]})){try{await navigator.share({files:[file],title:"BACs & Hills training"});msg.textContent=`${r.n} sessions shared.`}catch(e){}return}
  const a=document.createElement("a");a.href=URL.createObjectURL(file);a.download=name;document.body.appendChild(a);a.click();a.remove();
  msg.textContent=`${r.n} sessions ready. On iPhone, tap "Add All" when Calendar opens. If nothing happens from the Home Screen app, open the site in Safari and tap Add to calendar there.`;
}

/* ---------- 6. missed-session help ---------- */
function missedHTML(ph,wk,di){
  const mk=`${ph.id}:${wk}:${S.opt}`,mv=S.moves[mk]||[],sched=weekSched(ph,wk,S.opt),handled=new Set(mv.map(m=>m.from));
  const missed=[];for(let i=0;i<di;i++){if(S.done[`${mk}:${i}`]||handled.has(i))continue;const ks=sched[i][0].filter(isKey);if(ks.length)missed.push({i,ks,join:sched[i][1]})}
  if(!missed.length)return "";
  const m=missed[0],names=m.ks.map(k=>sessInfo(k,ph,wk-1).title).join(m.join==="or"?" or ":" and ");
  let to=null;for(const pass of [0,1])for(let j=di;j<7&&to==null;j++){if(pass===0&&j===6)continue;if(!sched[j][0].some(isKey)&&!S.done[`${mk}:${j}`])to=j}
  const sup=to!=null?sched[to][0].map(k=>sessInfo(k,ph,wk-1).title).join(sched[to][1]==="or"?" or ":" and "):"";
  return `<div class="card miss"><div class="ch"><h3>Missed ${esc(names)}?</h3><span class="tag key">${DAYSL[m.i]}</span></div>
    ${to!=null?`<p>Move it to <b>${to===di?"today":DAYSL[to]}</b>${sup&&sup!=="Rest & mobility"?`, in place of ${esc(sup)}`:to===6?", which uses your rest day":""}. That keeps a day between it and your other key sessions where it can.</p>`
      :`<p>There's no free day left this week without stacking two hard sessions, so let it go and carry on with the plan. Cramming it in raises your injury risk more than missing it hurts your fitness.</p>`}
    ${missed.length>1?`<p class="muted" style="font-size:.9rem">You've missed ${missed.length} key days this week. If your dates allow, repeat this week rather than jumping ahead.</p>`:""}
    <div class="acts">${to!=null?`<button class="btn solid" data-miss="move:${m.i}:${to}">Move it</button>`:""}<button class="btn" data-miss="skip:${m.i}">Skip it</button><button class="btn" data-miss="did:${m.i}">I did it</button></div></div>`;
}
function missAction(v){
  const loc=locateToday();if(!loc||!loc.id)return;const ph=BYID[loc.id],wk=loc.week,mk=`${ph.id}:${wk}:${S.opt}`,[a,i,j]=v.split(":"),sched=weekSched(ph,wk,S.opt),day=sched[+i];
  if(a==="did"){S.done[`${mk}:${i}`]=1}
  else{const ks=day[0].filter(isKey),list=S.moves[mk]=S.moves[mk]||[];list.push(a==="move"?{from:+i,to:+j,ks,join:day[1]}:{from:+i,ks,skip:true})}
  save();renderToday();if(S.phase===ph.id&&S.week===wk)rerenderPhaseKeep();
}

/* ---------- 4. weekly check-in ---------- */
const FEET=[["none","No problems"],["hot","Hot spots"],["blisters","Blisters"],["pain","Pain or swelling"]];
let ciDraft=null;
function weekMiles(){const m={};const add=(d,mi)=>{if(!d||!(mi>0))return;const k=isoLocal(monday(parseD(d)));m[k]=(m[k]||0)+mi};
  Object.values(S.tablog).forEach(v=>add(v.date,+v.mi));S.freetabs.forEach(v=>add(v.date,+v.mi));return m}
function checkinWarnings(){
  const wkKey=isoLocal(monday(today())),keys=Object.keys(S.checkin).sort(),cur=S.checkin[wkKey]||S.checkin[keys[keys.length-1]],prevK=keys.filter(k=>k<(cur?cur.wk:wkKey)),prev=prevK.length?S.checkin[prevK[prevK.length-1]]:null,out=[];
  if(cur){
    if(cur.feet==="pain")out.push("Foot pain or swelling: don't load it. Pain on the bone that gets worse when you carry weight can be a stress fracture, so get it checked by a doctor or physio before your next tab.");
    if(cur.feet==="blisters")out.push("Blisters: cover them with a blister plaster and keep the roof on. Find the cause (socks, laces, boots) before the next long tab, and get any that look infected checked.");
    if(cur.feet==="hot")out.push("Hot spots: tape them before the next tab and stop to sort them the moment you feel them.");
    if(+cur.sore>=4)out.push(prev&&+prev.sore>=4?"Very sore two weeks running: your body isn't keeping up. Swap supporting sessions for rest this week and think about an early deload.":"Very sore this week: turn the next supporting session into rest or an easy walk.");
    if(cur.sleep&&+cur.sleep<6.5)out.push(`Averaging ${cur.sleep} h sleep: recovery suffers under about 7 hours. Protect your sleep before adding training.`);
    if(+cur.energy&&+cur.energy<=2&&prev&&+prev.energy<=2)out.push("Low energy two weeks running: a sign of doing too much or eating too little. Ease off and eat more.");
    if(prev&&+cur.bw>0&&+prev.bw>0&&(prev.bw-cur.bw)/prev.bw>0.02)out.push(`Bodyweight down ${fmtKg(prev.bw-cur.bw)} kg in a week: you're probably not eating enough for this much load carriage.`);
  }
  const wm=weekMiles(),tw=wm[wkKey]||0,past=[1,2,3].map(n=>wm[isoLocal(addD(monday(today()),-7*n))]||0).filter(x=>x>0);
  if(past.length&&tw>0){const avg=past.reduce((a,b)=>a+b,0)/past.length;if(tw>avg*1.5&&tw-avg>3)out.push(`You've tabbed ${tw.toFixed(1)} miles this week against an average of ${avg.toFixed(1)} over the last few weeks. That's a big jump: build by small steps.`)}
  return out;
}
function renderCheckin(){
  const box=$("#checkin");if(!box)return;const wkKey=isoLocal(monday(today())),saved=S.checkin[wkKey];
  ciDraft=ciDraft&&ciDraft.wk===wkKey?ciDraft:Object.assign({wk:wkKey,bw:S.bw||"",sleep:"",sore:"",energy:"",feet:"none",notes:""},saved||{});
  const scale=(f,lo,hi)=>`<div class="scale" role="group">${[1,2,3,4,5].map(n=>`<button data-ci="${f}:${n}" aria-pressed="${+ciDraft[f]===n}">${n}</button>`).join("")}</div><span class="muted" style="font-size:.75rem;display:flex;justify-content:space-between"><span>${lo}</span><span>${hi}</span></span>`;
  const warns=checkinWarnings(),hist=Object.keys(S.checkin).sort().reverse().slice(0,8);
  const bws=Object.keys(S.checkin).sort().map(k=>S.checkin[k]).filter(c=>+c.bw>0);
  box.innerHTML=`<div class="card"><div class="ch"><h3>Weekly check-in</h3><span class="muted mono">Week of ${fmtD(parseD(wkKey))}${saved?" · saved":""}</span></div>
    <p class="muted" style="font-size:.9rem">Two minutes at the end of each week. The app looks for signs you're building too fast.</p>
    <div class="ci-grid"><div class="field"><label for="ciBw">Bodyweight (kg)</label><input type="number" id="ciBw" data-cif="bw" inputmode="decimal" step="0.1" value="${esc(ciDraft.bw)}"></div>
      <div class="field"><label for="ciSleep">Average sleep (hours)</label><input type="number" id="ciSleep" data-cif="sleep" inputmode="decimal" step="0.5" min="0" max="14" value="${esc(ciDraft.sleep)}"></div>
      <div class="field"><label for="ciFeet">Feet</label><select id="ciFeet" data-cif="feet">${FEET.map(([v,l])=>`<option value="${v}"${ciDraft.feet===v?" selected":""}>${l}</option>`).join("")}</select></div></div>
    <div class="ci-grid"><div class="field"><label>Soreness</label>${scale("sore","None","Very sore")}</div><div class="field"><label>Energy</label>${scale("energy","Flat","Great")}</div></div>
    <div class="field"><label for="ciNotes">Notes</label><input type="text" id="ciNotes" data-cif="notes" value="${esc(ciDraft.notes)}" placeholder="Niggles, illness, anything else"></div>
    <div class="ci-acts"><button class="btn solid" data-cisave>${saved?"Update check-in":"Save check-in"}</button></div>
    <div class="warns">${warns.length?warns.map(w=>`<div class="warn">${esc(w)}</div>`).join(""):saved?`<div class="warn ok">Nothing to flag this week. Keep going.</div>`:""}</div>
    ${bws.length>1?`<h4>Bodyweight</h4>${lineChart(bws.map((c,i)=>({o:i,y:+c.bw,lbl:fmtD(parseD(c.wk))})),"kg")}`:""}
    ${hist.length?`<div class="tbl"><table class="stack"><thead><tr><th>Week of</th><th>Weight</th><th>Sleep</th><th>Sore</th><th>Energy</th><th>Feet</th></tr></thead><tbody>${hist.map(k=>{const c=S.checkin[k];return `<tr><td>${fmtD(parseD(k))}</td><td class="num">${esc(c.bw||"–")}</td><td class="num">${esc(c.sleep||"–")}</td><td class="num">${esc(c.sore||"–")}</td><td class="num">${esc(c.energy||"–")}</td><td>${esc((FEET.find(f=>f[0]===c.feet)||["",""])[1])}</td></tr>`}).join("")}</tbody></table></div>`:""}
  </div>`;
}

/* ---------- 5. navigation drills ---------- */
let drill=null;const dscore=store.get("dscore",{n:0,ok:0,best:0,streak:0});
const shuffle=a=>{for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
const pick=a=>a[Math.floor(Math.random()*a.length)];
function cpPool(){const m=new Map();ROUTES.forEach(r=>{if(S.darea!=="All"&&r.area!==S.darea)return;r.cps.forEach(c=>{if(c.E&&c.N&&!m.has(c.name))m.set(c.name,{...c,area:r.area})})});return [...m.values()]}
const gr6=(c,e=c.E,n=c.N)=>`${c.gr.split(" ")[0]} ${String(Math.floor(e%100000/100)).padStart(3,"0")} ${String(Math.floor(n%100000/100)).padStart(3,"0")}`;
const brg=(a,b)=>Math.round((Math.atan2(b.E-a.E,b.N-a.N)*180/Math.PI+360)%360)%360;
const km=(a,b)=>Math.hypot(b.E-a.E,b.N-a.N)/1000;
function uniqOpts(right,cands,eq,n=4){const o=[right];for(const c of cands){if(o.length>=n)break;if(!o.some(x=>eq(x,c)))o.push(c)}return o}
function newDrill(){
  const pool=cpPool();if(pool.length<4){drill=null;return}
  const type=pick(["gr","gr","bearing","dist","which"]);
  if(type==="gr"||type==="which"){
    const c=pick(pool),right=gr6(c),e=Math.floor(c.E%100000/100),n=Math.floor(c.N%100000/100),pre=c.gr.split(" ")[0],f=v=>String((v+1000)%1000).padStart(3,"0");
    if(type==="which"){const opts=shuffle(uniqOpts(c.name,shuffle(pool.map(p=>p.name)),(a,b)=>a===b));
      drill={type,q:`Which checkpoint is at grid reference ${right}?`,opts,right:opts.indexOf(c.name),why:`${c.name} (${c.area}) is at ${right}${c.h?`, ${c.h} m`:""}.`};return}
    const cands=shuffle([`${pre} ${f(n)} ${f(e)}`,`${pre} ${f(e+4)} ${f(n)}`,`${pre} ${f(e)} ${f(n-4)}`,`${pre} ${f(e-10)} ${f(n)}`,`${pre} ${f(e)} ${f(n+10)}`,`${pre} ${f(e-5)} ${f(n+5)}`]);
    const opts=shuffle(uniqOpts(right,cands,(a,b)=>a===b));
    drill={type,q:"What's the six-figure grid reference of the dot?",svg:grSVG(c),opts,right:opts.indexOf(right),
      why:`Eastings first ("along the corridor, then up the stairs"): the dot is ${(c.E%1000/100).toFixed(0)} tenths east of easting ${String(Math.floor(c.E/1000)%100).padStart(2,"0")}, and ${(c.N%1000/100).toFixed(0)} tenths north of northing ${String(Math.floor(c.N/1000)%100).padStart(2,"0")}. That's ${right} (${c.name}).`};return}
  let a,b,tries=0;do{a=pick(pool);b=pick(pool);tries++}while((a===b||km(a,b)<0.4||km(a,b)>12)&&tries<200);if(tries>=200){drill=null;return}
  const head=`From <b>${esc(a.name)}</b> (${gr6(a)}) to <b>${esc(b.name)}</b> (${gr6(b)})`,dE=(b.E-a.E)/1000,dN=(b.N-a.N)/1000;
  const work=`The second point is ${Math.abs(dE).toFixed(1)} km ${dE>=0?"east":"west"} and ${Math.abs(dN).toFixed(1)} km ${dN>=0?"north":"south"} of the first.`;
  if(type==="bearing"){const r=brg(a,b),f=x=>((Math.round(x)%360)+360)%360;
    const opts=shuffle(uniqOpts(r,shuffle([f(r+180),f(90-r),f(r+45),f(r-45),f(360-r),f(r+90)]),(x,y)=>Math.min(Math.abs(x-y),360-Math.abs(x-y))<15));
    drill={type,q:`${head}: what's the grid bearing?`,opts:opts.map(x=>String(x).padStart(3,"0")+"°"),right:opts.indexOf(r),
      why:`${work} So the grid bearing is ${String(r).padStart(3,"0")}°, and the back bearing is ${String((r+180)%360).padStart(3,"0")}°. Remember to convert to a magnetic bearing using the variation printed on your map.`};return}
  const d=km(a,b),cands=shuffle([d*1.6,d*0.6,d+2,Math.max(0.2,d-1.5),d*2.2,d+3.5]),opts=shuffle(uniqOpts(d,cands,(x,y)=>Math.abs(x-y)<0.3));
  drill={type,q:`${head}: how far is it in a straight line?`,opts:opts.map(x=>x.toFixed(1)+" km"),right:opts.indexOf(d),
    why:`${work} By Pythagoras that's √(${Math.abs(dE).toFixed(1)}² + ${Math.abs(dN).toFixed(1)}²) = ${d.toFixed(1)} km. On the ground, with the climb and the path, it'll be further.`};
}
function grSVG(c){
  const x0=Math.floor(c.E/1000)*1000-(c.E%1000<500?1000:0),y0=Math.floor(c.N/1000)*1000-(c.N%1000<500?1000:0),S2=120,P=24,X=e=>P+(e-x0)/1000*S2,Y=n=>P+2*S2-(n-y0)/1000*S2;
  let g="";for(let i=0;i<=2;i++){const e=x0+i*1000,n=y0+i*1000;
    g+=`<line x1="${X(e)}" y1="${P}" x2="${X(e)}" y2="${P+2*S2}" stroke="#3d7fa6" stroke-width="1"/><text x="${X(e)}" y="${P-6}" text-anchor="middle">${String(Math.floor(e/1000)%100).padStart(2,"0")}</text>`;
    g+=`<line x1="${P}" y1="${Y(n)}" x2="${P+2*S2}" y2="${Y(n)}" stroke="#3d7fa6" stroke-width="1"/><text x="${P-5}" y="${Y(n)+3}" text-anchor="end">${String(Math.floor(n/1000)%100).padStart(2,"0")}</text>`}
  for(let i=1;i<20;i++){if(i%10===0)continue;const e=x0+i*100,n=y0+i*100;g+=`<line x1="${X(e)}" y1="${P+2*S2}" x2="${X(e)}" y2="${P+2*S2-(i%5?4:7)}" stroke="#3d7fa6"/><line x1="${P}" y1="${Y(n)}" x2="${P+(i%5?4:7)}" y2="${Y(n)}" stroke="#3d7fa6"/>`}
  return `<svg viewBox="0 0 ${2*S2+2*P} ${2*S2+2*P}" role="img" aria-label="Grid squares with a dot to read">${g}<circle cx="${X(c.E)}" cy="${Y(c.N)}" r="5" fill="#bf5418" stroke="#fff" stroke-width="1.5"/><text x="${2*S2+P}" y="${2*S2+2*P-5}" text-anchor="end">1 km squares · ticks every 100 m</text></svg>`;
}
function renderDrills(){
  const areas=["All",...new Set(ROUTES.map(r=>r.area))];
  $("#drillAreas").innerHTML=areas.map(a=>`<button data-darea="${esc(a)}" aria-pressed="${S.darea===a}">${esc(a==="All"?"All areas":a)}</button>`).join("");
  if(!drill)newDrill();const box=$("#drillBox");
  if(!drill){box.innerHTML=`<p class="muted">Not enough checkpoints in this area. Pick another.</p>`;return}
  const ans=drill.ans;
  box.innerHTML=`<div class="score"><span>Score ${dscore.ok}/${dscore.n}</span><span>Streak ${dscore.streak}</span><span>Best ${dscore.best}</span></div>
    <p class="q">${drill.q}</p>${drill.svg||""}
    <div class="opts${drill.type==="which"?" names":""}">${drill.opts.map((o,i)=>`<button data-dans="${i}" ${ans!=null?"disabled":""} class="${ans!=null&&i===drill.right?"right":ans===i?"wrong":""}">${esc(o)}</button>`).join("")}</div>
    ${ans!=null?`<div class="${ans===drill.right?"warn ok":"warn"}"><b>${ans===drill.right?"Correct.":"Not quite."}</b> ${esc(drill.why)}</div><button class="btn solid" data-dnext style="justify-self:start">Next question</button>`:""}`;
}
function drillAnswer(i){if(!drill||drill.ans!=null)return;drill.ans=i;dscore.n++;if(i===drill.right){dscore.ok++;dscore.streak++;dscore.best=Math.max(dscore.best,dscore.streak)}else dscore.streak=0;store.set("dscore",dscore);renderDrills()}

/* ---------- 7. kit and foot care ---------- */
const KIT=[
 {id:"tab",title:"Tab day",items:["Pack weighed at this week's load (food and water on top)","Water: at least 2 litres, more in heat","Food and snacks for the time on your feet","Map and compass","Head torch and spare batteries","Waterproof jacket and trousers","Warm layer, hat and gloves","Spare socks","Blister kit and small first-aid kit","Phone charged, plus a power bank","Route and expected return time left with someone"]},
 {id:"hill",title:"Hill day extras",items:[...new Set(ROUTES.map(r=>r.map))].map(m=>`${m} if you're in its area`).concat(["Survival bag or group shelter","Whistle (six blasts is the distress signal)","Mountain forecast checked (MWIS or Met Office)","Dartmoor firing times checked, if you're on the north moor","GPX loaded on your watch or phone, as a backup to map and compass","Emergency plan: 999, ask for Police, then Mountain Rescue, and give your grid reference"])},
 {id:"feetbefore",title:"Feet: before",items:["Toenails trimmed straight across a day or two before, not on the morning","Boots broken in, laces checked","Socks you've tabbed in before, no new pairs on a long tab","Known hot spots taped","Feet clean and dry"]},
 {id:"feetafter",title:"Feet: during and after",items:["Stop and sort a hot spot the moment you feel it","Change into dry socks if your feet get soaked and you can","Wash, dry and air your feet after the tab","Check for blisters, redness and swelling","Cover blisters with a blister plaster and keep the roof on","Pain on the bone that gets worse with load: stop tabbing and get it checked"]},
];
function renderKit(){
  if($("#fuelBox"))$("#fuelBox").innerHTML=fuelPlanner();
  $("#kitBox").innerHTML=KIT.map(l=>{const st=S.kit[l.id]||{},n=l.items.filter((_,i)=>st[i]).length;
    return `<div class="card"><div class="ch"><h3>${esc(l.title)}</h3><span class="muted mono">${n}/${l.items.length}</span></div>
      <div>${l.items.map((it,i)=>`<label><input type="checkbox" data-kit="${l.id}:${i}" ${st[i]?"checked":""}><span>${esc(it)}</span></label>`).join("")}</div>
      <button class="btn" data-kitreset="${l.id}" style="justify-self:start">Reset list</button></div>`}).join("");
}

/* ---------- events for the added features ---------- */
document.addEventListener("click",ev=>{
  const t=ev.target;
  const sb=t.closest("[data-sets]");if(sb){const [sk,i]=sb.dataset.sets.split(":");openSets(sk,+i);return}
  if(t.closest("[data-closesets]")||t===$("#setsOverlay")){closeSets();return}
  const so=t.closest("[data-setok]");if(so){unlockAudio();setDone(+so.dataset.setok);return}
  const rb=t.closest("[data-rest]");if(rb){const v=rb.dataset.rest;if(v==="skip"){restEnd=0}else{restEnd=Math.max(Date.now()+1000,restEnd+(+v)*1000)}store.set("restEnd",restEnd);$("#restBar").classList.remove("over");runRest();return}
  const ta=t.closest("[data-trkact]");if(ta){trkAction(ta.dataset.trkact);return}
  const tt=t.closest("[data-trk]");if(tt){trkPick=tt.dataset.trk;return}
  const ic=t.closest("[data-ics]");if(ic){doICS(ic.dataset.ics);return}
  const mi=t.closest("[data-miss]");if(mi){missAction(mi.dataset.miss);return}
  if(t.closest("[data-resetmoves]")){const loc=locateToday();if(loc&&loc.id){delete S.moves[`${loc.id}:${loc.week}:${S.opt}`];save();renderToday();rerenderPhaseKeep()}return}
  const ci=t.closest("[data-ci]");if(ci){const [f,n]=ci.dataset.ci.split(":");ciDraft[f]=ciDraft[f]===n?"":n;renderCheckin();return}
  if(t.closest("[data-cisave]")){ciDraft.date=isoLocal(today());S.checkin[ciDraft.wk]={...ciDraft};if(+ciDraft.bw>0){S.bw=ciDraft.bw;$("#bw").value=S.bw}save();renderCheckin();renderToday();return}
  const da=t.closest("[data-darea]");if(da){S.darea=da.dataset.darea;save();drill=null;renderDrills();return}
  const dn=t.closest("[data-dans]");if(dn){drillAnswer(+dn.dataset.dans);return}
  if(t.closest("[data-dnext]")){drill=null;renderDrills();$("#drillBox").scrollIntoView({block:"nearest"});return}
  const kr=t.closest("[data-kitreset]");if(kr){delete S.kit[kr.dataset.kitreset];save();renderKit();return}
});
document.addEventListener("change",ev=>{
  const t=ev.target;
  if(t.id==="trkSel"){trkPick=t.value;renderTrack();return}
  if(t.id==="calTime"){S.calTime=t.value||"06:30";save();return}
  if(t.dataset.cif){ciDraft[t.dataset.cif]=t.value;return}
  if(t.dataset.kit){const [l,i]=t.dataset.kit.split(":");S.kit[l]=S.kit[l]||{};if(t.checked)S.kit[l][i]=1;else delete S.kit[l][i];save();renderKit();return}
});
document.addEventListener("input",ev=>{const t=ev.target;if(t.dataset.cif)ciDraft[t.dataset.cif]=t.value});
document.addEventListener("keydown",e=>{if(e.key==="Escape"&&!$("#setsOverlay").hidden)closeSets()});
runRest();

/* ================= round 2: splits, weather & daylight, emergency, fuel, weekly summary, GPX export, mind ================= */
const tabHours=t=>{if(!t)return null;if(typeof t.pace==="object"){const m=/(\d+)/.exec(t.pace.test);return m?+m[1]:null}
  const r=paceRange(t.pace),mi=typeof t.mi==="number"?t.mi:null;if(!mi)return null;return mi*(r?r[1]:16)/60};

/* ---------- 4. food and water ---------- */
function fuelHTML(h,heat){
  if(!h)return "";const hot=heat==="hot",warm=heat==="warm";
  const wLo=h*(hot?0.75:warm?0.6:0.5),wHi=h*(hot?1:warm?0.8:0.75),carb=h<1?0:h<=2.5?[30,60]:[60,90];
  const g=carb?Math.round(carb[0]*h)+"–"+Math.round(carb[1]*h):0;
  return `<div class="fuel"><div class="stat"><div><b>${wLo.toFixed(1)}–${wHi.toFixed(1)} L</b><span>Water</span></div><div><b>${carb?g+" g":"None"}</b><span>Carbs on the move</span></div><div><b>${h>2||hot?"Yes":"Optional"}</b><span>Electrolytes</span></div></div>
    <ul><li>Before: a carb-based meal 2–3 hours before you step off, and a drink of water.</li>
    ${carb?`<li>During: ${carb[0]}–${carb[1]} g of carbs an hour, little and often, starting in the first hour. Roughly 25 g each: a banana, a gel, 5 jelly babies, a slice of malt loaf.</li>`:"<li>During: water is enough for a session this short.</li>"}
    <li>Drink to thirst, about every 15–20 minutes. ${hot?"In heat, add salt or electrolytes to at least half your water.":"Add electrolytes if it's warm or you sweat heavily."}</li>
    <li>After: 20–30 g of protein with carbs within an hour, and rehydrate.</li></ul>
    <p class="muted" style="font-size:.82rem">General sports-nutrition ranges, not a prescription. The plan's load excludes food and water, so carry these on top. Practise your fuelling in training, never for the first time on a test.</p></div>`;
}
function fuelPlanner(){
  const h=+(store.get("fuelH",3)),heat=store.get("fuelHeat","cool");
  return `<div class="card"><div class="ch"><h3>Food &amp; water planner</h3></div>
    <div class="calrow"><div class="field"><label for="fuelH">Hours on your feet</label><input type="number" id="fuelH" min="0.5" max="24" step="0.5" value="${h}"></div>
    <div class="field" style="flex:0 0 160px"><label for="fuelHeat">Conditions</label><select id="fuelHeat"><option value="cool"${heat==="cool"?" selected":""}>Cool</option><option value="warm"${heat==="warm"?" selected":""}>Warm</option><option value="hot"${heat==="hot"?" selected":""}>Hot (20 °C+)</option></select></div></div>
    <div id="fuelOut">${fuelHTML(h,heat)}</div></div>`;
}

/* ---------- 1. pacing: mile splits for plan tabs, checkpoint splits for routes ---------- */
function mileSplits(t){
  const r=paceRange(t.pace);if(!r||typeof t.mi!=="number")return "";
  const rows=[];for(let m=1;m<=Math.ceil(t.mi);m++){const d=Math.min(m,t.mi);rows.push(`<tr><td class="num">${d===m?m:d.toFixed(1)}</td><td class="num">${hm(d*r[0])}</td>${r[1]!==r[0]?`<td class="num">${hm(d*r[1])}</td>`:""}</tr>`)}
  return `<table><thead><tr><th>Mile</th><th>${r[1]!==r[0]?"Fast end":"Time"}</th>${r[1]!==r[0]?"<th>Slow end</th>":""}</tr></thead><tbody>${rows.join("")}</tbody></table>`;
}
function tabExtras(t){
  if(!t)return "";const ms=mileSplits(t),h=tabHours(t);
  return `${ms?`<details><summary class="sum">Pacing: mile splits</summary><div class="tbl">${ms}</div><p class="muted" style="font-size:.82rem">Check your watch at each mile. Within a minute either way is fine; more than that, adjust now rather than chasing it at the end.</p></details>`:""}
    ${h?`<details><summary class="sum">Food &amp; water for about ${h<1?Math.round(h*60)+" min":h.toFixed(1)+" h"}</summary>${fuelHTML(h,"cool")}</details>`:""}`;
}
function routeSplits(r,pace){
  const H=Object.fromEntries(r.cps.map(c=>[c.name,c.h])),idx=Object.fromEntries(r.cps.map((c,i)=>[c.name,i])),straight=r.legs.reduce((a,l)=>a+l.km,0)||1,f=r.path_km/straight;
  let tot=0,tkm=0,up=0;const rows=r.legs.map(l=>{const km=l.km*f,climb=H[l.from]!=null&&H[l.to]!=null?Math.max(0,H[l.to]-H[l.from]):0,min=km/1.609*pace+climb/100*10;tot+=min;tkm+=km;up+=climb;
    return `<tr><td>${idx[l.to]===0?"S":idx[l.to]} ${esc(l.to)}</td><td class="num">${km.toFixed(1)} km</td><td class="num">${climb?"+"+climb+" m":""}</td><td class="num">${hm(min)}</td><td class="num"><b>${hm(tot)}</b></td></tr>`}).join("");
  return {html:`<div class="tbl"><table><thead><tr><th>To checkpoint</th><th>Leg</th><th>Climb</th><th>Leg time</th><th>Total</th></tr></thead><tbody>${rows}</tbody></table></div>
    <p class="muted" style="font-size:.82rem">At ${pace} min/mile on the flat plus 10 minutes per 100 m of climb (Naismith). Leg distances are scaled up from straight lines to the ${r.path_km} km on the ground. Climb only counts between checkpoints with a known height, so treat totals as a floor.</p>`,mins:tot};
}

/* ---------- 2. daylight (offline) and weather (needs signal) ---------- */
function sunTimes(d,lat,lon){
  const r=Math.PI/180,jd=Date.UTC(d.getFullYear(),d.getMonth(),d.getDate(),12)/864e5+2440587.5,n=Math.round(jd-2451545+0.0008),J=n-lon/360;
  const M=(357.5291+0.98560028*J)%360,C=1.9148*Math.sin(M*r)+0.02*Math.sin(2*M*r)+0.0003*Math.sin(3*M*r),lam=(M+C+180+102.9372)%360;
  const Jt=2451545+J+0.0053*Math.sin(M*r)-0.0069*Math.sin(2*lam*r),dec=Math.asin(Math.sin(lam*r)*Math.sin(23.4397*r));
  const cw=(Math.sin(-0.833*r)-Math.sin(lat*r)*Math.sin(dec))/(Math.cos(lat*r)*Math.cos(dec));if(cw<-1||cw>1)return null;
  const w=Math.acos(cw)/r/360,toD=j=>new Date((j-2440587.5)*864e5);return {rise:toD(Jt-w),set:toD(Jt+w)};
}
const hhmm=d=>d.toLocaleTimeString("en-GB",{hour:"2-digit",minute:"2-digit",timeZone:"Europe/London"});
function daylightHTML(r,mins){
  const s=sunTimes(today(),r.cps[0].lat,r.cps[0].lon);if(!s)return "";const len=(s.set-s.rise)/60000,startBy=new Date(s.set-mins*60000-30*60000);
  return `<p class="dl">☀ Today at the start: sunrise <b>${hhmm(s.rise)}</b>, sunset <b>${hhmm(s.set)}</b> (${hm(len)} of daylight). ${mins<len-30?`At this pace, set off by <b>${hhmm(startBy)}</b> to finish with half an hour of light to spare.`:"This route at this pace takes longer than the daylight: plan to start or finish in the dark, with a head torch and spare batteries."}</p>`;
}
const WXV="temperature_2m_max,temperature_2m_min,apparent_temperature_min,precipitation_sum,wind_speed_10m_max,wind_gusts_10m_max,sunrise,sunset";
async function loadWx(id){
  const r=ROUTES.find(x=>x.id===id),box=$("#wx-"+id);if(!r||!box)return;const top=r.cps.reduce((a,c)=>(c.h||0)>(a.h||0)?c:a,r.cps[0]);
  const cached=store.get("wx:"+id,null);box.innerHTML=cached?wxHTML(cached,top):`<p class="muted">Loading the forecast…</p>`;
  if(!navigator.onLine){if(!cached)box.innerHTML=`<p class="muted">No signal. The forecast loads when you're back online.</p>`;return}
  try{const u=`https://api.open-meteo.com/v1/forecast?latitude=${top.lat}&longitude=${top.lon}${top.h?`&elevation=${top.h}`:""}&daily=${WXV}&wind_speed_unit=mph&timezone=Europe%2FLondon&forecast_days=3`;
    const d=await (await fetch(u)).json();if(!d.daily)throw 0;const rec={t:Date.now(),d:d.daily};store.set("wx:"+id,rec);box.innerHTML=wxHTML(rec,top)}
  catch(e){if(!cached)box.innerHTML=`<p class="muted">Couldn't load the forecast. Try again later, or use the links below.</p>`}
}
function wxHTML(rec,top){
  const d=rec.d,rows=d.time.map((day,i)=>{const warn=[];if(d.wind_gusts_10m_max[i]>=50)warn.push("gusts strong enough to knock you off your feet on ridges");else if(d.wind_gusts_10m_max[i]>=40)warn.push("strong gusts on exposed ground");if(d.apparent_temperature_min[i]<=-5)warn.push("severe wind chill");else if(d.temperature_2m_min[i]<=0)warn.push("freezing on the tops");if(d.precipitation_sum[i]>=10)warn.push("heavy rain, streams may be in spate");
    return `<tr><td>${parseD(day).toLocaleDateString("en-GB",{weekday:"short",day:"numeric",month:"short"})}</td><td class="num">${Math.round(d.temperature_2m_min[i])}° to ${Math.round(d.temperature_2m_max[i])}°<br><small class="muted">feels ${Math.round(d.apparent_temperature_min[i])}°</small></td><td class="num">${Math.round(d.wind_speed_10m_max[i])} mph<br><small class="muted">gusts ${Math.round(d.wind_gusts_10m_max[i])}</small></td><td class="num">${d.precipitation_sum[i].toFixed(1)} mm</td><td class="num">${d.sunrise[i].slice(11)}–${d.sunset[i].slice(11)}</td></tr>${warn.length?`<tr><td colspan="5"><span class="pill warn">Care</span> ${warn.join("; ")}.</td></tr>`:""}`}).join("");
  return `<div class="tbl"><table><thead><tr><th>Day</th><th>Temp</th><th>Wind</th><th>Rain</th><th>Daylight</th></tr></thead><tbody>${rows}</tbody></table></div>
    <p class="muted" style="font-size:.8rem">For ${esc(top.name)}${top.h?` at ${top.h} m`:""}. Forecast by <a href="https://open-meteo.com/">Open-Meteo</a> (CC BY 4.0), updated ${new Date(rec.t).toLocaleString("en-GB",{weekday:"short",hour:"2-digit",minute:"2-digit"})}. Always check the <a href="https://www.mwis.org.uk">MWIS</a> or <a href="https://www.metoffice.gov.uk/weather/specialist-forecasts/mountain">Met Office mountain forecast</a> before you go.</p>`;
}
function routeExtras(r,pace){
  const sp=routeSplits(r,pace);
  return `${daylightHTML(r,sp.mins)}
    <details><summary class="sum">Pacing: checkpoint splits</summary>${sp.html}</details>
    <details data-wx="${r.id}"><summary class="sum">Weather on the tops (3 days)</summary><div id="wx-${r.id}"></div></details>`;
}
document.addEventListener("toggle",e=>{const d=e.target;if(d.dataset&&d.dataset.wx&&d.open)loadWx(d.dataset.wx)},true);

/* ---------- 6. GPX export of tracked tabs ---------- */
function gpxFor(rec){
  const t0=rec.id-rec.ms,iso=s=>new Date(s*1000).toISOString();
  const pts=rec.pts.map(p=>`<trkpt lat="${p[0]}" lon="${p[1]}">${p[2]?`<time>${iso(p[2])}</time>`:""}</trkpt>`).join("");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="BACs and Hills Training Plan" xmlns="http://www.topografix.com/GPX/1/1"><metadata><name>${esc(rec.label||"Tab")} ${rec.date}</name><time>${new Date(t0).toISOString()}</time></metadata><trk><name>${esc(rec.label||"Tab")}</name><type>hiking</type><trkseg>${pts}</trkseg></trk></gpx>`;
}
function tracksList(){
  const h=store.get("tracks",[]);if(!h.length)return "";
  return `<div class="card"><div class="ch"><h3>Saved tabs</h3><span class="muted" style="font-size:.85rem">Export to Strava</span></div>
    ${h.map(x=>`<div class="trow"><span><b>${esc(x.date)}</b> · ${x.mi.toFixed(2)} mi · ${esc(x.time)}<br><small class="muted">${esc((x.label||"").split(" · ").slice(0,2).join(" · "))}</small></span><button class="btn" data-gpx="${x.id}">GPX</button></div>`).join("")}
    <p class="muted" style="font-size:.82rem">On iPhone, tap GPX, then Save to Files. In Strava on the web: <a href="https://www.strava.com/upload/select">strava.com/upload</a> → File, and choose it. Tracks are kept on this phone (last 15).</p>
    <p class="muted" id="gpxMsg" role="status" style="font-size:.85rem"></p></div>`;
}
async function exportGPX(id){
  const rec=store.get("tracks",[]).find(x=>String(x.id)===String(id));if(!rec)return;const name=`tab-${rec.date}.gpx`,file=new File([gpxFor(rec)],name,{type:"application/gpx+xml"});
  if(navigator.canShare&&navigator.canShare({files:[file]})){try{await navigator.share({files:[file],title:name});return}catch(e){if(e&&e.name==="AbortError")return}}
  const a=document.createElement("a");a.href=URL.createObjectURL(file);a.download=name;document.body.appendChild(a);a.click();a.remove();const m=$("#gpxMsg");if(m)m.textContent="Saved "+name+".";
}

/* ---------- 3. emergency ---------- */
function renderSOS(){
  const last=store.get("sosLast",null);
  $("#sosOut").innerHTML=last?sosResult(last):`<p class="muted">Tap the button to read your position from GPS. It works with no phone signal.</p>`;
}
function sosResult(x){
  const g6=OSGB.ref(x.E,x.N,6),g10=OSGB.ref(x.E,x.N,10);let near=null;
  ROUTES.forEach(r=>r.cps.forEach(c=>{const d=Math.hypot(c.E-x.E,c.N-x.N);if(!near||d<near.d)near={c,d}}));
  const b=near?Math.round((Math.atan2(near.c.E-x.E,near.c.N-x.N)*180/Math.PI+360)%360):0;
  const msg=`EMERGENCY. My grid reference is ${g6} (${x.lat.toFixed(5)}, ${x.lon.toFixed(5)}).`;
  return `${g6?`<div class="grbig mono">${g6}</div><p class="mono muted">${g10} · ±${Math.round(x.acc)} m · ${new Date(x.t).toLocaleTimeString("en-GB",{hour:"2-digit",minute:"2-digit"})}</p>`:`<p>You're outside the OS National Grid.</p>`}
    <p class="mono">${x.lat.toFixed(5)}, ${x.lon.toFixed(5)}</p>
    ${near&&near.d<15000?`<p class="muted">${(near.d/1000).toFixed(1)} km from ${esc(near.c.name)} (grid bearing ${String(b).padStart(3,"0")}° to it).</p>`:""}
    <div class="acts"><a class="btn" href="sms:&body=${encodeURIComponent(msg)}">Text it</a><button class="btn" data-sos="copy" data-msg="${esc(msg)}">Copy</button></div>`;
}
function sosLocate(){
  const out=$("#sosOut");if(!navigator.geolocation){out.innerHTML="<p>This phone can't read GPS here.</p>";return}
  out.innerHTML=`<p class="muted">Getting a GPS fix… stay still in the open.</p>`;
  navigator.geolocation.getCurrentPosition(p=>{const [E,N]=OSGB.fromWGS(p.coords.latitude,p.coords.longitude);const x={E,N,lat:p.coords.latitude,lon:p.coords.longitude,acc:p.coords.accuracy,t:Date.now()};store.set("sosLast",x);out.innerHTML=sosResult(x)},
    e=>{out.innerHTML=`<p>${e.code===1?"Location is blocked. On iPhone: Settings → Privacy &amp; Security → Location Services → Safari Websites → While Using the App.":"No GPS fix yet. Move into the open and try again."}</p>`},{enableHighAccuracy:true,timeout:30000,maximumAge:10000});
}

/* ---------- 5. weekly summary ---------- */
function dayDate(key){const [ph,wk,,di]=key.split(":"),s=phaseStart(ph);return s?addD(monday(s),(+wk-1)*7+(+di)):null}
function barChart(data,unit,fmt){
  const W=320,H=140,pl=8,pr=8,pt=18,pb=22,n=data.length,max=Math.max(1,...data.map(d=>d.v)),bw=(W-pl-pr)/n,Y=v=>pt+(H-pt-pb)*(1-v/max);
  const bars=data.map((d,i)=>{const x=pl+i*bw+1,w=bw-2,y=Y(d.v),h=H-pb-y;return `<g><title>${esc(d.lbl)}: ${fmt(d.v)} ${unit}</title>${d.v>0?`<path d="M${x},${H-pb}V${y+Math.min(4,h)}q0,-4 4,-4h${w-8}q4,0 4,4V${H-pb}z" fill="var(--accent)" opacity="${i===n-1?1:.55}"/>`:""}<rect x="${x}" y="${pt}" width="${w}" height="${H-pt-pb}" fill="transparent"/>${i===n-1||i===0?`<text x="${x+w/2}" y="${H-6}" text-anchor="middle">${esc(d.lbl)}</text>`:""}${i===n-1&&d.v>0?`<text x="${x+w/2}" y="${y-5}" text-anchor="middle" style="fill:var(--ink)">${fmt(d.v)}</text>`:""}</g>`}).join("");
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(unit)} per week">${`<line x1="${pl}" x2="${W-pr}" y1="${H-pb}" y2="${H-pb}" stroke="var(--line)"/>`}${bars}</svg>`;
}
function renderWeekly(){
  const box=$("#weekly");if(!box)return;const m0=monday(today()),weeks=[...Array(8)].map((_,i)=>addD(m0,-7*(7-i))),key=d=>isoLocal(d);
  const days={},miles=weekMiles(),kgmi={};
  Object.keys(S.done).forEach(k=>{const d=dayDate(k);if(d){const w=key(monday(d));days[w]=(days[w]||0)+1}});
  Object.entries(S.tablog).forEach(([k,v])=>{if(!v.date||!(+v.mi>0))return;const [ph,wk,tk]=k.split(":"),P=BYID[ph],pl=P&&P.tabs[tk]?P.tabs[tk].weeks[wk-1]:null,w=key(monday(parseD(v.date)));kgmi[w]=(kgmi[w]||0)+(+v.mi)*(+v.kg||(pl?pl.kg:0))});
  const cw=key(m0),pw=key(addD(m0,-7)),loc=locateToday();let planned=0;
  if(loc&&loc.id){const ph=BYID[loc.id];planned=weekSched(ph,loc.week,S.opt).filter(d=>!(d[0].length===1&&d[0][0]==="rest")).length}
  const lbl=d=>fmtD(d),delta=(a,b)=>b?` <small class="muted">${a>=b?"+":"−"}${Math.abs(a-b).toFixed(1)} vs last week</small>`:"";
  box.innerHTML=`<div class="card"><div class="ch"><h3>This week</h3><span class="muted mono">from ${fmtD(m0)}</span></div>
    <div class="stat"><div><b>${days[cw]||0}${planned?` / ${planned}`:""}</b><span>Training days done</span></div><div><b>${(miles[cw]||0).toFixed(1)}</b><span>Loaded miles${delta(miles[cw]||0,miles[pw]||0)}</span></div><div><b>${Math.round(kgmi[cw]||0).toLocaleString("en-GB")}</b><span>kg-miles carried</span></div><div><b>${S.checkin[cw]?"Done":"Not yet"}</b><span>Check-in</span></div></div>
    <div class="charts" style="margin-top:6px"><div class="chart"><h4>Loaded miles per week</h4>${barChart(weeks.map(d=>({lbl:lbl(d),v:miles[key(d)]||0})),"miles",v=>v.toFixed(1))}</div>
    <div class="chart"><h4>Training days done per week</h4>${barChart(weeks.map(d=>({lbl:lbl(d),v:days[key(d)]||0})),"days",v=>String(v))}</div></div>
    <details><summary class="sum">Table</summary><div class="tbl"><table><thead><tr><th>Week of</th><th>Days done</th><th>Loaded miles</th><th>kg-miles</th></tr></thead><tbody>${weeks.slice().reverse().map(d=>`<tr><td>${fmtD(d)}</td><td class="num">${days[key(d)]||0}</td><td class="num">${(miles[key(d)]||0).toFixed(1)}</td><td class="num">${Math.round(kgmi[key(d)]||0)}</td></tr>`).join("")}</tbody></table></div></details></div>`;
}

/* ---------- 7. mental skills ---------- */
let breath=null;
function renderMind(){
  const b=$("#breathBox");if(!b)return;
  b.innerHTML=`<div class="breath"><div class="bcirc" id="bcirc"><span id="bcue">Ready</span><small id="bcount"></small></div></div>
    <div class="calrow" style="justify-content:center"><div class="field" style="flex:0 0 140px"><label for="bRounds">Rounds</label><select id="bRounds"><option>4</option><option selected>6</option><option>10</option></select></div>
    <div class="field" style="flex:0 0 140px"><label for="bSecs">Seconds per side</label><select id="bSecs"><option>3</option><option selected>4</option><option>5</option></select></div>
    <button class="btn solid" data-breath="go" id="bGo">${breath?"Stop":"Start"}</button></div>`;
}
function breathStart(){
  if(breath){clearInterval(breath.t);breath=null;renderMind();return}
  const secs=+$("#bSecs").value,rounds=+$("#bRounds").value,PH=[["Breathe in",1.25],["Hold",1.25],["Breathe out",0.8],["Hold",0.8]];
  breath={i:0,s:secs,round:1};const c=$("#bcirc");$("#bGo").textContent="Stop";
  const step=()=>{if(!breath)return;const ph=PH[breath.i];$("#bcue").textContent=ph[0];c.style.transitionDuration=(ph[0]==="Hold"?0.2:secs)+"s";c.style.transform=`scale(${ph[1]})`;
    let left=secs;$("#bcount").textContent=`${left} · round ${breath.round}/${rounds}`;clearInterval(breath.t);
    breath.t=setInterval(()=>{left--;if(left>0){$("#bcount").textContent=`${left} · round ${breath.round}/${rounds}`;return}
      breath.i=(breath.i+1)%4;if(breath.i===0)breath.round++;if(breath.round>rounds){clearInterval(breath.t);breath=null;$("#bcue").textContent="Done";$("#bcount").textContent="Notice how you feel";c.style.transform="scale(1)";$("#bGo").textContent="Start";return}step()},1000)};
  step();
}

/* ---------- events ---------- */
document.addEventListener("click",ev=>{
  const t=ev.target;
  const g=t.closest("[data-gpx]");if(g){exportGPX(g.dataset.gpx);return}
  const so=t.closest("[data-sos]");if(so){if(so.dataset.sos==="loc")sosLocate();if(so.dataset.sos==="copy")navigator.clipboard.writeText(so.dataset.msg).then(()=>so.textContent="Copied").catch(()=>{});return}
  if(t.closest("[data-breath]")){breathStart();return}
});
document.addEventListener("change",ev=>{const t=ev.target;
  if(t.id==="fuelH"||t.id==="fuelHeat"){store.set("fuelH",$("#fuelH").value);store.set("fuelHeat",$("#fuelHeat").value);$("#fuelOut").innerHTML=fuelHTML(+$("#fuelH").value,$("#fuelHeat").value)}});

/* ---------- screen banners: archive photos (faces blurred) under a dark wash so text stays readable ---------- */
const BG={today:"oman",plan:"malaya",demos:"jungle",routes:"malaya",maps:"jungle",podcasts:"cardiff",progress:"oman",guide:"cardiff",track:"oman",drills:"malaya",kit:"jungle",sos:"cardiff",mind:"jungle"};
(function addBanners(){
  for(const [v,img] of Object.entries(BG)){const sec=$("#v-"+v);if(!sec||v==="today")continue;
    let head=sec.querySelector(":scope > .vhead");
    if(!head){const h2=sec.querySelector(":scope > h2");if(!h2)continue;head=document.createElement("div");head.className="vhead";h2.before(head);head.append(h2);const p=head.nextElementSibling;if(p&&p.tagName==="P")head.append(p)}
    head.classList.add("banner");head.style.setProperty("--bg",`url(img/bg/${img}.jpg)`)}
})();
