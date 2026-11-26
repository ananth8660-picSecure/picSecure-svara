"""Trains Svara's wake classifier (16 × 96 speech embeddings → P("Hey Svara")) with numpy; writes clf.npz."""
import sys, numpy as np
DATA=__import__('os').environ.get('WAKE_DATA','wake-data/')
import os
ld=lambda n: np.load(DATA+'X_'+n+'.npy').astype(np.float32).reshape(-1,1536)
raw=lambda n: np.load(DATA+'X_'+n+'.npy', mmap_mode='r')
# (name, label, weight, copies) — built into one float32 array without extra copies (memory)
SETS=[('pos_train',1,1.0,1),('neg_train',0,3.0,1),('bg_train',0,2.0,1),('bg_train2',0,2.0,1),('stream_train',0,2.0,1)]
if os.path.exists(DATA+'X_posstream_train.npy'): SETS+=[('posstream_train',1,1.0,3),('negstream_train',0,2.0,1)]
# v2: "Svara" alone / "OK Svara" and single-word look-alikes ("Sarah", "Swami", "Svaram")
if os.path.exists(DATA+'X_pos2_train.npy'): SETS+=[('pos2_train',1,1.0,1),('neg2_train',0,3.0,1)]
if os.path.exists(DATA+'X_neg3_train.npy'): SETS+=[('neg3_train',0,4.0,1)]
if os.path.exists(DATA+'X_posstream2_train.npy'): SETS+=[('posstream2_train',1,1.0,3),('negstream2_train',0,2.0,1)]
sizes=[raw(n).shape[0]*c for n,_,_,c in SETS]; total=sum(sizes)
Xn=np.empty((total,1536),np.float32); y=np.empty(total,np.float32); w=np.empty(total,np.float32); o=0
for (n,lab,wt,c),sz in zip(SETS,sizes):
    a_=raw(n).reshape(-1,1536)
    for k in range(c): Xn[o:o+len(a_)]=a_; y[o:o+len(a_)]=lab; w[o:o+len(a_)]=wt; o+=len(a_)
mean=Xn.mean(0); std=Xn.std(0)+1e-3
for i in range(0,total,20000): Xn[i:i+20000]=(Xn[i:i+20000]-mean)/std
norm=lambda a:(a-mean)/std
Pt,Nt,Bt=ld('pos_test'),ld('neg_test'),ld('stream_test')
if os.path.exists(DATA+'X_pos2_test.npy'): Pt=np.concatenate([Pt,ld('pos2_test')]); Nt=np.concatenate([Nt,ld('neg2_test')])
if os.path.exists(DATA+'X_neg3_test.npy'): Nt=np.concatenate([Nt,ld('neg3_test')])
print('train windows',total,'positives',int(y.sum()),flush=True)
rng=np.random.default_rng(0)
H1,H2=int(sys.argv[1]) if len(sys.argv)>1 else 64, 32
def init(i,o): return (rng.normal(0,np.sqrt(2/i),(i,o))).astype(np.float32), np.zeros(o,np.float32)
W1,b1=init(1536,H1); W2,b2=init(H1,H2); W3,b3=init(H2,1); W3=W3[:,0]; b3=np.zeros(1,np.float32)
params=[W1,b1,W2,b2,W3,b3]; m=[np.zeros_like(p) for p in params]; v=[np.zeros_like(p) for p in params]
def fwd(x,train=False):
    if train: x=x+rng.normal(0,0.15,x.shape).astype(np.float32)
    h1=np.maximum(x@W1+b1,0)
    if train: d1=(rng.random(h1.shape)>0.2)/0.8; h1=h1*d1
    else: d1=None
    h2=np.maximum(h1@W2+b2,0); z=h2@W3+b3[0]
    return x,h1,d1,h2,z
def predict(a): return 1/(1+np.exp(-np.clip(fwd(norm(a))[4],-30,30)))
def predict_n(idx):
    out=np.empty(len(idx),np.float32)
    for i in range(0,len(idx),8192): out[i:i+8192]=1/(1+np.exp(-np.clip(fwd(Xn[idx[i:i+8192]])[4],-30,30)))
    return out
negi=np.where(y==0)[0]
lr=1e-3; t=0; L2=1e-4; bs=512; epochs=int(sys.argv[2]) if len(sys.argv)>2 else 40
for ep in range(epochs):
    # hard negatives: from epoch 10, negatives that score high are seen twice as often
    if ep>=10:
        s=predict_n(negi); boost=np.ones(len(y)); boost[negi[s>0.2]]=3.0
    else: boost=np.ones(len(y))
    idx=rng.choice(len(y),size=len(y),p=boost/boost.sum())
    tot=0
    for i in range(0,len(idx),bs):
        j=idx[i:i+bs]; x,h1,d1,h2,z=fwd(Xn[j],True); p=1/(1+np.exp(-np.clip(z,-30,30)))
        g=(p-y[j])*w[j]/len(j)
        tot+=float(np.sum(w[j]*-(y[j]*np.log(p+1e-7)+(1-y[j])*np.log(1-p+1e-7))))
        gW3=h2.T@g+L2*W3; gb3=np.array([g.sum()])
        gh2=np.outer(g,W3)*(h2>0); gW2=h1.T@gh2+L2*W2; gb2=gh2.sum(0)
        gh1=(gh2@W2.T)*(h1>0)*d1; gW1=x.T@gh1+L2*W1; gb1=gh1.sum(0)
        t+=1
        for k,(pp,gg) in enumerate(zip(params,[gW1,gb1,gW2,gb2,gW3,gb3])):
            m[k]=0.9*m[k]+0.1*gg; v[k]=0.999*v[k]+0.001*gg*gg
            pp-=lr*(m[k]/(1-0.9**t))/(np.sqrt(v[k]/(1-0.999**t))+1e-8)
    if ep==int(epochs*0.7): lr*=0.3
    if ep%5==4 or ep==epochs-1:
        sp,sn,sb=predict(Pt),predict(Nt),predict(Bt)
        print(f'ep{ep+1} loss {tot/len(idx):.4f} | test recall@.5 {np.mean(sp>.5):.3f} @.7 {np.mean(sp>.7):.3f} | conf FA@.5 {np.mean(sn>.5):.4f} @.7 {np.mean(sn>.7):.4f} | speech/noise FA@.5 {np.mean(sb>.5):.5f}',flush=True)
np.savez(DATA+'clf.npz',mean=mean.astype(np.float32),std=std.astype(np.float32),w1=W1,b1=b1,w2=W2,b2=b2,w3=W3,b3=b3)
