// Cronus regression and verification cases. Each case runs the physics in Node and returns named numbers.
// Run: node test/run.js            compare with test/baseline.json
//      node test/run.js --record   write a new baseline (only after a deliberate model change, and say why in the commit)
const path=require('path');
const Ph=require(path.join(__dirname,'..','phys.js')),P=Ph.P;
const Lap=require(path.join(__dirname,'..','lap.js'));
const deg=180/Math.PI;
// a flight: launched on the props at t = 0, boost command at tCmd, stepped to tEnd
function flight(o){const dt=o.dt||0.001,s=Ph.init({kind:o.kind||'air',match:o.match});s.launched=true;const env={w:o.w||0,gust:!!o.gust};
 if(s.B&&o.k)s.B.forEach((b,i)=>b.k=o.k[i]);P.yawHold=o.hold!==false;
 let pk=0,psiMax=0,ok=true,E0=null;const n=Math.round(o.tEnd/dt);
 for(let i=0;i<n;i++){const t=i*dt;if(Math.abs(t-o.tCmd)<dt/2){if(o.cmd==='both')s.fired=true;else if(o.cmd==='L')s.B[0].fired=true;else if(o.cmd==='R')s.B[1].fired=true;else if(o.cmd==='solid')s.fired=true}
  Ph.step(s,dt,env);const v=Math.hypot(s.vx,s.vy,s.vz);if(v>pk)pk=v;if(Math.abs(s.psi)>Math.abs(psiMax))psiMax=s.psi;
  if(![s.x,s.y,s.z,s.vx,s.vy,s.vz,s.psi,s.r,s.mair].every(Number.isFinite)){ok=false;break}}
 P.yawHold=true;
 return{peak_kmh:pk*3.6,x_m:s.x,y_m:s.y,z_m:s.z,psi_end_deg:s.psi*deg,psi_max_deg:psiMax*deg,soc:s.soc,mair_g:(s.mair||0)*1000,finite:ok?1:0,s}}
// one booster alone, valve opened at t = 0 and held
function blowdown(dt){dt=dt||0.001;const b={mair:Ph.mair1,valve:0,fired:true,imp:0};let t=0,pk=0,tb=0,mOut=0;
 for(let i=0;i<20000;i++){const m0=b.mair;Ph.airB(b,dt);mOut+=b.md*dt;if(b.Fb>pk)pk=b.Fb;if(b.md>0)tb=t;t+=dt;if(b.valve>=1&&b.md===0)break}
 return{charge_g:Ph.mair1*1000,left_g:b.mair*1000,out_g:mOut*1000,impulse_Ns:b.imp,peak_N:pk,burn_s:tb,massErr:Math.abs(Ph.mair1-b.mair-mOut)/Ph.mair1}}
function laps(){const C=Lap.course(),E=Lap.envelope(C,'air'),v0=Lap.flying(C,E),o={};
 for(const kind of['air','solid','none']){const env=kind==='air'?E:Lap.envelope(C,kind);
  const r=Lap.run(C,{kind,v0,env,fire:kind==='none'?null:(kind==='air'?388:395)});o[kind+'_lap_s']=r.lap;o[kind+'_peak_kmh']=r.peak*3.6}
 o.v0_kmh=v0*3.6;return o}
module.exports={flight,blowdown,laps,Ph,P};
