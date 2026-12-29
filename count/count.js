// The car counter. Loaded only when someone presses "Count the cars". Runs on the viewer's own device and sends nothing anywhere.
{const{T,ph,E}=self.TC,$=i=>document.getElementById(i),HOUR=36e5,KEY="tahoe-count",B=new URL("count/",location.href).href,NAMES={car:"Cars, SUVs and vans",pickup:"Pickups",truck:"Big trucks and buses"};
let S={};try{S=JSON.parse(localStorage.getItem(KEY)||"{}")}catch(e){}T.forEach((q,i)=>q.cr=i<4?1:0);for(const q of T){const s=S[q.c.id]||(S[q.c.id]={n:[],w:{}});q.cn=s;q.cs=0;q.cl=-1;q.cw=0}
let on=false,ready=false,lock=0,err="",W=[],only="",turns=false;const TURN=self.TC.turn||18e4;
// Each helper is one worker. A device without a usable graphics chip gets up to three, one processor core each
const trim=()=>{const n=Date.now();for(const q of T){q.cn.n=q.cn.n.filter(e=>n-e[0]<HOUR);for(const m in q.cn.w)if(n-m*6e4>HOUR)delete q.cn.w[m]}};
const mins=q=>Math.min(60,Object.values(q.cn.w).reduce((a,b)=>a+b,0)/60);
const helper=()=>{const h={w:new Worker(B+"count-worker.js"),ready:false,ms:0,out:0},w=h.w;W.push(h);w.onerror=()=>{if(ready){W=W.filter(x=>x!=h);w.terminate();for(const q of T)if(q.ci==h)q.ci=q.cb=0;return}err="The counter could not start in this browser.";stop();show()};
 w.onmessage=e=>{const m=e.data,q=T.find(q=>q.c.id==(m.done||m.id||m.n&&m.n.id));if(m.ready){h.ready=true;h.ms=m.ms;if(!ready&&m.ready=="cpu"&&!ph())for(let i=Math.min(3,(navigator.hardwareConcurrency||2)>>1);i>1;i--)helper();ready=true;pick();show()}if(m.err){if(!h.ready)w.onerror();else if(q){q.cb=0;h.out=Math.max(0,h.out-1)}}
  if(m.done&&q){q.cb=0;h.out=Math.max(0,h.out-1);h.ms=h.ms*.95+m.ms*.05;q.cd=Date.now();const k=Math.floor(q.cd/6e4),d=Math.min(1.5,(q.cd-(q.cp||q.cd))/1e3);q.cp=q.cd;q.cn.w[k]=Math.min(60,(q.cn.w[k]||0)+d)}
  if(m.n&&q){q.cn.n.push([Date.now(),m.n.kind]);show()}};
 w.postMessage({go:{base:B,gpu:!ph()&&!ready}})};
const pick=()=>{ // which cameras this device can keep up with, at five looks a second each. Once chosen, a camera stays
 const n=Date.now(),can=T.filter(q=>q.on&&q.v.videoWidth&&(!ph()||q.want)),live=can.filter(q=>!only||q.c.id==only);for(const q of T)if(!live.includes(q))q.ci=0;
 // more cameras than this device can follow: they take turns, three minutes each
 turns=live.some(q=>!q.ci)&&!!ready;if(turns)for(const q of live)if(q.ci&&n-q.ct>TURN)q.ci=0;live.sort((a,b)=>(a.cr||0)-(b.cr||0));
 for(const q of live)if(q.ci)q.cr=n;for(const h of W){if(!h.ready)continue;const cap=Math.max(1,Math.floor(850/Math.max(4,h.ms)/5)),mine=live.filter(q=>q.ci==h);if(mine.length>cap+1)mine.at(-1).ci=0;for(let k=mine.length;k<cap;k++){const q=live.find(q=>!q.ci);if(!q)break;q.ci=h;q.cb=0;q.ct=q.cr=q.cd=q.cp=n}}};
const step=async()=>{if(!on)return;setTimeout(step,25);if(!ready||document.hidden)return;const n=performance.now(),c=T.filter(q=>q.ci&&q.ci.out<2&&!q.cb&&n-q.cs>140&&q.v.currentTime!=q.cl&&q.v.readyState>1).sort((a,b)=>a.cs-b.cs)[0];if(!c)return;c.cs=n;c.cl=c.v.currentTime;c.cb=1;const h=c.ci;h.out++;try{const t=c.cl,f=await createImageBitmap(c.v);h.w.postMessage({f:{id:c.c.id,t,bmp:f}},[f])}catch(e){c.cb=0;h.out--}};
const stop=()=>{on=false;ready=false;for(const h of W)h.w.terminate();W=[];for(const q of T)q.ci=q.cb=0;turns=false;if(lock)lock.release().catch(()=>{});lock=0};
const awake=async()=>{try{if(on&&!document.hidden&&navigator.wakeLock)lock=await navigator.wakeLock.request("screen")}catch(e){}};
const nm=i=>T.find(q=>q.c.id==i).c.n,num=n=>n.toLocaleString("en-US");
const show=()=>{trim();const R=T.map(q=>{const n=q.cn.n,k={car:0,pickup:0,truck:0};for(const e of n)k[e[1]]=(k[e[1]]||0)+1;return{q,n:n.length,k,m:mins(q)}}).filter(r=>r.m>=.25||r.q.ci);
 $("cntB").textContent=on?"Stop counting":"Count the cars";$("cntB").setAttribute("aria-pressed",on);
 const c=T.filter(q=>q.ci).length,l=T.filter(q=>q.on&&(!ph()||q.want)).length;
 $("cntS").textContent=err||(!on?R.length?"Stopped. These are the counts this device made in the past hour.":"":!ready?`Getting ready. The first time, this downloads about ${ph()?"30":"40"} MB.`:!l?"No camera is playing right now, so there is nothing to count.":only&&!c?`${nm(only)} is not playing right now.`:only?`Counting at ${nm(only)}.`:`Counting on ${c} of the ${l} cameras playing now.`+(only?"":turns&&c<l?ph()?" They take turns.":" They take turns of 3 minutes, because this device can't follow them all at once.":""));
 $("cntL").innerHTML=R.length?`<tr><th scope="col">Camera</th><th scope="col">Counted, past hour</th>${Object.values(NAMES).map(n=>`<th scope="col">${n}</th>`).join("")}<th scope="col">Watched</th><th scope="col">An hour at this pace</th></tr>`+R.map(r=>`<tr><th scope="row">${E(r.q.c.n)}</th><td><b>${num(r.n)}</b></td><td>${r.k.car}</td><td>${r.k.pickup}</td><td>${r.k.truck}</td><td>${r.m<1?"under 1":Math.round(r.m)} min</td><td>${r.m<3?"Too soon":"about "+num(r.m>=57?r.n:Math.round(r.n/r.m*60))}</td></tr>`).join(""):"";$("cntL").hidden=!R.length;$("cntN").hidden=!R.length&&!on;
 for(const r of T){let e=r.d.querySelector("em");if(!e){e=document.createElement("em");r.d.insertBefore(e,r.d.lastChild)}const x=R.find(y=>y.q==r);e.textContent=x?`${num(x.n)} counted in ${x.m<1?"under 1":Math.round(x.m)} min`:"";e.hidden=!x}};
$("cntB").onclick=()=>{err="";if(on)stop();else{on=true;helper();step();awake()}show()};
{const P=document.createElement("select");P.id="cntP";P.className="btn";P.setAttribute("aria-label","Which camera to count at");P.innerHTML='<option value="">All cameras</option>'+T.map(q=>`<option value="${E(q.c.id)}">${E(q.c.n)}</option>`).join("");$("cntB").after(P);P.onchange=()=>{only=P.value;if(on)pick();show();if(only&&ph())T.find(q=>q.c.id==only).d.scrollIntoView({block:"center"})}}
document.addEventListener("visibilitychange",()=>{if(on&&!document.hidden){awake();for(const q of T)q.cp=Date.now()}});
setInterval(()=>{if(on)pick();show()},3000);setInterval(()=>{trim();try{localStorage.setItem(KEY,JSON.stringify(S))}catch(e){}},1e4);show();if(!self.TC.idle)$("cntB").click()}
