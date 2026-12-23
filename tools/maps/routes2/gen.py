import sys,json,math,os,subprocess,numpy as np,shapely,networkx as nx,pyarrow.parquet as pq
sys.path.insert(0,'/home/user/rt');sys.path.insert(0,'/home/user/scripts')
from pts import P;from check import en,ll;from routes_new import R;from areas import AREAS
from pyproj import Transformer
from scipy.spatial import cKDTree
W="/home/user/work/";REPO="/home/user/repo/tools/data/"
TOOS=Transformer.from_crs(4326,27700,always_xy=True);TOIE=Transformer.from_crs(4326,29903,always_xy=True)
SRC={"Butser Hill":"walklakes.co.uk hill list"}
def seg_file(r):
    key=r["mapid"] or r["id"];fn=f"{W}rt_{key}_segment.parquet"
    if not os.path.exists(fn):
        if r["mapid"] and r["mapid"] in AREAS:
            from areas import ll as all_;w,s,e,n=all_(r["mapid"])
        else:
            la=[ll(P[p][0],P[p][2])[0] for p in r["pts"]];lo=[ll(P[p][0],P[p][2])[1] for p in r["pts"]]
            w,s,e,n=min(lo)-.04,min(la)-.03,max(lo)+.04,max(la)+.03
        subprocess.run(["python3","/home/user/scripts/ovt.py","transportation","segment",str(w),str(s),str(e),str(n),fn],check=True)
    return fn
G={}
def graph(r):
    fn=seg_file(r);g_="ie" if r.get("grid")=="ie" else "os";k=(fn,g_)
    if k in G:return G[k]
    T=TOIE if g_=="ie" else TOOS
    t=pq.read_table(fn).to_pandas();t=t[(t.subtype=="road")&~t["class"].isin(["motorway"])]
    g=nx.Graph()
    for b,c in zip(t.geometry,t["class"]):
        xy=np.asarray(shapely.from_wkb(b).coords);E,N=T.transform(xy[:,0],xy[:,1])
        pen=1.0 if c in("path","footway","bridleway","track","steps") else (1.6 if c in ("trunk","primary","secondary") else 1.15)
        pts=[(round(e,1),round(n,1)) for e,n in zip(E,N)]
        for p,q in zip(pts,pts[1:]):d=math.dist(p,q);g.add_edge(p,q,w=d*pen,d=d)
    nodes=list(g.nodes);G[k]=(g,nodes,cKDTree(nodes));return G[k]
routes=json.load(open(REPO+"routes.json"));tracks=json.load(open(REPO+"tracks.json"))
routes=[x for x in routes if x["id"] not in {r["id"] for r in R}]
for r in R:
    gtype="ie" if r.get("grid")=="ie" else "os"
    cps=[]
    for n in dict.fromkeys(r["pts"]):
        ref,h,g=P[n];E,N=en(ref,g);la,lo=ll(ref,g);l=1 if g=="ie" else 2;d=ref[l:];hh=len(d)//2
        cps.append({"name":n,"gr":f"{ref[:l]} {d[:hh]} {d[hh:]}","h":h,"lat":round(la,6),"lon":round(lo,6),"src":SRC.get(n,"Checked against terrain height data"),"E":E,"N":N,**({"grid":"ie"} if g=="ie" else {})})
    cp={c["name"]:c for c in cps};legs=[];tot=0;climb=0
    for a,b in zip(r["pts"],r["pts"][1:]):
        A,B=cp[a],cp[b];brg=(math.degrees(math.atan2(B["E"]-A["E"],B["N"]-A["N"]))+360)%360;km=math.dist((A["E"],A["N"]),(B["E"],B["N"]))/1000;tot+=km
        if A["h"] is not None and B["h"] is not None:climb+=max(0,B["h"]-A["h"])
        legs.append({"from":a,"to":b,"grid_bearing":round(brg)%360,"km":round(km,2)})
    o={k:v for k,v in r.items() if k not in("mapid","straight")};o.update(legs=legs,straight_km=round(tot,1),min_climb=climb,cps=cps)
    if r["mapid"]:o["mapid"]=r["mapid"]
    routes.append(o)
    g,nodes,kd=graph(r);track=[];lk=[]
    for f,t in zip(r["pts"],r["pts"][1:]):
        A,B=cp[f],cp[t];pa,pb=(A["E"],A["N"]),(B["E"],B["N"]);st=math.dist(pa,pb);da,ia=kd.query(pa);db,ib=kd.query(pb);seg=None
        if da<300 and db<300 and not r.get("straight"):
            try:
                path=nx.shortest_path(g,nodes[ia],nodes[ib],weight="w");L=sum(math.dist(p,q) for p,q in zip(path,path[1:]))+da+db
                if L<=st*2.2+400:seg=[pa]+path+[pb]
            except nx.NetworkXNoPath:pass
        kind="path" if seg else "straight";seg=seg or [pa,pb]
        L=sum(math.dist(p,q) for p,q in zip(seg,seg[1:]));lk.append((kind,round(L/1000,2),round(da),round(db)))
        c=[(int(round(x)),int(round(y))) for x,y in shapely.LineString(seg).simplify(4).coords];track+=c if not track else c[1:]
    km=sum(x[1] for x in lk);tracks[r["id"]]=dict(track=track,legs=[x[0] for x in lk],track_km=round(km,1))
    print(r["id"],"path",r["path_km"],"track",round(km,1),"straight",round(tot,1),[(x[0][0],x[1],x[2],x[3]) for x in lk])
json.dump(routes,open(REPO+"routes.json","w"),indent=1,ensure_ascii=False);json.dump(tracks,open(REPO+"tracks.json","w"))
