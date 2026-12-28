/* ================= one training log for every plan =================
   Progress, the weekly summary, the load log and Coach & buddies all read from here, so a course plan or a pathway tier counts the same as the UKSF blocks.
   TABs are kept in two places: S.tablog holds the UKSF plan's own entries by plan key, and S.freetabs holds everything else. A freetabs entry
   made from a plan TAB also has what (its name), pk (the plan's weight) and tp (its target pace). Entries from before Dec 2026 have only the numbers.
   S.past: days = training days from plans that are finished or were changed, goals = [{n,d,r}] how each course went, last = a result whose next step
   hasn't been chosen, ask = don't ask how it went before this date. */
S.past=store.get("past",null);if(!S.past||typeof S.past!=="object")S.past={};["days","goals"].forEach(k=>{if(!Array.isArray(S.past[k]))S.past[k]=[]});KEYS.push("past");

/* every TAB with a date, oldest first */
function tabLog(){const out=[],add=(v,x)=>{const mi=+v.mi;if(v.date&&mi>0)out.push({date:v.date,mi,kg:+v.kg||0,time:v.time||"",min:parseHM(v.time),...x})};
  Object.entries(S.tablog).forEach(([k,v])=>{const [ph,wk,tk]=k.split(":"),P=BYID[ph],t=P&&P.tabs[tk]?P.tabs[tk].weeks[wk-1]:null;
    add(v,{what:P&&P.tabs[tk]?`${P.name} wk ${wk} · ${P.tabs[tk].title}`:"TAB",...(!+v.kg&&t?{kg:t.kg}:{}),pk:t?t.kg:0,tp:t&&typeof t.pace==="string"&&/^\d/.test(t.pace)?t.pace:""})});
  S.freetabs.forEach(v=>add(v,{what:v.what||"TAB",pk:+v.pk||0,tp:v.tp||""}));
  /* a test typed in on the Pathway screen; one from the recorder is in freetabs already */
  if(S.tier)Object.entries(S.tier.tests||{}).forEach(([id,r])=>{if(r&&r.date&&TIER[id]&&!out.some(o=>o.date===r.date&&Math.abs(o.mi-r.mi)<.1&&o.kg===+r.kg))add({...r,time:hmS(r.min)},{what:`${TIER[id].name} test`,pk:TIER[id].test.kg,tp:""})});
  return out.sort((a,b)=>a.date<b.date?-1:a.date>b.date?1:0)}

/* the dates of every day with training on it: a ticked session, a TAB or extra activity */
function trainedDays(){const t=isoLocal(today()),D=new Set(S.past.days),add=d=>{if(typeof d==="string"&&/^\d{4}-/.test(d)&&d<=t)D.add(d)},iso=d=>d&&isoLocal(d);
  Object.keys(S.done).forEach(k=>add(iso(dayDate(k))));
  const cs=cpStart();if(cs)Object.keys(S.cprep.done).forEach(k=>{const [c,w,i]=k.split(":");if(c===S.cprep.c)add(iso(addD(cs,(w-1)*7+ +i)))});
  if(S.tier&&S.tier.start){const s=parseD(S.tier.start);Object.entries(S.tier.done||{}).forEach(([k,v])=>{if(typeof v==="string"){add(v);return}
    /* old ticks have no date: other days carry their weekday, and TABs only their order in the week */
    const m=/^(day|tier):[^:]+:(\d+):(\d)$/.exec(k);if(m)add(iso(addD(s,(m[2]-1)*7+(m[1]==="day"?+m[3]:1+m[3]*4))))})}
  tabLog().forEach(x=>add(x.date));S.extra.forEach(a=>add(a.date));return D}
/* {week's Monday: training days in it} */
function trainedWeeks(){const W={};trainedDays().forEach(d=>{const k=isoLocal(monday(parseD(d)));W[k]=(W[k]||0)+1});return W}

/* the seven days of the plan in the week starting on m, on whichever plan ran then. [] when there wasn't one */
function planWeek(m){const E=new Set(tabLog().filter(x=>x.kg>0).map(x=>x.date));
  return DAYS.map((day,i)=>{const d=addD(m,i),ds=isoLocal(d),dp=dayPlanFor(d);if(!dp)return null;const rest=deRest(dp),tab=dp.kind==="uksf"?dp.day[0].some(k=>k.startsWith("tab")):dp.kind==="cp"?!!adCpTab(dp.x):!!dp.x.key;
    return {day,txt:deTitle(dp),title:dp.title,rest,done:!rest&&(deTicked(dp,ds)||tab&&E.has(ds))}}).filter(Boolean)}
/* what the plan asks for in that week: miles, and the heaviest bergen. This week's figures are the ones on Today, cut if TABs were missed */
function planLoad(m){const p=planOn(m);if(!p)return null;const now=isoLocal(m)===wkNow(),T=adTabs(p).map(x=>now?adT(x.t,p.kind):x.t);
  if(p.kind==="tier"&&p.w===TIER[p.id].weeks)T.push(TIER[p.id].test);
  return T.length?{mi:T.reduce((a,t)=>a+(typeof t.mi==="number"?t.mi:adHours(t)*4),0),kg:Math.max(...T.map(t=>t.kg))}:null}

/* ---------- saving a TAB from the recorder or a GPX file ----------
   v: Saved or Imported. t is a trkTarget(). mins is the whole time out for a tier test, and the time moving for anything else. Returns what to tell the user. */
function tabSave({v,key,label,t,date,mi,kg,mins,asc}){
  const time=hmS(mins),what=key?capTab(label).split(" · ").slice(0,2).join(" · "):"",short=tabShort(mi,kg,t);
  const free=()=>S.freetabs.unshift({date,mi:+mi.toFixed(2),time,kg:kg||0,asc,...(what?{what,pk:t&&t.kg||0,tp:t&&t.pace?mmss(t.pace*60):""}:{})});
  if(key.startsWith("tiertest:")&&S.tier){const id=key.split(":")[1],pass=id===S.tier.id&&id!=="patrol"?recordTest(id,mi,kg||0,mins,date):false;free();
    if(id==="patrol"){tierRec={mi:mi.toFixed(1),kg:String(kg||""),time,date,d2:false};return `${v}. Enter the result on the Pathway screen once you've done the second day.`}
    return pass?`${v}. Test passed. ${nextTierId(id)?TIER[nextTierId(id)].name+" is unlocked on the Pathway screen.":"You're at the top of the ladder."}`:`${v}. That wasn't a pass yet: the standard is ${TIER[id].test.title}.`}
  if(key.startsWith("tier")||key.startsWith("cp:")){free();if(short)return tabShortTxt(v,mi,kg,t);
    if(key.startsWith("cp:")){S.cprep.done[key.slice(3)]=1;return `${v} and ticked off in your course plan.`}
    if(S.tier)S.tier.done[key]=date;return `${v} and ticked off on your Pathway.`}
  if(key.startsWith("rehab")){free();return `${v}. Now log your worst pain on the Rehab screen, so Bergen can set your next step.`}
  if(key){const old=S.tablog[key]||{};S.tablog[key]={...old,mi:mi.toFixed(2),time,kg:kg?String(kg):old.kg||(t?String(t.kg):""),asc,date};delete S.tablog[key].short;
    let s=`${v} to your log for ${what.replace(" · ",", ")}. Check the load in the Plan tab if you carried a different weight.`;if(short){S.tablog[key].short=1;s+=" It was well under the plan, so next week's load won't count it as done."}return s}
  free();return `${v} as a free TAB.`}
/* the key deCheck() knows a recorder choice by */
const tabDoneKey=k=>k.replace(/^cp:/,"");

/* ================= after the course, or the end of a tier =================
   Plans used to stop without a word once their date had passed. Now Today asks how it went, keeps the log, clears the old plan and offers the next goal. */
/* {k: uksf, cp or tier, name, w: week since it started, len: how many weeks to allow before asking plainly}. null while a plan still has weeks to run */
function postState(){if(rhOn()||S.past.last)return null;const t=today(),pid=pathId(),wk=d=>wkIdx(t,monday(d))+1;
  if(pid==="uksf"&&(S.bac||S.sel)){const p=plan();
    if(p.selWeek&&t>=p.selWeek)return {k:"uksf",name:"Selection",w:wk(p.selWeek),len:4};
    if(p.bacWeek&&!p.selWeek&&t>=p.bacWeek)return {k:"uksf",name:"BACs",w:wk(p.bacWeek),len:1}}
  else if(PATHS[pid]&&PATHS[pid].cp&&S.cprep.date&&cpWeekNow()===17)return {k:"cp",id:PATHS[pid].cp,name:PATHS[pid].name,w:wk(parseD(S.cprep.date)),len:1};
  if(S.tier&&TIER[S.tier.id]&&!planOn(t)&&wkIdx(t,parseD(S.tier.start))>=TIER[S.tier.id].weeks)return {k:"tier",name:TIER[S.tier.id].name,w:1,len:0};
  return null}
const ofCourse=n=>/^(BACs|Selection)$/.test(n)?n:`the ${n}`;
function postHTML(){const L=S.past.last,b=(a,l,c="")=>`<button class="btn${c}" data-post="${a}">${l}</button>`;
  if(L)return `<div class="card" id="postCard"><div class="ch"><h3>${L.r==="pass"?"Well done":"What's next?"}</h3></div>
    ${L.r==="pass"?`<p>You passed ${esc(ofCourse(L.n))}. Take two easy weeks: sleep, eat, and let your feet and joints recover before you load up again.</p>`:`<p>Coming off a course is hard, and plenty of people pass on a later attempt. Rest for a week or two first, and get any injury checked before you carry weight. If the course gave you a reason, train that first.</p>`}
    <p class="muted" style="font-size:var(--t3)">Everything you logged is kept under Progress. When you're ready, choose what to train for next.</p>
    <div class="acts"><button class="btn solid" data-onboard>Choose my next goal</button>${b("close","Not yet")}</div></div>`;
  const p=postState();if(!p||S.past.ask&&isoLocal(today())<S.past.ask)return "";
  if(p.k==="tier"){const T=TIER[S.tier.id],nx=nextTierId(T.id),ok=testPassed(T.id),h=!!adHold();
    return `<div class="card" id="postCard"><div class="ch"><h3>${esc(T.name)}: all ${T.weeks} weeks done</h3></div>
      ${ok?`<p>You've passed the test too. ${nx?`The next step is ${esc(TIER[nx].name)}.`:"That's the top of the ladder."}</p>`:`<p>The tier ends with its test: ${esc(T.test.title)}. Take it when you're rested. If the last weeks felt hard, or you missed some, repeat them first.</p>`}
      <div class="acts">${ok&&nx?`<button class="btn solid" data-tierset="${nx}">Move up to ${esc(TIER[nx].name)}</button>`:ok?"":`<a class="btn solid" href="#track" data-trk="tiertest:${T.id}">Record the test</a>`}${b("repeat","Repeat the last two weeks")}<button class="btn" data-onboard>${h?"Change my answers":"Choose a new goal"}</button></div></div>`}
  const over=p.w>p.len;
  return `<div class="card" id="postCard"><div class="ch"><h3>${over?`How did ${esc(ofCourse(p.name))} go?`:`On ${esc(ofCourse(p.name))} now?`}</h3></div>
    <p>${over?"Your start date has passed, so this plan is finished.":"Good luck. When it's over, or if you come off early, tell Bergen here."} It keeps your log and helps you set up what's next.</p>
    <div class="acts">${b("pass","I passed")}${b("fail","I didn't pass, or came off")}<button class="btn" data-onboard>My date moved</button>${over?b("later","Still on it"):""}</div></div>`}
/* close a plan whose date has passed: its days and TABs move into the log, and its ticks and dates go, so the same course can be planned again */
function planClear(p){const drop=(o,f)=>Object.keys(o||{}).forEach(k=>{if(f(k))delete o[k]}),days=[...trainedDays()],log=tabLog();S.past.days=days;delete S.past.ask;
  if(p.k==="uksf"){const blk=k=>!!BYID[k.split(":")[0]];
    Object.keys(S.tablog).filter(blk).forEach(k=>{const v=S.tablog[k],[ph,wk,tk]=k.split(":"),P=BYID[ph],x=log.find(y=>y.date===v.date&&y.mi===+v.mi&&P.tabs[tk]&&y.what===`${P.name} wk ${wk} · ${P.tabs[tk].title}`);
      if(x)S.freetabs.push({date:x.date,mi:x.mi,time:x.time,kg:x.kg,asc:v.asc||0,what:x.what,pk:x.pk,tp:x.tp});delete S.tablog[k]});
    S.freetabs.sort((a,b)=>a.date<b.date?1:-1);[S.done,S.moves,S.exdone,S.sets].forEach(o=>drop(o,blk));S.bac=S.sel="";["seen","join"].forEach(k=>delete S.adapt[k].uksf)}
  else{const c=p.id;drop(S.cprep.done,k=>k.startsWith(c+":"));drop(S.exdone,k=>k.startsWith(c+":"));drop(S.moves,k=>k.startsWith(`cp:${c}:`));S.cprep.date="";S.cprep.wk=1;S.cprep.pinned=false;["seen","join"].forEach(k=>delete S.adapt[k]["cp:"+c])}
  adHMemo=adMemo=null}
/* a new date for a course whose old one has passed starts its plan afresh */
function planMoved(){const p=postState();if(p&&p.k!=="tier")planClear(p)}
function postDone(r){const p=postState();if(!p||p.k==="tier")return;planClear(p);S.past.goals.unshift({n:p.name,d:isoLocal(today()),r});S.past.last={n:p.name,r};save();$("#bacDate").value=S.bac;$("#selDate").value=S.sel;S.phase="bgpp";S.week=1;renderAll()}
/* put the current week back to the last but one, with those two weeks unticked */
function tierRepeat(){const T=TIER[S.tier.id],n=Math.min(2,T.weeks);S.past.days=[...trainedDays()];
  Object.keys(S.tier.done).forEach(k=>{const m=/^(?:tier|day):[^:]+:(\d+):/.exec(k);if(m&&+m[1]>T.weeks-n)delete S.tier.done[k]});
  Object.keys(S.exdone).forEach(k=>{const m=/^day:[^:]+:(\d+):/.exec(k);if(m&&+m[1]>T.weeks-n)delete S.exdone[k]});S.tier.start=isoLocal(addD(monday(today()),-7*(T.weeks-n)));
  for(let w=T.weeks-n+1;w<=T.weeks;w++)delete S.moves[`tier:${T.id}:${w}`];adHMemo=adMemo=null;save();renderAll()}
document.addEventListener("click",ev=>{const x=ev.target.closest("[data-post]");if(!x)return;const a=x.dataset.post;
  if(a==="pass"||a==="fail"){if(!armed("post"+a)){x.textContent="Tap again to finish this plan";return}postDone(a);window.scrollTo(0,0);return}
  if(a==="later"){S.past.ask=isoLocal(addD(today(),7));save();renderToday();toast("OK. Bergen will ask again in a week");return}
  if(a==="close"){delete S.past.last;save();renderToday();return}
  if(a==="repeat"){tierRepeat();toast("Back to the last two weeks")}});
