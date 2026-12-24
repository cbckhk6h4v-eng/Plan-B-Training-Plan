/* ================= the plan adapts to the week you had =================
   Works the same way for every plan: the UKSF blocks, the course prep plans and the pathway tiers.
   1. Week to week. Each past week is compared with what was ticked or logged. If TABs were missed, this week's are cut so that they're a
      sensible step up from what was really carried. Missed TABs are never added on later, and a plan that's been followed is never changed.
      Only the current week is cut: later weeks show the plan as written and are worked out when they start.
   2. Inside a week. A missed key day can be moved, skipped or marked as done, and any day still to come can be swapped or dropped.
   The rule matches tools/loadcheck.js: at most 40% above the heaviest of the last four weeks (rises of 30 kg-miles or less don't matter).
   Time off counts against older weeks, because fitness fades and feet soften. The size of that cut is Bergen's own figure.
   S.adapt: seen = the day Bergen first saw each plan (weeks before it aren't counted as missed), did = weeks the user says they trained but
   didn't tick, full = weeks they chose the full plan, ok = weeks whose note was closed. All but seen are keyed by the week's Monday. */
S.adapt=store.get("adapt",{});if(!S.adapt||typeof S.adapt!=="object"||Array.isArray(S.adapt))S.adapt={};["seen","did","full","ok"].forEach(k=>{S.adapt[k]=S.adapt[k]||{}});KEYS.push("adapt");
const AD_OFF=[1,.75,.55,.4]; /* what an earlier week still counts for after 0, 1, 2 or 3 and more missed weeks in a row */
const AD_RE=/([\d.]+) (miles|km), ([\d.]+) kg/;
/* the TAB in a course plan day, read from its title like tools/loadcheck.js does */
function adCpTab(x){const m=!x.r&&AD_RE.exec(x.t);if(m)return {mi:m[2]==="km"?m[1]/M2K:+m[1],kg:+m[3],km:m[2]==="km"};
  return x.r?null:/^Best-effort/.test(x.t)?{mi:10,kg:20}:/^Endurance course/.test(x.t)?{mi:6,kg:9.6}:null}
const adHours=t=>+((/([\d.]+)/.exec(t.pace&&t.pace.test||"")||[0,2])[1]);
/* kg-miles. "As far as you can in 3 hours" is taken as 17 minutes a mile */
const adLoad=t=>(typeof t.mi==="number"?t.mi:adHours(t)*60/17)*t.kg;

/* Works through the weeks in order, because a week that was cut and then done counts at its cut size.
   Each row: P = planned load, got(f) = load done if the plan was cut to f, full = the user chose the full plan. Adds f, run and A. A week with no TAB planned is neither done nor missed. */
function adCore(rows){rows.forEach((r,i)=>{r.f=1;r.run=0;for(let j=i-1;j>=0&&!rows[j].A;j--)if(rows[j].P)r.run++;
  const from=Math.max(0,i-4),win=rows.slice(from,i);
  if(r.P>0&&!r.full&&win.some(x=>x.A<x.P*.9)){let cur=0,off=0,base=0;
    for(let j=i-1;j>=0&&(j>=from||!base);j--){if(!rows[j].A){if(rows[j].P)off=Math.max(off,++cur)}else{cur=0;base=Math.max(base,rows[j].A*AD_OFF[Math.min(3,off)])}}
    /* a step the plan itself makes bigger than 40% is allowed; nobody is sent below the plan's first week */
    const grow=Math.max(1.4,r.P/Math.max(...win.map(x=>x.P))),cap=Math.max(base*grow,base+30,rows[0].P);
    if(cap<r.P*.93)r.f=cap/r.P}
  r.A=r.got(r.f)});return rows}
/* a cut comes more from the distance than the weight, in about the split used for easing back in (70% and 85%) */
function adScale(t,f){const kf=Math.max(.75,Math.pow(f,.31)),mf=f/kf,o={...t,kg:Math.max(1,Math.round(t.kg*kf)),eased:true,was:t};
  if(typeof t.mi==="number")o.mi=Math.max(Math.min(2,t.mi),Math.floor(t.mi*mf*2)/2);
  else if(t.pace&&t.pace.test){const h=Math.max(1,Math.floor(adHours(t)*mf*2)/2);o.pace={test:`${h} hour${h===1?"":"s"}`}}
  return o}

/* ---------- what was planned and what was done ---------- */
/* the TABs of one plan week as written, each with done (ticked or logged) and, on the UKSF plan, the load that was logged */
function adTabs(p){
  if(p.kind==="uksf")return Object.keys(p.ph.tabs).map(k=>{const t=taperTab(p.ph,k,p.w-1);if(!t)return null;const v=S.tablog[`${p.ph.id}:${p.w}:${k}`],log=v&&+v.mi>0?+v.mi*(+v.kg||t.kg):0;
    return {t,name:p.ph.tabs[k].title,log,done:!!log||["A","B"].some(o=>{const i=weekSched(p.ph,p.w,o).findIndex(d=>d[0].includes(k));return i>=0&&!!S.done[`${p.ph.id}:${p.w}:${o}:${i}`]})}}).filter(Boolean);
  if(p.kind==="cp")return adMoved(`cp:${p.id}:${p.w}`,CPLAN[p.id].week(p.w)).map((x,i)=>{const t=adCpTab(x);return t&&{t:{...t,pace:""},name:x.t.split(/:| \(/)[0],done:!!S.cprep.done[`${p.id}:${p.w}:${i}`]}}).filter(Boolean);
  return TIER[p.id].plan[p.w-1].map(([mi,kg,pace,what],i)=>({t:{mi,kg,pace,what},name:"TAB",done:!!S.tier.done[`tier:${p.id}:${p.w}:${i}`]}))}
/* null when no plan week is running. cur is this week; the rows run from the plan's first week */
function adNow(){if(adMemo)return adMemo.v;const v=adWork();adMemo={v};Promise.resolve().then(()=>{adMemo=null});return v}
function adWork(){const t=today(),now=planOn(t);if(!now)return null;const pid=now.kind==="uksf"?"uksf":`${now.kind}:${now.id}`,m0=monday(t);
  if(!S.adapt.seen[pid]){S.adapt.seen[pid]=isoLocal(t);store.set("adapt",S.adapt)}
  const E={};efforts().forEach(e=>{if(!(e.kg>0))return;const k=isoLocal(monday(parseD(e.date))),x=E[k]=E[k]||{n:0,l:0};x.n++;x.l+=e.kg*e.mi});
  const rows=[];for(let n=now.kind==="uksf"?44:now.w-1;n>=0;n--){const m=addD(m0,-7*n),p=now.kind==="uksf"?planOn(m):{...now,w:now.w-n};if(!p||p.kind!==now.kind)continue;
    const k=isoLocal(m),tabs=adTabs(p),e=E[k]||{n:0,l:0},n1=tabs.filter(x=>x.done).length;
    rows.push({k,p,tabs,P:tabs.reduce((a,x)=>a+adLoad(x.t),0),n:tabs.length,ticked:n1,miss:Math.max(0,tabs.length-Math.max(n1,e.n)),full:!!S.adapt.full[k],e})}
  /* count from the first week with anything in it, or from the week the plan was first opened (the next one if that was after Wednesday) */
  const s=parseD(S.adapt.seen[pid]),s0=isoLocal(addD(monday(s),(s.getDay()+6)%7>2?7:0)),first=rows.find(r=>r.ticked||r.e.n),from=first&&first.k<s0?first.k:s0;
  rows.forEach(r=>{r.pre=r.k<from;r.did=!!S.adapt.did[r.k];if(r.pre||r.did)r.miss=0;const ez=adEaseAt(r.k);
    r.got=f=>{const c=ez||f;if(r.pre||r.did)return r.P*c;const sum=r.tabs.reduce((a,x)=>a+(x.done?x.log||adLoad(x.t)*c:0),0);
      return r.e.n>=r.ticked&&r.e.l>=sum*.5?r.e.l:Math.max(sum,r.e.l)}});
  adCore(rows);return {now,pid,rows,cur:rows[rows.length-1]}}
/* the cut from "ease back in" or rehab in the week starting on k, or 0 */
function adEaseAt(k){if(!S.ease||!S.ease.on)return 0;const c=(S.ease.steps||EASE1)[Math.round((parseD(k)-parseD(S.ease.wk))/6048e5)];return c?c[0]*c[1]:0}
const adF=kind=>{if(rhOn()||easeOn())return 1;const a=adNow();return a&&a.now.kind===kind?a.cur.f:1};
/* this week's TAB, cut if it needs to be. Easing back in after a break or rehab comes first */
function adT(t,kind){if(!t)return t;if(easeOn())return easeT(t);const f=adF(kind);return f<1?adScale(t,f):t}

/* ---------- changes inside a week ---------- */
/* S.moves[key] for course plans ("cp:ranger:5") and tiers ("tier:patrol:3"): {from,to} moves a missed day, {from,to,swap} swaps two days, {from,off} drops one */
function adMoved(key,days){const L=S.moves[key];if(!L||!L.length)return days;const D=days.slice(),bare=x=>({...x,x:x.x.map(l=>l.replace(/, (Saturday|Sunday)$/,""))});
  L.forEach(m=>{const a=D[m.from];if(m.off)D[m.from]={r:1,t:"Off this week",x:[`Skipped: ${a.t}. There's no need to make it up.`]};
    else if(m.swap){D[m.from]=bare(D[m.to]);D[m.to]=bare(a)}
    else{D[m.to]=bare(a);D[m.from]={r:1,t:`Moved to ${DAYSL[m.to]}`,x:[a.t]}}});
  return D.map((x,i)=>({...x,d:DAYS[i]}))}
/* a course plan week as it stands: moves applied, and this week's TABs cut if they need to be */
function cpDays(c,w){const D=adMoved(`cp:${c}:${w}`,CPLAN[c].week(w)),n=planOn(today());return n&&n.kind==="cp"&&n.id===c&&n.w===w&&!rhOn()?D.map(adCpDay):D}
function adCpDay(x){if(x.r||!easeOn()&&adF("cp")>=1)return x;
  const t=adCpTab(x),c=t&&adT({...t,pace:""},"cp"),lines=x.x.map(l=>/^Optional second TAB/.test(l)?"One loaded TAB this week is enough":l);if(!c||!c.eased)return {...x,x:lines};
  const d=t.km?`${Math.floor(c.mi*M2K*2+.01)/2} km`:`${c.mi} miles`,now=`${d}, ${fmtKg(c.kg)} kg`,was=t.km?`${+(t.mi*M2K).toFixed(1)} km`:`${t.mi} miles`,how=/^(About|Target) \d|^(On open hill|Load carry: heavier|Short and easy)/;
  return {...x,t:AD_RE.test(x.t)?x.t.replace(AD_RE,now):/^Best-effort/.test(x.t)?`TAB: ${now}`:`Endurance course practice: ${now}`,eased:true,
    x:[`Lighter this week: cut from ${was} with ${fmtKg(t.kg)} kg.`,how.test(lines[0])?lines[0]:/^Endurance/.test(x.t)?"Cross-country in boots and webbing, through mud and shallow water only where it's safe":"Hold a steady pace. Leave the test or best effort until you're back on the full plan.",...lines.slice(1).filter(l=>!/^Aim for under|as fast as you can/.test(l))]}}
/* the seven days of this week on whichever plan is running */
function adWeek(){const p=planOn(today());if(!p||rhOn())return null;const m=monday(today()),E=efforts().filter(e=>e.kg>0);
  const logged=i=>{const k=isoLocal(addD(m,i));return E.some(e=>e.date===k)};
  if(p.kind==="uksf")return {p,key:`${p.ph.id}:${p.w}:${S.opt}`,days:weekSched(p.ph,p.w,S.opt).map((d,i)=>({t:d[0].map(k=>sessInfo(k,p.ph,p.w-1).title).join(d[1]==="or"?" or ":" + "),tab:d[0].some(k=>k.startsWith("tab")&&!!tabFor(p.ph,k,p.w-1)),hard:d[0].some(isKey),rest:d[0][0]==="rest",done:!!S.done[`${p.ph.id}:${p.w}:${S.opt}:${i}`]}))};
  const D=p.kind==="cp"?cpDays(p.id,p.w):tierDays(p.id,p.w).days;
  return {p,key:`${p.kind}:${p.id}:${p.w}`,days:D.map((x,i)=>{const tab=p.kind==="cp"?!!adCpTab(x):!!x.key&&!x.test,k=p.kind==="cp"?`${p.id}:${p.w}:${i}`:x.key||x.dk,test=!!x.test||/^Test, day two/.test(x.t);
    return {t:x.t,k,tab,test,hard:!!x.k||exDay(x),rest:!!x.r,done:!!k&&!!(p.kind==="cp"?S.cprep.done:S.tier.done)[k]||tab&&logged(i)}})}}
/* the best day left for a missed one: a supporting day, then a rest day, then (for a TAB) a strength day, and Sunday last. A TAB never goes next to another TAB */
function adBest(D,from,di){const tab=D[from].tab,done0=!!S.daydone[isoLocal(today())],ok=j=>!D[j].done&&!D[j].tab&&!D[j].test&&!(j===di&&done0)&&!(tab&&[j-1,j+1].some(n=>D[n]&&n!==from&&(D[n].test||D[n].tab&&(D[n].done||n>=di))));
  const pass=[j=>j<6&&!D[j].hard&&!D[j].rest,j=>j<6&&D[j].rest,j=>j<6&&tab&&D[j].hard,j=>j===6];
  for(const f of pass)for(let j=di;j<7;j++)if(f(j)&&ok(j))return j;return null}
/* missed key days this week, for course plans and tiers. The UKSF plan has its own card: missedHTML */
function adMissHTML(){const W=adWeek();if(!W||W.p.kind==="uksf")return "";const t=today(),di=(t.getDay()+6)%7,m=monday(t),a=adNow(),seen=a&&S.adapt.seen[a.pid]||"";
  const L=W.days.map((x,i)=>({...x,i})).filter(x=>x.i<di&&!x.done&&!x.rest&&!x.test&&(x.tab||x.hard)&&isoLocal(addD(m,x.i))>=seen);if(!L.length)return "";
  const x=L.find(y=>y.tab)||L[0],to=adBest(W.days,x.i,di),o=to==null?null:W.days[to];
  return `<div class="card miss"><div class="ch"><h3>Missed ${esc(x.t)}?</h3><span class="tag key">${DAYSL[x.i]}</span></div>
    ${o?`<p>Move it to <b>${to===di?"today":DAYSL[to]}</b>, ${o.rest?"which uses a rest day":`in place of ${esc(o.t)}`}.${x.tab?" That keeps it apart from your other TABs.":""}</p>`:`<p>There's no good day left for it this week, so let it go. Squeezing it in raises your injury risk more than missing it hurts your fitness. ${x.tab?"Next week's TABs will adjust if they need to.":""}</p>`}
    ${L.length>1?`<p class="muted" style="font-size:.9rem">${L.length} key days are unticked so far this week. Put TABs first, and don't try to fit everything in.</p>`:""}
    <div class="acts">${o?`<button class="btn solid" data-ad="move:${x.i}:${to}">Move it</button>`:""}<button class="btn" data-ad="skip:${x.i}">Skip it</button><button class="btn" data-ad="done:${x.i}">I did it</button></div></div>`}
/* Today: swap or drop any day that's still to come */
let adPick={from:"",to:""},adOpen=false;
function adChangeHTML(){const W=adWeek();if(!W)return "";const di=(today().getDay()+6)%7,D=W.days,left=D.map((x,i)=>i).filter(i=>i>=di&&!D[i].done&&!D[i].test),can=left.filter(i=>!D[i].rest),mv=S.moves[W.key]||[];
  const undo=W.p.kind!=="uksf"&&mv.length&&!mv.some(m=>D[m.from].done||m.to!=null&&D[m.to].done);if(!can.length&&!undo)return "";
  if(adPick.from!=="all"&&!can.includes(+adPick.from)||adPick.from==="")adPick={from:can.length?String(can[0]):"",to:""};
  const f=adPick.from,day=i=>i===di?"Today":DAYSL[i],clash=(i,j)=>{const T=D.map(x=>x.tab||x.test);[T[i],T[j]]=[T[j],T[i]];return [i,j].some(n=>T[n]&&(T[n-1]||T[n+1]))&&D[i].tab!==D[j].tab};
  const to=f==="all"||f===""?[]:left.filter(j=>j!==+f&&!(D[+f].tab&&D[j].tab));if(adPick.to!=="off"&&!to.includes(+adPick.to)||adPick.to==="")adPick.to=to.length?String(to[0]):"off";
  const opt=(v,l,s)=>`<option value="${v}"${String(v)===s?" selected":""}>${esc(l)}</option>`;
  return `<details class="xaform" id="adForm"${adOpen?" open":""}><summary class="sum">Can't do a day? Change this week</summary>
    ${can.length?`<div class="ci-grid"><div class="field" style="grid-column:1/-1"><label for="adFrom">Change</label><select id="adFrom">${can.map(i=>opt(i,`${day(i)}: ${D[i].t}`,f)).join("")}${can.length>1?opt("all","Everything left this week",f):""}</select></div>
      <div class="field" style="grid-column:1/-1"><label for="adTo">To</label><select id="adTo">${to.map(j=>opt(j,`${day(j)}, swapped with ${D[j].t}${clash(+f,j)?" (TABs back to back)":""}`,adPick.to)).join("")}${opt("off","Skip it this week",adPick.to)}</select></div></div>
    <div class="ci-acts" style="margin-top:8px"><button class="btn solid" data-ad="change">Change it</button>${undo?`<button class="btn" data-ad="undo">Undo this week's changes</button>`:""}</div>
    <p class="muted" style="font-size:.8rem;margin-top:8px">Keep a day between TABs where you can. If you skip one, don't add it to another week: Bergen adjusts next week's TABs if they need it.</p>`:`<div class="ci-acts"><button class="btn" data-ad="undo">Undo this week's changes</button></div>`}</details>`}

/* ---------- what the user sees ---------- */
const adSay=t=>t.pace&&t.pace.test?`max distance in ${t.pace.test} with ${fmtKg(t.kg)} kg`:`${t.km?`${Math.floor(t.mi*M2K*2+.01)/2} km`:`${t.mi} miles`} with ${fmtKg(t.kg)} kg`;
/* strength sessions planned last week, if none of them were ticked */
function adNoStrength(r){if(!r||r.pre||r.did)return false;const {p}=r;
  if(p.kind==="uksf")return !["A","B"].some(o=>weekSched(p.ph,p.w,o).some((d,i)=>d[0].some(k=>k.startsWith("str"))&&S.done[`${p.ph.id}:${p.w}:${o}:${i}`]));
  const ks=(p.kind==="cp"?adMoved(`cp:${p.id}:${p.w}`,CPLAN[p.id].week(p.w)):tierDays(p.id,p.w).days).map((x,i)=>/^Strength/.test(x.t)?p.kind==="cp"?`${p.id}:${p.w}:${i}`:x.dk:null).filter(Boolean),dn=p.kind==="cp"?S.cprep.done:S.tier.done;
  return ks.length>0&&!ks.some(k=>dn[k])}
function adaptHTML(){if(rhOn()||easeOn())return "";const a=adNow();if(!a)return "";const {now,rows,cur}=a,last=rows[rows.length-2],tier=now.kind==="tier",T=tier&&TIER[now.id];
  const win=rows.slice(-5,-1),miss=win.reduce((n,r)=>n+r.miss,0),of=win.reduce((n,r)=>n+(r.pre?0:r.n),0),back=Math.min(cur.run,now.w-1);
  const rep=tier&&back>0?`<button class="btn" data-ease="back:${back}">Repeat ${back>1?`the last ${back} weeks`:"last week"}</button>`:"",did=`<button class="btn" data-ad="did">I did ${miss>1?"those TABs":"that TAB"}</button>`;
  const str=adNoStrength(last)?" No strength sessions were ticked last week either, so start with the weights you last lifted.":"";
  const why=cur.run>1?`No TABs are ticked or logged for the last ${cur.run} weeks`:cur.run?"No TABs are ticked or logged for last week":`${miss} of your last ${of} TABs ${miss>1?"are":"is"}n't ticked or logged`;
  if(tier&&now.w===T.weeks&&!testPassed(T.id)&&miss>1&&!S.adapt.ok[cur.k])return `<div class="card ease"><div class="ch"><h3>Not ready to test yet?</h3></div><p>${why}, and your test is this week. A few more weeks of TABs will do more for you than a rushed attempt.</p>
    <div class="acts"><button class="btn solid" data-ease="back:${Math.min(now.w-1,Math.max(2,back))}">Repeat the last ${Math.min(now.w-1,Math.max(2,back))} weeks</button>${did}<button class="btn" data-ad="ok">I'll test this week</button></div></div>`;
  if(cur.f<1){const L=cur.tabs.map(x=>`<li>${cur.tabs.length>1&&now.kind!=="tier"?`<b>${esc(x.name)}:</b> `:""}${esc(adSay(adScale(x.t,cur.f)))} <span class="muted">(was ${esc(adSay(x.t))})</span></li>`).join("");
    return `<div class="card ease" id="adCard"><div class="ch"><h3>This week's TABs are lighter</h3></div><p>${why}, so Bergen has cut this week to a sensible step up from what you've carried.${str}</p><ul class="tlist">${L}</ul>
      <div class="acts">${did}${rep}<button class="btn" data-ad="full">Use the full plan</button></div>
      <p class="muted" style="font-size:.85rem">Tick or log this week's TABs and next week steps back up towards the plan. Don't make up the ones you missed. If you were ill or hurt, wait until you're well${cur.run&&cur.f>.65?`, or <button class="exname" data-ease="on">ease back in more gently</button>`:""}.${!tier&&cur.run>1?" Your course date hasn't moved, so talk to your PTI about whether it's still realistic.":""}</p></div>`}
  if(S.adapt.full[cur.k])return `<div class="card ease"><p>You're on the full plan this week.</p><div class="acts"><button class="btn" data-ad="unfull">Let Bergen adjust it</button></div></div>`;
  if(last&&last.miss&&last.A<last.P*.9&&cur.P>0&&!S.adapt.ok[cur.k]){const n=last.miss;
    return `<div class="card ease"><div class="ch"><h3>Last week: ${n>1?`${n} TABs`:"1 TAB"} not ticked</h3></div><p>${n>1?"Don't make them up.":"Don't make it up."} This week's plan is still a sensible step from what you've carried, so carry on as written.${str}</p>
      <div class="acts"><button class="btn solid" data-ad="ok">OK</button><button class="btn" data-ad="did">I did ${n>1?"them":"it"}</button>${rep}</div>${cur.run?`<p class="muted" style="font-size:.85rem">Were you ill or hurt? <button class="exname" data-ease="on">Ease back in more gently</button>.</p>`:""}</div>`}
  return ""}
/* one line above this week on the plan screens */
const adNote=()=>{const a=!rhOn()&&!easeOn()&&adNow();return a&&a.cur.f<1?`This week's TABs are lighter because some earlier ones were missed. <a href="#today">See why on Today</a>.`:""};
function adRefresh(){save();renderToday();renderPathPlan();if(!$("#v-tiers").hidden)renderTiers();if(S.phase)rerenderPhaseKeep()}
function adAct(v){const [a,i,j]=v.split(":"),n=adNow(),W=adWeek(),k=n&&n.cur.k;if(!n)return;const push=m=>{(S.moves[W.key]=S.moves[W.key]||[]).push(m)};
  if(a==="did")n.rows.slice(0,-1).forEach(r=>{if(r.miss||!r.A)S.adapt.did[r.k]=1});
  if(a==="full")S.adapt.full[k]=1;if(a==="unfull")delete S.adapt.full[k];if(a==="ok")S.adapt.ok[k]=1;
  if(W&&a==="move")push({from:+i,to:+j});if(W&&a==="skip")push({from:+i,off:1});
  if(W&&a==="done"){const key=W.days[+i].k;if(W.p.kind==="cp")S.cprep.done[key]=1;else S.tier.done[key]=isoLocal(addD(monday(today()),+i))}
  if(W&&a==="undo")delete S.moves[W.key];
  if(W&&a==="change"){const f=adPick.from,di=(today().getDay()+6)%7;if(f==="")return;
    if(f==="all")W.days.forEach((x,q)=>{if(q>=di&&!x.done&&!x.rest&&!x.test)push({from:q,off:1})});else push(adPick.to==="off"?{from:+f,off:1}:{from:+f,to:+adPick.to,swap:1});
    adPick={from:"",to:""};adOpen=false}
  adRefresh();toast({did:"Counted. The plan is back up to date.",full:"Full plan for this week",unfull:"This week is adjusted again",move:"Moved",skip:"Skipped",change:"This week has changed",undo:"Back to the original week",done:"Ticked off"}[a]||"OK")}
document.addEventListener("click",ev=>{const b=ev.target.closest("[data-ad]");if(b){ev.preventDefault();adAct(b.dataset.ad)}});
document.addEventListener("change",ev=>{const t=ev.target;if(t.id!=="adFrom"&&t.id!=="adTo")return;if(t.id==="adFrom")adPick={from:t.value,to:""};else adPick.to=t.value;adOpen=true;renderTodayDay();const e=$("#"+t.id);if(e)e.focus({preventScroll:true})});
document.addEventListener("toggle",ev=>{if(ev.target.id==="adForm")adOpen=ev.target.open},true);
