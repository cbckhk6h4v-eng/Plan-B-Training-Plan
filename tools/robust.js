
/* ================= injury prevention: warm-up, weak spots, TAB-day foot care, and the Cambrian Patrol checklist ================= */
/* The warm-up goes on every strength day and replaces your usual one, so it adds little extra work. Its moves follow two sets of trials:
   strength and control work for the knee and hip in British Army recruits (Coppack 2011), and balance work for ankle sprains.
   Sets and reps are Bergen's own. */
S.weak=store.get("weak",[]);if(!Array.isArray(S.weak))S.weak=[];KEYS.push("weak");
const ROB_WARM=["3 min brisk walk or easy jog","Single-leg balance: 2 × 30 s each leg. Close your eyes once that's easy","Slow step-downs off a low step: 2 × 10 each leg, knee in line with your toes","Forward lunges: 2 × 8 each leg","Band walk, or side-lying leg raises: 2 × 10 each side","Slow calf lowers off a step: 2 × 12, knees straight, then 1 × 12 with knees bent"];
const ROB_WEAK={
 ankle:{n:"Ankle",w:"Single-leg balance on a folded towel: 2 more × 30 s, catching and throwing a ball",t:"Lace firmly over the ankle and shorten your stride on tussocks and descents. If you've sprained it more than once, ask a physio about a brace for rough ground."},
 knee:{n:"Knee",w:"Wall sit: 3 × 30 s, in a range that doesn't hurt",t:"Short steps and soft knees downhill. Zigzag steep descents, and use poles in training if you're allowed."},
 shin:{n:"Shin",w:"Toe raises with your back against a wall: 2 × 15",t:"Stay on grass or trail where you can and keep to a walk. Stop if the pain narrows to one spot on the bone."},
 calf:{n:"Achilles or calf",w:"Single-leg calf raises, 3 s up and 3 s down: 3 × 8 each leg",t:"Walk 10 minutes on the flat before the first climb. On steep ground, put your whole foot down instead of climbing on your toes."},
 foot:{n:"Heel or foot",w:"Heel raises with a rolled towel under your toes: 2 × 12 each leg",t:"Check your insoles aren't worn flat, and stretch the calf and sole of the foot before you set off."},
 back:{n:"Lower back",w:"One-sided farmer carry: 3 × 30 m each side, standing tall",t:"Heavy kit high and close to your back, hip belt tight. Lift the bergen on to a knee or a wall first, then on to your back."},
 blister:{n:"Blisters",w:"",t:"Put one smooth layer of paper tape on your usual spots before you start, and carry a dry pair of socks for halfway."}};
const robWeak=()=>S.weak.map(k=>ROB_WEAK[k]).filter(Boolean);
const robIsTab=x=>!x.r&&(!!x.key||/\d kg\b/.test(x.t)||/^(Best-effort|Endurance course|Test, day two)/.test(x.t));
function robWarm(){const extra=robWeak().filter(x=>x.w);
  return `<details class="rob"><summary class="sum">Warm-up first: knees, hips and ankles, 10 min</summary><ul>${ROB_WARM.map(l=>`<li>${linkEx(l)}</li>`).join("")}${extra.map(x=>`<li><strong>${esc(x.n)}:</strong> ${linkEx(x.w)}</li>`).join("")}</ul>
    <p class="muted">Do this instead of your usual warm-up. Skip any move that hurts. ${S.weak.length?`<a href="#recovery">Change your weak spots</a>`:`Hurt something in the last year? <a href="#recovery">Add your weak spots</a> and this list adds a move for each one.`}</p></details>`}
function robTab(){return `<details class="rob"><summary class="sum">Before, during and after: stay injury-free</summary><ul>
    <li><strong>Before:</strong> tape the places that usually rub, put on dry socks and pull the hip belt tight. Walk the first 10 minutes easily.</li>
    <li><strong>Every hour:</strong> drink, eat, and ask yourself about hot spots, numb hands and numb feet. Fix a hot spot at that halt, not the next one.</li>
    <li><strong>Going down:</strong> short steps, soft knees, no running with a heavy bergen.</li>
    ${robWeak().map(x=>`<li><strong>${esc(x.n)}:</strong> ${esc(x.t)}</li>`).join("")}
    <li><strong>Stop the TAB</strong> for pain that changes how you walk, or pain on one spot of a bone.</li>
    <li><strong>The next morning:</strong> if it still hurts to walk, don't carry weight on it. Swap the next TAB for an easy bike or swim, and use <a href="#rehab">Rehab</a> if it lasts.</li></ul></details>`}

const ROB_SRC=[["Army: Cambrian Patrol 2026","https://www.army.mod.uk/news/exercise-cambrian-patrol-2026-largest-of-its-kind/"],
 ["Boot Camp & Military Fitness Institute: finish rates","https://bootcampmilitaryfitnessinstitute.com/what-is-exercise-cambrian-patrol/"],
 ["British infantry recruit injuries, 2016","https://bmjopensem.bmj.com/content/2/1/e000100"],
 ["Load carriage injuries and conditioning, 2021","https://pmc.ncbi.nlm.nih.gov/articles/PMC8069713"],
 ["Exercise programmes in the military: review of trials, 2020","https://pmc.ncbi.nlm.nih.gov/articles/PMC7586796"],
 ["Knee pain trial in British Army recruits, 2011","https://pubmed.ncbi.nlm.nih.gov/21212307/"],
 ["Balance training and ankle sprains: review, 2015","https://pubmed.ncbi.nlm.nih.gov/24831756/"],
 ["Foot blisters: review, 2024","https://pmc.ncbi.nlm.nih.gov/articles/PMC10783476/"],
 ["Paper tape trial, 2016","https://med.stanford.edu/news/all-news/2016/04/stanford-trial-shows-paper-tape-can-help-prevent-foot-blisters.html"],
 ["MOD: individual's guide to preventing cold injury","https://assets.publishing.service.gov.uk/media/639c95e2e90e075879285027/Annex_B_-_Individual_s_Guide_to_Preventing_Cold_Injury.pdf"]];
const robSrc=()=>`<details><summary class="sum">Where this comes from</summary><p class="muted" style="font-size:var(--t3)">${ROB_SRC.map(([l,u])=>`<a href="${u}" target="_blank" rel="noopener">${esc(l)}</a>`).join("; ")}. Trials in soldiers are few and mostly low quality, so this lowers your risk but can't remove it. The sets, reps, timings and patrol rules are Bergen's own, and no physio or PTI has reviewed them yet.</p></details>`;

/* Weak spots: on the Recovery screen, linked from every warm-up */
function renderRob(){const box=$("#robBox");if(!box)return;
  box.innerHTML=`<div class="card" id="robCard"><div class="ch"><h3>Your weak spots</h3></div><p>An injury in the last year is one of the strongest signs of another one. Tap anything you've hurt, and Bergen adds a move for it to your strength-day warm-up and a reminder to every TAB.</p>
    <div class="robset" role="group" aria-label="Weak spots">${Object.entries(ROB_WEAK).map(([k,x])=>`<button class="btn" data-weak="${k}" aria-pressed="${S.weak.includes(k)}">${esc(x.n)}</button>`).join("")}</div>
    ${robWeak().length?`<ul class="tlist">${robWeak().map(x=>`<li><b>${esc(x.n)}.</b> ${x.w?`Warm-up: ${esc(x.w)}. `:""}On a TAB: ${esc(x.t)}</li>`).join("")}</ul>`:""}
    <p class="muted" style="font-size:var(--t3)">Hurting now? Don't train through it: <a href="#rehab">start rehab</a> instead.</p>${robSrc()}</div>`}
document.addEventListener("click",ev=>{const b=ev.target.closest("[data-weak]");if(!b)return;const k=b.dataset.weak;
  S.weak=S.weak.includes(k)?S.weak.filter(x=>x!==k):[...S.weak,k];save();renderRob();renderPhase();renderTodayDay();renderPathPlan();renderCprep();
  const n=document.querySelector(`[data-weak="${k}"]`);if(n)n.focus({preventScroll:true})});

/* Cambrian Patrol: the whole patrol has to arrive fit, and stay fit for 48 hours */
const ROB_PATROL=[
 ["Eight weeks out: pick the patrol",["Train ten so you can take eight. The reserves do the same TABs as everyone else.","Ask everyone, in private, what they've injured in the last year. Get anything still sore to a physio now, while there's time to fix it.","Everyone wears the boots and socks they'll use on the day, for most of the week."]],
 ["Four weeks out: a fair test",["Everyone does both days of the Patrol test, together if you can. Aim to finish it about four weeks before the exercise.","Check each other the morning after. Someone who's limping isn't ready yet: swap in a reserve, and keep them for next year.","Then ease off: an easy week, two weeks with one TAB of up to 8 miles and 20 kg, and nothing loaded in the last five days."]],
 ["Packing",["Weigh every bergen. Share out team kit by body size as well as by job, because the same load is harder on a lighter soldier.","Heavy kit high and close to the back. Nothing new: no new boots, insoles, socks or food.","Each person carries tape, blister plasters and at least three pairs of socks, one kept dry for sleeping.","Sleep as much as you can in the two nights before."]],
 ["On the patrol",["Set the pace by the slowest person from the first mile, not once they're hurting.","At every long halt, buddies check each other's feet. Tape hot spots there and then.","After a river crossing or a soaking, change into dry socks and insoles as soon as it's tactically possible. Numb feet that tingle or hurt as they warm up are an early sign of cold injury.","Eat something every hour, including at night. Slow down on descents in the dark, when everyone is tired and hungry.","When someone starts to struggle, take weight off them early. Sharing 5 kg for two hours is easier than carrying them out."]],
 ["Take someone out if",["Pain is on one spot of a bone, or in the groin or front of the hip when they put weight on it.","They can't take four steps on an ankle or knee, or it gives way.","They're confused, slurring, stumbling or have stopped shivering in the cold.","Their feet are still numb after warming up, or an arm or hand has gone weak.","Tell the exercise staff straight away. A finish isn't worth a lasting injury."]]];
function robPatrol(){return `<div class="card" id="robPatrol"><div class="ch"><h3>Get all eight to the finish</h3></div>
  <p>The Army has said about a third of patrols don't finish, and one report put it at 47% in 2017, a bad-weather year. Nobody publishes how many of those are injuries. What's known from marches and infantry training is that knees, ankles, feet, shins and backs go first, and that someone hurt in the last year is more likely to be hurt again.</p>
  ${ROB_PATROL.map(([h,l])=>`<details><summary class="sum">${esc(h)}</summary><ul class="tlist">${l.map(x=>`<li>${esc(x)}</li>`).join("")}</ul></details>`).join("")}
  <p class="muted" style="font-size:var(--t3)">An older account says a patrol can finish with five, but only for a certificate, so check this year's rules. <a href="#recovery">Add your weak spots</a>, and use <a href="#feet">Foot log</a> to find boots and socks that work.</p>${robSrc()}</div>`}
renderRob();
