// Collects the wind readings of all stations once and saves them as small files. GitHub runs this every few minutes.
import {readFile,writeFile,mkdir,appendFile,rm} from 'node:fs/promises';
import path from 'node:path';
import net from 'node:net';
import dns from 'node:dns';
import {fileURLToPath} from 'node:url';
import './site/sources.js';
import {readWebcam,CAMERAS} from './webcam.mjs';
import {score} from './score.mjs';
import {extra} from './extra.mjs';
import {keepAll} from './archive.mjs';
import {far} from './far.mjs';
import {press} from './press.mjs';
// GitHub's computers have no IPv6, and Node gives up on a connection after 250 ms when a site has several addresses. From America to a small Swiss server that is too short, so: IPv4 only, with the normal patience.
dns.setDefaultResultOrder('ipv4first');net.setDefaultAutoSelectFamily(false);
const HERE=path.dirname(fileURLToPath(import.meta.url)),OUT=path.resolve(process.argv[2]||'data'),MIN=60e3,H=3600e3,NOW=Date.now();
const AGENT=`swiss-wind-live (${process.env.GITHUB_REPOSITORY||'self-hosted'})`,{MS,HF}=JSON.parse(await readFile(path.join(HERE,'stations.json'),'utf8'));
const load=async f=>{try{return JSON.parse(await readFile(path.join(OUT,f+'.json'),'utf8'))}catch{return null}},save=async(f,o)=>{if(f.includes('/'))await mkdir(path.dirname(path.join(OUT,f)),{recursive:true});await writeFile(path.join(OUT,f+'.json'),JSON.stringify(o))};
const problems={}; // address -> why nothing usable came back; saved, so that gaps can be explained
const why=e=>[e?.name,e?.cause?.code||e?.code,e?.cause?.message||e?.message].filter(Boolean).join(' ').slice(0,200);
async function text(u){const r=await fetch(u,{headers:{'user-agent':AGENT},signal:AbortSignal.timeout(30e3)});if(!r.ok)throw{status:r.status,message:'HTTP '+r.status};
  const b=Buffer.from(await r.arrayBuffer()),t=b.toString('utf8');return t.includes('\ufffd')&&!/utf-?8/i.test(r.headers.get('content-type')||'')?b.toString('latin1'):t}
/* one retry after a pause, except when a site says no; never more than two requests at a time to the same small site */
const lanes=new Map(),lane=(u,run)=>{const h=new URL(u).hostname.split('.').slice(-2).join('.'),L=lanes.get(h)||lanes.set(h,[Promise.resolve(),Promise.resolve()]).get(h),k=(L.n=(L.n||0)+1)%2;return L[k]=L[k].then(run,run)};
const get=async urls=>{const out={};await Promise.all(urls.map(u=>lane(u,async()=>{for(let k=0;k<2;k++)try{const t0=Date.now();out[u]=await text(u);if(/meteobase/.test(u))console.log('answer:',u,Date.now()-t0,'ms');delete problems[u];return}catch(e){problems[u]=why(e);if(k||(e?.status>=400&&e.status<500))return;await new Promise(f=>setTimeout(f,3000))}})));
  return out};
const src=globalThis.windSources({get,MS,HF,often:true}),{st,rec,jobs}=src,r1=v=>v==null?null:Math.round(v*10)/10,row=p=>[p.t,r1(p.avg),r1(p.max),p.dir==null?null:Math.round(p.dir)];
await mkdir(OUT,{recursive:true});
for(const[k,a]of Object.entries(await load('history')||{}))rec.set(k,a.map(([t,avg,max,dir])=>({t,avg,max,dir})));
for(const[k,read]of[['thalwil',b=>readWebcam(b,368)],['cham',b=>readWebcam(b,8)],['agno',CAMERAS.agno],['gunten',CAMERAS.gunten],['hilterfingen',CAMERAS.hilterfingen]])jobs.push({label:'Webcam '+src.CLUB[k][0].split(/[ ,]/)[0],run:async()=>{
  const r=await fetch(src.CLUB[k][5],{headers:{'user-agent':AGENT},signal:AbortSignal.timeout(20e3)});if(!r.ok)throw{code:'empty'};const b=Buffer.from(await r.arrayBuffer());if(b.length>3e6)throw{code:'webcam_changed'};const o=read(b);if(o&&o.t<Date.now()+10*MIN)src.putClub(k,o)}});
/* some pages fill in their values with a script, so they are opened in the browser that GitHub's computers already have; one after the other, at most every ten minutes */
let queue=Promise.resolve();
const opened=u=>queue=queue.catch(()=>{}).then(async()=>{const {execFile}=await import('node:child_process');let e0;
  for(const b of['google-chrome','chromium','chromium-browser'])try{return await new Promise((ok,no)=>execFile(b,['--headless=new','--disable-gpu','--no-first-run','--mute-audio','--virtual-time-budget=15000','--timeout=25000','--dump-dom',u],{timeout:45e3,maxBuffer:3e7},(e,t)=>e?no(e):ok(t)))}catch(e){e0??=e;if(e?.code!=='ENOENT')break}throw e0});
/* addresses of the pages that a page has put inside itself after loading */
const inside=u=>queue=queue.catch(()=>{}).then(async()=>{const {spawn}=await import('node:child_process'),{mkdtemp}=await import('node:fs/promises'),dir=await mkdtemp(path.join((await import('node:os')).tmpdir(),'page-'));let c;
  try{for(const b of['google-chrome','chromium','chromium-browser']){c=spawn(b,['--headless=new','--disable-gpu','--no-first-run','--mute-audio','--site-per-process','--remote-debugging-port=9333','--user-data-dir='+dir,u],{stdio:'ignore'});if(await new Promise(f=>{c.once('error',()=>f(false));c.once('spawn',()=>f(true))}))break}
    let l=[];for(let k=0;k<12;k++){await new Promise(f=>setTimeout(f,2000));const r=await fetch('http://127.0.0.1:9333/json/list').then(r=>r.json()).catch(()=>[]),n=r.filter(x=>x.type==='iframe'&&/^https?:/.test(x.url)).map(x=>x.url);if(n.length&&n.length===l.length&&k>4)break;l=n}return l}finally{c?.kill()}});
const boards=await load('boards')||{};
for(const k of['sscl','davos','ascona',...Object.keys(src.PRIV).filter(k=>src.PRIV[k][7])]){const club=!src.PRIV[k],c=club?src.CLUB[k]:src.PRIV[k],u=club?c[5]:c[8],give=o=>club?src.putClub(k,o):src.putPriv(k,o);
  jobs.push({label:c[0],run:async()=>{const b=boards[k]??={},last=rec.get((club?'club-':'priv-')+k)?.at(-1);if(NOW-(b.at||0)<9*MIN){if(last)give(last);return}
    b.at=NOW;let o=null,seen='';try{const t=await(!club&&c[9]==='plain'?text:opened)(u);{const x=src.words(t),i=x.search(/wind/i);seen=t.length+' '+[...t.matchAll(/<iframe[^>]*>/g)].map(m=>m[0].match(/src="([^"]{0,90})/)?.[1]).join(' ')+' '+x.slice(Math.max(0,i-60),Math.max(0,i-60)+260)}if(!club&&c[9]==='frame'){/* the values are on a page inside this one; its address is kept once it has worked */
        for(const v of b.inner?[b.inner]:(await inside(u)).slice(0,4)){o=src.LOCAL[c[7]](src.words(await opened(v)));if(o){b.inner=v;break}seen+=' | '+v.slice(0,120)}if(!o)delete b.inner}
      else o=club&&k!=='sscl'?src.readEcowitt(t):src.LOCAL[club?k:c[7]](src.words(t))}catch(e){problems[u]=why(e);throw{code:'empty'}}
    if(!o){problems[u]='no values on the page: '+seen.slice(0,600);throw{code:'empty'}}
    /* a board shows the time of the page; when nothing at all on it changes for two hours, the station has stopped */
    if(o.sign){if(b.sign!==o.sign){b.sign=o.sign;b.since=NOW}if(NOW-b.since>2*H){problems[u]='no change for two hours';throw{code:'stopped'}}delete o.sign}
    give(o)}})}
const fails=new Set(),go=j=>j.run().catch(e=>{fails.add(j.label);console.warn('no answer:',j.label,e?.code||String(e).slice(0,120))}),first=jobs.filter(j=>j.label==='winds.mobi');
await Promise.all(first.map(go));await Promise.all(jobs.filter(j=>!first.includes(j)).map(go)); // winds.mobi first: it knows which stations share their past
/* a page that did not answer this once: its last reading stays, with its own time, for up to 40 minutes */
let kept=0;for(const s of(await load('live'))?.stations||[])if(!st.has(s.id)&&NOW-s.t<40*MIN){st.set(s.id,s);kept++}if(kept)console.log('kept from the run before:',kept);
const live=[...st.values()].filter(s=>NOW-s.t<3*H);console.log('stations:',live.length);
if(!live.length){console.error('No source answered.');process.exit(1)}
await save('problems',{at:Date.now(),problems});await save('boards',boards);for(const u in problems)console.warn('no answer:',u,problems[u]);
await save('live',{at:Date.now(),fails:[...fails],stations:live});
try{await save('press',await press({get,old:await load('press'),now:NOW}))}catch(e){console.warn('air pressure:',e?.message||e)}
const cut=(a,h)=>a.filter(p=>p.t>NOW-h*H);
await save('history',Object.fromEntries([...rec].map(([k,a])=>[k,cut(a,168).map(row)]).filter(x=>x[1].length)));
await save('own',Object.fromEntries([...rec].map(([k,a])=>[k,cut(a,48).map(row)]).filter(x=>x[1].length)));
/* the last day of the other stations */
const day=await load('day')||{};for(const k in day)if(!(day[k]=day[k].filter(p=>p[0]>NOW-24*H)).length)delete day[k];
for(const s of live){if(rec.has(s.id)||s.avg==null)continue;const a=day[s.id]??=[];if(!a.length||a[a.length-1][0]<s.t)a.push(row(s))}
/* MeteoSwiss publishes every ten minutes, but this program sometimes runs only once an hour: the readings in between come from its files. The first holds the time since midnight UTC, the second everything up to yesterday; of that one only the end is loaded */
const ALONE=/^meteoswiss-(STK|HAI|FAH)$/,TEN=10*MIN,smnRows=t=>{const L=t.trim().split(/\r?\n/),h=L[0].split(';'),i=['fu3010z0','fu3010z1','dkl010z0'].map(k=>h.indexOf(k)),n=x=>x===''||x==null?null:+x;if(i[0]<0)return[];
  return L.slice(1).flatMap(l=>{const x=l.split(';'),d=x[1]?.match(/^(\d\d)\.(\d\d)\.(\d{4}) (\d\d):(\d\d)$/),a=n(x[i[0]]);return d&&x.length===h.length&&a!=null?[[Date.UTC(+d[3],d[2]-1,+d[1],+d[4],+d[5]),a,n(x[i[1]]),n(x[i[2]])]]:[]})};
const smnUrl=(id,f)=>{const c=id.slice(11).toLowerCase();return`https://data.geo.admin.ch/ch.meteoschweiz.ogd-smn/${c}/ogd-smn_${c}_t_${f}.csv`};
const smnEnd=async(id,days,head)=>{const r=await fetch(smnUrl(id,'recent'),{headers:{'user-agent':AGENT,'accept-encoding':'identity',range:`bytes=-${Math.round(days*144*130)}`},signal:AbortSignal.timeout(30e3)});if(r.status!==206){await r.body?.cancel();throw{message:'whole file, HTTP '+r.status}}const t=await r.text();return smnRows(head+'\n'+t.slice(t.indexOf('\n')+1))};
const holes=(a,from,to)=>{const h=new Set((a||[]).map(p=>Math.round(p[0]/TEN)));let n=0;for(let k=Math.ceil(from/TEN);k*TEN<=to;k++)n+=!h.has(k);return n},SMN=await load('smn')||{};let filled=0;
await Promise.all([...new Set([...Object.keys(src.LEARN).filter(k=>/^meteoswiss-/.test(k)),'meteoswiss-HAI','meteoswiss-FAH'])].map(async id=>{const to=st.get(id)?.t??NOW-25*MIN,mid=Math.floor(NOW/(24*H))*24*H;const m=new Map((day[id]||[]).map(p=>[p[0],p])),was=m.size,all=()=>[...m.values()].filter(p=>p[0]>NOW-24*H).sort((a,b)=>a[0]-b[0]);
  try{const alone=ALONE.test(id),pf=path.join('past',id),old=alone?await load(pf):null,q=SMN[id]??={};if(!holes(all(),NOW-23.5*H,to)&&!(alone&&(!old||NOW-(q.past||0)>12*H)))return;
    const u=smnUrl(id,'now'),t=(await get([u]))[u];if(!t)return;for(const p of smnRows(t))m.set(p[0],p);
    /* the end of yesterday, once MeteoSwiss has added it, about three hours after midnight UTC */
    let end=[];if(holes(all(),NOW-23.5*H,mid)&&NOW-(q.last||0)>3*H||alone&&(!old||NOW-(q.past||0)>12*H)){q.last=NOW;delete q.end;try{end=await smnEnd(id,alone&&!old?30:alone?3:1.2,t.split(/\r?\n/)[0]);if(alone)q.past=NOW}catch(e){q.last=NOW-2.5*H;console.warn('MeteoSwiss file:',id,why(e))}for(const p of end)if(p[0]>NOW-24*H)m.set(p[0],p)}
    day[id]=all();filled+=Math.max(0,m.size-was);
    /* these three are in no other network, so their chart of the last weeks comes from here */
    if(alone){const r=new Map((old?.r||[]).map(x=>[x[0],x]));for(const p of[...end,...m.values()])r.set(Math.round(p[0]/6e4),[Math.round(p[0]/6e4),Math.round(p[1]*10),p[2]==null?null:Math.round(p[2]*10),p[3]==null?null:Math.round(p[3])]);await mkdir(path.join(OUT,'past'),{recursive:true});await save(pf,{v:1,r:[...r.values()].filter(x=>x[0]>NOW/6e4-60*1440).sort((a,b)=>a[0]-b[0]),h:old?.h||[]})}
  }catch(e){console.warn('MeteoSwiss file:',id,why(e))}}));
console.log('MeteoSwiss readings filled in:',filled);await save('smn',SMN);await save('day',day);
/* Swiss model, in case a browser cannot load it itself */
const model=async(f,every,run)=>{const o=await load(f+'-at'),n=Object.keys(src.LEARN).length;if(o&&o.n===n&&NOW-o.at<every)return;try{const v=await run();v.at=NOW;await save(f,v);await save(f+'-at',{at:NOW,n})}catch(e){console.warn('Swiss model:',f,e?.code||String(e).slice(0,120))}};
/* values of other weather models, mountains and inner valleys for the station models; once a day also the wind high up, snow and soil, kept for later training */
const OWN=Object.keys(JSON.parse(await readFile(path.join(HERE,'models.json'),'utf8')).m).filter(k=>k!=='*'),XO=await load('extra-at'),xn=Object.keys(src.LEARN).length;
if(!(XO&&XO.n===xn&&XO.o===OWN.length&&XO.v===1&&NOW-XO.at<170*MIN))try{const dayNow=new Date(NOW).toISOString().slice(0,10),upper=XO?.up!==dayNow,X=await extra({get,learn:src.LEARN,own:OWN,now:NOW,upper});let up=XO?.up;
  if(X.up||X.ground){const f=path.join(OUT,'upper',dayNow.slice(0,7)+'.jsonl');await mkdir(path.dirname(f),{recursive:true});await appendFile(f,JSON.stringify({at:NOW,up:X.up,ground:X.ground})+'\n');delete X.up;delete X.ground;up=dayNow}
  await save('extra',X);await save('extra-at',{at:NOW,n:xn,o:OWN.length,v:1,up});console.log('other weather models: loaded',upper?'(with upper air)':'')}catch(e){console.warn('other weather models:',e?.code||e?.message||e)}
/* all loads together stay below the free limit of Open-Meteo, 10,000 places a day */
const OLO=await load('outlook');await model('outlook',55*MIN,()=>src.outlook(null,null,OLO));/* the days after the Swiss models */
if((await load('far'))?.tn==null)await rm(path.join(OUT,'far-at.json'),{force:true});
await model('far',5.5*H,async()=>{await new Promise(f=>setTimeout(f,62e3));return far({get,learn:src.LEARN,now:NOW,here:HERE})});
for(const f of['surface','surface-at'])await rm(path.join(OUT,f+'.json'),{force:true});/* the wind map now comes from field.py */
await rm(path.join(OUT,'app.json'),{force:true});
/* how good the forecast is; readings that are fetched for it are kept too */
const PULLED=new Map();
try{const got=new Map();await score({extra:await load('extra'),note:async(f,lines)=>{const p=path.join(OUT,'forecasts',f+'.csv');await mkdir(path.dirname(p),{recursive:true});let t='';try{t=await readFile(p,'utf8');if(t.includes('app_24h'))t=t.split('\n').map(l=>{const x=l.split(',');return x.length>8?[0,1,2,3,5,6,8].map(i=>x[i]).join():l}).join('\n')}catch{t='hour,station,measured,swiss_24h,ours_24h,swiss_72h,ours_72h\n'}await writeFile(p,t+lines.join(''))},here:HERE,load,save,src,now:NOW,outlook:await load('outlook'),rows:id=>{if(got.has(id))return got.get(id);const m=new Map((day[id]||[]).map(([t,avg,max])=>[t,{t,avg,max}]));for(const p of rec.get(id)||[])m.set(p.t,p);const s=st.get(id);if(s)m.set(s.t,s);const a=[...m.values()].filter(p=>p.avg!=null&&p.t>NOW-26*H).sort((x,y)=>x.t-y.t);got.set(id,a);return a},past:async(id,h=24)=>{let r=(await src.pull(id,h)).rows;if(ALONE.test(id)){const m=new Map(((await load('past/'+id))?.r||[]).map(([t,a,g,d])=>[t*6e4,{t:t*6e4,avg:a/10,max:g==null?null:g/10,dir:d}]));for(const p of r)m.set(p.t,p);r=[...m.values()].filter(p=>p.t>NOW-h*H).sort((x,y)=>x.t-y.t)}if(!/^meteoswiss-/.test(id))PULLED.set(id,r);return r},back:L=>src.outlook(L,8)})}catch(e){console.warn('forecast check:',e)}
/* keeps every reading of the lake stations that share no past themselves, one file per month, for later learning */
const GEO=JSON.parse(await readFile(path.join(HERE,'site','geo.json'),'utf8')),KX=76.2,KZ=111.2;
const lake=s=>{const x=s.lon*KX,z=s.lat*KZ;return GEO.lk.some(([,h,i])=>{if(s.alt!=null&&Math.abs(s.alt-h)>100)return false;let near=1e9,inside=false;
  for(const r of GEO.lakes[i])for(let a=0,b=r.length-1;a<r.length;b=a++){const ax=r[b][0]*KX,az=r[b][1]*KZ,bx=r[a][0]*KX,bz=r[a][1]*KZ,dx=bx-ax,dz=bz-az,t=Math.max(0,Math.min(1,((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz||1)));near=Math.min(near,Math.hypot(x-ax-t*dx,z-az-t*dz));if((az>z)!==(bz>z)&&x<(bx-ax)*(z-az)/(bz-az)+ax)inside=!inside}
  return inside||near<=1.5})};
await mkdir(path.join(OUT,'stations'),{recursive:true});let n=0;const files={},L=live.filter(s=>src.LEARN[s.id]?!/^meteoswiss/.test(s.id):!/^(meteoswiss|agro|oasi|zh|eawag|osm|arpa)-/.test(s.id)&&lake(s));
const seen={},v=x=>x==null?'':r1(x),fileOf=async t=>{const f=path.join(OUT,'stations',t.slice(0,7)+'.csv');if(files[f]==null){try{files[f]=await readFile(f,'utf8')}catch{files[f]='time_utc,station,mean_kmh,gust_kmh,direction_deg\n'}seen[f]=new Set(files[f].split('\n').map(l=>l.split(',',2).join()))}return f};
for(const[id,R]of[...L.map(s=>[s.id,[s]]),...PULLED])for(const p of R){if(p.avg==null)continue;const t=new Date(p.t).toISOString(),f=await fileOf(t);if(seen[f].has(t+','+id))continue;seen[f].add(t+','+id);files[f]+=`${t},${id},${v(p.avg)},${v(p.max)},${v(p.dir)}\n`;n++}
for(const f in files)await writeFile(f,files[f]);
/* one file per station with everything kept so far, for its chart: [minutes since 1970, mean x10, gust x10, direction]. Every reading for 60 days, after that the mean and highest gust of each hour */
try{await mkdir(path.join(OUT,'past'),{recursive:true});let made=0;const csv={};for(const s of[...L,...[...PULLED.keys()].filter(i=>!L.some(x=>x.id===i)).map(id=>({id}))]){const f=path.join(OUT,'past',s.id.replace(/[^\w-]/g,'')+'.json');let o=null;try{o=JSON.parse(await readFile(f,'utf8'))}catch{}
  if(!o){o={v:1,r:[],h:[]};for(const m of Object.keys(files)){csv[m]??=files[m].split('\n').slice(1).map(x=>x.split(','));for(const[t,i,a,g,d]of csv[m])if(i===s.id&&a!=='')o.r.push([Math.round(Date.parse(t)/6e4),Math.round(a*10),g===''?null:Math.round(g*10),d===''?null:+d])}}
  const have=new Set(o.r.map(x=>x[0])),add=(rec.get(s.id)||[]).concat(PULLED.get(s.id)||[],s.t?[s]:[]);for(const p of add){const t=Math.round(p.t/6e4);if(p.avg==null||have.has(t))continue;have.add(t);o.r.push([t,Math.round(p.avg*10),p.max==null?null:Math.round(p.max*10),p.dir==null?null:Math.round(p.dir)]);made++}
  o.r.sort((a,b)=>a[0]-b[0]);const lim=NOW/6e4-60*1440,old=o.r.filter(x=>x[0]<lim);if(old.length){const m=new Map();for(const x of old){const k=Math.floor(x[0]/60);(m.get(k)||m.set(k,[]).get(k)).push(x)}for(const[k,a]of m){const c=a.reduce((q,x)=>q+x[1],0)/a.length,g=a.map(x=>x[2]).filter(x=>x!=null),u=a.reduce((q,x)=>x[3]==null?q:[q[0]+Math.sin(x[3]*Math.PI/180)*x[1],q[1]+Math.cos(x[3]*Math.PI/180)*x[1]],[0,0]);o.h.push([k*60+30,Math.round(c),g.length?Math.max(...g):null,u[0]||u[1]?Math.round((Math.atan2(u[0],u[1])*180/Math.PI+360)%360):null])}o.r=o.r.filter(x=>x[0]>=lim)}
  await writeFile(f,JSON.stringify(o))}console.log('kept for the charts:',made)}catch(e){console.warn('charts:',why(e))}
console.log('lake stations:',L.length,'new readings kept for learning:',n);
/* everything for later training: all networks except MeteoSwiss, which keeps its own open archive */
try{const rows=new Map(live.map(s=>[s.id,[s]]));for(const M of[rec,PULLED])for(const[id,R]of M)rows.set(id,(rows.get(id)||[]).concat(R));await keepAll({OUT,now:NOW,rows,info:live,snap:async()=>{const o=await load('outlook'),x=await load('extra');return o&&x&&NOW-o.at<3*H&&NOW-x.at<5*H?{outlook:o,extra:x,forecast:await load('fc'),far:await load('far')}:null}})}catch(e){console.warn('archive:',why(e))}
