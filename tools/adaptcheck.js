// Checks that every plan adapts to missed TABs (tools/adapt.js). Run on its own with: node tools/adaptcheck.js (smoke.js runs it too).
// rule(): plays thousands of made-up training histories through the rule for every tier, course plan and the UKSF blocks:
//   a plan that's followed is never cut, no week goes over the plan or over a safe step from what was done,
//   and once TABs are being done again the full plan comes back.
// screens(): opens the app part-way through every course, with TABs missed, and checks what Today and Plan show and what the buttons do.
const fs=require("fs"),path=require("path"),read=f=>fs.readFileSync(path.join(__dirname,f),"utf8");
const cut=(s,a,b)=>{const i=s.indexOf(a),j=s.indexOf(b,i);if(i<0||j<0)throw new Error(`adaptcheck: can't find "${a}"`);return s.slice(i,j)};
function plans(){const f=read("features.js"),h=read("index.src.html"),S={cprep:{rq:"ia"}};
  const {T,C}=new Function("S","optTab",cut(f,"const ARMY_RANGER","const TIER=Object")+cut(f,"const CP_STR","S.cprep=store.get")+"return {T:TIERS,C:CPLAN}")(S,()=>""),P=new Function(cut(h,"const PCT=","const BYID=")+"return PHASES")();
  const {adCpTab,adLoad,adCore}=new Function("M2K",cut(read("adapt.js"),"const AD_OFF","/* a cut comes more")+"return {adCpTab,adLoad,adCore}")(1.609344),out=[];
  T.forEach(t=>out.push([t.name,t.plan.slice(0,-1).map(w=>w.reduce((a,[mi,kg])=>a+mi*kg,0))]));
  Object.entries(C).forEach(([id,c])=>(c.aims?c.aims.map(a=>a[0]):[""]).forEach(rq=>{if(rq)S.cprep.rq=rq;out.push([`${id} ${rq}`,Array.from({length:16},(_,i)=>c.week(i+1).map(adCpTab).filter(Boolean).reduce((a,x)=>a+adLoad(x),0))])}));
  const wk=ids=>ids.flatMap(id=>{const p=P.find(x=>x.id===id);return Array.from({length:8},(_,w)=>Object.values(p.tabs).reduce((a,t)=>a+(t.weeks[w]?adLoad(t.weeks[w]):0),0))});
  out.push(["BACs",wk(["bgpp","bspp"])],["Hills",wk(["hgpp","spp1","spp2"])],["All six UKSF blocks",wk(["bgpp","bspp","maint","hgpp","spp1","spp2"])]);return {out,adCore}}
function rule(){const bad=[],{out,adCore}=plans();let seed=7;const rnd=()=>(seed=seed*16807%2147483647)/2147483647;
  const run=(W,did)=>adCore(W.map((P,i)=>({P,got:f=>P*f*did[i]})));
  for(const [name,W] of out){if(W.filter(x=>x>0).length<W.length*.6)bad.push(`${name}: weeks with no TAB load`);
    if(run(W,W.map(()=>1)).some(r=>r.f!==1))bad.push(`${name}: cut although every TAB was done`);
    for(let n=0;n<400;n++){const p=rnd(),did=W.map(()=>rnd()<p?0:rnd()<.2?.5:1),R=run(W,did);
      R.forEach((r,i)=>{const now=r.P*r.f,win=R.slice(Math.max(0,i-4),i),top=Math.max(0,...R.slice(0,i).map(x=>x.A)),step=Math.max(1.4,r.P/Math.max(1,...win.map(x=>x.P)));
        if(!(r.f>0&&r.f<=1))bad.push(`${name} week ${i+1}: factor ${r.f}`);
        if(i&&r.f<1&&now>Math.max(top*step,top+30,W[0])+.01)bad.push(`${name} week ${i+1}: ${Math.round(now)} after at most ${Math.round(top)}`);
        if(i>1&&!R[i-1].A&&!R[i-2].A&&top&&now>Math.max(top,top*.55*step/.93,top*.55+30,W[0])*1.08)bad.push(`${name} week ${i+1}: no step down after two weeks off`)})}
    /* three weeks off, then every TAB done: back on the full plan within eight weeks */
    for(let i=1;i+11<W.length;i++){const R=run(W,W.map((_,j)=>j>=i&&j<i+3?0:1));if(R[i+11].f<1)bad.push(`${name}: still cut eight weeks after a break in week ${i+1}`)}}
  return [...new Set(bad)].slice(0,20)}

const iso=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`,day=(d,n)=>new Date(d.getFullYear(),d.getMonth(),d.getDate()+n);
/* saved data for someone who has reached week w of a course on Monday m, with every session ticked in the weeks that did(week) allows */
function saved(id,m,w,did){const st={agreed:{v:99},onboarded:1,toured:1,adapt:{seen:{}}},start=day(m,-7*(w-1)),weeks=Array.from({length:w-1},(_,i)=>i+1).filter(did);
  if(id==="bacs"||id==="hills"){const ids=id==="bacs"?["bgpp","bspp"]:["hgpp","spp1","spp2"];st.goal="selection";st.adapt.seen.uksf=iso(start);st[id==="bacs"?"bac":"sel"]=iso(day(start,ids.length*56));st.done={};
    weeks.forEach(k=>{for(let i=0;i<7;i++)st.done[`${ids[Math.floor((k-1)/8)]}:${(k-1)%8+1}:A:${i}`]=1})}
  else if(["foundation","intermediate","patrol"].includes(id)){st.goal=id==="patrol"?"cambrian":"general";st.adapt.seen[`tier:${id}`]=iso(start);const done={};
    weeks.forEach(k=>{for(let i=0;i<7;i++){if(i<2)done[`tier:${id}:${k}:${i}`]=iso(day(start,7*k-2));done[`day:${id}:${k}:${i}`]=iso(day(start,7*k-6))}});st.tier={id,start:iso(start),done,tests:{},spec:"ranger",unlocked:0,pv:3}}
  else{st.goal=id;st.adapt.seen[`cp:${id}`]=iso(start);st.cprep={c:id,date:iso(day(start,112)),done:{},wk:1};weeks.forEach(k=>{for(let i=0;i<7;i++)st.cprep.done[`${id}:${k}:${i}`]=1})}
  return st}
const COURSES=["bacs","hills","para","pcoy","pf","rm","aacc","ranger","sta","foundation","intermediate","patrol"];
async function screens(b,device,base){const bad=[];
  const open=async(id,w,did,add,fn)=>{const c=await b.newContext({...device,serviceWorkers:"block"}),p=await c.newPage(),m=new Date(2027,2,1);p.on("pageerror",e=>bad.push(`${id}: ${e.message}`));
    p.setDefaultTimeout(8000);await p.clock.setFixedTime(new Date(2027,2,1+add,14));await p.addInitScript(s=>{if(!localStorage.getItem("bhp:onboarded"))Object.entries(s).forEach(([k,v])=>localStorage.setItem("bhp:"+k,JSON.stringify(v)))},saved(id,m,w,did));
    await p.goto(base+"index.html#today",{waitUntil:"load"});
    try{await fn(p,(ok,what)=>{if(!ok)bad.push(`${id}: ${what}`)})}catch(e){bad.push(`${id}: ${e.message.split("\n")[0]}`)}await c.close()};
  const has=(p,s)=>p.evaluate(s=>!!document.querySelector(s),s),text=(p,s)=>p.evaluate(s=>{const e=document.querySelector(s);return e?e.textContent.replace(/\s+/g," "):""},s);
  const one=async id=>{const w={foundation:5,intermediate:6}[id]||7,off=id==="foundation"?2:w-2; /* Foundation's loads are so small that a two-week gap needs no cut */
    await open(id,w,()=>true,0,async(p,ok)=>{ok(!await has(p,"#adCard"),"TABs were cut although every one was done");ok(!await has(p,".card.ease"),"a missed-TAB note shows although every TAB was done")});
    await open(id,w,k=>k<off,0,async(p,ok)=>{ok(await has(p,"#adCard"),"nothing was cut after two weeks without a TAB");
      const li=await p.evaluate(()=>[...document.querySelectorAll("#adCard li")].map(e=>e.innerHTML.replace(/<b>.*?<\/b>/,"").replace(/<[^>]+>/g,"").match(/[\d.]+/g).map(Number)));ok(li.length&&li.every(x=>x.length===4&&x[0]<=x[2]&&x[1]<=x[3]&&x[0]*x[1]<x[2]*x[3]),`the cut TABs look wrong: ${JSON.stringify(li)}`);
      await p.evaluate(()=>{location.hash="#plan"});await p.waitForTimeout(80);ok(/lighter because/.test(await text(p,"#v-plan")),"the Plan tab doesn't say the week was cut");
      await p.evaluate(()=>{location.hash="#today"});await p.click('#adCard [data-ad="full"]');ok(!await has(p,"#adCard"),"the full plan button didn't work");
      await p.click('[data-ad="unfull"]');await p.click('#adCard [data-ad="did"]');ok(!await has(p,"#adCard"),"saying the TABs were done didn't bring the plan back")});
    /* Saturday, with nothing ticked since Monday: a missed day is offered a new one, and the change can be made */
    await open(id,w,()=>true,3,async(p,ok)=>{const card=".card.miss";ok(await has(p,card),"missed key days this week weren't noticed");const n=await text(p,card+" h3");
      const mv=await has(p,card+' [data-ad^="move"],'+card+' [data-miss^="move"]');await p.click(card+(mv?' .btn.solid':' .btn'));ok(await text(p,card+" h3")!==n,"moving or skipping a missed day changed nothing")});
    /* the Monday after the clocks go forward is still the start of the next week */
    await open(id,w,()=>true,28,async(p,ok)=>{const h=await text(p,"#todayHero h2"),n=+(/week (\d+)/.exec(h)||[])[1],T={foundation:6,intermediate:8,patrol:12}[id],over=T&&w+4>T,want=T?w+4:id==="bacs"||id==="hills"?(w+3)%8+1:w+4;ok(over?/all weeks done/.test(h):n===want,`after the clock change it shows "${h}", not ${over?"that the tier is over":"week "+want}`)});
    if(["intermediate","patrol"].includes(id))await open(id,w,k=>k<off,0,async(p,ok)=>{await p.click('[data-ease^="back"]');ok(new RegExp(`week ${off} `).test(await text(p,"#todayHero h2"))&&!await has(p,"#adCard"),"repeating the missed weeks didn't move the plan back")});
    await open(id,w,()=>true,0,async(p,ok)=>{await p.click("#adForm summary");const o=await p.evaluate(()=>[...document.querySelectorAll("#adFrom option")].map(e=>[e.value,e.textContent]));
      ok(o.length>2,"no days to change this week");await p.selectOption("#adFrom","all");await p.click('[data-ad="change"]');ok(!await has(p,"#adFrom"),"dropping the rest of the week left sessions behind")})};
  /* four courses at a time */
  const todo=COURSES.slice();await Promise.all([1,2,3,4].map(async()=>{while(todo.length)await one(todo.shift())}));return bad}
module.exports={rule,screens,plans};
if(require.main===module)(async()=>{const bad=rule();
  const http=require("http"),{chromium,devices}=require("playwright"),root=process.cwd(),srv=http.createServer((q,r)=>{const f=path.join(root,decodeURIComponent(q.url.split("?")[0]));if(!f.startsWith(root)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);return r.end()}
    r.writeHead(200,{"Content-Type":{".html":"text/html",".js":"text/javascript",".css":"text/css",".svg":"image/svg+xml"}[path.extname(f)]||"application/octet-stream"});fs.createReadStream(f).pipe(r)});
  await new Promise(ok=>srv.listen(0,ok));const b=await chromium.launch();bad.push(...await screens(b,devices["iPhone 13"],`http://localhost:${srv.address().port}/`));await b.close();srv.close();
  console.log(bad.length?bad.join("\n"):"Every plan adapts to missed TABs.");process.exit(bad.length?1:0)})();
