// Air pressure at sea level (QFF) measured by MeteoSwiss at four places, every 10 minutes, the last 7 days. The tab "Pressure" shows the differences between them.
const MIN=60e3,H=3600e3,STEP=10*MIN,N=7*144+1,ID=['gve','gut','lug','klo'];
const url=(k,f)=>`https://data.geo.admin.ch/ch.meteoschweiz.ogd-smn/${k}/ogd-smn_${k}_${f}.csv`;
export function rows(text,col){if(!text)return[];const L=text.split(/\r?\n/),i=L[0].split(';').indexOf(col);if(i<0)return[];
  return L.slice(1).flatMap(l=>{const x=l.split(';'),d=x[1]?.match(/(\d\d)\.(\d\d)\.(\d{4}) (\d\d):(\d\d)/),v=x[i]===''||x[i]==null?NaN:+x[i];return d&&v>900&&v<1100?[[Date.UTC(+d[3],d[2]-1,+d[1],+d[4],+d[5]),v]]:[]})}
/* old: what was saved before, so that a day without an answer leaves no hole */
export async function press({get,old,now}){
  const end=Math.floor(now/STEP)*STEP,t0=end-(N-1)*STEP,o={at:now,seed:old?.seed||0,t0,step:STEP,q:{}},put=(k,t,v)=>{const i=Math.round((t-t0)/STEP);if(i>=0&&i<N)o.q[k][i]=Math.round(v*10)/10};
  for(const k of ID){o.q[k]=Array(N).fill(null);if(old?.q?.[k])old.q[k].forEach((v,i)=>v!=null&&put(k,old.t0+i*STEP,v))}
  /* whole hours without any value: filled once from the hourly file of the past; its values are the mean of the hour before the given time */
  const holes=Math.max(...ID.map(k=>{let n=0;for(let i=0;i+6<=N;i+=6)if(o.q[k].slice(i,i+6).every(v=>v==null))n++;return n}));
  if(holes>30&&now-o.seed>6*H){const r=await get(ID.map(k=>url(k,'h_recent')));for(const k of ID)for(const[t,v]of rows(r[url(k,'h_recent')],'pp0qffh0'))if(t-H/2>t0)put(k,t-H/2,v);o.seed=now}
  const r=await get(ID.map(k=>url(k,'t_now')));let n=0;for(const k of ID)for(const[t,v]of rows(r[url(k,'t_now')],'pp0qffs0')){put(k,t,v);n++}
  if(!n&&!old)throw{message:'no pressure'};return o}
