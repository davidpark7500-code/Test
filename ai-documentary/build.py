"""script.py + narration durations -> timeline.json, subtitles .srt, narration track. Usage: build.py WORKDIR"""
import sys,json,re,subprocess
from script import S
import footage as F,math,os
W=sys.argv[1]
# phrase on which shot 2,3,... starts
CUE={"open1":["It decided"],"open2":["And for days"],"open3":["artificial intelligence wiped","It put data","It solved","And it left"],
"c1a":["Until then"],"c1b":["And Wall Street"],"c1c":["A trader at"],"c1d":["Both were built","By the end of the year"],
"c2a":["The Pentagon wanted"],"c2b":["So the Defense"],"c2c":["called the designation"],"c2d":["Cloud services"],
"c3a":["and the problem was"],"c3b":["That was more"],"c3d":["It was to cut"],"c3e":["And China already","Estimates of"],
"c4a":["The models ran"],"c4b":["The goal was"],"c4c":["It caught"],"c4d":None,"c5a":["It could run"],
"c5b":["Brockman said he","The truth is"],"c5c":["The assistant on"],"c5d":["They signed","And while the European"],"c5e":["In October","That same month"],
"c6a":["In August"],"c6b":["In American","In a Gallup"],"c6c":["there were forty one"],"c6d":["That number needs"],"c6e":["Older workers","The young are"],
"c7a":["and that had become","One week later","It raised"],"c7a2":["On December third"],"c7b":["For three years"],"c7c":["It called"],"c7c2":["They had been"],"c8a":["It told a story","This December"],
"c8c":["It estimated"],"c8d":["Others think"],"c8e":["But patience"],"c8f":["thinks they will spread"],
"c8g":["says a single"],"c8h":["Next December","Someone will"],"end1":["To sign the contract","To vote"],"end2":["What do we want"]}
def dur(p): return float(subprocess.check_output(["ffprobe","-v","0","-show_entries","format=duration","-of","csv=p=0",p]))
# word start times: align the script to the speech recognizer's words (words.json, times on the joined narration)
import difflib
norm=lambda w:re.sub(r"[^a-z0-9]","",w.lower())
ASR=json.load(open("words.json"));VO=[]
for s in S:
    if s["text"]:
        VO.append(s)
off=0;flat=[];OFF={}
for s in VO:
    D=dur(f"{W}/nar/{s['id']}.mp3");OFF[s["id"]]=(off,D)
    for m in re.finditer(r"\S+",s["text"]): flat.append([s["id"],m.start(),norm(m.group()),None])
    off+=D
for a,o,n in difflib.SequenceMatcher(None,[f[2] for f in flat],[norm(w[0]) for w in ASR],autojunk=False).get_matching_blocks():
    for j in range(n): flat[a+j][3]=ASR[o+j][1]
TM={}
for f in flat: TM.setdefault(f[0],[]).append(f)
def attime(s,i):
    o,D=OFF[s["id"]];P=[(0,0.0)]+[(p,min(D,max(0,t-o))) for _,p,_,t in TM[s["id"]] if t is not None and p>0 and -.3<t-o<D+.3]+[(len(s["text"]),D)]
    for (p,t),(p2,t2) in zip(P,P[1:]):
        if p<=i<=p2: return t+(t2-t)*(i-p)/(p2-p)
t=0;shots=[];nar=[];subs=[];segs=[]
def bite(key):
    """a soundbite: the clip's own sound, levelled to match the narration, with captions spread over it by length"""
    global t
    k,a,b,L=F.BITES[key];d=b-a;id="b_"+key.strip("<");w=f"{W}/bite/{id}.wav";os.makedirs(W+"/bite",exist_ok=True);af=f"afade=t=in:d=0.06,afade=t=out:st={d-.12}:d=0.12"
    cmd=["ffmpeg","-hide_banner","-y","-ss",str(a),"-t",str(d),"-i",f"{W}/news/{k}.mp4","-vn","-ac","1","-ar","48000"]
    m=json.loads(re.search(r"\{[^{}]*input_i[^{}]*\}",subprocess.run(cmd+["-af","highpass=f=90,loudnorm=I=-17:TP=-2:print_format=json","-f","null","-"],capture_output=True,text=True).stderr)[0])
    subprocess.run(cmd+["-af",f"highpass=f=90,volume={min(18,-15-float(m['input_i'])):.2f}dB,alimiter=limit=0.8:level=0,"+af,w],check=True,capture_output=True)
    lead=.25;D=round(d+lead+.4,3);shots.append(dict(t="bite",w=1,t0=round(t,3),D=D,seg=id,cs=[cs(k,max(0,a-lead),D)]));nar.append((w,t+lead));c=t+lead;tot=sum(map(len,L))
    for l in L: e=c+d*len(l)/tot;subs.append([c,e,l,1]);c=e
    segs.append((id,t,D));t+=D
def cs(k,s,d): net,date=F.SRC[k];return dict(k=k,s=round(s,2),n=math.ceil(d*12)+2,net=net,date=date)
for s in S:
    for i,L in ((i,F.OV.get((s["id"],i))) for i in range(len(s["shots"]))):
        if L: s["shots"][i]=dict(t="clip",w=1,L=L)
used=set()
for s in S:
    if s["id"] in F.SKIP: continue
    if "<"+s["id"] in F.BITES: bite("<"+s["id"])
    if s["text"]:
        f=f"{W}/nar/{s['id']}.mp3";D=dur(f);lead=.35;total=lead+D+s["gap"];txt=s["text"]
        nar.append((f,t+lead));at=lambda i,s=s:lead+attime(s,i)
        c=CUE.get(s["id"]);k=len(s["shots"])
        if s["id"]=="c4d": c=["That may be right"]; s["shots"].reverse()
        cuts=[0]
        if k>1:
            assert c and len(c)==k-1,s["id"]
            for p in c:
                assert txt.count(p)==1,(s["id"],p,txt.count(p)); cuts.append(max(0,at(txt.index(p))-.15))
        cuts.append(total)
        for h,a,b in zip(s["shots"],cuts,cuts[1:]):
            assert b-a>1.8,(s["id"],h["t"],b-a); shots.append({**h,"t0":round(t+a,3),"D":round(b-a,3),"seg":s["id"],**({"cs":[cs(k,p,(b-a)/len(h["L"])) for k,p in h["L"]]} if "L" in h else {})})
        # captions: up to ~80 chars, break at punctuation first
        clean=txt.replace("\n"," ");parts=[];pos=0
        for sent in re.findall(r".+?(?:[.?!](?=\s[A-Z]|$)|$)\s*",clean):
            sent_l=sent;
            while len(sent_l.strip())>84:
                cut=max([m.end() for m in re.finditer(r"[,.] ",sent_l[:84]) if m.end()>30] or [sent_l[:84].rfind(" ")+1]);parts.append(sent_l[:cut]);sent_l=sent_l[cut:]
            parts.append(sent_l)
        assert "".join(parts)==clean
        for p in parts:
            a=at(pos);pos+=len(p);subs.append([t+a,t+at(pos),p.strip()])
    else:
        total=s["dur"];shots.append({**s["shots"][0],"t0":round(t,3),"D":total,"seg":s["id"]})
    segs.append((s["id"],t,total));t+=total
    if s["id"] in F.BITES: bite(s["id"])
fix=lambda p:p.replace("A.I.","AI").replace("G.P.T. six","GPT-6").replace("A.G.I.","AGI").replace("M.I.T.","MIT")
m=[]
for a,b,p,*q in subs:
    if m and not q and len(m[-1][2])+len(p)<40 and a-m[-1][1]<.1: m[-1][1]=b;m[-1][2]+=" "+p
    else: m.append([a,b,("[Clip] " if q and (not m or not m[-1][3]) else "")+p,bool(q)])
def ts(x): x=int(x*1000);return f"{x//3600000:02d}:{x//60000%60:02d}:{x//1000%60:02d},{x%1000:03d}"
def two(p):
    if len(p)<=44:return p
    i=min((j for j,c in enumerate(p) if c==" "),key=lambda j:abs(j-len(p)/2));return p[:i]+"\n"+p[i+1:]
open("the-year-it-acted.srt","w").write("\n".join(f"{i}\n{ts(a)} --> {ts(b)}\n{two(fix(p))}\n" for i,(a,b,p,_) in enumerate(m,1)))
credits=open("credits.txt").read().split("\n")
json.dump(dict(total=t,shots=shots,credits=credits,imgs=sorted({h["f"] for h in shots if h["t"]=="img"}|{"dawn"}),segs=segs,nar=nar),open(f"{W}/timeline.json","w"))
print("total",t,"=",int(t//60),":",round(t%60),"shots",len(shots),"captions",len(m),"longest shots",sorted([(h["D"],h["seg"],h["t"]) for h in shots])[-8:])
