// Counts lights that travel up a straightened road strip (S along, U across), at one place on it (gate). A vehicle is a slanted streak in place against time:
// for each moment and speed the streak through the gate is summed up. Glare, wipers of light and lamps that stand still make no such streak. No neural net.
// o: g gate and w half length of the streak, both in cells; thr brightness over the background; ok least share of the streak that must be there; v speeds in cells a second; gap seconds between two vehicles
function laneCounter(S,U,o={}){o={g:S/2,w:22,thr:24,ok:.5,v0:5,v1:80,gap:.9,...o};const N=S*U,bg=new Float32Array(N),dv=new Float32Array(N).fill(4),HZ=8,LAG=Math.round(HZ*Math.min(6,o.w/o.v0)),V=[];for(let v=o.v0;v<=o.v1;v*=1.16)V.push(v);
 const j0=Math.max(0,Math.round(o.g-o.w)),j1=Math.min(S-1,Math.round(o.g+o.w)),J=j1-j0+1,LEN=2*LAG+HZ*4,buf=[];let last=-1,first=-1,k0=0;const sc=[],done=[];
 return{ev:[],step(t,v){if(first<0){first=t;for(let i=0;i<N;i++)bg[i]=v[i]}if(last>=0&&(t-last>3||t<last-1)){buf.length=0;sc.length=0;first=t;k0=0}last=t;
  const early=t-first<8,rb=early?2:.7,P=new Float32Array(J);for(let i=0;i<N;i++){const d=v[i]-bg[i],a=Math.abs(d);bg[i]+=Math.max(-rb,Math.min(rb,d*.15));dv[i]+=((a<30?a:0)-dv[i])*.02}
  for(let j=j0;j<=j1;j++){let m=0;for(let u=0;u<U;u++){const i=j*U+u,z=v[i]-bg[i]-2.5*dv[i];if(z>m)m=z}P[j-j0]=m}
  const out=[];/* even steps in time */const want=Math.floor((t-first)*HZ);while(k0<=want){buf.push({P,t:first+k0/HZ});k0++;if(buf.length>LEN)buf.shift();const e=this.look();if(e)out.push(...e)}return out},
 look(){const n=buf.length-1-LAG-4;if(n<LAG)return 0;const D=4;let best=0,bv=0;const at=(j,x)=>{const i=Math.floor(x),f=x-i;if(i<0||i+1>=buf.length)return 0;return buf[i].P[j]*(1-f)+buf[i+1].P[j]*f};
  for(const v of V){let s=0,c=0;for(let j=0;j<J;j+=2){const x=n+(j+j0-o.g)/v*HZ;if(x<0||x>=buf.length-1)continue;c++;const y=at(j,x);if(y<o.thr*.4)continue;const wd=Math.max(D,Math.min(12,HZ*6/v)),r=y-.5*(at(j,Math.max(0,x-wd))+at(j,Math.min(buf.length-2,x+wd)));s+=Math.max(0,Math.min(1,r/o.thr))}if(c<J*.35)continue;s/=c;if(s>best){best=s;bv=v}}
  sc.push({t:buf[n].t,s:best,v:bv});if(sc.length>HZ*14)sc.shift();
  // the best moment among its neighbours
  const m=sc.length-1-Math.round(HZ*1.6);if(m<1)return 0;const q=sc[m];if(q.s<o.ok)return 0;const gp=x=>Math.max(o.gap,Math.min(2.5,7/x.v));for(let i=Math.max(0,m-HZ*2);i<sc.length;i++)if(i!=m&&Math.abs(sc[i].t-q.t)<gp(q)*.6&&(sc[i].s>q.s||sc[i].s==q.s&&i<m))return 0;
  if(done.some(d=>q.t-d.t<gp(q)))return 0;done.push(q);if(done.length>9)done.shift();this.ev.push(q);return[q]}}}
if(typeof L!="undefined"){L.laneCounter=laneCounter;L.count=(id,ch="r",o={},st=1)=>{const R=L.strips[id],c=laneCounter(L.S,L.U,o),t0=performance.now();for(let i=0;i<R.t.length;i+=st)c.step(R.t[i],R[ch][i]);R.ms=(performance.now()-t0)/R.t.length*st;return c.ev};
L.go=(id,ch="r",o={},parts=[[0,144],[140,284],[280,424]],keep)=>{const ev=L.count(id,ch,o,1),old=((L.res.old||{})[id]||{ev:[]}).ev.filter(e=>e[2]),y=(L.S-(o.g||L.S/2))*1.6;if(!keep)out.replaceChildren();for(const[a,b]of parts)L.see(id,ch,a,b,806/(b-a),2,[...ev.map(e=>[e.t,"#f0f",y-7,14]),...old.map(e=>[e[0],"#fff",2,12])]);return[ev.length,old.length,L.strips[id].ms.toFixed(2),ev.map(e=>e.t.toFixed(0)+":"+e.s.toFixed(2).slice(1)+"v"+e.v.toFixed(0)).join(" ")]}}
