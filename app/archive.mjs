// Keeps every reading and one full forecast per day for good, for training in later years. A finished day goes to the folder "seal"; the workflow compresses it and adds it to the branch "archive", which only grows.
import {readFile,writeFile,mkdir,readdir,rename,rm} from 'node:fs/promises';
import path from 'node:path';
const H=3600e3,DAY=24*H,r1=v=>v==null||v!==v?'':Math.round(v*10)/10,day=t=>new Date(t).toISOString().slice(0,10);
const ls=async d=>{try{return await readdir(d)}catch{return[]}},rd=async f=>{try{return await readFile(f,'utf8')}catch{return null}};
/* rows: Map station -> [{t,avg,max,dir}]; info: stations with name and place; snap: function that gives the forecast of today; HEAD is the first line of every day */
export const HEAD='time_utc,station,mean_kmh,gust_kmh,direction_deg\n';
export async function keepAll({OUT,now,rows,info,snap}){
  const log=path.join(OUT,'log'),seal=path.join(OUT,'seal'),st=JSON.parse(await rd(path.join(OUT,'kept.json'))||'{"to":"","snap":"","known":{}}'),first=!(await ls(log)).length&&!st.to;await mkdir(log,{recursive:true});
  const days={},open=async d=>{if(days[d])return days[d];const t=await rd(path.join(log,d+'.csv'))||HEAD,s=new Set();for(const l of t.split('\n').slice(1))if(l)s.add(l.split(',',2).join());return days[d]={add:[],s,neu:t===HEAD}};
  const put=async(id,t,a,g,d)=>{if(a==null||a!==a||t>now+H||t<now-9*DAY)return 0;const q=day(t);if(st.to&&q<=st.to)return 0;const f=await open(q),z=new Date(t).toISOString().slice(0,16)+'Z',k=z+','+id;if(f.s.has(k))return 0;f.s.add(k);f.add.push(`${k},${r1(a)},${r1(g)},${d==null||d===''?'':Math.round(d)}\n`);return 1};
  let n=0;
  if(first)for(const f of await ls(path.join(OUT,'stations')))for(const l of(await rd(path.join(OUT,'stations',f))).split('\n').slice(1)){const[t,id,a,g,d]=l.split(',');if(id&&a!=='')n+=await put(id,Date.parse(t),+a,g===''?null:+g,d===''?null:+d)}
  for(const[id,R]of rows)if(!/^meteoswiss-/.test(id))for(const p of R)n+=await put(id,p.t,p.avg,p.max,p.dir);
  for(const d in days)if(days[d].add.length){const f=path.join(log,d+'.csv');await writeFile(f,(days[d].neu?HEAD:await rd(f)||HEAD)+days[d].add.join(''))}
  const today=day(now);for(const s of info){const k=st.known[s.id];st.known[s.id]=[s.name,s.net,s.lat,s.lon,s.alt??'',k?.[5]||today,today]}
  /* a day is finished 26 hours after its end; until then late readings are still added */
  let sealed=0;for(const f of(await ls(log)).sort()){const d=f.slice(0,10);if(Date.parse(d)+DAY+26*H>now)continue;const to=path.join(seal,'measurements',d.slice(0,4));await mkdir(to,{recursive:true});await rename(path.join(log,f),path.join(to,f));if(d>st.to)st.to=d;sealed++}
  if(sealed||first){await mkdir(seal,{recursive:true});await writeFile(path.join(seal,'stations.csv'),'station,name,network,lat,lon,height_m,first_seen,last_seen\n'+Object.entries(st.known).sort().map(([id,a])=>[id,`"${String(a[0]).replace(/"/g,"'")}"`,...a.slice(1)].join()).join('\n')+'\n')}
  /* the whole forecast once a day, as the page had it: without it, a later model could not learn */
  if(st.snap!==today&&new Date(now).getUTCHours()>=5){const s=await snap();if(s){const to=path.join(seal,'forecasts',today.slice(0,4));await mkdir(to,{recursive:true});await writeFile(path.join(to,today+'.json'),JSON.stringify(s));st.snap=today}}
  /* finished months of the smaller files; the readings of the lake stations are in the daily files too */
  const month=today.slice(0,7);for(const[dir,name]of[['forecasts','comparison'],['upper','upper-air']])for(const f of await ls(path.join(OUT,dir)))if(f.slice(0,7)<month&&new Date(now).getUTCDate()>5){const to=path.join(seal,name);await mkdir(to,{recursive:true});await rename(path.join(OUT,dir,f),path.join(to,f))}
  const old=day(now-120*DAY).slice(0,7);for(const f of await ls(path.join(OUT,'stations')))if(f.slice(0,7)<old&&st.to>f.slice(0,7)+'-31')await rm(path.join(OUT,'stations',f));
  await writeFile(path.join(OUT,'kept.json'),JSON.stringify(st));console.log('archive: new readings',n,'finished days',sealed,'kept up to',st.to||'(nothing finished yet)')}
