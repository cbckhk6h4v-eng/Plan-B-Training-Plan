
/* ================= rehab: guided return from a training injury to tabbing (joined on after features.js by build.py) ================= */
/* Four stages: settle, strengthen, walk to jog, back under the bergen. Exercises, pain limits and the walk-jog build come from the NHS leaflets
   and reviews listed in RH_SRC. The bergen steps in stage 4 are Bergen's own: no source publishes set weights or distances. */
S.rehab=store.get("rehab",null);if(S.rehab){S.rehab.log=S.rehab.log||[];S.rehab.ticks=S.rehab.ticks||{}}KEYS.push("rehab");
S.rehabHist=store.get("rehabHist",[]);KEYS.push("rehabHist");
const RH_STAGES=["Settle it","Build strength","Walk to jog","Back under the bergen"];
/* Injuries. ex = [name, dose, demo id]; gate = what to be able to do before moving on; jogWait = days since the injury before any jogging; jogGap = days between jogs; tight = lower pain limits. */
const RH={
 shin:{name:"Shin splints",sub:"Ache along the inner edge of the shin",time:"The NHS says a few weeks for most people. In a trial of athletes, getting back through a running programme took about 15 weeks on average.",
  ex1:[["Calf raises, both legs","3 × 12, slow, daily"],["Calf stretch, knee straight then bent","3 × 30 s each leg, daily"],["Toe scrunches: pull a towel in with your toes","3 × 10, daily"]],
  gate1:["I can walk for 30 minutes without a limp, and pain stays at 3 out of 10 or less","The sore area is spread along the inner edge of the shin, not one small spot"],
  ex2:[["Single-leg calf raises, knee straight","3 × 12 each leg, every other day","calf"],["Single-leg calf raises, knee bent","3 × 12 each leg, every other day"],["Toe raises with your back against a wall","3 × 15"],["Split squats","3 × 8 each leg","split_squat"],["Side plank","3 × 20–30 s each side","side_plank"]],
  note2:"In the one good trial, calf work on top of a graded return to running made no clear difference for shin splints. It's here to get your legs ready for the bergen. Building the load back slowly is what matters most.",
  gate2:["I can do 20 single-leg calf raises on the sore leg","No single spot on the bone is sore to press, and I can hop 10 times on that leg with no pain on the bone (stop at the first twinge)","I can walk briskly for 45 minutes and feel no worse the next morning"],
  flags:[["Pain on the front of the shin bone, not the inner edge","gp"],["Tight, bursting pain, or a numb or weak foot, that comes on every time I exercise and eases with rest","gp"]]},
 knee:{name:"Knee pain",sub:"Around the kneecap or the outside of the knee",time:"Strength work takes 6 weeks to 3 months to pay off. This one tends to linger: over half of people still get some pain years later, so keep the exercises going after you finish.",
  ex1:[["Wall slides, only as low as is comfortable","2 × 10, daily"],["Side-lying leg raises","2 × 10–20 each side, daily"],["Glute bridges","Hold 5–10 s, build up to 30, daily"],["Thigh and calf stretches","2 × 30 s each leg, daily"]],
  gate1:["I can walk for 30 minutes and use stairs with pain at 3 out of 10 or less","My knee isn't swollen"],
  ex2:[["Step-ups, low step first","3 × 10 each leg, every other day","step_up"],["Split squats, as deep as is comfortable","3 × 8 each leg, every other day","split_squat"],["Band walks","3 × 12 each way","band_walk"],["Single-leg Romanian deadlift","3 × 8 each leg","sl_rdl"],["Stand on one leg","1 minute, then with eyes closed"]],
  note2:"Shorter, quicker steps can take load off the knee. Taping the kneecap or ready-made insoles help some people while they build strength.",
  gate2:["I can do 10 slow step-downs on the sore leg with good control","I can hop 10 times on it with pain at 3 out of 10 or less","I can walk briskly for 45 minutes, with some descent, and feel no worse the next morning"],
  flags:[["I've torn my ACL or another knee ligament","clinic"],["It swelled up within hours of a twist or a blow, or I can't bend or straighten it","ae"],["It locks, gives way or is badly swollen","111"],["I'm under 16 or still growing (pain just below the kneecap can come from the growing bone)","gp"]]},
 achilles:{name:"Achilles pain",sub:"Stiff, sore tendon above the heel",time:"Most people notice a difference in 8 to 12 weeks. A full recovery can take several months.",jogGap:3,
  ex1:[["Hold halfway up on your toes, both feet","5 × 30–45 s, once or twice a day"],["Calf raises, both legs, on flat ground","3 × 10–15, daily"]],
  gate1:["I can do 3 × 15 double-leg calf raises with pain at 3 out of 10 or less","I can walk for 30 minutes and I'm no stiffer than usual the next morning"],
  ex2:[["Single-leg calf raises, knee straight","3 × 10–15 each leg, daily","calf"],["Single-leg calf raises, knee bent","3 × 10–15 each leg, daily"],["Step-ups","3 × 10 each leg, every other day","step_up"],["Romanian deadlift","3 × 8, every other day","rdl"]],
  note2:"If it hurts low down where the tendon joins the heel bone, do your calf raises on flat ground and don't drop your heel below a step. A folded towel under the heel can help. When 3 × 15 on one leg feels easy, add weight, and do the heavy version 3 times a week instead of daily.",
  gate2:["I can do 3 × 15 single-leg calf raises on the sore side","I can hop 20 times on it with pain at 2 out of 10 or less","I can walk briskly for 45 minutes with pain at 2 or less, and I'm no stiffer the next morning"],
  flags:[["A sudden snap, or a feeling like a kick to the back of the heel","ae"],["I can't stand on tiptoe on that leg, even if I can walk on it","ae"],["I'm taking ciprofloxacin or a similar antibiotic now (stop taking it and speak to a doctor today)","111"],["I've taken an antibiotic like that, or steroid tablets, in the last few months","gp"],["I'm under 16 or still growing (pain at the back of the heel can come from the growing bone)","gp"]]},
 calf:{name:"Calf strain",sub:"Sudden pull in the calf, often on a climb",time:"Usually 6 to 12 weeks to normal activity. Calves give little warning before they go again, so this plan is stricter on pain than the others.",jogWait:42,tight:true,acute:true,
  ex1:[["Point your foot up and down, then turn it in and out","10 each way, 3–4 times a day"],["Stand on the sore leg, holding on","Up to 30 s, 3–4 times a day"],["Calf raises, both legs","8–12, 3–4 times a day, once walking is comfortable"]],
  gate1:["I can walk for 30 minutes without a limp","I can do 12 double-leg calf raises with pain at 1 out of 10 or less"],
  note1:"Don't stretch it hard or hold long stretches. Gentle movement is enough.",
  ex2:[["Single-leg calf raises, knee straight","3 × 8–12 each leg, every other day","calf"],["Single-leg calf raises, knee bent","3 × 8–12 each leg, every other day"],["Step-ups","3 × 10 each leg","step_up"],["Skipping on two feet, once 20 single-leg calf raises are comfortable","3 × 30 s"]],
  gate2:["I can do 20 single-leg calf raises on the sore leg, or as many as on the good one","I can squat, jump and hop without pain","I can walk briskly for 45 minutes, with some hills, and feel no worse the next morning"],
  flags:[["A sudden snap, or a feeling like a kick to the back of the heel","ae"],["I can't stand on tiptoe on that leg, even if I can walk on it","ae"]]},
 ankle:{name:"Ankle sprain",sub:"Rolled on rough ground",time:"Most feel better after about 2 weeks. Severe sprains take months, and the NHS says to avoid running for up to 8 weeks, so don't rush the tests below.",jogWait:14,acute:true,
  ex1:[["Point your foot up and down, then make circles","10 each way, 3–5 times a day"],["Turn your foot outwards and back","10–20, twice a day"],["Calf raises, holding on","10–20, twice a day"]],
  note1:"Wear a lace-up or semi-rigid ankle brace, or have it taped. After the first 2 to 3 days, put as much weight through it as you can stand. Bracing and early weight-bearing both have strong evidence behind them.",
  gate1:["I can walk for 30 minutes without a limp","The swelling has mostly gone"],
  ex2:[["Stand on the sore leg","3 × 30 s, then with eyes closed"],["Turn your foot out against a band","2 × 15, twice a day"],["Single-leg calf raises","3 × 12 each leg, every other day","calf"],["Step-ups","3 × 10 each leg","step_up"],["Single-leg Romanian deadlift","3 × 8 each leg","sl_rdl"]],
  note2:"Keep the brace or tape for jogging and TABs, and keep doing the balance work after you finish. A sprained ankle is more likely to go again.",
  gate2:["I can stand on the sore leg with my eyes closed for as long as on the good one, or for 30 seconds","I can hop 10 times on it, forwards and sideways, without pain","I can walk for 45 minutes on uneven ground without it feeling unsteady"],
  flags:[["I couldn't take four steps on it straight after, or I can't now","ae"],["It's tender when I press the bone at the back edge or tip of either ankle knob, halfway along the outer edge of the foot, or on the inner side of the arch just in front of the ankle","ae"]]},
 heel:{name:"Plantar fasciitis",sub:"Sharp heel pain with your first steps",time:"Slow: weeks to months, and it can take 6 to 9 months to clear fully.",
  ex1:[["Pull your toes back to stretch the arch, before your first steps","10 × 10 s, 3 times a day"],["Toe stretch against a wall","6–8 × 30 s, daily"],["Seated calf raises","8–14, 3 times a day"]],
  note1:"Wear supportive shoes with a small heel, indoors too, and don't go barefoot for now. Taping the arch helps with morning pain in the first weeks. Arch stretching, taping and load control are the three things with the best evidence.",
  gate1:["Pain eases within a few steps in the morning","I can walk for 30 minutes with pain at 3 out of 10 or less"],
  ex2:[["Single-leg heel raises with a rolled towel under your toes","3 × 12, slow, every other day"],["Stand on one leg","30 s, then with eyes closed"],["Pick up a tissue with your toes and hold 5 s","8–12, 3 times a day"],["Step-ups","3 × 10 each leg","step_up"]],
  note2:"Keep the arch stretches going. The evidence for strength work here is weaker, so if a heel raise makes your mornings worse, do fewer.",
  gate2:["I can do 12 single-leg heel raises with pain at 3 out of 10 or less","I can walk briskly for 45 minutes and I'm no worse with my first steps the next morning"],
  flags:[["Pain when I squeeze the sides of the heel bone (possible stress fracture)","gp"],["Both heels hurt and my back or other joints are stiff for more than half an hour in the morning","gp"],["Tingling or numbness in the foot","gp"],["I'm under 16 or still growing (heel pain can come from the growing bone)","gp"]]},
 back:{name:"Lower back pain",sub:"Muscular ache or stiffness",time:"Usually eases within days or a few weeks. Keep moving: long rest slows it down. No one exercise is proven better than another, so do the ones that suit you.",backFirst:true,
  ex1:[["Knee rolls, lying on your back","30–60 s, a few times a day"],["Pelvic tilts, lying on your back","30–60 s, a few times a day"],["Knee to chest","5 each side"],["Walk","10–20 minutes, two or three times a day"]],
  note1:"If an exercise makes pain spread down into your buttock or leg, stop doing that one.",
  gate1:["I can walk for 30 minutes with pain at 3 out of 10 or less","I can put my boots on and pick up something light without a sharp pain"],
  ex2:[["Side plank","3 × 20–30 s each side","side_plank"],["Back extensions","3 × 10","back_ext"],["Glute bridges","3 × 12"],["Romanian deadlift, light","3 × 8, every other day","rdl"],["Farmer walk, light","3 × 30 m","farmer"]],
  gate2:["I can do 3 × 8 light Romanian deadlifts and feel no worse the next morning","I can walk briskly for 45 minutes and feel no worse the next morning"],
  flags:[["Numbness around my groin, genitals or bottom, trouble peeing or controlling my bowels, or new trouble with sex","999"],["Pain, tingling, numbness or weakness in both legs, or a leg or foot that's getting weaker","999"],["It started after a serious fall or accident","999"],["It came on suddenly and severely, or it's getting worse fast","111"],["I feel feverish, shivery or unwell with it","111"],["Pain down one leg with numbness or weakness","gp"],["I've had cancer, I take steroids, I've lost weight without trying, or it's between my shoulder blades","gp"],["It's worse at night or with rest, or it has been stiff for more than half an hour every morning for 3 months","gp"]]}};
/* No stress fracture plan: G took it out until a physio has reviewed it (last version: commit 6575af3). The I.bone, gate3 and "clinic" branches below are for it. */
/* Red flags that apply to every injury. Where to go follows the NHS pages for each symptom. */
const RH_ANY=[["Chest pain, breathlessness or coughing blood","999"],["Sudden, severe pain in a tight or swollen muscle, or far more pain than the injury should cause","999"],["It's numb, cold, blue or grey, it has changed shape, or I heard a crack when I hurt it","999"],["I can't put weight on it or walk more than a few steps","ae"],["Pain in the groin or the front of the hip that's worse when I stand on that leg","urgent"],["One calf or thigh that's throbbing, swollen, warm, red or darker, with no clear injury there, or getting worse instead of better (possible blood clot)","111"],["Very bad pain, or swelling or bruising that's large or still getting worse","111"],["A hot, swollen joint, or a fever or feeling ill with it","111"],["Pain on one small spot of bone, or pain that aches at rest or wakes me at night","gp"]];
const RH_ACT={
 "999":["Call 999 or go to A&E now","Don't wait to see if it settles, and don't drive yourself."],
 ae:["Go to A&E or an urgent treatment centre today","This needs looking at, and maybe an X-ray or scan, before you do any rehab. If you're not sure where to go, call 111."],
 urgent:["Stop, and get seen today","This can be a hip stress fracture, which can break if you keep loading it. Keep your weight off that leg, use crutches if you can get them, and call 111 or your medics. If you can't walk on it, go to A&E. Don't hop on it to test it."],
 "111":["Call 111 or get an urgent GP appointment today","It needs checking today, before any rehab. Call 999 if you also get chest pain or trouble breathing."],
 clinic:["Follow your clinic's plan, not Bergen's","This needs a plan from whoever is treating you. Bergen's steps aren't safe for it. For a torn ACL, go back and pick Torn ACL to see what to expect."],
 gp:["Get it checked before you start","See a doctor, a physio or your unit's medics this week. In many areas you can refer yourself to an NHS physio. Don't TAB, run or jump on it until then."]};
const RH_RANK=["gp","111","ae","urgent","clinic","999"];
const RH_SRC=[["NHS: back pain","https://www.nhs.uk/conditions/back-pain/"],["NHS: knee pain","https://www.nhs.uk/conditions/knee-pain/"],["NHS: hip pain","https://www.nhs.uk/conditions/hip-pain/"],["NHS: deep vein thrombosis","https://www.nhs.uk/conditions/deep-vein-thrombosis-dvt/"],["NHS: compartment syndrome","https://www.nhs.uk/conditions/compartment-syndrome/"],["MHRA: antibiotics and tendon damage","https://www.gov.uk/drug-safety-update/fluoroquinolone-antibiotics-reminder-of-the-risk-of-disabling-and-potentially-long-lasting-or-irreversible-side-effects"],["Nottingham University Hospitals: heel pain in growing bones","https://www.nuh.nhs.uk/severs-disease"],["Cambridge University Hospitals: knee pain in growing bones","https://www.cuh.nhs.uk/patient-information/osgood-schlatter-disease/"],["NHS: septic arthritis","https://www.nhs.uk/conditions/septic-arthritis/"],["NICE NG59: low back pain","https://www.nice.org.uk/guidance/ng59"],["National Suspected Cauda Equina Pathway","https://spinal.co.uk/wp-content/uploads/2023/08/National-Suspected-Cauda-Equina-Pathway-February-2023-FINAL-V1-1.pdf"],["Ottawa ankle rules","https://aci.health.nsw.gov.au/ecat/appendices/ottawa-ankle-adult"],["High-risk stress fractures: review","https://pmc.ncbi.nlm.nih.gov/articles/PMC5359760"],["Shin splints trial, 2012","https://pmc.ncbi.nlm.nih.gov/articles/PMC3352296"],["Achilles: current clinical concepts, 2020","https://pmc.ncbi.nlm.nih.gov/articles/PMC7249277"],["Kneecap pain: best practice guide, 2024","https://repository.essex.ac.uk/39411/"],["Plantar heel pain: best practice guide, 2021","https://pmc.ncbi.nlm.nih.gov/articles/PMC8458083"],["Ankle sprain guideline, 2021","https://www.orthopt.org/uploads/content_files/files/jospt.2021.0302.pdf"],["Calf strain: 20 expert clinicians, 2022","https://pmc.ncbi.nlm.nih.gov/articles/PMC8761182"],["US Defense Health Agency: foot marching injuries","https://ph.health.mil/topics/discond/ptsaip/Pages/Foot-Marching.aspx"],["NHS: sprains and strains","https://www.nhs.uk/conditions/sprains-and-strains/"],["NHS: shin splints","https://www.nhs.uk/conditions/shin-splints/"],["NHS Greater Glasgow and Clyde: medial tibial stress syndrome","https://rightdecisions.scot.nhs.uk/ggc-msk-foot-and-ankle/lower-leg/medial-tibial-stress-syndrome"],["Leicestershire Partnership NHS: Achilles tendinopathy","https://www.leicspart.nhs.uk/wp-content/uploads/2026/08/LPT-CHSMSK22-Achilles-Tendinopathy.pdf"],["Oxford University Hospitals: patellofemoral pain","https://www.ouh.nhs.uk/media/ajkghmek/86726pfps.pdf"],["Royal Free London: calf muscle injuries","https://royalfree.nhs.uk/patients-and-visitors/patient-information-leaflets/calf-muscle-injuries-discharge-advice"],["Berkshire Healthcare NHS: ankle sprains","https://www.berkshirehealthcare.nhs.uk/media/vvvhk1eq/bh1165b-ankle-sprains-v1-feb-2026.pdf"],["University Hospitals Sussex: ankle sprain","https://www.uhsussex.nhs.uk/resources/ankle-sprain-2/"],["King's College Hospital: plantar heel pain","https://www.kch.nhs.uk/wp-content/uploads/2023/01/pl-953.1-plantarfasciopathy-heel-pain.pdf"],["Royal Berkshire NHS: low back pain","https://www.royalberkshire.nhs.uk/media/xxnf2e1w/low-back-pain_mar26.pdf"],["Return to running after a shin stress fracture: scoping review, 2024","https://pmc.ncbi.nlm.nih.gov/articles/PMC11393297"],["Rehabilitating soldiers for load carriage tasks, 2025","https://pmc.ncbi.nlm.nih.gov/articles/PMC12386063/"]];

/* Walk to jog: [jog minutes, walk minutes, rounds]; the last two are continuous */
const RH_JOG=[[1,2,8],[2,2,6],[3,2,5],[5,2,4],[8,2,3],[20,0,1],[30,0,1]];
/* Bergen steps as shares of your normal tab: [distance, weight, ground, pace]. One step a week, one change a step, and never more than a tenth of your normal
   distance or weight. US Army guidance: marches at least a week apart, no more than four a month, distance and weight raised on separate days.
   It ends at 70% distance and 80% weight; two eased weeks in the plan (RH_EASE) carry on from there. */
const RF="flat, good paths",RHL="your normal hills";
const RH_LOAD=[[.35,.4,RF,"17-20"],[.45,.4,RF,"17-20"],[.45,.5,RF,"17-20"],[.55,.5,RF,"17-20"],[.55,.6,RF,"17-20"],[.65,.6,RF,"17-20"],[.65,.7,RF,"17-20"],[.65,.7,RHL,"17-20"],[.65,.8,RHL,"17-20"],[.7,.8,RHL,"17-20"]];
/* Backs: pace and hills come up before the weight does */
const RH_LOADB=[[.35,.4,RF,"17-20"],[.45,.4,RF,"17-20"],[.45,.4,RF,"15-17"],[.45,.4,RHL,"16-19"],[.55,.4,RHL,"16-19"],[.55,.5,RHL,"16-19"],[.55,.6,RHL,"16-19"],[.65,.6,RHL,"16-19"],[.65,.7,RHL,"16-19"],[.65,.8,RHL,"16-19"],[.7,.8,RHL,"16-19"]];
const RH_EASE=[[.7,.85],[.85,.95]];

const rhOn=()=>!!(S.rehab&&RH[S.rehab.id]);
const rhI=()=>RH[S.rehab.id];
const rhLoads=()=>rhI().backFirst?RH_LOADB:RH_LOAD;
const rhDays=()=>daysAgo(S.rehab.start);
function rhLoadStep(i){const R=S.rehab,[d,k,ground,pace]=rhLoads()[i];return {mi:+Math.min(R.mi,Math.max(1.5,R.mi*d)).toFixed(1),kg:Math.min(R.kg,Math.max(3,Math.round(R.kg*k*2)/2)),pace,ground,rehab:true}}
function rhJogTxt([j,w,n]){return w?`${n} × ${j} min jog, ${w} min walk`:`${j} min easy jog without stopping`}
/* your normal tab before the injury: the middle one (median) of your loaded tabs in the 6 weeks before it started. Taking the heaviest and the longest
   would join two different days into a tab you never did. */
const RH_MAX={kg:40,mi:15},rhBadBase=(kg,mi)=>!(kg>0&&kg<=RH_MAX.kg&&mi>0&&mi<=RH_MAX.mi+.01),RH_BASETXT=`Enter a normal weekly TAB, not your longest or heaviest: up to ${RH_MAX.kg} kg and ${RH_MAX.mi} miles.`;
function rhBase(date){const a=isoLocal(addD(parseD(date),-42)),E=efforts().filter(e=>e.kg>0&&e.date>=a&&e.date<=date);if(!E.length)return {kg:"",mi:""};
  const mid=k=>{const v=E.map(e=>e[k]).sort((x,y)=>x-y);return v[(v.length-1)>>1]};
  return {kg:Math.min(RH_MAX.kg,Math.round(mid("kg")*2)/2),mi:Math.min(RH_MAX.mi,Math.round(mid("mi")*2)/2)||.5}}
/* The last session is waiting for the next-morning answer */
const rhPend=()=>{const l=S.rehab&&S.rehab.log[0];return l&&!l.next?l:null};
/* Traffic light for one session: g = move on, a = repeat, r = step back. Stress fractures allow no pain at all. */
function rhLight(l,bone,tight){const p=+l.pain;
  if(bone)return p>0||l.next!=="same"?"r":"g";
  const [am,re]=tight?[2,4]:[4,6];if(p>=re||l.next==="worse")return "r";if(p>=am||l.next==="sore")return "a";return "g"}
/* The earliest day for the next jog or tab: 2 or 3 days after a jog, 7 between tabs, 3 from a tab to a jog, and at least 3 after a red */
function rhNextDue(){const R=S.rehab;if(R.stage<2)return null;const jg=rhI().jogGap||2,at=[2,3].map(st=>{const l=R.log.find(x=>x.stage===st);if(!l)return null;
    const gap=st===2?jg:R.stage===3?7:3;return addD(parseD(l.date),l.light==="r"?Math.max(3,gap):gap)}).filter(Boolean);
  return at.length?at.reduce((a,b)=>a>b?a:b):null}
/* More than two weeks since the last jog or tab: one step back for each two weeks missed */
function rhLapse(){const R=S.rehab,l=R.stage>=2&&R.stage<4&&R.log.find(x=>x.stage>=2);if(!l||!R.step||R.lapseOk===l.date)return null;const d=daysAgo(l.date);return d>14?{d,n:Math.min(R.step,Math.floor(d/14)),date:l.date}:null}
/* On hold: R.hold after flare-ups, R.why when a warning sign was ticked part-way through */
const rhHeld=()=>!!(S.rehab.hold||S.rehab.why);
function rhJogFrom(){const w=rhI().jogWait;return w&&!S.rehab.early?addD(parseD(S.rehab.inj),w):null}
function rhWarn(){const R=S.rehab,out=[],inS=daysAgo(R.since);
  if(R.stage===0&&inS>=14&&!rhI().bone)out.push("You've been settling this for two weeks or more. If it isn't clearly better, see a doctor or physio.");
  if(R.stage===1&&inS>=42)out.push("Six weeks on this stage. A physio can check your technique and what's holding you back.");
  const rec=R.log.filter(l=>l.stage===R.stage&&l.light).slice(0,3);if(R.stage>=2&&rec.length===3&&rec.every(l=>l.light==="a"))out.push("Three ambers in a row. You're not getting past this step, so go back a stage or see a physio.");
  return out}
const rhAsk=l=>daysAgo(l.date)>1?"How did it feel the next morning?":"How does it feel this morning?";
/* What to do today */
function rhToday(){const R=S.rehab,I=rhI(),pe=rhPend(),td=today();
  if(R.why)return {t:"On hold until it's been checked",s:"You ticked a warning sign.",rest:1,hold:1};
  if(pe&&daysAgo(pe.date)>=1)return {t:rhAsk(pe),s:"Compare it with the morning before your last rehab session. It decides your next step.",ask:1};
  if(R.hold)return {t:"On hold until it's been checked",s:rhI().bone?"You had pain at the stress fracture. Speak to whoever is treating you.":"Two flare-ups in two weeks. See a doctor or physio.",rest:1,hold:1};
  if(R.stage>=4)return {t:"Rehab finished",s:"Choose how to go back to your plan.",fin:1};
  if(R.stage<2)return {t:R.stage?"Strength work":"Settle it",s:`${(R.stage?I.ex2:I.ex1).length} exercises. No TABs or runs.`};
  if(pe)return {t:"Done for today",s:"Bergen will ask how it feels tomorrow morning.",rest:1};
  const jf=R.stage===2?rhJogFrom():null;if(jf&&jf>td)return {t:"Strength and brisk walking",s:`No jogging until ${fmtD(jf)}.`,rest:1};
  const due=rhNextDue();if(due&&due>td)return {t:"No impact today: strength or easy cross-training",s:`Next ${R.stage===2?"jog":"TAB"}: ${DAYSL[(due.getDay()+6)%7]} ${fmtD(due)}.`,rest:1};
  const lp=rhLapse();if(lp)return {t:"You've had a break",s:`It's ${lp.d} days since your last jog or TAB.`,lapse:lp};
  if(R.stage===2)return {t:rhJogTxt(RH_JOG[R.step]),s:"Flat, even ground, after a 5-minute walk.",go:1};
  if(!(+R.kg>0&&+R.mi>0))return {t:"Set your normal TAB",s:"Bergen works your steps out from it.",base:1};
  const x=rhLoadStep(R.step);return {t:`${x.mi} miles with ${x.kg} kg`,s:`${x.ground[0].toUpperCase()+x.ground.slice(1)}, ${x.pace.replace("-","–")} min/mile.`,go:1}}

/* ---------- actions ---------- */
let rhPick=null,rhFlags=new Set(),rhStep="pick",rhForm=null,rhPain=null,rhMsg="",rhArm=0,rhRe=false,rhWhy=null;
function rhStart(){const f=rhForm;S.rehab={id:rhPick,inj:f.inj,start:isoLocal(today()),since:isoLocal(today()),stage:0,step:0,ticks:{},log:[],kg:+f.kg||"",mi:+f.mi||"",wk:wkNow()};
  if(S.ease)S.ease=null;save();rhPick=null;rhStep="pick";rhFlags=new Set();rhMsg=""}
function rhSetStage(n){const R=S.rehab;R.stage=Math.max(0,Math.min(4,n));R.step=0;R.since=isoLocal(today());R.ticks={};rhPain=null}
function rhLog(){const R=S.rehab;if(rhHeld())return;if(rhPain==null){rhMsg="Pick your worst pain first.";return}
  R.log.unshift({date:isoLocal(today()),stage:R.stage,step:R.step,what:rhToday().t,pain:rhPain});R.log=R.log.slice(0,120);rhPain=null;rhMsg=""}
function rhAnswer(v){const R=S.rehab,l=rhPend();if(!l)return;l.next=v;l.light=rhLight(l,rhI().bone,rhI().tight);
  /* any pain at a stress fracture, or two flare-ups in two weeks, stops the plan until someone has looked at it */
  if(l.light==="r"&&(rhI().bone||R.log.filter(x=>x.light==="r"&&daysAgo(x.date)<=14&&!x.seen).length>=2))R.hold=true;
  if(l.stage!==R.stage)return;const last=R.stage===2?RH_JOG.length:rhLoads().length;
  if(l.light==="g"){R.step++;if(R.step>=last){rhSetStage(R.stage+1);if(R.stage===3)R.gate3=!rhI().gate3}rhMsg="Green: on to the next step."}
  else if(l.light==="a")rhMsg="Amber: repeat the same step next time.";
  else{const first=!R.step;R.step=Math.max(0,R.step-1);rhMsg=rhI().bone?"Red: stop loading it and speak to whoever is treating you.":first?`Red on the first step: rest it for at least 3 days. If it isn't settled by then, go back a stage.`:"Red: rest it for at least 3 days, then go back a step."}}
/* the first day for a plan tab: at least a week after the last rehab tab, and the next Monday if that falls on Friday to Sunday, so the first eased week is a real one */
const rhBackFrom=()=>{const l=S.rehab.log.find(x=>x.stage===3),w=l&&addD(parseD(l.date),7),d=w&&w>today()?w:today();return (d.getDay()+6)%7>3?addD(monday(d),7):d};
/* whole weeks away from the plan, counted to the week the first plan tab falls in */
const rhOut=()=>Math.max(0,Math.round((monday(rhBackFrom())-parseD(S.rehab.wk))/6048e5));
function rhFinish(v){const R=S.rehab,end=v==="end",from=end?today():rhBackFrom();S.rehabHist.unshift({id:R.id,start:R.start,end:isoLocal(today()),done:!end});S.rehabHist=S.rehabHist.slice(0,30);
  /* pathway: move the start date on by the weeks spent in rehab, so the plan carries on from the week you left */
  if(v==="resume"&&S.tier)S.tier.start=isoLocal(addD(parseD(S.tier.start),7*rhOut()));
  /* ending early still eases the plan back in, unless rehab was only opened for a few days */
  if(!end||rhDays()>=7)S.ease={wk:isoLocal(monday(from)),on:true,steps:RH_EASE,from:isoLocal(from)};S.rehab=null;rhRe=false;rhMsg="";save()}

/* ---------- screen ---------- */
const rhExs=list=>`<ul class="rh-ex">${list.map(([n,d,id])=>`<li><span><b>${esc(n)}</b><small>${esc(d)}</small></span>${id&&EX[id]?`<button class="btn" data-demo="${id}" aria-label="Demo: ${esc(n)}">Demo</button>`:""}</li>`).join("")}</ul>`;
const rhRules=(bone,tight)=>`<p>Score it without painkillers in you. They hide the warning.</p>`+(bone?`<div class="warn"><b>No pain allowed.</b> With a stress fracture, any pain at the spot, during or after, means stop and speak to your clinician.</div>`
  :`<div class="rh-rules"><div class="g"><b>${tight?"0–1":"0–3"}</b><span>Fine. Carry on if it's no worse the next morning.</span></div><div class="a"><b>${tight?"2–3":"4–5"}</b><span>Finish, then repeat the same step next time.</span></div><div class="r"><b>${tight?"4 or more":"6 or more"}</b><span>Stop. Rest at least 3 days, then go back a step.</span></div></div>`);
function rhFlagsHTML(id){const I=RH[id],F=[...(I?I.flags:[]),...RH_ANY];
  return {F,html:`<div class="rh-flags">${F.map(([t],i)=>`<label class="tog"><input type="checkbox" data-rhflag="${i}" ${rhFlags.has(i)?"checked":""}><span>${esc(t)}</span></label>`).join("")}</div>`,
   clinic:[...rhFlags].some(i=>F[i]&&F[i][1]==="clinic"),worst:[...rhFlags].map(i=>F[i]&&F[i][1]).filter(Boolean).sort((a,b)=>RH_RANK.indexOf(b)-RH_RANK.indexOf(a))[0]||null}}
function rhActHTML(w){const [h,p]=RH_ACT[w];return `<div class="warn rh-stop" role="alert"><b>${h}</b><p>${p}</p>${w==="clinic"?"":w==="999"?`<div class="ci-acts"><a class="btn solid" href="tel:999">Call 999</a><a class="btn" href="#sos">Emergency screen</a></div>`:`<div class="ci-acts"><a class="btn" href="tel:111">Call 111</a></div>`}</div>`}
/* Picks that show advice only. They can be read during rehab for something else. */
const RH_INFO=["acl","bone","hip","other"];
/* Torn ACL: what to expect, for someone under a surgeon or physio. Advice only, with no steps to log: the pace after an ACL tear is set by strength and hop tests that a clinician runs. */
const RH_ACL=[
 ["First weeks after the injury","Protect it, ice it through a towel for up to 20 minutes, wrap it and raise it. Use crutches if you're given them.","Swelling down, knee fully straight, walking without a limp. This matters whether or not you have surgery.","Heel slides, tightening your thigh with the leg straight, and straight leg raises, as your physio shows you."],
 ["First 6 weeks after surgery","Get up and walk as your physio advises, which also helps prevent blood clots. Don't drive until your medical team says you can.","Full straightening first, then the bend. Off crutches once you can lift the leg straight and walk normally.","The same early exercises, then heel raises, bridges and shallow squats. A static bike often comes in at about 4 weeks."],
 ["6 weeks to 3 months","No running, jumping, twisting or TABs yet, even if the knee feels good. The new ligament is still healing into the bone.","A controlled single-leg squat, and steady balance on that leg.","Leg press, squats, hamstring curls, step-ups and balance work, 2 to 4 times a week."],
 ["Jogging: 3 to 4 months at the earliest","Only once your physio has tested you. Start in a straight line on flat ground.","Little or no swelling, full movement, and thigh strength at least 80% of the other leg.","Walk and jog, then steady running. Keep the strength work going."],
 ["Sport and hard training: 9 months or later","Twisting, jumping, contact and rough ground come last, after your physio or surgeon clears you.","Strength and hop tests within 10% of the other leg, no giving way, and confidence in the knee.","Hopping, landing, changing direction. Rehab often takes a year in all."]];
const RH_ACLSRC=[["NHS: recovering from ACL surgery","https://www.nhs.uk/tests-and-treatments/acl-anterior-cruciate-ligament-surgery/recovering/"],["NHS: ACL surgery complications","https://www.nhs.uk/tests-and-treatments/acl-anterior-cruciate-ligament-surgery/complications/"],["NHS: knee pain","https://www.nhs.uk/conditions/knee-pain/"],["UK knee surgeons' best practice book for ACL injuries, 2020","https://www.boa.ac.uk/resource/best-practice-book-for-management-of-anterior-cruciate-ligament-injuries.html"],["Aspetar guideline on rehab after ACL surgery, 2023","https://pubmed.ncbi.nlm.nih.gov/36731908/"],["Surgery or rehab first: five-year trial, 2013","https://www.bmj.com/content/346/bmj.f232.abstract"],["Return to sport and re-injury, 2016","https://pmc.ncbi.nlm.nih.gov/articles/PMC4912389"],["Cambridge University Hospitals: ACL rehab","https://www.cuh.nhs.uk/patient-information/anterior-cruciate-ligament-acl-reconstruction-rehabilitation/"],["Chelsea and Westminster: ACL rehab","https://www.chelwest.nhs.uk/your-visit/patient-leaflets/aclr-the-rehabilitation-2024.pdf"],["North Cumbria: exercises before ACL surgery","https://www.ncic.nhs.uk/patients-visitors/patient-information-leaflets/Prehabilitation-Programme-for-an-Anterior-Cruciate-Ligament-ACL-injury"],["ACL tears and joining the UK Armed Forces, 2023","https://www.centreforevidence.org/article/20230126-anterior-cruciate-ligament-and-military-service-time-to-rethink"],["MOD entry standards for bones and joints, 2016","https://www.whatdotheyknow.com/request/medical_standards_regarding_musc/response/761800/attach/4/20160126%20JSP%20950%206%207%204%20ANNEX%20K%20MSK%20V%201.1%201%20Feb%2016.pdf"]];
function rhAclHTML(){return `<div class="card"><div class="ch"><h3>Torn ACL</h3></div>
    <div class="warn"><b>Follow your surgeon's or physio's plan</b><p>This is what to expect, so you can ask good questions. It isn't a plan to do on your own. Don't do your plan's TABs or runs until they clear you.</p></div>
    <h4>Not been seen yet?</h4><p>A pop, swelling within hours of a twist, and a knee that gives way are the usual signs. If it swelled up within hours, or you can't bend, straighten or stand on it, go to A&E or an urgent treatment centre today. Ask to be referred to a knee clinic: UK surgeons say you should be seen within 2 weeks. If you're still growing, ask for a specialist, because treatment is different.</p>
    <div class="ci-acts"><button class="btn" data-rh="back">Back</button></div></div>
   <div class="card"><div class="ch"><h3>Get help now</h3></div>
    <div class="warn rh-stop"><b>Call 999</b><p>Leg pain or swelling with chest pain or trouble breathing. Or the foot is numb, cold or blue, or the knee has changed shape.</p><b>Call 111 today</b><p>Throbbing or cramping in the leg. A high temperature, or feeling hot and shivery. Pus or oozing from the wound. A knee that's getting more painful, swollen or red. A knee that locks or gives way.</p><div class="ci-acts"><a class="btn solid" href="tel:999">Call 999</a><a class="btn" href="tel:111">Call 111</a></div></div></div>
   <div class="card"><div class="ch"><h3>Surgery or not?</h3></div><p>Both can work, and both need months of rehab. In a trial of young, active adults, starting with rehab gave results as good as early surgery five years on. About half of those who started with rehab went on to have surgery.</p>
    <p>A knee that keeps giving way can damage the cartilage, so tell your surgeon if it does. Tell them you carry heavy loads over rough ground, too. If surgery is booked, getting the knee straight and the thigh strong beforehand helps.</p></div>
   <div class="card"><div class="ch"><h3>What recovery looks like</h3></div><p>Times are for surgery and vary from person to person. Without surgery the order is the same, and your physio sets the pace. Passing the tests matters more than the date.</p>
    <ol class="rh-acl">${RH_ACL.map(([t,p,g,x])=>`<li><h4>${t}</h4><p>${p}</p><p><b>Aim for:</b> ${g}</p><p><b>Typical work:</b> ${x}</p></li>`).join("")}</ol>
    <p>If the knee is hotter, more swollen or sorer after a session, ease off and tell your physio.</p></div>
   <div class="card"><div class="ch"><h3>Getting back to TAB'ing</h3></div><p>Don't rush the last part. In a study of 106 athletes, each month they waited, up to 9 months after surgery, was linked to about half the rate of another knee injury.</p>
    <p>Bergen found no tested timetable for carrying weight after an ACL tear. The careful choice is to treat loaded TABs like twisting sport: not before 9 months, and only when your physio or surgeon agrees. Then ask them about this order:</p>
    <ul class="tlist"><li>Walk on flat paths with no weight, then on hills and rough ground.</li><li>Add a light bergen on flat paths, one TAB a week.</li><li>Raise distance or weight, never both in the same week.</li><li>Leave steep descents, rough ground with weight, and running with weight until last.</li></ul></div>
   <div class="card"><div class="ch"><h3>Joining or serving</h3></div><p><b>Joining:</b> a torn ACL can stop you joining. A 2023 military paper says UK Armed Forces policy ruled out applicants who'd had ACL surgery, and the 2016 rules covered any complete tear, operated on or not. Rules change, so ask your careers adviser before you train for a course, and be honest at your medical.</p><p><b>Serving:</b> your medics decide when you go back to load carrying and tests.</p></div>
   <div class="credit"><details><summary class="sum">Where the ACL advice comes from</summary><p>${RH_ACLSRC.map(([t,u])=>`<a href="${u}">${esc(t)}</a>`).join("; ")}.</p></details></div>`}
function rhSetupHTML(){
  if(rhStep==="pick")return `<div class="card"><div class="ch"><h3>What have you hurt?</h3></div>
    <div class="rh-pick">${Object.entries(RH).map(([k,I])=>`<button data-rhpick="${k}"><b>${I.name}</b><small>${I.sub}</small></button>`).join("")}<button data-rhpick="acl"><b>Torn ACL</b><small>Recovery advice, not a plan</small></button><button data-rhpick="bone"><b>Stress fracture</b><small>Known or suspected</small></button><button data-rhpick="hip"><b>Hip or groin pain</b><small>Needs checking first</small></button><button data-rhpick="other"><b>Something else</b><small>Or you're not sure</small></button></div></div>`;
  if(rhPick==="acl")return rhAclHTML();
  if(rhPick==="bone")return `<div class="card"><div class="ch"><h3>Stress fracture</h3></div><div class="warn"><b>Follow your clinician's plan, not Bergen's</b><p>If you think you have one, stop TAB'ing, running and jumping, and see a doctor, a physio or your unit's medics this week. If you can't put weight on it, go to A&E.</p><p>If the pain is in your groin or the front of your hip, call 111 or see your medics today, and keep your weight off that leg.</p></div><p style="margin-top:10px">Bergen doesn't have a rehab plan for this one. Some stress fractures heal badly and can break, so the way back has to come from whoever is treating you.</p><div class="ci-acts"><a class="btn" href="tel:111">Call 111</a><button class="btn" data-rh="back">Back</button></div></div>`;
  if(rhPick==="hip")return `<div class="card"><div class="ch"><h3>Hip or groin pain</h3></div>${rhActHTML("urgent")}<p style="margin-top:10px">Bergen doesn't have a rehab plan for this one, because it needs a proper diagnosis first.</p><div class="ci-acts"><button class="btn" data-rh="back">Back</button></div></div>`;
  if(rhPick==="other")return `<div class="card"><div class="ch"><h3>Something else</h3></div><p>If you're not sure what it is, get it looked at before you load it. A physio can tell you in one visit, and in many areas you can refer yourself to an NHS physio.</p><p>Read <a href="#recovery">Injuries</a> for the common ones and what they feel like. If you fall ill rather than get hurt, Bergen's "ease back in" option on Today covers the return.</p><div class="ci-acts"><button class="btn" data-rh="back">Back</button></div></div>`;
  const I=RH[rhPick],fl=rhFlagsHTML(rhPick);
  if(rhStep==="flags")return `<div class="card"><div class="ch"><h3>${I.name}: safety check</h3><span class="muted">1 of 2</span></div><p>Tick anything that's true now.</p>${fl.html}
    ${fl.worst?rhActHTML(fl.worst):""}
    ${I.bone?`<label class="tog rh-clear"><input type="checkbox" data-rhclear ${rhForm.clear?"checked":""}><span><b>A doctor or physio has diagnosed this and says I can start rehab</b></span></label>`:""}
    <div class="ci-acts"><button class="btn" data-rh="back">Back</button>${fl.worst?(fl.worst==="999"||fl.clinic?"":`<button class="btn" data-rh="cleared">I've been checked and told I can start rehab</button>`):`<button class="btn solid" data-rh="noflags"${I.bone&&!rhForm.clear?" disabled":""}>None of these apply</button>`}</div></div>`;
  return `<div class="card"><div class="ch"><h3>${I.name}: your details</h3><span class="muted">2 of 2</span></div>
    <div class="ci-grid"><div class="field"><label for="rhInj">When did it start?</label><input type="date" id="rhInj" data-rhf="inj" max="${isoLocal(today())}" value="${esc(rhForm.inj)}"></div>
      <div class="field"><label for="rhKg">Your normal bergen before this (kg)</label><input type="number" id="rhKg" data-rhf="kg" inputmode="decimal" min="1" max="${RH_MAX.kg}" step="0.5" value="${esc(rhForm.kg)}"></div>
      <div class="field"><label for="rhMi">Your normal TAB before this (${uName()})</label><input type="number" id="rhMi" data-rhf="mi" data-u="mi" inputmode="decimal" min="1" max="${uIn(RH_MAX.mi)}" step="any" value="${esc(uIn(rhForm.mi))}"></div></div>
    <p class="muted" style="font-size:var(--t3)">${rhForm.log?"Filled in from the middle of your last six weeks of TABs. Change it if it's wrong. ":""}The last stage builds you back up from these, so use a normal weekly TAB, not your longest or heaviest. ${esc(I.time)}</p>
    <p>While you're in rehab, Today shows your rehab in place of the plan. Your plan and log are kept. If you added the plan to your phone's calendar, those reminders will still show.</p>
    ${rhMsg?`<p class="warn" role="alert">${esc(rhMsg)}</p>`:""}
    <div class="ci-acts"><button class="btn" data-rh="back">Back</button><button class="btn solid" data-rh="start">Start rehab</button></div></div>`}
function rhGateHTML(list,n){const R=S.rehab,ok=list.every((_,i)=>R.ticks[i]);
  return `<h4>Before you move on</h4><div class="rh-flags">${list.map((g,i)=>`<label class="tog"><input type="checkbox" data-rhtick="${i}" ${R.ticks[i]?"checked":""}><span>${esc(g)}</span></label>`).join("")}</div>
   <div class="ci-acts"><button class="btn solid" data-rh="${n}"${ok?"":" disabled"}>${n==="gate3"?"Start the bergen steps":`Go to stage ${R.stage+2}`}</button></div>`}
function rhLogHTML(){const pe=rhPend();
  if(rhHeld()&&(S.rehab.why||!pe)){const w=S.rehab.why,T=rhToday();return (w?rhActHTML(w):"")+`<div class="card rh-now"><div class="ch"><h3>${T.t}</h3><span class="tag key">Hold</span></div><p>${T.s} No jogging and no TABs until then.</p>${w==="clinic"?`<p>Bergen's plan doesn't fit this one. End rehab below and follow your clinic's.</p>`:`<div class="ci-acts"><button class="btn" data-rh="unhold">I've been checked and told I can carry on</button></div>`}</div>`}
  if(pe&&daysAgo(pe.date)>=1)return `<div class="card rh-now"><div class="ch"><h3>${rhAsk(pe)}</h3></div><p>You did "${esc(pe.what)}" on ${fmtD(parseD(pe.date))}, with pain at ${+pe.pain} out of 10. Compare the morning after with the morning before.</p>
    <div class="rh-ans"><button class="btn" data-rhans="same">Same or better</button><button class="btn" data-rhans="sore">A bit sore, gone within a day</button><button class="btn" data-rhans="worse">Worse, or still sore after a day</button></div></div>`;
  if(pe)return `<div class="card rh-now"><div class="ch"><h3>Session logged</h3></div><p>${rhLight({pain:pe.pain,next:"same"},rhI().bone,rhI().tight)==="r"?`<b>That was too much pain.</b> ${rhI().bone?"Stop loading it, keep off it as much as you can, and call whoever is treating you.":"Rest it for the next 3 days."} `:""}Bergen will ask how it feels tomorrow morning, then set your next step.</p><div class="ci-acts"><button class="btn" data-rh="undo">Undo</button></div></div>`;
  const T=rhToday();
  if(T.lapse)return `<div class="card rh-now"><div class="ch"><h3>${T.t}</h3><span class="tag key">Today</span></div><p>${T.s} You lose some of what you built in that time, so start ${T.lapse.n===1?"one step":`${T.lapse.n} steps`} back.</p><div class="ci-acts"><button class="btn solid" data-rh="lapse">Go back ${T.lapse.n===1?"a step":`${T.lapse.n} steps`}</button><button class="btn" data-rh="lapseok">I kept it up elsewhere: stay on this step</button></div></div>`;
  if(!T.go)return T.base?`<div class="card rh-now"><div class="ch"><h3>Set your normal TAB</h3></div><div class="ci-grid"><div class="field"><label for="rhKg">Bergen before the injury (kg)</label><input type="number" id="rhKg" data-rhb="kg" inputmode="decimal" min="1" max="${RH_MAX.kg}" step="0.5"></div><div class="field"><label for="rhMi">Distance before the injury (${uName()})</label><input type="number" id="rhMi" data-rhb="mi" data-u="mi" inputmode="decimal" min="1" max="${uIn(RH_MAX.mi)}" step="any"></div></div><div class="ci-acts"><button class="btn solid" data-rh="base">Work out my steps</button></div></div>`
    :`<div class="card rh-now"><div class="ch"><h3>${esc(T.t)}</h3><span class="tag sup">Today</span></div><p>${esc(T.s)}</p>${S.rehab.stage===2&&rhJogFrom()&&rhJogFrom()>today()?`${rhEarlyHTML()}`:""}</div>`;
  return `<div class="card rh-now"><div class="ch"><h3>${esc(T.t)}</h3><span class="tag key">Today</span></div><p>${esc(T.s)}</p>
    ${S.rehab.stage===3?`<a class="btn solid" href="#track" data-trk="rehab:${S.rehab.step}">Record it</a>`:""}
    <h4>When you've done it: worst pain, 0 to 10</h4><div class="scale rh-pain" role="group" aria-label="Worst pain">${Array.from({length:11},(_,i)=>`<button data-rhpain="${i}" aria-pressed="${rhPain===i}">${i}</button>`).join("")}</div>
    ${rhMsg?`<p class="warn" role="alert">${esc(rhMsg)}</p>`:""}<div class="ci-acts"><button class="btn${S.rehab.stage===3?"":" solid"}" data-rh="log">Save</button></div></div>`}
const rhEarlyHTML=()=>`<label class="tog"><input type="checkbox" data-rhearly ${S.rehab.early?"checked":""}><span>My physio says I can start jogging sooner</span></label>`;
/* a fresh sprain or strain: the NHS steps for the first 2 to 3 days */
const rhAcuteHTML=()=>rhI().acute&&daysAgo(S.rehab.inj)<=3?`<div class="warn"><b>First 2 to 3 days:</b> protect it, rest it, and raise it when you sit. Ice it through a tea towel for up to 20 minutes every 2 to 3 hours, and wrap it for support in the day. Avoid heat, alcohol and massage. Start the exercises below once you can move it without pain stopping you.</div>`:"";
function rhStageHTML(){const R=S.rehab,I=rhI(),xt="<b>Stay fit:</b> swim, cycle or row, as long as it doesn't bring the pain on. Train everything that isn't hurt.";
  if(R.stage===0)return `<div class="card"><div class="ch"><h3>Settle it</h3></div><p>No TABs, runs or jumps${I.bone?", and nothing your clinician has ruled out":""}. Walk as much as is comfortable. ${xt}</p>${rhAcuteHTML()}${rhExs(I.ex1)}${I.note1?`<p class="warn">${I.note1}</p>`:""}${rhGateHTML(I.gate1,"next")}</div>`;
  if(R.stage===1)return `<div class="card"><div class="ch"><h3>Build strength</h3></div><p>Still no TABs or runs. Build up to a brisk 45-minute walk with no weight. ${xt}</p>${rhExs(I.ex2)}${I.note2?`<p class="warn">${I.note2}</p>`:""}${rhGateHTML(I.gate2,"next")}</div>`;
  const steps=(list,txt)=>`<ol class="rh-steps">${list.map((x,i)=>`<li class="${i<R.step?"done":i===R.step?"now":""}"${i===R.step?' aria-current="step"':""}>${txt(x,i)}</li>`).join("")}</ol>`;
  if(R.stage===2)return `<div class="card"><div class="ch"><h3>Walk to jog</h3><span class="muted">Step ${R.step+1} of ${RH_JOG.length}</span></div><p>${I.jogGap===3?"Leave 2 clear days between jogs, because a sore tendon needs longer to recover. Stay":"Every other day at most,"} on flat, even ground, at about half your usual effort. Keep the strength work going on the days between.</p>${steps(RH_JOG,rhJogTxt)}${R.early&&addD(parseD(R.inj),I.jogWait||0)>today()?rhEarlyHTML():""}<details><summary class="sum">Strength to keep doing</summary>${rhExs(I.ex2)}</details></div>`;
  if(R.stage===3){if(I.gate3&&!R.gate3)return `<div class="card"><div class="ch"><h3>Back under the bergen</h3></div>${rhGateHTML(I.gate3,"gate3")}</div>`;
    return `<div class="card"><div class="ch"><h3>Back under the bergen</h3><span class="muted">Step ${R.step+1} of ${rhLoads().length}</span></div><p>One TAB a week, then 2 or 3 days before you jog or train legs hard. More than about four TABs a month adds injury risk without making you fitter. ${I.backFirst?"Pace and hills come up before the weight does.":"Distance or weight goes up, never both, by about a tenth of your normal TAB at most."} Weight excludes water.</p>
    ${+R.kg>0&&+R.mi>0?steps(rhLoads(),(_,i)=>{const x=rhLoadStep(i);return `<b>${x.mi} miles, ${x.kg} kg</b> <small>${x.ground}, ${x.pace.replace("-","–")} min/mile</small>`})+`<p class="muted" style="font-size:var(--t3)">Worked out from your normal TAB of ${+(+R.mi).toFixed(1)} miles with ${fmtKg(+R.kg)} kg. <button class="exname" data-rh="rebase">Change it</button></p>`:""}<details><summary class="sum">Strength to keep doing</summary>${rhExs(I.ex2)}</details></div>`}
  const tr=S.tier&&TIER[S.tier.id]&&!S.bac&&!S.sel,out=rhOut();
  return `<div class="card rh-now"><div class="ch"><h3>You're back</h3><span class="tag sup">Rehab finished</span></div><p>You've carried 80% of your normal weight over your normal ground. Your next TAB is from <b>${fmtD(rhBackFrom())}</b>, at least a week after your last one. Your plan's TABs are cut to about 70% of the distance and 85% of the weight that week, and 85% and 95% the week after, then it goes back to normal. If the plan has two or three TABs a week, do one the first week and add the others one week at a time.</p>
    ${tr&&out?`<p>You were away from your pathway for ${out} week${out===1?"":"s"}.</p>`:""}${!tr&&(S.bac||S.sel||S.cprep.date)?`<p>Your course date hasn't moved, so the plan has carried on without you. If its weights are well above your last rehab TAB, stay lighter, and talk to your PTI about whether the date still works.</p>`:""}
    <div class="ci-acts">${tr&&out?`<button class="btn solid" data-rhfin="resume">Pick up where I left off</button>${out<=2?`<button class="btn" data-rhfin="now">Join the plan at this week</button>`:""}`:`<button class="btn solid" data-rhfin="now">Go back to my plan</button>`}</div></div>`}
function renderRehab(){const box=$("#rehabBox");if(!box)return;
  const src=`<div class="credit"><p>A physio hasn't reviewed this plan yet. If yours tells you something different, follow them.</p><details><summary class="sum">Where this comes from</summary><p>The warning signs, tests, pain limits and walk-jog steps are based on: ${RH_SRC.map(([t,u])=>`<a href="${u}">${esc(t)}</a>`).join("; ")}. Where these disagree, Bergen takes the more careful one. Some sets, reps and tests are Bergen's own, and so are the exact bergen weights and distances, because nobody publishes a tested plan for getting back to loaded marching.</p></details></div>`;
  if(!rhOn()||RH_INFO.includes(rhPick)){box.innerHTML=rhSetupHTML()+(rhStep==="pick"&&S.rehabHist.length?`<div class="card"><div class="ch"><h3>Past injuries</h3></div><ul class="tlist">${S.rehabHist.map(h=>`<li>${esc(RH[h.id]?RH[h.id].name:"Injury")}: ${fmtD(parseD(h.start))} to ${fmtD(parseD(h.end))}${h.done?"":", stopped early"}</li>`).join("")}</ul></div>`:"")+src;return}
  const R=S.rehab,I=rhI();
  if(rhRe){const fl=rhFlagsHTML(R.id);box.innerHTML=`<div class="card"><div class="ch"><h3>Safety check</h3></div><p>Tick anything that's true now.</p>${fl.html}${fl.worst?rhActHTML(fl.worst):""}<div class="ci-acts"><button class="btn solid" data-rh="reclose">${fl.worst?"Close: keep my rehab on hold":"None of these: back to my rehab"}</button></div></div>`;return}
  const hist=R.log.filter(l=>l.next);
  box.innerHTML=`<div class="card"><div class="ch"><h3>${I.name}</h3><span class="muted">Day ${rhDays()+1}</span></div>
      <ol class="rh-track" aria-label="Stages">${RH_STAGES.map((s,i)=>`<li class="${i<R.stage?"done":i===R.stage?"now":""}"${i===R.stage?' aria-current="step"':""}><i></i>${s}</li>`).join("")}</ol><p class="muted" style="font-size:var(--t3)">${esc(I.time)}</p></div>
    ${rhWarn().map(w=>`<div class="warn" role="alert">${esc(w)}</div>`).join("")}
    ${rhMsg&&!rhToday().go&&!rhToday().hold?`<div class="warn ok" role="status">${esc(rhMsg)}</div>`:""}
    ${rhHeld()||rhPend()||(R.stage>=2&&R.stage<4&&!(R.stage===3&&I.gate3&&!R.gate3))?rhLogHTML():""}${rhHeld()?"":rhStageHTML()}
    ${R.stage<4?`<div class="card"><div class="ch"><h3>How much pain is OK?</h3></div>${rhRules(I.bone,I.tight)}</div>`:""}
    ${hist.length?`<div class="card"><details><summary class="sum">Session history (${hist.length})</summary><div class="tbl"><table class="stack"><thead><tr><th>Date</th><th>Session</th><th>Pain</th><th>Result</th></tr></thead><tbody>${hist.slice(0,30).map(l=>`<tr><td>${fmtD(parseD(l.date))}</td><td>${esc(l.what)}</td><td class="num">${+l.pain}</td><td>${{g:"Green",a:"Amber",r:"Red"}[l.light]}</td></tr>`).join("")}</tbody></table></div></details></div>`:""}
    <div class="card"><div class="ch"><h3>Something changed?</h3></div><div class="ci-acts"><button class="btn" data-rh="recheck">It's worse or different</button>${R.stage>0&&R.stage<4?`<button class="btn" data-rh="prev">Go back a stage</button>`:""}<button class="btn" data-rh="end">${Date.now()-rhArm<4000?"Tap again to end rehab":"End rehab"}</button></div><p class="muted" style="font-size:var(--t3)">Ending rehab brings your plan's TABs back. Do it only if you're better, or someone treating you has given you another plan.</p></div>${src}`}

/* ---------- Today and Plan ---------- */
/* the two eased weeks after rehab, on Today */
function rhEaseTxt(){const E=S.ease,late=E.wk>wkNow(),w=easeWk();
  return `${E.from&&parseD(E.from)>today()?`Leave your next TAB until ${fmtD(parseD(E.from))}, at least a week after your last one. `:""}${w===0?`Do one of the plan's TABs ${late?"next week":"this week"} and skip the others. ${late?"The week after, they":"Next week they"} go up again.`:"Do no more than two TABs this week. Next week the plan goes back to normal."}`}
function rhBanner(link){if(!rhOn())return "";const R=S.rehab;return `<div class="card injury rh-banner"><div class="ch"><h3>In rehab: ${rhI().name.toLowerCase()}</h3><span class="tag key">${R.stage<4?`Stage ${R.stage+1} of 4`:"Finished"}</span></div><p>Your plan is on hold. Don't do its TABs, runs or jumps until you've finished rehab.</p>${link?`<a class="btn" href="#rehab">Open rehab</a>`:""}</div>`}
/* folds the plan's sessions away on Today while rehab is on */
const rhFold=h=>rhOn()&&h?`<details class="rh-fold"><summary class="sum">See what the plan had (on hold)</summary>${h}</details>`:h;

document.addEventListener("click",ev=>{const t=ev.target;let hit=true;
  const pk=t.closest("[data-rhpick]"),b=t.closest("[data-rh]"),pn=t.closest("[data-rhpain]"),an=t.closest("[data-rhans]"),fin=t.closest("[data-rhfin]");
  if(pk){const info=RH_INFO.includes(pk.dataset.rhpick);if(rhOn()&&!info&&pk.dataset.rhpick!==S.rehab.id)toast(`You're already in rehab for ${rhI().name.toLowerCase()}. End that first to start another.`);
    if(!rhOn()||info){rhPick=pk.dataset.rhpick;rhStep="flags";rhFlags=new Set();rhMsg="";const d=isoLocal(today()),bs=rhBase(d);rhForm={inj:d,kg:bs.kg,mi:bs.mi,log:!!bs.kg,clear:false}}
    if(pk.tagName==="A")return renderRehab()}
  else if(pn){rhPain=+pn.dataset.rhpain;rhMsg=""}
  else if(an){rhAnswer(an.dataset.rhans);save()}
  else if(fin){rhFinish(fin.dataset.rhfin);renderAll();toast("Back on the plan, eased in over two weeks");location.hash="#today";return}
  else if(b&&!b.disabled){const a=b.dataset.rh,R=S.rehab;
    if(a!=="end")rhArm=0;
    if(a==="back"){if(rhStep==="details"&&rhPick)rhStep="flags";else{rhStep="pick";rhPick=null}rhMsg=""}
    if(a==="noflags"||a==="cleared"){rhStep="details"}
    if(a==="start"){if(!rhForm.inj||rhForm.inj>isoLocal(today())){rhMsg="Enter the date it started."}
      else if((rhForm.kg||rhForm.mi)&&rhBadBase(+rhForm.kg,+rhForm.mi))rhMsg=RH_BASETXT;
      else rhStart()}
    if(a==="next"){rhMsg="";rhSetStage(R.stage+1)}
    if(a==="unhold"&&R.why!=="clinic"){R.hold=false;R.why=null;R.log.forEach(l=>{l.seen=1});rhMsg=""}
    if(a==="gate3"){R.gate3=true;R.ticks={}}
    if(a==="prev"){rhMsg="";rhSetStage(Math.min(R.stage,4)-1)}
    if(a==="lapse"||a==="lapseok"){const l=rhLapse();if(l){if(a==="lapse")R.step-=l.n;R.lapseOk=l.date}rhMsg=""}
    if(a==="log")rhLog();
    if(a==="undo"&&rhPend())R.log.shift();
    if(a==="base"){const k=+$("#rhKg").value,m=+uVal($("#rhMi"));if(!rhBadBase(k,m)){R.kg=k;R.mi=m}else{toast(uText(RH_BASETXT));return}}
    if(a==="rebase"){R.kg="";R.mi=""}
    if(a==="recheck"){rhRe=true;rhWhy=R.why||null;rhFlags=new Set()}
    if(a==="reclose"){rhRe=false;rhFlags=new Set()}
    if(a==="end"){if(Date.now()-rhArm<4000){rhArm=0;rhFinish("end");renderAll()}else rhArm=Date.now()}
    save()}
  else hit=false;
  if(!hit)return;renderRehab();
  if((pk||(b&&["back","noflags","cleared","start","next","prev","recheck","reclose"].includes(b.dataset.rh)))){window.scrollTo(0,0);const h=$("#rehabBox h3");if(h){h.tabIndex=-1;h.focus({preventScroll:true})}}});
document.addEventListener("change",ev=>{const d=ev.target.dataset;if(!d)return;
  if(d.rhflag!==undefined){const i=+d.rhflag;ev.target.checked?rhFlags.add(i):rhFlags.delete(i);
    /* part-way through rehab a ticked warning sign puts the plan on hold straight away, even if you leave the screen */
    if(rhRe&&rhOn()){const w=rhFlagsHTML(S.rehab.id).worst;S.rehab.why=RH_RANK.indexOf(w)>RH_RANK.indexOf(rhWhy)?w:rhWhy;save()}
    renderRehab();const e=$(`[data-rhflag="${i}"]`);if(e)e.focus({preventScroll:true})}
  if(d.rhclear!==undefined){rhForm.clear=ev.target.checked;renderRehab()}
  if(d.rhtick!==undefined&&S.rehab){S.rehab.ticks[d.rhtick]=ev.target.checked;save();renderRehab();const e=$(`[data-rhtick="${d.rhtick}"]`);if(e)e.focus({preventScroll:true})}
  if(d.rhearly!==undefined&&S.rehab){S.rehab.early=ev.target.checked;save();renderRehab()}});
document.addEventListener("input",ev=>{const d=ev.target.dataset;if(!d||!d.rhf||!rhForm)return;rhForm[d.rhf]=uVal(ev.target);
  /* a different start date changes which tabs came before the injury; anything typed in by hand stays */
  if(d.rhf!=="inj")rhForm.log=false;else if(rhForm.log&&/^20\d\d-/.test(rhForm.inj)){const bs=rhBase(rhForm.inj);if(bs.kg){rhForm.kg=bs.kg;rhForm.mi=bs.mi;$("#rhKg").value=bs.kg;$("#rhMi").value=uIn(bs.mi)}}});
/* advice opened during rehab for something else doesn't hide that rehab next time */
window.addEventListener("hashchange",()=>{if(rhOn()&&location.hash!=="#rehab")rhPick=null});
