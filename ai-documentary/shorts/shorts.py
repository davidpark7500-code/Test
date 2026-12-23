"""Cut five vertical shorts out of the finished timeline: per-short timeline + word-timed captions + audio. Usage: shorts.py WORKDIR (run in ai-documentary/)"""
import sys,json,re,subprocess as sp,difflib,os
sys.path.insert(0,".");from script import S
W=sys.argv[1];T=json.load(open(W+"/timeline.json"));ASR=json.load(open("words.json"));seg={i:(a,a+d) for i,a,d in T["segs"]};by={s["id"]:s for s in S};norm=lambda w:re.sub(r"[^a-z0-9]","",w.lower())
FIX=[("A.I.","AI"),("G.P.T. six","GPT-6"),("Seventeen thousand six hundred","17,600"),("more than eighty percent","more than 80%"),("More than eighty percent","More than 80%"),("twenty six percent","26%"),("twenty two to twenty five","22 to 25"),("nineteen percent","19%"),("Five twenty one","5:21"),("June twelfth","June 12")]
CARD=2.8
Q=[(1,"It-got-out",seg["o1"][0],seg["o3"][1],["They locked an AI","in a box. It got out."],["What was it","looking for?"]),
(2,"The-off-switch",seg["c3"][0],seg["c5"][1],["The order that","shut off an AI"],["The off switch was","lock 3 of 5"]),
(3,"Never-hired",None,seg["fb"][1],["Who is AI","hitting first?"],["And jobs are only","part of it"]),
(4,"The-wedding",seg["g1"][0],seg["g4"][1],["AI agents staged a","wedding. Then this."],["What did the first","one want?"]),
(5,"AI-builds-AI",None,seg["h2"][1],["AI is now helping","build the next AI"],["What happens","in 2027?"])]
def words(i):
    """[(word, absolute time)] for one narration segment, timed from the recognizer"""
    s=by[i];t0=seg[i][0]+s["lead"];A=ASR[i];w=[m.group() for m in re.finditer(r"\S+",s["text"])];D=seg[i][1]-seg[i][0]-s["lead"]-s["gap"];P={0:0.,len(w):D}
    for a,o,n in difflib.SequenceMatcher(None,[norm(q) for q in w],[norm(q[0]) for q in A],autojunk=False).get_matching_blocks():
        for j in range(n): P[a+j]=A[o+j][1]
    k=sorted(P);out=[]
    for j,q in enumerate(w):
        lo=max(v for v in k if v<=j);hi=min(v for v in k if v>=j);out.append((q,t0+(P[lo] if lo==hi else P[lo]+(P[hi]-P[lo])*(j-lo)/(hi-lo))))
    out=[(re.sub(r"A\.I\.$","AI."if j+1==len(out) or out[j+1][0][0].isupper() else"AI",x),t) for j,(x,t) in enumerate(out)]
    for a,b in FIX:   # collapse spelled-out phrases to what a viewer reads faster
        aw=a.split();bw=b.split();j=0
        while j<=len(out)-len(aw):
            got=[q[0] for q in out[j:j+len(aw)]];last=got[-1]
            if got[:-1]==aw[:-1] and last.startswith(aw[-1]) and not norm(last[len(aw[-1]):]):
                tail=last[len(aw[-1]):];ts=[q[1] for q in out[j:j+len(aw)]];out[j:j+len(aw)]=[(x+(tail if n==len(bw)-1 else ""),ts[min(n,len(ts)-1)]) for n,x in enumerate(bw)]
            j+=1
    return out
os.makedirs(W+"/sh",exist_ok=True)
ST=next(t for w,t in words("f2") if w=="Stanford")-.12;MO=next(t for w,t in words("h1") if w=="More")-.12
for n,name,a,b,hook,end in Q:
    a={3:ST,5:MO}.get(n,a);sh=[];caps=[]
    for h in T["shots"]:
        if h["t0"]+h["D"]>a+.05 and h["t0"]<b-.05: sh.append({**h,"t0":round(h["t0"]-a,3)})
    for i,(p,q) in seg.items():
        if q<=a+.05 or p>=b-.05: continue
        s=by.get(i)
        if s and s["kind"]=="nar": ws=[(x,t) for x,t in words(i) if t>=a];stop=q-s["gap"]+.1;clip=0
        elif s and s["kind"]=="bite":
            t=p+.1;tot=sum(map(len,s["lines"]));ws=[];d=s["b"]-s["a"];stop=q;clip=1
            for l in s["lines"]:
                for x in l.split(): ws.append((x,t));t+=d*(len(x)+1)/(tot+len(s["lines"]))
        else: continue
        cur=[]
        for j,(x,t) in enumerate(ws):
            cur.append([x,round(t-a,3)]);nx=ws[j+1][1] if j+1<len(ws) else stop
            if j+1==len(ws) or len(" ".join(c[0] for c in cur))+len(ws[j+1][0])>(26 if re.search(r"[.?!,]$",ws[j+1][0]) else 20) or len(cur)>=(5 if re.search(r"[.?!,]$",ws[j+1][0]) else 4) or re.search(r"[.?!,]$",x): caps.append(dict(a=cur[0][1],b=round(min(nx,t+1.4)-a,3),w=cur,clip=clip));cur=[]
    L=round(b-a,3);sh.append(dict(t="endcard",t0=L,D=CARD,seg="end",lines=end))
    json.dump(dict(total=L+CARD,shots=sh,caps=caps,hook=hook,credits=[],imgs=["dawn"]),open(f"{W}/sh/{n}.json","w"))
    # sound: the film's own mix, then a hit and a tail of the score under the end card
    sp.run(["ffmpeg","-v","error","-y","-ss",str(a),"-t",str(L),"-i",W+"/master.wav","-ss","186","-t",str(CARD),"-i",W+"/raw3/music.mp3","-f","lavfi","-t",str(CARD),"-i","aevalsrc='0.8*sin(2*PI*(38*t+5*(1-exp(-t/0.09))))*exp(-t/0.45)':s=48000",
     "-filter_complex",f"[0]afade=t=in:d=0.04,afade=t=out:st={L-.15}:d=0.15[a];[1]aresample=48000,pan=stereo|c0=c0|c1=c1,volume=-5dB,afade=t=out:st=1.2:d=1.6[m];[2]pan=stereo|c0=c0|c1=c0[k];[m][k]amix=inputs=2:normalize=0[e];[a][e]concat=n=2:v=0:a=1,volume=-0.5dB,alimiter=limit=0.8:level=0[o]","-map","[o]",f"{W}/sh/{n}.wav"],check=True)
    print(n,name,f"film {a:.1f}-{b:.1f}",f"length {L+CARD:.1f}s",len(sh),"shots",len(caps),"captions")
    if n in(1,3,5): print("   "," | ".join(" ".join(w[0] for w in c["w"]) for c in caps))
json.dump({q[0]:q[1] for q in Q},open(W+"/sh/names.json","w"))
