// Cronus page. The airframe stands on its tail legs and waits. A tap starts the sequence: the props spool up and it lifts off
// and settles into a hover, flown by the vertical form of the flight sim's own models (prop thrust law, pack, mass, a height
// controller); then the motors are cut, it tips over and comes down on its side, and comes apart into its components, every one
// labelled. A second tap puts it back together and stands it up again. A tap on a label gives that component's note.
{
const el=id=>document.getElementById(id);
const Ph=window.DartPhys,P=Ph.P,Mdl=window.CronusModel;
const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
const fmt=(v,d=0)=>{const s=Math.abs(v).toFixed(d);return(v<0&&+s!==0?'−':'')+s};
const text=(id,v)=>{const e=el(id);if(e&&e.textContent!==v)e.textContent=v};
const clamp=(v,a,b)=>v<a?a:v>b?b:v,ease=t=>t<=0?0:t>=1?1:t*t*(3-2*t),ease5=t=>t<=0?0:t>=1?1:t*t*t*(t*(6*t-15)+10);
const g0=9.81;

// ---------- sequence, seconds from the tap ----------
// spool-up to T1, lift-off to T1+TC, hover to TF, floats over onto its side by TL, a beat on its side, apart from TX to TXE
const T1=1.2,TC=2.4,TF=T1+TC+1.0,TL=TF+2.4,TX=TL+0.4,TXE=TX+3.2,TEND=TXE+0.6;
// back together in the air by RB1, then it turns upright and settles back onto its legs by RB2
const RB1=2.4,RB2=RB1+2.4;
const HOVER=0.9;   // feet above the ground in the hover, m
const DRIFT=0.28;  // sideways travel as it floats over onto its side, m
const FCLR=0.22;   // clearance under the lowest part when apart, m
const BOB=0.008;   // slow float in the air, m

// ---------- the lift-off, flown once on the flight sim's models ----------
// Vertical only: weight, prop thrust T0 (rho/1.2) kV² (1 − V/(Vp kV)) with the climb speed as inflow, pack voltage from its
// open-circuit curve and resistance, motor response 50 ms. The controller follows a smooth height profile with feed-forward
// and a PD correction; on the stand the legs carry what the props do not. At TF the motors are cut.
const DT=0.01;let FL=[],FX={};
const flyOff=()=>{FL=[];const m=P.mDry+P.tankKg+Ph.mair0,W=m*g0,rho=P.rho,y0=P.y0,yH=y0+HOVER;
 const pitch=P.pitchIn*0.0254;let h=y0,v=0,T=0,I=P.Pidle/(P.cells*4.2),soc=1,Vb=P.cells*4.2;
 const ref=t=>{if(t<T1)return[y0,0,0];const u=Math.min(1,(t-T1)/TC),k=10*u*u*u-15*u*u*u*u+6*u*u*u*u*u,
   kd=(30*u*u-60*u*u*u+30*u*u*u*u)/TC,kdd=(60*u-180*u*u+120*u*u*u)/(TC*TC);return u>=1?[yH,0,0]:[y0+(yH-y0)*k,(yH-y0)*kd,(yH-y0)*kdd]};
 const n=Math.ceil((TF+0.01)/0.001);let thr=0,rec=0;
 for(let i=0;i<=n;i++){const t=i*0.001;
  const ocv=P.cells*Ph.ocvCell(soc);Vb=Math.max(1,ocv-I*P.Rpack);const kV=Vb/P.Vref;
  const Tmax=P.T0*(rho/1.2)*kV*kV*Math.max(0,1-Math.max(0,v)/(P.Vp*kV));
  if(t<T1)thr=0.92*W/Math.max(1,Tmax)*ease(t/T1);   // spool up to just under the weight
  else{const[r,rv,ra]=ref(t);thr=clamp(m*(g0+ra+18*(r-h)+8.5*(rv-v))/Math.max(1,Tmax),0,1)}
  T+=(thr*Tmax-T)*Math.min(1,0.001/0.05);
  const D=0.5*rho*v*Math.abs(v)*P.CdA;let a=(T-W-D)/m;
  if(h<=y0&&a<0){a=0;v=Math.max(0,v)}
  v+=a*0.001;h=Math.max(y0,h+v*0.001);
  const vi=-v/2+Math.sqrt(v*v/4+T/(2*rho*P.Aprop)),Pel=T*(Math.max(0,v)+vi)/P.etaP+P.Pidle;
  I+=(Pel/Vb-I)*Math.min(1,0.001/0.03);soc=Math.max(0,soc-I*0.001/3600/P.capAh);
  if(t>=rec-1e-9){const ts=P.T0*(rho/1.2)*kV*kV,rpm=60*(P.Vp*kV/pitch)*Math.sqrt(clamp(T/Math.max(1,ts),0,1));
   FL.push({t,h,v,T,thr,rpm,I,Vb});rec+=DT}}
 FX={m,W}};
const fl=t=>FL[clamp(Math.round(t/DT),0,FL.length-1)];

// ---------- markup ----------
const view=el('sview'),cv=el('scv'),tagsD=el('stags'),svg=el('slines'),info=el('sinfo'),hint=el('shint');
let R=null;
if(window.THREE&&THREE.OrbitControls&&Mdl){try{R=new THREE.WebGLRenderer({canvas:cv,antialias:true,alpha:true,powerPreference:'high-performance'})}catch(e){R=null}}
if(!R){el('snogl').hidden=false;cv.style.display='none';hint.hidden=true}

// mode: idle (standing, waiting for a tap), run (t from the tap), apart (waiting), back (r from the second tap)
let mode='idle',t=0,r=0,sel=null,userCam=false,W=0,H=0,dpr=1,last=performance.now();
const PARTOF={};for(const p of Mdl.PARTS)PARTOF[p.id]=p;
const SYSN={pitot:'Air data',cam:'Vision',gnss:'Navigation',fc:'Flight control',pdb:'Power',batt:'Power',lead:'Power',wires:'Power',rx:'Radio link',
 nose:'Airframe',shell:'Airframe',tail:'Airframe',wing:'Airframe',chassis:'Airframe',ring:'Airframe',arms:'Airframe',fast:'Airframe',
 mount:'Lift propulsion',motor:'Lift propulsion',prop:'Lift propulsion',esc:'Lift propulsion',legs:'Fins and landing gear',
 podL:'Left booster',tankL:'Left booster',regL:'Left booster',valveL:'Left booster',nozzleL:'Left booster',
 podR:'Right booster',tankR:'Right booster',regR:'Right booster',valveR:'Right booster',nozzleR:'Right booster'};

let MODEL=null,render=()=>{},project=()=>null,bbox2=null,cam=null,ctl=null,resetCam=()=>{},apos=()=>null;
const tags={},lines={},NS='http://www.w3.org/2000/svg';
const mkTag=c=>{const p=PARTOF[c.id];if(!p)return;const b=document.createElement('button');b.className='sl';b.type='button';
 b.textContent=p.name+(p.qty>1?' × '+p.qty:'');b.addEventListener('click',e=>{e.stopPropagation();select(sel===c?null:c)});tagsD.appendChild(b);tags[c.id]=b;
 const g=document.createElementNS(NS,'g'),pa=document.createElementNS(NS,'path'),ci=document.createElementNS(NS,'circle');ci.setAttribute('r','2');g.append(pa,ci);svg.appendChild(g);lines[c.id]={g,p:pa,c:ci}};
const PZ={rot:Math.PI/2,x:0,y:P.y0,e:0,rpm:0,ph:'On the stand'};

if(R){
const T=THREE,PI=Math.PI,LC=h=>new T.Color(h).convertSRGBToLinear();
R.setClearColor(0,0);R.outputEncoding=T.sRGBEncoding;R.toneMapping=T.ACESFilmicToneMapping;R.toneMappingExposure=1.1;
R.shadowMap.enabled=true;R.shadowMap.type=T.PCFSoftShadowMap;
const sc=new T.Scene();cam=new T.PerspectiveCamera(32,1.6,0.02,80);cam.position.set(1.2,0.7,1.4);
ctl=new T.OrbitControls(cam,cv);Object.assign(ctl,{enableDamping:true,dampingFactor:0.09,rotateSpeed:0.7,panSpeed:0.8,minDistance:0.15,maxDistance:9,screenSpacePanning:true,maxPolarAngle:PI*0.53});
ctl.target.set(0,0.35,0);ctl.addEventListener('start',()=>{userCam=true});
// studio: the soft boxes the other pages reflect, a key light that casts the shadows, a cool rim
{const es=new T.Scene(),bm=(c,k)=>new T.MeshBasicMaterial({color:LC(c).multiplyScalar(k),side:T.DoubleSide});
 es.add(new T.Mesh(new T.BoxGeometry(24,14,24),new T.MeshBasicMaterial({color:LC(0x0a2038),side:T.BackSide})));
 const f=new T.Mesh(new T.PlaneGeometry(24,24),bm(0x030d18,1));f.rotation.x=-PI/2;f.position.y=-3;es.add(f);
 const sb=(w,h,x,y,z,c,k)=>{const m=new T.Mesh(new T.PlaneGeometry(w,h),bm(c,k));m.position.set(x,y,z);m.lookAt(0,0,0);es.add(m)};
 sb(10,6,0,6.5,1,0xffffff,7);sb(5,7,-9,2.5,5,0xeaf2ff,5);sb(3,8,9,1.5,-6,0x8ec4ff,6);sb(8,1.2,0,0.2,10,0xcfe2ff,2.5);
 const pm=new T.PMREMGenerator(R);sc.environment=pm.fromScene(es,0.04).texture;pm.dispose()}
sc.add(new T.HemisphereLight(0xcfe0f5,0x0a1c30,0.32));
const key=new T.DirectionalLight(0xffffff,1.45);key.castShadow=true;key.shadow.mapSize.set(2048,2048);
{const c=key.shadow.camera;c.left=-1.4;c.right=1.4;c.top=1.4;c.bottom=-1.4;c.near=0.5;c.far=8}key.shadow.bias=-0.0003;key.shadow.normalBias=0.004;
const rim=new T.DirectionalLight(0x8ec4ff,0.8);rim.position.set(2.2,1.2,-2.6);sc.add(key,key.target,rim);
// floor: a fine grid fading out with distance, a ring marking the stand, and a shadow catcher
{const g=new T.Mesh(new T.PlaneGeometry(14,14).rotateX(-PI/2),new T.ShaderMaterial({transparent:true,depthWrite:false,extensions:{derivatives:true},
  vertexShader:'varying vec3 wp;void main(){vec4 w=modelMatrix*vec4(position,1.0);wp=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
  fragmentShader:`varying vec3 wp;float gr(vec2 p,float s){vec2 c=p/s,w=fwidth(c),g=abs(fract(c-0.5)-0.5)/w;return(1.0-min(min(g.x,g.y),1.0))*(1.0-smoothstep(0.08,0.35,max(w.x,w.y)));}
  void main(){float r=length(wp.xz),f=1.0-smoothstep(0.6,4.2,r);float a=max(gr(wp.xz,0.1)*0.22,gr(wp.xz,0.5)*0.5);
   float ring=(1.0-smoothstep(0.0,0.004,abs(r-0.19)))*0.55;gl_FragColor=vec4(vec3(0.52,0.68,0.86),(a+ring)*f*0.55);}`}));g.renderOrder=-1;sc.add(g)}
{const c=new T.Mesh(new T.PlaneGeometry(6,6).rotateX(-PI/2),new T.ShadowMaterial({opacity:0.5}));c.position.y=0.001;c.receiveShadow=true;sc.add(c)}

// the airframe: attitude group at the centre of gravity > millimetre frame > body. att.rotation.z is π/2 standing nose up and
// 0 lying on its side, nose toward +x
const att=new T.Group(),piv=new T.Group(),body=new T.Group();piv.scale.setScalar(0.001);piv.rotation.y=PI;body.position.x=-260;att.add(piv);piv.add(body);sc.add(att);
const model=Mdl.build(T,{throatMm:P.throatMm});body.add(model.root);MODEL=model;
if(model.plume)model.plume.visible=false;model.setExplode(0);
for(const c of model.comps)mkTag(c);
// points spread over every part, to keep the lowest one on the floor whatever the attitude and however far apart
const SP=[];{const v=new T.Vector3();for(const o of model.pick){if(o.isInstancedMesh||!o.geometry||!o.geometry.attributes.position)continue;
 const pa=o.geometry.attributes.position,st=Math.max(1,Math.floor(pa.count/90));for(let i=0;i<pa.count;i+=st)SP.push(o,v.fromBufferAttribute(pa,i).clone())}}
const wv=new T.Vector3(),bmin=new T.Vector3(),bmax=new T.Vector3();
// lowest point (and the bounds) with the attitude group at height 0
const ground=()=>{att.position.y=0;att.updateMatrixWorld(true);let lo=Infinity;bmin.set(1e9,1e9,1e9);bmax.set(-1e9,-1e9,-1e9);
 for(let i=0;i<SP.length;i+=2){wv.copy(SP[i+1]).applyMatrix4(SP[i].matrixWorld);if(wv.y<lo)lo=wv.y;bmin.min(wv);bmax.max(wv)}return lo};
const CLEAR=0.003;
// height of the attitude group when it floats on its side: high enough that the exploded parts clear the floor, never below the hover
let YS=null;const ySide=()=>{if(YS!==null)return YS;model.setExplode(1);att.rotation.z=0;att.position.x=DRIFT;const lo=ground();
 YS=Math.max(fl(TF).h+0.12,-lo+FCLR);return YS};
let tb=0;const bob=()=>BOB*Math.sin(tb*2.1);
let RPMH=0;

// ---------- the pose at any moment ----------
const pose=()=>{let rot=PI/2,x=0,y=P.y0,e=0,rpm=0,ph='On the stand';
 if(mode==='run'){const f=fl(Math.min(t,TF));y=f.h;rpm=f.rpm;
  ph=t<T1?'Spool-up':t<T1+TC?'Lift-off':t<TF?'Hover':t<TL?'Turning onto its side':t<TX?'On its side':t<TXE?'Disassembly':'Exploded view';
  if(t>=TF){const u=clamp((t-TF)/(TL-TF),0,1),w=ease5(u);
   // it stays in the air: floats sideways and up while it turns over onto its side; the props run down as the parts start to separate
   rpm=f.rpm*(1-ease(clamp((t-TL)/(TX+0.8-TL),0,1)));rot=PI/2*(1-w);x=DRIFT*w;y=f.h+(ySide()-f.h)*w+bob()*w}
  if(t>=TX)e=ease((t-TX)/(TXE-TX))}
 else if(mode==='apart'){rot=0;x=DRIFT;y=ySide()+bob();e=1;ph='Exploded view'}
 else if(mode==='back'){const u=clamp((r-RB1)/(RB2-RB1),0,1);e=1-ease(r/RB1);
  // back together in the air, then it turns upright and settles onto its legs, the props running until it is down
  const w=ease5(u);rot=PI/2*w;x=DRIFT*(1-w);y=ySide()+(P.y0-ySide())*w+bob()*(1-w);
  rpm=RPMH*ease(clamp(r/(RB1*0.7),0,1))*(1-ease(clamp((u-0.8)/0.2,0,1)));ph=r<RB1?'Reassembly':u<1?'Back to the stand':'On the stand'}
 PZ.rot=rot;PZ.x=x;PZ.y=y;PZ.e=e;PZ.rpm=rpm;PZ.ph=ph;return PZ};
// apply a pose: explode, attitude, then lift until nothing goes through the floor
const apply=z=>{model.setExplode(z.e);att.rotation.z=z.rot;att.position.x=z.x;const lo=ground();att.position.y=Math.max(z.y,-lo+CLEAR);att.updateMatrixWorld(true);
 bmin.y+=att.position.y;bmax.y+=att.position.y};

// ---------- camera ----------
// scripted until you take the camera: spherical about the middle of the airframe's bounds, far enough to frame them and the labels
const tg=new T.Vector3(),cp=new T.Vector3(),ctr=new T.Vector3();
const fitD=(rx,ry)=>{const vf=cam.fov*PI/360,hf=Math.atan(Math.tan(vf)*cam.aspect);return Math.max(ry/Math.tan(vf),rx/Math.tan(hf))*1.12};
let azS=28,elS=9,dS=1.6,camInit=false;const tgS=new T.Vector3(0,0.35,0);
// bounds lying on its side and standing on its legs, worked out once. While it turns over the camera frames where it is and where it
// will come to rest, so it closes in as it lands instead of chasing it; standing up works the same way
let FB=null;const fbox=()=>{if(FB)return FB;const keep=[mode,t];
 mode='run';t=TX-0.01;apply(pose());const a=[bmin.clone(),bmax.clone()];mode='idle';apply(pose());const b=[bmin.clone(),bmax.clone()];
 mode=keep[0];t=keep[1];FB={lie:a,stand:b};return FB};
const ulo=new T.Vector3(),uhi=new T.Vector3();
const scripted=(wdt,z)=>{let lo=bmin,hi=bmax;
 const to=mode==='run'&&t>=TF&&t<TX+0.5?'lie':mode==='back'&&r>=RB1?'stand':null;
 if(to){const f=fbox()[to];apply(z);lo=ulo.copy(bmin).min(f[0]);hi=uhi.copy(bmax).max(f[1])}
 ctr.copy(lo).add(hi).multiplyScalar(0.5);const sx=(hi.x-lo.x)/2,sy=(hi.y-lo.y)/2,ex=z.e>0.05;
 const d=fitD(Math.max(sx,0.25)*(ex?1.22:1.3),Math.max(sy,0.2)*(ex?2.05:1.35));
 let az=28,el=9;
 if(mode==='run'){if(t>T1&&t<TF)az=28-40*ease((t-T1)/(TF-T1));if(t>=TF)az=-12+12*ease((t-TF)/(TL-TF));el=t<TF?9+5*ease((t-T1)/TC):14-4*ease((t-TL)/(TXE-TL))}
 if(mode==='apart'){el=10;az=0}
 if(mode==='back'){const u=ease((r-RB1)/(RB2-RB1));el=10-1*u;az=28*u}
 const k=camInit?1-Math.exp(-wdt*4.5):1;camInit=true;
 azS+=(az-azS)*k;elS+=(el-elS)*k;dS+=(d-dS)*k;tgS.lerp(ctr,k);
 const A=azS*PI/180,E=elS*PI/180;tg.copy(tgS);cp.set(Math.sin(A)*Math.cos(E),Math.sin(E),Math.cos(A)*Math.cos(E)).multiplyScalar(dS).add(tg)};
resetCam=()=>{userCam=false};
// ---------- per frame ----------
const pv=new T.Vector3(),av=new T.Vector3();
project=p=>{pv.copy(p).project(cam);if(pv.z>1)return null;return[(pv.x+1)/2*W,(1-pv.y)/2*H]};
apos=c=>body.localToWorld(av.copy(c.apos));
// the bounds on screen, for the label bands
bbox2=()=>{let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;for(let i=0;i<8;i++){pv.set(i&1?bmax.x:bmin.x,i&2?bmax.y:bmin.y,i&4?bmax.z:bmin.z).project(cam);
 const sx=(pv.x+1)/2*W,sy=(1-pv.y)/2*H;x0=Math.min(x0,sx);x1=Math.max(x1,sx);y0=Math.min(y0,sy);y1=Math.max(y1,sy)}return[x0,y0,x1,y1]};
const hiC=new Map(),hiM=m=>{let h=hiC.get(m);if(!h){h=m.clone();if(h.emissive){h.emissive=LC(0x2e8bff);h.emissiveIntensity=.3}hiC.set(m,h)}return h};
let lastSel;
const mats=()=>{if(sel===lastSel)return;lastSel=sel;for(const o of model.pick){const m0=o.userData.m0,m=sel&&o.userData.comp===sel?hiM(m0):m0;if(o.material!==m)o.material=m}};
render=wdt=>{tb+=wdt;const z=pose();apply(z);
 const rps=z.rpm/60,spin=rps>12;
 for(const p of model.props){if(spin)p.g.rotation.x+=p.d*wdt*Math.min(rps,38)*2*PI*(reduce?0.1:1);p.disc.visible=spin&&!reduce&&rps>60}
 scripted(wdt,z);if(!userCam){ctl.target.copy(tg);cam.position.copy(cp)}
 ctl.update();key.position.set(att.position.x-1.2,3.4+att.position.y*0.5,1.6);key.target.position.set(att.position.x,att.position.y*0.5,0);
 mats();R.render(sc,cam);return z};
}

// ---------- labels: every component, in bands above and below the parts, a leader to each ----------
let SZ={},wasNarrow=null;
const layout=()=>{const vis=R&&(mode==='apart'||(mode==='run'&&t>TX+0.3)||(mode==='back'&&r<RB1*0.6));
 const op=!vis?0:mode==='run'?ease((t-TX-0.3)/1.2):mode==='back'?1-ease(r/(RB1*0.6)):1;
 const nw=W<640;if(nw!==wasNarrow){wasNarrow=nw;SZ={};for(const k in tags)tags[k].classList.toggle('n',nw)}
 const show=[];
 for(const c of(MODEL?MODEL.comps:[])){const b=tags[c.id];if(!b)continue;const L=lines[c.id];
  const a=op>0.01&&project(apos(c));if(!a){b.style.visibility='hidden';L.g.style.visibility='hidden';continue}
  if(!SZ[c.id])SZ[c.id]=[b.offsetWidth,b.offsetHeight];show.push({c,a:a.slice(),b,L,w:SZ[c.id][0],h:SZ[c.id][1]})}
 if(!show.length)return;
 const[,by0,,by1]=bbox2(),mid=(by0+by1)/2,rowH=(show[0].h||16)+3,gap=nw?6:12,pad=nw?4:10;
 // above or below by where the point sits; then each label takes the nearest row in its band where it fits
 const bands={u:[],d:[]};for(const q of show)(q.a[1]<mid?bands.u:bands.d).push(q);
 while(bands.u.length>bands.d.length+3){bands.u.sort((p,q)=>q.a[1]-p.a[1]);bands.d.push(bands.u.shift())}
 while(bands.d.length>bands.u.length+3){bands.d.sort((p,q)=>p.a[1]-q.a[1]);bands.u.push(bands.d.shift())}
 for(const side of['u','d']){const B=bands[side];B.sort((p,q)=>p.a[0]-q.a[0]);const rows=[];
  // rows that fit on screen in this band; past them a label may slide any distance along a row
  const kMax=Math.max(1,Math.floor(side==='u'?(by0-gap-(nw?92:62))/rowH:(H-4-by1-gap)/rowH));
  for(const q of B){const x0=clamp(q.a[0]-q.w/2,6,W-q.w-6);let k=0,x=x0,done=false;
   // nearest row where it fits at its point or slid a little along the row
   for(const slide of[nw?40:110,1e9]){for(k=0;k<(slide>1e8?kMax:Math.min(14,kMax));k++){const row=rows[k]||(rows[k]=[]);let ok=false;
    for(const c of[x0,...row.map(o=>o[1]+pad),...row.map(o=>o[0]-pad-q.w)].sort((p,q)=>Math.abs(p-x0)-Math.abs(q-x0))){
     if(Math.abs(c-x0)>slide||c<6||c>W-q.w-6)continue;if(!row.some(o=>c<o[1]+pad&&c+q.w+pad>o[0])){x=c;ok=true;break}}
    if(ok){row.push([x,x+q.w]);done=true;break}}if(done)break}
   if(!done)k=Math.min(k,kMax-1);
   q.x=x;q.y=side==='u'?Math.max(nw?92:62,by0-gap-q.h-k*rowH):Math.min(H-q.h-4,by1+gap+k*rowH);q.side=side}}
 for(const q of show){q.b.style.visibility='visible';q.L.g.style.visibility='visible';q.b.style.transform=`translate(${Math.round(q.x)}px,${Math.round(q.y)}px)`;
  q.b.style.opacity=op;q.L.g.style.opacity=op*(sel&&sel!==q.c?0.35:1);q.b.classList.toggle('on',sel===q.c);
  const lx=clamp(q.a[0],q.x+4,q.x+q.w-4),ly=q.side==='u'?q.y+q.h:q.y;
  q.L.p.setAttribute('d',`M${q.a[0].toFixed(1)} ${q.a[1].toFixed(1)}L${lx.toFixed(1)} ${ly.toFixed(1)}`);q.L.c.setAttribute('cx',q.a[0].toFixed(1));q.L.c.setAttribute('cy',q.a[1].toFixed(1))}};

// ---------- the note for a component ----------
const esc=s=>String(s).replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]));
const select=c=>{sel=c;const p=c&&PARTOF[c.id];if(!p){sel=null;info.hidden=true;return}
 info.innerHTML=`<div class="sih"><span class="cap1">${esc(SYSN[c.id]||'')}</span><button class="btn txt six" data-x>Close</button></div>
<h3>${esc(p.name)}</h3><p class="sis">${p.qty>1?p.qty+' × '+fmt(p.mass/p.qty,p.mass/p.qty<10?1:0)+' g':fmt(p.mass)+' g'} · ${fmt(p.x)} mm from the nose</p>
<dl><dt>Function</dt><dd>${esc(p.fn)}</dd><dt>Material</dt><dd>${esc(p.mat)}</dd></dl>`;info.hidden=false};
info.addEventListener('click',e=>{if(e.target.closest('[data-x]'))select(null)});

// ---------- the tap ----------
// a tap (not a drag) on the view starts the sequence when it stands, and puts it back together once it is apart
const tap=()=>{if(sel)select(null);if(mode==='idle'){mode='run';t=0;resetCam()}else if(mode==='apart'){mode='back';r=0;resetCam()}};
{let down=null;cv.addEventListener('pointerdown',e=>{down=[e.clientX,e.clientY,performance.now()]});
 cv.addEventListener('pointerup',e=>{if(!down)return;const m=Math.hypot(e.clientX-down[0],e.clientY-down[1]),dt=performance.now()-down[2];down=null;if(m<6&&dt<600)tap()});
 cv.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();tap()}})}
document.addEventListener('keydown',e=>{if(window.DART_TAB==='cronus'&&e.key==='Escape'&&sel)select(null)});

// ---------- HUD ----------
const hud=z=>{const f=mode==='run'&&t<TF?fl(t):null,D='–';text('s-ph',z.ph);
 el('shl').classList.toggle('off',!f);el('s-ph').classList.toggle('boost',!!f&&t>=T1);
 const hgt=mode==='run'?(f?f.h-P.y0:null):mode==='idle'?0:null;
 el('s-hs').classList.toggle('nu',hgt===null);text('s-alt',hgt===null?D:fmt(hgt,2));text('s-vz',f?fmt(Math.abs(f.v)<0.005?0:f.v,2):D);text('s-th',f?fmt(f.T,1):D);text('s-tw',f?fmt(f.T/FX.W,2):D);
 text('s-thr',f?fmt(f.thr*100):D);text('s-rpm',f?fmt(f.rpm/1000,1):D);
 const h=!R?'':mode==='idle'?'Tap to launch':mode==='apart'?'Tap to put it back together':'';if(hint.textContent!==h)hint.textContent=h;hint.classList.toggle('on',!!h&&(info.hidden||innerWidth>=700))};

// ---------- sizes and the frame ----------
const size=()=>{const w=view.clientWidth,h=view.clientHeight,d=Math.min(devicePixelRatio||1,2);if(w===W&&h===H&&d===dpr)return;W=w;H=h;dpr=d;
 if(R){R.setPixelRatio(d);R.setSize(W,H,false);cam.aspect=W/H;cam.updateProjectionMatrix()}svg.setAttribute('viewBox',`0 0 ${W} ${H}`)};
let was=false;
const loop=now=>{requestAnimationFrame(loop);const wdt=clamp((now-last)/1000,0,0.05);last=now;
 if(window.DART_TAB!=='cronus'){was=false;return}
 // every visit starts on the stand, waiting for a tap
 if(!was){was=true;mode='idle';t=0;r=0;select(null);resetCam()}
 size();if(!W)return;
 if(mode==='run'){t+=wdt;if(t>=TEND)mode='apart'}
 else if(mode==='back'){r+=wdt;if(r>=RB2){mode='idle';r=0}}
 const z=R?render(wdt):(PZ.ph=mode==='apart'?'Exploded view':'On the stand',PZ);
 layout();hud(z)};
flyOff();RPMH=fl(TF).rpm;
window.addEventListener('dart-env',flyOff);
window.addEventListener('dart-tab',()=>{last=performance.now()});
if(document.fonts&&document.fonts.load)document.fonts.load('500 12px "Hanken Grotesk"').then(()=>{SZ={}}).catch(()=>{});
requestAnimationFrame(loop);
}
