"""Reads the 24-hour wind chart of a meteoBase page from a picture of the page.
Usage: python3 read_chart.py picture.jpg club-twann "2026-12-26 15:55" [out.csv]
The time is the one shown on the page (Swiss time); the last point of the curves belongs to it, one point every 10 minutes.
Adds rows time_utc,station,mean_kmh,gust_kmh,direction_deg that are not in the file yet."""
import sys,os,re
from datetime import datetime,timedelta,timezone
from zoneinfo import ZoneInfo
import numpy as np
from PIL import Image
DEBUG=os.environ.get('DEBUG')
def read(pic):
    a=np.asarray(Image.open(pic).convert('RGB')).astype(int); h,w,_=a.shape; r,g,b=a[...,0],a[...,1],a[...,2]
    teal=(b-r>60)&(g-r>60)&(abs(g-b)<45); purple=(b-g>45)&(r-g>15)&(b-r>20)
    top=int(h*.29); teal[:top]=purple[:top]=False # legend
    # horizontal grid lines: 0 and 120 km/h are the lowest and the highest of the seven
    med=np.median(a[:,int(w*.23):int(w*.75)].mean(2),axis=1); ys=[]
    for y in range(int(h*.28),h-4):
        if med[y]<250 and med[y]<=med[y-1] and med[y]<med[y+1] and med[y-3]>251 and med[y+3]>251:
            q=255-med[y-2:y+3]; ys.append(float((q*np.arange(y-2,y+3)).sum()/q.sum()))
    best=None # the lines for 120, 100, 80, 60, 40 and 20 km/h; 0 follows from them
    for i in range(len(ys)-4):
        s=(ys[i+4]-ys[i])/4
        if all(abs(ys[i+k]-ys[i]-k*s)<1.2 for k in range(5)): best=(ys[i],s); break
    if not best: raise SystemExit('the scale of the chart was not found')
    y120=best[0]; y0=y120+6*best[1]; px=(y0-y120)/120
    line=(teal|purple)&(np.arange(h)[:,None]<y0+4); xs=np.where(line.any(0))[0]; xs=xs[xs>w*.15]; lw=1.0
    x0,x1=xs.min()+lw,xs.max()-lw; dx=(x1-x0)/143
    def val(m,x):
        v=[]
        for c in range(int(round(x))-1,int(round(x))+2):
            if 0<=c<w:
                y=np.where(m[top:int(y0)+4,c])[0]
                if len(y): v.append((y.mean()+top,len(y)))
        return None if not v else max(0,(y0-float(np.median([q[0] for q in v])))/px)
    dark=255-a.mean(2); dark[abs(r-g)+abs(g-b)>16]=0; out=[]; grid=[int(round(y120+k*best[1])) for k in range(6)]
    for i in range(144):
        x=x0+i*dx; m,p=val(teal,x),val(purple,x)
        if m is None: m=p
        if p is None: p=m
        # direction: a pale grey dot, 6 pixels wide, above the curves; grid lines run across its whole surroundings
        d=None; c=int(round(x)); lo=int(y120)-4; hi=int(y0-(p or 0)*px)-5
        if m is not None and hi-lo>8:
            q=dark[lo:hi,c-3:c+4]; side=np.minimum(dark[lo:hi,c-8:c-5].mean(1),dark[lo:hi,c+6:c+9].mean(1)); q=np.clip(q-side[:,None],0,60).sum(1)
            k=np.convolve(q,np.ones(6),'same'); y=int(k.argmax())
            if k[y]>=420:
                z=slice(max(0,y-5),y+6); d=(y0-(lo+(q[z]*np.arange(len(q))[z]).sum()/q[z].sum()))/((y0-y120)/360); d=min(360,max(0,d))
            if DEBUG: print(i,round(m,1),round(p,1),int(k[y]),d and round(d))
        out.append((m,p,d))
    return out
if __name__=='__main__':
    pic,sid,when=sys.argv[1:4]; out=sys.argv[4] if len(sys.argv)>4 else None
    t=datetime.strptime(when,'%Y-%m-%d %H:%M').replace(tzinfo=ZoneInfo('Europe/Zurich')).astimezone(timezone.utc); R=read(pic); rows=[]
    for i,(m,p,d) in enumerate(R):
        if m is None: continue
        q=t-timedelta(minutes=10*(143-i)); rows.append((q,f"{q:%Y-%m-%dT%H:%M}:00.000Z,{sid},{m:.1f},{max(m,p):.1f},{'' if d is None else round(d)%360}"))
    print(sid,len(rows),'values; last:',rows[-1][1],'| highest gust',max(x[1] for x in R if x[1] is not None).__round__(1))
    if out:
        old=open(out).read().splitlines() if os.path.exists(out) else ['time_utc,station,mean_kmh,gust_kmh,direction_deg']; last=max([l[:16] for l in old[1:] if f',{sid},' in l],default='')
        new=[l for q,l in rows if l[:16]>last and (not last or q-datetime.strptime(last,'%Y-%m-%dT%H:%M').replace(tzinfo=timezone.utc)>=timedelta(minutes=8))]
        os.makedirs(os.path.dirname(out) or '.',exist_ok=True); open(out,'w').write('\n'.join(old+new)+'\n'); print('added',len(new))
