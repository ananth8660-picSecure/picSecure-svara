"""Streaming features exactly as the phone computes them (android/src/main/cpp/wakenet/wakenet.c).
Needs melspectrogram.onnx + embedding_model.onnx (openWakeWord v0.5.1 release assets, Apache-2.0)."""
import os, numpy as np, onnx
from onnx import numpy_helper as nh
MODELS=os.environ.get('WAKE_MODELS','wake-data/models/')
_mel=onnx.load(MODELS+'melspectrogram.onnx'); _mi={t.name:nh.to_array(t) for t in _mel.graph.initializer}
WR=_mi['0.stft.conv_real.weight'][:,0,:].astype(np.float32); WI=_mi['0.stft.conv_imag.weight'][:,0,:].astype(np.float32); MELW=_mi['1.melW'].astype(np.float32)
CLIPMIN=float(_mi['onnx::Clip_39']); TOPMAX=float(_mi['onnx::Clip_41'])
_emb=onnx.load(MODELS+'embedding_model.onnx'); _ei={t.name:nh.to_array(t) for t in _emb.graph.initializer}
LAYERS=[]
for n in _emb.graph.node:
    a={x.name:onnx.helper.get_attribute_value(x) for x in n.attribute}
    if n.op_type=='Conv':
        W=_ei[n.input[1]].astype(np.float32); b=_ei[n.input[2]].astype(np.float32) if len(n.input)>2 else np.zeros(W.shape[0],np.float32)
        LAYERS.append(('conv',W,b,list(a.get('pads',[0,0,0,0]))))
    elif n.op_type=='LeakyRelu': LAYERS.append(('lrelu',float(a['alpha'])))
    elif n.op_type=='Max': LAYERS.append(('max',float(_ei[n.input[1]].ravel()[0])))
    elif n.op_type=='MaxPool': LAYERS.append(('pool',list(a['kernel_shape'])))
def melspec(x):
    x=np.asarray(x,np.float32); n=(len(x)-512)//160+1
    fr=np.lib.stride_tricks.sliding_window_view(x,512)[::160][:n]
    p=(fr@WR.T)**2+(fr@WI.T)**2
    db=10*np.log10(np.maximum(p@MELW,CLIPMIN))
    db=np.clip(db,db.max()-80,TOPMAX)
    return (db/10+2).astype(np.float32)
_sess=None
def embed_batch(wins):
    """wins: N x 76 x 32 -> N x 96 (onnxruntime; numerically the same network as wakenet.c)."""
    global _sess
    import onnxruntime as ort
    if _sess is None:
        o=ort.SessionOptions(); o.intra_op_num_threads=int(os.environ.get('WAKE_THREADS','1')); o.inter_op_num_threads=1; _sess=ort.InferenceSession(MODELS+'embedding_model.onnx',o)
    out=[]
    for i in range(0,len(wins),256):
        out.append(_sess.run(None,{'input_1':np.asarray(wins[i:i+256],np.float32)[...,None]})[0].reshape(-1,96))
    return np.concatenate(out) if out else np.zeros((0,96),np.float32)
def stream_mel(audio):
    """Mel frames of int16 audio exactly as streamed: per 80 ms step, 8 frames of the last 1760 samples.
    Returns (steps x 8 x 32) for steps after the first full 1760 samples; step k ends at sample 1280*(k+2)."""
    a=np.asarray(audio,np.float32); steps=len(a)//1280
    out=[]
    for k in range(1,steps):
        end=1280*(k+1); out.append(melspec(a[end-1760:end]))
    return np.array(out,np.float32)
def stream_embeddings(audio):
    """Embedding for every 80 ms step that has 76 mel frames of history (index i = step i+9, ends at 1280*(i+11))."""
    m=stream_mel(audio).reshape(-1,32)
    # Same as wakenet.c: the first embedding once 80 frames (10 steps) are kept, then one per step, last 76 frames.
    wins=[m[e-76:e] for e in range(80,len(m)+1,8)]
    return embed_batch(np.array(wins)) if wins else np.zeros((0,96),np.float32)
