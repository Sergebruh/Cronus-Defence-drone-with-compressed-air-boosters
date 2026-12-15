{
const $=s=>document.querySelector(s);
const el=id=>document.getElementById(id);
const Ph=window.DartPhys;
const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
const fmt=(v,d=0)=>v.toFixed(d);

// ---------- tabs ----------
const TABS=['flight','booster','model'];let tab='flight';
const show=(name,push)=>{if(!TABS.includes(name))name='flight';tab=name;window.DART_TAB=name;
 for(const t of TABS)el(t).hidden=t!==name;
 document.querySelectorAll('[data-tab]').forEach(b=>b.setAttribute('aria-selected',b.dataset.tab===name));
 if(push){try{history.replaceState(null,'','#'+name)}catch(e){try{location.hash=name}catch(e2){}}}
 window.dispatchEvent(new Event('dart-tab'))};
document.querySelectorAll('[data-tab]').forEach(b=>b.addEventListener('click',()=>show(b.dataset.tab,true)));
document.querySelectorAll('[data-go]').forEach(a=>a.addEventListener('click',e=>{e.preventDefault();show(a.dataset.go,true);window.scrollTo(0,0)}));
window.addEventListener('hashchange',()=>show(location.hash.slice(1)));

// ---------- simulation state ----------
const env={w:0,gust:false};let age=0;
let S=Ph.init({age}),ts=1,acc=0,hist=[],peak=0,boostSpan=null,lastH=-1;
// the two rivals fly the same physics, battery, wind and controller as the Dart
const RIV=[{kind:'none',name:'Props only',col:'#aab3c2',z:-1.3},{kind:'solid',name:'Solid motor',col:'#ff7a52',z:-2.6}];
const newRivals=()=>{for(const r of RIV){r.s=Ph.init({age,kind:r.kind});r.peak=0}};newRivals();
let showRiv=true;

const goB=el('go'),fireB=el('fire');
const reset=()=>{S=Ph.init({age});newRivals();acc=0;hist=[];peak=0;boostSpan=null;lastH=-1;goB.disabled=false;fireB.disabled=false;fireB.textContent='Fire boost';setLab(true);drawChart();if(window.onReset)onReset()};
goB.addEventListener('click',()=>{if(!S.launched){S.launched=true;for(const r of RIV)r.s.launched=true;goB.disabled=true;setLab(false)}});
fireB.addEventListener('click',()=>{if(S.fired||S.dead)return;S.fired=true;S.tFire=S.t;for(const r of RIV){r.s.fired=true;r.s.launched=true}fireB.disabled=true;fireB.textContent='Boost fired';goB.disabled=true;setLab(false)});
el('rs').addEventListener('click',reset);
document.querySelectorAll('[data-ts]').forEach(b=>b.addEventListener('click',()=>{ts=+b.dataset.ts;document.querySelectorAll('[data-ts]').forEach(x=>x.setAttribute('aria-pressed',x===b))}));
// wind: slider in km/h, negative is a headwind
const windI=el('wind'),windO=el('windo'),gustB=el('gust');
const windTxt=k=>{const a=Math.abs(Math.round(k));return a<1?'Calm':a+' km/h '+(k<0?'headwind':'tailwind')};
const setWind=()=>{const k=+windI.value;env.w=k/3.6;windO.textContent=windTxt(k)};
windI.addEventListener('input',setWind);
gustB.addEventListener('click',()=>{env.gust=!env.gust;gustB.setAttribute('aria-pressed',env.gust)});
// battery wear restarts the flight with that pack
document.querySelectorAll('[data-age]').forEach(b=>b.addEventListener('click',()=>{age=+b.dataset.age;document.querySelectorAll('[data-age]').forEach(x=>x.setAttribute('aria-pressed',x===b));reset()}));

// ---------- labels toggle ----------
let showLab=true;const labB=el('lab');
const setLab=v=>{showLab=v;labB.setAttribute('aria-pressed',v);el('lb').classList.toggle('off',!v);el('ov').classList.toggle('off',!v)};
labB.addEventListener('click',()=>setLab(!showLab));

// ---------- live readouts ----------
const fl=[el('f1'),el('f2'),el('f3')];let dash=0;
const phase=()=>{if(S.dead)return 'Battery empty, run over';if(!S.launched)return S.fired?'Valve opening':'On the stand';
 if(S.Fb>1)return 'Boost on';if(S.lim<0.98)return 'Battery low, power limited';
 if(S.th<0.3&&S.tl<6)return 'Climbing';if(S.th<1.45)return 'Pitching over';
 if(S.fired&&S.mair<0.01)return 'Tank empty, on props';return 'Dash on props'};
let uiT=0;
const ui=dt=>{
 dash-=dt*(S.md*1000)*(reduce?0.3:1);for(const f of fl){f.style.opacity=S.md>0.001?1:0;f.style.strokeDashoffset=dash}
 const fr=S.mair/Ph.mair0;
 el('tfill').setAttribute('opacity',(0.15+0.75*fr).toFixed(2));
 const bar=S.Pt/1e5;
 const pc=S.valve>0?S.Pc/1e5:0;
 el('needle').setAttribute('transform',`rotate(${-120+240*Math.min(1,pc/60)} 315 66)`);
 el('vh').setAttribute('transform',`rotate(${90*S.valve} 426 100)`);
 const jk=Math.min(1,S.Fb/52);
 el('jet').setAttribute('opacity',(jk*(reduce?.8:.7+.3*Math.random())).toFixed(2));
 el('jet').setAttribute('d',`M556 86L${560+80*jk} ${100-30*jk}V${100+30*jk}L556 114Z`);
 uiT+=dt;if(uiT<0.08)return;uiT=0;
 el('tlab').textContent=fmt(bar)+' bar';el('tgas').textContent=fmt(S.mair*1000)+' g of air';
 el('vst').textContent=S.valve>=1?'open':S.valve>0?'opening':'closed';
 el('s1').textContent=fmt(bar)+' bar';el('s1b').textContent=fmt(S.Tt-273.15)+' °C inside';
 el('s2').textContent=fmt(pc)+' bar';el('s3').textContent=fmt(S.md*1000)+' g/s';el('s4').textContent=fmt(S.ve)+' m/s';
 el('s5').textContent=fmt(S.Fb,1)+' N';el('s5b').textContent=fmt(S.imp)+' N·s so far';
 [...el('stg').children].forEach((d,i)=>d.classList.toggle('on',i===0?S.fired:S.md>0.001));
 const V=S.vx*3.6,Va=Math.hypot(S.vax,S.vay)*3.6;
 el('spd').firstChild.textContent=fmt(Math.hypot(S.vx,S.vy)*3.6);
 el('alt').textContent=fmt(Math.max(0,S.y-Ph.P.y0),1)+' m';el('dist').textContent=fmt(S.x)+' m';
 el('tim').textContent=fmt(S.tl,1)+' s';el('gl').textContent=fmt(S.launched?S.a:1,1)+' g';
 const windy=Math.abs(S.w)>0.2;el('airl').hidden=!windy;
 if(windy){el('asp').textContent=fmt(Va)+' km/h';el('wnd').textContent=windTxt(S.w*3.6)}
 const p=phase(),ph=el('phase');ph.textContent=p;ph.classList.toggle('boost',p==='Boost on');ph.classList.toggle('low',S.dead||p.startsWith('Battery low'));
 el('tankv').textContent=fmt(bar)+' bar';el('tankb').style.width=(fr*100).toFixed(1)+'%';
 const FV={g:S.m*9.81,d:S.D,l:S.L,t:S.Tp,b:S.Fb},FC={g:'#ff5d73',d:'#ffb347',l:'#b59cff',t:'#e9edf5',b:'#7fe3ff'};
 for(const k in FV){el('v-'+k).textContent=fmt(FV[k],1)+' N';const sp=el('r-'+k).querySelector('span');sp.style.width=Math.min(100,FV[k]/110*100)+'%';sp.style.background=FC[k]}
 el('v-w').textContent=(S.Dw>0.05?'+':'')+fmt(Math.abs(S.Dw)<0.05?0:S.Dw,1)+' N';
 el('v-m').textContent=fmt(S.m,2)+' kg';el('v-a').textContent=fmt(S.launched?S.ax:0,1)+' m/s²';
 // battery
 el('b-soc').textContent=fmt(S.soc*100)+'%';el('batb').style.width=(S.soc*100).toFixed(1)+'%';
 el('b-v').textContent=fmt(S.Vb,1)+' V';el('b-c').textContent=fmt(S.Vb/Ph.P.cells,2)+' V per cell';
 el('b-i').textContent=fmt(S.I)+' A';el('b-p').textContent=fmt(S.Pel/1000,1)+' kW';
 el('b-s').textContent=fmt(Math.max(0,S.ocv-S.Vb),1)+' V';el('b-t').textContent=fmt(Math.min(1,S.cut)*100)+'%';
 el('pk').textContent=fmt(peak)+' km/h';el('pk2').textContent=fmt(RIV[0].peak)+' km/h';el('pk3').textContent=fmt(RIV[1].peak)+' km/h';
 // race strip: speed of each drone and the gap to the Dart
 const ahead=RIV.filter(r=>r.s.x>S.x+0.5).length;
 el('rc0v').textContent=fmt(Math.hypot(S.vx,S.vy)*3.6)+' km/h';el('rc0g').textContent=S.launched?['In the lead','2nd of 3','3rd of 3'][ahead]:'Air boost, 1.89 kg';
 RIV.forEach((r,i)=>{const d=r.s.x-S.x;el('rc'+(i+1)+'v').textContent=fmt(Math.hypot(r.s.vx,r.s.vy)*3.6)+' km/h';
  el('rc'+(i+1)+'g').textContent=!r.s.launched?(i?'F-class rocket motor, 1.11 kg':'No booster, 1.02 kg'):r.s.dead?'Battery empty':Math.abs(d)<0.5?'Level with the Dart':fmt(Math.abs(d))+' m '+(d>0?'ahead of':'behind')+' the Dart'});
};

// ---------- distance ruler along the bottom of the view ----------
const ru=el('ruler'),rt=[];for(let i=0;i<16;i++){const sp=document.createElement('span');ru.appendChild(sp);rt.push(sp)}
const rm=RIV.map(r=>{const i=document.createElement('i');i.className='rv';i.style.borderBottomColor=r.col;ru.appendChild(i);return i});
const ruler=()=>{const W=ru.clientWidth,span=W<600?300:600,m0=Math.floor((S.x-span/2)/50)*50;
 RIV.forEach((r,i)=>{const px=W/2+(r.s.x-S.x)*W/span;rm[i].style.display=px>0&&px<W?'':'none';rm[i].style.transform=`translateX(${(px-6).toFixed(1)}px)`});
 rt.forEach((sp,i)=>{const v=m0+i*50;const px=W/2+(v-S.x)*W/span;const on=v>=0&&px>-2&&px<W;sp.style.display=on?'':'none';if(!on)return;
  const major=v%100===0;sp.className=major?'':'h';sp.textContent=major?v+' m':'';sp.style.transform=`translateX(${px.toFixed(1)}px)`})};

// ---------- charts: speed, and battery voltage ----------
const prep=c=>{const dpr=Math.min(devicePixelRatio,2),W=c.clientWidth,H=c.clientHeight;
 if(c.width!==Math.round(W*dpr)||c.height!==Math.round(H*dpr)){c.width=Math.round(W*dpr);c.height=Math.round(H*dpr)}
 const x=c.getContext('2d');x.setTransform(dpr,0,0,dpr,0,0);x.clearRect(0,0,W,H);x.font='12px Inter,sans-serif';return[x,W,H]};
const ch=el('ch'),bch=el('bch');
const drawChart=()=>{
 if(!ch.clientWidth)return;
 const tEnd=Math.max(hist.length?hist[hist.length-1][0]:0,0),tMax=Math.max(20,Math.ceil((tEnd+3)/10)*10),tStep=tMax>30?10:5;
 const L=44,B=24,T=8,Rr=10;
 {const[cx,W,H]=prep(ch),vMax=450;
  const X=t=>L+(W-L-Rr)*t/tMax,Y=v=>T+(H-T-B)*(1-v/vMax);
  cx.fillStyle='#9aa5b8';cx.strokeStyle='#262d3a';cx.lineWidth=1;
  for(let v=0;v<=400;v+=100){cx.beginPath();cx.moveTo(L,Y(v));cx.lineTo(W-Rr,Y(v));cx.stroke();cx.fillText(v,6,Y(v)+4)}
  cx.fillText('km/h',6,T+6);
  for(let t=0;t<=tMax;t+=tStep)cx.fillText(t+' s',X(t)-8,H-6);
  if(boostSpan){cx.fillStyle='#ff7a5233';cx.fillRect(X(boostSpan[0]),T,Math.max(1,X(boostSpan[1])-X(boostSpan[0])),H-T-B)}
  const line=(pts,j,col,w)=>{cx.strokeStyle=col;cx.lineWidth=w;cx.beginPath();let st=false;for(const p of pts){if(p[0]>tMax)break;const y=Y(Math.max(0,p[j]));st?cx.lineTo(X(p[0]),y):cx.moveTo(X(p[0]),y);st=true}cx.stroke()};
  if(hist.length){line(hist,3,'#aab3c2',1.8);line(hist,4,'#ff7a52',1.8);line(hist,1,'#7fe3ff',2.5)}}
 {const[cx,W,H]=prep(bch),v0=16,v1=26;
  const X=t=>L+(W-L-Rr)*t/tMax,Y=v=>T+(H-T-B)*(1-(v-v0)/(v1-v0));
  cx.fillStyle='#9aa5b8';cx.strokeStyle='#262d3a';cx.lineWidth=1;
  for(let v=18;v<=26;v+=2){cx.beginPath();cx.moveTo(L,Y(v));cx.lineTo(W-Rr,Y(v));cx.stroke();cx.fillText(v+' V',6,Y(v)+4)}
  for(let t=0;t<=tMax;t+=tStep)cx.fillText(t+' s',X(t)-8,H-6);
  cx.strokeStyle='#ff5d73';cx.setLineDash([5,4]);cx.beginPath();cx.moveTo(L,Y(18));cx.lineTo(W-Rr,Y(18));cx.stroke();cx.setLineDash([]);
  if(hist.length){cx.strokeStyle='#ffd166';cx.lineWidth=2.5;cx.beginPath();hist.forEach((p,i)=>{const y=Y(Math.max(v0,p[2]));i?cx.lineTo(X(p[0]),y):cx.moveTo(X(p[0]),y)});cx.stroke()}}
};
const roC=new ResizeObserver(drawChart);roC.observe(ch);

// ---------- physics tick ----------
const tick=dt=>{
 acc+=Math.min(dt,0.05)*ts;
 while(acc>=0.001){Ph.step(S,0.001,env);acc-=0.001;
  if(S.launched&&!S.dead){const V=Math.hypot(S.vx,S.vy)*3.6;if(V>peak)peak=V;
   if(S.Fb>0.5){if(!boostSpan)boostSpan=[S.tl,S.tl];boostSpan[1]=S.tl}
   if(S.tl-lastH>=0.05){hist.push([S.tl,S.vx*3.6,S.Vb,RIV[0].s.vx*3.6,RIV[1].s.vx*3.6]);lastH=S.tl}}
  if(!S.dead)for(const r of RIV){Ph.step(r.s,0.001,env);const v=Math.hypot(r.s.vx,r.s.vy)*3.6;if(v>r.peak)r.peak=v}}
 if(S.launched)goB.disabled=true;
 if(S.dead)fireB.disabled=true;
};

// ---------- 3D ----------
const view=el('view'),cv=el('cv');
let R=null;
if(window.THREE&&THREE.OrbitControls){try{R=new THREE.WebGLRenderer({canvas:cv,antialias:true})}catch(e){R=null}}
let render3d=()=>{};
if(!R){el('nogl').hidden=false;cv.style.display='none';document.querySelectorAll('[data-cam],#sh,#lab,#fa,#rv').forEach(b=>b.disabled=true)}
else{
const T=THREE,D2=Math.PI/180;
R.setPixelRatio(Math.min(devicePixelRatio,2));R.setClearColor(0x0a0d13);
const sc=new T.Scene();sc.fog=new T.Fog(0x0a0d13,60,420);
const cam=new T.PerspectiveCamera(40,1,0.02,2000);
const ctl=new T.OrbitControls(cam,cv);ctl.enableDamping=true;ctl.minDistance=0.5;ctl.maxDistance=30;ctl.enabled=false;
sc.add(new T.HemisphereLight(0xcfd8ff,0x1a2030,0.75));
const sun=new T.DirectionalLight(0xffffff,0.9);sun.position.set(-4,8,6);sc.add(sun);
const rim=new T.DirectionalLight(0x7fe3ff,0.35);rim.position.set(5,-1,-6);sc.add(rim);

// ground: dark plane, 5 m grid that follows the drone, distance posts every 50 m
const ground=new T.Mesh(new T.PlaneGeometry(3000,3000).rotateX(-Math.PI/2),new T.MeshStandardMaterial({color:0x10141c,roughness:1}));sc.add(ground);
const grid=new T.GridHelper(600,120,0x3a4456,0x222a38);grid.position.y=0.01;sc.add(grid);
const lane=new T.Mesh(new T.PlaneGeometry(3000,0.25).rotateX(-Math.PI/2),new T.MeshBasicMaterial({color:0x7fe3ff,transparent:true,opacity:.35}));lane.position.y=0.02;sc.add(lane);
const pad=new T.Mesh(new T.CircleGeometry(0.6,40).rotateX(-Math.PI/2),new T.MeshStandardMaterial({color:0x2a3140}));pad.position.y=0.015;sc.add(pad);
// distance marks every 100 m: a stripe across the ground and an upright sign that faces the camera
const stripeM=new T.MeshBasicMaterial({color:0xe9edf5,transparent:true,opacity:.5});
const marks=[];for(let i=0;i<7;i++){
 const cvs=document.createElement('canvas');cvs.width=256;cvs.height=96;const tx=new T.CanvasTexture(cvs);
 const sp=new T.Sprite(new T.SpriteMaterial({map:tx,transparent:true,fog:false}));sp.scale.set(14,5.25,1);sp.position.set(0,3.5,-9);sc.add(sp);
 const st=new T.Mesh(new T.PlaneGeometry(0.5,24).rotateX(-Math.PI/2),stripeM);st.position.y=0.03;sc.add(st);
 marks.push({cvs,tx,sp,st,v:null})}
const drawMark=(m,v)=>{const c=m.cvs.getContext('2d');c.clearRect(0,0,256,96);c.fillStyle='#0c0f15cc';c.fillRect(0,0,256,96);c.fillStyle='#e9edf5';c.fillRect(0,0,256,6);
 c.font='700 56px "Space Grotesk",Inter,sans-serif';c.textAlign='center';c.textBaseline='middle';c.fillText(v+' m',128,54);m.tx.needsUpdate=true;m.v=v};
const postM=new T.MeshStandardMaterial({color:0xff7a52,emissive:0x802a14,emissiveIntensity:.6});
const posts=[];for(let i=0;i<16;i++){const p=new T.Mesh(new T.CylinderGeometry(0.15,0.15,6,10),postM);p.position.y=3;sc.add(p);posts.push(p)}

// drone model, in millimetres, nose at x=0, tail at +540 (same geometry as the build plan, parts closed up)
const M=(c,o={})=>new T.MeshStandardMaterial(Object.assign({color:c,roughness:.5,metalness:.2},o));
const mat={
 carbon:M(0x23262d,{roughness:.45,metalness:.35}),
 shell:M(0xdfe5f2,{roughness:.6,transparent:true,opacity:.24,side:T.DoubleSide,depthWrite:false}),
 tank:M(0x3b414d,{roughness:.35,metalness:.5,transparent:true,opacity:.4,depthWrite:false}),
 air:M(0x7fe3ff,{emissive:0x2bb8e8,emissiveIntensity:.8,roughness:.3,transparent:true,opacity:.65}),
 band:M(0xd93a20),alu:M(0xcbd1dc,{roughness:.28,metalness:.85}),brass:M(0xc9a24a,{roughness:.3,metalness:.85}),
 motor:M(0x8d939f,{roughness:.35,metalness:.8}),bell:M(0x1d2333,{roughness:.4,metalness:.6}),
 prop:M(0x101114,{roughness:.6}),disc:new T.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.08,side:T.DoubleSide,depthWrite:false}),
 batt:M(0xe8b53a,{roughness:.6}),pcb:M(0x1f7a4a,{roughness:.6}),black:M(0x15171c,{roughness:.6}),tpu:M(0xd93a20,{roughness:.8})
};
const glow=M(0x7fe3ff,{emissive:0x2bb8e8,emissiveIntensity:1,roughness:.3});
const att=new T.Group();sc.add(att);              // world position + pitch
const piv=new T.Group();piv.scale.setScalar(0.001);piv.rotation.y=Math.PI;att.add(piv);
const body=new T.Group();body.position.x=-260;piv.add(body); // CG 260 mm behind the nose
const add=(geo,m,id,x=0,y=0,z=0)=>{const o=new T.Mesh(geo,m);o.position.set(x,y,z);o.userData.id=id;o.userData.m=m;body.add(o);return o};
const lathe=pts=>new T.LatheGeometry(pts.map(([r,x])=>new T.Vector2(r,x)),48).rotateZ(-Math.PI/2);
const cylX=(r,len,seg=32)=>new T.CylinderGeometry(r,r,len,seg).rotateZ(Math.PI/2);
const rod=(a,b,r,m,id)=>{const d=new T.Vector3().subVectors(b,a);const o=add(new T.CylinderGeometry(r,r,d.length(),12),m,id);o.position.copy(a).addScaledVector(d,.5);o.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),d.normalize());return o};

// one-piece shell outline: nose, body, tail cone with no seams
const sp=[];for(let i=0;i<=16;i++){const t=i/16;sp.push([47.5*Math.sqrt(1-(1-t)**2),70*t])}sp.push([47.5,430],[13,540]);
const shell=add(lathe(sp),mat.shell,'A1');
add(new T.BoxGeometry(18,20,20),mat.black,'E4',16);add(cylX(6,6),mat.alu,'E4',5);
add(new T.BoxGeometry(30,34,34),mat.pcb,'E1',50);add(new T.BoxGeometry(82,40,36),mat.batt,'P4',115);
add(new T.BoxGeometry(14,10,24),mat.black,'E3',58,24);
for(const x of [68,166])add(new T.CylinderGeometry(46,46,2,40).rotateZ(Math.PI/2),mat.carbon,'A2',x);
add(new T.TorusGeometry(53,6,8,48).rotateY(Math.PI/2),mat.carbon,'A3',168);
const props=[];
for(let k=0;k<4;k++){const a=Math.PI/4+k*Math.PI/2,c=Math.cos(a),s=Math.sin(a);
 const arm=add(new T.BoxGeometry(4,95,22),mat.carbon,'A3',168,94.5*c,94.5*s);arm.rotation.x=a;
 add(cylX(14,12),mat.motor,'P1',170,142*c,142*s);add(cylX(14.5,10),mat.bell,'P1',159,142*c,142*s);add(cylX(2.5,14),mat.alu,'P1',150,142*c,142*s);
 const pg=new T.Group();pg.position.set(150,142*c,142*s);pg.userData.prop=k%2?1:-1;body.add(pg);
 pg.add(new T.Mesh(new T.BoxGeometry(3,178,13),mat.prop));const d=new T.Mesh(new T.CircleGeometry(89,48).rotateY(Math.PI/2),mat.disc);pg.add(d);
 props.push({g:pg,d:k%2?1:-1,disc:d})}
const tk=[];for(let i=0;i<=10;i++){const t=i/10*Math.PI/2;tk.push([44.5*Math.sin(t),219.5-44.5*Math.cos(t)])}
for(let i=0;i<=10;i++){const t=i/10*Math.PI/2;tk.push([Math.max(12,44.5*Math.cos(t)),348.5+44.5*Math.sin(t)])}
const airM=add(lathe(tk.map(([r,x])=>[Math.max(0,r-3.5),x])),mat.air,'AIR');
add(lathe(tk),mat.tank,'B1');add(cylX(45,14),mat.band,'B1',284);
for(const x of [215,355])add(new T.TorusGeometry(45.5,2.2,8,40).rotateY(Math.PI/2),mat.tpu,'A6',x);
const w=add(new T.BoxGeometry(108,5,324),mat.carbon,'A4',309);w.rotation.z=-2*D2;
// air path parts, butted end to end: tank neck 393, regulator 393-429, valve 429-445, ball valve 445-463, line 463-522, nozzle 522-540
const airParts=[];
const ap=o=>(airParts.push(o),o);
ap(add(cylX(12,10),mat.alu,'B2',398));
ap(add(cylX(16,26),mat.alu,'B2',416));add(new T.CylinderGeometry(8,8,6,24).rotateX(Math.PI/2),mat.alu,'B2',416,0,19);
ap(add(cylX(10,16),mat.bell,'B3',437));
ap(add(new T.SphereGeometry(9,24,16),mat.brass,'B6',454));add(new T.CylinderGeometry(1.5,1.5,12,8),mat.alu,'B6',454,12);
add(new T.BoxGeometry(28,14,18),mat.black,'B7',455,24);
ap(add(cylX(4,60),mat.alu,'B5',492));
ap(add(lathe([[4,522],[6,522],[6,540],[3.7,540],[1.75,533],[3,527],[4,524]]),mat.alu,'B8'));
add(new T.CylinderGeometry(31,31,2,40).rotateZ(Math.PI/2),mat.carbon,'A2',500);
for(let k=0;k<4;k++){const a=Math.PI/4+k*Math.PI/2,c=Math.cos(a),s=Math.sin(a);
 rod(new T.Vector3(495,33*c,33*s),new T.Vector3(585,84*c,84*s),2.5,mat.carbon,'A5');
 add(new T.SphereGeometry(6,16,12),mat.tpu,'A5',588,86*c,86*s)}
// flow particles along the air path and the jet
const pM=new T.MeshBasicMaterial({color:0xbff3ff});
const parts=[];for(let i=0;i<26;i++){const p=new T.Mesh(new T.SphereGeometry(3.2,8,6),pM);p.visible=false;p.userData.fx=true;body.add(p);parts.push({o:p,u:i/26})}
const plM=new T.MeshBasicMaterial({color:0xd8f2ff,transparent:true,opacity:0,blending:T.AdditiveBlending,depthWrite:false});
const plume=new T.Mesh(new T.ConeGeometry(30,320,32,1,true).rotateZ(Math.PI/2),plM);plume.position.x=700;plume.userData.fx=true;body.add(plume);
const shock=new T.Mesh(new T.ConeGeometry(12,110,24,1,true).rotateZ(Math.PI/2),plM);shock.position.x=595;shock.userData.fx=true;body.add(shock);

// dust carried by the air, drawn as streaks along the airflow past the drone: shows speed and wind
const NM=90,mp=new Float32Array(NM*3),mg=new T.BufferGeometry(),mv=new Float32Array(NM*6);
for(let i=0;i<NM;i++){mp[i*3]=(Math.random()-.5)*36;mp[i*3+1]=(Math.random()-.5)*9;mp[i*3+2]=(Math.random()-.5)*12-1}
mg.setAttribute('position',new T.BufferAttribute(mv,3));
const motes=new T.LineSegments(mg,new T.LineBasicMaterial({color:0xbfd6ff,transparent:true,opacity:.5}));motes.frustumCulled=false;sc.add(motes);
const moveMotes=dt=>{const rx=S.dead?0:S.w-S.vx,ry=S.dead?0:-S.vy,k=reduce?0.004:0.02; // air velocity relative to the drone
 for(let i=0;i<NM;i++){let x=mp[i*3]+rx*dt*ts,y=mp[i*3+1]+ry*dt*ts;
  if(x<-18)x+=36;else if(x>18)x-=36;if(y<-4.5)y+=9;else if(y>4.5)y-=9;mp[i*3]=x;mp[i*3+1]=y;
  const wx=S.x+x,wy=Math.max(0.05,S.y+y),wz=mp[i*3+2];
  mv[i*6]=wx;mv[i*6+1]=wy;mv[i*6+2]=wz;mv[i*6+3]=wx-rx*k;mv[i*6+4]=wy-ry*k;mv[i*6+5]=wz}
 mg.attributes.position.needsUpdate=true};

// rivals: copies of the airframe without the air system, in their own lanes
const AIRIDS=['AIR','B1','A6','B2','B3','B5','B6','B7','B8'];
const flM=new T.MeshBasicMaterial({color:0xffa24a,transparent:true,opacity:0,blending:T.AdditiveBlending,depthWrite:false});
for(const r of RIV){const g=att.clone(true);sc.add(g);r.g=g;r.pr=[];
 const shM=M(new T.Color(r.col).getHex(),{roughness:.55});
 g.traverse(o=>{if(o.userData.fx||AIRIDS.includes(o.userData.id))o.visible=false;if(o.userData.id==='A1')o.material=shM;if(o.userData.prop)r.pr.push(o)});
 if(r.kind==='solid'){const bd=g.children[0].children[0];
  const mo=new T.Mesh(cylX(14.5,80),M(0x7a1f14,{roughness:.6}));mo.position.x=505;bd.add(mo);
  r.fl=new T.Mesh(new T.ConeGeometry(26,260,24,1,true).rotateZ(Math.PI/2),flM);r.fl.position.x=545+130;bd.add(r.fl)}
 const pd=new T.Mesh(new T.CircleGeometry(0.45,32).rotateX(-Math.PI/2),pad.material);pd.position.set(0,0.015,r.z);sc.add(pd);
 r.tag=document.createElement('span');r.tag.style.borderColor=r.col;r.tag.style.color=r.col;el('fl').appendChild(r.tag)}
// when the camera is far away, a ring in each drone's colour keeps it findable
const ringTex=c=>{const cv2=document.createElement('canvas');cv2.width=cv2.height=64;const g=cv2.getContext('2d');g.strokeStyle=c;g.lineWidth=6;g.beginPath();g.arc(32,32,26,0,6.3);g.stroke();return new T.CanvasTexture(cv2)};
const mkRing=c=>{const sp=new T.Sprite(new T.SpriteMaterial({map:ringTex(c),transparent:true,depthTest:false,sizeAttenuation:false,fog:false}));sp.scale.set(0.035,0.035,1);sp.renderOrder=20;sc.add(sp);return sp};
for(const r of RIV)r.ring=mkRing(r.col);
const dartRing=mkRing('#7fe3ff'),dartTag=document.createElement('span');dartTag.style.borderColor=dartTag.style.color='#7fe3ff';el('fl').appendChild(dartTag);
const placeTag=(tag,x,y,z,txt,on)=>{tip.set(x,y+0.32,z).project(cam);const ok=on&&tip.z<1&&Math.abs(tip.x)<1&&Math.abs(tip.y)<1;tag.style.display=ok?'':'none';if(!ok)return;
 const W=view.clientWidth,H=view.clientHeight;tag.textContent=txt;const lw=tag.offsetWidth;
 tag.style.transform=`translate(${Math.max(4,Math.min(W-lw-4,(tip.x+1)/2*W-lw/2))}px,${Math.max(4,Math.min(H-60,(1-tip.y)/2*H-30))}px)`};
const rvB=el('rv');rvB.addEventListener('click',()=>{showRiv=!showRiv;rvB.setAttribute('aria-pressed',showRiv)});
const rivals=dt=>{for(const r of RIV){const q=r.s;r.g.visible=showRiv;r.g.position.set(q.x,q.y,r.z);r.g.rotation.z=Math.PI/2-q.th;
  const spin=q.launched&&!q.dead&&!S.dead;for(const p of r.pr){if(spin)p.rotation.x+=p.userData.prop*dt*(reduce?4:38);p.children[1].visible=spin&&!reduce}
  if(r.fl){const k=q.Fb>1?1:0;flM.opacity=k*(reduce?.7:.55+.3*Math.random());r.fl.visible=k>0}
  const far=cam.position.distanceTo(r.g.position),ro=Math.max(0,Math.min(1,(far-9)/8));r.ring.visible=showRiv&&ro>0;r.ring.material.opacity=ro;r.ring.position.set(q.x,q.y,r.z);
  placeTag(r.tag,q.x,q.y,r.z,r.name+' '+fmt(Math.hypot(q.vx,q.vy)*3.6)+' km/h',showRiv)}
 const fo=Math.max(0,Math.min(1,(cam.position.distanceTo(att.position)-9)/8));dartRing.visible=fo>0;dartRing.material.opacity=fo;dartRing.position.copy(att.position);
 placeTag(dartTag,S.x,S.y,0,'Dart '+fmt(Math.hypot(S.vx,S.vy)*3.6)+' km/h',farCam)};

// force arrows (world frame, from the centre of mass)
const AR={};const mkA=(k,c)=>{const a=new T.ArrowHelper(new T.Vector3(0,1,0),new T.Vector3(),1,c,0.08,0.05);
 a.line.material.depthTest=false;a.cone.material.depthTest=false;a.line.material.transparent=a.cone.material.transparent=true;a.renderOrder=10;a.line.renderOrder=a.cone.renderOrder=10;sc.add(a);AR[k]=a};
mkA('g',0xff5d73);mkA('d',0xffb347);mkA('l',0xb59cff);mkA('t',0xe9edf5);mkA('b',0x7fe3ff);
let showF=true;const faB=el('fa');faB.addEventListener('click',()=>{showF=!showF;faB.setAttribute('aria-pressed',showF)});
const dv=new T.Vector3();
const FN={g:['Gravity','#ff5d73'],d:['Drag','#ffb347'],l:['Lift','#b59cff'],t:['Prop thrust','#e9edf5'],b:['Air boost','#7fe3ff']};
const flD=el('fl'),FL={};for(const k in FN){const sp=document.createElement('span');sp.style.borderColor=FN[k][1];sp.style.color=FN[k][1];flD.appendChild(sp);FL[k]=sp}
const tip=new T.Vector3();
const setA=(k,F,dx,dy,oz)=>{const a=AR[k],lab=FL[k];const vis=showF&&F>0.3&&Math.hypot(dx,dy)>1e-6;a.visible=vis;lab.style.display=vis&&!farCam?'':'none';if(!vis)return;
 dv.set(dx,dy,0).normalize();a.setDirection(dv);a.position.set(S.x,S.y,oz);const L=0.12*Math.sqrt(F);a.setLength(L,Math.min(0.08,L*.4),Math.min(0.05,L*.25));
 tip.copy(a.position).addScaledVector(dv,L+0.04).project(cam);
 if(tip.z>1||farCam){lab.style.display='none';return}
 const W=view.clientWidth,H=view.clientHeight;
 lab.textContent=FN[k][0]+' '+F.toFixed(F<10?1:0)+' N';
 const px=(tip.x+1)/2*W,py=(1-tip.y)/2*H,lw=lab.offsetWidth;
 lab.style.transform=`translate(${Math.max(4,Math.min(W-lw-4,px-lw/2))}px,${Math.max(4,Math.min(H-24,py-10+(k==='b'?16:k==='t'?-16:0)))}px)`};
const arrows=()=>{const sn=Math.sin(S.th),cs=Math.cos(S.th),sg=S.vax>=0?1:-1;
 // drag points along the airflow past the drone, lift across it
 setA('g',S.m*9.81,0,-1,0);
 setA('d',S.D,-S.vax,-S.vay,0);
 setA('l',S.L,-S.vay*sg,S.vax*sg,0);
 setA('t',S.Tp,sn,cs,-0.07);
 setA('b',S.Fb,sn,cs,0.07)};

// shell toggle
let ghost=true;const shB=el('sh');
const setSh=v=>{ghost=v;shB.setAttribute('aria-pressed',v);mat.shell.opacity=v?.24:1;mat.shell.transparent=v;mat.shell.depthWrite=!v;mat.shell.needsUpdate=true};
shB.addEventListener('click',()=>setSh(!ghost));

// labels
const P=Object.fromEntries(DART_PARTS.map(r=>[r[0],r]));
const AN=[['E4',8,0,0],['E1',50,17,0],['P4',115,20,0],['A3',168,67,67],['P1',165,100,-100],['P2',150,-100,-100],
['A1',300,47,0],['B1',250,0,44],['AIR',300,0,0],['A4',309,0,150],['B2',416,16,0],['B3',437,10,0],['B6',454,-9,0],['B7',455,31,0],['B8',536,0,0],['A5',585,60,60]];
const ov=el('ov'),lb=el('lb'),NS='http://www.w3.org/2000/svg';
const labels=AN.map(([id,x,y,z])=>{const o=new T.Object3D();o.position.set(x,y,z);body.add(o);
 const r=P[id],b=document.createElement('button');b.type='button';b.innerHTML=r[1]+`<em>$${r[5]}</em>`;if(id==='AIR')b.className='air';
 b.addEventListener('click',()=>{el('info').innerHTML=`<b>${r[1]}, about $${r[5]}.</b> ${r[2]}. Qty ${r[3]}, ${r[4]}.`});lb.appendChild(b);
 const gg=document.createElementNS(NS,'g');if(id==='AIR')gg.setAttribute('class','air');const ln=document.createElementNS(NS,'line'),c=document.createElementNS(NS,'circle');c.setAttribute('r',3);gg.append(ln,c);ov.appendChild(gg);
 return{id,o,b,ln,c,gg,w:0}});
const v3=new T.Vector3();
const layout=()=>{if(!showLab)return;const W=view.clientWidth,H=view.clientHeight;
 att.getWorldPosition(v3);v3.project(cam);const cy=(1-v3.y)/2*H;const bands=[[],[]];
 for(const l of labels){l.o.getWorldPosition(v3);v3.project(cam);l.sx=(v3.x+1)/2*W;l.sy=(1-v3.y)/2*H;
  const vis=v3.z<1&&v3.z>-1;l.b.style.display=l.gg.style.display=vis?'':'none';if(!vis)continue;
  if(!l.w)l.w=l.b.offsetWidth;bands[0].push(l)}
 {const all=bands[0].sort((a,b)=>a.sy-b.sy);bands[0]=all.filter((l,i)=>i%2===0);bands[1]=all.filter((l,i)=>i%2===1)}
 bands.forEach((bd,t)=>{const n=bd.length,top=Math.max(110,cy-n*15),gap=30;
  bd.forEach((l,k)=>{const y=Math.min(H-30,top+k*gap),x=t===0?12:W-l.w-12;l.b.style.transform=`translate(${x}px,${y}px)`;
   l.ln.setAttribute('x1',l.sx);l.ln.setAttribute('y1',l.sy);l.ln.setAttribute('x2',t===0?x+l.w:x);l.ln.setAttribute('y2',y+11);
   l.c.setAttribute('cx',l.sx);l.c.setAttribute('cy',l.sy)})})};

// cameras
let camMode='race',camD=5,farCam=false;const camPos=new T.Vector3(),tgt=new T.Vector3(),lastP=new T.Vector3();
const OFF={chase:new T.Vector3(-1.5,0.45,0.95),side:new T.Vector3(0.2,0.7,2.6)};
document.querySelectorAll('[data-cam]').forEach(b=>b.addEventListener('click',()=>{camMode=b.dataset.cam;ctl.enabled=camMode==='free';
 document.querySelectorAll('[data-cam]').forEach(x=>x.setAttribute('aria-pressed',x===b));
 if(camMode==='free'){ctl.target.copy(att.position);}}));

const size=()=>{const w=view.clientWidth,h=view.clientHeight;R.setSize(w,h,false);cam.aspect=w/h;cam.updateProjectionMatrix();for(const l of labels)l.w=0};
const roV=new ResizeObserver(size);roV.observe(view);size();

let first=true,flick=1;
render3d=(dt)=>{
 if(!view.clientWidth)return;
 att.position.set(S.x,S.y,0);att.rotation.z=Math.PI/2-S.th;
 // ground helpers follow the drone
 grid.position.x=Math.floor(S.x/5)*5;
 const m0=Math.floor((S.x-150)/100)*100;marks.forEach((m,i)=>{const v=m0+i*100;const on=v>0;m.sp.visible=m.st.visible=on;if(!on)return;
  m.sp.position.x=m.st.position.x=v;if(m.v!==v)drawMark(m,v)});
 const b0=Math.floor((S.x-150)/50)*50;posts.forEach((p,i)=>{p.position.x=b0+25+Math.floor(i/2)*50;p.position.z=i%2?-8:8});
 // props
 const spin=S.launched&&!S.dead;for(const p of props){if(spin)p.g.rotation.x+=p.d*dt*(reduce?4:38);p.disc.visible=spin&&!reduce}
 // air
 const fr=S.mair/Ph.mair0;mat.air.opacity=0.1+0.6*fr;mat.air.emissiveIntensity=0.25+0.75*fr;
 const on=S.md>0.001;for(const o of airParts)o.material=on?glow:o.userData.m;
 const k=Math.min(1,S.Fb/52);flick=reduce?1:.85+.15*Math.random();
 plM.opacity=0.6*k*flick;plume.scale.set(0.3+0.7*k,0.4+0.6*k,0.4+0.6*k);plume.position.x=540+160*(0.3+0.7*k);
 for(const p of parts){p.o.visible=on;if(on){p.u=(p.u+dt*S.md*6*(ts))%1;const x=380+p.u*200;p.o.position.set(x,0,0);p.o.scale.setScalar(x>540?1+(x-540)/12:1)}}
 // camera
 if(camMode==='free'){cam.position.add(v3.copy(att.position).sub(lastP));ctl.target.add(v3);ctl.update()}
 else if(camMode==='race'){ // wide view that keeps all three drones in frame
  let x0=S.x,x1=S.x,ys=S.y;for(const r of RIV){x0=Math.min(x0,r.s.x);x1=Math.max(x1,r.s.x);ys+=r.s.y}
  const asp=view.clientWidth/view.clientHeight,want=Math.max(5,(x1-x0)*1.35/(0.728*asp)+3.5);
  camD+=(want-camD)*Math.min(1,dt*(first?99:2.5));first=false;
  const cxm=(x0+x1)/2,cym=ys/3;cam.position.set(cxm-0.15*camD,Math.max(0.3,cym+0.42*camD),0.9*camD-1.3);cam.lookAt(cxm,cym,-1.3)}
 else{const off=OFF[camMode];if(!S.launched&&camMode==='chase')tgt.set(-1.4,0.4,1.1);else tgt.copy(off);
  if(first){camPos.copy(tgt);first=false}
  camPos.lerp(tgt,Math.min(1,dt*3));
  cam.position.copy(att.position).add(camPos);cam.position.y=Math.max(0.15,cam.position.y);
  cam.lookAt(att.position.x+(camMode==='chase'?0.4:0),att.position.y,0)}
 farCam=cam.position.distanceTo(att.position)>11;
 moveMotes(dt);arrows();rivals(dt);
 lastP.copy(att.position);
 R.render(sc,cam);layout()};
window.onReset=()=>{first=true};
setSh(true);
}

// ---------- main loop ----------
let last=performance.now(),chT=0;
const loop=now=>{const dt=Math.min(0.05,(now-last)/1000);last=now;
 if(tab==='flight'){tick(dt);ui(dt);ruler();render3d(dt);chT+=dt;if(chT>0.1){chT=0;drawChart()}}
 requestAnimationFrame(loop)};
show(location.hash.slice(1));
requestAnimationFrame(loop);
}
