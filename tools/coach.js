/* ================= who can open your week: a locked link for each person =================
   A link holds your week, encrypted with a code made for one person, so a forwarded link is no use without the code.
   There's no server, so a link can't be recalled. Two things limit it instead: each card carries an end date that Bergen checks,
   and removing someone stops new links being made for them. */
const SQ_DAYS=14,SQ_ABC="23456789ABCDEFGHJKMNPQRSTUVWXYZ";
const sqRnd=n=>{let o="";while(o.length<n)crypto.getRandomValues(new Uint8Array(n*2)).forEach(b=>{if(b<248&&o.length<n)o+=SQ_ABC[b%31]});return o};
const sqNorm=c=>String(c||"").toUpperCase().replace(/[^0-9A-Z]/g,""),sqShow=c=>c.slice(0,5)+"-"+c.slice(5);
const u64=u=>b64(u).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,""),un64=s=>unb64(s.replace(/-/g,"+").replace(/_/g,"/"));
const sqTo=()=>store.get("sqTo",[]);
let sqLinks={},sqLock=null,sqAdd="",sqSeen=null;
async function sqSeal(p){const c={...myCard(),exp:isoLocal(addD(today(),SQ_DAYS))},js=JSON.stringify(c),had=sqLinks[p.id];if(had&&had.js===js)return had.url;
  const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12)),k=await bkKey(p.code,salt),ct=new Uint8Array(await crypto.subtle.encrypt({name:"AES-GCM",iv},k,new TextEncoder().encode(js)));
  const all=new Uint8Array(28+ct.length);all.set(salt);all.set(iv,16);all.set(ct,28);
  const url=`${location.origin}${location.pathname}#lock=${p.id}.${u64(all)}`;sqLinks[p.id]={js,url};return url}
/* Made ahead of the tap: phones only open the share sheet straight after one. */
function sqPrep(){if(crypto.subtle)sqTo().forEach(p=>sqSeal(p).catch(()=>{}))}
async function sqOpen(l,code){const u=un64(l.data),k=await bkKey(code,u.slice(0,16));
  return cleanCard(JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:"AES-GCM",iv:u.slice(16,28)},k,u.slice(28)))))}
async function sqTry(code,saved){const l=sqLock;if(!l)return;let c=null;
  try{c=await sqOpen(l,code)}catch(e){sqMsg=saved?"The code for this person has changed. Ask them for the new one.":"That code doesn't open this link. Check it with the person who sent it.";renderSquad();return}
  if(sqLock!==l)return;const ks=store.get("sqKeys",{});ks[l.id]=code;store.set("sqKeys",ks);sqLock=null;
  if(c&&c.exp&&c.exp<isoLocal(today())){sqIn=null;sqMsg=`This link from ${c.n} ran out on ${fmtD(parseD(c.exp))}. Ask them for a new one.`}else{sqIn=c;sqMsg=c?"":"That link didn't open. Ask them to send it again."}renderSquad()}
function sqLockHTML(){return sqLock?`<div class="card sqin"><div class="ch"><h3>This week is locked</h3></div><p>Enter the code you were given by the person who sent it. Bergen remembers it, so their next link opens straight away.</p>
  <div class="field" style="max-width:260px"><label for="sqCode">Code</label><input type="text" id="sqCode" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="XXXXX-XXXXX" maxlength="14"></div>
  <div class="ci-acts"><button class="btn solid" data-sq="unlock">Open</button><button class="btn" data-sq="drop">Dismiss</button></div></div>`:""}
function sqPeopleHTML(){const L=sqTo();return `<div class="card" id="sqPeople"><div class="ch"><h3>Who can open your week</h3><span class="muted mono">${L.length?`${L.length} ${L.length===1?"person":"people"}`:"no one yet"}</span></div>
  ${L.length?"":`<p class="muted" style="font-size:var(--t3)">Add your coach, a mate or a group. Each gets their own code, and a link only opens with the code it was made for.</p>`}
  ${L.map(p=>`<div class="sqp"><b>${esc(p.n)}</b>${sqSeen===p.id?`<span class="mono sqcode">${sqShow(p.code)}</span>`:""}
    <div class="ci-acts"><button class="btn solid" data-sqsend="${p.id}">Send link</button><button class="btn" data-sqcopy="${p.id}">Copy link</button><button class="btn" data-sqshow="${p.id}" aria-expanded="${sqSeen===p.id}">${sqSeen===p.id?"Hide code":"Show code"}</button><button class="btn" data-sqrm="${p.id}">Remove</button></div></div>`).join("")}
  <div class="calrow"><div class="field"><label for="sqNew">Name of a person or group</label><input type="text" id="sqNew" maxlength="30" autocomplete="off" value="${esc(sqAdd)}"></div><button class="btn${L.length?"":" solid"}" data-sq="add">Add</button></div>
  <p class="muted" id="sqMsg" role="status" style="font-size:var(--t3)">${esc(sqMsg)}</p>
  <p class="muted" style="font-size:var(--t2)">Tell them the code yourself, or send it in a different app from the link. They enter it once. Each link stops opening in Bergen after ${SQ_DAYS} days. Removing someone means no new links for them, but a link they already have opens until it runs out.</p></div>`}
async function sqSend(id,mode){const p=sqTo().find(x=>x.id===id);if(!p)return;
  if(!crypto.subtle){sqMsg="This browser can't lock links. Open Bergen from its web address.";renderSquad();return}
  const url=await sqSeal(p),nm=myCard().n,txt=`${nm?nm+"'s":"My"} training week on Bergen. It's locked: open it with the code I gave you.`;
  if(mode==="send"&&navigator.share){try{await navigator.share({title:"My week on Bergen",text:txt,url});sqMsg=`Sent. ${p.n} needs the code to open it.`;renderSquad();return}catch(e){if(e&&e.name==="AbortError")return}}
  try{await navigator.clipboard.writeText(`${txt}\n${url}`);sqMsg=`Copied. Paste it into a message to ${p.n}. They need the code to open it.`}catch(e){sqMsg="Copy was blocked here. Long-press to copy this link: "+url}renderSquad()}
document.addEventListener("click",ev=>{const t=ev.target,b=k=>{const e=t.closest(`[data-${k}]`);return e&&e.dataset[k]};let id;
  if(id=b("sqsend"))return void sqSend(id,"send");if(id=b("sqcopy"))return void sqSend(id,"copy");
  if(id=b("sqshow")){sqSeen=sqSeen===id?null:id;renderSquad();return}
  if(id=b("sqrm")){const p=sqTo().find(x=>x.id===id);if(!armed("sq"+id)){t.closest("button").textContent="Tap again to remove";return}
    store.set("sqTo",sqTo().filter(x=>x.id!==id));delete sqLinks[id];sqMsg=`${p.n} is removed. Any link they already have stops opening within ${SQ_DAYS} days.`;renderSquad();return}
  const a=b("sq");
  if(a==="add"){const n=sqAdd.trim();if(!n){sqMsg="Enter a name first.";renderSquad();return}
    const p={id:sqRnd(8),n,code:sqRnd(10),d:isoLocal(today())};store.set("sqTo",[...sqTo(),p]);sqAdd="";sqSeen=p.id;sqMsg=`Added ${n}. Give them the code, then send the link.`;renderSquad()}
  if(a==="unlock"){const c=sqNorm($("#sqCode").value);if(c.length!==10){sqMsg="The code is 10 letters and numbers.";renderSquad();return}sqTry(c,false)}});
document.addEventListener("input",ev=>{if(ev.target.id==="sqNew")sqAdd=ev.target.value});
