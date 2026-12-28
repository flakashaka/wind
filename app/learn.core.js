/* o: {t:[hour times], s:{place:{ws,gu,sw,p,t,rh,cc,u,v}}, k:{cha,sae,pil:{w,u,v,t}}, q:{ge,ba,rh,lu,zh:{p,t,g}}, m:{station:{hour time:{...}}}}; rows: measurements */
const HR=3600e3,lnAt=(o,a,t)=>{const i=(t-o.t[0])/HR,k=Math.floor(i+1e-9),f=Math.max(0,i-k);if(k<0||a?.[k]==null)return NaN;if(f<1e-6)return a[k];return a[k+1]==null?NaN:a[k]+(a[k+1]-a[k])*f};
const lnRun=(M,name,x)=>{let s=0;for(let n of M.m[name]){while(typeof n!=='number'){const v=x[n[0]>>1];n=v!==v?(n[0]&1?n[2]:n[3]):v<=n[1]?n[2]:n[3]}s+=n}return s};
/* the weather of one model at one place and time */
function lnFeats(o,L,T,live){const D=o.s[L[3]],el=L[4],Q=o.q,at=(a,t)=>lnAt(o,a,t),dp=(a,b,t)=>at(Q[a].p,t)-at(Q[b].p,t);
  const PK=[['chasseral','cha',1599],['saentis','sae',2500],['pilatus','pil',2106]];
  const hr=T/HR%24,w=at(D.ws,T),t=at(D.t,T),b3=(a)=>at(a,T)-at(a,T-3*HR);let lo=Infinity,nt=0,s6=0,ns=0,r3=0,nr=0;for(let i=0;i<24;i++){const v=at(D.t,T-i*HR);if(v===v){lo=Math.min(lo,v);nt++}if(i<6){const q=at(D.sw,T-i*HR);if(q===q){s6+=q;ns++}}if(i<3){const q=at(D.pr,T-i*HR);if(q===q){r3+=q;nr++}}}
    const F={ws:w,gu:at(D.gu,T),sw:at(D.sw,T),u:at(D.u,T),v:at(D.v,T),hs:Math.sin(hr/24*2*Math.PI),hc:Math.cos(hr/24*2*Math.PI),d3p:b3(D.p),d3ws:b3(D.ws),nx:at(D.ws,T+HR),pv:at(D.ws,T-HR),
      p_we:dp('ge','rh',T),p_sn:dp('lu','zh',T),p_nw:dp('ba','zh',T),d3p_we:dp('ge','rh',T)-dp('ge','rh',T-3*HR),d3p_sn:dp('lu','zh',T)-dp('lu','zh',T-3*HR),
      t,rh:at(D.rh,T),cc:at(D.cc,T),pre:at(D.pr,T),pre3:nr?r3:NaN,d3t:b3(D.t),warm:nt>=12?t-lo:NaN,sw6:ns>=3?s6:NaN,t_pl:t-at(Q.zh.t,T),t_sn:at(Q.lu.t,T)-at(Q.zh.t,T),d3ct:b3(o.k.cha.t),d3st:b3(o.k.sae.t),d3nw:b3(Q.ba.p),g_nw:at(Q.ba.g,T),g_w:at(Q.ge.g,T),g_nw3:b3(Q.ba.g),...(live||{})};
    for(const[n,k,h]of PK){const q=o.k[k];F[n+'_w']=at(q.w,T);F[n+'_u']=at(q.u,T);F[n+'_v']=at(q.v,T);F['th_'+n]=at(q.t,T)+.0098*h-t-.0098*el}return F;}
/* chance of more than 14 knots in the next hours, from the corrected value and its usual error */
const lnNear=v=>v==null?0:1/(1+Math.exp((25.93-v)/2.5));
function lnPredict(M,o,L,rows,now){
  const key=L[3],D=o.s[key],own=M.own.includes(key),el=L[4];if(!D)return null;
  const at=(a,t)=>lnAt(o,a,t),n0=v=>v==null?NaN:v;
  const mean=(b,e)=>{let s=0,n=0,g=null;for(const p of rows)if(p.t>b&&p.t<=e){s+=p.avg;n++;if(p.max!=null)g=Math.max(g??0,p.max)}return n?{v:s/n,g}:null};
  const last=rows[rows.length-1],isLive=!!last&&now-last.t<=40*60e3&&last.t<=now+10*60e3,t0=isLive?last.t:now;
  const Q=o.q,dp=(a,b,t)=>at(Q[a].p,t)-at(Q[b].p,t),errAt=t=>{const m=mean(t-HR,t);return m?m.v-at(D.ws,t):NaN};let live=null;
  /* measured weather, whole hours, at most two hours old */
  const h0=Math.floor(t0/HR)*HR,mh=(s)=>{const m=o.m?.[s];if(!m)return null;for(const h of[h0,h0-HR])if(m[h])return[m,h];return null},gv=(s,k,b=0)=>{const x=mh(s);return x?n0(x[0][x[1]-b*HR]?.[k]):NaN};
  if(isLive){const a=mean(t0-HR,t0),b=mean(t0-2*HR,t0-HR),E=[];for(let i=0;i<24;i++)E.push(errAt(t0-i*HR));const av=(x,n)=>{const y=x.filter(v=>v===v);return y.length>=n?y.reduce((p,q)=>p+q,0)/y.length:NaN};
    const s=key,hh=mh(s)?.[1],ot=gv(s,'t'),rr=[0,1,2].map(i=>gv(s,'rr',i)).filter(v=>v===v),uv=(q,c)=>{const w=gv(q,'w'),d=gv(q,'d')*Math.PI/180;return-w*(c?Math.cos(d):Math.sin(d))};
    live={ow:a.v,og:a.g??NaN,oe:a.v-at(D.ws,t0),od:b?a.v-b.v:NaN,e24:av(E,6),e3:av(E.slice(0,3),1),
      ot,oet:hh?ot-at(D.t,hh):NaN,ot3:ot-gv(s,'t',3),orh:gv(s,'rh'),osw:gv(s,'sw'),oesw:hh?gv(s,'sw')-at(D.sw,hh):NaN,osun:gv(s,'su'),orr:gv(s,'rr'),orr3:rr.length?rr.reduce((p,q)=>p+q,0):NaN,op1:gv(s,'p')-gv(s,'p',1),op3:gv(s,'p')-gv(s,'p',3),
      cha_p1:gv('cha','p')-gv('cha','p',1),cha_p3:gv('cha','p')-gv('cha','p',3),cha_rh:gv('cha','rh'),cha_th:gv('cha','t')+.0098*1599-ot-.0098*el,sae_th:gv('sae','t')+.0098*2500-ot-.0098*el};
    for(const q of['cha','sae'])Object.assign(live,{[q]:gv(q,'w'),[q+'_u']:uv(q,0),[q+'_v']:uv(q,1),[q+'_rr']:gv(q,'rr'),[q+'_t3']:gv(q,'t')-gv(q,'t',3)})}
  const run=(n,x)=>lnRun(M,n,x);
  const feats=T=>lnFeats(o,L,T,live);
  const h=[];for(let i=1;i<=24;i++){const T=t0+i*HR,F=feats(T),w=F.ws;if(w!==w)break;
    const k=live&&live.oe===live.oe?(own?(i<=3?i:i<=6?5:0):i<=2?i:null):own?0:null,r={T,sw:w,ml:null,p:null};
    if(k!=null){const n=(own?'own':'new')+k,d=own?M.own.map(q=>q===key?1:0):[];let y=0,p=0;M.w.forEach((g,j)=>{const x=M.s[n+j].map(f=>F[M.f[f]]).concat(d);y+=g*run(n+j+'r',x);p+=g/(1+Math.exp(-run(n+j+'p',x)))});
      y=Math.max(0,y);if(!own&&k>1)y=(y+Math.max(0,w+M.a[k]*live.oe))/2;r.ml=y;r.p=lnNear(y)}
    h.push(r)}
  const past=[];for(let i=5;i>=0;i--){const T=t0-i*HR,m=mean(T-HR,T);past.push({T,sw:at(D.ws,T),y:m?m.v:null})}
  return{t0,live,own,h,feats,past:past.map(p=>({...p,sw:p.sw===p.sw?p.sw:null}))}}
/* signs of each kind of wind, hour by hour: 0 none, 1 some, 2 strong. Limits for west wind, bise and foehn come from the 2026 measurements at Steckborn and Altdorf */
function lnSigns(o,L,now,n=24){const at=(a,t)=>lnAt(o,a,t),D=o.s[L[3]],Q=o.q,out=[],Z=t=>{const p=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Zurich',month:'numeric',hour:'2-digit',hourCycle:'h23'}).formatToParts(t);return[+p.find(x=>x.type==='month').value,+p.find(x=>x.type==='hour').value]};
  const two=(v,a,b)=>v>=b?2:v>=a?1:0;
  for(let i=0;i<=n;i++){const T=now+i*HR,sn=at(Q.lu.p,T)-at(Q.zh.p,T),we=at(Q.ge.p,T)-at(Q.rh.p,T);if(sn!==sn||we!==we)break;const[mo,hr]=Z(T);let s=0,n=0;for(let j=0;j<6;j++){const v=at(D.sw,T-j*HR);if(v===v){s+=v;n++}}s/=n||1;
    const C=o.k.cha,ct=at(C.t,T)-at(C.t,T-3*HR),cw=at(C.w,T),cu=at(C.u,T),west=cu>0;
    const summer=mo>=4&&mo<=9;out.push({at:T,sn,we,sun:s,ct,cw,F:two(sn,4,6),W:two(we,2,3),B:two(-we,2,4),T:summer&&hr>=11&&hr<=19&&Math.abs(sn)<4?two(s,500,700):0,J:Math.max(west&&cw>=25?two(-ct,3,5):0,mo>=6&&mo<=8&&hr>=18&&hr<=22&&s>=350&&at(D.cc,T)<50?1:0)})}
  return out}

/* neural net: sums of the inputs with learned weights, two layers, several nets averaged */
function lnNet(N,x){const n=N.mu.length,z=Float64Array.from(x,(v,i)=>i<n?(v===v?Math.max(-5,Math.min(5,(v-N.mu[i])/N.sd[i])):0):v*2);let s=0;for(const net of N.l){let a=z;for(let j=0;j<net.length;j++){const l=net[j],W=l.f??=Float64Array.from(l.w.flat()),m=a.length,c=l.b.length,o=new Float64Array(c),last=j===net.length-1;for(let i=0;i<m;i++){const v=a[i];if(v)for(let k=0,q=i;k<c;k++,q+=m)o[k]+=W[q]*v}for(let k=0;k<c;k++){o[k]+=l.b[k];if(!last&&o[k]<0)o[k]=0}a=o}s+=Math.max(0,a[0])}return s/N.l.length}
/* what a station without its own record taught in the last days: factors for light and for stronger wind, from sums of measured and forecast wind [y light, f light, y strong, f strong] */
const lnRatio=(a,m,K=48)=>{if(!a)return 1;const h=Math.max(0,Math.min(1,(m-10)/4));return(a[0]+K*5)/(a[1]+K*5)*(1-h)+(a[2]+K*16)/(a[3]+K*16)*h};
/* the wind pattern of the whole country at one time, as 12 numbers (main components of the forecast at 27 places) */
const lnPcs=new WeakMap();
function lnPc(o,T,P){let c=lnPcs.get(o);if(!c)lnPcs.set(o,c=new Map());if(c.has(T))return c.get(T);const at=(a,t)=>lnAt(o,a,t),X={w:'ws',u:'u',v:'v',g:'gu'},z=P.c.map((n,i)=>{const[k,f]=n.split('.'),a=o.s[k]?o.s[k][X[f]]:f==='g'?o.q[k]?.g:o.k[k]?.[f],v=a?at(a,T):NaN;return(v===v?(v-P.mu[i])/P.sd[i]:0)-P.m[i]}),r=P.w.map(w=>{let s=0;for(let i=0;i<z.length;i++)s+=w[i]*z[i];return s});c.set(T,r);return r}
/* the coming five days, from the Swiss 2 km model. M: trees and nets; a: what was learned in the last days; returns the corrected value for one time */
function lnDay(M,o,L,T,a,ahead){const D=o?.s[L[3]];if(!D)return null;const at=(a,t)=>lnAt(o,a,t);let e=D.ws.length-1;while(e>=0&&D.ws[e]==null)e--;if(e<0)return null;
  const w=at(D.ws,T);if(w!==w)return null;const F=lnFeats(o,L,T),lead=(T-(o.t[e]-120*HR))/HR,d=new Date(T),doy=Math.floor((T-Date.UTC(d.getUTCFullYear(),0,1))/864e5)+1,near=(a,f)=>{const v=[-2,-1,0,1,2].map(i=>at(a,T+i*HR)).filter(v=>v===v);return v.length>=3?f(v):NaN};
  Object.assign(F,{D:ahead||Math.min(4,Math.max(1,(lead-2.5)/24)),ws5:near(D.ws,v=>v.reduce((a,b)=>a+b,0)/v.length),wx5:near(D.ws,v=>Math.max(...v)),gx5:near(D.gu,v=>Math.max(...v)),ds:Math.sin(doy/365*2*Math.PI),dc:Math.cos(doy/365*2*Math.PI),pd1:at(D.p,T)-at(D.p,T-24*HR)});
  const own=M.own.includes(L[3]),x=M.f.map(f=>F[f]);if(own)for(const q of M.own)x.push(q===L[3]?1:0);const g=own?'own':'new',run=n=>Math.max(0,lnRun(M,g+n,x)),net=n=>lnNet(M.n[g+n],x);
  let p=1/(1+Math.exp(-lnRun(M,g+'p',x)));const k=Math.min(1,p/M.cut),sh=((run(0)+net(0))*(1-k)+(run(3)+net(3))*k)/2;let raw=sh;
  /* half of it comes from the station's own model, which only uses the factors that matter there */
  const N=own&&M.st?.m[L[3]];if(N){lnPc(o,T,M.st.pc).forEach((v,i)=>F['pc'+i]=v);const z=M.st.f.map(f=>F[f]),R={m:N},v=n=>lnRun(R,n,z),q=1/(1+Math.exp(-v('p'))),j=Math.min(1,q/M.cut);raw=(sh+Math.max(0,v('0'))*(1-j)+Math.max(0,v('3'))*j)/2;p=(p+q)/2}
  const f=own?1:lnRatio(a,raw,M.K),y0=raw*f,y=y0;if(f!==1){p=Math.max(1e-4,Math.min(1-1e-4,p));p=1/(1+Math.exp(-Math.log(p/(1-p))-3*(f-1)))}
  const r={T,sw:w,ml:y,own:y0,raw,p,lead,F};;if(own){r.lo=Math.min(y,Math.max(0,lnRun(M,'owngq10',x)));r.hi=Math.max(y,lnRun(M,'owngq90',x))}return r}
/* chance that a day has an hour over 20 km/h, and its strongest hour: the highest value of a forecast is always a little lower than the real peak */
const lnDayP=(M,ps,mx)=>1/(1+Math.exp(-(M.day[0]*Math.log(ps+.02)+M.day[1]*mx+M.day[2])));
/* joins the next hours (1 km model and live readings) with the five days: a slow change between hour 10 and hour 24 */
function lnJoin(r,M,o,L,day=T=>lnDay(M,o,L,T)){if(!r||!o)return r;const own=M.own.includes(L[3]),mine=!own&&!!M.mine?.includes(L[3]);r.all=[];
  /* stations with a model for the days only: the newest reading moves the first hours, less and less. Shares measured in months the model had not seen */
  const d0=mine&&r.live?.ow!=null?(day(r.t0)||day(r.t0+HR))?.ml:null,off=d0==null?null:r.live.ow-d0;
  for(let i=1;i<=125;i++){const n=r.h[i-1],T=r.t0+i*HR,d=day(T);if(!n&&!d)break;if(!d){r.all.push(n);continue}
    const w=r.own?Math.min(1,Math.max(0,(i-3)/6)):i<2?0:.5,k=!n||n.ml==null?1:w,z={T,sw:n?n.sw:d.sw,ml:k*d.ml+(1-k)*(n?.ml??0),raw:d.raw,g:d.g,own:k*d.own+(1-k)*(n?.ml??0),p:d.p==null&&k===1?null:k*(d.p??0)+(1-k)*lnNear(n?.ml),lead:d.lead,...(d.dr!=null?{dr:d.dr}:{})};
    if(own&&i>=9){z.lo=Math.min(z.ml,d.lo);z.hi=Math.max(z.ml,d.hi)}
    if(mine){const s=off==null||off!==off||i>12?0:.73*i**-.6,m=v=>Math.max(0,v+s*off);z.ml=m(d.ml);z.own=z.ml;z.p=d.p==null?null:(1-s)*d.p+s*lnNear(z.ml);if(d.lo!=null&&d.hi!=null){z.lo=Math.min(z.ml,m(d.lo));z.hi=Math.max(z.ml,m(d.hi))}}r.all.push(z)}
  return r}
