/* ---------- right and wrong drawings for the demos ----------
   Each pose is a short script on a 120 x 100 grid, seen from the side:
   G x,y x,y  ground     L points  limb       S points  back (curved through the points)
   H x,y      head       W x,y,r   weight     P x,y,w,h,turn  bergen      B x,y,w,h  box or bench      R x,y,r  roller
   F x,y,w,h,turn  kit inside the bergen (heavy) */
const POSES={
 bergen_pack:[["P 40,14,46,74,0 F 43,32,20,26,0 L 32,10 32,92","Heaviest kit high and close to your back"],["P 40,14,46,74,0 F 62,62,21,23,0 L 32,10 32,92","Heavy kit low and away from your back"]],
 bergen_on:[["G 4,92 116,92 L 46,62 74,64 72,91 80,91 L 46,62 40,88 24,90 S 46,62 48,48 54,34 H 60,24 P 60,32,22,34,0 L 54,38 66,46 74,38","One knee down, bergen on your thigh"],["G 4,92 116,92 L 40,46 42,70 40,91 48,91 S 40,46 56,28 76,46 H 86,54 L 76,46 80,64 P 72,60,24,32,14","Bent over and twisting it off the ground"]],
 bergen_fit:[["G 4,92 116,92 L 62,56 64,74 62,91 71,91 S 62,56 63,42 64,28 H 68,17 P 38,18,21,38,2 L 59,56 68,56 L 64,30 70,42 64,48","High and close, belt on the hip bones"],["G 4,92 116,92 L 62,56 64,74 62,91 71,91 S 62,56 68,40 74,30 H 82,21 P 32,40,21,38,-10 L 74,32 68,44 60,46","Low and loose, hanging off the shoulders"]],
 tab_flat:[["G 4,92 116,92 L 58,56 70,72 74,90 82,89 L 58,56 54,74 40,86 44,92 S 58,56 61,42 64,29 H 69,18 P 36,18,20,36,7 L 64,32 60,46 70,52","Tall, with quick natural steps"],["G 4,92 116,92 L 48,56 72,68 92,88 99,84 L 48,56 42,74 24,86 28,92 S 48,56 58,38 78,38 H 89,38 P 42,12,20,34,52 L 78,40 76,56 84,62","Bent at the waist, reaching with long steps"]],
 tab_up:[["G 4,94 116,58 L 54,52 66,60 68,74 77,71 L 54,52 50,68 42,82 50,79 S 54,52 60,38 66,26 H 72,16 P 36,12,20,34,18 L 66,30 66,44 76,46","Short steps, chest up"],["G 4,94 116,58 L 42,54 74,48 86,68 94,65 L 42,54 34,72 18,90 26,87 S 42,54 58,38 76,42 H 87,46 P 42,12,20,32,58 L 76,44 80,56","Huge steps, bent double"]],
 tab_down:[["G 4,54 116,92 L 54,46 66,56 66,75 75,78 L 54,46 50,56 42,66 51,69 S 54,46 56,32 60,20 H 66,10 P 34,8,20,34,6 L 60,24 58,38 68,42","Short steps, soft knees"],["G 4,54 116,92 L 46,46 68,60 88,82 94,77 L 46,46 44,58 32,64 41,67 S 46,46 40,32 36,22 H 38,10 P 12,14,20,34,-16 L 36,26 44,36 54,34","Leaning back on to a locked leg"]],
 back_squat:[["G 4,92 116,92 L 46,68 74,68 60,90 71,91 S 46,68 54,54 62,42 H 70,32 L 62,43 71,50 61,40 W 60,39,9","Whole foot down, chest up"],["G 4,92 116,92 L 46,62 80,70 62,86 72,91 S 46,62 54,42 74,48 H 84,46 L 74,48 78,58 70,43 W 70,42,9","Heels up, back rounded"]],
 front_squat:[["G 4,92 116,92 L 46,68 74,68 60,90 71,91 S 46,68 53,54 58,40 H 62,28 L 58,41 74,42 64,38 W 66,39,8","Elbows high, chest up"],["G 4,92 116,92 L 44,64 76,68 60,90 71,91 S 44,64 52,44 70,46 H 78,38 L 70,46 72,62 78,50 W 80,49,8","Elbows down, back rounded"]],
 rdl:[["G 4,92 116,92 L 42,52 58,70 56,90 66,91 S 42,52 58,46 76,40 H 87,35 L 76,41 66,66 W 65,67,9","Hips back, bar close, flat back"],["G 4,92 116,92 L 46,54 58,72 56,90 66,91 S 46,54 60,32 80,48 H 88,58 L 80,48 88,72 W 88,74,9","Back rounded, bar drifting away"]],
 trap_bar:[["G 4,92 116,92 L 42,62 66,68 58,90 69,91 S 42,62 54,48 66,36 H 74,27 L 66,37 62,74 W 62,80,11","Chest up, flat back"],["G 4,92 116,92 L 44,44 62,66 58,90 69,91 S 44,44 58,28 76,44 H 84,54 L 76,44 64,74 W 64,80,11","Hips up first, back rounded"]],
 bent_row:[["G 4,92 116,92 L 42,54 58,70 56,90 66,91 S 42,54 58,47 76,40 H 87,35 L 76,41 58,36 66,56 W 66,58,9","Flat back, only the arms move"],["G 4,92 116,92 L 50,56 60,72 56,90 66,91 S 50,56 58,38 68,26 H 76,16 L 68,28 54,40 72,50 W 73,51,9","Standing up to heave the bar"]],
 split_squat:[["G 4,92 116,92 L 52,62 80,66 80,90 90,91 L 52,62 44,86 24,82 22,91 S 52,62 52,48 53,34 H 55,22","Straight down, front heel down"],["G 4,92 116,92 L 56,60 90,68 82,86 90,91 L 56,60 46,84 24,82 22,91 S 56,60 66,48 80,42 H 90,36","Falling forward on to the toes"]],
 rfess:[["G 4,92 116,92 B 6,66,20,26 L 52,62 80,66 80,90 90,91 L 52,62 44,84 20,64 S 52,62 55,48 60,34 H 64,23","Front foot well forward, heel down"],["G 4,92 116,92 B 16,66,20,26 L 52,58 82,68 70,86 78,91 L 52,58 48,82 30,64 S 52,58 62,44 74,38 H 84,32","Too close to the box, heel lifting"]],
 pushup:[["G 4,92 116,92 L 82,62 84,78 84,91 S 82,62 50,73 18,87 L 18,87 22,92 H 94,57","One straight line"],["G 4,92 116,92 L 82,62 84,78 84,91 S 82,62 52,86 18,87 L 18,87 22,92 H 94,54","Hips sagging"]],
 side_plank:[["G 4,92 116,92 L 84,66 84,90 98,91 S 84,66 50,78 12,89 H 96,58 L 84,66 66,64 54,74","Hips up, elbow under shoulder"],["G 4,92 116,92 L 84,66 90,90 104,91 S 84,66 52,90 12,89 H 96,60 L 84,66 68,68 54,84","Hips dropping"]],
 kb_swing:[["G 4,92 116,92 L 38,54 58,68 54,90 64,91 S 38,54 54,46 70,38 H 80,31 L 70,40 46,64 W 42,67,7","Hips back, flat back"],["G 4,92 116,92 L 46,70 74,66 60,90 70,91 S 46,70 49,54 53,40 H 57,29 L 53,42 70,46 86,42 W 92,42,7","Squatting it, lifting with the arms"]],
 nordic:[["G 4,92 116,92 B 12,78,8,12 L 48,90 22,89 L 48,90 62,64 S 62,64 69,52 76,40 H 82,29 L 76,42 86,54 92,50","Straight from knee to head"],["G 4,92 116,92 B 12,78,8,12 L 48,90 22,89 L 48,90 40,62 S 40,62 56,52 72,50 H 83,48 L 72,51 80,64","Folding at the hips"]],
 sled_push:[["G 4,92 116,92 B 92,82,22,8 L 98,44 98,82 L 44,62 66,68 56,90 65,91 L 44,62 28,76 12,88 17,92 S 44,62 58,54 74,46 H 84,39 L 74,47 98,50","Straight line, head to back heel"],["G 4,92 116,92 B 92,82,22,8 L 98,44 98,82 L 54,48 70,66 60,90 69,91 L 54,48 44,70 38,90 46,91 S 54,48 66,34 80,46 H 88,56 L 80,46 98,50","Hips high, back rounded"]],
 back_ext:[["G 4,92 116,92 B 48,56,16,8 L 56,64 46,92 L 18,82 50,54 S 50,54 70,40 90,26 H 99,19","Stop at a straight line"],["G 4,92 116,92 B 48,56,16,8 L 56,64 46,92 L 18,82 50,54 S 50,54 74,42 78,18 H 74,7","Arching past straight"]],
 roll_quad:[["G 4,92 116,92 R 52,85,7 L 88,68 90,91 104,91 S 88,68 74,72 60,76 L 60,76 36,82 14,84 H 99,62","Flat back, roller above the knee"],["G 4,92 116,92 R 52,85,7 L 88,68 90,91 104,91 S 88,68 76,88 60,76 L 60,76 36,82 14,84 H 99,60","Lower back sagging"]],
 roll_back:[["G 4,92 116,92 R 42,85,7 L 66,76 84,62 88,91 98,91 S 66,76 50,76 32,74 H 20,70 L 32,74 26,60 16,62","Roller under the shoulder blades"],["G 4,92 116,92 R 60,85,7 L 66,78 86,64 88,91 98,91 S 66,78 50,72 34,84 H 22,86 L 34,84 28,72 18,76","Roller under the lower back"]]
};
function poseSVG(str,bad){
  const op=str.match(/[GLSHWPBRF][^GLSHWPBRF]*/g)||[],n=s=>s.slice(1).trim().split(/[ ,]+/).map(Number),pts=a=>{const o=[];for(let i=0;i<a.length;i+=2)o.push(a[i]+" "+a[i+1]);return o};
  const draw={
    G:a=>`<path class="pg" d="M${pts(a).join("L")}"/>`,L:a=>`<path class="pl" d="M${pts(a).join("L")}"/>`,
    S:a=>`<path class="ps" d="M${a[0]} ${a[1]}Q${2*a[2]-(a[0]+a[4])/2} ${2*a[3]-(a[1]+a[5])/2} ${a[4]} ${a[5]}"/>`,
    H:a=>`<circle class="ph" cx="${a[0]}" cy="${a[1]}" r="7"/>`,W:a=>`<circle class="pw" cx="${a[0]}" cy="${a[1]}" r="${a[2]}"/><circle class="pc" cx="${a[0]}" cy="${a[1]}" r="1.6"/>`,
    R:a=>`<circle class="pr" cx="${a[0]}" cy="${a[1]}" r="${a[2]}"/>`,B:a=>`<rect class="pb" x="${a[0]}" y="${a[1]}" width="${a[2]}" height="${a[3]}" rx="1.5"/>`,
    P:a=>`<rect class="pp" x="${a[0]}" y="${a[1]}" width="${a[2]}" height="${a[3]}" rx="4" transform="rotate(${a[4]} ${a[0]+a[2]/2} ${a[1]+a[3]/2})"/>`,
    F:a=>`<rect class="pf" x="${a[0]}" y="${a[1]}" width="${a[2]}" height="${a[3]}" rx="2"/>`};
  return `<svg class="pose${bad?" bad":""}" viewBox="0 0 120 100" aria-hidden="true">${op.map(s=>draw[s[0]](n(s))).join("")}</svg>`}
const pmark=bad=>`<svg class="ptick${bad?" bad":""}" viewBox="0 0 20 20" aria-hidden="true"><path d="${bad?"M5 5l10 10M15 5L5 15":"M4 10.5l4 4 8-9"}"/></svg>`,PTICK=pmark(0),PCROSS=pmark(1);
function poseHTML(id){const p=POSES[id];return p?`<div class="poses">${p.map((x,i)=>`<figure>${poseSVG(x[0],i)}<figcaption>${pmark(i)}<span><b>${i?"Wrong":"Right"}.</b> ${esc(x[1])}</span></figcaption></figure>`).join("")}</div>`:""}
