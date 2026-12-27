// Opens every screen of the built app in a phone-sized headless browser and fails on any script error.
// Run from the repository root: node tools/smoke.js   (serves the folder itself on a free port)
const http=require("http"),fs=require("fs"),path=require("path");
const {chromium,devices}=require("playwright"),loadProblems=require("./loadcheck.js"),adapt=require("./adaptcheck.js");
const root=process.cwd(),types={".html":"text/html",".js":"text/javascript",".css":"text/css",".json":"application/json",".webmanifest":"application/manifest+json",".png":"image/png",".jpg":"image/jpeg",".webp":"image/webp",".svg":"image/svg+xml",".mp4":"video/mp4",".woff2":"font/woff2",".gpx":"application/gpx+xml"};
const srv=http.createServer((q,r)=>{const f=path.join(root,decodeURIComponent(q.url.split("?")[0]).replace(/\/$/,"/index.html"));
  if(!f.startsWith(root)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);return r.end()}
  r.writeHead(200,{"Content-Type":types[path.extname(f)]||"application/octet-stream"});fs.createReadStream(f).pipe(r)});
(async()=>{
  await new Promise(ok=>srv.listen(0,ok));const base=`http://localhost:${srv.address().port}/`;
  const src=fs.readFileSync("tools/index.src.html","utf8"),m=/VIEWS=\[([^\]]+)\]/.exec(src);
  if(!m)throw new Error("Couldn't find the VIEWS list in tools/index.src.html");
  const views=JSON.parse(`[${m[1]}]`),errs=[...loadProblems(),...adapt.rule()];
  const b=await chromium.launch(),c=await b.newContext({...devices["iPhone 13"],serviceWorkers:"block"}),p=await c.newPage();
  p.on("pageerror",e=>errs.push(`${p.url()}: ${e.message}`));
  p.on("console",x=>{if(x.type()==="error"&&!/Failed to load resource|net::|Content Security Policy.*(spotify|met\.no)/i.test(x.text()))errs.push(`${p.url()}: ${x.text()}`)});
  await p.goto(base+"index.html",{waitUntil:"load"});
  const ok=await p.evaluate(()=>!!document.querySelector("#v-today"));if(!ok)errs.push("The Today screen is missing: the page didn't build properly.");
  for(const v of views){await p.goto(base+"index.html#"+v);await p.waitForTimeout(250);
    const shown=await p.evaluate(id=>{const e=document.getElementById("v-"+id);return !!e&&!e.hidden&&e.textContent.trim().length>20},v);
    // A row of options that runs off the side of a phone screen needs its swipe arrows, and they must reach the last option.
    const stuck=await p.evaluate(async id=>{const bad=[];for(const e of document.querySelectorAll(`#v-${id} .filters`)){if(!e.clientWidth||e.scrollWidth<=e.clientWidth+1)continue;
      const a=e.parentElement.querySelector(".farrow.r"),name=e.id||e.getAttribute("aria-label")||"unnamed";if(!a||!a.offsetWidth){bad.push(name);continue}
      for(let i=0;i<12&&a.getAttribute("aria-disabled")!=="true";i++){a.click();await new Promise(k=>setTimeout(k,450))}
      if(e.lastElementChild.getBoundingClientRect().right>e.getBoundingClientRect().right+2)bad.push(name)}return bad},v);
    if(stuck.length)errs.push(`#${v}: options hidden with no working arrow in ${stuck.join(", ")}`);
    if(!shown)errs.push(`#${v}: the screen didn't show any content`);console.log(`${shown?"ok  ":"FAIL"} #${v}`)}
  // Finishing today brings up the Day complete screen, a tap skips its scene, and Done closes it. Checked on a pathway rest day (Friday).
  const c2=await b.newContext({...devices["iPhone 13"],serviceWorkers:"block"}),q=await c2.newPage();q.on("pageerror",e=>errs.push(`Day complete: ${e.message}`));
  await q.clock.install({time:new Date("2027-01-08T18:00")});
  await q.addInitScript(()=>Object.entries({agreed:{v:99},onboarded:1,goal:"general",tier:{id:"foundation",start:"2027-01-04",done:{},tests:{},spec:"ranger",unlocked:0,pv:2}}).forEach(([k,v])=>localStorage.setItem("bhp:"+k,JSON.stringify(v))));
  await q.goto(base+"index.html");await q.clock.runFor(600);
  const de=()=>q.evaluate(()=>{const o=document.querySelector("#deOverlay"),r=o&&o.getBoundingClientRect();return !o||o.hidden?"closed":r.width<innerWidth?"wrong size":o.classList.contains("de-play")?"playing":"still"}),want=async(s,what)=>{const g=await de();if(g!==s)errs.push(`Day complete: ${what}, but it was ${g}`)};
  await q.click('[data-deend="r"]');await q.clock.runFor(50);await want("playing","the scene should play when the rest day is finished");
  await q.mouse.click(200,200);await want("still","a tap should skip the scene and leave the screen open");
  await q.click("[data-declose]");await want("closed","Done should close it");await c2.close();
  // iPhone and Android: Back closes a pop-up before it changes the screen, the top bar's Back button returns you to where you were, and no screen is wider than a small phone.
  await Promise.all([["iPhone 13","ios"],["Pixel 7","android"]].map(async([phone,os])=>{const c=await b.newContext({...devices[phone],viewport:{width:360,height:640},serviceWorkers:"block"}),p=await c.newPage(),bad=w=>errs.push(`${os}: ${w}`);p.on("pageerror",e=>bad(e.message));
    await p.addInitScript(()=>Object.entries({agreed:{v:99},onboarded:1,goal:"general"}).forEach(([k,v])=>localStorage.setItem("bhp:"+k,JSON.stringify(v))));
    await p.goto(base+"index.html");await p.waitForTimeout(300);const at=()=>p.evaluate(()=>location.hash+(document.querySelector("#demoOverlay").hidden&&document.querySelector("#moreMenu").hidden?"":" open")),go=async v=>{await p.evaluate(v=>{location.hash=v},v);await p.waitForTimeout(150)};
    if(await p.evaluate(()=>document.documentElement.dataset.os)!==os)bad("the phone wasn't recognised");
    await go("demos");await p.click(".demo");await p.waitForTimeout(150);await p.goBack();await p.waitForTimeout(250);let x=await at();if(x!=="#demos")bad("Back with a demo open gave "+x);
    await p.click("#moreBtn");await p.waitForTimeout(150);await p.goBack();await p.waitForTimeout(250);x=await at();if(x!=="#demos")bad("Back with More open gave "+x);
    await p.evaluate(()=>scrollTo(0,900));await p.waitForTimeout(150);if(!await p.evaluate(()=>/demos/.test(document.querySelector("#barTitle").textContent)&&document.documentElement.classList.contains("barred")))bad("the top bar doesn't name the screen after scrolling");
    await p.click("#moreBtn");await p.waitForTimeout(150);await p.click('#moreMenu a[href="#kit"]');await p.waitForTimeout(250);await p.click("#backBtn");await p.waitForTimeout(400);x=await at();const y=await p.evaluate(()=>scrollY);if(x!=="#demos"||Math.abs(y-900)>60)bad(`the Back button gave ${x} at ${y}`);
    for(const v of views){await go(v);const w=await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth);if(w>0)bad(`#${v} is ${w} px wider than the screen`)}await c.close()}));
  // With kilometres chosen, no miles should be left except event names and the unit choices themselves.
  await p.evaluate(()=>localStorage.setItem("bhp:units",'"km"'));await p.reload();
  for(const v of views){await p.goto(base+"index.html#"+v);await p.waitForTimeout(80);
    const left=await p.evaluate(id=>{const o=[],w=document.createTreeWalker(document.getElementById("v-"+id),4);while(w.nextNode()){const n=w.currentNode;
      if(/\d ?(miles?|mi|mph)\b|min\/mile/.test(n.nodeValue)&&!n.parentElement.closest("[data-nounit],style,script"))o.push(n.nodeValue.trim().slice(0,90))}return o},v);
    if(left.length)errs.push(`#${v}: still in miles with km chosen: ${left.join(" | ")}`)}
  // Every screen must be reachable: from the bottom bar, the More menu or its search, or a tab at the top of a screen.
  const lost=await p.evaluate(vs=>vs.filter(v=>!document.querySelector(`nav.nav a[href="#${v}"],#moreMenu a[href="#${v}"]`)),views);
  if(lost.length)errs.push("No link in the bar or the More menu for: "+lost.join(", "));
  const missing=[];p.on("response",r=>{if(r.status()===404&&r.url().startsWith(base))missing.push(r.url())});
  await p.goto(base+"download.html",{waitUntil:"load"});
  await p.evaluate(()=>document.querySelector("#look").scrollIntoView());await p.waitForTimeout(300);
  if(missing.length)errs.push("Missing files on the download page: "+missing.join(", "));
  // Ticking every exercise in a strength session marks the day done, and unticking one clears it.
  const tc=await b.newContext({...devices["iPhone 13"],serviceWorkers:"block"}),tp=await tc.newPage();tp.on("pageerror",e=>errs.push(`strength ticks: ${e.message}`));
  await tp.clock.setFixedTime(new Date("2026-12-21T10:00:00"));
  await tp.addInitScript(()=>{localStorage.setItem("bhp:goal",'"general"');localStorage.setItem("bhp:tier",JSON.stringify({id:"foundation",start:"2026-12-21",done:{},tests:{},spec:"ranger",unlocked:0,pv:2}))});
  await tp.goto(base+"index.html#today",{waitUntil:"load"});
  const ticks=await tp.evaluate(()=>{const q=s=>[...document.querySelectorAll("#todayDay "+s)],day=()=>q("[data-tierdone]").map(e=>e.checked).join();
    const n=q("[data-extick]").length;for(let i=0;i<n;i++)q("[data-extick]")[i].click();const all=day();if(n)q("[data-extick]")[0].click();return {n,all,after:day()}});
  if(ticks.n<5||ticks.all!=="true"||ticks.after!=="false")errs.push("Strength ticks don't match the day's done tick: "+JSON.stringify(ticks));
  // The TAB recorder counts every GPS fix, goes to the battery screen when left alone, needs two taps to come back, and saves the full distance.
  const rc=await b.newContext({...devices["iPhone 13"],serviceWorkers:"block"}),rp=await rc.newPage();rp.on("pageerror",e=>errs.push(`TAB recorder: ${e.message}`));
  await rp.clock.install({time:new Date("2027-01-09T08:00:00Z")});
  await rp.addInitScript(()=>{Object.entries({agreed:{v:99},onboarded:1,goal:"general"}).forEach(([k,v])=>localStorage.setItem("bhp:"+k,JSON.stringify(v)));
    Object.defineProperty(navigator,"geolocation",{value:{watchPosition(f){window.gps=f;return 1},clearWatch(){window.gps=null},getCurrentPosition(){}}})});
  await rp.goto(base+"index.html#track");await rp.selectOption("#trkSel","");await rp.click('[data-trkact="start"]');
  const dark=()=>rp.evaluate(()=>document.documentElement.classList.contains("sv-on")),step=async(a,z)=>{for(let i=a;i<z;i++){await rp.clock.runFor(1000);await rp.evaluate(i=>gps({coords:{latitude:51.88+i*2e-5,longitude:-3.44,accuracy:8,altitude:null},timestamp:Date.now()}),i)}};
  await step(0,20);if(await dark())errs.push("TAB recorder: the battery screen came on too early");
  await step(20,121);if(!await dark())errs.push("TAB recorder: the battery screen didn't come on");
  await rp.click(".sv-btn");if(!await dark())errs.push("TAB recorder: one tap closed the battery screen");
  await rp.click(".sv-btn");if(await dark())errs.push("TAB recorder: two taps didn't close the battery screen");
  await rp.click('[data-trkact="finish"]');
  const got=await rp.evaluate(()=>{const r=JSON.parse(localStorage.getItem("bhp:lasttrk"));return r&&{m:r.mi*1609.344,off:gps===null}});
  if(!got||Math.abs(got.m-266.9)>6||!got.off)errs.push("TAB recorder: 267 m walked wasn't saved properly, or GPS was left on: "+JSON.stringify(got));
  // Safety and data faults that must not come back. Each one opens the app with its own saved data and clock.
  const app=async(name,data,hash,fn,init)=>{const c=await b.newContext({...devices["iPhone 13"],serviceWorkers:"block"}),p=await c.newPage();p.on("pageerror",e=>errs.push(`${name}: ${e.message}`));p.setDefaultTimeout(8000);
    await p.clock.install({time:new Date("2027-01-11T09:00:00Z")});if(init)await p.addInitScript(init);
    await p.addInitScript(s=>{if(sessionStorage.x)return;sessionStorage.x=1;Object.entries(s).forEach(([k,v])=>localStorage.setItem("bhp:"+k,JSON.stringify(v)))},{agreed:{v:99},onboarded:1,toured:1,saver:false,...data});
    await p.goto(base+"index.html"+hash);await p.clock.runFor(700);const text=s=>p.evaluate(s=>[...document.querySelectorAll(s)].map(e=>e.innerText).join(" ").replace(/\s+/g," "),s),get=k=>p.evaluate(k=>JSON.parse(localStorage.getItem("bhp:"+k)),k);
    try{await fn(p,text,get,(ok,what)=>{if(!ok)errs.push(`${name}: ${what}`)})}catch(e){errs.push(`${name}: ${e.message.split("\n")[0]}`)}await c.close()};
  const tier=(id,start,x={})=>({id,start,done:{},tests:{},spec:"ranger",unlocked:0,pv:3,...x});
  // A beginner with a near date starts on Foundation, on every course with a date, and someone ready for it gets the course plan.
  for(const [goal,d] of [["ranger","2027-02-08"],["sta","2027-02-08"],["pcoy","2027-02-08"],["pf","2027-02-08"],["aacc","2027-02-08"],["para","2027-02-22"],["selection","2027-02-15"]]){const date=goal==="selection"?{bac:d}:{cprep:{c:goal,date:d,done:{},wk:1}};
    await app(`near date, ${goal}`,{goal,exp:0,...date,tier:tier("foundation","2027-01-11")},"#today",async(p,text,get,ok)=>{ok(/Foundation/.test(await text("#todayHero h2")),"a beginner wasn't kept on Foundation");ok(await text("#adHold"),"nothing says why the plan is held back");
      await p.click("[data-adjoin]");await p.click("[data-adjoin]");ok(!/Foundation/.test(await text("#todayHero h2")),"choosing the course plan didn't work")})}
  await app("ready for the course",{goal:"ranger",exp:3,cprep:{c:"ranger",date:"2027-02-08",done:{},wk:1},tier:tier("ranger","2027-01-11")},"#today",async(p,text,get,ok)=>ok(/week 13 of 16/.test(await text("#todayHero h2")),"someone ready for the plan was held back"));
  // The Emergency screen uses the Irish Grid in the Mournes and never passes off an old position as a new one.
  const fix=(lat,lon,min)=>({sosLast:{E:0,N:0,lat,lon,acc:8,t:Date.parse("2027-01-11T09:00:00Z")-min*6e4}});
  await app("Emergency, Mournes",fix(54.18,-5.92,2),"#sos",async(p,text,get,ok)=>{const s=await text("#sosOut");ok(/J 358 276/.test(s)&&/Slieve Donard/.test(s)&&/Text it/.test(s),"wrong Irish position: "+s)});
  await app("Emergency, Brecon",fix(51.884,-3.437,90),"#sos",async(p,text,get,ok)=>{const s=await text("#sosOut");ok(/SO 011 215/.test(s)&&/2 hours ago/.test(s)&&/last known/.test(s),"an old position isn't marked: "+s)});
  await app("Emergency, days old",fix(51.884,-3.437,7200),"#sos",async(p,text,get,ok)=>{const s=await text("#sosOut");ok(/5 days ago/.test(s)&&!/Text/.test(s),"a position from days ago can still be sent: "+s)});
  // Full storage gives a warning, and the entry is written once there's room.
  await app("full storage",{goal:"general",tier:tier("foundation","2027-01-11")},"#today",async(p,text,get,ok)=>{
    await p.evaluate(()=>{let s="x".repeat(1e6),n=0;while(s){try{localStorage.setItem("fill"+n++,s)}catch(e){s=s.slice(0,s.length>>1)}}});const tick=()=>p.evaluate(()=>document.querySelector('#wkTabs [data-tierdone]').click());
    await tick();ok(await text("#storeWarn"),"no warning when an entry can't be saved");await p.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith("fill")).forEach(k=>localStorage.removeItem(k)));
    await tick();await tick();ok(!await text("#storeWarn")&&Object.keys((await get("tier")).done).length===1,"the entry wasn't saved once there was room")});
  // Running set-up again keeps your place unless you choose to start over.
  await app("set-up again",{goal:"general",exp:1,tier:tier("intermediate","2026-12-14",{done:{"tier:intermediate:1:0":"2026-12-19"}})},"#settings",async(p,text,get,ok)=>{await p.click("#v-settings [data-onboard]");for(let i=0;i<3;i++)await p.click('#obSheet .obnav [data-ob="next"]');
    await p.click('[data-ob="keep"]');const t=await get("tier");ok(t.id==="intermediate"&&t.start==="2026-12-14"&&Object.keys(t.done).length===1,"the tier was reset")});
  // A TAB is ticked off from 80% of the plan, not for a few steps.
  for(const [steps,want] of [[6,0],[50,1]])await app(`recording ${want?"most":"a little"} of a TAB`,{goal:"general",tier:tier("foundation","2027-01-11")},"#track",async(p,text,get,ok)=>{await p.click('[data-trkact="start"]');
    for(let i=0;i<=steps;i++){await p.clock.fastForward(60000);await p.evaluate(i=>gps({coords:{latitude:51.88+i*8e-4,longitude:-3.44,accuracy:8,altitude:null},timestamp:Date.now()}),i)}
    await p.click('[data-trkact="finish"]');ok(Object.keys((await get("tier")).done).length===want,want?"it wasn't ticked off":"it was ticked off")},
    ()=>Object.defineProperty(navigator,"geolocation",{value:{watchPosition(f){window.gps=f;return 1},clearWatch(){},getCurrentPosition(){}}}));
  // Course plan TABs can be recorded, tick themselves off, and count on the Progress screen like any other plan's.
  const geo=()=>Object.defineProperty(navigator,"geolocation",{value:{watchPosition(f){window.gps=f;return 1},clearWatch(){},getCurrentPosition(){}}}),walk=async(p,n)=>{for(let i=0;i<=n;i++){await p.clock.fastForward(60000);await p.evaluate(i=>gps({coords:{latitude:51.88+i*8e-4,longitude:-3.44,accuracy:8,altitude:300+i},timestamp:Date.now()}),i)}};
  await app("recording a course TAB",{goal:"ranger",exp:3,startKg:25,cprep:{c:"ranger",date:"2027-02-08",done:{},wk:1},tier:tier("ranger","2026-11-02")},"#track",async(p,text,get,ok)=>{ok(/^cp:ranger:13:/.test(await p.inputValue("#trkSel")),"this week's course TAB isn't offered first");
    await p.click('[data-trkact="start"]');await walk(p,250);await p.click('[data-trkact="finish"]');ok(Object.keys((await get("cprep")).done).length===1,"it wasn't ticked off");ok(((await get("tracks"))[0].pts[0]||[]).length===4,"height isn't kept for the GPX file");
    await p.evaluate(()=>{location.hash="#progress"});await p.clock.runFor(300);ok(/1 Training days done/i.test(await text("#kpis"))&&/Ranger prep wk 13/.test(await text("#tabLog")),"it isn't on the Progress screen: "+await text("#kpis"))},geo);
  // A tier test is timed with its stops.
  await app("pausing a test",{goal:"general",tier:tier("foundation","2026-12-07")},"#track",async(p,text,get,ok)=>{await p.selectOption("#trkSel","tiertest:foundation");await p.click('[data-trkact="start"]');await walk(p,30);await p.click('[data-trkact="pause"]');await p.clock.fastForward(1800000);await p.click('[data-trkact="resume"]');await walk(p,5);await p.click('[data-trkact="finish"]');
    const r=(await get("tier")).tests.foundation;ok(r&&r.min>=65,"the pause was left out of a test: "+(r&&r.min))},geo);
  // Once the course date has passed, Bergen asks how it went, keeps the log and lets the same course be planned again.
  await app("after the course",{goal:"selection",exp:3,sel:"2026-11-02",tier:tier("hills","2026-06-01"),done:{"spp2:1:A:1":1},tablog:{"spp2:1:tab1":{mi:"10",kg:"20",time:"2:30",date:"2026-09-08"}}},"#today",async(p,text,get,ok)=>{ok(/How did Selection go/.test(await text("#postCard")),"it doesn't ask how the course went");
    await p.click('[data-post="fail"]');await p.click('[data-post="fail"]');const f=await get("freetabs"),x=await get("past");ok(!await get("sel")&&!Object.keys(await get("done")).length,"the old plan wasn't cleared");ok(f.length===1&&/Hills SPP 2/.test(f[0].what)&&x.days.includes("2026-09-08"),"the log was lost");ok(/next goal/i.test(await text("#postCard")),"nothing offers the next goal")});
  await app("tier finished",{goal:"general",tier:tier("foundation","2026-11-02")},"#today",async(p,text,get,ok)=>{ok(/all weeks done/i.test(await text("#todayHero"))&&!/week 6 of 6/.test(await text("#todayHero")),"a finished tier still shows its last week");await p.click('[data-post="repeat"]');ok(/week 5 of 6/.test(await text("#todayHero")),"repeating the last weeks didn't work")});
  // Nobody who skips set-up is handed the UKSF plan as if it were theirs.
  await app("no set-up",{},"#today",async(p,text,get,ok)=>{ok(!/BACs|TAB 1/.test(await text("#v-today")),"Today shows a UKSF week");ok(/Choose your course/.test(await text("#todayNext")),"nothing leads to set-up");await p.evaluate(()=>{location.hash="#plan"});await p.clock.runFor(300);ok(await text("#planUnset"),"the Plan tab doesn't say it's an example")});
  await app("past date in set-up",{goal:"ranger",cprep:{c:"ranger",date:"",done:{},wk:1}},"#settings",async(p,text,get,ok)=>{await p.click("#v-settings [data-onboard]");for(let i=0;i<2;i++)await p.click('#obSheet .obnav [data-ob="next"]');await p.fill("#obCp","2025-02-08");await p.click('#obSheet .obnav [data-ob="next"]');ok(/has passed/.test(await text("#obSheet")),"a date in the past was accepted")});
  await app("route search",{goal:"general",tier:tier("foundation","2027-01-11")},"#routes",async(p,text,get,ok)=>{await p.fill("#routeQ","tryfan");ok(await p.evaluate(()=>document.querySelectorAll("#routeList .route").length)===1,"searching for a summit didn't find its route");await p.evaluate(()=>{location.hash="#route-fan-dance"});await p.clock.runFor(300);ok(await p.evaluate(()=>document.querySelector("#route-fan-dance .rbody").open),"a link to a route doesn't open it")});
  // Every course adapts to missed TABs, and any week can be changed.
  errs.push(...await adapt.screens(b,devices["iPhone 13"],base));
  await b.close();srv.close();
  if(errs.length){console.error("\n"+errs.join("\n"));process.exit(1)}
  console.log(`\nAll ${views.length} screens opened with no script errors.`)
})().catch(e=>{console.error(e);process.exit(1)});
