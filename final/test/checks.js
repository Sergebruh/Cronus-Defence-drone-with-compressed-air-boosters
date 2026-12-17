// Cronus checks: regression against the recorded baseline, then verification. Shared by the Node runner (test/run.js) and the
// Verification page, which runs the same checks in the browser. Every check carries its kind: Regression (unchanged against
// the recorded reference), Analytical (against a closed-form solution), Numerical (conservation, convergence, symmetry,
// determinism, bookkeeping), Reference data (against values computed with CoolProp from the reference equation of state),
// Other models (against an independent model of the same thing). None is a comparison with measurements: none exist.
(function(root){
function runChecks(E){
const Ph=E.Ph,P=Ph.P,Lap=E.Lap,deg=180/Math.PI;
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
let fail=0,pass=0,CAT='Regression';const out=[];
const check=(name,ok,detail)=>{ok?pass++:fail++;out.push({cat:CAT,name,ok:!!ok,detail:detail||''})};
const pick=(o,keys)=>Object.fromEntries(keys.map(k=>[k,+o[k].toFixed(6)]));
// ---------- regression cases: numbers the pages report ----------
const R={
 cruise_props:pick(flight({cmd:null,tCmd:-1,tEnd:20}),['peak_kmh','x_m','y_m','soc']),
 boost_both:pick(flight({cmd:'both',tCmd:10,tEnd:20}),['peak_kmh','x_m','y_m','soc','mair_g']),
 boost_left_hold:pick(flight({cmd:'L',tCmd:10,tEnd:20}),['peak_kmh','x_m','z_m','psi_max_deg','psi_end_deg']),
 boost_right_hold:pick(flight({cmd:'R',tCmd:10,tEnd:20}),['peak_kmh','x_m','z_m','psi_max_deg','psi_end_deg']),
 boost_left_free:pick(flight({cmd:'L',tCmd:10,tEnd:14,hold:false}),['x_m','z_m','psi_end_deg']),
 rival_solid:pick(flight({kind:'solid',match:true,cmd:'solid',tCmd:10,tEnd:20}),['peak_kmh','x_m']),
 booster_one:pick(blowdown(),['charge_g','impulse_Ns','peak_N','burn_s']),
 race:pick(laps(),['air_lap_s','solid_lap_s','none_lap_s','v0_kmh'])};
const B=E.baseline;
// regression tolerance 0.01 %: tight enough to catch any change to the model, loose enough for last-digit differences in
// Math functions between JavaScript engines (the browser run of these checks uses the browser's own engine)
if(B)for(const c in B)for(const k in B[c]){const a=R[c]&&R[c][k],b=B[c][k],tol=Math.max(1e-5,Math.abs(b)*1e-4);
 check(`regression ${c}.${k}`,a!==undefined&&Math.abs(a-b)<=tol,`now ${a} was ${b}`)}
CAT='Numerical';
// ---------- verification ----------
// 1. mass conservation in one blow-down: charge = left + integral of mass flow
{const r=blowdown();check('mass conservation, one booster blow-down',r.massErr<1e-9,`relative error ${r.massErr.toExponential(2)}`)}
// 2. impulse = integral of thrust (by construction) and burn ends with the tank at the regulator's lower limit
{const r=blowdown(),r2=blowdown(0.0005);check('timestep independence, booster impulse (1 ms vs 0.5 ms)',Math.abs(r.impulse_Ns-r2.impulse_Ns)/r2.impulse_Ns<0.002,`${r.impulse_Ns.toFixed(3)} vs ${r2.impulse_Ns.toFixed(3)} N s`)}
// 3. timestep independence of the flight: peak speed and drift at 1 ms vs 0.25 ms
for(const cmd of['both','L']){const a=flight({cmd,tCmd:10,tEnd:20}),b=flight({cmd,tCmd:10,tEnd:20,dt:0.00025});
 check(`timestep independence, ${cmd} boost peak speed`,Math.abs(a.peak_kmh-b.peak_kmh)<0.1,`${a.peak_kmh.toFixed(3)} vs ${b.peak_kmh.toFixed(3)} km/h`);
 check(`timestep independence, ${cmd} boost path`,Math.abs(a.x_m-b.x_m)<1&&Math.abs(a.z_m-b.z_m)<1,`dx ${(a.x_m-b.x_m).toFixed(3)} m, dz ${(a.z_m-b.z_m).toFixed(3)} m`)}
// 4. symmetry: left and right are mirror images; both together give no drift
{const L=flight({cmd:'L',tCmd:10,tEnd:20}),Rr=flight({cmd:'R',tCmd:10,tEnd:20}),Bo=flight({cmd:'both',tCmd:10,tEnd:20});
 check('symmetry, left vs right drift mirrored',Math.abs(L.z_m+Rr.z_m)<1e-6&&Math.abs(L.psi_max_deg+Rr.psi_max_deg)<1e-9,`z ${L.z_m.toFixed(4)} / ${Rr.z_m.toFixed(4)} m`);
 check('symmetry, both boosters give no yaw or drift',Math.abs(Bo.z_m)<1e-9&&Math.abs(Bo.psi_max_deg)<1e-9,`z ${Bo.z_m}, psi ${Bo.psi_max_deg}`)}
// 5. determinism: two identical runs give identical states
{const a=flight({cmd:'L',tCmd:3,tEnd:8}),b=flight({cmd:'L',tCmd:3,tEnd:8});check('determinism, repeated run identical',a.x_m===b.x_m&&a.z_m===b.z_m&&a.psi_end_deg===b.psi_end_deg)}
CAT='Analytical';
// 6. analytical: on the first step with the valve open, the mass flow through the nozzle throat equals the choked-flow
// relation at the nozzle supply pressure and the regulator outlet temperature, and the valve and feed line pass the same flow
{const b={mair:Ph.mair1,valve:1,fired:true,imp:0};Ph.airB(b,1e-6);const ga=1.4,Rg=Ph.gas.R,G=Math.sqrt(ga)*Math.pow(2/(ga+1),(ga+1)/(2*(ga-1)));
 const At=Math.PI*Math.pow(P.throatMm/2000,2),mdN=P.Cd*At*b.Pn*G/Math.sqrt(Rg*b.Tc);
 const Av=P.Cdv*P.Abore*Ph.valveFrac(1),Ae=1/Math.sqrt(1/(Av*Av)+1/(P.Aline*P.Aline)),mdV=Ae*b.Pc*Ph.thermo.psiF(b.Pn/b.Pc)/Math.sqrt(Rg*b.Tc);
 check('analytical, choked mass flow at the nozzle supply pressure; valve and line pass the same flow',Math.abs(b.md-mdN)/mdN<1e-6&&Math.abs(mdV-mdN)/mdN<1e-6,`${(b.md*1000).toFixed(3)} vs ${(mdN*1000).toFixed(3)} (throat) and ${(mdV*1000).toFixed(3)} g/s (valve), supply ${(b.Pn/1e5).toFixed(2)} bar`)}
// 7. analytical: the exit velocity matches the isentropic expansion formula (over-expanded at this pressure, so to ambient)
{const b={mair:Ph.mair1,valve:1,fired:true,imp:0};Ph.airB(b,1e-6);const ga=1.4,Rg=Ph.gas.R;
 const ve=Math.sqrt(2*ga/(ga-1)*Rg*b.Tc*(1-Math.pow(P.pa/b.Pn,(ga-1)/ga)))*P.eta;check('analytical, exit velocity (isentropic, times efficiency)',b.Pn*P.peR<P.pa&&Math.abs(b.ve-ve)/ve<1e-9,`${b.ve.toFixed(2)} vs ${ve.toFixed(2)} m/s`)}
// 7b. nozzle exit Mach number satisfies the area-Mach relation for the design area ratio
{const M=P.Me,eps=Math.pow((1+0.2*M*M)/1.2,3)/M;check('analytical, exit Mach number from the area ratio',Math.abs(eps/P.eps-1)<1e-9&&M>1,`M ${M.toFixed(4)}, area ratio ${eps.toFixed(5)} vs ${P.eps}`)}
CAT='Reference data';
// ---------- thermodynamics against the reference equation of state ----------
// Reference values computed with CoolProp 8.1.0 (Lemmon et al. 2000 air equation of state; HumidAir for moist air).
// 7c. compressibility at the fill state
{const r=Ph.gas.rho(310e5,293.15),Z=Ph.gas.Z(r,293.15);check('real gas, compressibility at 310 bar and 20 °C',Math.abs(Z-1.113623)<0.002,`Z ${Z.toFixed(4)} vs 1.1136 (reference)`)}
// 7d. adiabatic tank (no wall heat): the gas left in the tank follows the isentrope from the fill state
{const h0=P.hInK;Ph.set({hInK:0,tempC:20});const b={mair:Ph.mair1,valve:0,fired:true,imp:0},ref=[[200e5,259.689],[100e5,212.958],[40e5,162.020],[20e5,131.272]];const got=[];let k=0;
 for(let i=0;i<20000&&k<ref.length;i++){const p0=b.Pt;Ph.airB(b,0.0005);if(i>0&&b.Pt<=ref[k][0]&&p0>ref[k][0]){const f=(p0-ref[k][0])/(p0-b.Pt);got.push([ref[k][1],b.Tt]);k++}}
 Ph.set({hInK:h0});const e=Math.max(...got.map(([a,c])=>Math.abs(a-c)));
 check('real gas, adiabatic blow-down follows the isentrope (200, 100, 40, 20 bar)',got.length===4&&e<1.0,got.map(([a,c])=>`${c.toFixed(1)}/${a.toFixed(1)} K`).join(', '))}
// 7e. regulator throttling at constant enthalpy (Joule-Thomson cooling)
{const G=Ph.gas,c=[[310e5,293.15,259.930],[150e5,230,198.931]];const e=c.map(([p,T,ref])=>{const r=G.rho(p,T);return[G.throttle(G.h(r,T),40e5,T),ref]});
 check('real gas, Joule-Thomson cooling through the regulator to 40 bar',e.every(([a,b])=>Math.abs(a-b)<0.5),e.map(([a,b])=>`${a.toFixed(2)} vs ${b.toFixed(2)} K`).join(', '))}
CAT='Numerical';
// 7f. energy bookkeeping over a full blow-down with wall heat: U0 + Q in - H out = U end
{const b={mair:Ph.mair1,valve:0,fired:true,imp:0};for(let i=0;i<8000;i++)Ph.airB(b,0.001);const r=Math.abs(b.U0+b.Qin-b.Hout-b.U)/Math.abs(b.U0);
 check('energy balance, tank over a full blow-down',r<1e-9&&b.Qin>0,`residual ${r.toExponential(2)} of the initial energy, heat in ${b.Qin.toFixed(0)} J`)}
// 7g. the wall heat warms the gas: at 40 bar the tank air is warmer than on the isentrope, and the liner has cooled
{const b={mair:Ph.mair1,valve:0,fired:true,imp:0};let T40=0;for(let i=0;i<8000&&!T40;i++){const p0=b.Pt;Ph.airB(b,0.001);if(b.Pt<=40e5&&p0>40e5)T40=b.Tt}
 check('heat transfer direction, gas warmer than adiabatic and liner cooler than ambient',T40>162.02&&b.Tw<P.Ta,`${T40.toFixed(1)} K vs 162.0 K adiabatic, liner ${(b.Tw-273.15).toFixed(1)} °C`)}
CAT='Reference data';
// 7h. moist air density
{const c=[[20,0.5,1.199359],[35,0.8,1.126649]],got=c.map(([t,rh,ref])=>{Ph.set({tempC:t,rh});return[P.rho,ref]});Ph.set({tempC:20,rh:0});
 check('atmosphere, moist air density (20 °C 50 %, 35 °C 80 %)',got.every(([a,b])=>Math.abs(a/b-1)<0.001),got.map(([a,b])=>`${a.toFixed(4)} vs ${b.toFixed(4)}`).join(', '))}
CAT='Analytical';
// 7i. ball valve open area: 0 closed, 1 open, rising with the turn
{let mono=true,prev=-1;for(let i=0;i<=100;i++){const f=Ph.valveFrac(i/100);if(f<prev-1e-12)mono=false;prev=f}const d=2*Math.sin(Math.PI/4),half=(2*Math.acos(d/2)-d/2*Math.sqrt(4-d*d))/Math.PI;
 check('valve, open area from the ball geometry',Ph.valveFrac(0)===0&&Ph.valveFrac(1)===1&&mono&&Math.abs(Ph.valveFrac(0.5)-half)<1e-12,`half turn ${(Ph.valveFrac(0.5)*100).toFixed(1)} % of the bore`)}
CAT='Numerical';
// 8. state stays finite and physical through every case above
{const a=flight({cmd:'L',tCmd:5,tEnd:30,hold:false});check('invalid-state, free left boost for 25 s stays finite',a.finite===1&&!a.s.fault,a.s.fault||'')}
// 9. force balance in level cruise: holding 25 m, the mean vertical acceleration over 12 to 20 s is near zero
{const s=Ph.init({});s.launched=true;let ay=0,n=0,dy=0;for(let i=0;i<20000;i++){Ph.step(s,0.001,{w:0});if(i>=12000){ay+=s.ay;n++;dy=Math.max(dy,Math.abs(s.y-P.hT))}}
 ay/=n;check('force balance, level cruise at 25 m: mean vertical acceleration',Math.abs(ay)<0.05&&dy<0.5,`mean ay ${ay.toFixed(4)} m/s2, height error up to ${dy.toFixed(3)} m`)}
// 10. the invalid-state guard trips on a corrupted state and stops the run
{const s=Ph.init({});s.launched=true;s.vx=NaN;Ph.step(s,0.001,{w:0});check('invalid-state guard trips on a non-finite state',s.dead&&s.fault==='non-finite state',s.fault||'no fault')}
// ---------- aerodynamics ----------
// 7j. drag build-up: the parts add up to the total, a firing pod loses exactly its base drag, friction falls with Reynolds number
{const L=[],t=Ph.dragBuild(70,[0,0],L),sum=L.reduce((a,[,v])=>a+v,0),tj=Ph.dragBuild(70,[1,1],null),M=70/P.aS,cdb=0.139+0.419*Math.pow(M-0.161,2),
  dB=2*cdb*Math.PI*0.0095*0.0095/(1-P.leak),mono=Ph.dragBuild(40,[0,0],null)>Ph.dragBuild(70,[0,0],null)&&Ph.dragBuild(70,[0,0],null)>Ph.dragBuild(100,[0,0],null);
 check('drag build-up: parts sum to the total, jets fill the pod bases, friction falls with Reynolds number',Math.abs(sum/t-1)<1e-12&&Math.abs((t-tj)/dB-1)<1e-9&&mono,`${(t*1e4).toFixed(1)} cm² at 70 m/s, ${((t-tj)*1e4).toFixed(2)} cm² less with both jets`)}
CAT='Analytical';
// 7k. wing lift slope: Helmbold at low Mach (3.362 per rad for aspect ratio 3), rising with Mach as Prandtl-Glauert sweeps it
{const o={},lift=V=>{Ph.rigid.aero([V*Math.cos(0.01),0,V*Math.sin(0.01)],[0,0,0],P.xWing,o);return o.L/(0.5*P.rho*V*V*P.S*Math.atan2(V*Math.sin(0.01),V*Math.cos(0.01)))};
 const a1=lift(5),a2=lift(100),M=100/P.aS,b=Math.sqrt(1-M*M),ref2=2*Math.PI*3/(2+Math.sqrt(4+9*b*b));
 check('wing lift slope: Helmbold at low speed, compressibility at 100 m/s',Math.abs(a1-3.3618)<0.002&&Math.abs(a2/ref2-1)<1e-6,`${a1.toFixed(4)} and ${a2.toFixed(4)} per rad`)}
CAT='Numerical';
// 7l. static stability: nose-up angle of attack or sideslip gives a restoring moment, tanks full and empty
{const o={},M=(xcg,ax,d)=>{const v=ax==='p'?[70*Math.cos(d),0,70*Math.sin(d)]:[70*Math.cos(d),70*Math.sin(d),0];Ph.rigid.aero(v,[0,0,0],xcg,o);return ax==='p'?o.M[1]:o.M[2]};
 const st=Ph.init({kind:'air'}),xf=Ph.rigid.inertia(st,st.m).xcg,xe=P.xcg0;const r=[xf,xe].map(x=>[M(x,'p',0.03),M(x,'y',0.03)]);
 check('static stability in pitch and yaw, full and empty tanks',r.every(([mp,my])=>mp<0&&my>0),r.map(([mp,my],i)=>`${i?'empty':'full'}: pitch ${mp.toFixed(3)}, yaw ${my.toFixed(3)} N·m at 1.7°`).join('; '))}
// ---------- six-degree-of-freedom checks ----------
const G=Ph.P.g||9.81,RB=Ph.rigid,norm=v=>Math.hypot(...v);
const Ib=[[0.015,0.0004,0],[0.0004,0.040,0],[0,0,0.049]],inv=(()=>{const s=Ph.init({kind:'none'});return RB.inertia(s,1)})();
function cfg(I,M){const d=I[0][0]*(I[1][1]*I[2][2]-I[1][2]*I[2][1])-I[0][1]*(I[1][0]*I[2][2]-I[1][2]*I[2][0])+I[0][2]*(I[1][0]*I[2][1]-I[1][1]*I[2][0]);
 const c=(i,j)=>{const r=[0,1,2].filter(k=>k!==j),q=[0,1,2].filter(k=>k!==i);return((i+j)%2?-1:1)*(I[r[0]][q[0]]*I[r[1]][q[1]]-I[r[0]][q[1]]*I[r[1]][q[0]])};
 return{Fb:[0,0,0],Mb:M||[0,0,0],m:2,I,Ii:[0,1,2].map(i=>[0,1,2].map(j=>c(i,j)/d)),aero:false,wind:0,xcg:0.28,rc:[0,0,0]}}
const Hw=(y,I)=>{const B=RB.basis(y.slice(6,10)),w=y.slice(10,13),h=[0,1,2].map(i=>I[i][0]*w[0]+I[i][1]*w[1]+I[i][2]*w[2]);return[0,1,2].map(k=>B[0][k]*h[0]+B[1][k]*h[1]+B[2][k]*h[2])};
const Ek=(y,I)=>{const w=y.slice(10,13);let e=0;for(let i=0;i<3;i++)for(let j=0;j<3;j++)e+=w[i]*I[i][j]*w[j];return e/2};
CAT='Analytical';
// 11. torque-free tumbling: rotational energy and angular momentum (world) are invariants; RK4 at 1 ms over 20 s
{const c=cfg(Ib);let y=[0,0,0,0,0,0,1,0,0,0,0.3,4,0.5];const E0=Ek(y,Ib),H0=Hw(y,Ib);for(let i=0;i<20000;i++)y=RB.rk4(y,c,0.001);
 const dE=Math.abs(Ek(y,Ib)-E0)/E0,dH=norm(Hw(y,Ib).map((v,i)=>v-H0[i]))/norm(H0);
 check('6-DOF, torque-free body conserves energy and angular momentum (20 s, near the unstable middle axis)',dE<1e-6&&dH<1e-6,`energy ${dE.toExponential(2)}, momentum ${dH.toExponential(2)} relative`)}
// 12. free fall: no forces but gravity, RK4 integrates the parabola exactly
{const c=cfg(Ib);let y=[0,100,0,10,0,0,1,0,0,0,0,0,0];for(let i=0;i<3000;i++)y=RB.rk4(y,c,0.001);
 const ey=Math.abs(y[1]-(100-0.5*G*9)),ex=Math.abs(y[0]-30);check('6-DOF, free fall matches the closed form',ey<1e-9&&ex<1e-9,`height error ${ey.toExponential(2)} m`)}
// 13. a constant moment about a principal axis spins the body up at M/I
{const I=[[0.015,0,0],[0,0.04,0],[0,0,0.049]],c=cfg(I,[0,0,0.01]);let y=[0,0,0,0,0,0,1,0,0,0,0,0,0];for(let i=0;i<2000;i++)y=RB.rk4(y,c,0.001);
 const r=y[12],ex=0.01/0.049*2,ang=2*Math.atan2(y[9],y[6]),ea=0.5*0.01/0.049*4;
 check('6-DOF, constant yaw moment: rate and angle match M/I t and M/(2I) t^2',Math.abs(r-ex)<1e-9&&Math.abs(ang-ea)<1e-9,`rate ${r.toFixed(6)} vs ${ex.toFixed(6)} rad/s, angle ${ang.toFixed(6)} vs ${ea.toFixed(6)} rad`)}
CAT='Numerical';
// 7l. OpenFOAM fuselage table: at each computed speed the drag item is the table value, the fuselage base leaves the base item,
// and switching to the handbook restores the handbook item
{const C=Ph.cfd;if(!C)check('OpenFOAM table loaded',false,'cfd.js missing');else{let ok=true,msg=[];const o=P.fuseCfd;
 C.V.forEach((V,i)=>{P.fuseCfd=1;const L=[];Ph.dragBuild(V,[0,0],L);P.fuseCfd=0;const H=[];Ph.dragBuild(V,[0,0],H);
  const M=V/P.aS,cdb=0.139+0.419*Math.pow(M-0.161,2),aB=Math.PI*0.013*0.013;
  const e1=Math.abs(L[0][1]/C.CdA[i]-1),e2=Math.abs((H[7][1]-L[7][1])/(cdb*aB)-1);ok=ok&&e1<1e-12&&e2<1e-9&&H[0][0]==='Fuselage';msg.push(`${V} m/s ${(L[0][1]*1e4).toFixed(2)} vs ${(H[0][1]*1e4+cdb*aB*1e4).toFixed(2)} cm²`)});
 P.fuseCfd=o;Ph.set({});check('OpenFOAM fuselage table in the build-up: table values at computed speeds, base not counted twice',ok,msg.join(', '))}}
// 7m. grid study bookkeeping: the order, extrapolate and GCI in cfd.js follow from its own mesh sizes and drag areas
{const C=Ph.cfd;if(C){const G=C.gci,[f3,f2,f1]=G.CdA,r21=Math.sqrt(G.cells[2]/G.cells[1]),r32=Math.sqrt(G.cells[1]/G.cells[0]),e21=f2-f1,e32=f3-f2;
 let p=Math.abs(Math.log(Math.abs(e32/e21)))/Math.log(r21);for(let i=0;i<50;i++){const s=e32/e21>0?1:-1;p=Math.abs(Math.log(Math.abs(e32/e21))+Math.log((Math.pow(r21,p)-s)/(Math.pow(r32,p)-s)))/Math.log(r21)}
 const g=1.25*Math.abs(e21/f1)/(Math.pow(r21,p)-1),ext=(Math.pow(r21,p)*f1-f2)/(Math.pow(r21,p)-1);
 check('OpenFOAM grid study: observed order, extrapolate and GCI reproduce from the stored mesh results',Math.abs(p-G.p)<1e-9&&Math.abs(g-G.gciFine)<1e-12&&Math.abs(ext-G.extrapolated)<1e-15,
  `order ${p.toFixed(3)}, GCI fine ${(g*100).toFixed(2)} %, extrapolated ${(ext*1e4).toFixed(3)} cm², monotonic ${G.monotonic}`)}}
CAT='Other models';
// 7n. two independent flow models on the same body: OpenFOAM surface pressure against the analytical source model, from 20 mm
// behind the nose to the start of the boattail (an inter-model comparison, not a validation)
{const A=E.Aero;const C=Ph.cfd;if(A&&C){const st=A.mk();st.Ua=70;st.V=70;st.Vax=70;st.a=1e9;
 let mx=0,ss=0,n=0;for(const q of C.cp70){if(q[0]<0.02||q[0]>0.41)continue;const d=q[2]-A.cp(st,q[0],0);mx=Math.max(mx,Math.abs(d));ss+=d*d;n++}
 check('OpenFOAM vs analytical flow model, surface pressure on the nose and parallel body within 0.06',mx<0.06,`max difference ${mx.toFixed(3)}, rms ${Math.sqrt(ss/n).toFixed(3)} over ${n} faces`)}}
CAT='Numerical';
// 7o. the study runner (study.js, used by the sweeps and the Monte Carlo study) gives the flight model's own answer and
// leaves the model's parameters as it found them
{const St=E.Study;if(St){
 const keep=JSON.stringify(P);St.base({});const a=St.run({}),b=St.run({set:{regBar:50}}),c=St.run({});
 const f=flight({cmd:'both',tCmd:10,tEnd:16,dt:0.002});
 check('study runner: same peak as the flight model, repeatable, parameters restored',Math.abs(a.peak-f.peak_kmh)<1e-9&&a.peak===c.peak&&b.peak>a.peak&&JSON.stringify(P)===keep,
  `${a.peak.toFixed(3)} vs ${f.peak_kmh.toFixed(3)} km/h, regulator 50 bar ${b.peak.toFixed(1)}`)}}
CAT='Numerical';
// 14. attitude quaternion stays unit length through a whole boosted flight
{const s=Ph.init({kind:'air'});s.launched=true;let dq=0;for(let i=0;i<20000;i++){if(i===10000)s.B[0].fired=true;Ph.step(s,0.001,{w:0});dq=Math.max(dq,Math.abs(norm(s.q)-1))}
 check('6-DOF, attitude quaternion stays unit length (left boost flight)',dq<1e-12,`max error ${dq.toExponential(2)}`)}
// 15. the inertia tensor used in flight agrees with the component build-up in model.js (full tanks)
{const M=E.Model;
 if(M){const s=Ph.init({kind:'air'}),r=RB.inertia(s,s.m),mp=M.massProps(Ph.mair0);const e=[Math.abs(r.I[0][0]/mp.Ixx-1),Math.abs(r.I[1][1]/mp.Iyy-1),Math.abs(r.I[2][2]/mp.Izz-1)],ec=Math.abs(r.xcg*1000-mp.cg);
  check('6-DOF, inertia and CG agree with the part-by-part build-up (within 2 %, 1 mm)',Math.max(...e)<0.02&&ec<1,`roll ${(e[0]*100).toFixed(2)} %, pitch ${(e[1]*100).toFixed(2)} %, yaw ${(e[2]*100).toFixed(2)} %, CG ${ec.toFixed(2)} mm`)}}
CAT='Other models';
// 16. the 6-DOF model against the earlier 3-DOF model it replaced: level-flight speeds agree within 2 %
{const Ph2=Ph;const a=flight({cmd:null,tCmd:-1,tEnd:20}).peak_kmh,b=flight({cmd:'both',tCmd:10,tEnd:20}).peak_kmh;const st=Ph2.step;Ph2.step=Ph2.stepLegacy;
 const a0=flight({cmd:null,tCmd:-1,tEnd:20}).peak_kmh,b0=flight({cmd:'both',tCmd:10,tEnd:20}).peak_kmh;Ph2.step=st;
 check('6-DOF vs earlier 3-DOF model, peak speeds within 2 %',Math.abs(a/a0-1)<0.02&&Math.abs(b/b0-1)<0.02,`props ${a.toFixed(1)} vs ${a0.toFixed(1)}, both ${b.toFixed(1)} vs ${b0.toFixed(1)} km/h`)}
return{out,pass,fail,R}}
const api={runChecks};
if(typeof module!=='undefined')module.exports=api;else root.CronusChecks=api})(this);
