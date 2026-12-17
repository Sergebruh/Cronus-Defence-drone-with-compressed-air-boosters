// Model page, Verification and validation: runs the shared checks in a background worker (vvworker.js) and shows each with
// its kind and result; lays test data loaded from a CSV file over the model. No data is bundled: nothing here is measured.
(function(){'use strict';
const Ph=window.DartPhys,P=Ph.P,el=id=>document.getElementById(id),FONT='"Hanken Grotesk",system-ui,sans-serif';
const DIM='#6d8298',BLUE='#3d95ff',WARN='#f2a33a';
const fmt=(v,d=0)=>{const s=Math.abs(v).toFixed(d);return(v<0&&+s!==0?'−':'')+s};
const esc=t=>String(t).replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]));
const KINDS=['Analytical','Numerical','Reference data','Other models','Regression'];
const kinds=r=>{el('vvk').tBodies[0].innerHTML=KINDS.map(k=>{const c=r?r.out.filter(x=>x.cat===k):null;
  return`<tr><td>${k}</td><td>${c?c.length:'–'}</td><td>${c?c.filter(x=>x.ok).length:'–'}</td><td>${c?c.filter(x=>!x.ok).length:'–'}</td></tr>`}).join('')+
  '<tr><td>Experimental</td><td>0</td><td>–</td><td>–</td></tr>'};
kinds(null);
let w=null;const vvr=el('vvr'),vvs=el('vvs');
vvr.addEventListener('click',()=>{if(w)return;vvr.disabled=true;vvs.textContent='Running…';const t0=performance.now();
  try{w=new Worker('vvworker.js')}catch(e){w=null;vvr.disabled=false;vvs.textContent='This browser did not allow the background worker the checks need; they can be run in Node from the repository.';return}
  w.onmessage=e=>{const r=e.data;w.terminate();w=null;vvr.disabled=false;
    if(r.err){vvs.textContent='The checks stopped with an error: '+r.err.split('\n')[0];return}
    vvs.textContent=`${r.pass} of ${r.pass+r.fail} passed, in ${fmt((performance.now()-t0)/1000,1)} s.`+(r.baseline?` Regression reference recorded ${r.recorded.slice(0,10)}.`:' The regression reference did not load, so those checks were not run.');
    kinds(r);const row=c=>`<tr><td>${c.cat}</td><td>${esc(c.name)}</td><td class="${c.ok?'ok':'no'}">${c.ok?'Pass':'Fail'}</td><td>${esc(c.detail)}</td></tr>`;
    const reg=r.out.filter(c=>c.cat==='Regression'),rest=KINDS.filter(k=>k!=='Regression').flatMap(k=>r.out.filter(c=>c.cat===k));
    el('vvt').tBodies[0].innerHTML=rest.map(row).join('')+(reg.length?`<tr><td>Regression</td><td>${reg.length} values the pages report (peak speeds, paths, heading, pack charge, booster charge and impulse, lap times), each against the recorded reference</td><td class="${reg.every(c=>c.ok)?'ok':'no'}">${reg.filter(c=>c.ok).length} of ${reg.length}</td><td>within 0.01 %</td></tr>`+reg.filter(c=>!c.ok).map(row).join(''):'')};
  w.onerror=e=>{e.preventDefault&&e.preventDefault();if(w)w.terminate();w=null;vvr.disabled=false;vvs.textContent='The background worker could not start in this browser; the checks can be run in Node from the repository.'};
  w.postMessage(1)});
// ---------- test data ----------
const save=(name,txt)=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([txt],{type:'text/csv'}));a.download=name;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},500)};
el('vtb').addEventListener('click',()=>save('cronus-booster-test-template.csv','# Static test of one Cronus booster. Valve opened at t = 0. Replace this line with the test date, tank, regulator setting and nozzle.\nt_s,thrust_N,tank_pressure_bar\n'));
el('vtf').addEventListener('click',()=>save('cronus-flight-log-template.csv','# Cronus flight log, time from launch. Replace this line with the date, wind, temperature and the commands given.\nt_s,speed_kmh,height_m\n'));
const parse=txt=>{const L=txt.split(/\r?\n/).map(l=>l.trim()).filter(l=>l&&!l.startsWith('#'));if(L.length<2)return null;
  const sep=L[0].includes(';')&&!L[0].includes(',')?';':',',H=L[0].split(sep).map(h=>h.trim().toLowerCase()),cols={};
  H.forEach((h,i)=>cols[h]=i);const rows=L.slice(1).map(l=>l.split(sep).map(Number)).filter(r=>r.every(Number.isFinite));return{cols,rows}};
// model series to compare with: one booster blown down from full at the settings in use, or the Flight page record
const boosterSim=()=>{const b={mair:Ph.mair1,valve:0,fired:true,imp:0},o=[];let t=0;
  for(let i=0;i<30000;i++){Ph.airB(b,0.001);t+=0.001;if(i%5===4)o.push([t,b.Fb,b.Pt/1e5]);if(b.valve>=1&&b.md===0&&t>1)break}return o};
const interp=(S,c,t)=>{if(t<S[0][0]||t>S[S.length-1][0])return null;let lo=0,hi=S.length-1;while(hi-lo>1){const m=(lo+hi)>>1;if(S[m][0]<=t)lo=m;else hi=m}
  const a=S[lo],b=S[hi],f=b[0]>a[0]?(t-a[0])/(b[0]-a[0]):0;return a[c]+(b[c]-a[c])*f};
const trap=(xs,ys)=>{let s=0;for(let i=1;i<xs.length;i++)s+=(xs[i]-xs[i-1])*(ys[i]+ys[i-1])/2;return s};
let LAST=null;
el('vff').addEventListener('change',e=>{const f=e.target.files&&e.target.files[0];if(!f)return;f.text().then(txt=>{e.target.value='';
  const d=parse(txt),vfs=el('vfs');if(!d||!('t_s' in d.cols)){vfs.textContent='The file needs a header line with t_s and at least one of thrust_N, tank_pressure_bar, speed_kmh, height_m, and rows of numbers.';return}
  const C=d.cols,Q=[];
  if('thrust_n' in C||'tank_pressure_bar' in C){const S=boosterSim();if('thrust_n' in C)Q.push(['Thrust','N',C.thrust_n,S,1,'impulse']);if('tank_pressure_bar' in C)Q.push(['Tank pressure','bar',C.tank_pressure_bar,S,2,null])}
  else if('speed_kmh' in C||'height_m' in C){const F=window.CronusFlight,h=F&&F.hist;if(!h||h.length<2){vfs.textContent='This looks like a flight log. Fly the same commands on the Flight page first, then load it again.';return}
    if('speed_kmh' in C)Q.push(['Speed','km/h',C.speed_kmh,h,F.CI.V,'peak']);if('height_m' in C)Q.push(['Height','m',C.height_m,h,F.CI.y,null])}
  if(!Q.length){vfs.textContent='No recognised columns: use thrust_N, tank_pressure_bar, speed_kmh or height_m with t_s.';return}
  const res=Q.map(([n,u,ci,S,sc,kind])=>{const pts=d.rows.map(r=>[r[C.t_s],r[ci]]).filter(p=>Number.isFinite(p[1])).sort((a,b)=>a[0]-b[0]);
    const m=pts.map(([t,v])=>{const s=interp(S,sc,t);return s==null?null:[t,v,s]}).filter(Boolean);
    const rms=m.length?Math.sqrt(m.reduce((a,[,v,s])=>a+(v-s)**2,0)/m.length):NaN,mx=m.reduce((a,[,v,s])=>Math.max(a,Math.abs(v-s)),0);
    let ratio='–';if(kind==='impulse'&&m.length>2){const a=trap(m.map(x=>x[0]),m.map(x=>x[1])),b=trap(m.map(x=>x[0]),m.map(x=>x[2]));ratio=`impulse ${fmt(a,1)} / ${fmt(b,1)} N·s`}
    else if(kind==='peak'&&m.length){ratio=`peak ${fmt(Math.max(...m.map(x=>x[1])),1)} / ${fmt(Math.max(...m.map(x=>x[2])),1)} km/h`}
    return{n,u,pts,m,rms,mx,ratio,S,sc}});
  LAST=res;el('vfm').hidden=false;el('vfw').hidden=false;
  el('vfm').tBodies[0].innerHTML=res.map(r=>`<tr><td>${r.n}, ${r.u}</td><td>${r.m.length} of ${r.pts.length}</td><td>${r.m.length?fmt(r.rms,2):'–'}</td><td>${r.m.length?fmt(r.mx,2):'–'}</td><td>${r.ratio}</td></tr>`).join('');
  vfs.textContent=`${f.name}: ${d.rows.length} rows, compared where the model covers the same times. This compares one test with the model; it does not by itself validate it.`;draw()})});
const draw=()=>{if(!LAST)return;const cv=el('vfg');if(!cv.clientWidth)return;const dpr=Math.min(devicePixelRatio,2),W=cv.clientWidth,H=cv.clientHeight;cv.width=Math.round(W*dpr);cv.height=Math.round(H*dpr);
  const cx=cv.getContext('2d');cx.setTransform(dpr,0,0,dpr,0,0);cx.font='500 11px '+FONT;const r=LAST[0],L=44,R=10,T=22,B=24;
  const t1=Math.max(r.pts.length?r.pts[r.pts.length-1][0]:1,r.S[r.S.length-1][0]),vs=r.pts.map(p=>p[1]).concat(r.S.map(s=>s[r.sc])),v1=Math.max(1e-9,...vs),v0=Math.min(0,...vs);
  const X=t=>L+(W-L-R)*t/t1,Y=v=>T+(H-T-B)*(1-(v-v0)/(v1-v0));cx.strokeStyle='rgba(255,255,255,.12)';cx.beginPath();cx.moveTo(L,Y(0));cx.lineTo(W-R,Y(0));cx.stroke();
  cx.fillStyle=DIM;cx.fillText(r.u,L-8-cx.measureText(r.u).width,10);cx.fillText(fmt(v1,0),L-8-cx.measureText(fmt(v1,0)).width,T+4);cx.fillText(fmt(t1,1)+' s',W-R-cx.measureText(fmt(t1,1)+' s').width,H-6);cx.fillText('0',L-4,H-6);
  cx.strokeStyle=BLUE;cx.lineWidth=2;cx.beginPath();r.S.forEach((s,i)=>i?cx.lineTo(X(s[0]),Y(s[r.sc])):cx.moveTo(X(s[0]),Y(s[r.sc])));cx.stroke();
  cx.fillStyle=WARN;r.pts.forEach(p=>{if(p[0]>=0&&p[0]<=t1){cx.beginPath();cx.arc(X(p[0]),Y(p[1]),2.2,0,6.283);cx.fill()}})};
new ResizeObserver(draw).observe(el('vfw'));
})();
