import sys,json,math,numpy as np,shapely,networkx as nx,pyarrow.parquet as pq
sys.path.insert(0,'/home/user/scripts');from areas import AREAS
from pyproj import Transformer
from scipy.spatial import cKDTree
TO=Transformer.from_crs(4326,27700,always_xy=True);FROM=Transformer.from_crs(27700,4326,always_xy=True)
R=json.load(open('/home/user/work/ROUTES.json'))
AREA={"Brecon Beacons":"brecon","Dartmoor":"dartmoor","Lake District":"lakes"}
G={}
def graph(a):
    if a in G: return G[a]
    t=pq.read_table(f"/home/user/work/{a}_segment.parquet").to_pandas()
    t=t[(t.subtype=="road")&~t["class"].isin(["motorway"])]
    g=nx.Graph()
    for b,c in zip(t.geometry,t["class"]):
        ln=shapely.from_wkb(b);xy=np.asarray(ln.coords);E,N=TO.transform(xy[:,0],xy[:,1])
        pen=1.0 if c in("path","footway","bridleway","track","steps") else (1.6 if c in ("trunk","primary","secondary") else 1.15)
        pts=[(round(e,1),round(n,1)) for e,n in zip(E,N)]
        for p,q in zip(pts,pts[1:]):
            d=math.dist(p,q);g.add_edge(p,q,w=d*pen,d=d)
    nodes=list(g.nodes);G[a]=(g,nodes,cKDTree(nodes));return G[a]
out={}
for r in R:
    a=AREA[r["area"]];g,nodes,kd=graph(a);cp={c["name"]:c for c in r["cps"]}
    track=[];legs=[]
    for f,t in zip(r["pts"],r["pts"][1:]):
        A,B=cp[f],cp[t];pa,pb=(A["E"],A["N"]),(B["E"],B["N"]);st=math.dist(pa,pb)
        da,ia=kd.query(pa);db,ib=kd.query(pb);seg=None
        if da<300 and db<300:
            try:
                path=nx.shortest_path(g,nodes[ia],nodes[ib],weight="w")
                L=sum(math.dist(p,q) for p,q in zip(path,path[1:]))+da+db
                if L<=st*2.2+400: seg=[pa]+path+[pb]
            except nx.NetworkXNoPath: pass
        if seg is None: seg=[pa,pb];kind="straight"
        else: kind="path"
        L=sum(math.dist(p,q) for p,q in zip(seg,seg[1:]))
        legs.append(dict(kind=kind,km=round(L/1000,2),snap=(round(da),round(db))))
        # simplify
        ls=shapely.LineString(seg).simplify(4)
        c=[(int(round(x)),int(round(y))) for x,y in ls.coords]
        track+=c if not track else c[1:]
    km=sum(l["km"] for l in legs)
    out[r["id"]]=dict(track=track,legs=[l["kind"] for l in legs],track_km=round(km,1))
    print(r["id"],r["path_km"],round(km,1),[(l["kind"][0],l["km"],l["snap"]) for l in legs])
json.dump(out,open('/home/user/work/tracks.json','w'))
