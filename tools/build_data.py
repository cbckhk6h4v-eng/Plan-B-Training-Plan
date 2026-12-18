import json,sys
sys.path.insert(0,'/home/claude/app')
db={e['id']:e for e in json.load(open('/home/claude/app/src/exercises.json'))}
m=json.load(open('/home/claude/app/exmap.json'))
NAMES={"broad_jump":"Broad jump","box_jump":"Box jump","back_squat":"Back squat","front_squat":"Front squat","seated_row":"Seated cable row","bent_row":"Bent-over barbell row",
"sl_rdl":"Single-leg RDL","shoulder_press":"Shoulder press","push_press":"Push press","nordic":"Nordic curl","band_walk":"Band walk","lateral_raise":"Lateral raise",
"sled_push":"Sled push","trap_bar":"Trap bar deadlift","bench":"Bench press","incline_bench":"Incline bench press","split_squat":"Split squat","rfess":"Rear-foot-elevated split squat",
"weighted_pullup":"Weighted pull-up","lat_pulldown":"Lat pull-down","face_pull":"Face pull","calf":"Eccentric calf lower","ham_curl":"Hamstring curl","db_bench":"Dumbbell bench press",
"db_incline":"Dumbbell incline press","leg_raise":"Leg raise","side_plank":"Side plank","back_ext":"Back extension","kb_swing":"Kettlebell swing","farmer":"Farmer walk",
"pushup":"Press-up","step_up":"Step-up","renegade":"Renegade row","rdl":"Romanian deadlift","reverse_fly":"Reverse fly"}
CAT={"Power":["box_jump","sled_push"],"Squat & hinge":["back_squat","front_squat","trap_bar","rdl"],"Single leg":["sl_rdl","split_squat","rfess","step_up"],
"Push":["bench","incline_bench","db_bench","db_incline","shoulder_press","push_press","pushup"],"Pull":["seated_row","bent_row","weighted_pullup","lat_pulldown","renegade"],
"Corrective":["nordic","band_walk","lateral_raise","face_pull","calf","ham_curl","reverse_fly"],"Core":["leg_raise","side_plank","back_ext"],"Carry & swing":["farmer","kb_swing"]}
NOTE={"nordic":"In this plan: a Nordic curl. Kneel with your ankles anchored, lower your body forwards as slowly as you can, catch yourself with your hands, then push back up. The photos show the closely related floor glute-ham raise.",
"calf":"In this plan: eccentric focus. Rise on both feet, then lower on one foot over 3–4 seconds. The photos show a standing calf raise.",
"band_walk":"In this plan: a 4-way walk. Mini band above the knees, then step forwards, backwards, left and right, keeping tension on the band.",
"trap_bar":"Trap bar jump deadlift (BACs SPP and Hills GPP): use 30–60% of your deadlift 1RM, jump, land softly and reset before each rep.",
"back_squat":"Tempo version (BACs SPP and Hills GPP): 4 seconds down, 1 second up.",
"sled_push":"In this plan: 20 m pushes at a fraction of bodyweight that rises across the block.",
"sl_rdl":"Also part of the post-tab resistance: 12 reps, 3 rounds.",
"weighted_pullup":"Below bodyweight, use bands for assistance. Log the total: bodyweight plus added weight.",
"reverse_fly":"Close stand-in for the prone I-Y-T in the post-tab resistance: hold each position for 4 seconds."}
cat_of={k:c for c,ks in CAT.items() for k in ks}
EX={}
for k,i in m.items():
    if k=="broad_jump": continue
    e=db[i]
    EX[k]={"name":NAMES[k],"cat":cat_of.get(k,"Other"),"src":e["name"],"steps":e["instructions"],"note":NOTE.get(k,""),"img":[f"img/{k}_0.jpg",f"img/{k}_1.jpg"],"muscles":e["primaryMuscles"]}
R=json.load(open('/home/claude/app/routes.json'))
from routes import gr
fix={"beacons-horseshoe":(17,"Estimate: 16–19 km. Published horseshoe walks from the Taf Fechan side run 13.8–18.5 km with 640–720 m of ascent, and the Fan y Big out-and-back adds more."),
     "fan-fawr":(6.5,"Estimate: 6–7 km out and back. Steep and pathless in places."),
     "north-moor":(28,"Estimate: 26–30 km. Much of it is rough moorland and bog with few paths."),
     "princetown":(16,"Estimate: about 16 km, depending on the line you take back.")}
for r in R:
    if r["id"] in fix: r["path_km"],r["path_note"]=fix[r["id"]]
    for c in r["cps"]:
        E,N=gr(c["gr"]); c["E"],c["N"]=E,N
    r["gpx"]=open(f'/home/claude/app/build/routes/{r["id"]}.gpx').read()
    r.pop("min_climb",None)
open('/home/claude/app/data.js','w').write("const EX="+json.dumps(EX,ensure_ascii=False)+";\nconst EXCAT="+json.dumps(CAT)+";\nconst ROUTES="+json.dumps(R,ensure_ascii=False)+";\n")
print(len(EX),len(R),len(open('/home/claude/app/data.js').read())//1024,"KB")
