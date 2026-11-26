"""Writes assets/svara-wake.bin (format read by wakenet.c): feature models + Svara's classifier."""
import struct, sys, numpy as np
import features as F
MAGIC=0x4E575653
def write(path, clf):
    """clf: dict mean, std (1536), w1 (1536 x h1), b1, w2 (h1 x h2), b2, w3 (h2), b3 (1)."""
    out=bytearray()
    I=lambda v: out.extend(struct.pack('<i',int(v)))
    Fa=lambda a: out.extend(np.asarray(a,'<f4').ravel().tobytes())
    I(MAGIC); I(1); Fa(F.WR); Fa(F.WI); Fa(F.MELW); Fa([F.CLIPMIN, F.TOPMAX if np.isfinite(F.TOPMAX) else 3.0e38])
    I(len(F.LAYERS))
    for L in F.LAYERS:
        if L[0]=='conv':
            W,b,p=L[1],L[2],L[3]; I(1); [I(v) for v in (*W.shape, p[0], p[1], p[2], p[3])]; Fa(W); Fa(b)
        elif L[0]=='lrelu': I(2); Fa([L[1]])
        elif L[0]=='max': I(3); Fa([L[1]])
        elif L[0]=='pool': I(4); I(L[1][0]); I(L[1][1])
    h1=clf['w1'].shape[1]; h2=clf['w2'].shape[1]
    I(1536); I(h1); I(h2)
    Fa(clf['mean']); Fa(1.0/np.maximum(clf['std'],1e-6)); Fa(clf['w1']); Fa(clf['b1']); Fa(clf['w2']); Fa(clf['b2']); Fa(clf['w3']); Fa(clf['b3'])
    open(path,'wb').write(bytes(out)); return len(out)
def score(clf, emb16):
    x=(emb16.reshape(-1)-clf['mean'])/np.maximum(clf['std'],1e-6)
    h=np.maximum(x@clf['w1']+clf['b1'],0); h=np.maximum(h@clf['w2']+clf['b2'],0)
    return 1/(1+np.exp(-(h@clf['w3']+clf['b3'][0])))
if __name__=='__main__':
    clf=dict(np.load(sys.argv[1])); print(write(sys.argv[2], clf))
