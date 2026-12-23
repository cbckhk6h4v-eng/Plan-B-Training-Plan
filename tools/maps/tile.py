import sys,os,math,json
from PIL import Image;Image.MAX_IMAGE_PIXELS=None
sys.path.insert(0,'/home/user/scripts');from areas import AREAS, GRID
OUT=sys.argv[1];meta={}
for a in sys.argv[2:] or AREAS:
    det=Image.open(f"/home/user/work/out/{a}_3.png").convert("RGB");ov=Image.open(f"/home/user/work/out/{a}_12.png").convert("RGB")
    mid=Image.open(f"/home/user/work/out/{a}_6.png").convert("RGB")
    levels={0:ov.resize((ov.width//2,ov.height//2),Image.LANCZOS),1:ov,2:mid,3:det}
    n=0;size=0;dims={}
    for z,im in levels.items():
        d=f"{OUT}/{a}/{z}";os.makedirs(d,exist_ok=True);dims[z]=[math.ceil(im.width/256),math.ceil(im.height/256)]
        for tx in range(math.ceil(im.width/256)):
            for ty in range(math.ceil(im.height/256)):
                t=Image.new("RGB",(256,256),(246,243,232));t.paste(im.crop((tx*256,ty*256,min(im.width,tx*256+256),min(im.height,ty*256+256))),(0,0))
                fn=f"{d}/{tx}_{ty}.webp";t.save(fn,"WEBP",quality=72,method=4);n+=1;size+=os.path.getsize(fn)
    name,x0,x1,y0,y1=AREAS[a]
    meta[a]=dict(name=name,x0=x0,x1=x1,y0=y0,y1=y1,tiles=n,bytes=size,z=[dims[k] for k in sorted(dims)])
    if a in GRID: meta[a]["grid"]="ie"
    print(a,n,round(size/1e6,1),"MB")
json.dump(meta,open(f"{OUT}/maps.json","w"),indent=1)
