from pyproj import Transformer
AREAS={"brecon":("Brecon Beacons",295500,307500,214500,223500),
       "dartmoor":("Dartmoor",251500,263500,71500,94000),
       "lakes":("Lake District",319500,339500,502500,514000)}
T=Transformer.from_crs(27700,4326,always_xy=True)
def ll(a):
    _,x0,x1,y0,y1=AREAS[a];xs=[];ys=[]
    for x in (x0,x1):
        for y in (y0,y1):
            lo,la=T.transform(x,y);xs.append(lo);ys.append(la)
    return min(xs)-.005,min(ys)-.005,max(xs)+.005,max(ys)+.005
