// Cronus page. On entry the airframe stands on its tail legs, spools the props, lifts off and settles into a hover, flown by
// the vertical form of the flight sim's own models (prop thrust law, pack, mass, a height controller), while the camera moves
// round it. Then it comes apart into its ten systems, each labelled in the view. The whole sequence is a function of one time,
// so it can be paused, scrubbed both ways and replayed; a click on any part focuses its system, a second click its component.
{
const el=id=>document.getElementById(id),qa=s=>document.querySelectorAll(s);
const Ph=window.DartPhys,P=Ph.P,Mdl=window.CronusModel;
const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
const fmt=(v,d=0)=>{const s=Math.abs(v).toFixed(d);return(v<0&&+s!==0?'−':'')+s};
const text=(id,v)=>{const e=el(id);if(e&&e.textContent!==v)e.textContent=v};
const clamp=(v,a,b)=>v<a?a:v>b?b:v,ease=t=>t<=0?0:t>=1?1:t*t*(3-2*t),ease5=t=>t<=0?0:t>=1?1:t*t*t*(t*(6*t-15)+10);
const g0=9.81;

// ---------- sequence ----------
// 0 on the stand, props spooling; T1 lift-off; T2 settled in the hover, camera moves round; T3 disassembly starts; TE all apart
const T1=1.6,TC=2.8,T2=T1+TC+0.6,T3=T2+2.8,STG=0.34,KD=1.5;
const ORDER=['air','gear','lift','esc','boost','power','fc','nav','com','sens'];
const TE=T3+STG*(ORDER.length-1)+KD,TMAX=TE+0.01;
const HOVER=1.1;   // feet above the ground in the hover, m

// ---------- the ten systems ----------
// comps: component ids of model.js; anchor: the component the label points at
const SYS=[
 {id:'air',name:'Airframe',comps:['shell','nose','tail','wing','chassis','ring','arms','fast'],anchor:'shell'},
 {id:'lift',name:'Lift propulsion',comps:['motor','prop','mount'],anchor:'motor'},
 {id:'boost',name:'Air boost',comps:['tank','cradle','reg','ptx','valve','servo','line','nozzle'],anchor:'tank'},
 {id:'power',name:'Power',comps:['batt','lead','pdb','wires'],anchor:'batt'},
 {id:'esc',name:'Speed controllers',comps:['esc'],anchor:'esc'},
 {id:'fc',name:'Flight controller',comps:['fc'],anchor:'fc'},
 {id:'nav',name:'Navigation',comps:['gnss'],anchor:'gnss'},
 {id:'com',name:'Radio link',comps:['rx'],anchor:'rx'},
 {id:'sens',name:'Air data and vision',comps:['pitot','cam'],anchor:'pitot'},
 {id:'gear',name:'Landing gear',comps:['legs'],anchor:'legs'}];
const SYSOF={};for(const s of SYS)for(const c of s.comps)SYSOF[c]=s;
const PARTOF={};for(const p of Mdl.PARTS)PARTOF[p.id]=p;
for(const s of SYS){s.mass=s.comps.reduce((a,c)=>a+(PARTOF[c]?PARTOF[c].mass:0),0);s.ord=ORDER.indexOf(s.id)}

// ---------- the lift-off, flown once on the flight sim's models ----------
// Vertical only: weight, prop thrust T0 (rho/1.2) kV² (1 − V/(Vp kV)) with the climb speed as inflow, pack voltage from its
// open-circuit curve and resistance, motor response 50 ms. The controller follows a smooth height profile with feed-forward
// and a PD correction; on the stand the legs carry what the props do not.
const DT=0.01;let FL=[],FX={};
const flyOff=()=>{FL=[];const m=P.mDry+P.tankKg+Ph.mair0,W=m*g0,rho=P.rho,y0=P.y0,yH=y0+HOVER;
 const pitch=P.pitchIn*0.0254;let h=y0,v=0,T=0,I=P.Pidle/(P.cells*4.2),soc=1,Vb=P.cells*4.2;
 const ref=t=>{if(t<T1)return[y0,0,0];const u=Math.min(1,(t-T1)/TC),k=10*u*u*u-15*u*u*u*u+6*u*u*u*u*u,
   kd=(30*u*u-60*u*u*u+30*u*u*u*u)/TC,kdd=(60*u-180*u*u+120*u*u*u)/(TC*TC);return u>=1?[yH,0,0]:[y0+(yH-y0)*k,(yH-y0)*kd,(yH-y0)*kdd]};
 const n=Math.ceil((TMAX+0.5)/0.001);let thr=0,rec=0;
 for(let i=0;i<=n;i++){const t=i*0.001;
  const ocv=P.cells*Ph.ocvCell(soc);Vb=Math.max(1,ocv-I*P.Rpack);const kV=Vb/P.Vref;
  const Tmax=P.T0*(rho/1.2)*kV*kV*Math.max(0,1-Math.max(0,v)/(P.Vp*kV));
  if(t<T1){thr=0.92*W/Math.max(1,Tmax)*ease(t/T1)}   // spool up to just under the weight
  else{const[r,rv,ra]=ref(t);thr=clamp(m*(g0+ra+18*(r-h)+8.5*(rv-v))/Math.max(1,Tmax),0,1)}
  T+=(thr*Tmax-T)*Math.min(1,0.001/0.05);
  const D=0.5*rho*v*Math.abs(v)*P.CdA;let a=(T-W-D)/m;
  if(h<=y0&&a<0){a=0;v=Math.max(0,v)}
  v+=a*0.001;h=Math.max(y0,h+v*0.001);
  const vi=-v/2+Math.sqrt(v*v/4+T/(2*rho*P.Aprop)),Pel=T*(Math.max(0,v)+vi)/P.etaP+P.Pidle;
  I+=(Pel/Vb-I)*Math.min(1,0.001/0.03);soc=Math.max(0,soc-I*0.001/3600/P.capAh);
  if(t>=rec-1e-9){const ts=P.T0*(rho/1.2)*kV*kV,rpm=60*(P.Vp*kV/pitch)*Math.sqrt(clamp(T/Math.max(1,ts),0,1));
   FL.push({t,h,v,T,thr,a,rpm,I,Vb,Pel});rec+=DT}}
 const hv=FL[Math.min(FL.length-1,Math.round((T2+1)/DT))];
 FX={m,W,hoverT:hv.T,hoverThr:hv.thr,hoverRpm:hv.rpm,hoverI:hv.I,hoverP:hv.Pel,Tstat:P.T0*(rho/1.2),tw:P.T0*(rho/1.2)/W}};
const fl=t=>FL[clamp(Math.round(t/DT),0,FL.length-1)];
// the boost charge, from the same blow-down as the Propulsion page
let BX={};
const blow=()=>{const s={mair:Ph.mair0,valve:0,fired:true,imp:0};let pk=0,tb=0;
 for(let i=0;i<9000;i++){Ph.air(s,0.001);pk=Math.max(pk,s.Fb);if(s.md>0)tb=i*0.001;if(s.valve>=1&&s.md===0&&i>200)break}
 BX={pk,tb,imp:s.imp,m0:Ph.mair0}};

// ---------- what each system is ----------
// purpose, operating principle and what it contributes; figures come from the models where the models have them
const DOC={
 air:()=>({p:'Carries every load and gives Cronus its low-drag shape.',
  o:'A 95 mm carbon monocoque in two halves closes over a carbon-plate chassis of three bulkheads. A 7075 ring clamps round the shell and takes the four arms; the stub wing carries the weight in cruise so the props can push forward.',
  c:'Nose-on drag area '+fmt(P.CdA*1e4,0)+' cm² (estimate). That is what lets the boost take it past 390 km/h.'}),
 lift:()=>({p:'Lifts, steers and drives the airframe.',
  o:'Four brushless outrunners turn 7 × 7.5 in props, opposite pairs counter-rotating so the torques cancel. Thrust falls with airspeed and reaches zero at the '+fmt(P.Vp)+' m/s pitch speed; differential thrust gives the control moments.',
  c:fmt(FX.Tstat)+' N static thrust (estimate), '+fmt(FX.tw,1)+' times the take-off weight. In this hover: '+fmt(FX.hoverT,1)+' N at '+fmt(FX.hoverThr*100)+' % throttle, about '+fmt(FX.hoverRpm/1000,1)+' k rpm.'}),
 boost:()=>({p:'Adds a short burst of thrust for acceleration.',
  o:'A '+fmt(P.tankL,1)+' L carbon-wrapped tank at '+fmt(P.tankBar)+' bar feeds a piston regulator set to '+fmt(P.regBar)+' bar. A servo turns the ball valve a quarter turn in '+fmt(P.valveS,2)+' s, and the convergent-divergent nozzle ('+fmt(P.throatMm,2)+' mm throat) expands the air to supersonic speed.',
  c:fmt(BX.pk,1)+' N peak for '+fmt(BX.tb,2)+' s, '+fmt(BX.imp,1)+' N·s from '+fmt(BX.m0*1000)+' g of air. On the Flight page that is +120 km/h.'}),
 power:()=>({p:'Stores and distributes the electrical energy.',
  o:'A 6S 1400 mAh LiPo feeds the distribution board, which splits the current to the four speed controllers and measures it. Pack voltage sags with current through its internal resistance.',
  c:'Hover draws '+fmt(FX.hoverI)+' A ('+fmt(FX.hoverP)+' W); full throttle drains the pack in under a minute.'}),
 esc:()=>({p:'Turns pack power into motor rotation.',
  o:'Each 45 A controller switches a three-phase bridge in step with the rotor position, and sets motor speed by the duty cycle the flight controller commands. They sit on the arms, in the propeller wash, which is their cooling; there is no separate cooling system.',
  c:'Response sets how fast thrust follows a command; the lift-off here assumes 50 ms.'}),
 fc:()=>({p:'Keeps the airframe stable and flies it.',
  o:'An H7 board fuses its gyros, accelerometers and barometer into an attitude and height estimate, and runs ArduPlane in tailsitter mode. A Lua script on it opens the boost valve on the armed fire command.',
  c:'Closes every control loop; the height profile in this lift-off is the kind of command it follows.'}),
 nav:()=>({p:'Tells the flight controller where it is and how fast it moves over the ground.',
  o:'A GNSS receiver on a ceramic patch antenna, under the upper skin with a clear view of the sky in cruise.',
  c:'Position and ground speed for the state estimate and for timing the boost on a course.'}),
 com:()=>({p:'Links the pilot to the airframe.',
  o:'A 2.4 GHz receiver with two antennas. One channel arms the boost, another fires it.',
  c:'Control, arming and the boost command.'}),
 sens:()=>({p:'Measures the air and gives the pilot a view ahead.',
  o:'A pitot probe ahead of the nose reads total pressure for airspeed. The camera is canted 30° down so the horizon stays in frame in cruise.',
  c:'Airspeed lets the controller schedule its gains; the tank pressure sensor, part of the air boost, guards the fire command.'}),
 gear:()=>({p:'Holds the airframe upright on the ground.',
  o:'Four carbon rods with TPU feet, socketed into the tail cone. A tailsitter takes off vertically from them, so there is nothing to retract.',
  c:'Sets the stand height: centre of gravity '+fmt(P.y0*1000)+' mm above the ground.'})};

// ---------- markup ----------
const view=el('sview'),cv=el('scv'),tagsD=el('stags'),svg=el('slines'),info=el('sinfo');
const playB=el('splay'),rsB=el('srs'),tl=el('stl'),asmB=el('sasm'),labB=el('slab');
let R=null;
if(window.THREE&&THREE.OrbitControls&&Mdl){try{R=new THREE.WebGLRenderer({canvas:cv,antialias:true,alpha:true,powerPreference:'high-performance'})}catch(e){R=null}}
if(!R){el('snogl').hidden=false;cv.style.display='none'}

// state
let t=0,playing=true,seek=null,labelsOn=true,sel=null,selComp=null,hov=null,userCam=false,W=0,H=0,dpr=1,last=performance.now();
const tags={};
for(const s of SYS){const b=document.createElement('button');b.className='sl';b.type='button';b.innerHTML='<b></b><span></span>';b.firstChild.textContent=s.name;
 b.addEventListener('click',e=>{e.stopPropagation();select(s,null,true)});b.addEventListener('pointerenter',()=>{hov=s});b.addEventListener('pointerleave',()=>{if(hov===s)hov=null});
 tagsD.appendChild(b);tags[s.id]=b}
const NS='http://www.w3.org/2000/svg',lines={};
for(const s of SYS){const g=document.createElementNS(NS,'g'),p=document.createElementNS(NS,'path'),c=document.createElementNS(NS,'circle');c.setAttribute('r','2.2');g.append(p,c);svg.appendChild(g);lines[s.id]={g,p,c}}
const subOf=s=>{switch(s.id){
 case'air':return'Carbon monocoque · '+fmt(s.mass)+' g';case'lift':return'4 × 2806.5 motor, 7 in prop';case'boost':return fmt(P.tankBar)+' bar · '+fmt(BX.pk,1)+' N peak';
 case'power':return'6S 1400 mAh LiPo';case'esc':return'4 × 45 A';case'fc':return'H7, IMU, barometer';case'nav':return'GNSS';case'com':return'2.4 GHz receiver';
 case'sens':return'Pitot probe, camera';case'gear':return'4 carbon legs'}return''};
const relabel=()=>{for(const s of SYS){const sp=tags[s.id].lastChild,v=subOf(s);if(sp.textContent!==v){sp.textContent=v;SZ={}}}};

let MODEL=null,groupOf=()=>null,render=()=>{},project=()=>null,flyTo=()=>{},pickAt=()=>null,setMats=()=>{},bodyPos=null,cam=null,ctl=null,resetCam=()=>{};
const WSP=[],APOS={};   // per system: label anchor in world space
if(R){
const T=THREE,PI=Math.PI,LC=h=>new T.Color(h).convertSRGBToLinear();
R.setClearColor(0,0);R.outputEncoding=T.sRGBEncoding;R.toneMapping=T.ACESFilmicToneMapping;R.toneMappingExposure=1.1;
R.shadowMap.enabled=true;R.shadowMap.type=T.PCFSoftShadowMap;
const sc=new T.Scene();cam=new T.PerspectiveCamera(32,1.6,0.02,80);cam.position.set(1.6,0.9,1.9);
ctl=new T.OrbitControls(cam,cv);Object.assign(ctl,{enableDamping:true,dampingFactor:0.09,rotateSpeed:0.7,panSpeed:0.8,minDistance:0.12,maxDistance:9,screenSpacePanning:true,maxPolarAngle:PI*0.53});
ctl.target.set(0,0.4,0);ctl.addEventListener('start',()=>{userCam=true;fly=null});
// studio: the soft boxes the other pages reflect, a key light that casts the shadows, a cool rim and a low fill
{const es=new T.Scene(),bm=(c,k)=>new T.MeshBasicMaterial({color:LC(c).multiplyScalar(k),side:T.DoubleSide});
 es.add(new T.Mesh(new T.BoxGeometry(24,14,24),new T.MeshBasicMaterial({color:LC(0x0a2038),side:T.BackSide})));
 const f=new T.Mesh(new T.PlaneGeometry(24,24),bm(0x030d18,1));f.rotation.x=-PI/2;f.position.y=-3;es.add(f);
 const sb=(w,h,x,y,z,c,k)=>{const m=new T.Mesh(new T.PlaneGeometry(w,h),bm(c,k));m.position.set(x,y,z);m.lookAt(0,0,0);es.add(m)};
 sb(10,6,0,6.5,1,0xffffff,7);sb(5,7,-9,2.5,5,0xeaf2ff,5);sb(3,8,9,1.5,-6,0x8ec4ff,6);sb(8,1.2,0,0.2,10,0xcfe2ff,2.5);
 const pm=new T.PMREMGenerator(R);sc.environment=pm.fromScene(es,0.04).texture;pm.dispose()}
sc.add(new T.HemisphereLight(0xcfe0f5,0x0a1c30,0.32));
const key=new T.DirectionalLight(0xffffff,1.45);key.position.set(-1.2,3.4,1.6);key.castShadow=true;key.shadow.mapSize.set(2048,2048);
{const c=key.shadow.camera;c.left=-1.6;c.right=1.6;c.top=1.6;c.bottom=-1.6;c.near=0.5;c.far=8}key.shadow.bias=-0.0003;key.shadow.normalBias=0.004;
const rim=new T.DirectionalLight(0x8ec4ff,0.8);rim.position.set(2.2,1.2,-2.6);sc.add(key,key.target,rim);
// floor: a fine grid that fades out with distance from the stand, a ring marking the stand, and a shadow catcher
{const g=new T.Mesh(new T.PlaneGeometry(14,14).rotateX(-PI/2),new T.ShaderMaterial({transparent:true,depthWrite:false,extensions:{derivatives:true},
  vertexShader:'varying vec3 wp;void main(){vec4 w=modelMatrix*vec4(position,1.0);wp=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
  fragmentShader:`varying vec3 wp;float gr(vec2 p,float s){vec2 c=p/s,w=fwidth(c),g=abs(fract(c-0.5)-0.5)/w;return(1.0-min(min(g.x,g.y),1.0))*(1.0-smoothstep(0.08,0.35,max(w.x,w.y)));}
  void main(){float r=length(wp.xz),f=1.0-smoothstep(0.6,4.2,r);float a=max(gr(wp.xz,0.1)*0.22,gr(wp.xz,0.5)*0.5);
   float ring=(1.0-smoothstep(0.0,0.004,abs(r-0.19)))*0.55;gl_FragColor=vec4(vec3(0.52,0.68,0.86),(a+ring)*f*0.55);}`}));g.renderOrder=-1;sc.add(g)}
{const c=new T.Mesh(new T.PlaneGeometry(6,6).rotateX(-PI/2),new T.ShadowMaterial({opacity:0.5}));c.position.y=0.001;c.receiveShadow=true;sc.add(c)}

// the airframe: attitude group (CG height, nose up) > millimetre frame > body with the centre of gravity at the origin
const att=new T.Group(),piv=new T.Group(),body=new T.Group();piv.scale.setScalar(0.001);piv.rotation.y=PI;body.position.x=-260;att.add(piv);piv.add(body);sc.add(att);
att.rotation.z=PI/2;
const model=Mdl.build(T,{throatMm:P.throatMm});body.add(model.root);
model.setExplode(0);if(model.plume)model.plume.visible=false;MODEL=model;
groupOf=s=>s.comps.filter(c=>c!=='fast'&&model.byId[c]).flatMap(c=>model.byId[c].items);
// exploded layout, body frame in mm (x from the nose, y and z across): each piece goes to its own place, a system at a time
const X3=(x,y,z)=>new T.Vector3(x,y,z);
const RAD={shell:[0,2.35],wing:[0,1.5],mount:[1.2,2.1],motor:[1.2,2.1],prop:[1.4,2.1],esc:[1,2.0],legs:[1,1.5]};
const OFF={nose:[-130,0,0],pitot:[-250,0,0],cam:[-160,-115,0],gnss:[-115,150,0],fc:[-65,-150,0],rx:[-30,165,0],pdb:[-25,-165,0],
 batt:[10,-175,0],lead:[-6,-175,0],wires:[0,0,0],tail:[280,0,0],legs:[92,0,0],tank:[45,0,0],cradle:[45,0,0],reg:[85,0,0],ptx:[85,-75,0],
 valve:[115,0,0],servo:[115,75,0],line:[135,0,0],nozzle:[155,0,0]};
const items=[];
for(const c of model.comps){const s=SYSOF[c.id];if(!s)continue;
 for(const it of c.items){const ex=it.userData.ex,r=RAD[c.id],o=OFF[c.id]||[0,0,0];
  const d=r?X3(ex.x*r[0]+o[0],ex.y*r[1]+o[1],ex.z*r[1]+o[2]):X3(o[0],o[1],o[2]);items.push({it,s,d,ord:it.userData.ord})}}
const fast=model.byId.fast&&model.byId.fast.g;
const kOf=s=>reduce&&!seek?(t>=T3?1:0):ease5((t-T3-s.ord*STG)/KD);
const aPos=new T.Vector3();
const place=()=>{const K={};for(const s of SYS)K[s.id]=kOf(s);
 for(const q of items){const k=K[q.s.id];q.it.position.copy(q.d).multiplyScalar(k)}
 if(fast)fast.visible=K.air<0.02;   // the screws stay with the parts they hold; hidden once those move
 for(const s of SYS){const c=model.byId[s.anchor],it=c.items[c.ai<0?c.items.length-1:c.ai];aPos.copy(c.anchor).add(it.position);
  APOS[s.id]=body.localToWorld(aPos.clone())}
 return K};
// materials: plain, the hovered or selected system lit, everything else ghosted while something is selected
// hover lights a system clearly; a selected one only faintly, so its real materials still read
const tint=k=>{const C=new Map();return m=>{let h=C.get(m);if(!h){h=m.clone();if(h.emissive){h.emissive=LC(0x2e8bff);h.emissiveIntensity=k}C.set(m,h)}return h}};
const hiM=tint(.34),selM=tint(.08);
const ghost=new T.MeshStandardMaterial({color:LC(0x9cc0e2),roughness:.5,metalness:0,transparent:true,opacity:.07,depthWrite:false});
let matSig='';
setMats=()=>{const sg=(sel?sel.id:'')+'|'+(selComp?selComp.id:'')+'|'+(hov?hov.id:'');if(sg===matSig)return;matSig=sg;
 if(sel){model.setLook({xray:true});if(model.air)model.air.visible=false}else model.setLook({xray:false});
 for(const o of model.pick){const c=o.userData.comp,s=SYSOF[c.id],m0=o.userData.m0;let m=m0;
  if(sel){if(s!==sel)m=ghost;else if(selComp&&c!==selComp)m=m0;else m=hov===s&&!selComp?hiM(m0):selM(m0)}else if(hov&&s===hov)m=hiM(m0);
  if(o.material!==m)o.material=m}};

// ---------- camera ----------
// a scripted path through the phases until you take the camera; spherical about a point that follows the airframe
const KEYS=[[0,38,7,1.5],[T1,30,9,1.45],[T2-0.4,14,15,1.7],[T3,-62,13,1.85],[TE,22,15,1.9]];
const sphAt=tt=>{let i=0;while(i<KEYS.length-2&&tt>KEYS[i+1][0])i++;const a=KEYS[i],b=KEYS[i+1],u=ease(clamp((tt-a[0])/(b[0]-a[0]),0,1));
 return[a[1]+(b[1]-a[1])*u,a[2]+(b[2]-a[2])*u,a[3]+(b[3]-a[3])*u]};
const tg=new T.Vector3(),cp=new T.Vector3();let fly=null,idle=0;
// distance that keeps a sphere of radius r in frame on this screen
const fitD=r=>{const vf=cam.fov*PI/360,hf=Math.atan(Math.tan(vf)*cam.aspect);return r/Math.sin(Math.min(vf,hf))*1.04};
const scripted=(tt,wdt)=>{const[az,el,d0]=sphAt(tt),y=fl(Math.min(tt,TMAX)).h;
 // the exploded layout is about 1.4 m tall: the last key widens to keep it in frame whatever the screen
 const kx=ease((tt-T3)/(TE-T3)),d1=Math.max(d0,fitD(0.36)),d=d1+(Math.max(d1,fitD(0.68))-d1)*kx;
 if(tt>=TE&&!reduce)idle+=wdt;else idle=0;const azI=az+9*Math.sin(idle*0.21);
 tg.set(0,y-0.06-0.01*kx,0);const A=azI*PI/180,E=el*PI/180;cp.set(Math.sin(A)*Math.cos(E),Math.sin(E),Math.cos(A)*Math.cos(E)).multiplyScalar(d).add(tg)};
resetCam=()=>{userCam=false;fly=null;scripted(t,0);ctl.target.copy(tg);cam.position.copy(cp);ctl.update()};
const FT=new T.Vector3(),FO=new T.Vector3();
flyTo=(objs,pad)=>{const b=new T.Box3();for(const o of[].concat(objs))b.expandByObject(o);const c=b.getCenter(new T.Vector3()),r=Math.max(0.03,b.getSize(new T.Vector3()).length()/2);
 const dir=cam.position.clone().sub(ctl.target).normalize(),d=clamp(fitD(r)*(pad||1.35),0.32,6);userCam=true;
 if(reduce){ctl.target.copy(c);cam.position.copy(c).addScaledVector(dir,d);fly=null;return}
 fly={t0:ctl.target.clone(),o0:cam.position.clone().sub(ctl.target),t1:c,o1:dir.multiplyScalar(d),u:0}};
const flyStep=wdt=>{if(!fly)return;fly.u=Math.min(1,fly.u+wdt/0.85);const e=ease5(fly.u);ctl.target.lerpVectors(fly.t0,fly.t1,e);
 const l0=fly.o0.length(),l1=fly.o1.length();FO.copy(fly.o0).normalize().lerp(FT.copy(fly.o1).normalize(),e).normalize();cam.position.copy(ctl.target).addScaledVector(FO,l0*Math.pow(l1/l0,e));if(fly.u>=1)fly=null};
let lastY=null;
// ---------- picking ----------
const ray=new T.Raycaster(),mv=new T.Vector2(),pv=new T.Vector3();
pickAt=(x,y)=>{mv.set(x/W*2-1,-(y/H)*2+1);ray.setFromCamera(mv,cam);const list=sel?model.pick.filter(o=>SYSOF[o.userData.comp.id]===sel):model.pick;
 const h=ray.intersectObjects(list,false);if(!h.length&&sel){const h2=ray.intersectObjects(model.pick,false);return h2.length?h2[0].object.userData.comp:null}return h.length?h[0].object.userData.comp:null};
project=p=>{pv.copy(p).project(cam);if(pv.z>1)return null;return[(pv.x+1)/2*W,(1-pv.y)/2*H]};
bodyPos=()=>att.position;
const box=new T.Box3(),bc=new T.Vector3();
render=(wdt)=>{
 const f=fl(Math.min(t,TMAX)),K=place();att.position.y=f.h;
 // props: rotor speed from the thrust; they spin down as the lift system comes off its arms
 const rps=f.rpm/60*(1-K.lift),spin=rps>12;
 for(const p of model.props){p.g.rotation.x+=p.d*wdt*Math.min(rps,38)*2*PI*(reduce?0.1:1);p.disc.visible=spin&&!reduce&&rps>60}
 if(!userCam){scripted(t,wdt);ctl.target.copy(tg);cam.position.copy(cp)}
 else{flyStep(wdt);if(lastY!==null&&!fly&&!sel){const dy=f.h-lastY;ctl.target.y+=dy;cam.position.y+=dy}}
 lastY=f.h;ctl.update();key.target.position.set(0,f.h*0.5,0);key.position.set(-1.2,3.4+f.h*0.5,1.6);
 setMats();R.render(sc,cam);return K};
}

// ---------- labels: two columns either side of the airframe, leaders to the parts ----------
// label sizes are measured once and again only when their text or the column style changes
let SZ={},wasNarrow=null;
const layout=K=>{const show=[];const vis=R&&labelsOn,nw=W<640;if(nw!==wasNarrow){wasNarrow=nw;SZ={};for(const s of SYS)tags[s.id].classList.toggle('n',nw)}
 for(const s of SYS){const k=K?K[s.id]:0,a=APOS[s.id]&&project(APOS[s.id]),op=sel?(s===sel?1:0):clamp((k-0.3)/0.4,0,1);
  const on=vis&&a&&op>0.01;const b=tags[s.id],L=lines[s.id];
  b.style.visibility=on?'visible':'hidden';L.g.style.visibility=on?'visible':'hidden';if(!on)continue;
  if(!SZ[s.id])SZ[s.id]=[b.offsetWidth,b.offsetHeight];show.push({s,a,op,b,L,w:SZ[s.id][0],h:SZ[s.id][1]})}
 if(!show.length)return;
 // the airframe's axis on screen splits the two columns
 const ax=project(bodyPos()).slice();let minX=W,maxX=0;for(const q of show){minX=Math.min(minX,q.a[0]);maxX=Math.max(maxX,q.a[0])}
 const narrow=W<640,cols={l:[],r:[]};
 for(const q of show)(q.a[0]<ax[0]?cols.l:cols.r).push(q);
 // keep the columns within a few of each other
 while(cols.l.length>cols.r.length+2){cols.l.sort((p,q)=>q.a[0]-p.a[0]);cols.r.push(cols.l.shift())}
 while(cols.r.length>cols.l.length+2){cols.r.sort((p,q)=>p.a[0]-q.a[0]);cols.l.push(cols.r.shift())}
 const top=narrow?96:70,bot=H-(narrow?120:84);
 for(const side of['l','r']){const C=cols[side];if(!C.length)continue;C.sort((p,q)=>p.a[1]-q.a[1]);
  const gap=6;for(const q of C)q.y=clamp(q.a[1]-q.h/2,top,bot-q.h);
  for(let i=1;i<C.length;i++)C[i].y=Math.max(C[i].y,C[i-1].y+C[i-1].h+gap);
  if(C.length&&C[C.length-1].y+C[C.length-1].h>bot){C[C.length-1].y=bot-C[C.length-1].h;for(let i=C.length-2;i>=0;i--)C[i].y=Math.min(C[i].y,C[i+1].y-C[i].h-gap)}
  for(const q of C){const xEdge=side==='l'?(narrow?10+q.w:clamp(minX-46,q.w+14,ax[0]-30)):(narrow?W-10-q.w:clamp(maxX+46,ax[0]+30,W-q.w-14));
   const x=side==='l'?xEdge-q.w:xEdge;q.b.style.transform=`translate(${Math.round(x)}px,${Math.round(q.y)}px)`;q.b.style.opacity=q.op;
   q.b.classList.toggle('r',side==='r');q.b.classList.toggle('on',sel===q.s||hov===q.s);
   const ly=q.y+q.h/2,lx=side==='l'?x+q.w+4:x-4,ex=side==='l'?lx+12:lx-12;
   q.L.p.setAttribute('d',`M${q.a[0].toFixed(1)} ${q.a[1].toFixed(1)}L${ex.toFixed(1)} ${ly.toFixed(1)}L${lx.toFixed(1)} ${ly.toFixed(1)}`);
   q.L.c.setAttribute('cx',q.a[0].toFixed(1));q.L.c.setAttribute('cy',q.a[1].toFixed(1));q.L.g.style.opacity=q.op}}};

// ---------- the note for a selected system or component ----------
const PH=[['On the stand',0],['Lift-off',T1],['Hover',T1+TC],['Disassembly',T3+0.02],['Exploded view',TE]];
const phaseOf=tt=>{let n=PH[0][0];for(const p of PH)if(tt>=p[1]-1e-6)n=p[0];return n};
const esc=s=>String(s).replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]));
const showInfo=()=>{if(!sel){info.hidden=true;view.classList.remove('sel');return}
 view.classList.add('sel');let h='';
 if(selComp){const p=PARTOF[selComp.id]||{name:selComp.id,mat:'',mass:0,qty:1,fn:''};
  h=`<div class="sih"><button class="btn txt sib" data-back>${esc(sel.name)}</button><button class="btn txt six" data-x aria-label="Close">Close</button></div>
<h3>${esc(p.name)}</h3><p class="sis">${p.qty>1?p.qty+' × '+fmt(p.mass/p.qty,p.mass/p.qty<10?1:0)+' g':fmt(p.mass)+' g'} · ${fmt(p.x)} mm from the nose</p>
<dl><dt>Function</dt><dd>${esc(p.fn)}</dd><dt>Material</dt><dd>${esc(p.mat)}</dd></dl>`}
 else{const d=DOC[sel.id]();
  h=`<div class="sih"><span class="cap1">System ${sel.ord+1} of 10</span><button class="btn txt six" data-x aria-label="Close">Close</button></div>
<h3>${esc(sel.name)}</h3><p class="sis">${fmt(sel.mass)} g · ${fmt(sel.mass/Mdl.massProps(Ph.mair0).m/10)} % of take-off mass</p>
<dl><dt>Purpose</dt><dd>${esc(d.p)}</dd><dt>How it works</dt><dd>${esc(d.o)}</dd><dt>Contribution</dt><dd>${esc(d.c)}</dd></dl>
<div class="sic">${sel.comps.filter(c=>PARTOF[c]).map(c=>{const p=PARTOF[c];return`<button data-c="${c}"><span>${esc(p.name)}${p.qty>1?' × '+p.qty:''}</span><b>${fmt(p.mass)}</b><i>g</i></button>`}).join('')}</div>`}
 info.innerHTML=h;info.hidden=false};
info.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;
 if(b.hasAttribute('data-x'))select(null);else if(b.hasAttribute('data-back'))select(sel,null,true);
 else if(b.dataset.c&&R)select(sel,b.dataset.c,true)});
// select a system (and optionally one of its components); frames it and pauses the sequence there
const select=(s,compId,frame)=>{sel=s;selComp=s&&compId&&MODEL?MODEL.byId[compId]||null:null;
 if(s&&(playing||seek))setPlay(false);showInfo();
 if(R&&frame&&s){const g=selComp?selComp.items:groupOf(s);if(g.length)flyTo(g,selComp?3:1.3)}};

// ---------- controls ----------
const setPlay=on=>{playing=on;seek=null;playB.textContent=on?'Pause':'Play';playB.setAttribute('aria-pressed',!on)};
const restart=()=>{t=0;select(null);setPlay(true);resetCam()};
playB.addEventListener('click',()=>{if(!playing&&t>=TMAX-0.02&&!seek){restart();return}setPlay(!playing)});
rsB.addEventListener('click',restart);
// timeline: 0 to the end of the disassembly; dragging scrubs, and the camera follows the script unless you have taken it
const TLN=1000;
tl.addEventListener('input',()=>{seek=null;if(playing)setPlay(false);t=+tl.value/TLN*TMAX;fillTl()});
const fillTl=()=>{tl.style.setProperty('--p',(clamp(t/TMAX,0,1)*100).toFixed(2)+'%')};
qa('#stk span').forEach((e,i)=>{e.style.left=([T1,T1+TC,T3][i]/TMAX*100).toFixed(2)+'%'});
// reassemble runs the disassembly backward; disassemble runs it forward, fast-forwarding a lift-off still in progress
asmB.addEventListener('click',()=>{if(t>T3+0.01){seek={to:T3,v:-1.4}}else{seek={to:TMAX,v:t<T3?3:1}}playing=false;playB.textContent='Play';playB.setAttribute('aria-pressed','true')});
labB.addEventListener('click',()=>{labelsOn=!labelsOn;labB.setAttribute('aria-pressed',labelsOn)});
document.addEventListener('keydown',e=>{if(window.DART_TAB!=='cronus'||e.ctrlKey||e.metaKey||e.altKey)return;const tn=e.target&&e.target.tagName;if(tn==='INPUT'&&e.key!=='Escape')return;
 if(e.key==='Escape'&&sel){select(null);e.preventDefault()}else if(e.key===' '&&tn!=='BUTTON'){e.preventDefault();playB.click()}});
// pointer: hover lights a system, a click selects it, a click on another part of the selected system focuses that component
{let down=null,mouse=null,moved=false;
 cv.addEventListener('pointermove',e=>{const r=cv.getBoundingClientRect();mouse=[e.clientX-r.left,e.clientY-r.top];moved=true});
 cv.addEventListener('pointerleave',()=>{mouse=null;moved=true});
 cv.addEventListener('pointerdown',e=>{down=[e.clientX,e.clientY]});
 cv.addEventListener('pointerup',e=>{if(!down)return;const m=Math.hypot(e.clientX-down[0],e.clientY-down[1]);down=null;if(m>5||!R)return;
  const r=cv.getBoundingClientRect(),c=pickAt(e.clientX-r.left,e.clientY-r.top);
  if(!c){if(sel)select(null);return}const s=SYSOF[c.id];if(!s)return;
  if(sel===s&&c.id!=='fast')select(s,c.id,true);else select(s,null,true)});
 // hover is checked once a frame, not on every pointer event
 groupHover=()=>{if(!moved||down||!R)return;moved=false;const c=mouse?pickAt(mouse[0],mouse[1]):null,s=c?SYSOF[c.id]:null;if(s!==hovP){hovP=s;hov=s;cv.style.cursor=s?'pointer':''}}}
var groupHover,hovP=null;

// ---------- HUD ----------
// flight values stop at the hover once the lift system comes off: an exploded airframe is not flying
const hud=K=>{const f=fl(Math.min(Math.max(0,t),TMAX)),off=K&&K.lift>0.02,D='–';text('s-ph',phaseOf(t));
 text('s-alt',fmt(f.h-P.y0,2));text('s-vz',off?D:fmt(Math.abs(f.v)<0.005?0:f.v,2));text('s-th',off?D:fmt(f.T,1));text('s-tw',off?D:fmt(f.T/FX.W,2));
 el('shl').classList.toggle('off',!!off);text('s-thr',off?D:fmt(f.thr*100));text('s-rpm',off?D:fmt(f.rpm/1000,1));text('s-i',off?D:fmt(f.I));text('s-vb',fmt(f.Vb,1));
 const kk=K?SYS.reduce((a,s)=>a+K[s.id],0)/SYS.length:0;text('s-ex',fmt(kk*100));
 el('s-ph').classList.toggle('boost',t>=T1&&t<T2);asmB.textContent=t>T3+0.01?'Reassemble':'Disassemble'};

// ---------- sizes and the frame ----------
const size=()=>{const w=view.clientWidth,h=view.clientHeight,d=Math.min(devicePixelRatio||1,2);if(w===W&&h===H&&d===dpr)return;W=w;H=h;dpr=d;
 if(R){R.setPixelRatio(d);R.setSize(W,H,false);cam.aspect=W/H;cam.updateProjectionMatrix()}svg.setAttribute('viewBox',`0 0 ${W} ${H}`)};
let was=false;
const loop=now=>{requestAnimationFrame(loop);const wdt=clamp((now-last)/1000,0,0.05);last=now;
 if(window.DART_TAB!=='cronus'){was=false;return}
 if(!was){was=true;restart();t=-0.5}   // a beat on the stand while the page change settles
 size();if(!W)return;
 if(seek){const d=seek.to-t,st=seek.v*wdt;if(Math.abs(d)<=Math.abs(st)||Math.sign(d)!==Math.sign(seek.v)){t=seek.to;seek=null}else t+=st}
 else if(playing){t+=wdt;if(t>=TMAX){t=TMAX}}
 tl.value=Math.round(Math.max(0,t)/TMAX*TLN);fillTl();
 let K=null;if(R){groupHover&&groupHover();K=render(wdt)}else{K={};for(const s of SYS)K[s.id]=t>=T3?1:0}
 layout(K);hud(K);
 if(playB.textContent==='Pause'&&!playing)setPlay(false)};
flyOff();blow();relabel();
window.addEventListener('dart-params',()=>{blow();relabel();if(sel)showInfo()});
window.addEventListener('dart-env',()=>{flyOff();blow();relabel();if(sel)showInfo()});
window.addEventListener('dart-tab',()=>{last=performance.now()});
if(document.fonts&&document.fonts.load)Promise.all([document.fonts.load('600 12.5px "Hanken Grotesk"'),document.fonts.load('400 11px "Hanken Grotesk"')]).then(()=>{SZ={}}).catch(()=>{});
requestAnimationFrame(loop);
}
