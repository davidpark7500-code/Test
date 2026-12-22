"""script.py + narration durations -> timeline.json, captions .srt, sound cue list. Usage: build.py WORKDIR"""
import sys,json,re,subprocess as sp,math,os,difflib
from script import S
import footage as F
W=sys.argv[1]
dur=lambda p:float(sp.check_output(["ffprobe","-v","0","-show_entries","format=duration","-of","csv=p=0",p]))
norm=lambda w:re.sub(r"[^a-z0-9]","",w.lower())
ASR=json.load(open("words.json"))   # {segment: [[word, start, end], ...]} from a speech recognizer, on the final narration files
def timer(s,D):
    """character position -> time inside the segment"""
    w=[(m.start(),norm(m.group())) for m in re.finditer(r"\S+",s["text"])];A=ASR[s["id"]];P=[(0,0.)]
    for a,o,n in difflib.SequenceMatcher(None,[x[1] for x in w],[norm(x[0]) for x in A],autojunk=False).get_matching_blocks():
        P+=[(w[a+j][0],min(D,A[o+j][1])) for j in range(n) if w[a+j][0]>0]
    P.append((len(s["text"]),D))
    def at(i):
        for (p,t),(p2,t2) in zip(P,P[1:]):
            if p<=i<=p2: return t+(t2-t)*(i-p)/max(1,p2-p)
    return at
t=0;shots=[];nar=[];subs=[];segs=[];sfx=[]
def cs(k,s,d): net,date=F.SRC[k];return dict(k=k,s=round(s,2),n=math.ceil(d*12)+2,net=net,date=date)
for s in S:
    if s["kind"]=="bite":   # the clip's own sound, levelled to match the narration
        k,a,b=s["key"],s["a"],s["b"];d=b-a;w=f"{W}/bite/{s['id']}.wav"
        cmd=["ffmpeg","-hide_banner","-y","-ss",str(a),"-t",str(d),"-i",f"{W}/news/{k}.mp4","-vn","-ac","1","-ar","48000"]
        m=json.loads(re.search(r"\{[^{}]*input_i[^{}]*\}",sp.run(cmd+["-af","highpass=f=90,loudnorm=I=-17:TP=-2:print_format=json","-f","null","-"],capture_output=True,text=True).stderr)[0])
        sp.run(cmd+["-af",f"highpass=f=90,volume={min(18,-15-float(m['input_i'])):.2f}dB,alimiter=limit=0.8:level=0,afade=t=in:d=0.05,afade=t=out:st={d-.1}:d=0.1",w],check=True,capture_output=True)
        lead=.1;total=round(d+lead+.22,3);shots.append(dict(t="bite",full=s["full"],t0=round(t,3),D=total,seg=s["id"],cs=[cs(k,max(0,a-lead),total)]));nar.append((w,t+lead));c=t+lead;tot=sum(map(len,s["lines"]))
        for l in s["lines"]: e=c+d*len(l)/tot;subs.append([c,e,l,1]);c=e
    elif s["kind"]=="card":
        total=s["dur"];shots.append({**s["shots"][0],"t0":round(t,3),"D":total,"seg":s["id"]})
    else:
        f=f"{W}/nar3/{s['id']}.mp3";D=dur(f);total=s["lead"]+D+s["gap"];txt=s["text"];nar.append((f,t+s["lead"]));tm=timer(s,D);at=lambda i:s["lead"]+tm(i)
        cuts=[0]+[max(.1,at(txt.index(h["cue"]))-.08) for h in s["shots"][1:]]+[total]
        for h,a,b in zip(s["shots"],cuts,cuts[1:]):
            assert b-a>.8,(s["id"],h["t"],b-a);h={k:v for k,v in h.items() if k!="cue"}
            if "L" in h: L=h.pop("L");h["cs"]=[cs(k,p,(b-a)/len(L)) for k,p in L]
            shots.append({**h,"t0":round(t+a,3),"D":round(b-a,3),"seg":s["id"]})
        parts=[];pos=0
        for x in re.findall(r".+?(?:[.?!](?=\s[A-Z]|$)|$)\s*",txt):
            while len(x.strip())>84:
                cut=max([m.end() for m in re.finditer(r"[,.] ",x[:84]) if m.end()>30] or [x[:84].rfind(" ")+1]);parts.append(x[:cut]);x=x[cut:]
            parts.append(x)
        assert "".join(parts)==txt
        for p in parts: a=at(pos);pos+=len(p);subs.append([t+a,t+at(pos),p.strip()])
    for n,q in s["sfx"]: sfx.append((n,round(t+(q if q>=0 else total+q),3)))   # negative = counted back from the end
    segs.append((s["id"],round(t,3),total));t+=total
fix=lambda p:p.replace("A.I.","AI").replace("G.P.T. six","GPT-6").replace("A.G.I.","AGI").replace("N.S.A.","NSA")
m=[]
for a,b,p,*q in subs:
    if m and not q and not m[-1][3] and len(m[-1][2])+len(p)<40 and a-m[-1][1]<.1: m[-1][1]=b;m[-1][2]+=" "+p
    else: m.append([a,b,("[Clip] " if q and (not m or not m[-1][3]) else "")+p,bool(q)])
def ts(x): x=int(x*1000);return f"{x//3600000:02d}:{x//60000%60:02d}:{x//1000%60:02d},{x%1000:03d}"
def two(p):
    if len(p)<=44:return p
    i=min((j for j,c in enumerate(p) if c==" "),key=lambda j:abs(j-len(p)/2));return p[:i]+"\n"+p[i+1:]
open("the-year-it-acted.srt","w").write("\n".join(f"{i}\n{ts(a)} --> {ts(b)}\n{two(fix(p))}\n" for i,(a,b,p,_) in enumerate(m,1)))
json.dump(dict(total=t,shots=shots,credits=open("credits.txt").read().split("\n"),imgs=sorted({h["f"] for h in shots if h["t"]=="img"}|{"dawn"}),segs=segs,nar=nar,sfx=sfx),open(f"{W}/timeline.json","w"))
cut=[(len(h["cs"]) if "cs" in h else 1,h["D"]) for h in shots if h["t"]!="credits"]
print(f"total {int(t//60)}:{t%60:04.1f}  cuts {sum(c[0] for c in cut)}  average {sum(c[1] for c in cut)/sum(c[0] for c in cut):.1f} s","longest",sorted([(h["D"],h["seg"],h["t"]) for h in shots])[-8:])
