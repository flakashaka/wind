// Collects the wind readings of all stations once and saves them as small files. GitHub runs this every few minutes.
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import './site/sources.js';
import {readWebcam,CAMERAS} from './webcam.mjs';
const HERE=path.dirname(fileURLToPath(import.meta.url)),OUT=path.resolve(process.argv[2]||'data'),MIN=60e3,H=3600e3,NOW=Date.now();
const AGENT=`swiss-wind-live (${process.env.GITHUB_REPOSITORY||'self-hosted'})`,{MS,HF}=JSON.parse(await readFile(path.join(HERE,'stations.json'),'utf8'));
const load=async f=>{try{return JSON.parse(await readFile(path.join(OUT,f+'.json'),'utf8'))}catch{return null}},save=(f,o)=>writeFile(path.join(OUT,f+'.json'),JSON.stringify(o));
const problems={}; // address -> why nothing usable came back; saved, so that gaps can be explained
const why=e=>[e?.name,e?.cause?.code||e?.code,e?.cause?.message||e?.message].filter(Boolean).join(' ').slice(0,200);
async function text(u){const r=await fetch(u,{headers:{'user-agent':AGENT},signal:AbortSignal.timeout(30e3)});if(!r.ok)throw{status:r.status,message:'HTTP '+r.status};
  const b=Buffer.from(await r.arrayBuffer()),t=b.toString('utf8');return t.includes('\ufffd')&&!/utf-?8/i.test(r.headers.get('content-type')||'')?b.toString('latin1'):t}
/* one retry after a pause, except when a site says no; never more than two requests at a time to the same small site */
const lanes=new Map(),lane=(u,run)=>{const h=new URL(u).hostname.split('.').slice(-2).join('.'),L=lanes.get(h)||lanes.set(h,[Promise.resolve(),Promise.resolve()]).get(h),k=(L.n=(L.n||0)+1)%2;return L[k]=L[k].then(run,run)};
const get=async urls=>{const out={};await Promise.all(urls.map(u=>lane(u,async()=>{for(let k=0;k<2;k++)try{out[u]=await text(u);delete problems[u];return}catch(e){problems[u]=why(e);if(k||(e?.status>=400&&e.status<500))return;await new Promise(f=>setTimeout(f,3000))}})));
  return out};
const src=globalThis.windSources({get,MS,HF,often:true}),{st,rec,jobs}=src,r1=v=>v==null?null:Math.round(v*10)/10,row=p=>[p.t,r1(p.avg),r1(p.max),p.dir==null?null:Math.round(p.dir)];
await mkdir(OUT,{recursive:true});
for(const[k,a]of Object.entries(await load('history')||{}))rec.set(k,a.map(([t,avg,max,dir])=>({t,avg,max,dir})));
for(const[k,read]of[['thalwil',b=>readWebcam(b,368)],['cham',b=>readWebcam(b,8)],['agno',CAMERAS.agno],['gunten',CAMERAS.gunten],['hilterfingen',CAMERAS.hilterfingen]])jobs.push({label:'Webcam '+src.CLUB[k][0].split(/[ ,]/)[0],run:async()=>{
  const r=await fetch(src.CLUB[k][5],{headers:{'user-agent':AGENT},signal:AbortSignal.timeout(20e3)});if(!r.ok)throw{code:'empty'};const b=Buffer.from(await r.arrayBuffer());if(b.length>3e6)throw{code:'webcam_changed'};const o=read(b);if(o&&o.t<Date.now()+10*MIN)src.putClub(k,o)}});
const fails=new Set(),go=j=>j.run().catch(e=>{fails.add(j.label);console.warn('no answer:',j.label,e?.code||String(e).slice(0,120))}),first=jobs.filter(j=>j.label==='winds.mobi');
await Promise.all(first.map(go));await Promise.all(jobs.filter(j=>!first.includes(j)).map(go)); // winds.mobi first: it knows which stations share their past
const live=[...st.values()].filter(s=>NOW-s.t<3*H);console.log('stations:',live.length);
if(!live.length){console.error('No source answered.');process.exit(1)}
await save('live',{at:Date.now(),fails:[...fails],stations:live});
const cut=(a,h)=>a.filter(p=>p.t>NOW-h*H);
await save('history',Object.fromEntries([...rec].map(([k,a])=>[k,cut(a,168).map(row)]).filter(x=>x[1].length)));
await save('own',Object.fromEntries([...rec].map(([k,a])=>[k,cut(a,48).map(row)]).filter(x=>x[1].length)));
/* the last day of the other stations */
const day=await load('day')||{};for(const k in day)if(!(day[k]=day[k].filter(p=>p[0]>NOW-24*H)).length)delete day[k];
for(const s of live){if(rec.has(s.id)||s.avg==null)continue;const a=day[s.id]??=[];if(!a.length||a[a.length-1][0]<s.t)a.push(row(s))}await save('day',day);
/* Swiss model, in case a browser cannot load it itself */
const model=async(f,every,run)=>{const o=await load(f+'-at');if(o&&NOW-o.at<every)return;try{const v=await run();await save(f,v);await save(f+'-at',{at:NOW})}catch(e){console.warn('Swiss model:',f,e?.code||String(e).slice(0,120))}};
await model('outlook',55*MIN,()=>src.outlook());await model('surface',170*MIN,()=>src.surface());
/* keeps every reading of the places with a corrected forecast that share no past, one file per month, for later learning */
/* a site that answered, but whose text could not be read */
for(const[k,c]of Object.entries(src.CLUB))if(!st.has('club-'+k)&&!/\.jpg$|ecowitt/.test(c[5])&&!problems[c[5]])try{problems[c[5]]='no value in the answer: '+(await text(c[5])).replace(/<(script|style)[\s\S]*?<\/\1>/gi,' ').replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').slice(0,700)}catch(e){problems[c[5]]=why(e)}
await save('problems',{at:Date.now(),problems});for(const[u,w]of Object.entries(problems))console.warn(u.slice(0,90),'|',w.slice(0,160));
await mkdir(path.join(OUT,'stations'),{recursive:true});let n=0;
for(const id of Object.keys(src.LEARN)){const s=st.get(id);if(/^meteoswiss/.test(id)||!s||NOW-s.t>2*H)continue;const t=new Date(s.t).toISOString(),f=path.join(OUT,'stations',t.slice(0,7)+'.csv');let old='';try{old=await readFile(f,'utf8')}catch{}
  if(old.includes(`${t},${id},`))continue;const v=x=>x==null?'':r1(x);await writeFile(f,(old||'time_utc,station,mean_kmh,gust_kmh,direction_deg\n')+`${t},${id},${v(s.avg)},${v(s.max)},${v(s.dir)}\n`);n++}
console.log('new readings kept for learning:',n);
