/* ================= added features: tracker, sets & rest timer, calendar, check-in, drills, missed sessions, kit ================= */
["sets","checkin","moves","kit","freetabs"].forEach(k=>{S[k]=store.get(k,k==="freetabs"?[]:{});KEYS.push(k)});
S.darea=store.get("darea","All");S.calTime=store.get("calTime","06:30");KEYS.push("darea","calTime");

/* ---------- shared helpers ---------- */
/* which phase/week a date falls in, like locateToday(). Nothing while the plan is held back (adHold in tools/adapt.js) */
function blockWeekOn(d){return adHold()?null:blockWeekRaw(d)}
function blockWeekRaw(d){
  const p=plan();
  for(const id of ["bgpp","bspp","hgpp","spp1","spp2"]){if(p[id]){const w=wkIdx(d,p[id]);if(w>=0&&w<8)return {id,week:w+1}}}
  if(p.maint&&p.maintWeeks>0){const w=wkIdx(d,p.maint);if(w>=0&&w<p.maintWeeks){const left=p.maintWeeks-w;return {id:"maint",week:8-((left-1)%8)}}}
  return null;
}
/* the week's layout with any missed-session moves applied */
function weekSched(ph,wk,opt){
  const sched=ph.sched[opt].map(d=>[d[0].slice(),d[1]]);
  (S.moves[`${ph.id}:${wk}:${opt}`]||[]).forEach(m=>{
    if(m.off){sched[m.from]=[["rest"]];return}
    if(m.swap){[sched[m.from],sched[m.to]]=[sched[m.to],sched[m.from]];return}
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

/* ---------- a tickbox for every exercise in a strength session ----------
   S.exdone holds the ticks. UKSF blocks use the same key as the set log (block:week:session:n, plus "core"); every other plan uses
   the day's own done key plus the exercise's place in the day. Ticking the last exercise marks the day done and unticking one
   clears it, but never on a day that also has a tab to do. The day's done flag stays the only record that a day is complete. */
S.exdone=store.get("exdone",{});KEYS.push("exdone");
const exRow=(k,on,name,opt)=>`<label class="hit extick"><input type="checkbox" data-extick="${k}"${opt?" data-exopt":""} ${on?"checked":""} aria-label="Done: ${esc(name)}"></label>`;
const setsFull=(k,n)=>(S.sets[k]||[]).filter(x=>x&&x.done).length>=n;
/* an exercise counts as ticked once every set is logged, unless it was unticked by hand (stored as 0) */
function exOn(ph,wk,sk,i){const k=logKey(ph.id,wk,sk,i);return k in S.exdone?!!S.exdone[k]:i!=="core"&&setsFull(k,ph[sk].ex[i].sets[wk-1])}
const exList=(ph,sk)=>["core",...ph[sk].ex.map((_,i)=>i)];
const strCount=(ph,wk,sk)=>exList(ph,sk).filter(i=>exOn(ph,wk,sk,i)).length;
const strAll=(ph,wk,sk)=>strCount(ph,wk,sk)===exList(ph,sk).length;
function exProg(ph,wk,sk){if(!ph[sk]||!ph[sk].ex)return "";const n=strCount(ph,wk,sk);return n?` · ${n} of ${exList(ph,sk).length} ticked`:""}
/* the one way exercise ticks change a day's done flag. kind: uksf, cp or tier */
function setDayDone(kind,key,on){const o=kind==="uksf"?S.done:kind==="cp"?S.cprep.done:S.tier&&S.tier.done;if(!o)return;
  if(on)o[key]=o[key]||(kind==="tier"?isoLocal(today()):1);else delete o[key];save();
  if(typeof deCheck==="function")deCheck(key)}
/* the day this session fills on its own (or as one of two choices) this week, or null */
function strDay(ph,wk,sk){const sc=weekSched(ph,wk,S.opt),i=sc.findIndex(d=>d[0].includes(sk));if(i<0)return null;
  const todo=sc[i][0].filter(k=>!(k.startsWith("tab")&&!tabFor(ph,k,wk-1)));return todo.length===1||sc[i][1]==="or"?`${ph.id}:${wk}:${S.opt}:${i}`:null}
function strChange(ph,wk,sk,change){const was=strAll(ph,wk,sk);change();const now=strAll(ph,wk,sk);
  if(was!==now){const d=strDay(ph,wk,sk);if(d)setDayDone("uksf",d,now)}save()}
/* Plan text: which days are strength work, and how a line such as "Romanian deadlift 3 × 8, split squat 3 × 8 each leg" splits into exercises.
   A comma starts a new exercise only when both sides have their own sets, so "4 × 40 m, switch shoulders" stays whole. */
const EX_DAY=/strength|circuit|\bcore\b|job tasks|entry standards/i,EX_NOTE=/^(Easy week|That's the)/,EX_OPT=/^Heights:|if you can reach one/;
const exDay=x=>!x.r&&!x.key&&EX_DAY.test(x.t);
function exSplit(l){const out=[];l.split(/, (?=then )|, /).forEach(p=>{const last=out.length-1,sets=/\d × /;
  if(last>=0&&!(/^then /.test(p)||(sets.test(p)&&sets.test(out[last]))))out[last]+=", "+p;else out.push(p.replace(/^then /,""))});
  return out.map(p=>p[0].toUpperCase()+p.slice(1))}
/* the lines of a plan day: exercises with tickboxes on strength days you can tick, plain bullets otherwise */
function dayLines(x,kind,key){const li=(y,c="")=>`<li${c}>${linkEx(eqText(y))}</li>`;
  if(!key||!exDay(x))return `${exDay(x)?robWarm():""}<ul>${x.x.map(y=>li(y)).join("")}</ul>${robIsTab(x)?robTab():""}`;
  const note=x.acts?x.x:x.x.filter(l=>EX_NOTE.test(l)),acts=x.acts||x.x.filter(l=>!EX_NOTE.test(l)).flatMap(exSplit);
  return `${note.length?`<ul>${note.map(y=>li(y)).join("")}</ul>`:""}${robWarm()}<ul class="exlist" data-exday="${kind}|${key}">${acts.map((y,i)=>{const k=`${key}:${i}`,on=!!S.exdone[k];
    return `<li${on?' class="exd"':""}>${exRow(k,on,eqText(y),EX_OPT.test(y))}<span>${linkEx(eqText(y))}</span></li>`}).join("")}</ul>`}
/* a day ticked on one screen shows as ticked on the others */
document.addEventListener("change",ev=>{const t=ev.target;if(!t.dataset.cpdone&&!t.dataset.tierdone)return;const v=t.closest(".view");if(!v)return;
  setTimeout(()=>{if(v.id!=="v-today")renderToday();if(v.id!=="v-plan")renderPathPlan();if(v.id!=="v-tiers")renderTiers()},0)});
document.addEventListener("change",ev=>{const t=ev.target,k=t.dataset.extick;if(!k)return;const set=()=>{S.exdone[k]=t.checked?1:0},box=t.closest("[data-exday]");
  if(!box){const [p,wk,sk]=k.split(":");strChange(BYID[p],+wk,sk,set);const y=scrollY;rerenderPhaseKeep();renderToday();scrollTo(0,y);
    const e=document.querySelector(`[data-extick="${k}"]`);if(e)e.focus({preventScroll:true});return}
  set();save();t.closest("li").classList.toggle("exd",t.checked);
  const [kind,key]=box.dataset.exday.split("|"),need=[...box.querySelectorAll("[data-extick]:not([data-exopt])")],now=need.every(e=>e.checked),was=need.every(e=>e===t?!e.checked:e.checked);
  if(need.includes(t)&&now!==was){setDayDone(kind,key,now);const day=box.closest(".cp-day"),d=day.querySelector("[data-cpdone],[data-tierdone]");day.classList.toggle("done",now);if(d)d.checked=now}
  const v=t.closest(".view").id;renderToday();if(v!=="v-plan")renderPathPlan();if(v!=="v-tiers")renderCprep();
  if(!t.isConnected){const e=document.querySelector(`#${v} [data-extick="${k}"]`);if(e)e.focus({preventScroll:true})}});
function openSets(sk,i){
  const ph=BYID[S.phase],ex=ph[sk].ex[i],w=S.week-1;setsCtx={sk,i};
  const k=logKey(ph.id,S.week,sk,i),n=ex.sets[w],reps=ex.reps[w],kg=exKg(ph,ex,w),arr=S.sets[k]||[];
  const weighted=!["corr","text"].includes(ex.load.type);
  $("#setsSheet").innerHTML=`<div class="top"><div><div class="eyebrow">${esc(ph.name)} · week ${S.week} · ${esc(ph[sk].title)}</div><h3 id="setsTitle" style="font-size:var(--t9)">${esc(ex.name)}</h3>
    <p class="muted">Target ${n} × ${reps}${kg?` at ${fmtKg(kg)} kg`:""}. Rest ${esc(ph.rest)} between sets: tick a set and the timer starts.</p></div><button class="x" data-closesets aria-label="Close">✕</button></div>
    ${Array.from({length:n},(_,j)=>{const v=arr[j]||{};return `<div class="setrow${v.done?" done":""}"><span class="n">Set ${j+1}</span>
      ${weighted?`<input type="number" inputmode="decimal" step="0.5" min="0" data-setf="${j}:kg" value="${esc(v.kg??"")}" placeholder="${kg?fmtKg(kg):"kg"}" aria-label="Set ${j+1} kg"><span class="muted">×</span>`:`<span></span><span></span>`}
      <input type="number" inputmode="numeric" min="0" step="1" data-setf="${j}:reps" value="${esc(v.reps??"")}" placeholder="${reps==="max"?"max":reps}" aria-label="Set ${j+1} reps">
      <button class="ok" data-setok="${j}" aria-label="${v.done?"Undo set":"Set done"} ${j+1}">✓</button></div>`}).join("")}
    <p class="muted" style="font-size:var(--t3)">Leave a box empty to use the target. Your heaviest completed set fills in "Top set" for your progress charts.</p>`;
  $("#setsOverlay").hidden=false;document.body.style.overflow="hidden";
}
function closeSets(){$("#setsOverlay").hidden=true;document.body.style.overflow="";setsCtx=null;rerenderPhaseKeep()}
function setDone(j){
  const ph=BYID[S.phase],{sk,i}=setsCtx,ex=ph[sk].ex[i],w=S.week-1,k=logKey(ph.id,S.week,sk,i);
  const arr=S.sets[k]=S.sets[k]||[],v=arr[j]=arr[j]||{},was=setsFull(k,ex.sets[w]);
  strChange(ph,S.week,sk,()=>{v.done=!v.done;if(was!==setsFull(k,ex.sets[w]))delete S.exdone[k]});
  if(v.done){
    const kgIn=$(`[data-setf="${j}:kg"]`),rIn=$(`[data-setf="${j}:reps"]`),kg=exKg(ph,ex,w);
    v.kg=kgIn?(kgIn.value||(kg?String(kg):"")):"";v.reps=rIn.value||(typeof ex.reps[w]==="number"?String(ex.reps[w]):"");v.date=isoLocal(today());
    if(j<ex.sets[w]-1)startRest(restSecs(ph),`Rest before set ${j+2}`);
  }
  const best=arr.filter(x=>x&&x.done&&+x.kg>0&&+x.reps>0).sort((a,b)=>oneRM(+b.kg,+b.reps)-oneRM(+a.kg,+a.reps))[0];
  if(best&&ex.load.type!=="corr"&&ex.load.type!=="text"&&ex.load.type!=="bw")S.log[k]={kg:best.kg,reps:best.reps,date:S.log[k]?.date||best.date};
  save();openSets(sk,i);
}
let restEnd=store.get("restEnd",0),restLbl=store.get("restLbl","Rest"),restTick=null,actx=null;
function unlockAudio(){try{actx=actx||new (window.AudioContext||window.webkitAudioContext)();if(actx.state==="suspended")actx.resume()}catch(e){}}
/* The sound stays ready for a whole TAB: iPhones don't always let a stopped one restart, and the off-route warning needs it. */
function beep(){try{if(actx&&actx.state!=="running")actx.resume().catch(()=>{});if(!actx)return;[0,0.35,0.7].forEach(t=>{const o=actx.createOscillator(),g=actx.createGain();o.frequency.value=880;o.connect(g);g.connect(actx.destination);g.gain.setValueAtTime(.25,actx.currentTime+t);g.gain.exponentialRampToValueAtTime(.001,actx.currentTime+t+.25);o.start(actx.currentTime+t);o.stop(actx.currentTime+t+.3)})}catch(e){}try{navigator.vibrate&&navigator.vibrate([300,150,300])}catch(e){}}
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
let trkPaint=0,trkSeen="",trkDirty=false,trkSaved=0,trkSavedKey="",trkUnsaved=false,trkFixAt=0,trkWatchAt=0,wakeWant=false,wakeBusy=false,wakeTried=0,wakeFail=false;
const WAKE_MSG="Your phone may lock itself, which stops GPS. Set it to stay on: on iPhone, Settings → Display & Brightness → Auto-Lock → Never. Change it back afterwards.";
const M_PER_MI=1609.344;
function hav(a,b){const R=6371000,r=Math.PI/180,dla=(b[0]-a[0])*r,dlo=(b[1]-a[1])*r;const x=Math.sin(dla/2)**2+Math.cos(a[0]*r)*Math.cos(b[0]*r)*Math.sin(dlo/2)**2;return 2*R*Math.asin(Math.sqrt(x))}
/* h:mm. The minutes are rounded first, so 59.8 is 1:00 and not 0:60 */
const hmS=m=>{if(m==null)return "–";m=Math.round(m);return `${Math.floor(m/60)}:${String(m%60).padStart(2,"0")}`};
const trkElapsed=()=>trk?trk.elapsed+(trk.running?Date.now()-trk.runStart:0):0;
function tabChoices(){
  const out=[],seen=new Set(),add=(id,wk)=>{const ph=BYID[id];if(!ph)return;Object.keys(ph.tabs).forEach(k=>{const t=tabFor(ph,k,wk-1),key=`${id}:${wk}:${k}`;if(!t||seen.has(key))return;seen.add(key);
    out.push({key,label:`${ph.name} wk ${wk} · ${ph.tabs[k].title} · ${t.kg} kg, ${t.mi==="max"?"max distance":t.mi+" mi"}`,t})})};
  /* in rehab the plan's tabs are on hold: only the rehab step or a free tab */
  if(rhOn()){if(S.rehab.stage===3&&rhToday().go){const x=rhLoadStep(S.rehab.step);out.push({key:`rehab:${S.rehab.step}`,label:`Rehab step ${S.rehab.step+1} · ${x.kg} kg, ${x.mi} mi`,t:x})}out.push({key:"",label:"Free TAB (not in the plan)",t:null});return out}
  const loc=locateToday(),now=planOn(today());if(loc&&loc.id)add(loc.id,loc.week);if(S.phase&&BYID[S.phase]&&(S.bac||S.sel||!S.tier))add(S.phase,S.week);
  /* this week's course TABs, today's or the next one still to do first */
  if(now&&now.kind==="cp"){const di=(today().getDay()+6)%7,L=cpDays(now.id,now.w).map((x,i)=>({x,i,t:adCpTab(x),dk:`${now.id}:${now.w}:${i}`})).filter(o=>o.t);L.sort((a,b)=>!!S.cprep.done[a.dk]-!!S.cprep.done[b.dk]||(a.i<di)-(b.i<di)||a.i-b.i);
    L.forEach(o=>out.push({key:"cp:"+o.dk,label:`${CPLAN[now.id].short} prep wk ${now.w} · ${DAYS[o.i]} ${o.x.t.replace(/[:,]? *[\d.]+ (miles|km), [\d.]+ kg/,"").trim()||"TAB"} · ${fmtKg(o.t.kg)} kg, ${+o.t.mi.toFixed(1)} mi`,t:cpTarget(o.x,o.t)}))}
  if(typeof S.tier!=="undefined"&&S.tier&&TIER[S.tier.id]){const w=tierWeek();tierTabs(w).forEach(x=>{if(!seen.has(x.key)&&(!now||now.kind==="tier"||trkPick===x.key)){seen.add(x.key);out.push(x)}});if(w===TIER[S.tier.id].weeks){const tt=tierTestChoice();out.push(tt)}}
  out.push({key:"",label:"Free TAB (not in the plan)",t:null});return out;
}
/* a course plan TAB with the pace from its first line, if it gives one */
function cpTarget(x,t){const m=/(\d{1,2}:\d\d(?:\s?[-–]\s?\d{1,2}:\d\d)?) ?min\/mile/.exec(x.x.join(" "));return {mi:+t.mi.toFixed(2),kg:t.kg,pace:m?m[1].replace(/\s?–\s?/,"-"):""}}
let trkPick=null,trkDraft=null;
const parsePace=x=>{x=String(x==null?"":x).trim();const m=/^(\d{1,2})(?:[:.](\d{1,2}))?$/.exec(x);if(!m)return null;const v=+m[1]+(+(m[2]||0))/60;return v>=5&&v<=40?v:null};
function trkDefaults(c){const tg=trkTarget(c&&c.t);return {pick:c?c.key:"",kg:tg?String(tg.kg):String(store.get("lastKg","")),cut:c&&c.t&&c.t.rehab?"":tg&&tg.pace?mmss(tg.pace*60):store.get("lastCut","15:00")}}
/* Splits are kept per mile and per km. Tabs recorded before the km splits were added only have miles. */
const splitSet=x=>isKm()&&x.splitsK&&x.splitsK.length?[x.splitsK,"km"]:isKm()&&x.splitsK?[[],"km"]:[x.splits,"mi"];
function splitsHTML(x){const [sp,u]=splitSet(x),cut=x.cut?(u==="km"?x.cut/M2K:x.cut):null;if(!sp||!sp.length)return "";
  return `<div class="tbl" data-nounit><table><thead><tr><th>${u==="km"?"Km":"Mile"}</th><th>Split</th><th>Total</th></tr></thead><tbody>${sp.map((t,i)=>{const d=(t-(i?sp[i-1]:0))/60000;return `<tr><td class="num">${i+1}</td><td class="num">${mmss(d*60)}${cut&&d>cut?` <span class="pill warn">slow</span>`:""}</td><td class="num">${hms(t)}</td></tr>`}).join("")}</tbody></table></div>`}
function trkTarget(t){if(!t)return null;const r=paceRange(t.pace);return {kg:t.kg,mi:typeof t.mi==="number"?t.mi:null,pace:r&&!t.rehab?r[1]:null,paceTxt:paceText(t),test:typeof t.pace==="object"?t.pace.test:null}}
function renderTrack(){
  const box=$("#trackBox");if(!box)return;trkPaint=Date.now();trkSeen=trkKey();trkDirty=false;
  if(!trk){
    const ch=tabChoices();if(trkPick===null||!ch.some(c=>c.key===trkPick))trkPick=ch[0].key;
    const last=store.get("lasttrk",null),cc=ch.find(x=>x.key===trkPick);if(!trkDraft||trkDraft.pick!==trkPick)trkDraft=trkDefaults(cc);
    box.innerHTML=`${ebBanner()}<div class="card"><label for="trkSel" class="muted" style="font-size:var(--t3)">Which TAB?</label><select id="trkSel">${ch.map(c=>`<option value="${c.key}"${c.key===trkPick?" selected":""}>${esc(c.label)}</option>`).join("")}</select>
      ${(()=>{const c=ch.find(x=>x.key===trkPick),tg=trkTarget(c&&c.t);return tg?`<div class="trk-target"><span class="fact">${tg.kg} kg</span>${tg.mi?`<span class="fact">${tg.mi} miles</span>`:""}<span class="fact">${esc(tg.paceTxt)}</span></div>`:""})()}
      <div class="ci-grid" style="margin-top:10px"><div class="field"><label for="trkKg">Bergen weight (kg)</label><input type="number" id="trkKg" data-trkd="kg" inputmode="decimal" step="0.5" min="0" max="80" value="${esc(trkDraft.kg)}"></div>
        <div class="field"><label for="trkCut">Cut-off pace (min/mile)</label><input type="text" id="trkCut" data-trkd="cut" data-u="pace" inputmode="decimal" placeholder="${uPaceIn("15:00")}" value="${esc(uPaceIn(trkDraft.cut))}"></div></div>
      <div class="trk-acts"><button class="btn go" data-trkact="start">Start TAB</button></div>
      <p class="muted" style="font-size:var(--t3)"><b>Keep Bergen open and don't lock the phone:</b> recording stops while it's locked. The battery screen saves power instead. Your phone will ask to use your location: allow it. It stays on this phone.</p>
      ${nvPickHTML()}
      <details class="trkopt"${store.get("trkopt",0)?" open":""}><summary class="sum">Recorder options</summary>
      <label class="tog"><input type="checkbox" id="trkGlove" ${store.get("glove",true)?"checked":""}><span><b>Glove mode</b>: big numbers and big buttons for cold hands and a phone in a chest pouch</span></label>
      <label class="tog"><input type="checkbox" id="trkVoice" ${store.get("voice",false)?"checked":""}><span><b>Spoken updates</b>: your split, average pace and how you're doing against the target, read out through your headphones so the phone can stay in a pocket</span></label>
      <label class="tog"><input type="checkbox" id="trkSaver" ${svAuto?"checked":""}><span><b>Battery screen</b>: goes nearly black after 30 seconds without a touch, and keeps recording. Two taps bring everything back</span></label>
      <div class="field" style="margin-top:6px"><label for="trkVoiceEvery">Read out</label><select id="trkVoiceEvery" data-nounit>${[["mi","Every mile"],["half","Every half mile"],["km","Every kilometre"]].map(([v,l])=>`<option value="${v}"${store.get("voiceEvery",UNIT)===v?" selected":""}>${l}</option>`).join("")}</select></div>
      <p class="muted" style="font-size:var(--t2)">With a target pace it also warns you each time you drop another minute behind, says when you're back on target, and calls halfway and the last mile.</p><button class="btn" data-trkact="voicetest" type="button" style="justify-self:start">Hear a sample</button>
      <p class="muted" style="font-size:var(--t2)">You'll get a buzz and a warning if your average pace drifts slower than the cut-off, and the app works out the pace you need for the rest. Leave it blank for no warning. For a plan TAB it starts at the slow end of the target; set it to your course's standard for a test march.</p>
      ${SV_TIPS}</details></div>
      ${trkMsg?`<p class="warn">${esc(trkMsg)}</p>`:""}
      ${last?`<div class="card"><div class="ch"><h3>Last TAB</h3><span class="muted mono">${esc(last.date)}</span></div><div class="stat"><div><b>${last.mi.toFixed(2)} mi</b><span>Distance</span></div><div><b>${esc(last.time)}</b><span>Time</span></div>${last.mi>0?`<div><b>${uClock(uPace(last.ms/60000/last.mi))}</b><span>min/mile</span></div>`:""}${last.kg?`<div><b>${fmtKg(last.kg)} kg</b><span>Bergen</span></div>`:""}${last.asc!=null?`<div><b>${Math.round(last.asc)} m</b><span>Ascent</span></div>`:""}</div>${trackSVG(last.pts)}${(splitSet(last)[0]||[]).length?`<details><summary class="sum" data-nounit>${splitSet(last)[1]==="km"?"Km":"Mile"} splits</summary>${splitsHTML(last)}</details>`:""}${nvSaved(last)}<p class="muted" style="font-size:var(--t3)">${esc(last.saved)}</p></div>`:""}${gpxImportHTML()}${tracksList()}`;
    return;
  }
  const tg=trk.target,el=trkElapsed(),mi=trk.dist/M_PER_MI,avg=mi>0.05?el/60000/mi:null;
  let cur=null;const rc=trk.recent||[];if(rc.length>1){const a=rc[0],b=rc[rc.length-1],dm=(b[1]-a[1])/M_PER_MI;if(dm>0.03)cur=(b[0]-a[0])/60000/dm}
  let ahead="";if(tg&&tg.pace&&mi>0.1){const diff=mi*tg.pace-el/60000;ahead=`<div><b class="${diff>=0?"ahead":"behind"}">${diff>=0?"+":"−"}${mmss(Math.abs(diff)*60)}</b><span>${diff>=0?"Ahead of":"Behind"} target pace</span></div>`}
  let proj="";if(tg&&tg.mi&&avg)proj=`<div><b>${hm(avg*tg.mi)}</b><span>Finish time for ${tg.mi} mi at this pace</span></div>`;
  let cutH="";if(trk.cut&&avg&&mi>0.25){const over=avg-trk.cut,goal=tg&&tg.mi&&tg.mi>mi?tg.mi:null,need=goal?(goal*trk.cut-el/60000)/(goal-mi):null;
    if(over>0)cutH=`<div class="warn cutwarn" role="alert"><b>Slower than cut-off.</b> Average ${uClock(uPace(avg))} against a cut-off of ${uClock(uPace(trk.cut))} ${uPer()}.${goal?need>0?` To finish ${goal} mi inside the cut-off, average ${uClock(uPace(need))} ${uPer()} for the last ${(goal-mi).toFixed(1)} mi.`:` You can't make the cut-off for ${goal} mi now: keep going safely and learn from the splits.`:""}</div>`;
    else cutH=`<div class="warn ok">Inside the cut-off by ${uClock(uPace(-over))} ${uPer()} (cut-off ${uClock(uPace(trk.cut))}).${cur&&cur>trk.cut?" Your last few minutes were slower than cut-off pace, so push on.":""}</div>`}
  const acc=trk.acc;$("#trackBox").classList.toggle("glove",!!trk.glove);
  $("#trackBox").innerHTML=`<div class="eyebrow">${esc(capTab(trk.label))}${trk.kg?` · ${fmtKg(trk.kg)} kg`:""}${tg?` · target ${esc(tg.paceTxt)}`:""}</div>
    <div class="gps"><i class="${acc==null?"":acc<=20?"ok":"weak"}"></i>${acc==null?"Waiting for GPS…":`GPS ±${Math.round(acc)} m`}${trk.running?"":" · paused"}</div>
    ${nvHTML()}
    <div class="trk-big"><div class="main"><b id="trkTime">${hms(el)}</b><span>${isTest(trk)?"Test time, stops included":"Time"}</span></div>
      <div><b>${uD(mi,2)}</b><span>Miles${tg&&tg.mi?` of ${uPlan(tg.mi)}`:""}</span></div>
      <div><b>${avg?uClock(uPace(avg)):"–"}</b><span>Average min/mile</span></div>
      <div><b>${cur?uClock(uPace(cur)):"–"}</b><span>Current min/mile</span></div>
      ${ahead||`<div data-nounit><b>${(isKm()?mi:trk.dist/1000).toFixed(2)}</b><span>${isKm()?"Miles":"Kilometres"}</span></div>`}<div><b>${Math.round(trk.asc||0)} m</b><span>Ascent</span></div>${proj}</div>
    ${cutH}
    <div class="trk-acts">${trk.running?`<button class="btn" data-trkact="pause">Pause</button>`:`<button class="btn go" data-trkact="resume">Resume</button>`}<button class="btn stop" data-trkact="finish">Finish &amp; save</button></div>
    <div class="trk-mini"><button class="btn" data-trkact="voice" aria-pressed="${!!trk.voice}">${trk.voice?"Voice on":"Voice off"}</button><button class="btn" data-trkact="glove" aria-pressed="${!!trk.glove}">${trk.glove?"Glove mode on":"Glove mode off"}</button>${trk.running?`<button class="btn" data-trkact="dark">Battery screen now</button>`:""}<button class="btn" data-trkact="autodark" aria-pressed="${svAuto}">${svAuto?"Auto battery screen on":"Auto battery screen off"}</button></div>
    ${trk.running&&wakeFail?`<p class="warn">${esc(WAKE_MSG)}</p>`:""}
    ${trk.gap?`<p class="warn">${trkGapTxt(trk.gap)}</p>`:""}
    ${trkMsg?`<p class="warn">${esc(trkMsg)}</p>`:""}
    ${trk.pts.length>1?trackSVG(trk.pts,400):""}
    ${(splitSet(trk)[0]||[]).length?`<h3 style="font-size:var(--t6)" data-nounit>${splitSet(trk)[1]==="km"?"Km":"Mile"} splits</h3>${splitsHTML(trk)}`:""}
    ${trk.nav?"":nvPickHTML(true)}${ebBanner()}
    <button class="btn" data-trkact="discard" style="justify-self:start">Discard this TAB</button>`;
}
/* max thins a long line while recording, when it is redrawn every few seconds */
function trackSVG(pts,max){
  if(!pts||pts.length<2)return "";const la=pts.map(p=>p[0]),lo=pts.map(p=>p[1]),c=Math.cos(la[0]*Math.PI/180);
  const x0=Math.min(...lo),x1=Math.max(...lo),y0=Math.min(...la),y1=Math.max(...la),w=Math.max((x1-x0)*c,1e-5),h=Math.max(y1-y0,1e-5),s=280/Math.max(w,h);
  const st=max?Math.ceil(pts.length/max):1,D=st>1?pts.filter((p,i)=>i%st===0||i===pts.length-1):pts;
  const P=D.map(p=>`${(10+(p[1]-x0)*c*s).toFixed(1)},${(10+(y1-p[0])*s).toFixed(1)}`).join(" ");
  return `<svg class="trk-svg" viewBox="0 0 ${Math.ceil(w*s+20)} ${Math.ceil(h*s+20)}" role="img" aria-label="Shape of your route"><polyline points="${P}" fill="none" stroke="var(--key)" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/><circle cx="${P.split(" ")[0].split(",")[0]}" cy="${P.split(" ")[0].split(",")[1]}" r="5" fill="var(--sup)"/></svg>`;
}
async function keepAwake(on){wakeWant=on;
  if(!on){const l=wakeLock;wakeLock=null;wakeFail=false;if(l)try{await l.release()}catch(e){}return}
  if(wakeLock||wakeBusy||document.hidden)return;wakeTried=Date.now();if(!("wakeLock" in navigator)){wakeFail=true;return}
  wakeBusy=true;try{const l=await navigator.wakeLock.request("screen");wakeFail=false;if(wakeWant){wakeLock=l;l.addEventListener("release",()=>{if(wakeLock===l)wakeLock=null})}else await l.release()}catch(e){wakeFail=wakeWant&&!document.hidden}wakeBusy=false}
/* What has to show and be saved at once: checkpoints, going off route, splits, cut-off and GPS messages. Everything else can wait a few seconds. */
const trkKey=()=>trk?[trk.nav?[trk.nav.k,trk.nav.on,trk.nav.off]:0,!!trk.cutWarn,trk.acc==null,trkMsg,(trk.splits||[]).length,(trk.splitsK||[]).length,trk.gap||0,wakeFail].join("|"):"";
/* Every GPS fix is counted, but the screen is redrawn at most every 3 seconds, and the recording is written to storage every 15. Both are heavy work on a long TAB. */
function trkShow(){if(svOn()){svPaint();return}if(document.hidden||$("#v-track").hidden){trkDirty=true;return}
  if(trkKey()===trkSeen&&Date.now()-trkPaint<3000){trkDirty=true;return}renderTrack()}
function trkKeep(force){if(!trk||!trkUnsaved)return;const k=trkKey();if(!force&&k===trkSavedKey&&Date.now()-trkSaved<15000)return;trkSaved=Date.now();trkSavedKey=k;trkUnsaved=false;store.set("trk",trk)}
const trkGapTxt=ms=>`GPS stopped for ${Math.round(ms/60000)} min in total, from a locked screen or no view of the sky. Your time is right, but that stretch is measured in a straight line, so the distance may be short.`;
window.addEventListener("pagehide",()=>trkKeep(true));
document.addEventListener("visibilitychange",()=>{if(document.hidden){trkKeep(true);return}if(!trk||!trk.running)return;
  keepAwake(true);if(actx&&actx.state!=="running")actx.resume().catch(()=>{});svTouch=Date.now();trkPaint=0;trkShow();
  /* GPS doesn't always come back by itself after the phone has been locked, so ask for it again */
  const t=Date.now();setTimeout(()=>{if(trk&&trk.running&&!document.hidden&&trkFixAt<t){watchGPS(false);watchGPS(true)}},8000)});
function watchGPS(on){
  if(on&&watchId==null&&navigator.geolocation){trkFixAt=0;trkWatchAt=Date.now();watchId=navigator.geolocation.watchPosition(onPos,err=>{trkMsg=err.code===1?"Location is blocked. On iPhone: Settings → Privacy & Security → Location Services → Safari Websites → While Using the App.":"GPS can't get a fix yet. Move into the open and wait a moment.";trkShow()},{enableHighAccuracy:true,maximumAge:0,timeout:30000})}
  if(!on&&watchId!=null){navigator.geolocation.clearWatch(watchId);watchId=null}
}
/* a saved track point: latitude, longitude, seconds, and the height in metres when GPS gives a usable one */
const trkPt=(pt,c)=>{const o=[+pt[0].toFixed(5),+pt[1].toFixed(5),Math.round(pt[2]/1000)];if(c.altitude!=null&&!(c.altitudeAccuracy>25))o.push(Math.round(c.altitude));return o};
function onPos(p){
  if(!trk)return;const c=p.coords;trk.acc=c.accuracy;trkMsg="";trkFixAt=Date.now();
  if(trk.running&&c.altitude!=null&&!(c.altitudeAccuracy>25)){const a=c.altitude;if(trk.eref==null)trk.eref=a;else if(a-trk.eref>=4){trk.asc=(trk.asc||0)+a-trk.eref;trk.eref=a}else if(trk.eref-a>=4)trk.eref=a}
  nvFix(c,p.timestamp||Date.now());
  if(trk.running&&c.accuracy<=35){
    const pt=[c.latitude,c.longitude,p.timestamp||Date.now()];
    if(trk.last){const d=hav(trk.last,pt),dt=(pt[2]-trk.last[2])/1000;
      if(trk.fixT&&pt[2]-trk.fixT>60000&&d>=50)trk.gap=(trk.gap||0)+pt[2]-trk.fixT;
      if(d>=5&&!(dt>0&&d/dt>7)){trk.dist+=d;trk.splits=trk.splits||[];const ns=trk.splits.length;while(trk.dist>=(trk.splits.length+1)*M_PER_MI)trk.splits.push(trkElapsed());trk.splitsK=trk.splitsK||[];while(trk.dist>=(trk.splitsK.length+1)*1000)trk.splitsK.push(trkElapsed());const vq=[];if(trk.splits.length>ns){const m=splitMsg();if(m)vq.push(m)}
        if(trk.cut&&trk.dist>400){const avg=trkElapsed()/60000/(trk.dist/M_PER_MI),slow=avg>trk.cut;if(slow&&!trk.cutWarn){try{navigator.vibrate&&navigator.vibrate([400,200,400])}catch(e){}vq.push(`Warning. Average ${spk(uPace(avg))} a ${uOne()}, slower than the cut-off of ${spk(uPace(trk.cut))}.`)}trk.cutWarn=slow}
        voiceCues(vq);trk.last=pt;(trk.recent=trk.recent||[]).push([trkElapsed(),trk.dist]);while(trk.recent.length>2&&trk.recent[trk.recent.length-1][0]-trk.recent[0][0]>300000)trk.recent.shift();
        const lp=trk.pts[trk.pts.length-1];if(!lp||hav(lp,pt)>=15)trk.pts.push(trkPt(pt,c))}}
    else{trk.last=pt;trk.pts.push(trkPt(pt,c))}
    trk.fixT=pt[2];if(S.gpslog===false)trk.pts.length=0;
    trkUnsaved=true;
  }
  nvFlush();trkKeep();trkShow();
}
/* tier tests are timed from start to finish like the real thing, stops included. Other TABs leave out the pauses */
const isTest=x=>!!x&&String(x.key||"").startsWith("tiertest:");
function trkAction(a){
  if(trk)unlockAudio(); /* after a reload the warning sound needs a tap before it can play */
  if(a==="dark"){svOpen();return}
  if(a==="autodark"){svAuto=!svAuto;store.set("saver",svAuto)}
  if(a==="start"){if(!navigator.geolocation){trkMsg="This browser can't use GPS.";renderTrack();return}
    const c=tabChoices().find(x=>x.key===trkPick)||{key:"",label:"Free TAB",t:null};
    const dr=trkDraft||trkDefaults(c);store.set("lastKg",dr.kg);if(!(c&&c.t&&c.t.rehab))store.set("lastCut",dr.cut);
    const gl=store.get("glove",true),vo=store.get("voice",false);/* spoken text keeps "Tab" as a word: some voices spell out "TAB" */if(vo)say(`Tab started. Updates ${({half:"every half mile",km:"every kilometre"})[store.get("voiceEvery",UNIT)]||"every mile"}.`);
    trk={glove:gl,voice:vo,kg:+dr.kg>0?+dr.kg:null,cut:parsePace(dr.cut),asc:0,eref:null,splits:[],splitsK:[],key:c.key,label:c.label,target:trkTarget(c.t),elapsed:0,runStart:Date.now(),running:true,dist:0,last:null,pts:[],recent:[],acc:null,date:isoLocal(today())};
    unlockAudio();nvStart(nvPick.id,nvPick.rev);nvPick={id:"",rev:false};store.set("trk",trk);window.scrollTo(0,0);watchGPS(true);keepAwake(true);startTrkTick()}
  if(a==="voicetest"){unlockAudio();say(voiceSample());return}
  if(a==="voice"&&trk){trk.voice=!trk.voice;store.set("voice",trk.voice);store.set("trk",trk);if(trk.voice)say("Voice on")}
  if(a==="glove"&&trk){trk.glove=!trk.glove;store.set("glove",trk.glove);store.set("trk",trk)}
  if(a==="pause"&&trk){trk.elapsed=trkElapsed();trk.running=false;trk.pauseAt=Date.now();if(isTest(trk))trkMsg="Test clock: stops count towards a test, so this pause goes on your time when you resume.";trk.last=null;trk.fixT=null;store.set("trk",trk);watchGPS(false);keepAwake(false)}
  if(a==="resume"&&trk){if(isTest(trk)&&trk.pauseAt)trk.elapsed+=Date.now()-trk.pauseAt;trk.pauseAt=null;trkMsg="";trk.running=true;trk.runStart=Date.now();trk.last=null;store.set("trk",trk);watchGPS(true);keepAwake(true);startTrkTick()}
  if(a==="discard"&&trk){if(!confirmDiscard())return renderTrack();nvStop();trk=null;store.set("trk",null);watchGPS(false);keepAwake(false)}
  if(a!=="start")$("#trackBox").classList.remove("glove");
  let fin=null;
  if(a==="finish"&&trk){fin=trk.key;
    if(trk.dist<80){if(!confirmDiscard("Under 0.05 miles recorded, so there's nothing to save. Tap Finish again to close it without saving."))return renderTrack();nvStop();trk=null;store.set("trk",null);watchGPS(false);keepAwake(false);trkMsg="";return renderTrack()}
    const ms=trkElapsed(),mi=trk.dist/M_PER_MI,mins=ms/60000,time=hmS(mins);let saved=tabSave({v:"Saved",key:trk.key||"",label:trk.label,t:trk.target,date:trk.date||isoLocal(today()),mi,kg:trk.kg,mins,asc:Math.round(trk.asc||0)});
    const rec={id:Date.now(),date:trk.date,label:trk.label,mi,time,ms,pts:trk.pts,saved,kg:trk.kg,asc:Math.round(trk.asc||0),splits:trk.splits||[],splitsK:trk.splitsK||[],cut:trk.cut,nav:nvRec()};if(trk.gap){saved+=" "+trkGapTxt(trk.gap);rec.saved=saved}store.set("lasttrk",rec);const hist=store.get("tracks",[]);hist.unshift(rec);store.set("tracks",hist.slice(0,15));save();
    nvStop();trk=null;store.set("trk",null);watchGPS(false);keepAwake(false);if(S.phase)rerenderPhaseKeep();
  }
  renderTrack();if(fin)deCheck(tabDoneKey(fin));
}
let discardArmed=0;
function confirmDiscard(m){if(Date.now()-discardArmed<4000){discardArmed=0;trkMsg="";return true}discardArmed=Date.now();trkMsg=m||"Tap Discard again to delete this TAB.";return false}
function startTrkTick(){clearInterval(trkTick);trkTick=setInterval(()=>{if(!trk||!trk.running){clearInterval(trkTick);svClose();return}if(document.hidden)return;
  if(!wakeLock&&Date.now()-wakeTried>30000)keepAwake(true); /* some phones drop it when the battery runs low */
  if(svOn()){svPaint();return}const e=$("#trkTime");if(e&&!$("#v-track").hidden){if(trkDirty)trkShow();else e.textContent=hms(trkElapsed())}svIdle()},1000)}
if(trk&&trk.running){watchGPS(true);keepAwake(true);startTrkTick()}

/* A recording counts as the planned TAB from 80% of its distance and weight. t is a trkTarget(); tests for distance have no miles to compare. */
const tabShort=(mi,kg,t)=>!!t&&t.mi>0&&(mi<t.mi*.8||+kg>0&&t.kg>0&&+kg<t.kg*.8);
const tabShortTxt=(w,mi,kg,t)=>`${w}, but not ticked off: the plan was ${t.mi} miles with ${fmtKg(t.kg)} kg, and this was ${mi<9.95?mi.toFixed(1):Math.round(mi)} miles${+kg>0?` with ${fmtKg(+kg)} kg`:""}. If that's all you're doing for it, tick it off yourself.`;

/* ---------- 3. calendar file ---------- */
function icsText(){
  const t=today(),stamp=new Date().toISOString().replace(/[-:]/g,"").replace(/\.\d+/,""),[hh,mm]=(S.calTime||"06:30").split(":").map(Number);
  const ymd=d=>isoLocal(d).replace(/-/g,""),e=s=>uText(String(s)).replace(/\\/g,"\\\\").replace(/;/g,"\\;").replace(/,/g,"\\,").replace(/\n/g,"\\n");
  const eve=sum=>{if(!S.calEve)return [];const [a,b]=S.calEve.split(":").map(Number),m=24*60-(a*60+b);if(!(m>0&&m<=12*60))return [];return ["BEGIN:VALARM","ACTION:DISPLAY",`DESCRIPTION:Tomorrow: ${e(sum)}`,`TRIGGER:-PT${Math.floor(m/60)}H${m%60}M`,"END:VALARM"]};
  const fold=l=>{let o="";while(l.length>73){o+=l.slice(0,73)+"\r\n ";l=l.slice(73)}return o+l};
  const ev=(d,uid,sum,desc)=>["BEGIN:VEVENT",`UID:${uid}@bacs-hills-plan`,`DTSTAMP:${stamp}`,`DTSTART;VALUE=DATE:${ymd(d)}`,`DTEND;VALUE=DATE:${ymd(addD(d,1))}`,`SUMMARY:${e(sum)}`,`DESCRIPTION:${e(desc)}`,"TRANSP:TRANSPARENT",
    "BEGIN:VALARM","ACTION:DISPLAY",`DESCRIPTION:${e(sum)}`,`TRIGGER:PT${hh}H${mm}M`,"END:VALARM",...eve(sum),"END:VEVENT"];
  const L=["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//Bergen TAB Prep//EN","CALSCALE:GREGORIAN","X-WR-CALNAME:Bergen training"];let n=0;
  const p=plan(),uk=pathId()==="uksf",cd=!uk&&PATHS[pathId()].cp?parseD(S.cprep.date):null,T=S.tier&&TIER[S.tier.id];
  const end=uk&&(p.selWeek||p.bacWeek)||cd||(T?addD(parseD(S.tier.start),T.weeks*7-1):null);if(!end)return null;
  for(let d=monday(t);d<=end;d=addD(d,1)){
    if(d<t)continue;const dp=dayPlanFor(d);if(!dp)continue;
    if(dp.kind!=="uksf"){if(dp.x.r)continue;L.push(...ev(d,`${dp.kind}-${ymd(d)}`,dp.x.t,`${dp.title}.\n${dp.x.x.map(eqText).join("\n")}\nDetails in the Bergen app.`));n++;continue}
    const loc=blockWeekOn(d);if(!loc)continue;const ph=BYID[loc.id],di=(d.getDay()+6)%7,day=weekSched(ph,loc.week,S.opt)[di];
    if(day[0].length===1&&day[0][0]==="rest")continue;
    const info=day[0].map(k=>sessInfo(k,ph,loc.week-1)),tg=weekTag(ph,loc.week);
    L.push(...ev(d,`${loc.id}-${loc.week}-${di}-${ymd(d)}`,`${info.map(x=>x.title).join(day[1]==="or"?" or ":" + ")}`,
      `${ph.name}, week ${loc.week}${tg?` (${tg.toLowerCase()} week)`:""}.\n${info.map(x=>`${x.title}: ${x.sub}`).join("\n")}\nDetails in the Bergen app.`));n++}
  if(cd&&cd>=t)L.push(...ev(cd,"course-start",`${PATHS[pathId()].name} starts`,"Good luck."));
  if(uk&&p.bacWeek&&p.bacWeek>=t){L.push(...ev(p.bacWeek,"bacs-start","BACs starts","Good luck."))}
  if(uk&&p.selWeek&&p.selWeek>=t){L.push(...ev(p.selWeek,"selection-start","Selection (Hills) starts","Good luck."))}
  L.push("END:VCALENDAR");return {text:L.map(fold).join("\r\n"),n};
}
async function doICS(mode){
  const r=icsText(),msg=$("#calMsg");if(!r){msg.textContent="Pick a tier on the Pathway screen, or add your course date above, first.";return}
  const name="bergen-training.ics",file=new File([r.text],name,{type:"text/calendar"});
  if(mode==="share"&&navigator.canShare&&navigator.canShare({files:[file]})){try{await navigator.share({files:[file],title:"Bergen training"});msg.textContent=`${r.n} sessions shared.`}catch(e){}return}
  const a=document.createElement("a");a.href=URL.createObjectURL(file);a.download=name;document.body.appendChild(a);a.click();a.remove();
  msg.textContent=`${r.n} sessions ready. On iPhone, tap "Add All" when Calendar opens. If nothing happens from the Home Screen app, open the site in Safari and tap Add to calendar there.`;
}

/* ---------- 6. missed-session help ---------- */
function missedHTML(ph,wk,di){
  const mk=`${ph.id}:${wk}:${S.opt}`,mv=S.moves[mk]||[],sched=weekSched(ph,wk,S.opt),handled=new Set(mv.filter(m=>!m.swap&&!m.off).map(m=>m.from));
  if(rhOn())return "";const m0=monday(today()),seen=S.adapt.seen.uksf||"";
  /* days before the plan was first opened weren't missed */
  const missed=[];for(let i=0;i<di;i++){if(isoLocal(addD(m0,i))<seen||S.done[`${mk}:${i}`]||handled.has(i))continue;const ks=sched[i][0].filter(isKey);if(ks.length)missed.push({i,ks,join:sched[i][1]})}
  if(!missed.length)return "";
  const m=missed[0],names=m.ks.map(k=>sessInfo(k,ph,wk-1).title).join(m.join==="or"?" or ":" and ");
  let to=null;for(const pass of [0,1])for(let j=di;j<7&&to==null;j++){if(pass===0&&j===6)continue;if(!sched[j][0].some(isKey)&&!S.done[`${mk}:${j}`])to=j}
  const sup=to!=null?sched[to][0].map(k=>sessInfo(k,ph,wk-1).title).join(sched[to][1]==="or"?" or ":" and "):"";
  return `<div class="card miss"><div class="ch"><h3>Missed ${esc(names)}?</h3><span class="tag key">${DAYSL[m.i]}</span></div>
    ${to!=null?`<p>Move it to <b>${to===di?"today":DAYSL[to]}</b>${sup&&sup!=="Rest & mobility"?`, in place of ${esc(sup)}`:to===6?", which uses your rest day":""}. That keeps a day between it and your other key sessions where it can.</p>`
      :`<p>There's no free day left this week without stacking two hard sessions, so let it go and carry on with the plan. Cramming it in raises your injury risk more than missing it hurts your fitness.</p>`}
    ${missed.length>1?`<p class="muted" style="font-size:var(--t3)">You've missed ${missed.length} key days this week. If your dates allow, repeat this week rather than jumping ahead.</p>`:""}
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
    if(cur.feet==="pain")out.push("Foot pain or swelling: don't load it. Pain on the bone that gets worse when you carry weight can be a stress fracture, so get it checked by a doctor or physio before your next TAB.");
    if(cur.feet==="blisters")out.push("Blisters: cover them with a blister plaster and keep the roof on. Find the cause (socks, laces, boots) before the next long TAB, and get any that look infected checked.");
    if(cur.feet==="hot")out.push("Hot spots: tape them before the next TAB and stop to sort them the moment you feel them.");
    if(+cur.sore>=4)out.push(prev&&+prev.sore>=4?"Very sore two weeks running: your body isn't keeping up. Swap supporting sessions for rest this week and think about an early deload.":"Very sore this week: turn the next supporting session into rest or an easy walk.");
    if(cur.sleep&&+cur.sleep<6.5)out.push(`Averaging ${cur.sleep} h sleep: recovery suffers under about 7 hours. Protect your sleep before adding training.`);
    if(+cur.energy&&+cur.energy<=2&&prev&&+prev.energy<=2)out.push("Low energy two weeks running: a sign of doing too much or eating too little. Ease off and eat more.");
    if(prev&&+cur.bw>0&&+prev.bw>0&&(prev.bw-cur.bw)/prev.bw>0.02)out.push(`Bodyweight down ${fmtKg(prev.bw-cur.bw)} kg in a week: you're probably not eating enough for this much load carriage.`);
  }
  const wm=weekMiles(),tw=wm[wkKey]||0,past=[1,2,3].map(n=>wm[isoLocal(addD(monday(today()),-7*n))]||0).filter(x=>x>0);
  if(past.length&&tw>0){const avg=past.reduce((a,b)=>a+b,0)/past.length;if(tw>avg*1.5&&tw-avg>3&&tw>((planLoad(monday(today()))||{}).mi||0)*1.1)out.push(`You've TAB'd ${tw.toFixed(1)} miles this week against an average of ${avg.toFixed(1)} miles over the last few weeks. That's a big jump: build by small steps.`)}
  return out;
}
function renderCheckin(){
  const box=$("#checkin");if(!box)return;const wkKey=isoLocal(monday(today())),saved=S.checkin[wkKey];
  ciDraft=ciDraft&&ciDraft.wk===wkKey?ciDraft:Object.assign({wk:wkKey,bw:S.bw||"",sleep:"",sore:"",energy:"",feet:"none",notes:""},saved||{});
  const scale=(f,lo,hi)=>`<div class="scale" role="group">${[1,2,3,4,5].map(n=>`<button data-ci="${f}:${n}" aria-pressed="${+ciDraft[f]===n}">${n}</button>`).join("")}</div><span class="muted" style="font-size:var(--t1);display:flex;justify-content:space-between"><span>${lo}</span><span>${hi}</span></span>`;
  const warns=checkinWarnings(),hist=Object.keys(S.checkin).sort().reverse().slice(0,8);
  const bws=Object.keys(S.checkin).sort().map(k=>S.checkin[k]).filter(c=>+c.bw>0);
  box.innerHTML=`<div class="card"><div class="ch"><h3>Weekly check-in</h3><span class="muted mono">Week of ${fmtD(parseD(wkKey))}${saved?" · saved":""}</span></div>
    <p class="muted" style="font-size:var(--t3)">Two minutes at the end of each week. The app looks for signs you're building too fast.</p>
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
function cpPool(area=S.darea){const m=new Map();ROUTES.forEach(r=>{if(area!=="All"&&r.area!==area)return;r.cps.forEach(c=>{if(c.E&&c.N&&!m.has(c.name))m.set(c.name,{...c,area:r.area})})});return [...m.values()]}
const gr6=(c,e=c.E,n=c.N)=>`${c.gr.split(" ")[0]} ${String(Math.floor(e%100000/100)).padStart(3,"0")} ${String(Math.floor(n%100000/100)).padStart(3,"0")}`;
const brg=(a,b)=>Math.round((Math.atan2(b.E-a.E,b.N-a.N)*180/Math.PI+360)%360)%360;
const km=(a,b)=>Math.hypot(b.E-a.E,b.N-a.N)/1000;
function uniqOpts(right,cands,eq,n=4){const o=[right];for(const c of cands){if(o.length>=n)break;if(!o.some(x=>eq(x,c)))o.push(c)}return o}
function newDrill(){
  const pool=cpPool();if(pool.length<4){drill=null;return}
  if(Math.random()<0.35){const nd=navDrill(pool);if(nd){drill=nd;return}}
  drill=makeDrill(pick(["gr","gr","bearing","dist","which"]),pool);
}
/* One question of the given type from these checkpoints, or null if none fits. The map quiz uses it too. */
function makeDrill(type,pool){
  if(type==="gr"||type==="which"){
    const c=pick(pool),right=gr6(c),e=Math.floor(c.E%100000/100),n=Math.floor(c.N%100000/100),pre=c.gr.split(" ")[0],f=v=>String((v+1000)%1000).padStart(3,"0");
    if(type==="which"){const opts=shuffle(uniqOpts(c.name,shuffle(pool.map(p=>p.name)),(a,b)=>a===b));
      return {type,q:`Which checkpoint is at grid reference ${right}?`,opts,right:opts.indexOf(c.name),why:`${c.name} (${c.area}) is at ${right}${c.h?`, ${c.h} m`:""}.`}}
    const cands=shuffle([`${pre} ${f(n)} ${f(e)}`,`${pre} ${f(e+4)} ${f(n)}`,`${pre} ${f(e)} ${f(n-4)}`,`${pre} ${f(e-10)} ${f(n)}`,`${pre} ${f(e)} ${f(n+10)}`,`${pre} ${f(e-5)} ${f(n+5)}`]);
    const opts=shuffle(uniqOpts(right,cands,(a,b)=>a===b));
    return {type,q:"What's the six-figure grid reference of the dot?",svg:grSVG(c),opts,right:opts.indexOf(right),
      why:`Eastings first ("along the corridor, then up the stairs"): the dot is ${Math.floor(c.E%1000/100)} tenths east of easting ${String(Math.floor(c.E/1000)%100).padStart(2,"0")}, and ${Math.floor(c.N%1000/100)} tenths north of northing ${String(Math.floor(c.N/1000)%100).padStart(2,"0")}. That's ${right} (${c.name}).`}}
  let a,b,tries=0;do{a=pick(pool);b=pick(pool);tries++}while((a===b||km(a,b)<0.4||km(a,b)>12)&&tries<200);if(tries>=200)return null;
  const head=`From <b>${esc(a.name)}</b> (${gr6(a)}) to <b>${esc(b.name)}</b> (${gr6(b)})`,dE=(b.E-a.E)/1000,dN=(b.N-a.N)/1000;
  const work=`The second point is ${Math.abs(dE).toFixed(1)} km ${dE>=0?"east":"west"} and ${Math.abs(dN).toFixed(1)} km ${dN>=0?"north":"south"} of the first.`;
  if(type==="bearing"){const r=brg(a,b),f=x=>((Math.round(x)%360)+360)%360;
    const opts=shuffle(uniqOpts(r,shuffle([f(r+180),f(90-r),f(r+45),f(r-45),f(360-r),f(r+90)]),(x,y)=>Math.min(Math.abs(x-y),360-Math.abs(x-y))<15));
    return {type,q:`${head}: what's the grid bearing?`,opts:opts.map(x=>String(x).padStart(3,"0")+"°"),right:opts.indexOf(r),
      why:`${work} So the grid bearing is ${String(r).padStart(3,"0")}°, and the back bearing is ${String((r+180)%360).padStart(3,"0")}°. Remember to convert to a magnetic bearing using the variation printed on your map.`}}
  const d=km(a,b),cands=shuffle([d*1.6,d*0.6,d+2,Math.max(0.2,d-1.5),d*2.2,d+3.5]),opts=shuffle(uniqOpts(d,cands,(x,y)=>Math.abs(x-y)<0.3));
  return {type,q:`${head}: how far is it in a straight line?`,opts:opts.map(x=>x.toFixed(1)+" km"),right:opts.indexOf(d),
    why:`${work} By Pythagoras that's √(${Math.abs(dE).toFixed(1)}² + ${Math.abs(dN).toFixed(1)}²) = ${d.toFixed(1)} km. On the ground, with the climb and the path, it'll be further.`};
}
function grSVG(c,dots){ /* dots: lettered points to draw instead of c itself */
  const x0=Math.floor(c.E/1000)*1000-(c.E%1000<500?1000:0),y0=Math.floor(c.N/1000)*1000-(c.N%1000<500?1000:0),S2=120,P=24,X=e=>P+(e-x0)/1000*S2,Y=n=>P+2*S2-(n-y0)/1000*S2;
  let g="";for(let i=0;i<=2;i++){const e=x0+i*1000,n=y0+i*1000;
    g+=`<line x1="${X(e)}" y1="${P}" x2="${X(e)}" y2="${P+2*S2}" stroke="#3d7fa6" stroke-width="1"/><text x="${X(e)}" y="${P-6}" text-anchor="middle">${String(Math.floor(e/1000)%100).padStart(2,"0")}</text>`;
    g+=`<line x1="${P}" y1="${Y(n)}" x2="${P+2*S2}" y2="${Y(n)}" stroke="#3d7fa6" stroke-width="1"/><text x="${P-5}" y="${Y(n)+3}" text-anchor="end">${String(Math.floor(n/1000)%100).padStart(2,"0")}</text>`}
  for(let i=1;i<20;i++){if(i%10===0)continue;const e=x0+i*100,n=y0+i*100;g+=`<line x1="${X(e)}" y1="${P+2*S2}" x2="${X(e)}" y2="${P+2*S2-(i%5?4:7)}" stroke="#3d7fa6"/><line x1="${P}" y1="${Y(n)}" x2="${P+(i%5?4:7)}" y2="${Y(n)}" stroke="#3d7fa6"/>`}
  return `<svg viewBox="0 0 ${2*S2+2*P} ${2*S2+2*P}" role="img" aria-label="Grid squares with a dot to read">${g}${(dots||[c]).map(d=>`<circle cx="${X(d.E)}" cy="${Y(d.N)}" r="5" fill="#bf5418" stroke="#fff" stroke-width="1.5"/>${d.l?`<text x="${X(d.E)+8}" y="${Y(d.N)-6}" class="ql">${d.l}</text>`:""}`).join("")}<text x="${2*S2+P}" y="${2*S2+2*P-5}" text-anchor="end">1 km squares · ticks every 100 m</text></svg>`;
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
 {id:"tab",title:"TAB day",items:["Pack weighed at this week's load (food and water on top)","Water: at least 2 litres, more in heat","Food and snacks for the time on your feet","Map and compass","Head torch and spare batteries","Waterproof jacket and trousers","Warm layer, hat and gloves","Spare socks","Blister kit and small first-aid kit","Phone charged, plus a power bank","Route and expected return time left with someone"]},
 {id:"hill",title:"Hill day extras",items:[...new Set(ROUTES.map(r=>r.map))].map(m=>`${m} if you're in its area`).concat(["Survival bag or group shelter","Whistle (six blasts is the distress signal)","Mountain forecast checked (MWIS or Met Office)","Dartmoor firing times checked, if you're on the north moor","GPX loaded on your watch or phone, as a backup to map and compass","Emergency plan: 999, ask for Police, then Mountain Rescue, and give your grid reference"])},
 {id:"feetbefore",title:"Feet: before",items:["Toenails trimmed straight across a day or two before, not on the morning","Boots broken in, laces checked","Socks you've TAB'd in before, no new pairs on a long TAB","Known hot spots taped","Feet clean and dry"]},
 {id:"feetafter",title:"Feet: during and after",items:["Stop and sort a hot spot the moment you feel it","Change into dry socks if your feet get soaked and you can","Wash, dry and air your feet after the TAB","Check for blisters, redness and swelling","Cover blisters with a blister plaster and keep the roof on","Pain on the bone that gets worse with load: stop TAB'ing and get it checked"]},
];
const kitOpen=new Set(["tab"]);
document.addEventListener("toggle",ev=>{const k=ev.target.dataset&&ev.target.dataset.kitl;if(k){if(ev.target.open)kitOpen.add(k);else kitOpen.delete(k)}if(ev.target.id==="wkTabs")wkTabsOpen=ev.target.open},true);
let wkTabsOpen=false;
function renderKit(){
  if($("#fuelBox"))$("#fuelBox").innerHTML=fuelPlannerR();
  $("#kitBox").innerHTML=KIT.map(l=>{const st=S.kit[l.id]||{},n=l.items.filter((_,i)=>st[i]).length;
    return `<details class="card kitlist" data-kitl="${l.id}"${kitOpen.has(l.id)?" open":""}><summary><h3>${esc(l.title)}</h3><span class="muted mono">${n}/${l.items.length}</span></summary>
      <div>${l.items.map((it,i)=>`<label><input type="checkbox" data-kit="${l.id}:${i}" ${st[i]?"checked":""}><span>${esc(it)}</span></label>`).join("")}</div>
      <button class="btn" data-kitreset="${l.id}" style="justify-self:start">Reset list</button></details>`}).join("")+expectHTML();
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
  if(t.id==="trkSel"){trkPick=t.value;trkDraft=null;renderTrack();return}
  if(t.id==="calTime"){S.calTime=t.value||"06:30";save();return}
  if(t.dataset.cif){ciDraft[t.dataset.cif]=t.value;return}
  if(t.dataset.kit){const [l,i]=t.dataset.kit.split(":");S.kit[l]=S.kit[l]||{};if(t.checked)S.kit[l][i]=1;else delete S.kit[l][i];save();renderKit();return}
});
document.addEventListener("input",ev=>{const t=ev.target;if(t.dataset.cif)ciDraft[t.dataset.cif]=t.value;if(t.dataset.trkd&&trkDraft)trkDraft[t.dataset.trkd]=uVal(t)});
document.addEventListener("keydown",e=>{if(e.key==="Escape"&&!$("#setsOverlay").hidden)closeSets()});
runRest();

/* ================= round 2: splits, weather & daylight, emergency, fuel, weekly summary, GPX export, mind ================= */
const tabHours=t=>{if(!t)return null;if(typeof t.pace==="object"){const m=/([\d.]+)/.exec(t.pace.test);return m?+m[1]:null}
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
    <p class="muted" style="font-size:var(--t2)">General sports-nutrition ranges, not a prescription. The plan's load excludes food and water, so carry these on top. Practise your fuelling in training, never for the first time on a test.</p></div>`;
}
function fuelPlanner(){
  const h=+(store.get("fuelH",3)),heat=store.get("fuelHeat","cool");
  return `<div class="calrow"><div class="field"><label for="fuelH">Hours on your feet</label><input type="number" id="fuelH" min="0.5" max="24" step="0.5" value="${h}"></div>
    <div class="field" style="flex:0 0 160px"><label for="fuelHeat">Conditions</label><select id="fuelHeat"><option value="cool"${heat==="cool"?" selected":""}>Cool</option><option value="warm"${heat==="warm"?" selected":""}>Warm</option><option value="hot"${heat==="hot"?" selected":""}>Hot (20 °C+)</option></select></div></div>
    <div id="fuelOut">${fuelHTML(h,heat)}</div>`;
}

/* ---------- 1. pacing: mile splits for plan tabs, checkpoint splits for routes ---------- */
function mileSplits(t){
  const r=paceRange(t.pace);if(!r||typeof t.mi!=="number")return "";
  const rows=[],tot=uMi(t.mi),n=tot-Math.floor(tot)<.05?Math.floor(tot):Math.ceil(tot);for(let m=1;m<=n;m++){const x=Math.min(m,tot),d=isKm()?x/M2K:x;rows.push(`<tr><td class="num">${x===m?m:x.toFixed(1)}</td><td class="num">${hm(d*r[0])}</td>${r[1]!==r[0]?`<td class="num">${hm(d*r[1])}</td>`:""}</tr>`)}
  return `<table><thead><tr><th>${isKm()?"Km":"Mile"}</th><th>${r[1]!==r[0]?"Fast end":"Time"}</th>${r[1]!==r[0]?"<th>Slow end</th>":""}</tr></thead><tbody>${rows.join("")}</tbody></table>`;
}
function tabExtras(t){
  if(!t)return "";const ms=mileSplits(t),h=tabHours(t);
  return `${ms?`<details><summary class="sum">Pacing: mile splits</summary><div class="tbl">${ms}</div><p class="muted" style="font-size:var(--t2)">Check your watch at each mile. Within a minute either way is fine; more than that, adjust now rather than chasing it at the end.</p></details>`:""}
    ${h?`<details><summary class="sum">Food &amp; water for about ${h<1?Math.round(h*60)+" min":h.toFixed(1)+" h"}</summary>${fuelHTML(h,"cool")}</details>`:""}`;
}
function routeSplits(r,pace){
  const idx=Object.fromEntries(r.cps.map((c,i)=>[c.name,i])),straight=r.legs.reduce((a,l)=>a+l.km,0)||1,f=r.path_km/straight;
  let tot=0,tkm=0,up=0;const rows=r.legs.map((l,i)=>{const km=l.km*f,climb=r.climb[i],min=km/1.609*pace+climb/100*10;tot+=min;tkm+=km;up+=climb;
    return `<tr><td>${idx[l.to]===0?"S":idx[l.to]} ${esc(l.to)}</td><td class="num">${km.toFixed(1)} km</td><td class="num">${climb?"+"+climb+" m":""}</td><td class="num">${hm(min)}</td><td class="num"><b>${hm(tot)}</b></td></tr>`}).join("");
  return {html:`<div class="tbl"><table><thead><tr><th>To checkpoint</th><th>Leg</th><th>Climb</th><th>Leg time</th><th>Total</th></tr></thead><tbody>${rows}</tbody></table></div>
    <p class="muted" style="font-size:var(--t2)">At ${pace} min/mile on the flat plus 10 minutes per 100 m of climb (Naismith). Leg distances are scaled up from straight lines to the ${r.path_km} km on the ground. This route has about ${Math.round(up/10)*10} m of climb, from height data, which misses small ups and downs. Rough ground, bad weather, a heavy load and stops all add time.</p>`,mins:tot};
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
  return `<p class="dl">☀ Today at the start: sunrise <b>${hhmm(s.rise)}</b>, sunset <b>${hhmm(s.set)}</b> (${hm(len)} of daylight). ${mins<len-30&&startBy<new Date()?`It's <b>too late to start today</b> and finish in daylight: at this pace you needed to set off by <b>${hhmm(startBy)}</b>. Leave it for another day, or go with a head torch, spare batteries and someone who knows your route.`:mins<len-30?`At this pace, set off by <b>${hhmm(startBy)}</b> to finish with half an hour of light to spare.`:"This route at this pace takes longer than the daylight: plan to start or finish in the dark, with a head torch and spare batteries."}</p>`;
}
async function loadWx(id){
  const r=ROUTES.find(x=>x.id===id),box=$("#wx-"+id);if(!r||!box)return;const top=r.cps.reduce((a,c)=>(c.h||0)>(a.h||0)?c:a,r.cps[0]);
  const cached=store.get("wx:"+id,null);box.innerHTML=cached?wxHTML(cached,top):`<p class="muted">Loading the forecast…</p>`;
  if(cached&&Date.now()-cached.t<30*60000)return;/* MET Norway asks apps not to fetch the same forecast again too soon */
  if(!navigator.onLine){if(!cached)box.innerHTML=`<p class="muted">No signal. The forecast loads when you're back online.</p>`;return}
  try{const rec={t:Date.now(),d:await wxFetch(top)};store.set("wx:"+id,rec);box.innerHTML=wxHTML(rec,top)}
  catch(e){if(!cached)box.innerHTML=`<p class="muted">Couldn't load the forecast: the signal may be too weak. Try again later, or use the links below.</p>`}
}
function wxHTML(rec,top){
  const d=rec.d,rows=d.time.map((day,i)=>{const warn=[];if(d.wind_gusts_10m_max[i]>=50)warn.push("gusts strong enough to knock you off your feet on ridges");else if(d.wind_gusts_10m_max[i]>=40)warn.push("strong gusts on exposed ground");if(d.apparent_temperature_min[i]<=-5)warn.push("severe wind chill");else if(d.temperature_2m_min[i]<=0)warn.push("freezing on the tops");if(d.precipitation_sum[i]>=10)warn.push("heavy rain, streams may be in spate");
    return `<tr><td>${parseD(day).toLocaleDateString("en-GB",{weekday:"short",day:"numeric",month:"short"})}</td><td class="num">${Math.round(d.temperature_2m_min[i])}° to ${Math.round(d.temperature_2m_max[i])}°<br><small class="muted">feels ${Math.round(d.apparent_temperature_min[i])}°</small></td><td class="num">${Math.round(d.wind_speed_10m_max[i])} mph<br><small class="muted">gusts ${d.gust_est?"about ":""}${Math.round(d.wind_gusts_10m_max[i])} mph</small></td><td class="num">${d.precipitation_sum[i].toFixed(1)} mm</td><td class="num">${d.sunrise[i].slice(11)}–${d.sunset[i].slice(11)}</td></tr>${warn.length?`<tr><td colspan="5"><span class="pill warn">Care</span> ${warn.join("; ")}.</td></tr>`:""}`}).join("");
  return `<div class="tbl"><table><thead><tr><th>Day</th><th>Temp</th><th>Wind</th><th>Rain</th><th>Daylight</th></tr></thead><tbody>${rows}</tbody></table></div>
    <p class="muted" style="font-size:var(--t2)">For ${esc(top.name)}${top.h?` at ${top.h} m`:""}. Forecast from <a href="https://www.met.no/en" target="_blank" rel="noopener">MET Norway</a> (<a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>), adjusted for height${rec.d.gust_est?"; gusts estimated at 1.5 times the wind speed":""}; daylight worked out on the phone, updated ${new Date(rec.t).toLocaleString("en-GB",{weekday:"short",hour:"2-digit",minute:"2-digit"})}. Always check the <a href="https://www.mwis.org.uk">MWIS</a> or <a href="https://www.metoffice.gov.uk/weather/specialist-forecasts/mountain">Met Office mountain forecast</a> before you go.</p>`;
}
function routeExtras(r,pace){
  const sp=routeSplits(r,pace);
  return `${hillActs(r)}${daylightHTML(r,sp.mins)}
    <details><summary class="sum">Pacing: checkpoint splits</summary>${sp.html}</details>
    <details data-wx="${r.id}"><summary class="sum">Weather on the tops (3 days)</summary><div id="wx-${r.id}"></div></details>`;
}
document.addEventListener("toggle",e=>{const d=e.target;if(d.dataset&&d.dataset.wx&&d.open)loadWx(d.dataset.wx);if(d.classList&&d.classList.contains("trkopt"))store.set("trkopt",d.open?1:0)},true);

/* ---------- 6. GPX export of tracked tabs ---------- */
function gpxFor(rec){
  const t0=rec.id-rec.ms,iso=s=>new Date(s*1000).toISOString();
  const pts=rec.pts.map(p=>`<trkpt lat="${p[0]}" lon="${p[1]}">${p[3]!=null?`<ele>${p[3]}</ele>`:""}${p[2]?`<time>${iso(p[2])}</time>`:""}</trkpt>`).join("");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="Bergen: TAB Prep" xmlns="http://www.topografix.com/GPX/1/1"><metadata><name>${esc(capTab(rec.label)||"TAB")} ${rec.date}</name><time>${new Date(t0).toISOString()}</time></metadata><trk><name>${esc(capTab(rec.label)||"TAB")}</name><type>hiking</type><trkseg>${pts}</trkseg></trk></gpx>`;
}
function tracksList(){
  const h=store.get("tracks",[]);if(!h.length)return "";
  return `<div class="card"><div class="ch"><h3>Saved TABs</h3><span class="muted" style="font-size:var(--t3)">Export to Strava</span></div>
    ${h.map(x=>`<div class="trow"><span><b>${esc(x.date)}</b> · ${x.mi.toFixed(2)} mi · ${esc(x.time)}<br><small class="muted">${esc(capTab(x.label).split(" · ").slice(0,2).join(" · "))}${x.hr?`${x.label?" · ":""}${hrTxt(x.hr)}`:""}</small></span><button class="btn" data-gpx="${x.id}">GPX</button></div>`).join("")}
    <p class="muted" style="font-size:var(--t2)">On iPhone, tap GPX, then Save to Files. In Strava on the web: <a href="https://www.strava.com/upload/select">strava.com/upload</a> → File, and choose it. Tracks are kept on this phone (last 15).</p>
    <p class="muted" id="gpxMsg" role="status" style="font-size:var(--t3)"></p></div>`;
}
async function exportGPX(id){
  const rec=store.get("tracks",[]).find(x=>String(x.id)===String(id));if(!rec)return;const name=`tab-${rec.date}.gpx`,file=new File([gpxFor(rec)],name,{type:"application/gpx+xml"});
  if(navigator.canShare&&navigator.canShare({files:[file]})){try{await navigator.share({files:[file],title:name});return}catch(e){if(e&&e.name==="AbortError")return}}
  const a=document.createElement("a");a.href=URL.createObjectURL(file);a.download=name;document.body.appendChild(a);a.click();a.remove();const m=$("#gpxMsg");if(m)m.textContent="Saved "+name+".";
}

/* ---------- 3. emergency ---------- */
function renderSOS(){
  const last=store.get("sosLast",null);
  sosShown=last?sosAge(last):-1;$("#sosOut").innerHTML=last?sosResult(last):`<p class="muted">Tap the button to read your position from GPS. It works with no phone signal.</p>`;
}
/* Ireland uses its own grid. The box leaves out Kintyre and Islay to the north-east, and the islands off Pembrokeshire. */
const inIreland=(la,lo)=>la>51.2&&la<55.45&&lo>-10.8&&lo<(la<52.5||la>55.05?-5.9:-5.35);
/* 0: fresh. 1: over 10 minutes old, so you may have moved. 2: over 12 hours old, so it's no use to a rescuer */
const sosAge=x=>{const m=(Date.now()-x.t)/6e4;return m<=10?0:m<=720?1:2};
function sosAgo(x){const m=Math.max(1,Math.round((Date.now()-x.t)/6e4)),h=Math.round(m/60),d=Math.round(m/1440),s=(n,w)=>`${n} ${w}${n===1?"":"s"} ago`;return m<90?s(m,"minute"):h<36?s(h,"hour"):s(d,"day")}
/* a position left on the screen gets old too */
let sosShown=-1;setInterval(()=>{const x=!document.hidden&&!$("#v-sos").hidden&&sosShown>=0&&store.get("sosLast",null);if(x&&sosAge(x)!==sosShown)renderSOS()},30000);
function sosResult(x){
  const ie=inIreland(x.lat,x.lon),[E,N]=(ie?OSGB.fromWGSie:OSGB.fromWGS)(x.lat,x.lon),R=ie?OSGB.refIE:OSGB.ref,g6=R(E,N,6),g10=R(E,N,10);let near=null;
  ROUTES.forEach(r=>r.cps.forEach(c=>{if((r.grid==="ie")!==ie)return;const d=Math.hypot(c.E-E,c.N-N);if(!near||d<near.d)near={c,d}}));
  const b=near?Math.round((Math.atan2(near.c.E-E,near.c.N-N)*180/Math.PI+360)%360):0;
  const old=sosAge(x),ago=sosAgo(x),when=new Date(x.t).toLocaleString("en-GB",{...(old?{weekday:"short",day:"numeric",month:"short"}:{}),hour:"2-digit",minute:"2-digit"}),gr=g6?`${ie?"Irish grid":"grid"} reference ${g6} `:"",ll=`${x.lat.toFixed(5)}, ${x.lon.toFixed(5)}`;
  const msg=old?`EMERGENCY. My last known position, from ${when} (${ago}), was ${gr}(${ll}). I may have moved since.`:`EMERGENCY. I'm at ${gr}(${ll}).`;
  return `${old?`<p class="warn" role="alert"><b>This position is ${old===2?"out of date":"old"}: ${ago}.</b> ${old===2?"Don't send it. Get a new one with the button above.":"You may have moved since. Try for a new one first."}</p>`:""}${g6?`<div class="grbig mono${old?" old":""}">${g6}</div><p class="mono muted">${ie?"Irish Grid · ":""}${g10} · ±${Math.round(x.acc)} m · ${when}</p>`:`<p>You're outside the British and Irish grids. Use the latitude and longitude below.</p>`}
    <p class="mono">${x.lat.toFixed(5)}, ${x.lon.toFixed(5)}</p>
    ${near&&near.d<15000?`<p class="muted">${(near.d/1000).toFixed(1)} km from ${esc(near.c.name)} (grid bearing ${String(b).padStart(3,"0")}° to it).</p>`:""}
    ${old===2?"":`<div class="acts"><a class="btn" href="sms:?&body=${encodeURIComponent(msg)}">${old?"Text last known position":"Text it"}</a><button class="btn" data-sos="copy" data-msg="${esc(msg)}">Copy</button></div>`}`;
}
function sosLocate(){
  const out=$("#sosOut");if(!navigator.geolocation){out.innerHTML="<p>This phone can't read GPS here.</p>";return}
  const last=store.get("sosLast",null),prev=last?`<p class="muted" style="margin-top:8px">Your last fix, ${sosAgo(last)}:</p>${sosResult(last)}`:"";sosShown=-1;
  out.innerHTML=`<p class="muted" role="status">Getting a GPS fix… stay still in the open, with a view of the sky. With no phone signal the first fix can take a minute or two.</p>${prev}`;
  navigator.geolocation.getCurrentPosition(p=>{const [E,N]=OSGB.fromWGS(p.coords.latitude,p.coords.longitude);const x={E,N,lat:p.coords.latitude,lon:p.coords.longitude,acc:p.coords.accuracy,t:Date.now()};if(S.gpslog!==false){store.set("sosLast",x);sosShown=0}out.innerHTML=sosResult(x)},
    e=>{out.innerHTML=`<p>${e.code===1?"Location is blocked. On iPhone: Settings → Privacy &amp; Security → Location Services → Safari Websites → While Using the App.":"No GPS fix yet. Move into the open, away from crags and steep valley sides, and try again."}</p>${prev}`},{enableHighAccuracy:true,timeout:120000,maximumAge:10000});
}

/* ---------- 5. weekly summary ---------- */
function dayDate(key){const [ph,wk,,di]=key.split(":"),s=phaseStart(ph);return s?addD(monday(s),(+wk-1)*7+(+di)):null}
function barChart(data,unit,fmt){if(!data.some(d=>d.v>0))return "";
  const W=320,H=140,pl=8,pr=8,pt=18,pb=22,n=data.length,max=Math.max(1,...data.map(d=>d.v)),bw=(W-pl-pr)/n,Y=v=>pt+(H-pt-pb)*(1-v/max);
  const bars=data.map((d,i)=>{const x=pl+i*bw+1,w=bw-2,y=Y(d.v),h=H-pb-y;return `<g><title>${esc(d.lbl)}: ${fmt(d.v)} ${unit}</title>${d.v>0?`<path d="M${x},${H-pb}V${y+Math.min(4,h)}q0,-4 4,-4h${w-8}q4,0 4,4V${H-pb}z" fill="var(--accent)" opacity="${i===n-1?1:.55}"/>`:""}<rect x="${x}" y="${pt}" width="${w}" height="${H-pt-pb}" fill="transparent"/>${i===n-1||i===0?`<text x="${x+w/2}" y="${H-6}" text-anchor="middle">${esc(d.lbl)}</text>`:""}${i===n-1&&d.v>0?`<text x="${x+w/2}" y="${y-5}" text-anchor="middle" style="fill:var(--ink)">${fmt(d.v)}</text>`:""}</g>`}).join("");
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(unit)} per week">${`<line x1="${pl}" x2="${W-pr}" y1="${H-pb}" y2="${H-pb}" stroke="var(--line)"/>`}${bars}</svg>`;
}
function renderWeekly(){
  const box=$("#weekly");if(!box)return;const m0=monday(today()),weeks=[...Array(8)].map((_,i)=>addD(m0,-7*(7-i))),key=d=>isoLocal(d);
  const days=trainedWeeks(),miles=weekMiles(),kgmi=Object.fromEntries(loadWeeks().map(w=>[w.wk,w.kgmi])),cw=key(m0),pw=key(addD(m0,-7)),planned=planWeek(m0).filter(d=>!d.rest).length;
  const lbl=d=>fmtD(d),delta=(a,b)=>b?` <small class="muted">${a>=b?"+":"−"}${Math.abs(a-b).toFixed(1)} vs last week</small>`:"";
  box.innerHTML=`<div class="card"><div class="ch"><h3>This week</h3><span class="muted mono">from ${fmtD(m0)}</span></div>
    <div class="stat"><div><b>${days[cw]||0}${planned?` / ${planned}`:""}</b><span>Training days done</span></div><div><b>${uD(miles[cw]||0)}</b><span>Loaded miles${delta(uMi(miles[cw]||0),uMi(miles[pw]||0))}</span></div><div><b>${Math.round(uMi(kgmi[cw]||0)).toLocaleString("en-GB")}</b><span>kg-miles carried</span></div><div><b>${S.checkin[cw]?"Done":"Not yet"}</b><span>Check-in</span></div></div>
    ${!weeks.some(d=>miles[key(d)]||days[key(d)])?`<p class="muted" style="font-size:var(--t3)">Your weekly charts start here once you've ticked off a day or logged a TAB.</p></div>`:`<div class="charts" style="margin-top:6px">${weeks.some(d=>miles[key(d)])?`<div class="chart"><h4>Loaded miles per week</h4>${barChart(weeks.map(d=>({lbl:lbl(d),v:uMi(miles[key(d)]||0)})),uName(),v=>v.toFixed(1))}</div>`:""}
    <div class="chart"><h4>Training days done per week</h4>${barChart(weeks.map(d=>({lbl:lbl(d),v:days[key(d)]||0})),"days",v=>String(v))}</div></div>
    <details><summary class="sum">Table</summary><div class="tbl"><table><thead><tr><th>Week of</th><th>Days done</th><th>Loaded miles</th><th>kg-miles</th></tr></thead><tbody>${weeks.slice().reverse().map(d=>`<tr><td>${fmtD(d)}</td><td class="num">${days[key(d)]||0}</td><td class="num">${uD(miles[key(d)]||0)}</td><td class="num">${Math.round(uMi(kgmi[key(d)]||0))}</td></tr>`).join("")}</tbody></table></div></details></div>`}`;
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


/* ================= heritage timeline: public domain photos only ================= */
const HIST=[
 {y:"1943",img:"e21337",t:"L Detachment in the desert",c:"A heavily armed L Detachment jeep patrol, back in January 1943 from three months behind enemy lines in North Africa. Raids like these, deep in the desert and far from support, are where the Regiment began.",cr:"Capt. Geoffrey Keating, No 1 Army Film & Photographic Unit. Imperial War Museums E 21337.",l:"Public domain (Crown copyright expired)",u:"https://commons.wikimedia.org/wiki/File:Special_Air_Service_in_North_Africa_E_21337.jpg"},
 {y:"1943",img:"stirling",t:"David Stirling and a jeep patrol",c:"Lt Col David Stirling, who founded the SAS in 1941, with one of his patrols in North Africa on 18 January 1943, shortly before his capture.",cr:"Capt. Geoffrey Keating, No 1 Army Film & Photographic Unit. Imperial War Museums E 21338.",l:"Public domain (Crown copyright expired)",u:"https://commons.wikimedia.org/wiki/File:Colonel_David_Stirling,_founder_of_the_Special_Air_Service,_with_an_SAS_jeep_patrol_in_North_Africa,_18_January_1943._E21338.jpg"},
 {y:"1944",img:"sbs1944",t:"Special Boat Squadron in the Aegean",c:"An SBS corporal sharpens his fighting knife before a raid on the Aegean islands, July 1944. The SBS grew out of the SAS's boat section.",cr:"Sgt Turner, No 1 Army Film & Photographic Unit. Imperial War Museums E 29095.",l:"Public domain (Crown copyright expired)",u:"https://commons.wikimedia.org/wiki/File:British_Special_Forces_in_the_Aegean,_1944_E29095.jpg"},
 {y:"1944",img:"geilen",t:"1 SAS in Germany",c:"A 1 SAS jeep near Geilenkirchen on the German border, 18 November 1944, as the Regiment moved from operations behind the lines in France into Germany.",cr:"Sgt Hewitt, No 5 Army Film & Photographic Unit. Imperial War Museums.",l:"Public domain (Crown copyright expired)",u:"https://commons.wikimedia.org/wiki/File:An_SAS_jeep_manned_by_Sergeant_Schofield_and_Trooper_Jeavons_of_1st_SAS_near_Geilenkirchen,_Germany,_18_November_1944._B11921.jpg"},
 {y:"1945",img:"italy",t:"2 SAS at the end of the war",c:"Men of 2 SAS in Cuneo, northern Italy, at the end of the war in Europe, after a month operating behind German lines in the mountains.",cr:"No 2 Army Film & Photographic Unit. Imperial War Museums NA 25417.",l:"Public domain (Crown copyright expired)",u:"https://commons.wikimedia.org/wiki/File:THE_SPECIAL_AIR_SERVICE_(SAS)_IN_ITALY_DURING_THE_SECOND_WORLD_WAR_NA25417.jpg"},
 {y:"1953",img:"bg/jungle",t:"Malaya: parachuting into the jungle",c:"SAS parachutists drop into the Malayan jungle. The Malayan Emergency is where 22 SAS was formed and where it learned long jungle patrols.",cr:"British Army official photographer. Imperial War Museums BF 11094.",l:"Public domain (Crown copyright expired)",u:"https://commons.wikimedia.org/wiki/File:IWM_BF_11094.jpg"},
 {y:"1957",img:"bg/malaya",t:"22 SAS in Malaya",c:"22 SAS in Malaya, November 1957.",cr:"British official photographer.",l:"Public domain",u:"https://commons.wikimedia.org/wiki/File:22SASMalayaNov1957.jpg"},
 {y:"1970s",img:"bg/oman",t:"Oman",c:"SAS soldiers in Oman, where the Regiment fought in the Dhofar campaign of 1970 to 1976.",cr:"British official photographer.",l:"Public domain",u:"https://commons.wikimedia.org/wiki/File:British_SAS_soldiers_in_Oman.jpg"},
 {y:"1982",img:"bg/cardiff",t:"The Falklands",c:"SAS soldiers parachute down to HMS Cardiff in the South Atlantic, 25 May 1982.",cr:"Ken Griffiths.",l:"Public domain",u:"https://commons.wikimedia.org/wiki/File:SAS_Parachute_down_to_HMS_Cardiff.jpg"},
 {y:"2001",img:"sas2001",t:"Training with allies",c:"A soldier from 22 SAS, Hereford, with an Italian special forces officer during a multinational exercise in 2001.",cr:"US Department of Defense, via the US National Archives and DPLA.",l:"Public domain (US government work)",u:"https://commons.wikimedia.org/wiki/File:A_British_Special_Forces_member_from_the_22nd_Special_Air_Service_(SAS)_at_Hereford,_England_and_Lieutenant_Stefano_Frumento_a_Special_Forces_Officer_for_the_Communications_Submarin_-_DPLA_-_e89309a1eaa2bd47d1c7bfca2a82e0ee.jpeg"},
 {y:"2014",img:"sfsg2014",t:"Special Forces Support Group",c:"A member of the Special Forces Support Group jumps from a US Navy MH-53E Sea Dragon during a mine countermeasures exercise in the Gulf, May 2014.",cr:"US Navy photo, 140515-N-NI474-069.",l:"Public domain (US government work)",u:"https://commons.wikimedia.org/wiki/File:Mine_countermeasures_jump_140515-N-NI474-069.jpg"}
];

/* stories and veterans: original text summarising the public historical record */
const STORIES=[
 {u:"SAS",y:"1941",t:"Operation Squatter: the failure that taught everything",c:"The first SAS operation, in November 1941, was a parachute raid on Axis airfields in Libya. It went badly wrong: a storm scattered the drop, most of the 55 men were killed or captured, and only around a third made it back. Stirling decided parachutes were the wrong way in, and from then on the SAS travelled by vehicle, guided by the Long Range Desert Group.",l:"A bad first attempt isn't the end. Review it honestly, change the method and go again."},
 {u:"SAS",y:"1942",t:"Sidi Haneish: the jeep raid",c:"In July 1942 a column of around 18 armed jeeps drove onto Sidi Haneish airfield at night in two lines, firing outwards as they went, and destroyed dozens of German aircraft on the ground. The navigation across open desert to find the airfield in the dark was as important as the raid itself.",l:"Navigation gets you to the fight. Practise it until it's automatic, tired and in the dark."},
 {u:"SAS",y:"1944",t:"Behind the lines in France",c:"After D-Day, SAS parties parachuted deep into occupied France to work with the Resistance, ambush convoys and cut railways. On Operation Loyton in the Vosges many were captured and murdered under Hitler's order to execute commandos. After the war the Regiment sent its own investigators to find out what had happened to its men.",l:"Look after each other. The Regiment's loyalty to its own goes back to its earliest days."},
 {u:"SAS",y:"1959",t:"Jebel Akhdar, Oman",c:"Two SAS squadrons climbed the Jebel Akhdar, a mountain plateau rebels thought couldn't be taken, carrying heavy loads up steep slopes at night in January 1959. They reached the top by dawn and the rebellion collapsed. It's one of the purest examples of hill fitness and load carrying deciding an operation.",l:"This is why Hills exists. Weight on your back, steep ground and darkness are the job."},
 {u:"SAS",y:"1972",t:"The Battle of Mirbat",c:"On 19 July 1972, nine SAS soldiers in a small fort at Mirbat in Oman, with local forces, held off an attack by around 250 rebel fighters for several hours until reinforcements arrived. Fijian Corporal Talaiasi Labalaba fought a field gun almost single-handed and was killed; a statue of him now stands at Hereford.",l:"Small teams, outnumbered, holding together under pressure. Mental robustness is trained like everything else."},
 {u:"SAS",y:"1980",t:"Iranian Embassy siege",c:"On 5 May 1980, after six days of siege, SAS teams abseiled and blasted their way into the Iranian Embassy in London on live television. The assault, Operation Nimrod, lasted about 17 minutes and freed the remaining hostages. Overnight the SAS went from little known to world famous.",l:"Long periods of waiting, then minutes of maximum effort. Train for both."},
 {u:"SAS",y:"1982",t:"Pebble Island, Falklands",c:"In May 1982 D Squadron landed on Pebble Island at night and destroyed 11 Argentine aircraft on the airstrip, echoing the desert airfield raids of 1942. Earlier in the campaign the Regiment lost 18 men when a Sea King helicopter crashed while moving between ships, its worst single loss since the Second World War.",l:"Old lessons still work. Know the history of the job you want."},
 {u:"SAS",y:"1991",t:"Gulf War: Scud hunting",c:"In the 1991 Gulf War, SAS patrols operated deep in western Iraq hunting Scud missile launchers. One eight-man patrol, Bravo Two Zero, was compromised: three died, four were captured, and one, Chris Ryan, escaped on foot to Syria, covering well over 100 miles in freezing desert. Others drove fighting columns of vehicles behind the lines for weeks.",l:"Weather and terrain can be the biggest threat. Cold, wet and exhausted is when good drills matter most."},
 {u:"SAS",y:"2000",t:"Operation Barras, Sierra Leone",c:"In September 2000, British soldiers held hostage by the West Side Boys militia were rescued in a dawn assault by the SAS, with SBS support and a company of 1 PARA. Observation teams had watched the camp for days from the jungle beforehand.",l:"Patience and observation come before action. So does the fitness to sit in cover for days."},
 {u:"SBS",y:"1940",t:"Folbots and the first boat section",c:"Roger Courtney, a canoeist, convinced commanders of the value of raiders in folding canoes (folbots) by paddling out to a ship in the Clyde at night and coming aboard unseen. His Folbot Section became the origin of the Special Boat Section, which later served alongside and within the SAS in the Mediterranean.",l:"Prove an idea by doing it. Quiet competence persuades more than talk."},
 {u:"SBS",y:"1942",t:"Operation Frankton: the Cockleshell Heroes",c:"In December 1942, ten Royal Marines of a small raiding unit paddled five canoes more than 70 miles up the Gironde estuary to attack German ships at Bordeaux with limpet mines. Only two, Major 'Blondie' Hasler and Marine Bill Sparks, survived to escape to Spain. The raid helped shape the Royal Marines tradition that the modern SBS comes from.",l:"Endurance is often about the long approach, not the final action."},
 {u:"SBS",y:"1943–45",t:"Raiding the Aegean islands",c:"Under George Jellicoe, the Special Boat Squadron raided German garrisons across the Greek islands from small boats and caiques, often lying up in caves by day. Danish officer Anders Lassen became its most famous raider and was awarded a posthumous Victoria Cross for an attack at Lake Comacchio in Italy in April 1945.",l:"Small teams far from help need self-reliance: navigation, first aid and looking after your own feet."},
 {u:"SBS",y:"1982",t:"South Georgia and the Falklands",c:"SBS teams were among the first ashore in the Falklands campaign, landing by boat and helicopter to watch Argentine positions and find landing sites before the main force arrived, in some of the harshest weather British forces had worked in.",l:"Reconnaissance work means long, cold, uncomfortable hours. Practise being wet and cold safely and know your limits."},
 {u:"SBS",y:"2001",t:"Qala-i-Jangi, Afghanistan",c:"In November 2001, a small SBS team was among the forces caught up in a prisoner uprising at the Qala-i-Jangi fortress near Mazar-i-Sharif and fought through days of heavy fighting alongside US and Afghan allies.",l:"Plans change instantly. Fitness gives you the capacity to adapt when they do."}
];
const VETS=[
 {n:"David Stirling",u:"SAS founder",img:"stirling",cr:"Portrait, 1942, by Capt. Geoffrey Keating, No 1 Army Film & Photographic Unit. Public domain (Crown copyright expired).",src:"https://commons.wikimedia.org/wiki/File:David_Stirling_1942_(cropped).jpg",c:"Scots Guards officer who pitched the idea of small raiding parties directly to senior commanders in Cairo in 1941 and founded L Detachment. Captured in Tunisia in 1943, he spent the rest of the war as a prisoner, including at Colditz."},
 {n:"Blair 'Paddy' Mayne",u:"SAS",img:"mayne",cr:"His statue in Newtownards, County Down. Photo by Ross, CC BY-SA 2.0, via Geograph and Wikimedia Commons.",src:"https://commons.wikimedia.org/wiki/File:Blair_Mayne_statue,_Newtownards_-_geograph.org.uk_-_643450.jpg",c:"Irish rugby international and one of the original officers. He led many of the desert airfield raids, commanded 1 SAS in Europe and was awarded the DSO four times."},
 {n:"Jock Lewes",u:"SAS",c:"Training officer of L Detachment who designed its tough early fitness and navigation training and invented the Lewes bomb, a light explosive charge for destroying aircraft. He was killed in December 1941."},
 {n:"Mike Sadler",u:"SAS",c:"Navigator who joined from the Long Range Desert Group and guided SAS patrols across hundreds of miles of desert using the stars and dead reckoning. He was one of the last surviving original members."},
 {n:"Anders Lassen VC",u:"SBS",c:"Danish volunteer and raider in the Aegean. Awarded the Victoria Cross after he was killed leading an attack at Lake Comacchio in 1945."},
 {n:"George Jellicoe",u:"SBS",img:"jellicoe",cr:"Photo by R. de Salis, CC BY-SA 3.0, via Wikimedia Commons.",src:"https://commons.wikimedia.org/wiki/File:George_Jellicoe,_2nd_Earl_Jellicoe.jpg",c:"Commanded the Special Boat Squadron in the Mediterranean from 1943, later a senior politician in the House of Lords."},
 {n:"Talaiasi Labalaba",u:"SAS",c:"Fijian soldier killed defending Mirbat in 1972. A bronze statue of him was unveiled at the Regiment's home in Hereford in 2018."},
 {n:"Peter de la Billière",u:"SAS",c:"Served with the SAS from the 1950s, commanded 22 SAS, and later commanded all British forces in the 1991 Gulf War."},
 {n:"Andy McNab and Chris Ryan",u:"SAS",c:"Both served on the Bravo Two Zero patrol in 1991 and later became best-selling authors under these pen names, writing about that patrol and their wider careers."},
 {n:"Mark 'Billy' Billingham",u:"SAS",c:"Former SAS soldier awarded the MBE, later a bodyguard and television presenter, including as a chief instructor on Channel 4's SAS: Who Dares Wins."},
 {n:"Jason Fox",u:"SBS",c:"Former Royal Marines Commando and SBS operator who left in 2012 and has spoken publicly about mental health after service. Known from SAS: Who Dares Wins and his own books."}
];
let storyU=store.get("storyU","All");
function renderStories(){const f=$("#storyFilters");if(!f)return;
  f.innerHTML=["All","SAS","SBS"].map(x=>`<button data-storyu="${x}" aria-pressed="${storyU===x}">${x==="All"?"All stories":x}</button>`).join("");
  $("#storyList").innerHTML=STORIES.filter(s=>storyU==="All"||s.u===storyU).map(s=>`<details class="story ${s.u.toLowerCase()}"><summary><span><span class="meta">${esc(s.u)} · ${esc(s.y)}</span><h3>${esc(s.t)}</h3></span></summary><p>${esc(s.c)}</p><p class="lesson"><b>For your training:</b> ${esc(s.l)}</p></details>`).join("");
  const ini=n=>n.replace(/'[^']*'|VC|and .*/g,"").trim().split(/\s+/).filter(Boolean).map(w=>w[0]).filter((c,i,a)=>i===0||i===a.length-1).join("");
  $("#vetList").innerHTML=VETS.map(v=>`<article class="story vet ${v.u.startsWith("SBS")?"sbs":"sas"}"><div class="vrow">${v.img?`<img class="vpic" src="img/heritage/vet-${v.img}.jpg" alt="${esc(v.n)}" loading="lazy">`:`<span class="vpic vini" aria-hidden="true">${esc(ini(v.n))}</span>`}<div><span class="meta">${esc(v.u)}</span><h3>${esc(v.n)}</h3></div></div><p>${esc(v.c)}</p>${v.img?`<p class="credit">${esc(v.cr)} <a href="${esc(v.src)}">Source</a></p>`:""}</article>`).join("")+
   `<p class="credit" style="grid-column:1/-1">Summaries of public information. Book and TV titles are named for reference only; nothing is quoted from them. Photos appear only where one is free to use: public domain, or Creative Commons with the credit shown. Living veterans and others without a free photo show initials instead.</p>`}
document.addEventListener("click",ev=>{const b=ev.target.closest("[data-storyu]");if(b){storyU=b.dataset.storyu;store.set("storyU",storyU);renderStories()}});
function renderHeritage(){const box=$("#histList");if(!box||box.dataset.done)return;box.dataset.done=1;renderStories();
  box.innerHTML=HIST.map((h,i)=>`<article class="era"${i>3?" hidden":""}><figure><img src="img/${h.img.startsWith("bg/")?h.img:"heritage/"+h.img}.jpg" alt="${esc(h.t)}, ${esc(h.y)}" loading="lazy"><span class="yr">${esc(h.y)}</span></figure>
    <div class="txt"><h3>${esc(h.t)}</h3><p>${esc(h.c)}</p><p class="credit">${esc(h.cr)} ${esc(h.l)}. <a href="${esc(h.u)}">Source</a></p></div></article>`).join("")+`<button class="btn" data-eras>Show the other ${HIST.length-4}, up to today</button>`}
document.addEventListener("click",ev=>{const b=ev.target.closest("[data-eras]");if(!b)return;document.querySelectorAll("#histList .era[hidden]").forEach(e=>e.hidden=false);b.remove()});
window.addEventListener("hashchange",()=>{if(location.hash==="#heritage")renderHeritage()});
if(location.hash==="#heritage")renderHeritage();

/* ---------- screen banners: archive photos (faces blurred) under a dark wash so text stays readable ---------- */
const BG={routecard:"malaya",back:"cardiff",rehab:"cardiff",settings:"oman",legal:"cardiff",women:"cardiff",squad:"jungle",feedback:"malaya",sim:"oman",tiers:"malaya",recovery:"cardiff",ready:"../heritage/stirling",feet:"jungle",today:"oman",plan:"../heritage/e21337",demos:"jungle",routes:"malaya",maps:"../heritage/geilen",podcasts:"../heritage/italy",progress:"oman",guide:"cardiff",track:"../heritage/sfsg2014",drills:"malaya",kit:"../heritage/sbs1944",sos:"cardiff",mind:"jungle",quiz:"../heritage/geilen",tips:"../heritage/e21337",heritage:"../heritage/e21337"};
(function addBanners(){
  for(const [v,img] of Object.entries(BG)){const sec=$("#v-"+v);if(!sec||v==="today")continue;
    let head=sec.querySelector(":scope > .vhead");
    if(!head){const h2=sec.querySelector(":scope > h2");if(!h2)continue;head=document.createElement("div");head.className="vhead";h2.before(head);head.append(h2);const p=head.nextElementSibling;if(p&&p.tagName==="P")head.append(p)}
    head.classList.add("banner");head.style.setProperty("--bg",`url(img/bg/${img}.jpg)`)}
})();

/* ================= round 3: load log, foot log, route water planner, readiness, reminders, backup ================= */
S.feet=store.get("feet",[]);S.ready=store.get("ready",{});S.calEve=store.get("calEve","");S.notif=store.get("notif",false);KEYS.push("feet","ready","calEve","notif");
const r05=x=>Math.ceil(x*2)/2;
const twoTap={};function armed(k){if(Date.now()-(twoTap[k]||0)<4000){delete twoTap[k];return true}twoTap[k]=Date.now();return false}

/* ---------- load progression ---------- */
function carries(){
  const out=[];
  Object.entries(S.tablog).forEach(([k,v])=>{if(!v.date)return;const [ph,wk,tk]=k.split(":"),P=BYID[ph],pl=P&&P.tabs[tk]?P.tabs[tk].weeks[wk-1]:null,kg=+v.kg||(pl?pl.kg:0);if(kg>0)out.push({date:v.date,kg,mi:+v.mi||0,pk:pl?pl.kg:0})});
  S.freetabs.forEach(v=>{if(+v.kg>0)out.push({date:v.date,kg:+v.kg,mi:+v.mi||0,pk:+v.pk||0})});return out;
}
function loadWeeks(){
  const W={};carries().forEach(c=>{const k=isoLocal(monday(parseD(c.date))),w=W[k]=W[k]||{wk:k,max:0,mi:0,kgmi:0,n:0,pk:0};w.pk=Math.max(w.pk,c.pk);w.max=Math.max(w.max,c.kg);w.mi+=c.mi;w.kgmi+=c.kg*c.mi;w.n++});
  const ks=Object.keys(W).sort();return ks.map((k,i)=>{const w=W[k],p=i?W[ks[i-1]]:null;w.jump=p&&p.max>0?(w.max-p.max)/p.max:null;w.gap=p?Math.round((parseD(k)-parseD(p.wk))/6048e5):0;
    /* a rise the plan asked for is fine: the plan's own steps are checked in tools/loadcheck.js. Only weight above the plan's is flagged */
    if(w.jump>.1){const L=planLoad(parseD(k)),pk=Math.max(w.pk,L?L.kg:0);w.over=w.max>pk*1.05+.5}return w});
}
let ldDraft=null;
function renderLoad(){
  const box=$("#loadlog");if(!box)return;const ws=loadWeeks(),last=ws[ws.length-1],recent=ws.slice(-8);
  ldDraft=ldDraft||{date:isoLocal(today()),kg:store.get("lastKg",""),mi:""};
  const flags=ws.filter(w=>w.over);
  const nx=tabChoices().find(c=>c.t&&!(S.tablog[c.key]&&S.tablog[c.key].date));
  const base=last&&last.max>0?last.max:+store.get("startKg",0);
  let nxt="";if(nx&&base>0){const j=(nx.t.kg-base)/base;nxt=`<div class="warn${j>.25?"":" ok"}">Next plan TAB: <b>${nx.t.kg} kg</b>, ${j>0?"up ":j<0?"down ":""}${Math.abs(Math.round(j*100))}% on ${last&&last.max>0?`your heaviest recent carry (${fmtKg(last.max)} kg)`:`your starting load (${fmtKg(base)} kg)`}.${j>.25?" That's a big step from what you've logged. If you haven't been carrying close to it, use a weight in between first.":j>0?" The plan builds in steps like this.":""}</div>`}
  box.innerHTML=`<div class="card"><div class="ch"><h3>Load progression</h3><span class="muted mono">heaviest carry per week</span></div>
    <p class="muted" style="font-size:var(--t3)">Bergen weight from your logged TABs. Going up faster than your plan is a common route to stress fractures and back trouble, so Bergen flags any week more than 10% up that the plan didn't ask for.</p>
    ${nxt}
    ${recent.length?`<div class="chart">${barChart(recent.map(w=>({lbl:fmtD(parseD(w.wk)),v:w.max})),"kg",v=>fmtKg(v))}</div>`:`<p class="muted">No loaded TABs logged yet. Track one, log one in the Plan, or add one below.</p>`}
    ${flags.length?`<div class="warns">${flags.slice(-3).reverse().map(w=>`<div class="warn">Week of ${fmtD(parseD(w.wk))}: ${fmtKg(w.max)} kg, up ${Math.round(w.jump*100)}% on the week before${w.gap>1?` (after ${w.gap-1} week${w.gap>2?"s":""} with no loaded TABs)`:""}. Hold that weight for a week or two before adding more.</div>`).join("")}</div>`:""}
    ${ws.length?`<details><summary class="sum">Table</summary><div class="tbl"><table><thead><tr><th>Week of</th><th>Heaviest</th><th>Change</th><th>TABs</th><th>Miles</th><th>kg-miles</th></tr></thead><tbody>${ws.slice().reverse().slice(0,16).map(w=>`<tr><td>${fmtD(parseD(w.wk))}</td><td class="num">${fmtKg(w.max)} kg</td><td class="num">${w.jump==null?"–":`${w.jump>0?"+":""}${Math.round(w.jump*100)}%${w.over?` <span class="pill warn">jump</span>`:""}`}</td><td class="num">${w.n}</td><td class="num">${uD(w.mi)}</td><td class="num">${Math.round(uMi(w.kgmi))}</td></tr>`).join("")}</tbody></table></div></details>`:""}
    <details><summary class="sum">Add a carry you didn't track</summary>
      <div class="ci-grid"><div class="field"><label for="ldDate">Date</label><input type="date" id="ldDate" data-ldd="date" value="${esc(ldDraft.date)}"></div>
      <div class="field"><label for="ldKg">Bergen (kg)</label><input type="number" id="ldKg" data-ldd="kg" inputmode="decimal" step="0.5" min="1" max="80" value="${esc(ldDraft.kg)}"></div>
      <div class="field"><label for="ldMi">Miles</label><input type="number" id="ldMi" data-ldd="mi" data-u="mi" inputmode="decimal" step="0.1" min="0" max="160" value="${esc(uIn(ldDraft.mi))}"></div></div>
      <div class="ci-acts" style="margin-top:8px"><button class="btn solid" data-ldadd>Add carry</button></div><p class="muted" id="ldMsg" role="status" style="font-size:var(--t3)"></p></details></div>`;
}
function addCarry(){const d=ldDraft,m=$("#ldMsg");if(!d.date||!(+d.kg>0)){m.textContent="Enter the date and the bergen weight.";return}
  S.freetabs.unshift({date:d.date,mi:+(+d.mi||0).toFixed(4),time:"",kg:+d.kg});S.freetabs.sort((a,b)=>a.date<b.date?1:-1);store.set("lastKg",d.kg);save();ldDraft=null;renderLoad();renderWeekly();$("#ldMsg").textContent="Added."}

/* ---------- foot log ---------- */
const FISS=[["none","No problems"],["hot","Hot spot"],["blister","Blister"],["pain","Pain or swelling"],["nail","Toenail"]];
const FSPOT=["Heel","Back of heel","Ball of foot","Big toe","Little toe","Toe tips","Between toes","Arch","Ankle","Top of foot"];
let ftDraft=null;
function ftNew(){const l=S.feet[0]||{},lt=store.get("lasttrk",null),td=isoLocal(today()),same=lt&&lt.date===td;
  return {date:td,mi:same?lt.mi.toFixed(1):"",kg:same&&lt.kg?String(lt.kg):"",boots:l.boots||"",socks:l.socks||"",prep:l.prep||"",iss:"none",spots:[],side:"",notes:""}}
const comboKey=e=>{const b=(e.boots||"").trim(),k=(e.socks||"").trim();return b&&k?`${b} + ${k}`:b?`${b}, socks not noted`:k?`${k}, boots not noted`:"Boots and socks not noted"};
function renderFeet(){
  const box=$("#feetBox");if(!box)return;ftDraft=ftDraft||ftNew();const d=ftDraft;
  const uniq=f=>[...new Set(S.feet.map(e=>(e[f]||"").trim()).filter(Boolean))];
  const C={};S.feet.forEach(e=>{const k=comboKey(e),c=C[k]=C[k]||{k,n:0,mi:0,bad:0,bl:0};c.n++;c.mi+=+e.mi||0;if(e.iss!=="none")c.bad++;if(e.iss==="blister")c.bl++});
  const combos=Object.values(C).sort((a,b)=>a.bad/a.n-b.bad/b.n||b.mi-a.mi),best=combos.find(c=>c.n>=2&&c.bad/c.n<0.34);
  const spots={};S.feet.forEach(e=>(e.spots||[]).forEach(s=>spots[s]=(spots[s]||0)+1));const top=Object.entries(spots).sort((a,b)=>b[1]-a[1]).slice(0,3);
  box.innerHTML=`<div class="card"><div class="ch"><h3>Log your feet</h3><span class="muted mono">after each TAB</span></div>
    <div class="ci-grid"><div class="field"><label for="ftDate">Date</label><input type="date" id="ftDate" data-ftd="date" value="${esc(d.date)}"></div>
      <div class="field"><label for="ftMi">Miles</label><input type="number" id="ftMi" data-ftd="mi" data-u="mi" inputmode="decimal" step="0.1" value="${esc(uIn(d.mi))}"></div>
      <div class="field"><label for="ftKg">Bergen (kg)</label><input type="number" id="ftKg" data-ftd="kg" inputmode="decimal" step="0.5" value="${esc(d.kg)}"></div></div>
    <div class="ci-grid"><div class="field"><label for="ftBoots">Boots</label><input type="text" id="ftBoots" data-ftd="boots" list="ftBootsL" placeholder="e.g. Altberg Defender, size 9" value="${esc(d.boots)}"><datalist id="ftBootsL">${uniq("boots").map(x=>`<option value="${esc(x)}">`).join("")}</datalist></div>
      <div class="field"><label for="ftSocks">Socks</label><input type="text" id="ftSocks" data-ftd="socks" list="ftSocksL" placeholder="e.g. liner + Bridgedale wool" value="${esc(d.socks)}"><datalist id="ftSocksL">${uniq("socks").map(x=>`<option value="${esc(x)}">`).join("")}</datalist></div>
      <div class="field"><label for="ftPrep">Prevention</label><input type="text" id="ftPrep" data-ftd="prep" placeholder="e.g. taped heels, foot powder" value="${esc(d.prep)}"></div></div>
    <div class="ci-grid"><div class="field"><label for="ftIss">How were your feet?</label><select id="ftIss" data-ftd="iss">${FISS.map(([v,l])=>`<option value="${v}"${d.iss===v?" selected":""}>${l}</option>`).join("")}</select></div>
      ${d.iss!=="none"?`<div class="field"><label for="ftSide">Which foot</label><select id="ftSide" data-ftd="side">${[["","–"],["L","Left"],["R","Right"],["B","Both"]].map(([v,l])=>`<option value="${v}"${d.side===v?" selected":""}>${l}</option>`).join("")}</select></div>`:""}</div>
    ${d.iss!=="none"?`<div class="field"><label>Where</label><div class="chips">${FSPOT.map(s=>`<button data-ftspot="${s}" aria-pressed="${d.spots.includes(s)}">${s}</button>`).join("")}</div></div>`:""}
    <div class="field"><label for="ftNotes">Notes</label><input type="text" id="ftNotes" data-ftd="notes" placeholder="Wet ground, laces loosened, new insoles…" value="${esc(d.notes)}"></div>
    <div class="ci-acts"><button class="btn solid" data-ftsave>Save</button></div>
    ${d.iss==="pain"?`<div class="warn">Pain on the bone that gets worse when you carry weight can be a stress fracture. Don't load it: get it checked by a doctor or physio before your next TAB. <a href="#rehab">Rehab</a> has a plan for heel, Achilles and ankle pain.</div>`:""}</div>
    ${combos.length?`<div class="card"><div class="ch"><h3>Boot and sock combinations</h3></div>
      ${best?`<div class="warn ok">Best so far: <b>${esc(best.k)}</b>, ${best.n} TABs and ${best.mi.toFixed(1)} miles with ${best.bad?best.bad+" problem"+(best.bad>1?"s":""):"no problems"}.</div>`:""}
      ${top.length?`<p class="muted" style="font-size:var(--t3)">Trouble spots: ${top.map(([s,n])=>`${esc(s)} (${n})`).join(", ")}. Tape these before long TABs.</p>`:""}
      <div class="tbl"><table><thead><tr><th>Boots + socks</th><th>TABs</th><th>Miles</th><th>Problems</th><th>Blisters</th></tr></thead><tbody>${combos.map(c=>`<tr><td>${esc(c.k)}</td><td class="num">${c.n}</td><td class="num">${uD(c.mi)}</td><td class="num">${c.bad}</td><td class="num">${c.bl}</td></tr>`).join("")}</tbody></table></div></div>`:""}
    ${S.feet.length?`<div class="card"><div class="ch"><h3>History</h3><span class="muted mono">${S.feet.length} ${S.feet.length===1?"entry":"entries"}</span></div>
      ${S.feet.slice(0,30).map((e,i)=>`<div class="trow"><span><b>${fmtD(parseD(e.date))}</b>${+e.mi?` · ${esc(e.mi)} mi`:""}${+e.kg?` · ${esc(e.kg)} kg`:""} · ${esc((FISS.find(f=>f[0]===e.iss)||["",""])[1])}${e.spots&&e.spots.length?`: ${esc(e.spots.join(", "))}${e.side?` (${{L:"left",R:"right",B:"both"}[e.side]})`:""}`:""}<br><small class="muted" data-nounit>${esc(comboKey(e))}${e.prep?` · ${esc(e.prep)}`:""}${e.notes?` · ${esc(e.notes)}`:""}</small></span><button class="btn" data-ftdel="${i}" aria-label="Delete entry">Delete</button></div>`).join("")}
      <p class="muted" id="ftMsg" role="status" style="font-size:var(--t3)"></p></div>`:""}`;
}
function ftSave(){const d=ftDraft;if(!d.date)return;if(d.iss==="none"){d.spots=[];d.side=""}S.feet.unshift({...d,spots:[...d.spots]});S.feet.sort((a,b)=>a.date<b.date?1:-1);S.feet=S.feet.slice(0,200);save();ftDraft=null;renderFeet()}

/* ---------- water and food from a route, the forecast and refill points ---------- */
function legTimes(r,pace){
  const H=Object.fromEntries(r.cps.map(c=>[c.name,c.h])),straight=r.legs.reduce((a,l)=>a+l.km,0)||1,f=r.path_km/straight;
  return r.legs.map((l,i)=>{const km=l.km*f,climb=r.climb?r.climb[i]:H[l.from]!=null&&H[l.to]!=null?Math.max(0,H[l.to]-H[l.from]):0;return {from:l.from,to:l.to,km,min:km/1.609*pace+climb/100*10}});
}
async function fetchWxRec(r){
  const top=r.cps.reduce((a,c)=>(c.h||0)>(a.h||0)?c:a,r.cps[0]),old=store.get("wx:"+r.id,null);if(old&&Date.now()-old.t<30*60000)return old;
  const rec={t:Date.now(),d:await wxFetch(top)};store.set("wx:"+r.id,rec);return rec;
}
function wxHeat(r){const rec=store.get("wx:"+r.id,null);if(!rec||Date.now()-rec.t>3*864e5)return null;const td=isoLocal(today()),i=rec.d.time.findIndex(x=>x>=td);if(i<0)return null;
  const tmax=rec.d.temperature_2m_max[i];return {day:rec.d.time[i],tmax,heat:tmax>=20?"hot":tmax>=14?"warm":"cool"}}
const RATE={cool:[0.5,0.75],warm:[0.6,0.8],hot:[0.75,1]};
function routeFuel(r){
  const pace=+S.pace||15,legs=legTimes(r,pace),wx=wxHeat(r),heat=store.get("fuelHeatR","auto"),hz=heat==="auto"?(wx?wx.heat:"cool"):heat;
  const ref=new Set(store.get("refill:"+r.id,[])),tot=legs.reduce((a,l)=>a+l.min,0)/60,rt=RATE[hz];
  const st=[];let cur={from:legs[0].from,min:0,km:0};legs.forEach((l,i)=>{cur.min+=l.min;cur.km+=l.km;cur.to=l.to;if(ref.has(i)&&i<legs.length-1){st.push(cur);cur={from:l.to,min:0,km:0}}});st.push(cur);
  const carry=st.map(s=>r05(rt[1]*s.min/60+0.25)),mx=Math.max(...carry),carb=tot<1?0:tot<=2.5?[30,60]:[60,90];
  return `<p class="muted" style="font-size:var(--t3)">${r.path_km} km at ${pace} min/mile plus climb: about <b>${hm(tot*60)}</b> on your feet. Change your pace on the Routes screen.</p>
    <div class="calrow"><div class="field" style="flex:1 1 200px"><label for="fuelHeatR">Conditions</label><select id="fuelHeatR"><option value="auto"${heat==="auto"?" selected":""}>From the forecast${wx?`: ${Math.round(wx.tmax)}° high, ${parseD(wx.day).toLocaleDateString("en-GB",{weekday:"short"})}`:" (not loaded)"}</option><option value="cool"${heat==="cool"?" selected":""}>Cool</option><option value="warm"${heat==="warm"?" selected":""}>Warm</option><option value="hot"${heat==="hot"?" selected":""}>Hot (20 °C+)</option></select></div>
      <button class="btn" data-fuelwx="${r.id}">${wx?"Update forecast":"Get forecast"}</button></div><p class="muted" id="fuelWxMsg" role="status" style="font-size:var(--t3)"></p>
    <div class="stat"><div><b>${r05(rt[0]*tot)}–${r05(rt[1]*tot)} L</b><span>Water over the day</span></div><div><b>${mx} L</b><span>Most to carry at once</span></div><div><b>${carb?Math.round(carb[0]*tot)+"–"+Math.round(carb[1]*tot)+" g":"None"}</b><span>Carbs on the move</span></div></div>
    <h4 style="margin-top:10px">Where can you refill?</h4>
    <p class="muted" style="font-size:var(--t3)">These routes have no marked water points. Tick only places you know have water: a support vehicle at a car park, or a stream you've checked on the map and seen running. Filter or treat stream water. High streams can dry up in summer.</p>
    <div class="refills">${legs.slice(0,-1).map((l,i)=>`<label><input type="checkbox" data-refill="${r.id}:${i}" ${ref.has(i)?"checked":""}><span>${esc(l.to)} <small class="muted">after ${hm(legs.slice(0,i+1).reduce((a,x)=>a+x.min,0))}</small></span></label>`).join("")}</div>
    <div class="tbl"><table><thead><tr><th>Stretch</th><th>Time</th><th>Carry</th></tr></thead><tbody>${st.map((s,i)=>`<tr><td>${esc(s.from)} → ${esc(s.to)}</td><td class="num">${hm(s.min)}</td><td class="num"><b>${carry[i]} L</b></td></tr>`).join("")}</tbody></table></div>
    <p class="muted" style="font-size:var(--t2)">Carry is the high end of the drinking range for that stretch plus a 250 ml reserve. ${hz==="hot"?"In heat, put electrolytes in at least half of it.":""}</p>
    <details><summary class="sum">Food and drink advice for this day</summary>${fuelHTML(tot,hz)}</details>`;
}
function fuelPlannerR(){
  const rid=store.get("fuelRoute",""),r=ROUTES.find(x=>x.id===rid);
  return `<div class="card"><div class="ch"><h3>Food &amp; water planner</h3></div>
    <div class="field"><label for="fuelRoute">Plan for</label><select id="fuelRoute"><option value="">Hours I set myself</option>${ROUTES.map(x=>`<option value="${x.id}"${x.id===rid?" selected":""}>${esc(x.name)}, ${esc(x.area)}</option>`).join("")}</select></div>
    <div id="fuelR">${r?routeFuel(r):fuelPlanner()}</div></div>`;
}
async function fuelWx(id){const r=ROUTES.find(x=>x.id===id),m=$("#fuelWxMsg");if(!r)return;if(!navigator.onLine){m.textContent="No signal. Try again when you're back online.";return}
  m.textContent="Loading the forecast…";try{await fetchWxRec(r);store.set("fuelHeatR","auto");renderKit()}catch(e){m.textContent="Couldn't load the forecast. Choose the conditions yourself."}}

/* ---------- morning readiness ---------- */
let rdDraft=null;
function rdBase(){const td=isoLocal(today()),h=Object.keys(S.ready).filter(k=>k<td).sort().slice(-14).map(k=>+S.ready[k].rhr).filter(x=>x>25&&x<130);return h.length>=3?h.reduce((a,b)=>a+b,0)/h.length:null}
function rdVerdict(r,base){
  const red=[],amb=[],sl=+r.sleep,rhr=+r.rhr;
  if(r.ill==="y")red.push("You feel ill. Don't train with a fever, chest symptoms or body aches.");
  if(r.pain==="y")red.push("Pain that changes how you move: rest it and get it looked at if it's still there tomorrow.");
  if(sl&&sl<5)red.push(`Only ${sl} hours' sleep.`);else if(sl&&sl<6.5)amb.push(`${sl} hours' sleep.`);
  if(+r.sore>=5)red.push("Very sore.");else if(+r.sore===4)amb.push("Quite sore.");
  if(+r.qual&&+r.qual<=2)amb.push("Poor sleep quality.");
  if(+r.mood&&+r.mood<=2)amb.push("Low energy or mood.");
  if(base&&rhr){const d=rhr-base;if(d>=10)red.push(`Resting heart rate ${Math.round(d)} bpm above your usual ${Math.round(base)}.`);else if(d>=5)amb.push(`Resting heart rate ${Math.round(d)} bpm above your usual ${Math.round(base)}.`)}
  const v=red.length||amb.length>=3?"back":amb.length?"hold":"push";return {v,why:[...red,...amb]};
}
const RDV={push:["Push","Good to go: do today's session as planned."],hold:["Hold","Train, but hold: do the session at the planned load with nothing extra. Take TABs at the slow end of the pace and keep strength sets a rep or two short of failure."],back:["Back off","Back off today: swap it for rest, an easy 30–45 minute walk without weight, or mobility. If it was a key session, use the missed-session help on Today to move it."]};
function todayTitles(){if(rhOn()){const r=rhToday();return {rest:false,txt:`Rehab: ${r.t}`,done:!!r.rest}}const t=today(),dp=dayPlanFor(t);if(!dp)return null;
  if(dp.kind!=="uksf")return {rest:!!dp.x.r,txt:dp.x.t,done:!!(S.daydone[isoLocal(t)]||(dp.kind==="cp"?S.cprep.done[dp.dk]:S.tier.done[dp.x.key||dp.x.dk]))};
  const loc=blockWeekOn(t);if(!loc)return null;const ph=BYID[loc.id],di=(t.getDay()+6)%7,day=weekSched(ph,loc.week,S.opt)[di];
  return {rest:day[0].length===1&&day[0][0]==="rest",txt:day[0].map(k=>sessInfo(k,ph,loc.week-1).title).join(day[1]==="or"?" or ":" + "),done:!!(S.daydone[isoLocal(t)]||S.done[`${ph.id}:${loc.week}:${S.opt}:${di}`])}}
function renderReady(){
  const box=$("#readyBox");if(!box)return;const td=isoLocal(today()),saved=S.ready[td],base=rdBase();
  rdDraft=rdDraft&&rdDraft.date===td?rdDraft:Object.assign({date:td,sleep:"",qual:"",sore:"",mood:"",rhr:"",ill:"n",pain:"n"},saved||{});
  const scale=(f,lo,hi)=>`<div class="scale" role="group">${[1,2,3,4,5].map(n=>`<button data-rd="${f}:${n}" aria-pressed="${+rdDraft[f]===n}">${n}</button>`).join("")}</div><span class="muted" style="font-size:var(--t1);display:flex;justify-content:space-between"><span>${lo}</span><span>${hi}</span></span>`;
  const yn=(f,l)=>`<div class="field"><label for="rd-${f}">${l}</label><select id="rd-${f}" data-rdf="${f}"><option value="n"${rdDraft[f]!=="y"?" selected":""}>No</option><option value="y"${rdDraft[f]==="y"?" selected":""}>Yes</option></select></div>`;
  const tt=todayTitles(),vd=saved?rdVerdict(saved,base):null,hist=Object.keys(S.ready).sort().reverse().slice(0,14),rh=Object.keys(S.ready).sort().slice(-30).map(k=>({y:+S.ready[k].rhr,lbl:fmtD(parseD(k))})).filter(p=>p.y>25);
  box.innerHTML=`${vd?`<div class="card verdict ${vd.v}"><div class="ch"><h3>${RDV[vd.v][0]}</h3><span class="muted mono">${fmtD(today())}</span></div><p>${RDV[vd.v][1]}</p>${tt?`<p class="muted" style="font-size:var(--t3)">Today: <b>${esc(tt.rest?"Rest":tt.txt)}</b></p>`:""}${vd.why.length?`<ul>${vd.why.map(w=>`<li>${esc(w)}</li>`).join("")}</ul>`:""}</div>`:""}
    <div class="card"><div class="ch"><h3>Morning check</h3><span class="muted mono">${saved?"saved":"30 seconds"}</span></div>
    <p class="muted" style="font-size:var(--t3)">Do it when you wake, before coffee. Take your resting heart rate lying down: count your pulse for 30 seconds and double it, or read it off your watch. After a few days the app knows your normal.</p>
    <div class="ci-grid"><div class="field"><label for="rdSleep">Sleep (hours)</label><input type="number" id="rdSleep" data-rdf="sleep" inputmode="decimal" step="0.5" min="0" max="14" value="${esc(rdDraft.sleep)}"></div>
      <div class="field"><label for="rdRhr">Resting heart rate (bpm)</label><input type="number" id="rdRhr" data-rdf="rhr" inputmode="numeric" min="30" max="120" value="${esc(rdDraft.rhr)}"><small class="muted">${base?`Your usual: ${Math.round(base)}`:"Needs 3 days to set your usual"}</small></div></div>
    <div class="ci-grid"><div class="field"><label>Sleep quality</label>${scale("qual","Awful","Great")}</div><div class="field"><label>Soreness</label>${scale("sore","None","Very sore")}</div><div class="field"><label>Energy and mood</label>${scale("mood","Flat","Great")}</div></div>
    <div class="ci-grid">${yn("ill","Feeling ill?")}${yn("pain","Pain that changes how you move?")}</div>
    <div class="ci-acts"><button class="btn solid" data-rdsave>${saved?"Update":"Check"}</button></div>
    <p class="muted" style="font-size:var(--t2)">A guide, not medical advice. If something feels wrong, rest and speak to a doctor.</p></div>
    ${rh.length>1?`<div class="card"><div class="ch"><h3>Resting heart rate</h3></div>${lineChart(rh.map((p,i)=>({o:i,y:p.y,lbl:p.lbl})),"bpm")}<p class="muted" style="font-size:var(--t2)">A rise of 5–10 bpm over your usual often means you're under-recovered, getting ill or short of sleep.</p></div>`:""}
    ${hist.length?`<div class="card"><div class="tbl"><table class="stack"><thead><tr><th>Day</th><th>Result</th><th>Sleep</th><th>Quality</th><th>Sore</th><th>Mood</th><th>RHR</th></tr></thead><tbody>${hist.map(k=>{const c=S.ready[k],v=c.v||rdVerdict(c,null).v;return `<tr><td>${fmtD(parseD(k))}</td><td>${RDV[v][0]}</td><td class="num">${esc(c.sleep||"–")}</td><td class="num">${esc(c.qual||"–")}</td><td class="num">${esc(c.sore||"–")}</td><td class="num">${esc(c.mood||"–")}</td><td class="num">${esc(c.rhr||"–")}</td></tr>`}).join("")}</tbody></table></div></div>`:""}`;
}
function renderTodayReady(){
  const box=$("#todayReady");if(!box)return;const s=S.ready[isoLocal(today())];
  if(!s){box.innerHTML="";return}
  const v=rdVerdict(s,rdBase());box.innerHTML=`<a class="card readycta verdict ${v.v}" href="#ready"><svg aria-hidden="true"><use href="#i-heart"/></svg><span><b>Today: ${RDV[v.v][0]}</b><small>${esc(RDV[v.v][1].split(":")[0])}</small></span></a>`;
}

/* ---------- reminders: calendar alerts, plus a notification when the app is open ---------- */
function calCard(){
  const np="Notification" in window?Notification.permission:"none";
  return `<div class="card" id="calCard"><div class="ch"><h3>Session reminders</h3></div>
    <p class="muted" style="font-size:var(--t3)">The dependable way on iPhone: put every session left in your plan into your phone's calendar, each with alerts. If you change your dates or week layout, delete the old events and add them again.</p>
    <div class="calrow"><div class="field"><label for="calTime">Morning alert</label><input type="time" id="calTime" value="${esc(S.calTime)}"></div>
      <div class="field"><label for="calEve">Evening before (optional)</label><input type="time" id="calEve" value="${esc(S.calEve)}"></div></div>
    <div class="calrow"><button class="btn solid" data-ics="open">Add to calendar</button>${navigator.canShare?`<button class="btn" data-ics="share">Share file</button>`:""}</div>
    <p class="muted" id="calMsg" role="status" style="font-size:var(--t3)"></p>
    ${np==="none"?"":`<label class="tog"><input type="checkbox" id="notifOn" ${S.notif&&np==="granted"?"checked":""}><span>Also show a notification with today's session when I open Bergen after the morning alert time${np==="denied"?" (notifications are blocked for Bergen in Settings)":""}</span></label>
    <p class="muted" style="font-size:var(--t2)">Web apps on iPhone can't wake themselves at a set time without a push server, so this one only fires while Bergen is open. Calendar alerts always work.</p>`}</div>`;
}
async function notifToggle(on){
  if(!on){S.notif=false;save();return}
  try{const p=await Notification.requestPermission();S.notif=p==="granted";save();if(!S.notif)$("#calMsg").textContent="Notifications weren't allowed. You can turn them on in Settings → Notifications → Bergen.";else{store.set("notified","");checkNotify()}}catch(e){S.notif=false;save()}
  const c=$("#notifOn");if(c)c.checked=S.notif;
}
function checkNotify(){
  try{if(!S.notif||!("Notification" in window)||Notification.permission!=="granted")return;const td=isoLocal(today());if(store.get("notified","")===td)return;
    const [hh,mm]=(S.calTime||"06:30").split(":").map(Number),now=new Date();if(now.getHours()*60+now.getMinutes()<hh*60+mm)return;
    const tt=todayTitles();if(!tt||tt.rest||tt.done)return;store.set("notified",td);
    const body=S.ready[td]?"Details in Bergen.":"Do your morning check first, then get it done.";
    navigator.serviceWorker&&navigator.serviceWorker.ready.then(r=>r.showNotification(uText(`Today: ${tt.txt}`),{body,tag:"bergen-today",icon:"icon-192.png"})).catch(()=>{})}catch(e){}
}
document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible")checkNotify()});setInterval(checkNotify,5*60000);setTimeout(checkNotify,3000);

/* ---------- backup to a file ---------- */
function backupData(){const data={};for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(!k||!k.startsWith("bhp:"))continue;const n=k.slice(4);if(n.startsWith("wx:")||n==="trk"||n==="nav"||n==="back"||n==="restEnd"||n==="notified"||n==="notifiedBk"||n==="bkSnooze")continue;try{data[n]=JSON.parse(localStorage.getItem(k))}catch(e){}}
  Object.keys(store.mem).forEach(n=>{if(!["trk","nav","back"].includes(n))data[n]=store.mem[n]});
  return {app:"bergen",v:1,saved:new Date().toISOString(),data}}
function bkSummary(d){const n=x=>Array.isArray(x)?x.length:x&&typeof x==="object"?Object.keys(x).length:0;return [[n(d.tablog)+n(d.freetabs),"TAB","TABs"],[n(d.log),"lift","lifts"],[n(d.checkin),"check-in","check-ins"],[n(d.feet),"foot entry","foot entries"],[n(d.ready),"morning check","morning checks"],[n(d.done)+n((d.cprep||{}).done)+n((d.tier||{}).done),"session ticked","sessions ticked"]].filter(x=>x[0]).map(x=>`${x[0]} ${x[0]===1?x[1]:x[2]}`).join(", ")||"no logged training"}
function bkWhen(){const t=store.get("lastBackup",0);if(!t)return "Never backed up";const d=Math.floor((Date.now()-t)/864e5);return `Last backup ${d<1?"today":d===1?"yesterday":d+" days ago"}`}
/* Reminder: a card on Today when there are new entries that aren't in a backup and the chosen time has passed. */
const bkN=()=>{const n=x=>Array.isArray(x)?x.length:x&&typeof x==="object"?Object.keys(x).length:0;return [S.tablog,S.freetabs,S.log,S.checkin,S.feet,S.ready,S.done,S.extra].reduce((a,x)=>a+n(x),0)+(S.tier?n(S.tier.done):0)+n(S.cprep.done)};
function backupDone(){store.set("lastBackup",Date.now());store.set("bkCount",bkN());store.set("bkSnooze",0);renderBackup();renderToday();toast("Backup saved")}
function backupDue(){const every=+store.get("bkEvery",14),n=bkN(),last=store.get("lastBackup",0);if(!every||!n)return null;
  let first=store.get("firstLog",0);if(!first){first=Date.now();store.set("firstLog",first)}
  if(Date.now()<store.get("bkSnooze",0))return null;
  const fresh=last?n-store.get("bkCount",0):n,days=Math.floor((Date.now()-(last||first))/864e5);
  if(last?fresh>=1&&days>=every:n>=10||n>=3&&days>=Math.min(every,7))return {fresh,days,last};return null}
function backupNudgeHTML(){const d=backupDue();if(!d)return "";
  return `<div class="card bknudge" id="bkNudge"><div class="ch"><h3>Back up your training</h3></div><p>${d.last?`Your last backup was ${d.days} days ago, and you've logged more since.`:`You have ${d.fresh} ${d.fresh===1?"entry":"entries"} logged and no backup.`} Your log is only on this phone, so a lost phone means lost progress.</p>
    <div class="ci-acts"><button class="btn solid" data-bk="save">Back up now</button><button class="btn" data-bksnooze>Remind me in 3 days</button></div></div>`}
document.addEventListener("click",ev=>{if(ev.target.closest("[data-bksnooze]")){store.set("bkSnooze",Date.now()+3*864e5);renderToday();toast("We'll remind you in 3 days")}});
document.addEventListener("change",ev=>{if(ev.target.id==="bkEvery"){store.set("bkEvery",+ev.target.value);store.set("bkSnooze",0);renderToday()}});
function notifyBackup(){try{if(!S.notif||!("Notification" in window)||Notification.permission!=="granted"||!backupDue()||Date.now()-store.get("notifiedBk",0)<7*864e5)return;store.set("notifiedBk",Date.now());
  navigator.serviceWorker&&navigator.serviceWorker.ready.then(r=>r.showNotification("Back up your training",{body:"Your log is only on this phone. It takes a few seconds.",tag:"bergen-backup",icon:"icon-192.png"})).catch(()=>{})}catch(e){}}
document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible")notifyBackup()});setTimeout(notifyBackup,6000);
/* Ask the browser not to clear Bergen's data when the phone runs low on space. Only for the installed app, where it's granted or refused silently. */
if(matchMedia("(display-mode: standalone)").matches&&navigator.storage&&navigator.storage.persist)navigator.storage.persist().catch(()=>{});
function renderBackup(){const w=$("#bkWhen");if(w)w.textContent=bkWhen();if($("#bkEvery"))$("#bkEvery").value=String(store.get("bkEvery",14));if(typeof renderEncBk==="function"&&$("#encBkSlot")&&!$("#encBk"))renderEncBk()}
async function saveBackup(){
  const b=backupData(),name=`bergen-backup-${isoLocal(today())}.json`,file=new File([JSON.stringify(b)],name,{type:"application/json"}),m=$("#dataMsg");
  const done=backupDone;
  if(navigator.canShare&&navigator.canShare({files:[file]})){try{await navigator.share({files:[file],title:name});done();m.textContent="Backup shared. Make sure it went somewhere other than this phone.";return}catch(e){if(e&&e.name==="AbortError")return}}
  const a=document.createElement("a");a.href=URL.createObjectURL(file);a.download=name;document.body.appendChild(a);a.click();a.remove();done();m.textContent=`Saved ${name} (${bkSummary(b.data)}).`;
}
let bkPending=null;
function parseBackup(txt){const o=JSON.parse(txt);if(!o||typeof o!=="object")throw 0;
  if(o.app==="bergen"&&o.data&&typeof o.data==="object")return {data:o.data,saved:o.saved};
  if(KEYS.some(k=>k in o))return {data:o,saved:null};throw 0}
function previewBackup(txt){const m=$("#dataMsg"),p=$("#bkPreview");
  try{bkPending=parseBackup(txt)}catch(e){bkPending=null;p.innerHTML="";m.textContent="That doesn't look like a Bergen backup.";return}
  m.textContent="";p.innerHTML=`<div class="warn">Backup${bkPending.saved?` from ${new Date(bkPending.saved).toLocaleString("en-GB",{day:"numeric",month:"short",year:"numeric",hour:"2-digit",minute:"2-digit"})}`:""}: ${esc(bkSummary(bkPending.data))}. Restoring replaces everything logged on this phone.</div>
    <div class="ci-acts" style="margin-top:8px"><button class="btn solid" data-bk="apply">Replace my data with this backup</button><button class="btn" data-bk="cancel">Cancel</button></div>`;
}
function applyBackup(){
  if(!bkPending)return;if(trk){$("#dataMsg").textContent="Finish or discard the TAB you're tracking first.";return}
  const keep=[];for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(k&&k.startsWith("bhp:")&&!k.startsWith("bhp:wx:")&&k!=="bhp:back")keep.push(k)}keep.forEach(k=>localStorage.removeItem(k));
  store.mem={};Object.entries(bkPending.data).forEach(([k,v])=>store.set(k,v));store.set("lastBackup",Date.now());
  if(Object.keys(store.mem).length){$("#dataMsg").textContent="There wasn't room to restore everything. Keep your backup file, free some space on this phone, then restore it again.";return}location.hash="#settings";location.reload();
}

/* ---------- events (round 3) ---------- */
document.addEventListener("click",ev=>{
  const t=ev.target;
  if(t.closest("#themeBtn")){cycleTheme();return}
  const tsx=t.closest("[data-tierset]");if(tsx){const id=tsx.dataset.tierset,was=S.tier&&S.tier.id;setTier(id);tierMsg=was?`Moved to ${TIER[id].name}. Week 1 starts this week.`:"";renderTiers();renderToday();window.scrollTo({top:0});return}
  const tfx=t.closest("[data-tierforce]");if(tfx){if(!armed("tf"+tfx.dataset.tierforce)){tfx.textContent="Tap again to start";return}setTier(tfx.dataset.tierforce,{unlocked:rung(tfx.dataset.tierforce)});tierMsg=`Started ${TIER[tfx.dataset.tierforce].name}. If the first weeks feel too hard, drop back a tier.`;renderTiers();renderToday();window.scrollTo({top:0});return}
  if(t.closest("[data-tiertest]")){saveTierTest();return}
  if(t.closest("#moreBtn")){const q=$("#moreQ");if(q&&q.value){q.value="";filterMore("")}}
  const obb=t.closest("[data-ob]");if(obb){obAction(obb.dataset.ob);return}
  if(t.closest("[data-onboard]")){ev.preventDefault();obOpen();return}
  if(t.closest("[data-ldadd]")){addCarry();return}
  const sp=t.closest("[data-ftspot]");if(sp){const s=sp.dataset.ftspot,a=ftDraft.spots;if(a.includes(s))a.splice(a.indexOf(s),1);else a.push(s);sp.setAttribute("aria-pressed",a.includes(s));return}
  if(t.closest("[data-ftsave]")){ftSave();return}
  const fd=t.closest("[data-ftdel]");if(fd){const i=+fd.dataset.ftdel;if(!armed("ft"+i)){fd.textContent="Tap again";setTimeout(()=>{if(fd.isConnected)fd.textContent="Delete"},4000);return}S.feet.splice(i,1);save();renderFeet();return}
  const rd=t.closest("[data-rd]");if(rd){const [f,n]=rd.dataset.rd.split(":");rdDraft[f]=rdDraft[f]===n?"":n;rd.parentNode.querySelectorAll("button").forEach(b=>b.setAttribute("aria-pressed",b.dataset.rd===`${f}:${rdDraft[f]}`));return}
  if(t.closest("[data-rdsave]")){S.ready[rdDraft.date]={...rdDraft,v:rdVerdict(rdDraft,rdBase()).v};save();renderReady();renderTodayReady();$("#readyBox").scrollIntoView({block:"start"});return}
  const fw=t.closest("[data-fuelwx]");if(fw){fuelWx(fw.dataset.fuelwx);return}
  const bk=t.closest("[data-bk]");if(bk){const a=bk.dataset.bk;if(a==="save")saveBackup();if(a==="apply")applyBackup();if(a==="cancel"){bkPending=null;$("#bkPreview").innerHTML=""}return}
});
document.addEventListener("change",ev=>{const t=ev.target;
  if(t.dataset.ldd&&ldDraft){ldDraft[t.dataset.ldd]=uVal(t);return}
  if(t.dataset.ftd&&ftDraft){ftDraft[t.dataset.ftd]=uVal(t);if(t.dataset.ftd==="iss")renderFeet();return}
  if(t.dataset.rdf&&rdDraft){rdDraft[t.dataset.rdf]=t.value;return}
  if(t.id==="fuelRoute"){store.set("fuelRoute",t.value);renderKit();return}
  if(t.id==="fuelHeatR"){store.set("fuelHeatR",t.value);renderKit();return}
  if(t.dataset.refill){const [id,i]=t.dataset.refill.split(":"),s=new Set(store.get("refill:"+id,[]));if(t.checked)s.add(+i);else s.delete(+i);store.set("refill:"+id,[...s]);renderKit();return}
  if(t.id==="calEve"){S.calEve=t.value;save();return}
  if(t.dataset.obf&&ob){ob[t.dataset.obf]=uVal(t);return}
  if(t.id==="notifOn"){notifToggle(t.checked);return}
  if(t.dataset.tierdone&&S.tier){if(t.checked)S.tier.done[t.dataset.tierdone]=isoLocal(today());else delete S.tier.done[t.dataset.tierdone];save();return}
  if(t.dataset.trf&&tierRec){tierRec[t.dataset.trf]=t.type==="checkbox"?t.checked:uVal(t);return}
  if(t.id==="trkSaver"){svAuto=t.checked;store.set("saver",svAuto);return}
  if(t.id==="trkGlove"){store.set("glove",t.checked);return}
  if(t.id==="trkVoiceEvery"){store.set("voiceEvery",t.value);return}
  if(t.id==="trkVoice"){store.set("voice",t.checked);if(t.checked)say("Spoken updates on");return}
  if(t.id==="bkFile"&&t.files&&t.files[0]){t.files[0].text().then(previewBackup);t.value="";return}
});
document.addEventListener("input",ev=>{const t=ev.target;if(t.id==="moreQ")filterMore(t.value);if(t.dataset.obf&&ob)ob[t.dataset.obf]=uVal(t);if(t.dataset.trf&&tierRec&&t.type!=="checkbox")tierRec[t.dataset.trf]=uVal(t);if(t.dataset.ldd&&ldDraft)ldDraft[t.dataset.ldd]=uVal(t);if(t.dataset.ftd&&ftDraft&&t.dataset.ftd!=="iss")ftDraft[t.dataset.ftd]=uVal(t);if(t.dataset.rdf&&rdDraft)rdDraft[t.dataset.rdf]=t.value});

/* ================= round 4: display modes, grouped More with search, first-time setup, Today ring/streak/next, glove mode & voice ================= */
/* ---------- display: auto, light, dark, red night mode ---------- */
const THEMES=[["auto","automatic","i-auto"],["light","light","i-sun"],["dark","dark","i-moon"],["night","red night mode","i-night"]];
function applyTheme(t){const d=document.documentElement;if(t==="auto")delete d.dataset.theme;else d.dataset.theme=t;
  const th=THEMES.find(x=>x[0]===t)||THEMES[0],b=$("#themeBtn");if(b){b.setAttribute("aria-label",`Display: ${th[1]}. Tap to change`);b.title=`Display: ${th[1]}`;b.querySelector("use").setAttribute("href","#"+th[2])}
  const m=document.querySelector('meta[name="theme-color"]');if(m)m.content=t==="night"?"#000000":"#14201a"}
function cycleTheme(){const cur=store.get("theme","auto"),i=THEMES.findIndex(x=>x[0]===cur),nx=THEMES[(i+1)%THEMES.length][0];store.set("theme",nx);applyTheme(nx);const tp=$("#themePick");if(tp)tp.value=nx;toast(`Display: ${THEMES.find(x=>x[0]===nx)[1]}`)}
let toastT=null;function toast(msg){let el=$("#toast");if(!el){el=document.createElement("div");el.id="toast";el.className="toast";el.setAttribute("role","status");document.body.append(el)}el.textContent=msg;el.classList.add("on");clearTimeout(toastT);toastT=setTimeout(()=>el.classList.remove("on"),4000)}
applyTheme(store.get("theme","auto"));

/* ---------- More: search ---------- */
/* so "tabbing", "tab'ing" and "tabing" all find TAB'ing */
const searchKey=s=>s.toLowerCase().replace(/['’]/g,"").replace(/tabb/g,"tab");
function filterMore(q){q=searchKey(q.trim());let any=false;const items=[...document.querySelectorAll("#moreMenu a[data-more]")];
  items.forEach(a=>{const hit=!q||searchKey(a.textContent+" "+(a.dataset.k||"")).includes(q);a.hidden=!hit||(!q&&a.classList.contains("msub"));if(hit)any=true});
  document.querySelectorAll("#moreMenu .mgrp").forEach(h=>{let n=h.nextElementSibling,vis=false;while(n&&n.tagName==="A"){if(!n.hidden)vis=true;n=n.nextElementSibling}h.hidden=!vis});
  $("#moreNone").hidden=any}

/* ---------- first-time setup ---------- */
let ob=null;
function obOpen(){ob={step:0,goal:store.get("goal",""),exp:String(store.get("exp",S.tier?Math.max(0,Math.min(3,rung(S.tier.id))):0)),bac:S.bac,sel:S.sel,bw:S.bw,kg:String(store.get("startKg","")),pace:String(store.get("startPace","")),cpd:S.cprep.date||"",msg:""};let o=$("#obOverlay");
  if(!o){o=document.createElement("div");o.id="obOverlay";o.className="overlay";o.setAttribute("role","dialog");o.setAttribute("aria-modal","true");o.setAttribute("aria-labelledby","obTitle");o.innerHTML=`<div class="sheet ob" id="obSheet"></div>`;document.body.append(o)}
  o.hidden=false;document.body.style.overflow="hidden";obRender()}
/* Which dates to ask for: BACs and Hills for UKSF Selection, a course date where there's a prep plan, otherwise none. */
const obDates=g=>g==="selection"?"uksf":PATHS[g]&&PATHS[g].cp?"course":"";
function obClose(){$("#obOverlay").hidden=true;document.body.style.overflow="";store.set("onboarded",1);ob=null}
function obFirstTab(){const p=plan(),first=[["bgpp",p.bgpp],["hgpp",p.hgpp]].filter(x=>x[1]).sort((a,b)=>a[1]-b[1])[0];if(!first)return null;const ph=BYID[first[0]],tk=Object.keys(ph.tabs)[0];return {ph,start:first[1],t:ph.tabs[tk].weeks[0],title:ph.tabs[tk].title}}
const GOALS=[["selection","UKSF Selection: BACs and the Hills","SAS, SBS and SRR selection: the 6-block plan built back from your dates"],["cambrian","Cambrian Patrol","Team patrol over about 48 hours"],["sta","STA Patrols Course","Long solo navigation with a heavy bergen"],["ranger","Ranger Qualification Course","Speed marches and 25 kg bergen marches"],["para","Parachute Regiment recruit course","Joining the Paras from civilian life"],["pcoy","All Arms Pre-Parachute Selection","P Company for serving soldiers of any cap badge"],["pf","Pathfinder Selection Cadre","Speed marches, then long hill days, for serving soldiers"],["rm","Royal Marines Commando recruit training","Getting ready for Lympstone"],["aacc","All Arms Commando Course","The commando course for serving soldiers"],["general","Getting fit to TAB","No course in mind yet"]];
const EXP=[["0","New to TAB'ing, or I carry under 10 kg"],["1","I TAB now and then with 10–20 kg"],["2","I can TAB 8 miles with 20 kg in under 2 hours"],["3","I can TAB 12 miles with 25 kg in under 3 hours"]];
function obPlace(){const e=+ob.exp,g=ob.goal;let id=["foundation","intermediate","patrol","specialist"][e]||"foundation";const kg=+ob.kg;
  if(e>=1&&kg>0&&kg<10)id="foundation";if(id==="specialist")id=SPEC.has(g)?g:g==="selection"?"bac":"patrol";
  if(id==="patrol"&&g==="general")id="intermediate";if(id==="patrol"&&(g==="rm"||g==="para"))id=g;return id}
/* Someone already on a tier that belongs to this course can keep their place when they run set-up again */
const obKeep=()=>!!(S.tier&&TIER[S.tier.id]&&PATHS[ob.goal==="selection"?"uksf":ob.goal].stages.includes(S.tier.id));
function obRender(){
  const o=ob,path=o.step<2||obDates(o.goal)?[1,2,3]:[1,3],total=path.length,at=path.indexOf(o.step)+1,dots=o.only?"":`<div class="obdots" aria-hidden="true">${[0,...path,4].map(i=>`<i class="${i<=o.step?"on":""}"></i>`).join("")}</div>`,nav=next=>`<div class="obnav"><button class="btn" data-ob="back">Back</button><button class="btn solid" data-ob="next">${next}</button></div>`,err=o.msg?`<p class="warn" role="alert">${esc(o.msg)}</p>`:"";
  let body="";
  if(o.step===0)body=`<div class="eyebrow">${o.only?"Before you train":"Welcome to Bergen"}</div><h2 id="obTitle">${o.only?"Health and safety":"From your first TAB to selection"}</h2>${o.only?"<p>We've updated the health warning and terms. Please read them once.</p>":"<p>A day-by-day TAB'ing plan that follows the course you're training for.</p>"}
    <div class="obhealth"><b>Load carriage is hard on the body. See a doctor before you start if you:</b><ul>${HEALTH.map(x=>`<li>${x}</li>`).join("")}</ul><p><b>Stop and get help</b> if you get chest pain, feel faint or confused, are unusually breathless, or have pain that changes how you walk.</p></div>
    <p class="muted" style="font-size:var(--t3)">Bergen is general training guidance, not medical advice. It isn't affiliated with or endorsed by the Ministry of Defence.</p>
    <details><summary class="sum">Read the terms and privacy notice</summary><div class="legal obterms">${termsHTML()}${privacyHTML()}</div></details>
    <div class="obnav" style="justify-content:flex-end"><button class="btn solid" data-ob="next">I understand and agree</button></div>`;
  if(o.step===1)body=`<div class="eyebrow">Step 1 of ${total}</div><h2 id="obTitle">What are you training for?</h2>
    <div class="obgoals" role="radiogroup" aria-labelledby="obTitle">${GOALS.map(([v,l,sm])=>`<label class="tog"><input type="radio" name="obGoal" value="${v}" data-obf="goal" ${o.goal===v?"checked":""}><span><b>${l}</b><br><small class="muted">${sm}</small></span></label>`).join("")}</div>${err}<div class="obnav"><button class="btn" data-ob="skip">Skip setup</button><button class="btn solid" data-ob="next">Next</button></div>`;
  if(o.step===2)body=obDates(o.goal)==="uksf"?`<div class="eyebrow">Step 2 of ${total}</div><h2 id="obTitle">When are your tests?</h2><p class="muted">Add at least one. The plan counts back from them, and you can change them any time in Settings.</p>
    <div class="field"><label for="obBac">BACs start date</label><input type="date" id="obBac" data-obf="bac" value="${esc(o.bac)}"></div>
    <div class="field"><label for="obSel">Selection (Hills) start date</label><input type="date" id="obSel" data-obf="sel" value="${esc(o.sel)}"></div>${err}${nav("Next")}`
    :`<div class="eyebrow">Step 2 of ${total}</div><h2 id="obTitle">When does your course start?</h2><p class="muted">Leave it blank if you don't have a date yet. You can add it any time in Settings.</p>
    <div class="field"><label for="obCp">${esc(PATHS[o.goal].name)}</label><input type="date" id="obCp" data-obf="cpd" value="${esc(o.cpd)}"></div>${err}${nav("Next")}`;
  if(o.step===3)body=`<div class="eyebrow">Step ${at} of ${total}</div><h2 id="obTitle">Where are you starting from?</h2>
    <div class="field"><label id="obUnitL">Show distances in</label><div class="seg" role="group" aria-labelledby="obUnitL" data-nounit>${[["mi","Miles"],["km","Kilometres"]].map(([k,l])=>`<button data-unit="${k}" aria-pressed="${UNIT===k}">${l}</button>`).join("")}</div></div>
    <div class="field"><label for="obExp">Which is closest to you today?</label><select id="obExp" data-obf="exp">${EXP.map(([v,l])=>`<option value="${v}"${o.exp===v?" selected":""}>${l}</option>`).join("")}</select></div>
    <div class="ci-grid"><div class="field"><label for="obBw">Bodyweight (kg)</label><input type="number" id="obBw" data-obf="bw" inputmode="decimal" min="40" max="160" step="0.5" value="${esc(o.bw)}" placeholder="e.g. 80"></div>
    <div class="field"><label for="obKg">Bergen you can carry for an hour (kg)</label><input type="number" id="obKg" data-obf="kg" inputmode="decimal" min="0" max="60" step="0.5" value="${esc(o.kg)}" placeholder="0 if none"></div></div>
    <div class="field"><label for="obPace">Your pace with it on the flat (min/mile)</label><input type="text" id="obPace" data-obf="pace" data-u="pace" inputmode="decimal" value="${esc(uPaceIn(o.pace))}" placeholder="e.g. ${uPaceIn("15:00")} (optional)"></div>${nav("Next")}`;
  if(o.step===4){const tid=obPlace(),T=TIER[tid],f=(S.bac||S.sel)?obFirstTab():null,kg=+o.kg,pc=parsePace(o.pace),hold=adHoldTxt(T.name),was=S.tier&&TIER[S.tier.id],keep=obKeep();let adv="";
    if(f){const jump=kg>0?(f.t.kg-kg)/kg:null;adv=kg>0&&jump>0.25?` Its first TAB is <b>${f.t.kg} kg</b>, a big step from what you carry now, so work up through the pathway first.`:!(kg>0)?` Its first TAB is ${f.t.kg} kg: get there through the Foundation tier first.`:""}
    body=`<div class="eyebrow">All set</div><h2 id="obTitle">Your starting point</h2>
      <div class="rung cur"><span class="rn">${rung(tid)+1}</span><span><b>${esc(T.name)}</b><small>${esc(T.sub)} · ${T.weeks} weeks, ending with a test: ${esc(T.test.title)}</small></span></div>
      <p>${esc(T.goal)}</p>
      ${hold?`<p class="warn">${hold}</p>`:f?`<p><b>${esc(f.ph.name)}</b> starts ${fmtDY(f.start)} on your Selection plan.${adv}</p>`:""}${pc?`<p class="muted">Route times and the TAB recorder will use ${mmss(pc*60)} min/mile.</p>`:""}
      <p class="muted" style="font-size:var(--t3)">Open <b>Today</b> each day: it shows one clear next step. Your tiers are under Plan → Pathway.</p>
      <div class="obhealth" id="obLimits"><b>Three things to know first</b><ul><li><b>Your log is only on this phone.</b> Save a backup now and then in Settings, or it's gone if you lose the phone.</li><li><b>The TAB recorder stops if the phone locks.</b> Leave Bergen open while you record. Its battery screen saves power.</li><li><b>Bergen can't send reminders while it's closed.</b> For daily alerts, add your plan to your calendar in Settings.</li></ul></div>
      ${was?`<p class="warn">You're in <b>${esc(was.name)}, week ${tierWeek()} of ${was.weeks}</b>. ${keep?"Keep your place, or start":"This course doesn't use that tier, so you'd start"} ${esc(T.name)} from week 1, which clears the ticks in your current tier. TABs you've logged and tests you've passed stay either way.</p>`:""}
      <div class="obnav"><button class="btn" data-ob="back">Back</button><button class="btn solid" data-ob="${keep?"keep":"done"}">${keep?"Keep my place":was?`Start ${esc(T.name)}`:"Start training"}</button></div>
      ${keep?`<button class="btn" data-ob="done" style="justify-self:center">Start ${esc(T.name)} from week 1</button>`:`<button class="btn" data-ob="tour" style="justify-self:center">Start and show me around the app</button>`}`}
  $("#obSheet").innerHTML=dots+body;$("#obSheet").scrollTop=0;const h=$("#obTitle");h.tabIndex=-1;h.focus({preventScroll:true})
}
function obApply(){const was=obDates(ob.goal)==="uksf"?S.bac+S.sel!==(ob.bac||"")+(ob.sel||""):S.cprep.date!==(ob.cpd||"");if(was)planMoved();delete S.past.last;S.bac=ob.bac||"";S.sel=ob.sel||"";if(+ob.bw>0)S.bw=ob.bw;if(ob.kg!==""){store.set("startKg",+ob.kg||0);if(+ob.kg>0&&!store.get("lastKg",""))store.set("lastKg",String(ob.kg))}
  const pc=parsePace(ob.pace);if(pc){store.set("startPace",ob.pace);S.pace=String(Math.round(pc));store.set("lastCut",store.get("lastCut","")||mmss(pc*60))}
  store.set("goal",ob.goal);store.set("exp",+ob.exp);if(obDates(ob.goal)==="course"){S.cprep.c=PATHS[ob.goal].cp;S.cprep.date=ob.cpd||"";S.cprep.pinned=false}save();$("#bacDate").value=S.bac;$("#selDate").value=S.sel;$("#bw").value=S.bw;renderAll()}
function obAction(a){
  if(a==="skip"){obClose();return}
  if(a==="back"){ob.step=ob.step===3&&!obDates(ob.goal)?1:Math.max(1,ob.step-1);ob.msg="";obRender();return}
  if(a==="next"&&ob.step===0){store.set("agreed",{v:TERMS_V,d:isoLocal(today())});if(ob.only){obClose();return}}
  if(a==="next"){if(ob.step===1&&!ob.goal){ob.msg="Pick one to continue.";obRender();return}
    const td=isoLocal(today()),old=ob.step===2&&(ob.goal==="selection"?[["BACs",ob.bac],["Selection",ob.sel]]:[["course",ob.cpd]]).filter(x=>x[1]&&x[1]<td);
    if(old&&old.length&&!(old[0][0]==="BACs"&&ob.sel>=td)){ob.msg=`Your ${old[0][0]} date, ${fmtDY(parseD(old[0][1]))}, has passed. ${ob.goal==="selection"?"Change it, or clear it.":"Change it, or leave it blank until you have a new one."}`;obRender();return}
    if(ob.step===2&&ob.goal==="selection"&&!ob.bac&&!ob.sel){ob.msg="Add your BACs or Selection date to build the plan, or go back and pick another goal.";obRender();return}
    ob.msg="";ob.step+=ob.step===1&&!obDates(ob.goal)?2:1;if(ob.step===4)obApply();obRender();return}
  if(a==="tour"){obAction(obKeep()?"keep":"done");tourStart();return}
  if(a==="keep"){obApply();if(SPEC.has(ob.goal))S.tier.spec=ob.goal;save();obClose();location.hash="#today";show();renderToday()}
  if(a==="done"){obApply();const tid=obPlace();if(S.tier){S.past.days=[...trainedDays()];S.tier.done={}}setTier(tid,{unlocked:rung(tid),spec:SPEC.has(ob.goal)?ob.goal:"ranger"});obClose();location.hash="#today";show();renderToday()}
}
/* Everyone reads the health warning and terms once, before training. The Emergency and legal screens are never blocked by it, and it never covers a tab being recorded. */
const TERMS_V=1,HEALTH=["have a heart, lung or blood pressure condition, or diabetes","get chest pain, dizziness or blackouts","have a back, joint or bone injury, or have had a stress fracture","are pregnant, or gave birth in the last 6 months","take medicine that affects your heart, balance or how you handle heat","haven't exercised regularly in the last 3 months"];
const agreedOK=()=>(store.get("agreed",null)||{}).v>=TERMS_V;
function obGate(){const v=(location.hash||"#today").slice(1);if(ob||tourI>=0||v==="sos"||v==="legal")return;
  const isNew=!S.bac&&!S.sel&&!S.tier&&!store.get("onboarded",0);if(isNew&&!agreedOK()){obOpen();return}
  if(!agreedOK()&&!trk){obOpen();ob.only=true;obRender();return}
  if(isNew){obOpen();ob.step=1;obRender()}}
setTimeout(obGate,400);window.addEventListener("hashchange",()=>setTimeout(obGate,50));

/* ---------- Today: weekly ring, streak and one next action ---------- */
function weekRing(ph,wk){const sc=weekSched(ph,wk,S.opt),pl=sc.map((d,i)=>i).filter(i=>!(sc[i][0].length===1&&sc[i][0][0]==="rest"));return {done:pl.filter(i=>S.done[`${ph.id}:${wk}:${S.opt}:${i}`]).length,n:pl.length}}
function streakDays(){let n=0;const t=today();for(let k=0;k<200;k++){const d=addD(t,-k),loc=blockWeekOn(d);if(!loc)break;const ph=BYID[loc.id],di=(d.getDay()+6)%7,day=weekSched(ph,loc.week,S.opt)[di];
  if(day[0].length===1&&day[0][0]==="rest")continue;if(S.done[`${ph.id}:${loc.week}:${S.opt}:${di}`])n++;else if(/[bh]/.test(S.daydone[isoLocal(d)]||""))continue;else if(k===0)continue;else break}return n}
function heroStats(ph,wk){const r=weekRing(ph,wk),st=streakDays(),C=2*Math.PI*24,f=r.n?r.done/r.n:0;
  return `<div class="hstats"><div class="hring"><svg viewBox="0 0 60 60" role="img" aria-label="${r.done} of ${r.n} training days done this week"><circle cx="30" cy="30" r="24" fill="none" stroke="rgba(255,255,255,.22)" stroke-width="6"/><circle cx="30" cy="30" r="24" fill="none" stroke="var(--ring)" stroke-width="6" stroke-linecap="round" stroke-dasharray="${(C*f).toFixed(1)} ${C.toFixed(1)}" transform="rotate(-90 30 30)"/></svg><span><b>${r.done}/${r.n}</b><small>this week</small></span></div>
    <div class="hstreak"><b>${st}</b><small>${st===1?"session":"sessions"} in a row</small></div></div>`}
function nextAction(ph,wk,di,live){
  if(rhOn()){const r=rhToday();return {t:r.ask||r.fin||r.base?r.t:`Rehab: ${r.t}`,s:r.s,href:"#rehab",ic:"i-recovery",calm:!!r.rest}}
  const pn=!live&&planOn(today());
  if(pn&&pn.kind==="cp"){const d=dayPlanFor(today()),x=d.x,dn=S.cprep.done[d.dk];return x.r||dn?{t:x.r?"Rest day: recover well":"Done for today. Good work.",s:x.x[0]&&x.r?x.x[0]:"Stretch, eat and get to bed early.",href:"#recovery",ic:"i-recovery",calm:true}:{t:x.t,s:x.x[0]||d.title,...(adCpTab(x)?{href:"#track",attr:`data-trk="cp:${d.dk}"`,ic:"i-track"}:{href:"#plan",attr:`data-plango="cp:${d.w}"`,ic:"i-plan"})}}
  if(!live&&S.tier&&TIER[S.tier.id])return tierToday();
  if(!live)return !S.bac&&!S.sel||adHold()?{t:"Choose your course",s:"Your goal, dates and starting load. About a minute.",attr:"data-onboard",ic:"i-cog"}:null;
  const t=today(),td=isoLocal(t),day=weekSched(ph,wk,S.opt)[di],rest=day[0].length===1&&day[0][0]==="rest",dk=`${ph.id}:${wk}:${S.opt}:${di}`;
  if(!S.ready[td]&&new Date().getHours()<12)return {t:"Do your morning check",s:"30 seconds: push, hold or back off today",href:"#ready",ic:"i-heart"};
  if(!rest&&!S.done[dk]){const tab=day[0].find(k=>k.startsWith("tab")&&ph.tabs[k]&&ph.tabs[k].weeks[wk-1]);
    if(tab){const x=tabFor(ph,tab,wk-1);return {t:`Start ${ph.tabs[tab].title}`,s:`${x.kg} kg, ${x.mi==="max"?"max distance":x.mi+" miles"}, ${paceText(x)}`,href:"#track",attr:`data-trk="${ph.id}:${wk}:${tab}"`,ic:"i-track"}}
    const s=sessInfo(day[0][0],ph,wk-1);return {t:`Start ${s.title}${day[0].length>1?` ${day[1]==="or"?"or":"+"} ${sessInfo(day[0][1],ph,wk-1).title}`:""}`,s:s.sub,attr:`data-today="${day[0][0]}" data-ph="${ph.id}" data-wk="${wk}"`,ic:"i-plan"}}
  if(di>=5&&!S.checkin[isoLocal(monday(t))])return {t:"Do this week's check-in",s:"Two minutes on sleep, soreness, feet and bodyweight",href:"#progress",ic:"i-progress"};
  if(S.done[dk]&&day[0].some(k=>k.startsWith("tab"))&&!S.feet.some(e=>e.date===td))return {t:"Log your feet",s:"Boots, socks and any hot spots from today's TAB",href:"#feet",ic:"i-foot"};
  const nd=addD(t,1),nl=blockWeekOn(nd);let nx="rest";if(nl){const p2=BYID[nl.id],d2=weekSched(p2,nl.week,S.opt)[(nd.getDay()+6)%7];nx=d2[0].map(k=>sessInfo(k,p2,nl.week-1).title).join(d2[1]==="or"?" or ":" + ")}
  return {t:rest?"Rest day: recover well":"Done for today. Good work.",s:`Tomorrow: ${nx}. Tap for recovery tips.`,href:"#recovery",ic:"i-recovery",calm:true};
}
function nextActionHTML(ph,wk,di,live){const pt=postState();if(!rhOn()&&!planOn(today())&&(S.past.last||pt&&pt.k!=="tier"))return "";
  const a=!ph&&!S.tier&&!planOn(today())&&!rhOn()&&!live?{t:"Choose your course",s:"Your goal, dates and starting load. About a minute.",attr:"data-onboard",ic:"i-cog"}:ph||(!live&&(S.tier||planOn(today())))||rhOn()?nextAction(ph,wk,di,live):null;if(!a)return "";const inner=`<svg aria-hidden="true"><use href="#${a.ic}"/></svg><span><small>${a.calm?"Today":"Next"}</small><b>${esc(a.t)}</b><em>${esc(a.s)}</em></span><span class="go" aria-hidden="true">›</span>`;
  return a.href?`<a class="nextact${a.calm?" calm":""}" href="${a.href}" ${a.attr||""}>${inner}</a>`:`<button class="nextact${a.calm?" calm":""}" ${a.attr||""}>${inner}</button>`}

/* ---------- tab recorder: glove mode and spoken updates ---------- */
const spk=m=>{const s=Math.round(m*60),mm=Math.floor(s/60),ss=s%60;return mm?`${mm} minute${mm===1?"":"s"}${ss?` ${ss}`:""}`:`${ss} second${ss===1?"":"s"}`};
function say(txt){try{if(!("speechSynthesis" in window))return;const u=new SpeechSynthesisUtterance(txt);u.lang="en-GB";u.rate=1;const v=speechSynthesis.getVoices().find(x=>x.lang==="en-GB");if(v)u.voice=v;speechSynthesis.cancel();speechSynthesis.speak(u)}catch(e){}}
const spkT=ms=>{const s=Math.round(ms/1000),h=Math.floor(s/3600),m=Math.floor(s%3600/60),x=s%60;return h?`${h} hour${h>1?"s":""}${m?` ${m} minute${m>1?"s":""}`:""}`:`${m} minute${m===1?"":"s"}${x?` ${x} second${x===1?"":"s"}`:""}`};
const uOne=()=>isKm()?"kilometre":"mile";
const spkMi=mi=>{const w=Math.floor(mi),h=mi-w>=.5;return w?`${w}${h?" and a half":""} mile${w>1||h?"s":""}`:"Half a mile"};
/* the mile split, when updates are every mile */
function splitMsg(){if(!trk||!trk.voice||store.get("voiceEvery",UNIT)!=="mi")return "";const sp=trk.splits,n=sp.length,el=sp[n-1],split=(el-(n>1?sp[n-2]:0))/60000,avg=el/60000/n;let msg=`Mile ${n}. Split ${spk(split)}. Average ${spk(uPace(avg))} a ${uOne()}.`;
  const tg=trk.target;if(tg&&tg.pace){const diff=n*tg.pace-el/60000;msg+=` ${spk(Math.abs(diff))} ${diff>=0?"ahead of":"behind"} target.`;trk.vDiffSaid=1}
  if(trk.cut&&avg>trk.cut)msg+=" Slower than cut-off.";return msg}
/* everything else that's spoken during a tab: half-mile or km updates, drifting behind target, halfway, last mile */
function voiceCues(q){if(!trk)return;if(!trk.voice){return}
  q.unshift(...nvTake());
  const u=store.get("voiceEvery",UNIT),el=trkElapsed(),mi=trk.dist/M_PER_MI,tg=trk.target,avg=mi>0?el/60000/mi:0;trk.vDiffSaid=trk.vDiffSaid&&q.length?1:0;
  if(u!=="mi"){const step=u==="km"?1000:M_PER_MI/2,n=Math.floor(trk.dist/step);if(n>(trk.vn||0)){trk.vn=n;let m=`${u==="km"?`${n} kilometre${n>1?"s":""}`:spkMi(n/2)}. ${u==="km"&&(trk.splitsK||[]).length===n?`Split ${spk((trk.splitsK[n-1]-(trk.splitsK[n-2]||0))/60000)}. `:""}Time ${spkT(el)}. Average ${spk(uPace(avg))} a ${uOne()}.`;
    if(tg&&tg.pace){const diff=mi*tg.pace-el/60000;m+=` ${spk(Math.abs(diff))} ${diff>=0?"ahead of":"behind"} target.`;trk.vDiffSaid=1}q.unshift(m)}}
  if(tg&&tg.pace&&mi>0.25){const diff=mi*tg.pace-el/60000,behind=Math.floor(-diff),prev=trk.vBehind||0;
    if(behind>=1&&behind>prev){trk.vBehind=behind;if(!trk.vDiffSaid){let m=`You've dropped ${behind} minute${behind>1?"s":""} behind target.`;
      if(tg.mi&&tg.mi-mi>0.5){const need=(tg.mi*tg.pace-el/60000)/(tg.mi-mi);m+=need>0?` To finish on target, hold ${spk(uPace(need))} a ${uOne()} for the rest.`:""}q.push(m)}
      try{navigator.vibrate&&navigator.vibrate([200,100,200])}catch(e){}}
    else if(diff>=0&&prev>0){trk.vBehind=0;q.push("Back on target pace.")}}
  if(tg&&tg.mi){const mk=(k,ok,m)=>{if(ok&&!trk[k]){trk[k]=1;q.push(m)}};
    mk("vHalf",tg.mi>=2&&mi>=tg.mi/2&&mi<tg.mi-0.2,`Halfway. ${spkT(el)} so far. At this pace you'll finish in ${spkT(avg*tg.mi*60000)}.`);
    mk("vLast",tg.mi>=3&&mi>=tg.mi-(isKm()?1/M2K:1)&&mi<tg.mi,`One ${uOne()} to go.`);
    mk("vDone",mi>=tg.mi,`That's ${isKm()?`${uConv(String(tg.mi),true)} kilometres`:`${tg.mi} miles`} in ${spkT(el)}. Finish and save when you're ready.`)}
  if(q.length)say(q.join(" "))}
function voiceSample(){return `${store.get("voiceEvery",UNIT)==="km"?`3 kilometres. Split ${spk(9.25)}`:`Mile 3. Split ${spk(14.75)}`}. Average ${spk(uPace(15.1))} a ${uOne()}. 20 seconds behind target. Halfway. 45 minutes so far.`}
document.addEventListener("keydown",e=>{if(e.target.id==="moreQ"&&e.key==="Enter"){const q=searchKey(e.target.value.trim()),vis=[...document.querySelectorAll("#moreMenu a[data-more]")].filter(x=>!x.hidden),a=vis.find(x=>searchKey(x.querySelector("span").firstChild.textContent).includes(q))||vis[0];if(a){e.preventDefault();const h=a.getAttribute("href");if(h[0]==="#")location.hash=h;else location.href=h}}});

/* ---------- option rows that swipe sideways on a phone ---------- */
/* Every .filters row gets an arrow at each end while it has more options than fit. The rows are redrawn often, so this follows page changes. */
const fSeen=new WeakMap();let fTick=0;
function filterArrows(){fTick=0;document.querySelectorAll(".filters").forEach(f=>{let w=f.parentElement;
  if(!w.classList.contains("fwrap")){w=document.createElement("div");w.className="fwrap";w.style.margin=f.style.margin||f.style.marginTop&&"0 0 14px";f.before(w);
    const mk=(c,l)=>{const b=document.createElement("button");b.type="button";b.className="farrow "+c;b.hidden=true;b.setAttribute("aria-label",l);b.onclick=()=>f.scrollBy({left:(c==="l"?-1:1)*f.clientWidth*.75,behavior:matchMedia("(prefers-reduced-motion:reduce)").matches?"auto":"smooth"});return b};
    w.append(mk("l","Show earlier options"),f,mk("r","Show more options"));f.addEventListener("scroll",filterSoon,{passive:true})}
  if(!f.clientWidth)return;const [l,r]=w.querySelectorAll(".farrow");const more=f.scrollWidth>w.clientWidth+1; /* against the full width: hiding the arrows to measure would lose the scroll position */
  if(l.hidden===more)l.hidden=r.hidden=!more;if(!more)return;
  const on=f.querySelector("[aria-pressed=true]");
  if(on&&fSeen.get(f)!==on){fSeen.set(f,on);const a=on.getBoundingClientRect(),b=f.getBoundingClientRect();if(a.left<b.left||a.right>b.right)f.scrollLeft+=a.left-b.left-(b.width-a.width)/2}
  l.setAttribute("aria-disabled",f.scrollLeft<=1);r.setAttribute("aria-disabled",f.scrollLeft+f.clientWidth>=f.scrollWidth-1)})}
function filterSoon(){if(!fTick)fTick=requestAnimationFrame(filterArrows)}
new MutationObserver(ms=>{if(ms.some(m=>!(m.target.classList&&m.target.classList.contains("farrow"))))filterSoon()}).observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:["hidden"]});
addEventListener("resize",filterSoon);document.fonts&&document.fonts.ready.then(filterSoon);filterSoon();

/* ================= round 5: tabbing pathway (Foundation → Intermediate → Patrol → Specialist) ================= */
/* Weeks list each tab as [miles, kg, pace min/mile, what]. The last week ends with the tier's test tab. */
const ARMY_RANGER="https://www.army.mod.uk/learn-and-explore/about-the-army/corps-regiments-and-units/the-ranger-regiment/";
const SRC={
 mod19:["MOD: P Company assessment, 2019","https://assets.publishing.service.gov.uk/media/5e5d161bd3bf7f06f2e9541c/Information_regarding_a_full_breakdown_of_the_assessment_criteria_and_pass_mark_for_the_Parachute_Regiment___2019_11940_05_02.pdf"],
 fnP:["Forces News, Sep 2026","https://www.forcesnews.com/news/ten-mile-march-seven-tests-and-fight-best-friend-what-it-took-pass-p-company"],
 fnXmas:["Forces News: recruits and All Arms pass P Company","https://www.forcesnews.com/services/army/christmas-comes-early-latest-recruits-pass-p-company"],
 para:["Army Jobs: Paratrooper","https://jobs.army.mod.uk/roles/infantry/paratrooper"],
 bcInf:["Boot Camp & Military Fitness Institute: infantry training","https://bootcampmilitaryfitnessinstitute.com/military-training/armed-forces-of-the-united-kingdom/british-army-phase-2-specialist-phase-3-career-training/infantry-phase-2-3-training/"],
 wikiP:["Wikipedia: P Company","https://en.wikipedia.org/wiki/P_Company"],
 rmTrain:["Royal Navy: Commando training","https://www.royalnavy.mod.uk/careers/royal-marines/joining-process/commando-initial-training"],
 rmCpc:["Royal Navy: Candidate Preparation Course","https://www.royalnavy.mod.uk/careers/royal-marines/joining-process/commando-royal-marine-candidate-preparation-course"],
 rmPjft:["Royal Navy: joining fitness figures (officer page)","https://www.royalnavy.mod.uk/careers/royal-marines/joining-process/pre-joining-fitness-test-plus-royal-marine-officer"],
 rm30:["Royal Navy: the 30 miler, 2024","https://www.royalnavy.mod.uk/news/2024/july/05/20240705-new-marines-receive-green-berets-from-first-sea-lord-after-he-joined-them-on-commando-test"],
 bcRm:["Boot Camp & Military Fitness Institute: RM training","https://bootcampmilitaryfitnessinstitute.com/military-training/armed-forces-of-the-united-kingdom/royal-marines-initial-training/"],
 aacc:["Royal Navy: All Arms Commando Course","https://www.royalnavy.mod.uk/international-defence-training/onsite-courses/royal-marines/all-arms-commando"],
 bcAacc:["Boot Camp & Military Fitness Institute: AACC","https://bootcampmilitaryfitnessinstitute.com/elite-special-forces/uk-elite-special-forces/aacc-all-arms-commando-course-overview/"],
 pfData:["ParaData (Airborne Assault Museum): Pathfinder Platoon","https://paradata.org.uk/content/4634768-pathfinder-platoon"],
 pfBc:["Boot Camp & Military Fitness Institute: The Pathfinder Platoon, 2016","https://bootcampmilitaryfitnessinstitute.com/elite-special-forces/uk-elite-special-forces/the-pathfinder-platoon/"],
 pfElite:["Elite UK Forces: Pathfinder Platoon","https://www.eliteukforces.info/parachute-regiment/pathfinder-platoon/"],
 pfJobs24:["Army Jobs answer, 2024","https://ask.jobs.army.mod.uk/discussions/is-it-realistic-to-aspire-to-join-the-pathfinders-if-i-m-not-a-paratrooper"],
 pfJobs22:["Army Jobs answer, 2022","https://ask.jobs.army.mod.uk/discussions/is-it-possible-to-join-the-pathfinders-right-after-passing-out"],
 bcSf:["Boot Camp & Military Fitness Institute: UKSF selection","https://bootcampmilitaryfitnessinstitute.com/elite-special-forces/uk-elite-special-forces/uk-special-forces-selection/"],
 sfElite:["Elite UK Forces: SAS selection","https://eliteukforces.info/special-air-service/sas-selection"],
 sasR:["Army Jobs: SAS Reserve","https://jobs.army.mod.uk/roles/infantry/sas-reserve/?role=res"],
 pData:["ParaData (Airborne Assault Museum): P Company Test Week","https://paradata.org.uk/content/4663772-p-company-test-week"],
 solP:["Soldier magazine, Jan 2026","https://soldier.army.mod.uk/media/ltknskcq/soldier-mag-jan-26-edition.pdf"],
 ranger:["British Army: The Ranger Regiment",ARMY_RANGER],
 fnR:["Forces News: Ranger selection, 2021","https://www.forcesnews.com/news/exclusive-ranger-regiment-selection-process-tackling-special-forces-roles"],
 sca:["The Tactical Athlete: SCA events","https://www.thetacticalathlete.co.uk/the-new-soldier-conditioning-assessment-for-the-british-army"]};
const TIERS=[
 {id:"foundation",name:"Foundation",sub:"Start TAB'ing",weeks:6,
  goal:"Walk with a light bergen, get your boots, feet and packing sorted, and build the habit of a TAB every week.",
  plan:[[[3,8,"17:00","Flat, steady"]],[[4,8,"16:30","Flat"]],[[4,10,"16:30","Include a hill"]],[[3,8,"16:30","Easy week"]],
   [[4,12,"15:30","Flat"]],[]],
  skills:["Boots broken in, socks tested, feet taped where you rub (TAB'ing tips, Foot log)","Bergen fitted and packed with the heavy kit close to your back","A steady walking pace without running","A TAB every week, ending with the 4-mile test","The three Army entry tests at the infantry pass mark (see Army fitness scores below)"],
  test:{mi:4,kg:12,min:60,title:"4 miles with 12 kg in under 1 hour",how:"Flat or rolling ground, walking pace only, water on top of the 12 kg.",basis:"Bergen's own entry standard: 15 minutes a mile with a light load, the pace you need before loads go up."}},
 {id:"intermediate",name:"Intermediate",sub:"Regular TABs, heavier loads",weeks:8,
  goal:"TAB regularly against a set pace while the weight rises steadily from 12 to 20 kg, including hills.",
  plan:[[[6,12,"16:00","Rolling"]],[[8,12,"16:30","Hills"]],[[8,14,"16:00","Rolling"]],[[4,12,"15:30","Easy week"]],
   [[8,16,"15:30","Flat"]],[[8,18,"16:00","Hills"]],[[6,20,"15:00","Flat"]],[]],
  skills:["Hold 15:00 min/mile with 20 kg","Shuffle short stretches on the flat to stay on pace","Admin at a halt in under 5 minutes: drink, eat, feet","Read the ground ahead and pace hills","The basic training march, then trained soldier strength and speed (see Army fitness scores below)"],
  test:{mi:8,kg:20,min:120,title:"8 miles with 20 kg in under 2 hours",how:"Mixed ground, as a steady group pace if you can. Weight excludes water.",basis:"Modelled on the Army's old Combat Fitness Test: 8 miles in 2 hours with 15–25 kg depending on role.",src:[["Forces News, 2019","https://www.forcesnews.com/services/army/all-you-need-know-about-british-armys-fitness-standards"]]}},
 {id:"patrol",name:"Patrol",sub:"Cambrian Patrol",weeks:12,
  goal:"Longer TABs on the hill with navigation, back-to-back days and time in the dark, carrying a patrol load.",
  plan:[[[8,20,"15:30","Rolling"]],[[10,20,"17:00","Hills, navigate it yourself"]],[[10,22,"17:30","Hills and navigation"]],[[8,18,"16:30","Easy week"]],
   [[12,22,"18:00","Hills and navigation, finish in the dark"]],[[8,22,"17:00","Hills, Saturday"],[6,20,"17:00","Back-to-back, Sunday"]],[[14,22,"18:00","Hills, start before dawn"]],[[8,18,"16:30","Easy week"]],
   [[10,22,"17:30","Hills, Saturday"],[8,22,"17:30","Back-to-back, Sunday"]],[[12,25,"18:30","Hills: day one of the test, at patrol weight and an easy pace"]],[[6,18,"16:30","Easy week before the test"]],[]],
  skills:["Navigate by map and compass on the hill, by day and night","Back-to-back days with sore feet and little sleep","Patrol admin: hide routine, kit checks, eating on the move","Team pace: the patrol moves at the speed of its slowest member"],
  test:{mi:12,kg:25,min:240,title:"12 miles of hill with 25 kg in under 4 hours, then 8 miles the next morning",how:"Navigate it yourself. Tick the second day below when you've done it too.",basis:"Bergen's own standard, built from the course itself: Cambrian Patrol is up to about 40 miles over about 48 hours in patrols of eight, carrying kit and rifle of about 25 kg.",src:[["Forces News, 2026","https://www.forcesnews.com/services/army/more-patrols-more-phases-more-pressure-ex-cambrian-patrol-kicks-bigger-ever"],["Soldier magazine, Nov 2025","https://soldier.army.mod.uk/issues/november-2025/update/cambrian-patrol"]]}},
 {id:"ranger",name:"Specialist: Ranger",sub:"Ranger Qualification Course",weeks:10,track:"specialist",
  goal:"Speed marches in webbing and a daysack, plus heavy bergen marches, to the published Ranger course standards.",
  plan:[[[8,22,"15:30","Bergen, mixed ground"]],[[2,18,"10:00","Speed march, webbing and daysack"]],[[9.3,22,"15:00","15 km, bergen"]],[[2,15,"10:30","Easy week, speed march"]],
   [[9.3,24,"15:00","15 km, bergen"]],[[3,18,"11:00","Speed march"],[9.3,25,"14:15","15 km rehearsal: 3-minute stops at miles 3 and 6"]],[[2,18,"8:45","Speed march"],[12,25,"15:00","12 miles: aim for under 3 hours"]],[[8,20,"15:30","Easy week, bergen"]],
   [[2,18,"9:00","Speed march"],[6,25,"13:40","Test pace over a shorter distance"]],[]],
  skills:["2 miles (3.2 km) with 18.2 kg webbing and daysack in under 18 minutes","3 miles (4.8 km) with 18.2 kg in under 33 minutes","12 miles (19.3 km) with a 25 kg bergen in under 3 hours","Rope hangs: 25 seconds with arms only, 15 seconds with 30 kg using legs","Level 7 on every part of the Soldier Conditioning Assessment"],
  test:{mi:9.3,kg:25,min:135,title:"15 km with 25 kg in under 2 hours 15",how:"Weight excludes water. Take 3-minute stops at miles 3 and 6, as the course does. The clock includes them, so you need about 13:40 a mile while you're moving.",basis:"The published day-one standard of the Ranger Qualification Course (Initial Assessment). Failing it on the course means a return to unit. The skills list above is the full course standard.",src:[["British Army: The Ranger Regiment","https://www.army.mod.uk/learn-and-explore/about-the-army/corps-regiments-and-units/the-ranger-regiment/"]]}},
 {id:"sta",name:"Specialist: STA patrols",sub:"STA Patrols Course",weeks:10,track:"specialist",
  goal:"Long navigation days on the hill, often alone, with a heavy bergen and the endurance to repeat them.",
  plan:[[[8,20,"18:00","Hill navigation, on your own"]],[[10,20,"18:00","Hill navigation"]],[[10,22,"18:00","Hill navigation"]],[[7,20,"17:30","Easy week"]],
   [[12.5,22,"18:00","20 km hill navigation"]],[[13.7,22,"19:00","22 km hill navigation"]],[[10,22,"17:30","Hills, Saturday"],[7,22,"17:30","Back-to-back, Sunday"]],[[8,20,"17:30","Easy week"]],
   [[10,20,"14:30","Best effort"]],[]],
  skills:["Navigate 20 km or more of open hill alone with accurate timings","A 10-mile best effort with about 20 kg","Recover overnight and go again the next day","Observation and patience: practise staying still and alert (Mental skills)"],
  test:{mi:13.7,kg:22,min:270,title:"22 km of hill navigation with 22 kg in about 4½ hours",how:"On your own, on open hill, visiting checkpoints you've planned on the map.",basis:"The Army doesn't publish STA patrol standards. The Patrols Course (18 weeks, any cap badge, run by 4/73 Special Observation Post Battery) starts with an endurance and navigation module. These figures come from one first-hand account of 2012–14 courses, so treat them as a guide, not the standard.",src:[["Army Jobs answer, 2020","https://ask.jobs.army.mod.uk/discussions/what-route-would-i-need-to-take-to-become-a-sta-patrols-special-observer"],["Boot Camp & Military Fitness Institute","https://bootcampmilitaryfitnessinstitute.com/elite-special-forces/uk-elite-special-forces/473-sphinx-special-observation-post-battery-royal-artillery/"]]}},
 {id:"para",name:"Specialist: Parachute Regiment recruit",sub:"Parachute Regiment recruit course",weeks:10,track:"specialist",
  goal:"Arrive at Catterick a strong runner who already moves well under the 35 lb (16 kg) P Company weight. The recruit course builds you up to the full distances.",
  plan:[[[4,10,"13:30","Fast TAB"]],[[6,10,"15:00","Long TAB"]],[[4,12,"13:15","Fast TAB"]],[[3,10,"14:00","Easy week"]],
   [[6,12,"14:45","Long TAB"]],[[5,14,"12:45","Fast TAB"]],[[7,14,"14:30","Long TAB, rolling ground"]],[[4,12,"13:30","Easy week"]],
   [[5,16,"12:20","Test pace over a shorter distance"]],[]],
  skills:["2 km run in 8:25 or less (the published entry standard; aim to be well inside it)","Mid-thigh pull 76 kg and medicine ball throw 3.1 m (published entry standards)","6 miles with 16 kg in under 75 minutes","Log and stretcher race strength: heavy carries at a jog","Comfortable at height, for the trainasium"],
  test:{mi:6,kg:16,min:75,title:"6 miles with 16 kg in under 75 minutes",how:"A 35 lb (16 kg) bergen plus water, on mixed ground.",basis:"Bergen's own test for the start of recruit training: the P Company bergen weight over a shorter distance and at a slower pace. You don't need the 10-miler on day one, because P Company comes late in the course.",src:[SRC.para,SRC.fnP]}},
 {id:"pcoy",name:"Specialist: All Arms P Company",sub:"All Arms Pre-Parachute Selection (AAPPS)",weeks:10,track:"specialist",
  goal:"A fast 10-miler with 35 lb, a 20-mile march, and the strength for the team log and stretcher races.",
  plan:[[[8,14,"14:30","Long TAB"]],[[6,14,"12:15","Fast TAB"]],[[10,14,"14:00","Long TAB"]],[[5,14,"12:30","Easy week"]],
   [[12,14,"14:00","Long TAB"]],[[6,16,"11:30","Fast TAB"],[8,16,"14:00","Long TAB"]],[[16,16,"14:00","Long TAB. The 16-week course plan takes you on to 20 miles"]],[[6,14,"12:30","Easy week"]],
   [[8,16,"11:00","Fast TAB at 10-miler pace"]],[]],
  skills:["10 miles with a 35 lb (16 kg) bergen, water and a weapon in 1:50 (2:00 for Reserves)","20 miles with 16 kg in 4:30, but aim for 4:00 (Regulars only)","2-miler with 16 kg, a weapon and helmet in 18 minutes (19 for Reserves)","Log race (1.9 miles, aim for under 20 minutes) and stretcher race (5 miles, aim for under 50 minutes) as a team","Steeplechase in 19 minutes (20 for Reserves), the trainasium at height, and 1 minute of milling"],
  test:{mi:10,kg:16,min:110,title:"10 miles with 16 kg in under 1 hour 50",how:"A 35 lb (16 kg) bergen plus water, on mixed ground. Carry something rifle-weight in your hands if you can.",basis:"The P Company 10-miler. The 1:50 time comes from a 2019 MOD answer and Forces News; the 35 lb load from Forces News. Reserves have 2 hours. The MOD doesn't publish the scoring or pass marks for the whole week.",src:[["MOD: P Company assessment, 2019","https://assets.publishing.service.gov.uk/media/5e5d161bd3bf7f06f2e9541c/Information_regarding_a_full_breakdown_of_the_assessment_criteria_and_pass_mark_for_the_Parachute_Regiment___2019_11940_05_02.pdf"],["Forces News, Sep 2026","https://www.forcesnews.com/news/ten-mile-march-seven-tests-and-fight-best-friend-what-it-took-pass-p-company"]]}},
 {id:"pf",name:"Specialist: Pathfinders",sub:"Pathfinder Selection Cadre",weeks:10,track:"specialist",
  goal:"Fast speed marches with a P Company bergen, then long navigation days on the hill that you can repeat the next morning.",
  plan:[[[10,18,"17:30","Hill navigation"]],[[8,16,"12:30","Speed march"]],[[12,18,"18:00","Hill navigation"]],[[6,16,"13:00","Easy week, speed march"]],
   [[12,20,"18:00","Hill navigation, on your own"]],[[10,16,"11:00","10-mile speed march: aim for 1:50"],[8,20,"18:00","Hill navigation"]],[[14,20,"18:00","Hills, Saturday"],[8,20,"17:00","Back-to-back, Sunday"]],[[8,18,"17:00","Easy week"]],
   [[14,22,"18:30","Hill navigation, on your own"]],[]],
  skills:["10 miles with a 35 lb (16 kg) bergen in 1:50, the P Company standard","2 miles with 16 kg in 18 minutes, the P Company 2-miler","Navigate 26 km (16 miles) of open hill with accurate timings","Go again the next morning on sore feet and little sleep","Patrol skills: observation, concealment, radio procedure and quick, clear orders"],
  test:{mi:16,kg:22,min:300,title:"16 miles (26 km) of hill with 22 kg in under 5 hours",how:"Navigate it yourself on open hill, visiting checkpoints you've planned on the map. Weight excludes water. Don't do it in hot weather: read Heat illness under SOS first.",basis:"Bergen's own standard. The Army doesn't publish a pass standard for the Pathfinder Selection Cadre. The distance is the first test march of the hills week in an unofficial 2016 account; that account gives no weight or time, so the 22 kg and 5 hours are Bergen's and passing this doesn't mean you'd pass the cadre.",src:[SRC.pfBc,SRC.pfData]}},
 {id:"rm",name:"Specialist: Royal Marines",sub:"Royal Marines recruit training",weeks:10,track:"specialist",
  goal:"Arrive at Lympstone able to hit the week-2 fitness standards and move fast in boots over rough, wet ground with a light load.",
  plan:[[[4,8,"13:00","Steady, webbing-weight load"]],[[6,8,"15:00","Rolling ground"]],[[4,9.6,"12:30","Fast"]],[[3,8,"13:00","Easy week"]],
   [[5,9.6,"12:15","Cross-country in boots, through mud where it's safe"]],[[8,9.6,"15:00","Hills"]],[[10,9.6,"15:30","Long day on rough, Dartmoor-style ground"]],[[4,8,"12:30","Easy week"]],
   [[6,9.6,"12:15","Endurance rehearsal: 6 miles, aim for 73 minutes"]],[]],
  skills:["To pass the Candidate Preparation Course: at least 30 press-ups, 40 sit-ups and 4 pull-ups, with bleep test level 10.8 at the fitness assessment before it","In the two weeks after recruit orientation: bleep test (MSFT) level 11, 5 overhand pull-ups, 40 press-ups and 50 sit-ups","Run and TAB in boots over rough, wet ground","Swim 150 m breaststroke without touching the sides, tread water for 2 minutes, and step off a 3 m platform"],
  test:{mi:6,kg:9.6,min:73,title:"6 miles cross-country with 9.6 kg in under 73 minutes",how:"In boots and webbing, through mud where it's safe. Never go into deep or fast water, and never alone.",basis:"Bergen's own test, set at the distance, time and load of the endurance course, the first of the commando tests at the end of 32 weeks of recruit training. The fitness standards above are published for the first two weeks of training.",src:[SRC.rmTrain,SRC.rmPjft,SRC.rmCpc,["Royal Navy: AACC (test loads)",SRC.aacc[1]]]}},
 {id:"aacc",name:"Specialist: AACC",sub:"All Arms Commando Course",weeks:10,track:"specialist",
  goal:"Pass the PCPA to get on the course, then build speed marches at 10 minutes a mile and long days on rough ground for the commando tests.",
  plan:[[[10,15,"16:00","Long march"]],[[5,12,"11:00","Speed march"]],[[12,15,"15:30","Long, rough ground"]],[[4,10,"11:30","Easy week, speed march"]],
   [[7,12,"10:30","Speed march"]],[[6,9.6,"12:00","Endurance course practice: cross-country in boots, aim for 73 minutes"],[12,15,"15:30","Long, Dartmoor-style ground"]],[[7,14,"10:15","Speed march"],[14,15,"15:30","Long day as a small group"]],[[4,12,"11:00","Easy week, speed march"]],
   [[7,14,"10:00","Test pace over a shorter distance"]],[]],
  skills:["PCPA: 1.5 miles in under 11:30","PCPA in 15 lb webbing: two 30 ft rope climbs (one without webbing), the bottom field assault course in 5 minutes, a 200 m fireman's carry in 90 seconds","RM swim test: 40 m in clothing, 3 minutes treading water, entry from 3 m","Commando tests with 9.6 kg and a weapon: endurance course 6 miles in 73 min, Tarzan assault course 13 min, 9-mile speed march 90 min, 30 miles on Dartmoor in 8 hours"],
  test:{mi:9,kg:14,min:90,title:"9 miles with 14 kg in under 90 minutes",how:"Webbing and daysack, at an even pace. The real test carries 9.6 kg of equipment plus a weapon: 14 kg stands in for both.",basis:"The 9-mile speed march, one of the four published commando tests. The distance and time are published; the 14 kg is Bergen's stand-in for 9.6 kg plus a rifle. The course is 13 weeks, after a 4-week preparation course, and you need the PCPA and swim test to start.",src:[["Royal Navy: All Arms Commando Course","https://www.royalnavy.mod.uk/international-defence-training/onsite-courses/royal-marines/all-arms-commando"]]}},
 {id:"bac",name:"UKSF Selection: BACs",sub:"UKSF Briefing Course",weeks:8,track:"uksf",
  goal:"Pass the entry tests for the six-day UKSF Briefing Course and arrive able to show a hill navigation march and a pace march with 15 kg, before you go on to the Hills phase.",
  plan:[[[6,14,"16:00","Rolling, carry a map and check your position"]],[[7.5,14,"16:30","12 km hill navigation, with a group if you can"]],[[7.5,15,"16:30","12 km hill navigation"]],[[5,12,"15:30","Easy week"]],
   [[8,15,"15:00","12.8 km assurance march rehearsal: under 2 hours"]],[[3,15,"14:30","Fast, on the flat"],[7.5,15,"16:00","12 km hill navigation, at a steady group pace"]],[[7,15,"14:45","Test pace over a shorter distance"]],[]],
  skills:["12.8 km with 15 kg in under 2 hours (the entry assurance march, led by a PTI)","UKSF swim test: 10 m high entry, 3 m entry in webbing with a weapon, 3 minutes treading water, 200 m in under 10 minutes, and a brick recovered from underwater","Navigation theory: grid references, bearings, contours and timings (Drills, Hill routes)","12 km over hilly ground in a group with 15 kg, navigating","12.5 km with 15 kg at a set pace (4 km/h for 22 SAS and SBS candidates, 3 km/h for the Reserve units)"],
  test:{mi:8,kg:15,min:120,title:"12.8 km with 15 kg in under 2 hours",how:"Flat or rolling ground. On the real thing a PTI leads it. Weight excludes water. Do a swim test rehearsal in the same week.",basis:"The published entry standard for the UKSF Briefing Course, together with the swim test and a navigation theory cadre. The course itself tests a navigation march, a pace march, physical and cognitive screening, and ends in one of three grades: continue, come back, or unsuitable.",src:[["Soldier magazine, Jan 2025","https://soldier.army.mod.uk/issues/january-2025/soldier-life/the-pinnacle-of-soldiering-what-you-might-not-know-about-joining-uk-special-forces"]]}},
 {id:"hills",name:"UKSF Selection: the Hills",sub:"Aptitude phase",weeks:12,track:"uksf",
  goal:"Get ready for about four weeks (three for the SAS Reserve, according to Army Jobs) of solo loaded navigation in the Brecon Beacons: the Fan Dance at the end of week one, marches that get longer and harder, and the Long Drag (Endurance) at the end.",
  plan:[[[10,18,"17:00","Hill navigation, on your own"]],[[12,18,"17:00","Hill navigation"]],[[12,20,"17:00","Hill navigation, on your own"]],[[8,18,"17:00","Easy week"]],
   [[15,20,"17:30","Fan Dance route, steady: Storey Arms, Pen y Fan, Torpantau and back"]],[[12,22,"18:00","Hill navigation, Saturday, with only a compass and a hand-drawn sketch map"],[6,22,"17:00","Back-to-back, Sunday"]],[[20,22,"18:00","Long day: start before dawn or finish in the dark"]],[[10,20,"17:30","Easy week"]],
   [[15,25,"16:40","Fan Dance route, Saturday, against the clock"],[8,25,"17:30","Back-to-back, Sunday"]],[[25,25,"19:00","Long Drag rehearsal: 40 km on open hill, off paths where it's allowed"]],[[10,20,"17:30","Easy week before the test, sketch map"]],[]],
  skills:["Navigate open hill on your own, by day and night, with a compass and a hand-drawn sketch map","The Fan Dance: about 24–26 km over Pen y Fan and back with a bergen of about 18 kg (40 lb) in about 4 hours 10","Back-to-back long days on sore feet and little sleep","The Long Drag (Endurance): 64 km (40 miles) with 25 kg, plus food, water and rifle, in under 20 hours (one source says 24), off paths","The day-by-day plan on the Plan tab takes you through BACs and the 24-week Hills build"],
  test:{mi:15,kg:18,min:250,title:"15 miles (24 km) of hill with 18 kg in under 4 hours 10",how:"The Fan Dance route or similar ground with about 1,000 m of climb. Weight excludes water. Don't do it in hot weather: read Heat illness under SOS first.",basis:"Bergen's own standard, built from unofficial accounts of the Fan Dance at the end of week one: about 18 kg (40 lb), with a limit of 4:10 or 4:15 depending on the source. The phase ends with the Long Drag: 64 km with a 25 kg bergen. Most accounts give under 20 hours for it, and one says 24. The MOD doesn't publish current aptitude standards, so treat these as a guide.",src:[SRC.bcSf,SRC.sfElite,SRC.sasR,["Wikipedia: UK Joint Special Forces Selection","https://en.wikipedia.org/wiki/UK_Joint_Special_Forces_Selection"],["Soldier magazine, Jan 2025","https://soldier.army.mod.uk/issues/january-2025/soldier-life/the-pinnacle-of-soldiering-what-you-might-not-know-about-joining-uk-special-forces"]]}}];
const TIER=Object.fromEntries(TIERS.map(t=>[t.id,t]));
const LADDER=["foundation","intermediate","patrol","specialist"];
const SPEC=new Set(TIERS.filter(t=>t.track==="specialist").map(t=>t.id)),rung=id=>SPEC.has(id)?3:id==="bac"?4:id==="hills"?5:LADDER.indexOf(id);
S.tier=store.get("tier",null);KEYS.push("tier");
function tierWeek(){if(!S.tier)return 1;const T=TIER[S.tier.id],d=wkIdx(today(),parseD(S.tier.start))+1;return Math.max(1,Math.min(T.weeks,d))}
function setTier(id,opts={}){const prev=S.tier||{};if(prev.id)S.past.days=[...trainedDays()];if(prev.id!==id)Object.keys(S.exdone).forEach(k=>{if(k.startsWith("day:"))delete S.exdone[k]});S.tier={id,start:isoLocal(monday(today())),done:prev.id===id?prev.done||{}:{},tests:prev.tests||{},spec:SPEC.has(id)?id:prev.spec||opts.spec||"ranger",unlocked:Math.max(prev.unlocked||0,rung(id),opts.unlocked||0),pv:3};
  Object.keys(S.moves).forEach(k=>{if(k.startsWith("tier:"))delete S.moves[k]});save()}
/* Dec 2026: the tiers went from two or three tabs a week to about one (2), then lost some second tabs to smooth the load (3). Ticks and logged tabs are stored by position in the week,
   so close them up onto the tabs that are left: one done tab in the old week counts for one in the new week. */
if(S.tier&&TIER[S.tier.id]&&S.tier.pv!==3){const T=TIER[S.tier.id],dn=S.tier.done||(S.tier.done={}),lg=S.tablog||{};
  T.plan.forEach((wk,wi)=>{const ks=[0,1,2].map(i=>`tier:${T.id}:${wi+1}:${i}`),n=ks.filter(k=>dn[k]).length;ks.forEach((k,i)=>{if(i<Math.min(n,wk.length))dn[k]=1;else delete dn[k]});
    ks.forEach((k,i)=>{if(!lg[k])return;const to=ks.slice(0,Math.min(i,wk.length)).find(x=>!lg[x]);if(to){lg[to]=lg[k];delete lg[k]}})});
  S.tier.pv=3;save()}
/* Optional second tab for one-tab weeks, from Intermediate up: half the week's main tab (3 to 5 miles) at three quarters of its weight.
   It isn't ticked and doesn't count towards the week. Never in easy weeks, test weeks, tapers or an eased week. */
const optTab=(mi,kg)=>`Optional second TAB instead: ${Math.min(5,Math.max(3,Math.round(mi)/2))} miles with ${Math.round(kg*0.75)} kg at a brisk walk. Skip it if anything hurts or you're still tired from your last TAB.`;
const tierKey=(w,i)=>`tier:${S.tier.id}:${w}:${i}`;
function tierTabs(w){const T=TIER[S.tier.id],cur=w===tierWeek();return T.plan[w-1].map(([mi,kg,pace,what],i)=>{const t=cur?adT({mi,kg,pace,what},"tier"):{mi,kg,pace,what};return {key:tierKey(w,i),t,label:`${T.name} wk ${w} · ${what} · ${t.kg} kg, ${t.mi} mi`}})}
function tierTestChoice(){const T=TIER[S.tier.id],x=T.test;return {key:`tiertest:${T.id}`,label:`${T.name} test · ${x.title}`,t:{mi:x.mi,kg:x.kg,pace:mmss(x.min/x.mi*60)}}}
function testPassed(id){const r=S.tier&&S.tier.tests[id];return !!(r&&r.pass)}
function recordTest(id,mi,kg,mins,date){const x=TIER[id].test,pass=mi>=x.mi-0.05&&kg>=x.kg&&mins<=x.min;S.tier.tests[id]={date,mi:+(+mi).toFixed(2),kg:+kg,min:Math.round(mins),pass};if(pass)S.tier.unlocked=Math.max(S.tier.unlocked||0,rung(id)+1);save();return pass}
function nextTierId(id){const r=rung(id);if(r===2)return S.tier.spec||"ranger";if(r===3)return "bac";if(r===4)return "hills";if(r>=5)return null;return LADDER[r+1]}
let tierMsg="",tierRec=null;

/* ================= course prep plans: Ranger Qualification Course and STA Patrols Course ================= */
/* 16 weeks in three blocks (base, specific, peak and taper), easy weeks 4, 8 and 12. Each week is built from a template plus per-week figures. */
const CP_STR=w=>w<=6?"4 × 6 at a weight that leaves 2 reps in reserve":w<=12?"4 × 4, heavier, 1–2 reps in reserve":w<=14?"3 × 3, heavy but crisp":"2 × 3 at about 70%, stay fresh";
const CP_EASY=w=>[4,8,12].includes(w);
/* Test Week is the same for Parachute Regiment recruits and All Arms candidates. */
const PCOY_TESTS={n:"P Company Test Week",k:"official",note:"Times are for Regulars, with Reserves in brackets, from Forces News (2026), the MOD (2019), ParaData and Soldier magazine (2026). The scoring and pass mark aren't released. The 20-miler is 4:30 in Forces News and ParaData, but the MOD's 2019 figure was 4 hours, so aim for 4:00.",rows:[["10-miler","35 lb (16 kg) bergen, water and a weapon in 1:50 (2:00)"],["Trainasium","Aerial confidence course: pass or fail"],["Log race","A team of eight carries a 60 kg log for 1.9 miles. Aim for under 20 minutes"],["Steeplechase","1.8 miles cross-country, then an assault course: 19 minutes (20)"],["2-miler","35 lb bergen, weapon and helmet in 18 minutes (19)"],["20-miler","35 lb bergen and weapon in 4:30, but aim for 4:00. Reserves don't do it"],["Stretcher race","Team carry of an 80 kg stretcher for 5 miles. Aim for under 50 minutes"],["Milling","60 seconds of controlled aggression against someone your size"]]};
const CDO_TESTS={n:"Commando tests",k:"official",note:"All with 9.6 kg (21 lb) of equipment and a weapon.",rows:[["Endurance course","6 miles in 73 minutes, then a shooting test"],["Tarzan assault course","13 minutes"],["9-mile speed march","90 minutes, as a formed body"],["30-miler","30 miles over Dartmoor in 8 hours, with safety stores as well"]]};
/* A 0 in a plan's tab list means no tab that day. One tab a week is the norm; two only in the peak weeks (9, 10, 11, 13 and 14). */
/* o: the week's one tab, [miles, kg], when a short optional second tab fits (not in easy weeks or the taper) */
const cpOpt=(w,o)=>o&&!CP_EASY(w)&&w<15?optTab(o[0],o[1]):"One loaded TAB this week is enough";
const CP_NOFAST=(w,o)=>({d:"Wed",t:"Hill walk or easy bike",x:["45–60 min without the bergen",cpOpt(w,o)]});
const CP_NOLONG=(w,o)=>{const q=w>=15||CP_EASY(w);return {d:"Sat",t:q?"Easy walk":"Hill walk or easy run",x:[q?"45 min, no load":"60–90 min without the bergen, on hills if you can",cpOpt(w,o)]}};
const CPLAN={
 ranger:{name:"Ranger Qualification Course",short:"Ranger",
  intro:"Start with the Ranger Preparation Course (RPC), which explains the route through the Ranger Qualification Course (Initial Assessment), RQC(IA), and the full Ranger Qualification Course (RQC). Pick which course your date is for: the RQC(IA) version builds to the day-one march, and the RQC version to the full set of speed marches. Published standards: the day-one 15 km march with 25 kg in under 2:15, solo speed marches of 2 miles in 18 minutes and 3 miles in 33 minutes with 18.2 kg, 12 miles with a 25 kg bergen in under 3 hours, the rope hangs (25 s arms only; 15 s carrying 30 kg using legs), and Level 7 on the Soldier Conditioning Assessment.",
  src:[SRC.ranger,SRC.fnR,SRC.sca],
  stages:[
   {n:"Ranger Preparation Course (RPC)",note:"The Army says it informs and prepares candidates for the two courses that follow. It doesn't publish any tests, a length or a standard for it, so turn up able to do the RQC(IA) march.",rows:[]},
   {n:"RQC (Initial Assessment)",k:"official",rows:[["Loaded march, day one","15 km (9 miles) with 25 kg plus water in under 2:15, including 3-minute stops at miles 3 and 6. Fail and you're returned to unit"]]},
   {n:"Ranger Qualification Course (RQC)",k:"official",note:"Every one of these counts towards your course report and grading.",rows:[["2-mile speed march","3.2 km on your own with 18.2 kg (webbing and daysack, rifle and helmet extra) in 18 minutes"],["3-mile speed march","4.8 km on your own with 18.2 kg in 33 minutes"],["12-mile speed march","19.3 km on your own with a 25 kg bergen, rifle included, in 3 hours"],["Hang, no load","25 seconds, arms only, feet raised to a seated position"],["Hang, loaded","15 seconds carrying 30 kg, legs allowed"],["Soldier Conditioning Assessment","Level 7 or better on every part. It's described as a 2 km run, trap bar deadlift, press-ups and pull-ups; the Level 7 scores aren't public, so ask your PTI"]]},
   {n:"Not published",note:"The Army page doesn't mention swimming, navigation or course length. In 2021 Forces News described a two-week cadre followed by a six-week Ranger course, which may have changed.",rows:[]}],
  blocks:[{n:"Base",w:[1,6],f:"Strength, running engine and one loaded march a week. Loads stay below course weight."},{n:"Specific",w:[7,12],f:"Course loads and paces: 18.2 kg speed marches and 25 kg bergen marches, with weighted rope hangs."},{n:"Peak and taper",w:[13,16],f:"Test every standard in weeks 13 and 14, then cut the volume so you arrive fresh."}],
  ints:["6 × 400 m, 90 s rest","7 × 400 m","8 × 400 m","5 × 400 m, relaxed","6 × 600 m, 2 min rest","5 × 800 m","6 × 800 m","4 × 600 m, relaxed","5 × 1 km, 2 min rest","6 × 800 m, faster","5 × 1 km","4 × 600 m, relaxed","6 × 400 m fast","5 × 400 m","4 × 400 m","4 × 100 m strides"],
  sm:[0,[2,16,"10:00"],0,[2,15,"10:30"],0,[2,18,"9:45"],0,[2,15,"10:30"],[3,18.2,"11:15"],[2,18.2,"9:15"],[3,18.2,"11:00"],[2,15,"10:30"],[2,18.2,"9:00","Test: 2 miles in 18:00 or less"],[3,18.2,"11:00","Test: 3 miles in 33:00 or less"],[2,15,"10:00"],[1.5,12,"10:30"]],
  berg:[[8,20,"15:30"],0,[8,22,"15:00"],0,[9.3,22,"15:00"],0,[9.3,24,"15:00"],0,[9.3,25,"14:15","15 km rehearsal: 3-minute stops at miles 3 and 6"],[11,25,"15:00"],[12,25,"15:00","12 miles: aim for under 3 hours"],0,[9.3,25,"13:40","Test: the day-one 15 km in under 2:15, stops included. Move at about 13:40 min/mile"],[12,25,"14:45","Test: 12 miles in under 3 hours"],0,0],
  /* RQC(IA): everything points at the 15 km, with one bergen march a week and speed marches only in weeks 9, 11 and 13. The full RQC version (berg) goes on to 12 miles. */
  bergIA:[[6,18,"15:30"],[7,18,"15:15"],[7,20,"15:00"],[6,18,"15:30"],[8,20,"15:00"],[8,22,"14:45"],[9.3,22,"14:30"],[7,20,"15:15"],[9.3,24,"14:15","15 km rehearsal: 3-minute stops at miles 3 and 6, aim for 2:20"],[8,25,"14:00","Test pace over a shorter distance"],[11,25,"14:45","Over-distance, so 15 km feels short"],[8,22,"15:00"],[9.3,25,"13:40","Test: the day-one 15 km in under 2:15, stops included. Move at about 13:40 min/mile"],[8,25,"13:40","Test pace again: hold 13:40 from the start"],[6,20,"15:00"],[4,18,"15:30","Short and easy"]],
  aims:[["ia","RQC(IA)","Built to the day-one 15 km march"],["rqc","Full RQC","Adds the 12-mile march"]],
  week(w){const e=CP_EASY(w),rqc=S.cprep.rq==="rqc",sm=rqc||[9,11,13].includes(w)?this.sm[w-1]:0,b=(rqc?this.berg:this.bergIA)[w-1],arm=Math.min(30,10+(w-1)*3),enc=w<5?0:Math.min(30,10+(w-5)*3);
   return [
    {d:"Mon",t:"Strength A",x:[`Trap bar deadlift or back squat: ${CP_STR(w)}`,`Weighted pull-ups: ${CP_STR(w)}`,"Push press 3 × 5, farmer carry 4 × 40 m",`Rope or bar hang, arms only, feet raised: 3 × ${w>=15?20:arm} s`]},
    {d:"Tue",t:"Run intervals",x:[this.ints[w-1],"10 min easy warm-up and cool-down"]},
    sm?{d:"Wed",k:1,t:`Speed march: ${sm[0]} miles, ${sm[1]} kg webbing and daysack`,x:[sm[3]||`Target ${sm[2]} min/mile, on your own`,"Shuffle the flats, walk hard up hills. Weight excludes rifle and helmet."]}:CP_NOFAST(w,b),
    {d:"Thu",t:"Strength B",x:["Rear-foot-elevated split squat 3 × 8 each leg, Romanian deadlift 3 × 8","Bent-over row 3 × 8, loaded step-ups 3 × 10 each leg",enc?`Rope hang with legs, carrying ${enc} kg (vest or bergen): 3 × ${w>=12?15:10} s`:"Core: side plank and leg raises, 3 rounds",[5,9,11,13].includes(w)?"Soldier Conditioning Assessment practice: 2 km run, trap bar deadlift, press-ups in 60 seconds, pull-ups. Note your level for each":"Calf raises 3 × 15, slow on the way down"]},
    {d:"Fri",t:e||w>=15?"Recovery":"Easy run",x:[e||w>=15?"20–30 min easy walk or swim, mobility, check your feet":"30–40 min easy, conversational pace"]},
    b?{d:"Sat",k:1,t:`Bergen march: ${b[0]} miles, ${b[1]} kg`,x:[b[3]||`About ${b[2]} min/mile on mixed ground`,"Weight excludes water. Practise drinking and eating on the move."]}:CP_NOLONG(w,sm),
    {d:"Sun",r:1,t:"Rest",x:["Rest, stretch, sort your feet and kit for next week"]}]}},
 sta:{name:"Surveillance and Reconnaissance Patrols Course (SRPC)",short:"STA patrols (SRPC)",
  intro:"STA patrols are selected on the Surveillance and Reconnaissance Patrols Course (SRPC). In the Army Reserve it's run by the Honourable Artillery Company as a two-phase, arduous course open to all arms, with a pass rate of about 10%; passing gives the Special Observer qualification. Older published accounts of the HAC course list swimming tests, navigation tests, long marches over rough ground with heavy loads, a ten-day final exercise, and a Brecon Beacons march of about 45 km in 13 hours with a 25 kg (55 lb) bergen. The Regular course at 4/73 Battery has been described as 18 weeks, starting with endurance and navigation. Neither publishes current standards, so this plan builds long solo days on the hill, back-to-back days, swimming, and the patience for observation work, and peaks with a 32 km day.",
  src:[["HAC Regiment: SRPC","https://x.com/HACRegiment/status/1847604497452876138"],["Wikipedia: Honourable Artillery Company","https://en.wikipedia.org/wiki/Honourable_Artillery_Company"],["ARRSEpedia: HAC","https://www.arrse.co.uk/wiki/Honourable_Artillery_Company"],["Army Jobs answer, 2019–20","https://ask.jobs.army.mod.uk/discussions/is-there-any-other-information-on-gunner-sta-patrols-special-observer-that-would-help-me-prepare-thanks"],["Army Jobs: route to STA patrols","https://ask.jobs.army.mod.uk/discussions/what-route-would-i-need-to-take-to-become-a-sta-patrols-special-observer"]],
  blocks:[{n:"Base",w:[1,6],f:"Aerobic base, strength for load carriage, and confident map reading on easy hill days."},{n:"Specific",w:[7,12],f:"Long solo navigation days with a heavy bergen, back-to-back weekends, finishing in the dark, building to a 32 km day."},{n:"Peak and taper",w:[13,16],f:"A 22 km navigation test and a 10-mile best effort, then taper to arrive fresh for a long, arduous course."}],
  run:["30 min easy + 6 × 20 s strides","5 × 3 min hard, 2 min easy","35 min steady","30 min easy","6 × 3 min hard","20 min tempo","8 × 60 s hill reps","30 min easy","10-mile best effort TAB, about 20 kg","40 min steady","8 × 90 s hill reps","30 min easy","10-mile best effort TAB, about 20 kg","5 × 3 min","20 min easy + strides","20 min easy"],
  long:[[12,18],[14,18],[14,20],[12,18],[17,20],[20,20],[18,20],[14,20],[16,22],[28,22,"Start before dawn or finish in the dark"],[32,22,"Long-march rehearsal: steady all-day pace, finish in the dark"],[16,20],[22,22,"Test: 22 km of navigation with 22 kg in about 4½ hours"],[20,24],[14,20],[8,18]],
  b2b:{7:[8,20],10:[12,22],11:[14,22],14:[12,22]},
  obs:[20,20,30,20,30,40,45,30,60,60,75,45,90,60,45,30],
  week(w){const e=CP_EASY(w),L=this.long[w-1],bb=this.b2b[w],run=this.run[w-1],be=run.startsWith("10-mile");
   return [
    {d:"Mon",t:"Strength A",x:[`Back squat or trap bar deadlift: ${CP_STR(w)}`,`Pull-ups: ${CP_STR(w)}`,"Loaded step-ups 3 × 10 each leg, farmer carry 4 × 40 m","Calf raises 3 × 15, slow on the way down"]},
    {d:"Tue",k:be?1:0,t:be?"Best-effort TAB":"Run",x:[run,be?"Flat or rolling, on your own, as fast as you can hold. Note your time.":"Warm up and cool down for 10 min"]},
    {d:"Wed",t:"Map and observation",x:[`Plan next weekend's route at home: grid references, bearings, legs, timings and escape routes`,`Observation drill: stay still and alert for ${this.obs[w-1]} min, logging everything you see (Mental skills)`,"Optional: 45 min easy run or bike",...(bb||be||e||w>=15?[]:[optTab(L[0]/1.609,L[1])])]},
    {d:"Thu",t:"Strength B",x:["Romanian deadlift 3 × 8, split squat 3 × 8 each leg","Bent-over row 3 × 8, push press 3 × 5","Core: side plank, leg raises and back extensions, 3 rounds","Foot and ankle work: single-leg balance 3 × 30 s each side"]},
    {d:"Fri",t:bb?"Rest":"Swim",r:bb?1:0,x:[bb?"Rest before a long weekend: pack, check kit, sort your feet":`Swim ${Math.min(40,20+w*2)} min continuous, any stroke, then 5 min treading water${w>=7?" in clothes if your pool allows":""}`]},
    {d:"Sat",k:1,t:`Solo hill navigation: ${L[0]} km, ${L[1]} kg`,x:[L[2]||(e?"Easy week: steady, no time pressure":"On open hill, visiting the checkpoints you planned"),"Log your timing at each checkpoint against the plan. Use a route from Hill routes or Maps."]},
    {d:"Sun",k:bb?1:0,r:bb?0:1,t:bb?`Back-to-back: ${bb[0]} km, ${bb[1]} kg`:"Rest",x:[bb?"The morning after the long day, on tired legs. Navigate it yourself.":"Rest, stretch and dry your kit"]}]}},
 para:{name:"Parachute Regiment recruit course",short:"Para recruit",
  intro:"This is the way in for civilians joining the Parachute Regiment. The Army describes a development visit (the PRDV), 13 weeks of basic training, then the 19-week PARA Combat Infantry Course, which includes P Company, and a three-week parachuting course. Unlike All Arms candidates, you have months at Catterick to build up before Test Week, so this plan aims at the start of training: fast running, bodyweight strength and sound feet, with the 16 kg P Company bergen brought in gradually. Set the date to the day you start at Catterick.",
  src:[SRC.para,SRC.fnP,SRC.pData,SRC.solP,SRC.fnXmas,SRC.mod19,SRC.wikiP],
  stages:[
   {n:"To join",k:"official",note:"Then the Parachute Regiment Development Visit, which checks your fitness and qualities. The Army doesn't publish pass marks for the visit.",rows:[["2 km run","8 minutes 25 seconds"],["Mid-thigh pull","76 kg"],["Medicine ball throw","3.1 m"]]},
   {n:"Recruit training",k:"official",note:"13 weeks of basic training and initial infantry training, then 19 weeks of the PARA Combat Infantry Course. Recruits have usually sat Test Week around week 21 (Wikipedia; not an Army figure).",rows:[]},
   PCOY_TESTS],
  blocks:[{n:"Base",w:[1,6],f:"Running and bodyweight strength first, with short, light TABs so your feet, shins and back get used to load."},{n:"Specific",w:[7,12],f:"Faster running, the 16 kg bergen over 5 and 6 miles, and heavy carries for the log and stretcher races."},{n:"Peak and taper",w:[13,16],f:"Test yourself over 6 miles with 16 kg in week 13 and 2 km in week 14, then ease off and start training fresh."}],
  ints:["2 km time trial. Note your time: the entry standard is 8:25","6 × 400 m, 90 s rest","5 × 3 min hard, 2 min easy","30 min easy","6 × 600 m, 2 min rest","2 km time trial: aim for under 8:25","8 × 60 s hill reps","30 min easy","5 × 1 km, 2 min rest","2 km time trial: aim for under 8:00","8 × 90 s hill reps","30 min easy","6 × 400 m fast","2 km test: your best time","4 × 400 m, relaxed","4 × 100 m strides"],
  sm:[[3,10,"14:00"],[4,10,"14:00"],[4,12,"13:30"],[3,10,"14:00"],[5,12,"13:00"],[5,14,"13:00"],[6,14,"13:00"],[4,12,"13:30"],[5,16,"12:45"],[6,16,"12:45"],[6,16,"12:20","Rehearsal: aim for 75 minutes"],[4,12,"13:30"],[6,16,"12:15","Test: 6 miles with 16 kg in under 75 minutes"],[4,16,"12:00"],[4,12,"13:30"],[2,8,"14:00","Short and easy, early in the week"]],
  long:[4,5,5,4,6,6,7,5,7,8,8,5,6,7,5,3],
  week(w){const e=CP_EASY(w),sm=this.sm[w-1],t=w>=15;
   return [
    {d:"Mon",t:"Strength A",x:[`Trap bar deadlift or back squat: ${CP_STR(w)}`,`Pull-ups: ${CP_STR(w)}`,"Push press 3 × 5, farmer carry 4 × 40 m","Core: side plank and leg raises, 3 rounds"]},
    {d:"Tue",k:1,t:"Run: speed",x:[this.ints[w-1],"10 min easy warm-up and cool-down"]},
    {d:"Wed",t:"Easy swim, bike or mobility",x:["30 min easy, off your feet, to let your shins and feet recover"]},
    {d:"Thu",k:1,t:`TAB: ${sm[0]} miles, ${sm[1]} kg`,x:[sm[3]||`Target ${sm[2]} min/mile`,"Boots you've broken in. Carry water on top of the weight."]},
    {d:"Fri",t:e||t?"Recovery":"Bodyweight circuit and carries",x:e||t?["20–30 min easy walk, mobility, check your feet"]:[`Press-ups, sit-ups, burpees and split squats: ${w<7?3:4} rounds, 45 s on, 15 s off`,w<7?"Sandbag carry: 15–20 kg on one shoulder, 4 × 200 m, switch shoulders":w<11?"Log race practice: 25 kg sandbag on one shoulder, 4 × 400 m at a jog":"Stretcher race practice: carry 35 kg (sandbag or a partner) 6 × 200 m, jog between","Heights: climbing wall or high ropes once a fortnight, if you can"]},
    {d:"Sat",t:`Long run: ${this.long[w-1]} miles`,x:["Easy, conversational pace, off-road if you can"]},
    {d:"Sun",r:1,t:"Rest",x:["Rest, stretch, sort your feet and kit for next week"]}]}},
 pcoy:{name:"All Arms Pre-Parachute Selection (P Company)",short:"All Arms P Company",
  intro:"The All Arms Pre-Parachute Selection course (AAPPS) is how serving officers and soldiers from any cap badge earn a place with Airborne Forces. It runs for about three and a half weeks at Catterick and ends in Test Week, with the same events Parachute Regiment recruits take. You arrive as a trained soldier with only a short build-up before Test Week, so you need the fitness before day one. This plan gets you through every timed march before the course starts, then tapers.",
  src:[SRC.mod19,SRC.fnP,SRC.pData,SRC.solP,SRC.fnXmas,SRC.bcInf,SRC.wikiP],
  stages:[
   {n:"Screening, first day",k:"older",note:"From an older published account. Your joining instructions give the current entry tests.",rows:[["Loaded march","8 miles as a squad with a 35 lb (16 kg) bergen, water and a weapon in 1:50"],["Run","1.5 miles in under 9:30"],["Trainasium","A first go at the aerial confidence course"]]},
   {n:"Build-up",k:"older",note:"About two and a half weeks of progressive training and military skills. It won't make up for arriving unfit.",rows:[]},
   PCOY_TESTS],
  blocks:[{n:"Base",w:[1,6],f:"Strength, running to the 1.5-mile standard, and one loaded march a week, fast and long in turn, below test weight. Get used to heights on a climbing wall or high ropes for the trainasium."},{n:"Specific",w:[7,12],f:"16 kg at test pace, the long march building towards 20 miles, and heavy team-style carries for the log and stretcher races."},{n:"Peak and taper",w:[13,16],f:"The 10-miler in week 13, the 2-miler and 20-miler in week 14, then cut back so you arrive fresh."}],
  ints:["6 × 400 m, 90 s rest","5 × 3 min hard, 2 min easy","8 × 60 s hill reps","30 min easy","6 × 600 m, 2 min rest","1.5-mile test: under 9:30. Note your time","8 × 90 s hill reps","30 min easy","5 × 1 km, 2 min rest","1.5-mile test: under 9:30, with margin if you can","Steeplechase practice: 1.8 miles cross-country in boots, shallow ditches only where it's safe, aim for 19 minutes","30 min easy","6 × 400 m fast","20 min easy, saving your legs for tomorrow's 2-miler","4 × 400 m, relaxed","4 × 100 m strides"],
  sm:[0,[6,12,"12:15"],0,[4,12,"12:30"],0,[2,14,"10:00","2-miler practice: 1 mile steady, 1 mile best effort"],0,[5,14,"12:00"],[8,16,"11:15","Screening distance: 8 miles, well inside 1:50"],[10,16,"11:00","10-miler rehearsal: aim for 1:50"],[2,16,"9:30","2-miler rehearsal: aim for 19 minutes"],[5,14,"12:00"],[10,16,"11:00","Test: 10 miles with 16 kg in 1:50 or less"],[2,16,"9:00","Test: 2 miles with 16 kg in 18:00 or less"],[5,14,"11:30"],[3,12,"12:00","Short and easy, early in the week"]],
  long:[[8,14,"15:00"],0,[10,14,"14:30"],0,[12,14,"14:30"],0,[14,14,"14:15"],0,[8,16,"14:00"],[10,16,"14:00"],[17,16,"13:45"],0,[12,16,"13:30"],[20,16,"13:30","Test: 20 miles with 16 kg in 4:30 or less, but aim for 4:00. Reserves don't march this one, so stop at 14 if that's you"],0,0],
  week(w){const e=CP_EASY(w),sm=this.sm[w-1],L=this.long[w-1];
   return [
    {d:"Mon",t:"Strength A",x:[`Trap bar deadlift or back squat: ${CP_STR(w)}`,`Pull-ups: ${CP_STR(w)}`,"Push press 3 × 5, farmer carry 4 × 40 m","Core: side plank and leg raises, 3 rounds"]},
    {d:"Tue",t:"Run",x:[this.ints[w-1],"10 min easy warm-up and cool-down"]},
    sm?{d:"Wed",k:1,t:`Fast TAB: ${sm[0]} miles, ${sm[1]} kg`,x:[sm[3]||`Target ${sm[2]} min/mile`,"Shuffle the flats and downhills, walk hard up hills. Carry water on top of the weight."]}:CP_NOFAST(w,L),
    {d:"Thu",t:"Strength B and carries",x:["Rear-foot-elevated split squat 3 × 8 each leg, Romanian deadlift 3 × 8","Bent-over row 3 × 8, loaded step-ups 3 × 10 each leg",w<5?"Sandbag carry: 20 kg on one shoulder, 4 × 200 m, switch shoulders":w<9?"Log race practice: 25–30 kg sandbag on one shoulder, 4 × 400 m at a jog":"Stretcher race practice: carry 35–40 kg (sandbag or a partner) 6 × 200 m, jog between","Heights: climbing wall or high ropes once a fortnight, if you can"]},
    {d:"Fri",t:e||w>=15?"Recovery":"Easy run",x:[e||w>=15?"20–30 min easy walk or swim, mobility, check your feet":"30–40 min easy, conversational pace"]},
    L?{d:"Sat",k:1,t:`Long TAB: ${L[0]} miles, ${L[1]} kg`,x:[L[3]||`About ${L[2]} min/mile on mixed ground`,"Weight excludes water. Practise eating and drinking on the move."]}:CP_NOLONG(w,sm),
    {d:"Sun",r:1,t:"Rest",x:["Rest, stretch, sort your feet and kit for next week"]}]}},
 pf:{name:"Pathfinder Selection Cadre",short:"Pathfinder Cadre",pick:"Pathfinder Cadre",
  intro:"The Pathfinder Platoon is the advance and reconnaissance force of 16 Air Assault Brigade. You get in by passing the Pathfinder Selection Cadre, about six weeks long and open to serving soldiers of all cap badges. The Army doesn't publish the cadre's weights, times or pass mark, and no official training programme is public. What open sources do agree on is the shape: a first week of speed marches, a hills week that ends with a 40-mile march, then patrol skills, live firing and a final exercise. This plan is Bergen's own, built around that shape: P Company speed first, then long hill days back to back. It peaks at 28 km, because the 40-miler is one to do on the cadre, not in training.",
  src:[SRC.pfData,SRC.pfBc,SRC.pfElite,SRC.pfJobs24,SRC.pfJobs22,SRC.mod19],
  stages:[
   {n:"Who can apply",note:"The Army Jobs answers are replies to questions, not policy. Your unit or the platoon can give you the current rules and the instruction that announces each cadre.",rows:[["Serving soldiers only","Any cap badge. You can't join from civilian life"],["Time served","At least 4 years, according to a 2022 Army Jobs answer"],["P Company","Sources disagree. A 2016 account says you must pass it first. A 2024 Army Jobs answer says you can do your parachute training after the cadre if you haven't passed it. Being fit enough for it is the safe aim"]]},
   {n:"Week 1: aptitude",k:"older",note:"Carried with a bergen and a weapon. No weights or times are published. P Company's 35 lb (16 kg) and 1:50 for 10 miles is the closest published guide, and it's what this plan uses.",rows:[["Speed marches","Two of 8 miles and one of 10 miles"],["2-miler","One, against the clock"],["Between the marches","Navigation and radio lessons"]]},
   {n:"Week 2: hills",k:"older",note:"Together with week 1, about 245 km in all by one estimate. Weights and time limits aren't published.",rows:[["Led marches","Four across country with the staff"],["Test marches","Four, including 26 km (16 miles) over the Brecon Beacons and 24 km (15 miles) in the Black Mountains"],["Endurance","The last test march: 64 km (40 miles)"]]},
   {n:"Weeks 3 to 6",k:"older",note:"One account puts the whole cadre at five weeks; ParaData and the 2016 account say six.",rows:[["Patrol skills","Patrol drills, contact drills and hidden observation posts"],["Live firing","Sennybridge: contact and casualty drills, and basic demolitions"],["Final exercise","Reconnaissance tasks in teams of four to six, ending with capture and questioning"]]},
   {n:"If you pass",note:"Then more weapons and radio training, military freefall parachuting, and survival and resistance training. The 2016 account describes the first year as probationary.",rows:[]},
   {n:"Not published",note:"Bergen found no official source for the pass mark, pass rate, bergen weights, march times or a training programme. If you have the current joining instructions, follow those.",rows:[]}],
  blocks:[{n:"Base",w:[1,6],f:"Strength, running, and one loaded TAB a week: a hill day one week, a speed march the next."},{n:"Specific",w:[7,12],f:"Longer hill days with 20 kg, 16 kg speed marches near P Company pace, one back-to-back weekend and a 28 km day."},{n:"Peak and taper",w:[13,16],f:"The 10-mile speed march in week 13 and the 26 km hill test in week 14, then ease off so you start week 1 fresh."}],
  ints:["6 × 400 m, 90 s rest","5 × 3 min hard, 2 min easy","8 × 60 s hill reps","30 min easy","6 × 600 m, 2 min rest","2-mile best effort. Note your time","8 × 90 s hill reps","30 min easy","5 × 1 km, 2 min rest","40 min steady","2-mile best effort: beat week 6","30 min easy","5 × 3 min hard, 2 min easy","30 min easy + 6 × 20 s strides","4 × 400 m, relaxed","4 × 100 m strides"],
  sm:[0,[6,14,"13:00"],0,[5,14,"13:00"],0,[8,14,"12:30"],0,[6,14,"12:45"],[6,16,"11:40","6 miles, close to 10-miler pace: aim for 1:10"],0,[8,16,"11:15","8 miles: aim for 1:30"],0,[10,16,"11:00","Test: 10 miles with 16 kg in 1:50 or less"],0,0,0],
  long:[[14,16],0,[16,16],0,[16,18],0,[20,18],0,[17,20],[22,20,"Steady pace and accurate timings. Save something for tomorrow"],[28,20,"Longest day: start before dawn or finish in the dark"],[16,18],[20,22],[26,22,"Test: 26 km of hill navigation with 22 kg in under 5 hours"],[14,18],[8,16]],
  b2b:{10:[12,20]},
  obs:[20,20,30,20,30,40,45,30,60,60,75,45,60,60,45,30],
  week(w){const e=CP_EASY(w),t=w>=15,sm=this.sm[w-1],L=this.long[w-1],bb=this.b2b[w];
   return [
    {d:"Mon",t:"Strength A",x:[`Trap bar deadlift or back squat: ${CP_STR(w)}`,`Pull-ups: ${CP_STR(w)}`,"Loaded step-ups 3 × 10 each leg, farmer carry 4 × 40 m","Calf raises 3 × 15, slow on the way down"]},
    {d:"Tue",t:"Run",x:[this.ints[w-1],"10 min easy warm-up and cool-down"]},
    sm?{d:"Wed",k:1,t:`Speed march: ${sm[0]} miles, ${sm[1]} kg`,x:[sm[3]||`Target ${sm[2]} min/mile`,"Shuffle the flats and downhills, walk hard up hills. Carry water on top of the weight."]}:
     bb?{d:"Wed",t:"Easy run or bike",x:["45 min without the bergen","Two TABs this weekend, so no load today"]}:CP_NOFAST(w,w<14&&L&&[L[0]/1.609,L[1]]),
    {d:"Thu",t:"Strength B",x:["Romanian deadlift 3 × 8, split squat 3 × 8 each leg","Bent-over row 3 × 8, push press 3 × 5","Core: side plank, leg raises and back extensions, 3 rounds","Foot and ankle work: single-leg balance 3 × 30 s each side"]},
    {d:"Fri",t:"Patrol skills",x:["Plan a hill route at home: grid references, bearings, legs, timings and escape routes",`Observation drill: stay still and alert for ${this.obs[w-1]} min, logging everything you see (Mental skills)`,t||e||bb?"Check your feet, pack your kit and get to bed early":"Optional: 20–30 min easy swim"]},
    L?{d:"Sat",k:1,t:`Hill navigation: ${L[0]} km, ${L[1]} kg`,x:[L[2]||(e||t?"Steady, no time pressure":"On open hill, visiting the checkpoints you planned"),"Log your timing at each checkpoint against the plan. Weight excludes water."]}:CP_NOLONG(w,sm),
    {d:"Sun",k:bb?1:0,r:bb?0:1,t:bb?`Back-to-back: ${bb[0]} km, ${bb[1]} kg`:"Rest",x:[bb?"The morning after the long day, on tired legs. Navigate it yourself.":"Rest, stretch and dry your kit"]}]}},
 rm:{name:"Royal Marines Commando recruit training",short:"RM recruit",pick:"Royal Marines recruit",
  intro:"Royal Marines recruits train for 32 weeks at Lympstone, starting with a two-week orientation phase and ending with the commando tests. The course builds the speed marches and load carries for you, so what matters on day one is running, press-ups, sit-ups, pull-ups and confidence in water. This plan peaks for the fitness standards you face at the start of training, and brings in boots and light webbing from week 5. Set the date to the day you start at Lympstone.",
  src:[SRC.rmTrain,SRC.rmCpc,SRC.rmPjft,SRC.aacc,SRC.rm30,SRC.bcRm],
  stages:[
   {n:"Before you join",k:"official",note:"The bleep test and rep figures are from the Royal Navy's page for officer candidates, so ask your careers adviser to confirm them for recruits.",rows:[["Bleep test","Level 10.8, at the pre-joining fitness assessment"],["Candidate Preparation Course, 5 days","At least 30 press-ups, 40 sit-ups and 4 pull-ups"],["Swim","150 m breaststroke without touching the sides or floor, 2 minutes treading water, a step off a 3 m platform, and out without the steps. No time limit"],["Confidence and determination","A first go at the endurance course, the high obstacle course and the bottom field"]]},
   {n:"First two weeks after orientation",k:"official",rows:[["Bleep test (MSFT)","Level 11"],["Pull-ups","5, overhand"],["Press-ups","40"],["Sit-ups","50"]]},
   {n:"During training",k:"older",note:"From accounts of training in 2013. The weeks and standards may have changed.",rows:[["Bottom field pass-out","30 ft rope climb, the assault course in 5 minutes, a 200 m fireman's carry in 90 seconds, and a full regain over the water tank"],["Battle swimming test","30 m breaststroke in kit, take off webbing and rifle, then tread water up to 3 minutes"],["Speed marches","4 miles in 40 minutes and 6 miles in 60 minutes with 21 lb and a rifle"],["Load carry","12 miles with 70 lb in 4:40"]]},
   CDO_TESTS],
  blocks:[{n:"Base",w:[1,6],f:"Running, bodyweight strength and swimming, in trainers. Boots and light webbing come in from week 5."},{n:"Specific",w:[7,12],f:"Bleep test pace, more reps to a cadence, rope climbs, swimming in clothes, and cross-country in boots."},{n:"Peak and taper",w:[13,16],f:"Test every entry standard in week 13 and again in week 14, then ease off so you start Lympstone fresh."}],
  ints:["Bleep test, or 2.4 km flat out. Note your score","6 × 400 m, 90 s rest","5 × 3 min hard, 2 min easy","30 min easy","10 × 200 m shuttles in 20 m lengths, 60 s rest","Bleep test: aim for level 10","5 × 800 m, 2 min rest","30 min easy","8 × 60 s hill reps","Bleep test: aim for level 10.8","5 × 1 km, 2 min rest","30 min easy","Test: bleep test, level 11 or better","6 × 400 m fast","4 × 400 m, relaxed","4 × 100 m strides"],
  sm:[0,0,0,0,[3,8,"13:00"],[4,8,"12:45"],[4,9.6,"12:30"],[3,8,"13:00"],[5,9.6,"12:15"],[5,9.6,"12:00"],[6,9.6,"12:10","Endurance course rehearsal: 6 miles, aim for 73 minutes"],[3,8,"13:00"],[6,9.6,"12:00","Test: 6 miles cross-country with 9.6 kg in under 73 minutes"],[4,9.6,"11:45"],[3,8,"13:00"],0],
  long:[4,5,6,4,6,7,8,5,8,9,10,5,8,9,5,3],
  reps:[[15,20,2],[18,25,2],[20,25,3],[15,20,2],[22,30,3],[25,35,3],[28,38,4],[20,25,3],[30,40,4],[32,42,4],[35,45,5],[25,30,3],[40,50,5],[40,50,5],[20,25,3],[15,20,2]],
  week(w){const e=CP_EASY(w),sm=this.sm[w-1],r=this.reps[w-1],t=w>=15,swim=Math.min(600,150+(w-1)*50);
   return [
    {d:"Mon",t:"Strength and ropes",x:[`Trap bar deadlift or back squat: ${CP_STR(w)}`,"Overhand pull-ups from a dead hang: 5 sets, stopping 1 short of failure",w<7?"Rope climbs: practise the foot lock, 4 short climbs":"Rope climbs: 3 × 30 ft if you can reach a rope","Farmer carry 4 × 40 m"]},
    {d:"Tue",k:1,t:"Run: speed",x:[this.ints[w-1],"10 min easy warm-up and cool-down"]},
    {d:"Wed",t:"Swim",x:[e||t?"150 m easy breaststroke, then 2 min treading water":`${swim} m breaststroke, with 150 m of it unbroken and no touching the sides`,w<5?"2 min treading water":"3 min treading water, in clothes if your pool allows","Practise stepping off a high board, and getting out without the steps"]},
    sm?{d:"Thu",k:1,t:`Boots: ${sm[0]} miles, ${sm[1]} kg`,x:[sm[3]||`Target ${sm[2]} min/mile over grass, mud and hills`,"Boots and webbing. Never go into deep or fast water, and never alone."]}:{d:"Thu",t:"Easy run",x:[w===16?"20 min easy":"30–40 min easy, conversational pace, in trainers"]},
    {d:"Fri",t:t?"Recovery":[13,14].includes(w)?"Entry standards test":"Bodyweight circuit",x:t?["20–30 min easy walk, mobility, check your feet"]:[`${[13,14].includes(w)?"One set each, to a steady cadence":`${e?2:3} rounds, 60 s rest`}: ${r[0]} press-ups, ${r[1]} sit-ups, ${r[2]} overhand pull-ups`,...([13,14].includes(w)?["That's the standard for the start of training"]:["Burpees 3 × 15, plank 3 × 60 s"]),...(w>=9&&!e?["Fireman's carry: 4 × 100 m with a partner, or a 40 kg sandbag"]:[])]},
    {d:"Sat",t:`Long run or hill walk: ${this.long[w-1]} miles`,x:["Easy, off-road, on rough and wet ground where you can"]},
    {d:"Sun",r:1,t:"Rest",x:["Rest, stretch, sort your feet and kit for next week"]}]}},
 aacc:{name:"All Arms Commando Course",short:"AACC",pick:"All Arms Commando (AACC)",
  intro:"The All Arms Commando Course is 13 weeks at the Commando Training Centre, straight after a 4-week preparation course at RM Chivenor. It's for trained personnel from any service, so the loads start early: you need the Potential Commando Physical Assessment (PCPA) and the swim test to begin, then you work up to the same four commando tests as Royal Marines recruits. This plan passes the PCPA first, then builds speed marches at 10 minutes a mile and the heavy load carry.",
  src:[SRC.aacc,SRC.bcAacc],
  stages:[
   {n:"To start: PCPA and swim test",k:"official",note:"All in webbing holding 15 lb, except where it says otherwise. You also need a map-reading test, an in-date annual combat marksmanship test and a weapon handling test.",rows:[["Run","1.5 miles in under 11:30"],["Rope climbs","Two 30 ft climbs: one in 15 lb webbing, one without"],["Bottom field assault course","One circuit in 5 minutes"],["Fireman's carry","200 m in 90 seconds"],["RM swim test","40 m in clothing, 3 minutes treading water, entry from 3 m"]]},
   {n:"Criteria tests on the course",k:"older",note:"From an account of the course in 2013. Check your joining instructions.",rows:[["Speed marches","4 miles in 40 minutes and 6 miles in 60 minutes with 9.5 kg and a rifle"],["Night load carry","12 miles with about 31 kg and a rifle in 4:40"],["Bottom field pass-off","Rope climb, assault course, fireman's carry and a full regain"]]},
   CDO_TESTS],
  blocks:[{n:"Base",w:[1,6],f:"Pass the PCPA standards: rope climbs, the 1.5-mile run, fireman's carries, plus the start of the speed marches."},{n:"Specific",w:[7,12],f:"Speed marches at 10 minutes a mile and long days on rough ground, with two loaded sessions a week from week 9."},{n:"Peak and taper",w:[13,16],f:"The 9-mile speed march test in week 13 and the 12-mile heavy load carry in week 14, then taper. The 30-miler comes at the end of the course, so the plan peaks at 24 miles."}],
  ints:["1.5 miles steady, note your time","6 × 400 m, 90 s rest","5 × 3 min hard, 2 min easy","30 min easy","6 × 600 m, 2 min rest","1.5-mile test: under 11:30","5 × 800 m, 2 min rest","30 min easy","6 × 800 m","1.5-mile test: under 11:00 to have margin","5 × 1 km, 2 min rest","30 min easy","6 × 400 m fast","1.5-mile test","4 × 400 m, relaxed","4 × 100 m strides"],
  sm:[0,[4,12,"11:00"],0,[4,10,"11:30"],0,"xc",0,[4,12,"11:00"],[6,14,"10:00","Criteria rehearsal: 6 miles in 60 minutes"],[8,14,"10:15"],[9,14,"10:00","9-mile rehearsal: even pace, aim for 90 minutes"],[4,12,"10:45"],[9,14,"10:00","Test: 9 miles with 14 kg in 90 minutes or less"],"xc",[4,12,"10:30"],[3,10,"11:00","Short and easy, early in the week"]],
  long:[[10,15,"16:00"],0,[12,15,"16:00"],0,[12,20,"18:00","Load carry: heavier and slower, walking only"],0,[18,15,"15:30","Rough ground, Dartmoor-style if you can"],0,[18,15,"15:30"],[12,25,"20:00","Load carry: 12 miles in about 4 hours, walking only. Finish in the dark"],[24,15,"15:30","Long day as a small group, on rough ground"],0,[14,16,"15:00"],[12,30,"22:00","Load carry test: 12 miles in under 4:40, walking only. Drop to 25 kg if your back, hips or feet complain"],0,0],
  week(w){const e=CP_EASY(w),sm=this.sm[w-1],L=this.long[w-1],xc=sm==="xc";
   return [
    {d:"Mon",t:"Strength A and ropes",x:[`Trap bar deadlift or back squat: ${CP_STR(w)}`,`Weighted pull-ups: ${CP_STR(w)}`,w<7?"Rope climbs: 4 × 1 climb, legs and arms; practise the rope technique":"Rope climbs: 3 × 30 ft, one wearing 15 lb webbing","Farmer carry 4 × 40 m"]},
    {d:"Tue",t:"Run",x:[this.ints[w-1],"10 min easy warm-up and cool-down"]},
    xc?{d:"Wed",k:1,t:"Endurance course practice",x:["6 miles cross-country in boots and 9.6 kg webbing, through mud and shallow water only where it's safe","Aim for under 73 minutes","Never go into deep or fast water, and never alone"]}:
     sm?{d:"Wed",k:1,t:`Speed march: ${sm[0]} miles, ${sm[1]} kg`,x:[sm[3]||`Target ${sm[2]} min/mile`,"Webbing and daysack. Shuffle the flats, walk hard up hills. The test is done as a formed body, so practise holding an even pace."]}:CP_NOFAST(w,L),
    {d:"Thu",t:"Strength B",x:["Rear-foot-elevated split squat 3 × 8 each leg, Romanian deadlift 3 × 8","Fireman's carry: 4 × 200 m, aiming for 90 seconds each","Bent-over row 3 × 8, press-ups 3 × max","Assault course practice if you can reach one: one circuit against the clock"]},
    {d:"Fri",t:e||w>=15?"Recovery":"Swim",x:[e||w>=15?"20–30 min easy walk or swim, mobility, check your feet":`Swim ${Math.min(40,20+w*2)} min continuous, then 3 min treading water${w>=5?", in clothes if your pool allows":""}`]},
    L?{d:"Sat",k:1,t:`Long march: ${L[0]} miles, ${L[1]} kg`,x:[L[3]||`About ${L[2]} min/mile on mixed ground`,"Weight excludes water. Practise eating and drinking on the move."]}:CP_NOLONG(w,xc?[6,9.6]:sm),
    {d:"Sun",r:1,t:"Rest",x:["Rest, stretch, sort your feet and kit for next week"]}]}}
};
S.cprep=store.get("cprep",{c:"ranger",date:"",done:{},wk:1});KEYS.push("cprep");
/* The shared commando plan ("cdo") became separate Royal Marines and AACC plans: move old choices and ticks across. */
(function(){const to=store.get("goal","")==="rm"||(S.tier&&S.tier.id==="rm")?"rm":"aacc",dn=S.cprep.done||(S.cprep.done={}),old=Object.keys(dn).filter(k=>k.startsWith("cdo:"));
  if(S.cprep.c!=="cdo"&&!old.length)return;old.forEach(k=>{dn[to+k.slice(3)]=dn[k];delete dn[k]});if(S.cprep.c==="cdo")S.cprep.c=to;save()})();
const STAGE_KIND={official:["official","Published"],older:["unofficial","Older account"]};
function stagesHTML(P){return P.stages?`<details class="card kitlist cp-tests"><summary><h3>Every test, stage by stage</h3></summary><div class="stdlist">${P.stages.map(x=>{const k=STAGE_KIND[x.k];
  return `<div class="std"><div class="std-h"><b>${esc(x.n)}</b>${k&&x.rows.length?`<span class="pill std-${k[0]}">${k[1]}</span>`:""}</div>${x.rows.length?`<dl class="cp-tl">${x.rows.map(([n,v])=>`<div><dt>${esc(n)}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl>`:""}${x.note?`<small>${esc(x.note)}</small>`:""}</div>`}).join("")}</div></details>`:""}
const cpStart=()=>S.cprep.date?monday(addD(parseD(S.cprep.date),-112)):null;
function cpWeekNow(){const start=cpStart();if(!start)return null;const w=wkIdx(today(),start)+1;return w>=1&&w<=16?w:w<1?0:17}
function renderCprep(){const box=$("#cprepBox");if(box)box.innerHTML=cprepHTML(S.cprep.c,true,"cpDate")}
/* pick: show the course buttons (Pathway screen); the Plan tab fixes the course to the pathway */
function cprepHTML(c,pick,dateId){const P=CPLAN[c],now=cpWeekNow();
  if(now&&now<=16&&!S.cprep.pinned)S.cprep.wk=now;const w=S.cprep.wk||1,B=P.blocks.find(b=>w>=b.w[0]&&w<=b.w[1]);
  const start=cpStart(),on=planOn(today()),mine=on&&on.kind==="cp"&&on.id===c&&on.w===w;
  const days=cpDays(c,w).map((x,i)=>{const k=`${c}:${w}:${i}`,dn=!!S.cprep.done[k];return `<div class="cp-day${x.k?" key":""}${x.r?" rest":""}${dn?" done":""}">${x.r?"<span></span>":`<label class="hit"><input type="checkbox" data-cpdone="${k}" ${dn?"checked":""} aria-label="Done: ${esc(x.d)} ${esc(x.t)}"></label>`}<div><span class="dn">${x.d}${start?" · "+fmtD(addD(start,(w-1)*7+i)):""}</span><b>${esc(x.t)}</b>${dayLines(x,"cp",k)}${mine&&!x.r&&adCpTab(x)?`<a class="btn" href="#track" data-trk="cp:${k}" style="justify-self:start;margin-top:6px" aria-label="Record ${esc(x.t)}">Record</a>`:""}</div></div>`}).join("");
  return `<div class="card">${pick?`<div class="filters" role="group" aria-label="Course" style="margin-top:0">${Object.entries(CPLAN).map(([id,c])=>`<button data-cpc="${id}" aria-pressed="${S.cprep.c===id}">${esc(c.pick||c.short)}</button>`).join("")}</div>`:""}
    <p>${esc(P.intro)}</p><p class="muted" style="font-size:var(--t3)">Sources: ${P.src.map(([l,u])=>`<a href="${u}" target="_blank" rel="noopener">${esc(l)}</a>`).join(", ")}. Check the joining instructions for your course: they take priority over this plan.</p>
    <div class="field" style="max-width:260px"><label for="${dateId}">${esc(P.short)} course start date</label><input type="date" id="${dateId}" data-cpdate value="${esc(S.cprep.date)}"></div>
    ${P.aims?`<div class="ctl"><span>Your date is for</span><div class="seg" role="group" aria-label="Which course the date is for">${P.aims.map(([k,l,sm])=>`<button data-cprq="${k}" aria-pressed="${(S.cprep.rq||P.aims[0][0])===k}">${l}<span class="s">${sm}</span></button>`).join("")}</div></div>`:""}
    <p class="muted" style="font-size:var(--t3)">${now===null?"Add your start date to put the weeks on a calendar.":now===0?`The plan starts on ${fmtD(start)}. Until then, keep working through your current tier.`:now>16?"Your start date has passed. When the course is over, tell Bergen how it went on <a href=\"#today\">Today</a>.":`This is week ${now} of 16.`}</p></div>
   ${stagesHTML(P)}
   <div class="tl-track">${P.blocks.map(b=>`<button class="cp-seg" data-cpwk="${b.w[0]}" aria-pressed="${b===B}"><span class="n">${esc(b.n)}</span><span class="d">Weeks ${b.w[0]}–${b.w[1]}</span></button>`).join("")}</div>
   <div class="card"><div class="ch"><h3>${esc(B.n)}: week ${w}${CP_EASY(w)?" (easy week)":""}</h3></div><p class="muted">${esc(B.f)}</p>${mine&&adNote()?`<div class="weeknote">${adNote()}</div>`:""}
    <div class="cp-weeks" role="group" aria-label="Week">${Array.from({length:16},(_,i)=>`<button data-cpwk="${i+1}" aria-pressed="${i+1===w}" class="${i+1===now?"now":""}">${i+1}</button>`).join("")}</div>
    <div class="cp-days" style="margin-top:12px">${days}</div>
    <p class="muted" style="font-size:var(--t2);margin-top:10px">Orange = key session, green = supporting session, as in the main plan. Swap days to fit your week, but keep a day between the two key sessions. Easy weeks are on purpose. Stop and get checked if anything hurts sharply. See <a href="#demos">Exercise demos</a> for the lifts and <a href="#tips">TAB'ing tips</a> for loads and feet.</p></div>`}
document.addEventListener("click",ev=>{const t=ev.target;
  const c=t.closest("[data-cpc]");if(c){S.cprep.c=c.dataset.cpc;S.cprep.pinned=false;save();renderCprep();return}
  const rq=t.closest("[data-cprq]");if(rq){S.cprep.rq=rq.dataset.cprq;save();renderCprep();renderPathPlan();renderToday();return}
  const wk=t.closest("[data-cpwk]");if(wk){S.cprep.wk=+wk.dataset.cpwk;S.cprep.pinned=true;save();renderCprep();renderPathPlan();return}});
document.addEventListener("change",ev=>{const t=ev.target;
  if(t.dataset.cpdate!==undefined){planMoved();S.cprep.date=t.value;S.cprep.pinned=false;save();renderCprep();renderPathPlan();return}
  if(t.dataset.cpdone){if(t.checked)S.cprep.done[t.dataset.cpdone]=1;else delete S.cprep.done[t.dataset.cpdone];save();t.closest(".cp-day").classList.toggle("done",t.checked)}});

function renderTiers(){
  const box=$("#tierBox");if(!box)return;renderCprep();
  if(!S.tier){box.innerHTML=`<div class="card"><h3>Find your starting tier</h3><p>Pick the tier that matches what you can do now. Each one ends with a test TAB; pass it to move up.</p>
    <div class="tierpick">${TIERS.map(T=>`<button class="btn" data-tierset="${T.id}"><b>${esc(T.name)}</b><small>${esc(T.sub)}</small></button>`).join("")}</div>
    <p class="muted" style="font-size:var(--t3)">Not sure? Start at Foundation if you've never TAB'd or carry under 10 kg, and Intermediate if you already TAB with 10–20 kg.</p></div>${standardsCard()}`;return}
  const T=TIER[S.tier.id],w=tierWeek(),r=S.tier.tests[T.id],nx=nextTierId(T.id);
  const live=(planOn(today())||{}).kind==="tier",weeks=T.plan.map((wk,wi)=>{const n=wi+1,last=n===T.weeks;
    return `<details class="tweek"${n===w&&live?" open":""}><summary><b>Week ${n}</b>${n===w&&live?` <span class="tag key">This week</span>`:""}<span class="muted">${[...wk.map(x=>`${x[0]} mi`),...(last?["test"]:[])].join(" · ")}</span></summary>
      ${tierTabs(n).map(({key:k,t:{mi,kg,pace,what,eased}})=>{const d=S.tier.done[k];return `<div class="ttab"><label><input type="checkbox" data-tierdone="${k}" ${d?"checked":""}><span><b>${mi} miles · ${kg} kg · ${pace} min/mile${eased?" · eased":""}</b><small>${esc(what)}</small></span></label><a class="btn" href="#track" data-trk="${k}" aria-label="Record this TAB">Record</a></div>`}).join("")}
      ${last?`<div class="ttab test"><span><b>Test: ${esc(T.test.title)}</b><small>${esc(T.test.how)}</small></span><a class="btn solid" href="#track" data-trk="tiertest:${T.id}">Record test</a></div>`:""}</details>`}).join("");
  const rx=tierRec||{mi:String(T.test.mi),kg:String(T.test.kg),time:"",date:isoLocal(today()),d2:false};tierRec=rx;
  const run=planOn(today()),dated=run&&run.kind!=="tier"?run:null,over=!dated&&wkIdx(today(),parseD(S.tier.start))>=T.weeks;
  box.innerHTML=`${dated?`<div class="card" id="tierDated"><div class="ch"><h3>You're on the ${esc(dated.kind==="uksf"?dated.ph.name:CPLAN[dated.id].short+" course")} plan</h3></div><p>Your training comes from that plan, on <a href="#today">Today</a> and <a href="#plan">Plan</a>. Don't add the TABs on this screen to it. Use this screen for the tier tests, your readiness score and the standards.</p></div>`:""}<div class="card tiernow"><div class="ch"><h3>${esc(T.name)}</h3><span class="muted mono">${dated?"your tier":over?`all ${T.weeks} weeks done`:`week ${w} of ${T.weeks}`}</span></div>
    <p>${esc(T.goal)}</p>
    ${dated?"":`<div class="bar" role="img" aria-label="Week ${w} of ${T.weeks}"><i style="width:${w/T.weeks*100}%"></i></div>`}
    <h4>By the end of this tier</h4><ul class="tlist">${T.skills.map(s=>`<li>${esc(s)}</li>`).join("")}</ul>
    ${T.id==="foundation"?`<p class="muted" style="font-size:var(--t3)">New to this? Read <a href="#tips">TAB'ing tips</a> before your first TAB.</p>`:""}</div>
    ${tierMsg?`<div class="warn${tierMsg.startsWith("Passed")?" ok":""}">${esc(tierMsg)}</div>`:""}
    ${readyCard(T.id)}
    ${fitCard(T.id)}
    ${dated?`<details class="card kitlist"><summary><h3>This tier's TABs, for reference</h3></summary>`:`<div class="card"><div class="ch"><h3>TABs</h3><span class="muted" style="font-size:var(--t3)">Tick each one or record it with GPS</span></div>`}${weeks}
      <p class="muted" style="font-size:var(--t2)">Weights are the bergen without food and water. Paces are a guide: on steep or rough ground, effort matters more than the watch. Easy weeks are on purpose, so take them.</p>${dated?"</details>":"</div>"}
    ${T.id==="patrol"?robPatrol():""}
    <div class="card testcard"><div class="ch"><h3>Tier test</h3>${r?`<span class="tag ${r.pass?"sup":"key"}">${r.pass?"Passed":"Not yet"}</span>`:""}</div>
      <p><b>${esc(T.test.title)}.</b> ${esc(T.test.how)}</p>
      <p class="muted" style="font-size:var(--t3)">${esc(T.test.basis)}${T.test.src?` Sources: ${T.test.src.map(([l,u])=>`<a href="${u}" target="_blank" rel="noopener">${esc(l)}</a>`).join(", ")}.`:""}</p>
      ${r?`<p>Last attempt ${fmtD(parseD(r.date))}: ${r.mi} mi, ${r.kg} kg, ${hm(r.min)}.</p>`:""}
      <details${r?"":" open"}><summary class="sum">Enter a test result</summary>
        <div class="ci-grid"><div class="field"><label for="trDate">Date</label><input type="date" id="trDate" data-trf="date" value="${esc(rx.date)}"></div>
        <div class="field"><label for="trMi">Miles</label><input type="number" id="trMi" data-trf="mi" data-u="mi" inputmode="decimal" step="0.1" value="${esc(uIn(rx.mi))}"></div>
        <div class="field"><label for="trKg">Bergen (kg)</label><input type="number" id="trKg" data-trf="kg" inputmode="decimal" step="0.5" value="${esc(rx.kg)}"></div>
        <div class="field"><label for="trTime">Time (h:mm)</label><input type="text" id="trTime" data-trf="time" inputmode="decimal" placeholder="${Math.floor(T.test.min/60)}:${String(T.test.min%60).padStart(2,"0")}" value="${esc(rx.time)}"></div></div>
        ${T.id==="patrol"?`<label class="tog"><input type="checkbox" data-trf="d2" ${rx.d2?"checked":""}><span>I did the 8 miles the next morning too</span></label>`:""}
        <div class="ci-acts" style="margin-top:8px"><button class="btn solid" data-tiertest>Save result</button></div></details>
      ${testPassed(T.id)&&nx?`<button class="btn solid" data-tierset="${nx}" style="justify-self:start">Move up to ${esc(TIER[nx].name)}</button>`:""}</div>
    ${tierLadder()}${standardsCard()}`;
}
function tierLadder(){
  const cur=S.tier?S.tier.id:null,un=S.tier?S.tier.unlocked||0:0;
  const row=(T)=>{const r=rung(T.id),open=r<=un||(T.id==="bac"&&un>=3),isCur=T.id===cur,p=testPassed(T.id);
    return `<div class="rung${isCur?" cur":""}${open?"":" locked"}"><span class="rn">${T.track==="uksf"?"5":r+1}</span><span><b>${esc(T.name)}</b><small>${esc(T.sub)} · ${T.weeks} weeks · test: ${esc(T.test.title)}</small></span>
      ${isCur?`<span class="tag key">Current</span>`:p?`<span class="tag sup">Passed</span>`:open?`<button class="btn" data-tierset="${T.id}">Switch</button>`:`<button class="btn" data-tierforce="${T.id}" title="Pass the tier below first, or start here if you're sure">Start anyway</button>`}</div>`};
  return `<details class="card kitlist" id="ladder"${S.tier?"":" open"}><summary><h3>The ladder: every tier</h3></summary>
    ${TIERS.filter(t=>!t.track).map(row).join("")}<div class="rungsplit"><small class="muted">Tier 4 splits by course</small>${TIERS.filter(t=>t.track==="specialist").map(row).join("")}</div>
    <div class="rungsplit"><small class="muted">Tier 5: UKSF Selection, BACs (the Briefing Course) then the Hills (the aptitude phase). Meant for after you've passed Patrol</small>${TIERS.filter(t=>t.track==="uksf").map(row).join("")}</div>
    <div class="rung"><span class="rn">★</span><span><b>Day by day on the Plan tab</b><small>The Plan tab follows your course: BACs and the Hills for UKSF Selection, or the prep plan for your own course</small></span><a class="btn" href="#plan">Plan</a></div>
    ${tierMsg&&tierMsg.startsWith("Tap")?"":""}<p class="muted" style="font-size:var(--t2)">Take the tiers in order: pass a tier's test, then move up. No tier is locked. If you can already pass the test for the tier below, tap Start anyway twice.</p></details>`;
}
function parseHM(x){x=String(x||"").trim();let m=/^(\d+):(\d{1,2})$/.exec(x);if(m)return +m[1]*60+ +m[2];m=/^(\d+(?:\.\d+)?)$/.exec(x);return m?+m[1]:null}
function saveTierTest(){const T=TIER[S.tier.id],rx=tierRec,mins=parseHM(rx.time);if(!(mins>0)||!(+rx.mi>0)){tierMsg="Enter the miles and your time as h:mm.";renderTiers();return}
  if(T.id==="patrol"&&!rx.d2){tierMsg="Day 1 saved. The Patrol test also needs the 8-mile TAB the next morning: tick it when it's done, then save again.";S.tier.tests[T.id]={date:rx.date,mi:+rx.mi,kg:+rx.kg,min:mins,pass:false};save();renderTiers();return}
  const pass=recordTest(T.id,+rx.mi,+rx.kg,mins,rx.date);tierMsg=pass?`Passed. ${nextTierId(T.id)?`${TIER[nextTierId(T.id)].name} is next.`:"That's the top of the ladder: you're ready for the course."}`:`Not yet: the standard is ${T.test.title}. Repeat the last two weeks and try again.`;tierRec=null;renderTiers()}
/* Today: the pathway tab when there's no Selection plan */
function tierToday(){if(!S.tier)return null;const T=TIER[S.tier.id],w=tierWeek(),tabs=tierTabs(w),off=S.moves[`tier:${T.id}:${w}`],on=off&&new Set(tierDays(T.id,w).days.map(x=>x.key)),nx=tabs.find(x=>!S.tier.done[x.key]&&(!on||on.has(x.key)));
  if(nx)return {t:`${T.name} week ${w}: ${nx.t.mi} miles with ${nx.t.kg} kg`,s:`${nx.t.what}, ${nx.t.pace} min/mile`,href:"#track",attr:`data-trk="${nx.key}"`,ic:"i-track"};
  if(w===T.weeks&&!testPassed(T.id))return {t:`${T.name} test: ${T.test.title}`,s:T.test.how,href:"#track",attr:`data-trk="tiertest:${T.id}"`,ic:"i-track"};
  return {t:`${T.name}: this week's TABs are done`,s:"Rest, stretch and look after your feet.",href:"#tiers",ic:"i-recovery",calm:true}}
function tierWeekCard(){const T=TIER[S.tier.id],w=tierWeek(),tabs=tierTabs(w);
  return `<details class="card kitlist" id="wkTabs"${wkTabsOpen?" open":""}><summary><h3>This week's TABs</h3><span class="muted">${tabs.length?`${tabs.filter(x=>S.tier.done[x.key]).length} of ${tabs.length} done`:"Test week"}</span></summary>
    ${tabs.map(x=>`<div class="ttab"><label><input type="checkbox" data-tierdone="${x.key}" ${S.tier.done[x.key]?"checked":""}><span><b>${x.t.mi} miles · ${x.t.kg} kg · ${x.t.pace} min/mile${x.t.eased?" · eased":""}</b><small>${esc(x.t.what)}</small></span></label><a class="btn" href="#track" data-trk="${x.key}">Record</a></div>`).join("")}
    ${w===T.weeks?`<div class="ttab test"><span><b>Test: ${esc(T.test.title)}</b><small>${esc(T.test.how)}</small></span><a class="btn solid" href="#track" data-trk="tiertest:${T.id}">Record test</a></div>`:""}</details>`}
document.addEventListener("change",ev=>{if(ev.target.dataset.tierdone&&ev.target.closest("#v-today"))renderToday()});

/* ================= Plan tab by pathway ================= */
/* The Plan tab follows the course you're training for. "BACs and the Hills" is the everyday name for UKSF Selection only,
   so the BACs/Hills 6-block plan shows only on that pathway; every other course gets its own name and its own plan.
   Names come from open sources: Soldier magazine and Wikipedia (UKSF), army.mod.uk (Ranger, Cambrian), Wikipedia (P Company),
   royalnavy.mod.uk (Royal Marines, AACC), HAC and Army Jobs (STA), ParaData and Army Jobs (Pathfinders). */
const PATHS={
 uksf:{name:"UKSF Selection",road:"The road to Selection: BACs and the Hills",stages:["foundation","intermediate","patrol","bac","hills"],
  aka:"Known as BACs and the Hills. BACs is the UKSF Briefing Course, the six-day entry course. The Hills is the aptitude phase in the Brecon Beacons, with the Fan Dance at the end of week one and the Long Drag at the end."},
 ranger:{name:"Ranger Qualification Course",road:"The road to the Ranger Regiment",stages:["foundation","intermediate","patrol","ranger"],cp:"ranger",
  aka:"Known as the RQC. You start with the Ranger Preparation Course (RPC), then the Initial Assessment, RQC(IA), with its day-one 15 km march, then the full Ranger Qualification Course."},
 sta:{name:"STA Patrols Course",road:"The road to STA patrols",stages:["foundation","intermediate","patrol","sta"],cp:"sta",
  aka:"Known as the Patrols Course, or the SRPC (Surveillance and Reconnaissance Patrols Course) in the Reserve. Passing makes you a Special Observer."},
 para:{name:"Parachute Regiment recruit course",road:"The road to the Parachute Regiment",stages:["foundation","intermediate","para"],cp:"para",
  aka:"For civilians joining the Parachute Regiment at Catterick: basic training, then the PARA Combat Infantry Course, with P Company on the way to the maroon beret and your wings. Already serving in another cap badge? Choose All Arms Pre-Parachute Selection."},
 pcoy:{name:"All Arms Pre-Parachute Selection",road:"The road to All Arms P Company",stages:["foundation","intermediate","patrol","pcoy"],cp:"pcoy",
  aka:"Known as AAPPS or All Arms P Company, run by Pegasus Company (P Coy) for serving soldiers and officers of any cap badge. It ends in Test Week: the 10-miler, the trainasium, the log race, the steeplechase, the 2-miler, the 20-miler, the stretcher race and milling. Joining the Parachute Regiment as a recruit? Choose the recruit course."},
 pf:{name:"Pathfinder Selection Cadre",road:"The road to the Pathfinder Platoon",stages:["foundation","intermediate","patrol","pf"],cp:"pf",
  aka:"Known as the Cadre, or PF Cadre: selection for the Pathfinder Platoon of 16 Air Assault Brigade. It's for serving soldiers of any cap badge, lasts about six weeks, and its hills week ends with a 40-mile march. The Army doesn't publish the pass standard."},
 rm:{name:"Royal Marines Commando recruit training",road:"The road to the Green Beret",stages:["foundation","intermediate","rm"],cp:"rm",
  aka:"32 weeks at Lympstone (CTCRM), after a fitness assessment and the five-day Candidate Preparation Course. It ends with the four commando tests: the endurance course, the Tarzan assault course, the 9-mile speed march and the 30-miler on Dartmoor."},
 aacc:{name:"All Arms Commando Course",road:"The road to the All Arms Commando Course",stages:["foundation","intermediate","patrol","aacc"],cp:"aacc",
  aka:"Known as the AACC. You need the PCPA (Potential Commando Physical Assessment) and the swim test to start, then the same four commando tests as Royal Marines recruits, for the Green Beret."},
 cambrian:{name:"Exercise Cambrian Patrol",road:"The road to Cambrian Patrol",stages:["foundation","intermediate","patrol"],
  aka:"Known as Ex Cambrian Patrol, or just Cambrian: the Army's long-distance patrolling test over the Welsh hills, about 48 hours as a patrol of eight."},
 general:{name:"Getting fit to TAB",road:"The road to TAB'ing fitness",stages:["foundation","intermediate","patrol"],
  aka:"No course in mind yet. These tiers build the base every course needs; pick a course when you're ready and this plan follows it."}};
const PATH_ORDER=["uksf","para","pcoy","pf","rm","aacc","ranger","sta","cambrian","general"];
const STAGE_NAME={foundation:"Foundation",intermediate:"Intermediate",patrol:"Patrol",ranger:"Ranger course prep",sta:"STA patrols prep",para:"Para recruit prep",pcoy:"All Arms P Company prep",pf:"Pathfinder Cadre prep",rm:"RM recruit prep",aacc:"AACC prep",bac:"BACs",hills:"Hills"};
function pathId(){const t=S.tier&&S.tier.id,g=store.get("goal","");
  if(t==="bac"||t==="hills")return "uksf";if(t&&SPEC.has(t))return t;
  if(g==="selection")return "uksf";if(PATHS[g])return g;
  if(S.bac||S.sel||!t)return "uksf";return "general"}
function setPath(pid){store.set("goal",pid==="uksf"?"selection":pid);const P=PATHS[pid],t=S.tier&&S.tier.id;
  if(S.tier&&!P.stages.includes(t)){const r=rung(t),pick=P.stages.find(id=>rung(id)>=Math.min(r,3))||P.stages[P.stages.length-1];setTier(pick)}
  else if(S.tier&&SPEC.has(pid)){S.tier.spec=pid;save()}
  planStage=null}
let planStage=null,planSeen=null,planWk=null;
const P_STR={foundation:[["Goblet squat 3 × 10","Press-ups 3 × 10, band or inverted rows 3 × 10","Seated medicine ball throws 4 × 4 (4 kg), flat out with full rest","Step-ups 3 × 10 each leg, farmer carry 3 × 30 m"],["Romanian deadlift 3 × 10, split squat 3 × 8 each leg","Plank 3 × 30 s, side plank 3 × 20 s each side","Calf raises 3 × 15, slow on the way down"]],
 intermediate:[["Back squat or trap bar deadlift 4 × 6","Pull-ups 4 × 5 (band if you need it), push press 3 × 6","Loaded step-ups 3 × 10 each leg, farmer carry 4 × 60 m, building towards two 22 kg cans"],["Broad jumps 4 × 3, then seated medicine ball throws 4 × 4 (4 kg), with full rest","Romanian deadlift 3 × 8, rear-foot-elevated split squat 3 × 8 each leg","Bent-over row 3 × 8, press-ups 3 × max","Core: leg raises, side plank and back extensions, 3 rounds"]],
 patrol:[["Trap bar deadlift or back squat 4 × 5","Weighted pull-ups 4 × 5, push press 3 × 5","Loaded step-ups 3 × 10 each leg, farmer carry 4 × 40 m"],["Romanian deadlift 3 × 8, split squat 3 × 8 each leg","Bent-over row 3 × 8, press-ups 3 × max","Core and calves: side plank, back extensions, slow calf raises, 3 rounds"]]};
function tierDays(id,w){const T=TIER[id],cur=S.tier&&S.tier.id===id,tabs=cur?tierTabs(w):T.plan[w-1].map(([mi,kg,pace,what],i)=>({key:null,t:{mi,kg,pace,what}})),
  easy=tabs.some(x=>/^Easy/.test(x.t.what)),last=w===T.weeks,str=P_STR[id]||P_STR.patrol,mins=x=>{const r=paceRange(x.t.pace);return r?` · about ${hm(x.t.mi*r[0])}`:""};
  const tab=(d,x)=>({d,k:1,t:`TAB: ${x.t.mi} miles with ${x.t.kg} kg`,x:[`${x.t.what}${x.t.eased?" (eased)":""}`,`${x.t.pace} min/mile${mins(x)}. Weight excludes food and water.`],key:x.key});
  /* one tab goes on Saturday; two go Tuesday and Saturday, or Saturday and Sunday for a back-to-back weekend */
  const b2b=tabs.length>1&&/Sunday/.test(tabs[1].t.what),fast=tabs.length>1&&!b2b?tabs[0]:null,sat=fast?tabs[1]:tabs[0],sun=b2b?tabs[1]:null;
  const days=[{d:"Mon",t:"Strength A",x:easy||last?[(last?"Easy week before your test":"Easy week")+": one set of each exercise below, at a weight that feels easy, then 15 minutes of mobility",...str[0].map(l=>l.replace(/\b\d+ × (\d+|max)/g,"1 × $1"))]:str[0]},fast?tab("Tue",fast):{d:"Tue",t:id==="foundation"?"Brisk walk":"Hill walk or easy run",x:[id==="foundation"?"30–45 min without the bergen":"40–60 min without the bergen, on hills if you can",id!=="foundation"&&!easy&&!last&&tabs.length===1&&!sat.t.eased?optTab(sat.t.mi,sat.t.kg):"One loaded TAB this week is enough"]},
   {d:"Wed",t:id==="foundation"?"Easy walk or run":"Easy run",x:[id==="foundation"?"20–30 min, conversational pace":"30–40 min, conversational pace","Check your feet and boots afterwards"]},
   {d:"Thu",t:last||easy?"Mobility and core":"Strength B",x:last||easy?["20 min mobility, then leg raises, side plank and back extensions, 2 rounds"]:str[1]},
   {d:"Fri",r:1,t:"Rest",x:["Rest, sort your feet and pack for the weekend"]}];
  if(last)days.push({d:"Sat",k:1,t:`Test: ${T.test.title}`,x:[T.test.how],key:`tiertest:${id}`,test:1});else if(sat)days.push(tab("Sat",sat));else days.push({d:"Sat",t:"Easy walk",x:["45 min, no load"]});
  days.push(sun?tab("Sun",sun):last&&id==="patrol"?{d:"Sun",k:1,t:"Test, day two: 8 miles",x:["The morning after, with the same bergen. Tick it when you enter your result."]}:{d:"Sun",r:1,t:"Rest",x:["Rest, stretch, and plan next week's routes"]});
  /* strength days have no tab to record, so they get a done key of their own */
  const D=fitDays(id,w,days,tabs.some(x=>x.t.eased));
  return {T,days:(cur?adMoved(`tier:${id}:${w}`,D):D).map((x,i)=>cur&&exDay(x)?{...x,dk:`day:${id}:${w}:${i}`}:x),cur}}
function tierPlanHTML(id){const {T,days,cur}=tierDays(id,planWk),w=planWk,now=cur?tierWeek():0,start=cur?parseD(S.tier.start):null;
  const rows=days.map((x,i)=>{const dk=x.key||x.dk,dn=dk&&!x.test&&cur&&S.tier.done[dk];const tick=dk&&!x.test&&cur?`<label class="hit"><input type="checkbox" data-tierdone="${dk}" ${dn?"checked":""} aria-label="Done: ${esc(x.d)} ${esc(x.t)}"></label>`:"<span></span>";
   const rec=x.key&&cur?`<a class="btn${x.test?" solid":""}" href="#track" data-trk="${x.key}" style="justify-self:start;margin-top:6px">${x.test?"Record test":"Record"}</a>`:"";
   return `<div class="cp-day${x.k?" key":""}${x.r?" rest":""}${dn?" done":""}">${tick}<div><span class="dn">${x.d}${start?" · "+fmtD(addD(monday(start),(w-1)*7+i)):""}</span><b>${esc(x.t)}</b>${dayLines(x,"tier",x.dk)}${fitLine(x,cur)}${rec}</div></div>`}).join("");
  return `<div class="card"><div class="ch"><h3>${esc(T.name)}: week ${w} of ${T.weeks}</h3>${cur?`<span class="tag key">Your tier</span>`:`<a class="btn" href="#tiers">Pathway</a>`}</div><p class="muted">${esc(T.goal)}</p>${cur&&w===now&&planOn(today())?.kind==="tier"&&adNote()?`<div class="weeknote">${adNote()}</div>`:""}
    <div class="cp-weeks" role="group" aria-label="Week">${Array.from({length:T.weeks},(_,i)=>`<button data-pwk="${i+1}" aria-pressed="${i+1===w}" class="${i+1===now?"now":""}">${i+1}</button>`).join("")}</div>
    <div class="cp-days" style="margin-top:12px">${rows}</div>
    <p class="muted" style="font-size:var(--t2);margin-top:10px">${cur?"Ticks here and on the Pathway screen are the same.":"This is a preview: you're not on this tier yet. Switch on the Pathway screen."} Orange = key session, green = supporting. Swap days to fit your week, but keep a day between TABs unless the plan says back-to-back. Pass the test at the end to move up.</p></div>`}
function renderPathPlan(){const box=$("#pathPlan");if(!box)return;$("#planRehab").innerHTML=rhBanner(true);const pid=pathId(),P=PATHS[pid],st=P.stages,cur=S.tier&&S.tier.id;
  if(planSeen!==cur){planSeen=cur;planStage=null}
  if(!planStage||!st.includes(planStage)){planStage=st.includes(cur)?cur:pid==="uksf"?(BYID[S.phase]&&BYID[S.phase].group==="hills"?"hills":"bac"):st[st.length-1];planWk=null;
    if(pid==="uksf"&&(cur==="bac"||cur==="hills")&&!S.bac&&!S.sel&&(BYID[S.phase].group==="hills")!==(cur==="hills")){S.phase=cur==="hills"?"hgpp":"bgpp";S.week=1;save();renderTimeline();renderPhase()}}
  const main=pid==="uksf"&&(planStage==="bac"||planStage==="hills");if(main&&BYID[S.phase]&&S.phase!=="maint")planStage=BYID[S.phase].group==="hills"?"hills":"bac";const T=TIER[planStage];
  if(!planWk)planWk=planStage===cur?tierWeek():1;
  $("#planTitle").textContent=P.road;$("#timeline").hidden=!main;$("#phase").hidden=!main;
  const seg=id=>`<button class="cp-seg" data-pstage="${id}" aria-pressed="${id===planStage}">${id===cur?'<span class="pill now">You</span>':""}<span class="n">${esc(STAGE_NAME[id])}</span><span class="d">${id==="bac"?"16 weeks to BACs":id==="hills"?"24 weeks to the Hills":SPEC.has(id)&&P.cp?"16 weeks to the course":`${TIER[id].weeks} weeks`}</span></button>`;
  let body="";
  if(main)body=`<p class="muted" style="font-size:var(--t3);margin:6px 0 0">Six 8-week blocks worked back from your BACs and Hills dates${S.bac||S.sel?"":" (add them in <a href=\"#settings\">Settings</a>)"}. Tap a block to open it.</p>`;
  else if(SPEC.has(planStage)&&P.cp)body=cprepHTML(P.cp,false,"cpDatePl")+`<p class="muted" style="font-size:var(--t3)">The ${T.weeks}-week tier TABs and the ${esc(T.test.title.toLowerCase())} test are on the <a href="#tiers">Pathway</a> screen.</p>`;
  else if(T)body=tierPlanHTML(planStage)+(planStage==="patrol"?robPatrol():"");
  const unset=!S.tier&&!S.bac&&!S.sel&&!store.get("goal","");
  box.innerHTML=`${unset?`<div class="card" id="planUnset"><div class="ch"><h3>This is an example, not your plan</h3></div><p>You haven't chosen what you're training for, so this shows the UKSF Selection plan. It's far too hard to start on if you're new to TAB'ing.</p><button class="btn solid" data-onboard style="justify-self:start">Set up my plan</button></div>`:""}<p style="max-width:72ch;margin-top:4px">${esc(P.aka)}</p>
   <div class="field" style="max-width:320px"><label for="pathPick">Training for</label><select id="pathPick">${PATH_ORDER.map(k=>`<option value="${k}"${k===pid?" selected":""}>${esc(PATHS[k].name)}</option>`).join("")}</select></div>${equipSeg()}
   <div class="tl-track" role="group" aria-label="Stages" style="margin-top:12px">${st.map(seg).join("")}</div>${body}`;
}
document.addEventListener("click",ev=>{const t=ev.target;
  const ps=t.closest("[data-pstage]");if(ps){planStage=ps.dataset.pstage;planWk=null;
    if(pathId()==="uksf"&&(planStage==="bac"||planStage==="hills")){S.phase=planStage==="hills"?"hgpp":"bgpp";S.week=1;save();renderTimeline();renderPhase()}renderPathPlan();return}
  const pw=t.closest("[data-pwk]");if(pw){planWk=+pw.dataset.pwk;renderPathPlan();return}});
document.addEventListener("change",ev=>{const t=ev.target;if(t.id==="pathPick"){setPath(t.value);renderPathPlan();renderToday();return}
  if(t.dataset.tierdone&&t.closest("#pathPlan"))t.closest(".cp-day").classList.toggle("done",t.checked)});

/* ================= round 6: test-day simulator, taper countdown, pace count, weekly summary, text size ================= */
S.taper=store.get("taper",true);S.pacecal=store.get("pacecal",{});KEYS.push("taper","pacecal");

/* ---------- test-day simulator ---------- */
let simSt=null;
function simMatch(r,tr){/* when a recorded track passed each checkpoint, in order (within 250 m) */
  const pts=tr.pts||[];if(pts.length<2)return [];const t0=pts[0][2],C=Object.fromEntries(r.cps.map(c=>[c.name,c])),names=[r.legs[0].from,...r.legs.map(l=>l.to)];let j=0;
  return names.map((n,i)=>{if(i===0)return 0;const c=C[n];if(!c)return null;let best=1e9,bj=-1;for(let k=j;k<pts.length;k++){const d=hav([c.lat,c.lon],pts[k]);if(d<best){best=d;bj=k}if(best<60&&d>best+400)break}
    if(best>250||bj<0)return null;j=bj;return (pts[bj][2]-t0)/60})}
function renderSim(){
  const box=$("#simBox");if(!box)return;const st=simSt=simSt||{route:store.get("simRoute","fan-dance"),target:store.get("simTarget",""),track:"",manual:{}};
  const r=ROUTES.find(x=>x.id===st.route)||ROUTES[0],pace=+S.pace||15,legs=legTimes(r,pace),base=legs.reduce((a,l)=>a+l.min,0),tgt=parseHM(st.target)||Math.round(base),f=tgt/base;
  const names=[legs[0].from,...legs.map(l=>l.to)],cum=[0];legs.forEach(l=>cum.push(cum[cum.length-1]+l.min*f));
  const tracks=store.get("tracks",[]),tr=tracks.find(x=>String(x.id)===st.track),auto=tr?simMatch(r,tr):[];
  const act=names.map((n,i)=>i===0?0:auto[i]!=null?auto[i]:parseHM(st.manual[i]));
  const rows=names.map((n,i)=>{const a=act[i],d=a!=null&&i>0?cum[i]-a:null;
    return `<tr><td>${i===0?"Start":i===names.length-1?"Finish":i}. ${esc(n)}</td><td class="num"><b>${hmS(cum[i])}</b></td><td class="num">${i===0?"0:00":tr&&auto[i]!=null?hmS(a):`<input type="text" inputmode="decimal" data-simman="${i}" placeholder="h:mm" value="${esc(st.manual[i]||"")}" aria-label="Your time at ${esc(n)}">`}</td><td class="num ${d==null?"":d>=0?"ahead":"behind"}">${d==null?"":`${d>=0?"+":"−"}${hmS(Math.abs(d))}`}</td></tr>`}).join("");
  const last=act[act.length-1],done=act.filter((a,i)=>i>0&&a!=null).length;let verdict="";
  if(last!=null){const d=tgt-last;verdict=`<div class="warn${d>=0?" ok":""}">${d>=0?`Inside your target by ${hmS(d)}.`:`Over your target by ${hmS(-d)}.`} ${(()=>{let worst=null;for(let i=1;i<names.length;i++){if(act[i]==null||act[i-1]==null)continue;const lost=(act[i]-act[i-1])-(cum[i]-cum[i-1]);if(!worst||lost>worst.lost)worst={i,lost}}return worst&&worst.lost>2?`You lost most time between ${esc(names[worst.i-1])} and ${esc(names[worst.i])} (${hmS(worst.lost)} over the target for that leg).`:""})()}</div>`}
  else if(done)verdict=`<p class="muted">${done} of ${names.length-1} checkpoints compared so far.</p>`;
  box.innerHTML=`<div class="card"><div class="simrow">
      <div class="field"><label for="simRoute">Route</label><select id="simRoute">${ROUTES.map(x=>`<option value="${x.id}"${x.id===r.id?" selected":""}>${esc(x.name)}, ${esc(x.area)}</option>`).join("")}</select></div>
      <div class="field"><label for="simTarget">Target finish (h:mm)</label><input type="text" id="simTarget" inputmode="decimal" placeholder="${hmS(base)}" value="${esc(st.target)}"></div>
      <div class="field"><label for="simTrack">Compare with</label><select id="simTrack"><option value="">Times I type in</option>${tracks.map(x=>`<option value="${x.id}"${String(x.id)===st.track?" selected":""}>Recorded TAB ${esc(x.date)} · ${x.mi.toFixed(1)} mi</option>`).join("")}</select></div></div>
    <p class="muted" style="font-size:var(--t3)">${r.path_km} km. Leave the target blank to use your pace of ${pace} min/mile plus 10 minutes per 100 m of climb (${hmS(base)}); a target time spreads the same way across the legs, so climbs get more time. Selection and course cut-offs aren't published, so set the time you're training for.</p></div>
    <div class="card sim"><div class="ch"><h3>Checkpoint targets</h3><span class="muted mono">finish ${hmS(tgt)}</span></div>
      <div class="tbl"><table><thead><tr><th>Checkpoint</th><th>Target</th><th>You</th><th>+/−</th></tr></thead><tbody>${rows}</tbody></table></div>
      ${tr&&auto.filter((a,i)=>i>0&&a==null).length?`<p class="muted" style="font-size:var(--t3)">Your recorded TAB didn't pass within 250 m of ${(n=>n===1?"1 checkpoint, so it's":n+" checkpoints, so they're")(auto.filter((a,i)=>i>0&&a==null).length)} blank.</p>`:""}
      ${verdict}
      <div class="ci-acts"><a class="btn" href="#track">Record a rehearsal</a><a class="btn" href="#routes">Route details</a></div></div>`;
}

/* ---------- countdown and taper card on Today ---------- */
function countdownHTML(){const p=plan(),t=today(),ev=[["Selection",p.selWeek],["BACs",p.bacWeek]].filter(x=>x[1]&&x[1]>t).sort((a,b)=>a[1]-b[1])[0];if(!ev)return "";
  const days=Math.ceil((ev[1]-t)/864e5);if(days>28)return "";const tap=S.taper!==false&&days<=14,start=addD(ev[1],-14);
  return `<div class="card countdown"><b>${days}</b><span><b style="font-size:var(--t7);font-family:var(--f-display)">day${days===1?"":"s"} to ${ev[0]}</b><br><small class="muted">${S.taper===false?"Taper is off in settings.":tap?`Taper: week ${days>7?1:2} of 2. Shorter, lighter TABs at a steady 15 min/mile; sleep, eat and look after your feet.`:`Your taper starts ${fmtD(start)}: two weeks of shorter, lighter TABs so you arrive fresh.`}</small></span></div>`}

/* ---------- pace count ---------- */
const PCOND=[["flat","Flat, no bergen"],["flatb","Flat, with bergen"],["up","Uphill, with bergen"],["down","Downhill, with bergen"],["night","At night, with bergen"]];
let pcm=null,pcDist=store.get("pcDist","500");
function renderPaceCal(){const box=$("#paceCal");if(!box)return;const c=S.pacecal,dist=+pcDist||0;
  box.innerHTML=`<div class="card pc"><div class="ch"><h3>Pace count</h3><span class="muted mono">paces per 100 m</span></div>
    <p class="muted" style="font-size:var(--t3)">Walk a measured 100 m and count a pace each time your left foot lands. Do it in each condition below: your count changes with load, slope and darkness. Then use it to measure distance on the hill when you can't see your next feature.</p>
    <div class="tbl"><table><thead><tr><th>Condition</th><th>Paces per 100 m</th><th>${dist?`${dist} m`:"Distance"}</th></tr></thead><tbody>${PCOND.map(([k,l])=>`<tr><td>${l}</td><td><input type="number" inputmode="numeric" min="30" max="150" data-pc="${k}" value="${esc(c[k]||"")}" aria-label="Paces per 100 m, ${l}"></td><td class="num">${+c[k]&&dist?`<b>${Math.round(c[k]*dist/100)}</b> paces`:"–"}</td></tr>`).join("")}</tbody></table></div>
    <div class="calrow"><div class="field"><label for="pcDist">Distance to walk (m)</label><input type="number" id="pcDist" inputmode="numeric" min="10" step="10" value="${esc(pcDist)}"></div></div>
    <details><summary class="sum">No measured 100 m? Use GPS</summary>
      <p class="muted" style="font-size:var(--t3)">Stand in the open with a clear sky and start counting as you tap Start. Your phone buzzes at 100 m. GPS is only accurate to a few metres, so do it twice and average, or use a running track (one lap of lane 1 is 400 m).</p>
      <div class="pcmeter" id="pcMeter">${pcm?Math.round(pcm.d)+" m":"0 m"}</div>
      <div class="ci-acts" style="justify-content:center"><button class="btn solid" data-pcgps>${pcm?"Stop":"Start 100 m"}</button></div><p class="muted" id="pcMsg" role="status" style="text-align:center;font-size:var(--t3)"></p></details>
    <details><summary class="sum">Tips</summary><ul class="tlist">
      <li>Use pacing beads: slide one down every 100 m, and one of the top set every kilometre.</li>
      <li>Add paces for tussocks, bog, snow, wind and tiredness. Your uphill and night counts already allow for some of this.</li>
      <li>Check your count again whenever your load changes a lot, and after new boots.</li>
      <li>Pace count works best on legs under about 1 km. On longer legs, use timing as well (Test-day simulator and route splits).</li></ul></details></div>`}
function pcGPS(){if(pcm){navigator.geolocation.clearWatch(pcm.w);pcm=null;renderPaceCal();return}
  if(!navigator.geolocation){$("#pcMsg").textContent="This browser can't use GPS.";return}
  pcm={d:0,last:null,w:null};unlockAudio();
  pcm.w=navigator.geolocation.watchPosition(p=>{if(!pcm)return;const c=p.coords;if(c.accuracy>20){$("#pcMsg").textContent=`Waiting for a better GPS fix (±${Math.round(c.accuracy)} m)…`;return}
    const pt=[c.latitude,c.longitude];if(pcm.last){const d=hav(pcm.last,pt);if(d>=2){pcm.d+=d;pcm.last=pt}}else pcm.last=pt;const m=$("#pcMeter");if(m)m.textContent=Math.round(pcm.d)+" m";$("#pcMsg").textContent="";
    if(pcm.d>=100){beep();navigator.geolocation.clearWatch(pcm.w);pcm=null;$("#pcMsg").textContent="100 m. Enter your count in the table above.";const b=document.querySelector("[data-pcgps]");if(b)b.textContent="Start 100 m"}},
    e=>{$("#pcMsg").textContent=e.code===1?"Location is blocked for Bergen in Settings.":"No GPS fix yet."},{enableHighAccuracy:true,maximumAge:0,timeout:30000});
  const b=document.querySelector("[data-pcgps]");if(b)b.textContent="Stop"}

/* ---------- one-page weekly summary ---------- */
let sumWk=0;
function sumData(off){const m=addD(monday(today()),-7*off),e=addD(m,6),k=isoLocal(m),inW=d=>d&&d>=k&&d<=isoLocal(e),loc=blockWeekOn(m);
  const W=planWeek(m),blk=loc&&W.length?BYID[loc.id]:null,tag=blk?weekTag(blk,loc.week):"";
  const d={m,e,k,days:W,title:W.length?`${W[0].title}${blk?" of 8":""}${tag?` (${tag.toLowerCase()} week)`:""}`:"",tabs:tabLog().filter(x=>inW(x.date)),ready:[],feet:S.feet.filter(f=>inW(f.date)),ci:S.checkin[k]||null};
  Object.keys(S.ready).filter(inW).sort().forEach(x=>d.ready.push({date:x,...S.ready[x]}));
  const wm=weekMiles();d.miles=wm[k]||0;d.prevMiles=wm[isoLocal(addD(m,-7))]||0;const lw=loadWeeks().find(w=>w.wk===k);d.maxKg=lw?lw.max:0;d.jump=lw?lw.jump:null;return d}
function paceOf(t){const mins=parseHM(t.time);return mins&&t.mi>0?mmss(mins/t.mi*60):""}
function sumHTML(d){const planned=d.days.filter(x=>!x.rest),done=planned.filter(x=>x.done).length,rd=d.ready,v={push:0,hold:0,back:0};rd.forEach(r=>{const x=r.v||rdVerdict(r,null).v;v[x]++});
  const rh=rd.map(r=>+r.rhr).filter(x=>x>25),ci=d.ci;
  return `<div class="sumdoc"><div><div class="eyebrow">Bergen weekly summary</div><h3>Week of ${fmtD(d.m)} to ${fmtD(d.e)}</h3>${d.title?`<p>${esc(d.title)}</p>`:""}</div>
    <div class="stat"><div><b>${d.days.length?`${done}/${planned.length}`:"–"}</b><span>Training days done</span></div><div><b>${uD(d.miles)}</b><span>Loaded miles (last week ${uD(d.prevMiles)})</span></div><div><b>${d.maxKg?fmtKg(d.maxKg)+" kg":"–"}</b><span>Heaviest carry${d.jump!=null?` (${d.jump>0?"+":""}${Math.round(d.jump*100)}%)`:""}</span></div></div>
    ${d.days.length?`<h4>Sessions</h4><table><tbody>${d.days.map(x=>`<tr><td>${x.day}</td><td>${esc(x.txt)}</td><td>${x.rest?"Rest":x.done?"Done":"Not done"}</td></tr>`).join("")}</tbody></table>`:""}
    <h4>TABs</h4>${d.tabs.length?`<table><thead><tr><th>Date</th><th>TAB</th><th>Miles</th><th>kg</th><th>Time</th><th>Pace</th></tr></thead><tbody>${d.tabs.map(t=>`<tr><td>${fmtD(parseD(t.date))}</td><td>${esc(t.what)}</td><td>${uD(t.mi)}</td><td>${t.kg||"–"}</td><td>${esc(t.time||"–")}</td><td>${uPaceIn(paceOf(t))||"–"}</td></tr>`).join("")}</tbody></table>`:`<p class="muted">No TABs logged.</p>`}
    <h4>Recovery</h4><ul>${ci?`<li>Check-in: ${ci.bw?`${esc(ci.bw)} kg, `:""}${ci.sleep?`${esc(ci.sleep)} h sleep, `:""}soreness ${esc(ci.sore||"–")}/5, energy ${esc(ci.energy||"–")}/5, feet: ${esc((FEET.find(f=>f[0]===ci.feet)||["",""])[1]||"–")}${ci.notes?`. Notes: ${esc(ci.notes)}`:""}</li>`:"<li>No weekly check-in.</li>"}
      <li>Morning checks: ${rd.length?`${rd.length} done (push ${v.push}, hold ${v.hold}, back off ${v.back})${rh.length?`, resting heart rate ${Math.min(...rh)}–${Math.max(...rh)} bpm`:""}`:"none"}.</li>
      <li>Feet: ${d.feet.length?d.feet.map(f=>`${fmtD(parseD(f.date))} ${(FISS.find(x=>x[0]===f.iss)||["",""])[1].toLowerCase()}${f.spots&&f.spots.length?` (${f.spots.join(", ").toLowerCase()})`:""}`).join("; "):"nothing logged"}.</li></ul>
    ${sumWk===0&&checkinWarnings().length?`<h4>Flags</h4><ul>${checkinWarnings().map(w=>`<li>${esc(w)}</li>`).join("")}</ul>`:""}
    <p class="muted" style="font-size:var(--t2)">Made with Bergen on ${fmtD(today())}.</p></div>`}
function sumText(d){const planned=d.days.filter(x=>!x.rest),done=planned.filter(x=>x.done).length,L=[`Bergen weekly summary: ${fmtD(d.m)} to ${fmtD(d.e)}`];
  if(d.title)L.push(`${d.title}. Training days done: ${done}/${planned.length}.`);
  L.push(`Loaded ${uName()}: ${uD(d.miles)} (last week ${uD(d.prevMiles)}). Heaviest carry: ${d.maxKg?fmtKg(d.maxKg)+" kg":"none"}.`);
  if(d.days.length){L.push("","Sessions:");d.days.forEach(x=>L.push(`- ${x.day}: ${x.txt}: ${x.rest?"rest":x.done?"done":"not done"}`))}
  L.push("","TABs:");if(d.tabs.length)d.tabs.forEach(t=>L.push(`- ${fmtD(parseD(t.date))}: ${t.what}, ${t.mi.toFixed(1)} mi${t.kg?`, ${t.kg} kg`:""}${t.time?`, ${t.time}`:""}${paceOf(t)?` (${paceOf(t)} min/mile)`:""}`));else L.push("- none logged");
  const ci=d.ci;L.push("","Recovery:",ci?`- Check-in: ${ci.bw?ci.bw+" kg, ":""}${ci.sleep?ci.sleep+" h sleep, ":""}soreness ${ci.sore||"-"}/5, energy ${ci.energy||"-"}/5${ci.notes?`, notes: ${ci.notes}`:""}`:"- No weekly check-in");
  L.push(`- Morning checks: ${d.ready.length}`);if(d.feet.length)L.push(`- Feet: ${d.feet.map(f=>`${fmtD(parseD(f.date))} ${(FISS.find(x=>x[0]===f.iss)||["",""])[1].toLowerCase()}`).join("; ")}`);
  if(sumWk===0){const w=checkinWarnings();if(w.length){L.push("","Flags:");w.forEach(x=>L.push("- "+x))}}return uText(L.join("\n"))}
function sumOpen(){let o=$("#sumOverlay");if(!o){o=document.createElement("div");o.id="sumOverlay";o.className="overlay";o.setAttribute("role","dialog");o.setAttribute("aria-modal","true");o.setAttribute("aria-label","Weekly summary");o.innerHTML=`<div class="sheet sumsheet" id="sumSheet"></div>`;document.body.append(o)}
  o.hidden=false;document.body.style.overflow="hidden";sumRender()}
function sumRender(){const d=sumData(sumWk);$("#sumSheet").innerHTML=`<div class="filters" style="margin:0"><button data-sumwk="0" aria-pressed="${sumWk===0}">This week</button><button data-sumwk="1" aria-pressed="${sumWk===1}">Last week</button><button data-sumclose style="margin-left:auto" aria-label="Close">Close</button></div>${sumHTML(d)}
  <div class="sumacts">${navigator.share?`<button class="btn solid" data-sumact="share">Share</button>`:""}<button class="btn${navigator.share?"":" solid"}" data-sumact="copy">Copy text</button><button class="btn" data-sumact="print">Print or save as PDF</button><span class="muted" id="sumMsg" role="status" style="align-self:center;font-size:var(--t3)"></span></div>`}
async function sumAct(a){const d=sumData(sumWk),txt=sumText(d),m=$("#sumMsg");
  if(a==="share"){try{await navigator.share({title:`Bergen summary, week of ${fmtD(d.m)}`,text:txt})}catch(e){}return}
  if(a==="copy"){try{await navigator.clipboard.writeText(txt);m.textContent="Copied. Paste it into a message or email."}catch(e){m.textContent="Copy was blocked: use Share or Print instead."}return}
  if(a==="print"){document.body.classList.add("printsum");window.print();setTimeout(()=>document.body.classList.remove("printsum"),500)}}
function sumClose(){$("#sumOverlay").hidden=true;document.body.style.overflow=""}

/* ---------- settings: text size and taper ---------- */
(function(){const z=$("#textSize"),tp=$("#taperOn");if(z)z.value=String(store.get("textSize",100));if(tp)tp.value=S.taper===false?"0":"1"})();

document.addEventListener("click",ev=>{const t=ev.target;
  if(t.closest("[data-pcgps]")){pcGPS();return}
  if(t.closest("[data-sumopen]")){sumWk=0;sumOpen();return}
  const sw=t.closest("[data-sumwk]");if(sw){sumWk=+sw.dataset.sumwk;sumRender();return}
  if(t.closest("[data-sumclose]")||t===$("#sumOverlay")){sumClose();return}
  const sa=t.closest("[data-sumact]");if(sa){sumAct(sa.dataset.sumact);return}});
document.addEventListener("change",ev=>{const t=ev.target;
  if(t.id==="simRoute"){simSt.route=t.value;simSt.manual={};simSt.track="";store.set("simRoute",t.value);renderSim();return}
  if(t.id==="simTarget"){simSt.target=t.value;store.set("simTarget",t.value);setTimeout(renderSim);return}
  if(t.id==="simTrack"){simSt.track=t.value;renderSim();return}
  if(t.dataset.simman){simSt.manual[t.dataset.simman]=t.value;setTimeout(renderSim);return}
  if(t.dataset.pc){S.pacecal[t.dataset.pc]=t.value;save();setTimeout(renderPaceCal);return}
  if(t.id==="pcDist"){pcDist=t.value;store.set("pcDist",t.value);setTimeout(renderPaceCal);return}
  if(t.id==="textSize"){const z=+t.value||100;store.set("textSize",z);bergenText(z);return}
  if(t.id==="taperOn"){S.taper=t.value==="1";save();renderAll();return}});
document.addEventListener("keydown",e=>{if(e.key==="Escape"&&$("#sumOverlay")&&!$("#sumOverlay").hidden)sumClose()});

/* ---------- privacy: GPS route logging switch, delete routes, wipe everything ---------- */
S.gpslog=store.get("gpslog",true);KEYS.push("gpslog");
(function(){const g=$("#gpsLog");if(g)g.value=S.gpslog===false?"0":"1"})();
function stripRoutes(){const h=store.get("tracks",[]);store.set("tracks",h.map(r=>({...r,pts:[]})));const l=store.get("lasttrk",null);if(l)store.set("lasttrk",{...l,pts:[]});
  if(trk){trk.pts=[];store.set("trk",trk)}store.set("sosLast",null)}
let privArmed={};
function privAct(a,b){const m=$("#privMsg");
  if(Date.now()-(privArmed[a]||0)>5000){privArmed={[a]:Date.now()};m.textContent=a==="wipe"?"This deletes every log, TAB, setting and GPS route on this phone, and can't be undone. Save a backup first if you might want it. Tap Wipe again to confirm.":"This removes the route shape from every saved TAB and your last SOS fix. Times and distances stay. Tap Delete again to confirm.";return}
  privArmed={};
  if(a==="routes"){stripRoutes();m.textContent="GPS routes deleted.";return}
  if(a==="wipe"){try{watchGPS(false)}catch(e){}trk=null;trkUnsaved=false;
    store.mem={};Object.keys(localStorage).filter(k=>k.startsWith("bhp:")).forEach(k=>localStorage.removeItem(k));try{sessionStorage.clear()}catch(e){}
    location.hash="";location.reload()}}
document.addEventListener("click",ev=>{const b=ev.target.closest("[data-priv]");if(b)privAct(b.dataset.priv,b)});
document.addEventListener("change",ev=>{if(ev.target.id==="gpsLog"){S.gpslog=ev.target.value==="1";save();$("#privMsg").textContent=S.gpslog?"TAB routes will be saved.":"New TABs will save time and distance only. Use Delete saved GPS routes to clear old ones."}});

/* ================= round 7: readiness score, easing back in after a break, injury watch, standards list ================= */
S.ease=store.get("ease",null);KEYS.push("ease");
const DAY=864e5,wkNow=()=>isoLocal(monday(today()));
/* every logged effort with a date: plan tabs, free tabs (tracked tier tabs land here) and tier test results */
function efforts(){
  const out=[];const add=(date,mi,kg,time)=>{mi=+mi;kg=+kg;if(!date||!(mi>0))return;out.push({date,mi,kg:kg>0?kg:0,min:parseHM(time)})};
  Object.entries(S.tablog).forEach(([k,v])=>{const [ph,wk,tk]=k.split(":"),P=BYID[ph],pl=P&&P.tabs[tk]?P.tabs[tk].weeks[wk-1]:null;add(v.date,v.mi,+v.kg||(pl?pl.kg:0),v.time)});
  S.freetabs.forEach(v=>add(v.date,v.mi,v.kg,v.time));
  if(S.tier)Object.values(S.tier.tests||{}).forEach(r=>{if(r&&r.date)out.push({date:r.date,mi:+r.mi,kg:+r.kg,min:+r.min})});
  return out;
}
function daysAgo(d){return Math.round((today()-parseD(d))/DAY)}
/* last day with any training logged: tabs, ticked sessions in the main plan, ticked pathway tabs */
function lastTrained(){
  let best=null;const take=d=>{if(d&&(!best||d>best))best=d};
  efforts().forEach(e=>take(e.date));
  Object.keys(S.done).forEach(k=>{if(S.done[k]){const d=dayDate(k);if(d)take(isoLocal(d))}});
  if(S.tier)Object.values(S.tier.done||{}).forEach(v=>{if(typeof v==="string")take(v)});
  const c0=cpStart();if(c0)Object.keys(S.cprep.done).forEach(k=>{const [c,w,i]=k.split(":");if(c===PATHS[pathId()].cp)take(isoLocal(addD(c0,(w-1)*7+ +i)))});
  S.rehabHist.forEach(h=>h.done&&take(h.end)); /* finishing rehab counts as training */
  const td=isoLocal(today());return best&&best<=td?best:null;
}

/* ---------- readiness score ---------- */
/* Which test the user is working towards: their pathway tier, or the BAC or Hills test when they follow the main plan. */
function readyTarget(){
  if(S.tier&&TIER[S.tier.id]&&!S.bac&&!S.sel)return S.tier.id;
  const p=plan(),t=today();if(p.bacWeek&&t<addD(p.bacWeek,7))return "bac";if(p.selWeek)return "hills";
  return S.tier&&TIER[S.tier.id]?S.tier.id:null;
}
/* Estimate a test time from a logged tab: Riegel's distance exponent (1.06) and about 1.2% a kg for the weight difference.
   Only tabs close enough to the test (40%+ of its distance, 60%+ of its weight) count, so the guess stays sensible. */
function predictTest(x,e){if(!(e.min>0)||e.mi<x.mi*0.4||e.kg<x.kg*0.6)return null;return e.min*Math.pow(x.mi/e.mi,1.06)*(1+0.012*(x.kg-e.kg))}
function readiness(id){
  const T=TIER[id];if(!T)return null;const x=T.test,since=isoLocal(addD(today(),-56)),E=efforts().filter(e=>e.date>=since&&e.date<=isoLocal(today()));
  const fix=[];let best=null,bestE=null;
  E.forEach(e=>{const p=predictTest(x,e);if(p!=null&&(best==null||p<best)){best=p;bestE=e}});
  const lin=(v,a,b)=>Math.max(0,Math.min(1,(v-a)/(b-a)));
  const pace=best==null?0:1-lin(best/x.min,0.92,1.2);
  if(best==null)fix.push(`Record a timed TAB of at least ${r05(x.mi*0.4)} miles with ${r05(x.kg*0.6)} kg or more, so Bergen can estimate your test time.`);
  else if(best>x.min*0.97)fix.push(`Your best recent TAB points to about ${hmS(best)} for the test against ${hmS(x.min)}. Push the pace on your next flat TAB.`);
  const heavy=E.filter(e=>e.kg>=x.kg*0.8),longest=heavy.reduce((a,e)=>Math.max(a,e.mi),0),dist=Math.min(1,longest/(x.mi*0.9));
  if(dist<0.95)fix.push(longest?`Your longest TAB with ${r05(x.kg*0.8)} kg or more is ${longest.toFixed(1)} miles. Build towards ${r05(x.mi*0.9)} miles before the test.`:`You haven't logged a TAB with ${r05(x.kg*0.8)} kg or more in the last 8 weeks.`);
  const heaviest=E.filter(e=>e.mi>=x.mi*0.4).reduce((a,e)=>Math.max(a,e.kg),0),load=Math.min(1,heaviest/x.kg);
  if(load<1)fix.push(heaviest?`Heaviest carry over ${r05(x.mi*0.4)} miles: ${fmtKg(heaviest)} kg. Work up to ${x.kg} kg by no more than about 10% a week.`:`Carry the test weight, ${x.kg} kg, on a longer TAB before you test.`);
  let wks=0;for(let n=1;n<=4;n++){const a=isoLocal(addD(monday(today()),-7*n)),b=isoLocal(addD(monday(today()),-7*(n-1)));if(E.filter(e=>e.kg>0&&e.date>=a&&e.date<b).length>=1)wks++}
  const cons=wks/4;if(cons<1)fix.push(`You logged a loaded TAB in ${wks} of the last 4 weeks. Aim for one every week. Consistency matters more than any single big day.`);
  const recentFeet=S.feet.filter(f=>daysAgo(f.date)<=14),pain=recentFeet.some(f=>f.iss==="pain"),blis=recentFeet.some(f=>f.iss==="blister");
  const health=pain?0.4:blis?0.8:1;if(pain)fix.push("You logged foot pain in the last two weeks. Get it checked before you test.");
  const parts=[["Pace",pace,40],["Distance",dist,20],["Load",load,15],["Consistency",cons,15],["Feet",health,10]];
  const score=Math.round(parts.reduce((a,[,v,w])=>a+v*w,0));
  return {T,score,best,bestE,parts,fix,empty:!E.length,verdict:score>=80?"ready":score>=60?"nearly":"notyet",passed:S.tier&&S.tier.tests[id]&&S.tier.tests[id].pass?S.tier.tests[id]:null};
}
const RDY={ready:["Ready","good"],nearly:["Nearly there","warn"],notyet:["Not yet","bad"]};
function readyCard(id,mini){
  const r=readiness(id);if(!r)return "";const x=r.T.test,[lbl]=RDY[r.verdict],C=2*Math.PI*30,f=r.score/100;
  if(r.passed)return mini?"":`<div class="card ready-score" id="readyScore"><div class="ch"><h3>Readiness: ${esc(r.T.name)}</h3><span class="tag sup">Passed</span></div><p>You passed the test on ${fmtD(parseD(r.passed.date))}: ${r.passed.mi} miles with ${r.passed.kg} kg in ${hmS(r.passed.min)}.</p></div>`;
  const ring=`<svg class="rs-ring" viewBox="0 0 72 72" aria-hidden="true"><circle cx="36" cy="36" r="30" fill="none" stroke="var(--line)" stroke-width="7"/><circle cx="36" cy="36" r="30" fill="none" stroke="var(--rs-${r.verdict})" stroke-width="7" stroke-linecap="round" stroke-dasharray="${C*f} ${C}" transform="rotate(-90 36 36)"/><text x="36" y="42" text-anchor="middle" font-size="19" font-weight="700" fill="currentColor">${r.score}</text></svg>`;
  const est=r.best!=null?`Estimated test time: <b>${hmS(r.best)}</b> against ${hmS(x.min)}, from your ${r.bestE.mi.toFixed(1)}-mile TAB with ${fmtKg(r.bestE.kg)} kg on ${fmtD(parseD(r.bestE.date))}.`:"No timed TAB close enough to the test yet to estimate a time.";
  if(r.empty)return mini?`<a class="card ready-score mini" href="#track"><span><small>Readiness for ${esc(r.T.name)}</small><b>Record a TAB to get your score</b><em>Bergen scores how ready you are for the test from your last 8 weeks of TABs.</em></span></a>`
    :`<div class="card ready-score" id="readyScore"><div class="ch"><h3>Readiness: ${esc(r.T.name)} test</h3></div><p>No TABs logged in the last 8 weeks. Record or log a few and Bergen will score how ready you are for the test, estimate your time and say what to work on.</p></div>`;
  if(mini)return `<a class="card ready-score mini rs-${r.verdict}" href="#tiers" data-rsgo>${ring}<span><small>Readiness for ${esc(r.T.name)}</small><b>${lbl}: ${r.score} out of 100</b><em>${r.fix.length?esc(r.fix[0]):"Keep the routine going and arrive fresh."}</em></span></a>`;
  return `<div class="card ready-score rs-${r.verdict}" id="readyScore"><div class="ch"><h3>Readiness: ${esc(r.T.name)} test</h3><span class="tag ${r.verdict==="ready"?"sup":"key"}">${lbl}</span></div>
    <div class="rs-top">${ring}<p>${est}</p></div>
    <div class="rs-parts">${r.parts.map(([n,v,w])=>`<div><span>${n}</span><i><b style="width:${Math.round(v*100)}%"></b></i><small>${Math.round(v*w)} of ${w}</small></div>`).join("")}</div>
    ${r.fix.length?`<h4>What to work on</h4><ul class="tlist">${r.fix.map(s=>`<li>${esc(s)}</li>`).join("")}</ul>`:`<p>Everything is on track. Taper into the test and arrive fresh.</p>`}
    <p class="muted" style="font-size:var(--t2)">Worked out from the last 8 weeks of logged TABs. It's an estimate to guide your training, not a promise: the test itself is the only real answer. 80 or more means you should pass on a good day.</p></div>`;
}

/* ---------- easing back in after a break ---------- */
/* one eased week by default; after rehab S.ease.steps lists the cuts for each week in turn */
const EASE1=[[.7,.85]],easeWk=()=>S.ease&&S.ease.on?Math.max(0,Math.round((parseD(wkNow())-parseD(S.ease.wk))/6048e5)):-1,easeNow=()=>(S.ease&&S.ease.steps||EASE1)[easeWk()],easeOn=()=>!!easeNow();
const easeT=t=>{if(!t||!easeOn()||typeof t.mi!=="number"||typeof t.pace==="object")return t;return {...t,mi:Math.max(2,Math.round(t.mi*easeNow()[0]*2)/2),kg:Math.round(t.kg*easeNow()[1]),eased:true}};
/* the main plan: ease only the week we're in */
function easeTab(t,ph,w){if(!t)return t;const loc=locateToday();return loc&&loc.id===ph.id&&loc.week===w+1?adT(t,"uksf"):t}
function breakInfo(){
  const p=planOn(today());if(!p)return null;const onTier=p.kind==="tier",a=adNow(),prev=a&&a.rows[a.rows.length-2];
  if(prev&&!prev.pre)return null; /* last week is on record, so tools/adapt.js deals with it */
  const last=lastTrained(),gap=last?daysAgo(last):null;
  const pp=plan(),started=p.kind!=="uksf"?p.start:[pp.bgpp,pp.hgpp].filter(d=>d&&d<=today()).sort((a,b)=>a-b)[0]||null,inPlan=started?Math.round((today()-started)/DAY):0;
  const long=gap!=null&&gap>=9&&inPlan>=9;
  return long?{gap,onTier,long}:null
}
function easeHTML(){
  if(rhOn())return "";
  if(easeOn())return `<div class="card ease"><div class="ch"><h3>Easing back in this week</h3><span class="tag key">${Math.round(easeNow()[0]*100)}% distance</span></div><p>This week's TABs are cut to about ${Math.round(easeNow()[0]*100)}% of the distance at ${Math.round(easeNow()[1]*100)}% of the weight. ${S.ease.steps?rhEaseTxt():"Next week the plan goes back to normal."} If anything hurts when you carry weight, stop and get it checked.</p><button class="btn" data-ease="off">Back to the full plan now</button></div>`;
  if(S.ease&&S.ease.dis===wkNow())return "";const b=breakInfo();if(!b)return "";
  const wks=b.gap!=null?Math.floor(b.gap/7):0,w=b.onTier?tierWeek():0,back=b.onTier?Math.max(1,Math.min(w-1,wks||1)):0;
  const head=`No training logged for ${b.gap} days`;
  return `<div class="card ease"><div class="ch"><h3>${head}</h3></div>
    <p>Time off happens: illness, work, a niggle. Going straight back to the full load is how most injuries start, so let the plan adjust.</p>
    <div class="acts"><button class="btn solid" data-ease="on">Ease back in this week</button>${b.onTier&&w>1?`<button class="btn" data-ease="back:${back}">Repeat ${back>1?`the last ${back} weeks`:"last week"}</button>`:""}<button class="btn" data-ease="dis">I'm fine, carry on</button></div>
    <p class="muted" style="font-size:var(--t3)">${b.onTier?"Repeating moves your pathway back so you pick up where you left off. ":""}Easing back cuts this week's TABs to about 70% of the distance at 85% of the weight. ${!b.onTier?"Your course date doesn't move, so the plan can't add weeks. If you've lost more than three weeks, talk to your PTI about whether the date is still realistic.":""}</p></div>`;
}
function easeAction(v){const wk=wkNow();
  if(v==="on")S.ease={wk,on:true};if(v==="off")S.ease={wk,on:false,dis:wk};if(v==="dis")S.ease={wk,on:false,dis:wk};
  if(v.startsWith("back:")&&S.tier){const n=+v.split(":")[1]||1,on=n>1||!!breakInfo(),id=S.tier.id;S.tier.start=isoLocal(addD(parseD(S.tier.start),7*n));S.ease={wk,on,dis:wk};
    /* the weeks being done again start clean */
    const from=tierWeek(),again=k=>{const [a,b,w]=k.split(":");return (a==="tier"||a==="day")&&b===id&&+w>=from};[S.tier.done,S.moves,S.exdone].forEach(o=>Object.keys(o).forEach(k=>{if(again(k))delete o[k]}));adOpen=false;toast(`Moved back ${n} week${n>1?"s":""}`)}
  adRefresh()}

/* ---------- injury watch ---------- */
function injuryFlags(){
  const out=[],td=isoLocal(today()),E=efforts(),km=(a,b)=>E.filter(e=>e.date>a&&e.date<=b).reduce((s,e)=>s+e.kg*e.mi,0);
  const acute=km(isoLocal(addD(today(),-7)),td),chronic=km(isoLocal(addD(today(),-35)),isoLocal(addD(today(),-7)))/4;
  if(chronic>0&&acute>chronic*1.5&&acute-chronic>40)out.push(`Your load this week (${Math.round(acute)} kg-miles) is ${Math.round((acute/chronic-1)*100)}% above your average for the 4 weeks before. Sudden jumps like this are when stress fractures start: keep the next TAB short and light.`);
  const F=S.feet.filter(f=>daysAgo(f.date)<=28&&f.iss&&f.iss!=="none"),cnt={};
  F.forEach(f=>(f.spots&&f.spots.length?f.spots:["your feet"]).forEach(s=>{const k=`${f.side?f.side.toLowerCase()+" ":""}${s.toLowerCase()}`;cnt[k]=(cnt[k]||0)+1}));
  Object.entries(cnt).filter(([,n])=>n>=3).slice(0,2).forEach(([k,n])=>out.push(`Problems on the ${k} logged ${n} times in 4 weeks. Something is rubbing every time: change socks or lacing, tape it before you start, or have your boots checked.`));
  const pain=S.feet.find(f=>f.iss==="pain"&&daysAgo(f.date)<=10);if(pain)out.push(`You logged pain on ${fmtD(parseD(pain.date))}. Don't carry weight on it until it's been checked by a doctor or physio: pain on the bone can be a stress fracture.`);
  return out;
}
function injuryHTML(){const f=injuryFlags();if(!f.length)return "";
  return `<div class="card injury"><div class="ch"><h3>Injury watch</h3><span class="tag key">${f.length} flag${f.length>1?"s":""}</span></div><ul class="tlist">${f.map(x=>`<li>${esc(x)}</li>`).join("")}</ul><p class="muted" style="font-size:var(--t2)">From your logged TABs and the <a href="#feet">Foot log</a>. A guide, not a diagnosis. See <a href="#recovery">Injuries</a> for what to do, or <a href="#rehab">start rehab</a> if something hurts.</p></div>`}

/* ---------- standards and where they come from ---------- */
const STD_CHECKED="December 2026";
const STD_KIND={pf:["own","Bergen's own"],para:["own","Bergen's own"],pcoy:["official","Published standard"],rm:["based","Based on the endurance course"],aacc:["based","Published test, Bergen's stand-in weight"],foundation:["own","Bergen's own"],intermediate:["based","Based on an old Army test"],patrol:["own","Bergen's own"],ranger:["official","Published standard"],sta:["unofficial","Unofficial"],bac:["official","Published standard"],hills:["own","Bergen's own"]};
function standardsCard(){
  return `<details class="card kitlist" id="standards"><summary><h3>Every test and where it comes from</h3></summary>
    <p class="muted" style="font-size:var(--t3)">Published standards come from the Army's own pages or Soldier magazine. Where the Army doesn't publish one, Bergen says so. Sources last checked ${STD_CHECKED}: standards change, so confirm yours with your unit or joining instructions.</p>
    <div class="stdlist">${TIERS.map(T=>{const [k,l]=STD_KIND[T.id]||["own","Bergen's own"];
      return `<div class="std"><div class="std-h"><b>${esc(T.name)}</b><span class="pill std-${k}">${l}</span></div><span>${esc(T.test.title)}</span><small>${T.test.src?"Source: "+T.test.src.map(([n,u])=>`<a href="${u}" target="_blank" rel="noopener">${esc(n)}</a>`).join(", "):"Set by Bergen"}</small></div>`}).join("")}${fitStdRows()}</div>
    <p class="muted" style="font-size:var(--t2)">Bergen isn't affiliated with or endorsed by the Ministry of Defence, the British Army or UK Special Forces.</p></details>`;
}
document.addEventListener("click",ev=>{const t=ev.target.closest("[data-ease]");if(t){ev.preventDefault();easeAction(t.dataset.ease)}});

/* ---------- weather: MET Norway Locationforecast (CC BY 4.0, open for commercial use) ---------- */
/* Hourly data, then 6-hourly further out, turned into the daily figures the forecast table uses. */
async function wxFetch(top){
  const u=`https://api.met.no/weatherapi/locationforecast/2.0/complete?lat=${(+top.lat).toFixed(4)}&lon=${(+top.lon).toFixed(4)}${top.h?`&altitude=${Math.round(top.h)}`:""}`;
  const j=await (await fetchT(u)).json(),ts=j&&j.properties&&j.properties.timeseries;if(!ts||!ts.length)throw 0;return metDaily(ts,top)}
function metDaily(ts,top){
  const ld=s=>new Date(s).toLocaleDateString("en-CA",{timeZone:"Europe/London"}),MPH=2.23694,D={},order=[];let covered=0,est=false;
  ts.forEach(e=>{const t=Date.parse(e.time),k=ld(e.time),x=(e.data&&e.data.instant&&e.data.instant.details)||{};if(x.air_temperature==null)return;
    if(!D[k]){D[k]={tmax:-99,tmin:99,fmin:99,p:0,w:0,g:0};order.push(k)}const d=D[k],T=x.air_temperature,kmh=(x.wind_speed||0)*3.6;
    const feel=x.apparent_air_temperature!=null?x.apparent_air_temperature:T<=10&&kmh>4.8?13.12+0.6215*T-11.37*Math.pow(kmh,0.16)+0.3965*T*Math.pow(kmh,0.16):T;
    d.tmax=Math.max(d.tmax,T);d.tmin=Math.min(d.tmin,T);d.fmin=Math.min(d.fmin,feel);d.w=Math.max(d.w,(x.wind_speed||0)*MPH);if(x.wind_speed_of_gust==null)est=true;d.g=Math.max(d.g,(x.wind_speed_of_gust!=null?x.wind_speed_of_gust:(x.wind_speed||0)*1.5)*MPH);
    const n1=e.data.next_1_hours,n6=e.data.next_6_hours;
    if(n1&&n1.details){d.p+=n1.details.precipitation_amount||0;covered=t+36e5}else if(n6&&n6.details&&t>=covered){d.p+=n6.details.precipitation_amount||0;covered=t+216e5}});
  const days=order.filter(k=>k>=isoLocal(today())).slice(0,3),st=k=>sunTimes(parseD(k),top.lat,top.lon);
  return {time:days,temperature_2m_max:days.map(k=>D[k].tmax),temperature_2m_min:days.map(k=>D[k].tmin),apparent_temperature_min:days.map(k=>D[k].fmin),
    precipitation_sum:days.map(k=>D[k].p),gust_est:est,wind_speed_10m_max:days.map(k=>D[k].w),wind_gusts_10m_max:days.map(k=>D[k].g),
    sunrise:days.map(k=>{const s=st(k);return `${k}T${s?hhmm(s.rise):"--:--"}`}),sunset:days.map(k=>{const s=st(k);return `${k}T${s?hhmm(s.set):"--:--"}`})};
}

/* ================= round 8: GPX import, navigation timings, course admin, encrypted backup ================= */
/* ---------- import a tab from a GPX file (Garmin, Strava, Apple Health exports, other apps) ---------- */
var gpxImp=null;
/* Heart rate sits in each track point's extensions (gpxtpx:hr, ns3:hr and similar). The average is weighted by time, and gaps over 30 s count as 30 s, because watches don't record at even intervals. */
function hrStats(P){const h=P.filter(p=>p.hr>=30&&p.hr<=230);if(h.length<2)return null;let sum=0,wt=0;
  h.forEach((p,i)=>{const dt=i?(p.t-h[i-1].t)/1000:NaN,w=dt>0?Math.min(dt,30):isFinite(dt)||!i?0:1;sum+=p.hr*w;wt+=w});
  return {avg:Math.round(wt?sum/wt:h.reduce((a,p)=>a+p.hr,0)/h.length),max:Math.max(...h.map(p=>p.hr))}}
const hrTxt=h=>h?`pulse ${h.avg} average, ${h.max} highest`:"";
/* the time at each whole mile and km, in ms from the start, worked out between the points either side */
function gpxSplits(P){const t0=P[0].t,out={splits:[],splitsK:[]};if(!P.every(p=>isFinite(p.t)))return out;let d=0;
  for(let i=1;i<P.length;i++){const s=hav([P[i-1].lat,P[i-1].lon],[P[i].lat,P[i].lon]);
    [["splits",M_PER_MI],["splitsK",1000]].forEach(([k,u])=>{while(s>0&&d+s>=(out[k].length+1)*u)out[k].push(Math.round(P[i-1].t-t0+(P[i].t-P[i-1].t)*((out[k].length+1)*u-d)/s))});d+=s}
  return out}
function parseGPX(txt){
  const doc=new DOMParser().parseFromString(txt,"application/xml");if(doc.querySelector("parsererror"))throw new Error("bad");
  const P=[...doc.getElementsByTagName("trkpt")];const pts=(P.length?P:[...doc.getElementsByTagName("rtept")]).map(p=>{const t=p.getElementsByTagName("time")[0],e=p.getElementsByTagName("ele")[0],h=p.getElementsByTagNameNS("*","hr")[0];
    return {lat:+p.getAttribute("lat"),lon:+p.getAttribute("lon"),t:t?Date.parse(t.textContent):NaN,e:e?+e.textContent:NaN,hr:h?+h.textContent:0}}).filter(p=>isFinite(p.lat)&&isFinite(p.lon));
  if(pts.length<2)throw new Error("few");
  let dist=0,asc=0,ref=null;for(let i=1;i<pts.length;i++)dist+=hav([pts[i-1].lat,pts[i-1].lon],[pts[i].lat,pts[i].lon]);
  pts.forEach(p=>{if(!isFinite(p.e))return;if(ref==null)ref=p.e;else if(p.e-ref>=4){asc+=p.e-ref;ref=p.e}else if(ref-p.e>=4)ref=p.e});
  const T=pts.filter(p=>isFinite(p.t)),t0=T.length?T[0].t:NaN,t1=T.length?T[T.length-1].t:NaN,mins=isFinite(t0)&&t1>t0?(t1-t0)/60000:null;
  const nm=doc.getElementsByTagName("name")[0];
  return {mi:dist/M_PER_MI,mins,asc:Math.round(asc),hr:hrStats(pts),date:isFinite(t0)?isoLocal(new Date(t0)):isoLocal(today()),name:nm?nm.textContent.trim().slice(0,60):"",
    pts:pts.filter((p,i)=>i%Math.max(1,Math.ceil(pts.length/1500))===0).map(p=>[+p.lat.toFixed(5),+p.lon.toFixed(5),isFinite(p.t)?Math.round(p.t/1000):0,...(isFinite(p.e)?[Math.round(p.e)]:[])]),...gpxSplits(pts)};
}
function gpxImportHTML(){
  const g=gpxImp,ch=tabChoices();
  return `<div class="card" id="gpxImport"><div class="ch"><h3>Import a TAB from your watch</h3></div>
    <p class="muted" style="font-size:var(--t3)">Recorded it on a Garmin, Strava, Apple Watch or another app? Export it as a GPX file and import it here. Bergen reads the distance, time, climb and heart rate, and logs it against your plan.</p>
    <label class="btn" for="gpxFile" tabindex="0" style="justify-self:start">Choose a GPX file</label><input type="file" id="gpxFile" accept=".gpx,application/gpx+xml,application/xml,text/xml" hidden>
    ${g&&g.mi!=null?`<div class="stat" style="margin-top:10px"><div><b>${g.mi.toFixed(2)} mi</b><span>Distance</span></div><div><b>${g.mins?hmS(g.mins):"–"}</b><span>Time</span></div><div><b>${g.asc} m</b><span>Ascent</span></div>${g.hr?`<div><b>${g.hr.avg} bpm</b><span>Average pulse</span></div><div><b>${g.hr.max} bpm</b><span>Highest pulse</span></div>`:""}</div>
      ${g.hr?"":`<p class="muted" style="font-size:var(--t3)">No heart rate in this file. Some apps leave it out when they export.</p>`}${g.mins?"":`<div class="warn">This file has no timestamps. Enter the time you took.</div>`}
      <div class="ci-grid"><div class="field"><label for="giDate">Date</label><input type="date" id="giDate" data-gi="date" value="${esc(g.date)}"></div>
      <div class="field"><label for="giKg">Bergen (kg)</label><input type="number" id="giKg" data-gi="kg" inputmode="decimal" step="0.5" min="0" max="80" value="${esc(g.kg)}"></div>
      <div class="field"><label for="giTime">Time (h:mm)</label><input type="text" id="giTime" data-gi="time" inputmode="decimal" value="${esc(g.time)}"></div></div>
      <div class="field"><label for="giPick">Log it as</label><select id="giPick" data-gi="pick">${ch.map(c=>`<option value="${esc(c.key)}"${c.key===g.pick?" selected":""}>${esc(c.label)}</option>`).join("")}</select></div>
      <div class="ci-acts" style="margin-top:8px"><button class="btn solid" data-gisave>Save this TAB</button><button class="btn" data-gicancel>Cancel</button></div>`:""}
    <p class="muted" id="giMsg" role="status" style="font-size:var(--t3)">${g&&g.msg?esc(g.msg):""}</p>
    <details><summary class="sum">How to export a GPX file</summary><ul class="tlist" style="font-size:var(--t3)"><li>Garmin Connect: open the activity, the gear (or ⋯) menu, Export to GPX.</li><li>Strava on the web: open the activity, ⋯, Export GPX.</li><li>Apple Watch workouts: use an app such as HealthFit or RunGap to export GPX to Files.</li></ul></details></div>`;
}
function gpxSave(){
  const g=gpxImp,mins=parseHM(g.time),kg=+g.kg||0,m=$("#giMsg");if(!(mins>0)){m.textContent="Enter the time as h:mm.";return}
  const mi=g.mi,time=hmS(mins),ch=tabChoices().find(c=>c.key===g.pick)||{key:"",label:"Free TAB"},saved=tabSave({v:"Imported",key:ch.key,label:ch.label,t:trkTarget(ch.t),date:g.date,mi,kg,mins,asc:g.asc});
  if(kg)store.set("lastKg",String(kg));
  const rec={id:Date.now(),date:g.date,label:ch.label||g.name||"Imported TAB",mi,time,ms:mins*60000,pts:S.gpslog===false?[]:g.pts,saved,kg,asc:g.asc,splits:g.splits||[],splitsK:g.splitsK||[],...(g.hr?{hr:g.hr}:{})};
  const hist=store.get("tracks",[]);hist.unshift(rec);store.set("tracks",hist.slice(0,15));save();gpxImp={msg:saved};renderTrack();if(ch.key)deCheck(tabDoneKey(ch.key));
}
document.addEventListener("change",ev=>{const t=ev.target;
  if(t.id==="gpxFile"&&t.files&&t.files[0]){t.files[0].text().then(txt=>{try{const g=parseGPX(txt),ch=tabChoices();const pk=ch.find(c=>c.t&&Math.abs((+c.t.mi||0)-g.mi)<1.5)||ch[ch.length-1];gpxImp={...g,kg:pk.t?String(pk.t.kg):store.get("lastKg",""),time:g.mins?hmS(g.mins):"",pick:pk.key}}
    catch(e){gpxImp={msg:"Couldn't read that file. Export it as GPX (not FIT or TCX) and try again."}}renderTrack()});t.value="";return}
  if(t.dataset&&t.dataset.gi&&gpxImp){gpxImp[t.dataset.gi]=t.value}});
document.addEventListener("input",ev=>{const t=ev.target;if(t.dataset&&t.dataset.gi&&gpxImp)gpxImp[t.dataset.gi]=t.value});
document.addEventListener("click",ev=>{const t=ev.target;if(t.closest("[data-gisave]")){gpxSave();return}if(t.closest("[data-gicancel]")){gpxImp=null;renderTrack()}});

/* ---------- navigation skills: extra drill types ---------- */
/* Naismith: 5 km/h on the flat plus 1 minute for every 10 m of climb. Magnetic variation: if magnetic north is west of grid, add it to a grid bearing; if east, take it off. */
function navDrill(pool,type=pick(["naismith","naismith","magnetic","back"])){
  if(type==="magnetic"){const g=Math.floor(Math.random()*360),v=1+Math.floor(Math.random()*4),west=Math.random()<0.5,r=((west?g+v:g-v)+360)%360,f=x=>String(((x%360)+360)%360).padStart(3,"0")+"°";
    const opts=shuffle(uniqOpts(r,shuffle([west?g-v:g+v,g,g+2*v,g-2*v]),(a,b)=>((a-b)%360+360)%360===0));
    return {type,q:`Your grid bearing is ${f(g)}. The map says magnetic north is ${v}° ${west?"west":"east"} of grid north. What do you set on the compass?`,opts:opts.map(f),right:opts.indexOf(r),
      why:`Magnetic north ${west?"west":"east"} of grid means you ${west?"add":"take off"} the difference when going from grid to magnetic: ${f(g)} ${west?"+":"−"} ${v}° = ${f(r)}. Across much of Great Britain magnetic north is now close to grid north, so check the figure printed on your own map.`}}
  let a,b,tries=0;do{a=pick(pool);b=pick(pool);tries++}while((a===b||km(a,b)<0.8||km(a,b)>8||a.h==null||b.h==null)&&tries<200);if(tries>=200)return null;
  if(type==="back"){const r=brg(a,b),back=(r+180)%360,f=x=>String(((Math.round(x)%360)+360)%360).padStart(3,"0")+"°";
    const opts=shuffle(uniqOpts(back,shuffle([r,(r+90)%360,(r+270)%360,(360-r)%360]),(x,y)=>Math.min(Math.abs(x-y),360-Math.abs(x-y))<10));
    return {type,q:`You walked from <b>${esc(a.name)}</b> to <b>${esc(b.name)}</b> on a grid bearing of ${f(r)}. What bearing takes you straight back?`,opts:opts.map(f),right:opts.indexOf(back),
      why:`A back bearing is the forward bearing plus or minus 180°: ${f(r)} ${r<180?"+":"−"} 180° = ${f(back)}. Useful when you need to retrace your steps in poor visibility.`}}
  const d=km(a,b),climb=Math.max(0,b.h-a.h),mins=Math.round(d/5*60+climb/10),hm2=m=>m>=60?`${Math.floor(m/60)} h ${String(m%60).padStart(2,"0")}`:`${m} min`;
  const opts=shuffle(uniqOpts(mins,shuffle([Math.round(d/5*60),Math.round(mins*1.4),Math.round(mins*0.7),mins+20,Math.max(5,mins-15)]),(x,y)=>Math.abs(x-y)<4));
  return {type,q:`From <b>${esc(a.name)}</b> (${a.h} m) to <b>${esc(b.name)}</b> (${b.h} m) is ${d.toFixed(1)} km in a straight line. Using Naismith's rule, how long without a load?`,opts:opts.map(hm2),right:opts.indexOf(mins),
    why:`Naismith: 12 minutes a km on the flat (5 km/h) plus 1 minute for every 10 m of climb. ${d.toFixed(1)} km × 12 = ${Math.round(d*12)} min, plus ${climb} m ÷ 10 = ${Math.round(climb/10)} min, so about ${hm2(mins)}. With a heavy bergen, at night or on rough ground, add a third or more.`};
}

/* ---------- course admin: what to sort before and during a course ---------- */
KIT.push(
 {id:"jibefore",title:"Course: before you go",items:["Read your joining instructions twice and check the kit list against them","Fitness test (PFA, ACMT or course entry test) in date, with proof if asked","Medical and dental checks done; any injuries declared","Two pairs of boots, both broken in; no new kit on the course","Admin kit: foot powder, tape, blister plasters, spare laces, sewing kit, bags for wet kit","Food for the journey and the first night","Taper done: arrive rested, not freshly sore"]},
 {id:"oncourse",title:"Course: daily admin",items:["Feet first: wash, dry, check and treat every night","Kit for tomorrow packed and checked before you sleep","Eat every meal you're given, and snack on the move","Drink to thirst, more in heat; watch your urine colour","Dry wet kit where you can; keep one set of dry kit sealed","Sleep whenever you can, even 20 minutes","Report injuries early: hiding one usually ends a course later"]});
const EXPECT=[
 ["P Company","Eight events in Test Week: the 10-miler, trainasium, log race, steeplechase, 2-miler, 20-miler, stretcher race and milling. The 10-miler carries a 35 lb bergen plus water and a weapon."],
 ["All Arms Commando Course (AACC)","13 weeks after a 4-week preparation course. Entry needs the PCPA, a swim test and in-date fitness tests. The four commando tests come at the end: endurance course, Tarzan assault course, 9-mile speed march and the 30-miler on Dartmoor."],
 ["Ranger Qualification Course","Day one starts with the 15 km march with 25 kg in under 2:15. Failing it means a return to unit."],
 ["Pathfinder Selection Cadre","About six weeks. Unofficial accounts describe two 8-mile speed marches, a 10-miler and a 2-miler in week one, then a week in the hills ending with a 40-mile march, then patrol skills, live firing and a final exercise. Weights, times and the pass mark aren't published."],
 ["UKSF Briefing Course","Six days, starting with the entry tests: the 12.8 km march with 15 kg in under 2 hours, a swim test and navigation theory."],
 ["UKSF Selection: Hills","Solo loaded navigation in the Brecon Beacons for about four weeks, or three for the SAS Reserve according to Army Jobs: the Fan Dance at the end of week one, ending with the Long Drag."],
 ["Cambrian Patrol","A patrol exercise of about 48 hours, covering up to about 40 miles with about 25 kg of kit."]];
function expectHTML(){return `<div class="card"><div class="ch"><h3>What to expect on each course</h3></div>${EXPECT.map(([n,t])=>`<details><summary class="sum">${esc(n)}</summary><p style="font-size:var(--t4)">${esc(t)}</p></details>`).join("")}<p class="muted" style="font-size:var(--t2)">From the published sources on the Pathway screen. Your joining instructions take priority.</p></div>`}

/* ---------- encrypted backup: move data between devices with a passphrase ---------- */
const b64=u=>btoa(String.fromCharCode(...new Uint8Array(u))),unb64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
async function bkKey(pass,salt){const base=await crypto.subtle.importKey("raw",new TextEncoder().encode(pass),"PBKDF2",false,["deriveKey"]);
  return crypto.subtle.deriveKey({name:"PBKDF2",salt,iterations:250000,hash:"SHA-256"},base,{name:"AES-GCM",length:256},false,["encrypt","decrypt"])}
async function encBackup(pass){const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12)),k=await bkKey(pass,salt);
  const ct=await crypto.subtle.encrypt({name:"AES-GCM",iv},k,new TextEncoder().encode(JSON.stringify(backupData())));
  return {app:"bergen",v:2,enc:"aes-gcm-pbkdf2",saved:new Date().toISOString(),salt:b64(salt),iv:b64(iv),ct:b64(ct)}}
async function decBackup(o,pass){const k=await bkKey(pass,unb64(o.salt));const pt=await crypto.subtle.decrypt({name:"AES-GCM",iv:unb64(o.iv)},k,unb64(o.ct));return new TextDecoder().decode(pt)}
var encPending=null;
async function saveEncBackup(){const p=$("#bkPass"),m=$("#dataMsg");if(!p||p.value.length<8){m.textContent="Choose a passphrase of at least 8 characters. You'll need it to restore.";return}
  const o=await encBackup(p.value),name=`bergen-backup-${isoLocal(today())}.bergen`,file=new File([JSON.stringify(o)],name,{type:"application/octet-stream"});p.value="";
  const done=backupDone;
  if(navigator.canShare&&navigator.canShare({files:[file]})){try{await navigator.share({files:[file],title:name});done();m.textContent="Encrypted backup shared. Open it on your other device with the same passphrase.";return}catch(e){if(e&&e.name==="AbortError")return}}
  const a=document.createElement("a");a.href=URL.createObjectURL(file);a.download=name;document.body.appendChild(a);a.click();a.remove();done();m.textContent=`Saved ${name}, encrypted with your passphrase.`}
async function openEncBackup(){const p=$("#bkPass"),m=$("#dataMsg");if(!encPending)return;if(!p||!p.value){m.textContent="Enter the passphrase this backup was saved with.";return}
  try{const txt=await decBackup(encPending,p.value);p.value="";encPending=null;previewBackup(txt)}catch(e){m.textContent="That passphrase doesn't open this backup."}}
function encBackupHTML(){return `<details id="encBk"><summary class="sum">Encrypted backup, to move to another device</summary>
  <p class="muted" style="font-size:var(--t3)">Locks the backup with a passphrase, so it's safe to send by email, AirDrop or a cloud drive. Bergen never sees the passphrase and can't recover it.</p>
  <div class="field" style="max-width:320px"><label for="bkPass">Passphrase</label><input type="password" id="bkPass" autocomplete="new-password" minlength="8"></div>
  <div style="display:flex;flex-wrap:wrap;gap:8px"><button class="btn solid" data-bk="enc">Save encrypted backup</button><label class="btn" for="bkEncFile" tabindex="0">Open encrypted backup</label><input type="file" id="bkEncFile" accept=".bergen,.json,application/octet-stream,application/json" hidden>${encPending?`<button class="btn solid" data-bk="dec">Unlock it</button>`:""}</div></details>`}
function renderEncBk(){const s=$("#encBkSlot");if(s)s.innerHTML=encBackupHTML()}
document.addEventListener("click",ev=>{const b=ev.target.closest("[data-bk]");if(!b)return;if(b.dataset.bk==="enc")saveEncBackup();if(b.dataset.bk==="dec")openEncBackup()});
document.addEventListener("change",ev=>{const t=ev.target;if(t.id==="bkEncFile"&&t.files&&t.files[0]){t.files[0].text().then(txt=>{let o=null;try{o=JSON.parse(txt)}catch(e){}
  if(o&&o.enc==="aes-gcm-pbkdf2"&&o.ct){encPending=o;renderEncBk();$("#encBk").open=true;$("#dataMsg").textContent="Enter the passphrase and tap Unlock it."}else previewBackup(txt)});t.value=""}});

/* ================= coach & buddies: send your week inside a link, weekly challenge; feedback ================= */
const SQM=[["mi","Loaded miles",v=>uD(v)],["kgmi","kg-miles carried",v=>Math.round(uMi(+v)).toLocaleString("en-GB")],["days","Training days",v=>String(v)]];
let sqIn=null,sqMsg="";
function b64uDec(t){const s=atob(t.replace(/-/g,"+").replace(/_/g,"/"));return JSON.parse(new TextDecoder().decode(Uint8Array.from(s,c=>c.charCodeAt(0))))}
function myCard(){const m0=monday(today()),k=isoLocal(m0),wm=weekMiles(),lw=loadWeeks().find(w=>w.wk===k)||{};
  const days=trainedWeeks()[k]||0;
  const since=isoLocal(addD(today(),-28));let best=null;
  [...Object.values(S.tablog),...S.freetabs].forEach(v=>{const mi=+v.mi,mins=parseHM(v.time);if(v.date>=since&&mi>=4&&mins){const p=mins/mi;if(p>=7&&(!best||p<best.p))best={p:+p.toFixed(2),mi:+mi.toFixed(1),kg:+v.kg||0}}});
  const hist=[...Array(4)].map((_,i)=>+(wm[isoLocal(addD(m0,-7*(3-i)))]||0).toFixed(1));
  const t=S.tier&&TIER[S.tier.id]?S.tier:null,P=PATHS[pathId()];
  return {v:1,n:String(store.get("sqName","")).trim().slice(0,30),wk:k,mi:+(wm[k]||0).toFixed(1),kgmi:Math.round(lw.kgmi||0),days,max:+(lw.max||0),best,hist,
    path:P?P.name:"",tier:t?`${TIER[t.id].name}, week ${tierWeek()} of ${TIER[t.id].weeks}`:"",tests:t?Object.entries(t.tests||{}).filter(([id,x])=>x&&x.pass&&TIER[id]).map(([id])=>TIER[id].name):[],sent:isoLocal(today())}}
function cleanCard(c){if(!c||typeof c!=="object")return null;const num=(x,hi)=>{x=+x;return isFinite(x)&&x>=0?Math.min(x,hi):0},str=(x,n)=>String(x==null?"":x).slice(0,n),dt=x=>/^\d{4}-\d\d-\d\d$/.test(x)?x:"";
  const o={n:str(c.n,30).trim()||"A mate",wk:dt(c.wk),mi:num(c.mi,500),kgmi:num(c.kgmi,50000),days:Math.round(num(c.days,7)),max:num(c.max,100),hist:Array.isArray(c.hist)?c.hist.slice(0,4).map(x=>num(x,500)):[],
    best:c.best&&typeof c.best==="object"?{p:num(c.best.p,60),mi:num(c.best.mi,100),kg:num(c.best.kg,100)}:null,path:str(c.path,60),tier:str(c.tier,80),tests:Array.isArray(c.tests)?c.tests.slice(0,8).map(x=>str(x,40)):[],sent:dt(c.sent),exp:dt(c.exp)};
  return o.wk?o:null}
function cardHTML(c,me){const wkNow=isoLocal(monday(today()))===c.wk,mx=Math.max(1,...c.hist);
  return `<div class="stat"><div><b>${uD(c.mi)}</b><span>Loaded miles</span></div><div><b>${Math.round(uMi(c.kgmi)).toLocaleString("en-GB")}</b><span>kg-miles</span></div><div><b>${c.days}</b><span>Training days</span></div><div><b>${c.max?fmtKg(c.max)+" kg":"–"}</b><span>Heaviest carry</span></div></div>
    ${c.hist.length?`<div class="sqhist" role="img" aria-label="Loaded miles, last 4 weeks: ${c.hist.map(x=>uD(x)).join(", ")}">${c.hist.map((v,i)=>`<span style="--h:${Math.round(v/mx*100)}%"><i></i><small>${i===c.hist.length-1?"This wk":`${c.hist.length-1-i} wk ago`}</small></span>`).join("")}</div>`:""}
    <ul class="tlist" style="margin:0">${c.best?`<li>Best pace, last 4 weeks: <b>${mmss(c.best.p*60)} min/mile</b> over ${c.best.mi} miles${c.best.kg?` with ${fmtKg(c.best.kg)} kg`:""}</li>`:""}${c.path?`<li>Aiming for: ${esc(c.path)}</li>`:""}${c.tier?`<li>Pathway: ${esc(c.tier)}</li>`:""}${c.tests.length?`<li>Tests passed: ${c.tests.map(esc).join(", ")}</li>`:""}
    ${me?"":`<li class="muted">Sent ${c.sent?fmtD(parseD(c.sent)):"–"}${wkNow?"":`, for the week of ${fmtD(parseD(c.wk))}`}</li>`}</ul>`}
function renderSquad(){const box=$("#squadBox");if(!box)return;const me=myCard(),all=store.get("squad",{}),mates=Object.fromEntries(Object.entries(all).filter(([,c])=>!c.exp||c.exp>=isoLocal(today())));if(Object.keys(mates).length!==Object.keys(all).length)store.set("squad",mates);
  const wk=isoLocal(monday(today())),met=store.get("sqMetric","mi"),M=SQM.find(x=>x[0]===met)||SQM[0];
  const rows=[{...me,n:me.n||"You",you:true},...Object.values(mates).filter(c=>c.wk===wk)].sort((a,b)=>(+b[M[0]])-(+a[M[0]]));
  const stale=Object.values(mates).filter(c=>c.wk!==wk);
  box.innerHTML=`${sqLockHTML()}${sqIn?`<div class="card sqin" role="status"><div class="ch"><h3>From ${esc(sqIn.n)}</h3><span class="muted mono">week of ${fmtD(parseD(sqIn.wk))}</span></div>${cardHTML(sqIn,false)}
      <div class="ci-acts"><button class="btn solid" data-sq="keep">Add to my squad</button><button class="btn" data-sq="drop">Dismiss</button></div>
      <p class="muted" style="font-size:var(--t3)">Then send yours back, so they can see how you compare.</p></div>`:""}
    <div class="card"><div class="ch"><h3>Your week</h3><span class="muted mono">from ${fmtD(monday(today()))}</span></div>
      <div class="field"><label for="sqName">Your name, as your squad will see it</label><input type="text" id="sqName" maxlength="30" autocomplete="nickname" placeholder="First name or nickname" value="${esc(store.get("sqName",""))}"></div>
      ${cardHTML(me,true)}
      <p class="muted" style="font-size:var(--t2)">A link holds only the numbers above and your name. Send a new one after each TAB so it stays current.</p></div>
    ${sqPeopleHTML()}
    <div class="card"><div class="ch"><h3>Weekly challenge</h3><span class="muted mono">resets Monday</span></div>
      <div class="seg" role="group" aria-label="Challenge measure">${SQM.map(([k,l])=>`<button data-sqm="${k}" aria-pressed="${k===M[0]}">${l}</button>`).join("")}</div>
      ${rows.length>1?`<ol class="sqboard">${rows.map((r,i)=>`<li class="${r.you?"you":""}"><span class="rk">${i+1}</span><span class="nm">${esc(r.n)}${r.you?" (you)":""}</span><b>${M[2](r[M[0]])}</b></li>`).join("")}</ol>`
        :`<p class="muted">No one's in this week's challenge yet. Send your link to a mate and ask them to send theirs back. Their card shows up here when you open it.</p>`}
      ${stale.length?`<p class="muted" style="font-size:var(--t3)">Waiting for this week's card from ${stale.map(c=>esc(c.n)).join(", ")}.</p>`:""}
      <p class="muted" style="font-size:var(--t2)">kg-miles is weight carried times distance, so a heavier, shorter TAB can beat a light long one. Don't chase the board in a deload week: the plan comes first.</p></div>
    ${Object.keys(mates).length?`<div class="card"><div class="ch"><h3>Your squad</h3></div>${Object.entries(mates).map(([id,c])=>`<details class="sqmate"><summary class="sum">${esc(c.n)} <small class="muted">· ${c.sent?fmtD(parseD(c.sent)):""}</small></summary>${cardHTML(c,false)}<button class="btn" data-sqdel="${esc(id)}" style="justify-self:start">Remove ${esc(c.n)}</button></details>`).join("")}</div>`:""}
    <div class="card"><div class="ch"><h3>For a coach or PTI</h3></div><p class="muted" style="font-size:var(--t3)">For the full picture, with every session, TAB, morning check and foot problem, send the one-page weekly summary instead. You can share it, copy it or print it to PDF. The summary isn't locked: anyone it's passed on to can read it.</p>
      <button class="btn" data-sumopen style="justify-self:start">Open the weekly summary</button></div>`;sqPrep()}
function sqOpenLink(){const h=location.hash,k=/^#lock=([0-9A-Z]{8})\.([\w-]{60,})$/.exec(h);
  if(k){sqIn=null;sqMsg="";sqLock={id:k[1],data:k[2]};history.replaceState(null,"","#squad");show();const c=store.get("sqKeys",{})[k[1]];if(c)sqTry(c,true);return true}
  if(h.startsWith("#lock=")){sqLock=sqIn=null;sqMsg="That link didn't open: it may have been cut short when it was copied. Ask them to send it again.";history.replaceState(null,"","#squad");show();return true}
  /* links made before they were locked */
  if(!h.startsWith("#card="))return false;let c=null;try{c=cleanCard(b64uDec(h.slice(6)))}catch(e){}
  sqIn=c;sqMsg=c?"":"That link didn't open: it may have been cut short when it was copied. Ask them to send it again.";history.replaceState(null,"","#squad");show();return true}
document.addEventListener("click",ev=>{const t=ev.target;
  const a=t.closest("[data-sq]");if(a){const x=a.dataset.sq;if(x==="add"||x==="unlock")return;
    if(x==="keep"&&sqIn){const m=store.get("squad",{});m[sqIn.n.toLowerCase()]=sqIn;store.set("squad",m);sqMsg=`${sqIn.n} is in your squad.`;sqIn=null}
    if(x==="drop"){sqIn=sqLock=null;sqMsg=""}renderSquad();return}
  const m=t.closest("[data-sqm]");if(m){store.set("sqMetric",m.dataset.sqm);renderSquad();return}
  const d=t.closest("[data-sqdel]");if(d){const s=store.get("squad",{});delete s[d.dataset.sqdel];store.set("squad",s);renderSquad();return}});
document.addEventListener("change",ev=>{if(ev.target.id==="sqName"){store.set("sqName",ev.target.value.trim().slice(0,30));renderSquad()}});

/* ---------- feedback: a GitHub issue (public) or an email, with optional device details ---------- */
const FEEDBACK_EMAIL="gigi2549@proton.me",FEEDBACK_REPO="https://github.com/cbckhk6h4v-eng/Plan-B-Training-Plan";
let fbDraft=store.get("fbDraft",{kind:"bug",msg:"",dev:true}),fbMsg="";
function fbDevice(){const st=window.matchMedia&&matchMedia("(display-mode: standalone)").matches;return `Device: ${navigator.userAgent}\nScreen: ${screen.width}×${screen.height}, ${st?"installed app":"browser"}\nScreen open: ${(location.hash||"#today").slice(1)}\nPathway: ${S.tier&&TIER[S.tier.id]?TIER[S.tier.id].name:"not set"}\nDate: ${isoLocal(today())}`}
function fbBody(){return `${fbDraft.msg.trim()}${fbDraft.dev?`\n\n---\n${fbDevice()}`:""}`}
function fbTitle(){const k={bug:"Bug",idea:"Idea",other:"Feedback"}[fbDraft.kind]||"Feedback",first=fbDraft.msg.trim().split(/\n/)[0].slice(0,60);return `${k}: ${first||"(no summary)"}`}
function renderFeedback(){const box=$("#fbBox");if(!box)return;const ok=fbDraft.msg.trim().length>=5;
  box.innerHTML=`<div class="card"><div class="seg" role="group" aria-label="What kind of feedback">${[["bug","Something's wrong"],["idea","An idea"],["other","Something else"]].map(([k,l])=>`<button data-fbk="${k}" aria-pressed="${fbDraft.kind===k}">${l}</button>`).join("")}</div>
    <div class="field" style="margin-top:10px"><label for="fbText">${fbDraft.kind==="bug"?"What happened, and what did you expect? Which screen were you on?":fbDraft.kind==="idea"?"What would you like Bergen to do?":"Your message"}</label><textarea id="fbText" rows="6" maxlength="3000">${esc(fbDraft.msg)}</textarea></div>
    <label class="tog"><input type="checkbox" id="fbDev" ${fbDraft.dev?"checked":""}><span><b>Include device details</b>: your phone model and browser, the screen you're on, and your pathway tier. No training data, location or name.</span></label>
    ${fbDraft.dev?`<details><summary class="sum">See what's included</summary><pre class="fbdev">${esc(fbDevice())}</pre></details>`:""}
    <div class="ci-acts" style="margin-top:8px">${FEEDBACK_EMAIL?`<button class="btn solid" data-fb="email"${ok?"":" disabled"}>Send by email</button>`:""}<button class="btn${FEEDBACK_EMAIL?"":" solid"}" data-fb="github"${ok?"":" disabled"}>Post on GitHub</button><button class="btn" data-fb="copy"${ok?"":" disabled"}>Copy text</button></div>
    <p class="muted" id="fbMsg" role="status" style="font-size:var(--t3)">${esc(fbMsg)}</p>
    <p class="muted" style="font-size:var(--t2)">${FEEDBACK_EMAIL?"Email goes from your own mail app. ":""}Posts on GitHub are public and need a free GitHub account, so leave out anything personal. Your draft is kept on this phone until you send it.</p></div>`}
document.addEventListener("click",ev=>{const t=ev.target;const k=t.closest("[data-fbk]");if(k){fbDraft.kind=k.dataset.fbk;store.set("fbDraft",fbDraft);renderFeedback();return}
  const b=t.closest("[data-fb]");if(!b||b.disabled)return;const a=b.dataset.fb;
  if(a==="github"){window.open(`${FEEDBACK_REPO}/issues/new?title=${encodeURIComponent(fbTitle())}&body=${encodeURIComponent(fbBody())}`,"_blank","noopener");fbDone("Opened GitHub. Check it and tap Create. Thanks.")}
  if(a==="email"&&FEEDBACK_EMAIL){location.href=`mailto:${FEEDBACK_EMAIL}?subject=${encodeURIComponent("Bergen "+fbTitle())}&body=${encodeURIComponent(fbBody())}`;fbDone("Opened your mail app. Thanks.")}
  if(a==="copy"){navigator.clipboard.writeText(`${fbTitle()}\n\n${fbBody()}`).then(()=>{fbMsg="Copied.";renderFeedback()}).catch(()=>{fbMsg="Copy was blocked here. Select the text above and copy it yourself.";renderFeedback()})}});
function fbDone(m){fbMsg=m;fbDraft={kind:fbDraft.kind,msg:"",dev:fbDraft.dev};store.set("fbDraft",fbDraft);setTimeout(renderFeedback,400)}
document.addEventListener("input",ev=>{if(ev.target.id==="fbText"){fbDraft.msg=ev.target.value;store.set("fbDraft",fbDraft);const ok=fbDraft.msg.trim().length>=5;document.querySelectorAll("[data-fb]").forEach(b=>b.disabled=!ok)}});
document.addEventListener("change",ev=>{if(ev.target.id==="fbDev"){fbDraft.dev=ev.target.checked;store.set("fbDraft",fbDraft);renderFeedback()}});
function onExtraView(){if(sqOpenLink()){renderSquad();return}const h=location.hash;if(h==="#squad")renderSquad();if(h==="#feedback")renderFeedback()}
window.addEventListener("hashchange",onExtraView);setTimeout(onExtraView,0);

/* ================= equipment: gym, minimal kit or bergen only ================= */
S.equip=store.get("equip","gym");KEYS.push("equip");
const EQ=[["gym","Gym","Barbells, machines"],["min","Minimal kit","Dumbbells or a kettlebell, bar, band"],["none","Bergen only","Bodyweight, bergen, a bar or branch"]];
/* Longer phrases first. [pattern, minimal kit, bergen only]; null keeps the original. */
const EQSW=[
 [/back squat or trap bar deadlift|trap bar deadlift or back squat/gi,"Goblet squat or dumbbell deadlift","Bergen squat or bergen deadlift"],
 [/back squat \/ front squat|back squat \(4 s lower, 1 s up\)|back squat|front squat/gi,"Goblet squat, 3 s lower","Bergen squat (loaded bergen on), 3 s lower"],
 [/trap bar jump deadlift/gi,"Dumbbell jump squat (light)","Squat jump"],
 [/trap bar deadlift/gi,"Kettlebell or dumbbell deadlift","Bergen deadlift (lift it by the grab handle)"],
 [/romanian deadlift/gi,"Dumbbell Romanian deadlift","Single-leg Romanian deadlift holding the bergen"],
 [/bench press \/ incline bench press|dumbbell bench \/ dumbbell incline bench|incline bench press|bench press/gi,"Dumbbell floor press","Press-ups, feet raised or bergen on"],
 [/shoulder press \/ push press|push press|shoulder press/gi,"Dumbbell push press","Pike press-ups (or a bergen push press)"],
 [/seated row \/ bent-over row \/ weighted pull-up|seated row \/ bent-over row|bent-over barbell row|bent-over row|seated cable row|seated row/gi,"One-arm dumbbell row","Bergen bent-over row"],
 [/weighted pull-up \/ lat pull-down|weighted pull-ups|weighted pull-up|lat pull-down/gi,"Pull-ups (a dumbbell between your feet once you can do 10)","Pull-ups on a bar or branch (bergen on once you can do 10)"],
 [/20 m sled push|sled push/gi,"20 m bergen drag on grass","20 m bergen drag on grass"],
 [/face pulls/gi,"Band face pulls","Y-T-W raises lying face down"],
 [/hamstring curls?/gi,"Single-leg glute bridge","Single-leg glute bridge"],
 [/4-way band walk/gi,null,"4-way lateral lunge walk"],
 [/lateral raises/gi,"Dumbbell lateral raises","Plank shoulder taps"],
 [/farmer carry/gi,"Dumbbell or kettlebell farmer carry","Bergen bear-hug carry"],
 [/seated medicine ball throws \d+ × \d+ \(4 kg\)/gi,"Explosive press-ups 4 × 4","Explosive press-ups 4 × 4"],
 [/kettlebell swing/gi,null,"Hip thrust with the bergen across your hips"]];
function eqText(s){if(S.equip==="gym"||!s)return s;const col=S.equip==="min"?1:2;let o=String(s);
  EQSW.forEach(r=>{const rep=r[col];if(rep)o=o.replace(r[0],(m,off)=>{const first=/(^|[.:(]\s*)$/.test(o.slice(0,off).trimEnd()+(off?" ":""))||!o.slice(0,off).trim();return first?rep:rep[0].toLowerCase()+rep.slice(1)})});return o}
function equipSeg(){return `<div class="ctl eqctl"><span>Equipment</span><div class="seg" role="group" aria-label="Equipment">${EQ.map(([k,l,s])=>`<button data-equip="${k}" aria-pressed="${S.equip===k}">${l}<span class="s">${s}</span></button>`).join("")}</div>
  ${S.equip!=="gym"?`<p class="muted" style="font-size:var(--t3);margin:6px 0 0">Gym lifts are swapped for ${S.equip==="min"?"dumbbell, kettlebell and pull-up bar":"bodyweight and loaded-bergen"} versions. Keep the sets and reps. When every set feels easy, ${S.equip==="min"?"go heavier, or slow the lowering to 3–4 seconds":"add weight to the bergen, or slow the lowering to 3–4 seconds"}. The TABs don't change.</p>`:""}</div>`}
function eqLoadNote(){return S.equip==="min"?"The heaviest weight you can lift for every rep with 1–2 left in the tank":"Bodyweight or the bergen: add weight or slow the lowering when it gets easy"}
document.addEventListener("click",ev=>{const b=ev.target.closest("[data-equip]");if(!b)return;S.equip=b.dataset.equip;save();renderAll();renderPathPlan();if(typeof renderCprep==="function")renderCprep();renderTodayDay()});

/* ================= Today: any date's plan, plus extra activity ================= */
S.extra=store.get("extra",[]);KEYS.push("extra");
let dayOff=0,xaDraft=null;
const XA=[["run","Run"],["tab","TAB or ruck"],["walk","Walk or hike"],["gym","Gym or circuit"],["swim","Swim"],["bike","Bike"],["sport","Sport"],["mobility","Mobility or yoga"],["other","Other"]];
/* which plan week a date falls in, without its sessions */
function planOn(d){return adHold()?planRaw(d,true):planRaw(d)}
/* tierOnly leaves out the dated plan, which is what holding it back means */
function planRaw(d,tierOnly){const pid=pathId(),c=!tierOnly&&PATHS[pid]&&PATHS[pid].cp;
  if(!tierOnly&&pid==="uksf"&&(S.bac||S.sel)){const loc=blockWeekRaw(d);if(loc)return {kind:"uksf",ph:BYID[loc.id],w:loc.week}}
  const cs=cpStart();if(cs&&c&&CPLAN[c]){const w=wkIdx(d,cs)+1;if(w>=1&&w<=16)return {kind:"cp",id:c,w,start:cs}}
  if(S.tier&&TIER[S.tier.id]){const start=parseD(S.tier.start),w=wkIdx(d,start)+1;if(w>=1&&w<=TIER[S.tier.id].weeks)return {kind:"tier",id:S.tier.id,w,start}}
  return null}
function dayPlanFor(d){const di=(d.getDay()+6)%7,p=planOn(d);if(!p)return null;const {w,id}=p;
  if(p.kind==="uksf"){const ph=p.ph;return {kind:"uksf",title:`${ph.name}, week ${w}`,ph,wk:w,day:weekSched(ph,w,S.opt)[di],dk:`${ph.id}:${w}:${S.opt}:${di}`}}
  if(p.kind==="cp")return {kind:"cp",title:`${CPLAN[id].short} prep, week ${w} of 16`,x:cpDays(id,w)[di],w,dk:`${id}:${w}:${di}`};
  return {kind:"tier",title:`${TIER[id].name}, week ${w} of ${TIER[id].weeks}`,x:tierDays(id,w).days[di],w}}
/* Exercise names in plan text become demo buttons */
const EXLINK=[["rear-foot-elevated split squats?","rfess"],["single-leg (?:rdl|romanian deadlifts?)","sl_rdl"],["romanian deadlifts?|\\brdls?\\b","rdl"],["(?:trap|hex) bar (?:jump )?deadlifts?","trap_bar"],["back squats?","back_squat"],["front squats?","front_squat"],["split squats?","split_squat"],
 ["(?:weighted )?pull-ups?","weighted_pullup"],["lat pull-downs?","lat_pulldown"],["push press","push_press"],["shoulder press","shoulder_press"],["dumbbell (?:bench|floor) press","db_bench"],["bench press","bench"],["press-ups?","pushup"],["(?:loaded )?step-ups?","step_up"],
 ["farmer (?:carry|carries|walks?)","farmer"],["bent-over rows?","bent_row"],["seated rows?","seated_row"],["side planks?","side_plank"],["planks?(?! shoulder)","plank"],["goblet squats?","goblet_squat"],["inverted rows?","inverted_row"],["(?:seated )?medicine ball throws?","mb_throw"],["broad jumps?","broad_jump"],["shuttle sprints?","shuttle"],["burpees?","burpee"],
 ["water can carr(?:y|ies)","water_can"],["repeated lift and carry","lift_carry"],["(?:vehicle )?casualty lifts?","casualty_lift"],["casualty drags?","casualty_drag"],["fireman(?:'|&#39;)s carr(?:y|ies)","fm_carry"],["sandbag (?:carr(?:y|ies)|on one shoulder)","sandbag_carry"],["rope climbs?","rope_climb"],["leg raises?","leg_raise"],["back extensions?","back_ext"],["(?:slow |eccentric )?calf (?:raises|lowers)","calf"],
 ["kettlebell swings?","kb_swing"],["nordics?(?: curls?)?","nordic"],["lateral raises?","lateral_raise"],["face pulls?","face_pull"],["box jumps?","box_jump"],["sled push(?:es)?","sled_push"],["band walks?","band_walk"],["hamstring curls?","ham_curl"],["renegade rows?","renegade"],
 ["(?:pack(?:ing)?|fit(?:ting)?) (?:the|your|a) bergen","bergen_pack,bergen_on,bergen_fit"],["tab(?:'|&#39;)ing technique","tab_flat,tab_up,tab_down"],["foam rolling",EXCAT["Foam rolling"].join(",")],["mobility",EXCAT.Mobility.join(",")],["stretch\\b",EXCAT.Stretches.join(",")]];
const EXLINK_RE=new RegExp(`\\b(${EXLINK.map(x=>`(${x[0]})`).join("|")})`,"gi");
function linkEx(t){const h=esc(t);return h.replace(EXLINK_RE,(m,...g)=>{const i=g.slice(1,EXLINK.length+1).findIndex(x=>x!==undefined),id=i>=0?EXLINK[i][1]:null;return id&&EX[id.split(",")[0]]?`<button class="exname" data-demo="${id}"><span class="play" aria-hidden="true">▶</span>${m}</button>`:m})}
function dayItemHTML(dp,isToday){
  if(dp.kind==="uksf"){const w=dp.wk-1,rest=dp.day[0].length===1&&dp.day[0][0]==="rest";
    return dp.day[0].map((k,i)=>{const s=sessInfo(k,dp.ph,w);return (i?`<div class="orjoin">${dp.day[1]==="or"?"or":"and"}</div>`:"")+`<button class="sbig ${s.key?"key":"sup"}" data-today="${k}" data-ph="${dp.ph.id}" data-wk="${dp.wk}"><span class="dot" aria-hidden="true"></span><span><b>${esc(s.title)}</b><small>${esc(eqText(s.sub))}${exProg(dp.ph,dp.wk,k)}</small></span><span class="go" aria-hidden="true">›</span></button>`}).join("")
      +(rest?"":`<label class="donebtn"><input type="checkbox" data-done="${dp.dk}" ${S.done[dp.dk]?"checked":""}> ${S.done[dp.dk]?"Done":"Mark as done"}</label>`)}
  const x=dp.x;let tick="<span></span>",dn=false;
  if(dp.kind==="cp"&&!x.r){dn=!!S.cprep.done[dp.dk];tick=`<label class="hit"><input type="checkbox" data-cpdone="${dp.dk}" ${dn?"checked":""} aria-label="Done: ${esc(x.t)}"></label>`}
  if(dp.kind==="tier"&&(x.key||x.dk)&&!x.test){const dk=x.key||x.dk;dn=!!S.tier.done[dk];tick=`<label class="hit"><input type="checkbox" data-tierdone="${dk}" ${dn?"checked":""} aria-label="Done: ${esc(x.t)}"></label>`}
  const rec=dp.kind==="cp"&&!x.r&&isToday&&adCpTab(x)?`<a class="btn" href="#track" data-trk="cp:${dp.dk}" style="justify-self:start;margin-top:6px">Record</a>`:dp.kind==="tier"&&x.key&&isToday?`<a class="btn${x.test?" solid":""}" href="#track" data-trk="${x.key}" style="justify-self:start;margin-top:6px">${x.test?"Record test":"Record"}</a>`:"";
  const more=x.r?"":`<a class="btn" href="#plan" data-plango="${dp.kind}:${dp.kind==="tier"?dp.w:dp.dk.split(":")[1]}" style="justify-self:start;margin-top:6px">Open in the plan</a>`;
  return `<div class="cp-days"><div class="cp-day${x.k?" key":""}${x.r?" rest":""}${dn?" done":""}">${tick}<div><b>${esc(x.t)}</b>${dayLines(x,dp.kind,dp.kind==="cp"?dp.dk:x.dk)}${fitLine(x,true)}<div class="ci-acts">${rec}${more}</div>${x.r?"":`<p class="muted" style="font-size:var(--t2);margin:4px 0 0">Tap an exercise with ▶ to see the demo.</p>`}</div></div></div>`}
document.addEventListener("click",ev=>{const g=ev.target.closest("[data-plango]");if(!g)return;const [k,w]=g.dataset.plango.split(":");
  if(k==="tier"&&S.tier){planSeen=S.tier.id;planStage=S.tier.id;planWk=+w}
  if(k==="cp"){S.cprep.wk=+w;S.cprep.pinned=true;save()}});
function xaLine(a){const lbl=(XA.find(x=>x[0]===a.type)||XA[XA.length-1])[1];
  return `<li><span><b>${esc(lbl)}</b>${a.min?` · ${a.min} min`:""}${+a.mi>0?` · ${(+a.mi).toFixed(1)} mi`:""}${+a.kg>0?` · ${fmtKg(+a.kg)} kg`:""}${a.rpe?` · effort ${a.rpe}/10`:""}${a.note?`<small data-nounit>${esc(a.note)}</small>`:""}</span><button class="btn" data-xadel="${a.id}" aria-label="Delete this ${esc(lbl.toLowerCase())}">Delete</button></li>`}
function renderTodayDay(){const box=$("#todayDay");if(!box)return;const d=addD(today(),dayOff),ds=isoLocal(d),di=(d.getDay()+6)%7,dp=dayPlanFor(d),isToday=dayOff===0;
  const sess=$("#todaySess");if(sess)sess.hidden=!isToday;
  const nm=isToday?"Today":dayOff===1?"Tomorrow":dayOff===-1?"Yesterday":DAYSL[di];
  const showPlan=!(isToday&&dp&&dp.kind==="uksf"),xs=S.extra.filter(a=>a.date===ds);
  xaDraft=xaDraft&&xaDraft.date===ds?xaDraft:{date:ds,type:"run",min:"",mi:"",kg:"",rpe:"",note:""};
  box.innerHTML=`<div class="card dayplan"><div class="daynav"><button class="btn" data-dayoff="-1" aria-label="Previous day">‹</button><div><b>${nm}</b><small>${DAYSL[di]} ${fmtD(d)}</small></div><button class="btn" data-dayoff="1" aria-label="Next day">›</button></div>
    ${isToday?"":`<button class="btn" data-dayoff="0" style="justify-self:center">Back to today</button>`}
    ${showPlan?(dp?rhFold(`<div class="eyebrow">${esc(dp.title)}</div>${dayItemHTML(dp,isToday)}`):`<p class="muted">Nothing in your plan for this date. ${S.tier||S.bac||S.sel?"It's outside your current plan's dates.":`Pick a tier on the <a href="#tiers">Pathway</a> screen, or add your dates in <a href="#settings">Settings</a>.`}</p>`):""}
    ${xs.length?`<h4 class="xah">Extra activity</h4><ul class="xalist">${xs.map(xaLine).join("")}</ul>`:""}
    ${isToday?adChangeHTML():""}
    ${dayOff>0?"":`<details class="xaform"><summary class="sum">Log extra activity${isToday?"":` for ${fmtD(d)}`}</summary>
      <div class="ci-grid"><div class="field"><label for="xaType">What</label><select id="xaType" data-xa="type">${XA.map(([k,l])=>`<option value="${k}"${xaDraft.type===k?" selected":""}>${l}</option>`).join("")}</select></div>
      <div class="field"><label for="xaMin">Minutes</label><input type="number" id="xaMin" data-xa="min" inputmode="numeric" min="1" max="1440" value="${esc(xaDraft.min)}"></div>
      <div class="field"><label for="xaMi">Miles (optional)</label><input type="number" id="xaMi" data-xa="mi" data-u="mi" inputmode="decimal" step="0.1" min="0" max="160" value="${esc(uIn(xaDraft.mi))}"></div>
      <div class="field"><label for="xaKg">Bergen kg (optional)</label><input type="number" id="xaKg" data-xa="kg" inputmode="decimal" step="0.5" min="0" max="80" value="${esc(xaDraft.kg)}"></div>
      <div class="field"><label for="xaRpe">Effort, 1–10</label><input type="number" id="xaRpe" data-xa="rpe" inputmode="numeric" min="1" max="10" value="${esc(xaDraft.rpe)}"></div>
      <div class="field" style="grid-column:1/-1"><label for="xaNote">Note (optional)</label><input type="text" id="xaNote" data-xa="note" maxlength="120" value="${esc(xaDraft.note)}"></div></div>
      <div class="ci-acts" style="margin-top:8px"><button class="btn solid" data-xaadd>Save for ${isToday?"today":fmtD(d)}</button></div>
      <p class="muted" id="xaMsg" role="status" style="font-size:var(--t3)"></p>
      <p class="muted" style="font-size:var(--t2)">A TAB or walk with a bergen weight and miles also counts towards your loaded miles and load warnings.</p></details>`}</div>`;renderDayEnd()}
document.addEventListener("click",ev=>{const t=ev.target;
  const o=t.closest("[data-dayoff]");if(o){const v=+o.dataset.dayoff;dayOff=v===0?0:Math.max(-60,Math.min(60,dayOff+v));renderTodayDay();return}
  if(t.closest("[data-xaadd]")){const x=xaDraft,m=$("#xaMsg"),min=Math.round(+x.min||0),mi=+x.mi||0,kg=+x.kg||0;
    if(!(min>0)&&!(mi>0)){if(m)m.textContent="Add the minutes, or the miles.";return}
    const a={id:Date.now(),date:x.date,type:x.type,min:min||"",mi:mi?+mi.toFixed(4):"",kg:kg||"",rpe:Math.min(10,Math.max(0,Math.round(+x.rpe||0)))||"",note:String(x.note||"").trim().slice(0,120)};
    if(mi>0&&kg>0&&(x.type==="tab"||x.type==="walk")){S.freetabs.unshift({date:a.date,mi:a.mi,time:min?hmS(min):"",kg,asc:0,xa:a.id})}
    S.extra.unshift(a);save();xaDraft=null;renderTodayDay();const mm=$("#xaMsg");if(mm)mm.textContent="Saved.";return}
  const del=t.closest("[data-xadel]");if(del){const id=+del.dataset.xadel;S.extra=S.extra.filter(a=>a.id!==id);S.freetabs=S.freetabs.filter(f=>f.xa!==id);save();renderTodayDay();return}});
document.addEventListener("input",ev=>{const t=ev.target;if(t.dataset&&t.dataset.xa&&xaDraft)xaDraft[t.dataset.xa]=uVal(t)});
document.addEventListener("change",ev=>{const t=ev.target;if(t.dataset&&t.dataset.xa&&xaDraft)xaDraft[t.dataset.xa]=uVal(t);if(t.id==="xaType")return});

/* ================= guided tour: walks through every screen with a spotlight; start any time from the ? button, More → Take the tour, settings, or #tour ================= */
const TOUR=[
  {q:1,t:"Welcome to Bergen",c:"The main parts of the app, in about a minute. Use Next and Back, or the arrow keys. The ? button on Today brings the tour back any time."},
  {v:"today",q:1,s:"#todayHero",t:"Today",c:"Your home screen. Where you are in the plan, how many of this week's sessions you've done, and your streak."},
  {v:"today",q:1,s:"#todayNext",t:"Your next step",c:"One clear thing to do now: the morning check, today's session, or a test when it's due."},
  {v:"today",s:"#todaySess",t:"Today's sessions",c:"Tap a session to open it in the plan with the weights, reps and coaching."},
  {s:"#themeBtn",t:"Display",c:"Switch between automatic, light, dark and a red night mode that keeps your night vision on early starts."},
  {v:"plan",q:1,s:"#pathPlan",t:"The plan",c:"The Plan tab follows the course you're training for: change it under Training for, and tap a stage to see it day by day. For UKSF Selection it's BACs and the Hills, six 8-week blocks worked back from your dates."},
  {v:"plan",s:"#weeks",alt:"#pathPlan .cp-weeks",t:"Weeks and options",c:"Pick a week and a schedule option. The plan below changes to match."},
  {v:"plan",s:"#c-strA",alt:"#pathPlan .cp-day",t:"Session cards",c:"Every lift with its sets and reps. Tick each exercise as you finish it, log your weights and reps, tick the day off, and tap a lift's name to watch its demo."},
  {v:"demos",s:"#demoGrid>*",t:"Exercise demos",c:"How to pack, fit and carry a bergen, plus every lift, stretch and mobility drill. Each has three cues, the most common mistake and step-by-step coaching. They're saved in the app and play with no signal.",w:"More → Exercise demos"},
  {v:"routes",q:1,s:"#routeList>*",t:"Hill routes",c:"Checkpoint routes across Great Britain and the Mournes, with grid references, leg bearings, timings at your pace and a GPX file for your watch."},
  {v:"maps",s:"#lmap",t:"Offline maps",c:"Contour maps of ten areas. Save an area once with signal and it works offline. Tap for a grid reference, measure a distance, change the map's look, or open your own GPX file."},
  {v:"routecard",s:"#rcTop",t:"Route card",c:"Tap your checkpoints on the map and Bergen fills in the legs, bearings, climb and timings. Print it, or follow it with GPS.",w:"Routes → Route card"},
  {v:"back",s:"#backBox .card",t:"Expected back",c:"Going alone? Send a friend your route, kit and return time from your own phone, then tell them when you're down.",w:"Routes → Expected back"},
  {v:"tiers",q:1,s:"#tierBox",t:"TAB'ing pathway",c:"Tiers from Foundation through Cambrian Patrol to a specialist course (Ranger, STA, Parachute Regiment, All Arms P Company, Pathfinders, Royal Marines or AACC) and UKSF Selection. Each ends in a test, and passing it opens the next tier.",w:"Plan → Pathway"},
  {v:"tiers",s:"#readyScore",t:"Readiness score",c:"A score out of 100 for your next test, worked out from your last 8 weeks of TABs: an estimated test time, distance, load, consistency and feet, with what to work on.",w:"Plan → Pathway"},
  {v:"tiers",s:"#fitCard",alt:"#tierBox",t:"Army fitness scores",c:"In Foundation and Intermediate, enter your run, throw, lift and job-task results. Three steps on each test build to the Army's pass mark, or to a trained soldier's average where there isn't one.",w:"Plan → Pathway"},
  {v:"tiers",s:"#standards",t:"Standards and sources",c:"Every test in the pathway, whether it's a published Army standard or Bergen's own, with links to the sources.",w:"Plan → Pathway"},
  {v:"track",s:"#gpxImport",t:"Import from your watch",c:"Recorded a TAB on a Garmin, Strava or Apple Watch? Import the GPX file and Bergen logs it against your plan.",w:"Recorder"},
  {v:"tiers",s:"#cprepBox",t:"Course prep plans",c:"A 16-week plan for each course, counted back from your start date, with every test listed stage by stage.",w:"Plan → Pathway"},
  {v:"track",q:1,s:"#trackBox",t:"TAB recorder",c:"GPS distance, ascent, splits and the pace you need to make the cut-off. Glove mode gives big buttons, and the battery screen goes nearly black while you move. Spoken updates read your splits out. Choose a route to follow and it shows the next checkpoint and warns you if you drift off.",w:"Recorder"},
  {v:"sim",s:"#simBox",t:"Test-day simulator",c:"Checkpoint target times for a test route, set against your own recorded splits.",w:"Plan → Test day"},
  {v:"ready",q:1,s:"#readyBox",t:"Morning check",c:"Thirty seconds on sleep, resting heart rate and soreness tells you to push, hold or back off today.",w:"More → Body & recovery"},
  {v:"drills",s:"#drillBox",t:"Navigation drills",c:"Practise grid references and bearings, and calibrate your pace count.",w:"More → Navigation & mindset"},
  {v:"quiz",s:"#quizBox",t:"Map reading quiz",c:"Ten quick questions on grid references, contours and bearings. Your scores show which skills are weak, and you can practise just those.",w:"More → Navigation & mindset → Map quiz"},
  {v:"mind",s:"#breathBox",t:"Mental skills",c:"A guided box-breathing timer, plus visualisation and self-talk for the hard moments.",w:"More → Navigation & mindset"},
  {v:"podcasts",s:"#podList>*",t:"Podcasts",c:"Long interviews for long TABs. They play through Spotify.",w:"More → Podcasts & history"},
  {v:"progress",s:"#v-progress .vhead",t:"Progress",c:"Weekly check-in, training load, lift and TAB charts, and a weekly summary to share.",w:"More → Progress"},
  {v:"kit",s:"#fuelBox",t:"Kit, food and water",c:"Plan food and water for a route, including refill points and hot days, then work through the kit checklists.",w:"More → Kit, food & water"},
  {v:"guide",s:"#refgrid",t:"Guide",c:"Every session and every phase explained, plus your fitness screen results.",w:"More → TAB'ing guide"},
  {v:"recovery",s:"#v-recovery .vhead",t:"Recovery and injuries",c:"How to avoid the common training injuries, and what to do if one starts.",w:"More → Body & recovery"},
  {v:"rehab",s:"#rehabBox .card",t:"Rehab",c:"Hurt? Pick the injury, answer a safety check, and follow four stages from settling it to carrying your bergen again. Your plan waits.",w:"More → Body & recovery"},
  {v:"feet",s:"#feetBox",t:"Foot log",c:"Log hot spots and blisters against your boots, socks and prep, so you learn what works for your feet.",w:"More → Body & recovery"},
  {v:"tips",s:"#v-tips .vhead",t:"TAB'ing tips",c:"For beginners: fitting and packing PLCE and Virtus bergens, and how to start TAB'ing.",w:"More → TAB'ing guide"},
  {v:"heritage",s:"#v-heritage .vhead",t:"Heritage",c:"The story of UK Special Forces from 1941 to today, in photos, with lessons to take into training.",w:"More → Podcasts & history"},
  {v:"women",s:"#v-women .vhead",t:"Training for women",c:"Load, stride, pelvic floor, periods and kit fit: what the research says and what to do about it.",w:"More → Body & recovery"},
  {v:"squad",s:"#squadBox",t:"Coach & buddies",c:"Choose who can open your week. Each person gets a locked link and their own code. Take your mates on in a weekly challenge.",w:"More → Progress → Coach & buddies"},
  {v:"feedback",s:"#fbBox",t:"Send feedback",c:"Report a bug or ask for a feature. It decides what gets built next.",w:"More → Send feedback"},
  {v:"sos",q:1,s:"#v-sos .vhead",t:"Emergency",c:"Your grid reference to read out to 999, and first aid for bleeding, heat and cold. It's at the top of the More menu.",w:"More"},
  {q:1,s:"#moreBtn",alt:"nav a[data-view=maps]",t:"More",c:"Everything else is here. Search finds any screen: try “feet” or “backup”."},
  {q:1,s:"#setupBtn",t:"Settings",c:"Your dates, colours, text size, reminders, privacy and backup. Your log is only on this phone, so back it up when Bergen reminds you."},
  {q:1,s:"#tourBtn",t:"That's the tour",c:"Tap ? at the top any time to take it again."}];
/* The short tour shows the steps marked q; the last step offers the rest. */
let tourI=-1,tourFrom="today",tourRaf=0,TL=TOUR.filter(x=>x.q),tourAll=false;
function tourEl(){let o=$("#tourLayer");if(o)return o;o=document.createElement("div");o.id="tourLayer";o.className="tour";o.hidden=true;
  o.innerHTML=`<div class="tour-hole" id="tourHole"></div><div class="tour-card" id="tourCard" role="dialog" aria-modal="true" aria-labelledby="tourT" aria-describedby="tourC" tabindex="-1"></div>`;document.body.append(o);return o}
function tourStart(all){tourAll=all===true;TL=tourAll?TOUR:TOUR.filter(x=>x.q);const h=(location.hash||"#today").slice(1);tourFrom=VIEWS.includes(h)?h:"today";setMore(false);const d=$("#demoOverlay");if(d&&!d.hidden)closeDemo();
  if(ob){if(!agreedOK())return;obClose()}tourEl().hidden=false;document.documentElement.classList.add("touring");tourGo(0)}
/* the tour moves between screens without adding each one to the phone's Back history */
function hashSwap(v){history.replaceState(history.state,"","#"+v);dispatchEvent(new HashChangeEvent("hashchange"))}
function tourEnd(){tourI=-1;$("#tourLayer").hidden=true;document.documentElement.classList.remove("touring");store.set("toured",1);
  if(location.hash.slice(1)!==tourFrom)hashSwap(tourFrom);else show();window.scrollTo(0,0);setTimeout(()=>{const b=$("#tourBtn");if(b)b.focus({preventScroll:true})},50)}
function tourTarget(st){for(const s of [st.s,st.alt].filter(Boolean)){const e=document.querySelector(s);if(e&&e.getClientRects().length&&e.offsetWidth)return e}return null}
function tourGo(i){if(i<0||i>=TL.length)return;tourI=i;const st=TL[i],h=(location.hash||"#today").slice(1);
  if(st.v&&h!==st.v)hashSwap(st.v)
  const card=$("#tourCard"),n=TL.length;
  card.innerHTML=`<div class="tour-top"><span class="eyebrow">${i?`${i} of ${n-1}`:"Tour"}</span><button class="iconbtn tour-x" data-tour-act="end" aria-label="Close the tour"><svg aria-hidden="true"><use href="#i-close"/></svg></button></div>
    <div class="obdots" aria-hidden="true">${TL.map((_,k)=>`<i class="${k<=i?"on":""}"></i>`).join("")}</div>
    <h3 id="tourT">${esc(st.t)}</h3><p id="tourC">${esc(st.c)}</p>${st.w?`<p class="muted tour-w">Find it: ${esc(st.w)}</p>`:""}
    <div class="obnav">${i?`<button class="btn" data-tour-act="back">Back</button>`:`<button class="btn" data-tour-act="end">Not now</button>`}<button class="btn solid" data-tour-act="${i===n-1?"end":"next"}">${i===0?"Start the tour":i===n-1?"Done":"Next"}</button></div>${i===n-1&&!tourAll?`<button class="btn" data-tour-act="all" style="justify-self:center">Show me every screen</button>`:""}`;
  if(st.s){let d=document.querySelector(st.s);d=d&&d.parentElement;while(d){if(d.tagName==="DETAILS")d.open=true;d=d.parentElement}}
  const e=tourTarget(st);if(e&&e.tagName==="DETAILS")e.open=true;if(e){const r=e.getBoundingClientRect(),ins=tourInsets(),room=innerHeight-ins.top-ins.bot;
    const y=r.height<room*.5?scrollY+r.top-ins.top-(room*.5-r.height)/2-room*.12:scrollY+r.top-ins.top-12;
    if(getComputedStyle(e).position!=="fixed"&&!e.closest("header,nav"))window.scrollTo(0,Math.max(0,y));else if(e.closest("header"))window.scrollTo(0,0)}
  else if(!st.s)window.scrollTo(0,0);
  tourPlace();requestAnimationFrame(tourPlace);setTimeout(tourPlace,250);
  const f=card.querySelector(".obnav .solid");if(f)f.focus({preventScroll:true})}
function tourInsets(){const nv=document.querySelector("nav.nav").getBoundingClientRect();const hb=document.querySelector("header.top").getBoundingClientRect().bottom;return nv.top>innerHeight/2?{top:Math.max(8,hb+8),bot:innerHeight-nv.top+8}:{top:Math.max(8,nv.bottom+8),bot:8}}
function tourPlace(){if(tourI<0)return;const st=TL[tourI],e=st.s?tourTarget(st):null,hole=$("#tourHole"),card=$("#tourCard"),ins=tourInsets(),pad=6,vw=innerWidth,vh=innerHeight,ch=card.offsetHeight,cw=card.offsetWidth;
  if(!e){hole.hidden=true;card.style.left=Math.max(12,(vw-cw)/2)+"px";card.style.top=Math.max(12,(vh-ch)/2)+"px";return}
  const r=e.getBoundingClientRect(),inChrome=!!e.closest("header,nav"),lo=inChrome?0:ins.top,hi=inChrome?vh:vh-ins.bot;
  let top=Math.max(r.top-pad,lo),bot=Math.min(r.bottom+pad,hi);const gap=12,need=ch+gap+8;
  const left=Math.max(4,r.left-pad),right=Math.min(vw-4,r.right+pad);let cy;
  if(hi-bot>=need)cy=bot+gap;else if(top-lo>=need)cy=top-gap-ch;
  else{bot=Math.max(top+Math.min(90,bot-top),hi-need);if(hi-bot>=need-8)cy=bot+gap;else cy=hi-ch-8}
  hole.hidden=false;Object.assign(hole.style,{top:top+"px",left:left+"px",width:Math.max(0,right-left)+"px",height:Math.max(0,bot-top)+"px"});
  cy=Math.min(Math.max(8,cy),vh-ch-8);
  const cx=Math.min(Math.max(12,(left+right)/2-cw/2),vw-cw-12);card.style.left=cx+"px";card.style.top=cy+"px"}
function tourAct(a){if(a==="next")tourGo(tourI+1);if(a==="back")tourGo(tourI-1);if(a==="end")tourEnd();if(a==="all"){tourAll=true;TL=TOUR;tourGo(1)}}
document.addEventListener("click",ev=>{const t=ev.target;
  const ta=t.closest("[data-tour-act]");if(ta){ev.preventDefault();ev.stopPropagation();tourAct(ta.dataset.tourAct);return}
  if(tourI>=0&&t.closest("#tourLayer")){ev.preventDefault();ev.stopPropagation();return}
  if(t.closest("[data-tour]")){ev.preventDefault();ev.stopPropagation();tourStart()}},true);
document.addEventListener("keydown",e=>{if(tourI<0)return;
  if(e.key==="Escape"){e.preventDefault();e.stopImmediatePropagation();tourEnd();return}
  if(/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName))return;
  if(e.key==="ArrowRight"){e.preventDefault();tourGo(Math.min(tourI+1,TL.length-1))}if(e.key==="ArrowLeft"){e.preventDefault();tourGo(Math.max(tourI-1,0))}
  if(e.key==="Tab"){const f=[...$("#tourCard").querySelectorAll("button")];if(!f.length)return;const a=f[0],z=f[f.length-1];
    if(e.shiftKey&&document.activeElement===a){e.preventDefault();z.focus()}else if(!e.shiftKey&&document.activeElement===z){e.preventDefault();a.focus()}else if(!$("#tourCard").contains(document.activeElement)){e.preventDefault();a.focus()}}},true);
const tourRe=()=>{if(tourI<0)return;cancelAnimationFrame(tourRaf);tourRaf=requestAnimationFrame(tourPlace)};
addEventListener("resize",tourRe);addEventListener("scroll",tourRe,{passive:true});
window.addEventListener("hashchange",()=>{if(location.hash==="#tour"){history.replaceState(null,"","#today");show();tourStart()}});
if(location.hash==="#tour"){history.replaceState(null,"","#today");setTimeout(tourStart,500)}

/* ================= settings screen, health warning, terms, privacy and credits ================= */
function renderSettings(){const pid=pathId(),P=PATHS[pid],uk=pid==="uksf";
  $("#setGoal").textContent=P.name;document.querySelectorAll("#setup .uksf").forEach(e=>e.hidden=!uk);
  $("#setCpBox").hidden=!P.cp;if(P.cp){$("#setCp").value=S.cprep.date;$("#setCpBox label").textContent=`${P.name} start date`}
  $("#themePick").value=store.get("theme","auto");$("#textSize").value=String(store.get("textSize",100));$("#unitPick").value=UNIT;$("#taperOn").value=S.taper===false?"0":"1";
  $("#calSlot").innerHTML=calCard();renderBackup()}
document.addEventListener("change",ev=>{const t=ev.target;
  if(t.id==="unitPick"){setUnit(t.value);toast(`Distances: ${isKm()?"kilometres":"miles"}`);return}
  if(t.id==="themePick"){store.set("theme",t.value);applyTheme(t.value);return}
  if(t.id==="setCp"){S.cprep.c=PATHS[pathId()].cp||S.cprep.c;save();renderToday()}});
document.addEventListener("click",ev=>{if(ev.target.closest("[data-storebk]"))saveBackup()});
document.addEventListener("click",ev=>{const b=ev.target.closest("[data-unit]");if(b)setUnit(b.dataset.unit)});
const LEGAL_DATE="23 December 2026";
function healthHTML(){return `<h4>See a doctor before you start if you:</h4><ul>${HEALTH.map(x=>`<li>${x}</li>`).join("")}</ul>
  <h4>While you train</h4><ul><li>Stop and call 999 for chest pain, collapse, confusion, or signs of heat illness or hypothermia. The <a href="#sos">Emergency screen</a> works with no signal.</li><li>Stop and get checked for pain on a bone, pain that changes how you walk, or numb hands or arms under the bergen.</li><li>Weights are guides. Start with what you can carry well, and don't add weight and distance in the same week.</li><li>Drink to thirst, eat on long TABs, and train with someone or leave your route and return time with someone.</li></ul>
  <p>Bergen is written for adults. If you're under 18, use it only with the agreement of a parent or guardian and the staff who train you, and use lighter loads than shown.</p>`}
function termsHTML(){return `<h4>What Bergen is</h4><p>Bergen gives general information about training for loaded marches and military courses. It isn't medical advice, personal coaching or an official course document. It isn't affiliated with or endorsed by the Ministry of Defence, the British Army, the Royal Navy or UK Special Forces.</p>
  <h4>Your part</h4><ul><li>Decide whether you're fit to train each day, and stop when something is wrong.</li><li>Follow your joining instructions, your unit and your PTI where they differ from Bergen.</li><li>On the hill, carry the paper map and a compass and know how to use them. Bergen's maps, routes, GPS, weather and timings can be wrong or out of date, so don't rely on them for your safety.</li><li>Keep your own backups. We can't recover your data, because we never have it.</li></ul>
  <h4>What we promise</h4><p>We take reasonable care over what's in Bergen, but we don't promise that you'll pass a course or stay free of injury, or that the app will always be available or free of mistakes. Readiness scores and time estimates are only estimates.</p>
  <p>Nothing in these terms limits our responsibility for death or injury caused by our negligence, for fraud, or for anything else the law doesn't let us limit. Your legal rights as a consumer aren't affected.</p>
  <h4>Using it</h4><p>Bergen is for your own training. Please don't copy, resell or republish it. Some photos, videos, fonts and map data belong to others and keep their own licences.</p>
  <h4>Changes and law</h4><p>If we change these terms in a way that matters, Bergen will show them to you again. They're governed by the law of England and Wales. If you live in Scotland or Northern Ireland, you can also use your local courts and keep the protection of your local law.</p>`}
function privacyHTML(){return `<h4>Your data stays on your phone</h4><p>Bergen has no account, no adverts, no tracking and no analytics. Your dates, bodyweight, health check-ins, injuries, training log, GPS routes, route cards, and any heart rate in watch files you import are stored on your phone. We can't see them.</p>
  <h4>When something does leave your phone</h4><ul>
  <li><b>Loading the app.</b> Bergen is hosted on GitHub Pages. GitHub records visitors' IP addresses for security.</li>
  <li><b>Weather.</b> When you ask for a forecast, your phone sends the route's location, not yours, to MET Norway, which logs it with your IP address.</li>
  <li><b>Podcasts.</b> Spotify's player loads only when you tap Play here, and Spotify may then use cookies and collect data under its own policy.</li>
  <li><b>Links.</b> Other websites you open from Bergen have their own policies.</li>
  <li><b>What you choose to send.</b> Backups, weekly summaries, coach links, "expected back" messages and your grid reference go only where you send them. The names, phone number and car details you type for an "expected back" message stay on your phone, and in your backups. A coach link opens only with the code you give that person, and stops opening in Bergen after 14 days. A weekly summary or an unencrypted backup can be read by anyone who gets it.</li>
  <li><b>Feedback.</b> If you email us, we get your email address and what you wrote, and use them only to reply and fix things. GitHub posts are public.</li></ul>
  <h4>Location</h4><p>GPS is used only while you record a TAB, take a pace count, show yourself on the map or ask for your grid reference. You can stop saving routes, delete them, or wipe everything in <a href="#settings">Settings</a>.</p>
  <h4>Your rights</h4><p>You can ask to see or delete any feedback you've sent us by emailing <a href="mailto:${FEEDBACK_EMAIL}">${FEEDBACK_EMAIL}</a>. If you're unhappy with how we handle it, you can complain to the <a href="https://ico.org.uk/make-a-complaint/">Information Commissioner's Office</a>.</p>`}
function renderLegal(){const box=$("#legalBox");if(!box||box.dataset.done)return;box.dataset.done=1;
  const c=(id,h,b)=>`<div class="card legal" id="${id}"><div class="ch"><h3>${h}</h3></div>${b}</div>`;
  box.innerHTML=c("lgHealth","Health warning",healthHTML())+c("lgTerms","Terms of use",`<p class="muted">Last updated ${LEGAL_DATE}</p>`+termsHTML())+c("lgPrivacy","Privacy notice",`<p class="muted">Last updated ${LEGAL_DATE}</p>`+privacyHTML())
   +c("lgCredits","Credits",`<ul><li><b>Exercise videos and photos:</b> DVIDS, Wikimedia Commons and the Free Exercise DB, with faces blurred. Each one is credited where it appears. The appearance of U.S. Department of War (DoW) visual information does not imply or constitute DoW endorsement.</li><li><b>Maps:</b> © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a> (ODbL), via Overture Maps, with contours from Terrain Tiles.</li><li><b>Weather:</b> <a href="https://www.met.no/en">MET Norway</a> (<a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>).</li><li><b>Map viewer:</b> Leaflet (BSD 2-clause). <b>Fonts:</b> Barlow Condensed and Source Sans 3 (SIL Open Font License).</li>
   <li><b>Background photos,</b> all from Wikimedia Commons, cropped and toned, with every face blurred: "British SAS soldiers in Oman" and "SAS parachutists descending into the jungle, Malaya" (IWM BF 11094), British Army official photographers, Imperial War Museums, public domain; "22 SAS, Malaya, November 1957", British official photographer, public domain; "SAS parachute down to HMS Cardiff", Ken Griffiths, public domain. Other banners use photos credited on the <a href="#heritage">History</a> screen.</li></ul>`)}

/* ---------- dialogs: keep the keyboard and screen reader inside, and put focus back afterwards ---------- */
let dlgFrom=null;
const dlgOpen=()=>[...document.querySelectorAll(".overlay")].filter(o=>!o.hidden).pop();
new MutationObserver(ms=>{for(const m of ms){const o=m.target;if(!o.classList||!o.classList.contains("overlay"))continue;
  if(!o.hidden){if(!o.contains(document.activeElement)){dlgFrom=document.activeElement;const h=o.querySelector("h2,h3,button");if(h){if(h.tagName!=="BUTTON")h.tabIndex=-1;h.focus({preventScroll:true})}}}
  else if(dlgFrom&&dlgFrom.isConnected&&dlgFrom!==document.body){dlgFrom.focus({preventScroll:true});dlgFrom=null}}}).observe(document.body,{subtree:true,attributes:true,attributeFilter:["hidden"]});
document.addEventListener("keydown",e=>{if(e.key!=="Tab"||tourI>=0)return;const o=dlgOpen();if(!o)return;
  const f=[...o.querySelectorAll("button,a[href],input,select,textarea,summary,video[controls]")].filter(x=>!x.disabled&&x.getClientRects().length);if(!f.length)return;const a=document.activeElement,i=f.indexOf(a);
  if(e.shiftKey?i<=0:i===f.length-1||!o.contains(a)){e.preventDefault();f[e.shiftKey?f.length-1:0].focus()}});

/* ---------- bottom bar: iOS 26 and later can leave fixed bars floating mid-screen ----------
   After the keyboard or a picker closes, WebKit sometimes keeps the visible area shifted, and draws anything pinned to the
   screen in the wrong place while you scroll (WebKit bugs 297779 and 300523). No CSS avoids it. So the bar is hidden while the
   keyboard is up, and once things settle the page moves 1 px and back and the bar is laid out afresh, which makes WebKit
   measure the screen again. It does nothing on a phone that is behaving, beyond one check after a field closes. */
(function(){const vv=window.visualViewport;if(!vv||!matchMedia("(pointer:coarse)").matches)return;
  const root=document.documentElement,bar=document.querySelector("nav.nav");let tall={},timer=0,tried=false,closed=false;
  const field=()=>{const e=document.activeElement;return !!e&&(e.tagName==="TEXTAREA"||e.tagName==="INPUT"&&!/^(checkbox|radio|file|button|date|time)$/.test(e.type))};
  const zoomed=()=>Math.abs(vv.scale-1)>.02;
  const full=()=>tall[innerWidth]=Math.max(tall[innerWidth]||0,innerHeight,vv.height);
  const stuck=()=>vv.offsetTop>1||innerHeight-vv.height>120;
  const keyboard=()=>{if(!zoomed())root.classList.toggle("kbup",field()&&full()-vv.height>120)};
  const reseat=()=>{const y=scrollY,step=y>0?-1:1;scrollTo(0,y+step);bar.style.display="none";void bar.offsetHeight;
    requestAnimationFrame(()=>{bar.style.display="";if(Math.abs(scrollY-(y+step))<1)scrollTo(0,y)})};
  const settle=()=>{keyboard();if(document.hidden||field()||zoomed()||tourI>=0||dlgOpen())return;
    if(!stuck())tried=false;if(closed||stuck()&&!tried){tried=stuck();closed=false;reseat()}};
  const soon=(ms=250)=>{clearTimeout(timer);timer=setTimeout(settle,ms)};
  vv.addEventListener("resize",()=>{keyboard();soon()});vv.addEventListener("scroll",()=>soon());
  addEventListener("scroll",()=>soon(),{passive:true});addEventListener("pageshow",()=>soon());
  document.addEventListener("visibilitychange",()=>soon());document.addEventListener("focusin",keyboard);
  document.addEventListener("focusout",e=>{if(/^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)){closed=true;soon(350)}});
  document.addEventListener("change",e=>{if(e.target.tagName==="SELECT"){closed=true;soon(350)}});full()})();
