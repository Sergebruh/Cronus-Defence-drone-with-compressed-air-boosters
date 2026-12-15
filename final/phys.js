// Dart flight physics: point mass in the vertical plane (x forward, y up), 1 ms steps.
// Prop, wing and drag numbers are the same as the earlier Dart sim; masses from the build plan.
(function(root){
const g=9.81,rho=1.2,R=287,ga=1.4,pa=101325;
const Gam=Math.sqrt(ga)*Math.pow(2/(ga+1),(ga+1)/(2*(ga-1)));
const P={
  mDry:1.02,        // everything except tank and air (build plan total 1.89 kg minus tank 0.60 and air 0.27)
  tankKg:0.60,      // carbon tank + regulator
  T0:108,           // static prop thrust, 4 x 27 N (guess)
  Vp:95,            // prop pitch speed, m/s
  CdA:0.0055,       // drag area, m^2 (guess)
  S:0.035,CL:0.5,AR:3, // stub wing
  tankL:0.8,tankBar:310,regBar:40,throatMm:3.5,
  Z:1.08,           // real-gas compressibility at 310 bar
  n:1.25,           // polytropic blowdown exponent (guess)
  eta:0.92,         // nozzle velocity efficiency (guess)
  valveS:0.10,      // ball valve opening time, s (guess)
  hT:25,            // cruise altitude the controller holds, m
  tiltRate:2.0,     // max pitch rate, rad/s (guess)
  y0:0.334          // CG height when standing on the tail legs, m
};
const At=Math.PI*Math.pow(P.throatMm/2000,2), Vt=P.tankL/1000;
const mair0=P.tankBar*1e5*Vt/(R*293)/P.Z;
function init(){return{t:0,m:P.mDry+P.tankKg+mair0,x:0,y:P.y0,vx:0,vy:0,th:0,launched:false,tl:0,mair:mair0,valve:0,fired:false,tFire:null,
  Pt:P.tankBar*1e5,Pc:P.regBar*1e5,Tt:293,md:0,ve:0,Fb:0,Tp:0,L:0,D:0,ax:0,a:0,imp:0,armed:false,flat:0}}
function step(s,dt){
  const m=P.mDry+P.tankKg+s.mair, W=m*g; s.m=m;
  const V=Math.hypot(s.vx,s.vy);
  // air system
  s.Pt=Math.pow(s.mair/mair0,P.n)*P.tankBar*1e5; s.Tt=293*Math.pow(s.mair/mair0,P.n-1);
  s.Pc=Math.min(s.Pt,P.regBar*1e5);
  if(s.fired)s.valve=Math.min(1,s.valve+dt/P.valveS);
  s.md=0;s.ve=0;s.Fb=0;
  if(s.valve>0&&s.Pc>2*pa&&s.mair>1e-4){
    const cstar=Math.sqrt(R*s.Tt)/Gam;
    s.md=s.valve*s.Pc*At/cstar;
    s.ve=Math.sqrt(2*ga/(ga-1)*R*s.Tt*(1-Math.pow(pa/s.Pc,(ga-1)/ga)))*P.eta;
    s.Fb=s.md*s.ve; s.mair=Math.max(0,s.mair-s.md*dt);
  }
  s.imp+=s.Fb*dt;
  if(!s.launched){
    // standing on the tail legs: only the boost can move it
    s.Tp=0;s.L=0;s.D=0;
    const Fy=s.Fb-W; if(Fy>0){s.launched=true}else{s.t+=dt;s.ax=0;s.a=0;return}
  }
  s.tl+=dt;
  const sn=Math.sin(s.th),cs=Math.cos(s.th);
  const Vax=Math.max(0,s.vx*sn+s.vy*cs);
  const Tmax=P.T0*Math.max(0,1-Vax/P.Vp);
  const q=0.5*rho*V*V;
  // controller: wing takes what it can of the vertical force wanted, props give the rest
  const vyT=Math.max(-5,Math.min(6,0.7*(P.hT-s.y)));
  const need=W+m*2.5*(vyT-s.vy);
  const L=Math.max(0,Math.min(need,q*P.S*P.CL*sn*sn));
  const Di=L>0?L*L/(q*Math.PI*P.AR*0.8*P.S+1e-9):0;
  const D=q*P.CdA+Di;
  // spare prop thrust goes forward once high enough
  let Fv=need-L;
  Fv=Math.max(0,Math.min(Tmax*0.999,Fv));
  const climb=s.y<P.hT*0.55&&s.tl<6;
  const Fh=climb?0:Math.sqrt(Math.max(0,Tmax*Tmax-Fv*Fv));
  const thD=climb?0:(Tmax<0.5?Math.PI/2:Math.atan2(Fh,Fv));
  const dth=Math.max(-P.tiltRate*dt,Math.min(P.tiltRate*dt,thD-s.th)); s.th+=dth;
  const Tc=Math.min(Tmax,Math.hypot(Fv,Fh));
  const s2=Math.sin(s.th),c2=Math.cos(s.th);
  let fx=(Tc+s.Fb)*s2, fy=(Tc+s.Fb)*c2-W;
  if(V>0.01){fx+=(-s.vy/V)*L-(s.vx/V)*D; fy+=(s.vx/V)*L-(s.vy/V)*D;}
  const ax=fx/m, ay=fy/m;
  s.vx+=ax*dt; s.vy+=ay*dt; s.x+=s.vx*dt; s.y+=s.vy*dt;
  if(s.y<P.y0){s.y=P.y0;if(s.vy<0)s.vy=0}
  s.ax=ax; s.a=Math.hypot(ax,ay+g)/g; s.Tp=Tc; s.L=L; s.D=D; s.t+=dt;
  // auto-fire once speed has levelled off
  if(s.armed&&!s.fired&&s.th>1.4&&s.tl>4){ s.flat=(ax<0.25&&Math.abs(s.y-P.hT)<2)?s.flat+dt:0; if(s.flat>0.3){s.fired=true;s.tFire=s.t} }
}
const api={P,init,step,mair0};
if(typeof module!=='undefined')module.exports=api; else root.DartPhys=api;
})(this);
