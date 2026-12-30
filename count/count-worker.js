// Counts vehicles in camera frames, on the viewer's own device. Nothing leaves the browser.
// in:  {go:{ort,wasm:{mjs,wasm},det,cls,gpu}} once, then {cams:[{id,u}]} to follow broadcasts, or {f:{id,t,bmp}} per frame, {reset:id}
// out: {ready}, {done:id,ms}, {w:{id,s}} seconds watched, {down:id}, {nodec:id}, {n:{id,t,kind,p,dir,crop?}}, {gate:{id,...}}
// zones: the part of the picture to look at for cameras where the cars are small, as shares of its width and height
const zones={},ways={},lanes={};let DAY=0,GO=0,INI=0;const warm=()=>INI||(INI=init(GO));/* the daylight model is loaded once, when first needed *//* DAY: 1 or -1 sets day or night by hand, for tests */let D,CPU,C,HEAD,SZ=416,dbg=0;const cams={};
const cv=new OffscreenCanvas(SZ,SZ),cx=cv.getContext("2d",{willReadFrequently:true}),c2=new OffscreenCanvas(224,224),x2=c2.getContext("2d",{willReadFrequently:true});
const V=[2,5,7]; // car, bus, truck in the detector's list
// one thing at a time: a graphics chip freezes when two pictures are sent to it at once
let line=Promise.resolve();const inLine=f=>{const p=line.then(f);line=p.catch(()=>{});return p};
self.onmessage=e=>{const m=e.data;if(m.zones)Object.assign(zones,m.zones);if(m.ways)Object.assign(ways,m.ways);if(m.lanes)Object.assign(lanes,m.lanes);if(m.day)DAY=m.day;if(m.cams){FPS=m.fps||FPS;return follow(m.cams)}inLine(async()=>{if(m.go){GO=m.go;dbg=GO.dbg;if(dark())postMessage({ready:"lights",ms:7});else await warm()}else if(m.reset)delete cams[m.reset];else if(m.f)await frame(m.f)}).catch(x=>postMessage({err:String(x&&x.message||x),id:m.f&&m.f.id}))};
const rest=ms=>new Promise(r=>setTimeout(r,ms)),soon=(p,ms)=>Promise.race([p,rest(ms).then(()=>{throw Error("too slow")})]);

/* The feed. Reads each camera's video straight from Caltrans, so counting goes on while the page is in the background */
let FPS=6;const feeds={};
const follow=list=>{for(const id in feeds)if(!list.some(c=>c.id==id)){feeds[id].stop=1;delete feeds[id]}for(const c of list)if(!feeds[c.id])feeds[c.id]=feed({id:c.id,u:c.u,t0:c.t||0,q:[],ls:-1,dec:0,pid:0,bad:0})};
function feed(c){(async()=>{let seq=-1,ok=Date.now(),list="";while(!c.stop){const t0=Date.now();try{
  if(!list){const a=await get1(c.u);list=new URL(a.split("\n").find(l=>l&&l[0]!="#").trim(),c.u).href}
  const b=await get1(list),L=b.split("\n").map(l=>l.trim()),n0=+(/MEDIA-SEQUENCE:(\d+)/.exec(b)||[0,0])[1],S=L.filter(l=>l&&l[0]!="#").map((u,i)=>({n:n0+i,u:new URL(u,list).href}));
  if(seq>=0&&S.length&&S.at(-1).n<seq)seq=-1;let N=S.filter(x=>x.n>seq);if(seq<0)N=N.slice(-2);
  for(const x of N){if(c.stop)break;if(c.pid&&seq>=0&&x.n>seq+1)c.pes=0;const r=await soon(fetch(x.u),2e4);if(!r.ok)throw Error(r.status);const d=new Uint8Array(await r.arrayBuffer());seq=x.n;ok=Date.now();await play(c,d)}
 }catch(x){if(c.stop)break;list="";if(x&&x.name=="NotSupportedError"){postMessage({nodec:c.id});break}if(++c.bad>2||+x.message>=400){postMessage({down:c.id});c.bad=0}}
 if(Date.now()-ok>35e3){postMessage({down:c.id});ok=Date.now()}
 await rest(Math.max(500,3e3-(Date.now()-t0)))}
 try{c.dec&&c.dec.close()}catch(x){}for(const f of c.q)f.close();c.q=[]})();return c}
const get1=async u=>{const r=await soon(fetch(u,{cache:"no-store"}),15e3);if(!r.ok)throw Error(r.status);return r.text()};
/* Night. From about half an hour after sunset to half an hour before sunrise at Lake Tahoe the shapes of vehicles are gone and only their lights are left */
const sunUp=n=>{const d=n/864e5-10957.5,g=(357.529+.98560028*d)*Math.PI/180,l=(280.459+.98564736*d+1.915*Math.sin(g)+.02*Math.sin(2*g))*Math.PI/180,e=.40909,ra=Math.atan2(Math.cos(e)*Math.sin(l),Math.cos(l)),de=Math.asin(Math.sin(e)*Math.sin(l)),h=(280.46061837+360.98564736629*d-120.0)*Math.PI/180-ra,p=38.95*Math.PI/180;return Math.asin(Math.sin(p)*Math.sin(de)+Math.cos(p)*Math.cos(de)*Math.cos(h))*180/Math.PI};
const dark=()=>DAY?DAY<0:sunUp(Date.now())<-5;
// Counts lights that travel up a straightened road strip (S along, U across), at one place on it (gate). A vehicle is a slanted streak in place against time:
// for each moment and speed the streak through the gate is summed up. Glare, wipers of light and lamps that stand still make no such streak. No neural net.
// o: g gate and w half length of the streak, both in cells; thr brightness over the background; ok least share of the streak that must be there; v speeds in cells a second; gap seconds between two vehicles
function laneCounter(S,U,o={}){o={g:S/2,w:22,thr:24,ok:.5,v0:5,v1:80,gap:.9,lane:4,val:.6,rev:.93,...o};const N=S*U,bg=new Float32Array(N),dv=new Float32Array(N).fill(4),HZ=8,LAG=Math.round(HZ*Math.min(6,o.w/o.v0)),V=[];for(let v=o.v0;v<=o.v1;v*=1.16)V.push(v,-v);
 const j0=Math.max(0,Math.round(o.g-o.w)),j1=Math.min(S-1,Math.round(o.g+o.w)),J=j1-j0+1,LEN=2*LAG+HZ*4,buf=[];let last=-1,first=-1,k0=0;const sc=[],done=[],M=Math.round(HZ*1.6);
 return{ev:[],step(t,v){if(first<0){first=t;for(let i=0;i<N;i++)bg[i]=v[i]}if(last>=0&&(t-last>3||t<last-1)){buf.length=0;sc.length=0;first=t;k0=0}last=t;
  const early=t-first<8,rb=early?2:.7,P=new Float32Array(J*U),z=new Float32Array(U);for(let i=0;i<N;i++){const d=v[i]-bg[i],a=Math.abs(d);bg[i]+=Math.max(-rb,Math.min(rb,d*.15));dv[i]+=((a<30?a:0)-dv[i])*.02}
  for(let j=j0;j<=j1;j++){for(let u=0;u<U;u++){const i=j*U+u;z[u]=Math.max(0,v[i]-bg[i]-2.5*dv[i])}for(let u=0;u<U;u++)P[(j-j0)*U+u]=Math.max(z[u],.8*(u?z[u-1]:0),.8*(u<U-1?z[u+1]:0))}
  const out=[],want=Math.floor((t-first)*HZ);while(k0<=want){buf.push({P,t:first+k0/HZ});k0++;if(buf.length>LEN)buf.shift();out.push(...this.look())}return out},
 look(){const n=buf.length-1-LAG-4,none=[];if(n<LAG)return none;const B=new Float32Array(U),C=new Float32Array(U),VV=new Float32Array(U),R=new Float32Array(U),s=new Float32Array(U),b=new Float32Array(U),L1=buf.length-1;
  for(const v of V){s.fill(0);b.fill(0);let c=0;const wd=Math.max(4,Math.min(12,HZ*6/Math.abs(v)))|0;for(let j=0;j<J;j+=2){const x=n+(j+j0-o.g)/v*HZ,i=Math.floor(x);if(i<0||i>=L1)continue;c++;const f=x-i,p=buf[i].P,q=buf[i+1].P,l=buf[Math.max(0,i-wd)].P,r=buf[Math.min(L1,i+wd)].P;for(let u=0,k=j*U;u<U;u++,k++){const y=p[k]*(1-f)+q[k]*f;if(y<o.thr*.4)continue;const e=y-.5*(l[k]+r[k]);if(e>0){s[u]+=Math.min(1,e/o.thr);b[u]+=e}}}
   if(c<J*.35)continue;for(let u=0;u<U;u++){const e=s[u]/c;if(v<0){if(e>R[u])R[u]=e;continue}if(e>B[u]+1e-3){B[u]=e;C[u]=b[u]/c;VV[u]=v}}}
  sc.push({t:buf[n].t,B,C,V:VV,R});if(sc.length>HZ*14)sc.shift();
  const m=sc.length-1-M;if(m<1)return none;const q=sc[m],out=[];const key=(x,u)=>Math.min(x.B[u],.9)*200+x.C[u];
  for(let u=0;u<U;u++){if(q.B[u]<o.ok)continue;/* the other way, or a flash that has no direction */let rr=0;for(let a=Math.max(0,m-4);a<=m+4&&a<sc.length;a++)rr=Math.max(rr,sc[a].R[u]);if(rr>q.B[u]*o.rev&&(rr>.98?q.V[u]>45:1))continue;const v=q.V[u],gap=Math.max(o.gap,Math.min(2.5,7/v)),K=key(q,u);let top=1;
   for(let i=Math.max(0,m-HZ*2);top&&i<sc.length;i++){const x=sc[i],dt=Math.abs(x.t-q.t);if(dt>gap*.6)continue;for(let w=0;w<U;w++){if(i==m&&w==u)continue;const k=key(x,w);if(k<K||k==K&&(i>m||i==m&&w>u))continue;if(Math.abs(w-u)<o.lane){top=0;break}/* another lane: it must be dark in between */let lo=1e9;for(let a=Math.min(u,w)+1;a<Math.max(u,w);a++)lo=Math.min(lo,x.C[a],q.C[a]);if(lo>o.val*Math.min(q.C[u],x.C[w])){top=0;break}}}
   if(!top)continue;if(done.some(d=>{const dt=q.t-d.t,same=Math.abs(d.u-u)<o.lane;return same&&dt<gap||dt<2.2&&(v<d.v/1.9||v>d.v*1.9)&&K<d.K*1.2||same==false&&dt<.3&&K<d.K*.45}))continue;const e={t:q.t,u,v,s:q.B[u],b:q.C[u],K};done.push(e);if(done.length>12)done.shift();this.ev.push(e);out.push(e)}
  return out}}}
// the uphill lane straightened out, 112 steps along the road (even in vehicle lengths) by 9 across, then counted
const NS=112,NU=9,NW=640,nl={};let nc,nx;
function lights({id,t,bmp}){const T0=performance.now(),o=lanes[id],W=bmp.displayWidth||bmp.width,H0=bmp.displayHeight||bmp.height,H=Math.round(NW*H0/W);let S=nl[id];if(!S||S.H!=H||Date.now()-S.at>2e4){const p=o.A.map(a=>[a[0]*NW,a[1]*H,a[2]*NW]),len=[0],O=[];for(let i=1;i<p.length;i++)len.push(len[i-1]+Math.hypot(p[i][0]-p[i-1][0],p[i][1]-p[i-1][1])/((p[i][2]+p[i-1][2])/2));for(let j=0;j<NS;j++){const s=len.at(-1)*j/(NS-1);let i=1;while(i<p.length-1&&len[i]<s)i++;const u=(s-len[i-1])/(len[i]-len[i-1]),a=p[i-1],b=p[i],m=a.map((v,k)=>v+u*(b[k]-v));for(let q=0;q<NU;q++){const x=Math.round(m[0]+m[2]*(q/(NU-1)-.5)),y=Math.round(m[1]);O.push(x>=1&&y>=1&&x<NW-1&&y<H-1?4*(y*NW+x):-1)}}S=nl[id]={H,O,c:laneCounter(NS,NU,o)}}S.at=Date.now();
 if(!nc||nc.height!=H){nc=new OffscreenCanvas(NW,H);nx=nc.getContext("2d",{willReadFrequently:true})}nx.drawImage(bmp,0,0,NW,H);bmp.close();const d=nx.getImageData(0,0,NW,H).data,v=new Uint8Array(NS*NU);
 for(let i=0;i<v.length;i++){const k0=S.O[i];if(k0<0)continue;let a=0;if(o.white){for(const k of[k0,k0+4,k0-4,k0+4*NW,k0-4*NW])a+=.35*d[k]+.5*d[k+1]+.15*d[k+2];v[i]=a/5}else{for(const k of[k0,k0+4,k0-4,k0+4*NW,k0-4*NW])a=Math.max(a,d[k]-(d[k+1]+d[k+2])/2);v[i]=Math.min(255,a*1.5)}}
 for(const e of S.c.step(t,v))postMessage({n:{id,t:e.t,kind:"car",up:true,night:1}});postMessage({done:id,t,ms:performance.now()-T0,boxes:dbg?[]:0})}
// takes the pictures out of one piece of the broadcast (MPEG transport stream, H.264)
function units(c,d){const U=[];let o=0;while(o<d.length&&d[o]!=71)o++;const put=()=>{const p=c.pes;c.pes=0;if(!p||!p.n)return;const b=new Uint8Array(p.n);let k=0;for(const a of p.a){b.set(a,k);k+=a.length}if(b[0]||b[1]||b[2]!=1)return;const h=9+b[8];if(!(b[7]&128))return;const t=(b[9]>>1&7)*2**30+(b[10]<<22|(b[11]>>1)<<15|b[12]<<7|b[13]>>1),v=b.subarray(h);let key=0,sps=0;for(let i=0;i+4<v.length;i++)if(!v[i]&&!v[i+1]&&v[i+2]==1){const y=v[i+3]&31;if(y==7)sps=[v[i+4],v[i+5],v[i+6]];if(y==5)key=1;if(y==1||y==5)break;i+=3}U.push({t:t/9e4,v,key,sps})};
 for(;o+188<=d.length;o+=188){if(d[o]!=71)continue;const st=d[o+1]&64,pid=(d[o+1]&31)<<8|d[o+2],af=d[o+3]>>4&3;let i=o+4;if(af&2)i+=1+d[i];if(!(af&1)||i>=o+188)continue;
  if(pid==0&&st){i+=1+d[i];const e=i+3+((d[i+1]&15)<<8|d[i+2])-4;for(let j=i+8;j<e;j+=4)if(d[j]<<8|d[j+1])c.pmt=(d[j+2]&31)<<8|d[j+3]}
  else if(pid==c.pmt&&st){i+=1+d[i];const e=i+3+((d[i+1]&15)<<8|d[i+2])-4;for(let j=i+12+((d[i+10]&15)<<8|d[i+11]);j<e;j+=5+((d[j+3]&15)<<8|d[j+4]))if(d[j]==27){c.pid=(d[j+1]&31)<<8|d[j+2];break}}
  else if(pid==c.pid&&c.pid){if(st){put();c.pes={a:[],n:0}}if(c.pes){const a=d.subarray(i,o+188);c.pes.a.push(a);c.pes.n+=a.length}}}put();return U}
async function play(c,d){const eat=async()=>{while(c.q.length){const f=c.q.shift();if(c.stop){f.close();continue}const t=f.timestamp/1e6;if(!dark()&&!C)await warm();try{await inLine(()=>soon(frame({id:c.id,t,bmp:f}),6e3))}catch(x){try{f.close()}catch(y){}if(D!=CPU)D=CPU;else throw x}const dt=t-(c.lt??t);if(dt>0&&dt<6)c.sec=(c.sec||0)+dt;c.lt=t;if(c.sec>=2){postMessage({w:{id:c.id,s:c.sec,t}});c.sec=0}}};
 for(const u of units(c,d)){if(c.stop)return;if(c.dec&&c.dec.state=="closed"){c.dec=0;c.bad++}
  if(!c.dec){if(!u.key||!u.sps)continue;c.ls=-1;const codec="avc1."+u.sps.map(x=>x.toString(16).padStart(2,"0")).join(""),z=await VideoDecoder.isConfigSupported({codec});if(!z.supported){const e=Error("video");e.name="NotSupportedError";throw e}
   c.dec=new VideoDecoder({output:f=>{const t=f.timestamp/1e6;if(t>=c.ls&&t-c.ls<1/FPS-.004&&c.ls>=0||c.stop||t<=c.t0&&c.t0-t<120)return f.close();c.ls=t;c.q.push(f);c.bad=0},error:()=>{}});c.dec.configure({codec})}
  c.dec.decode(new EncodedVideoChunk({type:u.key?"key":"delta",timestamp:Math.round(u.t*1e6),data:u.v}));
  await eat();for(let n=0;c.dec.state=="configured"&&(c.dec.decodeQueueSize>5||c.q.length)&&n<3e3;n++){await eat();await rest(2)}}
 for(let n=0;n<40&&!c.stop;n++){await rest(2);await eat()}}

const SURE=.5,SMALL=30,DARK=25;
async function init(o){dbg=o.dbg;const B=o.base||"";let how="cpu",gpu=0;if(o.gpu&&self.navigator&&navigator.gpu)try{gpu=await navigator.gpu.requestAdapter()}catch(x){}
 if(!self.ort)importScripts(B+(gpu?"ort.webgpu.min.js":"ort.wasm.min.js"));if(o.wasm)ort.env.wasm.wasmPaths=o.wasm;else ort.env.wasm.wasmPaths=B;ort.env.wasm.numThreads=self.crossOriginIsolated?Math.min(4,navigator.hardwareConcurrency||1):1;ort.env.logLevel="error";
 const get=async u=>{const r=await fetch(u);if(!r.ok)throw Error(u+" "+r.status);return new Uint8Array(await r.arrayBuffer())},mk=(b,p)=>ort.InferenceSession.create(b,{executionProviders:p,logSeverityLevel:3}),d=await get(o.det||B+"yolox_nano.onnx");
 // the graphics chip is used only when it gives the same answer as the processor
 const cpu=await mk(d,["wasm"]),im=new Float32Array(3*SZ*SZ).map((_,i)=>(i*7919%SZ+i/SZ|0)%256),go=async s=>(await s.run({[s.inputNames[0]]:new ort.Tensor("float32",im,[1,3,SZ,SZ])}))[s.outputNames[0]].data,time=async s=>{await go(s);const t=performance.now();for(let i=0;i<3;i++)await go(s);return(performance.now()-t)/3};D=CPU=cpu;let ms=await time(cpu);
 if(gpu)try{const g=await mk(d,["webgpu"]),x=await go(cpu),y=await go(g);let m=0;for(let i=0;i<x.length;i++)m=Math.max(m,Math.abs(x[i]-y[i]));const t=await time(g);if(m<.05&&t<ms){D=g;ms=t;how="gpu"}else g.release()}catch(x){}
 C=await mk(await get(o.cls||B+"types.onnx"),["wasm"]);postMessage({ready:how,ms})}
const G=(()=>{const g=[];for(const s of[8,16,32])for(let y=0;y<SZ/s;y++)for(let x=0;x<SZ/s;x++)g.push([x,y,s]);return g})();
const iou=(a,b,m)=>{const w=Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x),h=Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y);if(w<=0||h<=0)return 0;const i=w*h;return i/(m?Math.min(a.w*a.h,b.w*b.h):a.w*a.h+b.w*b.h-i)};
async function detect(b,r){ // r: the part of the picture to look at, in picture pixels
 const k=Math.min(SZ/r.w,SZ/r.h);cx.fillStyle="#727272";cx.fillRect(0,0,SZ,SZ);cx.drawImage(b,r.x,r.y,r.w,r.h,0,0,r.w*k,r.h*k);const p=cx.getImageData(0,0,SZ,SZ).data,n=SZ*SZ,f=new Float32Array(3*n);for(let i=0;i<n;i++){f[i]=p[4*i+2];f[n+i]=p[4*i+1];f[2*n+i]=p[4*i]}
 const o=await D.run({[D.inputNames[0]]:new ort.Tensor("float32",f,[1,3,SZ,SZ])}),y=o[D.outputNames[0]].data,q=[];
 for(let i=0;i<G.length;i++){const j=i*85,ob=y[j+4];if(ob<.1)continue;let s=0,c=0;for(const v of V){const z=ob*y[j+5+v];if(z>s){s=z;c=v}}if(s<.12)continue;const[gx,gy,st]=G[i],w=Math.exp(y[j+2])*st/k,h=Math.exp(y[j+3])*st/k;q.push({x:(y[j]+gx)*st/k-w/2+r.x,y:(y[j+1]+gy)*st/k-h/2+r.y,w,h,s,c})}
 q.sort((a,b)=>b.s-a.s);const z=[];for(const a of q)if(!z.some(b=>iou(a,b)>.45||iou(a,b,1)>.75))z.push(a);return z}
async function frame({id,t,bmp}){if(dark()){if(lanes[id])lights({id,t,bmp});else bmp.close();return}if(!C)await warm();const T0=performance.now(),W=bmp.displayWidth||bmp.width,H=bmp.displayHeight||bmp.height;let S=cams[id];if(!S||S.W!=W)S=cams[id]={W,H,tr:[],old:[],hist:[],gate:0,n:0,seq:0,last:t,roi:(z=>({x:z[0]*W,y:z[1]*H,w:z[2]*W,h:z[3]*H}))(zones[id]||[0,0,1,1]),got:[]};
 if(t<S.last||t-S.last>6){S.tr=[];S.old=[];S.got=[];S.gt=t}S.last=t;
 const B=(await detect(bmp,S.roi)).filter(b=>b.w>S.roi.w*.025&&b.w<W*.8&&b.h<H*.85),cen=b=>[b.x+b.w/2,b.y+b.h/2],dt=k=>t-k.t;
 for(const k of S.tr){const d=dt(k),f=Math.min(d,1.2);k.px=k.cx+k.vx*f;k.py=k.cy+k.vy*f}
 const cell=(x,y)=>Math.min(11,x/W*12|0)+12*Math.min(8,y/H*9|0),F=S.flow||(S.flow={});const pair=(L,K)=>{const c=[];for(const b of L)for(const k of K){const[bx,by]=cen(b),dg=Math.hypot(k.w,k.h),d=Math.min(Math.hypot(bx-k.px,by-k.py),k.n<3&&k.fl?Math.hypot(bx-k.cx-k.fl[0]*dt(k),by-k.cy-k.fl[1]*dt(k))*1.05:1e9)/dg,r=b.w*b.h/(k.w*k.h),lim=k.n<3?1.5+dt(k):.9+dt(k)*.5;if(d<lim&&r>.3&&r<3.3)c.push([d+Math.abs(Math.log(r))*.3-b.s*.2,b,k])}c.sort((a,b)=>a[0]-b[0]);const ub=new Set,uk=new Set;for(const[,b,k]of c)if(!ub.has(b)&&!uk.has(k)){ub.add(b);uk.add(k);upd(k,b)}return[L.filter(b=>!ub.has(b)),K.filter(k=>!uk.has(k))]};
 const upd=(k,b)=>{const[x,y]=cen(b),d=Math.max(.05,t-k.t),a=k.n<2?1:.45;k.vx+=a*((x-k.cx)/d-k.vx);k.vy+=a*((y-k.cy)/d-k.vy);if(k.n>3&&Math.hypot(k.vx,k.vy)>k.w*.3){const f=F[cell(x,y)]||(F[cell(x,y)]=[k.vx,k.vy]);f[0]+=.2*(k.vx-f[0]);f[1]+=.2*(k.vy-f[1])}k.cx=x;k.cy=y;k.w+=.5*(b.w-k.w);k.h+=.5*(b.h-k.h);k.b=b;k.t=t;k.n++;k.p.push([t,x,y,b.w,b.h]);k.wm=Math.max(k.wm||0,b.w);k.co[b.c]=(k.co[b.c]||0)+b.s;
  const cut=b.x<3||b.y<3||b.x+b.w>W-3||b.y+b.h>H-3,v=b.w*b.h*(cut?.15:1)*(.5+b.s);if(v>k.bv*1.15){k.bv=v;const m=.06*Math.max(b.w,b.h),q=Math.max(b.w,b.h)+2*m,o=k.crop||(k.crop=new OffscreenCanvas(224,224)),z=o.getContext("2d");z.fillStyle="#c8c8c8";z.fillRect(0,0,224,224);const sx=Math.max(0,b.x-m),sy=Math.max(0,b.y-m),sw=Math.min(W,b.x+b.w+m)-sx,sh=Math.min(H,b.y+b.h+m)-sy,s=224/q;z.imageSmoothingQuality="high";z.drawImage(bmp,sx,sy,sw,sh,(224-sw*s)/2,(224-sh*s)/2,sw*s,sh*s);k.cw=b.w;k.ch=b.h}};
 let[L,K]=pair(B.filter(b=>b.s>.35),S.tr);[,K]=pair(B.filter(b=>b.s<=.35),K);
 for(const b of L){if(b.s<.4)continue;const[x,y]=cen(b);if(S.tr.some(k=>k.t==t&&iou(k.b,b,1)>.5))continue;const k={i:++S.seq,cx:x,cy:y,vx:0,vy:0,w:b.w,h:b.h,t,n:0,p:[],co:{},bv:0,fl:F[cell(x,y)]};upd(k,b);k.vx=k.vy=0;S.tr.push(k)}
 // drop the lost ones. A car that stands still may be hidden for longer
 S.tr=S.tr.filter(k=>{const still=k.n>8&&Math.hypot(k.vx,k.vy)<k.w*.15;if(dt(k)<(still?12:1.6))return true;end(S,k);return false});
 if(S.gate)for(const k of S.tr)if(k.t==t)cross(S,k,id);
 if(!S.gate||t-S.gt>25)learn(S,t,id);
 for(const k of[...S.tr,...S.old])if(k.hit&&!k.told&&(t-k.hit>1.5||!S.tr.includes(k))){k.told=1;const up=uphill(k,ways[id]);if(!up&&!dbg)continue;const r=await kind(k,S);postMessage({n:{id,t:k.hit,...r,up,dir:k.dir,track:k.i,crop:dbg?k.crop.transferToImageBitmap():0}})}S.old=S.old.filter(k=>!k.told&&k.hit);
 const boxes=dbg?S.tr.map(k=>[k.i,k.b.x,k.b.y,k.b.w,k.b.h,k.t==t,!!k.hit]):0;bmp.close();postMessage({done:id,t,ms:performance.now()-T0,boxes})}
const end=(S,k)=>{const a=k.p[0],b=k.p.at(-1);if(S.gate&&!k.hit)late(S,k,true);if(k.n>=4&&Math.hypot(b[1]-a[1],b[2]-a[2])>1.2*Math.max(...k.p.map(p=>p[3]))){S.hist.push(k);if(S.hist.length>60)S.hist.shift();S.miss=k.hit?0:(S.miss||0)+1;if(S.gate&&S.miss>7){S.hist=S.hist.slice(-8);S.gate=0;S.miss=0}}S.old.push(k)};
// ways: which way toward Tahoe is in each camera's picture (right, down), and how closely a vehicle's path must follow it
const uphill=(k,w)=>{if(!w)return true;const a=k.p[0],b=k.p.at(-1),x=b[1]-a[1],y=b[2]-a[2];return(x*w[0]+y*w[1])/(Math.hypot(x,y)*Math.hypot(w[0],w[1])||1)>(w[2]||0)};
// The counting line sits where the most vehicles were followed without a break, and as near the camera as possible
function learn(S,t,id){const M=[...S.hist,...S.tr.filter(k=>k.n>=4&&!S.hist.includes(k)&&Math.hypot(k.cx-k.p[0][1],k.cy-k.p[0][2])>1.2*k.w)];if(!S.t0)S.t0=t;if(S.gate)S.gt=t;if(M.length<(S.gate?S.gate.of+2:t-S.t0>40?2:6))return;let best=0;
 for(const ax of[2,1]){const N=ax==2?S.H:S.W;for(let q=.12;q<.93;q+=.03){const g=q*N;let n=0,sz=0;for(const k of M){const v=k.p.map(p=>p[ax]),lo=Math.min(...v),hi=Math.max(...v);if(lo<g-N*.05&&hi>g+N*.05){n++;let b=1e9,w=0;for(const p of k.p){const d=Math.abs(p[ax]-g);if(d<b){b=d;w=p[3]}}sz+=w}}if(n<2)continue;sz/=n;const sc=n*Math.min(1,sz/(S.roi.w*.08))**.5;if(S.gate&&S.gate.ax==ax&&Math.abs(S.gate.g-g)<1)S.gate.sc=sc,S.gate.n=n,S.gate.of=M.length;if(!best||sc>best.sc)best={ax,g,sc,n,of:M.length}}}
 if(!best)return;S.gt=t;const o=S.gate;if(o&&(best.sc<o.sc*1.15||best.ax==o.ax&&Math.abs(best.g-o.g)<.05*S.H))return;S.gate=best;postMessage({gate:{id,...best}});for(const k of new Set([...M,...S.old,...S.tr]))cross(S,k,id,1)}
function cross(S,k,id,all){if(k.hit||k.n<3)return;const{ax,g}=S.gate,p=k.p,N=ax==2?S.H:S.W,m=N*.012;let side=0,first=0;for(const q of p){const s=q[ax]>g+m?1:q[ax]<g-m?-1:0;if(!s)continue;if(!first)first=s;side=s;if(s!=first){const lat=q[3-ax],d=s;
  // the same vehicle can't cross twice in the same lane within a moment, and a trailer goes with its truck
  if(S.got.some(o=>o.d==d&&Math.abs(o.t-q[0])<.9&&Math.abs(o.lat-lat)<.55*q[3]||o.d==d&&o.k!=k&&hitch(S,o.k,k,q))){k.hit=q[0];k.told=1;return}
  k.hit=q[0];k.dir=d;S.got.push({t:q[0],d,lat,k});if(S.got.length>30)S.got.shift();if(!S.tr.includes(k)&&!S.old.includes(k))S.old.push(k);return}}if(k.n>=5)late(S,k)}
// A dark or fast vehicle may be noticed only just after the line, or lost just before it. Its own speed tells when it crossed.
// It counts unless one already counted there could be the same vehicle, seen in two pieces
function late(S,k,gone){if(k.hit||k.n<4)return;const{ax,g}=S.gate,p=k.p,w=p.map(q=>q[3]).sort((a,b)=>a-b)[p.length>>1],go=(a,b)=>Math.hypot(b[1]-a[1],b[2]-a[2]);if(go(p[0],p.at(-1))<1.1*w)return;
 const m=Math.min(4,p.length-1);for(const[a,b,e]of gone?[[p[0],p[m],p[0]],[p.at(-1-m),p.at(-1),p.at(-1)]]:[[p[0],p[m],p[0]]]){const T=b[0]-a[0],v=(b[ax]-a[ax])/T,z=(b[3-ax]-a[3-ax])/T;if(T<=0||Math.abs(v)<.25*w)continue;const x=(g-e[ax])/v,first=e==p[0];if(first?x>0||x<-1.1:x<0||x>.9)continue;
  const t=e[0]+x,d=Math.sign(v),lat=e[3-ax]+z*x;if(S.got.some(o=>o.d==d&&o.k!=k&&Math.abs(o.t-t)<1.6&&Math.abs(o.lat-lat)<.9*w&&!apart(o.k,k)||o.d==d&&o.k!=k&&Math.abs(o.t-t)<.35&&Math.abs(o.lat-lat)<.5*w)){k.hit=t;k.told=1;return}
  k.hit=t;k.dir=d;S.got.push({t,d,lat,k});if(S.got.length>30)S.got.shift();if(!S.tr.includes(k)&&!S.old.includes(k))S.old.push(k);return}}
// both seen at the same moments in different places: two vehicles
function apart(a,b){let n=0;for(const p of a.p)for(const q of b.p)if(Math.abs(p[0]-q[0])<.05&&Math.hypot(p[1]-q[1],p[2]-q[2])>.6*Math.max(p[3],q[3]))n++;return n>=2}
// true when one of the two is far longer than usual here and they touch while the second one crosses
function hitch(S,a,b,q){const w=S.got.map(o=>o.k.wm).sort((x,y)=>x-y),med=w[w.length>>1]||1e9;if(Math.max(a.wm,b.wm)<1.6*med||w.length<5)return false;let n=0;for(const p of a.p){if(Math.abs(p[0]-q[0])>1)continue;const r=b.p.reduce((x,y)=>Math.abs(y[0]-p[0])<Math.abs(x[0]-p[0])?y:x);if(Math.abs(r[0]-p[0])>.15)continue;const B=z=>({x:z[1]-z[3]*.55,y:z[2]-z[4]*.55,w:z[3]*1.1,h:z[4]*1.1});if(iou(B(p),B(r),1)>.08)n++}return n>=2}
// sedan, SUV (minivans too: they are too rare and too alike here to tell apart), pickup or big truck, from the largest clear picture of the vehicle. The model was taught with pictures from these cameras.
// Where the picture is too small, too dark or the answer unsure, it stays a "car" of unknown type
async function kind(k,S){const co=k.co,big=((co[7]||0)+(co[5]||0))/((co[2]||0)+(co[5]||0)+(co[7]||0)),w=S.got.map(o=>o.k.wm).sort((x,y)=>x-y),rel=k.wm/(w[w.length>>1]||k.wm);let p={sedan:0,suv:0,pickup:0,truck:0},lu=0;
 if(C&&k.crop){x2.drawImage(k.crop,0,0);const d=x2.getImageData(0,0,224,224).data,f=new Float32Array(224*224*3),L=[];for(let i=0;i<224*224;i++)for(let c=0;c<3;c++)f[3*i+c]=d[4*i+c];for(let y=56;y<168;y+=4)for(let x=56;x<168;x+=4){const i=4*(224*y+x);L.push(.3*d[i]+.59*d[i+1]+.11*d[i+2])}lu=L.sort((a,b)=>a-b)[L.length>>1];
  const y=(await C.run({[C.inputNames[0]]:new ort.Tensor("float32",f,[1,224,224,3])}))[C.outputNames[0]].data;p={sedan:y[2],suv:y[0]+y[4],pickup:y[1],truck:y[3]}}
 if(big>.5||rel>1.9&&w.length>8)p.truck+=.3;else if(rel<1.15&&big<.05)p.truck*=.4;let kind=Object.keys(p).sort((a,b)=>p[b]-p[a])[0];if(kind!="truck"&&(p[kind]<SURE||Math.max(k.cw,k.ch||0)<SMALL||lu<DARK))kind="car";return{kind,p,tr:+big.toFixed(2),cw:Math.round(k.cw),rel:+rel.toFixed(2),lu:Math.round(lu)}}
