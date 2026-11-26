"""Realistic check: 30 s streams of held-out talking + noise with held-out "Hey Svara" every ~6 s.
Counts wakes the way the phone does (WakeNet.Trigger: one step >= single, or two in a row >= confirm)."""
import sys, os, numpy as np
from multiprocessing import Pool
import features as F
from build import load, noise, colour
import export as X
SEG=30*16000
def run(seed):
    r=np.random.default_rng(seed)
    out=np.zeros(SEG); marks=[]; pos=int(r.uniform(0.5,1.5)*16000); lvl=10**(r.uniform(-32,-14)/20)*32768
    while pos<SEG-40000:
        if r.random()<0.35:
            c=POS[r.integers(len(POS))].astype(np.float64); marks.append(pos+len(c))
        else: c=BG[r.integers(len(BG))].astype(np.float64)
        c=c/(np.sqrt(np.mean(c**2))+1e-9)*lvl*r.uniform(0.6,1.4); n=min(len(c),SEG-pos); out[pos:pos+n]+=c[:n]; pos+=n+int(r.uniform(0.3,1.5)*16000)
    import os
    clean=os.environ.get('CLEAN')=='1'
    if not clean: out=colour(out,r)
    snr=None if clean else r.choice([None,r.uniform(3,25)],p=[0.3,0.7]); sp=np.sqrt(np.mean(out**2))+1e-9
    out+=noise(SEG,r,BG[:100])*sp/10**(snr/20) if snr is not None else r.normal(0,10,SEG)
    e=F.stream_embeddings(np.clip(out,-32768,32767).astype(np.int16))
    w=np.lib.stride_tricks.sliding_window_view(e,(16,96))[:,0]
    s=np.array([X.score(CLF,x) for x in w])
    ends=(np.arange(len(s))+25+1)*1280      # window k ends at sample 1280*(k+26)
    return s,ends,marks
def count(results,single,confirm):
    hit=0;tot=0;fa=0;mins=0
    for s,ends,marks in results:
        prev=-1;events=[];quiet_until=-1
        for k,v in enumerate(s):
            if ends[k]<quiet_until: prev=-1; continue      # the phone ignores 3 s after a wake (WAKE_COOLDOWN_MS)
            if v>=single or (v>=confirm and prev>=confirm): events.append(ends[k]); prev=-1; quiet_until=ends[k]+3*16000
            else: prev=v
        tot+=len(marks); mins+=SEG/16000/60
        used=set()
        for m in marks:
            ok=[e for e in events if m-0.3*16000<=e<=m+2.0*16000]
            if ok: hit+=1; used.update(ok)
        fa+=len([e for e in events if e not in used])
    return hit/tot, fa/mins*60
POS=BG=CLF=None
def init(p,b,c):
    global POS,BG,CLF; POS,BG,CLF=p,b,c
if __name__=='__main__':
    clf=dict(np.load(__import__('os').environ.get('WAKE_DATA','wake-data/')+(sys.argv[1] if len(sys.argv)>1 else 'clf.npz')))
    pos,pm=load('pos_*.npz'); ep,_=load('espeak_pos.npz'); sp,_=load('speech_*.npz'); xs,_=load('espeakspeech_*.npz')
    P=[pos[i] for i,m in enumerate(pm) if int(m[2])>=860]+[ep[i] for i in range(len(ep)) if i%5==0]
    if os.environ.get('WITH_ALONE')=='1':
        p2,pm2=load('pos2_*.npz'); P+=[p2[i] for i,m in enumerate(pm2) if int(m[2])>=860]
    B=sp[int(len(sp)*.85):]+xs[int(len(xs)*.85):]
    n=int(sys.argv[2]) if len(sys.argv)>2 else 40
    import pickle
    cache=os.environ.get('WAKE_DATA','wake-data/')+'evalcache_'+os.environ.get('CLEAN','')+os.environ.get('WITH_ALONE','')+os.path.basename(sys.argv[1] if len(sys.argv)>1 else 'clf.npz')+f'_{n}.pkl'
    if os.path.exists(cache): res=pickle.load(open(cache,'rb'))
    else:
        with Pool(2,initializer=init,initargs=(P,B,clf)) as p: res=p.map(run,range(1000,1000+n))
        pickle.dump(res,open(cache,'wb'))
    for single,confirm in ((0.5,0.35),(0.7,0.5),(0.8,0.6),(0.9,0.7),(0.95,0.8),(0.98,0.9)):
        rec,fah=count(res,single,confirm); print(f'single {single} confirm {confirm}: recall {rec:.3f}  false wakes {fah:.1f}/hour')
