import pickle,sys,glob,numpy as np
res=pickle.load(open(sys.argv[1],'rb'))
SEG=30*16000
def count(k,t):
    hit=tot=fa=0;mins=0
    for s,ends,marks in res:
        ev=[];run=0;quiet=-1
        for i,v in enumerate(s):
            if ends[i]<quiet: run=0; continue
            run=run+1 if v>=t else 0
            if run>=k: ev.append(ends[i]); run=0; quiet=ends[i]+3*16000
        mins+=0.5;used=set()
        # a phrase within 3.5 s of the previous one can't wake again (3 s cooldown) — not a real-life case
        real=[m for i,m in enumerate(marks) if i==0 or m-marks[i-1]>3.5*16000]
        tot+=len(real)
        for m in marks:
            if m not in real:
                used.update(e for e in ev if m-0.3*16000<=e<=m+2.0*16000); continue
            ok=[e for e in ev if m-0.3*16000<=e<=m+2.0*16000]
            if ok: hit+=1;used.update(ok)
        fa+=len([e for e in ev if e not in used])
    return hit/tot,fa/mins*60
for k in (1,2,3,4):
    for t in (0.5,0.7,0.8,0.9,0.95):
        r,f=count(k,t); print(f'{k} in a row >= {t}: recall {r:.3f} FA {f:.1f}/h')
