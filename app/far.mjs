// The days after the Swiss models: world models for every place, about every six hours (Open-Meteo.com, CC BY 4.0).
// far_fit.json says which model fitted best at each station in 2026, 5 to 7 days ahead, and how the models and the usual daily pattern are mixed there.
import {readFile} from 'node:fs/promises';import path from 'node:path';import {FAR} from './further.mjs';
const H=3600e3,r1=(v,n=10)=>v==null||v!==v?null:Math.round(v*n)/n;
export async function far({get,learn,now,here}){
  const fit=JSON.parse(await readFile(path.join(here,'far_fit.json'),'utf8')),L=Object.values(learn),own=L.filter(x=>fit.s[x[3]]),best=Object.entries(fit.all).sort((a,b)=>b[1]-a[1])[0][0];
  const load=async(m,A,V)=>{const o={};for(let i=0;i<A.length;i+=50){const a=A.slice(i,i+50),u=`https://api.open-meteo.com/v1/forecast?latitude=${a.map(x=>x[1]).join(',')}&longitude=${a.map(x=>x[2]).join(',')}&hourly=${V.join(',')}&models=${FAR[m]}&past_days=1&forecast_days=9&timeformat=unixtime`,t=(await get([u]))[u];if(!t)continue;const j=JSON.parse(t);(Array.isArray(j)?j:[j]).forEach((x,q)=>o[a[q][3]]=x.hourly)}return o};
  const W='wind_speed_10m',D='wind_direction_10m',all=await load('ifs',L,[W,D,'wind_gusts_10m','temperature_2m','cloud_cover','precipitation','shortwave_radiation']),M={ifs:all};
  for(const m of fit.models)if(m!=='ifs')M[m]=await load(m,m===best?L:own,[W,D]);
  const t0=Math.floor(now/H)+90,n=7.5*24-90,tn=Math.floor(now/H)-7,o={v:1,at:now,t0,n,tn,all:best,s:{}};
  const val=(m,k,c,T)=>{const h=M[m]?.[k];if(!h)return NaN;const v=h[c]?.[T-h.time[0]/3600];return v==null?NaN:v};
  for(const x of L){const k=x[3],f=fit.s[k],m=[f?.one,best,'ifs'].find(q=>q&&M[q]?.[k]&&val(q,k,W,t0+n-1)===val(q,k,W,t0+n-1));if(!m)continue;const e={m,ws:[],u:[],v:[],gu:[],t:[],cc:[],pr:[],sw:[]},mix=f?.ok?{ml:[],lo:[],hi:[],p:[]}:null;
    for(let i=0;i<n;i++){const T=t0+i,ws=val(m,k,W,T),d=val(m,k,D,T)*Math.PI/180;e.ws.push(r1(ws));e.u.push(r1(-ws*Math.sin(d)));e.v.push(r1(-ws*Math.cos(d)));for(const[c,q]of[['gu','wind_gusts_10m'],['t','temperature_2m'],['cc','cloud_cover'],['pr','precipitation'],['sw','shortwave_radiation']])e[c].push(r1(val('ifs',k,q,T),c==='cc'||c==='sw'?1:10));
      if(mix){const g=f.d[Math.max(5,Math.min(7,Math.floor((T*H-now)/H/24)))],X=fit.models.map(q=>val(q,k,W,T)),ok=X.filter(v=>v===v),av=ok.reduce((a,b)=>a+b,0)/ok.length,hh=T%24,dd=T/24-Date.UTC(new Date(T*H).getUTCFullYear(),0,1)/864e5,a=2*Math.PI*hh/24,b=2*Math.PI*dd/365,s=[1,Math.sin(b),Math.cos(b)],C=[1,Math.sin(a),Math.cos(a),Math.sin(2*a),Math.cos(2*a)].flatMap(p=>s.map(q=>p*q));
        let z=g.w[X.length]*((C.reduce((q,v,j)=>q+v*g.b[j],0)-g.cm)/g.cs);X.forEach((v,j)=>z+=g.w[j]*(((v===v?v:av)-g.mu[j])/g.sd[j]));const y=ok.length>=3?Math.max(0,g.ym+g.ys*z):NaN,Q=g.q;let j=0;while(j<Q.length-2&&y>Q[j+1][0])j++;const w=Math.max(0,Math.min(1,(y-Q[j][0])/(Q[j+1][0]-Q[j][0]||1))),at=c=>Q[j][c]*(1-w)+Q[j+1][c]*w;
        mix.ml.push(r1(y));mix.lo.push(r1(Math.min(y,at(1))));mix.hi.push(r1(Math.max(y,at(2))));mix.p.push(r1(at(3),1000))}}
    if(mix?.ml.some(v=>v!=null))Object.assign(e,mix);e.f=f?{one:f.match1,m:f.m,strong:f.strong}:null;o.s[k]=e}
  /* for the comparison with the Swiss model and ours: the same model for the hours before that (w, from tn), and what it had said one day before (y, from tn) */
  const by={};for(const x of L){const e=o.s[x[3]];if(e){e.w=Array.from({length:t0-tn},(_,i)=>r1(val(e.m,x[3],W,tn+i)));(by[e.m]??=[]).push(x)}}
  for(const[m,A]of Object.entries(by))for(let i=0;i<A.length;i+=50){const a=A.slice(i,i+50),u=`https://previous-runs-api.open-meteo.com/v1/forecast?latitude=${a.map(x=>x[1]).join(',')}&longitude=${a.map(x=>x[2]).join(',')}&hourly=${W}_previous_day1&models=${FAR[m]}&past_days=1&forecast_days=2&timeformat=unixtime`;
    try{const t=(await get([u]))[u];if(!t)continue;const j=JSON.parse(t);(Array.isArray(j)?j:[j]).forEach((x,q)=>{const h=x.hourly;o.s[a[q][3]].y=Array.from({length:24},(_,i)=>r1(h[W+'_previous_day1']?.[tn+i-h.time[0]/3600]))})}catch(e){console.warn('one day before:',m,e?.code||e?.message||e)}}
  return o}
