"""Narration on the timeline + ducked score -> master.wav. Usage: mix.py WORKDIR"""
import json,sys,subprocess as sp
W=sys.argv[1];T=json.load(open(W+"/timeline.json"));seg={i:(a,d) for i,a,d in T["segs"]};tot=T["total"]
run=lambda c:sp.run(c,check=True)
inp=[];fl=[]
for i,(f,t) in enumerate(T["nar"]):
    inp+=["-i",f];ms=int(t*1000);fl.append(f"[{i}]aresample=48000,aformat=channel_layouts=mono,adelay={ms}[a{i}]")
n=len(T["nar"])
run(["ffmpeg","-v","error","-y",*inp,"-filter_complex",";".join(fl)+";"+"".join(f"[a{i}]" for i in range(n))+f"amix=inputs={n}:normalize=0:duration=longest,highpass=f=70,apad,atrim=0:{tot},pan=stereo|c0=c0|c1=c0[o]","-map","[o]",W+"/nar.wav"])
# score cues: (file, in-file start, film start, film end). A new cue every chapter, so the score breathes.
D={"m0":200,"m1":185};cues=[]
def fill(f,a,b,off=0):
    L=D[f]-6
    while b-a>3:
        e=min(b,a+L-off);cues.append((f,off,a,e+(3 if e<b else 0)));a=e;off=0
b=lambda i:seg[i][0]
fill("m0",0,b("c1a")+6)
for i in range(1,8): fill("m0",b(f"ch{i}")-.5 if i>1 else b("c1b"),b(f"ch{i+1}")-.8,(i*23)%90 if i>1 else 40)
fill("m1",b("ch8")-.3,b("ch9"));fill("m1",b("end1")-1,tot,0)
inp=[];fl=[]
for k,(f,o,a,e) in enumerate(cues):
    inp+=["-i",f"{W}/nar/{f}.mp3"];d=e-a;a=max(0,a)
    fl.append(f"[{k}]aresample=48000,atrim={o}:{o+d},asetpts=PTS-STARTPTS,afade=t=in:d=2.5,afade=t=out:st={max(0,d-3.5)}:d=3.5,adelay={int(a*1000)}:all=1[m{k}]")
run(["ffmpeg","-v","error","-y",*inp,"-filter_complex",";".join(fl)+";"+"".join(f"[m{k}]" for k in range(len(cues)))+f"amix=inputs={len(cues)}:normalize=0:duration=longest,volume=-7dB,apad,atrim=0:{tot}[o]","-map","[o]",W+"/mus.wav"])
run(["ffmpeg","-v","error","-y","-i",W+"/nar.wav","-i",W+"/mus.wav","-filter_complex","[0]asplit[n][k];[1][k]sidechaincompress=threshold=0.02:ratio=6:attack=60:release=900:makeup=1[d];[n][d]amix=inputs=2:normalize=0,volume=1.5dB,alimiter=limit=0.8:level=0[o]","-map","[o]","-ar","48000",W+"/master.wav"])
print(len(cues),"cues")
