// MeteoSwiss gives away the forecast behind its app: every hour a new one, for about 5,800 points. This keeps only the points at the lake stations.
import {createInterface} from 'node:readline';
import {Readable} from 'node:stream';
const H=3600e3,API='https://data.geo.admin.ch/api/stac/v1/collections/ch.meteoschweiz.ogd-local-forecasting/items/';
export async function appForecast({points,agent,now,old}){
  if(old?.run&&now-old.run<3.5*H&&Object.keys(old.s||{}).length)return old;
  let url=null,run=0;
  for(const d of[now,now-24*H]){const id=new Date(d).toISOString().slice(0,10).replaceAll('-','')+'-ch',r=await fetch(API+id,{headers:{'user-agent':agent},signal:AbortSignal.timeout(30e3)});if(!r.ok)continue;
    for(const[n,a]of Object.entries((await r.json()).assets||{})){const m=/lssw\.(\d{4})(\d\d)(\d\d)(\d\d)00\.fu3010h0\.csv$/.exec(n);if(!m)continue;const t=Date.UTC(m[1],m[2]-1,m[3],m[4]);if(t>run&&a.href?.startsWith('https://data.geo.admin.ch/')){run=t;url=a.href}}
    if(url)break}
  if(!url||old?.run>=run)return old;
  const want=new Map();for(const k in points){const n=points[k].join(';');want.has(n)?want.get(n).push(k):want.set(n,[k])}
  const r=await fetch(url,{headers:{'user-agent':agent},signal:AbortSignal.timeout(120e3)});if(!r.ok)throw{status:r.status,message:'HTTP '+r.status};
  const t0=run/H,s={};let head=true;
  for await(const line of createInterface({input:Readable.fromWeb(r.body),crlfDelay:Infinity})){if(head){head=false;if(!/^point_id;point_type_id;Date;fu3010h0/.test(line))throw{message:'the table looks different'};continue}
    const i=line.indexOf(';'),j=line.indexOf(';',i+1),ks=want.get(line.slice(0,j));if(!ks)continue;const d=line.slice(j+1,j+13),v=parseFloat(line.slice(j+14)),n=Date.UTC(d.slice(0,4),d.slice(4,6)-1,d.slice(6,8),d.slice(8,10))/H-t0;if(n<0||n>130||!(v>=0&&v<250))continue;for(const k of ks)(s[k]??=[])[n]=v}
  for(const k in s)s[k]=Array.from(s[k],v=>v??null);
  if(Object.keys(s).length<Object.keys(points).length/2)throw{message:'too few points'};
  return{at:now,run,t0,s}}
