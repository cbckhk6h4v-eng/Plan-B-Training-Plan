import json, math
from pyproj import Transformer
T = Transformer.from_crs("EPSG:27700","EPSG:4326",always_xy=True)
SQ={'SN':(200000,200000),'SO':(300000,200000),'SX':(200000,0),'NY':(300000,500000)}
def gr(s):
    s=s.replace(' ','');l=s[:2];d=s[2:];h=len(d)//2
    e=int(d[:h].ljust(5,'0'));n=int(d[h:].ljust(5,'0'))
    # centre of the square for 6/8 fig refs
    pad=10**(5-h)//2 if h<5 else 0
    return SQ[l][0]+e+pad, SQ[l][1]+n+pad
def ll(s):
    E,N=gr(s); lon,lat=T.transform(E,N); return lat,lon
# validation against published coordinates
for ref,lat,lon in [("SX5787374216",50.55039978,-4.00754396),("SN982203",51.8719510,-3.4800584),("NY235121",54.49843,-3.1827147),("SX5809390152",50.693595,-4.010588)]:
    a,b=ll(ref); print(ref, round(a,5),round(b,5),'err m≈',round(math.hypot((a-lat)*111000,(b-lon)*111000*math.cos(math.radians(lat)))))

P={ # name: (grid ref, height m or None, source)
 "Storey Arms car park":("SN982203",None,"walkingbritain.co.uk"),
 "Corn Du":("SO007213",873,"summitpost / Wikipedia"),
 "Pen y Fan":("SO012215",886,"Wikipedia"),
 "Cribyn":("SO024213",795,"summitpost / Wikipedia"),
 "Bwlch ar y Fan (the Gap)":("SO0314120555",600,"RCAHMW place-names; height komoot"),
 "Fan y Big":("SO036206",719,"Natural Resources Wales"),
 "Torpantau car park":("SO056176",None,"walkingbritain.co.uk"),
 "Pont Cwmyfedwen car park":("SO042164",None,"Natural Resources Wales"),
 "Fan Fawr":("SN969193",734,"Wikipedia"),
 "Rowtor (Sandpits) car park":("SX596923",None,"Dartmoor National Park Authority"),
 "Yes Tor":("SX5808490156",619,"Ordnance Survey trig pillar"),
 "High Willhays":("SX580892",621,"Wikipedia"),
 "Great Links Tor":("SX550867",589,"Wikipedia (List of hills of Devon)"),
 "Fur Tor":("SX588831",572,"Wikipedia / BBC Countryfile"),
 "Cut Hill":("SX598827",603,"Wikipedia"),
 "Hangingstone Hill":("SX617861",603,"Wikipedia"),
 "Princetown car park":("SX589734",421,"Dartmoor National Park Authority; height visorando"),
 "North Hessary Tor":("SX5787374216",517,"Ordnance Survey trig pillar"),
 "Great Mis Tor":("SX562769",538,"Wikipedia"),
 "Cox Tor":("SX531762",None,"Wikipedia (List of Dartmoor tors)"),
 "Ambleside (Rydal Road)":("NY375045",None,"walkingbritain.co.uk"),
 "Nab Scar":("NY356073",450,"summitpost Wainwright list"),
 "Heron Pike":("NY356083",612,"summitpost Wainwright list"),
 "Great Rigg":("NY355104",766,"Wikipedia"),
 "Fairfield":("NY358117",873,"Wikipedia"),
 "Hart Crag":("NY368112",822,"summitpost Wainwright list"),
 "Dove Crag":("NY374104",792,"haroldstreet.org.uk"),
 "High Pike":("NY374088",656,"summitpost Wainwright list"),
 "Low Pike":("NY373078",508,"haroldstreet.org.uk"),
 "Seathwaite Farm":("NY2351512165",131,"summitpost"),
 "Stockley Bridge":("NY2345510930",198,"summitpost"),
 "Esk Hause":("NY233081",759,"Wikipedia (Lake District passes)"),
 "Scafell Pike":("NY215072",978,"summitpost Wainwright list"),
 "Styhead Tarn":("NY222098",None,"leaney.org"),
}
R=[
 {"id":"fan-dance","area":"Brecon Beacons","name":"Fan Dance","map":"OS Explorer OL12","type":"Out and back",
  "pts":["Storey Arms car park","Corn Du","Pen y Fan","Bwlch ar y Fan (the Gap)","Torpantau car park","Bwlch ar y Fan (the Gap)","Pen y Fan","Corn Du","Storey Arms car park"],
  "path_km":24,"path_note":"About 24 km on the ground (comparable published routes give 21.8–24 km with about 1,100 m of ascent).",
  "notes":"The classic selection test route. Up from Storey Arms to Pen y Fan, down Jacob's Ladder towards the Gap, then south along the old Roman road (Gap Road) past the Neuadd reservoirs to Torpantau, and back the same way. Paths are clear in good weather. In cloud the summit plateau and Jacob's Ladder need care."},
 {"id":"beacons-horseshoe","area":"Brecon Beacons","name":"Beacons Horseshoe","map":"OS Explorer OL12","type":"Circuit",
  "pts":["Pont Cwmyfedwen car park","Bwlch ar y Fan (the Gap)","Fan y Big","Bwlch ar y Fan (the Gap)","Cribyn","Pen y Fan","Corn Du","Pont Cwmyfedwen car park"],
  "path_km":19,"path_note":"About 18–20 km on the ground depending on the return line.",
  "notes":"All four main tops from the Taf Fechan side. Go north up the Gap Road, out to Fan y Big and back to the Gap, then over Cribyn, Pen y Fan and Corn Du. Return south along the Craig Gwaun Taf ridge back to the forest."},
 {"id":"fan-fawr","area":"Brecon Beacons","name":"Fan Fawr extension","map":"OS Explorer OL12","type":"Out and back",
  "pts":["Storey Arms car park","Fan Fawr","Storey Arms car park"],
  "path_km":6,"path_note":"About 5–6 km. Steep and pathless in places.",
  "notes":"A short, steep pull west of the A470. Add it after a Fan Dance lap for extra climb, or use it on its own to practise compass work: the top is broad and featureless."},
 {"id":"north-moor","area":"Dartmoor","name":"North Moor high tors","map":"OS Explorer OL28","type":"Circuit",
  "pts":["Rowtor (Sandpits) car park","Yes Tor","High Willhays","Great Links Tor","Fur Tor","Cut Hill","Hangingstone Hill","Rowtor (Sandpits) car park"],
  "path_km":28,"path_note":"Expect 26–30 km. Much of it is rough moorland and bog with few paths.",
  "notes":"The highest and most remote ground on Dartmoor, and true navigation country: tussocks, peat hags and few paths, the same terrain the Ten Tors event uses. Fur Tor and Cut Hill are a long way from any road. The whole route is inside the Okehampton firing range."},
 {"id":"princetown","area":"Dartmoor","name":"Princetown tors","map":"OS Explorer OL28","type":"Circuit",
  "pts":["Princetown car park","North Hessary Tor","Great Mis Tor","Cox Tor","Princetown car park"],
  "path_km":16,"path_note":"About 15–17 km depending on the line you take back.",
  "notes":"A shorter western Dartmoor loop with good tracks out of Princetown, past the North Hessary mast, then open moor to Great Mis Tor and Cox Tor. Good for a midweek loaded TAB. Great Mis Tor is on the edge of the Merrivale firing range."},
 {"id":"fairfield","area":"Lake District","name":"Fairfield Horseshoe","map":"OS Explorer OL7","type":"Circuit",
  "pts":["Ambleside (Rydal Road)","Nab Scar","Heron Pike","Great Rigg","Fairfield","Hart Crag","Dove Crag","High Pike","Low Pike","Ambleside (Rydal Road)"],
  "path_km":17,"path_note":"About 16.5–17 km with roughly 1,050 m of ascent.",
  "notes":"A classic ridge round of eight fells on good paths. The summit of Fairfield is a broad stony plateau with crags to the north. In mist, take a careful bearing off it towards Hart Crag."},
 {"id":"scafell","area":"Lake District","name":"Scafell Pike from Seathwaite","map":"OS Explorer OL6","type":"Circuit",
  "pts":["Seathwaite Farm","Stockley Bridge","Esk Hause","Scafell Pike","Styhead Tarn","Stockley Bridge","Seathwaite Farm"],
  "path_km":14,"path_note":"About 13–15 km with roughly 950 m of ascent.",
  "notes":"England's highest summit by the Grains Gill and Esk Hause route, returning by the Corridor Route to Sty Head. The ground near the summit is rough boulder field. Seathwaite is one of the wettest places in England, so expect streams in spate."},
]
def bearing(a,b):
    (e1,n1),(e2,n2)=gr(P[a][0]),gr(P[b][0]); return (math.degrees(math.atan2(e2-e1,n2-n1))+360)%360, math.hypot(e2-e1,n2-n1)/1000
out=[]
for r in R:
    legs=[];tot=0;climb=0;known=True
    for a,b in zip(r["pts"],r["pts"][1:]):
        brg,km=bearing(a,b);tot+=km
        ha,hb=P[a][1],P[b][1]
        if ha is not None and hb is not None: climb+=max(0,hb-ha)
        legs.append({"from":a,"to":b,"grid_bearing":round(brg),"km":round(km,2)})
    cps=[]
    for n in dict.fromkeys(r["pts"]):
        lat,lon=ll(P[n][0]);cps.append({"name":n,"gr":P[n][0][:2]+" "+P[n][0][2:2+(len(P[n][0])-2)//2]+" "+P[n][0][2+(len(P[n][0])-2)//2:],"h":P[n][1],"lat":round(lat,6),"lon":round(lon,6),"src":P[n][2]})
    o=dict(r);o.update(legs=legs,straight_km=round(tot,1),min_climb=climb,cps=cps);out.append(o)
    # GPX
    def wpt(c,tag):
        ele=f"<ele>{c['h']}</ele>" if c['h'] else ""
        return f'  <{tag} lat="{c["lat"]}" lon="{c["lon"]}">{ele}<name>{c["name"]}</name><desc>OS grid {c["gr"]}</desc></{tag}>'
    byname={c["name"]:c for c in cps}
    g=['<?xml version="1.0" encoding="UTF-8"?>','<gpx version="1.1" creator="BACs &amp; Hills Training Plan" xmlns="http://www.topografix.com/GPX/1/1">',
       f'  <metadata><name>{r["name"]} ({r["area"]}) – checkpoints</name><desc>Checkpoint route: straight lines between checkpoints, not a path track. Navigate on the ground with {r["map"]}.</desc></metadata>']
    g+= [wpt(c,"wpt") for c in cps]
    g+= [f'  <rte><name>{r["name"]}</name>']+["  "+wpt(byname[n],"rtept") for n in r["pts"]]+['  </rte>','</gpx>']
    open(f'/home/claude/app/build/routes/{r["id"]}.gpx','w').write("\n".join(g).replace("&","&amp;").replace("&amp;amp;","&amp;"))
json.dump(out,open('/home/claude/app/routes.json','w'),indent=1)
for o in out: print(o["name"],o["straight_km"],"km straight,",o["path_km"],"path; min climb",o["min_climb"])
