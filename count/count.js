// The car counter. Loaded only when someone presses "Count the cars". Runs on the viewer's own device and sends nothing anywhere.
// It reads each camera's video from Caltrans itself, so it goes on while the page is in the background.
{const{T,ph,E}=self.TC,$=i=>document.getElementById(i),HOUR=36e5,KEY="tahoe-count",B=new URL("count/",location.href).href,NAMES={car:"Cars, SUVs and vans",pickup:"Pickups",truck:"Big trucks and buses"};
let S={};try{S=JSON.parse(localStorage.getItem(KEY)||"{}")}catch(e){}T.forEach((q,i)=>q.cr=i<4?1:0);for(const q of T){const s=S[q.c.id]||(S[q.c.id]={n:[],w:{}});q.cn=s;}
let on=false,ready=false,lock=0,err="",W=[],only="",turns=false,picked=0,free=0;/* where cars look small, only the part of the picture with the road is read: left, top, width, height */const ZONES={hwy50atmeyers:[0,.22,.56,.56],hwy50atwrightslake1:[.18,.4,.42,.6],hwy50atwrightslake2:[.36,.3,.62,.7]};const TURN=self.TC.turn||18e4,ONK="tahoe-count-on",flag=v=>{try{v?localStorage.setItem(ONK,"1"):localStorage.removeItem(ONK)}catch(e){}};
const trim=()=>{const n=Date.now();for(const q of T){q.cn.n=q.cn.n.filter(e=>n-e[0]<HOUR);for(const m in q.cn.w)if(n-m*6e4>HOUR)delete q.cn.w[m]}};
const read=()=>{try{const x=JSON.parse(localStorage.getItem(KEY)||"{}");for(const q of T)if(x[q.c.id])q.cn=S[q.c.id]=x[q.c.id]}catch(e){}};
const save=()=>{if(!on)return;trim();try{localStorage.setItem(KEY,JSON.stringify(S))}catch(e){}};
const mins=q=>Math.min(60,Object.values(q.cn.w).reduce((a,b)=>a+b,0)/60),of=i=>T.find(q=>q.c.id==i);
// Each helper is one worker. The first uses the graphics chip where that works. A laptop gets up to three more, one processor core each
const helper=()=>{const h={w:new Worker(B+"count-worker.js?v=5"),ready:false,ms:0,sent:""},w=h.w;W.push(h);w.onerror=()=>{if(ready){W=W.filter(x=>x!=h);w.terminate();for(const q of T)if(q.ci==h)q.ci=0;return}err="The counter could not start in this browser.";stop();show()};
 w.onmessage=e=>{const m=e.data;if(m.ready){h.ready=true;h.ms=m.ms*1.15;if(!ready&&!ph())for(let i=Math.min(4,(navigator.hardwareConcurrency||2)>>1);i>1;i--)helper();ready=true;pick();show()}if(m.err&&!h.ready)w.onerror();
  if(m.done)h.ms=h.ms*.97+m.ms*.03;if(m.w){const q=of(m.w.id),k=Math.floor(Date.now()/6e4);q.cn.w[k]=(q.cn.w[k]||0)+m.w.s;q.cn.t=m.w.t;q.got=Date.now()}
  if(m.n){of(m.n.id).cn.n.push([Date.now(),m.n.kind]);show()}
  if(m.nodec){err="This browser can't read the cameras' video for counting. An up-to-date Chrome or Safari can.";stop();show()}if(m.down){const q=of(m.down);if(q.ci==h){q.dn=Date.now();q.ci=0;pick()}}if(Date.now()-picked>5e3){pick();save()}};
 w.postMessage({zones:ZONES});w.postMessage({go:{base:B,gpu:!ph()&&!ready}})};
const pick=()=>{ // which cameras this device can keep up with, at five looks a second each
 if(!on)return;const n=picked=Date.now(),live=T.filter(q=>only?q.c.id==only:!(n-q.dn<12e4)&&(!ph()||q.want));for(const q of T)if(!live.includes(q))q.ci=0;
 // more cameras than this device can follow: they take turns, three minutes each
 turns=ready&&live.some(q=>!q.ci);if(turns)for(const q of live)if(q.ci&&n-q.ct>TURN)q.ci=0;live.sort((a,b)=>(a.cr||0)-(b.cr||0)||!!b.on-!!a.on);
 for(const q of live)if(q.ci)q.cr=n;for(const h of W){if(!h.ready)continue;const cap=Math.max(1,Math.floor(900/Math.max(4,h.ms)/5)),mine=live.filter(q=>q.ci==h);while(mine.length>cap+1)mine.pop().ci=0;for(let k=mine.length;k<cap;k++){const q=live.find(q=>!q.ci);if(!q)break;q.ci=h;q.ct=q.cr=n;mine.push(q)}
  const c=mine.map(q=>({id:q.c.id,u:q.u,t:q.cn.t||0})),fps=Math.max(5,Math.min(8,Math.floor(900/Math.max(4,h.ms)/(c.length||1)))),k=c.map(x=>x.id).sort().join();if(k!=h.sent){h.sent=k;h.w.postMessage({cams:c,fps})}}};
const stop=()=>{save();on=false;ready=false;flag(0);for(const h of W)h.w.terminate();W=[];for(const q of T)q.ci=q.got=0;turns=false;if(lock)lock.release().catch(()=>{});lock=0;if(free)free();free=0};
const awake=async()=>{try{if(on&&!document.hidden&&navigator.wakeLock)lock=await navigator.wakeLock.request("screen")}catch(e){}};
const num=n=>n.toLocaleString("en-US");
const show=()=>{trim();const R=T.map(q=>{const n=q.cn.n,k={car:0,pickup:0,truck:0};for(const e of n)k[e[1]]=(k[e[1]]||0)+1;return{q,n:n.length,k,m:mins(q)}}).filter(r=>r.m>=.25||r.q.got&&r.q.ci);
 $("cntB").textContent=on?"Stop counting":"Count the cars";$("cntB").setAttribute("aria-pressed",on);
 const c=T.filter(q=>q.ci&&Date.now()-q.got<6e4).length,keep=ph()?" Keep this page on your screen.":" It keeps counting while you use other tabs, as long as this one stays open and the computer stays awake.";
 $("cntS").textContent=err||(!on?R.length?"Stopped. These are the counts this device made in the past hour.":"":!ready?`Getting ready. The first time, this downloads about ${ph()?"30":"40"} MB.`:!c?only&&Date.now()-of(only).dn<9e4?`${of(only).c.n} is not playing right now. Trying again.`:"Reading the video.":(only?`Counting at ${of(only).c.n}.`:`Counting on ${c} camera${c>1?"s":""}.${turns?ph()?" The ones on your screen take turns.":" Cameras take turns of 3 minutes, because this device can't follow them all at once.":""}`)+keep);
 $("cntL").innerHTML=R.length?`<tr><th scope="col">Camera</th><th scope="col">Counted, past hour</th>${Object.values(NAMES).map(n=>`<th scope="col">${n}</th>`).join("")}<th scope="col">Watched</th><th scope="col">An hour at this pace</th></tr>`+R.map(r=>`<tr><th scope="row">${E(r.q.c.n)}</th><td><b>${num(r.n)}</b></td><td>${r.k.car}</td><td>${r.k.pickup}</td><td>${r.k.truck}</td><td>${r.m<1?"under 1":Math.round(r.m)} min</td><td>${r.m<3?"Too soon":"about "+num(r.m>=57?r.n:Math.round(r.n/r.m*60))}</td></tr>`).join(""):"";$("cntL").hidden=!R.length;$("cntN").hidden=!R.length&&!on;
 for(const r of T){let e=r.d.querySelector("em");if(!e){e=document.createElement("em");r.d.insertBefore(e,r.d.lastChild)}const x=R.find(y=>y.q==r);e.textContent=x?`${num(x.n)} counted in ${x.m<1?"under 1":Math.round(x.m)} min`:"";e.hidden=!x}};
const begin=()=>{read();on=true;flag(1);helper();awake();show()};
$("cntB").onclick=()=>{err="";if(on){stop();return show()}if(!navigator.locks)return begin();
 // one tab counts at a time
 navigator.locks.request("tahoe-count",{ifAvailable:true},l=>{if(!l){err="Another tab of this page is counting. Its numbers show here too.";show();return}return new Promise(r=>{free=r;begin()})}).catch(()=>{if(!on)begin()})};
{const P=document.createElement("select");P.id="cntP";P.className="btn";P.setAttribute("aria-label","Which camera to count at");P.innerHTML='<option value="">All cameras</option>'+T.map(q=>`<option value="${E(q.c.id)}">${E(q.c.n)}</option>`).join("");$("cntB").after(P);P.onchange=()=>{only=P.value;pick();show()}}
document.addEventListener("visibilitychange",()=>{if(on&&!document.hidden)awake()});
setInterval(()=>{if(!on)read();pick();show()},3000);setInterval(save,1e4);show();if(!self.TC.idle)$("cntB").click()}
