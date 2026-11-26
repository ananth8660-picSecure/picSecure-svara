import numpy as np, sys
import export as X
D=__import__('os').environ.get('WAKE_DATA','wake-data/')
clf=dict(np.load(D+(sys.argv[1] if len(sys.argv)>1 else 'clf.npz')))
ld=lambda n: np.load(D+'X_'+n+'.npy').astype(np.float32)
def sc(a):
    x=(a.reshape(len(a),-1)-clf['mean'])/np.maximum(clf['std'],1e-6)
    h=np.maximum(x@clf['w1']+clf['b1'],0); h=np.maximum(h@clf['w2']+clf['b2'],0); return 1/(1+np.exp(-(h@clf['w3']+clf['b3'][0])))
sp,sn,sb=sc(ld('pos_test')),sc(ld('neg_test')),sc(ld('bg_test'))
for t in (.5,.7,.8,.9,.95,.98,.99):
    print(f'th {t}: recall {np.mean(sp>t):.3f}  conf FA {np.mean(sn>t):.4f}  bg FA {np.mean(sb>t):.4f}')
st=sc(ld('stream_test')); mins=len(st)*0.16/60
for t in (.5,.7,.8,.9,.95,.98):
    hits=st>t; events=int(np.sum(hits[1:]&~hits[:-1])+hits[0])
    print(f'stream th {t}: {events} false wakes in {mins:.0f} min = {events/mins*60:.1f}/hour')
