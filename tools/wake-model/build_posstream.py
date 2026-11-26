"""Positives as they really occur: "Hey Svara" inside 30 s of people talking + noise. Windows ending 0–0.4 s after the
phrase are positives; windows that do not touch any phrase are negatives from the very same conditions."""
import sys, numpy as np
from multiprocessing import Pool
import features as F
from build import load, noise, colour, DATA
SEG=30*16000
def run(seed):
    r=np.random.default_rng(seed)
    out=np.zeros(SEG); marks=[]; pos=int(r.uniform(0.5,1.5)*16000); lvl=10**(r.uniform(-32,-12)/20)*32768
    while pos<SEG-40000:
        isp=r.random()<0.35
        c=(POS if isp else BG)[r.integers(len(POS if isp else BG))].astype(np.float64)
        if isp: marks.append((pos,pos+len(c)))
        c=c/(np.sqrt(np.mean(c**2))+1e-9)*lvl*r.uniform(0.6,1.4); n=min(len(c),SEG-pos); out[pos:pos+n]+=c[:n]; pos+=n+int(r.uniform(0.1,1.5)*16000)
    out=colour(out,r); snr=r.choice([None,r.uniform(0,25)],p=[0.25,0.75]); sp=np.sqrt(np.mean(out**2))+1e-9
    out+=noise(SEG,r,BG[:100])*sp/10**(snr/20) if snr is not None else r.normal(0,r.uniform(2,30),SEG)
    e=F.stream_embeddings(np.clip(out,-32768,32767).astype(np.int16))
    w=np.lib.stride_tricks.sliding_window_view(e,(16,96))[:,0]
    ends=(np.arange(len(w))+26)*1280
    P=[];N=[]
    for k,en in enumerate(ends):
        if any(0<=en-m1<=0.4*16000 for m0,m1 in marks): P.append(w[k])
        elif all(en<m0 or en-m1>2.2*16000 for m0,m1 in marks): 
            if k%2==0: N.append(w[k])
    return np.array(P,np.float16).reshape(-1,16,96),np.array(N,np.float16).reshape(-1,16,96)
POS=BG=None
def init(p,b):
    global POS,BG; POS,BG=p,b
if __name__=='__main__':
    pos,pm=load('pos_*.npz'); ep,_=load('espeak_pos.npz'); sp,_=load('speech_*.npz'); xs,_=load('espeakspeech_*.npz')
    P=[pos[i] for i,m in enumerate(pm) if int(m[2])<860]+[ep[i] for i in range(len(ep)) if i%5]
    out='posstream'
    if len(sys.argv)>2 and sys.argv[2]=='v2':   # the name alone, inside talking
        p2,pm2=load('pos2_*.npz'); P=[p2[i] for i,m in enumerate(pm2) if int(m[2])<860]; out='posstream2'
    B=sp[:int(len(sp)*.85)]+xs[:int(len(xs)*.85)]
    n=int(sys.argv[1]) if len(sys.argv)>1 else 500
    with Pool(2,initializer=init,initargs=(P,B)) as p: res=p.map(run,range(5000 if out=='posstream' else 7000,(5000 if out=='posstream' else 7000)+n),chunksize=2)
    Xp=np.concatenate([a for a,_ in res]); Xn=np.concatenate([b for _,b in res])
    np.save(DATA+'X_'+out+'_train.npy',Xp); np.save(DATA+'X_neg'+out[3:]+'_train.npy',Xn); print(out,Xp.shape,'neg',Xn.shape)
