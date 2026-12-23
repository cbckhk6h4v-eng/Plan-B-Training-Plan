from pyproj import Transformer
AREAS={"brecon":("Brecon Beacons",295500,307500,214500,223500),
       "dartmoor":("Dartmoor",251500,263500,71500,94000),
       "lakes":("Lake District",319500,339500,502500,514000),
       "blackmtn":("Black Mountain",276500,290500,214000,225000),
       "elan":("Elan Valley",284000,298000,258500,272500),
       "eryri":("Eryri (Snowdonia)",258000,273000,350500,366500),
       "peak":("Dark Peak",402500,417000,382500,398500),
       "cairngorm":("Cairngorms",289500,304500,795500,809500),
       "dales":("Yorkshire Dales",371000,386500,470500,484500),
       "mourne":("Mourne Mountains",326000,339000,318500,331500)}
# Areas not on the British National Grid: EPSG code of their grid (29903 = Irish Grid, as on OSNI maps)
GRID={"mourne":29903}
def epsg(a): return GRID.get(a,27700)
def ll(a):
    T=Transformer.from_crs(epsg(a),4326,always_xy=True)
    _,x0,x1,y0,y1=AREAS[a];xs=[];ys=[]
    for x in (x0,x1):
        for y in (y0,y1):
            lo,la=T.transform(x,y);xs.append(lo);ys.append(la)
    return min(xs)-.005,min(ys)-.005,max(xs)+.005,max(ys)+.005
