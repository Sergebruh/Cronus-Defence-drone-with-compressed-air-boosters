// Propulsion view: an orbitable 3D cutaway of both boosters, tank -> regulator -> ball valve -> nozzle -> jet, a quarter removed from each.
// Cronus carries two identical boosters, left and right: both are drawn and simulated at once; labels, values and charts follow the one selected. The cut faces are coloured
// by a field from the quasi-one-dimensional gas model that also drives the flight sim (DartPhys.air). The blow-down is computed once for the
// current design values, then played back. Bodies are drawn compressed; the flow bores and the nozzle area ratio are to one scale.
{
const el=id=>document.getElementById(id),qa=s=>document.querySelectorAll(s);
const Ph=window.DartPhys,P=Ph.P;
const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
const cv=el('bc'),bv=el('bv'),cx=cv.getContext('2d');
const ga=1.4,Rg=287;let PA=P.pa;   // ambient pressure follows the field elevation set on the flight page
const MONO='"Inter",system-ui,sans-serif';
const num=(v,d=0)=>{const s=Math.abs(v).toFixed(d);return(v<0&&+s!==0?'−':'')+s};
const clamp=(v,a,b)=>v<a?a:v>b?b:v;

// ---------- model: blow-down history in 5 ms samples (valve opens at t = 0) and the flight it produces ----------
const DT=0.005,T0=-0.3;let H=[],FL=[],TEND=0,MD0=0,X0=0,V0=0,PERF={};
const build=()=>{H=[];FL=[];PA=P.pa;
 {const s={mair:Ph.mair1,valve:0,fired:false,imp:0};let t=T0,tail=0;
  for(let i=0;i<8000;i++){if(t>=0)s.fired=true;for(let k=0;k<5;k++)Ph.airB(s,0.001);
   H.push({t,Pt:s.Pt,Tt:s.Tt,Pc:s.Pc,Tc:s.Tc,Pn:s.Pn,Tw:s.Tw,md:s.md,ve:s.ve,Fb:s.Fb,m:s.mair,valve:s.valve,imp:s.imp});
   t+=DT;if(s.valve>=1&&s.md===0&&++tail>60)break}}
 TEND=H[H.length-1].t;MD0=(H.find(h=>h.valve>=1)||H[H.length-1]).md;
 // the same blow-down flown by the flight physics: a 10 s cruise on the props, then the valve opens at t = 0
 {const s=Ph.init({}),env={w:0,gust:false};s.launched=true;
  for(let k=0;k<Math.round((10+T0)*1000);k++)Ph.step(s,0.001,env);X0=s.x;
  for(let i=0;i<H.length;i++){if(H[i].t>=0)s.fired=true;for(let k=0;k<5;k++)Ph.step(s,0.001,env);FL.push(Math.hypot(s.vx,s.vy))}}
 V0=FL[0];
 let pk=0,vp=0,treg=0,tb=0;
 for(let i=0;i<H.length;i++){const h=H[i];pk=Math.max(pk,h.Fb);vp=Math.max(vp,FL[i]);if(h.md>0)tb=h.t;if(h.t>=0&&h.Pt>P.regBar*1e5)treg=h.t}
 PERF={pk,vp,treg,tb,imp:H[H.length-1].imp,m0:Ph.mair1}};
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
const sample=(x,st,o)=>{const T0=st.Tt,v=st.valve,Pt=st.Pt,Pc=st.Pc,Tc=st.Tc==null?T0:st.Tc;o.j=0;let Tt=T0;
 if(x<282){o.p=Pt;o.T=Tt;o.M=0;o.u=0;return o}
 // stagnation pressure at the nozzle, after the valve and feed line; choked while it is well above ambient
 const pd=st.md>0&&st.Pn>0?st.Pn:Math.max(PA,v>0?Pc:PA),ch=st.md>0&&pd>1.9*PA;
 if(x<343){const M=ch?nx(x).M*v*Pc/Pt:0;o.p=Pt;o.T=Tt;o.M=M;o.u=M*Math.sqrt(ga*Rg*Tt);return o}
 if(x<351){ // the regulator seat throttles tank pressure down to the set pressure; sonic in the gap while the ratio is above about 1.9
  const s=(x-343)/8,Mg=ch?Math.min(1,Math.sqrt(5*(Math.pow(Pt/Pc,0.2857)-1)))*Math.min(1,v*4):0,M=Math.max(4*s*(1-s)*Mg,ch?nx(351).M*v*s:0);
  Tt=T0+(Tc-T0)*s;o.p=Pt*Math.pow(Pc/Pt,s);o.T=Tt/(1+0.2*M*M);o.M=M;o.u=M*Math.sqrt(ga*Rg*o.T);return o}
 // after the seat the air is at the regulator outlet temperature (cooled by throttling); the valve and line take Pc down to pd
 Tt=Tc;
 if(x<512){const n=nx(x),M=ch?n.M*Math.min(1,v):0,pl=Pc+(pd-Pc)*clamp((x-351)/161,0,1);o.p=pl/Math.pow(1+0.2*M*M,3.5);o.T=Tt/(1+0.2*M*M);o.M=M;o.u=M*Math.sqrt(ga*Rg*o.T);return o}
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
const C={bg:'#050A12',solid:'#0e2a45',hatch:'#255079',edge:'#7fa5ca',part:'#1a4470',pedge:'#d5e4f2',ink:'#F5F7FA',mut:'#A8B7CA',dim:'#7C8CA3',line:'rgba(255,255,255,.13)',blue:'#397BFF',dark:'#050A12'};

// ---------- tracers ----------
// Tank: points whose number follows the air mass. Passage: points carried at the local gas velocity, drawn as streaks.
const N0=800,ATANK=(274-108)*108+Math.PI*54*54,KU=6,RATE=330;
// one set per booster: both are drawn and both run
const MAXF=3000,mkTr=()=>({tx:new Float32Array(N0),ty:new Float32Array(N0),tvx:new Float32Array(N0),tvy:new Float32Array(N0),nT:0,
 fx:new Float32Array(MAXF),fe:new Float32Array(MAXF),nF:0,acc:0}),TR=[mkTr(),mkTr()];
const inTank=(x,y)=>{if(x<8||x>282)return false;if(x<62){const d=x-62;return d*d+y*y<=2916}if(x>228){const d=x-228;return d*d+y*y<=2916}return Math.abs(y)<=54};
const addTank=t=>{if(t.nT>=N0)return;let x,y;do{x=8+Math.random()*274;y=(Math.random()*2-1)*54}while(!inTank(x,y));
 const a=Math.random()*6.283,n=t.nT;t.tx[n]=x;t.ty[n]=y;t.tvx[n]=Math.cos(a);t.tvy[n]=Math.sin(a);t.nT++};
const addFlow=(t,x)=>{if(t.nF<MAXF){t.fx[t.nF]=x;t.fe[t.nF]=Math.random()*2-1;t.nF++}};
const so={};
// seeded up to the closed valve as they would lie in steady flow; downstream fills as the front moves through
const fillOne=t=>{t.nT=0;t.nF=0;t.acc=0;for(let i=0;i<N0;i++)addTank(t);
 const full=H.find(h=>h.valve>=1&&h.md>0)||H[0];let a=0;setSep(full);
 for(let x=282;x<486;x++){a+=RATE/Math.max(60,sample(x,full,so).u*KU);while(a>=1){a--;addFlow(t,x+Math.random())}}};
const fill=()=>{fillOne(TR[0]);fillOne(TR[1])};

// ---------- live state ----------
// The valve is worked by hand: LS is stepped with DartPhys.air in 1 ms steps at a fifth of real time, so the ball turns at the
// servo rate, and the flow, the tank and the jet follow it. tL counts the time the valve has been off its seat. LH records the
// live run for the charts; H, the uninterrupted blow-down, stays as the reference.
// Both boosters are stepped every frame, whichever is on view, so each valve works from any view. LS, tL and LH are the shown one's.
let stage='all',gap=0,tL=0,LH=[],LS=null,flowing=false,side=0;const speed=0.2,PI=Math.PI,SD=[{},{}];
// the two lines sit side by side across the view: left (z = 0) nearest the default camera, right behind it, as they sit on the airframe
const ZS=300,ZO=[0,-ZS];
const snapOf=(d)=>({t:d.tL,Pt:d.LS.Pt,Tt:d.LS.Tt,Pc:d.LS.Pc,Tc:d.LS.Tc,Pn:d.LS.Pn,Tw:d.LS.Tw,md:d.LS.md,ve:d.LS.ve,Fb:d.LS.Fb,m:d.LS.mair,valve:d.LS.valve,imp:d.LS.imp});
const snap=()=>snapOf(SD[side]);
const show=i=>{side=i;const d=SD[i];LS=d.LS;tL=d.tL;LH=d.LH;gap=d.gap};
const resetOne=d=>{d.LS={mair:Ph.mair1,valve:0,fired:false,imp:0};Ph.airB(d.LS,0);d.tL=0;d.gap=0;d.flow=false;d.LH=[];d.LH.push(snapOf(d))};
const resetLS=()=>{resetOne(SD[0]);resetOne(SD[1]);show(side)};
// advance both live states by sdt of simulated time; returns true while anything on the shown one is changing
const stepOne=(d,sdt)=>{const S1=d.LS,moving=S1.fired?S1.valve<1:S1.valve>0;if(!moving&&!(S1.valve>0&&S1.md>0))return false;
 const n=Math.max(1,Math.ceil(sdt/0.001)),h=sdt/n;
 for(let i=0;i<n;i++){Ph.airB(S1,h);d.tL+=h;if(d.tL-d.LH[d.LH.length-1].t>=0.005)d.LH.push(snapOf(d))}if(d.LH.length>40000)d.LH.splice(0,d.LH.length-40000);return true};
const stepLS=sdt=>{SD[0].flow=stepOne(SD[0],sdt);SD[1].flow=stepOne(SD[1],sdt);show(side);return SD[side].flow};
const AMB={p:PA,T:293,M:0,u:0};
const LUTA=LUT.map(s=>s.match(/\d+/g).map(v=>v/255));

// ---------- 3D cutaway ----------
// World units are drawing units: x along the flow, radius from the axis. A quarter is cut away, the quadrant between +y (up) and +z
// (toward the default camera), so the two cut faces are the half-planes z = 0, y > 0 and y = 0, z > 0. Hardware is solid of revolution
// with its cut faces closed and section-lined; the gas is drawn on the same two faces, coloured by the selected field.
const b3=el('b3');let R=null;
if(window.THREE&&THREE.OrbitControls){try{R=new THREE.WebGLRenderer({canvas:b3,antialias:true,alpha:true,powerPreference:'high-performance'})}catch(e){R=null}}
if(!R){el('bnogl').hidden=false;b3.style.display='none'}
let cam=null,ctl=null,fly=null,userMoved=false,hoverSt=null;
let openK=0,covAt=()=>null,goTo=()=>{},onPickSide=()=>{},proj=()=>null,occluded=()=>false,hover=()=>{},render3=()=>{};
if(R){
const T=THREE,P0=PI/2,P1=2*PI,LC=h=>new T.Color(h).convertSRGBToLinear();
R.setClearColor(0,0);R.outputEncoding=T.sRGBEncoding;R.toneMapping=T.ACESFilmicToneMapping;R.toneMappingExposure=1.08;
R.shadowMap.enabled=true;R.shadowMap.type=T.PCFSoftShadowMap;R.shadowMap.autoUpdate=false;R.shadowMap.needsUpdate=true;R.localClippingEnabled=true;
const sc=new T.Scene();cam=new T.PerspectiveCamera(30,1.6,4,9000);cam.position.set(300,500,1300);
ctl=new T.OrbitControls(cam,b3);Object.assign(ctl,{enableDamping:true,dampingFactor:0.09,rotateSpeed:0.7,panSpeed:0.8,minDistance:40,maxDistance:3400,screenSpacePanning:true});
ctl.target.set(530,0,-ZS/2);ctl.addEventListener('start',()=>{fly=null;userMoved=true});

// studio: soft boxes for the reflections, a key light that casts the shadows, a cool rim light, a shadow catcher under the line
{const es=new T.Scene(),bm=(c,k)=>new T.MeshBasicMaterial({color:LC(c).multiplyScalar(k),side:T.DoubleSide});
 es.add(new T.Mesh(new T.BoxGeometry(24,14,24),new T.MeshBasicMaterial({color:LC(0x0a2038),side:T.BackSide})));
 const fl=new T.Mesh(new T.PlaneGeometry(24,24),bm(0x030d18,1));fl.rotation.x=-PI/2;fl.position.y=-3;es.add(fl);
 const sb=(w,h,x,y,z,c,k)=>{const m=new T.Mesh(new T.PlaneGeometry(w,h),bm(c,k));m.position.set(x,y,z);m.lookAt(0,0,0);es.add(m)};
 sb(10,6,0,6.5,1,0xffffff,7);sb(5,7,-9,2.5,5,0xeaf2ff,5);sb(3,8,9,1.5,-6,0x8ec4ff,6);sb(8,1.2,0,0.2,10,0xcfe2ff,2.5);
 const pm=new T.PMREMGenerator(R);sc.environment=pm.fromScene(es,0.04).texture;pm.dispose()}
sc.add(new T.HemisphereLight(0xcfe0f5,0x0a1c30,0.35));
const key=new T.DirectionalLight(0xffffff,1.4);key.position.set(260,900,560-ZS/2);key.target.position.set(530,0,-ZS/2);key.castShadow=true;key.shadow.mapSize.set(2048,2048);
{const c=key.shadow.camera;c.left=-700;c.right=700;c.top=560;c.bottom=-560;c.near=300;c.far=2100}key.shadow.bias=-0.0004;key.shadow.normalBias=0.5;
const rim=new T.DirectionalLight(0x8ec4ff,0.7);rim.position.set(1500,260,-900);rim.target.position.set(530,0,-ZS/2);sc.add(key,key.target,rim,rim.target);
{const g=new T.Mesh(new T.PlaneGeometry(5000,3000),new T.ShadowMaterial({opacity:.3}));g.rotation.x=-PI/2;g.position.set(530,-100,-ZS/2);g.receiveShadow=true;sc.add(g)}

// ---------- materials ----------
const tex=(w,h,draw)=>{const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'));const t=new T.CanvasTexture(c);t.encoding=T.sRGBEncoding;t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=8;return t};
const twill=tex(64,64,g=>{g.fillStyle='#1b1f25';g.fillRect(0,0,64,64);
 for(let y=0;y<8;y++)for(let x=0;x<8;x++){const k=(x+y)%4;g.fillStyle=k<2?'#2b313a':'#15181d';g.fillRect(x*8,y*8,8,8);
  g.fillStyle=k<2?'rgba(255,255,255,.07)':'rgba(0,0,0,.25)';if(k<2)g.fillRect(x*8,y*8,8,2);else g.fillRect(x*8,y*8,2,8)}});
// section lining: one line per 6 units at 45 degrees, mapped from the cut face coordinates
const hatch=tex(16,16,g=>{g.fillStyle='#0d2843';g.fillRect(0,0,16,16);g.fillStyle='#2f6194';g.fillRect(0,7,16,2)});
const std=(c,r,m,x)=>new T.MeshStandardMaterial(Object.assign({color:LC(c),roughness:r,metalness:m},x||{}));
const SURF={wrap:()=>new T.MeshPhysicalMaterial({color:LC(0xffffff),roughness:.36,metalness:.25,clearcoat:1,clearcoatRoughness:.12,map:twill}),
 alu:()=>std(0xc3ccd6,.3,1),blue:()=>std(0x2a64b0,.3,.85),dark:()=>std(0x1c222b,.34,.9),steel:()=>std(0xdfe5eb,.2,1),ti:()=>std(0x939eab,.26,1),
 ss:()=>std(0xb4bec9,.26,1),alu2:()=>std(0xa9b3be,.28,1),chrome:()=>std(0xf4f7fa,.07,1),peek:()=>std(0xcbbf9f,.55,0),black:()=>std(0x0f1317,.55,.1),white:()=>std(0xe9eef3,.45,0)};
const capS=std(0xffffff,.8,0,{map:hatch,side:T.DoubleSide}),capM=std(0x24598f,.6,0,{side:T.DoubleSide});
const edgeM=new T.LineBasicMaterial({color:LC(0x9cc0e2),transparent:true,opacity:.45,toneMapped:false});
// moving parts that turn about another axis are cut with clipping planes instead; their back faces, seen through the cut, read as the cut face
const CLIP=[new T.Plane(new T.Vector3(0,-1,0),0),new T.Plane(new T.Vector3(0,0,-1),0)],CL={clippingPlanes:CLIP,clipIntersection:true,clipShadows:true};
const capB=new T.MeshBasicMaterial(Object.assign({color:LC(0x24598f),side:T.BackSide,toneMapped:false},CL));
const HL=LC(0x0f3a66);

// ---------- geometry ----------
const pick=[],occ=[];
const reg=(m,st,o)=>{m.userData.st=st;pick.push(m);if(o!==false)occ.push(m);m.castShadow=m.receiveShadow=true;return m};
const arc=(c,r,a0,a1,n)=>{const o=[];for(let i=0;i<=n;i++){const a=a0+(a1-a0)*i/n;o.push([c+r*Math.cos(a),r*Math.sin(a)])}return o};
// a closed profile [[x, r], ...] turned about the x axis over the remaining three quarters (or over f0..f1), with both cut faces
// closed and outlined
const revolve=(prof,surf,cap,o)=>{o=o||{};const n=prof.length,F0=o.f0!==undefined?o.f0:P0,F1=o.f1!==undefined?o.f1:P1,
 seg=Math.max(6,Math.round((o.seg||48)*(F1-F0)/(P1-P0))),ut=o.ut||14,ur=o.ur||60,hd=o.hd||1;
 let A=0;for(let i=0;i<n;i++){const a=prof[i],b=prof[(i+1)%n];A+=a[0]*b[1]-b[0]*a[1]}const sg=A>0?1:-1;
 const EN=prof.map((a,i)=>{const b=prof[(i+1)%n],dx=b[0]-a[0],dr=b[1]-a[1],l=Math.hypot(dx,dr)||1;return[sg*dr/l,-sg*dx/l]});
 const sm=(e,f)=>{if(e[0]*f[0]+e[1]*f[1]<0.8)return e;const x=e[0]+f[0],y=e[1]+f[1],l=Math.hypot(x,y);return[x/l,y/l]};
 const pos=[],nor=[],uv=[],idx=[];
 for(let i=0;i<n;i++){const a=prof[i],b=prof[(i+1)%n];if(a[1]<1e-6&&b[1]<1e-6)continue;
  const e=EN[i],na=sm(e,EN[(i+n-1)%n]),nb=sm(e,EN[(i+1)%n]),q0=pos.length/3;
  for(let j=0;j<=seg;j++){const f=F0+(F1-F0)*j/seg,c=Math.cos(f),s=Math.sin(f);
   pos.push(a[0],a[1]*c,a[1]*s,b[0],b[1]*c,b[1]*s);nor.push(na[0],na[1]*c,na[1]*s,nb[0],nb[1]*c,nb[1]*s);uv.push(f*ur/ut,a[0]/ut,f*ur/ut,b[0]/ut)}
  for(let j=0;j<seg;j++){const q=q0+j*2;sg>0?idx.push(q,q+1,q+2,q+1,q+3,q+2):idx.push(q,q+2,q+1,q+1,q+2,q+3)}}
 const ns=idx.length,tri=T.ShapeUtils.triangulateShape(prof.map(p=>new T.Vector2(p[0],p[1])),[]),ep=[];
 const z9=v=>Math.abs(v)<1e-9?0:v;
 for(const[f,nn,want]of[[F1,[0,z9(-Math.sin(F1)),z9(Math.cos(F1))],1],[F0,[0,z9(Math.sin(F0)),z9(-Math.cos(F0))],-1]]){const c=z9(Math.cos(f)),s=z9(Math.sin(f)),q0=pos.length/3;
  for(const p of prof){pos.push(p[0],p[1]*c,p[1]*s);nor.push(nn[0],nn[1],nn[2]);uv.push((p[0]+hd*p[1])/6,(p[0]-hd*p[1])/6)}
  for(const t of tri){const pa=prof[t[0]],pb=prof[t[1]],pd=prof[t[2]],ar=(pb[0]-pa[0])*(pd[1]-pa[1])-(pd[0]-pa[0])*(pb[1]-pa[1]);
   (ar>0)===(want>0)?idx.push(q0+t[0],q0+t[1],q0+t[2]):idx.push(q0+t[0],q0+t[2],q0+t[1])}
  for(let i=0;i<n;i++){const a=prof[i],b=prof[(i+1)%n];if(a[1]<1e-6&&b[1]<1e-6)continue;const k=0.25;
   ep.push(a[0],a[1]*c+nn[1]*k,a[1]*s+nn[2]*k,b[0],b[1]*c+nn[1]*k,b[1]*s+nn[2]*k)}}
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('normal',new T.Float32BufferAttribute(nor,3));
 g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx);g.addGroup(0,ns,0);g.addGroup(ns,idx.length-ns,1);
 const m=new T.Mesh(g,[surf,cap]),eg=new T.BufferGeometry();eg.setAttribute('position',new T.Float32BufferAttribute(ep,3));
 m.add(new T.LineSegments(eg,o.edge||edgeM));m.userData.prof=prof;m.userData.o=o;return m};

const aN=Math.asin(17/62),bN=Math.asin(17/56),cN=Math.asin(10/54),vA=Math.asin(10/27.5);
const covs=[];let kOpen=-1,dAll=1000;
const ease=t=>t<=0?0:t>=1?1:t*t*(3-2*t);
// one line per booster, built the same into its own group; the moving parts clip against that group's two cut faces
const mkSide=i=>{const grp=new T.Group();grp.position.z=ZO[i];sc.add(grp);
const CLIP=[new T.Plane(new T.Vector3(0,-1,0),0),new T.Plane(new T.Vector3(0,0,-1),ZO[i])],CL={clippingPlanes:CLIP,clipIntersection:true,clipShadows:true};
const capB=new T.MeshBasicMaterial(Object.assign({color:LC(0x24598f),side:T.BackSide,toneMapped:false},CL));
// ---------- hardware ----------
const parts={};
const add=(name,m,st,o)=>{parts[name]=m;grp.add(m);return reg(m,st,o)};
add('wrap',revolve([...arc(62,62,PI,P0,16),...arc(228,62,P0,aN,16),...arc(228,56,bN,P0,16),...arc(62,56,P0,PI,16)],SURF.wrap(),capS,{seg:64}),'tank');
add('liner',revolve([...arc(62,56,PI,P0,16),...arc(228,56,P0,bN,16),[322,17],[322,10],...arc(228,54,cN,P0,16),...arc(62,54,P0,PI,16)],SURF.alu(),capS,{seg:64,hd:-1}),'tank');
add('body',revolve([[322,10],[326,10],[330,28],[346,28],[350,11.5],[358,11.5],[358,36],[440,36],[444,10],[446,10],[446,42],[442,46],[326,46],[322,42]],SURF.blue(),capS,{seg:56}),'reg');
add('line1',revolve([[446,10],[478,10],[478,15],[446,15]],SURF.alu(),capS,{seg:40,hd:-1}),'valve');
add('vbody',revolve([[478,10],...arc(512,27.5,PI-vA,vA,20),[546,10],[546,32],[542,36],[482,36],[478,32]],SURF.ss(),capS,{seg:56}),'valve');
add('line2',revolve([[546,10],[600,10],[600,15],[546,15]],SURF.alu(),capS,{seg:40,hd:-1}),'nozzle');
add('nozzle',revolve([[600,10],[645,RT],[651,RT],[740,EXITH],[740,15],[670,23],[600,23]],SURF.alu2(),capS,{seg:56}),'nozzle');
add('poppet',revolve([...HIN],SURF.peek(),capM,{seg:32}),'reg');
// hollow piston: stem and head in one part, carried by the seat gap
const piston=new T.Group();grp.add(piston);
{const m=revolve([[350,7],[424,7],[424,35],[412,35],[412,11.5],[350,11.5]],SURF.alu(),capM,{seg:48});piston.add(m);parts.piston=m;reg(m,'reg')}
// spring stack: a helix, cut by the clipping planes; it stretches with the gap
const spring=new T.Group();spring.position.x=359;grp.add(spring);
{class Hx extends T.Curve{getPoint(t,o){o=o||new T.Vector3();const a=t*PI*2*7.5;return o.set(t*53,23*Math.cos(a),23*Math.sin(a))}}
 const g=new T.TubeGeometry(new Hx(),720,2.6,8,false),m=new T.Mesh(g,Object.assign(SURF.steel(),CL,{side:T.DoubleSide}));
 spring.add(m);parts.spring=m;reg(m,'reg',false)}
// ball: a sphere with a full bore along x when open, turned a quarter about the stem (y) to close
const ball=new T.Group();ball.position.x=512;grp.add(ball);
{const t1=Math.acos(9/27),pts=[];for(let i=0;i<=40;i++){const t=-t1+2*t1*i/40;pts.push(new T.Vector2(27*Math.cos(t),27*Math.sin(t)))}
 const og=new T.LatheGeometry(pts,64).rotateZ(-P0),bg=new T.CylinderGeometry(9,9,2*27*Math.sin(t1),48,1,true).rotateZ(-P0);
 // the bore wall faces the axis: turn its normals and winding inward
 {const nm=bg.attributes.normal;for(let i=0;i<nm.count*3;i++)nm.array[i]*=-1;const ix=bg.index.array;for(let i=0;i<ix.length;i+=3){const t=ix[i+1];ix[i+1]=ix[i+2];ix[i+2]=t}}
 const cm=Object.assign(SURF.chrome(),CL);
 const o=new T.Mesh(og,cm),b=new T.Mesh(bg,cm);ball.add(o,b,new T.Mesh(og,capB),new T.Mesh(bg,capB));parts.ball=o;reg(o,'valve',false);reg(b,'valve',false);
 // the gas in the bore turns with the ball
 const gm=new T.MeshBasicMaterial(Object.assign({color:new T.Color(),side:T.DoubleSide,toneMapped:false},CL));
 const gb=new T.Mesh(new T.CylinderGeometry(8.7,8.7,2*27*Math.sin(t1)-0.6,32,1,false).rotateZ(-P0),gm);ball.add(gb);parts.boreGas=gb}
// stem, servo and its horn
{const m=new T.Mesh(new T.CylinderGeometry(2.6,2.6,24,24),Object.assign(SURF.steel(),CL));m.position.set(512,38,0);
 const mb=new T.Mesh(m.geometry,capB);m.add(mb);grp.add(m);parts.stem=m;reg(m,'valve',false);
 const sv=new T.Mesh(new T.BoxGeometry(44,26,30),SURF.black());sv.position.set(512,63,0);grp.add(sv);parts.servo=sv;reg(sv,'valve');
 const cp=new T.Mesh(new T.CylinderGeometry(6,6,4,32),SURF.alu());cp.position.set(512,48,0);grp.add(cp);reg(cp,'valve');
 const hz=new T.Group();hz.position.set(512,77.4,0);grp.add(hz);
 const hb=new T.Mesh(new T.CylinderGeometry(5,5,2.8,32),SURF.white()),ha=new T.Mesh(new T.BoxGeometry(5,2,30),SURF.white());ha.position.z=-8;hz.add(hb,ha);reg(hb,'valve');reg(ha,'valve');parts.horn=hz}
// ---------- covers ----------
// The removed quarter of each body, built from the same profile. They are in place when the camera is back, so the line reads as
// assembled hardware, and lift off along the open quadrant as the camera closes in; the opening follows the camera distance, so it
// runs backward when you zoom out. Bodies near the point the camera looks at open first.
const cover=(name,st,dir,R)=>{const src=parts[name],ud=src.userData,sm=src.material[0].clone(),cm=capS.clone(),em=edgeM.clone();
 const m=revolve(ud.prof,sm,cm,Object.assign({},ud.o,{f0:0,f1:P0,edge:em}));grp.add(m);m.castShadow=m.receiveShadow=true;
 m.userData={st,dir:new T.Vector3(...dir).normalize(),R,mats:[sm,cm],em,cx:0,zo:ZO[i]};
 {const b=new T.Box3().setFromObject(m);m.userData.cx=(b.min.x+b.max.x)/2}covs.push(m);return m};
cover('wrap','tank',[0,1,1],62);cover('liner','tank',[0,1,1],62);cover('body','reg',[0,1,1.1],46);cover('line1','valve',[0,0.6,1],15);
{const v=cover('vbody','valve',[0,0.45,1],36),sm=v.userData.mats[0],h=new T.Mesh(new T.CylinderGeometry(2.6,2.6,24,16,1,false,-P0,PI),parts.stem.material.clone());
 // the stem is clipped like the ball; its missing half rides with the valve-body cover
 h.material.clippingPlanes=[];h.material.clipShadows=false;h.position.set(512,38,0);h.castShadow=true;v.add(h);v.userData.mats.push(h.material)}
cover('line2','nozzle',[0,0.6,1],15);cover('nozzle','nozzle',[0,1,1],23);
const c0=covs.length-7,covBy={tank:covs[c0],reg:covs[c0+2],valve:covs[c0+4],nozzle:covs[c0+6]};
for(const m of covs.slice(c0))m.traverse(o=>{if(o.isMesh)o.userData.st=m.userData.st});
// the jet has nothing solid to pick: a hidden cylinder stands in for it
{const m=new T.Mesh(new T.CylinderGeometry(30,30,300,16).rotateZ(-P0),new T.MeshBasicMaterial({visible:false}));m.position.x=890;grp.add(m);m.userData.st='jet';pick.push(m)}
// centre line on the axis, where the two cut faces meet
{const g=new T.BufferGeometry().setFromPoints([new T.Vector3(-14,0,0),new T.Vector3(1075,0,0)]),l=new T.Line(g,new T.LineDashedMaterial({color:LC(0x93a7bb),dashSize:14,gapSize:6,transparent:true,opacity:.45,toneMapped:false}));
 l.computeLineDistances();l.position.set(0,0.3,0.3);grp.add(l)}
// thrust on the hardware, opposite to the jet
const arrow=new T.Group();arrow.position.set(736,60,0);grp.add(arrow);
const AM=new T.MeshBasicMaterial({color:LC(0x397BFF),toneMapped:false});
const shaft=new T.Mesh(new T.CylinderGeometry(1.5,1.5,1,12).rotateZ(-P0).translate(0.5,0,0),AM),head=new T.Mesh(new T.ConeGeometry(5,13,24).rotateZ(P0),AM);arrow.add(shaft,head);

// ---------- gas ----------
const VS='attribute vec4 c;varying vec4 v;void main(){v=c;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
 FS='varying vec4 v;void main(){if(v.a<0.01)discard;gl_FragColor=v;}';
const gasMat=o=>new T.ShaderMaterial(Object.assign({vertexShader:VS,fragmentShader:FS,transparent:true,side:T.DoubleSide},o));
const quads=n=>{const ix=new Uint32Array(n*6);for(let q=0;q<n;q++){const b=q*4;ix[q*6]=b;ix[q*6+1]=b+1;ix[q*6+2]=b+2;ix[q*6+3]=b;ix[q*6+4]=b+2;ix[q*6+5]=b+3}return ix};
const dyn=(nv,mat,ix,ro)=>{const g=new T.BufferGeometry(),p=new Float32Array(nv*3),c=new Float32Array(nv*4);
 g.setAttribute('position',new T.BufferAttribute(p,3).setUsage(T.DynamicDrawUsage));g.setAttribute('c',new T.BufferAttribute(c,4).setUsage(T.DynamicDrawUsage));g.setIndex(new T.BufferAttribute(ix,1));
 g.boundingSphere=new T.Sphere(new T.Vector3(530,0,0),800);const m=new T.Mesh(g,mat);m.frustumCulled=false;m.renderOrder=ro;grp.add(m);return{g,p,c}};
// tank: one cell on each cut face
const tankU={value:new T.Color()};
{const prof=[...arc(62,54,PI,P0,16),...arc(228,54,P0,cN,16),[282,10],[282,0]],tri=T.ShapeUtils.triangulateShape(prof.map(p=>new T.Vector2(p[0],p[1])),[]),pos=[],idx=[];
 for(const pl of[0,1]){const q0=pos.length/3;for(const p of prof)pl?pos.push(p[0],0,p[1]):pos.push(p[0],p[1],0);for(const t of tri)idx.push(q0+t[0],q0+t[1],q0+t[2])}
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setIndex(idx);
 const m=new T.Mesh(g,new T.ShaderMaterial({uniforms:{c:tankU},vertexShader:'void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
  fragmentShader:'uniform vec3 c;void main(){gl_FragColor=vec4(c,1.0);}',side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:1,polygonOffsetUnits:2}));grp.add(m)}
// passage and jet on the cut faces: strips across the flow, each coloured by the field at its station; inside the ball the bore carries it
const XS=[];for(let x=282;x<1060;x+=2){if(x>=486&&x+2<=538)continue;XS.push(x)}
const NQ=XS.length*4,SEC=dyn(NQ*4,gasMat({polygonOffset:true,polygonOffsetFactor:1,polygonOffsetUnits:2}),quads(NQ),1);
// the jet's own surface beyond the exit, translucent
const JX=[];for(let x=740;x<=1060;x+=4)JX.push(x);const JS=28,JC=[],JN=[];for(let j=0;j<=JS;j++){const f=P0+(P1-P0)*j/JS;JC.push(Math.cos(f));JN.push(Math.sin(f))}
const jix=[];for(let i=0;i<JX.length-1;i++)for(let j=0;j<JS;j++){const a=i*(JS+1)+j,b=a+JS+1;jix.push(a,b,a+1,a+1,b,b+1)}
// its edge is lit where the surface turns away from the camera, so the plume reads against the background whatever the field colour
const JET=dyn(JX.length*(JS+1),new T.ShaderMaterial({transparent:true,side:T.DoubleSide,depthWrite:false,
 vertexShader:'attribute vec4 c;varying vec4 v;varying float f;void main(){v=c;vec4 mv=modelViewMatrix*vec4(position,1.0);vec3 n=normalize(normalMatrix*vec3(0.0,position.y,position.z));f=1.0-abs(dot(n,normalize(-mv.xyz)));gl_Position=projectionMatrix*mv;}',
 fragmentShader:'varying vec4 v;varying float f;void main(){if(v.a<0.01)discard;float r=pow(f,2.5);gl_FragColor=vec4(mix(v.rgb,vec3(0.86,0.93,1.0),r*0.55),v.a*(0.55+1.2*r));}'}),new Uint32Array(jix),2);
// tracers: squares in the tank, streaks along the passage, laid on the cut faces just in front of the gas
const TQ=N0+MAXF,TRC=dyn(TQ*4,gasMat({depthWrite:false}),quads(TQ),3);

let lg=-1,lv=-1;
const put=(A,k,x,y,z)=>{A[k]=x;A[k+1]=y;A[k+2]=z};
const col=(C4,k,c,a)=>{for(let i=0;i<4;i++){C4[k+i*4]=c[0];C4[k+i*4+1]=c[1];C4[k+i*4+2]=c[2];C4[k+i*4+3]=a}};
// a quad from x0 to x1 between radii (ra0, ra1) and (rb0, rb1) on cut face pl (0: z = 0, upper; 1: y = 0, front), lifted by e toward the viewer
const quad=(S,q,x0,x1,ra0,ra1,rb0,rb1,pl,c,a,e)=>{const k=q*12;
 if(pl){put(S.p,k,x0,e,ra0);put(S.p,k+3,x1,e,ra1);put(S.p,k+6,x1,e,rb1);put(S.p,k+9,x0,e,rb0)}
 else{put(S.p,k,x0,ra0,e);put(S.p,k+3,x1,ra1,e);put(S.p,k+6,x1,rb1,e);put(S.p,k+9,x0,rb0,e)}col(S.c,q*16,c,a)};
const DK=[2/255,12/255,22/255],LT=[1,1,1];
const upd=(st,dts,wpp,gap,tr)=>{const{tx,ty,nT,fx,fe,nF}=tr;const F=FIELDS[field];AMB.p=PA;const amb=LUTA[band(F.t(AMB))];
 piston.position.x=gap;spring.scale.x=(53+gap)/53;ball.rotation.y=(1-st.valve)*P0;parts.horn.rotation.y=st.valve*P0;
 if(Math.abs(gap-lg)>0.03||Math.abs(st.valve-lv)>0.004){lg=gap;lv=st.valve;R.shadowMap.needsUpdate=true}
 {const c=LUTA[band(F.t(sample(100,st,so)))];tankU.value.setRGB(c[0],c[1],c[2])}
 {const c=LUTA[band(F.t(sample(512,st,so)))];parts.boreGas.material.color.setRGB(c[0],c[1],c[2]).convertSRGBToLinear()}
 let q=0;
 for(const x0 of XS){const x1=x0+2,xm=x0+1;sample(xm,st,so);const c=LUTA[band(F.t(so))],al=xm>740?Math.max(0,so.j):1,sp=xm>=SEP&&xm<=740;
  const a0=hinAt(x0),a1=hinAt(x1),f0=flowH(x0),f1=flowH(x1),w0=sp?hAt(x0):f0,w1=sp?hAt(x1):f1;
  for(let pl=0;pl<2;pl++){quad(SEC,q++,x0,x1,a0,a1,f0,f1,pl,c,al,0);quad(SEC,q++,x0,x1,f0,f1,w0,w1,pl,amb,sp?1:0,0)}}
 SEC.g.attributes.position.needsUpdate=SEC.g.attributes.c.needsUpdate=true;
 for(let i=0;i<JX.length;i++){const x=JX[i];sample(x,st,so);const h=flowH(x),c=LUTA[band(F.t(so))],a=Math.max(0,so.j)*0.42;
  for(let j=0;j<=JS;j++){const k=i*(JS+1)+j;put(JET.p,k*3,x,h*JC[j],h*JN[j]);JET.c[k*4]=c[0];JET.c[k*4+1]=c[1];JET.c[k*4+2]=c[2];JET.c[k*4+3]=a}}
 JET.g.attributes.position.needsUpdate=JET.g.attributes.c.needsUpdate=true;
 const k=st.Fb/Math.max(1,PERF.pk);arrow.visible=k>=0.08;if(arrow.visible){const L=Math.max(26,110*k);shaft.scale.x=L-12;shaft.position.x=-(L-12);head.position.x=-L+6.5}
 // tracers
 const ps=Math.max(0.8,1.7*wpp),lt=F.t(sample(100,st,so))>0.6,E=0.35;let n=0;
 for(let i=0;i<nT;i++){const y=ty[i],r=Math.abs(y);quad(TRC,n++,tx[i]-ps/2,tx[i]+ps/2,r-ps/2,r-ps/2,r+ps/2,r+ps/2,y<0?1:0,lt?DK:LT,lt?.42:.5,E)}
 for(let i=0;i<nF;i++){const x=fx[i];if(x>486&&x<538&&st.valve<0.6)continue;
  sample(x,st,so);const h=flowH(x),hi=hinAt(x),e=fe[i],r=hi+Math.abs(e)*(h-hi)*0.92,d=F.t(so)>0.6,a=(x>740?Math.max(0,so.j):1)*clamp(so.u/90,0.28,1)*(d?.8:.85);
  if(a<=0.01)continue;const len=clamp(so.u*KU*dts,ps,70);quad(TRC,n++,x-len,x,r-ps/2,r-ps/2,r+ps/2,r+ps/2,e<0?1:0,d?DK:LT,a,E)}
 TRC.g.setDrawRange(0,n*6);TRC.g.attributes.position.needsUpdate=TRC.g.attributes.c.needsUpdate=true};
grp.traverse(o=>{o.userData.sd=i});
return{upd,covBy}};
const SIDES=[mkSide(0),mkSide(1)];
covAt=s=>{const c=SIDES[side].covBy[s];return c?c.position:null};


// k: 0 assembled, 1 fully open
const setOpen=k=>{const tx=ctl.target.x,tz=ctl.target.z;let ch=Math.abs(k-kOpen)>1e-4;kOpen=openK=k;
 for(const m of covs){const u=m.userData,dl=0.28*clamp(Math.hypot(u.cx-tx,1.3*(u.zo-tz))/520,0,1),ki=clamp((k-dl)/0.72,0,1),e=ease(ki),
   op=1-ease((ki-0.42)/0.5),pos=u.dir.clone().multiplyScalar(e*(34+1.5*u.R));
  if(m.position.distanceToSquared(pos)>1e-4){m.position.copy(pos);ch=true}
  m.visible=op>0.004;const tr=op<0.999;
  for(const mt of u.mats){if(mt.transparent!==tr){mt.transparent=tr;mt.needsUpdate=true}mt.opacity=op}
  u.em.opacity=0.45*op;m.castShadow=op>0.5}
 if(ch)R.shadowMap.needsUpdate=true};
const camK=()=>{const d=cam.position.distanceTo(ctl.target);return 1-ease((d-dAll*0.5)/(dAll*0.42))};
// ---------- camera ----------
// each view: the box that must fit on screen and the direction the camera looks from (dp: on a tall, narrow view, where a
// side view of the whole line would leave it a thin strip). The distance is found by keeping every corner of the box in frame.
const VIEWS={all:{b:[[0,1000],[-62,80],[-62-ZS,62]],d:[-0.2,0.5,1],dp:[-0.78,0.55,0.62]},tank:{b:[[0,330],[-62,62],[-62,62]],d:[-0.34,0.46,1]},
 reg:{b:[[306,462],[-46,56],[-46,46]],d:[-0.3,0.5,1]},valve:{b:[[446,590],[-36,80],[-36,36]],d:[-0.26,0.62,1]},
 nozzle:{b:[[578,752],[-24,30],[-24,24]],d:[-0.3,0.46,1]},jet:{b:[[690,1060],[-45,66],[-45,45]],d:[-0.2,0.5,1],dp:[-0.7,0.5,0.7]}};
const fc=new T.PerspectiveCamera(),cv3=new T.Vector3();
const fit=s=>{const V=VIEWS[s],zo=s==='all'?0:ZO[side],B=V.b.map((r,j)=>j===2?[r[0]+zo,r[1]+zo]:r),tg=new T.Vector3((B[0][0]+B[0][1])/2,(B[1][0]+B[1][1])/2,(B[2][0]+B[2][1])/2),dir=new T.Vector3(...(cam.aspect<1.3&&V.dp?V.dp:V.d)).normalize();
 fc.fov=cam.fov;fc.aspect=cam.aspect;fc.near=1;fc.far=20000;fc.updateProjectionMatrix();
 let lo=20,hi=8000;
 for(let i=0;i<26;i++){const d=(lo+hi)/2;fc.position.copy(tg).addScaledVector(dir,d);fc.lookAt(tg);fc.updateMatrixWorld();let ok=true;
  for(let k=0;k<8&&ok;k++){cv3.set(B[0][k&1],B[1][(k>>1)&1],B[2][(k>>2)&1]).project(fc);if(cv3.z>1||Math.abs(cv3.x)>0.86||Math.abs(cv3.y)>0.72)ok=false}
  ok?hi=d:lo=d}
 return{tg,off:dir.multiplyScalar(hi)}};
goTo=(s,now)=>{const f=fit(s);userMoved=false;
 if(now||reduce){ctl.target.copy(f.tg);cam.position.copy(f.tg).add(f.off);fly=null;ctl.update();return}
 fly={tg0:ctl.target.clone(),off0:cam.position.clone().sub(ctl.target),tg1:f.tg,off1:f.off,u:0}};
const D0=new T.Vector3(),D1=new T.Vector3();
const flyStep=wdt=>{if(!fly)return;fly.u=Math.min(1,fly.u+wdt/0.9);const u=fly.u,e=u<.5?4*u*u*u:1-Math.pow(-2*u+2,3)/2;
 ctl.target.lerpVectors(fly.tg0,fly.tg1,e);const l0=fly.off0.length(),l1=fly.off1.length();
 D0.copy(fly.off0).normalize();D1.copy(fly.off1).normalize();D0.lerp(D1,e).normalize();cam.position.copy(ctl.target).addScaledVector(D0,l0*Math.pow(l1/l0,e));if(u>=1)fly=null};
let asp=0;const covM=[];for(const m of covs)m.traverse(o=>{if(o.isMesh)covM.push(o)});
const pickC=pick.concat(covM),occC=occ.concat(covM);
// each(i, u) sets up booster i's gas state and calls u(st, dts, gap, tracers) to redraw it
render3=(wdt,each)=>{flyStep(wdt);ctl.update();if(cam.aspect!==asp){asp=cam.aspect;dAll=fit('all').off.length()}setOpen(camK());const wpp=2*cam.position.distanceTo(ctl.target)*Math.tan(cam.fov*PI/360)/Math.max(1,HV);
 for(let i=0;i<2;i++)each(i,(st,dts,gp,tr)=>SIDES[i].upd(st,dts,wpp,gp,tr));R.render(sc,cam)};
R.compile&&R.compile(sc,cam);

// ---------- picking: hover lights up a component, a click frames it ----------
const ray=new T.Raycaster(),mv=new T.Vector2(),pv=new T.Vector3();
const pickAt=(x,y)=>{mv.set(x/W*2-1,-(y/HV)*2+1);ray.setFromCamera(mv,cam);const h=ray.intersectObjects(kOpen<0.6?pickC:pick,false);return h.length?h[0].object.userData:null};
let mouse=null,down=null,mouseMoved=false;
b3.addEventListener('pointermove',e=>{const r=b3.getBoundingClientRect();mouse=[e.clientX-r.left,e.clientY-r.top];mouseMoved=true});
b3.addEventListener('pointerleave',()=>{mouse=null;mouseMoved=true});
b3.addEventListener('pointerdown',e=>{down=[e.clientX,e.clientY]});
b3.addEventListener('pointerup',e=>{if(!down)return;const m=Math.hypot(e.clientX-down[0],e.clientY-down[1]);down=null;if(m>5)return;
 const r=b3.getBoundingClientRect(),u=pickAt(e.clientX-r.left,e.clientY-r.top);if(u){if(u.sd!==side)onPickSide(u.sd);setStage(u.st);goTo(u.st)}});
const setHL=u=>{for(const m of pickC){const mt=Array.isArray(m.material)?m.material[0]:m.material;if(mt.emissive)mt.emissive.copy(u&&m.userData.st===u.st&&m.userData.sd===u.sd?HL:BLACK)}};
const BLACK=new T.Color(0);
hover=()=>{if(!mouseMoved||down)return;mouseMoved=false;const u=mouse?pickAt(mouse[0],mouse[1]):null,k=u?u.st+u.sd:null;if(k===hoverSt)return;hoverSt=k;setHL(u);b3.style.cursor=u?'pointer':''};
proj=(x,y,z)=>{pv.set(x,y,z).project(cam);if(pv.z>1)return null;return[(pv.x+1)/2*W,(1-pv.y)/2*HV]};
// a note whose point is hidden behind hardware from this camera is drawn faint
const oc=new T.Vector3(),od=new T.Vector3();
occluded=(x,y,z)=>{oc.copy(cam.position);od.set(x,y,z).sub(oc);const d=od.length();od.normalize();ray.set(oc,od);ray.far=d-4;const h=ray.intersectObjects(kOpen<0.6?occC:occ,false);ray.far=Infinity;return h.length>0};
}

// ---------- controls ----------
// the valve can be opened and closed at any moment, from any view; Refill puts a full charge back in the tank
const fireB=el('bfire'),fireR=el('bfireR'),refB=el('bref'),VB=[fireB,fireR];
const setBtn=()=>{VB.forEach((b,i)=>{const L=SD[i].LS,t=(L.fired?'Close ':'Open ')+(i?'right':'left');if(b.textContent!==t)b.textContent=t;b.setAttribute('aria-pressed',L.fired)});
 const full=SD.every(d=>d.LS.imp===0&&d.LS.valve===0);if(refB.disabled!==full)refB.disabled=full};
const refill=()=>{resetLS();gap=0;fill();setBtn()};
const toggleOf=i=>{SD[i].LS.fired=!SD[i].LS.fired;setBtn()},toggle=()=>toggleOf(side);
fireB.addEventListener('click',()=>toggleOf(0));fireR.addEventListener('click',()=>toggleOf(1));refB.addEventListener('click',refill);
// which booster the cutaway shows; the other keeps running
// which booster the labels, values and charts follow; both are drawn and both run. A component view follows to the other line
const pickSide=i=>{if(i===side)return;show(i);qa('[data-sd]').forEach(q=>q.setAttribute('aria-pressed',+q.dataset.sd===i))};
onPickSide=pickSide;
qa('[data-sd]').forEach(b=>b.addEventListener('click',()=>{const i=+b.dataset.sd;if(i===side)return;pickSide(i);if(stage!=='all')goTo(stage)}));
// V works the valve from the keyboard while the Propulsion page is open
document.addEventListener('keydown',e=>{if(window.DART_TAB!=='booster'||e.repeat||e.ctrlKey||e.metaKey||e.altKey)return;const t=e.target&&e.target.tagName;
 if(t==='INPUT'||t==='TEXTAREA'||t==='SELECT')return;if(e.key==='v'||e.key==='V'){e.preventDefault();toggle()}else if(e.key==='l'||e.key==='L'){e.preventDefault();toggleOf(0)}else if(e.key==='r'||e.key==='R'){e.preventDefault();toggleOf(1)}});
const setStage=s=>{stage=s;qa('[data-st]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.st===s));qa('#bcap [data-c]').forEach(d=>d.hidden=d.dataset.c!==s)};
// a view button frames its component, and frames it again if pressed again
qa('[data-st]').forEach(b=>b.addEventListener('click',()=>{setStage(b.dataset.st);goTo(b.dataset.st)}));
qa('[data-fd]').forEach(b=>b.addEventListener('click',()=>{field=b.dataset.fd;qa('[data-fd]').forEach(q=>q.setAttribute('aria-pressed',q===b))}));

// ---------- design values: tank fill pressure, regulator set pressure, throat diameter ----------
const PIN={tankBar:el('p-tank'),regBar:el('p-reg'),throatMm:el('p-thr')},PDEC={tankBar:0,regBar:0,throatMm:2},baseB=el('p-base');
const showParams=()=>{let same=true;for(const k in PIN){PIN[k].value=P[k];el('o-'+k).textContent=num(P[k],PDEC[k]);if(Math.abs(P[k]-Ph.BASE[k])>1e-9)same=false}baseB.disabled=same};
const applyParams=o=>{Ph.set(o);build();refill();showParams();perf();window.dispatchEvent(new Event('dart-params'))};
for(const k in PIN)PIN[k].addEventListener('input',()=>applyParams({[k]:+PIN[k].value}));
baseB.addEventListener('click',()=>applyParams(Ph.BASE));

// ---------- sizes: the 3D view on top, the field along the flow path in a band beneath it ----------
let W=0,Hh=0,HV=0,PH=0,dpr=1;
const size=()=>{const w=bv.clientWidth,h=bv.clientHeight,d=Math.min(devicePixelRatio||1,2);if(w===W&&h===Hh&&d===dpr)return false;
 W=w;Hh=h;dpr=d;cv.width=Math.round(W*dpr);cv.height=Math.round(Hh*dpr);PH=Math.round(clamp(Hh*0.24,72,132));HV=Hh-PH;
 if(R&&W>0){R.setPixelRatio(dpr);R.setSize(W,HV,false);b3.style.height=HV+'px';cam.aspect=W/HV;cam.updateProjectionMatrix()}return W>0};

// ---------- labels (screen space, over the 3D view) ----------
// a plate with a leader to a point on the hardware: first line is the part, the rest are live values. Plates keep clear of each other;
// a point hidden behind hardware from the current camera gets a faint plate
const rbx=(x,y,w,h,r)=>{cx.beginPath();cx.moveTo(x+r,y);cx.arcTo(x+w,y,x+w,y+h,r);cx.arcTo(x+w,y+h,x,y+h,r);cx.arcTo(x,y+h,x,y,r);cx.arcTo(x,y,x+w,y,r);cx.closePath()};
let NOTES=[],occT=0;const OCC=new Map();
// lines[0] is the part, fn what it does (drawn quieter), the rest are live values
// points are given in the shown line's own frame; its offset across the view is added here
const note=(p,lines,dx,dy,col,fn)=>NOTES.push({p:[p[0],p[1],p[2]+ZO[side]],lines,dx,dy,col,fn:W<520?null:fn});
const drawNotes=reserved=>{const boxes=reserved.slice(),chk=occT===0;cx.textBaseline='middle';
 for(const n of NOTES){const a=proj(n.p[0],n.p[1],n.p[2]);if(!a||a[0]<-60||a[0]>W+60||a[1]<-60||a[1]>HV+60)continue;
  const t0=n.lines[0].charAt(0)+n.lines[0].slice(1).toLowerCase(),rows=n.fn?[t0,n.fn,...n.lines.slice(1)]:[t0,...n.lines.slice(1)];
  let tw=0;rows.forEach((l,i)=>{cx.font=(n.fn&&i===1?'400 ':'500 ')+'11px '+MONO;tw=Math.max(tw,cx.measureText(l).width)});
  const bw=Math.ceil(tw)+14,bh=rows.length*14+8;
  let lx=clamp(a[0]+n.dx-bw/2,6,W-bw-6),ly=clamp(a[1]+n.dy-(n.dy<0?bh:0),6,HV-bh-6);
  for(let k=0;k<12;k++){const o=boxes.find(b=>lx<b.x+b.w+6&&lx+bw+6>b.x&&ly<b.y+b.h+5&&ly+bh+5>b.y);if(!o)break;
   const ny=n.dy<0?o.y-bh-5:o.y+o.h+5;if(ny>=6&&ny<=HV-bh-6)ly=ny;else lx=clamp(a[0]>o.x+o.w/2?o.x+o.w+8:o.x-bw-8,6,W-bw-6)}
  boxes.push({x:lx,y:ly,w:bw,h:bh});
  const key=n.lines[0];if(chk||!OCC.has(key))OCC.set(key,occluded(n.p[0],n.p[1],n.p[2]));
  const ex=clamp(a[0],lx,lx+bw),ey=a[1]<ly?ly:a[1]>ly+bh?ly+bh:a[1];
  cx.globalAlpha=OCC.get(key)?0.4:1;cx.strokeStyle='rgba(147,167,187,.7)';cx.lineWidth=1;cx.beginPath();cx.moveTo(a[0],a[1]);cx.lineTo(ex,ey);cx.stroke();
  cx.fillStyle=C.ink;cx.fillRect(a[0]-1.5,a[1]-1.5,3,3);cx.fillStyle='rgba(2,12,22,.66)';rbx(lx,ly,bw,bh,5);cx.fill();
  rows.forEach((l,i)=>{const f=n.fn&&i===1;cx.font=(f?'400 ':'500 ')+'11px '+MONO;cx.fillStyle=i===0?(n.col||C.mut):f?C.dim:C.ink;cx.fillText(l,lx+7,ly+11+i*14)})}
 cx.globalAlpha=1};
// a point on the outside of a body, on the side of the removed quarter that faces the default camera
const sp=(x,r,s)=>{const o=covAt(s);return o?[x+o.x,r*0.45+o.y,r*0.89+o.z]:[x,r*0.45,r*0.89]};
const annotate=st=>{NOTES=[];const bar=st.Pt/1e5,pc=st.Pc/1e5,tC=st.Tt-273.15,on=st.md>0,small=W<720,shut=openK<0.5;
 const th=sample(648,st,{}),ex=sample(740,st,{}),vt=st.valve>=1?'open':st.valve>0?num(st.valve*100)+' % open':'closed',gp=gap<0.15?'closed':num(gap/7*100)+' %';
 const k=st.Fb/Math.max(1,PERF.pk),L=Math.max(26,110*k),thr=k>=0.08;
 if(stage==='all'){
  // the other line: one plate with its state; select it to make it the shown one
  {const o=1-side,so2=SD[o].LS,v2=so2.valve>=1?'open':so2.valve>0?num(so2.valve*100)+' % open':'closed';
   NOTES.push({p:[150,62,ZO[o]],lines:[(o?'RIGHT':'LEFT')+' BOOSTER','p  '+num(so2.Pt/1e5,1)+' bar','valve '+v2,'F  '+num(so2.Fb,1)+' N'],dx:-40,dy:-26,col:so2.valve>0?C.blue:null,fn:W<520?null:'select to follow it'})}
  if(small){note(shut?sp(150,62,'tank'):[150,59,0],['TANK'],0,-14);note(shut?sp(386,46,'reg'):[386,44,0],['REGULATOR'],0,-14);note(shut?sp(512,36,'valve'):[512,18,0],['VALVE',vt],0,40);
   note(shut?sp(648,21,'nozzle'):[648,0,6],['NOZZLE'],0,26);if(thr)note([736-L/2,60,0],['THRUST'],0,-12,C.blue);return}
  note(shut?sp(150,62,'tank'):[150,59,0],['AIR TANK','p  '+num(bar,1)+' bar','T  '+num(tC)+' °C','m  '+num(st.m*1000)+' g'],0,-22,null,'stores the charge');
  note(shut?sp(386,46,'reg'):[386,44,0],['REGULATOR','p  '+num(pc,1)+' bar','gap '+gp],-10,-22,null,'holds the set pressure');
  if(!shut)note([462,15,0],['FEED LINE'],-6,-40,null,'regulated air to the valve');
  note([526,76,8],['VALVE SERVO'],40,-16,null,'turns the ball 90°');
  note(shut?sp(512,36,'valve'):[512,18,0],['BALL VALVE',vt],-20,70,st.valve>0?C.blue:null,'starts and stops the flow');
  note(shut?sp(648,21,'nozzle'):[648,0,6],['NOZZLE THROAT','M  '+num(th.M,2),'p  '+num(th.p/1e5,1)+' bar','ṁ  '+num(st.md*1000)+' g/s'],-20,56,null,'chokes the flow');
  note(shut?sp(735,15.5,'nozzle'):[740,0,13],['NOZZLE EXIT','M  '+num(ex.M,2),'p  '+num(ex.p/1e5,2)+' bar','T  '+num(ex.T-273.15)+' °C','u  '+num(ex.u)+' m/s'],90,44,null,'expands it to ambient');
  if(thr)note([736-L/2,60,0],['THRUST','F  '+num(st.Fb,1)+' N'],0,-18,C.blue)}
 else if(stage==='tank'){
  note([150,24,0],['AIR  '+num(P.tankL,1)+' L','p  '+num(bar,1)+' bar','T  '+num(tC)+' °C','m  '+num(st.m*1000)+' g','ρ  '+num(st.m/(P.tankL/1000))+' kg/m³'],-30,-86,null,'the stored charge');
  note([110,-29.7,54.4],['CARBON WRAP'],-40,40,null,'carries the pressure load');note([215,55,0],['ALUMINIUM LINER'],60,-40,null,'gas-tight inner shell');
  note([306,13.5,0],['NECK','ṁ  '+num(st.md*1000)+' g/s'],20,70,null,'tank outlet')}
 else if(stage==='reg'){
  note([341,7.5,0],['POPPET SEAT','p in  '+num(bar,1)+' bar'],-50,-50,null,'throttles tank pressure');note([380,9.2,0],['PISTON, HOLLOW'],10,-74,null,'senses the outlet pressure');
  note([395,0,23],['SPRING STACK'],20,58,null,'sets the regulated pressure');note([432,22,0],['OUTLET','p  '+num(pc,1)+' bar'],40,-50,null,'to the valve');
  note([350+gap/2,0,8],['SEAT GAP',gp],-70,64,C.blue,'opens as the tank falls');note([430,-22,40.4],['REGULATOR BODY'],30,40,null,'houses the piston')}
 else if(stage==='valve'){
  note([512,18,0],['BALL','bore '+vt],0,80,C.blue,'full bore when open');note([512,40,0],['STEM'],-70,-6,null,'carries the servo torque');
  note([530,70,15],['SERVO','90° in '+num(P.valveS,2)+' s'],70,-24,null,'turns the stem');note([484,0,10],['INLET','p  '+num(pc,1)+' bar'],-60,48,null,'regulated air');
  note([538,-17.2,31.6],['VALVE BODY'],60,40,null,'seats round the ball')}
 else if(stage==='nozzle'){
  note([620,8.5,0],['CONVERGING'],-10,-46,null,'speeds the flow to Mach 1');
  note([648,0,5.5],['THROAT  Ø '+num(P.throatMm,2)+' mm','M  '+num(th.M,2),'p  '+num(th.p/1e5,1)+' bar','u  '+num(th.u)+' m/s'],-30,52,C.blue,'chokes the flow, sets ṁ');
  note([700,9,0],['DIVERGING','ε  '+num(EPS,2)],10,-52,null,'expands it supersonic');
  if(SEP<=740)note([SEP,HSEP,0],['SEPARATION','p = ambient'],-40,-34,null,'flow leaves the wall');
  note([738,0,11],['EXIT  Ø '+num(P.throatMm*Math.sqrt(EPS),2)+' mm','M  '+num(ex.M,2),'p  '+num(ex.p/1e5,2)+' bar','T  '+num(ex.T-273.15)+' °C'],small?0:70,52);
  note([575,15,0],['FEED LINE'],-40,-40,null,'valve to nozzle')}
 else if(stage==='jet'){
  const pe=ex.p/1e5;note([900,0,22],['JET','u  '+num(ex.u)+' m/s','T  '+num(ex.T-273.15)+' °C','F  '+num(st.Fb,1)+' N',!on?'no flow':SEP<=740?'separated in the cone':pe>1.1?'under-expanded':'matched to ambient'],0,48,null,'momentum out = thrust');
  note([740,11.6,0],['EXIT','M  '+num(ex.M,2),'p  '+num(pe,2)+' bar'],30,-40);
  if(thr)note([736-L/2,60,0],['THRUST','F  '+num(st.Fb,1)+' N'],-30,-18,C.blue)}};
// colour scale, time and state; returns the areas the labels must keep clear of
const legend=st=>{const F=FIELDS[field],bw=W<720?120:168,x0=W-bw-14,y0=12;cx.font='500 11px '+MONO;cx.textBaseline='alphabetic';
 cx.fillStyle=C.mut;cx.fillText(F.name+(F.unit?', '+F.unit:''),x0,y0+7);
 for(let i=0;i<NB;i++){cx.fillStyle=LUT[i];cx.fillRect(x0+bw*i/NB,y0+13,bw/NB+0.6,7)}
 cx.fillStyle=C.mut;cx.font='10px '+MONO;F.ticks.forEach((v,i)=>{const qx=x0+bw*F.tk(v);cx.fillRect(qx-.5,y0+20,1,3);if(bw<150&&i%2)return;const s=num(v),w=cx.measureText(s).width;cx.fillText(s,clamp(qx-w/2,x0,x0+bw-w),y0+33)});
 cx.font='500 11px '+MONO;cx.fillStyle=C.ink;cx.fillText('t  '+num(tL,2)+' s',14,y0+7);
 const vs=(side?'Right':'Left')+'  ·  '+(LS.fired&&LS.valve<1?'valve opening':!LS.fired&&LS.valve>0?'valve closing':st.md>0?'flowing  ·  1/5 speed':LS.fired?'tank empty':'valve closed');
 cx.fillStyle=st.md>0||LS.valve>0?C.blue:C.dim;cx.fillText(vs,14,y0+22);
 cx.fillStyle=C.dim;cx.fillText(openK<0.02?'Assembled  ·  zoom in to open':'Cutaway  '+num(openK*100)+' %',14,y0+37);
 return[{x:x0-6,y:4,w:bw+14,h:42},{x:8,y:4,w:210,h:48}]};
// the field along the flow path, nose of the tank on the left to the end of the jet on the right; the band of the selected component is lit
const STN=[[282,'tank outlet'],[347,'seat'],[512,'valve'],[648,'throat'],[740,'exit']];
const RANGE={tank:[0,290],reg:[322,446],valve:[446,600],nozzle:[600,740],jet:[740,1060]};
const XD=wx=>44+(W-56)*wx/1060,WD=sx=>(sx-44)/(W-56)*1060;
const distribution=st=>{const F=FIELDS[field],y0=HV+24,y1=Hh-(W>=720?18:8),h=y1-y0;
 cx.fillStyle=C.dark;cx.fillRect(0,HV,W,Hh-HV);cx.fillStyle=C.line;cx.fillRect(0,HV,W,1);if(h<20)return;
 const rg=RANGE[stage];if(rg){cx.fillStyle='rgba(61,149,255,.08)';cx.fillRect(XD(rg[0]),HV+1,XD(rg[1])-XD(rg[0]),Hh-HV-1)}
 cx.font='10px '+MONO;cx.textBaseline='middle';cx.lineWidth=1;
 const Y=t=>y1-h*clamp(t,0,1);
 for(const v of F.ticks){const y=Math.round(Y(F.tk(v)))+.5;cx.strokeStyle='rgba(31,70,103,.55)';cx.beginPath();cx.moveTo(40,y);cx.lineTo(W,y);cx.stroke();cx.fillStyle=C.dim;const s=num(v);cx.fillText(s,36-cx.measureText(s).width,y)}
 cx.textBaseline='alphabetic';
 for(const[wx,name]of STN){const sx=Math.round(XD(wx))+.5;cx.strokeStyle='rgba(147,167,187,.3)';cx.setLineDash([2,3]);cx.beginPath();cx.moveTo(sx,HV+18);cx.lineTo(sx,y1);cx.stroke();cx.setLineDash([]);
  if(W>=720){cx.fillStyle=C.dim;const w=cx.measureText(name).width;cx.fillText(name,clamp(sx-w/2,44,W-w-4),Hh-5)}}
 cx.strokeStyle=C.ink;cx.lineWidth=1.5;cx.lineJoin='round';cx.beginPath();let pen=false;
 for(let sx=44;sx<=W-12;sx+=2){const wx=WD(sx);if(wx<8){pen=false;continue}sample(wx,st,so);if(wx>740&&so.j<=0){pen=false;continue}
  const y=Y(F.t(so));pen?cx.lineTo(sx,y):cx.moveTo(sx,y);pen=true}
 cx.stroke();
 cx.fillStyle=C.mut;cx.font='500 10px '+MONO;cx.fillText((F.name+' along the flow path'+(F.unit?', '+F.unit:'')+(field==='p'?' (log scale)':'')),12,HV+15)};

// ---------- time histories ----------
const nice=v=>{const e=Math.pow(10,Math.floor(Math.log10(v))),m=v/e;return[1,1.5,2,2.5,3,4,5,6,8,10].find(c=>m<=c)*e};
const charts=[[el('g1'),[['Pt',1e-5,C.ink],['Pc',1e-5,C.blue]],()=>[0,nice(P.tankBar*1.02)],4],[el('g2'),[['Fb',1,C.ink]],()=>[0,nice(PERF.pk*1.05)],4],[el('g3'),[['Tt',1,C.ink,-273.15],['Tc',1,C.blue,-273.15]],()=>[-200,50],5]];
const drawCharts=()=>{for(const[c,series,rng,nt]of charts){const w=c.clientWidth,h=c.clientHeight;if(!w)continue;
 if(c.width!==Math.round(w*dpr)||c.height!==Math.round(h*dpr)){c.width=Math.round(w*dpr);c.height=Math.round(h*dpr)}
 const g=c.getContext('2d');g.setTransform(dpr,0,0,dpr,0,0);g.clearRect(0,0,w,h);g.font='10px '+MONO;g.textBaseline='middle';
 const TX=Math.max(TEND,tL),[y0,y1]=rng(),L=38,B=18,T=8,R=10,X=t=>L+(w-L-R)*Math.max(0,t)/TX,Y=v=>T+(h-T-B)*(1-(v-y0)/(y1-y0));
 g.lineWidth=1;
 for(let i=0;i<=nt;i++){const v=y0+(y1-y0)*i/nt,y=Math.round(Y(v))+.5;g.strokeStyle=i?'rgba(255,255,255,.07)':'rgba(255,255,255,.13)';g.beginPath();g.moveTo(L,y);g.lineTo(w-R,y);g.stroke();g.fillStyle='#7C8CA3';const s=num(v);g.fillText(s,L-6-g.measureText(s).width,y)}
 g.textBaseline='alphabetic';const ts=TX>12?4:TX>6?2:1;for(let t=0;t<=TX;t+=ts){const x=Math.round(X(t))+.5;g.fillStyle='rgba(255,255,255,.13)';g.fillRect(x-.5,h-B,1,4);g.fillStyle='#7C8CA3';g.fillText(t+' s',x-8,h-3)}
 // the uninterrupted blow-down as a faint dashed reference, the run so far solid on top
 for(const[key,mul,col,off]of series){g.strokeStyle=col;g.globalAlpha=.32;g.setLineDash([3,3]);g.lineWidth=1;g.beginPath();let pen=false;
  for(let i=0;i<H.length;i+=2){const p=H[i];if(p.t<0)continue;const y=Y(p[key]*mul+(off||0));pen?g.lineTo(X(p.t),y):g.moveTo(X(p.t),y);pen=true}g.stroke();
  g.globalAlpha=1;g.setLineDash([]);g.lineWidth=1.5;g.lineJoin='round';g.beginPath();pen=false;const sk=Math.max(1,Math.floor(LH.length/600));
  for(let i=0;i<LH.length;i+=sk){const p=LH[i];const y=Y(p[key]*mul+(off||0));pen?g.lineTo(X(p.t),y):g.moveTo(X(p.t),y);pen=true}
  if(pen){const st=snap();g.lineTo(X(st.t),Y(st[key]*mul+(off||0)))}g.stroke()}
 // cursor at the current time, with the value of each series
 const st=snap(),xc=Math.round(X(tL))+.5;g.strokeStyle='rgba(241,245,249,.55)';g.lineWidth=1;g.beginPath();g.moveTo(xc,T);g.lineTo(xc,h-B);g.stroke();
 for(const[key,mul,col,off]of series){const y=Y(st[key]*mul+(off||0));g.fillStyle=C.dark;g.fillRect(xc-3.5,y-3.5,7,7);g.strokeStyle=col;g.strokeRect(xc-3,y-3,6,6)}}};

// ---------- tables beside the view ----------
const text=(id,v)=>{const e=el(id);if(e&&e.textContent!==v)e.textContent=v};
const perf=()=>{text('k-pk',num(PERF.pk,1));text('k-treg',num(PERF.treg,2));text('k-tb',num(PERF.tb,2));text('k-imp',num(PERF.imp,1));
 text('k-isp',num(PERF.imp/(PERF.m0*9.81),1));text('k-m0',num(PERF.m0*1000));text('k-v0',num(V0*3.6));text('k-vp',num(PERF.vp*3.6));text('k-dv','+'+num((PERF.vp-V0)*3.6));
 text('c-eps',num(EPS,2));text('c-imp',num(PERF.imp)+' N·s');text('c-vs',num(P.valveS,2)+' s');text('c-reg',num(P.regBar)+' bar')};
const readouts=st=>{const bar=st.Pt/1e5,pc=st.Pc/1e5,on=st.md>0,ex=sample(740,st,{});
 text('d0',num(tL,2));text('d1',num(bar,1));text('d2',num(st.m*1000));text('d2b',num(st.Tt-273.15));text('d2c',num((st.Tw==null?st.Tt:st.Tw)-273.15,1));text('d3',num(pc,1));text('d3t',num((st.Tc==null?st.Tt:st.Tc)-273.15));text('d3n',num((st.Pn||0)/1e5,1));
 text('d4',num(st.md*1000,1));text('d5',num(st.ve));text('d6',num(st.Fb,1));text('d6b',num(st.imp,1));
 text('c-tt',num(st.Tt-273.15)+' °C');text('c-tw',num((st.Tw==null?st.Tt:st.Tw)-273.15,1)+' °C');text('c-jt',num(st.Tt-(st.Tc==null?st.Tt:st.Tc))+' °C');text('c-dp',num(on?(st.Pc-st.Pn)/1e5:0,1)+' bar');text('c-gap',gap<0.15?'closed':num(gap/7*100)+' % open');
 text('c-md',num((on?st.md:MD0)*1000)+' g/s');text('c-p0',num(on&&st.Pn?st.Pn/1e5:pc,1));text('c-pe',num(ex.p/1e5,2));text('c-me',num(ex.M,2));text('c-te',num(ex.T-273.15)+' °C');
 text('c-f',num(st.md,3)+' kg/s × '+num(st.ve)+' m/s = '+num(st.Fb,1)+' N')};

// ---------- one frame ----------
let last=performance.now(),frm=0;
const loop=now=>{requestAnimationFrame(loop);
 const wdt=Math.min(0.05,(now-last)/1000);last=now;
 if(window.DART_TAB!=='booster')return;const rs=size();if(!W)return;
 if(R&&rs&&!userMoved)goTo(stage,true);
 flowing=stepLS(wdt*speed);setBtn();
 const sts=[snapOf(SD[0]),snapOf(SD[1])],dtsA=SD.map(d=>d.flow?wdt*speed:0);
 for(let i=0;i<2;i++){setSep(sts[i]);advance(SD[i],sts[i],dtsA[i],wdt,TR[i])}
 gap=SD[side].gap;const st=sts[side],dts=dtsA[side];
 if(R){hover();render3(wdt,(i,u)=>{setSep(sts[i]);u(sts[i],dtsA[i],SD[i].gap,TR[i])})}
 setSep(st);
 cx.setTransform(dpr,0,0,dpr,0,0);cx.clearRect(0,0,W,Hh);
 const res=legend(st);if(R){annotate(st);occT=(occT+1)%8;drawNotes(res)}
 distribution(st);
 if(frm++%3===0){readouts(st);drawCharts()}
};
// one booster's regulator, tank points and passage tracers for this frame
const advance=(d,st,dts,wdt,tr)=>{const L=d.LS,{tx,ty,tvx,tvy,fx,fe}=tr;
 // regulator opening: closed against the seat until there is flow, then wider as tank pressure falls toward the set pressure
 const gT=st.md>0?7*st.valve*Math.min(1,P.regBar*1e5/st.Pt):0;d.gap+=(gT-d.gap)*Math.min(1,wdt*10);
 // tank points: keep their number in step with the air mass, with a slow drift toward the outlet while air is leaving
 let nT=tr.nT,nF=tr.nF;
 const target=Math.round(N0*st.m/PERF.m0);
 if(nT>target){let need=nT-target;
  for(let i=nT-1;i>=0&&need>0;i--){const dx=tx[i]-282,dy=ty[i];if(dx*dx+dy*dy<260){nT--;tx[i]=tx[nT];ty[i]=ty[nT];tvx[i]=tvx[nT];tvy[i]=tvy[nT];need--}}
  while(need>0&&nT>0){const i=(Math.random()*nT)|0;nT--;tx[i]=tx[nT];ty[i]=ty[nT];tvx[i]=tvx[nT];tvy[i]=tvy[nT];need--}}
 else{tr.nT=nT;while(tr.nT<target)addTank(tr);nT=tr.nT}
 const nu=Math.max(nT,1)/ATANK,Fq=N0*st.md/PERF.m0,vth=(reduce?1:5)*Math.sqrt(st.Tt/293)*wdt;
 for(let i=0;i<nT;i++){let x=tx[i]+tvx[i]*vth,y=ty[i]+tvy[i]*vth;
  if(dts>0&&Fq>0){const dx=282-x,dy=-y,r=Math.max(12,Math.hypot(dx,dy)),v=0.35*Math.min(600,Fq/(nu*Math.PI*r))*dts/r;x+=dx*v;y+=dy*v}
  if(!inTank(x,y)){const a=Math.random()*6.283;tvx[i]=Math.cos(a);tvy[i]=Math.sin(a);x=tx[i];y=ty[i]}
  tx[i]=x;ty[i]=y}
 // passage tracers: carried at the local velocity, fed at the tank outlet in proportion to the mass flow
 if(dts>0){const closed=st.valve<0.5;
  for(let i=nF-1;i>=0;i--){let x=fx[i];x+=sample(x,st,so).u*KU*dts;if(closed&&fx[i]<=486&&x>486)x=486-Math.random();
   if(x>1060||(x>740&&sample(x,st,so).j<=0)){nF--;fx[i]=fx[nF];fe[i]=fe[nF]}else fx[i]=x}
  tr.nF=nF;tr.acc+=RATE*(st.md/Math.max(1e-6,MD0))*dts;while(tr.acc>=1){tr.acc--;addFlow(tr,282+Math.random()*2)}nF=tr.nF}
 // with the ball shut the line beyond it vents in milliseconds: its tracers go
 if(!d.flow&&L.valve===0)for(let i=nF-1;i>=0;i--)if(fx[i]>538){nF--;fx[i]=fx[nF];fe[i]=fe[nF]}
 tr.nT=nT;tr.nF=nF};
build();setStage('all');resetLS();fill();setBtn();showParams();perf();
// the atmosphere changed on the flight page: ambient pressure and density feed the blow-down and the flight it produces
window.addEventListener('dart-env',()=>{build();refill();perf()});
// opening the page shows the assembled line from the system view
window.addEventListener('dart-tab',()=>{last=performance.now();if(window.DART_TAB==='booster'){setStage('all');if(W)goTo('all',true)}});
if(document.fonts&&document.fonts.load)document.fonts.load('500 11px "Inter"').catch(()=>{});
requestAnimationFrame(loop);
}
