import pickle,sys,numpy as np
res=pickle.load(open(sys.argv[1],'rb'))
def evaluate(fire):
    hit=tot=fa=0;mins=0
    for s,ends,marks in res:
        ev=[];quiet=-1;hist=[]
        for i,v in enumerate(s):
            if ends[i]<quiet: hist=[]; continue
            hist.append(v)
            if fire(hist): ev.append(ends[i]); hist=[]; quiet=ends[i]+3*16000
        mins+=0.5; used=set()
        real=[m for i,m in enumerate(marks) if i==0 or m-marks[i-1]>3.5*16000]
        tot+=len(real)
        for m in marks:
            ok=[e for e in ev if m-0.3*16000<=e<=m+2.0*16000]
            if m in real and ok: hit+=1
            used.update(ok)
        fa+=len([e for e in ev if e not in used])
    return hit/tot,fa/mins*60
for name,f in [
  ('mean3>=.8',lambda h: len(h)>=3 and np.mean(h[-3:])>=.8),
  ('mean3>=.85',lambda h: len(h)>=3 and np.mean(h[-3:])>=.85),
  ('mean3>=.9',lambda h: len(h)>=3 and np.mean(h[-3:])>=.9),
  ('mean4>=.8',lambda h: len(h)>=4 and np.mean(h[-4:])>=.8),
  ('mean4>=.85',lambda h: len(h)>=4 and np.mean(h[-4:])>=.85),
  ('3of4>=.8',lambda h: len(h)>=4 and sum(x>=.8 for x in h[-4:])>=3),
  ('3of4>=.9',lambda h: len(h)>=4 and sum(x>=.9 for x in h[-4:])>=3),
  ('3of5>=.9',lambda h: len(h)>=5 and sum(x>=.9 for x in h[-5:])>=3),
  ('2in>=.95&mean4>=.75',lambda h: len(h)>=4 and h[-1]>=.95 and h[-2]>=.95 and np.mean(h[-4:])>=.75),
  ('3in>=.9',lambda h: len(h)>=3 and min(h[-3:])>=.9),
  ('3in>=.8',lambda h: len(h)>=3 and min(h[-3:])>=.8),
]:
    r,f2=evaluate(f); print(f'{name:22} recall {r:.3f}  FA {f2:.1f}/h')
