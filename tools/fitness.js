/* ================= Army fitness scores for Foundation and Intermediate =================
   Built from the Army's "Fit to Fight" posters: Role Fitness Test (Entry), Role Fitness Test (Basic Training),
   Soldier Conditioning Review and Role Fitness Test (Soldier). The posters give the job-task standards but no pass marks for the
   gym tests, so those come from Army Jobs role pages and, where the Army publishes nothing, from the sources named on each test.
   Every test has three steps in a tier and scores a point per step. Results are kept in S.fit as {test:[{d:date,v:value}]}, newest last,
   and tests used by both tiers share their results. The scores never block moving up a tier: the tab test does that. */
S.fit=store.get("fit",{});KEYS.push("fit");
const FIT_SRC={
 poster:["Army: Fit to Fight posters (2019)","https://www.army.mod.uk/media/8240/fit-to-fight-the-new-role-fitness-test-e.pdf"],
 inf:["Army Jobs: Infantry Soldier","https://jobs.army.mod.uk/roles/infantry/infantry-soldier"],
 re:["Army Jobs: Logistic Specialist, Royal Engineers","https://jobs.army.mod.uk/roles/royal-engineers/logistic-specialist-royal-engineers/"],
 rlc:["Army Jobs: Driver, Royal Logistic Corps","https://jobs.army.mod.uk/roles/royal-logistic-corps/driver"],
 para:["Army Jobs: Paratrooper","https://jobs.army.mod.uk/roles/infantry/paratrooper"],
 bt:["ATHLETE35: basic training tests (2026)","https://athlete35.com/articles/british-army-basic-training-fitness-tests-understanding-rfte-rftbt1-and-rftbt2"],
 study:["European Journal of Sport Science, 2025","https://pmc.ncbi.nlm.nih.gov/articles/PMC11680188/"],
 sca:["Soldier magazine, 2025","https://soldier.army.mod.uk/issues/april-2025/soldier-life/phys-overhaul"]};
const FIT_KIND={official:"Published pass mark",unofficial:"Unofficial pass mark",avg:"No pass mark"};
/* type: time (stored in minutes), num, or task (stored as the step reached, 0 to 3). low: a smaller number is better. */
const FIT_T={
 run:{n:"2 km run",type:"time",low:1,min:5,max:30,label:"Time (m:ss)",how:"Warm up with an easy 800 m, then a flat, measured 2 km as fast as you can."},
 throw:{n:"Seated medicine ball throw",type:"num",min:1,max:12,step:.05,unit:"m",label:"Best throw (m)",how:"4 kg ball. Sit with your back and shoulders against a wall and legs straight, and push it from your chest. Best of three."},
 pull:{n:"Mid-thigh pull",type:"num",min:10,max:400,step:1,unit:"kg",label:"Best pull (kg)",how:"Pull as hard as you can for 5 seconds on a fixed bar at mid-thigh height. Best of two. It needs the test machine: without one, leave it blank and train the trap bar deadlift. There's no published way to convert one to the other."},
 broad:{n:"Broad jump",type:"num",min:.5,max:4,step:.05,unit:"m",label:"Best jump (m)",how:"Jump forward from standing, two feet to two feet. Measure to the back of your heels. Best of two."},
 hex:{n:"Hex bar deadlift",type:"num",min:20,max:400,step:1,unit:"kg",label:"One-rep max (kg)",how:"Lift a weight you can manage for 3 to 10 clean reps and estimate your max: weight × (1 + reps ÷ 30). Stop when your back starts to round."},
 shuttle:{n:"100 m shuttle sprints",type:"num",low:1,min:12,max:60,step:.1,unit:"s",label:"Time (seconds)",how:"Sprint 20 m five times without stopping, touching the line at each turn: 100 m in all."},
 pullups:{n:"Pull-ups",type:"num",min:0,max:60,step:1,unit:"",label:"Reps",how:"Overhand grip, from a dead hang to chin over the bar each time. No swinging."},
 march:{n:"Loaded march",type:"task",how:"4 km in 50 minutes, then drop the weight and do 2 km in 15 minutes."},
 cans:{n:"Water can carry",type:"task",how:"One can or dumbbell in each hand for 240 m in 4 minutes. You can put them down to rest."},
 casevac:{n:"Vehicle casualty lift",type:"task",how:"Lift the weight from a squat, stand tall with straight arms and hold for 3 seconds."},
 drag:{n:"Casualty drag",type:"task",how:"Drag the bag backwards over 20 m in 35 seconds. Grass or a gym sled strap is fine for training."},
 lift:{n:"Repeated lift and carry",type:"task",how:"Pick up a bag, carry it 30 m, put it down and walk back. 20 times in 14 minutes."},
 fire:{n:"Fire and movement",type:"task",how:"7.5 m sprints on a partner's call, dropping to the ground after each one. Then crawl 15 m and sprint 15 m in 55 seconds."}};
/* k: where the pass mark comes from. pass: the required mark in words. s: the three steps as [target, label]. */
const FIT={
 foundation:{aim:"Role Fitness Test (Entry): the three tests you take to join the Army. Step 3 is the infantry pass mark.",groups:[
  {n:"Role Fitness Test (Entry)",src:["inf","re","rlc","para","poster"],tests:[
   {id:"run",k:"official",pass:"10:15 for infantry, 8:25 for the Parachute Regiment, 11:00 for Royal Engineers logistics and 11:30 for RLC drivers.",s:[[11.5,"RLC driver"],[11,"RE logistics"],[10.25,"Infantry"]]},
   {id:"throw",k:"official",pass:"3.1 m for infantry, 2.7 m for Reserve infantry and RLC drivers, 3 m for Royal Engineers logistics.",s:[[2.7,"RLC driver"],[3,"RE logistics"],[3.1,"Infantry"]]},
   {id:"pull",k:"official",pass:"76 kg for infantry, 50 kg for Reserve infantry, Royal Engineers logistics and RLC drivers.",s:[[50,"Support roles"],[63,"Halfway"],[76,"Infantry"]]}]}]},
 intermediate:{aim:"From the end of basic training to a trained soldier. Step 3 is the basic training march, the average trained soldier in the gym tests, and the infantry standard in the job tasks.",groups:[
  {n:"Role Fitness Test (Basic Training)",src:["poster","bt","inf"],note:"The Army publishes the infantry march but not the pull, throw or run marks for this test. The marks here for the pull, throw and run are from a coaching site, so check them with your recruiter or training team.",tests:[
   {id:"march",k:"official",pass:"4 km with 20 kg in 50 minutes, then 2 km with 15 kg in 15 minutes (infantry and Royal Armoured Corps).",s:[["12, then 8 kg","Start"],["16, then 12 kg","Build"],["20, then 15 kg","Pass mark"]]},
   {id:"pull",k:"unofficial",pass:"84 kg reported for the end of basic training, up from 76 kg at entry.",s:[[76,"Infantry entry"],[80,"Halfway"],[84,"Basic training"]]}]},
  {n:"Soldier Conditioning Review",src:["study","bt","poster","sca"],note:"This was scored to show strengths and weaknesses, with no pass or fail, and its scoring table isn't public. Step 3 is the average of 248 trained soldiers outside close combat roles in a 2025 study, rounded. From April 2025 the Army began replacing it with the Soldier Conditioning Assessment: a 2 km run, hex bar deadlift, press-ups and pull-ups.",tests:[
   {id:"run",k:"unofficial",pass:"9:45 reported for infantry at the end of basic training. Trained soldiers averaged 8:34.",s:[[9.75,"Basic training"],[9+1/6,"Halfway"],[8+35/60,"Soldier average"]]},
   {id:"throw",k:"unofficial",pass:"3.2 m reported for the end of basic training. Trained soldiers averaged 4.47 m.",s:[[3.2,"Basic training"],[3.8,"Halfway"],[4.45,"Soldier average"]]},
   {id:"broad",k:"avg",pass:"None. Trained soldiers averaged 1.93 m.",s:[[1.7,"Start"],[1.8,"Build"],[1.95,"Soldier average"]]},
   {id:"hex",k:"avg",pass:"None. Trained soldiers averaged 121 kg.",s:[[95,"Start"],[110,"Build"],[120,"Soldier average"]]},
   {id:"shuttle",k:"avg",pass:"None. Trained soldiers averaged 22.8 seconds.",s:[[24.5,"Start"],[23.7,"Build"],[22.8,"Soldier average"]]},
   {id:"pullups",k:"avg",pass:"None. Trained soldiers averaged 6.",s:[[2,"Start"],[4,"Build"],[6,"Soldier average"]]}]},
  {n:"Role Fitness Test (Soldier): job tasks",src:["poster"],note:"The full infantry test also has a 4 km march with 40 kg in 50 minutes, then 2 km with 25 kg in 15 minutes. That's twice what this tier carries, so don't attempt it yet: Intermediate stops at 20 kg.",tests:[
   {id:"cans",k:"official",pass:"Two 22 kg cans over 240 m in 4 minutes.",s:[["2 × 12 kg","Start"],["2 × 16 kg","Build"],["2 × 22 kg","Pass mark"]]},
   {id:"casevac",k:"official",pass:"70 kg, held for 3 seconds.",s:[["40 kg","Start"],["55 kg","Build"],["70 kg","Pass mark"]]},
   {id:"drag",k:"official",pass:"110 kg bag over 20 m in 35 seconds.",s:[["60 kg","Start"],["85 kg","Build"],["110 kg","Pass mark"]]},
   {id:"lift",k:"official",pass:"20 kg bags, 20 times over 30 m in 14 minutes.",s:[["10 kg","Start"],["15 kg","Build"],["20 kg","Pass mark"]]},
   {id:"fire",k:"official",pass:"Twenty 7.5 m bounds called by an instructor, then a 15 m crawl and 15 m sprint in 55 seconds.",s:[["10 bounds","Start"],["15 bounds","Build"],["20 bounds","Pass mark"]]}]}]}};

/* Days in the tier plans that change for the scores: week → day (Mon = 0). fit is shown as written, never converted to miles. */
const FIT_DAYS={
 foundation:{
  1:{2:{t:"Fitness check: your starting scores",x:["Warm up well, then do the run, the medicine ball throw and the pull. Jog or walk when you need to: this is only a starting point.","Check your feet and boots afterwards"],fit:"2 km run for time, then the seated throw and mid-thigh pull if you have the kit."}},
  3:{2:{t:"Intervals",x:["10 min easy, then 5 × 400 m a little faster than your best run pace, 90 s rest, 5 min easy"]}},
  5:{2:{t:"Fitness check: aim for the infantry marks",x:["Repeat the run, the throw and the pull, rested and warmed up. See which step you reach."],fit:"Infantry entry: 2 km in 10:15, a 3.1 m throw and a 76 kg pull."}}},
 intermediate:{
  1:{2:{t:"Fitness check: run and throw",x:["Warm up well, then the run and the medicine ball throw, and the pull if you have the machine."],fit:"2 km run: step 1 is 9:45, the figure reported for the end of infantry basic training."}},
  2:{2:{t:"Intervals",x:["10 min easy, then 6 × 400 m, quick but in control, 90 s rest, 5 min easy"]}},
  3:{3:{t:"Fitness check: strength and power",x:["Broad jump, hex bar deadlift, shuttle sprints, then pull-ups, with 5 min rest between them. This replaces Strength B."],acts:["Broad jump","Hex bar deadlift","Shuttle sprints","Pull-ups"],fit:"Trained soldier averages: 1.93 m jump, 121 kg deadlift, 22.8 s for 100 m of shuttles, 6 pull-ups."}},
  5:{2:{t:"Fitness check: run again",x:["Repeat the run and the medicine ball throw, rested and warmed up."],fit:"2 km run: aim to move up a step. Trained soldiers average 8:34."}},
  6:{3:{t:"Job tasks",x:["Water can carry, casualty lift, casualty drag, then the repeated lift and carry, resting fully between them. Start at step 1 and only go up if it's clean. This replaces Strength B."],acts:["Water can carry","Casualty lift","Casualty drag","Repeated lift and carry"],fit:"Infantry pass marks: 2 × 22 kg over 240 m in 4 min, a 70 kg lift, a 110 kg drag over 20 m in 35 s, and 20 kg moved 20 times over 30 m in 14 min."}},
  7:{5:{fit:"Test yourself inside this TAB: pack 20 kg with 5 kg of it as water you can pour out. Do the first 4 km in 50 minutes, pour out the water, then do the next 2 km in 15 minutes. Finish the distance at an easy pace."}}}};
function fitDays(id,w,days,skip){const o=!skip&&FIT_DAYS[id]&&FIT_DAYS[id][w];return o?days.map((d,i)=>o[i]?{...d,...o[i]}:d):days}
const fitLine=(x,go)=>x.fit?`<div class="fitline" data-nounit><span>${esc(x.fit)}</span>${go?`<a class="btn" href="#tiers" data-fitgo>Enter scores</a>`:""}</div>`:"";

const fitLast=id=>{const a=S.fit[id];return a&&a.length?a[a.length-1]:null};
const fitStep=(t,v)=>{const T=FIT_T[t.id];return T.type==="task"?v:t.s.filter(([x])=>T.low?v<=x+1e-6:v>=x-1e-6).length};
const fitShow=(id,v)=>{const T=FIT_T[id];return T.type==="time"?uClock(v):T.type==="task"?(v?`Step ${v}`:"Not yet"):`${v}${T.unit?" "+T.unit:""}`};
function fitScore(tier){const L=FIT[tier].groups.flatMap(g=>g.tests);let pts=0,done=0;L.forEach(t=>{const r=fitLast(t.id);if(r){done++;pts+=fitStep(t,r.v)}});
  return {pts,done,n:L.length,max:L.length*3,pc:Math.round(pts/(L.length*3)*100)}}
let fitMsg="",fitOpen=null;
function fitCard(tier){const F=FIT[tier];if(!F)return "";const sc=fitScore(tier);if(!fitOpen||fitOpen.tier!==tier)fitOpen={tier,g:new Set([0])};
  const row=(t,gi)=>{const T=FIT_T[t.id],A=S.fit[t.id]||[],r=fitLast(t.id),p=A[A.length-2],st=r?fitStep(t,r.v):0,fid=`fit-${gi}-${t.id}`;
    const nx=r&&st<3?t.s[st]:null,shown=x=>T.type==="task"?x:fitShow(t.id,x);
    const inp=T.type==="task"?`<select id="${fid}" data-fit="${t.id}"><option value="">Choose…</option><option value="0">Not yet</option>${t.s.map((x,i)=>`<option value="${i+1}">Step ${i+1}: ${esc(x[0])}</option>`).join("")}</select>`
      :T.type==="time"?`<input type="text" id="${fid}" data-fit="${t.id}" inputmode="decimal" placeholder="${uClock(t.s[2][0])}">`
      :`<input type="number" id="${fid}" data-fit="${t.id}" inputmode="decimal" step="${T.step}" min="${T.min}" max="${T.max}" placeholder="${t.s[2][0]}">`;
    return `<div class="std fit-t"><div class="std-h"><b>${linkEx(T.n)}</b><span class="pill std-${t.k==="avg"?"own":t.k}">${FIT_KIND[t.k]}</span></div>
      <ol class="fit-s" aria-label="Steps">${t.s.map((x,i)=>`<li class="${i<st?"on":""}"><b>${esc(shown(x[0]))}</b><small>${esc(x[1])}</small>${i<st?`<span class="vh">reached</span>`:""}</li>`).join("")}</ol>
      ${r?`<div class="fit-r"><span><b>${esc(fitShow(t.id,r.v))}</b> on ${fmtD(parseD(r.d))}${T.type!=="task"?`, step ${st} of 3`:""}.${p?` Before that: ${esc(fitShow(t.id,p.v))}.`:""} ${nx?`Next: ${esc(shown(nx[0]))}.`:"Top step reached."}</span><button class="btn fit-x" data-fitdel="${t.id}" aria-label="Delete the last ${esc(T.n.toLowerCase())} result">Delete</button></div>`:""}
      <small><b>Required:</b> ${esc(t.pass)}</small><small>${esc(T.how)}</small>
      <div class="field"><label for="${fid}">${T.type==="task"?"Heaviest step you completed in time":esc(T.label)}</label>${inp}</div></div>`};
  return `<div class="card" id="fitCard" data-nounit><div class="ch"><h3>Army fitness scores: ${esc(TIER[tier].name)}</h3><span class="muted mono">${sc.pc} out of 100</span></div>
    <p>${esc(F.aim)}</p><div class="bar" role="img" aria-label="Score ${sc.pc} out of 100"><i style="width:${sc.pc}%"></i></div>
    <p class="muted" style="font-size:var(--t3)">${sc.done} of ${sc.n} tests entered, ${sc.pts} of ${sc.max} points. Each step you reach is worth a point. Scores don't hold you back: the TAB test moves you up a tier.</p>
    ${fitMsg?`<div class="warn${fitMsg.startsWith("Saved")?" ok":""}" role="status">${esc(fitMsg)}</div>`:""}
    ${F.groups.map((g,gi)=>`<details class="fit-g" data-fitg="${gi}"${fitOpen.g.has(gi)?" open":""}><summary class="sum">${esc(g.n)} <span class="muted">${g.tests.length} tests</span></summary>
      ${g.note?`<p class="muted" style="font-size:var(--t3)">${esc(g.note)}</p>`:""}<div class="stdlist">${g.tests.map(t=>row(t,gi)).join("")}</div>
      <button class="btn solid" data-fitsave="${gi}">Save scores</button>
      <p class="muted" style="font-size:var(--t2);margin-top:10px">Sources: ${g.src.map(k=>FIT_SRC[k]).map(([l,u])=>`<a href="${u}" target="_blank" rel="noopener">${esc(l)}</a>`).join(", ")}. Checked ${STD_CHECKED}.</p></details>`).join("")}
    <p class="muted" style="font-size:var(--t2)">Steps marked Start, Build or Halfway are Bergen's own, to get you to the mark safely. Warm up first, and stop if anything hurts sharply. Standards change and depend on the role, so check your own role page or joining instructions.</p></div>`}
/* The same standards for the "Every test and where it comes from" list */
function fitStdRows(){return `<div class="std" data-nounit><div class="std-h"><b>Army fitness scores: Foundation</b><span class="pill std-official">Published pass mark</span></div><span>Infantry entry: 2 km in 10:15, 3.1 m medicine ball throw, 76 kg mid-thigh pull</span><small>Source: <a href="${FIT_SRC.inf[1]}" target="_blank" rel="noopener">${FIT_SRC.inf[0]}</a></small></div>
  <div class="std" data-nounit><div class="std-h"><b>Army fitness scores: Intermediate</b><span class="pill std-based">Part published</span></div><span>Basic training march and infantry job tasks are published. The other marks are a coaching site's figures or trained soldier averages, and labelled on each test</span><small>Source: ${["poster","bt","study"].map(k=>`<a href="${FIT_SRC[k][1]}" target="_blank" rel="noopener">${esc(FIT_SRC[k][0])}</a>`).join(", ")}</small></div>`}
function fitSave(det){const bad=[],now=isoLocal(today());let n=0;
  det.querySelectorAll("[data-fit]").forEach(e=>{const id=e.dataset.fit,T=FIT_T[id],raw=e.value.trim();if(!raw){if(e.validity&&e.validity.badInput)bad.push(T.n);return}
    const v=T.type==="time"?uMin(raw):+raw,ok=T.type==="task"||(v!=null&&isFinite(v)&&v>=T.min&&v<=T.max);if(!ok){bad.push(T.n);return}
    const A=(S.fit[id]||[]).filter(x=>x.d!==now);A.push({d:now,v});A.sort((a,b)=>a.d<b.d?-1:1);S.fit[id]=A.slice(-50);n++});
  if(n)save();const sc=fitScore(S.tier.id);
  fitMsg=bad.length?`Check these, they don't look right: ${bad.join(", ")}.${n?" The rest are saved.":""}`:n?`Saved. Your ${TIER[S.tier.id].name} score is ${sc.pc} out of 100.`:"Enter at least one result first.";
  renderTiers();fitMsg="";$("#fitCard").scrollIntoView({block:"start"})}
document.addEventListener("click",ev=>{const t=ev.target;
  const s=t.closest("[data-fitsave]");if(s){fitSave(s.closest("details"));return}
  const d=t.closest("[data-fitdel]");if(d){const id=d.dataset.fitdel;if(!armed("fit"+id)){d.textContent="Tap again";setTimeout(()=>{if(d.isConnected)d.textContent="Delete"},4000);return}
    S.fit[id].pop();if(!S.fit[id].length)delete S.fit[id];save();renderTiers();return}
  if(t.closest("[data-fitgo]"))setTimeout(()=>{const c=$("#fitCard");if(c)c.scrollIntoView({block:"start"})},120)});
document.addEventListener("toggle",ev=>{const g=ev.target.dataset&&ev.target.dataset.fitg;if(g===undefined||!fitOpen)return;if(ev.target.open)fitOpen.g.add(+g);else fitOpen.g.delete(+g)},true);

