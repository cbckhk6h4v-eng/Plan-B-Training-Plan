/* ================= map reading quiz =================
   Rounds of short questions on three topics. Each topic has several skills, and every answer is kept against its skill
   (the last QZ_KEEP of them, in bhp:mapquiz), so the scores show which skills are weak.
   - Grid references and some bearings reuse the question makers from the navigation drills (makeDrill, navDrill, grSVG).
   - Contour pictures are drawn from made-up ground: a height function on a 1 km square. Answers are worked out from the same
     heights, and a picture is thrown away and redrawn if its answer isn't clear cut.
   A new skill needs an entry in QZ_SKILLS with a make() that returns {q, svg, opts, right, why}, or null to be asked again. */
const QZ_KEEP=10,QZ_MIN=3,QZ_WEAK=70;
const QZ_TOPICS=[["grid","Grid references"],["cont","Contours"],["brg","Bearings"]];
const qzRand=(a,b)=>a+Math.random()*(b-a),qz3=n=>String(((Math.round(n)%360)+360)%360).padStart(3,"0")+"°";
const qzAng=(a,b)=>{const d=Math.abs(a-b)%360;return Math.min(d,360-d)};
const qzDist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const qzMC=(right,wrong,o={})=>{const opts=shuffle([right,...wrong]);return {...o,opts,right:opts.indexOf(right)}};

/* ---------- made-up ground ---------- */
const QZN=60,QZW=240; /* height samples across the square, and its drawn width */
/* f(x, y) gives metres for x east and y north, both 0 to 1 km. Returns null if the ground is too flat or too steep to draw clearly. */
function qzGround(f){
  const p=[1,2,3,4].map(()=>qzRand(0,6.28)),H=[],n=QZN;
  const h=(x,y)=>f(x+.02*Math.sin(7*y+p[0]),y+.02*Math.sin(7*x+p[1]))+3*Math.sin(9*x+p[2])*Math.sin(8*y+p[3]);
  let lo=1e9,hi=-1e9,steep=0;
  for(let j=0;j<=n;j++){H.push([]);for(let i=0;i<=n;i++){let v=h(i/n,j/n);if(Math.abs(v/10-Math.round(v/10))<1e-4)v+=.01;H[j].push(v);lo=Math.min(lo,v);hi=Math.max(hi,v);
    if(i)steep=Math.max(steep,Math.abs(v-H[j][i-1])*n);if(j)steep=Math.max(steep,Math.abs(v-H[j-1][i])*n)}}
  if(lo<20||hi-lo<70||steep>480)return null;
  return {h,H,lo,hi,grad:(x,y)=>{const d=.02;return {x:(h(x+d,y)-h(x-d,y))/(2*d),y:(h(x,y+d)-h(x,y-d))/(2*d)}}};
}
/* One contour level as joined-up lines of {x, y} points (marching squares). */
function qzLines(g,level){
  const H=g.H,n=QZN,links=new Map(),pts=new Map();
  const cut=(i,j,di,dj)=>{const k=`${i},${j},${di}`;if(!pts.has(k)){const a=H[j][i],b=H[j+dj][i+di],t=(level-a)/(b-a);pts.set(k,{x:(i+di*t)/n,y:(j+dj*t)/n});links.set(k,[])}return k};
  const join=(a,b)=>{links.get(a).push(b);links.get(b).push(a)};
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    const up=(a,b)=>H[j+a][i+b]>level,sw=up(0,0),se=up(0,1),nw=up(1,0),ne=up(1,1),e={};
    if(sw!==se)e.s=cut(i,j,1,0);if(nw!==ne)e.n=cut(i,j+1,1,0);if(sw!==nw)e.w=cut(i,j,0,1);if(se!==ne)e.e=cut(i+1,j,0,1);
    const k=Object.values(e);if(k.length===2)join(k[0],k[1]);
    else if(k.length===4){const mid=(H[j][i]+H[j][i+1]+H[j+1][i]+H[j+1][i+1])/4>level;if(mid===sw){join(e.s,e.e);join(e.n,e.w)}else{join(e.s,e.w);join(e.n,e.e)}}}
  const seen=new Set(),out=[];
  const walk=s=>{const line=[];let k=s;while(k!=null){seen.add(k);line.push(pts.get(k));k=links.get(k).find(x=>!seen.has(x))}if(links.get(s).length===2)line.push(pts.get(s));out.push(line)};
  for(const [k,l] of links)if(l.length===1&&!seen.has(k))walk(k);
  for(const k of links.keys())if(!seen.has(k))walk(k);
  return out;
}
/* The picture. marks: lettered points; legs: lettered lines. Returns the drawing and the heights that got a number. */
function qzMap(g,{marks=[],legs=[],label="Contour map to read"}={}){
  const X=x=>(x*QZW).toFixed(1),Y=y=>((1-y)*QZW).toFixed(1),nums=[],at=[];let s="";
  const tag=p=>({x:p.x+.045,y:p.y+.03}),busy=[...marks,...marks.map(tag),...legs.filter(l=>l.l).map(l=>tag(l.b)),...legs.flatMap(l=>[0,.25,.5,.75,1].map(t=>({x:l.a.x+(l.b.x-l.a.x)*t,y:l.a.y+(l.b.y-l.a.y)*t})))];
  for(let v=Math.ceil(g.lo/10)*10;v<g.hi;v+=10){const idx=v%50===0;
    for(const line of qzLines(g,v)){
      s+=`<path d="M${line.map(p=>X(p.x)+" "+Y(p.y)).join("L")}" fill="none" stroke="#b9784a" stroke-width="${idx?1.7:.7}" stroke-linejoin="round"/>`;
      if(!idx||line.length<12)continue;
      const ok=line.map((p,i)=>[p,Math.abs(i-line.length/2)]).filter(([p])=>p.x>.08&&p.x<.92&&p.y>.06&&p.y<.94&&busy.every(b=>qzDist(b,p)>.085)&&at.every(b=>qzDist(b,p)>.12)).sort((a,b)=>a[1]-b[1])[0];
      if(ok){const p=ok[0],d=g.grad(p.x,p.y);at.push(p);nums.push([v,p,Math.atan2(d.x,d.y)*180/Math.PI])}}}
  /* The top of each number faces uphill, as on an OS map. */
  s+=nums.map(([v,p,a])=>`<text class="qh" transform="translate(${X(p.x)} ${Y(p.y)}) rotate(${a.toFixed(0)})" y="3.3">${v}</text>`).join("");
  s+=legs.map(l=>`<line x1="${X(l.a.x)}" y1="${Y(l.a.y)}" x2="${X(l.b.x)}" y2="${Y(l.b.y)}" stroke="#1e4d9c" stroke-width="2.2" stroke-linecap="round"/>${l.l?`<text class="ql" x="${+X(l.b.x)+5}" y="${+Y(l.b.y)+4}">${l.l}</text>`:""}`).join("");
  s+=marks.map(m=>`<circle cx="${X(m.x)}" cy="${Y(m.y)}" r="${m.r||4}" fill="#1e4d9c" stroke="#fff" stroke-width="1.2"/>${m.l?`<text class="ql" x="${+X(m.x)+(m.x>.88?-15:6)}" y="${+Y(m.y)+(m.y>.9?13:-5)}">${m.l}</text>`:""}`).join("");
  return {nums:new Set(nums.map(x=>x[0])),svg:`<svg viewBox="0 0 ${QZW} ${QZW+16}" role="img" aria-label="${esc(label)}">${s}<rect y="${QZW}" width="${QZW}" height="16" fill="#e9e4d3"/><text x="${QZW/2}" y="${QZW+11}" text-anchor="middle">1 km across · north is up · contours every 10 m</text></svg>`};
}
const qzHill=(a,x,y,r)=>(X,Y)=>a*Math.exp(-((X-x)**2+(Y-y)**2)/(r*r));
function qzHills(){
  const base=qzRand(150,550),tx=qzRand(-90,90),ty=qzRand(-90,90),hs=Array.from({length:2+Math.floor(Math.random()*2)},()=>qzHill(qzRand(60,130),qzRand(.1,.9),qzRand(.1,.9),qzRand(.18,.32)));
  return qzGround((x,y)=>base+tx*x+ty*y+hs.reduce((a,f)=>a+f(x,y),0));
}
/* Heights along a straight line, and its climbs and drops with wobbles under tol metres ignored. */
const qzAlong=(g,a,b,n=50)=>Array.from({length:n+1},(_,i)=>g.h(a.x+(b.x-a.x)*i/n,a.y+(b.y-a.y)*i/n));
function qzLegs(hs,tol){
  const out=[];let lo=hs[0],hi=hs[0],dir=0,from=hs[0];
  for(const h of hs){
    if(!dir){lo=Math.min(lo,h);hi=Math.max(hi,h);if(h-lo>tol){dir=1;from=lo;hi=h}else if(hi-h>tol){dir=-1;from=hi;lo=h}}
    else if(dir>0){if(h>hi)hi=h;else if(hi-h>tol){out.push(hi-from);from=hi;lo=h;dir=-1}}
    else{if(h<lo)lo=h;else if(h-lo>tol){out.push(lo-from);from=lo;hi=h;dir=1}}}
  if(dir)out.push((dir>0?hi:lo)-from);return out;
}
const qzPt=(m=.1)=>({x:qzRand(m,1-m),y:qzRand(m,1-m)});
const qzM=v=>`${Math.round(v/10)*10} m`;

/* ---------- contour questions ---------- */
const QZ_FEAT={Spur:"The lines bulge towards lower ground, so high ground sticks out from the hillside with a drop on three sides.",
  "Re-entrant":"The lines bulge towards higher ground, so a small valley cuts back into the hillside. Streams often start in one.",
  "Col (saddle)":"It's the low point between two higher tops, with the ground dropping away on the other two sides.",
  "Hilltop":"The lines close in rings and the numbers rise towards the middle."};
function qzFeature(){
  const kind=pick(Object.keys(QZ_FEAT)),a=qzRand(0,6.28),c=Math.cos(a),s=Math.sin(a),base=qzRand(250,600),m={x:qzRand(.42,.58),y:qzRand(.42,.58)},w=qzRand(.15,.2),k=qzRand(55,80),fall=qzRand(150,190);
  const uv=(x,y)=>[(x-m.x)*c+(y-m.y)*s,-(x-m.x)*s+(y-m.y)*c],bump=v=>k*Math.exp(-((v/w)**2)); /* u runs along the feature, v across it */
  const F={Spur:(u,v)=>-fall*u+bump(v),"Re-entrant":(u,v)=>-fall*u-bump(v),
    "Col (saddle)":(u,v)=>95*(Math.exp(-((u-.34)**2+v*v)/.05)+Math.exp(-((u+.34)**2+v*v)/.05))-150*v*v,
    Hilltop:(u,v)=>-40*u+130*Math.exp(-(u*u/.07+v*v/.045))}[kind];
  const g=qzGround((x,y)=>base+F(...uv(x,y)));if(!g)return null;
  /* Check the ground really is that shape where the mark is. */
  const p={...m,l:"X"},h0=g.h(p.x,p.y),off=(u,v)=>g.h(p.x+u*c-v*s,p.y+u*s+v*c)-h0,d=.14,al=[off(d,0),off(-d,0)],ac=[off(0,d),off(0,-d)],up=x=>x>=8,dn=x=>x<=-8;
  const good={Spur:dn(al[0])&&up(al[1])&&ac.every(dn),"Re-entrant":dn(al[0])&&up(al[1])&&ac.every(up),"Col (saddle)":al.every(up)&&(ac.every(x=>x<=-3))&&off(0,.25)<-10&&off(0,-.25)<-10,Hilltop:[...al,...ac].every(dn)}[kind];
  const map=qzMap(g,{marks:[p],label:"Contour map with a point marked X"});if(!good||map.nums.size<2)return null;
  return qzMC(kind,Object.keys(QZ_FEAT).filter(x=>x!==kind),{q:"What's the feature at X? Read the height numbers to see which way is up.",svg:map.svg,why:QZ_FEAT[kind]});
}
function qzHeight(){
  const g=qzHills();if(!g)return null;
  const levels=[];for(let v=Math.ceil(g.lo/10)*10;v<g.hi;v+=10)if(v%50)levels.push(v);
  const v=pick(levels),line=pick(qzLines(g,v));if(!line||line.length<10)return null;
  const p=line[Math.floor(line.length*qzRand(.3,.7))],d=g.grad(p.x,p.y),st=Math.hypot(d.x,d.y);if(p.x<.12||p.x>.88||p.y<.12||p.y>.88||st<90||st>240)return null;
  const map=qzMap(g,{marks:[{...p,r:3.2}],label:"Contour map with a dot on a contour line"}),near=Math.round(v/50)*50;if(map.nums.size<2||!map.nums.has(near))return null;
  const opts=uniqOpts(v,[2*near-v,...shuffle([v+10,v-10,v+20,v-20])].filter(x=>x>0),(a,b)=>a===b).map(x=>x+" m"),n=Math.abs(v-near)/10;
  return qzMC(opts[0],opts.slice(1),{q:"The dot is on a contour line. How high is it?",svg:map.svg,why:`The nearest thick line is ${near} m. The dot is ${n} line${n>1?"s":""} ${v>near?"uphill":"downhill"} from it, and each line is 10 m, so it's at ${v} m. The numbers are printed with their tops facing uphill.`});
}
const QZ_DIR=["north","north-east","east","south-east","south","south-west","west","north-west"];
function qzAspect(){
  const g=qzHills();if(!g)return null;
  const p=qzPt(.18),down=(x,y)=>{const d=g.grad(x,y);return (Math.atan2(-d.x,-d.y)*180/Math.PI+360)%360},a=down(p.x,p.y),d=g.grad(p.x,p.y),st=Math.hypot(d.x,d.y),i=Math.round(a/45)%8;
  if(st<130||st>420||qzAng(a,i*45)>12||[[.05,0],[-.05,0],[0,.05],[0,-.05]].some(([x,y])=>qzAng(down(p.x+x,p.y+y),a)>25))return null;
  const map=qzMap(g,{marks:[{...p,l:"X"}],label:"Contour map with a point marked X"}),D=k=>QZ_DIR[(i+k)%8],cap=t=>t[0].toUpperCase()+t.slice(1);if(map.nums.size<2)return null;
  return qzMC(cap(D(0)),[4,2,6].map(k=>cap(D(k))),{q:"Which way does the slope face at X?",svg:map.svg,
    why:`A slope faces the way it drops, straight across the contours. Here the ground is higher to the ${D(4)} and lower to the ${D(0)}, so it faces ${D(0)}. Checking that against your compass is a quick way to confirm which slope you're on.`});
}
const QZ_WALK={u:"Climbs all the way",d:"Drops all the way",ud:"Climbs, then drops",du:"Drops, then climbs"};
/* A line across the ground with a clear pattern of climbs and drops. */
function qzCross(g,min,want){
  for(let i=0;i<40;i++){const a=qzPt(),b=qzPt();if(qzDist(a,b)<min)continue;
    const hs=qzAlong(g,a,b),l=qzLegs(hs,3),k=l.map(x=>x>0?"u":"d").join("");
    if((want?k===want:QZ_WALK[k])&&l.every(x=>Math.abs(x)>=25))return {a,b,hs,k}}
  return null;
}
function qzWalk(){
  const g=qzHills();if(!g)return null;const c=qzCross(g,.45,pick(Object.keys(QZ_WALK)));if(!c)return null;
  const map=qzMap(g,{marks:[{...c.a,l:"A"},{...c.b,l:"B"}],legs:[c],label:"Contour map with a line from A to B"});if(map.nums.size<2)return null;
  const s=qzM(c.hs[0]),e=qzM(c.hs[50]),top=qzM(Math.max(...c.hs)),low=qzM(Math.min(...c.hs));
  return qzMC(QZ_WALK[c.k],Object.values(QZ_WALK).filter(x=>x!==QZ_WALK[c.k]),{q:"You walk the straight line from A to B. What does the ground do?",svg:map.svg,
    why:`A is at about ${s} and B at about ${e}. ${{u:"The heights rise the whole way.",d:"The heights fall the whole way.",ud:`In between, the line goes over ground at about ${top}.`,du:`In between, the line goes down to about ${low}.`}[c.k]} Follow the line and read each thick contour you cross.`});
}
function qzSteep(){
  const g=qzHills();if(!g)return null;const legs=[];
  for(let i=0;i<80&&legs.length<4;i++){const m=qzPt(.18),t=qzRand(0,6.28),dx=Math.cos(t)*.1,dy=Math.sin(t)*.1,l={a:{x:m.x-dx,y:m.y-dy},b:{x:m.x+dx,y:m.y+dy},m};
    const hs=qzAlong(g,l.a,l.b,20),k=qzLegs(hs,2);if(k.length!==1||Math.abs(k[0])<10||legs.some(o=>qzDist(o.m,m)<.27))continue;
    l.d=Math.abs(k[0]);l.l="ABCD"[legs.length];legs.push(l)}
  if(legs.length<4)return null;const by=[...legs].sort((a,b)=>b.d-a.d);if(by[0].d<30||by[0].d<by[1].d*1.4)return null;
  const map=qzMap(g,{legs,label:"Contour map with four lines, A to D"}),L=["A","B","C","D"];
  return {opts:L,right:L.indexOf(by[0].l),q:"All four lines are 200 m long. Which one is the steepest?",svg:map.svg,
    why:`The closer together the contours, the steeper the ground. Line ${by[0].l} changes height by about ${Math.round(by[0].d/5)*5} m in 200 m; the next steepest, ${by[1].l}, changes by about ${Math.round(by[1].d/5)*5} m.`};
}
function qzProfile(){
  const g=qzHills();if(!g)return null;const c=qzCross(g,.55);if(!c)return null;
  const lo=Math.min(...c.hs),hi=Math.max(...c.hs),t=c.hs.map(h=>(h-lo)/(hi-lo)),flip=a=>a.map(v=>1-v),back=a=>[...a].reverse(),all=[t,back(t),flip(t),back(flip(t))];
  const gap=(a,b)=>Math.sqrt(a.reduce((s,v,i)=>s+(v-b[i])**2,0)/a.length);
  for(let i=0;i<4;i++)for(let j=0;j<i;j++)if(gap(all[i],all[j])<.24)return null;
  const map=qzMap(g,{marks:[{...c.a,l:"A"},{...c.b,l:"B"}],legs:[c],label:"Contour map with a line from A to B"});if(map.nums.size<2)return null;
  const o=qzMC(t,all.slice(1)),pic=a=>`<svg viewBox="0 0 130 74" aria-hidden="true"><path d="M10 60L${a.map((v,i)=>`${(10+i*2.2).toFixed(1)} ${(52-v*40).toFixed(1)}`).join("L")}L120 60Z" fill="#e3d3bd" stroke="#7a4722" stroke-width="1.4" stroke-linejoin="round"/><text x="10" y="70" text-anchor="middle">A</text><text x="120" y="70" text-anchor="middle">B</text></svg>`;
  return {q:"Which side view matches the ground from A to B?",svg:map.svg,opts:o.opts.map((_,i)=>`View ${i+1}`),pics:o.opts.map(pic),right:o.right,
    why:`A is at about ${qzM(c.hs[0])} and B at about ${qzM(c.hs[50])}. On the way the line's highest point is about ${qzM(hi)} and its lowest about ${qzM(lo)}. Find the high and low points first, then check which end each is nearer.`};
}
function qzSee(){
  const g=qzHills();if(!g)return null;const a=qzPt();
  /* How far the ground between rises above the sight line from a standing walker to a person at b, in metres. */
  const block=b=>{const hs=qzAlong(g,a,b),s=hs[0]+1.7,e=hs[50]+1.7;let m=-1e9,mid=-1e9,at=0;for(let i=3;i<=47;i++){const v=hs[i]-(s+(e-s)*i/50);if(v>m){m=v;at=hs[i]}if(i>=10&&i<=40)mid=Math.max(mid,v)}return {m,mid,at,e:hs[50]}};
  const hid=[],vis=[];
  for(let i=0;i<60;i++){const b=qzPt();if(qzDist(a,b)<.35||[...hid,...vis].some(o=>qzDist(o,b)<.2))continue;const r=block(b);
    /* Hidden ones sit behind ground clearly higher than both ends, so the contours alone settle it. */
    if(r.m>15&&r.at>Math.max(g.h(a.x,a.y),r.e)+12){if(!hid.length)hid.push({...b,...r})}else if(r.m<-.5&&r.mid<-5&&vis.length<2)vis.push(b)}
  if(!hid.length||vis.length<2)return null;
  const ts=shuffle([...hid,...vis]).map((p,i)=>({...p,l:"BCD"[i]})),h=ts.find(p=>p.m>15);
  const map=qzMap(g,{marks:[{...a,l:"A"},...ts],label:"Contour map with points A to D"});if(map.nums.size<2)return null;
  return {opts:ts.map(p=>p.l),right:ts.indexOf(h),q:"You're standing at A on a clear day. Which point can't you see?",svg:map.svg,
    why:`A is at about ${qzM(g.h(a.x,a.y))} and ${h.l} at about ${qzM(h.e)}, but the straight line between them crosses ground at about ${qzM(h.at)}. Ground higher than both ends blocks the view. (Trees and buildings can block it too, and contours don't show those.)`};
}

/* ---------- grid reference questions ---------- */
const qzPool=()=>cpPool("All"),qz2=v=>String(((Math.floor(v)%100)+100)%100).padStart(2,"0");
function qzSquare(){
  const c=pick(qzPool());if([c.E,c.N].some(v=>v%1000<120||v%1000>880))return null;
  const e=c.E/1000,n=c.N/1000,sq=(a,b)=>`${c.gr.split(" ")[0]} ${qz2(a)} ${qz2(b)}`,r=sq(e,n);
  const opts=uniqOpts(r,[sq(n,e),...shuffle([sq(e+1,n),sq(e,n+1),sq(e+1,n+1),sq(e-1,n)])],(a,b)=>a===b);
  return qzMC(r,opts.slice(1),{q:"Which four-figure grid reference is the square with the dot in it?",svg:grSVG(c),
    why:`A square is named by the lines on its left and bottom edges, left one first. The line to the left of the dot is ${qz2(e)} and the line below it is ${qz2(n)}, so it's ${r}.`});
}
function qzPlot(){
  const c=pick(qzPool()),e=Math.floor(c.E/100),n=Math.floor(c.N/100),t=e%10,u=n%10;if(Math.abs(t-u)<2)return null;
  const E0=e-t,N0=n-u,at=(a,b)=>({E:a*100+50,N:b*100+50}),p=at(e,n),sx=t<5?-10:10,sy=u<5?-10:10; /* the window shows the neighbouring square on the nearer side */
  const D=[p,at(E0+u,N0+t),at(e+sx,n),at(e,n+sy)],x0=Math.floor(c.E/1000)*1000-(c.E%1000<500?1000:0),y0=Math.floor(c.N/1000)*1000-(c.N%1000<500?1000:0);
  if(D.some(d=>d.E<x0+50||d.E>x0+1950||d.N<y0+50||d.N>y0+1950||d.E>x0+1850&&d.N>y0+1850)||D.some((a,i)=>D.some((b,j)=>j<i&&Math.hypot(a.E-b.E,a.N-b.N)<250)))return null;
  const S4=shuffle(D),L=["A","B","C","D"],r=S4.indexOf(p);S4.forEach((d,i)=>d.l=L[i]);
  return {opts:L,right:r,q:`Which point is at grid reference ${gr6(c)}?`,svg:grSVG(c,S4),
    why:`Read it as ${qz2(e/10)} and ${t} tenths across, then ${qz2(n/10)} and ${u} tenths up. Go along the bottom to line ${qz2(e/10)} and ${t} tenths past it, then up to line ${qz2(n/10)} and ${u} tenths above it. That's ${L[r]}.`};
}

/* ---------- bearing questions ---------- */
/* A 3 km grid square to read a direction from. Points are in km from the bottom left. */
function qzGrid(marks,label,line){
  const k=3,P=8,W=QZW-2*P,X=x=>(P+x/k*W).toFixed(1),Y=y=>(P+(1-y/k)*W).toFixed(1);let s="";
  for(let i=0;i<=k;i++)s+=`<path d="M${X(i)} ${Y(0)}V${Y(k)}M${X(0)} ${Y(i)}H${X(k)}" stroke="#3d7fa6" stroke-width="1"/>`;
  if(line)s+=`<path d="M${X(line[0].x)} ${Y(line[0].y)}L${X(line[1].x)} ${Y(line[1].y)}" stroke="#1e4d9c" stroke-width="1.6" stroke-dasharray="5 4"/>`;
  s+=marks.map(m=>(m.tri?`<path d="M${X(m.x)} ${+Y(m.y)-7}l6.5 11.5h-13z" fill="#1e4d9c" stroke="#fff" stroke-width="1.2"/>`:`<circle cx="${X(m.x)}" cy="${Y(m.y)}" r="4.5" fill="#bf5418" stroke="#fff" stroke-width="1.2"/>`)+`<text class="ql" x="${+X(m.x)+(m.x>2.4?-8:8)}" y="${+Y(m.y)+(m.y>2.7?14:-6)}"${m.x>2.4?' style="text-anchor:end"':""}>${m.l}</text>`).join("");
  return `<svg viewBox="0 0 ${QZW} ${QZW+16}" role="img" aria-label="${esc(label)}">${s}<rect y="${QZW}" width="${QZW}" height="16" fill="#e9e4d3"/><text x="${QZW/2}" y="${QZW+11}" text-anchor="middle">1 km squares · grid north is up</text></svg>`;
}
const qzBrg=(a,b)=>(Math.atan2(b.x-a.x,b.y-a.y)*180/Math.PI+360)%360;
function qzReadBrg(){
  const p=()=>({x:qzRand(.25,2.75),y:qzRand(.25,2.75)}),a=p(),b=p();if(qzDist(a,b)<1.1)return null;
  const r=Math.round(qzBrg(a,b))%360,opts=uniqOpts(r,[(r+180)%360,...shuffle([(360-r)%360,(r+40)%360,(r+320)%360,(r+90)%360,(r+270)%360])],(x,y)=>qzAng(x,y)<30);
  const q=r<90?["between north and east","000° and 090°"]:r<180?["between east and south","090° and 180°"]:r<270?["between south and west","180° and 270°"]:["between west and north","270° and 360°"];
  return qzMC(qz3(r),opts.slice(1).map(qz3),{q:"What's the grid bearing from A to B?",svg:qzGrid([{...a,l:"A"},{...b,l:"B"}],"Grid with points A and B",[a,b]),
    why:`Stand at A and turn clockwise from the grid lines pointing north. B is ${q[0]}, so the bearing is between ${q[1]}: ${qz3(r)}. From B back to A it would be ${qz3(r+180)}. Always check your answer against the rough direction, because a compass set 180° out is an easy mistake.`});
}
function qzMag(){
  if(Math.random()<.5)return navDrill(qzPool(),"magnetic");
  const m=Math.floor(Math.random()*360),v=1+Math.floor(Math.random()*4),west=Math.random()<.5,r=west?m-v:m+v;
  return qzMC(qz3(r),[west?m+v:m-v,m,west?m-2*v:m+2*v].map(qz3),{q:`You sight a hilltop and your compass reads ${qz3(m)}. The map says magnetic north is ${v}° ${west?"west":"east"} of grid north. What grid bearing do you draw on the map?`,
    why:`Going from compass to map is the reverse of map to compass. With magnetic north ${west?"west":"east"} of grid you ${west?"take off":"add"} the difference: ${qz3(m)} ${west?"−":"+"} ${v}° = ${qz3(r)}.`});
}
function qzFix(){
  const me={x:qzRand(.6,2.4),y:qzRand(.6,2.4)},b1=qzRand(0,360),b2=b1+pick([-1,1])*qzRand(60,120),go=(p,b,d)=>({x:p.x+Math.sin(b*Math.PI/180)*d,y:p.y+Math.cos(b*Math.PI/180)*d});
  const d1=qzRand(.8,1.5),d2=qzRand(.8,1.5),m=go(me,b1,d1),c=go(me,b2,d2);
  /* Wrong answers: the first bearing drawn from the mast without turning it round, and points that fit only one of the two bearings. */
  const D=[me,go(m,b1,qzRand(.5,.9)),go(me,b1,-qzRand(.5,.9)),go(me,b2,-qzRand(.5,.9))],ps=[...D,m,c];
  if(ps.some(p=>p.x<.12||p.x>2.88||p.y<.12||p.y>2.88)||ps.some((a,i)=>ps.some((b,j)=>j<i&&qzDist(a,b)<.4)))return null;
  if(D.slice(1).some(p=>Math.max(qzAng(qzBrg(p,m),b1),qzAng(qzBrg(p,c),b2))<20))return null;
  const L=["A","B","C","D"],S4=shuffle([...D]);
  return {opts:L,right:S4.indexOf(me),q:`From where you're standing, the mast is on a grid bearing of ${qz3(b1)} and the cairn is on ${qz3(b2)}. Which point are you at?`,
    svg:qzGrid([...S4.map((p,i)=>({...p,l:L[i]})),{...m,l:"Mast",tri:1},{...c,l:"Cairn",tri:1}],"Grid with a mast, a cairn and points A to D"),
    why:`Turn each bearing round by 180° and draw it from the landmark: ${qz3(b1+180)} from the mast and ${qz3(b2+180)} from the cairn. You're where the lines cross, at ${L[S4.indexOf(me)]}. This is a resection, and a third landmark makes it more reliable.`};
}

/* ---------- skills ---------- */
const QZ_SKILLS=[
 {id:"sq",t:"grid",n:"Four-figure references",tip:"Name the square by its left line, then its bottom line.",make:qzSquare},
 {id:"gr",t:"grid",n:"Reading a six-figure reference",tip:"Along the corridor, then up the stairs. Count tenths from the left line and the bottom line.",make:()=>makeDrill("gr",qzPool())},
 {id:"plot",t:"grid",n:"Finding a point from its reference",tip:"Split the figures in half: the first three go across, the last three go up.",make:qzPlot},
 {id:"feat",t:"cont",n:"Naming hill features",tip:"Find which way is up first. Lines bulging downhill make a spur, and uphill make a re-entrant.",make:qzFeature},
 {id:"ht",t:"cont",n:"Height from contours",tip:"Start at the nearest thick, numbered line and count 10 m a line, checking which way is up.",make:qzHeight},
 {id:"asp",t:"cont",n:"Which way a slope faces",tip:"A slope faces the way it drops, at right angles to the contours.",make:qzAspect},
 {id:"walk",t:"cont",n:"Climbs and drops on a leg",tip:"Read every thick contour the leg crosses, in order.",make:qzWalk},
 {id:"steep",t:"cont",n:"Judging steepness",tip:"Close contours are steep and wide ones are gentle.",make:qzSteep},
 {id:"prof",t:"cont",n:"Matching a side view",tip:"Find the highest and lowest points on the line, then see which end each is nearer.",make:qzProfile},
 {id:"see",t:"cont",n:"What you can see",tip:"Look for ground between two points that's higher than both.",make:qzSee},
 {id:"brg",t:"brg",n:"Bearing on the map",tip:"Work out the rough direction first, then measure clockwise from grid north.",make:qzReadBrg},
 {id:"calc",t:"brg",n:"Bearing from two references",tip:"Sketch how far east or west and north or south the second point is, then judge the angle.",make:()=>makeDrill("bearing",qzPool())},
 {id:"back",t:"brg",n:"Back bearings",tip:"Under 180°, add 180. Over 180°, take 180 off.",make:()=>navDrill(qzPool(),"back")},
 {id:"mag",t:"brg",n:"Grid and magnetic",tip:"With magnetic north west of grid, add going from map to compass, and take off going from compass to map. East is the other way round.",make:qzMag},
 {id:"fix",t:"brg",n:"Fixing your position",tip:"Turn each bearing round by 180° and draw it from the landmark. You're where the lines cross.",make:qzFix}];
const qzSkill=id=>QZ_SKILLS.find(s=>s.id===id),qzTopicName=t=>(QZ_TOPICS.find(x=>x[0]===t)||["",""])[1];
function qzAsk(id){for(let i=0;i<4000;i++){const q=qzSkill(id).make();if(q)return {...q,id}}return null}

/* ---------- scores ---------- */
/* Read through this so a damaged or hand-edited backup can't break the screen. */
function qzStats(){const o=store.get("mapquiz",null)||{},sk={};QZ_SKILLS.forEach(s=>{const a=o.sk&&o.sk[s.id];sk[s.id]=Array.isArray(a)?a.filter(x=>x===0||x===1).slice(-QZ_KEEP):[]});
  return {sk,mix:Array.isArray(o.mix)?o.mix.filter(x=>Number.isInteger(x)&&x>=0&&x<=10).slice(-5):[]}}
const qzPct=a=>a.length?Math.round(a.reduce((x,y)=>x+y,0)/a.length*100):null;
const qzIsWeak=a=>a.length>=QZ_MIN&&qzPct(a)<QZ_WEAK;
const qzWeak=st=>QZ_SKILLS.filter(s=>qzIsWeak(st.sk[s.id])).sort((a,b)=>qzPct(st.sk[a.id])-qzPct(st.sk[b.id]));
/* n skills to ask about: no repeats until all have had a turn, and weak or untried ones are likelier. */
function qzDraw(skills,n,st){
  const out=[];let left=[];
  while(out.length<n){if(!left.length)left=[...skills];
    const w=left.map(s=>1+(qzIsWeak(st.sk[s.id])?2:0)+(st.sk[s.id].length<QZ_MIN?1:0));let r=Math.random()*w.reduce((a,b)=>a+b,0),i=0;while(i<w.length-1&&(r-=w[i])>0)i++;
    out.push(left.splice(i,1)[0].id)}
  return out;
}

/* ---------- screen ---------- */
let qz=null; /* the round in progress: {mode, ids, i, cur, res} */
function qzStart(mode){
  const st=qzStats(),of=t=>QZ_SKILLS.filter(s=>s.t===t);let ids;
  if(mode==="mix")ids=shuffle([...qzDraw(of("grid"),3,st),...qzDraw(of("cont"),4,st),...qzDraw(of("brg"),3,st)]);
  else if(mode==="weak"){const w=qzWeak(st);if(!w.length)return;ids=qzDraw(w,10,st)}
  else if(qzSkill(mode))ids=Array(5).fill(mode);
  else if(QZ_TOPICS.some(t=>t[0]===mode))ids=qzDraw(of(mode),10,st);
  else return;
  qz={mode,ids,i:0,cur:qzAsk(ids[0]),res:[]};renderQuiz();qzFocus();
}
function qzFocus(){const q=$("#quizBox [data-qzfocus]");if(q)q.focus({preventScroll:true});$("#quizBox").scrollIntoView({block:"start"})}
function qzAnswer(i){
  if(!qz||!qz.cur||qz.cur.ans!=null)return;const c=qz.cur,ok=i===c.right?1:0,st=qzStats();c.ans=i;qz.res.push({id:c.id,ok});
  st.sk[c.id]=[...st.sk[c.id],ok].slice(-QZ_KEEP);
  if(qz.mode==="mix"&&qz.res.length===qz.ids.length)st.mix=[...st.mix,qz.res.reduce((a,r)=>a+r.ok,0)].slice(-5);
  store.set("mapquiz",st);renderQuiz();
  const n=$("#quizBox [data-qznext]");if(n){n.focus({preventScroll:true});n.scrollIntoView({block:"nearest"})}
}
function qzNext(){if(!qz||!qz.cur||qz.cur.ans==null)return;qz.i++;qz.cur=qz.i<qz.ids.length?qzAsk(qz.ids[qz.i]):null;renderQuiz();qzFocus()}
function qzQuestion(){
  const c=qz.cur,done=c.ans!=null,ok=c.ans===c.right,s=qzSkill(c.id),cls=i=>done&&i===c.right?"right":c.ans===i?"wrong":"",words=c.opts.some(o=>/[a-z]{3}/.test(o));
  return `<div class="card drill qz"><div class="qztop"><span class="muted">Question ${qz.i+1} of ${qz.ids.length} · ${esc(qzTopicName(s.t))}</span><button class="btn" data-qzquit>Stop</button></div>
    <div class="bar" aria-hidden="true"><i style="width:${(qz.i+(done?1:0))/qz.ids.length*100}%"></i></div>
    <p class="q" tabindex="-1" data-qzfocus>${c.q}</p>${c.svg||""}
    <div class="opts${c.pics?" pics":words?" names":""}">${c.opts.map((o,i)=>`<button data-qzans="${i}" ${done?"disabled":""} class="${cls(i)}">${c.pics?c.pics[i]:""}${esc(o)}</button>`).join("")}</div>
    <div role="status">${done?`<div class="warn${ok?" ok":""}"><b>${ok?"Correct.":`Not quite. The answer is ${esc(c.opts[c.right])}.`}</b> ${esc(c.why)}</div>`:""}</div>
    ${done?`<button class="btn solid" data-qznext>${qz.i+1<qz.ids.length?"Next question":"See your score"}</button>`:""}</div>`;
}
function qzResult(st){
  const n=qz.res.length,ok=qz.res.reduce((a,r)=>a+r.ok,0),miss=[...new Set(qz.res.filter(r=>!r.ok).map(r=>r.id))].map(qzSkill),tp=QZ_TOPICS.map(([t,l])=>[l,qz.res.filter(r=>qzSkill(r.id).t===t)]).filter(x=>x[1].length);
  return `<div class="card"><h3 tabindex="-1" data-qzfocus>You got ${ok} out of ${n}</h3>
    ${tp.length>1?`<div class="stat">${tp.map(([l,r])=>`<div><b>${r.filter(x=>x.ok).length}/${r.length}</b><span>${esc(l)}</span></div>`).join("")}</div>`:""}
    ${miss.length?`<p>Look at ${miss.length>1?"these":"this"} again:</p>${miss.map(s=>`<div class="qzmiss"><b>${esc(s.n)}</b><p class="muted">${esc(s.tip)}</p></div>`).join("")}`:"<p>Nothing missed. Try it on a paper map next, outside and on the move.</p>"}
    <div class="qzbtns"><button class="btn solid" data-qz="${esc(qz.mode==="weak"&&!qzWeak(st).length?"mix":qz.mode)}">Go again</button>${qz.mode!=="weak"&&qzWeak(st).length?`<button class="btn" data-qz="weak">Practise weak spots</button>`:""}<button class="btn" data-qzquit>All scores</button></div></div>`;
}
function qzHome(st){
  const weak=qzWeak(st),any=QZ_SKILLS.some(s=>st.sk[s.id].length);
  return `<div class="card"><h3>Start a round</h3>
    <p class="muted">Ten questions, no time limit.${st.mix.length?` Your last mixed round${st.mix.length>1?"s":""}: ${st.mix.join(", ")} out of 10.`:""}</p>
    <div class="qzbtns"><button class="btn solid" data-qz="mix">Mixed round</button>${weak.length?`<button class="btn solid" data-qz="weak">Weak spots</button>`:""}${QZ_TOPICS.map(([t,l])=>`<button class="btn" data-qz="${t}">${esc(l)}</button>`).join("")}</div></div>
  <div class="card"><h3>Your scores</h3>
    <p>${weak.length?`Weakest so far: <b>${esc(weak[0].n)}</b>. ${esc(weak[0].tip)}`:any?`No weak spots so far. A skill shows as weak once you've answered ${QZ_MIN} or more and got under ${QZ_WEAK}% right.`:"Answer some questions and your score for each skill shows here."}</p>
    <p class="muted" style="font-size:var(--t3)">Each score covers your last ${QZ_KEEP} answers. Tap a skill for five questions on it.</p>
    ${QZ_TOPICS.map(([t,l])=>{const sk=QZ_SKILLS.filter(s=>s.t===t),p=qzPct(sk.flatMap(s=>st.sk[s.id]));
      return `<div><div class="ch"><h4>${esc(l)}</h4><span class="muted">${p==null?"":p+"%"}</span></div>${sk.map(s=>{const a=st.sk[s.id],w=qzIsWeak(a);
        return `<button class="qzrow${w?" weak":""}" data-qz="${s.id}"><span>${esc(s.n)}</span><b>${a.length?`${w?"Weak spot · ":""}${a.filter(x=>x).length} of ${a.length}`:`<span class="muted">Not tried</span>`}</b><span class="bar" aria-hidden="true"><i style="width:${qzPct(a)||0}%"></i></span></button>`}).join("")}</div>`}).join("")}
    ${any?`<button class="btn" data-qzclear style="justify-self:start">Clear scores</button>`:""}</div>
  <p class="muted" style="font-size:var(--t3)">The contour maps here are made-up hills, drawn for practice. Practise with the paper map and compass you'll use on the hill too.</p>`;
}
function renderQuiz(){const st=qzStats();$("#quizBox").innerHTML=qz?(qz.cur?qzQuestion():qzResult(st)):qzHome(st)}
document.addEventListener("click",ev=>{const t=ev.target;
  const a=t.closest("[data-qzans]");if(a){qzAnswer(+a.dataset.qzans);return}
  if(t.closest("[data-qznext]")){qzNext();return}
  if(t.closest("[data-qzquit]")){qz=null;renderQuiz();$("#quizBox").scrollIntoView({block:"nearest"});return}
  const c=t.closest("[data-qzclear]");if(c){if(armed("mapquiz")){store.set("mapquiz",null);renderQuiz()}else{c.textContent="Tap again to clear your scores";setTimeout(()=>{if(c.isConnected)c.textContent="Clear scores"},4000)}return}
  const s=t.closest("[data-qz]");if(s)qzStart(s.dataset.qz)});
