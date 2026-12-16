// Flight view: tabs, simulation state, telemetry tables, range ruler, time histories and the 3D range scene.
// Every number shown here is read from the DartPhys state; nothing is animated independently of it.
{
const el=id=>document.getElementById(id),qa=s=>document.querySelectorAll(s);
const Ph=window.DartPhys,P=Ph.P;
const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
const fmt=(v,d=0)=>{const s=Math.abs(v).toFixed(d);return(v<0&&+s!==0?'−':'')+s};
const text=(id,v)=>{const e=el(id);if(e.textContent!==v)e.textContent=v};
const press=(sel,on)=>qa(sel).forEach(x=>x.setAttribute('aria-pressed',x===on));
const MONO='"IBM Plex Mono",ui-monospace,Menlo,monospace';
const INK='#f1f5f9',MUT='#93a7bb',DIM='#5f7890',LINE='#143049',LINE2='#1f4667',BLUE='#2e8bff',BLUE2='#8cc2ff',WARN='#f2a33a';

// ---------- tabs ----------
const TABS=['flight','booster','model'];let tab='flight';
const show=(name,push)=>{if(!TABS.includes(name))name='flight';tab=name;window.DART_TAB=name;
 for(const t of TABS)el(t).hidden=t!==name;
 qa('[data-tab]').forEach(b=>b.setAttribute('aria-selected',b.dataset.tab===name));
 if(push){try{history.replaceState(null,'','#'+name)}catch(e){try{location.hash=name}catch(e2){}}}
 window.dispatchEvent(new Event('dart-tab'))};
qa('[data-tab]').forEach(b=>b.addEventListener('click',()=>show(b.dataset.tab,true)));
window.addEventListener('hashchange',()=>show(location.hash.slice(1)));

// ---------- simulation state ----------
const env={w:0,gust:false};let age=0;
let S=Ph.init({age}),ts=1,acc=0,hist=[],peak=0,boostSpan=null,lastH=-1;
// the two reference airframes fly the same physics, battery, wind and controller as Cronus
const RIV=[{kind:'none',name:'Props only',col:'#7f93a8',z:-1.3},{kind:'solid',name:'Solid motor',col:'#d7e2ec',z:-2.6}];
// match: the references carry ballast up to the Cronus take-off mass, so only the booster differs
let match=true;
const newRivals=()=>{for(const r of RIV){r.s=Ph.init({age,kind:r.kind,match});r.peak=0}};newRivals();
let showRiv=true,onReset=()=>{};

const goB=el('go'),fireB=el('fire');
const reset=()=>{S=Ph.init({age});newRivals();acc=0;hist=[];peak=0;boostSpan=null;lastH=-1;goB.disabled=false;fireB.disabled=false;fireB.textContent='Fire boost';drawChart();onReset()};
goB.addEventListener('click',()=>{if(!S.launched){S.launched=true;for(const r of RIV)r.s.launched=true;goB.disabled=true}});
fireB.addEventListener('click',()=>{if(S.fired||S.dead)return;S.fired=true;S.tFire=S.t;for(const r of RIV){r.s.fired=true;r.s.launched=true}fireB.disabled=true;fireB.textContent='Boost fired';goB.disabled=true});
el('rs').addEventListener('click',reset);
qa('[data-ts]').forEach(b=>b.addEventListener('click',()=>{ts=+b.dataset.ts;press('[data-ts]',b)}));
// wind: slider in km/h, negative is a headwind
const windI=el('wind'),gustB=el('gust');
const windTxt=k=>{const a=Math.abs(Math.round(k));return a<1?'Calm':a+' km/h '+(k<0?'headwind':'tailwind')};
windI.addEventListener('input',()=>{const k=+windI.value;env.w=k/3.6;el('windo').textContent=windTxt(k)});
gustB.addEventListener('click',()=>{env.gust=!env.gust;gustB.setAttribute('aria-pressed',env.gust)});
// reference mass and battery wear restart the flight
qa('[data-rw]').forEach(b=>b.addEventListener('click',()=>{match=b.dataset.rw==='1';press('[data-rw]',b);reset()}));
qa('[data-age]').forEach(b=>b.addEventListener('click',()=>{age=+b.dataset.age;press('[data-age]',b);reset()}));

// ---------- model tab: every parameter the simulation uses, with where the value comes from ----------
const params=()=>{const m0=Ph.mair0,D='Design',B='Build plan',E='Estimate',C='Derived',rows=[
 ['Airframe'],
 ['Take-off mass',fmt(P.mDry+P.tankKg+m0,2),'kg',C],['Airframe, battery and electronics',fmt(P.mDry,2),'kg',B],['Tank and regulator',fmt(P.tankKg,2),'kg',B],
 ['Drag area, nose-on',fmt(P.CdA*1e4),'cm²',E],['Drag area, broadside',fmt(P.CdAside*1e4),'cm²',E],
 ['Wing area',fmt(P.S*1e4),'cm²',D],['Wing aspect ratio',fmt(P.AR),'',D],['Wing lift coefficient',fmt(P.CL,2),'',E],
 ['Cruise altitude held',fmt(P.hT),'m',D],['Pitch rate limit',fmt(P.tiltRate,1),'rad/s',E],
 ['Propellers and battery'],
 ['Static thrust, 4 × 7 in',fmt(P.T0),'N',E],['Pitch speed',fmt(P.Vp),'m/s',D],['Battery to thrust efficiency',fmt(P.etaP,2),'',E],
 ['Cells in series',fmt(P.cells),'',D],['Capacity',fmt(P.capAh*1000),'mAh',D],['Pack, lead and ESC resistance',fmt(P.Rpack*1000),'mΩ',E],
 ['Power limit, per cell under load',fmt(P.Vcut,1),'V',D],['Avionics load',fmt(P.Pidle),'W',E],
 ['Capacity after 100 / 300 flights',fmt(P.ages[1][0]*100)+' / '+fmt(P.ages[2][0]*100),'%',E],['Resistance after 100 / 300 flights',fmt(P.ages[1][1]*100)+' / '+fmt(P.ages[2][1]*100),'%',E],
 ['Air system'],
 ['Tank volume',fmt(P.tankL,1),'L',D],['Tank fill pressure',fmt(P.tankBar),'bar',D],['Regulator set pressure',fmt(P.regBar),'bar',D],['Nozzle throat diameter',fmt(P.throatMm,2),'mm',D],
 ['Air charge',fmt(m0*1000),'g',C],['Compressibility at fill pressure',fmt(P.Z,2),'',C],
 ['Blow-down exponent',fmt(P.n,2),'',E],['Nozzle velocity efficiency',fmt(P.eta,2),'',E],['Valve opening time',fmt(P.valveS,2),'s',E],
 ['Reference solid motor'],
 ['Thrust',fmt(P.solidThrust),'N',E],['Burn time',fmt(P.solidBurn,1),'s',E],['Propellant / case mass',fmt(P.solidProp*1000)+' / '+fmt(P.solidCase*1000),'g',E]];
 el('ptab').tBodies[0].innerHTML=rows.map(r=>r.length<2?`<tr class="grp"><td colspan="4">${r[0]}</td></tr>`:`<tr><td>${r[0]}</td><td>${r[1]}</td><td>${r[2]}</td><td${r[3]===E?' class="est"':''}>${r[3]}</td></tr>`).join('')};
params();
// a design value changed on the propulsion tab: the flight starts again with it
window.addEventListener('dart-params',()=>{reset();params()});

// ---------- live readouts ----------
const fl=[el('f1'),el('f2'),el('f3')];let dash=0;
const phase=()=>{if(S.dead)return'Battery empty';if(!S.launched)return S.fired?'Valve opening':'On stand';
 if(S.Fb>1)return'Boost';if(S.lim<0.98)return'Power limited';
 if(S.th<0.3&&S.tl<6)return'Climb';if(S.th<1.45)return'Transition';
 return S.fired&&S.mair<0.01?'Tank empty · cruise':'Cruise on props'};
const FBAR={g:INK,d:INK,l:INK,t:BLUE2,b:BLUE};
const stg=[...el('stg').children].slice(0,5),fbar={};for(const k in FBAR){fbar[k]=el('r-'+k).querySelector('s span');fbar[k].style.background=FBAR[k]}
let uiT=0;
const ui=dt=>{
 // schematic: flow marks move at a rate set by the mass flow; gauge, valve position and jet follow the state
 dash-=dt*(S.md*1000)*(reduce?0.3:1);for(const f of fl){f.style.opacity=S.md>0.001?1:0;f.style.strokeDashoffset=dash}
 const fr=S.mair/Ph.mair0,bar=S.Pt/1e5,pc=S.valve>0?S.Pc/1e5:0,jk=Math.min(1,S.Fb/52);
 el('tfill').setAttribute('opacity',(0.12+0.78*fr).toFixed(2));
 el('needle').setAttribute('transform',`rotate(${-120+240*Math.min(1,pc/60)} 156 31)`);
 el('vh').setAttribute('transform',`rotate(${90*S.valve} 196 50)`);
 el('jet').setAttribute('opacity',(0.75*jk).toFixed(2));
 el('jet').setAttribute('d',`M278 45L${280+16*jk} ${50-9*jk}V${50+9*jk}L278 55Z`);
 uiT+=dt;if(uiT<0.08)return;uiT=0;
 text('tlab',fmt(bar)+' bar');text('tgas',fmt(S.mair*1000)+' g');text('rset',fmt(P.regBar)+' bar');text('nthr','Ø '+fmt(P.throatMm,2)+' mm');
 text('vst',S.valve>=1?'open':S.valve>0?'opening':'closed');
 text('s1',fmt(bar));text('s1b',fmt(S.Tt-273.15));text('s2',fmt(pc));text('s3',fmt(S.md*1000));text('s4',fmt(S.ve));text('s5',fmt(S.Fb,1));text('s5b',fmt(S.imp));
 stg.forEach((d,i)=>d.classList.toggle('on',i?S.md>0.001:S.fired));
 el('spd').firstChild.textContent=fmt(Math.hypot(S.vx,S.vy)*3.6);
 text('alt',fmt(Math.max(0,S.y-P.y0),1)+' m');text('dist',fmt(S.x)+' m');text('tim',fmt(S.tl,1)+' s');text('gl',fmt(S.launched?S.a:1,1)+' g');
 const windy=Math.abs(S.w)>0.2;el('airl').hidden=!windy;
 if(windy){text('asp',fmt(Math.hypot(S.vax,S.vay)*3.6)+' km/h');text('wnd',windTxt(S.w*3.6))}
 const p=phase(),ph=el('phase');text('phase',p);ph.classList.toggle('boost',p==='Boost');ph.classList.toggle('low',S.dead||p==='Power limited');
 el('tankb').style.width=(fr*100).toFixed(1)+'%';
 const FV={g:S.m*9.81,d:S.D,l:S.L,t:S.Tp,b:S.Fb};
 for(const k in FV){text('v-'+k,fmt(FV[k],1));fbar[k].style.width=Math.min(100,FV[k]/110*100)+'%'}
 text('v-w',(S.Dw>0.05?'+':'')+fmt(Math.abs(S.Dw)<0.05?0:S.Dw,1));text('v-m',fmt(S.m,2));text('v-a',fmt(S.launched?S.ax:0,1));
 text('b-soc',fmt(S.soc*100));el('batb').style.width=(S.soc*100).toFixed(1)+'%';
 text('b-v',fmt(S.Vb,1));text('b-c',fmt(S.Vb/P.cells,2));text('b-i',fmt(S.I));text('b-p',fmt(S.Pel/1000,2));
 text('b-s',fmt(Math.max(0,S.ocv-S.Vb),1));text('b-t',fmt(Math.min(1,S.cut)*100));
 text('pk',fmt(peak));text('pk2',fmt(RIV[0].peak));text('pk3',fmt(RIV[1].peak));
 // gap rails: each airframe's distance behind whichever leads, as a marker on a rail and in metres
 const Q=[S,RIV[0].s,RIV[1].s],lx=Math.max(Q[0].x,Q[1].x,Q[2].x),gaps=Q.map(q=>lx-q.x),mgap=Math.max(...gaps);
 const scale=[50,100,200,400,800,1600,3200].find(v=>v>=mgap*1.1)||3200;text('rsl',scale+' m back');
 Q.forEach((q,i)=>{const f=Math.min(1,gaps[i]/scale)*100;el('rt'+i).style.left=(100-f)+'%';el('rf'+i).style.width=f?`calc(${f}% + 4px)`:'0';
  text('rc'+i+'v',fmt(Math.hypot(q.vx,q.vy)*3.6)+' km/h');
  text('rc'+i+'g',!q.launched?['Air boost, ','No booster, ','Solid motor, '][i]+q.m.toFixed(2)+' kg':i&&q.dead?'Battery empty':mgap<0.5?'Level':gaps[i]<0.5?'Leading':fmt(gaps[i])+' m back')});
};

// ---------- range ruler along the bottom of the view: distance from the stand, Cronus at the centre mark ----------
const ru=el('ruler'),rt=[];for(let i=0;i<16;i++){const sp=document.createElement('span');ru.appendChild(sp);rt.push(sp)}
const rm=RIV.map(r=>{const i=document.createElement('i');i.className='rv';i.style.color=r.col;ru.appendChild(i);return i});
const ruler=()=>{const W=ru.clientWidth,span=W<600?300:600,m0=Math.floor((S.x-span/2)/50)*50;
 RIV.forEach((r,i)=>{const px=W/2+(r.s.x-S.x)*W/span,on=showRiv&&px>0&&px<W;rm[i].style.display=on?'':'none';if(on)rm[i].style.transform=`translateX(${px.toFixed(1)}px)`});
 rt.forEach((sp,i)=>{const v=m0+i*50,px=W/2+(v-S.x)*W/span,on=v>=0&&px>-2&&px<W;sp.style.display=on?'':'none';if(!on)return;
  const major=v%100===0;sp.className=major?'':'h';sp.textContent=major?v+' m':'';sp.style.transform=`translateX(${px.toFixed(1)}px)`})};

// ---------- time histories: speed of the three airframes, and pack voltage ----------
const ch=el('ch'),bch=el('bch');
const prep=c=>{const dpr=Math.min(devicePixelRatio,2),W=c.clientWidth,H=c.clientHeight;
 if(c.width!==Math.round(W*dpr)||c.height!==Math.round(H*dpr)){c.width=Math.round(W*dpr);c.height=Math.round(H*dpr)}
 const x=c.getContext('2d');x.setTransform(dpr,0,0,dpr,0,0);x.clearRect(0,0,W,H);x.font='10px '+MONO;x.lineJoin='round';return[x,W,H]};
const CL=40,CB=20,CT=20,CR=12;
// frame: horizontal grid with right-aligned tick labels, time ticks along the bottom
const axes=(cx,W,H,X,Y,yt,tMax,tStep,unit)=>{cx.lineWidth=1;cx.textBaseline='middle';
 yt.forEach((v,i)=>{const y=Math.round(Y(v))+.5;cx.strokeStyle=i?LINE:LINE2;cx.beginPath();cx.moveTo(CL,y);cx.lineTo(W-CR,y);cx.stroke();
  cx.fillStyle=DIM;const s=String(v);cx.fillText(s,CL-6-cx.measureText(s).width,y)});
 cx.textBaseline='alphabetic';cx.fillStyle=DIM;cx.fillText(unit,CL-6-cx.measureText(unit).width,9);
 for(let t=0;t<=tMax;t+=tStep){const x=Math.round(X(t))+.5;cx.fillStyle=LINE2;cx.fillRect(x-.5,H-CB,1,4);cx.fillStyle=DIM;const s=t+(t===tMax?' s':'');cx.fillText(s,x-cx.measureText(s).width/2,H-4)}};
const drawChart=()=>{if(!ch.clientWidth)return;
 const tEnd=hist.length?hist[hist.length-1][0]:0,tMax=Math.max(20,Math.ceil((tEnd+3)/10)*10),tStep=tMax>30?10:5;
 {const[cx,W,H]=prep(ch),vMax=Math.max(450,Math.ceil((Math.max(peak,RIV[0].peak,RIV[1].peak)+20)/100)*100+50),X=t=>CL+(W-CL-CR)*t/tMax,Y=v=>CT+(H-CT-CB)*(1-v/vMax);
  if(boostSpan){cx.fillStyle='rgba(46,139,255,.16)';cx.fillRect(X(boostSpan[0]),CT,Math.max(1,X(boostSpan[1])-X(boostSpan[0])),H-CT-CB)}
  axes(cx,W,H,X,Y,vMax>450?[0,100,200,300,400,500]:[0,100,200,300,400],tMax,tStep,'km/h');
  const line=(j,col,w)=>{cx.strokeStyle=col;cx.lineWidth=w;cx.beginPath();let st=false,lx=0,ly=0;
   for(const p of hist){if(p[0]>tMax)break;lx=X(p[0]);ly=Y(Math.max(0,p[j]));st?cx.lineTo(lx,ly):cx.moveTo(lx,ly);st=true}cx.stroke();
   if(st){cx.fillStyle='#071827';cx.fillRect(lx-3,ly-3,6,6);cx.lineWidth=1.5;cx.strokeRect(lx-2.5,ly-2.5,5,5)}};
  if(hist.length){line(3,RIV[0].col,1.5);line(4,RIV[1].col,1.5);line(1,BLUE,2)}}
 {const[cx,W,H]=prep(bch),v0=16,v1=26,X=t=>CL+(W-CL-CR)*t/tMax,Y=v=>CT+(H-CT-CB)*(1-(v-v0)/(v1-v0));
  axes(cx,W,H,X,Y,[16,18,20,22,24,26],tMax,tStep,'V');
  cx.strokeStyle=WARN;cx.lineWidth=1;cx.setLineDash([4,4]);cx.beginPath();cx.moveTo(CL,Math.round(Y(18))+.5);cx.lineTo(W-CR,Math.round(Y(18))+.5);cx.stroke();cx.setLineDash([]);
  if(hist.length){cx.strokeStyle=INK;cx.lineWidth=1.5;cx.beginPath();hist.forEach((p,i)=>{const y=Y(Math.max(v0,p[2]));i?cx.lineTo(X(p[0]),y):cx.moveTo(X(p[0]),y)});cx.stroke()}}};
new ResizeObserver(drawChart).observe(ch);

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

// ---------- 3D range scene ----------
const view=el('view'),cv=el('cv');
let R=null;
if(window.THREE&&THREE.OrbitControls){try{R=new THREE.WebGLRenderer({canvas:cv,antialias:true})}catch(e){R=null}}
let render3d=()=>{};
if(!R){el('nogl').hidden=false;cv.style.display='none';qa('[data-cam],#sh,#fa,#rv').forEach(b=>b.disabled=true)}
else{
const T=THREE,D2=Math.PI/180,HORIZON=0x0d3051,ZENITH=0x030c16,GROUND=0x06192b;
R.setPixelRatio(Math.min(devicePixelRatio,2));R.setClearColor(HORIZON);
const sc=new T.Scene();sc.fog=new T.Fog(HORIZON,70,900);
const cam=new T.PerspectiveCamera(40,1,0.02,2400);
const ctl=new T.OrbitControls(cam,cv);ctl.enableDamping=true;ctl.minDistance=0.5;ctl.maxDistance=30;ctl.enabled=false;
sc.add(new T.HemisphereLight(0xd3e2f2,0x10263b,1.0));
const sun=new T.DirectionalLight(0xffffff,0.95);sun.position.set(-4,8,6);sc.add(sun);
const rim=new T.DirectionalLight(0x6fb0ff,0.35);rim.position.set(5,-1,-6);sc.add(rim);

// sky: one dome, horizon to zenith, centred on the camera
const sky=(()=>{const g=new T.SphereGeometry(1800,32,20),n=g.attributes.position.count,c=new Float32Array(n*3),a=new T.Color(HORIZON),b=new T.Color(ZENITH),q=new T.Color();
 for(let i=0;i<n;i++){const t=Math.max(0,Math.min(1,g.attributes.position.getY(i)/1800*2.4));q.copy(a).lerp(b,Math.pow(t,0.55));c[i*3]=q.r;c[i*3+1]=q.g;c[i*3+2]=q.b}
 g.setAttribute('color',new T.BufferAttribute(c,3));
 const m=new T.Mesh(g,new T.MeshBasicMaterial({vertexColors:true,side:T.BackSide,fog:false,depthWrite:false}));m.renderOrder=-1;sc.add(m);return m})();

// range: one ground plane with a computed grid at 1, 10 and 100 m. Each level is drawn one pixel wide and fades out
// where its cells get too small to resolve, so the grid reads at any camera distance. Flight lines, stands, a board every 100 m
const flat=g=>g.rotateX(-Math.PI/2);
const groundM=new T.ShaderMaterial({extensions:{derivatives:true},
 uniforms:{base:{value:new T.Color(GROUND)},l1:{value:new T.Color(0x0e2c48)},l2:{value:new T.Color(0x1b4a75)},l3:{value:new T.Color(0x4a8cc4)},fogC:{value:new T.Color(HORIZON)},fogN:{value:sc.fog.near},fogF:{value:sc.fog.far}},
 vertexShader:'varying vec3 wp;void main(){vec4 w=modelMatrix*vec4(position,1.0);wp=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
 fragmentShader:`varying vec3 wp;uniform vec3 base,l1,l2,l3,fogC;uniform float fogN,fogF;
 float grid(vec2 p,float s,float wd){vec2 c=p/s,w=fwidth(c),g=abs(fract(c-0.5)-0.5)/(w*wd);return(1.0-min(min(g.x,g.y),1.0))*(1.0-smoothstep(0.06,0.3,max(w.x,w.y)));}
 void main(){vec3 c=mix(base,l1,grid(wp.xz,1.0,1.0));c=mix(c,l2,grid(wp.xz,10.0,1.0));c=mix(c,l3,grid(wp.xz,100.0,1.3));
  gl_FragColor=vec4(mix(c,fogC,smoothstep(fogN,fogF,distance(cameraPosition,wp))),1.0);}`});
const ground=new T.Mesh(flat(new T.PlaneGeometry(6000,6000)),groundM);sc.add(ground);
const follow=[ground];
const seg=(x0,y0,z0,x1,y1,z1,col,op)=>{const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(new Float32Array([x0,y0,z0,x1,y1,z1]),3));
 const l=new T.Line(g,new T.LineBasicMaterial({color:col,transparent:true,opacity:op}));l.frustumCulled=false;sc.add(l);return l};
const ringG=flat(new T.RingGeometry(0.425,0.45,64)),padM=new T.MeshBasicMaterial({color:0xf1f5f9,transparent:true,opacity:.6});
for(const[z,c]of[[0,BLUE],[RIV[0].z,RIV[0].col],[RIV[1].z,RIV[1].col]]){follow.push(seg(-3000,0.02,z,3000,0.02,z,c,.55));
 const pd=new T.Mesh(ringG,padM);pd.position.set(0,0.022,z);sc.add(pd)}
const marks=[];for(let i=0;i<7;i++){
 const cvs=document.createElement('canvas');cvs.width=256;cvs.height=80;const tx=new T.CanvasTexture(cvs);
 const sp=new T.Sprite(new T.SpriteMaterial({map:tx,transparent:true}));sp.scale.set(6.4,2,1);sp.position.set(0,3,-8);sc.add(sp);
 marks.push({cvs,tx,sp,st:seg(0,0,-8,0,2,-8,0x9fb6cc,.8),v:null})}
const drawMark=(m,v)=>{const c=m.cvs.getContext('2d');c.clearRect(0,0,256,80);c.fillStyle='rgba(4,16,27,.9)';c.fillRect(0,0,256,80);c.strokeStyle='#5f7890';c.lineWidth=3;c.strokeRect(1.5,1.5,253,77);
 c.fillStyle=INK;c.font='500 42px '+MONO;c.textAlign='center';c.textBaseline='middle';c.fillText(v+' m',128,43);m.tx.needsUpdate=true;m.v=v};
// boards and charts are drawn on canvases, so draw them again once the web font has loaded
if(document.fonts&&document.fonts.load)Promise.all([document.fonts.load('500 42px "IBM Plex Mono"'),document.fonts.load('10px "IBM Plex Mono"')]).then(()=>{marks.forEach(m=>{m.v=null});drawChart()}).catch(()=>{});

// airframe, in millimetres, nose at x=0, tail at +540 (same geometry as the build plan, parts closed up)
const M=(c,o={})=>new T.MeshStandardMaterial(Object.assign({color:c,roughness:.5,metalness:.2},o));
const mat={
 carbon:M(0x2b3541,{roughness:.5,metalness:.3}),
 shell:M(0x7fb0ee,{roughness:.5,metalness:.1,transparent:true,opacity:.2,side:T.DoubleSide,depthWrite:false}),
 tank:M(0x6b7d90,{roughness:.35,metalness:.5,transparent:true,opacity:.4,depthWrite:false}),
 air:M(0x2e8bff,{emissive:0x1668c0,emissiveIntensity:.6,roughness:.3,transparent:true,opacity:.65}),
 band:M(0x2b3846),alu:M(0x8a98a8,{roughness:.3,metalness:.85}),steel:M(0xb1bdca,{roughness:.3,metalness:.85}),
 motor:M(0x4d5866,{roughness:.35,metalness:.8}),bell:M(0x232c38,{roughness:.4,metalness:.6}),
 prop:M(0x1b222b,{roughness:.6}),disc:new T.MeshBasicMaterial({color:0xcfe0f0,transparent:true,opacity:.07,side:T.DoubleSide,depthWrite:false}),
 batt:M(0x33424f,{roughness:.6}),pcb:M(0x1d3a52,{roughness:.6}),black:M(0x10151b,{roughness:.6}),tpu:M(0x2b3846,{roughness:.8})
};
const glow=M(0x2e8bff,{emissive:0x1668c0,emissiveIntensity:1,roughness:.3});
const att=new T.Group();sc.add(att);              // world position + pitch
const piv=new T.Group();piv.scale.setScalar(0.001);piv.rotation.y=Math.PI;att.add(piv);
const body=new T.Group();body.position.x=-260;piv.add(body); // CG 260 mm behind the nose
const add=(geo,m,id,x=0,y=0,z=0)=>{const o=new T.Mesh(geo,m);o.position.set(x,y,z);o.userData.id=id;o.userData.m=m;body.add(o);return o};
const lathe=pts=>new T.LatheGeometry(pts.map(([r,x])=>new T.Vector2(r,x)),48).rotateZ(-Math.PI/2);
const cylX=(r,len,seg=32)=>new T.CylinderGeometry(r,r,len,seg).rotateZ(Math.PI/2);
const rod=(a,b,r,m,id)=>{const d=new T.Vector3().subVectors(b,a);const o=add(new T.CylinderGeometry(r,r,d.length(),12),m,id);o.position.copy(a).addScaledVector(d,.5);o.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),d.normalize());return o};

// one-piece shell outline: nose, body, tail cone with no seams
const sp=[];for(let i=0;i<=16;i++){const t=i/16;sp.push([47.5*Math.sqrt(1-(1-t)**2),70*t])}sp.push([47.5,430],[13,540]);
add(lathe(sp),mat.shell,'A1');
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
add(lathe(tk.map(([r,x])=>[Math.max(0,r-3.5),x])),mat.air,'AIR');
add(lathe(tk),mat.tank,'B1');add(cylX(45,14),mat.band,'B1',284);
for(const x of [215,355])add(new T.TorusGeometry(45.5,2.2,8,40).rotateY(Math.PI/2),mat.tpu,'A6',x);
const w=add(new T.BoxGeometry(108,5,324),mat.carbon,'A4',309);w.rotation.z=-2*D2;
// air path parts, butted end to end: tank neck 393, regulator 393-429, valve 429-445, ball valve 445-463, line 463-522, nozzle 522-540
const airParts=[],ap=o=>(airParts.push(o),o);
ap(add(cylX(12,10),mat.alu,'B2',398));
ap(add(cylX(16,26),mat.alu,'B2',416));add(new T.CylinderGeometry(8,8,6,24).rotateX(Math.PI/2),mat.alu,'B2',416,0,19);
ap(add(cylX(10,16),mat.bell,'B3',437));
ap(add(new T.SphereGeometry(9,24,16),mat.steel,'B6',454));add(new T.CylinderGeometry(1.5,1.5,12,8),mat.alu,'B6',454,12);
add(new T.BoxGeometry(28,14,18),mat.black,'B7',455,24);
ap(add(cylX(4,60),mat.alu,'B5',492));
ap(add(lathe([[4,522],[6,522],[6,540],[3.7,540],[1.75,533],[3,527],[4,524]]),mat.alu,'B8'));
add(new T.CylinderGeometry(31,31,2,40).rotateZ(Math.PI/2),mat.carbon,'A2',500);
for(let k=0;k<4;k++){const a=Math.PI/4+k*Math.PI/2,c=Math.cos(a),s=Math.sin(a);
 rod(new T.Vector3(495,33*c,33*s),new T.Vector3(585,84*c,84*s),2.5,mat.carbon,'A5');
 add(new T.SphereGeometry(6,16,12),mat.tpu,'A5',588,86*c,86*s)}
// the jet: a cold air jet has no flame, so it is drawn as a faint condensation cone whose length follows the thrust
const plM=new T.MeshBasicMaterial({color:0xdcecff,transparent:true,opacity:0,depthWrite:false,side:T.DoubleSide});
const plume=new T.Mesh(new T.ConeGeometry(22,320,32,1,true).rotateZ(Math.PI/2),plM);plume.position.x=700;plume.userData.fx=true;body.add(plume);

// streaklines: markers carried by the air past the airframes, so airspeed and wind can be read off the scene.
// They fill a slab around the flight lines, centred on what the camera frames (airC) and growing with the camera distance (airD).
const NM=220,mp=new Float32Array(NM*3),mg=new T.BufferGeometry(),mv=new Float32Array(NM*6);
for(let i=0;i<NM*3;i++)mp[i]=Math.random()-.5;
let airD=5;const airC=[0,0];
mg.setAttribute('position',new T.BufferAttribute(mv,3));
const motes=new T.LineSegments(mg,new T.LineBasicMaterial({color:0xbfd6ee,transparent:true,opacity:.3}));motes.frustumCulled=false;sc.add(motes);
const moveMotes=dt=>{const rx=S.dead?0:S.w-S.vx,ry=S.dead?0:-S.vy; // air velocity relative to Cronus
 const BX=Math.max(36,airD*2.8),BY=Math.max(3,airD*0.1),BZ=Math.max(5,airD*0.14),n=Math.min(NM,Math.round(60+airD*2));
 const k=(reduce?0.004:0.014)*Math.max(1,airD/13); // a streak is the path covered in a fixed time, longer when the camera is far
 for(let i=0;i<n;i++){let u=mp[i*3]+rx*dt*ts/BX,v=mp[i*3+1]+ry*dt*ts/BY;u-=Math.round(u);v-=Math.round(v);mp[i*3]=u;mp[i*3+1]=v;
  const wx=airC[0]+u*BX,wy=Math.max(0.05,airC[1]+v*BY),wz=mp[i*3+2]*BZ-1.3;
  mv[i*6]=wx;mv[i*6+1]=wy;mv[i*6+2]=wz;mv[i*6+3]=wx-rx*k;mv[i*6+4]=wy-ry*k;mv[i*6+5]=wz}
 mg.setDrawRange(0,n*2);mg.attributes.position.needsUpdate=true};

// per airframe: ground shadow, a drop line to the ground, the flown path, and a tracking box with a tag when it is far away
const shadowTex=(()=>{const c=document.createElement('canvas');c.width=c.height=64;const g=c.getContext('2d'),gr=g.createRadialGradient(32,32,2,32,32,31);
 gr.addColorStop(0,'rgba(0,0,0,.85)');gr.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=gr;g.fillRect(0,0,64,64);return new T.CanvasTexture(c)})();
const boxTex=c=>{const cv2=document.createElement('canvas');cv2.width=cv2.height=64;const g=cv2.getContext('2d');g.strokeStyle=c;g.lineWidth=5;g.strokeRect(8,8,48,48);return new T.CanvasTexture(cv2)};
const NTR=900;
const track=(col,z)=>{const o={z,col,n:0,last:-1};
 o.sh=new T.Mesh(flat(new T.PlaneGeometry(1,1)),new T.MeshBasicMaterial({map:shadowTex,transparent:true,depthWrite:false}));o.sh.position.y=0.035;sc.add(o.sh);
 o.dropG=new T.BufferGeometry();o.dropG.setAttribute('position',new T.BufferAttribute(new Float32Array(6),3));
 o.drop=new T.Line(o.dropG,new T.LineBasicMaterial({color:col,transparent:true,opacity:.45}));o.drop.frustumCulled=false;sc.add(o.drop);
 o.pathA=new Float32Array(NTR*3);o.pathG=new T.BufferGeometry();o.pathG.setAttribute('position',new T.BufferAttribute(o.pathA,3));o.pathG.setDrawRange(0,0);
 o.path=new T.Line(o.pathG,new T.LineBasicMaterial({color:col,transparent:true,opacity:.75}));o.path.frustumCulled=false;sc.add(o.path);
 o.box=new T.Sprite(new T.SpriteMaterial({map:boxTex(col),transparent:true,depthTest:false,sizeAttenuation:false,fog:false}));o.box.scale.set(0.03,0.03,1);o.box.renderOrder=20;sc.add(o.box);
 o.tag=document.createElement('span');o.tag.style.borderLeft='2px solid '+col;el('fl').appendChild(o.tag);return o};
// q is the physics state; the path gets a point every 0.04 s of flight
const follows=(o,q,on,far)=>{const y=q.y;o.sh.visible=o.drop.visible=o.path.visible=on;if(!on){o.box.visible=false;return}
 const k=1.1+y*0.06;o.sh.scale.set(k,k,k);o.sh.position.set(q.x,0.035,o.z);o.sh.material.opacity=Math.max(0.16,0.7-y*0.03);
 const d=o.dropG.attributes.position.array;d[0]=d[3]=q.x;d[1]=y;d[2]=d[5]=o.z;d[4]=0;o.dropG.attributes.position.needsUpdate=true;
 if(q.launched&&q.tl-o.last>=0.04){if(o.n===NTR){o.pathA.copyWithin(0,3);o.n--}o.pathA[o.n*3]=q.x;o.pathA[o.n*3+1]=y;o.pathA[o.n*3+2]=o.z;o.n++;o.last=q.tl;
  o.pathG.setDrawRange(0,o.n);o.pathG.attributes.position.needsUpdate=true}
 o.box.visible=far>0;o.box.material.opacity=far;o.box.position.set(q.x,y,o.z)};
const clearTrack=o=>{o.n=0;o.last=-1;o.pathG.setDrawRange(0,0)};
const own=track(BLUE,0);

// reference airframes: copies of the airframe without the air system, on their own flight lines
const AIRIDS=['AIR','B1','A6','B2','B3','B5','B6','B7','B8'];
const flM=new T.MeshBasicMaterial({color:0xf4f7fa,transparent:true,opacity:0,depthWrite:false,side:T.DoubleSide});
for(const r of RIV){const g=att.clone(true);sc.add(g);r.g=g;r.pr=[];
 const shM=M(new T.Color(r.col).multiplyScalar(0.8).getHex(),{roughness:.5,metalness:.2});
 g.traverse(o=>{if(o.userData.fx||AIRIDS.includes(o.userData.id))o.visible=false;if(o.userData.id==='A1')o.material=shM;if(o.userData.prop)r.pr.push(o)});
 if(r.kind==='solid'){const bd=g.children[0].children[0];
  const mo=new T.Mesh(cylX(14.5,80),M(0x39444f,{roughness:.6}));mo.position.x=505;bd.add(mo);
  r.fl=new T.Mesh(new T.ConeGeometry(20,260,24,1,true).rotateZ(Math.PI/2),flM);r.fl.position.x=545+130;bd.add(r.fl)}
 r.tr=track(r.col,r.z)}
const tip=new T.Vector3();
const placed=[];
const placeTag=(tag,x,y,z,txt,on)=>{tip.set(x,y,z).project(cam);const ok=on&&tip.z<1&&Math.abs(tip.x)<1&&Math.abs(tip.y)<1;tag.style.display=ok?'':'none';if(!ok)return;
 const W=view.clientWidth,H=view.clientHeight;if(tag.textContent!==txt)tag.textContent=txt;const lw=tag.offsetWidth,px=(tip.x+1)/2*W,py=(1-tip.y)/2*H;
 const tx=px+lw+22>W?px-lw-18:px+18;let ty=Math.max(4,Math.min(H-56,py-10));
 for(const q of placed)if(tx<q[0]+q[2]+4&&tx+lw+4>q[0]&&Math.abs(ty-q[1])<21)ty=q[1]+21;
 placed.push([tx,ty,lw]);tag.style.transform=`translate(${tx.toFixed(1)}px,${ty.toFixed(1)}px)`};
const rvB=el('rv');rvB.addEventListener('click',()=>{showRiv=!showRiv;rvB.setAttribute('aria-pressed',showRiv)});
const farOf=p=>Math.max(0,Math.min(1,(cam.position.distanceTo(p)-9)/8));
const rivals=dt=>{placed.length=0;for(const r of RIV){const q=r.s;r.g.visible=showRiv;r.g.position.set(q.x,q.y,r.z);r.g.rotation.z=Math.PI/2-q.th;
  const spin=q.launched&&!q.dead&&!S.dead;for(const p of r.pr){if(spin)p.rotation.x+=p.userData.prop*dt*(reduce?4:38);p.children[1].visible=spin&&!reduce}
  if(r.fl){r.fl.visible=q.Fb>1;flM.opacity=q.Fb>1?.5:0}
  follows(r.tr,q,showRiv,farOf(r.g.position));
  placeTag(r.tr.tag,q.x,q.y,r.z,r.name+'  '+fmt(Math.hypot(q.vx,q.vy)*3.6)+' km/h',showRiv)}
 follows(own,S,true,farOf(att.position));
 placeTag(own.tag,S.x,S.y,0,'Cronus  '+fmt(Math.hypot(S.vx,S.vy)*3.6)+' km/h',farCam)};

// force vectors, world frame, from the centre of mass, all to one linear scale: 10 N = 0.1 m
const NSCALE=0.01,AR={};
const mkA=(k,c)=>{const a=new T.ArrowHelper(new T.Vector3(0,1,0),new T.Vector3(),1,c,0.08,0.05);
 a.line.material.depthTest=false;a.cone.material.depthTest=false;a.line.material.transparent=a.cone.material.transparent=true;a.renderOrder=10;a.line.renderOrder=a.cone.renderOrder=10;sc.add(a);AR[k]=a};
const FN={g:['Weight',INK],d:['Drag',INK],l:['Lift',INK],t:['Prop thrust',BLUE2],b:['Air boost',BLUE]};
for(const k in FN)mkA(k,new T.Color(FN[k][1]).getHex());
let showF=true;const faB=el('fa');faB.addEventListener('click',()=>{showF=!showF;faB.setAttribute('aria-pressed',showF)});
const dv=new T.Vector3();
const flD=el('fl'),FL={};for(const k in FN){const s=document.createElement('span');s.style.borderLeft='2px solid '+FN[k][1];flD.appendChild(s);FL[k]=s}
const setA=(k,F,dx,dy,oz)=>{const a=AR[k],lab=FL[k],vis=showF&&F>0.5&&Math.hypot(dx,dy)>1e-6;a.visible=vis;lab.style.display=vis&&!farCam?'':'none';if(!vis)return;
 dv.set(dx,dy,0).normalize();a.setDirection(dv);a.position.set(S.x,S.y,oz);const L=NSCALE*F;a.setLength(L,Math.min(0.07,L*.4),Math.min(0.04,L*.25));
 tip.copy(a.position).addScaledVector(dv,L+0.04).project(cam);
 if(tip.z>1||farCam){lab.style.display='none';return}
 const W=view.clientWidth,H=view.clientHeight;
 lab.textContent=FN[k][0]+'  '+F.toFixed(F<10?1:0)+' N';
 const px=(tip.x+1)/2*W,py=(1-tip.y)/2*H,lw=lab.offsetWidth;
 lab.style.transform=`translate(${Math.max(4,Math.min(W-lw-4,px-lw/2))}px,${Math.max(4,Math.min(H-50,py-10+(k==='b'?16:k==='t'?-16:0)))}px)`};
const arrows=()=>{const sn=Math.sin(S.th),cs=Math.cos(S.th),sg=S.vax>=0?1:-1;
 // drag points along the airflow past the airframe, lift across it
 setA('g',S.m*9.81,0,-1,0);
 setA('d',S.D,-S.vax,-S.vay,0);
 setA('l',S.L,-S.vay*sg,S.vax*sg,0);
 setA('t',S.Tp,sn,cs,-0.07);
 setA('b',S.Fb,sn,cs,0.07)};

// shell: see-through to show the air system, or closed
let ghost=true;const shB=el('sh');
const setSh=v=>{ghost=v;shB.setAttribute('aria-pressed',v);mat.shell.opacity=v?.26:1;mat.shell.transparent=v;mat.shell.depthWrite=!v;mat.shell.needsUpdate=true};
shB.addEventListener('click',()=>setSh(!ghost));

// cameras
const v3=new T.Vector3();
let camMode='race',camD=5,farCam=false,first=true;const camPos=new T.Vector3(),tgt=new T.Vector3(),lastP=new T.Vector3();
const OFF={chase:new T.Vector3(-1.5,0.45,0.95),side:new T.Vector3(0.2,0.7,2.6)};
qa('[data-cam]').forEach(b=>b.addEventListener('click',()=>{camMode=b.dataset.cam;ctl.enabled=camMode==='free';press('[data-cam]',b);
 if(camMode==='free')ctl.target.copy(att.position)}));
const size=()=>{const w=view.clientWidth,h=view.clientHeight;if(!w)return;R.setSize(w,h,false);cam.aspect=w/h;cam.updateProjectionMatrix()};
new ResizeObserver(size).observe(view);size();

render3d=dt=>{
 if(!view.clientWidth)return;
 att.position.set(S.x,S.y,0);att.rotation.z=Math.PI/2-S.th;
 // the range follows the airframe: the plane and the flight lines slide with it (the grid is fixed to the ground), boards step in 100 m
 for(const o of follow)o.position.x=S.x;
 const m0=Math.floor((S.x-250)/100)*100;marks.forEach((m,i)=>{const v=m0+i*100,on=v>0;m.sp.visible=m.st.visible=on;if(!on)return;
  m.sp.position.x=m.st.position.x=v;if(m.v!==v)drawMark(m,v)});
 // props
 const spin=S.launched&&!S.dead;for(const p of props){if(spin)p.g.rotation.x+=p.d*dt*(reduce?4:38);p.disc.visible=spin&&!reduce}
 // air: the charge fades with the mass left, the line lights while there is flow, the jet scales with thrust
 const fr=S.mair/Ph.mair0;mat.air.opacity=0.1+0.6*fr;mat.air.emissiveIntensity=0.2+0.5*fr;
 const on=S.md>0.001;for(const o of airParts)o.material=on?glow:o.userData.m;
 const k=Math.min(1,S.Fb/52);plM.opacity=0.34*k;plume.visible=k>0.01;plume.scale.set(0.3+0.7*k,0.4+0.6*k,0.4+0.6*k);plume.position.x=540+160*(0.3+0.7*k);
 // camera
 if(camMode==='free'){cam.position.add(v3.copy(att.position).sub(lastP));ctl.target.add(v3);ctl.update()}
 else if(camMode==='race'){ // wide view that keeps all three airframes in frame
  let x0=S.x,x1=S.x,ys=S.y;for(const r of RIV){x0=Math.min(x0,r.s.x);x1=Math.max(x1,r.s.x);ys+=r.s.y}
  const asp=view.clientWidth/view.clientHeight,want=Math.max(4.4,(x1-x0)*1.6/(0.728*asp)+3.5);
  camD+=(want-camD)*Math.min(1,dt*(first?99:2.5));first=false;
  const cxm=(x0+x1)/2,cym=ys/3;cam.position.set(cxm-0.15*camD,Math.max(0.3,cym+0.24*camD),0.96*camD-1.3);cam.lookAt(cxm,cym,-1.3);airC[0]=cxm;airC[1]=cym;airD=camD}
 else{const off=OFF[camMode];if(!S.launched&&camMode==='chase')tgt.set(-1.4,0.4,1.1);else tgt.copy(off);
  if(first){camPos.copy(tgt);first=false}
  camPos.lerp(tgt,Math.min(1,dt*3));
  cam.position.copy(att.position).add(camPos);cam.position.y=Math.max(0.15,cam.position.y);
  cam.lookAt(att.position.x+(camMode==='chase'?0.4:0),att.position.y,0)}
 {const dd=cam.position.distanceTo(att.position);farCam=dd>11;if(camMode!=='race'){airC[0]=S.x;airC[1]=S.y;airD=dd}}
 sky.position.copy(cam.position);
 moveMotes(dt);arrows();rivals(dt);
 lastP.copy(att.position);
 R.render(sc,cam)};
onReset=()=>{first=true;clearTrack(own);for(const r of RIV)clearTrack(r.tr)};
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
