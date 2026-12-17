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
const g=9.80665,ga=1.4;   // standard gravity; gamma of air for the nozzle (ideal-gas expansion below 60 bar)
const AP=typeof module!=='undefined'?require('./airprops.js'):root.CronusAirProps,RA=AP.R,R=RA;
// fuselage drag from the OpenFOAM study (cfd.js, written by tools/cfd_table.py from the runs in cfd/); null if not loaded
const CFD=typeof module!=='undefined'?(()=>{try{return require('./cfd.js')}catch(e){return null}})():(root.CronusCFD||null);
const Gam=Math.sqrt(ga)*Math.pow(2/(ga+1),(ga+1)/(2*(ga-1)));
const P={
  mDry:1.174,       // everything except the two tanks, their regulators and the air (component table in model.js)
  tankKg:0.716,     // two 0.4 L carbon tanks + two regulators with transducers
  T0:108,           // static prop thrust at Vref in 1.2 kg/m^3 air, 4 x 27 N (guess)
  Vp:95,            // prop pitch speed at Vref, m/s
  pitchIn:7.5,      // prop pitch, inches (guess): with Vp it fixes the rotor speed
  Rprop:0.0889,     // prop radius, m
  CdA:0.0062,       // drag area nose-on, m^2: set in setup() from the component build-up at 250 km/h, jets off
  // ---- component drag build-up (Raymer's method; the coefficients are handbook estimates, not measured) ----
  Qpod:1.3,Qwing:1.1,Qfin:1.05, // interference factors: pods blended to the fuselage, wing on the pods, fins on the legs
  podJ:0.15,        // share of each pod's surface hidden in its junction with the fuselage (estimate)
  tcWing:0.09,cWing:0.108,tcFin:0.014,cFin:0.086, // thickness ratios and chords, m
  armD:0.010,armL:0.0945,CdArm:1.1, // four round arms, diameter and exposed length, m, broadside in cruise; crossflow drag coefficient
  motD:0.034,CdMot:0.6,  // four motor bells, diameter, m, and drag coefficient on their frontal area (behind the prop hubs)
  AfootCd:0.0004,   // four TPU feet and leg ends, drag area together, m^2 (estimate)
  leak:0.05,        // leakage, gaps and protuberances, share of the total (estimate)
  fuseCfd:1,        // 1: fuselage drag (with its base) from the OpenFOAM table, 0: from the handbook method
  cfdScale:1,       // factor on the OpenFOAM fuselage value (1; the Monte Carlo study varies it within the grid uncertainty)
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
  // ---- six-degree-of-freedom model (step) ----
  // mass properties with the tanks empty (tank hardware in, no air), from the component table in model.js: CG station from
  // the nose, m, and the principal inertias about it, kg m^2: roll (about the fuselage axis), pitch (about the wing axis),
  // yaw (about the axis normal to the wings). Products of inertia are zero for the symmetric airframe; the air in two
  // unequally full tanks adds its own.
  xcg0:0.28291,I0:[0.013244,0.038949,0.046097],
  xAir:0.306,rTank:0.0275,lTank:0.217,
  xRot:0.150,       // rotor disc station from the nose, m
  kQ:0.02,          // rotor reaction torque per unit thrust, N m per N (estimate for a 7 x 7.5 in prop)
  tauM:0.04,        // motor and rotor thrust time constant, s (estimate)
  xWing:0.273,      // wing quarter-chord station, m
  bWing:0.448,      // wing tip to tip, m
  aStall:0.244,     // wing stall angle, rad (14 deg, estimate); beyond it a flat-plate normal force, CN = 1.8 sin(alpha)
  attKp:6,rateKp:15,// attitude loop, 1/s: rate command per rad of error; rate loop, 1/s (moment = inertia x gain x rate error)
  xNoz:0.507,       // nozzle exit station, m
  rateKi:40,iwMax:0.6,// rate loop integral gain, 1/s^2, and its limit, rad (controller design choice)
  tauFa:0.5,        // time constant of the guidance estimate of the aerodynamic force, s (controller design choice)
  thMax:1.92,       // most tilt the guidance asks for, rad (110 degrees from vertical; controller design choice)
  Z:1.11,           // real-gas compressibility at the fill pressure and 20 C, set in setup() from the property table
  rh:0,             // relative humidity of the outside air, 0..1 (setting; 0 is the standard dry atmosphere)
  // ---- air system, per booster (thermodynamic model) ----
  rIn:0.024,        // tank inner radius, m (0.4 L in a 48 mm bore)
  mLiner:0.10,cLiner:900,  // aluminium liner mass, kg, and specific heat, J/(kg K) (estimate)
  mWrap:0.13,cWrap:1000,   // carbon overwrap mass and specific heat (estimate)
  Gwall:16,         // conductance liner to the middle of the wrap, W/K (0.6 W/(m K) carbon, 1.5 mm, 0.04 m^2; estimate)
  hOut:10,Aout:0.045,      // outside of the tank to the air in the pod, W/(m^2 K), and area, m^2 (estimate)
  hInK:1,           // multiplier on the inside natural-convection coefficient (1 = the correlation; for sensitivity studies)
  kSPE:0.0056,      // regulator supply-pressure effect: outlet rise per unit fall of tank pressure (estimate, 1.5 bar over the blow-down)
  kDroop:4.3e6,     // regulator droop with flow, Pa per kg/s (estimate, 2 bar at 47 g/s)
  tauReg:0.02,      // regulator outlet response time, s (estimate)
  boreMm:4.57,      // ball valve and feed line bore, mm (1/4 in tube, 0.035 in wall)
  Kline:2.3,        // feed line loss coefficient: tube friction, entry, two fittings and the turn into the nozzle (estimate)
  Cdv:0.9,          // ball valve port discharge coefficient (estimate)
  Cd:0.98,          // nozzle throat discharge coefficient (estimate for a rounded convergent entry)
  eps:4.47,         // nozzle exit to throat area ratio (design)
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
  P.pa=101325*Math.pow(1-2.25577e-5*P.elev,5.25588);P.Ta=273.15+P.tempC;
  // moist air: water vapour at the relative humidity (Buck's saturation pressure) displaces dry air, which lowers density
  P.pv=P.rh*611.21*Math.exp((18.678-P.tempC/234.5)*(P.tempC/(257.14+P.tempC)));P.rho=(P.pa-P.pv)/(287.05*P.Ta)+P.pv/(461.5*P.Ta);
  P.aS=Math.sqrt(ga*R*P.Ta);P.mu=1.716e-5*Math.pow(P.Ta/273.15,1.5)*383.55/(P.Ta+110.4); // speed of sound, Sutherland viscosity
  At1=Math.PI*Math.pow(P.throatMm/2000,2);At=P.nB*At1;Vt=P.tankL/1000;P.Z=1+0.08*Math.pow(Math.max(0,(P.tankBar-100)/210),1.5);
  // each tank is filled to the fill pressure at 20 C (the fill station), then soaks to the outside temperature
  const rf=gas.rho(P.tankBar*1e5,293.15);P.Z=gas.Z(rf,293.15);mair1=rf*Vt;mair0=P.nB*mair1;
  // tank inside: a cylinder of the bore below holding the tank volume; valve bore and feed line as equivalent areas
  P.Ain=2*Math.PI*P.rIn*(Vt/(Math.PI*P.rIn*P.rIn))+2*Math.PI*P.rIn*P.rIn;
  P.Abore=Math.PI*Math.pow(P.boreMm/2000,2);P.Aline=P.Abore/Math.sqrt(P.Kline);
  // nozzle exit Mach number for the area ratio (supersonic branch) and the exit-to-supply pressure ratio
  {let M=3;for(let i=0;i<40;i++){const f=Math.pow((1+0.2*M*M)/1.2,3)/M-P.eps,d=(Math.pow((1+0.2*M*M)/1.2,3)/M*(-1/M+1.2*M/(1+0.2*M*M)));M-=f/d}P.Me=M;P.peR=Math.pow(1+0.2*M*M,-3.5)}
  // crossflow strips along the body, 20 mm long: station (m from the nose) and drag area of the body plus the two pods
  ST=[];for(let x=0.01;x<0.54;x+=0.02){const mm=x*1000,rb=mm<70?47.5*Math.sqrt(1-Math.pow(1-mm/70,2)):mm<430?47.5:47.5-(mm-430)/110*34.5,
    rp=mm<178||mm>505?0:mm<218?32*Math.sqrt(1-Math.pow(1-(mm-178)/40,2)):mm<452?32:32-(mm-452)/53*22.5;
    ST.push(x,P.CdX*0.02*(2*rb+2*0.6*2*rp)/1000)}
  // wetted areas of the bodies, from the same profiles (surface of revolution)
  let sb=0,sp=0;for(let mm=0;mm<540;mm+=1){const a=rB(mm),b=rB(mm+1),c=rP(mm),d=rP(mm+1);
    sb+=Math.PI*(a+b)*Math.hypot(1,b-a)*1e-6;if(c>0||d>0)sp+=Math.PI*(c+d)*Math.hypot(1,d-c)*1e-6}
  P.SwB=sb;P.SwP=sp*(1-P.podJ);
  P.CdA=dragBuild(250/3.6,[0,0],null)}
// fuselage and pod radius against station, mm
function rB(mm){return mm<70?47.5*Math.sqrt(Math.max(0,1-Math.pow(1-mm/70,2))):mm<430?47.5:Math.max(13,47.5-(mm-430)/110*34.5)}
function rP(mm){return mm<178||mm>505?0:mm<218?32*Math.sqrt(1-Math.pow(1-(mm-178)/40,2)):mm<452?32:32-(mm-452)/53*22.5}
// Drag area (m^2) at airspeed V by component, jets says which pod nozzles are flowing (their base then carries no base drag).
// Friction items: turbulent flat-plate skin friction at each item's Reynolds number, compressibility-corrected, times its
// form factor, interference factor and wetted area. Pressure items: arms broadside, motor bells, feet, and base areas.
const DBO=[];
function dragBuild(V,jets,list){const M=Math.max(0.01,V/P.aS),nu=P.mu/P.rho,cfK=Math.pow(1+0.144*M*M,-0.65);
  const cf=Lr=>{const Re=Math.max(1e4,V*Lr/nu);return 0.455/Math.pow(Math.log10(Re),2.58)*cfK};
  const fB=540/95,fP=327/64,ffB=1+60/Math.pow(fB,3)+fB/400,ffP=1+60/Math.pow(fP,3)+fP/400,m18=1.34*Math.pow(M,0.18);
  const ffW=(1+0.6/0.3*P.tcWing+100*Math.pow(P.tcWing,4))*m18,ffF=(1+0.6/0.3*P.tcFin+100*Math.pow(P.tcFin,4))*m18;
  const cdb=0.139+0.419*Math.pow(M-0.161,2),aBase=Math.PI*0.013*0.013,aPod=Math.PI*0.0095*0.0095;
  const it=[['Fuselage',cf(0.54)*ffB*P.SwB],['Pods, two',cf(0.327)*ffP*P.Qpod*2*P.SwP],
    ['Wing',cf(P.cWing)*ffW*P.Qwing*P.S*(1.977+0.52*P.tcWing)],['Fins, four',cf(P.cFin)*ffF*P.Qfin*8*0.0074],
    ['Arms, broadside',4*P.CdArm*P.armD*P.armL],['Motor bells',4*P.CdMot*Math.PI*P.motD*P.motD/4],['Feet and leg ends',P.AfootCd],
    ['Base areas',cdb*(aBase+(jets&&jets[0]?0:aPod)+(jets&&jets[1]?0:aPod))]];
  // OpenFOAM fuselage: the table covers the body with its own 26 mm base, so that base leaves the base-area item; outside the
  // computed speeds the table's end value is scaled with the handbook trend (skin friction with Reynolds number)
  if(P.fuseCfd&&CFD){const hb=v=>{const Mv=Math.max(0.01,v/P.aS),cK=Math.pow(1+0.144*Mv*Mv,-0.65),Re=Math.max(1e4,v*0.54/nu);
      return 0.455/Math.pow(Math.log10(Re),2.58)*cK*ffB*P.SwB+(0.139+0.419*Math.pow(Mv-0.161,2))*aBase};
    it[0]=['Fuselage and base, CFD',cfdFuse(V,hb)*P.cfdScale];it[7][1]-=cdb*aBase}
  let t=0;for(const[,a]of it)t+=a;const lk=t*P.leak/(1-P.leak);t+=lk;
  if(list){list.length=0;for(const[n,a]of it)list.push([n,a]);list.push(['Leakage, protuberances',lk])}
  return t}
// fuselage drag area from the table at airspeed V: linear in the logarithm of speed between computed points, the end values
// scaled by the handbook trend hb outside them
function cfdFuse(V,hb){const T=CFD.V,C=CFD.CdA,n=T.length;
  if(V<=T[0])return C[0]*hb(Math.max(1,V))/hb(T[0]);if(V>=T[n-1])return C[n-1]*hb(V)/hb(T[n-1]);
  let i=0;while(V>T[i+1])i++;const f=Math.log(V/T[i])/Math.log(T[i+1]/T[i]);return C[i]+(C[i+1]-C[i])*f}
const JET=[0,0];let CDA_STEP=null;   // the step sets the drag area once from its starting airspeed (it changes little in 1 ms)
P.g=g;
const BASE={tankBar:P.tankBar,regBar:P.regBar,throatMm:P.throatMm},ENV0={tempC:P.tempC,elev:P.elev,rh:P.rh};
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
function booster(sd,sg){const b={sd,sg,mair:mair1,valve:0,fired:false,k:1,md:0,ve:0,Fb:0,imp:0,tFire:null};initTank(b,1);return b}
function init(o){const a=P.ages[(o&&o.age)||0],kind=(o&&o.kind)||'air';
  const own=kind==='air'?P.tankKg+mair0:kind==='solid'?P.solidCase+P.solidProp:0,bal=o&&o.match?P.tankKg+mair0-own:0;
  return{kind,bal,sprop:P.solidProp,sburn:P.solidBurn,t:0,m:P.mDry+bal+own,x:0,y:P.y0,vx:0,vy:0,vax:0,vay:0,w:0,th:0,launched:false,tl:0,
  mair:kind==='air'?mair0:0,valve:0,fired:false,tFire:null,Pt:P.tankBar*1e5,Pc:P.regBar*1e5,Tt:293,md:0,ve:0,Fb:0,imp:0,
  Tp:0,L:0,D:0,Dw:0,ax:0,a:1,vi:0,Vinf:0,Tmax:0,
  cap:P.capAh*a[0],R0:P.Rpack*a[1],soc:1,I:0,Vb:P.cells*4.2,ocv:P.cells*4.2,Pel:0,lim:1,cut:1,dead:false,
  z:0,vz:0,az:0,psi:0,r:0,rd:0,psiRef:0,beta:0,Fe:0,Nb:0,Na:0,Nfc:0,Nmax:0,zcg:0,Iz:0,
  B:kind==='air'?[booster('L',-1),booster('R',1)]:null,
  // six-degree-of-freedom state: attitude quaternion (body to world, w x y z), body rates (roll, pitch, yaw: about the
  // fuselage axis, the right wing and the axis normal to both), the four rotor thrusts, the last aerodynamic force (world)
  q:Q_STAND.slice(),om:[0,0,0],iw:[0,0],Tr:[0,0,0,0],Faw:[0,0,0],FaF:[0,0,0],phi:0,Mb:[0,0,0],Ma:[0,0,0],Mc:[0,0,0],alpha:0,contacts:0}}
// both boosters together: setting fired opens or closes both valves, reading it says whether either is commanded open
function wire(s){if(s.B)Object.defineProperty(s,'fired',{get(){return s.B[0].fired||s.B[1].fired},set(v){for(const b of s.B)b.fired=!!v},enumerable:true});return s}
const init0=init;init=o=>wire(init0(o));
function clone(s){const c=Object.assign({},s);for(const k of['q','om','iw','Tr','Faw','FaF','Mb','Ma','Mc'])if(s[k])c[k]=s[k].slice();if(s.B){delete c.fired;c.B=s.B.map(b=>Object.assign({},b));wire(c)}return c}

// ---------- real-gas air ----------
// Compressibility Z and internal energy u of dry air on a density x temperature grid, from the reference equation of state
// (airprops.js, written by tools/air_table.py with CoolProp), interpolated bilinearly: under 0.05 % in Z and 15 J/kg in u
// against the equation itself over 150 to 360 K and up to 440 kg/m^3.
function lerp2(tab,ga1,ga2,a,b){const[a0,da,na]=ga1,[b0,db,nb]=ga2;let x=(a-a0)/da,y=(b-b0)/db;
  x=x<0?0:x>na-1.000001?na-1.000001:x;y=y<0?0:y>nb-1.000001?nb-1.000001:y;
  const i=x|0,j=y|0,fx=x-i,fy=y-j,k=i*nb+j;
  return tab[k]*(1-fx)*(1-fy)+tab[k+nb]*fx*(1-fy)+tab[k+1]*(1-fx)*fy+tab[k+nb+1]*fx*fy}
// Below about 132 K the air can cross its dew line. The table holds the gas phase only (smooth, and metastable inside the
// two-phase dome): the model does not condense the air, it flags the state (supersat) so the pages can say so.
const SAT=AP.sat,TSAT=SAT.T[0]+SAT.T[1]*(SAT.T[2]-1);
function satAt(T,o){let x=(T-SAT.T[0])/SAT.T[1];x=x<0?0:x>SAT.T[2]-1.000001?SAT.T[2]-1.000001:x;const i=x|0,f=x-i;
  for(const k of['rv','rl','uv','ul','pv'])o[k]=SAT[k][i]*(1-f)+SAT[k][i+1]*f;return o}
const SO={};
const gas={
  R:RA,
  Zg:(r,T)=>lerp2(AP.Z,AP.rho,AP.T,r,T),ug:(r,T)=>lerp2(AP.u,AP.rho,AP.T,r,T),
  u:(r,T)=>gas.ug(r,T),
  p:(r,T)=>gas.Zg(r,T)*r*RA*T,
  Z:(r,T)=>gas.Zg(r,T),
  h:(r,T)=>gas.ug(r,T)+gas.Zg(r,T)*RA*T,
  // supersaturation: pressure over the dew pressure at that temperature (above 1 the vapour could condense)
  supersat(p,T){if(T>=TSAT)return 0;satAt(T,SO);return p/SO.pv},
  // saturation (dew) temperature at a pressure, for the condensation flags; NaN above the critical region
  Tdew(p){if(p>=SAT.pv[SAT.T[2]-1])return NaN;let lo=0,hi=SAT.T[2]-1;while(hi-lo>1){const m=(lo+hi)>>1;if(SAT.pv[m]<p)lo=m;else hi=m}
    if(p<=SAT.pv[0])return SAT.T[0];return SAT.T[0]+SAT.T[1]*(lo+(p-SAT.pv[lo])/(SAT.pv[hi]-SAT.pv[lo]))},
  mu:(r,T)=>lerp2(AP.mu,AP.rho1,AP.T1,r,T),k:(r,T)=>lerp2(AP.k,AP.rho1,AP.T1,r,T),
  cp:(r,T)=>lerp2(AP.cp,AP.rho1,AP.T1,r,T),beta:(r,T)=>lerp2(AP.beta,AP.rho1,AP.T1,r,T),
  // temperature from density and internal energy: u rises with T at fixed density, so a safeguarded Newton search
  T(r,u,Tg){let lo=AP.T[0],hi=AP.T[0]+AP.T[1]*(AP.T[2]-1),T=Math.min(hi,Math.max(lo,Tg||293));
    for(let i=0;i<60;i++){const f=gas.u(r,T)-u;if(f>0)hi=T;else lo=T;const d=(gas.u(r,T+0.05)-gas.u(r,T-0.05))/0.1;
      let Tn=d>1?T-f/d:(lo+hi)/2;if(!(Tn>lo&&Tn<hi))Tn=(lo+hi)/2;if(Math.abs(Tn-T)<1e-7){T=Tn;break}T=Tn}return T},
  // density of the gas phase from pressure and temperature
  rho(p,T,rg){let r=rg||p/(RA*T);for(let i=0;i<20;i++){const f=gas.Zg(r,T)*r*RA*T-p,d=(gas.Zg(r+0.05,T)*(r+0.05)-gas.Zg(Math.max(0,r-0.05),T)*Math.max(0,r-0.05))*RA*T/(r+0.05-Math.max(0,r-0.05));
    const dr=-f/d;r+=dr;if(r<1e-6)r=1e-6;if(Math.abs(dr)<1e-10*r)break}return r},
  // temperature after isenthalpic throttling (regulator) to pressure p from enthalpy h, gas phase
  throttle(h,p,Tg){let T=Tg||293,r=gas.rho(p,T);
    for(let i=0;i<12;i++){r=gas.rho(p,T,r);const hh=(rr,TT)=>gas.ug(rr,TT)+gas.Zg(rr,TT)*RA*TT,f=hh(r,T)-h,r2=gas.rho(p,T+0.1,r),d=(hh(r2,T+0.1)-hh(r,T))/0.1;
      const dT=-f/(d>1?d:1004);T+=dT;if(Math.abs(dT)<1e-6)break}return T},
  inRange:(r,T)=>T>=AP.T[0]&&T<=AP.T[0]+AP.T[1]*(AP.T[2]-1)&&r<=AP.rho[1]*(AP.rho[2]-1)};
// isentropic flow function of an orifice or throat: mass flow = A p0 psi(p/p0) / sqrt(R T0) (ideal gas, gamma 1.4)
const RCRIT=Math.pow(2/(ga+1),ga/(ga-1));
function psiF(r){return r<=RCRIT?Gam:r>=1?0:Math.sqrt(2*ga/(ga-1)*(Math.pow(r,2/ga)-Math.pow(r,(ga+1)/ga)))}
// open area of the ball valve as a fraction of its bore: the bore through the ball slides across the seat port as the ball
// turns, two equal circles whose centres part by 2 r sin(theta), closed at 90 degrees (theta = (1 - opening) x 90 degrees)
function valveFrac(phi){if(phi<=0)return 0;if(phi>=1)return 1;const d=2*Math.sin((1-phi)*Math.PI/2);if(d>=2)return 0;
  return(2*Math.acos(d/2)-d/2*Math.sqrt(4-d*d))/Math.PI}
// natural convection inside the tank: turbulent vertical-surface correlation Nu = 0.13 Ra^(1/3), so h does not depend on size
function hIn(r,T,Tw){const dT=Math.abs(Tw-T);if(dT<1e-6||r<1e-3)return 0;const Tf=(T+Tw)/2;
  const k=gas.k(r,Tf),mu=gas.mu(r,Tf),cp=gas.cp(r,Tf),b=Math.abs(gas.beta(r,Tf));
  return P.hInK*0.13*k*Math.cbrt(g*b*dT*r*r*cp/(mu*k))}
// the nozzle supply pressure: the valve and feed line in series with the nozzle throat, solved so that the same mass flows
// through both (bisection on the pressure between them)
function flowSolve(Pc,T0,phi,nT,o){const sq=Math.sqrt(RA*T0),Av=P.Cdv*nT*P.Abore*valveFrac(phi);o.md=0;o.Pn=0;if(Av<=0||Pc<=P.pa)return o;
  const Ae=1/Math.sqrt(1/(Av*Av)+1/Math.pow(nT*P.Aline,2)),An=P.Cd*nT*At1;
  let lo=P.pa,hi=Pc;for(let i=0;i<40;i++){const pn=(lo+hi)/2,f=Ae*Pc*psiF(pn/Pc)-An*pn*psiF(P.pa/pn);if(f>0)lo=pn;else hi=pn}
  o.Pn=(lo+hi)/2;o.md=An*o.Pn*psiF(P.pa/o.Pn)/sq;return o}
// thrust of a fixed-geometry convergent-divergent nozzle (area ratio P.eps). Under-expanded: momentum plus pressure thrust at
// the exit. Over-expanded: the flow leaves the wall where it reaches ambient pressure (as drawn in the cutaway), so thrust
// is the expansion to ambient. Velocities times the nozzle velocity efficiency.
function thrustOf(md,Pn,T0,nT,o){o.F=0;o.ve=0;o.pe=P.pa;o.Te=T0;if(md<=0)return o;const cpA=ga*RA/(ga-1),pa=P.pa;
  if(Pn*RCRIT<pa){o.ve=P.eta*Math.sqrt(2*cpA*T0*(1-Math.pow(pa/Pn,(ga-1)/ga)));o.Te=T0*Math.pow(pa/Pn,(ga-1)/ga);o.F=md*o.ve;return o}
  const pe=Pn*P.peR;o.pe=pe;
  if(pe>=pa){const Te=T0/(1+0.2*P.Me*P.Me),ue=P.eta*P.Me*Math.sqrt(ga*RA*Te);o.Te=Te;o.F=md*ue+(pe-pa)*nT*At1*P.eps;o.ve=o.F/md}
  else{o.ve=P.eta*Math.sqrt(2*cpA*T0*(1-Math.pow(pa/Pn,(ga-1)/ga)));o.Te=T0*Math.pow(pa/Pn,(ga-1)/ga);o.F=md*o.ve}
  return o}
const FO={},TO={};
// tank, wall, regulator, valve, feed line and nozzle, for nT identical tanks lumped together (1: one booster, 2: both).
// Works on any state that has mair, valve, fired and imp; the rest is filled in on the first call. k (0..1, default 1) is
// the valve opening the servo is commanded to while fired is set.
function initTank(s,nT){const V=nT*Vt,r=s.mair/V,T=P.Ta;s.Tt=T;s.Tw=T;s.Tf=T;s.U=s.mair*gas.u(r,T);s.U0=s.U;s.m0=s.mair;
  s.Pt=gas.p(r,T);s.Pc=Math.min(s.Pt,P.regBar*1e5);s.Tc=T;s.Qin=0;s.Hout=0;s.Pn=0;s.md=0;s.Te=T;s.pe=P.pa;if(s.valve==null)s.valve=0}
function airCore(s,dt,nT){
  if(s.U==null)initTank(s,nT);
  const V=nT*Vt,m=s.mair,r=m/V;
  const T=m>1e-9?gas.T(r,s.U/m,s.Tt):s.Tt;s.Tt=T;s.Pt=m>1e-9?gas.p(r,T):0;const ht=m>1e-9?gas.h(r,T):0;s.rhoT=r;
  if(m>1e-9&&!gas.inRange(r,T))s.gasFault='tank air outside the property table';
  // heat from the liner into the air, and the two wall layers: aluminium liner, carbon wrap, outside air
  const Qg=hIn(r,T,s.Tw)*nT*P.Ain*(s.Tw-T);s.hIn=hIn(r,T,s.Tw);
  const Gl=nT*P.Gwall*(s.Tf-s.Tw),Qo=nT*P.hOut*P.Aout*(P.Ta-s.Tf);
  // regulator: set pressure, rising as the supply falls and drooping with flow, followed with a short lag; never above the tank
  const Pcs=Math.min(s.Pt,P.regBar*1e5+P.kSPE*(P.tankBar*1e5-s.Pt)-P.kDroop*s.md/nT);
  s.Pc+=(Pcs-s.Pc)*(1-Math.exp(-dt/P.tauReg));if(s.Pc>s.Pt)s.Pc=s.Pt;
  // the servo turns the ball toward the commanded opening at the valve's full-travel rate
  const tgt=s.fired?(s.k==null?1:s.k):0;s.vt=tgt;
  if(s.valve<tgt)s.valve=Math.min(tgt,s.valve+dt/P.valveS);else if(s.valve>tgt)s.valve=Math.max(tgt,s.valve-dt/P.valveS);
  // the air cools through the regulator at constant enthalpy (Joule-Thomson), then reaches the nozzle
  s.Tc=m>1e-9&&s.Pc>0?gas.throttle(ht,s.Pc,s.Tc||T):T;
  s.md=0;s.ve=0;s.Fb=0;s.Pn=0;s.pe=P.pa;s.Te=s.Tc;
  if(s.valve>0&&m>1e-6*nT&&s.Pc>P.pa*1.02){flowSolve(s.Pc,s.Tc,s.valve,nT,FO);
    s.md=Math.min(FO.md,m/dt);s.Pn=FO.Pn;thrustOf(s.md,s.Pn,s.Tc,nT,TO);s.Fb=TO.F;s.ve=TO.ve;s.pe=TO.pe;s.Te=TO.Te}
  // the jet's exit state against air's dew line: above 1 it could condense (fog in the jet; not modelled)
  s.jetSat=s.md>0?gas.supersat(Math.max(s.pe,P.pa),s.Te):0;s.tankSat=s.mair>0?gas.supersat(s.Pt,s.Tt):0;
  s.mair=Math.max(0,m-s.md*dt);s.U=s.mair>0?s.U+(-s.md*ht+Qg)*dt:0;
  s.Tw+=(-Qg+Gl)/(nT*P.mLiner*P.cLiner)*dt;s.Tf+=(-Gl+Qo)/(nT*P.mWrap*P.cWrap)*dt;
  s.Qin+=Qg*dt;s.Hout+=s.md*ht*dt;s.imp+=s.Fb*dt;
}
function air(s,dt){airCore(s,dt,P.nB)}
// one booster on its own
function airB(b,dt){airCore(b,dt,1)}
setup();
// the earlier model (point mass in the vertical plane, kinematic pitch, one yaw degree of freedom), kept for comparison
function stepLegacy(s,dt,env){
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
    s.kind==='air'&&s.B.some(b=>b.gasFault)?s.B.find(b=>b.gasFault).gasFault:
    Math.hypot(s.vx,s.vy,s.vz)>P.aS?'speed above the speed of sound, outside the model':null;
  if(bad){s.fault=bad;s.dead=true}
}
// ================= six-degree-of-freedom rigid body =================
// Frames. World: x along the flight line, y up, z to the right of the flight line (right-handed). Body: x out of the nose
// along the fuselage (the thrust axis), y toward the right wing, z = x cross y (down in level flight, forward when standing).
// q rotates body vectors into the world. Body rates w = (p, q, r) about body x, y, z; positive r turns the nose to the right.
// The rigid-body equations are integrated with classical fourth-order Runge-Kutta in 1 ms steps: forces and moments from the
// rotors, the boosters and the controller are held over each step (they change at the 1 ms control rate); aerodynamic forces
// are evaluated at every stage, so they follow the motion inside the step. The quaternion is renormalised after each step.
const qmul=(a,b)=>[a[0]*b[0]-a[1]*b[1]-a[2]*b[2]-a[3]*b[3],a[0]*b[1]+a[1]*b[0]+a[2]*b[3]-a[3]*b[2],
  a[0]*b[2]-a[1]*b[3]+a[2]*b[0]+a[3]*b[1],a[0]*b[3]+a[1]*b[2]-a[2]*b[1]+a[3]*b[0]];
// rotation matrix columns: body x, y, z axes in world coordinates
function qBasis(q){const[w,x,y,z]=q;return[[1-2*(y*y+z*z),2*(x*y+w*z),2*(x*z-w*y)],[2*(x*y-w*z),1-2*(x*x+z*z),2*(y*z+w*x)],[2*(x*z+w*y),2*(y*z-w*x),1-2*(x*x+y*y)]]}
const toW=(B,v)=>[B[0][0]*v[0]+B[1][0]*v[1]+B[2][0]*v[2],B[0][1]*v[0]+B[1][1]*v[1]+B[2][1]*v[2],B[0][2]*v[0]+B[1][2]*v[1]+B[2][2]*v[2]];
const toB=(B,v)=>[B[0][0]*v[0]+B[0][1]*v[1]+B[0][2]*v[2],B[1][0]*v[0]+B[1][1]*v[1]+B[1][2]*v[2],B[2][0]*v[0]+B[2][1]*v[1]+B[2][2]*v[2]];
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
// quaternion from three orthonormal body axes given in world coordinates (Shepperd's method)
function qFromBasis(X,Y,Z){const m00=X[0],m10=X[1],m20=X[2],m01=Y[0],m11=Y[1],m21=Y[2],m02=Z[0],m12=Z[1],m22=Z[2],t=m00+m11+m22;let q;
  if(t>0){const S=Math.sqrt(t+1)*2;q=[0.25*S,(m21-m12)/S,(m02-m20)/S,(m10-m01)/S]}
  else if(m00>m11&&m00>m22){const S=Math.sqrt(1+m00-m11-m22)*2;q=[(m21-m12)/S,0.25*S,(m01+m10)/S,(m02+m20)/S]}
  else if(m11>m22){const S=Math.sqrt(1+m11-m00-m22)*2;q=[(m02-m20)/S,(m01+m10)/S,0.25*S,(m12+m21)/S]}
  else{const S=Math.sqrt(1+m22-m00-m11)*2;q=[(m10-m01)/S,(m02+m20)/S,(m12+m21)/S,0.25*S]}
  const n=Math.hypot(...q);return q.map(v=>v/n)}
// standing on its tail legs: nose up, right wing along world z
const Q_STAND=qFromBasis([0,1,0],[0,0,1],[1,0,0]);
function inv3(I){const[a,b,c]=I[0],[d,e,f]=I[1],[g,h,k]=I[2],A=e*k-f*h,B=-(d*k-f*g),C=d*h-e*g,det=a*A+b*B+c*C;
  return[[A/det,-(b*k-c*h)/det,(b*f-c*e)/det],[B/det,(a*k-c*g)/det,-(a*f-c*d)/det],[C/det,-(a*h-b*g)/det,(a*e-b*d)/det]]}
const mv3=(M,v)=>[M[0][0]*v[0]+M[0][1]*v[1]+M[0][2]*v[2],M[1][0]*v[0]+M[1][1]*v[1]+M[1][2]*v[2],M[2][0]*v[0]+M[2][1]*v[1]+M[2][2]*v[2]];
// mass properties now: CG in body coordinates relative to the empty-tank CG, and the inertia tensor about the current CG.
// The airframe without air is the empty-tank table (ballast on a rival sits at the CG); each tank's air is a solid cylinder.
function inertia(s,m){const mE=m-(s.B?s.B[0].mair+s.B[1].mair:0),pts=[];
  if(s.B)s.B.forEach((b,i)=>pts.push([b.mair,[-(P.xAir-P.xcg0),i?P.dB:-P.dB,0]]));
  let c=[0,0,0];for(const[mi,r]of pts){c[0]+=mi*r[0]/m;c[1]+=mi*r[1]/m}
  const I=[[P.I0[0],0,0],[0,P.I0[1],0],[0,0,P.I0[2]]];
  const add=(mi,r,lx,lr)=>{const d=[r[0]-c[0],r[1]-c[1],r[2]-c[2]],dd=dot(d,d);
    for(let i=0;i<3;i++)for(let j=0;j<3;j++)I[i][j]+=mi*((i===j?dd:0)-d[i]*d[j]);I[0][0]+=lx;I[1][1]+=lr;I[2][2]+=lr};
  add(mE,[0,0,0],0,0);
  for(const[mi,r]of pts)add(mi,r,mi*P.rTank*P.rTank/2,mi*(3*P.rTank*P.rTank+P.lTank*P.lTank)/12);
  return{c,I,Ii:inv3(I),xcg:P.xcg0+(-c[0])}}
const CLA=2*Math.PI*3/(2+Math.sqrt(9+4)); // wing lift slope for aspect ratio 3, per rad (Helmbold's equation)
// aerodynamic force and moment on the body, in body coordinates, from the air velocity in body coordinates and the rates.
// Crossflow drag on 20 mm strips of body and pods, slender-body and fin terms (P.LAT) in both cross directions, axial drag
// on the nose-on drag area, and the wing: linear lift to the stall, then a flat-plate normal force, with induced drag.
function aero(va,w,xcg,out){const rho=P.rho,u=va[0],V=Math.hypot(va[0],va[1],va[2]),CdA=CDA_STEP!=null?CDA_STEP:dragBuild(V,JET,null);out.CdA=CdA;let F0=-0.5*rho*CdA*V*u,F1=0,F2=0,M0=0,M1=0,M2=0;
  for(let i=0;i<ST.length;i+=2){const x=xcg-ST[i],vy=va[1]+w[2]*x,vz=va[2]-w[1]*x,un=Math.hypot(vy,vz),k=-0.5*rho*ST[i+1]*un;
    const fy=k*vy,fz=k*vz;F1+=fy;F2+=fz;M1-=x*fz;M2+=x*fy}
  const Vx=Math.abs(u);
  for(const[xs,C,st]of P.LAT){const x=xcg-xs,vy=va[1]+w[2]*x,vz=va[2]-w[1]*x,un=Math.hypot(vy,vz);let k=-0.5*rho*C*Vx;
    if(st&&un>1e-9){const b=Math.atan2(un,Vx);if(b>st)k*=Math.tan(st)/Math.tan(b)}
    const fy=k*vy,fz=k*vz;F1+=fy;F2+=fz;M1-=x*fz;M2+=x*fy}
  // wing, at its quarter chord, in the plane of body x and z
  const xw=xcg-P.xWing,uw=u,ww=va[2]-w[1]*xw,Vw=Math.hypot(uw,ww);let L=0,al=0;
  if(Vw>0.5){al=Math.atan2(ww,uw);const q=0.5*rho*Vw*Vw*P.S;let CL,CD;
    const Mw=Math.min(0.9,Vw/P.aS),bb=Math.sqrt(1-Mw*Mw),cla=2*Math.PI*P.AR/(2+Math.sqrt(4+P.AR*P.AR*bb*bb));
    if(Math.abs(al)<P.aStall){CL=cla*al;CD=CL*CL/(Math.PI*P.AR*0.8)}else{CL=0.9*Math.sin(2*al);CD=1.8*Math.sin(al)*Math.sin(al)}
    L=q*CL;const lx=ww/Vw,lz=-uw/Vw,dx=-uw/Vw,dz=-ww/Vw,fx=L*lx+q*CD*dx,fz=L*lz+q*CD*dz;F0+=fx;F2+=fz;M1+=-(xw*fz)}
  // roll damping of the wing (strip theory over the span)
  M0+=-0.5*rho*V*P.S*CLA*P.bWing*P.bWing/12*w[0];
  out.F=[F0,F1,F2];out.M=[M0,M1,M2];out.L=L;out.al=al;return out}
// derivatives of the rigid-body state y = [x,y,z, vx,vy,vz, q0..q3, p,q,r] (world position and velocity, attitude, body rates)
// for body force Fb and moment Mb held over the step; aerodynamics added at each evaluation
const AO={};
function rbDeriv(y,c){const q=[y[6],y[7],y[8],y[9]],w=[y[10],y[11],y[12]],B=qBasis(q);
  let F=c.Fb.slice(),M=c.Mb.slice();
  if(c.aero){const va=toB(B,[y[3]-c.wind,y[4],y[5]]);aero(va,w,c.xcg,AO);for(let i=0;i<3;i++){F[i]+=AO.F[i];M[i]+=AO.M[i]}
    // the aerodynamic forces act on the centre line; with the CG off it across the body (unequal tanks) they add a moment
    const m2=cross([0,c.rc[1],c.rc[2]],AO.F);for(let i=0;i<3;i++)M[i]-=m2[i]}
  const Fw=toW(B,F),Iw=mv3(c.I,w),gyro=cross(w,Iw),wd=mv3(c.Ii,[M[0]-gyro[0],M[1]-gyro[1],M[2]-gyro[2]]);
  const qd=qmul(q,[0,w[0],w[1],w[2]]);
  return[y[3],y[4],y[5],Fw[0]/c.m,Fw[1]/c.m-g,Fw[2]/c.m,0.5*qd[0],0.5*qd[1],0.5*qd[2],0.5*qd[3],wd[0],wd[1],wd[2]]}
function rbRK4(y,c,h){const k1=rbDeriv(y,c),y2=y.map((v,i)=>v+h/2*k1[i]),k2=rbDeriv(y2,c),y3=y.map((v,i)=>v+h/2*k2[i]),k3=rbDeriv(y3,c),
  y4=y.map((v,i)=>v+h*k3[i]),k4=rbDeriv(y4,c);const o=y.map((v,i)=>v+h/6*(k1[i]+2*k2[i]+2*k3[i]+k4[i]));
  const n=Math.hypot(o[6],o[7],o[8],o[9]);for(let i=6;i<10;i++)o[i]/=n;return o}
// vertical force (world y) of full thrust plus the aerodynamics if the body sat at tilt th, wings level, heading psiRef
const AV={};
function vertF(th,pr,vaw,xcg,T){const sT=Math.sin(th),cT=Math.cos(th),cR=Math.cos(pr),sR=Math.sin(pr);
  const X=[cR*sT,cR*cT,sR],Y=[-sR*sT,-sR*cT,cR],Z=cross(X,Y);aero([dot(vaw,X),dot(vaw,Y),dot(vaw,Z)],[0,0,0],xcg,AV);
  return T*X[1]+AV.F[0]*X[1]+AV.F[1]*Y[1]+AV.F[2]*Z[1]}
// rotor layout: (y, z) on the body, spin direction (+1: reaction torque along +x)
const ROT=[[1,1,1],[-1,1,-1],[-1,-1,1],[1,-1,-1]];
function step(s,dt,env){
  if(s.dead){return}
  const m=massOf(s),W=m*g,rho=P.rho;s.m=m;
  // boosters: each tank, regulator, valve and nozzle stepped on its own
  let FL=0,FR=0;
  if(s.kind==='air'){let mt=0,Fb=0,md=0,imp=0,Pt=0,Pc=0,Tt=0,v=0;
    for(const b of s.B){airB(b,dt);mt+=b.mair;Fb+=b.Fb;md+=b.md;imp+=b.imp;Pt+=b.Pt/2;Pc+=b.Pc/2;Tt+=b.Tt/2;v=Math.max(v,b.valve)}
    s.mair=mt;s.Fb=Fb;s.md=md;s.imp=imp;s.Pt=Pt;s.Pc=Pc;s.Tt=Tt;s.valve=v;s.ve=md>0?Fb/md:0;FL=s.B[0].Fb;FR=s.B[1].Fb}
  else{s.md=0;s.ve=0;s.Fb=0;
    if(s.kind==='solid'&&s.fired&&s.sburn>0){s.Fb=P.solidThrust;s.sprop=Math.max(0,s.sprop-P.solidProp/P.solidBurn*dt);s.sburn-=dt;s.imp+=s.Fb*dt}}
  const w=windAt(env,s.t);s.w=w;
  s.ocv=P.cells*ocvCell(s.soc);const Rb=packR(s);s.Vb=Math.max(1,s.ocv-s.I*Rb);
  s.cut=Math.pow(s.Vb/Math.max(1,P.cells*4.2-s.I*s.R0),2)*s.lim;
  if(!s.launched){
    s.Tp=0;s.L=0;s.D=0.5*rho*w*w*P.CdAside;s.Dw=s.D;s.vax=-w;s.vay=0;s.vi=0;s.Vinf=0;s.Tmax=0;
    s.Pel=P.Pidle;s.I=P.Pidle/s.Vb;s.soc=Math.max(0,s.soc-s.I*dt/3600/s.cap);
    if(s.Fb-W>0){s.launched=true}else{s.t+=dt;s.ax=0;s.a=1;return}}
  s.tl+=dt;
  const MP=inertia(s,m),xcg=MP.xcg,rc=MP.c;s.zcg=rc[1];s.Iz=MP.I[2][2];s.Ixx=MP.I[0][0];s.Iyy=MP.I[1][1];
  const B=qBasis(s.q),X=B[0],wb=s.om;
  const vaw=[s.vx-w,s.vy,s.vz],vab=toB(B,vaw),Va=Math.hypot(...vab);s.vax=vaw[0];s.vay=vaw[1];
  // props: thrust and pitch speed scale with pack voltage; the inflow is the air speed along the thrust axis
  const kV=s.Vb/P.Vref,Vinf=Math.max(0,vab[0]);
  if(s.Vb<P.cells*P.Vcut)s.lim=Math.max(0.15,s.lim-1.5*dt);else if(s.Vb>P.cells*P.Vcut+0.6)s.lim=Math.min(1,s.lim+0.2*dt);
  const Tmax=P.T0*(rho/1.2)*kV*kV*Math.max(0,1-Vinf/(P.Vp*kV))*s.lim,T1=Tmax/4;
  JET[0]=FL>0?1:0;JET[1]=FR>0?1:0;CDA_STEP=dragBuild(Va,JET,null);
  // ---- guidance: the force the props should give (as before: hold 25 m, then all spare thrust forward) ----
  // the aerodynamic force the guidance plans around is a filtered estimate (time constant P.tauFa), as a flight controller's
  // estimator would give; feeding back the instantaneous lift makes the attitude and lift loops fight each other
  const kf=1-Math.exp(-dt/P.tauFa);for(let i=0;i<3;i++)s.FaF[i]+=(s.Faw[i]-s.FaF[i])*kf;const Fa=s.FaF;
  const vyT=Math.max(-5,Math.min(6,0.7*(P.hT-s.y))),need=W+m*2.5*(vyT-s.vy);
  const Fv=Math.max(0,Math.min(Tmax*0.999,need-Math.max(0,Fa[1])));
  const climb=s.y<P.hT*0.55&&s.tl<6,Fhm=Math.sqrt(Math.max(0,Tmax*Tmax-Fv*Fv));
  const Fh=climb?Math.max(-Fhm,Math.min(Fhm,-Fa[0]-m*2*s.vx)):Fhm;
  let thD=Tmax<0.5?Math.PI/2:Math.atan2(Fh,Math.max(Fv,1e-6)),Tc=Math.min(Tmax,Math.hypot(Fv,Fh));
  // in wing-borne flight the lift changes with the attitude far faster than the thrust does (about 9 N per degree at
  // 250 km/h against 0.4 N for the thrust), so after the climb the guidance solves for the tilt at which full thrust plus
  // the predicted aerodynamic force gives the vertical force wanted (two Newton steps from the last answer)
  if(!climb&&Tmax>=0.5){const fv=th=>vertF(th,s.psiRef,vaw,xcg,Tmax)-need;let x=s.thG==null?thD:s.thG;
    for(let k=0;k<2;k++){const f0=fv(x),d=(fv(x+0.005)-f0)/0.005;if(Math.abs(d)>1e-6)x-=Math.max(-0.2,Math.min(0.2,f0/d));x=Math.max(0,Math.min(P.thMax,x))}
    thD=x;Tc=Tmax}
  s.thG=thD;
  // desired attitude: thrust axis tilted thD from vertical toward +x, wings level, turned psiRef about the wing normal
  const sT=Math.sin(thD),cT=Math.cos(thD),cR=Math.cos(s.psiRef),sR=Math.sin(s.psiRef),X0=[sT,cT,0],Y0=[0,0,1];
  const Xd=[cR*X0[0]+sR*Y0[0],cR*X0[1]+sR*Y0[1],cR*X0[2]+sR*Y0[2]],Yd=[-sR*X0[0]+cR*Y0[0],-sR*X0[1]+cR*Y0[1],-sR*X0[2]+cR*Y0[2]],Zd=cross(Xd,Yd);
  // attitude error on SO(3): e = 1/2 vee(Rd^T R - R^T Rd), in body axes
  const Bd=[Xd,Yd,Zd],RdR=(i,j)=>dot(Bd[i],B[j]);
  const e=[0.5*(RdR(2,1)-RdR(1,2)),0.5*(RdR(0,2)-RdR(2,0)),0.5*(RdR(1,0)-RdR(0,1))];
  // roll and pitch: rate command limited to the pitch rate limit, then a rate loop; yaw: the heading-hold law
  const I=MP.I,Iw=mv3(I,wb),gy=cross(wb,Iw),wr=[0,0];
  for(let k=0;k<2;k++)wr[k]=Math.max(-P.tiltRate,Math.min(P.tiltRate,-P.attKp*e[k]));
  // rate loop: proportional plus integral (the integral carries the steady aerodynamic moment), clamped against wind-up
  for(let k=0;k<2;k++){s.iw[k]=Math.max(-P.iwMax,Math.min(P.iwMax,s.iw[k]+(wr[k]-wb[k])*dt))}
  const Mx=I[0][0]*(P.rateKp*(wr[0]-wb[0])+P.rateKi*s.iw[0])+gy[0],My=I[1][1]*(P.rateKp*(wr[1]-wb[1])+P.rateKi*s.iw[1])+gy[1];
  const Mz=P.yawHold?-P.yawKp*e[2]-P.yawKd*wb[2]:0;
  // mixer: moments first, then as much of the collective as fits between zero and full thrust on every rotor
  const a=P.armZ,mi=ROT.map(([y,z,sp])=>My*z/(4*a)-Mz*y/(4*a)+Mx*sp/(4*P.kQ));
  let lo=Math.max(...mi.map(v=>-v)),hi=Math.min(...mi.map(v=>T1-v));
  if(lo>hi){const sp=Math.max(...mi)-Math.min(...mi),k=sp>0?T1/sp:0;for(let i=0;i<4;i++)mi[i]*=k;lo=Math.max(...mi.map(v=>-v));hi=Math.min(...mi.map(v=>T1-v))}
  const c=Math.max(lo,Math.min(hi,Tc/4));
  for(let i=0;i<4;i++){const tc=Math.max(0,Math.min(T1,c+mi[i]));s.Tr[i]+=(tc-s.Tr[i])*(1-Math.exp(-dt/P.tauM));if(s.Tr[i]>T1)s.Tr[i]=T1}
  // forces and moments held over the step: rotors and boosters, about the current CG
  let Fx=FL+FR+(s.kind==='solid'?s.Fb:0),Mb=[0,0,0],Mr=[0,0,0],Tsum=0;const xr=xcg-P.xRot,xn=xcg-P.xNoz;
  ROT.forEach(([y,z,sp],i)=>{const T=s.Tr[i];Tsum+=T;const r=[xr,y*a-rc[1],z*a-rc[2]],mm=cross(r,[T,0,0]);
    Mr[0]+=mm[0]+sp*P.kQ*T;Mr[1]+=mm[1];Mr[2]+=mm[2]});
  Fx+=Tsum;
  [[FL,-P.dB],[FR,P.dB]].forEach(([F,y])=>{if(!F)return;const mm=cross([xn,y-rc[1],-rc[2]],[F,0,0]);for(let i=0;i<3;i++)Mb[i]+=mm[i]});
  const C={Fb:[Fx,0,0],Mb:[Mr[0]+Mb[0],Mr[1]+Mb[1],Mr[2]+Mb[2]],m,I,Ii:MP.Ii,aero:true,wind:w,xcg,rc};
  const y0=[s.x,s.y,s.z,s.vx,s.vy,s.vz,...s.q,...wb],y1=rbRK4(y0,C,dt);
  // what the panels show, from the state at the start of the step
  aero(vab,wb,xcg,AO);const Faw=toW(B,AO.F);s.Faw=Faw;s.alpha=AO.al;s.Ma=AO.M.slice();s.Mb=Mb;s.Mc=Mr;
  s.Nb=Mb[2];s.Na=AO.M[2];s.Nfc=Mr[2];s.Nmax=2*a*T1;s.Fe=AO.F[1];s.L=Math.abs(AO.L);
  const vu=Va>0.01?vaw.map(v=>v/Va):[0,0,0];s.D=-dot(Faw,vu);s.Dw=0.5*rho*AO.CdA*(Va*Va-(s.vx*s.vx+s.vy*s.vy+s.vz*s.vz));s.CdA=AO.CdA;CDA_STEP=null;
  s.beta=Va>0.5?Math.asin(Math.max(-1,Math.min(1,-vab[1]/Va))):0;
  // state update
  const vx0=s.vx,vy0=s.vy,vz0=s.vz;
  [s.x,s.y,s.z,s.vx,s.vy,s.vz]=y1;s.q=y1.slice(6,10);s.om=y1.slice(10,13);
  s.ax=(s.vx-vx0)/dt;s.ay=(s.vy-vy0)/dt;s.az=(s.vz-vz0)/dt;s.rd=(s.om[2]-wb[2])/dt;
  // ground: the legs stand on the floor; touching it stops the motion into it and the rotation (rigid stand)
  if(s.y<P.y0){s.y=P.y0;if(s.vy<0)s.vy=0;s.vx=0;s.vz=0;s.om=[0,0,0];s.iw=[0,0];s.contacts++}
  // angles the pages read, from the new attitude: th = thrust axis from vertical toward +x, psi = turn about the wing normal
  // (heading in cruise, a sideways lean standing), phi = roll about the thrust axis from wings level
  const Bn=qBasis(s.q),Xn=Bn[0],Yn=Bn[1];s.psi=Math.asin(Math.max(-1,Math.min(1,Xn[2])));s.th=Math.atan2(Xn[0],Xn[1]);
  const cp=Math.cos(s.psi),sn=Math.sin(s.th),cs=Math.cos(s.th),sp2=Math.sin(s.psi),Yr=[-sn*sp2,-cs*sp2,cp];
  s.phi=Math.atan2(dot(cross(Yr,Yn),Xn),dot(Yr,Yn));s.r=s.om[2];
  s.a=Math.hypot(s.ax,s.ay+g,s.az)/g;s.Tp=Tsum;s.t+=dt;
  // battery: momentum-theory prop power over a fixed efficiency
  const vi=-Vinf/2+Math.sqrt(Vinf*Vinf/4+Tsum/(2*rho*P.Aprop));s.vi=vi;s.Vinf=Vinf;s.Tmax=Tmax;
  s.Pel=Tsum*(Vinf+vi)/P.etaP+P.Pidle;s.I+=(s.Pel/s.Vb-s.I)*Math.min(1,dt/0.03);s.soc=Math.max(0,s.soc-s.I*dt/3600/s.cap);
  if(s.soc<=0.02)s.dead=true;
  const bad=![s.x,s.y,s.z,s.vx,s.vy,s.vz,s.psi,s.th,s.soc,...s.q,...s.om].every(Number.isFinite)?'non-finite state':
    s.kind==='air'&&s.B.some(b=>!(b.mair>=0)||!(b.Pt>=0))?'negative air mass or pressure':
    s.kind==='air'&&s.B.some(b=>b.gasFault)?s.B.find(b=>b.gasFault).gasFault:
    Math.hypot(s.vx,s.vy,s.vz)>P.aS?'speed above the speed of sound, outside the model':null;
  if(bad){s.fault=bad;s.dead=true}
}

const api={P,BASE,ENV0,set,init:o=>init(o),step,stepLegacy,air,airB,clone,windAt,ocvCell,rigid:{deriv:rbDeriv,rk4:rbRK4,qFromBasis,basis:qBasis,inertia,aero},gas,valveFrac,dragBuild,cfd:CFD,thermo:{flowSolve,thrustOf,hIn,psiF,initTank}};
Object.defineProperty(api,'mair0',{get:()=>mair0,enumerable:true});Object.defineProperty(api,'mair1',{get:()=>mair1,enumerable:true});
if(typeof module!=='undefined')module.exports=api; else root.DartPhys=api;
})(this);
