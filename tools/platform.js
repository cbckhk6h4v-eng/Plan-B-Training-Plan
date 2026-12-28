/* ================= iPhone and Android: Back, top bar, sheets =================
   The look is in platform.html. Everything here works the same on both phones. */

/* iPhones only show a pressed state once something is listening for touches */
document.addEventListener("touchstart",()=>{},{passive:true});

/* ---------- Back ----------
   Each open pop-up adds one step to the phone's history, so Back (Android), a swipe from the edge (iPhone) and the browser's own
   button close it before they change the screen. Steps are numbered so the top bar knows if there's a screen to go back to. */
let hIdx=0,hLayers=0,hSkip=0;const hScroll={};
const MAIN=["today","plan","routes","track"],viewNow=()=>{const s=document.querySelector("main .view:not([hidden])");return s?s.id.slice(2):"today"};
/* pop-ups open now, top one last. First-time set-up counts one step per page, and its first page can't be backed out of. */
function hOpen(){const a=[];
  if(!$("#moreMenu").hidden)a.push(()=>setMore(false));
  for(const [id,shut] of [["setsOverlay",closeSets],["sumOverlay",sumClose],["deOverlay",deClose],["demoOverlay",closeDemo]]){const o=document.getElementById(id);if(o&&!o.hidden)a.push(shut)}
  if(ob){if(store.get("onboarded",0))a.push(obClose);for(let i=0;i<ob.step;i++)a.push(()=>{const b=document.querySelector('#obSheet [data-ob="back"]');if(b)b.click();else if(store.get("onboarded",0))obClose()})}
  if(tourI>=0)a.push(tourEnd);return a}
function hSync(){const n=hOpen().length;
  if(n>hLayers){while(hLayers<n){hLayers++;hIdx++;hScroll[hIdx]=scrollY;history.pushState({i:hIdx,ov:1},"")}}
  else if(n<hLayers){const d=hLayers-n;hLayers=n;
    /* closed by a button: take its step out again. Closed by a link: the new screen is already on top, so leave it to be skipped */
    if(history.state&&history.state.ov){hSkip++;history.go(-d)}else if(n)hLayers=0}}
let hTimer=0;const hSoon=()=>{clearTimeout(hTimer);hTimer=setTimeout(hSync)};
history.scrollRestoration="manual";
history.replaceState({i:0},"");
addEventListener("popstate",e=>{const s=e.state;
  if(!s||s.i==null){hIdx++;history.replaceState({i:hIdx},"");hLayers=0;return}   /* a new screen */
  const back=s.i<hIdx;hIdx=s.i;
  if(hSkip){hSkip--;return}
  const open=hOpen();
  if(back&&hLayers&&open.length){hLayers--;open.pop()();hSoon();return}
  if(s.ov&&!open.length&&back)history.back()});   /* a step left behind by a pop-up that has gone */
new MutationObserver(hSoon).observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:["hidden"]});
if(document.documentElement.dataset.os==="android")$("#backBtn use").setAttribute("href","#i-back-a");
$("#backBtn").addEventListener("click",()=>{if(!hIdx){location.hash="#today";return}
  const at=location.hash;history.back();setTimeout(()=>{if(location.hash===at&&viewNow()!=="today")location.hash="#today"},500)});

/* ---------- top bar ---------- */
let barRaf=0;
function barDraw(){barRaf=0;const v=viewNow(),h=document.querySelector(`#v-${v} h2`),d=document.documentElement,bar=document.querySelector("header.top");
  d.classList.toggle("on-today",v==="today");
  $("#backBtn").hidden=innerWidth>900||MAIN.includes(HUB[v]||v);
  const past=innerWidth<=900&&!!h&&scrollY>20&&(!h.getClientRects().length||h.getBoundingClientRect().bottom<bar.getBoundingClientRect().bottom);
  if(past)$("#barTitle").textContent=TITLES[v]||h.textContent;d.classList.toggle("barred",past)}
const barSoon=()=>{if(!barRaf)barRaf=requestAnimationFrame(barDraw)};
addEventListener("scroll",()=>{hScroll[hIdx]=scrollY;barSoon()},{passive:true});addEventListener("resize",()=>{barSoon();leadFold()});
/* going back returns you to where you were on the screen */
addEventListener("hashchange",()=>{const y=history.state&&hScroll[history.state.i];
  requestAnimationFrame(()=>{leadFold();if(y&&tourI<0)scrollTo(0,y);barDraw()})});   /* after show() has changed the screen, before it's painted */

/* ---------- photo headings: long introductions fold on a phone ----------
   Safety wording never folds: KEEP finds the sentence it starts from, and that part always shows. The recorder's
   lock-screen warning isn't here because it's repeated in full under its Start button. */
const KEEP={back:/Bergen can't alert/,recovery:/This is general guidance/,rehab:/It's general guidance/,women:/It's general guidance/,kit:/These are suggestions/,tips:/If your unit/};
document.querySelectorAll(".banner").forEach(b=>{const p=b.querySelector("p");if(!p||b.closest("#v-sos"))return;const v=b.closest(".view").id.slice(2);p.classList.add("lead");
  const at=KEEP[v]?p.textContent.search(KEEP[v]):-1;
  if(at>0&&!p.children.length){const k=document.createElement("p");k.className="keep";k.textContent=p.textContent.slice(at);p.textContent=p.textContent.slice(0,at).trim();p.after(k)}
  p.id=p.id||"lead-"+v;const m=document.createElement("button");m.type="button";m.className="lead-more";m.hidden=true;m.setAttribute("aria-controls",p.id);p.after(m);
  m.addEventListener("click",()=>{b.dataset.open=b.dataset.open?"":"1";leadFold()})});
function leadFold(){const b=document.querySelector(`#v-${viewNow()} .banner`),p=b&&b.querySelector(".lead"),m=b&&b.querySelector(".lead-more");if(!p||!m)return;
  p.classList.add("fold");const long=innerWidth<=900&&p.scrollHeight>p.clientHeight+2,open=!!b.dataset.open;
  p.classList.toggle("fold",long&&!open);m.hidden=!long;m.textContent=open?"Show less":"Read more";m.setAttribute("aria-expanded",open)}

/* ---------- sheets: pull down to close ---------- */
(function(){let y0=null,sh=null,dy=0;const off=()=>{if(sh){sh.style.transform="";sh.style.transition=""}y0=null;sh=null;dy=0};
  document.addEventListener("touchstart",e=>{const o=e.target.closest(".overlay"),s=o&&o.firstElementChild;if(!s||innerWidth>900||e.touches.length>1||s.matches(".ob,#deSheet")||s.scrollTop>0||e.target.closest("input,select,textarea,video,.leaflet-container"))return;y0=e.touches[0].clientY;sh=s},{passive:true});
  document.addEventListener("touchmove",e=>{if(!sh)return;dy=e.touches[0].clientY-y0;if(dy<0||sh.scrollTop>0){off();return}sh.style.transition="none";sh.style.transform=`translateY(${dy}px)`},{passive:true});
  document.addEventListener("touchend",()=>{if(!sh)return;const go=dy>110;off();if(go){const a=hOpen();if(a.length)a.pop()()}},{passive:true});
  document.addEventListener("touchcancel",off,{passive:true})})();

/* the phone's text size can change while Bergen is in the background */
document.addEventListener("visibilitychange",()=>{if(!document.hidden)bergenText(store.get("textSize",100))});
if(document.fonts&&document.fonts.ready)document.fonts.ready.then(leadFold);
setTimeout(()=>{leadFold();barDraw()});
