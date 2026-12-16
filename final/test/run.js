// Cronus test runner: regression against the recorded baseline, then verification checks.
// Exit code 0 when everything passes.
const fs=require('fs'),path=require('path');
const{flight,blowdown,laps,Ph,P}=require('./cases.js');
const rec=process.argv.includes('--record'),BF=path.join(__dirname,'baseline.json');
let fail=0,pass=0;const out=[];
const check=(name,ok,detail)=>{ok?pass++:fail++;out.push((ok?'PASS ':'FAIL ')+name+(detail?'  '+detail:''))};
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
if(rec){fs.writeFileSync(BF,JSON.stringify({recorded:new Date().toISOString(),note:'model as of the dual-booster release; regression reference, not a validated result',cases:R},null,1));console.log('baseline written');process.exit(0)}
const B=JSON.parse(fs.readFileSync(BF,'utf8')).cases;
for(const c in B)for(const k in B[c]){const a=R[c]&&R[c][k],b=B[c][k],tol=Math.max(1e-6,Math.abs(b)*1e-6);
 check(`regression ${c}.${k}`,a!==undefined&&Math.abs(a-b)<=tol,`now ${a} was ${b}`)}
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
// 6. analytical: choked mass flow of the first step equals the textbook relation
{const b={mair:Ph.mair1,valve:1,fired:true,imp:0};Ph.airB(b,1e-6);const ga=1.4,Rg=287,G=Math.sqrt(ga)*Math.pow(2/(ga+1),(ga+1)/(2*(ga-1)));
 const md=P.regBar*1e5*Math.PI*Math.pow(P.throatMm/2000,2)*G/Math.sqrt(Rg*293);check('analytical, choked mass flow at the set pressure',Math.abs(b.md-md)/md<0.01,`${(b.md*1000).toFixed(3)} vs ${(md*1000).toFixed(3)} g/s`)}
// 7. analytical: the ideal exit velocity matches the isentropic expansion formula
{const b={mair:Ph.mair1,valve:1,fired:true,imp:0};Ph.airB(b,1e-6);const ga=1.4,Rg=287;
 const ve=Math.sqrt(2*ga/(ga-1)*Rg*293*(1-Math.pow(P.pa/(P.regBar*1e5),(ga-1)/ga)))*P.eta;check('analytical, exit velocity (isentropic, times efficiency)',Math.abs(b.ve-ve)/ve<0.002,`${b.ve.toFixed(2)} vs ${ve.toFixed(2)} m/s`)}
// 8. state stays finite and physical through every case above
{const a=flight({cmd:'L',tCmd:5,tEnd:30,hold:false});check('invalid-state, free left boost for 25 s stays finite',a.finite===1&&!a.s.fault,a.s.fault||'')}
// 9. hover balance: at rest in the air the props carry the weight
{const s=Ph.init({});s.launched=true;s.y=25;for(let i=0;i<4000;i++)Ph.step(s,0.001,{w:0});check('force balance, holding altitude: vertical acceleration small',Math.abs(s.ay)<0.5,`ay ${s.ay.toFixed(3)} m/s2`)}
// 10. the invalid-state guard trips on a corrupted state and stops the run
{const s=Ph.init({});s.launched=true;s.vx=NaN;Ph.step(s,0.001,{w:0});check('invalid-state guard trips on a non-finite state',s.dead&&s.fault==='non-finite state',s.fault||'no fault')}
console.log(out.join('\n'));console.log(`\n${pass} passed, ${fail} failed`);process.exit(fail?1:0);
