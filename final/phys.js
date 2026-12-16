// Cronus flight physics, 1 ms steps. In the vertical plane (x forward, y up) a point mass: gravity, drag against the
// moving air (so wind matters), wing lift, prop thrust that depends on battery voltage and a LiPo pack that sags and drains.
// Two compressed-air boosters, left and right, each with its own tank, regulator, valve and nozzle 80 mm off the centre line.
// Across the plane (z, to the right) the airframe also turns: one rotational degree of freedom psi about the axis normal to
// the wings (yaw in cruise, a sideways lean in the hover), driven by the booster thrust difference, a crossflow model of the
// body and pods, an estimated damping term and the flight controller's differential prop thrust, which it can only give
// within what the props have spare. Heading, velocity direction and path are separate states.
// Prop, wing and drag numbers match the earlier sim; masses come from the build plan.
// The air around it (density, ambient pressure, speed of sound) follows the outside temperature and the field elevation.
(function(root){
const g=9.81,R=287,ga=1.4;
const Gam=Math.sqrt(ga)*Math.pow(2/(ga+1),(ga+1)/(2*(ga-1)));
const P={
  mDry:1.174,       // everything except the two tanks, their regulators and the air (component table in model.js)
  tankKg:0.716,     // two 0.4 L carbon tanks + two regulators with transducers
  T0:108,           // static prop thrust at Vref in 1.2 kg/m^3 air, 4 x 27 N (guess)
  Vp:95,            // prop pitch speed at Vref, m/s
  pitchIn:7.5,      // prop pitch, inches (guess): with Vp it fixes the rotor speed
  Rprop:0.0889,     // prop radius, m
  CdA:0.0062,       // drag area nose-on, m^2 (guess: 0.0055 for the body, 0.0005 for the two pods, 0.0002 for the fins)
  CdAside:0.06,     // drag area broadside to the airflow, m^2 (guess)
  S:0.035,CL:0.5,AR:3, // stub wing
  nB:2,tankL:0.4,tankBar:310,regBar:40,throatMm:2.5, // per booster: tank volume L, throat mm (two together match the old 0.8 L, 3.5 mm)
  dB:0.080,         // sideways offset of each nozzle from the centre line, m
  xcg:0.284,        // centre of gravity from the nose, m (model.js: 283 mm empty, 286 mm full)
  Iyaw0:0.0448,Iyaw1:0.0025, // inertia about the axis normal to the wings, empty and added by the air, kg m^2 (model.js)
  armZ:0.1004,      // sideways arm of each prop pair, m (142 mm arms at 45 degrees)
  CdX:1.0,          // crossflow drag coefficient of the body and pods (guess)
  // side force per unit dynamic pressure and sideslip, m^2, and its station, m from the nose (slender-body and fin estimates):
  // body nose 2 S, pod noses 2 x 2 S, boat tails of body and pods -2 S each at half strength (the flow separates there),
  // four 74 cm^2 fins at 45 degrees (half each counts sideways), lift slope 2.1 per rad with 1.3 for the body between them,
  // stalling at 20 degrees
  LAT:[[0.04,0.0142,0],[0.19,0.0129,0],[0.49,-0.0066,0],[0.48,-0.0059,0],[0.523,0.0407,0.35]],
  Nr:0.001,         // yaw damping from the props, N m per (m/s x rad/s) (estimate)
  yawKp:4,yawKd:0.6,// flight controller heading hold gains, N m per rad and per rad/s (estimate)
  yawHold:true,     // controller holds the heading it had when the boost started
  Z:1.08,           // real-gas compressibility at the fill pressure, set in setup()
  n:1.25,           // polytropic blowdown exponent (guess)
  eta:0.92,         // nozzle velocity efficiency (guess)
  valveS:0.10,      // ball valve opening time, s (guess)
  tempC:20,elev:0,  // outside air temperature, deg C, and field elevation, m
  hT:25,            // cruise altitude the controller holds, m
  tiltRate:2.0,     // max pitch rate, rad/s (guess)
  y0:0.334,         // CG height when standing on the tail legs, m
  // battery: 6S LiPo, 1400 mAh
  cells:6,capAh:1.4,
  Rpack:0.023,      // pack + leads + ESC resistance when fresh, ohm (guess)
  Vref:21.0,        // loaded pack voltage at which T0 and Vp apply (fresh pack at full static throttle)
  etaP:0.60,        // battery-to-thrust efficiency: prop x motor x ESC (guess)
  Aprop:4*Math.PI*0.0889*0.0889, // total disc area of four 7 in props, m^2
  Pidle:30,         // flight controller, video and receiver, W (guess)
  Vcut:3.0,         // per-cell voltage under load where power gets limited
  // pack wear: capacity factor and resistance factor (guesses)
  ages:[[1,1],[0.9,1.4],[0.75,2.0]],
  // rival booster: one hobby solid rocket motor, F class (guess)
  solidThrust:40,solidBurn:2.0,solidProp:0.045,solidCase:0.04
};
// throat area and the mass of air in a full tank follow the design values, and are worked out again when set() changes one
let At,Vt,mair0,At1,mair1,ST=[];
// Z rises with fill pressure: about 1.0 up to 100 bar and 1.08 at 310 bar, at room temperature
function setup(){
  // standard-atmosphere pressure at the field elevation; density is 1.2 kg/m^3 at 20 C and sea level, as before
  P.pa=101325*Math.pow(1-2.25577e-5*P.elev,5.25588);P.Ta=273.15+P.tempC;P.rho=1.2*(P.pa/101325)*(293.15/P.Ta);
  P.aS=Math.sqrt(ga*R*P.Ta);P.mu=1.716e-5*Math.pow(P.Ta/273.15,1.5)*383.55/(P.Ta+110.4); // speed of sound, Sutherland viscosity
  At1=Math.PI*Math.pow(P.throatMm/2000,2);At=P.nB*At1;Vt=P.tankL/1000;P.Z=1+0.08*Math.pow(Math.max(0,(P.tankBar-100)/210),1.5);
  mair1=P.tankBar*1e5*Vt/(R*293)/P.Z;mair0=P.nB*mair1;
  // crossflow strips along the body, 20 mm long: station (m from the nose) and drag area of the body plus the two pods
  ST=[];for(let x=0.01;x<0.54;x+=0.02){const mm=x*1000,rb=mm<70?47.5*Math.sqrt(1-Math.pow(1-mm/70,2)):mm<430?47.5:47.5-(mm-430)/110*34.5,
    rp=mm<178||mm>505?0:mm<218?32*Math.sqrt(1-Math.pow(1-(mm-178)/40,2)):mm<452?32:32-(mm-452)/53*22.5;
    ST.push(x,P.CdX*0.02*(2*rb+2*0.6*2*rp)/1000)}}
setup();
const BASE={tankBar:P.tankBar,regBar:P.regBar,throatMm:P.throatMm},ENV0={tempC:P.tempC,elev:P.elev};
function set(o){Object.assign(P,o);setup()}
// typical LiPo open-circuit voltage per cell against state of charge
const OC=[[0,3.27],[0.05,3.5],[0.1,3.62],[0.2,3.7],[0.3,3.74],[0.4,3.77],[0.5,3.8],[0.6,3.84],[0.7,3.9],[0.8,3.98],[0.9,4.08],[1,4.2]];
function ocvCell(soc){for(let i=1;i<OC.length;i++)if(soc<=OC[i][0]){const a=OC[i-1],b=OC[i];return a[1]+(b[1]-a[1])*(soc-a[0])/(b[0]-a[0])}return 4.2}
function packR(s){return s.R0*(1+1.5*Math.pow(1-s.soc,4))}
// wind along the flight line, m/s: positive is a tailwind, negative a headwind
function windAt(env,t){if(!env||!env.w)return 0;return env.w*(env.gust?1+0.3*Math.sin(0.9*t)+0.2*Math.sin(2.3*t+1.3):1)}

// kind: 'air' is the Dart with its air tank, 'none' is the same drone with no booster and no tank,
// 'solid' swaps the tank for a solid rocket motor
// bal is ballast: with match on, a rival carries dead weight so it leaves the stand at the Dart's take-off mass.
function massOf(s){return P.mDry+s.bal+(s.kind==='air'?P.tankKg+s.mair:s.kind==='solid'?P.solidCase+s.sprop:0)}
function booster(sd,sg){return{sd,sg,mair:mair1,valve:0,fired:false,k:1,Pt:P.tankBar*1e5,Pc:P.regBar*1e5,Pn:0,Tt:293,md:0,ve:0,Fb:0,imp:0,tFire:null}}
function init(o){const a=P.ages[(o&&o.age)||0],kind=(o&&o.kind)||'air';
  const own=kind==='air'?P.tankKg+mair0:kind==='solid'?P.solidCase+P.solidProp:0,bal=o&&o.match?P.tankKg+mair0-own:0;
  return{kind,bal,sprop:P.solidProp,sburn:P.solidBurn,t:0,m:P.mDry+bal+own,x:0,y:P.y0,vx:0,vy:0,vax:0,vay:0,w:0,th:0,launched:false,tl:0,
  mair:kind==='air'?mair0:0,valve:0,fired:false,tFire:null,Pt:P.tankBar*1e5,Pc:P.regBar*1e5,Tt:293,md:0,ve:0,Fb:0,imp:0,
  Tp:0,L:0,D:0,Dw:0,ax:0,a:1,vi:0,Vinf:0,Tmax:0,
  cap:P.capAh*a[0],R0:P.Rpack*a[1],soc:1,I:0,Vb:P.cells*4.2,ocv:P.cells*4.2,Pel:0,lim:1,cut:1,dead:false,
  z:0,vz:0,az:0,psi:0,r:0,rd:0,psiRef:0,beta:0,Fe:0,Nb:0,Na:0,Nfc:0,Nmax:0,zcg:0,Iz:0,
  B:kind==='air'?[booster('L',-1),booster('R',1)]:null}}
// both boosters together: setting fired opens or closes both valves, reading it says whether either is commanded open
function wire(s){if(s.B)Object.defineProperty(s,'fired',{get(){return s.B[0].fired||s.B[1].fired},set(v){for(const b of s.B)b.fired=!!v},enumerable:true});return s}
const init0=init;init=o=>wire(init0(o));
function clone(s){const c=Object.assign({},s);if(s.B){delete c.fired;c.B=s.B.map(b=>Object.assign({},b));wire(c)}return c}

// tank, regulator, valve and nozzle. Works on any state that has mair, valve, fired and imp; k (0..1, default 1) is the
// valve setting: a part-open valve meters the regulated air, so the nozzle sees k times the regulator pressure (simplified).
function airCore(s,dt,m0,A){
  s.Pt=Math.pow(s.mair/m0,P.n)*P.tankBar*1e5; s.Tt=293*Math.pow(s.mair/m0,P.n-1);
  s.Pc=Math.min(s.Pt,P.regBar*1e5);
  // the valve turns open while fired is set and turns back shut when it is cleared (the boost firmware can close it early)
  if(s.fired)s.valve=Math.min(1,s.valve+dt/P.valveS);else if(s.valve>0)s.valve=Math.max(0,s.valve-dt/P.valveS);
  s.md=0;s.ve=0;s.Fb=0;
  const pa=P.pa,Pn=(s.k==null?1:s.k)*s.Pc;s.Pn=s.valve>0?Pn:0;
  if(s.valve>0&&Pn>2*pa&&s.mair>1e-4*m0/mair0){
    const cstar=Math.sqrt(R*s.Tt)/Gam;
    s.md=s.valve*Pn*A/cstar;                    // choked flow through the throat
    s.ve=Math.sqrt(2*ga/(ga-1)*R*s.Tt*(1-Math.pow(pa/Pn,(ga-1)/ga)))*P.eta;
    s.Fb=s.md*s.ve; s.mair=Math.max(0,s.mair-s.md*dt);
  }
  s.imp+=s.Fb*dt;
}
// both boosters as one (they are identical, so this is the same as firing both at once)
function air(s,dt){airCore(s,dt,mair0,At)}
// one booster on its own
function airB(b,dt){airCore(b,dt,mair1,At1)}

function step(s,dt,env){
  if(s.dead){return}
  const m=massOf(s), W=m*g, rho=P.rho; s.m=m;
  if(s.kind==='air'){let mt=0,Fb=0,md=0,imp=0,Pt=0,Pc=0,Tt=0,v=0;
    for(const b of s.B){airB(b,dt);mt+=b.mair;Fb+=b.Fb;md+=b.md;imp+=b.imp;Pt+=b.Pt/2;Pc+=b.Pc/2;Tt+=b.Tt/2;v=Math.max(v,b.valve)}
    s.mair=mt;s.Fb=Fb;s.md=md;s.imp=imp;s.Pt=Pt;s.Pc=Pc;s.Tt=Tt;s.valve=v;s.ve=md>0?Fb/md:0;
    s.zcg=P.dB*(s.B[1].mair-s.B[0].mair)/m;s.Nb=s.B[0].Fb*(P.dB+s.zcg)-s.B[1].Fb*(P.dB-s.zcg)}
  else{s.md=0;s.ve=0;s.Fb=0;
    if(s.kind==='solid'&&s.fired&&s.sburn>0){s.Fb=P.solidThrust;s.sprop=Math.max(0,s.sprop-P.solidProp/P.solidBurn*dt);s.sburn-=dt;s.imp+=s.Fb*dt}}
  const w=windAt(env,s.t); s.w=w;
  // battery terminal voltage with the current drawn a moment ago
  s.ocv=P.cells*ocvCell(s.soc);
  const Rb=packR(s);
  s.Vb=Math.max(1,s.ocv-s.I*Rb);
  s.cut=Math.pow(s.Vb/Math.max(1,P.cells*4.2-s.I*s.R0),2)*s.lim; // thrust left compared with a full pack at the same current
  if(!s.launched){
    // standing on the tail legs: the wind pushes on it, only the boost can move it
    s.Tp=0;s.L=0;s.D=0.5*rho*w*w*P.CdAside;s.Dw=s.D;s.vax=-w;s.vay=0;s.vi=0;s.Vinf=0;s.Tmax=0;
    s.Pel=P.Pidle;s.I=P.Pidle/s.Vb;s.soc=Math.max(0,s.soc-s.I*dt/3600/s.cap);
    if(s.Fb-W>0){s.launched=true}else{s.t+=dt;s.ax=0;s.a=1;return}
  }
  s.tl+=dt;
  const sn=Math.sin(s.th),cs=Math.cos(s.th);
  const vax=s.vx-w,vay=s.vy,Va=Math.hypot(vax,vay);   // velocity through the air
  s.vax=vax;s.vay=vay;
  // props: thrust and pitch speed scale with pack voltage
  const kV=s.Vb/P.Vref;
  const cp=Math.cos(s.psi),sp=Math.sin(s.psi);
  const Vinf=Math.max(0,(vax*sn+vay*cs)*cp+s.vz*sp);
  if(s.Vb<P.cells*P.Vcut)s.lim=Math.max(0.15,s.lim-1.5*dt);else if(s.Vb>P.cells*P.Vcut+0.6)s.lim=Math.min(1,s.lim+0.2*dt);
  const Tmax=P.T0*(rho/1.2)*kV*kV*Math.max(0,1-Vinf/(P.Vp*kV))*s.lim;
  // aerodynamics, all from airspeed
  const q=0.5*rho*Va*Va;
  const vyT=Math.max(-5,Math.min(6,0.7*(P.hT-s.y)));
  const need=W+m*2.5*(vyT-s.vy);
  const L=Math.max(0,Math.min(need,q*P.S*P.CL*sn*sn));
  const Di=L>0?L*L/(q*Math.PI*P.AR*0.8*P.S+1e-9):0;
  const ca=Va>0.01?Math.abs(vax*sn+vay*cs)/Va:1;
  const D=q*(P.CdA*ca*ca+P.CdAside*(1-ca*ca))+Di;
  const V0=Math.hypot(s.vx,s.vy),ca0=V0>0.01?Math.abs(s.vx*sn+s.vy*cs)/V0:1;
  s.Dw=D-Di-0.5*rho*V0*V0*(P.CdA*ca0*ca0+P.CdAside*(1-ca0*ca0)); // drag added (or removed) by the wind
  let fax=0,fay=0;
  if(Va>0.01){const sg=vax>=0?1:-1;fax=(-vay/Va)*L*sg-(vax/Va)*D;fay=(vax/Va)*L*sg-(vay/Va)*D}
  // controller: wing takes what it can of the vertical force wanted, props give the rest;
  // in the climb it leans into the wind to hold position, after that all spare thrust goes forward
  const Fv=Math.max(0,Math.min(Tmax*0.999,need-L));
  const climb=s.y<P.hT*0.55&&s.tl<6;
  const Fhm=Math.sqrt(Math.max(0,Tmax*Tmax-Fv*Fv));
  const Fh=climb?Math.max(-Fhm,Math.min(Fhm,-fax-m*2*s.vx)):Fhm;
  const thD=climb?Math.atan2(Fh,Math.max(Fv,1e-6)):(Tmax<0.5?Math.PI/2:Math.atan2(Fh,Fv));
  s.th+=Math.max(-P.tiltRate*dt,Math.min(P.tiltRate*dt,thD-s.th));
  const Tc=Math.min(Tmax,Math.hypot(Fv,Fh));
  const s2=Math.sin(s.th),c2=Math.cos(s.th);
  // across the plane: the body's sideways axis e, crossflow on each strip of body and pods, the moments about the axis
  // normal to the wings, and the controller's differential thrust, limited to what the props have spare
  const ex=-s2*sp,ey=-c2*sp,ez=cp,ve=vax*ex+vay*ey+s.vz*ez;let Fe=0,Na=0;
  const Va3=Math.hypot(Va,s.vz),Vx=Math.sqrt(Math.max(0,Va3*Va3-ve*ve));
  for(let i=0;i<ST.length;i+=2){const l=P.xcg-ST[i],u=ve+s.r*l,f=-0.5*rho*ST[i+1]*Math.abs(u)*u;Fe+=f;Na+=f*l}
  // lifting terms, linear in the local sideslip and fading as the flow turns broadside; fins stall
  for(const[x,C,st]of P.LAT){const l=P.xcg-x,u=ve+s.r*l;let f=-0.5*rho*C*u*Vx;
    if(st&&Va3>0.5){const b=Math.atan2(Math.abs(u),Vx);if(b>st)f*=Math.tan(st)/Math.tan(b)}Fe+=f;Na+=f*l}
  Na-=P.Nr*Va3*s.r;
  // the controller puts yaw before thrust: it can take a pair down to zero and the other up to full, and the total thrust
  // drops when the difference it needs is more than the props have spare
  const Nmax=P.armZ*Tmax/2;
  const Nfc=P.yawHold?Math.max(-Nmax,Math.min(Nmax,-P.yawKp*(s.psi-s.psiRef)-P.yawKd*s.r)):0;
  const Tc2=Math.max(0,Math.min(Tc,Tmax-Math.abs(Nfc)/P.armZ));
  const Ft=Tc2+s.Fb;
  const Iz=P.Iyaw0+P.Iyaw1*s.mair/mair0;s.rd=(s.Nb+Na+Nfc)/Iz;s.Iz=Iz;
  s.Fe=Fe;s.Na=Na;s.Nfc=Nfc;s.Nmax=Nmax;s.beta=Va3>0.5?Math.asin(Math.max(-1,Math.min(1,-ve/Va3))):0;
  const ax=(Ft*s2*cp+fax+Fe*ex)/m, ay=(Ft*c2*cp-W+fay+Fe*ey)/m, az=(Ft*sp+Fe*ez)/m;
  s.r+=s.rd*dt;s.psi+=s.r*dt;
  s.vx+=ax*dt; s.vy+=ay*dt; s.vz+=az*dt; s.x+=s.vx*dt; s.y+=s.vy*dt; s.z+=s.vz*dt; s.az=az; s.ay=ay;
  // ground contact: the airframe cannot go below its stand height; counted so a run that touches down says so
  if(s.y<P.y0){s.y=P.y0;if(s.vy<0)s.vy=0;s.contacts=(s.contacts||0)+1}
  s.ax=ax; s.a=Math.hypot(ax,ay+g)/g; s.Tp=Tc2;s.Nfc=Nfc; s.L=L; s.D=D; s.t+=dt;
  // battery drain: momentum-theory prop power over a fixed efficiency
  const vi=-Vinf/2+Math.sqrt(Vinf*Vinf/4+Tc2/(2*rho*P.Aprop));
  s.vi=vi;s.Vinf=Vinf;s.Tmax=Tmax;
  s.Pel=Tc2*(Vinf+vi)/P.etaP+P.Pidle;
  s.I+=(s.Pel/s.Vb-s.I)*Math.min(1,dt/0.03);
  s.soc=Math.max(0,s.soc-s.I*dt/3600/s.cap);
  if(s.soc<=0.02)s.dead=true;
  // invalid-state guard: a non-finite or unphysical state stops the run and names the cause instead of drawing nonsense
  const bad=![s.x,s.y,s.z,s.vx,s.vy,s.vz,s.psi,s.r,s.th,s.soc].every(Number.isFinite)?'non-finite state':
    s.kind==='air'&&s.B.some(b=>!(b.mair>=0)||!(b.Pt>=0))?'negative air mass or pressure':
    Math.hypot(s.vx,s.vy,s.vz)>P.aS?'speed above the speed of sound, outside the model':null;
  if(bad){s.fault=bad;s.dead=true}
}
const api={P,BASE,ENV0,set,init:o=>init(o),step,air,airB,clone,windAt,ocvCell};
Object.defineProperty(api,'mair0',{get:()=>mair0,enumerable:true});Object.defineProperty(api,'mair1',{get:()=>mair1,enumerable:true});
if(typeof module!=='undefined')module.exports=api; else root.DartPhys=api;
})(this);
