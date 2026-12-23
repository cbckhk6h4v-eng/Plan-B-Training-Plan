/* ================= miles or kilometres =================
   Everything is stored and calculated in miles and minutes per mile. The unit you choose only changes what is shown and typed.
   - Words: a watcher converts every distance and pace in the page's text as it is drawn, so plan text can be written in either unit.
   - Numbers on their own (stat tiles, table cells, chart points) are converted where they are drawn, with uD, uPace and uClock.
   - Fields marked data-u="mi" or data-u="pace" are read with uVal, which turns what was typed back into miles.
   Add data-nounit to anything that must stay as written, such as navigation drills on the 1 km grid. */
const M2K=1.609344;
let UNIT=store.get("units","mi")==="km"?"km":"mi";
const isKm=()=>UNIT==="km",uName=()=>isKm()?"km":"miles",uPer=()=>isKm()?"min/km":"min/mile";
const uMi=mi=>isKm()?mi*M2K:+mi,uD=(mi,dp=1)=>uMi(mi).toFixed(dp),uPace=p=>isKm()?p/M2K:p;
const uClock=min=>{const s=Math.max(0,Math.round(min*60));return `${Math.floor(s/60)}:${String(s%60).padStart(2,"0")}`};
const uPlan=mi=>isKm()?uConv(String(mi),true):String(mi);
const uIn=mi=>mi===""||mi==null||!isFinite(mi)?"":String(+uMi(+mi).toFixed(2));
const uOut=v=>v===""||!isFinite(v)||!isKm()?v:String(+(v/M2K).toFixed(4));
const uMin=x=>{const m=/^\s*(\d{1,2})(?:[:.](\d{1,2}))?\s*$/.exec(x==null?"":x);return m?+m[1]+(+(m[2]||0))/60:null};
const uPaceIn=p=>{const v=uMin(p);return isKm()&&v!=null?uClock(v/M2K):p},uPaceOut=p=>{const v=uMin(p);return isKm()&&v!=null?uClock(v*M2K):p};
const uVal=t=>t.dataset.u==="mi"?uOut(t.value):t.dataset.u==="pace"?uPaceOut(t.value):t.value;

/* TAB is short for Tactical Advance to Battle, so it is always written in capitals. Logs saved before Dec 2026 have "Tab" in their labels; this fixes them on screen without touching the saved data. */
const capTab=s=>String(s??"").replace(/\btabbing\b/gi,"TAB'ing").replace(/\btabbed\b/gi,"TAB'd").replace(/\btab(?=s?\b)/gi,"TAB");

/* "8 miles" and "12.8 km" are the same published march, so 8 miles is shown as 12.8, not 12.9. Whole numbers stay tidy; recorded distances (two decimals) stay exact. */
function uConv(txt,toKm){const n=+String(txt).replace(/,/g,""),dp=(/\.(\d+)/.exec(txt)||["",""])[1].length,v=toKm?(n===8&&dp<2?12.8:n*M2K):n/M2K;
  if(dp>=2)return v.toFixed(2);if(!dp&&v>=30)return Math.round(v).toLocaleString("en-GB");
  return v>=2&&Math.abs(v-Math.round(v))<.1?String(Math.round(v)):v.toFixed(1).replace(/\.0$/,"")}
const U_N="(\\d[\\d,]*(?:\\.\\d+)?)",U_P="(\\d{1,2}(?::\\d\\d|\\.\\d+)?)",uRe=(s,f="g")=>new RegExp(s,f);
const uPc=(p,toKm)=>{const [m,s]=p.split(":"),v=s==null?+p:+m+s/60;return uClock(toKm?v/M2K:v*M2K)};
const uIsReps=(s,i)=>/×\s*$/.test(s.slice(0,i)); /* "5 × 1 km" is a track session, and stays metric */
const U_NOUN="(?= (?:(?:hill|pace|assurance|entry|bergen|loaded) )?(?:march|navigation|rehearsal|day|test|tab|TAB|walk|run|best effort)\\b)";
const UKM=[
 [uRe(`${U_N} (?:mi|miles?) \\((?:about )?${U_N} km\\)`),(m,a,b)=>`${b} km`],
 [uRe(`${U_N} km \\((?:about )?${U_N} (?:mi|miles?)\\)`),(m,a)=>`${a} km`],
 [uRe(`${U_P}\\s?[–-]\\s?${U_P} min/mile`),(m,a,b)=>`${uPc(a,1)}–${uPc(b,1)} min/km`],
 [uRe(`${U_P} min/mile`),(m,a)=>`${uPc(a,1)} min/km`],
 [uRe(`${U_P} minutes a mile`),(m,a)=>`${uPc(a,1)} a km`],
 [uRe(`${U_N} kg-miles`),(m,a)=>`${Math.round(a.replace(/,/g,"")*M2K).toLocaleString("en-GB")} kg-km`],
 [uRe(`${U_N}\\s?[–-]\\s?${U_N} (?:mi|miles)\\b`),(m,a,b)=>`${uConv(a,1)}–${uConv(b,1)} km`],
 [uRe("miles (\\d+) and (\\d+)"),(m,a,b)=>`${uConv(a,1)} km and ${uConv(b,1)} km`],
 /* the 9-mile speed march and 30-mile march are the names of commando tests */
 [uRe(`${U_N}-mile\\b`),(m,a,i,s)=>/^(9-mile speed|30-mile) march/.test(s.slice(i))?m:`${uConv(a,1)} km`],
 [uRe(`${U_N} (loaded )?(?:mi|miles?)\\b`),(m,a,l)=>`${uConv(a,1)} ${l||""}km`],
 [uRe(`${U_N} mph\\b`),(m,a)=>`${Math.round(a*M2K)} km/h`],
 [/\bmin\/mile\b/g,"min/km"],[/\bkg-miles\b/g,"kg-km"],[/\b([Ll])oaded miles\b/g,"$1oaded km"],[/^(\s*)Miles?\b/,"$1Km"],[/\bmile splits\b/g,"km splits"],
 [/\b([Ee]ach|[Ee]very|[Aa]|[Ll]ast|[Ff]irst|[Pp]er|[Tt]he|and) miles?\b/g,"$1 km"]];
const UMI=[
 [uRe(`${U_N} (mi|miles?) \\((?:about )?${U_N} km\\)`),(m,a,w)=>`${a} ${w}`],
 [uRe(`${U_N} km \\((?:about )?${U_N} (?:mi|miles?)\\)`),(m,a,b)=>`${b} miles`],
 [uRe(`${U_P} min/km`),(m,a)=>`${uPc(a,0)} min/mile`],
 [uRe(`${U_N}\\s?[–-]\\s?${U_N} km/h`),(m,a,b)=>`${uConv(a,0)}–${uConv(b,0)} mph`],
 [uRe(`${U_N} km/h`),(m,a)=>`${uConv(a,0)} mph`],
 [uRe(`${U_N}\\s?[–-]\\s?${U_N} km\\b`),(m,a,b)=>`${uConv(a,0)}–${uConv(b,0)} miles`],
 [uRe(`${U_N} km\\b${U_NOUN}`),(m,a,i,s)=>uIsReps(s,i)?m:`${uConv(a,0)}-mile`],
 [uRe(`${U_N} km\\b(?! (?:National )?[Gg]rid| squares)`),(m,a,i,s)=>{if(uIsReps(s,i))return m;const v=uConv(a,0);return `${v} mile${v==="1"?"":"s"}`}],
 [/(\d+\.\d{3,}) (mi|miles)\b/g,(m,a,w)=>`${+(+a).toFixed(2)} ${w}`]];
function uText(s){if(s==null||!/mi|km|mph/i.test(s))return s;return (isKm()?UKM:UMI).reduce((t,[re,f])=>t.replace(re,f),String(s))}

/* What each text node or label said before it was converted, so changing the unit starts from the original words. */
const uSrc=new WeakMap(),uAttr=new WeakMap();
function uNode(n){const v=n.nodeValue,r=uSrc.get(n);if(!/mi|km|mph/i.test(v)||r&&r.out===v)return;
  const p=n.parentElement;if(!p||p.closest("[data-nounit],script,style,textarea"))return;
  const out=uText(v);if(out!==v){uSrc.set(n,{src:v,out});n.nodeValue=out}}
function uLabels(e){["aria-label","title"].forEach(a=>{const v=e.getAttribute(a);if(!v||e.closest("[data-nounit]"))return;const r=uAttr.get(e)||{};if(r[a]&&r[a].out===v)return;
  const out=uText(v);if(out!==v){r[a]={src:v,out};uAttr.set(e,r);e.setAttribute(a,out)}})}
function uWalk(root){if(root.nodeType===3){uNode(root);return}if(root.nodeType!==1)return;
  const w=document.createTreeWalker(root,4),L=[];while(w.nextNode())L.push(w.currentNode);L.forEach(uNode);
  uLabels(root);root.querySelectorAll("[aria-label],[title]").forEach(uLabels)}
function uRestore(){const w=document.createTreeWalker(document.body,4),L=[];while(w.nextNode())L.push(w.currentNode);
  L.forEach(n=>{const r=uSrc.get(n);if(r&&r.out===n.nodeValue)n.nodeValue=r.src;uSrc.delete(n)});
  document.querySelectorAll("[aria-label],[title]").forEach(e=>{const r=uAttr.get(e);if(r)Object.keys(r).forEach(a=>{if(e.getAttribute(a)===r[a].out)e.setAttribute(a,r[a].src)});uAttr.delete(e)})}
new MutationObserver(ms=>ms.forEach(m=>{if(m.type==="characterData")uNode(m.target);else m.addedNodes.forEach(uWalk)})).observe(document.body,{childList:true,characterData:true,subtree:true});
uWalk(document.body);
function setUnit(u){if(u===UNIT)return;uRestore();UNIT=u==="km"?"km":"mi";store.set("units",UNIT);store.set("voiceEvery",UNIT);
  renderAll();show();uWalk(document.body);if(ob)obRender()}
