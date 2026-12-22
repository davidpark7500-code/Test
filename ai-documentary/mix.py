"""Narration + soundbites + score + effects -> master.wav. Usage: mix.py WORKDIR
The score follows the story: it builds across the five locks, peaks as December arrives, stops dead for "it happened again",
creeps back for the 2027 loop, stops again for the answer, then a quiet piano cue carries the ending."""
import json,sys,subprocess as sp,numpy as np
W=sys.argv[1];T=json.load(open(W+"/timeline.json"));seg={i:(a,a+d) for i,a,d in T["segs"]};tot=T["total"];R=48000;N=int(tot*R)+1
def rd(f,ss=0,d=None): return np.frombuffer(sp.run(["ffmpeg","-v","error","-ss",str(ss),*(["-t",str(d)] if d else []),"-i",f,"-ac","1","-ar",str(R),"-f","f32le","-"],capture_output=True,check=True).stdout,np.float32).astype(float)
def add(B,x,t,g=1.):
    i=int(t*R)
    if i<0: x=x[-i:];i=0
    x=x[:max(0,N-i)];B[i:i+len(x)]+=x*g
nar=np.zeros(N);mus=np.zeros(N);fx=np.zeros(N)
for f,t in T["nar"]: add(nar,rd(f),t)
# ---- effects, synthesized
rng=np.random.default_rng(4)
def env(n,a,d): t=np.arange(n)/R;return np.minimum(1,t/a)*np.exp(-t/d)
def boom():
    n=int(2.2*R);t=np.arange(n)/R;f=38+52*np.exp(-t/.09);return np.sin(2*np.pi*np.cumsum(f)/R)*env(n,.003,.55)*.9+np.convolve(rng.standard_normal(n),np.ones(90)/90,"same")*env(n,.002,.12)*1.2
def clunk():
    n=int(.7*R);t=np.arange(n)/R;m=sum(a*np.sin(2*np.pi*f*t)*np.exp(-t/d) for f,a,d in[(172,.7,.07),(431,.5,.05),(1130,.32,.09),(2260,.2,.06),(3410,.12,.04)]);x=m+rng.standard_normal(n)*np.exp(-t/.008)*.7;k=int(.075*R);y=x*.45;y[k:]+=x[:-k];b=boom();y=np.concatenate([y,np.zeros(len(b)-n)]);return y*.8+np.concatenate([np.zeros(k),b[:-k]])*.55
def riser(L=3.1):
    n=int(L*R);t=np.arange(n)/n;x=rng.standard_normal(n);lo=np.cumsum(x-np.convolve(x,np.ones(400)/400,"same"));hi=np.convolve(x,np.ones(7)/7,"same");lo/=np.abs(lo).max();hi/=np.abs(hi).max()
    s=np.sin(2*np.pi*np.cumsum(90*2**(2.2*t))/R);return (lo*(1-t)*.3+hi*t*.6+s*.25)*t**2.2*.8
def tick(): n=int(.09*R);t=np.arange(n)/R;return (np.sin(2*np.pi*2100*t)+.6*np.sin(2*np.pi*3700*t))*np.exp(-t/.008)*.5
G=dict(boom=(boom,.5),clunk=(clunk,.62),riser=(riser,.34),tick=(tick,.3))
for n,t in T["sfx"]: add(fx,G[n][0](),t,G[n][1])
# ---- score
def cue(f,off,a,b,g=1.,fi=1.5,fo=2.,L=None):
    """play file f from `off` between film times a and b; loops the steady part with crossfades if it runs out"""
    x=rd(f);L=L or len(x)/R;out=np.zeros(int((b-a)*R)+1);p=0;o=off;first=True
    while p<b-a-.05:
        d=min(L-o,b-a-p);y=x[int(o*R):int((o+d)*R)].copy();c=int(min(2,d/3)*R)
        if not first: y[:c]*=np.linspace(0,1,c)
        if p+d<b-a-.05: y[-c:]*=np.linspace(1,0,c);step=d-c/R
        else: step=d
        i=int(p*R);y=y[:len(out)-i];out[i:i+len(y)]+=y;p+=step;o=off if off<L-20 else 10;first=False
    for n,s in((int(fi*R),0),(int(fo*R),1)):
        n=max(1,min(n,len(out)))
        if s: out[-n:]*=np.linspace(1,0,n)
        else: out[:n]*=np.linspace(0,1,n)
    add(mus,out,a,g)
B=W+"/raw3/music.mp3";M0=W+"/nar_numbered/m0.mp3";M1=W+"/nar_numbered/m1.mp3";s=lambda k:seg[k][0];e=lambda k:seg[k][1]
cue(B,0,0,e("title"),.95,fi=.3,fo=1.2)                         # hook: ticking pulse
cue(M0,30,s("L1")+.4,s("L2"),.9)                               # locks 1-2: the restrained cue
cue(B,28,s("L2"),s("L3")-.2,.9,fo=1.5)
D=e("f3")-s("L3")                                              # locks 3-5 and the montage: one long climb, ending on the peak
mid=s("L5");cue(B,40,s("L3"),mid+1,.85,fi=1,fo=2.5,L=130)
q=e("f3")-mid;st=max(0,196-q)
if q>196: cue(B,60,mid,e("f3")-150,.95,fi=2,fo=3);cue(B,46,e("f3")-152,e("f3"),1.1,fi=3,fo=.04)
else: cue(B,st,mid,e("f3"),1.1,fi=2,fo=.04)
cue(M0,60,s("g2"),e("g4"),.75,fi=3,fo=2)                       # after the silence: unease
cue(B,60,s("h1"),e("hq"),.9,fi=3,fo=.6)                        # the loop and 2027
cue(M1,0,s("i3")+.6,s("i4")+.2,.8,fi=2,fo=1.5)                 # after the answer
cue(B,150,s("i4"),e("i4")-.5,1.0,fi=.8,fo=.05)
cue(M1,95 if tot-s("i6")<85 else 60,s("i6")-.2,tot,1.05,fi=2.5,fo=5)
# the climb: each lock sits a little higher than the last
mus*=10**(np.interp(np.arange(N)/R,[s("L1"),s("L3"),s("L5"),s("e3"),s("f3"),e("f3")],[-2,0,2.2,1.2,1.2,1.2])*np.where(np.arange(N)/R>e("f3"),0,1)/20)
# ---- duck the score under speech: 9 dB down while someone talks, quick to fall, slow to rise
k=int(.02*R);r=np.sqrt(np.convolve(nar**2,np.ones(k)/k,"same"))[::k]>.012;g=np.ones(len(r));v=1.
for i,on in enumerate(r): v+=((.36 if on else 1.)-v)*(.35 if on else .028);g[i]=v
g=np.interp(np.arange(N),np.arange(len(g))*k,g);mus*=g*10**(-6/20)
for n,x in(("nar",nar),("mus",mus),("fx",fx)): print(n,"peak",round(np.abs(x).max(),2))
np.stack([nar*1.12+mus+fx*.62]*2,1).astype(np.float32).tofile(W+"/m.f32")
sp.run(["ffmpeg","-v","error","-y","-f","f32le","-ar",str(R),"-ac","2","-i",W+"/m.f32","-af","highpass=f=28,alimiter=limit=0.8:attack=4:release=60:level=0",W+"/master.wav"],check=True)
d=lambda x:round(float(10*np.log10((x**2).mean()+1e-12)),1)
print("music level by section, dB:"," ".join(f"{i}:{d(mus[int(a*R):int((a+l)*R)])}" for i,a,l in T["segs"]))
