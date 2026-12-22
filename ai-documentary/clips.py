"""timeline.json -> the exact footage frames it needs, 12 per second: W/cf/<key>_<start>/00001.jpg. Usage: clips.py WORKDIR"""
import sys,json,os,subprocess as sp;from concurrent.futures import ThreadPoolExecutor
import footage as F
W=sys.argv[1];TL=json.load(open(W+"/timeline.json"));J={}
for h in TL["shots"]:
    for c in h.get("cs",[]): i=f"{c['k']}_{c['s']:g}";J[i]=max(J.get(i,c),c,key=lambda c:c["n"])
def go(i):
    n,c=i;d=f"{W}/cf/{n}";os.makedirs(d,exist_ok=True)
    if len(os.listdir(d))>=c["n"]: return n,"kept"
    b=F.BOX.get(c["k"]);v=(f"crop={b}," if b else "")+f"yadif=deint=interlaced,fps=12,scale=1440:810:flags=lanczos,setsar=1,unsharp=5:5:.5,eq=contrast=1.04:saturation=1.05"
    sp.run(["ffmpeg","-v","error","-y","-ss",str(c["s"]),"-i",f"{W}/news/{c['k']}.mp4","-t",str(c["n"]/12+.2),"-an","-vf",v,"-frames:v",str(c["n"]),"-q:v","3",d+"/%05d.jpg"],check=True)
    g=len(os.listdir(d));return n,"ok" if g>=c["n"] else f"SHORT {g}/{c['n']}"
r=list(ThreadPoolExecutor(4).map(go,J.items()));
for h in TL["shots"]:   # a clip may end a frame or two early: hold its last frame
    for c in h.get("cs",[]): c["n"]=min(c["n"],len(os.listdir(f"{W}/cf/{c['k']}_{c['s']:g}")))
json.dump(TL,open(W+"/timeline.json","w"))
print(len(r),"clips",[x for x in r if x[1].startswith("SHORT")])
