/* ================= battery screen for the TAB recorder =================
   A web app stops getting GPS when the phone locks, so the screen has to stay on for a whole TAB. This screen makes that as cheap as it can be:
   nearly every pixel is black, and words and numbers are only redrawn when they change. Recording, route following and spoken updates carry on underneath.
   It opens by itself after 30 seconds without a touch on the recorder (3 minutes on other screens), and two taps close it, so a brush in a pocket can't finish a TAB. */
const SV_IDLE=30000,SV_IDLE_OTHER=180000;
let svAuto=store.get("saver",true),svTouch=Date.now(),svArm=0,svFrom=null;
const svOn=()=>document.documentElement.classList.contains("sv-on");
["pointerdown","keydown","scroll"].forEach(e=>document.addEventListener(e,()=>{svTouch=Date.now()},{capture:true,passive:true}));
window.addEventListener("hashchange",()=>{svTouch=Date.now()});
function svOpen(){if(!trk||!trk.running||svOn())return;let o=$("#sv");
  if(!o){o=document.createElement("div");o.id="sv";o.setAttribute("data-nounit","");
    o.innerHTML=`<div class="sv-in"><p class="sv-warn" role="alert"></p><b class="sv-time"></b><small>Hours and minutes</small><div class="sv-row"><div><b data-sv="d"></b><small data-sv="dl"></small></div><div><b data-sv="p"></b><small data-sv="pl"></small></div></div><p data-sv="t"></p><div class="sv-nav"><small data-sv="n"></small><div class="sv-row"><div><b data-sv="nd"></b><small data-sv="ndl"></small></div><div><b data-sv="nb"></b><small>Grid bearing</small></div></div></div></div><p class="sv-gps" data-sv="g"></p><button type="button" class="sv-btn"></button>`;
    document.body.append(o);o.querySelector("button").addEventListener("click",svTap)}
  svFrom=document.activeElement;svArm=0;document.documentElement.classList.add("sv-on");svPaint();o.querySelector("button").focus({preventScroll:true})}
function svClose(){if(!svOn())return;document.documentElement.classList.remove("sv-on");svTouch=Date.now();if(svFrom&&svFrom.isConnected&&svFrom.focus)svFrom.focus({preventScroll:true});svFrom=null;trkPaint=0;trkShow()}
function svTap(){if(Date.now()-svArm<4000){svClose();return}svArm=Date.now();svPaint();setTimeout(()=>{if(svOn())svPaint()},4100)}
/* The most urgent thing to know, or nothing */
function svWarning(){const st=trk.nav,o=ebOut(),now=Date.now(),quiet=Math.floor((now-(trkFixAt||trkWatchAt||now))/60000);
  if(st&&st.off)return `Off route by ${nvD(st.d)}. The route is on grid bearing ${deg3(gBrg(st.p,st.q))}. Stop and check your map.`;
  if(o&&!o.down&&now>o.back)return `You're past your return time. Tell ${ebWho(o)} you're OK.`;
  if(trkMsg)return trkMsg;
  if(quiet>=1)return `No GPS for ${quiet} min. Open the recorder and check you have a clear view of the sky.`;
  if(wakeFail)return WAKE_MSG;
  const mi=trk.dist/M_PER_MI;if(trk.cut&&mi>.25&&trkElapsed()/60000/mi>trk.cut)return "Slower than your cut-off pace.";
  return ""}
function svPaint(){if(!trk||!trk.running){svClose();return}const o=$("#sv");if(!o)return;
  const put=(e,x)=>{if(e.textContent!==x)e.textContent=x},set=(k,x)=>put(o.querySelector(`[data-sv="${k}"]`),x);
  const el=trkElapsed(),m=Math.floor(el/60000),mi=trk.dist/M_PER_MI,avg=mi>.05?el/60000/mi:null,tg=trk.target;
  put(o.querySelector(".sv-time"),`${Math.floor(m/60)}:${p2(m%60)}`);set("d",uD(mi,2));set("dl",isKm()?"Km":"Miles");set("p",avg?uClock(uPace(avg)):"–");set("pl",`Average ${uPer()}`);
  const diff=tg&&tg.pace&&mi>.1?mi*tg.pace-el/60000:null;set("t",diff==null?"":Math.abs(diff)<1?"On target pace":`${Math.floor(Math.abs(diff))} min ${diff>0?"ahead of":"behind"} target pace`);
  const r=nvGet(),st=trk.nav,go=r&&st&&st.k<r.cps.length&&st.p,c=go?r.cps[st.k]:null,away=go&&(!st.on||st.off);o.querySelector(".sv-nav").hidden=!r||!st;
  if(r&&st){o.querySelector(".sv-nav .sv-row").hidden=!go;set("n",go?`Next: ${c.n}`:st.k>=r.cps.length?"Route finished":"Waiting for GPS to guide you");if(go){set("nd",nvD(away?gDist(st.p,[c.E,c.N]):Math.max(0,c.s-st.s)));set("ndl",away?"Straight line":"Along the route");set("nb",deg3(gBrg(st.p,[c.E,c.N])))}}
  const w=svWarning(),we=o.querySelector(".sv-warn");put(we,w);we.hidden=!w;
  set("g",trk.acc==null?"Waiting for GPS":`Recording · GPS ±${Math.round(trk.acc)} m`);
  put(o.querySelector("button"),Date.now()-svArm<4000?"Tap again to open":"Tap twice to open");
  /* a small shift every minute, so the same pixels aren't lit for a whole day */
  const t=`translate(${m%5*3-6}px,${Math.floor(m/5)%5*4-8}px)`,i=o.querySelector(".sv-in");if(i.style.transform!==t)i.style.transform=t}
/* Checked once a second by the recorder's clock. The Emergency screen, open windows and half-typed boxes are never covered. */
function svIdle(){if(!svAuto||svOn()||document.hidden||!trk||!trk.running)return;const on=!$("#v-track").hidden,a=document.activeElement;
  if(Date.now()-svTouch<(on?SV_IDLE:SV_IDLE_OTHER))return;
  if(!$("#v-sos").hidden||ob||tourI>=0||dlgOpen()||!$("#moreMenu").hidden||a&&/^(INPUT|TEXTAREA)$/.test(a.tagName)&&!/^(checkbox|radio|button)$/.test(a.type))return;
  svOpen()}
const SV_TIPS=`<details><summary class="sum">Make your battery last on the hill</summary><ul class="tlist">
  <li><b>Don't lock the phone.</b> Phones stop GPS for web apps when the screen locks. Leave Bergen open and let the battery screen take over.</li>
  <li><b>Turn the brightness down</b> as low as you can read. Bergen can't do this for you, and it makes a big difference.</li>
  <li><b>Weak signal drains the phone</b>, because it keeps searching for a mast. GPS still works in Airplane Mode, but nobody can reach you: turn it off to call for help or send a message.</li>
  <li><b>Close other apps</b> that use GPS or play video.</li>
  <li><b>Keep the phone warm</b>, in an inside pocket. Cold batteries fade fast.</li>
  <li><b>Carry a power bank and cable</b> on any hill day, and don't rely on the phone to navigate: take a map and compass.</li></ul></details>`;
