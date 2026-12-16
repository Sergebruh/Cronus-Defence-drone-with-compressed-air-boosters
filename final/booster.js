// Propulsion view: a section through tank -> regulator -> ball valve -> nozzle -> jet, coloured by a field from the
// quasi-one-dimensional gas model that also drives the flight sim (DartPhys.air). The blow-down is computed once for the
// current design values, then played back. Bodies are drawn compressed; the flow bores and the nozzle area ratio are to one scale.
{
const el=id=>document.getElementById(id),qa=s=>document.querySelectorAll(s);
const Ph=window.DartPhys,P=Ph.P;
const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
const cv=el('bc'),bv=el('bv'),cx=cv.getContext('2d');
const ga=1.4,Rg=287;let PA=P.pa;   // ambient pressure follows the field elevation set on the flight page
const MONO='"Hanken Grotesk",system-ui,sans-serif';
const num=(v,d=0)=>{const s=Math.abs(v).toFixed(d);return(v<0&&+s!==0?'−':'')+s};
const clamp=(v,a,b)=>v<a?a:v>b?b:v;

// ---------- model: blow-down history in 5 ms samples (valve opens at t = 0) and the flight it produces ----------
const DT=0.005,T0=-0.3;let H=[],FL=[],TEND=0,MD0=0,X0=0,V0=0,PERF={};
const build=()=>{H=[];FL=[];PA=P.pa;
 {const s={mair:Ph.mair0,valve:0,fired:false,imp:0};let t=T0,tail=0;
  for(let i=0;i<8000;i++){if(t>=0)s.fired=true;for(let k=0;k<5;k++)Ph.air(s,0.001);
   H.push({t,Pt:s.Pt,Tt:s.Tt,Pc:s.Pc,md:s.md,ve:s.ve,Fb:s.Fb,m:s.mair,valve:s.valve,imp:s.imp});
   t+=DT;if(s.valve>=1&&s.md===0&&++tail>60)break}}
 TEND=H[H.length-1].t;MD0=(H.find(h=>h.valve>=1)||H[H.length-1]).md;
 // the same blow-down flown by the flight physics: a 10 s cruise on the props, then the valve opens at t = 0
 {const s=Ph.init({}),env={w:0,gust:false};s.launched=true;
  for(let k=0;k<Math.round((10+T0)*1000);k++)Ph.step(s,0.001,env);X0=s.x;
  for(let i=0;i<H.length;i++){if(H[i].t>=0)s.fired=true;for(let k=0;k<5;k++)Ph.step(s,0.001,env);FL.push(Math.hypot(s.vx,s.vy))}}
 V0=FL[0];
 let pk=0,vp=0,treg=0,tb=0;
 for(let i=0;i<H.length;i++){const h=H[i];pk=Math.max(pk,h.Fb);vp=Math.max(vp,FL[i]);if(h.md>0)tb=h.t;if(h.t>=0&&h.Pt>P.regBar*1e5)treg=h.t}
 PERF={pk,vp,treg,tb,imp:H[H.length-1].imp,m0:Ph.mair0}};
const at=t=>H[clamp(Math.round((t-T0)/DT),0,H.length-1)];
const vAt=t=>FL[clamp(Math.round((t-T0)/DT),0,FL.length-1)];

// ---------- geometry: half-height of the flow passage along x, in drawing units (5.5 units = the throat radius) ----------
const RT=5.5;
const HT=[[282,10],[326,10],[330,28],[346,28],[351,7],[431,7],[434,30],[439,30],[444,10],[486,10],[487,9],[537,9],[538,10],[600,10],[645,RT],[651,RT],[740,11.63],[1000,34],[1100,40]];
const HIN=[[333,0],[337,7.5],[349,7.5],[351,0]];
const lerpT=(T,x)=>{if(x<=T[0][0])return T[0][1];for(let i=1;i<T.length;i++)if(x<=T[i][0]){const a=T[i-1],b=T[i];return a[1]+(b[1]-a[1])*(x-a[0])/(b[0]-a[0])}return T[T.length-1][1]};
const hAt=x=>lerpT(HT,x),hinAt=x=>(x<333||x>351)?0:lerpT(HIN,x);
// isentropic state at each station for choked flow: Mach number from the local area ratio, subsonic up to the throat, supersonic after it
const arOf=M=>Math.pow((1+0.2*M*M)/1.2,3)/M;
const machOf=(ar,sup)=>{let lo=sup?1:1e-4,hi=sup?6:1;for(let i=0;i<44;i++){const m=(lo+hi)/2;((arOf(m)>ar)===sup)?hi=m:lo=m}return(lo+hi)/2};
const NX=[];for(let x=282;x<=740;x++){const h=hAt(x),hi=hinAt(x),ar=Math.max(1,(h*h-hi*hi)/(RT*RT));
 const M=ar<=1.0005?1:machOf(ar,x>648),Tr=1/(1+0.2*M*M);NX.push({M,Tr,Pr:Math.pow(Tr,3.5)})}
const nx=x=>NX[clamp(Math.round(x-282),0,458)];
const EXIT=NX[458],EXITH=hAt(740),EPS=Math.pow(EXITH/RT,2);
// Below the design pressure ratio the cone is too long: the flow is taken to leave the wall at the station where it has reached
// ambient pressure and to carry on as a jet of that width. This is the ideal expansion to ambient that DartPhys uses for thrust,
// so the exit velocity here and the thrust agree. SEP is that station for the current sample (741: attached to the exit)
let SEP=741,HSEP=EXITH;
const setSep=st=>{const pd=Math.max(PA,st.valve*st.Pc);SEP=741;HSEP=EXITH;
 if(st.md>0&&pd>1.9*PA)for(let x=649;x<=740;x++)if(pd*nx(x).Pr<0.97*PA){SEP=x;HSEP=hAt(x);break}};
// half-height of the stream: the passage, or the separated jet inside and beyond the cone
const flowH=x=>{const h=hAt(x);return x<SEP?h:x>740?HSEP+h-EXITH:Math.min(h,HSEP)};

// ---------- the gas state at a station x for a blow-down sample st: static pressure, static temperature, Mach number, velocity ----------
// o.j is how much of the jet is left at x (0 outside the jet or with no flow)
const sample=(x,st,o)=>{const Tt=st.Tt,v=st.valve,Pt=st.Pt,Pc=st.Pc;o.j=0;
 if(x<282){o.p=Pt;o.T=Tt;o.M=0;o.u=0;return o}
 const pd=Math.max(PA,v*Pc),ch=st.md>0&&pd>1.9*PA;   // stagnation pressure after the valve; choked while it is well above ambient
 if(x<343){const M=ch?nx(x).M*v*Pc/Pt:0;o.p=Pt;o.T=Tt;o.M=M;o.u=M*Math.sqrt(ga*Rg*Tt);return o}
 if(x<351){ // the regulator seat throttles tank pressure down to the set pressure; sonic in the gap while the ratio is above about 1.9
  const s=(x-343)/8,Mg=ch?Math.min(1,Math.sqrt(5*(Math.pow(Pt/Pc,0.2857)-1)))*Math.min(1,v*4):0,M=Math.max(4*s*(1-s)*Mg,ch?nx(351).M*v*s:0);
  o.p=Pt*Math.pow(Pc/Pt,s);o.T=Tt/(1+0.2*M*M);o.M=M;o.u=M*Math.sqrt(ga*Rg*o.T);return o}
 if(x<512){const n=nx(x),M=ch?n.M*v:0;o.p=Pc/Math.pow(1+0.2*M*M,3.5);o.T=Tt/(1+0.2*M*M);o.M=M;o.u=M*Math.sqrt(ga*Rg*o.T);return o}
 if(!ch){o.p=v>0?pd:PA;o.T=v>0?Tt:293;o.M=0;o.u=0;return o}
 const Ms=SEP<=740?Math.sqrt(5*(Math.pow(pd/PA,0.2857)-1)):EXIT.M;   // Mach number of the stream once it has left the wall
 if(x<=740){const loss=1-(1-P.eta)*clamp((x-648)/(Math.min(SEP,740)-648),0,1);
  if(x>=SEP){o.M=Ms;o.p=PA;o.T=Tt/(1+0.2*Ms*Ms)}else{const n=nx(x);o.M=n.M;o.p=pd*n.Pr;o.T=Tt*n.Tr}
  o.u=o.M*Math.sqrt(ga*Rg*o.T)*loss;return o}
 // jet: leaves at the exit state and mixes with the surrounding air, so it slows and warms with distance.
 // If the nozzle under-expands (exit above ambient) the pressure rings about ambient in shock cells
 const d=x-740,s=Math.min(1,d/310),pe=SEP<=740?PA:pd*EXIT.Pr,Te=Tt/(1+0.2*Ms*Ms),ue=Ms*Math.sqrt(ga*Rg*Te)*P.eta;
 o.p=PA+(pe-PA)*Math.cos(6.2832*d/62)*Math.exp(-d/150);
 o.T=Te+(293-Te)*0.7*s;o.u=ue*(1-0.45*s);o.M=o.u/Math.sqrt(ga*Rg*o.T);o.j=1-s;return o};

// ---------- fields: what the contours and the distribution plot show ----------
const FIELDS={
 p:{name:'Static pressure',unit:'bar',t:o=>Math.log(Math.max(o.p,5e4)/1e5)/Math.log(320),val:o=>o.p/1e5,ticks:[1,3,10,30,100,300],tk:v=>Math.log(v)/Math.log(320),fmt:v=>v<10?num(v,1):num(v)},
 T:{name:'Static temperature',unit:'°C',t:o=>(o.T-33)/260,val:o=>o.T-273.15,ticks:[-200,-150,-100,-50,0],tk:v=>(v+240)/260,fmt:v=>num(v)},
 M:{name:'Mach number',unit:'',t:o=>o.M/3.2,val:o=>o.M,ticks:[0,1,2,3],tk:v=>v/3.2,fmt:v=>num(v,2)},
 u:{name:'Velocity',unit:'m/s',t:o=>o.u/650,val:o=>o.u,ticks:[0,200,400,600],tk:v=>v/650,fmt:v=>num(v)}};
let field='p';
// one sequential scale, deep navy to white, in 24 bands
const STOPS=[[0,[6,30,58]],[0.3,[14,66,128]],[0.58,[31,119,208]],[0.82,[127,196,245]],[1,[226,239,251]]],NB=24,LUT=[];
for(let i=0;i<NB;i++){const t=i/(NB-1);let c=STOPS[STOPS.length-1][1];
 for(let k=1;k<STOPS.length;k++)if(t<=STOPS[k][0]){const a=STOPS[k-1],b=STOPS[k],f=(t-a[0])/(b[0]-a[0]);c=a[1].map((q,j)=>Math.round(q+(b[1][j]-q)*f));break}
 LUT.push(`rgb(${c[0]},${c[1]},${c[2]})`)}
const band=t=>clamp(Math.floor(t*NB),0,NB-1);
const C={bg:'#04121f',solid:'#0e2a45',hatch:'#255079',edge:'#7fa5ca',part:'#1a4470',pedge:'#d5e4f2',ink:'#f4f7fb',mut:'#a6b6c7',dim:'#6d8298',line:'rgba(255,255,255,.13)',blue:'#3d95ff',dark:'#020c16'};

// ---------- tracers ----------
// Tank: points whose number follows the air mass. Passage: points carried at the local gas velocity, drawn as streaks.
const N0=800,ATANK=(274-108)*108+Math.PI*54*54,KU=6,RATE=330;
const tx=new Float32Array(N0),ty=new Float32Array(N0),tvx=new Float32Array(N0),tvy=new Float32Array(N0);let nT=0;
const MAXF=3000,fx=new Float32Array(MAXF),fe=new Float32Array(MAXF);let nF=0,spawnAcc=0;
const inTank=(x,y)=>{if(x<8||x>282)return false;if(x<62){const d=x-62;return d*d+y*y<=2916}if(x>228){const d=x-228;return d*d+y*y<=2916}return Math.abs(y)<=54};
const addTank=()=>{if(nT>=N0)return;let x,y;do{x=8+Math.random()*274;y=(Math.random()*2-1)*54}while(!inTank(x,y));
 const a=Math.random()*6.283;tx[nT]=x;ty[nT]=y;tvx[nT]=Math.cos(a);tvy[nT]=Math.sin(a);nT++};
const addFlow=x=>{if(nF<MAXF){fx[nF]=x;fe[nF]=Math.random()*2-1;nF++}};
const so={};
// seeded up to the closed valve as they would lie in steady flow; downstream fills as the front moves through
const fill=()=>{nT=0;nF=0;spawnAcc=0;for(let i=0;i<N0;i++)addTank();
 const full=H.find(h=>h.valve>=1&&h.md>0)||H[0];let a=0;setSep(full);
 for(let x=282;x<486;x++){a+=RATE/Math.max(60,sample(x,full,so).u*KU);while(a>=1){a--;addFlow(x+Math.random())}}};

// ---------- playback state ----------
let tD=T0,playing=false,speed=0.2,stage='all',gap=0;
let fly=0;
// film of the boost: an AI-generated render, 10 s. It opens inside the nozzle, pulls back past the hardware to the drone,
// and the jet lights at TIGN; from there film time = TIGN + simulation time. The drone is in view from TSEEN
const clip=el('bclip'),TIGN=7.02,TSEEN=5.5;let clipOK=false,clipReq=false,seekT=-1,blocked=false;
// One press of the button runs the whole show. lead: the section plays first, in slow motion, until TLEAD of simulated time has passed.
// intro: then the film plays from its first frame and intro is the film time (otherwise -1). The section keeps running under the dissolve
// until TCUT, when the film covers it; the simulation then goes back to just before t = 0 and waits for the jet to light in the film
const TLEAD=0.5,TCUT=1.3;let intro=-1,lead=false;
const filmB=document.querySelector('[data-st=flight]');
// fetched whole and played from memory, so it can be stepped whatever the host does with range requests; loaded when this tab first opens
const loadClip=()=>{if(!clip||clipReq||window.DART_TAB!=='booster')return;clipReq=true;
 clip.addEventListener('loadeddata',()=>{clipOK=clip.videoWidth>0;filmB.disabled=!clipOK;fit()});clip.addEventListener('error',()=>{clipOK=false;filmB.disabled=true;if(stage==='flight')setStage('all')});
 fetch('cronus-film.mp4').then(r=>r.ok?r.blob():Promise.reject()).then(bl=>{clip.src=URL.createObjectURL(bl)}).catch(()=>{})};
const filmT=()=>intro>=0?intro:TIGN+tD;
// keep the film on the simulation clock: it plays by itself while the show runs and is stepped to the right frame when it does not
const syncClip=(on,vol)=>{if(!clipOK)return;
 if(!on){if(!clip.paused)clip.pause();seekT=-1;return}
 // on the way out of the film view the picture holds its last frame while it fades
 if(stage!=='flight'){if(!clip.paused)clip.pause();return}
 const d=clip.duration||10,tt=clamp(filmT(),0,d-0.03),live=playing&&tt<d-0.03;
 if(live){seekT=-1;if(clip.muted!==blocked)clip.muted=blocked;clip.volume=clamp(vol,0,1);
  if(clip.paused){clip.currentTime=tt;const pr=clip.play();
   // a browser that will not start sound here gets the film silent, until the next press
   if(pr)pr.catch(e=>{if(e&&e.name==='NotAllowedError'&&!clip.muted)blocked=true})}
  else if(Math.abs(clip.currentTime-tt)>0.25)clip.currentTime=tt}
 else{if(!clip.paused)clip.pause();if(Math.abs(seekT-tt)>0.015&&!clip.seeking){clip.currentTime=tt;seekT=tt}}};
// called inside a click: browsers let the film's sound start later only if the film was first started from a press
let unlocked=false;
const unlock=()=>{if(!clipOK||!clip.paused||(unlocked&&!blocked))return;blocked=false;unlocked=true;
 const t=clip.currentTime;clip.muted=false;const pr=clip.play();if(pr)pr.catch(()=>{});clip.pause();if(Math.abs(clip.currentTime-t)>0.01)clip.currentTime=t};
// true while the film is running on its own clock; the simulation then follows that clock so the two cannot drift apart
const clipLive=()=>clipOK&&stage==='flight'&&!clip.paused&&!clip.seeking&&clip.readyState>2;
const film=a=>{const sw=clip.videoWidth,sh=clip.videoHeight,k=Math.max(W/sw,Hh/sh),dw=sw*k,dh=sh*k;
 cx.globalAlpha=a;cx.imageSmoothingQuality='high';cx.drawImage(clip,(W-dw)/2,(Hh-dh)/2,dw,dh);cx.globalAlpha=1};

// ---------- controls ----------
const fireB=el('bfire');
const setBtn=()=>{fireB.textContent=tD>=TEND?'Refill and run':'Open valve';fireB.disabled=playing};
const refill=()=>{tD=T0;playing=false;intro=-1;lead=false;gap=0;fill();setBtn()};
fireB.addEventListener('click',()=>{if(playing)return;unlock();if(tD>=TEND)refill();
 // from the film view, go back to the section and give the camera a moment before the valve turns
 if(stage==='flight'){setStage('all');tD=-0.24}else tD=0;
 playing=true;lead=stage==='all';setBtn()});
const setStage=s=>{stage=s;qa('[data-st]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.st===s));
 if(s!=='flight')intro=-1;
 qa('#bcap [data-c]').forEach(d=>d.hidden=d.dataset.c!==s);fit()};
// the film gets a taller stage than the section: 16:9 across the panel, as far as the window allows
const baseH=()=>innerWidth<=700?320:clamp(innerHeight*0.5,340,470);
const fit=()=>{const big=stage==='flight'&&clipOK;
 bv.style.height=big?Math.round(Math.max(baseH(),Math.min(bv.clientWidth*9/16,innerHeight-150)))+'px':'';
 if(big&&reduce)bv.scrollIntoView({block:'nearest'})};
addEventListener('resize',fit);
bv.addEventListener('transitionend',e=>{if(e.propertyName==='height'&&stage==='flight')bv.scrollIntoView({block:'nearest',behavior:'smooth'})});
// picking a view by hand stops the show from switching to the film by itself
qa('[data-st]').forEach(b=>b.addEventListener('click',()=>{lead=false;unlock();setStage(b.dataset.st)}));
qa('[data-fd]').forEach(b=>b.addEventListener('click',()=>{field=b.dataset.fd;qa('[data-fd]').forEach(q=>q.setAttribute('aria-pressed',q===b))}));

// ---------- design values: tank fill pressure, regulator set pressure, throat diameter ----------
const PIN={tankBar:el('p-tank'),regBar:el('p-reg'),throatMm:el('p-thr')},PDEC={tankBar:0,regBar:0,throatMm:2},baseB=el('p-base');
const showParams=()=>{let same=true;for(const k in PIN){PIN[k].value=P[k];el('o-'+k).textContent=num(P[k],PDEC[k]);if(Math.abs(P[k]-Ph.BASE[k])>1e-9)same=false}baseB.disabled=same};
const applyParams=o=>{Ph.set(o);build();if(stage==='flight')setStage('all');refill();showParams();perf();window.dispatchEvent(new Event('dart-params'))};
for(const k in PIN)PIN[k].addEventListener('input',()=>applyParams({[k]:+PIN[k].value}));
baseB.addEventListener('click',()=>applyParams(Ph.BASE));

// ---------- camera ----------
// each view is centre x, centre y, width and height in drawing units; with the film, the view first dives into the nozzle, where the film opens
const VIEWS={all:[490,-4,1110,200],tank:[150,0,340,170],reg:[386,0,156,120],valve:[512,-18,150,140],nozzle:[672,0,200,96],jet:[856,0,350,130]},VFILM=[694,0,104,46];
// snap: the first frame after the page opens takes the view at once
const cam={x:490,y:-4,s:1};let snap=true;
let W=0,Hh=0,HV=0,PH=0,dpr=1;
// called at the start of every frame as well: setting a canvas size clears it, so it must happen before the drawing, not after
const size=()=>{const w=bv.clientWidth,h=bv.clientHeight,d=Math.min(devicePixelRatio||1,2);if(w===W&&h===Hh&&d===dpr)return;
 W=w;Hh=h;dpr=d;cv.width=Math.round(W*dpr);cv.height=Math.round(Hh*dpr)};
new ResizeObserver(size).observe(bv);
const SX=x=>(x-cam.x)*cam.s+W/2,SY=y=>(y-cam.y)*cam.s+HV/2,WX=sx=>(sx-W/2)/cam.s+cam.x;
const toWorld=()=>cx.setTransform(dpr*cam.s,0,0,dpr*cam.s,dpr*(W/2-cam.x*cam.s),dpr*(HV/2-cam.y*cam.s));
const toScreen=()=>cx.setTransform(dpr,0,0,dpr,0,0);
cv.addEventListener('click',e=>{if(stage!=='all')return;const r=cv.getBoundingClientRect();if(e.clientY-r.top>HV)return;const wx=WX(e.clientX-r.left);
 lead=false;setStage(wx<310?'tank':wx<460?'reg':wx<565?'valve':wx<745?'nozzle':'jet')});

// ---------- drawing the hardware as a section (drawing units, after the camera transform) ----------
const rr=(x,y,w,h,r)=>{cx.beginPath();cx.moveTo(x+r,y);cx.arcTo(x+w,y,x+w,y+h,r);cx.arcTo(x+w,y+h,x,y+h,r);cx.arcTo(x,y+h,x,y,r);cx.arcTo(x,y,x+w,y,r);cx.closePath()};
const px=n=>n/cam.s;
// a cut solid: fill, 45 degree section lining, outline. path() must leave the shape as the current path
const solid=(path,x0,x1,dir=1)=>{path();cx.fillStyle=C.solid;cx.fill();cx.save();cx.clip();
 cx.beginPath();const sp=Math.max(6,px(5));for(let x=Math.floor((x0-180)/sp)*sp;x<x1+180;x+=sp){cx.moveTo(x,-90*dir);cx.lineTo(x+180,90*dir)}
 cx.strokeStyle=C.hatch;cx.lineWidth=px(1);cx.stroke();cx.restore();path();cx.strokeStyle=C.edge;cx.lineWidth=px(1);cx.stroke()};
const part=path=>{path();cx.fillStyle=C.part;cx.fill();cx.strokeStyle=C.pedge;cx.lineWidth=px(1);cx.stroke()};
const cavity=(x,y,w,h)=>{cx.fillStyle=C.bg;cx.fillRect(x,y,w,h)};
const nozzlePath=()=>{cx.beginPath();cx.moveTo(600,-26);cx.lineTo(740,-26);cx.lineTo(740,26);cx.lineTo(600,26);cx.closePath()};
const bodies=()=>{
 solid(()=>rr(0,-62,290,124,62),0,290);
 solid(()=>{cx.beginPath();cx.rect(282,-17,42,34)},282,324,-1);
 solid(()=>rr(322,-46,124,92,2),322,446);
 cavity(328,-28,22,56);cavity(358,-36,82,72);
 solid(()=>{cx.beginPath();cx.rect(446,-15,32,30)},446,478,-1);
 solid(()=>rr(478,-36,68,72,2),478,546);
 solid(()=>{cx.beginPath();cx.rect(546,-15,54,30)},546,600,-1);
 solid(nozzlePath,600,740)};
const moving=(st,bt)=>{const hx=412+gap;
 // seat seal on its carrier
 cx.fillStyle=C.edge;cx.fillRect(341.8,-28,2.4,56);part(()=>rr(338,-7.5,11.5,15,1.5));
 // spring stack between the body shoulder and the piston head
 cx.strokeStyle=C.pedge;cx.lineWidth=px(1.2);cx.lineJoin='round';
 for(const sy of[-1,1]){cx.beginPath();const n=10;for(let i=0;i<=n;i++){const qx=359+(hx-359)*i/n,qy=sy*(23+(i%2?7:-7));i?cx.lineTo(qx,qy):cx.moveTo(qx,qy)}cx.stroke()}
 // hollow piston: stem walls and head, bore left open
 for(const sy of[-1,1]){part(()=>{cx.beginPath();cx.rect(350+gap,sy>0?7:-11.5,62,4.5)});part(()=>{cx.beginPath();cx.rect(hx,sy>0?7:-35,12,28)})}
 // ball with its bore, stem and servo
 part(()=>{cx.beginPath();cx.arc(512,0,27,0,6.2832)});
 cx.save();cx.translate(512,0);cx.rotate((1-st.valve)*Math.PI/2);cx.fillStyle=st.valve>0.02?bt:C.bg;cx.fillRect(-27.5,-9,55,18);
 cx.strokeStyle=C.pedge;cx.lineWidth=px(1);cx.beginPath();cx.moveTo(-25.5,-9);cx.lineTo(25.5,-9);cx.moveTo(-25.5,9);cx.lineTo(25.5,9);cx.stroke();cx.restore();
 part(()=>{cx.beginPath();cx.rect(509.5,-48,5,21)});
 rr(490,-76,44,28,1.5);cx.fillStyle=C.bg;cx.fill();cx.strokeStyle=C.edge;cx.lineWidth=px(1);cx.stroke();
 cx.save();cx.translate(512,-62);cx.rotate(-0.8+1.6*st.valve);cx.fillStyle=C.pedge;cx.fillRect(-1.5,-11,3,22);cx.restore()};
// contours: the tank as one cell, the passage and the jet as strips across the flow, each coloured by the field at its station
const AMB={p:PA,T:293,M:0,u:0};
const contours=st=>{const F=FIELDS[field],ambC=LUT[band(F.t(AMB))];
 rr(8,-54,274,108,54);cx.fillStyle=LUT[band(F.t(sample(100,st,so)))];cx.fill();
 const x0=Math.max(282,WX(0)),x1=Math.min(1060,WX(W)),dx=Math.max(0.5,px(1.5));
 for(let x=x0;x<x1;x+=dx){sample(x+dx/2,st,so);if(x>=740&&so.j<=0)break;
  const xm=x+dx/2,h=flowH(xm),hi=hinAt(xm),w=dx+px(0.6);
  if(xm>=SEP&&xm<=740){const hw=hAt(xm);cx.fillStyle=ambC;cx.fillRect(x,-hw,w,2*hw)}   // still air between the separated jet and the wall
  cx.fillStyle=LUT[band(F.t(so))];
  if(x>=740)cx.globalAlpha=so.j;
  if(hi>0){cx.fillRect(x,-h,w,h-hi);cx.fillRect(x,hi,w,h-hi)}else cx.fillRect(x,-h,w,2*h)}
 cx.globalAlpha=1;return LUT[band(F.t(sample(512,st,so)))]};
const tracers=(st,dts)=>{const F=FIELDS[field],lt=F.t(sample(100,st,so))>0.6,ps=clamp(0.9+0.25*cam.s,1.1,2.4);
 cx.fillStyle=lt?'rgba(2,12,22,.42)':'rgba(241,245,249,.45)';
 for(let i=0;i<nT;i++)cx.fillRect(tx[i]-px(ps/2),ty[i]-px(ps/2),px(ps),px(ps));
 let dark=null;
 for(let i=0;i<nF;i++){const x=fx[i];if(x>486&&x<538&&st.valve<0.6)continue;
  sample(x,st,so);const h=flowH(x),hi=hinAt(x),e=fe[i],y=(e<0?-1:1)*(hi+Math.abs(e)*(h-hi)*0.92),d=F.t(so)>0.6;
  if(d!==dark){cx.fillStyle=d?'rgba(2,12,22,.8)':'rgba(255,255,255,.85)';dark=d}
  cx.globalAlpha=(x>740?Math.max(0,so.j):1)*clamp(so.u/90,0.28,1);
  const len=clamp(so.u*KU*dts,px(ps),70);cx.fillRect(x-len,y-px(ps/2),len,px(ps))}
 cx.globalAlpha=1};
const centreline=()=>{cx.strokeStyle='rgba(147,167,187,.35)';cx.lineWidth=px(1);cx.setLineDash([px(14),px(4),px(2),px(4)]);cx.beginPath();cx.moveTo(-14,0);cx.lineTo(1075,0);cx.stroke();cx.setLineDash([])};
// thrust on the hardware, opposite to the jet
const thrust=st=>{const k=st.Fb/Math.max(1,PERF.pk);if(k<0.08||stage!=='all')return;
 const L=90*k,x0=736,y=-40;cx.strokeStyle=C.blue;cx.fillStyle=C.blue;cx.lineWidth=px(2);
 cx.beginPath();cx.moveTo(x0,y);cx.lineTo(x0-L+7,y);cx.stroke();cx.beginPath();cx.moveTo(x0-L,y);cx.lineTo(x0-L+10,y-4.5);cx.lineTo(x0-L+10,y+4.5);cx.closePath();cx.fill()};

// ---------- annotations (screen space) ----------
// a boxed note with a leader to a point on the drawing: first line is the station name, the rest are live values
// translucent rounded plate behind a note, no outline
const rbx=(x,y,w,h,r)=>{cx.beginPath();cx.moveTo(x+r,y);cx.arcTo(x+w,y,x+w,y+h,r);cx.arcTo(x+w,y+h,x,y+h,r);cx.arcTo(x,y+h,x,y,r);cx.arcTo(x,y,x+w,y,r);cx.closePath()};
const note=(wx,wy,lines,dx,dy,col)=>{const ax=SX(wx),ay=SY(wy);cx.font='500 11px '+MONO;let tw=0;for(const l of lines)tw=Math.max(tw,cx.measureText(l).width);
 const bw=tw+14,bh=lines.length*14+8;let lx=clamp(ax+dx-bw/2,6,W-bw-6),ly=clamp(ay+dy-(dy<0?bh:0),6,HV-bh-4);
 const ex=clamp(ax,lx,lx+bw),ey=dy<0?ly+bh:ly;
 cx.strokeStyle='rgba(147,167,187,.7)';cx.lineWidth=1;cx.beginPath();cx.moveTo(ax,ay);cx.lineTo(ex,ey);cx.stroke();cx.fillStyle=C.ink;cx.fillRect(ax-1.5,ay-1.5,3,3);
 cx.fillStyle='rgba(2,12,22,.62)';rbx(lx,ly,bw,bh,5);cx.fill();
 cx.textBaseline='middle';lines.forEach((l,i)=>{cx.fillStyle=i?C.ink:(col||C.mut);cx.fillText(l,lx+7,ly+11+i*14)})};
const annotate=st=>{const bar=st.Pt/1e5,pc=st.Pc/1e5,tC=st.Tt-273.15,on=st.md>0,small=W<720;
 const th=sample(648,st,{}),ex=sample(740,st,{}),vt=st.valve>=1?'open':st.valve>0?num(st.valve*100)+' %':'closed',gp=gap<0.15?'closed':num(gap/7*100)+' %';
 if(stage==='all'){
  if(small){note(145,-62,['TANK'],0,-12);note(384,-46,['REG'],0,-12);note(512,-76,['VALVE'],0,-10);note(648,26,['THROAT'],-14,12);note(740,26,['EXIT'],22,12);return}
  note(145,-62,['TANK','p  '+num(bar,1)+' bar','T  '+num(tC)+' °C','m  '+num(st.m*1000)+' g'],0,-16);
  note(384,-46,['REGULATOR','p  '+num(pc,1)+' bar','gap '+gp],-18,-16);
  note(512,-76,['VALVE',vt],34,-14);
  note(648,7,['THROAT','M  '+num(th.M,2),'p  '+num(th.p/1e5,1)+' bar','ṁ  '+num(st.md*1000)+' g/s'],-40,44);
  note(740,12,['EXIT','M  '+num(ex.M,2),'p  '+num(ex.p/1e5,2)+' bar','T  '+num(ex.T-273.15)+' °C','u  '+num(ex.u)+' m/s'],90,40);
  if(st.Fb>1)note(690,-40,['THRUST','F  '+num(st.Fb,1)+' N'],0,-16,C.blue)}
 else if(stage==='tank'){
  note(150,0,['TANK  0.8 L','p  '+num(bar,1)+' bar','T  '+num(tC)+' °C','m  '+num(st.m*1000)+' g','ρ  '+num(st.m/(P.tankL/1000))+' kg/m³'],0,-20);
  if(!small)note(60,-58,['COMPOSITE WRAP'],30,-18);note(284,0,['TO REGULATOR','ṁ  '+num(st.md*1000)+' g/s'],-20,50)}
 else if(stage==='reg'){
  note(343,-18,['SEAT','p in  '+num(bar,1)+' bar'],-30,-46);note(385,-9.5,['PISTON, HOLLOW'],6,-60);
  note(385,26,['SPRING STACK'],10,46);note(436,-22,['OUTLET','p  '+num(pc,1)+' bar'],-6,-52);
  note(350+gap/2,0,['GAP',gp],small?-34:-60,84,C.blue)}
 else if(stage==='valve'){
  note(512,0,['BALL','bore '+vt],0,64,C.blue);note(512,-62,['SERVO','90° in '+num(P.valveS,2)+' s'],60,-28);
  note(486,0,['INLET','p  '+num(pc,1)+' bar'],-40,44)}
 else if(stage==='nozzle'){
  note(620,-8,['CONVERGING'],-6,-46);note(648,0,['THROAT  Ø '+num(P.throatMm,2)+' mm','M  '+num(th.M,2),'p  '+num(th.p/1e5,1)+' bar','u  '+num(th.u)+' m/s'],-20,52,C.blue);
  note(700,-9,['DIVERGING','ε  '+num(EPS,2)],0,-52);
  if(SEP<=740)note(SEP,-HSEP,['SEPARATION','p = ambient'],-30,-34);
  note(738,8,['EXIT  Ø '+num(P.throatMm*Math.sqrt(EPS),2)+' mm','M  '+num(ex.M,2),'p  '+num(ex.p/1e5,2)+' bar','T  '+num(ex.T-273.15)+' °C'],small?-10:60,52)}
 else if(stage==='jet'){
  const pe=ex.p/1e5;note(900,10,['JET','u  '+num(ex.u)+' m/s','T  '+num(ex.T-273.15)+' °C','F  '+num(st.Fb,1)+' N',!on?'no flow':SEP<=740?'separated in the cone':pe>1.1?'under-expanded':'matched to ambient'],0,48);
  note(740,-11.6,['EXIT','M  '+num(ex.M,2),'p  '+num(pe,2)+' bar'],30,-40)}};
// colour scale, time and drawing note
const legend=st=>{const F=FIELDS[field],bw=W<720?120:168,x0=W-bw-14,y0=12;cx.font='500 11px '+MONO;cx.textBaseline='alphabetic';
 
 cx.fillStyle=C.mut;cx.fillText(F.name.toUpperCase()+(F.unit?'  '+F.unit:''),x0,y0+7);
 for(let i=0;i<NB;i++){cx.fillStyle=LUT[i];cx.fillRect(x0+bw*i/NB,y0+13,bw/NB+0.6,7)}
 
 cx.fillStyle=C.mut;cx.font='10px '+MONO;F.ticks.forEach((v,i)=>{const qx=x0+bw*F.tk(v);cx.fillRect(qx-.5,y0+20,1,3);if(bw<150&&i%2)return;const s=num(v),w=cx.measureText(s).width;cx.fillText(s,clamp(qx-w/2,x0,x0+bw-w),y0+33)});
 cx.font='500 11px '+MONO;cx.fillStyle=C.ink;cx.fillText('t  '+num(Math.max(0,tD),2)+' s',14,y0+7);
 cx.fillStyle=C.dim;cx.fillText(st.md>0?'FLOW':tD>=TEND?'TANK EMPTY':'VALVE CLOSED',14,y0+22)};
// the field along the flow path, on the same x axis as the section above it
const STN=[[282,'tank outlet'],[347,'seat'],[512,'valve'],[648,'throat'],[740,'exit']];
const distribution=st=>{const F=FIELDS[field],y0=HV+24,y1=Hh-18,h=y1-y0;if(h<24)return;
 cx.fillStyle=C.dark;cx.fillRect(0,HV,W,Hh-HV);cx.fillStyle=C.line;cx.fillRect(0,HV,W,1);
 cx.font='10px '+MONO;cx.textBaseline='middle';cx.lineWidth=1;
 const Y=t=>y1-h*clamp(t,0,1);
 for(const v of F.ticks){const y=Math.round(Y(F.tk(v)))+.5;cx.strokeStyle='rgba(31,70,103,.55)';cx.beginPath();cx.moveTo(40,y);cx.lineTo(W,y);cx.stroke();cx.fillStyle=C.dim;const s=num(v);cx.fillText(s,36-cx.measureText(s).width,y)}
 cx.textBaseline='alphabetic';
 for(const[wx,name]of STN){const sx=Math.round(SX(wx))+.5;if(sx<44||sx>W-4)continue;cx.strokeStyle='rgba(147,167,187,.3)';cx.setLineDash([2,3]);cx.beginPath();cx.moveTo(sx,HV-4);cx.lineTo(sx,y1);cx.stroke();cx.setLineDash([]);
  if(W>=720){cx.fillStyle=C.dim;const w=cx.measureText(name).width;cx.fillText(name,clamp(sx-w/2,44,W-w-4),Hh-5)}}
 cx.strokeStyle=C.ink;cx.lineWidth=1.5;cx.lineJoin='round';cx.beginPath();let pen=false;
 for(let sx=40;sx<=W;sx+=2){const wx=WX(sx);if(wx<8||wx>1060){pen=false;continue}sample(wx,st,so);if(wx>740&&so.j<=0){pen=false;continue}
  const y=Y(F.t(so));pen?cx.lineTo(sx,y):cx.moveTo(sx,y);pen=true}
 cx.stroke();
 cx.fillStyle=C.mut;cx.font='500 10px '+MONO;cx.fillText((F.name+' along the flow path'+(F.unit?', '+F.unit:'')+(field==='p'?' (log scale)':'')).toUpperCase(),12,HV+15)};
// speed readout over the film
const hud=(st,v,a)=>{cx.globalAlpha=a;const big=W<640?34:Math.round(clamp(Hh*0.085,44,60)),sm=Math.max(11,Math.round(big*0.24)),y=20+big*0.78;cx.textBaseline='alphabetic';
 cx.font=`500 ${big}px ${MONO}`;cx.fillStyle=C.ink;const t=num(v*3.6);cx.fillText(t,18,y);const w=cx.measureText(t).width;
 cx.font=`500 ${sm+1}px ${MONO}`;cx.fillStyle=C.mut;cx.fillText('km/h',18+w+8,y);
 const dv=(v-V0)*3.6;cx.font=`500 ${sm}px ${MONO}`;
 cx.fillText(tD<=0||intro>=0?'CRUISE ON PROPS':'Δv  +'+num(Math.max(0,dv))+' km/h',18,y+sm*1.7);
 if(st.Fb>1&&intro<0)cx.fillText('F   '+num(st.Fb,1)+' N',18,y+sm*3.1);
 cx.fillStyle=C.dim;cx.fillText('SIMULATED VALUES',18,Hh-16);cx.globalAlpha=1};

// ---------- time histories ----------
const nice=v=>{const e=Math.pow(10,Math.floor(Math.log10(v))),m=v/e;return[1,1.5,2,2.5,3,4,5,6,8,10].find(c=>m<=c)*e};
const charts=[[el('g1'),[['Pt',1e-5,C.ink],['Pc',1e-5,C.blue]],()=>[0,nice(P.tankBar*1.02)],4],[el('g2'),[['Fb',1,C.ink]],()=>[0,nice(PERF.pk*1.05)],4],[el('g3'),[['Tt',1,C.ink,-273.15]],()=>[-200,50],5]];
const drawCharts=()=>{for(const[c,series,rng,nt]of charts){const w=c.clientWidth,h=c.clientHeight;if(!w)continue;
 if(c.width!==Math.round(w*dpr)||c.height!==Math.round(h*dpr)){c.width=Math.round(w*dpr);c.height=Math.round(h*dpr)}
 const g=c.getContext('2d');g.setTransform(dpr,0,0,dpr,0,0);g.clearRect(0,0,w,h);g.font='10px '+MONO;g.textBaseline='middle';
 const[y0,y1]=rng(),L=38,B=18,T=8,R=10,X=t=>L+(w-L-R)*Math.max(0,t)/TEND,Y=v=>T+(h-T-B)*(1-(v-y0)/(y1-y0));
 g.lineWidth=1;
 for(let i=0;i<=nt;i++){const v=y0+(y1-y0)*i/nt,y=Math.round(Y(v))+.5;g.strokeStyle=i?'rgba(255,255,255,.07)':'rgba(255,255,255,.13)';g.beginPath();g.moveTo(L,y);g.lineTo(w-R,y);g.stroke();g.fillStyle='#6d8298';const s=num(v);g.fillText(s,L-6-g.measureText(s).width,y)}
 g.textBaseline='alphabetic';const ts=TEND>6?2:1;for(let t=0;t<=TEND;t+=ts){const x=Math.round(X(t))+.5;g.fillStyle='rgba(255,255,255,.13)';g.fillRect(x-.5,h-B,1,4);g.fillStyle='#6d8298';g.fillText(t+' s',x-8,h-3)}
 for(const[key,mul,col,off]of series){g.strokeStyle=col;g.lineWidth=1.5;g.lineJoin='round';g.beginPath();let pen=false;
  for(let i=0;i<H.length;i+=2){const p=H[i];if(p.t<0)continue;const y=Y(p[key]*mul+(off||0));pen?g.lineTo(X(p.t),y):g.moveTo(X(p.t),y);pen=true}g.stroke()}
 // cursor at the current time, with the value of each series
 const xc=Math.round(X(tD))+.5,st=at(tD);g.strokeStyle='rgba(241,245,249,.55)';g.lineWidth=1;g.beginPath();g.moveTo(xc,T);g.lineTo(xc,h-B);g.stroke();
 for(const[key,mul,col,off]of series){const y=Y(st[key]*mul+(off||0));g.fillStyle=C.dark;g.fillRect(xc-3.5,y-3.5,7,7);g.strokeStyle=col;g.strokeRect(xc-3,y-3,6,6)}}};

// ---------- tables beside the view ----------
const text=(id,v)=>{const e=el(id);if(e&&e.textContent!==v)e.textContent=v};
const perf=()=>{text('k-pk',num(PERF.pk,1));text('k-treg',num(PERF.treg,2));text('k-tb',num(PERF.tb,2));text('k-imp',num(PERF.imp,1));
 text('k-isp',num(PERF.imp/(PERF.m0*9.81),1));text('k-m0',num(PERF.m0*1000));text('k-v0',num(V0*3.6));text('k-vp',num(PERF.vp*3.6));text('k-dv','+'+num((PERF.vp-V0)*3.6));
 text('c-eps',num(EPS,2));text('c-imp',num(PERF.imp)+' N·s');text('c-v0',num(V0*3.6)+' km/h');text('c-n',num(P.n,2));text('c-vs',num(P.valveS,2)+' s');text('c-reg',num(P.regBar)+' bar')};
const readouts=st=>{const bar=st.Pt/1e5,pc=st.Pc/1e5,on=st.md>0,ex=sample(740,st,{});
 text('d0',num(Math.max(0,tD),2));text('d1',num(bar,1));text('d2',num(st.m*1000));text('d2b',num(st.Tt-273.15));text('d3',num(pc,1));
 text('d4',num(st.md*1000,1));text('d5',num(st.ve));text('d6',num(st.Fb,1));text('d6b',num(st.imp,1));
 text('c-tt',num(st.Tt-273.15)+' °C');text('c-gap',gap<0.15?'closed':num(gap/7*100)+' % open');
 text('c-md',num((on?st.md:MD0)*1000)+' g/s');text('c-p0',num(pc));text('c-pe',num(ex.p/1e5,2));text('c-me',num(ex.M,2));text('c-te',num(ex.T-273.15)+' °C');
 text('c-f',num(st.md,3)+' kg/s × '+num(st.ve)+' m/s = '+num(st.Fb,1)+' N');
 const vf=vAt(tD),dvf=(vf-V0)*3.6;text('c-v',num(vf*3.6)+' km/h');text('c-dv','+'+num(Math.max(0,dvf))+' km/h')};

// ---------- one frame ----------
let last=performance.now(),frame=0;
const loop=now=>{requestAnimationFrame(loop);
 const wdt=Math.min(0.05,(now-last)/1000);last=now;
 if(window.DART_TAB!=='booster')return;size();if(!W)return;
 // the section runs in slow motion so the flow can be followed; the flight runs in real time
 speed=intro>=0?(intro<TCUT?0.2:0):stage==='flight'?1:0.2;
 if(playing){const lv=clipLive();
  if(intro>=0){intro+=wdt;if(lv){const e=clip.currentTime-intro;if(Math.abs(e)<0.25)intro+=e*Math.min(1,wdt*6)}
   if(intro<TCUT)tD=Math.min(TEND,tD+wdt*speed);else if(tD!==-DT){tD=-DT;gap=0;fill()}
   if(intro>=TIGN){tD=intro-TIGN;intro=-1}}
  else{tD+=wdt*speed;if(lv&&TIGN+tD<clip.duration-0.1){const e=clip.currentTime-TIGN-tD;if(Math.abs(e)<0.25)tD=Math.max(0,tD+e*Math.min(1,wdt*6))}
   if(lead&&clipOK&&stage!=='flight'&&tD>=TLEAD){lead=false;setStage('flight');intro=0}
   if(tD>=TEND){tD=TEND;playing=false;lead=false;setBtn()}}}
 const st=at(tD),dts=playing?wdt*speed:0;setSep(st);
 // regulator opening: closed against the seat until there is flow, then wider as tank pressure falls toward the set pressure
 const gT=st.md>0?7*st.valve*Math.min(1,P.regBar*1e5/st.Pt):0;gap+=(gT-gap)*Math.min(1,wdt*10);
 // tank points: keep their number in step with the air mass, with a slow drift toward the outlet while air is leaving
 const target=Math.round(N0*st.m/PERF.m0);
 if(nT>target){let need=nT-target;
  for(let i=nT-1;i>=0&&need>0;i--){const dx=tx[i]-282,dy=ty[i];if(dx*dx+dy*dy<260){nT--;tx[i]=tx[nT];ty[i]=ty[nT];tvx[i]=tvx[nT];tvy[i]=tvy[nT];need--}}
  while(need>0&&nT>0){const i=(Math.random()*nT)|0;nT--;tx[i]=tx[nT];ty[i]=ty[nT];tvx[i]=tvx[nT];tvy[i]=tvy[nT];need--}}
 else while(nT<target)addTank();
 const nu=Math.max(nT,1)/ATANK,Fq=N0*st.md/PERF.m0,vth=(reduce?1:5)*Math.sqrt(st.Tt/293)*wdt;
 for(let i=0;i<nT;i++){let x=tx[i]+tvx[i]*vth,y=ty[i]+tvy[i]*vth;
  if(dts>0&&Fq>0){const dx=282-x,dy=-y,r=Math.max(12,Math.hypot(dx,dy)),v=0.35*Math.min(600,Fq/(nu*Math.PI*r))*dts/r;x+=dx*v;y+=dy*v}
  if(!inTank(x,y)){const a=Math.random()*6.283;tvx[i]=Math.cos(a);tvy[i]=Math.sin(a);x=tx[i];y=ty[i]}
  tx[i]=x;ty[i]=y}
 // passage tracers: carried at the local velocity, fed at the tank outlet in proportion to the mass flow
 if(dts>0){const closed=st.valve<0.5;
  for(let i=nF-1;i>=0;i--){let x=fx[i];x+=sample(x,st,so).u*KU*dts;if(closed&&fx[i]<=486&&x>486)x=486-Math.random();
   if(x>1060||(x>740&&so.j<=0)){nF--;fx[i]=fx[nF];fe[i]=fe[nF]}else fx[i]=x}
  spawnAcc+=RATE*(st.md/Math.max(1e-6,MD0))*dts;while(spawnAcc>=1){spawnAcc--;addFlow(282+Math.random()*2)}}

 // camera: eases in log scale, slower on the way into and out of the film
 const inF=stage==='flight';fly+=((inF?1:0)-fly)*(reduce?1:Math.min(1,wdt*2.6));if(fly<0.002&&!inF)fly=0;
 const fa=fly*fly*(3-2*fly),flm=fa>0&&clipOK;
 PH=Math.round(clamp(Hh*0.3,72,150));HV=Hh-PH*(1-fa);
 const V=inF?VFILM:VIEWS[stage],ts=Math.min(W/V[2],HV/V[3]),kc=reduce||snap?1:Math.min(1,wdt*(inF||fly>0.05?2.6:5));snap=false;
 cam.x+=(V[0]-cam.x)*kc;cam.y+=(V[1]-cam.y)*kc;cam.s*=Math.pow(ts/cam.s,kc);
 // draw
 toScreen();cx.fillStyle=C.bg;cx.fillRect(0,0,W,Hh);syncClip(flm,fa);
 if(fa<1){toWorld();bodies();const bt=contours(st);moving(st,bt);tracers(st,dts);centreline();thrust(st);toScreen();
  if(!inF){annotate(st);distribution(st);legend(st)}}
 if(flm){film(fa);const ha=clamp((filmT()-TSEEN)/0.8,0,1);if(inF&&fly>0.5&&ha>0)hud(st,vAt(tD),(fly-0.5)*2*ha)}
 if(frame++%3===0){readouts(st);drawCharts()}
};
build();setStage('all');fill();setBtn();showParams();perf();
// the atmosphere changed on the flight page: ambient pressure and density feed the blow-down and the flight it produces
window.addEventListener('dart-env',()=>{build();if(stage==='flight')setStage('all');refill();perf()});
window.addEventListener('dart-tab',()=>{snap=true;size();last=performance.now();loadClip();if(window.DART_TAB!=='booster'&&clipOK)clip.pause()});loadClip();
document.addEventListener('visibilitychange',()=>{if(document.hidden&&clipOK)clip.pause()});
if(document.fonts&&document.fonts.load)document.fonts.load('500 11px "Hanken Grotesk"').catch(()=>{});
requestAnimationFrame(loop);
}
