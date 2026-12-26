// Reads the weather line that some webcams (Mobotix cameras) print into their picture.
// The letters sit on a fixed 8x8 pixel grid, so each one is compared with known shapes. No guessing: unclear letters become "?".
import {createRequire} from 'node:module';
const decode=createRequire(import.meta.url)('./vendor/jpeg-decoder.cjs');
const FONT={"W":"c6c6c6d6feeec600","i":"3000303030303000","n":"0000f8cccccccc00","d":"0c0c7ccccccc7c00","-":"000000fc00000000","D":"f8ccc6c6c6ccf800","r":"0000fcccc0c0c000",":":"0000303000303000","S":"7cc6c07c06c67c00","1":"3070303030307800","7":"fc0c0c1830303000","4":"4c4cccccfe0c0c00","°":"6090906000000000","p":"0000f8ccccccf8c0","e":"000078ccfcc07800","(":"1830606060301800","k":"c0c0c8d0e0d0c800","t":"0060f06060607000","s":"00007cc0fc0cfc00",")":"6030181818306000","0":"78ccdcfceccc7800",".":"0000000000303000","9":"78cccc7c0c0c7800","T":"fc30303030303000","m":"0000ecd6d6c6c600","C":"7cc2c0c0c0c27c00","6":"78c4c0f8cccc7800","F":"fec0c0f8c0c0c000","u":"0000cccccccc7c00","c":"000078ccc0cc7800","h":"c0c0f8cccccccc00","8":"78cccc78cccc7800","%":"00c6cc183066c600","a":"0000780c7ccc7c00","g":"00007ccccc7c0c78","R":"fcc6c6fcd8ccc600","B":"fcc6c6fcc6c6fc00","o":"000078cccccc7800","2":"788c0c183060fc00","+":"003030fc30300000","/":"060c183060c08000","N":"c6e6f6decec6c600","A":"3078ccccfccccc00","K":"c6ccd8f0d8ccc600","b":"c0c0f8ccccccf800","E":"fec0c0f8c0c0fe00","5":"fcc0f80c0c8c7800","l":"3030303030303800","x":"0000cc783078cc00","3":"788c0c380c8c7800","©":"38449aa2a29a4438","w":"0000c6c6d6d67c00","v":"0000cccccc783000","L":"c0c0c0c0c0c0fe00"};
const norm=a=>{const m=a.reduce((s,v)=>s+v,0)/64,d=Math.sqrt(a.reduce((s,v)=>s+(v-m)**2,0))||1;return a.map(v=>(v-m)/d)};
const SHAPES=Object.entries(FONT).map(([c,h])=>[c,norm([...Array(64)].map((_,i)=>parseInt(h.slice((i>>3)*2,(i>>3)*2+2),16)>>(7-i%8)&1))]);
export function readLine(img,y,white){let s='';
  for(let x=0;x+8<=img.width;x+=8){const a=[];for(let j=0;j<8;j++)for(let i=0;i<8;i++){const p=((y+j)*img.width+x+i)*4;a.push(img.data[p]*.3+img.data[p+1]*.59+img.data[p+2]*.11)}
    if(Math.max(...a)-Math.min(...a)<90){s+=' ';continue}
    const n=norm(white?a:a.map(v=>-v));let best='?',m=.72;for(const[c,f]of SHAPES){let k=0;for(let i=0;i<64;i++)k+=n[i]*f[i];if(k>m){m=k;best=c}}s+=best}
  return s}
/* {t, avg in km/h, dir}, or null while the camera shows no wind value */
export function readWebcam(jpeg,row){
  const img=decode(jpeg,{maxResolutionInMP:4,maxMemoryUsageInMB:128});if(img.width!==640||img.height!==480)throw{code:'webcam_changed'};
  const top=readLine(img,0,true),line=readLine(img,row,false);
  const d=top.match(/(\d{4})-(\d\d)-(\d\d) (CES?T) (\d\d):(\d\d):(\d\d)/);if(!d||!/Wind-Dir:/.test(line))throw{code:'webcam_unreadable'};
  const v=line.match(/Speed\([Kk]ts\): +(\d{1,2}\.\d)(?= )/),g=line.match(/Wind-Dir:[ A-Z]* (\d{1,3})°/);
  if(!v){if(/Speed\([Kk]ts\): +N\/A/.test(line))return null;throw{code:'webcam_unreadable'}}
  const dir=g&&+g[1]<=360?+g[1]:null;
  return{t:Date.UTC(+d[1],d[2]-1,+d[3],+d[5]-(d[4]==='CEST'?2:1),+d[6],+d[7]),avg:+v[1]*1.852,max:null,dir}}

/* ---- cameras whose picture carries smooth letters: compared with ready-made letter shapes (letters.json) ---- */
import {readFileSync} from 'node:fs';
const LETTERS=JSON.parse(readFileSync(new URL('./letters.json',import.meta.url),'utf8'));
const DIRS=['N','NNE','NE','ENE','E','ESE','SE','SSE','S','SSW','SW','WSW','W','WNW','NW','NNW'];
const shape=(f,k)=>{const g=f.g[k];if(!g.p)g.p=Float64Array.from(g[1],c=>parseInt(c,16));return g};
/* how alike picture and shape are at one spot: 1 is identical */
function alike(im,x,y,f,k){const X=Math.floor(x),u=x-X;x=X;const g=shape(f,k),w=g[0],h=f.h,p=g.p;if(x<0||y<0||x+w+1>im.w||y+h>im.h)return -1;let a=0,b=0,aa=0,bb=0,ab=0;
  for(let j=0;j<h;j++)for(let i=0;i<w;i++){const o=(y+j)*im.w+x+i,q=u?im.d[o]*(1-u)+im.d[o+1]*u:im.d[o],t=p[j*w+i];a+=q;b+=t;aa+=q*q;bb+=t*t;ab+=q*t}
  const n=w*h,s=(aa-a*a/n)*(bb-b*b/n);return s>0?(ab-a*b/n)/Math.sqrt(s):0}
/* grey copy of a band of the picture, optionally enlarged */
function band(img,y0,y1,z=1){const w=Math.floor(img.width*z)-1,h=Math.floor((y1-y0)*z)-1,d=new Float64Array(w*h),L=(x,y)=>{const p=(y*img.width+x)*4;return img.data[p]*.3+img.data[p+1]*.59+img.data[p+2]*.11};
  for(let j=0;j<h;j++)for(let i=0;i<w;i++){const x=i/z,y=y0+j/z,a=Math.floor(x),b=Math.floor(y),u=x-a,v=y-b,A=Math.min(a+1,img.width-1),B=Math.min(b+1,img.height-1);d[j*w+i]=(L(a,b)*(1-u)+L(A,b)*u)*(1-v)+(L(a,B)*(1-u)+L(A,B)*u)*v}
  return{w,h,d}}
const fail=()=>{throw{code:'webcam_unreadable'}};
function find(im,f,k,min,x0=0){let m=min,r=null;for(let y=0;y+f.h<=im.h;y++)for(let x=x0;x<im.w;x++){const s=alike(im,x,y,f,k);if(s>m){m=s;r={x,y,w:f.g[k][0]}}}return r||fail()}
/* best of some letters near x; must be clearly better than the second best */
function pick(im,f,x,y,set,min){let c=null,m=-1,n=-1,at=x;for(const k of set){let b=-1,bx=x;for(const e of[0,-1,1]){const s=alike(im,x+e,y,f,k)-(e?.06:0);if(s>b){b=s;bx=x+e}}if(b>m){n=m;m=b;c=k;at=bx}else if(b>n)n=b}
  return m>=min&&m-n>=.04?{c,m,next:at+f.g[c][0]}:null}
const DIG=[...'0123456789'];
/* number with one decimal, followed by its unit */
function value(im,f,x,y,unit,min){let s='';for(let i=0;i<3;i++){const p=pick(im,f,x,y,DIG,min)||fail();s+=p.c;x=p.next;const e=[0,-1,1].map(k=>[alike(im,x+k,y,f,'.'),x+k]).sort((a,b)=>b[0]-a[0])[0],q=pick(im,f,x,y,DIG,min);
    if(e[0]>min&&(!q||e[0]>q.m)){x=e[1]+f.g['.'][0];const d=pick(im,f,x,y,DIG,min)||fail();if(Math.max(...[0,-1,1].map(k=>alike(im,d.next+k,y,f,unit)))<min)fail();return +(s+'.'+d.c)}}
  return fail()}
function heading(im,f,x,y,tail,min){let c=null,m=min;for(const k of DIRS)for(const e of[0,-1,1]){const s=alike(im,x+e,y,f,k+tail);if(s>m){m=s;c=k}}return c==null?fail():{dir:DIRS.indexOf(c)*22.5,next:x+f.g[c+tail][0]}}
const ZH=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Zurich',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
/* time printed in the picture: which minute of the last three hours fits the printed digits best? Older pictures count as not live */
function stamp(im,f,xs,y,pat,now){let best=null;
  for(const x0 of xs){let x=x0;const cells=[];for(const c of pat){if(/[A-Z]/i.test(c)){const at=x;cells.push(DIG.map(k=>Math.max(...[0,-.5,.5,-1,1,-1.5,1.5,-2,2].map(e=>alike(im,at+e,y,f,k)))));x+=f.g['0'][0]}else x+=f.g[c][0]}
    let m=null,n=-1;for(let i=-5;i<180;i++){const t=Math.floor(now/6e4)*6e4-i*6e4,q=Object.fromEntries(ZH.formatToParts(t).map(u=>[u.type,u.value])),w={Y:q.year,y:q.year.slice(2),M:q.month,D:q.day,h:q.hour,m:q.minute},used={};let s=0,k=0;
      for(const c of pat)if(w[c]){used[c]=(used[c]??-1)+1;s+=cells[k++][+w[c][used[c]]]}s/=k;if(!m||s>m.s){n=m?m.s:-1;m={s,t}}else if(s>n)n=s}
    if(m&&(!best||m.s>best.s))best={...m,gap:m.s-n}}
  return best&&best.s>.6&&best.gap>.006?best.t:fail()}
const open=(jpeg,w,h)=>{const img=decode(jpeg,{maxResolutionInMP:4,maxMemoryUsageInMB:128});if(img.width!==w||img.height!==h)throw{code:'webcam_changed'};return img};
const near=(x,n)=>[...Array(2*n+1)].map((_,i)=>x+(i%2?-1:1)*Math.ceil(i/2));
export const CAMERAS={
  agno(jpeg,now=Date.now()){const im=band(open(jpeg,1280,720),690,720),f=LETTERS.nim16,v=find(im,f,'ento: ',.7),g=find(im,f,'Raffica: ',.7,v.x),r=find(im,f,'Direzione: ',.7,g.x),
    t=stamp(im,f,near(5,2),v.y,'DD.MM.YYYY hh:mm',now);
    return{t,avg:value(im,f,v.x+v.w,v.y,' nodi',.65)*1.852,max:value(im,f,g.x+g.w,g.y,' nodi',.65)*1.852,dir:heading(im,f,r.x+r.w,r.y,'  ',.65).dir}},
  gunten(jpeg,now=Date.now()){const im=band(open(jpeg,852,479),456,479),f=LETTERS.lib12,g=find(im,f,'Gust: ',.7),v=find(im,f,'Wind: ',.7),
    t=stamp(im,f,near(5,2),v.y,'YYYY-MM-DD hh:mm',now);
    return{t,avg:value(im,f,v.x+v.w,v.y,' km/h',.65),max:value(im,f,g.x+g.w,g.y,' km/h',.65),dir:null}},
  hilterfingen(jpeg,now=Date.now()){const im=band(open(jpeg,986,616),520,606,998/986),f=LETTERS.mono12,a=find(im,f,'Date Time    : ',.6,740),v=find(im,f,'Wind Dir Sp  : ',.6,740),
    t=stamp(im,f,near(a.x+a.w,1),a.y,'DD.MM.yy hh:mm',now),h=heading(im,f,v.x+v.w,v.y,' ',.55);
    return{t,avg:value(im,f,h.next,v.y,' km/h',.5),max:null,dir:h.dir}}
};
