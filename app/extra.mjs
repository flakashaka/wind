// Forecast values that the station models need besides the Swiss model at the station: mountains, inner valleys and places abroad (Swiss 2 km model), and the wind of other weather models. All from Open-Meteo.
const H=3600e3,API='https://api.open-meteo.com/v1/forecast?';
export const PT={"nap":[47.005,7.94,1404],"gue":[46.652,8.616,2286],"pio":[46.515,8.688,990],"otl":[46.172,8.787,367],"mag":[46.16,8.934,203],"cov":[46.418,9.821,3294],"jun":[46.548,7.985,3571],"mtr":[46.41,8.925,2171],"dol":[46.425,6.099,1670],"gsb":[45.869,7.171,2472],"sio":[46.219,7.33,482],"vis":[46.303,7.843,639],"chu":[46.871,9.531,556],"gla":[47.035,9.067,517],"mer":[46.732,8.169,589],"int":[46.672,7.87,578],"sam":[46.526,9.879,1709],"vio":[46.353,9.628,1089],"fah":[47.424,6.941,596],"cdf":[47.083,6.792,1017],"pay":[46.812,6.942,490],"ber":[46.991,7.464,553],"aig":[46.327,6.924,381],"tit":[46.771,8.426,3045],"bes":[47.25,6.02,250],"mil":[45.45,9.2,110],"bzo":[46.5,11.35,250],"ibk":[47.26,11.39,575],"muc":[48.14,11.57,520],"gen":[44.41,8.93,20],"stg":[48.75,9.2,300],"lyo":[45.72,5.0,200],"dom":[46.12,8.29,280]};
export const EC=[[46.25,6.25],[47,7],[47,8.5],[47.25,8.75],[47.75,9],[46,9],[46.5,9.75],[46.75,8]];
const UP=[[46.9,8.5],[47.25,6.9],[46,9],[47.5,9.5],[46.2,6.5]];
const cut=(a,n)=>{const o=[];for(let i=0;i<a.length;i+=n)o.push(a.slice(i,i+n));return o},r2=v=>v==null||v!==v?null:Math.round(v*100)/100;
export async function extra({get,learn,own,now,upper}){
  const L=Object.entries(learn).filter(([id])=>!id.startsWith('spot-')).map(x=>x[1]),W='wind_speed_10m,wind_direction_10m',
    url=(a,m,v,d=6)=>`${API}latitude=${a.map(p=>p[0]).join(',')}&longitude=${a.map(p=>p[1]).join(',')}&hourly=${v}&models=${m}&past_days=1&forecast_days=${d}&timeformat=unixtime`;
  const jobs=[],add=(name,keys,pts,m,v,d)=>cut(pts.map((p,i)=>[p,keys[i]]),45).forEach(c=>jobs.push({name,keys:c.map(x=>x[1]),u:url(c.map(x=>x[0]),m,v,d)}));
  const P=Object.keys(PT),O=L.filter(x=>own.includes(x[3])),ll=x=>[x[1],x[2]];
  add('ch',P,P.map(k=>PT[k]),'meteoswiss_icon_ch2',W+',temperature_2m,pressure_msl');
  add('st',O.map(x=>x[3]),O.map(ll),'meteoswiss_icon_ch2','cape,convective_inhibition,dew_point_2m,direct_radiation');
  add('eu',L.map(x=>x[3]),L.map(ll),'icon_eu',W+',wind_gusts_10m');
  add('d2',L.map(x=>x[3]),L.map(ll),'icon_d2',W+',wind_gusts_10m',3);
  for(const[n,m]of[['ec','ecmwf_ifs025'],['ai','ecmwf_aifs025_single'],['gf','gfs_global']])add(n,EC.map((_,i)=>i),EC,m,W+(n==='gf'?'':',pressure_msl'));
  if(upper){const q=['temperature','wind_speed','wind_direction','geopotential_height'].flatMap(v=>[850,700,500].map(l=>`${v}_${l}hPa`)).join(',');add('up',UP.map((_,i)=>i),UP,'icon_eu',q+',relative_humidity_700hPa');add('ground',O.map(x=>x[3]),O.map(ll),'ecmwf_ifs','snow_depth,soil_moisture_0_to_7cm')}
  const R=await get(jobs.map(j=>j.u)),X={at:now};
  for(const j of jobs){let q;try{q=JSON.parse(R[j.u])}catch{continue}q=Array.isArray(q)?q:[q];if(q.length!==j.keys.length)continue;
    q.forEach((z,i)=>{const h=z.hourly,t0=h.time[0]*1000/H,o={t0},uv=f=>h.wind_speed_10m.map((v,k)=>v==null||h.wind_direction_10m[k]==null?null:r2(-v*f(h.wind_direction_10m[k]*Math.PI/180)));
      if(j.name==='up'||j.name==='ground'){for(const c in h)if(c!=='time')o[c]=h[c].filter((_,k)=>k>=24&&k%3===0);o.t0=t0+24;o.step=3}
      else{if(h.wind_speed_10m){o.w=h.wind_speed_10m;o.u=uv(Math.sin);o.v=uv(Math.cos)}if(h.wind_gusts_10m)o.g=h.wind_gusts_10m;if(h.temperature_2m)o.t=h.temperature_2m;if(h.pressure_msl)o.p=h.pressure_msl;
        if(h.cape){o.cape=h.cape;o.cin=h.convective_inhibition;o.dew=h.dew_point_2m;o.sun=h.direct_radiation}}
      (X[j.name]??={})[j.keys[i]]=o})}
  for(const n of['ch','st','eu','d2','ec','ai','gf'])if(!X[n]||Object.keys(X[n]).length<(n==='ch'?P.length:n==='st'?O.length:n==='eu'||n==='d2'?L.length:EC.length))throw{message:'missing: '+n};
  return X}
