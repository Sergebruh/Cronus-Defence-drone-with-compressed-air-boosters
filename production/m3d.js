{
const $=s=>document.querySelector(s);
const view=$('#view'),cv=$('#cv'),nogl=$('#nogl');
const fail=()=>{nogl.hidden=false;cv.style.display='none';document.querySelector('.ctl').hidden=true;$('#ov').classList.add('off')};
let R=null;
if(window.THREE&&THREE.OrbitControls){try{R=new THREE.WebGLRenderer({canvas:cv,antialias:true,alpha:true})}catch(e){R=null}}
if(!R)fail();else{
const T=THREE,D2=Math.PI/180;
R.setPixelRatio(Math.min(devicePixelRatio,2));
const sc=new T.Scene();
const cam=new T.PerspectiveCamera(35,1,5,20000);
const HOME=new T.Vector3(-640,360,820);
cam.position.copy(HOME);
const ctl=new T.OrbitControls(cam,cv);
ctl.enableDamping=true;ctl.minDistance=220;ctl.maxDistance=2600;ctl.enablePan=true;
sc.add(new T.HemisphereLight(0xffffff,0x202840,0.95));
const sun=new T.DirectionalLight(0xffffff,0.95);sun.position.set(-400,700,500);sc.add(sun);
const rim=new T.DirectionalLight(0x9fb6ff,0.45);rim.position.set(500,-100,-500);sc.add(rim);
const grid=new T.GridHelper(1600,32,0x5f7cff,0x5f7cff);grid.material.transparent=true;grid.material.opacity=.22;grid.position.y=-345;sc.add(grid);

const M=(c,o={})=>new T.MeshStandardMaterial(Object.assign({color:c,roughness:.5,metalness:.2},o));
const mat={
 carbon:M(0x23262d,{roughness:.45,metalness:.35}),
 shell:M(0xf2f5ff,{roughness:.7,transparent:true,opacity:.22,side:T.DoubleSide,depthWrite:false}),
 tank:M(0x3b414d,{roughness:.35,metalness:.5,transparent:true,opacity:.42,depthWrite:false}),
 air:M(0x7fe3ff,{emissive:0x2bb8e8,emissiveIntensity:.7,roughness:.3,transparent:true,opacity:.6}),
 band:M(0xd93a20,{roughness:.5}),
 alu:M(0xcbd1dc,{roughness:.28,metalness:.85}),
 brass:M(0xc9a24a,{roughness:.3,metalness:.85}),
 motor:M(0x8d939f,{roughness:.35,metalness:.8}),
 bell:M(0x1d2333,{roughness:.4,metalness:.6}),
 prop:M(0x101114,{roughness:.6,transparent:true,opacity:.9}),
 disc:new T.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.07,side:T.DoubleSide,depthWrite:false}),
 batt:M(0xe8b53a,{roughness:.6}),
 pcb:M(0x1f7a4a,{roughness:.6}),
 black:M(0x15171c,{roughness:.6}),
 tpu:M(0xd93a20,{roughness:.8})
};
const glow=M(0x7fe3ff,{emissive:0x2bb8e8,emissiveIntensity:.9,roughness:.3});
const sel=M(0xff7a52,{emissive:0xff4a1f,emissiveIntensity:.45,roughness:.4});

const craft=new T.Group();sc.add(craft);
const body=new T.Group();body.position.x=-260;craft.add(body);
const G={};
for(const k of ['front','motors','mid','wing','pod','tail'])body.add(G[k]=new T.Group());
const picks=[];
const add=(geo,m,id,grp,x=0,y=0,z=0)=>{const o=new T.Mesh(geo,m);o.position.set(x,y,z);o.userData.id=id;o.userData.m=m;G[grp].add(o);if(id)picks.push(o);return o};
const lathe=pts=>new T.LatheGeometry(pts.map(([r,x])=>new T.Vector2(r,x)),48).rotateZ(-Math.PI/2);
const cylX=(r,len,seg=32)=>new T.CylinderGeometry(r,r,len,seg).rotateZ(Math.PI/2);
const rod=(a,b,r,m,id,grp)=>{const d=new T.Vector3().subVectors(b,a);const o=add(new T.CylinderGeometry(r,r,d.length(),12),m,id,grp);o.position.copy(a).addScaledVector(d,.5);o.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),d.normalize());return o};

// shell in three pieces
const nose=[];for(let i=0;i<=16;i++){const t=i/16;nose.push([47.5*Math.sqrt(1-(1-t)**2),70*t])}nose.push([47.5,165]);
const shells=[add(lathe(nose),mat.shell,'A1','front'),add(lathe([[47.5,165],[47.5,430]]),mat.shell,'A1','mid'),add(lathe([[47.5,430],[13,540]]),mat.shell,'A1','tail')];

// nose electronics
add(new T.BoxGeometry(18,20,20),mat.black,'E4','front',16);
add(cylX(6,6),mat.alu,'E4','front',5);
add(new T.BoxGeometry(30,34,34),mat.pcb,'E1','front',50);
add(new T.BoxGeometry(82,40,36),mat.batt,'P4','front',115);
add(new T.BoxGeometry(14,10,24),mat.black,'E3','front',58,24);
for(const x of [68,166])add(new T.CylinderGeometry(46,46,2,40).rotateZ(Math.PI/2),mat.carbon,'A2',x<100?'front':'motors',x);

// motor plate, motors, props
add(new T.TorusGeometry(53,6,8,48).rotateY(Math.PI/2),mat.carbon,'A3','motors',168);
const props=[];
for(let k=0;k<4;k++){
 const a=Math.PI/4+k*Math.PI/2,c=Math.cos(a),s=Math.sin(a);
 const arm=add(new T.BoxGeometry(4,95,22),mat.carbon,'A3','motors',168,94.5*c,94.5*s);arm.rotation.x=a;
 add(cylX(14,12),mat.motor,'P1','motors',170,142*c,142*s);
 add(cylX(14.5,10),mat.bell,'P1','motors',159,142*c,142*s);
 add(cylX(2.5,14),mat.alu,'P1','motors',150,142*c,142*s);
 const pg=new T.Group();pg.position.set(150,142*c,142*s);G.motors.add(pg);
 const bl=new T.Mesh(new T.BoxGeometry(3,178,13),mat.prop);bl.userData.id='P2';bl.userData.m=mat.prop;pg.add(bl);picks.push(bl);
 const d=new T.Mesh(new T.CircleGeometry(89,48).rotateY(Math.PI/2),mat.disc);pg.add(d);
 props.push({g:pg,d:k%2?1:-1,disc:d});
}

// tank
const tk=[];for(let i=0;i<=10;i++){const t=i/10*Math.PI/2;tk.push([44.5*Math.sin(t),219.5-44.5*Math.cos(t)])}
for(let i=0;i<=10;i++){const t=i/10*Math.PI/2;tk.push([Math.max(12,44.5*Math.cos(t)),348.5+44.5*Math.sin(t)])}
add(lathe(tk.map(([r,x])=>[Math.max(0,r-3.5),x])),mat.air,'AIR','mid');
add(lathe(tk),mat.tank,'B1','mid');
add(cylX(45,14),mat.band,'B1','mid',284);
for(const x of [215,355])add(new T.TorusGeometry(45.5,2.2,8,40).rotateY(Math.PI/2),mat.tpu,'A6','mid',x);

// wing
const w=add(new T.BoxGeometry(108,5,324),mat.carbon,'A4','wing',309);w.rotation.z=-2*D2;

// air pod
add(cylX(16,36),mat.alu,'B2','pod',411);
add(new T.CylinderGeometry(8,8,6,24).rotateX(Math.PI/2),mat.alu,'B2','pod',411,0,19);
add(new T.CircleGeometry(6.5,24),M(0xffffff),'B2','pod',411,0,22.1);
add(cylX(10,14),mat.bell,'B3','pod',437);
add(cylX(4,78),mat.alu,'B5','pod',483);
add(new T.CylinderGeometry(5,5,20,16),mat.brass,'B4','pod',457,13);
add(new T.SphereGeometry(9,24,16),mat.brass,'B6','pod',475);
add(new T.CylinderGeometry(1.5,1.5,12,8),mat.alu,'B6','pod',475,12);
add(new T.BoxGeometry(28,14,18),mat.black,'B7','pod',476,24);
add(lathe([[4,522],[6,522],[6,540],[3.7,540],[1.75,533],[3,527],[4,524]]),mat.alu,'B8','pod');

// tail bulkhead and legs
add(new T.CylinderGeometry(31,31,2,40).rotateZ(Math.PI/2),mat.carbon,'A2','tail',500);
for(let k=0;k<4;k++){const a=Math.PI/4+k*Math.PI/2,c=Math.cos(a),s=Math.sin(a);
 rod(new T.Vector3(495,33*c,33*s),new T.Vector3(585,84*c,84*s),2.5,mat.carbon,'A5','tail');
 add(new T.SphereGeometry(6,16,12),mat.tpu,'A5','tail',588,86*c,86*s);}

// plume
const plM=new T.MeshBasicMaterial({color:0xd8f2ff,transparent:true,opacity:0,blending:T.AdditiveBlending,depthWrite:false});
const plume=new T.Mesh(new T.ConeGeometry(34,320,32,1,true).rotateZ(Math.PI/2),plM);plume.position.x=540+160;G.pod.add(plume);
const shock=new T.Mesh(new T.ConeGeometry(14,120,24,1,true).rotateZ(Math.PI/2),plM);shock.position.x=540+60;G.pod.add(shock);

// explode offsets
const EX={front:[-230,0,0],motors:[-110,0,0],mid:[0,0,0],wing:[0,150,0],pod:[170,-120,0],tail:[300,0,0]};
let ex=0;const setEx=v=>{ex=v;for(const k in EX)G[k].position.set(EX[k][0]*v,EX[k][1]*v,EX[k][2]*v)};

// shell mode
let shM='ghost';
const setSh=m=>{shM=m;for(const o of shells){o.visible=m!=='off';if(o.material!==sel){o.material=o.userData.m}}
 mat.shell.opacity=m==='solid'?1:.22;mat.shell.depthWrite=m==='solid';mat.shell.transparent=m!=='solid';mat.shell.needsUpdate=true;
 document.querySelectorAll('[data-sh]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.sh===m))};

// attitude
const POSE=[-90*D2,-40*D2,0];let poseT=0;
const setPose=i=>{poseT=POSE[i];document.querySelectorAll('[data-at]').forEach(b=>b.setAttribute('aria-pressed',+b.dataset.at===i))};

// selection
const P=Object.fromEntries((window.DART_PARTS||[]).filter(r=>r.length>1).map(r=>[r[0],r]));
let cur=null;
const pick=id=>{cur=id;for(const o of picks)o.material=o.userData.id===id?sel:(firing&&AIRP.includes(o.userData.id)?glow:o.userData.m);
 for(const l of labels)l.b.classList.toggle('on',l.id===id);
 const r=P[id];
 $('#iname').textContent=r?`${r[0]==='AIR'?'':r[0]+'  '}${r[1]}, about $${r[5]}`:'Tap any part';
 $('#ispec').innerHTML=r?`${r[2]}. Qty ${r[3]}, ${r[4]}.`:'Drag to turn it, scroll or pinch to zoom.';};
const AN=[['E4','front',8,0,0],['E1','front',50,17,0],['E3','front',58,29,0],['P4','front',115,20,0],['A2','front',68,0,-46],
['A3','motors',168,67,67],['P1','motors',165,100,-100],['P2','motors',150,-100,-100],
['A1','mid',300,47,0],['B1','mid',250,0,44],['AIR','mid',300,0,0],['A6','mid',355,-40,20],['A4','wing',309,0,150],
['B2','pod',411,16,0],['B3','pod',437,10,0],['B4','pod',457,23,0],['B5','pod',500,4,0],['B6','pod',475,-9,0],['B7','pod',476,31,0],['B8','pod',536,0,0],['A5','tail',585,60,60]];
const ov=$('#ov'),lb=$('#lb'),NS='http://www.w3.org/2000/svg';
const labels=AN.filter(a=>P[a[0]]).map(([id,g,x,y,z])=>{const o=new T.Object3D();o.position.set(x,y,z);G[g].add(o);
 const r=P[id],b=document.createElement('button');b.type='button';b.innerHTML=(id==='AIR'?'':`<i>${id}</i>`)+r[1]+`<em>$${r[5]}</em>`;
 if(id==='AIR')b.className='air';b.addEventListener('click',()=>pick(id));lb.appendChild(b);
 const gg=document.createElementNS(NS,'g');if(id==='AIR')gg.setAttribute('class','air');const ln=document.createElementNS(NS,'line'),c=document.createElementNS(NS,'circle');c.setAttribute('r',3);gg.append(ln,c);ov.appendChild(gg);
 return{id,o,b,ln,c,gg,w:0}});
let showLab=true;const labB=$('#lab');labB.addEventListener('click',()=>{showLab=!showLab;labB.setAttribute('aria-pressed',showLab);lb.classList.toggle('off',!showLab);ov.classList.toggle('off',!showLab)});
const v3=new T.Vector3();
const layout=()=>{if(!showLab)return;const W=view.clientWidth,H=view.clientHeight;
 v3.set(0,0,0).project(cam);const cy=(1-v3.y)/2*H;const bands=[[],[]];
 for(const l of labels){l.o.getWorldPosition(v3);v3.project(cam);l.sx=(v3.x+1)/2*W;l.sy=(1-v3.y)/2*H;
  const vis=v3.z<1&&(l.id!=='A1'||shM!=='off');l.b.style.display=l.gg.style.display=vis?'':'none';if(!vis)continue;
  if(!l.w)l.w=l.b.offsetWidth;bands[l.sy<cy?0:1].push(l)}
 bands.forEach((bd,t)=>{bd.sort((a,b)=>a.sx-b.sx);const lv=[];
  for(const l of bd){const x=Math.max(6,Math.min(W-l.w-6,l.sx-l.w/2));let k=0;while(k<lv.length&&lv[k]>x-6)k++;lv[k]=x+l.w;
   const y=t===0?10+k*30:H-34-k*30;l.b.style.transform=`translate(${x}px,${y}px)`;
   l.ln.setAttribute('x1',l.sx);l.ln.setAttribute('y1',l.sy);l.ln.setAttribute('x2',x+l.w/2);l.ln.setAttribute('y2',t===0?y+23:y);
   l.c.setAttribute('cx',l.sx);l.c.setAttribute('cy',l.sy)}})};

const ray=new T.Raycaster(),ptr=new T.Vector2();let down=null;
cv.addEventListener('pointerdown',e=>{down=[e.clientX,e.clientY]});
cv.addEventListener('pointerup',e=>{if(!down||Math.hypot(e.clientX-down[0],e.clientY-down[1])>6)return;
 const b=cv.getBoundingClientRect();ptr.set((e.clientX-b.left)/b.width*2-1,-(e.clientY-b.top)/b.height*2+1);
 ray.setFromCamera(ptr,cam);
 const list=picks.filter(o=>o.visible&&(o.userData.id!=='A1'||shM==='solid'));
 const h=ray.intersectObjects(list,false)[0];pick(h?h.object.userData.id:null)});

// controls
document.querySelectorAll('[data-sh]').forEach(b=>b.addEventListener('click',()=>setSh(b.dataset.sh)));
document.querySelectorAll('[data-at]').forEach(b=>b.addEventListener('click',()=>setPose(+b.dataset.at)));
$('#ex').addEventListener('input',e=>{const v=+e.target.value,d=cam.position.clone().sub(ctl.target);d.setLength(d.length()*(1+.55*v)/(1+.55*ex));cam.position.copy(ctl.target).add(d);setEx(v);if(+e.target.value>.05&&shM==='solid')setSh('ghost')});
const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
let spin=!reduce;const spinB=$('#spin');spinB.setAttribute('aria-pressed',spin);
spinB.addEventListener('click',()=>{spin=!spin;spinB.setAttribute('aria-pressed',spin)});
let fireT=-1,firing=false;const AIRP=['B2','B3','B5','B6','B8'];const fireB=$('#fire');
const setGlow=on=>{firing=on;for(const o of picks)if(AIRP.includes(o.userData.id)&&o.material!==sel)o.material=on?glow:o.userData.m};
fireB.addEventListener('click',()=>{fireT=0;fireB.disabled=true;setGlow(true)});
$('#home').addEventListener('click',()=>{cam.position.copy(HOME);ctl.target.set(0,0,0)});

const size=()=>{const w=view.clientWidth,h=view.clientHeight;R.setSize(w,h,false);cam.aspect=w/h;cam.updateProjectionMatrix()};
const ro=new ResizeObserver(size);ro.observe(view);
{const w=view.clientWidth;if(w<900)HOME.multiplyScalar(w<520?1.75:1.3);cam.position.copy(HOME)}

let last=performance.now();
const loop=now=>{const dt=Math.min(.05,(now-last)/1000);last=now;
 craft.rotation.z+=(poseT-craft.rotation.z)*Math.min(1,dt*4);
 for(const p of props){if(spin){p.g.rotation.x+=p.d*dt*38;p.disc.visible=true}else p.disc.visible=false}
 if(fireT>=0){fireT+=dt;const k=fireT<3.6?Math.max(.35,1-fireT/3.6*.65):Math.max(0,1-(fireT-3.6)*3);
  plM.opacity=.55*k*(reduce?1:(.85+.15*Math.random()));plume.scale.set(1,.6+.4*k,.6+.4*k);
  mat.air.opacity=.6*Math.max(.15,1-Math.min(fireT,3.6)/3.6*.85);
  if(fireT>3.8&&firing)setGlow(false);
  if(fireT>5.5){fireT=-1;plM.opacity=0;mat.air.opacity=.6;fireB.disabled=false}}
 ctl.update();R.render(sc,cam);layout();requestAnimationFrame(loop)};
setSh('ghost');setPose(2);setEx(+$('#ex').value);size();requestAnimationFrame(loop);
}
}
