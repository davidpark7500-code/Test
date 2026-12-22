"""Stills -> halftone prints, generated subjects -> sticker-edged cutouts, plus paper stock. Usage: collage_assets.py WORKDIR (needs rembg, scipy)"""
import sys,glob,os
import numpy as np
from PIL import Image,ImageFilter
from scipy import ndimage as nd
W=sys.argv[1];os.makedirs(W+"/print",exist_ok=True);os.makedirs(W+"/cut",exist_ok=True)
def tone(g,lo=2,hi=98,gam=.8):
    a,b=np.percentile(g,[lo,hi]);return np.clip((g-a)/(b-a+1e-6),0,1)**gam
def halftone(g,per=7,mix=.42):
    h,w=g.shape;y,x=np.mgrid[:h,:w];t=np.pi/4;u=(x*np.cos(t)+y*np.sin(t))*2*np.pi/per;v=(-x*np.sin(t)+y*np.cos(t))*2*np.pi/per
    s=(np.cos(u)+np.cos(v))/4+.5;d=np.clip((g-s)*3+.5,0,1);return g*(1-mix)+d*mix
TINT={"teal":(196,226,220),"yel":(250,226,130),"pink":(247,200,182),"blue":(198,216,236),"cream":(238,230,210)}
USE=dict(server="cream",trader="pink",market="blue",datacenter="cream",math="teal",graduate="cream",pentagon="blue",court="teal",smoke="cream",lock="blue",europe="cream",phage="yel",cell="cream",powerlines="pink",polling="cream",town="teal",report="yel",robot="teal",factory="cream",hands="pink",lamps="yel",desks="cream",train="yel",whitehouse="cream",dawn="cream",chip="cream")
ink=np.array([24,22,30.])
for f in glob.glob(W+"/img/*.jpg"):
    n=os.path.basename(f)[:-4];g=np.asarray(Image.open(f).convert("L").resize((1500,844),Image.LANCZOS),float)
    g=halftone(tone(g,1,99,.62));c=np.array(TINT[USE.get(n,"cream")],float);Image.fromarray((ink+(c-ink)*g[...,None]).astype("uint8")).save(f"{W}/print/{n}.jpg",quality=90)
r=np.random.default_rng(4);H,Wd=1080,1920
p=np.ones((H,Wd))*.965
for s,a in((160,.026),(40,.014),(6,.012)): q=nd.gaussian_filter(r.standard_normal((H,Wd)),s);p+=a*q/q.std()*.5
q=nd.gaussian_filter(r.standard_normal((H,Wd)),(1.2,9));p+=.007*q/q.std()
Image.fromarray((np.clip(p,0,1)[...,None]*np.array([255,253,248])).astype("uint8")).save(W+"/print/_paper0.jpg",quality=94)
from rembg import remove,new_session
ses=new_session("isnet-general-use")
for f in sorted(glob.glob(W+"/raw/*.png")):
    n=os.path.basename(f)[:-4];o=f"{W}/cut/{n}.png"
    im=Image.open(f).convert("RGB");a=np.asarray(remove(im,session=ses,only_mask=True),float)/255
    if n in("phone","ballot","rack","chip","laptop"):  # pale subjects: drop only the white that touches the frame edge
        w=np.asarray(im.convert("L"))>247;l,_=nd.label(w);e=set(np.r_[l[0],l[-1],l[:,0],l[:,-1]])-{0};a=nd.gaussian_filter((~np.isin(l,list(e))).astype(float),.8)
    m=a>.5;lab,k=nd.label(m);sz=nd.sum(m,lab,range(1,k+1));m=np.isin(lab,1+np.flatnonzero(sz>.02*sz.max()));a=a*nd.binary_dilation(m,iterations=2)
    ys,xs=np.where(m);P=26;y0,y1,x0,x1=ys.min(),ys.max()+1,xs.min(),xs.max()+1
    g=np.pad(np.asarray(im.convert("L"),float)[y0:y1,x0:x1],P);a=np.pad(a[y0:y1,x0:x1],P);s=1000/g.shape[0];wh=(round(g.shape[1]*s),1000)
    g=np.asarray(Image.fromarray(g.astype("uint8")).resize(wh,Image.LANCZOS),float);a=np.asarray(Image.fromarray((a*255).astype("uint8")).resize(wh,Image.LANCZOS),float)/255
    g=halftone(tone(np.where(a>.5,g,np.median(g[a>.5])),2,97,.85),6,.35)
    d=nd.distance_transform_edt(a<.5);d=nd.gaussian_filter(d,2.5);e=np.clip(11.5-d,0,1)  # white scissor edge
    rgb=(ink+(np.array([246,241,230.])-ink)*g[...,None])*a[...,None]+np.array([255,253,246.])*(1-a[...,None])
    Image.fromarray(np.dstack([rgb,e*255]).clip(0,255).astype("uint8")).save(o);print(n,wh)
