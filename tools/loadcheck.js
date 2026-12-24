// Checks the weekly load in every tier and course prep plan. Run on its own with: node tools/loadcheck.js (smoke.js runs it too).
// Load is kg × miles, summed over the week. The limits are Bergen's own, built from the usual advice to raise load in small steps:
//   a week is at most 40% above the heaviest of the four weeks before it (rises of 30 kg-miles or less are too small to matter),
//   at most two loaded TABs a week and seven in any four weeks,
//   and a tier's last week before its test is at most 85% of its heaviest week (tiers that never pass 60 kg-miles are exempt).
// The UKSF blocks come from the spreadsheet and aren't checked here.
const fs=require("fs"),path=require("path");
module.exports=function(){
  const s=fs.readFileSync(path.join(__dirname,"features.js"),"utf8"),cut=(a,b)=>{const i=s.indexOf(a),j=s.indexOf(b,i);if(i<0||j<0)throw new Error(`loadcheck: can't find "${a}" in features.js`);return s.slice(i,j)};
  const S={cprep:{rq:"ia"}},{T,C}=new Function("S","optTab",cut("const ARMY_RANGER","const TIER=Object")+cut("const CP_STR","S.cprep=store.get")+"return {T:TIERS,C:CPLAN}")(S,()=>"");
  const bad=[],load=w=>w.reduce((n,[mi,kg])=>n+mi*kg,0),check=(name,W)=>W.forEach((w,i)=>{
    const now=load(w),top=Math.max(0,...W.slice(Math.max(0,i-4),i).map(load)),n=W.slice(Math.max(0,i-3),i+1).reduce((a,x)=>a+x.length,0);
    if(top&&now>top*1.4&&now-top>30)bad.push(`${name} week ${i+1}: ${Math.round(now)} kg-miles is ${Math.round((now/top-1)*100)}% above the heaviest of the four weeks before`);
    if(w.length>2)bad.push(`${name} week ${i+1}: ${w.length} loaded TABs`);if(n>7)bad.push(`${name} week ${i+1}: ${n} loaded TABs in four weeks`)});
  T.forEach(t=>{const W=t.plan.slice(0,-1);if(t.plan.length!==t.weeks)bad.push(`${t.name}: ${t.plan.length} weeks listed, but weeks is ${t.weeks}`);
    const peak=Math.max(...W.map(load)),end=load(W[W.length-1]);if(peak>60&&end>peak*.85)bad.push(`${t.name}: the week before the test isn't lighter (${Math.round(end)} of a ${Math.round(peak)} kg-mile peak)`);
    check(t.name,[...W,[[t.test.mi,t.test.kg],...(t.id==="patrol"?[[8,t.test.kg]]:[])]])});
  /* course plans: read the miles and kg from each day's title */
  const tabOf=t=>{const m=/([\d.]+) (miles|km), ([\d.]+) kg/.exec(t);if(m)return [[m[2]==="km"?m[1]/1.609:+m[1],+m[3]]];return /^Best-effort/.test(t)?[[10,20]]:/^Endurance course/.test(t)?[[6,9.6]]:[]};
  Object.entries(C).forEach(([id,P])=>(P.aims?P.aims.map(a=>a[0]):[""]).forEach(rq=>{if(rq)S.cprep.rq=rq;check(`${P.short} course plan${rq?` (${rq})`:""}`,Array.from({length:16},(_,i)=>P.week(i+1).flatMap(d=>tabOf(d.t))))}));
  return bad};
if(require.main===module){const b=module.exports();console.log(b.length?b.join("\n"):"Every plan's load is within the limits.");process.exit(b.length?1:0)}
