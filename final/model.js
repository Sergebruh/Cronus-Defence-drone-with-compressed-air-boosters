// Cronus airframe as separate component meshes, in millimetres in the body frame: nose tip at x = 0, nozzle exit at x = 540,
// y and z across the body, rotor arms at 45 degrees. Every component is its own group, so the exploded view moves real parts.
// PARTS is the component table: quantity, material, mass and the station of its centre of mass. The masses add up to the
// figures the flight physics uses (1.02 kg airframe, 0.60 kg tank and regulator) and put the centre of gravity 260 mm from the nose.
(function(root){
const PARTS=[
 {id:'pitot',name:'Pitot probe',qty:1,mat:'Stainless steel tube, 3 mm',mass:5,x:-14,fn:'Airspeed sensor. Total-pressure port ahead of the nose, read by the flight controller.'},
 {id:'nose',name:'Nose cone',qty:1,mat:'Carbon fibre, 0.35 mm skin',mass:22,x:42,fn:'Elliptical fairing over the avionics bay. Carries the camera window.'},
 {id:'cam',name:'Camera module',qty:1,mat:'19 mm sensor board, glass lens',mass:11,x:26,fn:'Forward camera, canted 30° down so the horizon stays in frame in cruise.'},
 {id:'gnss',name:'GNSS module',qty:1,mat:'Ceramic patch antenna on FR-4',mass:9,x:40,fn:'Position and ground speed. Sits under the upper skin with a clear view of the sky in cruise.'},
 {id:'fc',name:'Flight controller',qty:1,mat:'H7 processor, IMU and barometer',mass:9,x:50,fn:'Runs the tailsitter control loops and the boost valve logic.'},
 {id:'pdb',name:'Power distribution board',qty:1,mat:'FR-4, 2 oz copper',mass:12,x:61,fn:'Feeds the four speed controllers from the pack and measures pack current.'},
 {id:'chassis',name:'Main chassis',qty:1,mat:'Carbon plate, 2 mm',mass:58,x:173,fn:'Three bulkheads, the battery tray and two rails. Every load path into the shell goes through it.'},
 {id:'batt',name:'Battery',qty:1,mat:'LiPo, 6S 1400 mAh, 22.2 V',mass:235,x:118,fn:'Powers the four motors and the avionics. Drains in about 47 s at full throttle.'},
 {id:'lead',name:'Battery lead and connector',qty:1,mat:'12 AWG silicone wire, XT60',mass:14,x:70,fn:'Carries up to 180 A from the pack to the distribution board.'},
 {id:'rx',name:'Receiver',qty:1,mat:'2.4 GHz, two antennas',mass:3,x:145,fn:'Radio link for control, arming and the boost command.'},
 {id:'shell',name:'Fuselage shell',qty:2,mat:'Carbon fibre, 0.35 mm skin',mass:56,x:250,len:360,fn:'95 mm outer diameter. Two halves, split along the wing line, close over the tank and electronics.'},
 {id:'wing',name:'Stub wing',qty:2,mat:'Carbon skin on a foam core',mass:42,x:300,fn:'350 cm² in total, 9 % thick symmetric section. Carries the weight in cruise so the props can push forward.'},
 {id:'ring',name:'Motor mount ring',qty:1,mat:'7075 aluminium',mass:22,x:178,fn:'Clamps round the shell and takes the four arms.'},
 {id:'arms',name:'Carbon fibre arm',qty:4,mat:'Carbon tube, 10 mm',mass:36,x:178,ry:66,fn:'Holds each motor 142 mm off the axis, clear of the shell.'},
 {id:'esc',name:'Electronic speed controller',qty:4,mat:'45 A, three-phase bridge',mass:36,x:186,ry:64,fn:'Commutates one motor. Mounted on the arm, in the propeller wash, for cooling.'},
 {id:'mount',name:'Motor mount',qty:4,mat:'7075 aluminium',mass:20,x:176,ry:100,fn:'Clamps on the arm tip and carries the motor on four screws.'},
 {id:'motor',name:'Electric motor',qty:4,mat:'Brushless outrunner, 2806.5',mass:152,x:162,ry:100,fn:'About 27 N of static thrust each on 6S (estimate).'},
 {id:'prop',name:'Propeller',qty:4,mat:'7 × 7.5 in, glass-filled nylon',mass:24,x:150,ry:100,fn:'178 mm diameter, 95 m/s pitch speed. Opposite pairs turn in opposite directions.'},
 {id:'wires',name:'Wiring harness and connectors',qty:1,mat:'Silicone wire, 16 to 26 AWG',mass:26,x:170,fn:'Motor phases, power trunk and the valve servo lead.'},
 {id:'fast',name:'Structural fasteners',qty:32,mat:'M3 steel socket-head screws',mass:23,x:198,fn:'Sixteen hold the motors, twelve the bulkheads, four clamp the mount ring.'},
 {id:'tank',name:'Air tank',qty:1,mat:'Carbon-wrapped aluminium liner',mass:440,x:284,len:218,fn:'0.8 L at up to 310 bar. Holds 273 g of air at the baseline fill.'},
 {id:'cradle',name:'Tank cradle',qty:2,mat:'TPU, printed',mass:14,x:285,fn:'Centres the tank in the shell and isolates it from vibration.'},
 {id:'reg',name:'Regulator',qty:1,mat:'Aluminium body, piston type',mass:160,x:414,fn:'Drops tank pressure to the 40 bar set pressure the nozzle is sized for.'},
 {id:'ptx',name:'Pressure transducer',qty:1,mat:'Stainless steel, 0 to 400 bar',mass:8,x:416,fn:'Tank pressure sensor on the high-pressure port. Lets the controller refuse a boost on a low tank.'},
 {id:'valve',name:'Ball valve',qty:1,mat:'Stainless steel, full bore',mass:46,x:450,fn:'A quarter turn in 0.10 s opens the line. The bore matches the line, so only the throat restricts the flow.'},
 {id:'servo',name:'Valve servo',qty:1,mat:'Metal-gear micro servo',mass:21,x:449,fn:'Turns the ball valve through a pushrod on the boost command.'},
 {id:'line',name:'Feed line',qty:1,mat:'Aluminium tube, 8 mm',mass:14,x:492,fn:'Carries regulated air from the valve to the nozzle.'},
 {id:'nozzle',name:'Nozzle',qty:1,mat:'7075 aluminium',mass:18,x:531,fn:'Convergent-divergent, area ratio 4.47. The throat diameter is a design value on the Propulsion page.'},
 {id:'tail',name:'Tail cone',qty:1,mat:'Carbon fibre, 0.35 mm skin',mass:36,x:478,fn:'Fairs the body down to the nozzle and takes the landing leg sockets.'},
 {id:'legs',name:'Landing leg',qty:4,mat:'Carbon rod, TPU foot',mass:48,x:540,ry:40,fn:'The airframe stands on its tail on these four legs.'}
];
const AIRX=284,TANKLEN=218;
// mass (kg), centre of gravity (mm from the nose) and pitch inertia about it (kg m^2) with mair kg of air in the tank
function massProps(mair){
  let m=mair*1000,mx=m*AIRX;for(const p of PARTS){m+=p.mass;mx+=p.mass*p.x}
  const cg=mx/m;let I=mair*1000*((AIRX-cg)*(AIRX-cg)+TANKLEN*TANKLEN/20);
  for(const p of PARTS)I+=p.mass*((p.x-cg)*(p.x-cg)+(p.ry||0)*(p.ry||0)+(p.len||0)*(p.len||0)/12);
  return{m:m/1000,cg,Iyy:I*1e-9}}

function build(T,o){
o=o||{};const lite=!!o.lite,PI=Math.PI;
const LC=h=>new T.Color(h).convertSRGBToLinear();
// ---------- textures drawn once ----------
const tex=(w,h,draw,rx,ry)=>{const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'));const t=new T.CanvasTexture(c);t.encoding=T.sRGBEncoding;
  if(rx){t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(rx,ry)}t.anisotropy=4;return t};
const twill=(rx,ry)=>tex(64,64,g=>{g.fillStyle='#1b1f25';g.fillRect(0,0,64,64);
  for(let y=0;y<8;y++)for(let x=0;x<8;x++){const k=(x+y)%4;g.fillStyle=k<2?'#2b313a':'#15181d';g.fillRect(x*8,y*8,8,8);
   g.fillStyle=k<2?'rgba(255,255,255,.07)':'rgba(0,0,0,.25)';if(k<2)g.fillRect(x*8,y*8,8,2);else g.fillRect(x*8,y*8,2,8)}},rx,ry);
// ---------- materials ----------
const std=(c,r,m,x)=>new T.MeshStandardMaterial(Object.assign({color:LC(c),roughness:r,metalness:m},x||{}));
const phy=(c,r,m,x)=>new T.MeshPhysicalMaterial(Object.assign({color:LC(c),roughness:r,metalness:m},x||{}));
const M={
 paint:phy(o.shell||0x1a66d6,.3,.25,{clearcoat:1,clearcoatRoughness:.08}),
 carbon:phy(0xffffff,.42,.2,{clearcoat:.7,clearcoatRoughness:.22,map:twill(10,10)}),
 carbonS:phy(0xffffff,.42,.2,{clearcoat:.7,clearcoatRoughness:.22,map:twill(3,3)}),
 wrap:phy(0xffffff,.36,.25,{clearcoat:1,clearcoatRoughness:.12,map:twill(26,18)}),
 alu:std(0xc3ccd6,.3,1),aluD:std(0x6f7b88,.38,1),steel:std(0xe2e7ec,.2,1),
 anod:std(0x14181d,.36,.9),copper:std(0xc27a45,.35,1),gold:std(0xd2b168,.3,1),
 pcb:std(0x0c2440,.55,.1),chip:std(0x0b0d10,.5,.2),plastic:std(0x0e1114,.6,0),tpu:std(0x1d232a,.9,0),
 white:phy(0xeef2f6,.35,0,{clearcoat:.6,clearcoatRoughness:.2}),cream:std(0xd8d3c6,.6,0),shrink:std(0x161b21,.5,0),
 lens:phy(0x05070a,.04,.1,{clearcoat:1,clearcoatRoughness:.02}),wire:std(0x12161b,.7,0),
 air:new T.MeshStandardMaterial({color:LC(0x8fd0ff),emissive:LC(0x3f9cf0),emissiveIntensity:.7,roughness:.3,metalness:0,transparent:true,opacity:.7,depthWrite:false}),
 glow:new T.MeshStandardMaterial({color:LC(0x8fd0ff),emissive:LC(0x4aa6ff),emissiveIntensity:1.4,roughness:.3,metalness:0}),
 ghost:phy(o.shell||0x1a66d6,.2,.1,{transparent:true,opacity:.16,depthWrite:false,side:T.DoubleSide,clearcoat:1,clearcoatRoughness:.1}),
 tankGhost:phy(0x8a99aa,.3,.4,{transparent:true,opacity:.3,depthWrite:false}),
 blur:new T.MeshBasicMaterial({map:tex(128,128,g=>{const r=g.createRadialGradient(64,64,6,64,64,64);r.addColorStop(0,'rgba(255,255,255,0)');r.addColorStop(.25,'rgba(210,228,246,.20)');r.addColorStop(.8,'rgba(210,228,246,.30)');r.addColorStop(.97,'rgba(235,244,255,.42)');r.addColorStop(1,'rgba(235,244,255,0)');g.fillStyle=r;g.fillRect(0,0,128,128)}),transparent:true,depthWrite:false,side:T.DoubleSide,toneMapped:false})
};
// ---------- geometry helpers ----------
const lathe=(pts,seg=48)=>new T.LatheGeometry(pts.map(p=>new T.Vector2(p[0],p[1])),seg).rotateZ(-PI/2);   // [radius, station]
const cx=(r,len,seg=32)=>new T.CylinderGeometry(r,r,len,seg).rotateZ(PI/2);
const cy=(r,len,seg=24)=>new T.CylinderGeometry(r,r,len,seg);
const cz=(r,len,seg=24)=>new T.CylinderGeometry(r,r,len,seg).rotateX(PI/2);
const box=(a,b,c)=>new T.BoxGeometry(a,b,c);
const mkGeo=(pos,idx,uv)=>{const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));if(uv)g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();return g};
// make the first triangle face away from (cx0,cy0,cz0); a loft keeps one winding, so this fixes all of it
const outward=(pos,idx,c)=>{const a=idx[0]*3,b=idx[1]*3,d=idx[2]*3,ux=pos[b]-pos[a],uy=pos[b+1]-pos[a+1],uz=pos[b+2]-pos[a+2],vx=pos[d]-pos[a],vy=pos[d+1]-pos[a+1],vz=pos[d+2]-pos[a+2];
  const nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx;if(nx*(pos[a]-c[0])+ny*(pos[a+1]-c[1])+nz*(pos[a+2]-c[2])<0)for(let i=0;i<idx.length;i+=3){const t=idx[i+1];idx[i+1]=idx[i+2];idx[i+2]=t}};
// a cylinder wall of thickness t between stations x0 and x1 and angles a0..a1 (from +y toward +z), closed on every face
const shellGeo=(x0,x1,R,t,a0,a1,seg=40)=>{const pos=[],idx=[];
  const ring=(x,r)=>{for(let j=0;j<=seg;j++){const a=a0+(a1-a0)*j/seg;pos.push(x,r*Math.cos(a),r*Math.sin(a))}};
  const strip=(xa,ra,xb,rb,flip)=>{const b=pos.length/3;ring(xa,ra);ring(xb,rb);for(let j=0;j<seg;j++){const A=b+j,B=b+seg+1+j,C=A+1,D=B+1;flip?idx.push(A,B,C,C,B,D):idx.push(A,C,B,C,D,B)}};
  strip(x0,R,x1,R,false);strip(x0,R-t,x1,R-t,true);strip(x0,R,x0,R-t,true);strip(x1,R-t,x1,R,true);
  if(a1-a0<2*PI-1e-3)for(const[a,s]of[[a0,1],[a1,-1]]){const b=pos.length/3,c=Math.cos(a),n=Math.sin(a);
    pos.push(x0,R*c,R*n,x1,R*c,R*n,x1,(R-t)*c,(R-t)*n,x0,(R-t)*c,(R-t)*n);s>0?idx.push(b,b+1,b+3,b+1,b+2,b+3):idx.push(b,b+3,b+1,b+1,b+3,b+2)}
  return mkGeo(pos,idx)};
// NACA four-digit symmetric half-thickness, closed trailing edge
const naca=(x,t)=>5*t*(0.2969*Math.sqrt(x)-0.126*x-0.3516*x*x+0.2843*x*x*x-0.1036*x*x*x*x);
// one wing panel from the root at z0 to the tip at z1, stations relative to the quarter-chord line
const wingGeo=(z0,z1,chord,t)=>{const K=12,NS=14,pos=[],idx=[],uv=[],N=2*K;
  for(let s=0;s<=NS;s++){const u=s/NS,f=u<0.88?1:Math.sqrt(1-Math.pow((u-0.88)/0.12,2)*0.93),c=chord*f,z=z0+(z1-z0)*u;
    for(let i=0;i<N;i++){const up=i<=K,k=up?i:N-i,xi=0.5*(1-Math.cos(PI*k/K));pos.push((xi-0.25)*c,(up?1:-1)*naca(xi,t)*c,z);uv.push(i/N*2,u*3)}}
  for(let s=0;s<NS;s++)for(let i=0;i<N;i++){const a=s*N+i,b=s*N+(i+1)%N,c=a+N,d=b+N;idx.push(a,b,c,b,d,c)}
  outward(pos,idx,[0,0,(z0+z1)/2]);
  for(const s of[0,NS]){const b=pos.length/3;pos.push(0.15*chord*(s?0.3:1),0,s?z1:z0);uv.push(0,0);const st=idx.length;
    for(let i=0;i<N;i++)idx.push(b,s*N+i,s*N+(i+1)%N);const sub=idx.slice(st);outward(pos,sub,[0,0,(z0+z1)/2]);for(let i=0;i<sub.length;i++)idx[st+i]=sub[i]}
  return mkGeo(pos,idx,uv)};
// one propeller blade along +y: chord and pitch angle vary with radius; dir mirrors the pitch for the opposite hand
const bladeGeo=dir=>{const NS=16,K=10,pos=[],idx=[],pitch=190.5;
  for(let s=0;s<=NS;s++){const r=7+82*s/NS,q=r/89,c=3.5+15*Math.pow(Math.sin(PI*Math.pow(q,0.8)),0.6)*(1-0.25*q),th=Math.max(0.5,0.12*c*(1.4-q)),be=Math.min(1.05,Math.atan(pitch/(2*PI*r)));
    for(let i=0;i<K;i++){const a=2*PI*i/K,xi=0.5*Math.cos(a)*c,et=0.5*Math.sin(a)*th*(Math.sin(a)>0?1.35:0.65);
      pos.push(-(xi*Math.sin(be)+et*Math.cos(be)),r,dir*(xi*Math.cos(be)-et*Math.sin(be)))}}
  for(let s=0;s<NS;s++)for(let i=0;i<K;i++){const a=s*K+i,b=s*K+(i+1)%K,c=a+K,d=b+K;idx.push(a,b,c,b,d,c)}
  outward(pos,idx,[0,7,0]);const b=pos.length/3;pos.push(0,89.6,0);const st=idx.length;for(let i=0;i<K;i++)idx.push(b,NS*K+i,NS*K+(i+1)%K);
  const sub=idx.slice(st);outward(pos,sub,[0,60,0]);for(let i=0;i<sub.length;i++)idx[st+i]=sub[i];
  return mkGeo(pos,idx)};
// a bulkhead: disc with a centre hole and a ring of lightening holes, 2 mm thick from the mesh origin toward +x
const frame=(R,n,hr,hd,centre)=>{const s=new T.Shape();s.absarc(0,0,R,0,2*PI,false);
  if(centre){const h=new T.Path();h.absarc(0,0,centre,0,2*PI,true);s.holes.push(h)}
  for(let i=0;i<n;i++){const a=i/n*2*PI+PI/n,h=new T.Path();h.absarc(hd*Math.cos(a),hd*Math.sin(a),hr,0,2*PI,true);s.holes.push(h)}
  return new T.ExtrudeGeometry(s,{depth:2,bevelEnabled:false,curveSegments:20}).rotateY(PI/2)};
const rbox=(len,h,w,r)=>{const s=new T.Shape(),a=w/2,b=h/2;s.moveTo(-a+r,-b);s.lineTo(a-r,-b);s.absarc(a-r,-b+r,r,-PI/2,0,false);s.lineTo(a,b-r);s.absarc(a-r,b-r,r,0,PI/2,false);
  s.lineTo(-a+r,b);s.absarc(-a+r,b-r,r,PI/2,PI,false);s.lineTo(-a,-b+r);s.absarc(-a+r,-b+r,r,PI,1.5*PI,false);
  return new T.ExtrudeGeometry(s,{depth:len,bevelEnabled:false,curveSegments:6}).rotateY(PI/2).translate(-len/2,0,0)};
const tube=(pts,r)=>new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(p=>new T.Vector3(p[0],p[1],p[2]))),Math.max(8,pts.length*6),r,8,false);

// ---------- assembly ----------
const rootG=new T.Group(),comps=[],byId={},pick=[],flow=[],xr=[];let cur=null;
const comp=id=>{cur={id,p:PARTS.find(q=>q.id===id),items:[],meshes:[],anchor:new T.Vector3(),apos:new T.Vector3(),ai:-1,ord:0};comps.push(cur);byId[id]=cur;return cur};
// one movable piece of a component; (ex,ey,ez) is where it goes in the exploded view
const item=(ex=0,ey=0,ez=0)=>{const g=new T.Group();g.userData.ex=new T.Vector3(ex,ey,ez);rootG.add(g);cur.items.push(g);cur.g=g;return g};
const add=(geo,m,x=0,y=0,z=0)=>{const o=new T.Mesh(geo,m);o.position.set(x,y,z);o.userData.m0=m;o.userData.comp=cur;o.castShadow=true;o.receiveShadow=true;cur.g.add(o);cur.meshes.push(o);pick.push(o);return o};
const ARM=[0,1,2,3].map(k=>{const a=PI/4+k*PI/2;return{a,c:Math.cos(a),s:Math.sin(a)}});
const ogive=(R,x0,n=18)=>{const p=[];for(let i=0;i<=n;i++){const t=i/n;p.push([R*Math.sqrt(1-(1-t)*(1-t)),x0+(70-x0)*t])}return p};
const tailR=x=>47.5-(x-430)/110*34.5;

// outer skin
comp('nose');item(-85);{const out=ogive(47.5,0),inn=ogive(46.3,1.2).reverse();xr.push(add(lathe(out.concat(inn),56),M.paint));cur.anchor.set(30,34,0)}
comp('shell');
item(0,112,0);xr.push(add(shellGeo(70,430,47.5,1,-PI/2,PI/2,36),M.paint));
item(0,-112,0);xr.push(add(shellGeo(70,430,47.5,1,PI/2,1.5*PI,36),M.paint));cur.anchor.set(330,-47.5,0);
comp('tail');item(188);xr.push(add(lathe([[47.5,430],[13,540],[12,540],[46.5,430],[47.5,430]],56),M.paint));cur.anchor.set(500,-25,0);
comp('wing');
for(const sg of[1,-1]){item(0,0,sg*88);const w=add(wingGeo(sg*46,sg*162,108,0.09),M.carbon,282,0,0);w.rotation.z=-2*PI/180}cur.anchor.set(300,0,-150);
comp('ring');item();add(lathe([[57,170.5],[58.5,172],[58.5,184],[57,185.5],[47.8,185.5],[47.8,170.5],[57,170.5]],64),M.alu);cur.anchor.set(178,-58.5,0);
comp('arms');for(const A of ARM){item(0,48*A.c,48*A.s);const m=add(new T.CylinderGeometry(5,5,78,20),M.carbonS,178,94*A.c,94*A.s);m.rotation.x=A.a}cur.anchor.set(178,94*ARM[3].c,94*ARM[3].s);
comp('mount');for(const A of ARM){item(22,88*A.c,88*A.s);add(cx(15,3,28),M.aluD,173.5,142*A.c,142*A.s);const m=add(new T.CylinderGeometry(7,7,18,20),M.aluD,178,134*A.c,134*A.s);m.rotation.x=A.a}cur.anchor.set(176,142*ARM[3].c,142*ARM[3].s);
comp('motor');for(const A of ARM){item(-30,88*A.c,88*A.s);const y=142*A.c,z=142*A.s;
  add(cx(14,5),M.alu,169.5,y,z);add(cx(11.5,9,24),M.copper,162.5,y,z);
  add(lathe([[5,153.5],[12.5,153.5],[14.5,155.5],[14.5,166],[13,166],[13,155],[5,155],[5,153.5]],32),M.anod,0,y,z);
  add(lathe([[14.6,157],[14.6,158.2]],32),M.alu,0,y,z);add(cx(2.5,12,12),M.steel,149,y,z);
  add(new T.CylinderGeometry(4.4,4.4,5,6).rotateZ(PI/2),M.alu,144.5,y,z)}cur.anchor.set(160,142*ARM[3].c,142*ARM[3].s);
const props=[];
comp('prop');ARM.forEach((A,k)=>{item(-85,88*A.c,88*A.s);const g=new T.Group(),d=k%2?1:-1;g.position.set(150,142*A.c,142*A.s);cur.g.add(g);
  const reg=(o,m)=>{o.userData.m0=m;o.userData.comp=cur;o.castShadow=true;cur.meshes.push(o);pick.push(o);g.add(o);return o};
  const hub=reg(new T.Mesh(cx(6.5,7,20),M.plastic),M.plastic),bg=bladeGeo(d),b1=reg(new T.Mesh(bg,M.plastic),M.plastic),b2=reg(new T.Mesh(bg,M.plastic),M.plastic);b2.rotation.x=PI;
  const disc=new T.Mesh(new T.CircleGeometry(89,48).rotateY(PI/2),M.blur);disc.visible=false;g.add(disc);
  props.push({g,d,disc,blades:[b1,b2],hub})});cur.anchor.set(150,142*ARM[3].c+60,142*ARM[3].s);
comp('legs');for(const A of ARM){item(188,36*A.c,36*A.s);const a=new T.Vector3(482,30*A.c,30*A.s),b=new T.Vector3(586,84*A.c,84*A.s),d=new T.Vector3().subVectors(b,a),L=d.length();
  const rod=add(new T.CylinderGeometry(2.5,2.5,L,12),M.carbonS);rod.position.copy(a).addScaledVector(d,.5);rod.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),d.clone().normalize());
  const so=add(new T.CylinderGeometry(4.5,4.5,14,14),M.aluD);so.position.copy(a).addScaledVector(d,.07);so.quaternion.copy(rod.quaternion);
  add(new T.SphereGeometry(6.5,18,12),M.tpu,587.5,85.5*A.c,85.5*A.s)}cur.anchor.set(560,71*ARM[2].c,71*ARM[2].s);

let nozzleMesh=null,setNozzle=()=>{},air=null,plume=null,fast=null;
if(o.solid){comp('solid');cur.p={name:'Solid motor'};item();add(cx(14.5,80),M.shrink,505);add(lathe([[14.5,545],[9,545],[5,538],[9,549],[14.5,549]],24),M.anod)}
if(!lite){
// avionics bay
comp('pitot');item(-112);add(cx(1.4,38,12),M.steel,-15);add(lathe([[1.4,-2],[3.4,1],[3.4,6],[1.4,6]],16),M.steel);cur.anchor.set(-20,0,0);
comp('cam');item(-62);add(box(16,19,19),M.chip,30,-21,0);{const b=add(new T.CylinderGeometry(7,7,13,24),M.anod,19,-31,0);b.rotation.z=-PI/3;const l=add(new T.CylinderGeometry(5.4,5.4,1.2,24),M.lens,13.6,-34.1,0);l.rotation.z=-PI/3}cur.anchor.set(18,-33,0);
comp('gnss');item(-46,52,0);add(box(25,1.6,25),M.pcb,40,23,0);add(box(18,4,18),M.cream,40,25.8,0);add(box(8,2,8),M.alu,40,21.2,5);cur.anchor.set(40,28,0);
comp('fc');item(-28);add(box(1.6,30.5,30.5),M.pcb,50);add(box(1.2,7,7),M.chip,48.6,2,-3);add(box(1,3,3),M.chip,48.7,-8,6);add(box(3.2,3.2,9),M.alu,48.2,-13.5,0);
 for(const[y,z]of[[1,1],[1,-1],[-1,1],[-1,-1]])add(cx(1.6,9.4,10),M.gold,55.5,12.7*y,12.7*z);cur.anchor.set(50,15,8);
comp('pdb');item(-13);add(box(1.6,36,36),M.pcb,61);for(const[y,z]of[[1,1],[1,-1],[-1,1],[-1,-1]])add(box(.5,6,4),M.gold,60,14*y,15*z);add(box(2,10,5),M.copper,59.6,0,0);add(cz(3.5,10,16),M.chip,57,-11,0);cur.anchor.set(61,-18,10);
comp('chassis');item();add(frame(45.5,6,8.5,29,11),M.carbonS,68);add(frame(45.5,6,8.5,29,11),M.carbonS,166);add(box(96,2,44),M.carbonS,118,-20,0);
 for(const z of[20,-20])add(cx(2.2,96,12),M.carbonS,118,30,z);cur.anchor.set(100,31,20);
 item(112);add(frame(33.5,4,5.5,23,12.5),M.carbonS,470);
comp('batt');item(0,0,96);add(rbox(82,36,40,4),M.shrink,118,-1,0);add(box(22,37.2,41.2),M.tpu,118,-1,0);
 {const lab=new T.MeshStandardMaterial({map:tex(256,96,g=>{g.fillStyle='#e9eef4';g.fillRect(0,0,256,96);g.fillStyle='#0a2a4d';g.font='600 34px Helvetica,Arial,sans-serif';g.fillText('6S  1400 mAh',16,44);g.font='500 22px Helvetica,Arial,sans-serif';g.fillText('22.2 V   31.1 Wh',16,78)}),roughness:.6,metalness:0});
  add(new T.PlaneGeometry(26,9.75),lab,144,-1,20.12)}
 cur.anchor.set(118,-1,20);
comp('lead');item(-4,0,52);for(const z of[5,-5])add(cx(1.7,13,10),M.wire,70.5,3,z);add(box(8,8,15),M.plastic,74,3,0);cur.anchor.set(72,7,0);
comp('rx');item(0,22,-78);add(box(20,3,12),M.pcb,142,18.6,0);add(box(6,1.6,6),M.alu,140,20.6,0);for(const z of[4,-4])add(tube([[152,19,z],[160,26,z*2.5],[172,34,z*4]],.6),M.wire);cur.anchor.set(142,20,0);
comp('esc');for(const A of ARM){item(40,48*A.c,48*A.s);const m=add(box(4,27,12),M.shrink,185,90*A.c,90*A.s);m.rotation.x=A.a;
  const f=add(box(1.2,14,9),M.chip,187.4,92*A.c,92*A.s);f.rotation.x=A.a;const c=add(new T.CylinderGeometry(3.2,3.2,9,14),M.chip,186,72*A.c,72*A.s);c.rotation.x=A.a+PI/2}cur.anchor.set(187,90*ARM[3].c,90*ARM[3].s);
comp('wires');item(82,0,0);
 for(const A of ARM)for(const q of[-2.4,0,2.4]){const m=add(new T.CylinderGeometry(.9,.9,26,6),M.wire,184,(115)*A.c-q*A.s,(115)*A.s+q*A.c);m.rotation.x=A.a}
 for(const z of[14,-14])add(cx(1.6,98,8),M.wire,117,-23,z);add(cx(.8,300,6),M.wire,300,45.6*Math.cos(1.75),45.6*Math.sin(1.75));cur.anchor.set(184,115*ARM[0].c,115*ARM[0].s);
// air system
comp('tank');item(58);{const tk=[];for(let i=0;i<=12;i++){const t=i/12*PI/2;tk.push([44.5*Math.sin(t),219.5-44.5*Math.cos(t)])}for(let i=0;i<=12;i++){const t=i/12*PI/2;tk.push([Math.max(12,44.5*Math.cos(t)),348.5+44.5*Math.sin(t)])}
  const tm=add(lathe(tk,64),M.wrap);tm.userData.xr=M.tankGhost;xr.push(tm);add(lathe([[44.8,276],[44.8,292]],64),M.white);add(cx(12,6,24),M.alu,392);
  air=new T.Mesh(lathe(tk.map(p=>[Math.max(0,p[0]-3.5),p[1]]),48),M.air);air.visible=false;air.renderOrder=2;cur.g.add(air)}cur.anchor.set(284,-44.5,0);
comp('cradle');for(const x of[215,355]){item();add(lathe([[46.3,x-7],[46.3,x+7],[44.7,x+7],[44.7,x-7],[46.3,x-7]],56),M.tpu)}cur.anchor.set(355,46,0);
comp('reg');item(74);flow.push(add(new T.CylinderGeometry(13,13,10,6).rotateZ(PI/2),M.alu,398),add(cx(16,26,36),M.alu,416));add(cz(9,12,24),M.aluD,416,0,21);add(cz(10.5,3,24),M.anod,416,0,28.5);
 add(cy(6,6,6),M.gold,416,18,0);cur.anchor.set(416,12,14);
comp('ptx');item(74,-50,0);add(cy(6.5,5,6),M.steel,416,-17.5,0);add(cy(5,14,16),M.steel,416,-26,0);add(tube([[416,-33,0],[412,-36,4],[400,-37,8]],.9),M.wire);cur.anchor.set(416,-28,0);
comp('valve');item(98);flow.push(add(new T.CylinderGeometry(10.5,10.5,16,6).rotateZ(PI/2),M.steel,437),add(new T.CylinderGeometry(13,13,18,6).rotateZ(PI/2),M.steel,454));
 add(new T.SphereGeometry(9,20,14),M.steel,454);add(cy(2.5,9,12),M.steel,454,15.5,0);add(box(17,2.4,6),M.anod,460,20.5,0);cur.anchor.set(454,-13,0);
comp('servo');item(98,60,0);add(box(22,11,11),M.plastic,446,29,0);add(box(28,1.4,11),M.plastic,446,31,0);add(cz(5,2,16),M.white,440,29,7);add(box(12,1.6,3),M.white,444,29,8);
 {const a=new T.Vector3(449,29,8.6),b=new T.Vector3(466,21.6,3),d=new T.Vector3().subVectors(b,a),r=add(new T.CylinderGeometry(.8,.8,d.length(),8),M.steel);r.position.copy(a).addScaledVector(d,.5);r.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),d.normalize())}cur.anchor.set(446,35,0);
comp('line');item(124);flow.push(add(cx(4,60,20),M.alu,492));for(const x of[467,518])add(new T.CylinderGeometry(6.5,6.5,8,6).rotateZ(PI/2),M.aluD,x);cur.anchor.set(492,4,0);
comp('nozzle');item(154);{const c=cur,g=cur.g;
  setNozzle=mm=>{const rt=mm/2,re=rt*Math.sqrt(4.47),ro=Math.max(6.5,re+1.6);
   const geo=lathe([[6.5,522],[6.5,527],[9,527],[9,531],[ro,531],[ro,540],[re,540],[rt,533.2],[rt,532.2],[4,526],[4,522],[6.5,522]],48);
   if(nozzleMesh){nozzleMesh.geometry.dispose();nozzleMesh.geometry=geo}else{cur=c;cur.g=g;nozzleMesh=add(geo,M.alu);flow.push(nozzleMesh)}};setNozzle(o.throatMm||3.5)}cur.anchor.set(531,-9,0);
// screws: one instanced mesh, each with its own way out
comp('fast');item();{const S=[],q=new T.Quaternion(),X=new T.Vector3(1,0,0);
  const sc=(x,y,z,dx,dy,dz,ex,ey,ez)=>S.push({p:new T.Vector3(x,y,z),d:new T.Vector3(dx,dy,dz).normalize(),e:new T.Vector3(ex,ey,ez)});
  for(const A of ARM)for(let i=0;i<4;i++){const a=i*PI/2+PI/4;sc(176.4,142*A.c+8*Math.cos(a),142*A.s+8*Math.sin(a),-1,0,0,22,88*A.c,88*A.s)}
  for(const[x,e]of[[66.6,0],[164.6,0],[468.6,112]])for(let i=0;i<4;i++){const a=i*PI/2;sc(x,40*Math.cos(a)*(x>400?.7:1),40*Math.sin(a)*(x>400?.7:1),1,0,0,e,0,0)}
  for(let i=0;i<4;i++){const a=i*PI/2;sc(178,59.5*Math.cos(a),59.5*Math.sin(a),0,-Math.cos(a),-Math.sin(a),0,0,0)}
  fast=new T.InstancedMesh(lathe([[0,-3],[2.75,-3],[2.75,0],[1.5,0],[1.5,8],[0,8]],10),M.steel,S.length);fast.userData.m0=M.steel;fast.userData.comp=cur;fast.castShadow=true;fast.userData.S=S;
  cur.g.add(fast);cur.meshes.push(fast);pick.push(fast);
  const mt=new T.Matrix4(),p=new T.Vector3(),one=new T.Vector3(1,1,1);
  fast.userData.place=e=>{for(let i=0;i<S.length;i++){const s=S[i];q.setFromUnitVectors(X,s.d);p.copy(s.p).addScaledVector(s.e,e).addScaledVector(s.d,-34*e);mt.compose(p,q,one);fast.setMatrixAt(i,mt)}fast.instanceMatrix.needsUpdate=true;fast.boundingSphere=null};
  fast.userData.place(0);fast.frustumCulled=false;cur.anchor.copy(S[14].p)}
// the cold jet: no flame, a faint condensation cone whose length follows the thrust
plume=new T.Mesh(new T.ConeGeometry(22,320,32,1,true).rotateZ(PI/2),new T.MeshBasicMaterial({color:LC(0xdcecff),transparent:true,opacity:0,depthWrite:false,side:T.DoubleSide,toneMapped:false}));plume.position.x=700;plume.visible=false;rootG.add(plume);
}
// exploded view: each piece moves along its own vector; pieces that travel furthest leave first and come home last
let exMax=1;for(const c of comps)for(const it of c.items)exMax=Math.max(exMax,it.userData.ex.length());
for(const c of comps)for(const it of c.items)it.userData.ord=1-it.userData.ex.length()/exMax;
const es=t=>t<=0?0:t>=1?1:t*t*t*(t*(6*t-15)+10);
let eNow=-1;
const setExplode=e=>{if(Math.abs(e-eNow)<1e-4)return;eNow=e;
  for(const c of comps)for(const it of c.items){const k=es((e*1.35-0.35*it.userData.ord));it.position.copy(it.userData.ex).multiplyScalar(k)}
  // where each component's label points: its anchor, carried along with the piece it sits on
  for(const c of comps){const it=c.items[c.ai<0?c.items.length-1:c.ai];c.apos.copy(c.anchor).addScaledVector(it.userData.ex,es(e*1.35-0.35*it.userData.ord))}
  if(fast){const k=es(e),s=fast.userData.S[14];fast.userData.place(k);byId.fast.apos.copy(s.p).addScaledVector(s.e,k).addScaledVector(s.d,-34*k)}};
byId.legs.ai=2;if(byId.chassis)byId.chassis.ai=0;setExplode(0);
// materials: a highlighted component, the air path while it flows, the see-through skin, or the plain material
const hiC=new Map(),hi=m=>{let h=hiC.get(m);if(!h){h=m.clone();if(h.emissive){h.emissive=LC(0x2e8bff);h.emissiveIntensity=.55}hiC.set(m,h)}return h};
const look={xray:false,flow:false,hov:null,sel:null};
const setLook=n=>{Object.assign(look,n);
  for(const o2 of pick){const c=o2.userData.comp,m0=o2.userData.m0;let m=m0;
   if(look.xray&&xr.includes(o2))m=o2.userData.xr||M.ghost;
   if(look.flow&&flow.includes(o2))m=M.glow;
   if(c===look.hov||c===look.sel)m=hi(m===M.ghost?m0:m);
   if(o2.material!==m)o2.material=m}
  if(air)air.visible=look.xray};
return{root:rootG,comps,byId,pick,props,plume,air,M,setExplode,setNozzle,setLook,look,exploded:()=>eNow}}
const api={PARTS,massProps,build};
if(typeof module!=='undefined')module.exports=api;else root.CronusModel=api;
})(this);
