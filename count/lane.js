// counts lights that travel up a straightened road strip (S along, U across). One value per point and look, 0 to 255. No neural net
// o: thr least brightness over the background, move least share of the strip to travel, gap closest two vehicles can be (cells)
function laneCounter(S,U,o={}){o={thr:26,move:.34,min:5,gap:9,merge:7,...o};const N=S*U,bg=new Float32Array(N),dv=new Float32Array(N).fill(4);let n=0,last=-1,T=[],id=0;const seen=[];
 return{ev:[],tr:()=>T,step(t,v){
  const dt=last<0?.125:t-last;if(dt<=0)return[];if(dt>3)T=[];last=t;const warm=n<1;n++;const rb=n<60?3:Math.min(1.2,5*dt),P=new Float32Array(S),C=new Float32Array(S);
  for(let i=0;i<N;i++){if(warm){bg[i]=v[i];continue}const d=v[i]-bg[i],a=Math.abs(d);bg[i]+=Math.max(-rb,Math.min(rb,d*.2));dv[i]+=((a<30?a:0)-dv[i])*.02}
  let glow=0;for(let j=0;j<S;j++){let m=0,su=0,s=0;for(let u=0;u<U;u++){const i=j*U+u,z=v[i]-bg[i]-2.5*dv[i];if(z>0){if(z>m)m=z;su+=z*z*u;s+=z*z}}P[j]=m;C[j]=s?su/s/(U-1):.5}
  // peaks along the road
  const Q=[];for(let j=1;j<S-1;j++){const p=P[j];if(p<o.thr||p<P[j-1]||p<=P[j+1])continue;let lo=p;Q.push({j,p,u:C[j]})}Q.sort((a,b)=>b.p-a.p);const K=[];for(const q of Q){if(K.some(k=>{const d=Math.abs(k.j-q.j);if(d<o.merge)return true;if(d>o.merge*5)return false;let m=1e9;for(let j=Math.min(k.j,q.j);j<=Math.max(k.j,q.j);j++)m=Math.min(m,P[j]);return m>.72*q.p}))continue;K.push(q);if(K.length>14)break}
  // follow
  const c=[];for(const k of T){const d=t-k.t,x=k.x+k.v*d;for(const q of K){const e=Math.abs(q.j-x),lim=k.n<3?6+45*d:4+Math.abs(k.v)*d*.6+14*d;if(e<lim&&Math.abs(q.u-k.u)<.55)c.push([e/lim+Math.abs(q.u-k.u)*.6+Math.abs(Math.log((q.p+10)/(k.p+10)))*.2,k,q])}}c.sort((a,b)=>a[0]-b[0]);const ut=new Set,uq=new Set;for(const[,k,q]of c){if(ut.has(k)||uq.has(q))continue;ut.add(k);uq.add(q);const d=t-k.t,v1=(q.j-k.x)/d;k.v+=(v1-k.v)*(k.n<2?1:.25);k.x=k.n<3?q.j:k.x+k.v*0+(q.j-k.x)*.8;k.u+=(q.u-k.u)*.3;k.p+=(q.p-k.p)*.3;k.t=t;k.n++;k.h.push([t,q.j,q.u,q.p])}
  for(const q of K)if(!uq.has(q))T.push({id:++id,x:q.j,v:0,u:q.u,p:q.p,t,n:1,h:[[t,q.j,q.u,q.p]],hit:0});
  const out=[];for(const k of T)if(!k.hit&&k.t==t&&k.n>=o.min){const a=k.h[0],go=k.x-a[1],up=k.h.reduce((s,h,i)=>i?s+(h[1]>=k.h[i-1][1]?1:0):0,0)/(k.h.length-1);if(go<o.move*S||up<.7||t-a[0]<.35||t-a[0]>40)continue;
    // straight enough: speed neither jumps nor stops
    const mid=k.h[k.h.length>>1],vv=go/(t-a[0]);if(vv<(o.vmin||2.5))continue;k.hit=t;
    const same=seen.filter(s=>t-s.t<12&&s.k!=k).some(s=>{let m=0,z=0;for(const h of k.h){const g=near(s.k.h,h[0]);if(g===null)continue;m++;if(Math.abs(g[0]-h[1])<o.gap&&Math.abs(g[1]-h[2])<.6)z++}return m>=3&&z>=.5*m||m<3&&link(s.k,k,o)});if(same)continue;seen.push({t,k});if(seen.length>30)seen.shift();const e={t,t0:a[0],n:k.n,v:vv,u:k.u,p:k.p,d:t-a[0]};out.push(e);this.ev.push(e)}
  T=T.filter(k=>t-k.t<(k.n>8?1.6:.7));return out}}}
const near=(h,t)=>{let b=0,d=.13;for(const q of h){const e=Math.abs(q[0]-t);if(e<d){d=e;b=q}}return b?[b[1],b[2]]:null};
// one vehicle lost for a moment and found again further up
const link=(a,b,o)=>{const x=a.h.at(-1),y=b.h[0],d=y[0]-x[0];if(d<-.3||d>3)return false;return Math.abs(x[1]+a.v*d-y[1])<o.gap+Math.abs(a.v)*d*.4&&Math.abs(x[2]-y[2])<.6};
if(typeof L!="undefined"){L.laneCounter=laneCounter;L.count=(id,ch="r",o={},st=1)=>{const R=L.strips[id],c=laneCounter(L.S,L.U,o),t0=performance.now();for(let i=0;i<R.t.length;i+=st)c.step(R.t[i],R[ch][i]);R.ms=(performance.now()-t0)/R.t.length*st;return c.ev}}
