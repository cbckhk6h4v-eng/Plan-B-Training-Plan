/* ================= Day complete =================
   The screen that comes up when today's plan is done: the bergen reaches the ridge from the app icon, then the day's numbers,
   how far up the hill you are towards test day, and what's next.
   - It opens by itself once a day, when today's session is ticked (Today, Plan or Pathway) or its tab is saved from the recorder.
   - Rest days, days you back off after the morning check, and rehab days finish from a button on Today, so resting earns it too.
     It counts full weeks, never days in a row, so nobody trains hurt to protect a streak.
   - Training days are done when the plan's own flag is set (S.done, S.cprep.done, S.tier.done). S.daydone (bhp:daydone) keeps the
     rest by date: r rested, b backed off, h rehab, and t once the screen has been shown for a ticked day.
   - Anything that sets a day's flag without a tick box of its own should call deCheck(key) after saving. */
S.daydone=store.get("daydone",{});KEYS.push("daydone");
const DE_MS=2600; /* the scene, and the words fading in under it */
const deRed=()=>rhPend()&&rhLight({pain:rhPend().pain,next:"same"},rhI().bone,rhI().tight)==="r";
/* the flag that says a plan day is done. Pathway days that aren't tabs use day:<tier>:<week>:<0-6 from Monday> in S.tier.done */
const deKey=(dp,d)=>dp.kind==="tier"?dp.x.key||`day:${S.tier.id}:${dp.w}:${(d.getDay()+6)%7}`:dp.dk;
const deRest=dp=>dp.kind==="uksf"?dp.day[0].length===1&&dp.day[0][0]==="rest":!!dp.x.r;
function deTicked(dp,ds){const k=deKey(dp,parseD(ds));
  if(dp.kind==="uksf")return !!S.done[k];if(dp.kind==="cp")return !!S.cprep.done[k];
  if(k&&k.startsWith("tiertest:")){const r=S.tier.tests[k.split(":")[1]];return !!r&&r.date===ds}
  return !!(k&&S.tier.done[k])}
function deTitle(dp){return dp.kind==="uksf"?dp.day[0].map(k=>sessInfo(k,dp.ph,dp.wk-1).title).join(dp.day[1]==="or"?" or ":" + "):dp.x.t}
/* where today stands. null when there's nothing to finish: no plan, course week, or rehab waiting on something else */
function deDay(){const t=today(),ds=isoLocal(t),how=S.daydone[ds]||"";
  if(rhOn()){const r=rhToday();if(rhHeld()||r.ask||r.base||r.fin||r.lapse||r.go||deRed())return null;return {t,ds,how,rehab:true,done:how==="h",title:r.t}}
  const dp=dayPlanFor(t);if(!dp)return null;const rest=deRest(dp),key=rest?null:deKey(dp,t);
  return {t,ds,how,dp,rest,key,done:rest?how==="r":deTicked(dp,ds)||how==="b",title:deTitle(dp)}}

/* ---------- the day's numbers ---------- */
/* the tab the plan asked for today, unless it was one of two choices */
function dePlanTab(dp){
  if(dp.kind==="tier"){const x=dp.x.key&&!dp.x.test&&tierTabs(dp.w).find(y=>y.key===dp.x.key);return x?x.t:null}
  if(dp.kind!=="uksf"||dp.day[1]==="or"&&dp.day[0].length>1)return null;
  const k=dp.day[0].find(x=>x.startsWith("tab")&&dp.ph.tabs[x]);return k?tabFor(dp.ph,k,dp.wk-1):null}
/* a recorded tier test is stored as a tab and as a test result, so count it once */
function deEfforts(){const seen=new Set();return efforts().filter(e=>{const k=[e.date,e.mi.toFixed(1),e.kg,Math.round(e.min||0)].join();if(seen.has(k))return false;seen.add(k);return true})}
function deBest(all,ds,plan){
  const now=all.filter(e=>e.date===ds&&e.kg>0),old=all.filter(e=>e.date<ds&&e.kg>0);if(!now.length||old.length<2)return "";
  const e=now.reduce((a,b)=>b.mi>a.mi?b:a),pace=x=>x.min/x.mi,like=old.filter(x=>x.min>0&&x.mi>=e.mi*.95&&x.kg>=e.kg);
  if(e.min>0&&like.length&&like.every(x=>pace(e)<pace(x)))return `Your fastest yet over this distance with ${fmtKg(e.kg)} kg`;
  /* going well over the plan's weight or distance, or a jump that sets off the injury watch, isn't something to cheer */
  if(injuryFlags().length||plan&&(e.kg>plan.kg*1.1||typeof plan.mi==="number"&&e.mi>plan.mi*1.2))return "";
  if(e.mi>Math.max(...old.map(x=>x.mi))+.05)return "Your longest TAB yet";
  if(e.kg>Math.max(...old.map(x=>x.kg)))return "Your heaviest TAB yet";return ""}
/* a lift logged today that beats every earlier set of the same exercise */
function deLift(ds){const mv=k=>{const [ph,,sk,i]=k.split(":"),s=BYID[ph]&&BYID[ph][sk];return s&&s.ex&&s.ex[+i]||null},same=(a,b)=>a&&b&&JSON.stringify(a.demo||a.name)===JSON.stringify(b.demo||b.name);
  const L=Object.entries(S.log).filter(([,v])=>v&&+v.kg>0),was=L.filter(([,v])=>v.date<ds);let best=null;
  L.filter(([,v])=>v.date===ds).forEach(([k,v])=>{const m=mv(k),o=was.filter(([q])=>same(mv(q),m)).map(([,x])=>+x.kg);
    if(m&&m.name&&o.length&&+v.kg>Math.max(...o)&&(!best||v.kg/Math.max(...o)>best.r))best={r:v.kg/Math.max(...o),t:`${m.name}: ${fmtKg(+v.kg)} kg, your heaviest yet`}});
  return best?best.t:""}
function deNumbers(d){
  const all=deEfforts(),now=all.filter(e=>e.date===d.ds),xs=S.extra.filter(a=>a.date===d.ds),plan=d.dp?dePlanTab(d.dp):null,trained=!d.rehab&&!d.rest&&d.how!=="b";
  const n1=mi=>uD(mi).replace(/\.0$/,""),out={stats:[],tab:now.some(e=>e.kg>0)||trained&&!!plan,note:"",best:""};
  if(now.length){const mi=now.reduce((a,e)=>a+e.mi,0),kg=Math.max(...now.map(e=>e.kg)),min=now.every(e=>e.min>0)?now.reduce((a,e)=>a+e.min,0):0;
    out.stats=[[n1(mi),uName()],kg>0&&[fmtKg(kg),"kg"],min>0&&[hmS(min),"time"]].filter(Boolean)}
  else if(trained&&plan&&typeof plan.mi==="number"){out.stats=[[n1(plan.mi),uName()],[fmtKg(plan.kg),"kg"]];out.note="These are the plan's numbers. Log your TAB and your own will show here."}
  else if(trained&&xs.length){const min=xs.reduce((a,x)=>a+(+x.min||0),0),mi=xs.reduce((a,x)=>a+(+x.mi||0),0);out.stats=[mi>0&&[n1(mi),uName()],min>0&&[String(min),"minutes"]].filter(Boolean)}
  const test=d.key&&d.key.startsWith("tiertest:")&&S.tier.tests[d.key.split(":")[1]];
  if(trained)out.best=test&&test.pass?"Test passed":deBest(all,d.ds,plan)||deLift(d.ds);
  return out}

/* ---------- how far up the hill ---------- */
function deRoad(d){const t=d.t,n=x=>Math.round(x/864e5);let from,to,what;
  if(d.rehab){const s=Math.min(4,S.rehab.stage+1);return {f:s/5,txt:`Rehab stage ${s} of 4`,top:"Back to TABbing"}}
  if(d.dp.kind==="uksf"){const p=plan();if(p.bacWeek&&t<p.bacWeek){from=p.bgpp;to=p.bacWeek;what="BACs"}else if(p.selWeek){from=p.maintWeeks>0?p.maint:p.hgpp;to=p.selWeek;what="the Hills"}else return null}
  else if(d.dp.kind==="cp"){to=parseD(S.cprep.date);from=monday(new Date(to.getTime()-16*6048e5));what="your course"}
  else{const T=TIER[S.tier.id];from=parseD(S.tier.start);to=addD(from,T.weeks*7-2);what="your test"}
  const left=n(to-t),wks=d.dp.kind==="cp"?16:Math.ceil((n(to-from)+1)/7-.2),w=Math.min(wks,Math.floor(n(t-from)/7)+1);
  return {from,f:Math.max(.03,Math.min(1,(n(t-from)+1)/(n(to-from)||1))),txt:`Week ${w} of ${wks}`+(left>0?`, ${left} day${left===1?"":"s"} to ${what}`:""),top:d.dp.kind==="tier"?"Test day":d.dp.kind==="cp"?"Course":what[0].toUpperCase()+what.slice(1)}}
const deEnded=(dp,ds)=>deRest(dp)||S.daydone[ds]==="b"||S.daydone[ds]==="h"||deTicked(dp,ds);
/* this week's seven days, and how many earlier weeks were finished. On a pathway tier a full week means its tabs, because its other days had no tick before Dec 2026 */
function deWeeks(d,from){const m=monday(d.t);
  const days=DAYS.map((l,i)=>{const x=addD(m,i),ds=isoLocal(x),dp=dayPlanFor(x);return {l,now:ds===d.ds,on:ds===d.ds?true:x<d.t&&!!dp&&deEnded(dp,ds)}});
  let full=0;for(let w=monday(from);w<=m;w=addD(w,7)){let ok=true,any=false;
    for(let i=0;i<7&&ok;i++){const x=addD(w,i),ds=isoLocal(x),dp=dayPlanFor(x);if(!dp)continue;if(x>d.t){ok=false;break}any=true;
      if(ds===d.ds)continue;if(dp.kind==="tier"&&!dp.x.key)continue;ok=deEnded(dp,ds)}
    if(ok&&any)full++}
  return {days,full}}

/* ---------- what's next ---------- */
function deNext(d,tab){const x=addD(d.t,1),dp=d.rehab?null:dayPlanFor(x),p=plan(),rd=S.ready[d.ds],hurt=rd&&(rd.pain==="y"||rd.ill==="y");let line="";
  if(d.rehab)line="Bergen will have your next step ready tomorrow.";
  else if(dp)line=deRest(dp)?"Tomorrow is a rest day.":`Tomorrow: ${eqText(deTitle(dp))}.`;
  else if([p.bacWeek,p.selWeek].some(q=>q&&isoLocal(q)===isoLocal(x)))line="Tomorrow it starts for real. Good luck.";
  const soon=dp&&!deRest(dp)&&(dp.kind==="uksf"?dp.day[0].some(k=>k.startsWith("tab")):/^(TAB|Test)\b/.test(dp.x.t));
  let care;
  if(d.rehab)care=["Keep to the plan's limits, even if it feels good tonight.","Open rehab",'href="#rehab"'];
  else if(hurt)care=[`You said you ${rd.pain==="y"?"had pain that changes how you move":"felt ill"} this morning. If that's still true tomorrow, rest.`,"Injury advice",'href="#recovery"'];
  else if(tab)care=S.feet.some(f=>f.date===d.ds)?["Feet logged. Eat, drink and get to bed early.","Recovery tips",'href="#recovery"']:["Check your feet now, while any hot spots are still small.","Log your feet",'href="#feet"'];
  else if(soon)care=["Pack your bergen tonight, so the morning is easy.","Kit list",'href="#kit"'];
  else if(d.rest||d.how==="b")care=["Get to bed early. Sleep is when you recover.","Recovery tips",'href="#recovery"'];
  else care=["Ten minutes of stretching while you're still warm.","Show stretches",`data-demo="${EXCAT.Stretches.join(",")}"`];
  return {line,care}}

/* ---------- drawing ---------- */
/* The hills and bergen are the app icon's (tools/icon.svg), drawn wider so the bergen can climb the path to the top. */
const DE_SCENE=`<svg class="de-scene" viewBox="-90 16 500 290" preserveAspectRatio="xMidYMin slice" aria-hidden="true">
  <defs><linearGradient id="deSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5f9fd0"/><stop offset="1" stop-color="#d9ebf5"/></linearGradient>
    <radialGradient id="deSun"><stop offset="0" stop-color="#fff6d6"/><stop offset=".35" stop-color="#ffe7a3" stop-opacity=".75"/><stop offset="1" stop-color="#ffe7a3" stop-opacity="0"/></radialGradient>
    <clipPath id="dePack"><rect x="146" y="150" width="220" height="270" rx="48"/></clipPath>
    <clipPath id="deRidge"><path d="M-140 268 Q-60 246 -10 214 L22 168 Q28 159 40 158 L166 150 Q180 149 187 160 L206 188 Q258 262 340 292 Q430 308 522 280 V522 H-140Z"/></clipPath></defs>
  <rect x="-140" y="-40" width="670" height="560" fill="url(#deSky)"/>
  <circle class="de-sun" cx="262" cy="92" r="120" fill="url(#deSun)"/>
  <path d="M206 142 Q206 122 228 124 Q240 104 262 114 Q284 108 288 126 Q306 128 304 142Z" fill="#fff" opacity=".85"/>
  <path d="M150 238 Q250 214 340 232 Q430 212 522 230 V330 H150Z" fill="#8fb0bd"/><path d="M170 262 Q300 240 400 258 Q470 250 522 262 V330 H170Z" fill="#b3ae7c"/>
  <path d="M-140 236 Q-90 214 -30 228 V300 H-140Z" fill="#8fb0bd"/>
  <g clip-path="url(#deRidge)"><rect x="-140" y="140" width="670" height="372" fill="#6f8a45"/>
    <path d="M160 146 H190 L206 188 Q258 262 340 292 L300 420 H70 Q140 290 138 146Z" fill="#4a6238"/>
    <path d="M164 180 Q196 238 250 276 M154 216 Q180 268 226 304" stroke="#34482b" stroke-width="7" fill="none" stroke-linecap="round"/>
    <path d="M330 318 Q420 326 522 300 V350 Q430 372 340 350Z" fill="#a3b356"/></g>
  <path d="M-140 268 Q-60 246 -10 214 L22 168 Q28 159 40 158 L166 150 Q180 149 187 160 L206 188 Q258 262 340 292 Q430 308 522 280" fill="none" stroke="#1d2a35" stroke-width="7" stroke-linejoin="round"/>
  <path d="M96 160 Q90 200 66 226 Q48 252 46 320" fill="none" stroke="#d8c48e" stroke-width="8" stroke-linecap="round"/>
  <path d="M-140 300 Q-60 286 -10 296 Q90 330 190 372 Q340 412 522 420 V522 H-140Z" fill="#8fbf4d" stroke="#1d2a35" stroke-width="7"/>
  <path d="M-34 338 q-2 -14 -10 -20 M-26 338 v-26 M-18 338 q2 -14 10 -20" fill="none" stroke="#4d7530" stroke-width="6" stroke-linecap="round"/>
  <g class="de-pack"><g transform="translate(-256 -420)">
    <path d="M226 92 q30 -40 60 0 Q376 96 380 196 L366 230 H392 Q416 230 416 254 V356 Q416 380 392 380 H366 Q362 420 318 420 H194 Q150 420 146 380 H120 Q96 380 96 356 V254 Q96 230 120 230 H146 L132 196 Q136 96 226 92Z" fill="none" stroke="#fff" stroke-width="30" stroke-linejoin="round"/>
    <g stroke="#1d2a35" stroke-width="12" stroke-linejoin="round" stroke-linecap="round"><rect x="96" y="230" width="66" height="150" rx="24" fill="#5c6140"/><rect x="350" y="230" width="66" height="150" rx="24" fill="#5c6140"/>
      <rect x="146" y="150" width="220" height="270" rx="48" fill="#6b7049"/>
      <g clip-path="url(#dePack)" stroke="none"><path d="M150 300 q40 -30 80 -6 t70 10 q30 -12 70 6 v40 q-40 10 -70 -6 t-80 6 q-30 10 -70 -8Z" fill="#8a8a5c"/><path d="M170 370 q30 -20 60 0 t60 -4 v60 h-120Z" fill="#4f5434"/></g>
      <rect x="146" y="150" width="220" height="270" rx="48" fill="none"/><path d="M150 262 H362 M150 346 H362" stroke-width="9"/>
      <rect x="236" y="250" width="40" height="24" rx="5" fill="#2b2f22" stroke-width="7"/><rect x="236" y="334" width="40" height="24" rx="5" fill="#2b2f22" stroke-width="7"/>
      <path d="M132 196 Q136 96 256 92 Q376 96 380 196 Q256 222 132 196Z" fill="#ff8a1e"/><path d="M226 92 q30 -40 60 0" fill="none"/></g>
    <path d="M176 150 q36 -34 96 -30" stroke="#ffc37a" stroke-width="12" fill="none" stroke-linecap="round"/></g></g>
  <rect class="de-gloom" x="-140" y="-40" width="670" height="560" fill="#76899a"/>
  <g fill="#eef3f6"><path class="de-c1" d="M-150 232 Q-150 176 -92 172 Q-70 112 -4 132 Q42 92 88 138 Q140 134 146 184 Q178 198 166 230 Q140 250 104 236 Q62 258 14 238 Q-46 258 -92 238 Q-130 252 -150 232Z"/><path class="de-c2" d="M60 196 Q60 140 118 142 Q142 86 206 108 Q262 74 304 122 Q366 116 380 166 Q412 172 404 194 Q376 214 330 200 Q270 220 208 202 Q140 218 98 202 Q62 210 60 196Z"/><path class="de-c3" d="M-150 -40 H530 V54 Q470 92 420 62 Q366 100 306 68 Q240 104 186 70 Q120 108 60 74 Q-10 104 -60 72 Q-110 92 -150 70Z" fill="#a9b9c6"/></g></svg>`;
/* a hill profile with the ground covered so far drawn in */
function deHill(r){const W=320,H=74,fx=u=>12+u*(W-40),fy=u=>64-40*(.62*u+.38*u*u*(3-2*u))-5*Math.sin(u*11)*(1-u),pt=(a,b)=>{const o=[];for(let i=0;i<=40;i++){const u=a+(b-a)*i/40;o.push(`${fx(u).toFixed(1)} ${fy(u).toFixed(1)}`)}return "M"+o.join("L")},x=fx(r.f),y=fy(r.f),tx=fx(1),ty=fy(1);
  return `<svg class="de-hill" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(r.txt)}"><path d="${pt(0,1)}L${tx+16} ${ty+3}V${H}H0V${fy(0)+2}Z" fill="var(--sup-soft)"/><path d="${pt(0,1)}" fill="none" stroke="var(--line)" stroke-width="5" stroke-linecap="round"/>
    <path class="de-walked" pathLength="100" d="${pt(0,r.f)}" fill="none" stroke="var(--key)" stroke-width="5" stroke-linecap="round"/><path d="M${tx} ${ty}V${ty-20}l15 5.5-15 5.5" fill="var(--sup)" stroke="var(--sup)" stroke-width="2.5" stroke-linejoin="round"/>
    <circle class="de-me" cx="${x}" cy="${y}" r="7.5" fill="var(--key)" stroke="var(--surface)" stroke-width="3"/></svg>`}

/* ---------- the screen ---------- */
let deTimer=0;
function deHTML(d){
  const N=deNumbers(d),r=deRoad(d),w=d.rehab||!r?null:deWeeks(d,r.from),nx=deNext(d,N.tab),off=d.how==="b"&&!(d.key&&deTicked(d.dp,d.ds));
  const h=d.rehab?"Rehab day complete":d.rest?"Rest day complete":"Day complete";
  const did=d.rehab?"That's today's rehab done. Patience now gets you back sooner.":d.rest?"Rest is part of the plan, and you stuck to it.":off?"You backed off when your body needed it. That counts as a day done.":eqText(d.title);
  return `<div class="de-top">${DE_SCENE}</div><div class="de-body"><h2 id="deTitle">${h}</h2><p class="de-did">${esc(did)}</p>
    ${N.stats.length?`<dl class="de-stats">${N.stats.map(([v,l])=>`<div><dd>${esc(v)}</dd><dt>${esc(l)}</dt></div>`).join("")}</dl>`:""}
    ${N.best?`<p class="de-best"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M2 20 9.5 6l4 7 2.5-4 6 11z"/></svg>${esc(N.best)}</p>`:""}${N.note?`<p class="de-note">${N.note}</p>`:""}
    ${r?`<div class="de-road"><div class="de-lbl"><b>${esc(r.txt)}</b><span>${esc(r.top)}</span></div>${deHill(r)}
      ${w?`<div class="de-week"><ol aria-label="This week: ${w.days.filter(x=>x.on).length} of 7 days complete">${w.days.map(x=>`<li class="${x.on?"on":""}${x.now?" now":""}" aria-hidden="true">${x.l[0]}</li>`).join("")}</ol><span>${w.full?`${w.full} full week${w.full===1?"":"s"} done`:`${w.days.filter(x=>x.on).length} of 7 days this week`}</span></div>`:""}</div>`:""}
    <div class="de-next">${nx.line?`<p><b>${esc(nx.line)}</b></p>`:""}<p>${esc(nx.care[0])}</p></div>
    <div class="de-acts"><button class="btn solid" data-declose>Done</button>${nx.care[2].startsWith("href")?`<a class="btn" ${nx.care[2]}>${nx.care[1]}</a>`:`<button class="btn" ${nx.care[2]}>${nx.care[1]}</button>`}</div></div>`}
function deOpen(){const d=deDay();if(!d||!d.done||ob||tourI>=0||trk||dlgOpen())return;let o=$("#deOverlay");
  if(!o){o=document.createElement("div");o.id="deOverlay";o.className="overlay";o.hidden=true;o.setAttribute("role","dialog");o.setAttribute("aria-modal","true");o.setAttribute("aria-labelledby","deTitle");o.innerHTML=`<div class="sheet" id="deSheet"></div>`;document.body.append(o);
    /* while the scene plays, a tap anywhere skips to the end of it */
    o.addEventListener("click",ev=>{if(o.classList.contains("de-play")){ev.preventDefault();ev.stopPropagation();deStill()}},true)}
  $("#deSheet").innerHTML=deHTML(d);$("#deSheet").scrollTop=0;clearTimeout(deTimer);
  if(!matchMedia("(prefers-reduced-motion:reduce)").matches){o.classList.add("de-play");deTimer=setTimeout(deStill,DE_MS)}
  document.body.style.overflow="hidden";setTimeout(()=>{o.hidden=false})}
function deStill(){clearTimeout(deTimer);const o=$("#deOverlay");if(o)o.classList.remove("de-play")}
function deClose(){const o=$("#deOverlay");if(!o||o.hidden)return;deStill();o.hidden=true;document.body.style.overflow="";
  setTimeout(()=>{const b=$("#todayEnd button");if(b&&document.activeElement===document.body)b.focus({preventScroll:true})},30)}
/* call with the key of whatever was just ticked or saved: opens the screen if that finished today. It waits until the caller has finished,
   because it redraws Today and the tick that was tapped goes with it */
function deCheck(key){setTimeout(()=>deEnd(key))}
function deEnd(key){const d=deDay();if(!d||d.rehab||!d.key||d.key!==key)return;
  if(deTicked(d.dp,d.ds)){if(d.how==="t")return;S.daydone[d.ds]="t";save();if(!$("#v-today").hidden)renderToday();deOpen()}
  else if(d.how==="t"){delete S.daydone[d.ds];save();if(!$("#v-today").hidden)renderToday()}}

/* Today: finish a day that has no tick of its own, or look at the screen again */
function renderDayEnd(){const box=$("#todayEnd");if(!box)return;const d=dayOff===0?deDay():null;box.hidden=!d;if(!d){box.innerHTML="";return}
  const b=(k,t)=>`<button class="donebtn" data-deend="${k}">${t}</button>`,own=d.how&&!(d.key&&d.how==="t"),bare=d.key&&d.key.startsWith("day:")&&!$(`#todayDay [data-tierdone="${d.key}"]`),back=!d.rehab&&!d.rest&&S.ready[d.ds]&&rdVerdict(S.ready[d.ds],rdBase()).v==="back";
  box.innerHTML=d.done?`<div class="de-again"><button class="btn" data-deopen>See your day</button>${own||bare?`<button class="btn" data-deend="">Undo</button>`:""}</div>`
    :d.rehab?b("h","Finish today's rehab"):d.rest?b("r","Finish rest day"):(bare?b("t","Mark today as done"):"")+(back?b("b","I backed off today"):"");
  box.hidden=!box.innerHTML}
document.addEventListener("click",ev=>{const t=ev.target,o=$("#deOverlay");
  const e=t.closest("[data-deend]");if(e){const ds=isoLocal(today()),k=e.dataset.deend,d=deDay();if(d&&d.key&&d.key.startsWith("day:")){if(k==="t")S.tier.done[d.key]=ds;else delete S.tier.done[d.key]}if(k)S.daydone[ds]=k;else delete S.daydone[ds];save();renderToday();if(k)deOpen();else{const n=$("#todayEnd button");if(n)n.focus({preventScroll:true})}return}
  if(t.closest("[data-deopen]")){deOpen();return}
  if(o&&!o.hidden&&(t===o||t.closest("[data-declose]")||o.contains(t)&&t.closest("a[href],[data-demo]")))deClose()});
document.addEventListener("keydown",e=>{const o=$("#deOverlay");if(!o||o.hidden)return;if(e.key==="Escape")deClose();else if(o.classList.contains("de-play")&&e.key!=="Tab"){e.preventDefault();deStill()}});
document.addEventListener("change",ev=>{const x=ev.target.dataset;if(!x)return;const k=x.done||x.tierdone||x.cpdone;if(k)deCheck(k)});
