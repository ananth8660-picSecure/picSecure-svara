"""Long negative streams (people talking, look-alike phrases, noise, music): every 80 ms window is a negative.
This is what the phone hears all day, so it is what keeps false wakes rare."""
import sys, numpy as np
from multiprocessing import Pool
import features as F
from build import load, noise, colour, DATA
SEG=30*16000
def stream(args):
    seed, clips = args
    r=np.random.default_rng(seed)
    out=np.zeros(SEG); pos=int(r.uniform(0.2,1.0)*16000); lvl=10**(r.uniform(-34,-12)/20)*32768
    while pos<SEG-8000:
        c=CL[clips[r.integers(len(clips))]].astype(np.float64)
        c=c/(np.sqrt(np.mean(c**2))+1e-9)*lvl*r.uniform(0.6,1.4)
        n=min(len(c),SEG-pos); out[pos:pos+n]+=c[:n]; pos+=n+int(r.uniform(0.05,1.5)*16000)
    out=colour(out,r)
    snr=r.choice([None,r.uniform(0,25)],p=[0.2,0.8])
    sp=np.sqrt(np.mean(out**2))+1e-9
    out+= noise(SEG,r,[CL[i] for i in clips[:200]])*sp/10**(snr/20) if snr is not None else r.normal(0,r.uniform(2,40),SEG)
    if r.random()<0.15: out=noise(SEG,r,[CL[i] for i in clips[:200]])*10**(r.uniform(-45,-15)/20)*32768   # noise / music only
    e=F.stream_embeddings(np.clip(out,-32768,32767).astype(np.int16))
    w=np.lib.stride_tricks.sliding_window_view(e,(16,96))[:,0]
    return w[::2].astype(np.float16)   # every other step is plenty (neighbours are near-identical)
CL=None
def init(c):
    global CL; CL=c
if __name__=='__main__':
    sp,_=load('speech_*.npz'); cn,_=load('conf_*.npz'); en,_=load('espeak_neg.npz'); xs,_=load('espeakspeech_*.npz')
    CLIPS=sp+cn+en+xs; ns,nc,ne=len(sp),len(cn),len(en)
    ss,cs,es,xx=int(ns*.85),int(nc*.85),int(ne*.8),int(len(xs)*.85)
    o=ns+nc+ne
    train=list(range(ss))+[ns+i for i in range(cs)]+[ns+nc+i for i in range(es)]+[o+i for i in range(xx)]
    test=list(range(ss,ns))+[ns+i for i in range(cs,nc)]+[ns+nc+i for i in range(es,ne)]+[o+i for i in range(xx,len(xs))]
    rng=np.random.default_rng(int(sys.argv[3]) if len(sys.argv)>3 else 11)
    if len(sys.argv)>4 and sys.argv[4]=='speechonly':
        train=list(range(ss))+[o+i for i in range(xx)]; test=list(range(ss,ns))+[o+i for i in range(xx,len(xs))]
    sfx=sys.argv[4] if len(sys.argv)>4 else ''
    for name,idx,n in (('stream_train'+sfx,train,int(sys.argv[1]) if len(sys.argv)>1 else 120),('stream_test'+sfx,test,int(sys.argv[2]) if len(sys.argv)>2 else 40)):
        if n==0: continue
        jobs=[(int(rng.integers(1<<30)),idx) for _ in range(n)]
        with Pool(2,initializer=init,initargs=(CLIPS,)) as p: res=p.map(stream,jobs,chunksize=2)
        X=np.concatenate(res); np.save(DATA+'X_'+name+'.npy',X); print(name,X.shape,'=',n*30/60,'min',flush=True)
