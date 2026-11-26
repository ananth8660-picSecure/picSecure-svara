"""Turns the synthesised clips (synth.py) into training windows of 16 embeddings, as the phone sees them.
Each example is 3.04 s of audio ending a little after the phrase, mixed with noise / reverb / mic colouring."""
import glob, sys, numpy as np
from multiprocessing import Pool
import features as F
DATA=__import__('os').environ.get('WAKE_DATA','wake-data/')
L=38*1280           # 3.04 s
rng=np.random.default_rng(7)
def load(pattern):
    clips=[];meta=[]
    for f in sorted(glob.glob(DATA+pattern)):
        z=np.load(f,allow_pickle=True); clips+=list(z['audio']); meta+=list(z['meta'])
    return clips,meta
def pink(n,r):
    w=np.fft.rfft(r.normal(0,1,n)); f=np.arange(len(w)); f[0]=1; return np.fft.irfft(w/np.sqrt(f),n)
def brown(n,r): x=np.cumsum(r.normal(0,1,n)); return x-np.convolve(x,np.ones(2000)/2000,'same')
def noise(n,r,speech_pool):
    k=r.integers(0,8)
    if k==0: x=r.normal(0,1,n)
    elif k==1: x=pink(n,r)
    elif k==2: x=brown(n,r)
    elif k==3:   # traffic / engine: low rumble with slow swells
        x=brown(n,r)*(1+0.6*np.sin(2*np.pi*r.uniform(0.1,0.8)*np.arange(n)/16000))+0.3*pink(n,r)
    elif k==4:   # fan / AC hum
        t=np.arange(n)/16000; f0=r.choice([50,60,100,120]); x=0.5*pink(n,r)+sum(np.sin(2*np.pi*f0*h*t+r.uniform(0,6))/h for h in range(1,6))
    elif k==5:   # music-like: chords changing every ~0.4 s
        t=np.arange(n)/16000; x=np.zeros(n); seg=int(r.uniform(0.25,0.6)*16000)
        for s in range(0,n,seg):
            for _ in range(3):
                f=110*2**(r.integers(0,36)/12); e=min(n,s+seg); x[s:e]+=np.sin(2*np.pi*f*t[s:e])*np.exp(-3*(t[s:e]-t[s]))
    else:        # babble: 3-5 people talking
        x=np.zeros(n)
        for _ in range(r.integers(3,6)):
            c=speech_pool[r.integers(len(speech_pool))].astype(np.float64)
            if len(c)<n: c=np.tile(c,n//len(c)+1)
            o=r.integers(0,len(c)-n+1); x+=c[o:o+n]/(np.std(c)+1e-6)
    return x/(np.std(x)+1e-9)
def colour(x,r):
    if r.random()<0.35:   # room reverb
        rt=r.uniform(0.15,0.7); n=int(rt*16000); ir=r.normal(0,1,n)*np.exp(-6.9*np.arange(n)/n); ir[0]=1+r.uniform(0,3)
        x=np.convolve(x,ir/np.sqrt(np.sum(ir**2)))[:len(x)]
    if r.random()<0.5:    # phone mic / headset band
        X=np.fft.rfft(x); f=np.fft.rfftfreq(len(x),1/16000); lo=r.uniform(80,350); hi=r.uniform(3400,7800)
        X*=1/(1+(lo/np.maximum(f,1))**4)/(1+(f/hi)**6); x=np.fft.irfft(X,len(x))
    return x
LEADQ=lambda q: q.astype(np.float64)
def place(phrase, r, speech_pool, lead=None, snr=None):
    """phrase ends u seconds before the end of a 3.04 s buffer; noise and maybe other speech before it."""
    out=np.zeros(L); p=phrase.astype(np.float64)
    p=p[:L-800]
    u=int(r.uniform(0.05,0.45)*16000); end=L-u; start=max(0,end-len(p)); p=p[len(p)-(end-start):]
    lvl=10**(r.uniform(-34,-10)/20)*32768
    out[start:end]=p/(np.sqrt(np.mean(p**2))+1e-9)*lvl
    if lead is not None and r.random()<0.4 and start>8000:   # someone was talking just before
        q=LEADQ(lead); gap=int(r.uniform(0.15,0.6)*16000); e=start-gap
        if e>1600:
            q=q[-e:] if len(q)>e else q
            out[e-len(q):e]+=q/(np.sqrt(np.mean(q**2))+1e-9)*lvl*r.uniform(0.5,1.2)
    if lead is not None and r.random()<0.5 and end<L-1600:   # "Hey Svara, call Amma": the command follows at once
        q=lead.astype(np.float64); gap=int(r.uniform(0.08,0.6)*16000); s2=min(L,end+gap); n=min(len(q),L-s2)
        if n>0: out[s2:s2+n]+=q[:n]/(np.sqrt(np.mean(q**2))+1e-9)*lvl*r.uniform(0.6,1.2)
    out=colour(out,r)
    if snr is None: snr=r.choice([None,r.uniform(-3,25)],p=[0.15,0.85])
    if snr is not None:
        sp=np.sqrt(np.mean(out[start:end]**2))+1e-9
        out+=noise(L,r,speech_pool)*sp/10**(snr/20)
    else: out+=r.normal(0,r.uniform(2,40),L)
    return np.clip(out,-32768,32767).astype(np.int16)
def emb_last(audio, k=3):
    e=F.stream_embeddings(audio)        # 28 x 96
    return [e[len(e)-16-j:len(e)-j] for j in range(k)]
def work(args):
    kind, idx, seed = args
    r=np.random.default_rng(seed)
    if kind=='pos': a=place(POS[idx],r,SPEECH,lead=SPEECH[r.integers(len(SPEECH))])
    elif kind=='neg': a=place(NEGS[idx],r,SPEECH,lead=SPEECH[r.integers(len(SPEECH))])
    else:            # noise / long speech stretch, any window
        a=place(SPEECH[idx],r,SPEECH) if r.random()<0.7 else np.clip(noise(L,r,SPEECH)*10**(r.uniform(-50,-15)/20)*32768,-32768,32767).astype(np.int16)
    return emb_last(a, 3 if kind!='bg' else 2)
POS=NEGS=SPEECH=None
def init(p,n,s):
    global POS,NEGS,SPEECH; POS,NEGS,SPEECH=p,n,s
def build(name,kind,items,pos,negs,speech,reps=1):
    jobs=[(kind,i,int(rng.integers(1<<30))) for _ in range(reps) for i in items]
    with Pool(2,initializer=init,initargs=(pos,negs,speech)) as p: res=p.map(work,jobs,chunksize=16)
    X=np.array([w for r in res for w in r],np.float16); np.save(DATA+'X_'+name+'.npy',X); print(name,X.shape,flush=True)
if __name__=='__main__':
    only=sys.argv[1:]
    pos,pm=load('pos_*.npz'); ep,em=load('espeak_pos.npz')
    cn,cm=load('conf_*.npz'); en,_=load('espeak_neg.npz'); sp,smeta=load('speech_*.npz')
    # hold out speakers >= 860 and the last speech/confusion part for testing
    tr=[i for i,m in enumerate(pm) if int(m[2])<860]; te=[i for i,m in enumerate(pm) if int(m[2])>=860]
    eptr=list(range(0,len(ep),5))[:]; ep_te=[i for i in range(len(ep)) if i%5==0]; ep_tr=[i for i in range(len(ep)) if i%5]
    P=pos+ep; Ptr=tr+[len(pos)+i for i in ep_tr]; Pte=te+[len(pos)+i for i in ep_te]
    N=cn+en; ntr=[i for i,m in enumerate(cm) if not str(m[1]).startswith('hˈeɪ sˈɑːbɾə')]  # all
    split=int(len(cn)*0.85); Ntr=list(range(split))+[len(cn)+i for i in range(len(en)) if i%5]; Nte=list(range(split,len(cn)))+[len(cn)+i for i in range(len(en)) if i%5==0]
    ssplit=int(len(sp)*0.85)
    S=sp
    if only and only[0]=='v2':   # "Svara" alone / "OK Svara" + single-word look-alikes
        p2,pm2=load('pos2_*.npz'); c2,_=load('conf2_*.npz')
        tr2=[i for i,m in enumerate(pm2) if int(m[2])<860]; te2=[i for i,m in enumerate(pm2) if int(m[2])>=860]
        sp2=int(len(c2)*0.85)
        build('pos2_train','pos',tr2,p2,c2,S[:ssplit],reps=3); build('pos2_test','pos',te2,p2,c2,S[ssplit:],reps=2)
        build('neg2_train','neg',list(range(sp2)),p2,c2,S[:ssplit],reps=3); build('neg2_test','neg',list(range(sp2,len(c2))),p2,c2,S[ssplit:],reps=2)
        sys.exit(0)
    if only and only[0]=='v3':   # hard look-alikes of the name alone (savaari, swarna, swaram ...), mostly said near the phone
        c3,cm3=load('conf3_*.npz'); e3,_=load('espeak_neg3.npz'); N3=c3+e3
        tr3=[i for i,m in enumerate(cm3) if int(m[2])<860]+[len(c3)+i for i in range(len(e3)) if i%5]
        te3=[i for i,m in enumerate(cm3) if int(m[2])>=860]+[len(c3)+i for i in range(len(e3)) if i%5==0]
        build('neg3_train','neg',tr3,pos,N3,S[:ssplit],reps=3); build('neg3_test','neg',te3,pos,N3,S[ssplit:],reps=2)
        sys.exit(0)
    if only and only[0]=='negbg':
        build('neg_train','neg',Ntr,P,N,S[:ssplit],reps=2); build('neg_test','neg',Nte,P,N,S[ssplit:],reps=2); sys.exit(0)
    if only:
        if 'bg' in only:
            build('bg_test','bg',list(range(len(sp)-ssplit)),P,N,S[ssplit:],reps=2)
            build('bg_train2','bg',list(range(ssplit)),P,N,S[:ssplit],reps=5)
        sys.exit(0)
    build('pos_train','pos',Ptr,P,N,S[:ssplit],reps=3)
    build('pos_test','pos',Pte,P,N,S[ssplit:],reps=2)
    build('neg_train','neg',Ntr,P,N,S[:ssplit],reps=2)
    build('neg_test','neg',Nte,P,N,S[ssplit:],reps=2)
    build('bg_train','bg',list(range(ssplit)),P,N,S[:ssplit],reps=2)
    build('bg_test','bg',list(range(len(sp)-ssplit)),P,N,S[ssplit:],reps=2)
