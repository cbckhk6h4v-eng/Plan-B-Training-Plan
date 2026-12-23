import sys,math,os,urllib.request,numpy as np
sys.path.insert(0,'/home/user/rt');from pts import P
from pyproj import Transformer
from PIL import Image
OS=Transformer.from_crs(27700,4326,always_xy=True);IE=Transformer.from_crs(29903,4326,always_xy=True)
SQ={'SH':(200000,300000),'SK':(400000,300000),'SN':(200000,200000),'SD':(300000,400000),'SU':(400000,100000)}
IESQ={'J':(300000,300000)}
def en(ref,g):
    l=ref[:2] if g=="os" else ref[:1];d=ref[len(l):];h=len(d)//2;pad=10**(5-h)//2
    o=(SQ if g=="os" else IESQ)[l];return o[0]+int(d[:h])*10**(5-h)+pad,o[1]+int(d[h:])*10**(5-h)+pad
def ll(ref,g):
    E,N=en(ref,g);lo,la=(OS if g=="os" else IE).transform(E,N);return la,lo
Z=14
def elev(la,lo):
    x=(lo+180)/360*2**Z;r=math.radians(la);y=(1-math.log(math.tan(r)+1/math.cos(r))/math.pi)/2*2**Z
    fn=f"/home/user/work/dem/{Z}_{int(x)}_{int(y)}.png"
    if not os.path.exists(fn):open(fn,'wb').write(urllib.request.urlopen(f"https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{Z}/{int(x)}/{int(y)}.png",timeout=60).read())
    im=np.asarray(Image.open(fn).convert('RGB')).astype(float);px,py=int((x%1)*256),int((y%1)*256)
    w=im[max(0,py-3):py+4,max(0,px-3):px+4];h=w[...,0]*256+w[...,1]+w[...,2]/256-32768;return h.max(),h[min(3,py),min(3,px)]
if __name__=="__main__":
  for n,(ref,h,g) in P.items():
    la,lo=ll(ref,g);mx,c=elev(la,lo);flag="" if h is None or abs(mx-h)<25 else "  <-- CHECK"
    print(f"{n:32s} {ref:10s} {la:.5f},{lo:.5f}  dem max {mx:5.0f} centre {c:5.0f}  listed {h}{flag}")
