// Collects the wind readings of all stations once and saves them as small files. GitHub runs this every few minutes.
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import path from 'node:path';
import net from 'node:net';
import dns from 'node:dns';
import {fileURLToPath} from 'node:url';
import './site/sources.js';
import {readWebcam,CAMERAS} from './webcam.mjs';
import {score} from './score.mjs';
// GitHub's computers have no IPv6, and Node gives up on a connection after 250 ms when a site has several addresses. From America to a small Swiss server that is too short, so: IPv4 only, with the normal patience.
dns.setDefaultResultOrder('ipv4first');net.setDefaultAutoSelectFamily(false);
const HERE=path.dirname(fileURLToPath(import.meta.url)),OUT=path.resolve(process.argv[2]||'data'),MIN=60e3,H=3600e3,NOW=Date.now();
const AGENT=`swiss-wind-live (${process.env.GITHUB_REPOSITORY||'self-hosted'})`,{MS,HF}=JSON.parse(await readFile(path.join(HERE,'stations.json'),'utf8'));
const load=async f=>{try{return JSON.parse(await readFile(path.join(OUT,f+'.json'),'utf8'))}catch{return null}},save=(f,o)=>writeFile(path.join(OUT,f+'.json'),JSON.stringify(o));
const problems={}; // address -> why nothing usable came back; saved, so that gaps can be explained
const why=e=>[e?.name,e?.cause?.code||e?.code,e?.cause?.message||e?.message].filter(Boolean).join(' ').slice(0,200);
async function text(u){const r=await fetch(u,{headers:{'user-agent':AGENT},signal:AbortSignal.timeout(30e3)});if(!r.ok)throw{status:r.status,message:'HTTP '+r.status};
  const b=Buffer.from(await r.arrayBuffer()),t=b.toString('utf8');return t.includes('\ufffd')&&!/utf-?8/i.test(r.headers.get('content-type')||'')?b.toString('latin1'):t}
/* one retry after a pause, except when a site says no; never more than two requests at a time to the same small site */
const lanes=new Map(),lane=(u,run)=>{const h=new URL(u).hostname.split('.').slice(-2).join('.'),L=lanes.get(h)||lanes.set(h,[Promise.resolve(),Promise.resolve()]).get(h),k=(L.n=(L.n||0)+1)%2;return L[k]=L[k].then(run,run)};
const get=async urls=>{const out={};await Promise.all(urls.map(u=>lane(u,async()=>{for(let k=0;k<2;k++)try{const t0=Date.now();out[u]=await text(u);if(/meteobase/.test(u))console.log('answer:',u,Date.now()-t0,'ms');delete problems[u];return}catch(e){problems[u]=why(e);if(k||(e?.status>=400&&e.status<500))return;await new Promise(f=>setTimeout(f,3000))}})));
  return out};
const src=globalThis.windSources({get,MS,HF,often:true}),{st,rec,jobs}=src,r1=v=>v==null?null:Math.round(v*10)/10,row=p=>[p.t,r1(p.avg),r1(p.max),p.dir==null?null:Math.round(p.dir)];
/* TEMP */
{const O={origin:'https://flakashaka.github.io'};
try{for(const h of ['https://twann.meteobase.ch/','https://wsa-ipsach.meteobase.ch/']){const t=await(await fetch(h)).text(),u=/src="([^"]*dataparser[^"]*)"/.exec(t)?.[1],r=await fetch(u,{headers:{referer:h}}),s=await r.text(),k=/jdata\.php\?k=(w[0-9a-f]+)/.exec(s)?.[1];console.log('DIAG',h,u,r.status,k);
 for(const b of [h,'https://www.meteobase.ch/','https://www.meteobase.ch/versions/v73/']){const q=await fetch(b+'jdata.php?k='+k,{headers:{referer:h,...O}}),x=await q.text();console.log('DIAG jdata',b,q.status,q.url,'cors',q.headers.get('access-control-allow-origin'),x.length,x.slice(0,260),'...',x.slice(-160))}}}catch(e){console.log('DIAG',e)}
for(const[i,c]of Object.entries(src.CLUB)){if(/meteobase|webcam|jpg|ecowitt|thunerw/.test(c[5]))continue;try{const q=await fetch(c[5],{headers:O});console.log('DIAG cors',i,q.status,q.headers.get('access-control-allow-origin'),q.headers.get('last-modified'))}catch(e){console.log('DIAG',i,e.message)}}
for(const u of ['https://holfuy.com/en/weather/1020','https://api.datalakes-eawag.ch/files/recent/459','https://api.holfuy.com/?s=all','https://www.horus.ch/energie-solaire/meteo/','https://api.thingspeak.com/channels/3606506/feeds.json?minutes=60','https://www.oasi.ti.ch/web/rest/','https://tecdottir.metaodi.ch/measurements/mythenquai?limit=1','https://api.opensensemap.org/boxes/x'])try{const q=await fetch(u,{headers:O});console.log('DIAG cors',u,q.status,q.headers.get('access-control-allow-origin'))}catch(e){console.log('DIAG',u,e.message)}}

await mkdir(OUT,{recursive:true});
for(const[k,a]of Object.entries(await load('history')||{}))rec.set(k,a.map(([t,avg,max,dir])=>({t,avg,max,dir})));
for(const[k,read]of[['thalwil',b=>readWebcam(b,368)],['cham',b=>readWebcam(b,8)],['agno',CAMERAS.agno],['gunten',CAMERAS.gunten],['hilterfingen',CAMERAS.hilterfingen]])jobs.push({label:'Webcam '+src.CLUB[k][0].split(/[ ,]/)[0],run:async()=>{
  const r=await fetch(src.CLUB[k][5],{headers:{'user-agent':AGENT},signal:AbortSignal.timeout(20e3)});if(!r.ok)throw{code:'empty'};const b=Buffer.from(await r.arrayBuffer());if(b.length>3e6)throw{code:'webcam_changed'};const o=read(b);if(o&&o.t<Date.now()+10*MIN)src.putClub(k,o)}});
const fails=new Set(),go=j=>j.run().catch(e=>{fails.add(j.label);console.warn('no answer:',j.label,e?.code||String(e).slice(0,120))}),first=jobs.filter(j=>j.label==='winds.mobi');
await Promise.all(first.map(go));await Promise.all(jobs.filter(j=>!first.includes(j)).map(go)); // winds.mobi first: it knows which stations share their past
const live=[...st.values()].filter(s=>NOW-s.t<3*H);console.log('stations:',live.length);
if(!live.length){console.error('No source answered.');process.exit(1)}
await save('problems',{at:Date.now(),problems});for(const u in problems)console.warn('no answer:',u,problems[u]);
await save('live',{at:Date.now(),fails:[...fails],stations:live});
const cut=(a,h)=>a.filter(p=>p.t>NOW-h*H);
await save('history',Object.fromEntries([...rec].map(([k,a])=>[k,cut(a,168).map(row)]).filter(x=>x[1].length)));
await save('own',Object.fromEntries([...rec].map(([k,a])=>[k,cut(a,48).map(row)]).filter(x=>x[1].length)));
/* the last day of the other stations */
const day=await load('day')||{};for(const k in day)if(!(day[k]=day[k].filter(p=>p[0]>NOW-24*H)).length)delete day[k];
for(const s of live){if(rec.has(s.id)||s.avg==null)continue;const a=day[s.id]??=[];if(!a.length||a[a.length-1][0]<s.t)a.push(row(s))}await save('day',day);
/* Swiss model, in case a browser cannot load it itself */
const model=async(f,every,run)=>{const o=await load(f+'-at'),n=Object.keys(src.LEARN).length;if(o&&o.n===n&&NOW-o.at<every)return;try{const v=await run();v.at=NOW;await save(f,v);await save(f+'-at',{at:NOW,n})}catch(e){console.warn('Swiss model:',f,e?.code||String(e).slice(0,120))}};
await model('outlook',55*MIN,()=>src.outlook());await model('surface',170*MIN,()=>src.surface());
/* how good the forecast is */
try{const got=new Map();await score({here:HERE,load,save,src,now:NOW,outlook:await load('outlook'),rows:id=>{if(got.has(id))return got.get(id);const m=new Map((day[id]||[]).map(([t,avg,max])=>[t,{t,avg,max}]));for(const p of rec.get(id)||[])m.set(p.t,p);const s=st.get(id);if(s)m.set(s.t,s);const a=[...m.values()].filter(p=>p.avg!=null&&p.t>NOW-26*H).sort((x,y)=>x.t-y.t);got.set(id,a);return a},past:async(id,h=24)=>(await src.pull(id,h)).rows,back:L=>src.outlook(L,8)})}catch(e){console.warn('forecast check:',e)}
/* keeps every reading of the lake stations that share no past themselves, one file per month, for later learning */
const GEO=JSON.parse(await readFile(path.join(HERE,'site','geo.json'),'utf8')),KX=76.2,KZ=111.2;
const lake=s=>{const x=s.lon*KX,z=s.lat*KZ;return GEO.lk.some(([,h,i])=>{if(s.alt!=null&&Math.abs(s.alt-h)>100)return false;let near=1e9,inside=false;
  for(const r of GEO.lakes[i])for(let a=0,b=r.length-1;a<r.length;b=a++){const ax=r[b][0]*KX,az=r[b][1]*KZ,bx=r[a][0]*KX,bz=r[a][1]*KZ,dx=bx-ax,dz=bz-az,t=Math.max(0,Math.min(1,((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz||1)));near=Math.min(near,Math.hypot(x-ax-t*dx,z-az-t*dz));if((az>z)!==(bz>z)&&x<(bx-ax)*(z-az)/(bz-az)+ax)inside=!inside}
  return inside||near<=1.5})};
await mkdir(path.join(OUT,'stations'),{recursive:true});let n=0;const files={},L=live.filter(s=>src.LEARN[s.id]?!/^meteoswiss/.test(s.id):!/^(meteoswiss|agro|oasi|zh|eawag|osm|arpa)-/.test(s.id)&&lake(s));
for(const s of L){const t=new Date(s.t).toISOString(),f=path.join(OUT,'stations',t.slice(0,7)+'.csv');if(files[f]==null)try{files[f]=await readFile(f,'utf8')}catch{files[f]='time_utc,station,mean_kmh,gust_kmh,direction_deg\n'}
  if(files[f].includes(`${t},${s.id},`))continue;const v=x=>x==null?'':r1(x);files[f]+=`${t},${s.id},${v(s.avg)},${v(s.max)},${v(s.dir)}\n`;n++}
for(const f in files)await writeFile(f,files[f]);
console.log('lake stations:',L.length,'new readings kept for learning:',n);
