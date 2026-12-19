import sys,math,os,io,urllib.request,numpy as np
sys.path.insert(0,'/home/user/scripts');from areas import ll
from PIL import Image
Z=14
def tx(lon,z): return (lon+180)/360*2**z
def ty(lat,z): r=math.radians(lat);return (1-math.log(math.tan(r)+1/math.cos(r))/math.pi)/2*2**z
for a in sys.argv[1:]:
    w,s,e,n=ll(a);x0,x1=int(tx(w,Z)),int(tx(e,Z));y0,y1=int(ty(n,Z)),int(ty(s,Z))
    M=np.zeros(((y1-y0+1)*256,(x1-x0+1)*256),np.float32)
    for x in range(x0,x1+1):
        for y in range(y0,y1+1):
            fn=f"dem/{Z}_{x}_{y}.png"
            if not os.path.exists(fn):
                open(fn,'wb').write(urllib.request.urlopen(f"https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{Z}/{x}/{y}.png",timeout=60).read())
            im=np.asarray(Image.open(fn).convert('RGB')).astype(np.float32)
            M[(y-y0)*256:(y-y0+1)*256,(x-x0)*256:(x-x0+1)*256]=im[...,0]*256+im[...,1]+im[...,2]/256-32768
    np.savez(f"dem/{a}.npz",M=M,x0=x0,y0=y0,z=Z)
    print(a,M.shape,M.min(),M.max())
