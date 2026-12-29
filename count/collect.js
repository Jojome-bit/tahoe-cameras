// collects a picture of every counted vehicle from several cameras, for labelling by eye
(async()=>{const B=self.BASE,S=self.CAMS,g=document.body,FPS=self.FPS||5,Z=self.CROP||126,el=(t,s,p=g)=>{const e=document.createElement(t);e.style=s||"";p.append(e);return e};g.style="margin:0;font:10px/10px monospace;background:#fff";
const blob=async(u,t)=>URL.createObjectURL(new Blob([await(await fetch(u)).arrayBuffer()],{type:t}));const J="https://cdn.jsdelivr.net/npm/onnxruntime-web@1.23.2/dist/";
const st=el("p","margin:1px;height:20px;overflow:hidden"),list=el("div");st.textContent="loading";const code=await(await fetch(B+"count-worker.js")).text();
const w=new Worker(URL.createObjectURL(new Blob([`importScripts("${J}ort.wasm.min.js");\n`+code],{type:"text/javascript"})));let R=()=>{},N=0,err="";const Q={},MIN=self.MIN||30,MAX=self.MAX||56;
w.onmessage=e=>{const m=e.data;if(m.err)err=m.err;if(m.ready)R();const q=Q[m.done||(m.n||{}).id];if(m.done){q.busy=0;q.nf++}if(m.n){const n=m.n;q.c++;if(n.cw<MIN||!n.crop||N>=MAX)return;N++;const c=el("div",`display:inline-block;width:${Z}px;height:${Z+11}px;overflow:hidden;vertical-align:top`,list),k=el("canvas",`width:${Z-2}px;height:${Z-2}px;display:block`,c);k.width=k.height=224;k.getContext("2d").drawImage(n.crop,0,0);c.append(`${N} ${S.indexOf(n.id)} ${n.cw}px ${n.kind}`)}};
await new Promise(async r=>{R=r;if(self.ZONES)w.postMessage({zones:self.ZONES});w.postMessage({go:{wasm:{mjs:await blob(J+"ort-wasm-simd-threaded.mjs","text/javascript"),wasm:J+"ort-wasm-simd-threaded.wasm"},base:B,dbg:1}})});
for(const s of S){const v=document.createElement("video");v.muted=true;v.playsInline=true;const q=Q[s]={c:0,nf:0,last:-1};if(self.PV){const x=el("canvas","width:240px;margin-right:2px");q.pv=x}
 const go=()=>{q.h&&q.h.destroy();const h=q.h=new Hls({maxBufferLength:30,liveSyncDurationCount:4});h.loadSource(s.includes("//")?s:"https://wzmedia.dot.ca.gov/D3/"+s+".stream/playlist.m3u8");h.attachMedia(v);v.play().catch(()=>{});q.t0=Date.now()};go();
 setInterval(async()=>{if(!v.videoWidth){if(Date.now()-q.t0>15e3)go();return}const t=v.currentTime;if(v.paused)v.play().catch(()=>{});if(t==q.last){if(Date.now()-q.lt>8e3){go();q.lt=Date.now()}return}q.last=t;q.lt=Date.now();q.first=q.first||t;q.sz=v.videoWidth;
  if(q.pv&&!q.shown){q.shown=1;q.pv.width=v.videoWidth;q.pv.height=v.videoHeight;q.pv.getContext("2d").drawImage(v,0,0)}
  if(!q.busy&&N<MAX&&!self.LOOK){q.busy=1;const f=await createImageBitmap(v);w.postMessage({f:{id:s,t:t-q.first,bmp:f}},[f])}
  st.textContent=N+" pics "+err+" "+S.map((s,i)=>`${i}:${s.slice(-22)} ${Q[s]?.sz||0} ${Q[s]?.c||0}/${(Q[s]?.nf/((Q[s]?.last-Q[s]?.first)||1)).toFixed(1)}`).join(" ")},1000/FPS)}
})()
