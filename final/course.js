// Race page: Cronus and the two reference airframes fly one flying lap of a gate course. Lap times and every trace come from
// CronusLap (lap.js); the 3D view replays them. The Cronus boost point is set by hand or put where a sweep of the whole lap
// found the fastest time; the solid motor always fires at its own fastest point.
{
const el=id=>document.getElementById(id),qa=s=>document.querySelectorAll(s);
const Ph=window.DartPhys,P=Ph.P,Lp=window.CronusLap,Mdl=window.CronusModel;
const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
const fmt=(v,d=0)=>{const s=Math.abs(v).toFixed(d);return(v<0&&+s!==0?'−':'')+s};
const sgn=(v,d)=>(v>=0?'+':'−')+Math.abs(v).toFixed(d);
const text=(id,v)=>{const e=el(id);if(e&&e.textContent!==v)e.textContent=v};
const press=(sel,on)=>qa(sel).forEach(x=>x.setAttribute('aria-pressed',x===on));
const clamp=(v,a,b)=>v<a?a:v>b?b:v;
const FONT='"Hanken Grotesk",system-ui,sans-serif';
const INK='#f4f7fb',MUT='#a6b6c7',DIM='#6d8298',BLUE='#3d95ff',BLUE2='#a9cfff',GREY='#7f93a8',PALE='#d7e2ec';
const C=Lp.course(),L=C.L,N=C.n;
const GATES=[0,215,345,470,760,990,1048,1188,1292];  // gate positions along the line, m from the start gate
const LANE=4.5;                                      // the three fly the same line; they are drawn this far apart
const AF=[{kind:'air',name:'Cronus',col:BLUE,lane:0},{kind:'solid',name:'Solid motor',col:PALE,lane:LANE},{kind:'none',name:'Props only',col:GREY,lane:-LANE}];
const NS=160;                                        // boost points tried in the sweep
const V0=140/3.6,V1=400/3.6;                         // speed colour scale of the course line

// course point at distance s, moved sideways by lane metres
const at=(s,lane,o)=>{s=((s%L)+L)%L;const x=s/C.ds,i=Math.floor(x)%N,j=(i+1)%N,f=x-Math.floor(x);
 let tx=C.tx[i]+(C.tx[j]-C.tx[i])*f,ty=C.ty[i]+(C.ty[j]-C.ty[i])*f,tz=C.tz[i]+(C.tz[j]-C.tz[i])*f;const l=Math.hypot(tx,ty,tz);tx/=l;ty/=l;tz/=l;
 const h=Math.hypot(tx,tz)||1,sx=-tz/h,sz=tx/h;
 o.x=C.x[i]+(C.x[j]-C.x[i])*f+sx*lane;o.y=C.y[i]+(C.y[j]-C.y[i])*f;o.z=C.z[i]+(C.z[j]-C.z[i])*f+sz*lane;o.tx=tx;o.ty=ty;o.tz=tz;o.sx=sx;o.sz=sz;o.i=i;return o};

// ---------- laps ----------
let sig='',E={},v0=0,RUN={},SW={air:new Float32Array(NS),solid:new Float32Array(NS),n:0},BEST={air:null,solid:null},fireC=389,auto=true,job=null;
const sigOf=()=>[P.tankBar,P.regBar,P.throatMm,P.rho.toFixed(5),P.tempC,P.elev].join();
const fireAt=k=>k*L/NS;
const lapOf=(kind,fire,dt,trace)=>Lp.run(C,{kind,v0,env:E[kind],dt,fire,trace});
// the course line takes its colours from the Cronus lap
let onLaps=()=>{};
const runC=f=>{fireC=clamp(Math.round(f),0,Math.floor(L));RUN.air=lapOf('air',fireC,0.002,0.02);el('rf').value=fireC;fill(el('rf'));onLaps()};
// best of a sweep, then a 1 m search either side of it
const refine=(kind,a)=>{let k=0;for(let i=1;i<NS;i++)if(a[i]<a[k])k=i;let bf=fireAt(k),bt=a[k];
 for(let f=Math.max(0,fireAt(k)-9);f<=Math.min(L-1,fireAt(k)+9);f+=1){const t=lapOf(kind,f,0.004).lap;if(t<bt){bt=t;bf=f}}return Math.round(bf)};
const compute=()=>{const s=sigOf();if(s===sig)return;sig=s;
 for(const a of AF)E[a.kind]=Lp.envelope(C,a.kind);
 v0=Lp.flying(C,E.none);
 RUN.none=lapOf('none',null,0.002,0.02);
 RUN.solid=lapOf('solid',BEST.solid!=null?BEST.solid:396,0.002,0.02);
 SW.n=0;BEST.air=BEST.solid=null;el('rbb').disabled=true;runC(fireC);
 if(job)clearTimeout(job);let k=0;
 // the sweep runs in slices so the page keeps responding
 const go=()=>{const t0=performance.now();while(k<NS&&performance.now()-t0<20){SW.air[k]=lapOf('air',fireAt(k),0.004).lap;SW.solid[k]=lapOf('solid',fireAt(k),0.004).lap;k++}
  SW.n=k;drawSweep();text('rbt','Sweeping '+Math.round(k/NS*100)+' %');
  if(k<NS){job=setTimeout(go,0);return}
  job=null;BEST.air=refine('air',SW.air);BEST.solid=refine('solid',SW.solid);
  RUN.solid=lapOf('solid',BEST.solid,0.002,0.02);BEST.airLap=lapOf('air',BEST.air,0.002).lap;
  if(auto)runC(BEST.air);else onLaps()};
 go()};

// ---------- replay ----------
let tR=0,playing=false,rate=1,drawnT=-1;
const tEnd=()=>Math.max(RUN.air.lap,RUN.solid.lap,RUN.none.lap)+1.2;
// state of one lap at time t; after the finish it carries on along the line at its finishing speed
const sample=(R,t,o)=>{const tr=R.trace;
 if(t>=R.lap){const e=tr[tr.length-1];o.s=L+R.vEnd*(t-R.lap);o.v=R.vEnd;o.al=0;o.mode=0;o.Fb=0;o.ld=1;o.Pt=e.Pt;o.soc=e.soc;o.done=true;o.dir=null;return o}
 let lo=0,hi=tr.length-1;while(hi-lo>1){const m=(lo+hi)>>1;if(tr[m].t<=t)lo=m;else hi=m}
 const a=tr[lo],b=tr[hi],f=b.t>a.t?clamp((t-a.t)/(b.t-a.t),0,1):0,lr=(p,q)=>p+(q-p)*f;
 o.s=lr(a.s,b.s);o.v=lr(a.v,b.v);o.al=lr(a.al,b.al);o.ld=lr(a.ld,b.ld);o.Pt=lr(a.Pt,b.Pt);o.soc=lr(a.soc,b.soc);o.Fb=a.Fb;o.mode=a.mode;o.done=false;
 let ux=lr(a.ux,b.ux),uy=lr(a.uy,b.uy),uz=lr(a.uz,b.uz);const l=Math.hypot(ux,uy,uz)||1;o.dir=[ux/l,uy/l,uz/l];return o};
// time a lap reached distance s
const tAt=(R,s)=>{const tr=R.trace;if(s>=L)return R.lap;let lo=0,hi=tr.length-1;while(hi-lo>1){const m=(lo+hi)>>1;if(tr[m].s<=s)lo=m;else hi=m}
 const a=tr[lo],b=tr[hi];return a.t+(b.t-a.t)*(b.s>a.s?clamp((s-a.s)/(b.s-a.s),0,1):0)};
// speed of a lap at distance s
const vAt=(R,s)=>{const tr=R.trace;let lo=0,hi=tr.length-1;while(hi-lo>1){const m=(lo+hi)>>1;if(tr[m].s<=s)lo=m;else hi=m}
 const a=tr[lo],b=tr[hi];return a.v+(b.v-a.v)*(b.s>a.s?clamp((s-a.s)/(b.s-a.s),0,1):0)};
const spanOf=R=>{let a=null,b=null;for(const p of R.trace)if(p.Fb>0){if(a==null)a=p.s;b=p.s}return a==null?null:[a,b]};

const goB=el('rgo');
const setGo=()=>{goB.textContent=playing?'Pause':tR>0&&tR<tEnd()?'Resume':'Start lap'};
goB.addEventListener('click',()=>{if(!RUN.air)return;if(playing)playing=false;else{if(tR>=tEnd())tR=0;playing=true}setGo()});
el('rrs').addEventListener('click',()=>{tR=0;playing=false;setGo();snap=true});
qa('[data-rt]').forEach(b=>b.addEventListener('click',()=>{rate=+b.dataset.rt;press('[data-rt]',b)}));
const fill=i=>i.style.setProperty('--p',((i.value-i.min)/(i.max-i.min)*100).toFixed(1)+'%');
const rf=el('rf');rf.max=Math.floor(L);rf.value=fireC;fill(rf);
rf.addEventListener('input',()=>{auto=false;runC(+rf.value)});
el('rbb').addEventListener('click',()=>{if(BEST.air==null)return;auto=true;runC(BEST.air)});

// ---------- panel ----------
const S3={},S1={},S2={};
const lapRows=()=>{const ra=RUN.air,rs=RUN.solid,rn=RUN.none,best=Math.min(ra.lap,rs.lap,rn.lap);
 for(const[a,r]of[['air',ra],['solid',rs],['none',rn]]){text('rl-'+a,fmt(r.lap,2));text('rd-'+a,r.lap-best<0.005?'–':sgn(r.lap-best,2));text('rp-'+a,fmt(r.peak*3.6))}
 text('rfo',fmt(fireC));text('rsf',BEST.solid==null?'–':fmt(BEST.solid));
 text('rbt',BEST.air==null?'Sweeping '+Math.round(SW.n/NS*100)+' %':'Fastest at '+fmt(BEST.air)+' m');
 el('rbb').disabled=BEST.air==null||fireC===BEST.air;
 text('rgn',fmt(rn.lap-ra.lap,2));text('rbn',fmt(ra.burn,2));text('rv0',fmt(v0*3.6))};
{let kmax=0;for(let i=0;i<N;i++)kmax=Math.max(kmax,C.kap[i]);let y0=1e9,y1=-1e9;for(let i=0;i<N;i++){y0=Math.min(y0,C.y[i]);y1=Math.max(y1,C.y[i])}
 text('rc-l',fmt(L));text('rc-r',fmt(1/kmax));text('rc-h',fmt(y0)+'–'+fmt(y1));text('rc-n',fmt(Lp.NMAX))}
const live=o=>{text('rn-al',fmt(o.al*57.2958));text('rn-b',fmt(o.Fb,1));text('rn-p',fmt(o.Pt));text('rn-u',fmt((1-o.soc)*100))};

// ---------- charts ----------
const ch1=el('rch1'),ch2=el('rch2');
const prep=c=>{const dpr=Math.min(devicePixelRatio,2),W=c.clientWidth,H=c.clientHeight;
 if(c.width!==Math.round(W*dpr)||c.height!==Math.round(H*dpr)){c.width=Math.round(W*dpr);c.height=Math.round(H*dpr)}
 const x=c.getContext('2d');x.setTransform(dpr,0,0,dpr,0,0);x.clearRect(0,0,W,H);x.font='500 11px '+FONT;x.lineJoin='round';x.lineCap='round';return[x,W,H]};
const CL=40,CB=22,CT=16,CR=10;
const rules=(cx,W,Y,yt,unit,d)=>{cx.lineWidth=1;cx.textBaseline='middle';
 yt.forEach((v,i)=>{const y=Math.round(Y(v))+.5;cx.strokeStyle=i?'rgba(255,255,255,.06)':'rgba(255,255,255,.16)';cx.beginPath();cx.moveTo(CL,y);cx.lineTo(W-CR,y);cx.stroke();
  cx.fillStyle=DIM;const s=v.toFixed(d||0);cx.fillText(s,CL-8-cx.measureText(s).width,y)});
 cx.textBaseline='alphabetic';cx.fillStyle=DIM;cx.fillText(unit,CL-8-cx.measureText(unit).width,8)};
const xAxis=(cx,W,H,X)=>{cx.fillStyle=DIM;for(let s=0;s<=L-60;s+=200){const x=X(s),t=String(s);cx.fillText(t,x-cx.measureText(t).width/2,H-5)}
 const t='m';cx.fillText(t,W-CR-cx.measureText(t).width,H-5)};
const pline=(cx,pts,col,w)=>{cx.strokeStyle=col;cx.lineWidth=w;cx.beginPath();pts.forEach((p,i)=>i?cx.lineTo(p[0],p[1]):cx.moveTo(p[0],p[1]));cx.stroke()};
// speed against distance for the three laps, boost spans shaded, gates ticked, the replay position marked
let cur={air:0,solid:0,none:0};
const drawSpeed=()=>{if(!ch1.clientWidth||!RUN.air)return;const[cx,W,H]=prep(ch1),X=s=>CL+(W-CL-CR)*s/L,vMax=450,Y=v=>CT+(H-CT-CB)*(1-v/vMax);
 for(const[k,c]of[['air','rgba(61,149,255,.17)']]){const sp=spanOf(RUN[k]);if(sp){cx.fillStyle=c;cx.fillRect(X(sp[0]),CT,Math.max(1,X(sp[1])-X(sp[0])),H-CT-CB)}}
 rules(cx,W,Y,[0,100,200,300,400],'km/h');xAxis(cx,W,H,X);
 cx.fillStyle=DIM;cx.strokeStyle='rgba(255,255,255,.22)';cx.lineWidth=1;
 GATES.forEach((g,i)=>{const x=Math.round(X(g))+.5;cx.beginPath();cx.moveTo(x,H-CB);cx.lineTo(x,H-CB-5);cx.stroke()});
 for(const[k,c,w]of[['none',GREY,1.5],['solid',PALE,1.5],['air',BLUE,2]]){const R=RUN[k];pline(cx,R.trace.map(p=>[X(p.s),Y(p.v*3.6)]),c,w)}
 if(tR>0)for(const[k,c]of[['none',GREY],['solid',PALE],['air',BLUE]]){const o=cur[k];if(!o||o.s>L)continue;cx.fillStyle=c;cx.beginPath();cx.arc(X(o.s),Y(o.v*3.6),3.2,0,6.283);cx.fill()}
 if(tR>0&&cur.air&&cur.air.s<=L){const x=Math.round(X(cur.air.s))+.5;cx.strokeStyle='rgba(255,255,255,.35)';cx.beginPath();cx.moveTo(x,CT);cx.lineTo(x,H-CB);cx.stroke()}};
// lap time against the distance at which the booster fires; the props-only lap is the line nothing can be slower than
const drawSweep=()=>{if(!ch2.clientWidth||!RUN.none)return;const[cx,W,H]=prep(ch2),n=SW.n,tn=RUN.none.lap;
 let lo=1e9;for(let i=0;i<n;i++)lo=Math.min(lo,SW.air[i],SW.solid[i]);if(!n)lo=tn-3;
 const t0=Math.floor((lo-0.4)*2)/2,t1=Math.ceil((tn+0.4)*2)/2,X=s=>CL+(W-CL-CR)*s/L,Y=t=>CT+(H-CT-CB)*(1-(t-t0)/(t1-t0));
 const yt=[];const st=t1-t0>4?1:0.5;for(let t=Math.ceil(t0/st)*st;t<=t1+1e-6;t+=st)yt.push(t);
 rules(cx,W,Y,yt,'s',st<1?1:0);xAxis(cx,W,H,X);
 cx.strokeStyle=GREY;cx.lineWidth=1.2;cx.setLineDash([4,5]);cx.beginPath();cx.moveTo(CL,Math.round(Y(tn))+.5);cx.lineTo(W-CR,Math.round(Y(tn))+.5);cx.stroke();cx.setLineDash([]);
 const pts=a=>{const r=[];for(let i=0;i<n;i++)r.push([X(fireAt(i)),Y(a[i])]);return r};
 if(n){pline(cx,pts(SW.solid),PALE,1.5);pline(cx,pts(SW.air),BLUE,2)}
 const dot=(s,t,c,lab)=>{const x=X(s),y=Y(t);cx.fillStyle=c;cx.beginPath();cx.arc(x,y,3.6,0,6.283);cx.fill();
  if(lab){cx.fillStyle=INK;const w=cx.measureText(lab).width;cx.fillText(lab,clamp(x-w/2,CL,W-CR-w),y+17)}};
 if(BEST.solid!=null)dot(BEST.solid,RUN.solid.lap,PALE);
 if(RUN.air){const x=Math.round(X(fireC))+.5;cx.strokeStyle='rgba(169,207,255,.5)';cx.lineWidth=1;cx.beginPath();cx.moveTo(x,CT);cx.lineTo(x,H-CB);cx.stroke();
  dot(fireC,RUN.air.lap,BLUE2,fmt(RUN.air.lap,2)+' s at '+fmt(fireC)+' m')}};
// select on the sweep chart to fire there; select on the speed chart to move the replay to that point of the Cronus lap
const chartX=(c,e)=>{const r=c.getBoundingClientRect();return clamp((e.clientX-r.left-CL)/(r.width-CL-CR),0,1)*L};
let drag2=false,drag1=false;
ch2.addEventListener('pointerdown',e=>{if(!RUN.air)return;drag2=true;ch2.setPointerCapture(e.pointerId);auto=false;runC(chartX(ch2,e))});
ch2.addEventListener('pointermove',e=>{if(drag2){auto=false;runC(chartX(ch2,e))}});
ch2.addEventListener('pointerup',()=>{drag2=false});ch2.addEventListener('pointercancel',()=>{drag2=false});
const scrub=e=>{tR=tAt(RUN.air,chartX(ch1,e));playing=false;setGo()};
ch1.addEventListener('pointerdown',e=>{if(!RUN.air)return;drag1=true;ch1.setPointerCapture(e.pointerId);scrub(e)});
ch1.addEventListener('pointermove',e=>{if(drag1)scrub(e)});
ch1.addEventListener('pointerup',()=>{drag1=false});ch1.addEventListener('pointercancel',()=>{drag1=false});
new ResizeObserver(()=>{drawSpeed();drawSweep()}).observe(ch1);

// ---------- 3D view ----------
const view=el('rview'),cv=el('rcv'),tagsD=el('rtags');
let R=null;
if(window.THREE&&THREE.OrbitControls&&Mdl){try{R=new THREE.WebGLRenderer({canvas:cv,antialias:true,powerPreference:'high-performance'})}catch(e){R=null}}
let render3d=()=>{},recolor=()=>{},snap=true;
if(!R){el('rnogl').hidden=false;cv.style.display='none';qa('[data-rc]').forEach(b=>b.disabled=true)}
else{
const T=THREE,PI=Math.PI,LC=h=>new T.Color(h).convertSRGBToLinear();
const HORIZON=0x0b2c4c,ZENITH=0x020a14,GROUND=0x04172a;
R.setPixelRatio(Math.min(devicePixelRatio||1,2));R.setClearColor(HORIZON);R.outputEncoding=T.sRGBEncoding;R.toneMapping=T.ACESFilmicToneMapping;R.toneMappingExposure=1.12;
const sc=new T.Scene();
const cam=new T.PerspectiveCamera(50,1,0.05,9000);
const ctl=new T.OrbitControls(cam,cv);ctl.enableDamping=true;ctl.dampingFactor=0.09;ctl.rotateSpeed=0.7;ctl.screenSpacePanning=true;ctl.minDistance=2;ctl.maxDistance=2600;ctl.maxPolarAngle=PI*0.495;ctl.enabled=false;
// same studio as the Flight page for the reflections, a key light and a cool rim light
{const es=new T.Scene(),bm=(c,k)=>new T.MeshBasicMaterial({color:LC(c).multiplyScalar(k),side:T.DoubleSide});
 es.add(new T.Mesh(new T.BoxGeometry(24,14,24),new T.MeshBasicMaterial({color:LC(0x0a2038),side:T.BackSide})));
 const fl=new T.Mesh(new T.PlaneGeometry(24,24),bm(0x030d18,1));fl.rotation.x=-PI/2;fl.position.y=-3;es.add(fl);
 const sb=(w,h,x,y,z,c,k)=>{const m=new T.Mesh(new T.PlaneGeometry(w,h),bm(c,k));m.position.set(x,y,z);m.lookAt(0,0,0);es.add(m)};
 sb(10,6,0,6.5,1,0xffffff,7);sb(5,7,-9,2.5,5,0xeaf2ff,5);sb(3,8,9,1.5,-6,0x8ec4ff,6);sb(8,1.2,0,0.2,10,0xcfe2ff,2.5);
 const pm=new T.PMREMGenerator(R);sc.environment=pm.fromScene(es,0.04).texture;pm.dispose()}
sc.add(new T.HemisphereLight(0xcfe0f5,0x0a1c30,0.35));
const key=new T.DirectionalLight(0xffffff,1.5);key.position.set(-260,720,340);sc.add(key);
const rim=new T.DirectionalLight(0x8ec4ff,0.75);rim.position.set(400,150,-600);sc.add(rim);
const sky=new T.Mesh(new T.SphereGeometry(6000,32,16),new T.ShaderMaterial({side:T.BackSide,depthWrite:false,fog:false,uniforms:{a:{value:new T.Color(HORIZON)},b:{value:new T.Color(ZENITH)}},
 vertexShader:'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
 fragmentShader:'varying vec3 d;uniform vec3 a,b;void main(){float t=clamp(normalize(d).y*2.2,0.0,1.0);gl_FragColor=vec4(mix(a,b,pow(t,0.6)),1.0);}'}));sky.renderOrder=-1;sc.add(sky);
// ground with a computed grid at 1, 10 and 100 m, fading into the horizon colour with distance
const flat=g=>g.rotateX(-PI/2);
const groundM=new T.ShaderMaterial({extensions:{derivatives:true},
 uniforms:{base:{value:new T.Color(GROUND)},l1:{value:new T.Color(0x0a2440)},l2:{value:new T.Color(0x1a4870)},fogC:{value:new T.Color(HORIZON)},fogN:{value:700},fogF:{value:4200}},
 vertexShader:'varying vec3 wp;void main(){vec4 w=modelMatrix*vec4(position,1.0);wp=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
 fragmentShader:`varying vec3 wp;uniform vec3 base,l1,l2,fogC;uniform float fogN,fogF;
 float grid(vec2 p,float s,float wd){vec2 c=p/s,w=fwidth(c),g=abs(fract(c-0.5)-0.5)/(w*wd);return(1.0-min(min(g.x,g.y),1.0))*(1.0-smoothstep(0.06,0.3,max(w.x,w.y)));}
 void main(){vec3 c=base;c=mix(c,l1,grid(wp.xz,10.0,1.0));c=mix(c,l2,grid(wp.xz,100.0,1.2));
  gl_FragColor=vec4(mix(c,fogC,smoothstep(fogN,fogF,distance(cameraPosition,wp))),1.0);}`});
const ground=new T.Mesh(flat(new T.PlaneGeometry(12000,12000)),groundM);sc.add(ground);
const lineM=(col,op)=>new T.LineBasicMaterial({color:LC(col),transparent:true,opacity:op,toneMapped:false,depthWrite:false});

// the course line: a curtain from the ground up to the line, coloured by the Cronus speed there, its top edge drawn brighter,
// and the ground track beneath it
const STOPS=[[0,[9,34,72]],[0.35,[22,92,186]],[0.65,[61,149,255]],[0.86,[169,207,255]],[1,[255,255,255]]];
const lut=t=>{t=clamp(t,0,1);let k=1;while(k<STOPS.length-1&&t>STOPS[k][0])k++;const a=STOPS[k-1],b=STOPS[k],u=(t-a[0])/(b[0]-a[0]);return[0,1,2].map(c=>(a[1][c]+(b[1][c]-a[1][c])*u)/255)};
el('rlgb').style.background='linear-gradient(90deg,'+STOPS.map(s=>`rgb(${s[1].join(',')}) ${s[0]*100}%`).join(',')+')';
const NV=N+1,cuP=new Float32Array(NV*6),cuC=new Float32Array(NV*6),cuH=new Float32Array(NV*2),cuK=new Float32Array(NV*2),idx=[];
const topP=new Float32Array(NV*3),topC=new Float32Array(NV*3),gtP=new Float32Array(NV*3);
for(let k=0;k<NV;k++){const i=k%N;cuP.set([C.x[i],0.05,C.z[i],C.x[i],C.y[i],C.z[i]],k*6);cuH[k*2]=0;cuH[k*2+1]=1;topP.set([C.x[i],C.y[i],C.z[i]],k*3);gtP.set([C.x[i],0.06,C.z[i]],k*3);
 if(k<N)idx.push(k*2,k*2+1,k*2+2,k*2+1,k*2+3,k*2+2)}
const cuG=new T.BufferGeometry();cuG.setAttribute('position',new T.BufferAttribute(cuP,3));cuG.setAttribute('c',new T.BufferAttribute(cuC,3));cuG.setAttribute('h',new T.BufferAttribute(cuH,1));cuG.setAttribute('k',new T.BufferAttribute(cuK,1));cuG.setIndex(idx);
const curtain=new T.Mesh(cuG,new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,uniforms:{op:{value:0.42}},
 vertexShader:'attribute vec3 c;attribute float h,k;varying vec3 vc;varying float vh,vk;void main(){vc=c;vh=h;vk=k;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
 fragmentShader:'varying vec3 vc;varying float vh,vk;uniform float op;void main(){gl_FragColor=vec4(vc,op*(0.35+0.9*vk)*pow(vh,1.25));}'}));curtain.frustumCulled=false;sc.add(curtain);
const topG=new T.BufferGeometry();topG.setAttribute('position',new T.BufferAttribute(topP,3));topG.setAttribute('color',new T.BufferAttribute(topC,3));
const topL=new T.Line(topG,new T.LineBasicMaterial({vertexColors:true,toneMapped:false,transparent:true,opacity:.95}));topL.frustumCulled=false;sc.add(topL);
const gtG=new T.BufferGeometry();gtG.setAttribute('position',new T.BufferAttribute(gtP,3));const gtL=new T.Line(gtG,lineM(0xa6b6c7,.22));gtL.frustumCulled=false;sc.add(gtL);
// ground ribbon, 7 m wide, so the plan of the course reads from the overview
const rbP=new Float32Array(NV*6),rbC=new Float32Array(NV*6),rbE=new Float32Array(NV*2);
for(let k=0;k<NV;k++){const i=k%N,h=Math.hypot(C.tx[i],C.tz[i])||1,sx=-C.tz[i]/h*3.5,sz=C.tx[i]/h*3.5;rbP.set([C.x[i]-sx,0.07,C.z[i]-sz,C.x[i]+sx,0.07,C.z[i]+sz],k*6);rbE[k*2]=-1;rbE[k*2+1]=1}
const rbG=new T.BufferGeometry();rbG.setAttribute('position',new T.BufferAttribute(rbP,3));rbG.setAttribute('c',new T.BufferAttribute(rbC,3));rbG.setAttribute('e',new T.BufferAttribute(rbE,1));rbG.setIndex(idx);
const ribbon=new T.Mesh(rbG,new T.ShaderMaterial({transparent:true,depthWrite:false,
 vertexShader:'attribute vec3 c;attribute float e;varying vec3 vc;varying float ve;void main(){vc=c;ve=e;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
 fragmentShader:'varying vec3 vc;varying float ve;void main(){gl_FragColor=vec4(vc,0.34*(1.0-ve*ve*0.6));}'}));ribbon.frustumCulled=false;sc.add(ribbon);
recolor=()=>{if(!RUN.air)return;for(let k=0;k<NV;k++){const i=k%N,f=clamp((vAt(RUN.air,i*C.ds)-V0)/(V1-V0),0,1),c=lut(f);cuK[k*2]=cuK[k*2+1]=f;cuC.set(c,k*6);cuC.set(c,k*6+3);rbC.set(c,k*6);rbC.set(c,k*6+3);
  topC.set([Math.pow(c[0],2.2),Math.pow(c[1],2.2),Math.pow(c[2],2.2)],k*3)}
 cuG.attributes.c.needsUpdate=true;cuG.attributes.k.needsUpdate=true;rbG.attributes.c.needsUpdate=true;topG.attributes.color.needsUpdate=true;
 // boost marker: a pole from the ground at the fire point
 const p=at(fireC,0,{});const a=fireM.geometry.attributes.position.array;a[0]=a[3]=p.x;a[2]=a[5]=p.z;a[1]=0;a[4]=p.y;fireM.geometry.attributes.position.needsUpdate=true};
const fireG=new T.BufferGeometry();fireG.setAttribute('position',new T.BufferAttribute(new Float32Array(6),3));const fireM=new T.Line(fireG,lineM(BLUE2,.8));fireM.frustumCulled=false;sc.add(fireM);

// gates: 12 m by 8 m frames standing upright across the line, on two posts; the start gate in the accent colour
const gm=new T.MeshStandardMaterial({color:LC(0xd9e2ec),metalness:.55,roughness:.38});
const ga=new T.MeshStandardMaterial({color:LC(BLUE),emissive:LC(0x1a4f99),emissiveIntensity:.55,metalness:.35,roughness:.4});
const GW=12,GH=8,GB=0.32,gate=[];
GATES.forEach((s,gi)=>{const p=at(s,0,{}),g=new T.Group(),m=gi?gm:ga,bx=(w,h,x,y)=>{const b=new T.Mesh(new T.BoxGeometry(w,h,GB),m);b.position.set(x,y,0);g.add(b)};
 bx(GW+GB,GB,0,GH/2);bx(GW+GB,GB,0,-GH/2);bx(GB,GH,-GW/2,0);bx(GB,GH,GW/2,0);
 const post=p.y-GH/2;bx(GB*0.8,post,-GW/2,-GH/2-post/2);bx(GB*0.8,post,GW/2,-GH/2-post/2);
 g.position.set(p.x,p.y,p.z);g.rotation.y=Math.atan2(p.tx,p.tz);sc.add(g);gate.push({s,p,g})});

// airframes: attitude group > millimetre frame > body with the centre of gravity at the origin, as on the Flight page
const mkFrame=o=>{const att=new T.Group(),piv=new T.Group(),body=new T.Group();piv.scale.setScalar(0.001);piv.rotation.y=PI;body.position.x=-260;att.add(piv);piv.add(body);sc.add(att);
 const m=Mdl.build(T,o);body.add(m.root);return{att,body,m}};
const flM=new T.MeshBasicMaterial({color:LC(0xf7f1e4),transparent:true,opacity:.5,depthWrite:false,side:T.DoubleSide,toneMapped:false});
const boxTex=c=>{const cv2=document.createElement('canvas');cv2.width=cv2.height=64;const g=cv2.getContext('2d');g.strokeStyle=c;g.lineWidth=4;
 for(const[x,y,a,b]of[[8,8,1,1],[56,8,-1,1],[8,56,1,-1],[56,56,-1,-1]]){g.beginPath();g.moveTo(x+14*a,y);g.lineTo(x,y);g.lineTo(x,y+14*b);g.stroke()}const t=new T.CanvasTexture(cv2);t.encoding=T.sRGBEncoding;return t};
for(const a of AF){a.f=a.kind==='air'?mkFrame({throatMm:P.throatMm}):mkFrame({lite:true,solid:a.kind==='solid',shell:a.kind==='solid'?0xdde5ee:0x8292a4});
 if(a.kind==='solid'){a.fl=new T.Mesh(new T.ConeGeometry(20,260,24,1,true).rotateZ(PI/2),flM);a.fl.position.x=549+130;a.fl.visible=false;a.f.body.add(a.fl)}
 a.dropG=new T.BufferGeometry();a.dropG.setAttribute('position',new T.BufferAttribute(new Float32Array(6),3));a.drop=new T.Line(a.dropG,lineM(a.col,.35));a.drop.frustumCulled=false;sc.add(a.drop);
 a.box=new T.Sprite(new T.SpriteMaterial({map:boxTex(a.col),transparent:true,depthTest:false,sizeAttenuation:false,fog:false,toneMapped:false}));a.box.scale.set(0.03,0.03,1);a.box.renderOrder=20;sc.add(a.box);
 a.tag=document.createElement('span');a.tag.style.setProperty('--c',a.col);a.tag.style.display='none';tagsD.appendChild(a.tag);a.o={};a.p={}}
const own=AF[0].f.m;
// tags and gate numbers: screen-space, kept apart
const gTags=GATES.map((s,i)=>{const e=document.createElement('b');e.textContent=i?String(i):'Start';tagsD.appendChild(e);return e});
const fTag=document.createElement('i');fTag.textContent='Boost';tagsD.appendChild(fTag);
const tip=new T.Vector3(),boxes=[];let VW=1,VH=1,PW=0;
const hit=(x,y,w,h)=>{for(const b of boxes)if(x<b[0]+b[2]+3&&x+w+3>b[0]&&y<b[1]+b[3]+2&&y+h+2>b[1])return true;return false};
const place=(e,x,y,z,txt,on,dx,dy)=>{tip.set(x,y,z).project(cam);const ok=on&&tip.z<1&&Math.abs(tip.x)<1.02&&Math.abs(tip.y)<1.02;e.style.display=ok?'':'none';if(!ok)return false;
 if(txt!=null&&e.textContent!==txt)e.textContent=txt;const w=e.offsetWidth,h=e.offsetHeight,px=(tip.x+1)/2*VW,py=(1-tip.y)/2*VH;
 let tx=px+(dx||0),ty=py+(dy||0);if(dx==null){tx=px-w/2}else if(tx+w>VW-PW-8)tx=px-w-dx;
 for(let i=0;i<4&&hit(tx,ty,w,h);i++)ty+=h+3;
 if(hit(tx,ty,w,h)){e.style.display='none';return false}
 boxes.push([tx,ty,w,h]);e.style.transform=`translate(${tx.toFixed(1)}px,${ty.toFixed(1)}px)`;return true};
// cameras: Chase rides behind Cronus, Trackside watches from beside the next gate with a long lens, Overview orbits the course
let camMode='chase',side=null;
const tv=new T.Vector3(1,0,0),ct=new T.Vector3(),tmp=new T.Vector3(),m4=new T.Matrix4(),vA=new T.Vector3(),vB=new T.Vector3(),vC=new T.Vector3();
let bb=[1e9,-1e9,1e9,-1e9];for(let i=0;i<N;i++){bb[0]=Math.min(bb[0],C.x[i]);bb[1]=Math.max(bb[1],C.x[i]);bb[2]=Math.min(bb[2],C.z[i]);bb[3]=Math.max(bb[3],C.z[i])}
const CX=(bb[0]+bb[1])/2,CZ=(bb[2]+bb[3])/2,RAD=Math.hypot(bb[1]-bb[0],bb[3]-bb[2])/2;
// on a tall screen the course is seen end-on, so its length runs up the screen
const overview=()=>{ctl.target.set(CX,24,CZ);const a=VW/VH,t=Math.tan(cam.fov*PI/360);
 if(a<1){const d=RAD/t*0.95;cam.position.set(CX+0.84*d,0.52*d,CZ+0.16*d)}else{const d=RAD/t*(a<1.6?0.95:0.8);cam.position.set(CX-0.22*d,0.5*d,CZ+0.84*d)}ctl.update()};
qa('[data-rc]').forEach(b=>b.addEventListener('click',()=>{camMode=b.dataset.rc;press('[data-rc]',b);ctl.enabled=camMode==='over';if(camMode==='over'){cam.fov=40;cam.updateProjectionMatrix();overview()}snap=true;side=null}));
// dragging the view in Chase or Trackside hands it to the orbit controls, round the point the camera was looking at
cv.addEventListener('pointerdown',()=>{if(camMode!=='over'){camMode='over';press('[data-rc]',document.querySelector('[data-rc=over]'));ctl.enabled=true;ctl.target.copy(ct);ctl.update()}},{capture:true});
// on wide screens the panel covers the right of the view: the picture is centred on what is left
const panel=el('rpanel');
const size=()=>{const w=view.clientWidth,h=view.clientHeight;if(!w||!h)return;VW=w;VH=h;R.setSize(w,h,false);
 const pw=getComputedStyle(panel).position==='absolute'?Math.max(0,view.getBoundingClientRect().right-panel.getBoundingClientRect().left):0;
 PW=pw;cam.aspect=(w+pw)/h;if(pw)cam.setViewOffset(w+pw,h,pw,0,w,h);else cam.clearViewOffset();cam.updateProjectionMatrix()};
new ResizeObserver(size).observe(view);
// pose of one airframe: on its lane, nose along the line tilted by the thrust-axis angle towards the force across the line
const pose=(a,o,dt)=>{const p=at(o.s,a.lane,a.p);let ux,uy,uz;
 if(o.dir){ux=o.dir[0];uy=o.dir[1];uz=o.dir[2]}else{const d=[0,0,0];Lp.cross(C,p.i,o.v,d);ux=d[0];uy=d[1];uz=d[2]}
 // make the cross direction exactly perpendicular to the line
 const dd=ux*p.tx+uy*p.ty+uz*p.tz;ux-=dd*p.tx;uy-=dd*p.ty;uz-=dd*p.tz;const ul=Math.hypot(ux,uy,uz)||1;ux/=ul;uy/=ul;uz/=ul;
 const ca=Math.cos(o.al),sa=Math.sin(o.al);
 vA.set(ca*p.tx+sa*ux,ca*p.ty+sa*uy,ca*p.tz+sa*uz);vB.set(-sa*p.tx+ca*ux,-sa*p.ty+ca*uy,-sa*p.tz+ca*uz);vC.crossVectors(vA,vB);
 m4.makeBasis(vA,vB,vC);a.f.att.quaternion.setFromRotationMatrix(m4);a.f.att.position.set(p.x,p.y,p.z);
 const d=a.dropG.attributes.position.array;d[0]=d[3]=p.x;d[2]=d[5]=p.z;d[1]=p.y;d[4]=0;a.dropG.attributes.position.needsUpdate=true;
 const spin=dt*rate*(reduce?4:38);for(const q of a.f.m.props){q.g.rotation.x+=q.d*spin;q.disc.visible=!reduce}
 if(a.fl)a.fl.visible=o.Fb>1;
 return p};
render3d=dt=>{boxes.length=0;
 const ps=AF.map(a=>pose(a,a.o,dt)),c=AF[0],o=c.o,p=ps[0];
 // Cronus jet and tank fill
 const k=Math.min(1,o.Fb/52),pl=own.plume;pl.material.opacity=0.34*k;pl.visible=k>0.01;pl.scale.set(0.3+0.7*k,0.4+0.6*k,0.4+0.6*k);pl.position.x=540+160*(0.3+0.7*k);
 const fr=clamp((o.Pt||0)/P.tankBar,0,1);own.M.air.opacity=0.12+0.58*fr;own.M.air.emissiveIntensity=0.2+0.5*fr;
 const kk=snap||reduce?1:1-Math.exp(-dt*4);snap=false;
 if(camMode==='chase'){
  // behind Cronus at a fixed distance, a little above and to its right; only the heading is smoothed, so the camera never falls back
  tv.lerp(tmp.set(p.tx,p.ty*0.5,p.tz),kk).normalize();const hx=Math.hypot(tv.x,tv.z)||1,rx=-tv.z/hx,rz=tv.x/hx;
  cam.position.set(p.x-3.3*tv.x+0.6*rx,p.y-3.3*tv.y+0.8,p.z-3.3*tv.z+0.6*rz);ct.set(p.x+2.4*tv.x,p.y+0.1+2.4*tv.y,p.z+2.4*tv.z);cam.lookAt(ct);
  if(cam.fov!==50){cam.fov=50;cam.updateProjectionMatrix()}}
 else if(camMode==='side'){
  // a camera beside the next gate, 30 m out and 20 m past it, that follows Cronus with a long lens; it cuts to the next gate once Cronus is past
  const sm=o.s>=L?o.s-L:o.s;let gi=gate.findIndex(g=>g.s>sm-28);if(gi<0)gi=0;
  if(side==null||side.gi!==gi){const g=gate[gi],kk2=C.kx[g.p.i]*g.p.sx+C.kz[g.p.i]*g.p.sz,sg=Math.abs(kk2)>1/400?-Math.sign(kk2):gi%2?1:-1,h=Math.hypot(g.p.tx,g.p.tz)||1;side={gi,pos:new T.Vector3(g.p.x+g.p.sx*30*sg+g.p.tx/h*20,g.p.y+3,g.p.z+g.p.sz*30*sg+g.p.tz/h*20)}}
  cam.position.copy(side.pos);ct.set(p.x,p.y,p.z);cam.lookAt(ct);
  const dist=cam.position.distanceTo(ct);cam.fov=clamp(2*Math.atan(1.6/dist)*180/PI,1.2,40);cam.updateProjectionMatrix()}
 else{ctl.update();ct.copy(ctl.target)}
 sky.position.copy(cam.position);curtain.material.uniforms.op.value=camMode==='over'?0.42:0.2;
 // markers, tags and gate numbers
 const far=camMode==='over';
 AF.forEach((a,i)=>{const q=ps[i],dd=cam.position.distanceTo(a.f.att.position),fa=clamp((dd-60)/60,0,1);a.box.visible=far&&fa>0;a.box.material.opacity=fa;a.box.position.set(q.x,q.y,q.z);
  place(a.tag,q.x,q.y,q.z,a.name+'  '+fmt(a.o.v*3.6)+' km/h',far||dd>14||i===0&&camMode==='side',far?16:30,-10)});
 const fp=at(fireC,0,{});place(fTag,fp.x,fp.y,fp.z,'Boost '+fmt(fireC)+' m',true,8,-24);
 gate.forEach((g,i)=>place(gTags[i],g.p.x,g.p.y+GH/2+1.5,g.p.z,null,true,null,-18));
 R.render(sc,cam)};
onLaps=()=>{recolor();lapRows();drawnT=-1;drawSpeed();drawSweep()};
}
if(!R)onLaps=()=>{lapRows();drawnT=-1;drawSpeed();drawSweep()};

// ---------- loop ----------
let last=null,chT=0,was=false;
const hud=o=>{text('rspd-v',fmt(o.v*3.6));text('rt',fmt(Math.min(tR,RUN.air.lap),2)+' s');text('rdist',fmt(Math.min(o.s,L))+' m');text('rld',fmt(o.ld,1)+' g');
 const ph=el('rph'),st=o.done?'Finished':tR<=0?'Start gate':o.Fb>1?'Boost':o.mode===2?'Braking':o.mode===1?'At the turn limit':'Full power',cl=o.Fb>1?'st boost':'st';
 if(ph.textContent!==st)ph.textContent=st;if(ph.className!==cl)ph.className=cl;
 for(const k of['solid','none']){const q=AF.find(a=>a.kind===k).o;let g;if(q.s>=L&&cur.air.s>=L)g=RUN[k].lap-RUN.air.lap;else if(q.s<=cur.air.s)g=tR-tAt(RUN.air,Math.min(q.s,L));else g=-(tR-tAt(RUN[k],Math.min(cur.air.s,L)));
  text('rg-'+k,tR<=0?'–':sgn(g,2)+' s')}};
const loop=now=>{requestAnimationFrame(loop);const dt=last==null?0:Math.min(0.05,(now-last)/1000);last=now;
 if(window.DART_TAB!=='race'){was=false;return}
 if(!was){was=true;compute();snap=true}
 if(!RUN.air)return;
 if(playing){tR+=dt*rate;if(tR>=tEnd()){tR=tEnd();playing=false;setGo()}}
 for(const a of AF){sample(RUN[a.kind],tR,a.o);cur[a.kind]=a.o}
 hud(AF[0].o);live(AF[0].o);
 chT+=dt;if(tR!==drawnT&&(chT>0.1||!playing)){chT=0;drawnT=tR;drawSpeed()}
 render3d(dt)};
window.addEventListener('dart-tab',()=>{if(window.DART_TAB==='race'){compute();requestAnimationFrame(()=>{drawSpeed();drawSweep()})}});
if(document.fonts&&document.fonts.ready)document.fonts.ready.then(()=>{drawSpeed();drawSweep()});
requestAnimationFrame(loop);
}
