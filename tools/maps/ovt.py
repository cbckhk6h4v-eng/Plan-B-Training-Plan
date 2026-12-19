import sys,os,pyarrow.dataset as ds,pyarrow.fs as fs,pyarrow.parquet as pq,pyarrow.compute as pc
theme,typ,w,s,e,n,out=sys.argv[1],sys.argv[2],*map(float,sys.argv[3:7]),sys.argv[7]
f=fs.S3FileSystem(anonymous=True,region="us-west-2",proxy_options=os.environ["HTTPS_PROXY"])
path=f"overturemaps-us-west-2/release/2026-12-16.0/theme={theme}/type={typ}/"
d=ds.dataset(path,filesystem=f,format="parquet")
flt=(pc.field("bbox","xmin")<e)&(pc.field("bbox","xmax")>w)&(pc.field("bbox","ymin")<n)&(pc.field("bbox","ymax")>s)
cols=[c for c in d.schema.names if c in ("id","geometry","names","class","subclass","subtype","road_surface","elevation","categories","bbox","basic_category")]
t=d.to_table(filter=flt,columns=cols)
pq.write_table(t,out);print(out,t.num_rows)
