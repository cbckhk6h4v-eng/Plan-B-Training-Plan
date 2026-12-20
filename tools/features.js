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
      ${last?`<div class="card"><div class="ch"><h3>Last tab</h3><span class="muted mono">${esc(last.date)}</span></div><div class="stat"><div><b>${last.mi.toFixed(2)} mi</b><span>Distance</span></div><div><b>${esc(last.time)}</b><span>Time</span></div>${last.mi>0?`<div><b>${(last.ms/60000/last.mi).toFixed(1)}</b><span>min/mile</span></div>`:""}</div>${trackSVG(last.pts)}<p class="muted" style="font-size:.85rem">${esc(last.saved)}</p></div>`:""}`;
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
        const lp=trk.pts[trk.pts.length-1];if(!lp||hav(lp,pt)>=15)trk.pts.push([+pt[0].toFixed(5),+pt[1].toFixed(5)])}}
    else{trk.last=pt;trk.pts.push([+pt[0].toFixed(5),+pt[1].toFixed(5)])}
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
    store.set("lasttrk",{date:trk.date,mi,time,ms,pts:trk.pts,saved});save();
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
