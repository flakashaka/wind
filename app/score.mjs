// Writes down what the page forecasts, waits for the measurement, and adds up how far off the forecasts were.
import {readFile} from 'node:fs/promises';
import path from 'node:path';
const H=3600e3,AHEAD=[3,24,48,72,96],r1=v=>Math.round(v*10)/10;
const dayNo=(()=>{const f=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Zurich'});return T=>Date.parse(f.format(T-H/2)+'T00:00:00Z')/864e5})();
/* one more hour in a list of days: [day, hours, sum of errors of the Swiss model, of the correction, hours over 20 km/h, both sums in those hours, highest measured, Swiss, corrected] */
export function count(list,day,y,s,m,peak=1){let r=list.find(x=>x[0]===day);if(!r)list.push(r=[day,0,0,0,0,0,0,0,0,0]);const a=Math.abs(s-y),b=Math.abs(m-y);r[1]++;r[2]=r1(r[2]+a);r[3]=r1(r[3]+b);if(y>20){r[4]++;r[5]=r1(r[5]+a);r[6]=r1(r[6]+b)}r[7]=Math.max(r[7],r1(y));r[8]=Math.max(r[8],r1(s));r[9]=Math.max(r[9],r1(m*peak))}
/* hour by hour for a month: [hour, measured, then Swiss model and corrected for 3, 24, 48, 72 and 96 hours before] */
const step=(a,T,y,raw)=>{a??=[0,0,0,0,T/1e3];const q=.5**(Math.max(0,T/1e3-a[4])/3600/240),h=Math.max(0,Math.min(1,(raw-10)/4));for(let i=0;i<4;i++)a[i]*=q;a[0]+=y*(1-h);a[1]+=raw*(1-h);a[2]+=y*h;a[3]+=raw*h;a[4]=Math.max(a[4],T/1e3);return a};
const slot=b=>2+2*AHEAD.indexOf(+b);
export async function score({here,load,save,src,rows,past,outlook,back,now}){
  const js=f=>readFile(path.join(here,'site',f),'utf8').then(JSON.parse),core=await readFile(path.join(here,'learn.core.js'),'utf8');
  const {lnPredict,lnDay,lnJoin}=new Function(core+';return{lnPredict,lnDay,lnJoin}')(),M=await js('learned.json'),D=await js('days.json'),ST=await js('hours.json').catch(()=>({}));
  let S=await load('scores'),P=await load('pending')||{};if(S?.v!==2){S={v:2,since:now,s:{},m:{},a:{}};P={}} /* version 2: new correction, so the count starts again */
  const A=S.a,own=k=>D.own.includes(k),learn=(k,T,y,raw)=>{A[k]=step(A[k],T,y,raw)};
  for(const k in D.a0)A[k]??=[...D.a0[k]];
  const HF={},hf=async k=>HF[k]??=new Map((await load('hours/'+k)||[]).map(x=>[x[0],x])),put=async(k,t,y,b,s,m)=>{const h=await hf(k);let x=h.get(t);if(!x)h.set(t,x=[t,r1(y)]);const i=slot(b);while(x.length<i+2)x.push(null);x[i]=r1(s);x[i+1]=r1(m);h.dirty=true};
  /* a new place starts with the last seven days, if its owner shares them */
  const fresh=Object.entries(src.LEARN).filter(([id,L])=>!own(L[3])&&!A[L[3]]&&!id.startsWith('spot-')&&/^(pioupiou|holfuy|windspots|ffvl|windball|eawag|agro|oasi|zh|yvbeach|metar|arpa)-/.test(id)&&!(S.no||=[]).includes(id));
  if(fresh.length&&back)try{const o=await back(fresh.map(x=>x[1])),R=new Map();if(o){const q=[...fresh];await Promise.all([0,1].map(async()=>{for(let x;x=q.shift();)try{R.set(x[0],await past(x[0],168))}catch{}}));let n=0;
    for(const[id,L]of fresh){const p=R.get(id)||[];let c=0;for(const T of o.t){if(T>now-H/2)break;const a=p.filter(x=>x.t>T-H&&x.t<=T&&x.avg!=null);if(!a.length)continue;const d=lnDay(D,o,L,T,null,1);if(!d)continue;learn(L[3],T,a.reduce((s,x)=>s+x.avg,0)/a.length,d.raw);c++}if(c<12){delete A[L[3]];S.no.push(id)}else n++}console.log('learned from the last days at',n,'of',fresh.length,'places')}}catch(e){console.warn('last days:',e?.code||e?.message||e)}
  let made=0,done=0,gone=0;
  /* 1. what the page says now, kept the first time an hour comes within 3 hours, 1, 2, 3 or 4 days */
  if(outlook&&now-outlook.at<3*H)for(const[id,L]of Object.entries(src.LEARN)){if(id.startsWith('spot-'))continue;const k=L[3],p=P[k]??={},f=Math.floor(now/H)*H;
    const need=[];for(let i=1;i<=96;i++){const T=f+i*H,d=(T-now)/H;for(const b of AHEAD)if(d<=b&&d>(b===3?.5:b-8)&&!p[T/H]?.[b])need.push([T,b])}if(!need.length)continue;
    let r=null;try{r=lnPredict(M,outlook,L,rows(id),now);if(r&&outlook.d)lnJoin(r,D,outlook.d,L,T=>lnDay(D,outlook.d,L,T,A[k]))}catch{}if(!r?.all?.length)continue;
    /* the page gives values for the hours after the newest reading; here they are moved to the full hour */
    const at=T=>{const i=(T-r.t0)/H-1,a=r.all[Math.floor(i)],b=r.all[Math.floor(i)+1],w=i-Math.floor(i);if(i<0)return r.all[0]&&i>-1?r.all[0]:null;if(!a)return null;if(!b||w<.02)return a;return{sw:a.sw+(b.sw-a.sw)*w,ml:a.ml==null||b.ml==null?a.ml:a.ml+(b.ml-a.ml)*w,raw:a.raw==null||b.raw==null?a.raw:a.raw+(b.raw-a.raw)*w}};
    for(const[T,b]of need){const v=at(T);if(v&&v.sw===v.sw&&v.sw!=null){(p[T/H]??={})[b]=[r1(v.sw),r1(v.ml??v.sw),...(b===24&&v.raw!=null&&!own(k)?[r1(v.raw)]:[])];made++}}}
  /* 2. hours that are over: compare with the measured mean of that hour */
  for(const[id,L]of Object.entries(src.LEARN)){const k=L[3],p=P[k];if(!p)continue;const due=Object.keys(p).filter(t=>t*H<now-25*60e3);if(!due.length)continue;
    let R=rows(id);if(/^meteoswiss-/.test(id)){if(due.length<4)continue;try{R=await past(id)}catch{}}
    for(const t of due){const T=t*H,a=R.filter(x=>x.t>T-H&&x.t<=T&&x.avg!=null);if(!a.length){if(now-T>9*H){delete p[t];gone++}continue}
      const y=a.reduce((s,x)=>s+x.avg,0)/a.length;for(const b in p[t]){const[s,m,raw]=p[t][b];count((S.s[k]??={})[b]??=[],dayNo(T),y,s,m,b>3?D.peak:1);await put(k,+t,y,b,s,m);if(raw!=null)learn(k,T,y,raw)}delete p[t];done++}}
  /* 2b. twice a day: hours of the last week without a forecast from the day before are calculated again from the old model runs, using only what was known then */
  if(back&&now-(S.fill||0)>11*H)try{const all=Object.entries(src.LEARN).filter(([id])=>!id.startsWith('spot-')),o=await back(all.map(x=>x[1])),q=[...all];let n=0,pl=0;
    const until=k=>(ST[k]?.length?ST[k][ST[k].length-1][0]:0);if(o)await Promise.all([0,1].map(async()=>{for(let e;e=q.shift();){const[id,L]=e,k=L[3],h=await hf(k),z=until(k);let R=rows(id);if(!/^(club|cwop|priv)-/.test(id))try{const p=await past(id,168);if(p.length>R.length)R=p}catch{}
      const got=[];let a=D.a0[k]?[...D.a0[k]]:null,had=n;for(const T of o.t){const t=T/H;if(T>now-25*60e3)break;const y=R.filter(x=>x.t>T-H&&x.t<=T&&x.avg!=null);if(!y.length)continue;const m=y.reduce((s,x)=>s+x.avg,0)/y.length;
        while(got.length&&got[0][0]<=T-25*H){const g=got.shift();if(!D.a0[k])a=step(a,...g)}
        const d=lnDay(D,o,L,T,a,1);if(!d)continue;got.push([T,m,d.raw]);if(t<=z||h.get(t)?.[4]!=null||P[k]?.[t]?.[24])continue;count((S.s[k]??={})[24]??=[],dayNo(T),m,d.sw,d.ml,D.peak);await put(k,t,m,24,d.sw,d.ml);n++}if(n>had)pl++}}));
    if(o){S.fill=now;for(const k in S.s)S.s[k][24]?.sort((x,y)=>x[0]-y[0])}console.log('forecast check: filled',n,'hours at',pl,'places')}catch(e){console.warn('fill:',e?.code||e?.message||e)}
  for(const k in HF)if(HF[k].dirty)await save('hours/'+k,[...HF[k].values()].filter(x=>x[0]>now/H-745).sort((x,y)=>x[0]-y[0]));
  /* 3. days older than four months become months */
  const old=dayNo(now)-125;for(const k in S.s)for(const b in S.s[k]){const a=S.s[k][b],o=a.filter(r=>r[0]<old);if(!o.length)continue;S.s[k][b]=a.filter(r=>r[0]>=old);const m=(S.m[k]??={})[b]??=[];
    for(const r of o){const n=+new Date(r[0]*864e5).toISOString().slice(0,7).replace('-','');let q=m.find(x=>x[0]===n);if(!q)m.push(q=[n,0,0,0,0,0,0,0,0,0,0,0]);for(let i=1;i<7;i++)q[i]=r1(q[i]+r[i]);const w=r[7]>20,s=r[8]>20,c=r[9]>20;q[7]+=w;q[8]+=w&&s;q[9]+=w&&c;q[10]+=!w&&s;q[11]+=!w&&c}}
  S.at=now;await save('adapt',Object.fromEntries(Object.entries(A).map(([k,a])=>[k,a.map(r1)])));await save('pending',P);await save('scores',S);console.log('forecast check: noted',made,'compared',done,'without a measurement',gone)}
