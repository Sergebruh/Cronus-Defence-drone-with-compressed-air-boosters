// Model page, Studies: a one-parameter sweep and a Monte Carlo study over the estimated inputs. The flights run in Web
// Workers (study.js), several at once; if workers are not allowed they run on the page in short slices. Every number shown
// comes back from those flights.
(function(){'use strict';
const Ph=window.DartPhys,P=Ph.P,el=id=>document.getElementById(id),FONT='"Inter",system-ui,sans-serif';
const INK='#F5F7FA',MUT='#A8B7CA',DIM='#7C8CA3',BLUE='#397BFF',BLUE2='#6FA0FF',WARN='#E8DE9C';
const fmt=(v,d=0)=>{const s=Math.abs(v).toFixed(d);return(v<0&&+s!==0?'−':'')+s};
// parameters that can be swept: key in the model (k is the booster intensity), label, unit, display scale, default span
const SWP=[['regBar','Regulator set pressure','bar',1,20,60],['tankBar','Tank fill pressure','bar',1,150,350],['throatMm','Nozzle throat diameter','mm',1,1.5,3.5],
 ['k','Booster intensity','%',100,0.2,1],['CdArm','Arm crossflow drag coefficient','',1,0.4,1.3],['CdMot','Motor bell drag coefficient','',1,0.3,0.9],
 ['T0','Static thrust, four props','N',1,80,130],['eta','Nozzle velocity efficiency','',1,0.85,0.97],['tempC','Air temperature','°C',1,-10,40],['elev','Field elevation','m',1,0,2000]];
// estimated inputs of the Monte Carlo study: key, label, low, high (uniform); the nominal is the model's own value
const gci=Ph.cfd?Ph.cfd.u:0.07;
const MCI=[['Cd','Nozzle discharge coefficient',0.95,0.99],['eta','Nozzle velocity efficiency',0.88,0.95],['CdArm','Arm crossflow drag coefficient',0.9,1.3],
 ['CdMot','Motor bell drag coefficient',0.4,0.8],['leak','Leakage and protuberance share',0.03,0.08],['Qpod','Pod interference factor',1.1,1.5],
 ['hInK','Tank wall heat transfer factor',0.5,2],['kDroop','Regulator droop, MPa per kg/s',P.kDroop*0.5,P.kDroop*1.5,1e-6],['T0','Static thrust, four props',P.T0*0.9,P.T0*1.1],
 ['Vp','Prop pitch speed',P.Vp*0.95,P.Vp*1.05],['cfdScale','Fuselage drag factor (OpenFOAM grid uncertainty)',1-gci,1+gci]];
// ---------- workers ----------
const NW=Math.max(1,Math.min(4,(navigator.hardwareConcurrency||2)-1));
let poolOK=null;
const base=()=>({tempC:P.tempC,elev:P.elev,rh:P.rh,fuseCfd:P.fuseCfd,tankBar:P.tankBar,regBar:P.regBar,throatMm:P.throatMm});
// run a list of cases on a pool of its own (so a sweep and a Monte Carlo study can run at once); onRes(i, result) for each,
// onDone(stopped) at the end; returns a stop function
function runCases(cases,onRes,onDone){let next=0,done=0,stopped=false,ws=[];const b=base();
  const end=st=>{if(stopped)return;stopped=true;ws.forEach(w=>w.terminate());ws=[];onDone(st)};
  const local=()=>{const S=window.CronusStudy;S.base(b);const slice=()=>{if(stopped)return;const t0=performance.now();
      while(next<cases.length&&performance.now()-t0<30){const i=next++;onRes(i,S.run(cases[i]));done++}
      if(next<cases.length)setTimeout(slice,0);else{S.base(base());end(false)}};slice()};
  if(poolOK!==false){try{for(let i=0;i<Math.min(NW,cases.length);i++)ws.push(new Worker('study.js'));poolOK=true}catch(e){ws=[];poolOK=false}}
  if(!ws.length){local();return()=>end(true)}
  let failed=false;
  ws.forEach(w=>{w.onmessage=e=>{if(stopped)return;onRes(e.data.i,e.data.r);done++;if(next<cases.length){const i=next++;w.postMessage({c:cases[i],i})}else if(done===cases.length)end(false)};
    w.onerror=e=>{e.preventDefault&&e.preventDefault();if(failed||stopped)return;failed=true;ws.forEach(x=>x.terminate());ws=[];poolOK=false;next=done;local()};
    w.postMessage({base:b});if(next<cases.length){const i=next++;w.postMessage({c:cases[i],i})}});
  return()=>end(true)}
// ---------- charts ----------
const prep=c=>{const dpr=Math.min(devicePixelRatio,2),W=c.clientWidth,H=c.clientHeight;
  if(c.width!==Math.round(W*dpr)||c.height!==Math.round(H*dpr)){c.width=Math.round(W*dpr);c.height=Math.round(H*dpr)}
  const x=c.getContext('2d');x.setTransform(dpr,0,0,dpr,0,0);x.clearRect(0,0,W,H);x.font='500 11px '+FONT;x.lineJoin='round';x.lineCap='round';return[x,W,H]};
const nice=(a,b,n=5)=>{if(b-a<1e-9){a-=0.5;b+=0.5}const r=(b-a)/n,p=Math.pow(10,Math.floor(Math.log10(r))),m=r/p,st=(m<1.5?1:m<3?2:m<7?5:10)*p;return[Math.floor(a/st)*st,Math.ceil(b/st)*st,st]};
const dd=st=>st>=1?0:st>=0.1?1:st>=0.01?2:3;
const L=44,R=10,T=22,B=24;
function frame(cx,W,H,xa,ya,xu,yu){const[x0,x1,xs]=xa,[y0,y1,ys]=ya,X=v=>L+(W-L-R)*(v-x0)/(x1-x0),Y=v=>T+(H-T-B)*(1-(v-y0)/(y1-y0));
  cx.lineWidth=1;cx.textBaseline='middle';for(let v=y0;v<=y1+ys*1e-6;v+=ys){const y=Math.round(Y(v))+.5;cx.strokeStyle='rgba(255,255,255,.06)';cx.beginPath();cx.moveTo(L,y);cx.lineTo(W-R,y);cx.stroke();
    cx.fillStyle=DIM;const s=fmt(v,dd(ys));cx.fillText(s,L-8-cx.measureText(s).width,y)}
  cx.textBaseline='alphabetic';cx.fillStyle=DIM;cx.fillText(yu,L-8-cx.measureText(yu).width,10);
  for(let v=x0;v<=x1+xs*1e-6;v+=xs){const s=fmt(v,dd(xs))+(xu&&v+xs>x1+xs*1e-6?' '+xu:'');cx.fillText(s,Math.max(L-4,Math.min(W-R-cx.measureText(s).width,X(v)-cx.measureText(s).width/2)),H-6)}
  return[X,Y]}
const save=(name,txt)=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([txt],{type:'text/csv'}));a.download=name;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},500)};
const head=()=>['# Cronus parameter study. Simulated values, not measurements: no Cronus has been built or flown.',
  `# scenario: props climb and cruise, both boosters opened at ${window.CronusStudy.T_FIRE} s, run to ${window.CronusStudy.T_END} s, ${window.CronusStudy.DT*1000} ms steps`,
  `# atmosphere: ${fmt(P.tempC)} C, ${fmt(P.elev)} m, ${fmt(P.rh*100)} % relative humidity; fuselage drag: ${P.fuseCfd?'OpenFOAM table':'handbook'}`];
// ---------- sweep ----------
const swp=el('swp'),swa=el('swa'),swb=el('swb'),swn=el('swn'),swo=el('swo'),swr=el('swr'),swc=el('swc'),sws=el('sws'),swg=el('swg');
SWP.forEach(([k,n,u],i)=>{const o=document.createElement('option');o.value=i;o.textContent=n+(u?', '+u:'');swp.appendChild(o)});
const spDef=()=>{const d=SWP[+swp.value];swa.value=+(d[4]*d[3]).toPrecision(6);swb.value=+(d[5]*d[3]).toPrecision(6)};spDef();
const nomOf=d=>d[0]==='k'?1:P[d[0]];
let SW=null,swStop=null;
swp.addEventListener('change',()=>{spDef()});swo.addEventListener('change',()=>drawSw());
swr.addEventListener('click',()=>{if(swStop){swStop();return}
  const d=SWP[+swp.value],a=+swa.value/d[3],b=+swb.value/d[3],n=Math.max(2,Math.min(21,Math.round(+swn.value)||9));
  if(!isFinite(a)||!isFinite(b)||a===b){sws.textContent='Give two different values.';return}
  const xs=[...Array(n)].map((_,i)=>a+(b-a)*i/(n-1)),cases=xs.map(x=>d[0]==='k'?{k:x}:{set:{[d[0]]:x}});
  SW={d,xs,r:Array(n).fill(null),nom:nomOf(d)};swc.disabled=true;swr.textContent='Stop';let got=0;const t0=performance.now();
  sws.textContent=`0 of ${n} flights`;drawSw();
  swStop=runCases(cases,(i,r)=>{SW.r[i]=r;got++;sws.textContent=`${got} of ${n} flights`;drawSw()},stopped=>{swStop=null;swr.textContent='Run sweep';
    sws.textContent=stopped?`Stopped after ${got} of ${n} flights.`:`${n} flights in ${fmt((performance.now()-t0)/1000,1)} s${poolOK?`, ${NW} at a time in the background`:', on the page'}.`+(SW.r.some(r=>r&&!r.ok)?' Some cases failed the model’s checks and are left out.':'');
    swc.disabled=!got;tableSw()})});
function drawSw(){if(!swg.clientWidth)return;const[cx,W,H]=prep(swg);if(!SW){cx.fillStyle=DIM;cx.fillText('Choose a parameter and a range, then run.',L,H/2);return}
  const k=swo.value,d=SW.d,pts=SW.xs.map((x,i)=>[x*d[3],SW.r[i]&&SW.r[i].ok?SW.r[i][k]:null]).filter(p=>p[1]!=null);
  const xa=nice(Math.min(SW.xs[0],SW.xs[SW.xs.length-1])*d[3],Math.max(SW.xs[0],SW.xs[SW.xs.length-1])*d[3],Math.max(3,Math.round((W-L-R)/80)));
  const ys=pts.map(p=>p[1]),ya=nice(ys.length?Math.min(...ys):0,ys.length?Math.max(...ys):1,4);
  const[X,Y]=frame(cx,W,H,xa,ya,d[2],{peak:'km/h',gain:'km/h',v0:'km/h',imp:'N·s'}[k]);
  const xn=SW.nom*d[3];if(xn>=xa[0]&&xn<=xa[1]){cx.strokeStyle='rgba(242,163,58,.6)';cx.setLineDash([3,4]);cx.beginPath();cx.moveTo(Math.round(X(xn))+.5,T);cx.lineTo(Math.round(X(xn))+.5,H-B);cx.stroke();cx.setLineDash([]);
    cx.fillStyle=WARN;const s='model value';cx.fillText(s,Math.min(W-R-cx.measureText(s).width,X(xn)+5),T+8)}
  pts.sort((p,q)=>p[0]-q[0]);cx.strokeStyle=BLUE;cx.lineWidth=2;cx.beginPath();pts.forEach((p,i)=>i?cx.lineTo(X(p[0]),Y(p[1])):cx.moveTo(X(p[0]),Y(p[1])));cx.stroke();
  cx.fillStyle=BLUE2;pts.forEach(p=>{cx.beginPath();cx.arc(X(p[0]),Y(p[1]),3,0,6.283);cx.fill()})}
function tableSw(){const d=SW.d;el('swt').hidden=false;el('swth').textContent=d[1]+(d[2]?', '+d[2]:'');
  el('swt').tBodies[0].innerHTML=SW.xs.map((x,i)=>{const r=SW.r[i];return`<tr><td>${String(+(x*d[3]).toFixed(3)).replace('-','−')}</td>`+(r&&r.ok?`<td>${fmt(r.peak,1)}</td><td>${fmt(r.gain,1)}</td><td>${fmt(r.imp,1)}</td><td>${fmt(r.v0,1)}</td>`:'<td colspan="4">'+(r?'failed the model’s checks':'not run')+'</td>')+'</tr>'}).join('')}
swc.addEventListener('click',()=>{if(!SW)return;const d=SW.d;save('cronus-sweep-'+d[0]+'.csv',[...head(),`# swept: ${d[1]} (${d[0]}), model value ${+(SW.nom*d[3]).toPrecision(6)}${d[2]?' '+d[2]:''}`,
  `${d[0]}${d[2]?' ('+d[2]+')':''},peak (km/h),gain (km/h),impulse both (N s),cruise before boost (km/h),charge both (g),ok`,
  ...SW.xs.map((x,i)=>{const r=SW.r[i];return[+(x*d[3]).toPrecision(7),...(r?[r.peak,r.gain,r.imp,r.v0,r.charge].map(v=>+v.toPrecision(7)):['','','','','']),r?r.ok:''].join(',')})].join('\n')+'\n')});
// ---------- Monte Carlo ----------
const mcn=el('mcn'),mcs=el('mcs'),mcr=el('mcr'),mcc=el('mcc'),mcst=el('mcst'),mcg=el('mcg');
// small seeded generator (mulberry32), so a seed gives the same samples every time
const rng=seed=>{let a=seed>>>0;return()=>{a=a+0x6D2B79F5>>>0;let t=a;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return((t^t>>>14)>>>0)/4294967296}};
const rank=a=>{const o=a.map((v,i)=>[v,i]).sort((p,q)=>p[0]-q[0]),r=Array(a.length);for(let i=0;i<o.length;){let j=i;while(j+1<o.length&&o[j+1][0]===o[i][0])j++;for(let k=i;k<=j;k++)r[o[k][1]]=(i+j)/2;i=j+1}return r};
const corr=(a,b)=>{const n=a.length,ma=a.reduce((s,v)=>s+v,0)/n,mb=b.reduce((s,v)=>s+v,0)/n;let sab=0,saa=0,sbb=0;for(let i=0;i<n;i++){sab+=(a[i]-ma)*(b[i]-mb);saa+=(a[i]-ma)**2;sbb+=(b[i]-mb)**2}return sab/Math.sqrt(saa*sbb||1)};
const q=(s,p)=>{const i=(s.length-1)*p,lo=Math.floor(i),hi=Math.ceil(i);return s[lo]+(s[hi]-s[lo])*(i-lo)};
let MC=null,mcStop=null;
const nomTxt=(v,sc)=>+(v*(sc||1)).toPrecision(3)+'';
function tableMc(){el('mct').tBodies[0].innerHTML=MCI.map(([k,n,a,b,sc],j)=>{const c=MC&&MC.rho?MC.rho[j]:null;
  return`<tr><td>${n}</td><td>${nomTxt(P[k],sc)}</td><td>${nomTxt(a,sc)} to ${nomTxt(b,sc)}</td><td>${c==null?'–':`<span class="cbar" style="width:${Math.round(Math.abs(c)*90)}px;background:${c>=0?BLUE:WARN}"></span>${fmt(c,2)}`}</td></tr>`}).join('')}
tableMc();
mcr.addEventListener('click',()=>{if(mcStop){mcStop();return}
  const n=+mcn.value,seed=Math.max(1,Math.round(+mcs.value)||1),R=rng(seed),xs=[];
  for(let i=0;i<n;i++)xs.push(MCI.map(([,,a,b])=>a+(b-a)*R()));
  const cases=xs.map(x=>({set:Object.fromEntries(MCI.map(([k],j)=>[k,x[j]]))}));
  MC={n,seed,xs,r:Array(n).fill(null),rho:null,nom:null};mcc.disabled=true;mcr.textContent='Stop';let got=0;const t0=performance.now();
  mcst.textContent=`0 of ${n} flights`;el('mcsum').textContent='';drawMc();
  const nomRun=()=>runCases([{}],(i,r)=>{MC.nom=r},()=>{drawMc();sumMc()});
  mcStop=runCases(cases,(i,r)=>{MC.r[i]=r;got++;if(got%5===0||got===n){mcst.textContent=`${got} of ${n} flights`;drawMc()}},stopped=>{mcStop=null;mcr.textContent='Run';
    const ok=MC.r.map((r,i)=>[r,i]).filter(([r])=>r&&r.ok);
    if(ok.length>2){const y=ok.map(([r])=>r.peak),ry=rank(y);MC.rho=MCI.map((_,j)=>corr(rank(ok.map(([,i])=>MC.xs[i][j])),ry))}
    mcst.textContent=(stopped?`Stopped after ${got} of ${n} flights. `:`${n} flights in ${fmt((performance.now()-t0)/1000,1)} s${poolOK?`, ${NW} at a time in the background`:', on the page'}. `)+
      (got-ok.length?`${got-ok.length} failed the model’s checks and are left out.`:'');
    mcc.disabled=!ok.length;tableMc();drawMc();sumMc();if(!stopped)nomRun()})});
function sumMc(){if(!MC)return;const y=MC.r.filter(r=>r&&r.ok).map(r=>r.peak).sort((a,b)=>a-b);if(y.length<3)return;
  const m=y.reduce((s,v)=>s+v,0)/y.length,sd=Math.sqrt(y.reduce((s,v)=>s+(v-m)**2,0)/(y.length-1));
  el('mcsum').textContent=`Peak speed over ${y.length} samples: mean ${fmt(m,1)} km/h, standard deviation ${fmt(sd,1)}, 5th to 95th percentile ${fmt(q(y,0.05),1)} to ${fmt(q(y,0.95),1)}, median ${fmt(q(y,0.5),1)}`+
    (MC.nom?`; with every input at its model value, ${fmt(MC.nom.peak,1)} km/h.`:'.')}
function drawMc(){if(!mcg.clientWidth)return;const[cx,W,H]=prep(mcg);if(!MC){cx.fillStyle=DIM;cx.fillText('Choose the number of samples and a seed, then run.',L,H/2);return}
  const y=MC.r.filter(r=>r&&r.ok).map(r=>r.peak);if(!y.length)return;
  const xa=nice(Math.min(...y),Math.max(...y),Math.max(3,Math.round((W-L-R)/80))),nb=Math.max(8,Math.min(40,Math.round(Math.sqrt(MC.n)*2))),bw=(xa[1]-xa[0])/nb,cnt=Array(nb).fill(0);
  for(const v of y)cnt[Math.min(nb-1,Math.max(0,Math.floor((v-xa[0])/bw)))]++;
  const ya=nice(0,Math.max(...cnt),4),[X,Y]=frame(cx,W,H,xa,ya,'km/h','runs');
  cx.fillStyle='rgba(61,149,255,.55)';cnt.forEach((c,i)=>{if(!c)return;const x0=X(xa[0]+i*bw)+1,x1=X(xa[0]+(i+1)*bw)-1;cx.fillRect(x0,Y(c),Math.max(1,x1-x0),Y(0)-Y(c))});
  if(MC.nom){const x=Math.round(X(MC.nom.peak))+.5;cx.strokeStyle=WARN;cx.setLineDash([3,4]);cx.beginPath();cx.moveTo(x,T);cx.lineTo(x,H-B);cx.stroke();cx.setLineDash([]);
    cx.fillStyle=WARN;const s='model values';cx.fillText(s,Math.min(W-R-cx.measureText(s).width,x+5),T+8)}}
mcc.addEventListener('click',()=>{if(!MC)return;save(`cronus-monte-carlo-seed${MC.seed}.csv`,[...head(),`# Monte Carlo: ${MC.n} samples, seed ${MC.seed}, inputs uniform and independent over the ranges listed on the Model page`,
  [...MCI.map(m=>m[0]),'peak (km/h)','gain (km/h)','impulse both (N s)','cruise before boost (km/h)','ok'].join(','),
  ...MC.xs.map((x,i)=>{const r=MC.r[i];return[...x.map(v=>+v.toPrecision(6)),...(r?[r.peak,r.gain,r.imp,r.v0].map(v=>+v.toPrecision(7)):['','','','']),r?r.ok:''].join(',')})].join('\n')+'\n')});
new ResizeObserver(()=>{drawSw();drawMc()}).observe(swg);
el('swt').hidden=true;
// the first time the Model page is shown, both studies run once with their defaults, so the page opens with results
let auto=false;const autoRun=()=>{if(auto||window.DART_TAB!=='model')return;auto=true;setTimeout(()=>{if(!SW)swr.click();if(!MC)mcr.click()},700)};
window.addEventListener('dart-tab',autoRun);autoRun();
window.addEventListener('dart-env',()=>{tableMc()});
})();
