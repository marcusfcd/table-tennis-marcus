"""Builds the game's human meshes from the MakeHuman CC0 base mesh.
Usage: python3 tools/build_humans.py <makehuman/data dir> <out dir>
Produces humans.json (header) + humans.bin (quantised buffers) + skin.png / skin_n.png
Clothing, shoes, scalp and skin maps are generated here; nothing third-party is bundled except the CC0 body."""
import sys, json, os, numpy as np
from PIL import Image, ImageFilter
D, OUT = sys.argv[1], sys.argv[2]
os.makedirs(OUT, exist_ok=True)
V=[];VT=[];F=[];g=''
for l in open(f'{D}/3dobjs/base.obj'):
    p=l.split()
    if not p: continue
    if p[0]=='v': V.append([float(x) for x in p[1:4]])
    elif p[0]=='vt': VT.append([float(x) for x in p[1:3]])
    elif p[0]=='g': g=p[1]
    elif p[0]=='f': F.append((g,[tuple(int(x or 0)-1 for x in q.split('/')[:2]) for q in p[1:]]))
V=np.array(V);VT=np.array(VT);NV=len(V)
def tris(groups):
    o=[]
    for g,f in F:
        if g in groups or any(g.startswith(x) for x in groups if x.endswith('*') and g.startswith(x[:-1])):
            o.append([f[0],f[1],f[2]])
            if len(f)==4: o.append([f[0],f[2],f[3]])
    return np.array(o)              # n,3,2 (v,vt)
BODY=tris(['body'])
LASH=tris([g for g,_ in F if 'eyelash' in g])
_tc={}
def target(p):
    if p not in _tc:
        d=np.zeros((NV,3))
        for l in open(f'{D}/targets/{p}.target'):
            q=l.split()
            if len(q)==4 and q[0][0]!='#': d[int(q[0])]=[float(x) for x in q[1:]]
        _tc[p]=d
    return _tc[p]
def mask(p):
    m=np.linalg.norm(target(p),axis=1); return m/m.max()
skel=json.load(open(f'{D}/rigs/default.mhskel'));J=skel['joints'];SB=skel['bones']
W=json.load(open(f'{D}/rigs/default_weights.mhw'))['weights']
fing=[f'finger{i}-{j}' for i in range(1,6) for j in range(1,4)]
BN=['hips','spine','chest','neck','head']
for s in 'LR': BN+=[x+'.'+s for x in ['clav','uarm','larm','twist','hand']+fing+['thigh','calf','foot','toe']]
BI={b:i for i,b in enumerate(BN)}
def bmap(b):
    s=b[-1] if b[-2:] in('.L','.R') else ''; n=b[:-2] if s else b
    if n in('root','pelvis','spine05'): return [('hips',1)]
    if n in('spine04','spine03'): return [('spine',1)]
    if n in('spine02','spine01','breast'): return [('chest',1)]
    if n.startswith('neck'): return [('neck',1)]
    if n=='clavicle': return [('clav.'+s,1)]
    if n=='shoulder01': return [('clav.'+s,.5),('uarm.'+s,.5)]
    if n.startswith('upperarm'): return [('uarm.'+s,1)]
    if n=='lowerarm01': return [('larm.'+s,1)]
    if n=='lowerarm02': return [('twist.'+s,1)]
    if n=='wrist' or n.startswith('metacarpal'): return [('hand.'+s,1)]
    if n in fing: return [(b,1)]
    if n.startswith('upperleg'): return [('thigh.'+s,1)]
    if n.startswith('lowerleg'): return [('calf.'+s,1)]
    if n=='foot': return [('foot.'+s,1)]
    if n.startswith('toe'): return [('toe.'+s,1)]
    return [('head',1)]
WM=np.zeros((NV,len(BN)))
for b,l in W.items():
    a=np.array(l)
    for t,k in bmap(b): np.add.at(WM[:,BI[t]],a[:,0].astype(int),a[:,1]*k)
WM/=np.maximum(WM.sum(1,keepdims=True),1e-6)
HEAD={'hips':'root','spine':'spine04','chest':'spine02','neck':'neck01','head':'head'}
for s in 'LR':
    for a,b in dict(clav='clavicle',uarm='upperarm01',larm='lowerarm01',twist='lowerarm02',hand='wrist',thigh='upperleg01',calf='lowerleg01',foot='foot',toe='toe2-1').items(): HEAD[f'{a}.{s}']=f'{b}.{s}'
    for f in fing: HEAD[f'{f}.{s}']=f'{f}.{s}'
def joints(v):
    j={b:v[J[SB[HEAD[b]]['head']]].mean(0) for b in BN}
    for s in 'LR':
        for i in range(1,6): j[f'tip{i}.{s}']=v[J[SB[f'finger{i}-3.{s}']['tail']]].mean(0)
    j['headtop']=v[J[SB['head']['tail']]].mean(0)
    return j
def make(c):
    v=V.copy(); G=c['g']; w3=lambda x,lo,hi:{lo:max(0,1-2*x),'average'+lo[3:]:1-abs(2*x-1),hi:max(0,2*x-1)}
    for e,k in c['eth'].items(): v+=k*target(f'macrodetails/{e}-{G}-young')
    mu=w3(c['mus'],'minmuscle','maxmuscle'); we=w3(c['wgt'],'minweight','maxweight')
    for a,x in mu.items():
        for b,y in we.items():
            if x*y>0:
                v+=x*y*target(f'macrodetails/universal-{G}-young-{a}-{b}')
                h=c['h']; 
                if h!=.5: v+=x*y*abs(2*h-1)*target(f"macrodetails/height/{G}-young-{a}-{b}-{'max' if h>.5 else 'min'}height")
                v+=x*y*c.get('prop',.6)*target(f'macrodetails/proportions/{G}-young-{a}-{b}-idealproportions')
    for t,k in c.get('d',{}).items():
        for q in ([t.replace('@','l'),t.replace('@','r')] if '@' in t else [t]): v+=k*target(q)
    v*=.1; bv=np.unique(BODY[:,:,0]); v[:,1]-=v[bv,1].min()
    if 'H' in c: v*=c['H']/v[bv,1].max()
    return v
C=[
 dict(id='kai',H=1.73,g='male',eth={'asian':1},mus=.66,wgt=.42,h=.42,d={'head/head-oval':.5,'chin/chin-width-decr':.3,'nose/nose-width1-decr':.3,'eyebrows/eyebrows-angle-up':.5}),
 dict(id='marcus',H=1.9,g='male',eth={'african':1},mus=.88,wgt=.55,h=.68,d={'head/head-square':.4,'chin/chin-width-incr':.4,'chin/chin-prominent-incr':.3}),
 dict(id='viktor',H=1.91,g='male',eth={'caucasian':1},mus=.72,wgt=.62,h=.75,d={'head/head-rectangular':.6,'nose/nose-scale-vert-incr':.3,'nose/nose-hump-incr':.35,'chin/chin-width-incr':.5,'eyebrows/eyebrows-trans-down':.5}),
 dict(id='luca',H=1.8,g='male',eth={'caucasian':.85,'african':.15},mus=.6,wgt=.4,h=.52,d={'head/head-triangular':.25,'nose/nose-curve-convex':.3,'chin/chin-cleft-incr':.5}),
 dict(id='elena',H=1.76,g='female',eth={'caucasian':1},mus=.55,wgt=.4,h=.62,d={'head/head-oval':.6,'nose/nose-point-up':.3,'chin/chin-width-decr':.2}),
 dict(id='jin',H=1.77,g='male',eth={'asian':1},mus=.55,wgt=.33,h=.55,d={'head/head-invertedtriangular':.4,'chin/chin-height-incr':.2,'nose/nose-scale-horiz-decr':.3}),
 dict(id='sofia',H=1.7,g='female',eth={'caucasian':.5,'african':.5},mus=.62,wgt=.45,h=.55,d={'head/head-round':.3,'chin/chin-width-decr':.3}),
 dict(id='wei',H=1.82,g='male',eth={'asian':1},mus=.76,wgt=.48,h=.62,d={'head/head-rectangular':.35,'chin/chin-prominent-incr':.3,'eyebrows/eyebrows-trans-down':.4,'nose/nose-scale-vert-incr':.25}),
 dict(id='you_m',H=1.8,g='male',eth={'caucasian':.4,'african':.3,'asian':.3},mus=.65,wgt=.47,h=.58,d={'head/head-oval':.3}),
 dict(id='you_f',H=1.71,g='female',eth={'caucasian':.4,'african':.3,'asian':.3},mus=.55,wgt=.42,h=.55,d={'head/head-oval':.4}),
]
meshes=[make(c) for c in C]
gen=meshes[8]; gj=joints(gen)
def vnormals(v,t):
    fn=np.cross(v[t[:,1]]-v[t[:,0]],v[t[:,2]]-v[t[:,0]]); n=np.zeros_like(v)
    for i in range(3): np.add.at(n,t[:,i],fn)
    return n/np.maximum(np.linalg.norm(n,axis=1,keepdims=True),1e-9)
BT=BODY[:,:,0]
# ---- region fields on the generic body
wb=lambda *n: sum(WM[:,BI[x]] for x in n)
def limb(v,a,b): d=b-a; return ((v-a)@d)/(d@d)
arm=wb('uarm.L','uarm.R','larm.L','larm.R','twist.L','twist.R','hand.L','hand.R',*[f'{f}.{s}' for f in fing for s in 'LR'])
leg=wb('thigh.L','thigh.R','calf.L','calf.R','foot.L','foot.R','toe.L','toe.R')
side=np.where(gen[:,0]>0,0,1); S='LR'
at=np.where(side==0,limb(gen,gj['uarm.L'],gj['larm.L']),limb(gen,gj['uarm.R'],gj['larm.R']))
lt=np.where(side==0,limb(gen,gj['thigh.L'],gj['calf.L']),limb(gen,gj['thigh.R'],gj['calf.R']))
isarm=(arm>.5)|((at>.15)&(np.abs(gen[:,0])>abs(gj['uarm.L'][0])*1.02)&(gen[:,1]>gj['hips'][1]-.05)&(arm>.2))
hipy=gj['thigh.L'][1]; hemY=hipy-.07; neckw=wb('neck','head')
neckpt=gj['neck']; nd=np.sqrt(((gen-neckpt-np.array([0,.035,.015]))**2*np.array([1,.0,1])).sum(1))
shirtM=((~isarm)&(gen[:,1]>hemY)&(neckw<.42)&~((gen[:,1]>gj['neck'][1]+.01)&(nd<.066)) & (gen[:,1]<gj['neck'][1]+.10)) | (isarm&(at<.60))
handish=gen[:,1]<1.2
shirtM&=~(isarm&(at>=.60))
waistY=hipy+.10
shortM=(gen[:,1]<waistY)&(~isarm)&(lt<.76)&(arm<.1)
sockM=(~isarm)&(lt>1)&(gen[:,1]<gj['foot.L'][1]+.10)&(gen[:,1]>.035)
footM=(~isarm)&(gen[:,1]<gj['foot.L'][1]+.005)&(leg>.5)
EXT=[]                             # (a,b,t) cut points; index NV+i
def ext(a):                        # extend any per-vertex array to the cut points
    if not EXT or len(a)>NV: return a
    A=[]
    for x,y,t in EXT: A.append((A[x-NV] if x>=NV else a[x])*(1-t)+(A[y-NV] if y>=NV else a[y])*t)
    return np.concatenate([a,np.array(A).reshape(len(A),*a.shape[1:])])
def clip(tri,f):                   # keep f>0, splitting triangles on the zero line
    out=[];cache={};fl=list(f)
    def val(i): return fl[i] if i<len(fl) else 0.
    def cut(p,q):
        a,b=p[0],q[0];k=(min(a,b),max(a,b))
        if k not in cache:
            t=val(k[0])/(val(k[0])-val(k[1])); EXT.append((k[0],k[1],t)); cache[k]=NV+len(EXT)-1
        return (cache[k],p[1])
    for T in tri:
        T=[tuple(x) for x in T]; o=[]
        for i in range(3):
            a,b=T[i],T[(i+1)%3]; A,B=val(a[0])>0,val(b[0])>0
            if A: o.append(a)
            if A!=B: o.append(cut(a,b))
        for i in range(1,len(o)-1): out.append([o[0],o[i],o[i+1]])
    return np.array(out)
def faces(m,mode='all'): return BODY[(m[BT].all(1) if mode=='all' else m[BT].any(1))]
neckF=lambda v,j: -(v[:,1]-(j['neck'][1]+.014-.62*(v[:,2]-j['neck'][2])))
isT=(arm<.5)|isarm
SH=BODY[(gen[BT][:,:,1]>hemY-.06).all(1)&(gen[BT][:,:,1]<gj['neck'][1]+.16).all(1)&~((lt[BT]>.5)&(leg[BT]>.5)).any(1)&~(gen[BT][:,:,1]<hemY-.0).all(1)|(isarm[BT]).all(1)]
SH=SH[~((isarm[SH[:,:,0]]&(at[SH[:,:,0]]>.60)).all(1))]
SH=clip(SH,neckF(gen,gj)); SH=clip(SH,ext(gen[:,1]-hemY)*np.where(ext(isarm*1.)>.5,0,1)+np.where(ext(isarm*1.)>.5,1,0)); SH=clip(SH,ext(np.where(isarm,.60-at,.3)))
SO=BODY[(arm[BT]<.1).all(1)&(gen[BT][:,:,1]<waistY+.05).all(1)&(lt[BT]<1).any(1)&~isarm[BT].any(1)]
SO=clip(SO,ext(waistY-gen[:,1])); SO=clip(SO,ext(.76-lt))
SK=BODY[(~isarm[BT]).all(1)&(lt[BT]>.8).any(1)]
SK=clip(SK,ext(gj['foot.L'][1]+.10-gen[:,1])); SK=clip(SK,ext(gen[:,1]-.03))
def erode(m,n):
    m=m.copy()
    for _ in range(n):
        bad=~m[BT].all(1); q=np.zeros(NV,bool); q[BT[bad].ravel()]=True; m&=~q
    return m
hid=erode(shirtM&(neckF(gen,gj)>.03),2)|erode(shortM,1)|erode(footM,0)|erode(shirtM|shortM,3)
BD=BODY[~hid[BT].any(1)]
# ---- head landmarks & scalp
ears=np.maximum.reduce([mask(f'ears/{s}-ear-scale-incr') for s in 'lr'])>.12
eye=(gen[J['eye.L____head']].mean(0)+gen[J['eye.R____head']].mean(0))/2
hv=np.where(WM[:,BI['head']]>.4)[0]; hv=np.intersect1d(hv,np.unique(BT)); top=gen[hv,1].max(); H=top-eye[1]
hc=np.array([0,eye[1]+.25*H,(gen[hv,2].max()+gen[hv,2].min())/2-.01])
az=np.abs(np.arctan2(gen[:,0],gen[:,2]-hc[2]))
hl=np.interp(np.degrees(az),[0,25,42,58,72,84,96,112,130,150,180],[.60,.62,.56,.34,.08,-.22,.05,.02,-.35,-.62,-.66])
hfield=(gen[:,1]-eye[1])/H-hl
scalpM=(hfield>-.10)&(wb('head','neck')>.6)&~ears&(gen[:,1]>eye[1]-.75*H)
SC=BODY[((wb('head','neck')>.6)&~ears)[BT].all(1)&(hfield[BT]>-.6).all(1)&(gen[BT][:,:,1]>eye[1]-.75*H).all(1)]
SC=clip(SC,ext(hfield+.10))
NE=NV+len(EXT)
sc_adj=None
def adjacency(t):
    e=np.concatenate([t[:,[0,1]],t[:,[1,2]],t[:,[2,0]]]); e=np.concatenate([e,e[:,::-1]]); return np.unique(e,axis=0)
def smooth(v,t,it,pin=None,lam=.5):
    e=adjacency(t); cnt=np.bincount(e[:,0],minlength=len(v)).astype(float); v=v.copy(); ok=cnt>0
    for _ in range(it):
        s=np.zeros_like(v); np.add.at(s,e[:,0],v[e[:,1]]); m=s/np.maximum(cnt,1)[:,None]
        nv=v+lam*(m-v); nv[~ok]=v[~ok]
        if pin is not None: nv=nv*(1-pin[:,None])+v*pin[:,None]
        v=nv
    return v
def border(t):
    e=np.concatenate([t[:,[0,1]],t[:,[1,2]],t[:,[2,0]]]); k={}
    for a,b in e: k[(min(a,b),max(a,b))]=k.get((min(a,b),max(a,b)),0)+1
    q=np.zeros(NE,bool)
    for (a,b),n in k.items():
        if n==1: q[a]=q[b]=True
    return q
bSH,bSO=border(SH[:,:,0]),border(SO[:,:,0])
def level(v,b,sel,axis):         # flatten hem loops
    i=np.where(b&sel)[0]
    if len(i)==0: return
    a=axis/np.linalg.norm(axis); h=v[i]@a; v[i]+=np.outer(h.mean()-h,a)
def cloth(v,kind):
    j=joints(v); v=ext(v)
    if kind=='shirt':
        t=SH[:,:,0]; s=smooth(v,t,14,pin=bSH*1.); n=vnormals(s,t)
        o=.012+.019*np.clip((j['chest'][1]-v[:,1])/.35,0,1)
        sl=isarm|(at>0)&(arm>.35); o=np.where(sl,.010+.022*np.clip(at/.6,0,1),o); o=np.where(neckw>.15,.005,o)
        r=s+n*o[:,None]; body=(~sl)&(v[:,1]<j['chest'][1])
        # gather waist into a straight drape
        level(r,bSH,body&(v[:,1]<j['hips'][1]+.05),np.array([0,1.,0]))
        for sd in range(2): level(r,bSH,isarm&(side==sd)&(at>.4),j['larm.'+S[sd]]-j['uarm.'+S[sd]])
        r=smooth(r,t,3,pin=bSH*.8); return r
    t=SO[:,:,0]; s=smooth(v,t,14,pin=bSO*1.); n=vnormals(s,t)
    o=.005+.034*np.clip(lt/.76,0,1)**1.2; inner=np.clip(1-np.abs(v[:,0])/.05,0,1); o=o*(1-.6*inner)
    r=s+n*o[:,None]
    for sd in range(2): level(r,bSO,(side==sd)&(lt>.5),np.array([0,1.,0]))
    # keep legs from crossing the middle
    m=lt>.12; r[:,0]=np.where(m&(side==0),np.maximum(r[:,0],.006),np.where(m&(side==1),np.minimum(r[:,0],-.006),r[:,0]))
    return smooth(r,t,3,pin=bSO*.8)
# everything from here on works on the extended vertex set
WM0=WM;genE=ext(gen);WM=ext(WM);at=ext(at);lt=ext(lt);neckw=ext(neckw);arm=ext(arm);isarm=ext(isarm*1.)>.5;side=(genE[:,0]<=0)*1
az=ext(az);hfield0=hfield;hfield=ext(hfield)
# ---- shoes: parametric loft
NS,NR=26,20
def shoe(v,j,s):
    ank,toe=j['foot.'+s],j['toe.'+s]; ids=np.where((WM0[:,BI['foot.'+s]]+WM0[:,BI['toe.'+s]]>.5))[0]; ids=np.intersect1d(ids,np.unique(BT))
    d=toe-ank; d[1]=0; d/=np.linalg.norm(d); r=np.cross([0,1,0],d); q=v[ids]-ank; a=q@d
    a0,a1=a.min()-.012,a.max()+.014; L=a1-a0; b=q@r; mid=(np.percentile(b,3)+np.percentile(b,97))/2
    P=[];col=[];sk=[];uv=[]
    for i in range(NS):
        x=i/(NS-1); y=.5-.5*np.cos(np.pi*x)
        w=np.interp(y,[0,.04,.12,.3,.5,.7,.82,.92,.98,1],[.004,.022,.034,.036,.038,.047,.046,.036,.018,.004])*(L/.29)
        h=np.interp(y,[0,.05,.15,.3,.42,.55,.72,.88,.97,1],[.045,.085,.098,.10,.098,.082,.062,.050,.040,.03])*(L/.29)
        curve=np.interp(y,[0,.4,.75,1],[0,0,.004,-.004])*(1 if s=='L' else -1)
        for k in range(NR):
            th=2*np.pi*k/NR; c,sn=np.cos(th),np.sin(th)   # sn -1 bottom .. 1 top
            if sn<-.55: px,py=np.sign(c)*abs(c)**.35*w*1.04,.0
            elif sn<-.15: px,py=np.sign(c)*w*1.10,.026
            elif sn<.02: px,py=np.sign(c)*w*1.0,.028
            else: px,py=np.sign(c)*abs(c)**.75*w*(1-.25*sn**2*np.interp(y,[0,.3,.6,1],[1,1,.6,.2])),.028+(h-.028)*sn**.8
            py+=np.interp(y,[0,.8,1],[.004,0,.014])*(1-sn)*.5
            p=ank+d*(a0+y*L)+r*(mid+curve+px); p[1]=py+.001; P.append(p)
            uv.append([y,k/NR]); tw=np.clip((y-.62)/.16,0,1); sk.append(tw)
    T=[]
    for i in range(NS-1):
        for k in range(NR):
            A=i*NR+k;B=i*NR+(k+1)%NR;Cc=A+NR;Dd=B+NR; T+=[[A,Cc,B],[B,Cc,Dd]]
    P=np.array(P);T=np.array(T)
    fn=np.cross(P[T[:,1]]-P[T[:,0]],P[T[:,2]]-P[T[:,0]]); 
    c=P.mean(0)
    if ((P[T].mean(1)-c)*fn).sum()<0: T=T[:,::-1]
    return P,T,np.array(uv),np.array(sk)
# ---- pack
blob=bytearray();hdr={'bones':BN,'parts':{},'chars':{}}
def put(a):
    while len(blob)%4: blob.append(0)
    o=len(blob); blob.extend(a.tobytes()); return [o,int(a.size),a.dtype.name]
def splitverts(t):
    k=t.reshape(-1,2); u,inv=np.unique(k,axis=0,return_inverse=True); return u,inv.reshape(-1,3)
def topw(ids,w=None):
    w=WM[ids] if w is None else w; o=np.argsort(-w,axis=1)[:,:4]; x=np.take_along_axis(w,o,1); x/=x.sum(1,keepdims=True)
    q=np.round(x*255).astype(int); q[:,0]+=255-q.sum(1); return o.astype(np.uint8),q.astype(np.uint8)
parts={}
def addpart(name,t,uvfn=None,extra=None):
    u,idx=splitverts(t); ids=u[:,0]; uv=VT[u[:,1]] if uvfn is None else uvfn(ids)
    si,sw=topw(ids); parts[name]=(ids,idx)
    hdr['parts'][name]={'n':len(ids),'idx':put(idx.astype(np.uint16)),'uv':put(uv.astype(np.float32)),'si':put(si),'sw':put(sw)}
    if extra is not None: hdr['parts'][name]['ex']=put(extra[ids].astype(np.float32))
addpart('body',BD);addpart('sock',SK);addpart('lash',LASH)
def planar(t):          # front in left half, back in right half of the texture
    n=vnormals(genE,SH[:,:,0]); f=t.copy(); c=n[t[:,:,0]].mean(1)[:,2]>0; f[:,:,1]=np.where(c,0,1)[:,None]; return f
SHs=planar(SH)
gS=cloth(gen,'shirt')
def shuv(u): 
    p=gS[u[:,0]]; b=u[:,1]; return np.stack([np.clip((p[:,0]*np.where(b==0,1,-1)/.92+.5),0.01,.99)*.5+.5*b,(p[:,1]-.75)/.85],1)
def addp2(name,t,uvf):
    u,idx=splitverts(t); si,sw=topw(u[:,0]); parts[name]=(u[:,0],idx)
    hdr['parts'][name]={'n':len(u),'idx':put(idx.astype(np.uint16)),'uv':put(uvf(u).astype(np.float32)),'si':put(si),'sw':put(sw)}
addp2('shirt',SHs,shuv)
def souv(u): p=genE[u[:,0]]; return np.stack([np.where(p[:,0]>0,lt[u[:,0]],lt[u[:,0]])*0+np.arctan2(p[:,2]-gj['thigh.L'][2],np.abs(p[:,0])-abs(gj['thigh.L'][0]))/6.283+.5,np.clip(lt[u[:,0]],-.5,1)],1)
SOs=SO.copy();SOs[:,:,1]=0
addp2('shorts',SOs,souv)
addpart('scalp',SC,extra=hfield)
hdr['parts']['scalp']['az']=put(az[parts['scalp'][0]].astype(np.float32))
for c,v in zip(C,meshes):
    j=joints(v); vE=ext(v); bn=vnormals(vE,BT); ln=vnormals(v,LASH[:,:,0]); kn=vnormals(vE,SK[:,:,0]); sn=vnormals(vE,SC[:,:,0]); cn=ext(vnormals(v,BT)); cn/=np.maximum(np.linalg.norm(cn,axis=1,keepdims=True),1e-9)
    vs,vo=cloth(v,'shirt'),cloth(v,'shorts')
    src={'body':(v,bn),'sock':(vE+cn*.003,cn),'lash':(v,ln),'shirt':(vs,vnormals(vs,SH[:,:,0])),'shorts':(vo,vnormals(vo,SO[:,:,0])),'scalp':(vE,cn)}
    e={}
    for n,(p,nn) in src.items():
        ids=parts[n][0]; e[n]=[put(np.round(p[ids]*12000).astype(np.int16)),put(np.round(nn[ids]*127).astype(np.int8))]
    for s in 'LR':
        p,t,uv,tw=shoe(v,j,s)
        if 'shoe'+s not in hdr['parts']:
            w=np.zeros((len(p),len(BN)));w[:,BI['foot.'+s]]=1-tw;w[:,BI['toe.'+s]]=tw; si,sw=topw(None,w)
            hdr['parts']['shoe'+s]={'n':len(p),'idx':put(t.astype(np.uint16)),'uv':put(uv.astype(np.float32)),'si':put(si),'sw':put(sw)}
        fn=np.cross(p[t[:,1]]-p[t[:,0]],p[t[:,2]]-p[t[:,0]]);nn=np.zeros_like(p)
        for i in range(3): np.add.at(nn,t[:,i],fn)
        nn/=np.maximum(np.linalg.norm(nn,axis=1,keepdims=True),1e-9)
        e['shoe'+s]=[put(np.round(p*12000).astype(np.int16)),put(np.round(nn*127).astype(np.int8))]
    eyes=[]
    for s in 'lr':
        t=tris([f'helper-{s}-eye'])[:,:,0]; q=v[np.unique(t)]; ctr=(q.max(0)+q.min(0))/2; eyes.append([*ctr,float((q.max(0)-q.min(0))[1]/2)])
    
    hdr['chars'][c['id']]={'g':c['g'],'parts':e,'eyes':np.round(eyes,5).tolist(),'j':{k:np.round(x,5).tolist() for k,x in j.items()},'top':float(v[hv,1].max())}
    print(c['id'],'height',round(float(v[np.unique(BT),1].max()),3))
print({k:(p['n'],p['idx'][1]//3) for k,p in hdr['parts'].items()},'bytes',len(blob))
open(f'{OUT}/humans.bin','wb').write(blob);json.dump(hdr,open(f'{OUT}/humans.json','w'),separators=(',',':'))
# ---- skin modulation map (white = base tone) and hair/brow mask in alpha
R=1024
lips=np.clip(np.maximum(mask('mouth/mouth-upperlip-volume-incr'),mask('mouth/mouth-lowerlip-volume-incr'))*1.6,0,1)
cheek=np.maximum(mask('cheek/l-cheek-volume-incr'),mask('cheek/r-cheek-volume-incr')); nose=mask('nose/nose-volume-incr')
fingt=np.clip(wb(*[f'{f}.{s}' for f in fing for s in 'LR']),0,1)[:NV]
A=np.stack([gen[:,0],gen[:,1],gen[:,2],lips,cheek,nose,fingt,ears*1.,WM0[:,BI['head']],hfield0],1)
buf=np.zeros((R,R,A.shape[1]));cov=np.zeros((R,R),bool)
uvp=VT*[R,-R]+[0,R]
for t in BODY:
    p=uvp[t[:,1]];a=A[t[:,0]];x0,y0=np.floor(p.min(0)-1).astype(int);x1,y1=np.ceil(p.max(0)+1).astype(int)
    x0,y0=max(x0,0),max(y0,0);x1,y1=min(x1,R-1),min(y1,R-1)
    X,Y=np.meshgrid(np.arange(x0,x1+1)+.5,np.arange(y0,y1+1)+.5)
    d=(p[1,1]-p[2,1])*(p[0,0]-p[2,0])+(p[2,0]-p[1,0])*(p[0,1]-p[2,1])
    if abs(d)<1e-9: continue
    l0=((p[1,1]-p[2,1])*(X-p[2,0])+(p[2,0]-p[1,0])*(Y-p[2,1]))/d;l1=((p[2,1]-p[0,1])*(X-p[2,0])+(p[0,0]-p[2,0])*(Y-p[2,1]))/d;l2=1-l0-l1
    m=(l0>-.12)&(l1>-.12)&(l2>-.12)&~(cov[y0:y1+1,x0:x1+1]&~((l0>=0)&(l1>=0)&(l2>=0)))
    val=l0[...,None]*a[0]+l1[...,None]*a[1]+l2[...,None]*a[2]; buf[y0:y1+1,x0:x1+1][m]=val[m];cov[y0:y1+1,x0:x1+1][m]=True
rng=np.random.default_rng(3)
def noise(s):
    q=Image.fromarray((rng.random((R//s+2,R//s+2))*255).astype(np.uint8)).resize((R,R),Image.BICUBIC); return np.asarray(q)/255-.5
col=np.ones((R,R,3))
def mul(m,c): 
    global col; col=col*(1-m[...,None])+col*np.array(c)*m[...,None]
x,y,z=buf[...,0],buf[...,1],buf[...,2]; ss=lambda a,b,t:np.clip((t-a)/(b-a),0,1)**2*(3-2*np.clip((t-a)/(b-a),0,1))
mul(np.clip(buf[...,4],0,1)*.7,[1.02,.88,.86]);mul(np.clip(buf[...,5],0,1)*.6,[1.0,.88,.86]);mul(buf[...,7]*.6,[1,.86,.83]);mul(buf[...,6]*.5,[1,.92,.90])
mul(ss(.10,.75,buf[...,3])*.8,[.88,.68,.67])
face=(buf[...,8]>.5)&(z>0)
ed=np.sqrt((np.abs(x)-abs(gen[J['eye.L____head']].mean(0)[0]))**2+((y-eye[1])*1.5)**2)
mul(face*np.clip(1-ed/.026,0,1)*.8,[.84,.74,.73])
b=1+noise(4)*.05+noise(16)*.07+noise(64)*.06; col*=b[...,None]; col[...,1:]*=(1+noise(32)*.05)[...,None]
fr=(rng.random((R,R))>.9985)*1.; fr=np.asarray(Image.fromarray((fr*255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(.8)))/255*2; mul(np.clip(fr,0,1)*.25,[.7,.6,.55])
ex=np.abs(x)-abs(gen[J['eye.L____head']].mean(0)[0]); t=(np.abs(x)-.013)/.045
by=eye[1]+.0205+.0065*np.sin(np.clip(t,0,1)*2.3)-.004*np.clip(t-.6,0,1); th=np.interp(t,[-.05,0,.12,.6,1,1.05],[0,.0040,.0056,.0044,.0012,0])
brow=face*np.clip(1.25-np.abs(y-by)/np.maximum(th,1e-5),0,1)*((t>0)&(t<1.02))
brow=np.clip(brow*(.9+noise(2)*.35),0,1)
stub=face*ss(.0,-.05,y-(eye[1]-.055))*ss(-.75*H,-.6*H,y-eye[1])*0
beard=((buf[...,8]>.35)&(y<eye[1]-.022)&(buf[...,3]<.18))*ss(-.028,-.045,y-eye[1]-np.interp(np.abs(x),[0,.03,.075],[-.016,-.022,-.004]))*ss(eye[2]-.095,eye[2]-.06,z)*ss(-.165,-.135,y-eye[1])
sc=ss(-.04,.05,buf[...,9])*(buf[...,8]>.4)*(buf[...,7]<.3)
Image.fromarray((np.clip(col,0,1.15)/1.15*255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(.6)).save(f'{OUT}/skin.jpg',quality=88)
Image.fromarray((np.clip(np.stack([brow,beard,sc],2),0,1)*255).astype(np.uint8)).save(f'{OUT}/skinmask.jpg',quality=90)
