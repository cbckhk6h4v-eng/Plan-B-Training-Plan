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
  // Every course adapts to missed TABs, and any week can be changed.
  errs.push(...await adapt.screens(b,devices["iPhone 13"],base));
  await b.close();srv.close();
  if(errs.length){console.error("\n"+errs.join("\n"));process.exit(1)}
  console.log(`\nAll ${views.length} screens opened with no script errors.`)
})().catch(e=>{console.error(e);process.exit(1)});
