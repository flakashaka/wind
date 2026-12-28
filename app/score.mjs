// Writes down what the page forecasts, waits for the measurement, and adds up how far off the forecasts were.
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {maker,usable} from './days3.mjs';
const STR=14*1.852,H=3600e3,AHEAD=[3,24,48,72,96],r1=v=>Math.round(v*10)/10;
const dayNo=(()=>{const f=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Zurich'});return T=>Date.parse(f.format(T-H/2)+'T00:00:00Z')/864e5})();
/* one more hour in a list of days: [day, hours, sum of errors of the Swiss model, of the correction, hours over 14 knots, both sums in those hours, highest measured, Swiss, corrected, then eight sums of measured, Swiss and corrected for the match: y, s, m, yy, ss, mm, ys, ym] */
export function count(list,day,y,s,m,peak=1){let r=list.find(x=>x[0]===day);if(!r)list.push(r=[day,0,0,0,0,0,0,0,0,0]);const a=Math.abs(s-y),b=Math.abs(m-y);r[1]++;r[2]=r1(r[2]+a);r[3]=r1(r[3]+b);if(y>STR){r[4]++;r[5]=r1(r[5]+a);r[6]=r1(r[6]+b)}r[7]=Math.max(r[7],r1(y));r[8]=Math.max(r[8],r1(s));r[9]=Math.max(r[9],r1(m*peak));if(r.length===10&&r[1]===1)r.push(0,0,0,0,0,0,0,0);if(r.length>10)[y,s,m,y*y,s*s,m*m,y*s,y*m].forEach((v,i)=>r[10+i]=r1(r[10+i]+v));}
/* hour by hour for a month: [hour, measured, then Swiss model and corrected for 3, 24, 48, 72 and 96 hours before] */
const step=(a,T,y,raw)=>{a??=[0,0,0,0,T/1e3];const q=.5**(Math.max(0,T/1e3-a[4])/3600/240),h=Math.max(0,Math.min(1,(raw-10)/4));for(let i=0;i<4;i++)a[i]*=q;a[0]+=y*(1-h);a[1]+=raw*(1-h);a[2]+=y*h;a[3]+=raw*h;a[4]=Math.max(a[4],T/1e3);return a};
const slot=b=>2+2*AHEAD.indexOf(+b);
/* The corrected forecast is only shown where it is statistically better than the Swiss model, on days it had not seen:
   1. at least 30 days checked; 2. average error at least 5% smaller, and smaller in 95% of the random redraws; 3. strong days (an hour over 14 knots): hits minus false alarms higher in 90% of the redraws, so that more hits do not help if the false alarms grow with them.
   4. it follows the real ups and downs: match (correlation, hour by hour) of at least 0.5 and higher than the one of the Swiss model in 95% of the redraws, and swings at least two thirds as large as the real ones. A forecast that always stays in the middle has small errors but helps nobody.
   The redraws take whole blocks of five days, because the weather of neighbouring days belongs together. */
export function verdict(L,B=2000,K=5){const D=new Map();for(const R of L)for(const r of R){if(r[1]<18)continue;const d=D.get(r[0])||D.set(r[0],{n:0,s:0,m:0,w:0,c:0,y:0,hs:0,fs:0,hm:0,fm:0,q:null}).get(r[0]),y=r[7]>STR,s=r[8]>STR,m=r[9]>STR;d.n+=r[1];d.s+=r[2];d.m+=r[3];d.c++;d.y+=y;d.hs+=y&&s;d.fs+=!y&&s;d.hm+=y&&m;d.fm+=!y&&m;if(r.length>17){d.q??=[0,0,0,0,0,0,0,0,0];d.q[0]+=r[1];for(let i=0;i<8;i++)d.q[i+1]+=r[10+i]}}
  const A=[...D].sort((a,b)=>a[0]-b[0]).map(x=>x[1]),n=A.length,sum=f=>A.reduce((q,d)=>q+d[f],0),o={days:n,es:0,em:0,pa:0,pn:0,ok:false};if(!n)return o;const N=sum('n');o.es=+(sum('s')/N).toFixed(2);o.em=+(sum('m')/N).toFixed(2);for(const f of['c','y','hs','fs','hm','fm'])o[f]=sum(f);
  const g=A.map(d=>(d.s-d.m)/d.n),w=A.map(d=>(d.hm-d.fm-d.hs+d.fs)/d.c),none=!w.some(x=>x);let x=12345,a=0,b=0;const rnd=()=>{x=x+0x6D2B79F5|0;let t=Math.imul(x^x>>>15,1|x);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296},Q=Math.ceil(n/K);
  /* match and swings from the sums: hours, y, s, m, yy, ss, mm, ys, ym */
  const add=(t,q)=>{if(q)for(let i=0;i<9;i++)t[i]+=q[i];return t},cor=(t,f)=>{const n=t[0],a=t[1],b=t[2+f],vy=t[4]-a*a/n,vb=t[5+f]-b*b/n;return vy>0&&vb>0?(t[7+f]-a*b/n)/Math.sqrt(vy*vb):0},T=A.reduce((t,d)=>add(t,d.q),Array(9).fill(0)),fd=A.filter(d=>d.q).length;let c=0;
  for(let i=0;i<B;i++){let u=0,v=0;const X=Array(9).fill(0);for(let j=0;j<Q;j++){const t=Math.floor(rnd()*n);for(let q=0;q<K;q++){const e=(t+q)%n;u+=g[e];v+=w[e];add(X,A[e].q)}}c+=X[0]&&cor(X,1)>cor(X,0)?1:0;a+=u>1e-9?1:0;b+=v>1e-9?1:Math.abs(v)<=1e-9?.5:0}
  o.pa=+(a/B).toFixed(3);o.pn=none?null:+(b/B).toFixed(3);o.better=o.em<=o.es*.95&&o.pa>=.95;o.strong=none||o.pn>=.9;if(T[0]){o.cs=+cor(T,0).toFixed(2);o.cm=+cor(T,1).toFixed(2);o.sv=+Math.sqrt(Math.max(0,T[5]-T[2]**2/T[0])/Math.max(1e-9,T[4]-T[1]**2/T[0])).toFixed(2);o.sw=+Math.sqrt(Math.max(0,T[6]-T[3]**2/T[0])/Math.max(1e-9,T[4]-T[1]**2/T[0])).toFixed(2)}o.pc=+(c/B).toFixed(3);o.follow=fd>=30&&o.cm>=.5&&o.pc>=.95&&o.sw>=2/3;o.ok=n>=30&&o.better&&o.strong&&o.follow;return o}
export async function score({extra,note,here,load,save,src,rows,past,outlook,back,now}){
  const js=f=>readFile(path.join(here,'site',f),'utf8').then(JSON.parse),core=await readFile(path.join(here,'learn.core.js'),'utf8');
  const C=new Function(core+';return{lnPredict,lnDay,lnJoin,lnPc,lnRatio}')(),{lnPredict,lnDay,lnJoin}=C,M=await js('learned.json'),D=await js('days.json'),CK=(await js('check.json').catch(()=>null))?.s||{},FO=JSON.parse(await readFile(path.join(here,'follow.json'),'utf8').catch(()=>'{}')),ST=await js('hours.json').catch(()=>({}));
  D.st=await js('station.json');
  /* the station models with their own factors; without the extra values the older models step in */
  const M3=JSON.parse(await readFile(path.join(here,'models.json'),'utf8'));D.peak=M3.peak;D.day=M3.day;D.err=M3.err;D.mine=M3.mine||[];const best=outlook?.d&&usable(outlook,extra),days5=best?maker({M:M3,D,core:C,o:outlook,X:extra}):(L,T,a)=>lnDay(D,outlook.d,L,T,a);
  if(!best)console.warn('station models: extra values missing or too old, older models used');
  let S=await load('scores'),P=await load('pending')||{};/* version 5: with the sums for the match; version 4: strong wind counts from 14 knots and strong days are announced less boldly, so the days are added up again from the saved hours */
  if(S?.v>=2&&S.v<5){const n={...S,v:5,s:{},m:{}};for(const k in S.s)for(const x of await load('hours/'+k)||[])AHEAD.forEach((b,i)=>{const s=x[2+2*i],m=x[3+2*i];if(s!=null&&m!=null)count((n.s[k]??={})[b]??=[],dayNo(x[0]*H),x[1],s,m,b>3?D.peak:1)});S=n}
  if(S?.v!==5){S={v:5,since:now,s:{},m:{},a:{}};P={}}
  const A=S.a,own=k=>D.own.includes(k),learn=(k,T,y,raw)=>{A[k]=step(A[k],T,y,raw)};
  for(const k in D.a0)A[k]??=[...D.a0[k]];
  /* a station that just got its own model starts a new check, because the older values came from the general model */
  for(const k of D.mine)if(!(S.mine||=[]).includes(k)){S.mine.push(k);delete S.s[k];delete S.m[k];delete P[k]}
  const HF={},hf=async k=>HF[k]??=new Map((await load('hours/'+k)||[]).map(x=>[x[0],x])),put=async(k,t,y,b,s,m)=>{const h=await hf(k);let x=h.get(t);if(!x)h.set(t,x=[t,r1(y)]);const i=slot(b);while(x.length<i+2)x.push(null);x[i]=r1(s);x[i+1]=r1(m);h.dirty=true};
  /* a new place starts with the last seven days, if its owner shares them */
  const fresh=Object.entries(src.LEARN).filter(([id,L])=>!own(L[3])&&!A[L[3]]&&!id.startsWith('spot-')&&/^(pioupiou|holfuy|windspots|ffvl|windball|eawag|agro|oasi|zh|yvbeach|metar|arpa)-/.test(id)&&!(S.no||=[]).includes(id));
  if(fresh.length&&back)try{const o=await back(fresh.map(x=>x[1])),R=new Map();if(o){const q=[...fresh];await Promise.all([0,1].map(async()=>{for(let x;x=q.shift();)try{R.set(x[0],await past(x[0],168))}catch{}}));let n=0;
    for(const[id,L]of fresh){const p=R.get(id)||[];let c=0;for(const T of o.t){if(T>now-H/2)break;const a=p.filter(x=>x.t>T-H&&x.t<=T&&x.avg!=null);if(!a.length)continue;const d=lnDay(D,o,L,T,null,1);if(!d)continue;learn(L[3],T,a.reduce((s,x)=>s+x.avg,0)/a.length,d.raw);c++}if(c<12){delete A[L[3]];S.no.push(id)}else n++}console.log('learned from the last days at',n,'of',fresh.length,'places')}}catch(e){console.warn('last days:',e?.code||e?.message||e)}
  const DAY=new Map(),five=(L,a)=>{let m=DAY.get(L[3]);if(!m)DAY.set(L[3],m=new Map());const at=T=>{if(!m.has(T))m.set(T,days5(L,T,a));return m.get(T)};
    return T=>{const i=Math.floor(T/H)*H,f=(T-i)/H,p=at(i);if(!p||f<.02)return p;const q=at(i+H);if(!q)return null;const o={T,lead:p.lead+f};for(const c of['sw','ml','own','raw','p','lo','hi','g'])if(p[c]!=null&&q[c]!=null)o[c]=p[c]+(q[c]-p[c])*f;const n=f<.5?p:q;if(n.dr!=null)o.dr=n.dr;return o}};
  let made=0,done=0,gone=0;
  /* 1. what the page says now, kept the first time an hour comes within 3 hours, 1, 2, 3 or 4 days */
  if(outlook&&now-outlook.at<3*H)for(const[id,L]of Object.entries(src.LEARN)){if(id.startsWith('spot-'))continue;const k=L[3],p=P[k]??={},f=Math.floor(now/H)*H;
    const need=[];for(let i=1;i<=96;i++){const T=f+i*H,d=(T-now)/H;for(const b of AHEAD)if(d<=b&&d>(b===3?.5:b-8)&&!p[T/H]?.[b])need.push([T,b])}if(!need.length)continue;
    let r=null;try{r=lnPredict(M,outlook,L,rows(id),now);if(r&&outlook.d)lnJoin(r,D,outlook.d,L,five(L,A[k]))}catch{}if(!r?.all?.length)continue;
    /* the page gives values for the hours after the newest reading; here they are moved to the full hour */
    const at=T=>{const i=(T-r.t0)/H-1,a=r.all[Math.floor(i)],b=r.all[Math.floor(i)+1],w=i-Math.floor(i);if(i<0)return r.all[0]&&i>-1?r.all[0]:null;if(!a)return null;if(!b||w<.02)return a;return{sw:a.sw+(b.sw-a.sw)*w,ml:a.ml==null||b.ml==null?a.ml:a.ml+(b.ml-a.ml)*w,raw:a.raw==null||b.raw==null?a.raw:a.raw+(b.raw-a.raw)*w,own:a.own==null||b.own==null?a.own:a.own+(b.own-a.own)*w}};
    for(const[T,b]of need){const v=at(T);if(v&&v.sw===v.sw&&v.sw!=null){(p[T/H]??={})[b]=[r1(v.sw),r1(v.ml??v.sw),b===24&&v.raw!=null&&!own(k)?r1(v.raw):null];made++}}}
  /* 2. hours that are over: compare with the measured mean of that hour */
  const lines=[];
  for(const[id,L]of Object.entries(src.LEARN)){const k=L[3],p=P[k];if(!p)continue;const due=Object.keys(p).filter(t=>t*H<now-25*60e3);if(!due.length)continue;
    let R=rows(id);if(/^meteoswiss-/.test(id)){if(due.length<4)continue;try{R=await past(id)}catch{}}
    for(const t of due){const T=t*H,a=R.filter(x=>x.t>T-H&&x.t<=T&&x.avg!=null);if(!a.length){if(now-T>9*H){delete p[t];gone++}continue}
      const y=a.reduce((s,x)=>s+x.avg,0)/a.length;const q=p[t],l=b=>q[b]?[q[b][0],q[b][1]].join(','):',';if(q[24]||q[72])lines.push([t,k,r1(y),l(24),l(72)].join(',')+'\n');
      for(const b in p[t]){const[s,m,raw]=p[t][b];count((S.s[k]??={})[b]??=[],dayNo(T),y,s,m,b>3?D.peak:1);await put(k,+t,y,b,s,m);if(raw!=null)learn(k,T,y,raw)}delete p[t];done++}}
  if(lines.length&&note)await note(new Date(now).toISOString().slice(0,7),lines);
  /* 2b. twice a day: hours of the last week without a forecast from the day before are calculated again from the old model runs, using only what was known then */
  if(back&&now-(S.fill||0)>11*H)try{const all=Object.entries(src.LEARN).filter(([id,L])=>!id.startsWith('spot-')&&!own(L[3])&&!D.mine.includes(L[3])),o=await back(all.map(x=>x[1])),q=[...all];let n=0,pl=0;
    const until=k=>(ST[k]?.length?ST[k][ST[k].length-1][0]:0);if(o)await Promise.all([0,1].map(async()=>{for(let e;e=q.shift();){const[id,L]=e,k=L[3],h=await hf(k),z=until(k);let R=rows(id);if(!/^(club|cwop|priv)-/.test(id))try{const p=await past(id,168);if(p.length>R.length)R=p}catch{}
      const got=[];let a=D.a0[k]?[...D.a0[k]]:null,had=n;for(const T of o.t){const t=T/H;if(T>now-25*60e3)break;const y=R.filter(x=>x.t>T-H&&x.t<=T&&x.avg!=null);if(!y.length)continue;const m=y.reduce((s,x)=>s+x.avg,0)/y.length;
        while(got.length&&got[0][0]<=T-25*H){const g=got.shift();if(!D.a0[k])a=step(a,...g)}
        const d=lnDay(D,o,L,T,a,1);if(!d)continue;got.push([T,m,d.raw]);if(t<=z||h.get(t)?.[4]!=null||P[k]?.[t]?.[24])continue;count((S.s[k]??={})[24]??=[],dayNo(T),m,d.sw,d.ml,D.peak);await put(k,t,m,24,d.sw,d.ml);n++}if(n>had)pl++}}));
    if(o){S.fill=now;for(const k in S.s)S.s[k][24]?.sort((x,y)=>x[0]-y[0])}console.log('forecast check: filled',n,'hours at',pl,'places')}catch(e){console.warn('fill:',e?.code||e?.message||e)}
  for(const k in HF)if(HF[k].dirty)await save('hours/'+k,[...HF[k].values()].filter(x=>x[0]>now/H-745).sort((x,y)=>x[0]-y[0]));
  /* 3. days older than four months become months */
  const old=dayNo(now)-125;for(const k in S.s)for(const b in S.s[k]){const a=S.s[k][b],o=a.filter(r=>r[0]<old);if(!o.length)continue;S.s[k][b]=a.filter(r=>r[0]>=old);const m=(S.m[k]??={})[b]??=[];
    for(const r of o){const n=+new Date(r[0]*864e5).toISOString().slice(0,7).replace('-','');let q=m.find(x=>x[0]===n);if(!q)m.push(q=[n,0,0,0,0,0,0,0,0,0,0,0]);for(let i=1;i<7;i++)q[i]=r1(q[i]+r[i]);const w=r[7]>STR,s=r[8]>STR,c=r[9]>STR;q[7]+=w;q[8]+=w&&s;q[9]+=w&&c;q[10]+=!w&&s;q[11]+=!w&&c}}
  /* 4. where is the corrected forecast really better? See verdict() below. Days 1 to 2 and days 3 to 5 are judged separately */
  const ok={},why={};for(const[id,L]of Object.entries(src.LEARN)){const k=L[3];if(id.startsWith('spot-'))continue;const all=b=>{const A=(CK[k]?.[b]||[]).map(r=>FO[k]?.[b]?.[r[0]]?[...r,...FO[k][b][r[0]]]:r),z=A.length?A[A.length-1][0]:0;return[...A,...(S.s[k]?.[b]||[]).filter(r=>r[0]>z)]},v=verdict([24,48].map(all)),w=verdict([72,96].map(all));why[k]={a:v,b:w};if(v.ok)ok[k]=w.ok?5:2}
  console.log('corrected forecast shown at',Object.keys(ok).length,'stations, for all five days at',Object.values(ok).filter(x=>x===5).length);
  /* 5. the finished five days of every place, so that the page only has to draw them. Values times ten, chances in percent */
  if(outlook?.d&&now-outlook.at<3*H){const t0=Math.floor(now/H)-1,fc={v:2,at:now,run:outlook.at,best,t0,peak:M3.peak,day:M3.day,err:M3.err,own:D.own,mine:D.mine,g:M3.g,dv:M3.dv,ok,why,s:{}},r10=v=>v==null||v!==v?null:Math.round(v*10);let bad=0;
    for(const L of Object.values(src.LEARN)){const k=L[3],a=A[k],e={sw:[],ml:[],p:[],lo:[],hi:[],g:[],dr:[]};try{for(let i=0;i<128;i++){const d=days5(L,(t0+i)*H,a);if(!d){if(i>2)break;for(const c in e)e[c].push(null);continue}for(const c in e)e[c].push(c==='p'?best&&d.p!=null?Math.round(d.p*1000)/10:null:c==='dr'?d.dr==null?null:Math.round(d.dr/5)%72:r10(d[c]))}}catch(x){bad++;if(bad<3)console.warn('five days:',k,x)}for(const c of['lo','hi','g','dr'])if(!e[c].some(v=>v!=null))delete e[c];if(e.sw.some(v=>v!=null))fc.s[k]=e}
    /* the last hours: what the Swiss model and ours had said one day before, at stations that are newer 3 hours before */
    const b0=Math.floor(now/H)-7;fc.back={t0:b0,s:{}};for(const k in fc.s){const h=await hf(k),z=[[],[]];for(let t=b0;t<b0+12;t++){const x=h.get(t),v=[24,3].map(b=>P[k]?.[t]?.[b]||(x?.[slot(b)]!=null?[x[slot(b)],x[slot(b)+1]]:null)).find(Boolean);z[0].push(r10(v?.[0]));z[1].push(r10(v?.[1]))}if(z[0].some(v=>v!=null))fc.back.s[k]=z}
    /* the newest readings of the last seven hours: [minutes, mean, gust], so that the page has the black line at once */
    fc.m={};for(const[id,L]of Object.entries(src.LEARN)){const a=new Map(rows(id).filter(x=>x.avg!=null&&x.t>now-7.2*H).map(x=>[Math.round(x.t/6e4),x]));if(a.size)fc.m[L[3]]=[...a].sort((x,y)=>x[0]-y[0]).map(([t,x])=>[t,r10(x.avg),...(x.max==null?[]:[r10(x.max)])])}
    await save('fc',fc);console.log('five days calculated for',Object.keys(fc.s).length,'places,',best?'station models':'older models',bad?bad+' failed':'')}
  S.at=now;await save('adapt',Object.fromEntries(Object.entries(A).map(([k,a])=>[k,a.map(r1)])));await save('pending',P);await save('scores',S);console.log('forecast check: noted',made,'compared',done,'without a measurement',gone)}
