// The five days of one place with its own model. Calculates the same factors as the training, for all hours at once.
import {PT,EC} from './extra.mjs';
const H=3600e3,G=9.81,OH={ge:411,ba:316,rh:430,lu:273,zh:556,cha:1599,sae:2500,pil:2106};
const dayKey=(()=>{const f=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Zurich'}),c=new Map();return i=>{let v=c.get(i);if(!v)c.set(i,v=f.format(i*H-H/2));return v}})();
const hourOf=(()=>{const f=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Zurich',hour:'2-digit',hourCycle:'h23'}),c=new Map();return i=>{let v=c.get(i);if(v==null)c.set(i,v=+f.format(i*H));return v}})();
const run=(ts,x)=>{let s=0;for(let n of ts){while(typeof n!=='number'){const v=x[n[0]>>1];n=v!==v?(n[0]&1?n[2]:n[3]):v<=n[1]?n[2]:n[3]}s+=n}return s};
export const usable=(o,X)=>!!(o?.d&&X?.ch&&Date.now()-X.at<9*H);
/* all new factors of one place as columns: name -> values for hour i0, i0+1, ... */
export function factors(o,X,L,n,i0){
  const N=n,I=[...Array(N).keys()],t0=o.t[0]/H,k=L[3],h=L[4],nn=v=>v==null?NaN:v,A=f=>Float64Array.from(I,f),sr=(a,b)=>A(i=>nn(a?.[i+i0-b])),
    C={},pl=q=>C[q]??=(X.ch[q]?(z=>({t:sr(z.t,z.t0),p:sr(z.p,z.t0),u:sr(z.u,z.t0),v:sr(z.v,z.t0),h:PT[q][2]}))(X.ch[q]):o.q[q]?{t:sr(o.q[q].t,t0),p:sr(o.q[q].p,t0),h:OH[q]}:o.k[q]?{t:sr(o.k[q].t,t0),u:sr(o.k[q].u,t0),v:sr(o.k[q].v,t0),h:OH[q]}:{t:sr(o.s[q].t,t0),p:sr(o.s[q].p,t0),h:q==='alt'?438:h}),
    me=o.s[k],T=sr(me.t,t0),P0=sr(me.p,t0),d=(a,b)=>A(i=>a[i]-b[i]),dp=(a,b)=>d(pl(a).p,pl(b).p),df=(a,m)=>A(i=>i>=m?a[i]-a[i-m]:NaN),mean=(...q)=>A(i=>q.reduce((s,a)=>s+a[i],0)/q.length),
    p14=q=>{const z=pl(q);return A(i=>z.p[i]*Math.exp(-G*1400/(287*(z.t[i]+273.15+.0065*(z.h-700)))))},th=q=>{const z=pl(q);return A(i=>z.t[i]+.0098*z.h)},
    by=(a,f,ok)=>{const m=new Map();for(const i of I){const v=a[i];if(v!==v||ok&&!ok(i))continue;const q=dayKey(i+i0);m.has(q)?m.get(q).push(v):m.set(q,[v])}const r=new Map([...m].map(([q,v])=>[q,f(v)]));return A(i=>r.get(dayKey(i+i0))??NaN)},mx=a=>by(a,v=>Math.max(...v)),mn=a=>by(a,v=>Math.min(...v)),av=v=>v.reduce((s,x)=>s+x,0)/v.length,sum=v=>v.reduce((s,x)=>s+x,0);
  const F={},g=(n,q)=>{for(const c in q)F[n+'.'+c]=q[c]},lap=q=>A(i=>(T[i]-pl(q).t[i])/(pl(q).h-h)*100);
  const lp=lap('pil'),lg=lap('gue'),a=pl('gue').t,b=pl('jun').t;
  g('height',{l_nap:lap('nap'),l_gue:lg,l_tit:lap('tit'),l_jun:lap('jun'),l_pil:lp,lmax:mx(lp),lgmax:mx(lg),zero:A(i=>Math.max(0,Math.min(6000,2286+a[i]/Math.max(.001,(a[i]-b[i])/1285))))});
  const pn=d(p14('pio'),p14('nap')),tg=th('gue');g('foehn',{pio_nap:pn,otl_zh:dp('otl','zh'),otl_ber:dp('otl','ber'),otl_alt:dp('otl','alt'),trend:df(pn,3),mtr_gue:d(th('mtr'),tg),gue_me:A(i=>tg[i]-(T[i]+.0098*h)),guev:pl('gue').v,gueu:pl('gue').u,junv:pl('jun').v,junu:pl('jun').u,covv:pl('cov').v});
  const pla=mean(...['pay','zh','ber','muc'].map(q=>pl(q).p)),pu=d(mean(...['sio','chu','gla','alt','int','sam'].map(q=>pl(q).p)),pla),m0=d(P0,pla);
  g('heat',{sio:dp('sio','pay'),chu:dp('chu','zh'),gla:dp('gla','zh'),alt:dp('alt','zh'),int:dp('int','ber'),mer:dp('mer','ber'),ibk:dp('ibk','muc'),pump:pu,pump3:df(pu,3),tdiff:d(mean(...['sio','chu','alt','gla'].map(q=>pl(q).t)),mean(...['pay','zh','ber'].map(q=>pl(q).t))),me:m0,mespan:d(mx(m0),mn(m0))});
  const gs=dp('ge','stg');g('bise',{ge_rh:dp('ge','rh'),ge_stg:gs,lyo_muc:dp('lyo','muc'),ge14:d(p14('ge'),p14('stg')),dolu:pl('dol').u,dolv:pl('dol').v,inv:d(pl('cha').t,pl('pay').t),trend:df(gs,6)});
  const tc=d(pl('pay').t,pl('cha').t),cd=dp('cdf','pay');g('joran',{fah:dp('fah','pay'),bes:dp('bes','pay'),besge:dp('bes','ge'),cdf:cd,tch:tc,tchmax:mx(tc),cool6:df(pl('dol').t,6),cdf3:df(cd,3)});
  g('south',{mil_lu:dp('mil','lu'),mil_zh:dp('mil','zh'),gen_mil:dp('gen','mil'),dom_sio:dp('dom','sio'),bzo_mil:dp('bzo','mil'),sam_mil:dp('sam','mil'),vio_sam:d(th('vio'),th('sam')),tmil:d(pl('mil').t,T),tsam:d(pl('sam').t,pl('mil').t),covu:pl('cov').u,covv:pl('cov').v,mtrv:pl('mtr').v});
  const s=X.st[k];if(s){const cp=sr(s.cape,s.t0),dw=sr(s.dew,s.t0);g('storm',{cape:cp,cin:sr(s.cin,s.t0),dew:dw,sun:sr(s.sun,s.t0),capemax:mx(cp),dry:d(T,dw)})}
  const sw=sr(me.sw,t0),cc=sr(me.cc,t0),tx=mx(T),ti=mn(T),so=new Float64Array(N);{let q=null,z=0;for(const i of I){const y=dayKey(i+i0);if(y!==q){q=y;z=0}z+=sw[i]===sw[i]?sw[i]:0;so[i]=sw[i]===sw[i]?z:NaN}}
  g('day',{tmax:tx,tmin:ti,span:d(tx,ti),sun:by(sw,sum),ccm:by(cc,av,i=>{const q=hourOf(i+i0);return q>=6&&q<=11}),ccn:by(cc,av,i=>hourOf(i+i0)<=5),wmax:mx(sr(me.ws,t0)),gmax:mx(sr(me.gu,t0)),sofar:so});
  const w=(n,z,gust)=>g(n,{w:sr(z?.w,z?.t0),u:sr(z?.u,z?.t0),v:sr(z?.v,z?.t0),...(gust?{g:sr(z?.g,z?.t0)}:{})});w('eu',X.eu[k],1);w('d2',X.d2[k],1);
  let e=0,bd=1e9;EC.forEach((q,i)=>{const r=Math.hypot(q[0]-Math.round(L[1]*1e3)/1e3,(q[1]-Math.round(L[2]*1e3)/1e3)*.68);if(r<bd){bd=r;e=i}});for(const m of['ec','ai','gf']){w(m,X[m][e]);if(m!=='gf'){const p=i=>sr(X[m][i].p,X[m][i].t0);g(m,{sn:d(p(5),p(4)),we:d(p(0),p(4))})}}
  const Q=['eu.w','ec.w','ai.w','gf.w'].map(c=>F[c]),al=i=>Q.map(q=>q[i]).filter(v=>v===v);g('mu',{mean:A(i=>{const v=al(i);return v.length?av(v):NaN}),sd:A(i=>{const v=al(i),m=av(v);return v.length>1?Math.sqrt(sum(v.map(x=>(x-m)**2))/(v.length-1)):NaN}),sn:mean(F['ec.sn'],F['ai.sn'])});
  return F}
/* like lnDay of the page, but with the station's own model; for places without one, the general model */
export function maker({M,D,core,o,X}){const{lnDay,lnPc,lnRatio}=core,cache=new Map(),od=o.d,i0=od.t[0]/H,n=od.t.length;
  return(L,T,a)=>{const r=lnDay(D,od,L,T,a);if(!r)return null;const k=L[3],i=T/H-i0;if(i%1||i<0||i>=n)return r;let Z=cache.get(k);if(!Z)cache.set(k,Z=factors(od,X,L,n,i0));const own=M.m[k],R=own||M.m['*'],F=r.F;if(own)lnPc(od,T,M.pc).forEach((v,j)=>F['pc'+j]=v);
    const x=M.f.map(f=>{const c=f.includes('.')?Z[f]?.[i]:F[f];return c==null||f.startsWith('d2.')&&F.D>1.5?NaN:c}),p0=1/(1+Math.exp(-run(R.p,x))),c=Math.min(1,(R.q?1/(1+Math.exp(-run(R.q,x))):p0)/(M.cut??.05)),raw=Math.max(0,run(R[0],x))*(1-c)+Math.max(0,run(R[3],x))*c;if(!(raw>=0))return{...r,p:null};
    const f=own?1:lnRatio(a,raw,D.K),y0=raw*f,y=y0;let p=p0;if(f!==1){p=Math.max(1e-4,Math.min(1-1e-4,p));p=1/(1+Math.exp(-Math.log(p/(1-p))-3*(f-1)))}
    const q={T,sw:r.sw,ml:y,own:y0,raw,p,lead:r.lead,x};if(R.da){const a=run(R.da,x),b=run(R.db,x);if(Math.hypot(a,b)>.15)q.dr=(Math.atan2(a,b)*180/Math.PI+360)%360}if(R.g)q.g=Math.max(y*1.15,run(R.g,x)*(y0>1?Math.max(.6,Math.min(1.6,y/raw)):1));let lo=r.lo,hi=r.hi;if(own&&R.lo){const a=Math.max(0,run(R.lo,x)),b=Math.max(0,run(R.hi,x));lo=Math.min(a,b);hi=Math.max(a,b)}if(lo!=null){q.lo=Math.min(y,lo);q.hi=Math.max(y,hi)}return q}}
