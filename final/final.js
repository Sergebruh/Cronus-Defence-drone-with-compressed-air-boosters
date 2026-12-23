// Flight page: page changes, simulation state, telemetry, time histories and the 3D view (studio-lit component model,
// dimension lines, exploded view, force vectors and the flow layers). Every number shown is read from the DartPhys state
// or worked out from it by CronusAero. What is drawn for illustration only is listed on the Model page.
{
const el=id=>document.getElementById(id),qa=s=>document.querySelectorAll(s);
const Ph=window.DartPhys,P=Ph.P,Aero=window.CronusAero,Mdl=window.CronusModel;
const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
const fmt=(v,d=0)=>{const s=Math.abs(v).toFixed(d);return(v<0&&+s!==0?'−':'')+s};
const text=(id,v)=>{const e=el(id);if(e.textContent!==v)e.textContent=v};
const press=(sel,on)=>qa(sel).forEach(x=>x.setAttribute('aria-pressed',x===on));
const clamp=(v,a,b)=>v<a?a:v>b?b:v,sstep=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t)};
const FONT='"Inter",system-ui,sans-serif';
const INK='#F5F7FA',MUT='#A8B7CA',DIM='#7C8CA3',BLUE='#397BFF',BLUE2='#6FA0FF',WARN='#E8DE9C',GREY='#7f93a8',PALE='#d7e2ec';
let kick=3;                                    // frames the 3D view still has to draw after something changed
const poke=()=>{kick=3};

// ---------- pages: fade to deep blue, show the page name, then dissolve into the page ----------
const TABS=['cronus','flight','race','booster','model'],NAMES={cronus:'Cronus',flight:'Flight',race:'Race',booster:'Propulsion',model:'Model'};
let tab=null,want=null,seq=0;
const veil=el('veil'),veilt=el('veilt'),ind=el('ind');
const T_IN=reduce?150:250,T_HOLD=reduce?220:470;
const setInd=()=>{const b=document.querySelector('[data-tab][aria-selected=true]');if(!b||!b.offsetWidth)return;
 const p=parseFloat(getComputedStyle(b).paddingLeft);ind.style.width=(b.offsetWidth-2*p)+'px';ind.style.transform=`translateX(${b.offsetLeft+p}px)`};
const IN={flight:'Simulation',race:'Simulation',booster:'Aircraft',model:'Analysis'};let subTo=null;
const apply=name=>{tab=name;window.DART_TAB=name;for(const t of TABS)el(t).hidden=t!==name;
 qa('[data-tab]').forEach(b=>b.setAttribute('aria-selected',b.dataset.tab===name));setInd();poke();
 el('shin').textContent=IN[name]||'';el('shtitle').textContent=NAMES[name];el('msub').classList.toggle('on',name==='model');
 const sub=subTo&&name==='model'?el(subTo):null;subTo=null;if(sub)sub.scrollIntoView();else window.scrollTo(0,0);
 window.dispatchEvent(new Event('dart-tab'))};
const go=(name,push)=>{if(!TABS.includes(name))name='cronus';if(name===want)return;want=name;
 if(push){try{history.replaceState(null,'','#'+name)}catch(e){}}
 const k=++seq;
 if(!veil.classList.contains('in')){veil.classList.add('pre');void veil.offsetWidth;veil.classList.remove('pre');veil.classList.add('in')}
 setTimeout(()=>{if(k===seq)apply(name)},T_IN);
 setTimeout(()=>{if(k===seq)veil.classList.remove('in','boot')},T_IN+T_HOLD)};
qa('[data-tab]').forEach(b=>b.addEventListener('click',()=>{sideNav(false);go(b.dataset.tab,true)}));
// the frame: the navigation folds to icons on a wide window and lies over the page on a narrow one
const narrowQ=matchMedia('(max-width:860px)'),sbtn=el('sidebtn');
const sideNav=open=>{const n=narrowQ.matches;if(n){document.body.classList.toggle('side-over',open);sbtn.setAttribute('aria-expanded',open)}
 else if(open!==false){document.body.classList.toggle('rail');try{localStorage.setItem('cronus-rail',document.body.classList.contains('rail')?'1':'')}catch(e){}
  sbtn.setAttribute('aria-expanded',!document.body.classList.contains('rail'))}};
try{if(localStorage.getItem('cronus-rail'))document.body.classList.add('rail')}catch(e){}
const sideSync=()=>{document.body.classList.remove('side-over');sbtn.setAttribute('aria-expanded',narrowQ.matches?false:!document.body.classList.contains('rail'))};
sideSync();narrowQ.addEventListener('change',sideSync);
sbtn.addEventListener('click',()=>sideNav(narrowQ.matches?!document.body.classList.contains('side-over'):true));
el('scrim').addEventListener('click',()=>sideNav(false));
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&document.body.classList.contains('side-over'))sideNav(false)});
// the Model page's sections, from the navigation
qa('#msub a').forEach(a=>a.addEventListener('click',e=>{e.preventDefault();sideNav(false);
 if(tab==='model'){el(a.dataset.to).scrollIntoView()}else{subTo=a.dataset.to;go('model',true)}}));
const subMark=()=>{if(tab!=='model')return;let on=null;for(const a of qa('#msub a')){const t=el(a.dataset.to);if(t&&t.getBoundingClientRect().top<innerHeight*.4)on=a}
 qa('#msub a').forEach(a=>a.classList.toggle('on',a===on))};
addEventListener('scroll',subMark,{passive:true});window.addEventListener('dart-tab',subMark);
window.addEventListener('hashchange',()=>go(location.hash.slice(1)));
window.addEventListener('resize',()=>{setInd();poke()});
if(document.fonts&&document.fonts.ready)document.fonts.ready.then(setInd);

// ---------- simulation state ----------
const env={w:0,gust:false};let age=0;
let S=Ph.init({age}),ts=1,acc=0,hist=[],peak=0,boostSpan=null,lastH=-1;
// the two reference airframes fly the same physics, battery, wind and controller as Cronus
const RIV=[{kind:'none',name:'Props only',col:GREY,shell:0x8292a4,z:-1.3},{kind:'solid',name:'Solid motor',col:PALE,shell:0xdde5ee,z:-2.6}];
// match: the references carry ballast up to the Cronus take-off mass, so only the booster differs
let match=true;
const newRivals=()=>{for(const r of RIV){r.s=Ph.init({age,kind:r.kind,match});r.peak=0}};newRivals();
let showRiv=true,onReset=()=>{},onParams=()=>{};

const goB=el('go'),fireB=el('fire'),bLB=el('bL'),bRB=el('bR'),BB=[bLB,bRB];
// booster settings that outlive a reset: intensity of each valve (0.1 to 1)
const KB=[1,1];
let onCmd=()=>{},boostSeen=false;
const reset=()=>{S=Ph.init({age});rec=null;tz=null;curT=null;S.B.forEach((b,i)=>b.k=KB[i]);newRivals();acc=0;hist=[];peak=0;boostSpan=null;lastH=-1;boostSeen=false;goB.disabled=false;
 D.q=D.qd=D.M=0;D.thP=0;drawChart();onReset();bstUI();poke()};
goB.addEventListener('click',()=>{if(!S.launched){log('launch');S.launched=true;for(const r of RIV)r.s.launched=true;goB.disabled=true}});
// the boosters: Left and Right open or close one valve each, Both opens the pair (or closes it when both are open). The first opening
// also fires the reference airframes, so the race against them still starts at the same moment
const cmd=fn=>{if(S.dead)return;onCmd();fn();if(S.fired&&S.tFire==null){S.tFire=S.t;for(const r of RIV){r.s.fired=true;r.s.launched=true}}
 if(S.fired){boostSeen=true;goB.disabled=true}bstUI();poke()};
const side=i=>{if(FW.on)return;log(i?'R':'L');cmd(()=>{const b=S.B[i];b.fired=!b.fired&&b.mair>Ph.mair1*0.01;if(b.fired&&b.tFire==null)b.tFire=S.t})};
const both=()=>{if(FW.on)return;log('both');cmd(()=>{const open=!(S.B[0].fired&&S.B[1].fired);for(const b of S.B){b.fired=open&&b.mair>Ph.mair1*0.01;if(b.fired&&b.tFire==null)b.tFire=S.t}})};
bLB.addEventListener('click',()=>side(0));bRB.addEventListener('click',()=>side(1));fireB.addEventListener('click',both);
const bstUI=()=>{const e=i=>S.B[i].mair<=Ph.mair1*0.01;
 bLB.setAttribute('aria-pressed',S.B[0].fired);bRB.setAttribute('aria-pressed',S.B[1].fired);fireB.setAttribute('aria-pressed',!FW.on&&S.B[0].fired&&S.B[1].fired);
 bLB.disabled=FW.on||S.dead||(e(0)&&!S.B[0].fired);bRB.disabled=FW.on||S.dead||(e(1)&&!S.B[1].fired);if(!FW.on)fireB.disabled=S.dead||(e(0)&&e(1)&&!S.fired)};
document.addEventListener('keydown',e=>{if(tab!=='flight'||e.repeat||e.metaKey||e.ctrlKey||e.altKey||/INPUT|TEXTAREA|SELECT/.test(document.activeElement&&document.activeElement.tagName))return;
 if(e.key==='1')side(0);else if(e.key==='3')side(1);else if(e.key==='2')both()});
// intensity: the valve setting of each booster, live
[['kL',0],['kR',1]].forEach(([id,i])=>{const inp=el(id);inp.addEventListener('input',()=>{const v=+inp.value/100;text(id+'v',fmt(v*100));onCmd();KB[i]=v;log(id,+inp.value);S.B[i].k=v;poke()})});
// fuselage drag source: the OpenFOAM table or the handbook method (both stay on the Model page)
qa('[data-fs]').forEach(b=>b.addEventListener('click',()=>{envSet({fuseCfd:+b.dataset.fs});qa('[data-fs]').forEach(q=>q.setAttribute('aria-pressed',q===b))}));
if(!Ph.cfd){P.fuseCfd=0;qa('[data-fs]').forEach(b=>{b.disabled=true;b.setAttribute('aria-pressed',b.dataset.fs==='0')})}
qa('[data-yh]').forEach(b=>b.addEventListener('click',()=>{onCmd();P.yawHold=b.dataset.yh==='1';log('yh',+b.dataset.yh);qa('[data-yh]').forEach(q=>q.setAttribute('aria-pressed',q===b));poke()}));
el('rs').addEventListener('click',()=>reset());
qa('[data-ts]').forEach(b=>b.addEventListener('click',()=>{ts=+b.dataset.ts;press('[data-ts]',b)}));
// sliders show how far along they are
const fill=i=>i.style.setProperty('--p',((i.value-i.min)/(i.max-i.min)*100).toFixed(1)+'%');
const fillAll=()=>qa('input[type=range]').forEach(fill);
qa('input[type=range]').forEach(i=>i.addEventListener('input',()=>fill(i)));
// atmosphere: wind along the flight line (km/h, negative is a headwind) acts at once; temperature and elevation restart the flight
const windI=el('wind'),gustB=el('gust'),tmpI=el('tmp'),elvI=el('elv'),humI=el('hum'),envB=el('envb');
const windTxt=k=>{const a=Math.abs(Math.round(k));return a<1?'Calm':a+' km/h '+(k<0?'headwind':'tailwind')};
let envT=0;
const envOut=()=>{text('windo',windTxt(+windI.value));text('tmpo',fmt(P.tempC)+' °C');text('elvo',fmt(P.elev)+' m');text('humo',fmt(P.rh*100)+' %');text('rhoo',fmt(P.rho,3));text('pao',fmt(P.pa/100));
 envB.disabled=+windI.value===0&&!env.gust&&P.tempC===Ph.ENV0.tempC&&P.elev===Ph.ENV0.elev&&P.rh===Ph.ENV0.rh;
 text('benv',`Atmosphere, set on the Flight page: ${fmt(P.tempC)} °C, ${fmt(P.pa/100)} hPa, ${fmt(P.rho,3)} kg/m³.`)};
const envSet=o=>{Ph.set(o);reset();params();envOut();clearTimeout(envT);envT=setTimeout(()=>window.dispatchEvent(new Event('dart-env')),220)};
windI.addEventListener('input',()=>{env.w=+windI.value/3.6;log('wind',+windI.value);envOut();poke()});
gustB.addEventListener('click',()=>{env.gust=!env.gust;log('gust',env.gust?1:0);gustB.setAttribute('aria-pressed',env.gust);envOut()});
tmpI.addEventListener('input',()=>envSet({tempC:+tmpI.value}));
elvI.addEventListener('input',()=>envSet({elev:+elvI.value}));
humI.addEventListener('input',()=>envSet({rh:+humI.value/100}));
envB.addEventListener('click',()=>{windI.value=0;env.w=0;env.gust=false;gustB.setAttribute('aria-pressed','false');tmpI.value=Ph.ENV0.tempC;elvI.value=Ph.ENV0.elev;humI.value=Ph.ENV0.rh*100;fillAll();envSet(Ph.ENV0)});
// reference mass and battery wear restart the flight
const rwCap=()=>text('rwcap',match?`Both carry ballast up to the Cronus take-off mass of ${fmt(S.m,2)} kg, so only the booster differs.`:`Flown at their own mass: ${fmt(RIV[0].s.m,2)} kg without a booster, ${fmt(RIV[1].s.m,2)} kg with the solid motor.`);
qa('[data-rw]').forEach(b=>b.addEventListener('click',()=>{match=b.dataset.rw==='1';press('[data-rw]',b);reset();rwCap()}));
qa('[data-age]').forEach(b=>b.addEventListener('click',()=>{age=+b.dataset.age;press('[data-age]',b);reset()}));
// telemetry panel: one page at a time
let ptab='air',pprev='air';
const showP=n=>{if(n!=='part')pprev=n;ptab=n;qa('[data-p]').forEach(b=>b.setAttribute('aria-selected',b.dataset.p===n));
 for(const b of qa('[data-p]'))el('p-'+b.dataset.p).hidden=b.dataset.p!==n;uiT=1};
qa('[data-p]').forEach(b=>b.addEventListener('click',()=>showP(b.dataset.p)));

// ---------- derived quantities: attitude dynamics, mass properties, rotor state and the flow field inputs ----------
// The flight model is a rigid body: pitch rate, rotor thrusts and moments come straight from its state.
const D={q:0,qd:0,M:0,thP:0,split:[0.25,0.25,0.25,0.25],dT:0,m:1.89,cg:260,I:0.0316,lam:0,rpm:0,tipM:0,xtr:-1,cpm:0};
const AS=Aero.mk(),DBL=[];let dbRows=null;
const derive=dts=>{
 // signs as the pitch angle: positive tilts the nose forward (down in level flight)
 D.q=S.launched?-S.om[1]:0;D.M=S.launched?-S.Mc[1]:0;
 // the four rotor thrusts, reordered into the flow model's rotor numbering (its y is up in level flight, its z the left side)
 const Tp=S.Tp,R=S.Tr;if(Tp>0.2&&S.launched){D.split[0]=R[2]/Tp;D.split[1]=R[1]/Tp;D.split[2]=R[0]/Tp;D.split[3]=R[3]/Tp}else D.split.fill(0.25);
 Aero.fromFlight(AS,S,P,D.split)};
const cpScan=()=>{let m=0;if(AS.V<1)return 0;for(let i=1;i<24;i++)for(let j=0;j<4;j++)m=Math.min(m,Aero.cp(AS,Aero.LB*i/24,j*Math.PI/2));return m};
const slow=()=>{const mp=Ph.rigid.inertia(S,S.m);D.m=S.m;D.cg=mp.xcg*1000;D.I=mp.I[1][1];
 // rotor speed from the thrust model: T = T0 (rho/rho0) k^2 (1 - V/(Vp k)), solved for the speed ratio k
 const T0=P.T0*P.rho/1.2,j=S.Vinf/P.Vp;D.lam=S.Tp>0.2?(j+Math.sqrt(j*j+4*S.Tp/T0))/2:0;
 const n=D.lam*P.Vp/(P.pitchIn*0.0254);D.rpm=n*60;D.tipM=Math.hypot(2*Math.PI*n*P.Rprop,S.Vinf)/P.aS;
 D.xtr=AS.V>3?5e5*AS.nu/AS.V:-1;D.cpm=ptab==='aero'?cpScan():D.cpm};

// ---------- model page: every parameter the simulation uses, with where the value comes from ----------
const params=()=>{const m0=Ph.mair0,De='Design',B='Build plan',E='Estimate',C='Derived',St='Setting',f=Mdl.massProps(m0),e0=Mdl.massProps(0),rows=[
 ['Airframe'],
 ['Take-off mass',fmt(P.mDry+P.tankKg+m0,2),'kg',C],['Airframe, battery and electronics',fmt(P.mDry,2),'kg',B],['Two tanks and regulators',fmt(P.tankKg,2),'kg',B],
 ['Centre of gravity from nose, full / empty',fmt(f.cg)+' / '+fmt(e0.cg),'mm',C],['Inertia, roll / pitch / yaw, full tanks',(()=>{const st=Ph.init({kind:'air'}),I=Ph.rigid.inertia(st,st.m).I;return fmt(I[0][0],4)+' / '+fmt(I[1][1],4)+' / '+fmt(I[2][2],4)})(),'kg·m²',C],['Yaw inertia, full / empty',(()=>{const st=Ph.init({kind:'air'}),a=Ph.rigid.inertia(st,st.m).I[2][2];st.B.forEach(b=>b.mair=0);return fmt(a,4)+' / '+fmt(Ph.rigid.inertia(st,st.m-m0).I[2][2],4)})(),'kg·m²',C],
 ['Length, nose to nozzle exit','540','mm',De],['Fuselage diameter','95','mm',De],['Rotor diameter','178','mm',De],
 ['Drag area, nose-on, at 250 km/h (build-up below)',fmt(P.CdA*1e4),'cm²',C],['Drag area, broadside',fmt(P.CdAside*1e4),'cm²',E],
 ['Wing area',fmt(P.S*1e4),'cm²',De],['Wing aspect ratio',fmt(P.AR),'',De],['Wing lift coefficient',fmt(P.CL,2),'',E],
 ['Cruise altitude held',fmt(P.hT),'m',De],
 ['Drag build-up at 250 km/h, jets off'],
 ...(()=>{const L=[];const t=Ph.dragBuild(250/3.6,[0,0],L);return L.map(([n,a])=>[n,fmt(a*1e4,1)+' ('+fmt(a/t*100)+' %)','cm²',/CFD/.test(n)?'CFD':E])})(),
 ['Arms: diameter, exposed length, crossflow drag coefficient',fmt(P.armD*1000)+' mm, '+fmt(P.armL*1000)+' mm, '+fmt(P.CdArm,1),'',E],['Motor bells: diameter, drag coefficient',fmt(P.motD*1000)+' mm, '+fmt(P.CdMot,1),'',E],
 ['Interference factors: pods, wing, fins',fmt(P.Qpod,2)+' / '+fmt(P.Qwing,2)+' / '+fmt(P.Qfin,2),'',E],['Wetted area: fuselage, each pod',fmt(P.SwB*1e4)+' / '+fmt(P.SwP*1e4),'cm²',C],
 ['Flight controller'],
 ['Roll and pitch rate limit',fmt(P.tiltRate,1),'rad/s',De],['Attitude gain',fmt(P.attKp,1),'1/s',De],['Rate loop gains, P / I',fmt(P.rateKp)+' / '+fmt(P.rateKi),'1/s, 1/s²',De],
 ['Motor response time constant',fmt(P.tauM*1000),'ms',E],['Rotor reaction torque per newton of thrust',fmt(P.kQ*1000),'mm',E],['Most tilt asked for',fmt(P.thMax*57.2958),'°',De],
 ['Yaw and sideways motion'],
 ['Booster offset from the axis, each side',fmt(P.dB*1000),'mm',De],['Fin area, each of four','74','cm²',E],['Fin stall angle','20','°',E],
 ['Rotor arm for heading control',fmt(P.armZ*1000),'mm',De],['Heading controller gains, P / D',fmt(P.yawKp,1)+' / '+fmt(P.yawKd,1),'',E],
 ['Propellers and battery'],
 ['Static thrust, 4 × 7 in',fmt(P.T0),'N',E],['Pitch speed',fmt(P.Vp),'m/s',De],['Propeller pitch',fmt(P.pitchIn,1),'in',E],['Battery to thrust efficiency',fmt(P.etaP,2),'',E],
 ['Cells in series',fmt(P.cells),'',De],['Capacity',fmt(P.capAh*1000),'mAh',De],['Pack, lead and ESC resistance',fmt(P.Rpack*1000),'mΩ',E],
 ['Power limit, per cell under load',fmt(P.Vcut,1),'V',De],['Avionics load',fmt(P.Pidle),'W',E],
 ['Capacity after 100 / 300 flights',fmt(P.ages[1][0]*100)+' / '+fmt(P.ages[2][0]*100),'%',E],['Resistance after 100 / 300 flights',fmt(P.ages[1][1]*100)+' / '+fmt(P.ages[2][1]*100),'%',E],
 ['Air system'],
 ['Tank volume, each of two',fmt(P.tankL,1),'L',De],['Tank fill pressure',fmt(P.tankBar),'bar',De],['Regulator set pressure',fmt(P.regBar),'bar',De],['Nozzle throat diameter, each',fmt(P.throatMm,2),'mm',De],
 ['Nozzle exit diameter',fmt(P.throatMm*Math.sqrt(4.47),2),'mm',C],['Air charge, both tanks',fmt(m0*1000),'g',C],['Compressibility at fill pressure',fmt(P.Z,2),'',C],
 ['Nozzle velocity efficiency',fmt(P.eta,2),'',E],['Nozzle throat discharge coefficient',fmt(P.Cd,2),'',E],['Nozzle exit Mach number',fmt(P.Me,2),'',C],
 ['Valve opening time',fmt(P.valveS,2),'s',E],['Valve and feed line bore',fmt(P.boreMm,2),'mm',De],['Valve port discharge coefficient',fmt(P.Cdv,2),'',E],['Feed line loss coefficient',fmt(P.Kline,1),'',E],
 ['Regulator droop at full flow',fmt(P.kDroop*0.047/1e5,1),'bar',E],['Regulator rise over the blow-down',fmt(P.kSPE*(P.tankBar-P.regBar),1),'bar',E],['Regulator response time',fmt(P.tauReg*1000),'ms',E],
 ['Tank inside area',fmt(P.Ain*1e4),'cm²',C],['Liner, aluminium',fmt(P.mLiner*1000)+' g, '+fmt(P.cLiner),'J/(kg·K)',E],['Wrap, carbon',fmt(P.mWrap*1000)+' g, '+fmt(P.cWrap),'J/(kg·K)',E],
 ['Liner to wrap conductance',fmt(P.Gwall),'W/K',E],['Tank outside to pod air',fmt(P.hOut),'W/(m²·K)',E],
 ['Atmosphere'],
 ['Air temperature',fmt(P.tempC),'°C',St],['Relative humidity',fmt(P.rh*100),'%',St],['Field elevation',fmt(P.elev),'m',St],['Ambient pressure',fmt(P.pa/100),'hPa',C],['Air density',fmt(P.rho,3),'kg/m³',C],['Speed of sound',fmt(P.aS),'m/s',C],
 ...(window.CronusLap?(()=>{const Cc=window.CronusLap.course();let k=0;for(let i=0;i<Cc.n;i++)k=Math.max(k,Cc.kap[i]);
  return[['Race course'],['Course length',fmt(Cc.L),'m',De],['Gates','9','',De],['Tightest turn radius',fmt(1/k),'m',C],['Load limit',fmt(window.CronusLap.NMAX),'g',E]]})():[]),
 ['Reference solid motor'],
 ['Thrust',fmt(P.solidThrust),'N',E],['Burn time',fmt(P.solidBurn,1),'s',E],['Propellant / case mass',fmt(P.solidProp*1000)+' / '+fmt(P.solidCase*1000),'g',E]];
 el('ptab').tBodies[0].innerHTML=rows.map(r=>r.length<2?`<tr class="grp"><td colspan="4">${r[0]}</td></tr>`:`<tr><td>${r[0]}</td><td>${r[1]}</td><td>${r[2]}</td><td${r[3]===E?' class="est"':''}>${r[3]}</td></tr>`).join('')};
// a design value changed on the propulsion page: the flight starts again with it
window.addEventListener('dart-params',()=>{reset();params();fillAll();onParams()});

// ---------- live readouts ----------
const phase=()=>{if(S.fault)return'Stopped: '+S.fault;if(S.dead)return'Battery empty';if(!S.launched)return S.fired?'Valve opening':'On stand';
 if(S.Fb>1){const l=S.B[0].Fb>0.5,r=S.B[1].Fb>0.5;return l&&r?'Combined boost':l?'Left boost':'Right boost'}if(S.lim<0.98)return'Power limited';
 if(S.th<0.3&&S.tl<6)return'Climb';if(S.th<1.45)return'Transition';
 return S.fired&&S.mair<0.01?'Tank empty · cruise':'Cruise on props'};
const FBAR={g:INK,d:INK,l:INK,t:BLUE2,b:BLUE};
const fbar={};for(const k in FBAR){fbar[k]=el('r-'+k).querySelector('s span');fbar[k].style.background=FBAR[k]}
let uiT=1,slowT=1;
const ui=dt=>{
 slowT+=dt;if(slowT>=0.2){slowT=0;slow()}
 uiT+=dt;if(uiT<0.08)return;uiT=0;
 bstUI();
 el('spd').firstChild.textContent=fmt(Math.hypot(S.vx,S.vy,S.vz)*3.6);
 text('alt',fmt(S.y,S.y<10?2:1)+' m');text('dist',fmt(S.x)+' m');text('tim',fmt(S.tl,1)+' s');text('gl',fmt(S.launched?S.a:1,1)+' g');
 const windy=Math.abs(S.w)>0.2;el('airl').hidden=!windy;
 if(windy){text('asp',fmt(Math.hypot(S.vax,S.vay)*3.6)+' km/h');text('wnd',windTxt(S.w*3.6))}
 const p=phase(),ph=el('phase');text('phase',p);fwHud();ph.classList.toggle('boost',p==='Boost');ph.classList.toggle('low',S.dead||p==='Power limited');
 text('pk',fmt(peak));text('pk2',fmt(RIV[0].peak));text('pk3',fmt(RIV[1].peak));
 if(ptab==='flight'){
  const FV={g:S.m*9.81,d:S.D,l:S.L,t:S.Tp,b:S.Fb};
  for(const k in FV){text('v-'+k,fmt(FV[k],1));fbar[k].style.width=Math.min(100,FV[k]/110*100)+'%'}
  text('v-w',(S.Dw>0.05?'+':'')+fmt(Math.abs(S.Dw)<0.05?0:S.Dw,1));text('v-m',fmt(S.m,2));text('v-a',fmt(S.launched?S.ax:0,1));
  text('a-th',fmt(S.th*57.2958,1));text('a-ph',fmt((S.phi||0)*57.2958,1));text('a-q',fmt(D.q*57.2958));text('a-m',fmt(D.M,2));
  text('a-t1',fmt((S.Tr[2]+S.Tr[3])/2,1));text('a-t2',fmt((S.Tr[0]+S.Tr[1])/2,1));text('a-cg',fmt(D.cg,1));text('a-i',fmt(D.I,4))}
 else if(ptab==='aero'){const V=AS.V,q=0.5*P.rho*V*V,vi=(AS.vi[0]+AS.vi[1]+AS.vi[2]+AS.vi[3])/4;
  text('e-v',fmt(V,1));text('e-ma',fmt(V/P.aS,2));text('e-q',fmt(q));text('e-re',fmt(V*Aero.LB/AS.nu/1e6,2));
  text('e-aoa',V>3?fmt(Math.atan2(Math.abs(AS.Uy),Math.abs(AS.Ua))*57.2958,1):'–');
  text('e-cpm',V>3?fmt(D.cpm,2):'–');text('e-xtr',D.xtr<0?'–':D.xtr>Aero.LB?'none':fmt(D.xtr*1000));
  text('e-vi',fmt(vi,1));text('e-vw',fmt(S.Tp>0.2?AS.Vax+2*vi:0,1));text('e-dl',fmt(S.Tp/P.Aprop));text('e-rpm',fmt(Math.round(D.rpm/100)*100));text('e-tm',fmt(D.tipM,2));
  text('e-cl',q>1?fmt(S.L/(q*P.S),2):'–');text('e-g',fmt(Math.abs(AS.G),2));
  // component drag build-up at the current airspeed, with the base of a firing pod filled by its jet
  const Vd=Math.max(1,V),tot=Ph.dragBuild(Vd,S.B?[S.B[0].Fb>0,S.B[1].Fb>0]:[0,0],DBL);
  if(!dbRows){const host=el('e-db');dbRows=DBL.map(([n])=>{const r=document.createElement('div');r.className='r sub';r.innerHTML='<span></span><b></b><i>cm²</i>';r.firstChild.textContent=n;host.appendChild(r);return r.children[1]})}
  DBL.forEach(([n],i)=>{const l=dbRows[i].previousSibling;if(l.textContent!==n)l.textContent=n});
  DBL.forEach(([,a],i)=>{const t=fmt(a*1e4,1)+'  ·  '+fmt(a/tot*100)+' %';if(dbRows[i].textContent!==t)dbRows[i].textContent=t});
  text('e-cda',fmt(tot*1e4,1));text('e-dn',fmt(q*tot,1))}
 else if(ptab==='air'){const dg=57.2958,sg=x=>(x>0.05?'+':'')+fmt(Math.abs(x)<0.05?0:x,1);
  S.B.forEach((b,i)=>{const sd=i?'R':'L',vs=b.valve>0&&b.fired&&b.valve>=b.vt-1e-9?(b.md>0.0005?(b.vt<1?fmt(b.vt*100)+' % open':'open'):'open · empty'):b.valve>0?(b.fired?'opening':'closing'):b.mair<=Ph.mair1*0.01?'empty':'closed';
   text('bv'+sd,vs);el('bv'+sd).classList.toggle('on',b.valve>0);text('pt'+sd,fmt(b.Pt/1e5));text('tt'+sd,fmt(b.Tt-273.15));text('ma'+sd,fmt(b.mair*1000));el('ba'+sd).style.width=(b.mair/Ph.mair1*100).toFixed(1)+'%';
   text('pn'+sd,fmt(b.Pn/1e5,1));text('md'+sd,fmt(b.md*1000));text('fb'+sd,fmt(b.Fb,1))});
  const V=Math.hypot(S.vx,S.vz),tr=V>0.5&&S.launched?Math.atan2(S.vz,S.vx)*dg:0;
  text('y-f',fmt(S.Fb,1));text('y-ax',fmt(S.launched?S.ax:0,1));text('y-az',sg(S.launched?S.az:0));
  text('y-psi',sg(S.psi*dg));text('y-r',sg(S.r*dg));text('y-tr',sg(tr));text('y-b',sg(S.beta*dg));text('y-z',sg(S.z));
  text('y-nb',fmt(S.Nb,2));text('y-na',fmt(S.Na,2));text('y-nc',fmt(S.Nfc,2));text('y-nm',P.yawHold?fmt(S.Nmax,2):'off');text('y-zc',sg(S.zcg*1000))}
 else if(ptab==='power'){
  text('b-soc',fmt(S.soc*100));el('batb').style.width=(S.soc*100).toFixed(1)+'%';
  text('b-v',fmt(S.Vb,1));text('b-c',fmt(S.Vb/P.cells,2));text('b-i',fmt(S.I));text('b-p',fmt(S.Pel/1000,2));
  text('b-s',fmt(Math.max(0,S.ocv-S.Vb),1));text('b-t',fmt(Math.min(1,S.cut)*100));text('b-thr',fmt(S.Tmax>0.5?Math.min(1,S.Tp/S.Tmax)*100:0))}
};

// ---------- time histories: two charts, each showing a chosen quantity against time, with saved runs overlaid ----------
// Every 50 ms of flight one row of COLS is recorded. Both charts share the time window (drag to zoom, double-click for all)
// and a cursor that reads the values off at one time. Runs can be saved, shown over the current flight, exported as CSV
// and flown again: the run keeps the settings and every command with its simulated time, and replays them.
const COLS=[['t','s','time since launch'],['vx','km/h','forward speed, Cronus'],['V','km/h','speed, Cronus'],['y','m','height'],['Vb','V','pack voltage'],
 ['vr0','km/h','forward speed, props only'],['vr1','km/h','forward speed, solid motor'],['pitch','°','pitch from level'],['psi','°','heading'],['beta','°','sideslip'],
 ['z','m','sideways offset'],['FL','N','thrust, left booster'],['FR','N','thrust, right booster'],['PL','bar','tank pressure, left'],['PR','bar','tank pressure, right'],
 ['TL','°C','tank air, left'],['TR','°C','tank air, right'],['mair','g','air left, both tanks'],['D','N','drag'],['Tp','N','rotor thrust, total'],['soc','%','pack charge'],
 ['I','A','pack current'],['CdA','cm²','drag area']];
const CI=Object.fromEntries(COLS.map(([k],i)=>[k,i]));
window.CronusFlight={get hist(){return hist},CI,COLS};
const histRow=()=>{const L=S.B[0],R=S.B[1],dg=57.2958;return[S.tl,S.vx*3.6,Math.hypot(S.vx,S.vy)*3.6,S.y,S.Vb,RIV[0].s.vx*3.6,RIV[1].s.vx*3.6,90-S.th*dg,S.psi*dg,S.beta*dg,S.z,
 L.Fb,R.Fb,L.Pt/1e5,R.Pt/1e5,L.Tt-273.15,R.Tt-273.15,(L.mair+R.mair)*1000,S.D,S.Tp,S.soc*100,S.I,(S.CdA||0)*1e4]};
// what each chart can show: the series of this flight (column, name, colour, width); the first one is the one saved runs show
const CHS={
 speed:{n:'Speed',u:'km/h',s:[['vx','Cronus',BLUE,2],['vr0','Props only',GREY,1.5],['vr1','Solid motor',PALE,1.5]],z0:true,span:1},
 height:{n:'Height',u:'m',s:[['y','Cronus',BLUE,2]],z0:true},
 thrust:{n:'Booster thrust',u:'N',s:[['FL','Left',BLUE,2],['FR','Right',BLUE2,1.5]],z0:true,span:1},
 tank:{n:'Tank pressure',u:'bar',s:[['PL','Left',BLUE,2],['PR','Right',BLUE2,1.5]],z0:true,span:1},
 tankT:{n:'Tank air temperature',u:'°C',s:[['TL','Left',BLUE,2],['TR','Right',BLUE2,1.5]],span:1},
 drag:{n:'Drag',u:'N',s:[['D','Cronus',BLUE,2]],z0:true},
 pitch:{n:'Pitch',u:'°',s:[['pitch','Cronus',BLUE,2]]},
 yaw:{n:'Heading and sideslip',u:'°',s:[['psi','Heading',BLUE,2],['beta','Sideslip',BLUE2,1.5]]},
 volt:{n:'Pack voltage',u:'V',s:[['Vb','Under load',INK,1.5]],lim:[18,'18 V power limit']},
 cur:{n:'Pack current',u:'A',s:[['I','Cronus',INK,1.5]],z0:true},
 soc:{n:'Pack charge',u:'%',s:[['soc','Cronus',INK,1.5]],z0:true},
 rotor:{n:'Rotor thrust',u:'N',s:[['Tp','Total',INK,1.5]],z0:true}};
const RUNC=[WARN,MUT,'#e8c48a',DIM];
const runs=[];let tz=null,curT=null,nRun=0,rec=null,rp=null,replaying=false;
const ch=el('ch'),bch=el('bch'),cs1=el('cs1'),cs2=el('cs2');
[[cs1,'speed'],[cs2,'volt']].forEach(([s,d])=>{for(const k in CHS){const o=document.createElement('option');o.value=k;o.textContent=CHS[k].n;s.appendChild(o)}s.value=d;
 s.addEventListener('change',()=>{keys();drawChart()})});
const prep=c=>{const dpr=Math.min(devicePixelRatio,2),W=c.clientWidth,H=c.clientHeight;
 if(c.width!==Math.round(W*dpr)||c.height!==Math.round(H*dpr)){c.width=Math.round(W*dpr);c.height=Math.round(H*dpr)}
 const x=c.getContext('2d');x.setTransform(dpr,0,0,dpr,0,0);x.clearRect(0,0,W,H);x.font='500 11px '+FONT;x.lineJoin='round';x.lineCap='round';return[x,W,H]};
const CL=40,CB=22,CT=22,CR=10;
// rounded axis steps: 1, 2 or 5 times a power of ten, about five of them
const nice=(a,b,n=5)=>{if(b-a<1e-9){b=a+1}const r=(b-a)/n,p=Math.pow(10,Math.floor(Math.log10(r))),m=r/p,st=(m<1.5?1:m<3?2:m<7?5:10)*p;return[Math.floor(a/st)*st,Math.ceil(b/st)*st,st]};
const tfmt=st=>st>=1?0:st>=0.1?1:2;
// the time window: the zoom if set, else the flight so far rounded up (at least 20 s), and any saved run shown
const tWin=()=>{if(tz)return tz;let e=hist.length?hist[hist.length-1][0]:0;for(const r of runs)if(r.on)e=Math.max(e,r.h[r.h.length-1][0]);return[0,Math.max(20,Math.ceil((e+3)/10)*10)]};
// samples of one column inside the window (one point either side so lines reach the edges)
const inWin=(h,c,t0,t1,f)=>{let s=0;while(s<h.length-1&&h[s+1][0]<t0)s++;for(let i=s;i<h.length;i++){f(h[i][0],h[i][c]);if(h[i][0]>t1)break}};
const at=(h,c,t)=>{if(!h.length||t<h[0][0]||t>h[h.length-1][0])return null;let i=Math.min(h.length-1,Math.max(0,Math.round(t/0.05)));while(i>0&&h[i][0]>t)i--;while(i<h.length-1&&h[i+1][0]<=t)i++;
 const a=h[i],b=h[Math.min(h.length-1,i+1)],f=b[0]>a[0]?(t-a[0])/(b[0]-a[0]):0;return a[c]+(b[c]-a[c])*f};
const draw1=(cv,key,curEl,pkEl)=>{if(!cv.clientWidth)return;const C=CHS[key],[t0,t1]=tWin(),[cx,W,H]=prep(cv);
 const X=t=>CL+(W-CL-CR)*(t-t0)/(t1-t0);let lo=Infinity,hi=-Infinity;const acc=(t,v)=>{if(t>=t0&&t<=t1&&isFinite(v)){if(v<lo)lo=v;if(v>hi)hi=v}};
 for(const s of C.s)inWin(hist,CI[s[0]],t0,t1,acc);for(const r of runs)if(r.on)inWin(r.h,CI[C.s[0][0]],t0,t1,acc);
 if(C.lim){lo=Math.min(lo,C.lim[0]-1);hi=Math.max(hi,C.lim[0]+1)}if(!isFinite(lo)){lo=0;hi=1}if(C.z0)lo=Math.min(0,lo);
 const[y0,y1,st]=nice(lo,hi),Y=v=>CT+(H-CT-CB)*(1-(v-y0)/(y1-y0));
 cx.save();if(key==='speed'&&boostSpan){cx.fillStyle='rgba(61,149,255,.16)';const a=X(Math.max(t0,boostSpan[0])),b=X(Math.min(t1,boostSpan[1]));if(b>a)cx.fillRect(a,CT,Math.max(1,b-a),H-CT-CB)}
 cx.lineWidth=1;cx.textBaseline='middle';const d=tfmt(st);
 for(let v=y0;v<=y1+st*1e-6;v+=st){const y=Math.round(Y(v))+.5;cx.strokeStyle=Math.abs(v)<st*1e-6?'rgba(255,255,255,.16)':'rgba(255,255,255,.06)';cx.beginPath();cx.moveTo(CL,y);cx.lineTo(W-CR,y);cx.stroke();
  cx.fillStyle=DIM;const s=fmt(v,d);cx.fillText(s,CL-8-cx.measureText(s).width,y)}
 cx.textBaseline='alphabetic';cx.fillStyle=DIM;cx.fillText(C.u,CL-8-cx.measureText(C.u).width,8);
 const[,,ts]=nice(t0,t1,(W-CL-CR)/90),td=tfmt(ts);for(let t=Math.ceil(t0/ts-1e-9)*ts;t<=t1+1e-9;t+=ts){const x=X(t),s=fmt(t,td)+(t+ts>t1+1e-9?' s':'');cx.fillText(s,Math.min(W-CR-cx.measureText(s).width,Math.max(CL-4,x-cx.measureText(s).width/2)),H-5)}
 cx.beginPath();cx.rect(CL,0,W-CL-CR+1,H-CB+2);cx.clip();
 if(C.lim){cx.strokeStyle=WARN;cx.lineWidth=1;cx.setLineDash([3,5]);const y=Math.round(Y(C.lim[0]))+.5;cx.beginPath();cx.moveTo(CL,y);cx.lineTo(W-CR,y);cx.stroke();cx.setLineDash([])}
 const line=(h,c,col,w,dash,dot)=>{cx.strokeStyle=col;cx.lineWidth=w;cx.setLineDash(dash||[]);cx.beginPath();let n=0,lx=0,ly=0;inWin(h,c,t0,t1,(t,v)=>{lx=X(t);ly=Y(v);n++?cx.lineTo(lx,ly):cx.moveTo(lx,ly)});cx.stroke();cx.setLineDash([]);
  if(dot&&n&&h===hist&&h[h.length-1][0]<=t1){cx.fillStyle=col;cx.beginPath();cx.arc(lx,ly,3,0,6.283);cx.fill()}};
 runs.forEach(r=>{if(r.on)line(r.h,CI[C.s[0][0]],r.col,1.5,[6,4])});
 if(hist.length)for(let i=C.s.length-1;i>=0;i--){const s=C.s[i];line(hist,CI[s[0]],s[2],s[3],null,true)}
 cx.restore();
 // selection while dragging, and the cursor with its values
 if(drag&&drag.cv===cv&&Math.abs(drag.x1-drag.x0)>4){cx.fillStyle='rgba(169,207,255,.12)';cx.fillRect(Math.min(drag.x0,drag.x1),CT,Math.abs(drag.x1-drag.x0),H-CT-CB)}
 const parts=[];
 if(curT!=null&&curT>=t0&&curT<=t1){const x=Math.round(X(curT))+.5;cx.strokeStyle='rgba(244,247,251,.45)';cx.lineWidth=1;cx.beginPath();cx.moveTo(x,CT);cx.lineTo(x,H-CB);cx.stroke();
  const pt=(h,c,col)=>{const v=at(h,c,curT);if(v==null)return null;cx.fillStyle=col;cx.beginPath();cx.arc(x,Y(v),3,0,6.283);cx.fill();return v};
  const dd=st>=10?0:st>=1?1:2;C.s.forEach(s=>{const v=pt(hist,CI[s[0]],s[2]);if(v!=null)parts.push(`<span>${s[1]} <b>${fmt(v,dd)}</b></span>`)});
  runs.forEach(r=>{if(r.on){const v=pt(r.h,CI[C.s[0][0]],r.col);if(v!=null)parts.push(`<span>${r.name} <b>${fmt(v,dd)}</b></span>`)}});
  parts.unshift(`<span><b>${fmt(curT,2)}</b> s</span>`);parts.push(`<span>${C.u}</span>`)}
 const show=parts.length>1;curEl.hidden=!show;if(show){const h=parts.join('');if(curEl.innerHTML!==h)curEl.innerHTML=h}if(pkEl)pkEl.hidden=show||key!=='speed'};
const drawChart=()=>{draw1(ch,cs1.value,el('cur1'),el('pk1'));draw1(bch,cs2.value,el('cur2'),null);el('rfull').disabled=!tz;el('rcsv').disabled=!hist.length;el('rsave').disabled=!hist.length||!S.launched};
// legends: the series of this flight, the boost shading, the limit line, then the saved runs shown
const keys=()=>[[cs1,'key1'],[cs2,'key2']].forEach(([s,id])=>{const C=CHS[s.value];let h=C.s.map(x=>`<span><i style="background:${x[2]}"></i>${x[1]}</span>`).join('');
 if(s.value==='speed')h+='<span><i style="background:#397BFF40;height:8px"></i>Boost on</span>';if(C.lim)h+=`<span><i style="background:${WARN}"></i>${C.lim[1]}</span>`;
 runs.forEach(r=>{if(r.on)h+=`<span><i style="background:none;height:0;border-top:2px dashed ${r.col}"></i>${r.name}${C.s.length>1?', '+C.s[0][1]:''}</span>`});el(id).innerHTML=h});
new ResizeObserver(drawChart).observe(ch);
// pointer: hover or touch moves the cursor; a horizontal drag selects a span to zoom to; double-click shows the whole flight
let drag=null;
const tAt=(cv,cx)=>{const r=cv.getBoundingClientRect(),[t0,t1]=tWin();return t0+(t1-t0)*(cx-r.left-CL)/(r.width-CL-CR)};
[ch,bch].forEach(cv=>{
 cv.addEventListener('pointermove',e=>{const r=cv.getBoundingClientRect();if(drag&&drag.cv===cv)drag.x1=e.clientX-r.left;const t=tAt(cv,e.clientX),[t0,t1]=tWin();curT=t>=t0&&t<=t1?t:null;drawChart()});
 cv.addEventListener('pointerleave',()=>{if(!drag){curT=null;drawChart()}});
 cv.addEventListener('pointerdown',e=>{const r=cv.getBoundingClientRect();drag={cv,x0:e.clientX-r.left,x1:e.clientX-r.left,id:e.pointerId}});
 cv.addEventListener('pointerup',e=>{if(!drag)return;const r=cv.getBoundingClientRect(),d=drag;drag=null;
  if(Math.abs(d.x1-d.x0)>8){const a=tAt(cv,r.left+Math.min(d.x0,d.x1)),b=tAt(cv,r.left+Math.max(d.x0,d.x1)),[t0,t1]=tWin();tz=[Math.max(t0,a),Math.min(t1,b)];if(tz[1]-tz[0]<0.2)tz=null}
  drawChart()});
 cv.addEventListener('pointercancel',()=>{drag=null;drawChart()});
 cv.addEventListener('dblclick',()=>{tz=null;drawChart()})});
el('rfull').addEventListener('click',()=>{tz=null;drawChart()});
// ---------- runs: settings, the command log, saving, CSV and flying a run again ----------
const settings=()=>({tempC:P.tempC,elev:P.elev,rh:P.rh,fuseCfd:P.fuseCfd,yawHold:P.yawHold,wind:+el('wind').value,gust:env.gust,match,age,firmware:FW.on,k:KB.slice()});
// the log of this flight: what was pressed, at which simulated time (S.t counts from the start of the flight, on the stand)
const log=(a,v)=>{if(!rec)rec={st:settings(),ev:[]};rec.ev.push({t:S.t,a,v});if(!replaying&&rp){rp=null;runUI()}};
const csvOf=(h,meta)=>{const L=['# Cronus flight simulation export. Simulated values, not measurements: no Cronus has been built or flown.',
 ...Object.entries(meta).map(([k,v])=>'# '+k+': '+(Array.isArray(v)?v.join(' / '):v)),COLS.map(([k,u])=>k+(u?' ('+u+')':'')).join(','),'# '+COLS.map(c=>c[2]).join(', ')];
 for(const r of h)L.push(r.map((v,i)=>i?(Math.abs(v)<1e-9?0:+v.toPrecision(7)):v.toFixed(3)).join(','));return L.join('\n')+'\n'};
const save=(name,txt)=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([txt],{type:'text/csv'}));a.download=name;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},500)};
const metaOf=(st,ev,name)=>({run:name,'exported':new Date().toISOString(),'air temperature (°C)':st.tempC,'field elevation (m)':st.elev,'relative humidity':st.rh,
 'fuselage drag':st.fuseCfd?'OpenFOAM table':'handbook','heading hold':st.yawHold?'on':'off','wind (km/h)':st.wind+(st.gust?', gusting':''),'reference airframes':st.match?'matched mass':'own mass',
 'pack wear (flights)':st.age,'boost control':st.firmware?'firmware':'direct','booster intensity, left / right (%)':st.k.map(x=>Math.round(x*100)),
 'commands (simulated time s: action)':ev.map(e=>e.t.toFixed(3)+': '+e.a+(e.v!=null?' '+e.v:'')).join('; ')||'none'});
el('rcsv').addEventListener('click',()=>{if(hist.length)save('cronus-flight.csv',csvOf(hist,metaOf(rec?rec.st:settings(),rec?rec.ev:[],'current flight')))});
const summary=r=>{const pk=r.h.reduce((m,x)=>Math.max(m,x[CI.V]),0),f=r.ev.filter(e=>/^(L|R|both)$/.test(e.a));
 return `peak ${fmt(pk)} km/h`+(f.length?`, ${f.map(e=>e.a==='both'?'both':e.a).join(', ')} first at ${fmt(f[0].t-(r.ev.find(e=>e.a==='launch')||{t:0}).t,1)} s`:', props only')};
const runUI=()=>{const L=el('rlist');L.innerHTML='';
 runs.forEach((r,i)=>{const d=document.createElement('span');d.className='run';d.title=summary(r);
  d.innerHTML=`<button class="rn" aria-pressed="${r.on}" style="--c:${r.col}"><i style="color:${r.col}"></i>${r.name}</button><button data-a="csv">CSV</button><button data-a="fly"${r.st.firmware?' disabled title="Recorded with the firmware flying the boost; only direct runs can be replayed"':''}>${rp&&rp.r===r?'Flying':'Fly again'}</button><button data-a="x" aria-label="Remove ${r.name}">×</button>`;
  d.querySelector('.rn').addEventListener('click',()=>{r.on=!r.on;runUI();keys();drawChart()});
  d.querySelector('[data-a="csv"]').addEventListener('click',()=>save(r.name.toLowerCase().replace(/\s+/g,'-')+'.csv',csvOf(r.h,metaOf(r.st,r.ev,r.name))));
  d.querySelector('[data-a="fly"]').addEventListener('click',()=>fly(r));
  d.querySelector('[data-a="x"]').addEventListener('click',()=>{runs.splice(runs.indexOf(r),1);if(rp&&rp.r===r)rp=null;store();runUI();keys();drawChart()});
  L.appendChild(d)});keys()};
el('rsave').addEventListener('click',()=>{if(!hist.length||!rec)return;if(runs.length>=4)runs.shift();nRun++;
 const used=new Set(runs.map(r=>r.col));runs.push({name:'Run '+nRun,col:RUNC.find(c=>!used.has(c))||RUNC[0],on:true,h:hist.map(r=>r.slice()),st:rec.st,ev:rec.ev.slice()});store();runUI();drawChart()});
// set the page up as the run had it, start a fresh flight and queue its commands; any button pressed by hand ends the replay
const press1=(sel,v)=>{const b=document.querySelector(`${sel}="${v}"]`);if(b&&b.getAttribute('aria-pressed')!=='true')b.click()};
const fly=r=>{const st=r.st;
 press1('[data-fwm',st.firmware?1:0);press1('[data-rw',st.match?1:0);press1('[data-age',st.age);press1('[data-yh',st.yawHold?1:0);
 if(Ph.cfd)press1('[data-fs',st.fuseCfd);
 const sl=(id,v)=>{const i=el(id);if(+i.value!==v){i.value=v;i.dispatchEvent(new Event('input'))}};
 sl('tmp',st.tempC);sl('elv',st.elev);sl('hum',Math.round(st.rh*100));sl('wind',st.wind);if(env.gust!==st.gust)el('gust').click();
 sl('kL',Math.round(st.k[0]*100));sl('kR',Math.round(st.k[1]*100));
 reset();rp={r,ev:r.ev,i:0};runUI();tz=null;drawChart()};
// apply the queued commands due at the start of this step
const replayStep=()=>{if(!rp)return;while(rp&&rp.i<rp.ev.length&&S.t>=rp.ev[rp.i].t-1e-9){const e=rp.ev[rp.i++];replaying=true;
  if(e.a==='launch')goB.click();else if(e.a==='L')side(0);else if(e.a==='R')side(1);else if(e.a==='both')both();
  else if(e.a==='kL'||e.a==='kR'||e.a==='wind'){const i=el(e.a);i.value=e.v;i.dispatchEvent(new Event('input'))}
  else if(e.a==='yh')document.querySelector(`[data-yh="${e.v}"]`).click();else if(e.a==='gust'){if(env.gust!==!!e.v)el('gust').click()}replaying=false}
 if(rp&&rp.i>=rp.ev.length){rp=null;runUI()}};
// saved runs outlive a reload in this browser when storage is allowed
const SK='cronus-runs-1';
const store=()=>{try{localStorage.setItem(SK,JSON.stringify({n:nRun,runs:runs.map(r=>({name:r.name,col:r.col,on:r.on,st:r.st,ev:r.ev,h:r.h.map(x=>x.map(v=>+v.toPrecision(6)))}))}))}catch(e){}};
try{const o=JSON.parse(localStorage.getItem(SK)||'null');if(o&&Array.isArray(o.runs)&&o.runs.every(r=>r.h&&r.h[0]&&r.h[0].length===COLS.length)){nRun=o.n||o.runs.length;runs.push(...o.runs)}}catch(e){}
runUI();

// ---------- physics tick ----------
let simDt=0;
const tick=dt=>{
 acc+=Math.min(dt,0.05)*ts;simDt=0;
 if(!rec)rec={st:settings(),ev:[]};
 while(acc>=0.001){replayStep();Ph.step(S,0.001,env);
  // the controller closes a valve once its transducer reads an empty tank (every step, so a replay closes it at the same step)
  for(const b of S.B)if(b.fired&&b.mair<=Ph.mair1*0.01)b.fired=false;
 if(FW.on&&FW.ok&&S.t*1000>=FW.due)fwCall();acc-=0.001;simDt+=0.001;
  if(S.launched&&!S.dead){const V=Math.hypot(S.vx,S.vy)*3.6;if(V>peak)peak=V;
   if(S.Fb>0.5){if(!boostSpan)boostSpan=[S.tl,S.tl];boostSpan[1]=S.tl}
   if(S.tl-lastH>=0.05){hist.push(histRow());lastH=S.tl}}
  if(!S.dead)for(const r of RIV){Ph.step(r.s,0.001,env);const v=Math.hypot(r.s.vx,r.s.vy)*3.6;if(v>r.peak)r.peak=v}}
 if(S.launched)goB.disabled=true;
 if(S.dead)fireB.disabled=true;
 derive(S.launched&&!S.dead?simDt:0);
};

// ---------- 3D view ----------
const view=el('view'),cv=el('cv'),stage=el('stage'),flD=el('fl');
let R=null,onWheel=()=>{};
// the wheel is taken here, ahead of the orbit controls, so the zoom can be eased
cv.addEventListener('wheel',e=>{e.preventDefault();e.stopImmediatePropagation();onWheel(e)},{passive:false});
if(window.THREE&&THREE.OrbitControls&&Mdl){try{R=new THREE.WebGLRenderer({canvas:cv,antialias:true,powerPreference:'high-performance'})}catch(e){R=null}}
let render3d=()=>{};
if(!R){el('nogl').hidden=false;cv.style.display='none';el('hk').hidden=true;qa('[data-cam],.layers .tg').forEach(b=>b.disabled=true)}
else{
const T=THREE,PI=Math.PI,LC=h=>new T.Color(h).convertSRGBToLinear();
const HORIZON=0x0f2440,ZENITH=0x050a12,GROUND=0x071322;
const PRMAX=Math.min(devicePixelRatio||1,2);let pr=PRMAX;
R.setPixelRatio(pr);R.setClearColor(HORIZON);R.outputEncoding=T.sRGBEncoding;R.toneMapping=T.ACESFilmicToneMapping;R.toneMappingExposure=1.12;
R.shadowMap.enabled=true;R.shadowMap.type=T.PCFSoftShadowMap;
const sc=new T.Scene();sc.fog=new T.Fog(HORIZON,60,900);
const cam=new T.PerspectiveCamera(40,1,0.03,2400);
const ctl=new T.OrbitControls(cam,cv);ctl.enableDamping=true;ctl.dampingFactor=0.09;ctl.rotateSpeed=0.75;ctl.panSpeed=0.8;ctl.minDistance=0.3;ctl.maxDistance=80;ctl.screenSpacePanning=true;

// studio: an environment of soft boxes for the reflections, a key light that casts the shadows, a cool rim light.
// There is no screen-space ambient occlusion; a soft shadow straight under each airframe stands in for it.
{const es=new T.Scene(),bm=(c,k)=>new T.MeshBasicMaterial({color:LC(c).multiplyScalar(k),side:T.DoubleSide});
 es.add(new T.Mesh(new T.BoxGeometry(24,14,24),new T.MeshBasicMaterial({color:LC(0x0a2038),side:T.BackSide})));
 const fl=new T.Mesh(new T.PlaneGeometry(24,24),bm(0x030d18,1));fl.rotation.x=-PI/2;fl.position.y=-3;es.add(fl);
 const sb=(w,h,x,y,z,c,k)=>{const m=new T.Mesh(new T.PlaneGeometry(w,h),bm(c,k));m.position.set(x,y,z);m.lookAt(0,0,0);es.add(m)};
 sb(10,6,0,6.5,1,0xffffff,7);sb(5,7,-9,2.5,5,0xeaf2ff,5);sb(3,8,9,1.5,-6,0x8ec4ff,6);sb(8,1.2,0,0.2,10,0xcfe2ff,2.5);
 const pm=new T.PMREMGenerator(R);sc.environment=pm.fromScene(es,0.04).texture;pm.dispose()}
sc.add(new T.HemisphereLight(0xcfe0f5,0x0a1c30,0.35));
const key=new T.DirectionalLight(0xffffff,1.5),KEY=new T.Vector3(-2.6,7.2,3.4);key.castShadow=true;key.shadow.mapSize.set(2048,2048);key.shadow.bias=-0.0003;key.shadow.normalBias=0.003;
key.shadow.camera.near=1;key.shadow.camera.far=60;sc.add(key,key.target);
const rim=new T.DirectionalLight(0x8ec4ff,0.75);rim.position.set(4,1.5,-6);sc.add(rim);
let shHalf=0;const setShadowBox=h=>{if(Math.abs(h-shHalf)<0.04*shHalf)return;shHalf=h;const c=key.shadow.camera;c.left=-h;c.right=h;c.top=h;c.bottom=-h;c.updateProjectionMatrix()};

// sky: one dome, horizon to zenith, centred on the camera
const sky=new T.Mesh(new T.SphereGeometry(1800,32,16),new T.ShaderMaterial({side:T.BackSide,depthWrite:false,fog:false,uniforms:{a:{value:new T.Color(HORIZON)},b:{value:new T.Color(ZENITH)}},
 vertexShader:'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
 fragmentShader:'varying vec3 d;uniform vec3 a,b;void main(){float t=clamp(normalize(d).y*2.2,0.0,1.0);gl_FragColor=vec4(mix(a,b,pow(t,0.6)),1.0);}'}));sky.renderOrder=-1;sc.add(sky);

// range: one ground plane with a computed grid at 1, 10 and 100 m. Each level is one pixel wide and fades out where its cells
// get too small to resolve, so the grid reads at any camera distance. A pool of light sits under Cronus.
const flat=g=>g.rotateX(-PI/2);
const groundM=new T.ShaderMaterial({extensions:{derivatives:true},
 uniforms:{base:{value:new T.Color(GROUND)},l1:{value:new T.Color(0x0b2a47)},l2:{value:new T.Color(0x17446c)},l3:{value:new T.Color(0x4a8cc4)},fogC:{value:new T.Color(HORIZON)},fogN:{value:sc.fog.near},fogF:{value:sc.fog.far},ctr:{value:new T.Vector2()}},
 vertexShader:'varying vec3 wp;void main(){vec4 w=modelMatrix*vec4(position,1.0);wp=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
 fragmentShader:`varying vec3 wp;uniform vec3 base,l1,l2,l3,fogC;uniform float fogN,fogF;uniform vec2 ctr;
 float grid(vec2 p,float s,float wd){vec2 c=p/s,w=fwidth(c),g=abs(fract(c-0.5)-0.5)/(w*wd);return(1.0-min(min(g.x,g.y),1.0))*(1.0-smoothstep(0.06,0.3,max(w.x,w.y)));}
 void main(){vec2 dp=wp.xz-ctr;vec3 c=base+vec3(0.012,0.035,0.065)*exp(-dot(dp,dp)/22.0);
  c=mix(c,l1,grid(wp.xz,1.0,1.0));c=mix(c,l2,grid(wp.xz,10.0,1.0));c=mix(c,l3,grid(wp.xz,100.0,1.3));
  gl_FragColor=vec4(mix(c,fogC,smoothstep(fogN,fogF,distance(cameraPosition,wp))),1.0);}`});
const ground=new T.Mesh(flat(new T.PlaneGeometry(6000,6000)),groundM);sc.add(ground);
const catcher=new T.Mesh(flat(new T.PlaneGeometry(16,16)),new T.ShadowMaterial({opacity:0.55}));catcher.position.y=0.006;catcher.receiveShadow=true;sc.add(catcher);
const follow=[ground];
const lineM=(col,op)=>new T.LineBasicMaterial({color:LC(col),transparent:true,opacity:op,toneMapped:false,depthWrite:false});
const seg=(x0,y0,z0,x1,y1,z1,col,op)=>{const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(new Float32Array([x0,y0,z0,x1,y1,z1]),3));
 const l=new T.Line(g,lineM(col,op));l.frustumCulled=false;sc.add(l);return l};
const ringG=flat(new T.RingGeometry(0.44,0.447,96)),padM=new T.MeshBasicMaterial({color:LC(0xf4f7fb),transparent:true,opacity:.42,toneMapped:false,depthWrite:false});
for(const[z,c]of[[0,BLUE],[RIV[0].z,RIV[0].col],[RIV[1].z,RIV[1].col]]){follow.push(seg(-3000,0.02,z,3000,0.02,z,c,.5));
 const pd=new T.Mesh(ringG,padM);pd.position.set(0,0.022,z);sc.add(pd)}
// a board every 100 m of range
const marks=[];for(let i=0;i<7;i++){
 const cvs=document.createElement('canvas');cvs.width=256;cvs.height=80;const tx=new T.CanvasTexture(cvs);tx.encoding=T.sRGBEncoding;
 const sp=new T.Sprite(new T.SpriteMaterial({map:tx,transparent:true,toneMapped:false,depthWrite:false}));sp.scale.set(6.4,2,1);sp.position.set(0,3.1,-8);sc.add(sp);
 marks.push({cvs,tx,sp,st:seg(0,0,-8,0,2.3,-8,0xa6b6c7,.7),v:null})}
const drawMark=(m,v)=>{const c=m.cvs.getContext('2d');c.clearRect(0,0,256,80);c.fillStyle=INK;c.font='500 44px '+FONT;c.textAlign='center';c.textBaseline='middle';c.fillText(v+' m',128,42);m.tx.needsUpdate=true;m.v=v};
if(document.fonts&&document.fonts.load)Promise.all([document.fonts.load('500 44px "Inter"'),document.fonts.load('500 11px "Inter"')]).then(()=>{marks.forEach(m=>{m.v=null});drawChart();poke()}).catch(()=>{});

// airframes: attitude group (world position and pitch) > millimetre frame > body with the centre of gravity at the origin
// attitude of a drawn airframe from the flight state's quaternion: the frame's x is the nose, its y the top in level flight
// (the body's -z) and its z the right wing (the body's y)
const oM=new T.Matrix4(),oX=new T.Vector3(),oY=new T.Vector3(),oZ=new T.Vector3();
const orient=(g,st)=>{const B=Ph.rigid.basis(st.q);oX.fromArray(B[0]);oY.fromArray(B[2]).negate();oZ.fromArray(B[1]);g.quaternion.setFromRotationMatrix(oM.makeBasis(oX,oY,oZ))};
const mkFrame=o=>{const att=new T.Group(),piv=new T.Group(),body=new T.Group();piv.scale.setScalar(0.001);piv.rotation.y=PI;body.position.x=-260;att.add(piv);piv.add(body);sc.add(att);
 const m=Mdl.build(T,o);body.add(m.root);return{att,body,m}};
const own=mkFrame({throatMm:P.throatMm}),att=own.att,body=own.body,model=own.m;
onParams=()=>{model.setNozzle(P.throatMm);poke()};
const flM=new T.MeshBasicMaterial({color:LC(0xf7f1e4),transparent:true,opacity:0,depthWrite:false,side:T.DoubleSide,toneMapped:false});
for(const r of RIV){r.f=mkFrame({lite:true,solid:r.kind==='solid',shell:r.shell});
 if(r.kind==='solid'){r.fl=new T.Mesh(new T.ConeGeometry(20,260,24,1,true).rotateZ(PI/2),flM);r.fl.position.x=549+130;r.fl.visible=false;r.f.body.add(r.fl)}}

// air streaks (illustrative): markers carried by the air past the airframes, so airspeed and wind can be read off the scene.
// They fill a slab around the flight lines, centred on what the camera frames (airC) and growing with the camera distance (airD).
const NM=200,mp=new Float32Array(NM*3),mg=new T.BufferGeometry(),mv=new Float32Array(NM*6);
for(let i=0;i<NM*3;i++)mp[i]=Math.random()-.5;
let airD=5;const airC=[0,0];
mg.setAttribute('position',new T.BufferAttribute(mv,3));
const motes=new T.LineSegments(mg,lineM(0xbfd6ee,.24));motes.frustumCulled=false;sc.add(motes);
const moveMotes=dt=>{const rx=S.dead?0:S.w-S.vx,ry=S.dead?0:-S.vy; // air velocity relative to Cronus
 const BX=Math.max(36,airD*2.8),BY=Math.max(3,airD*0.1),BZ=Math.max(5,airD*0.14),n=Math.min(NM,Math.round(50+airD*2));
 const k=(reduce?0.004:0.014)*Math.max(1,airD/13); // a streak is the path covered in a fixed time, longer when the camera is far
 for(let i=0;i<n;i++){let u=mp[i*3]+rx*dt*ts/BX,v=mp[i*3+1]+ry*dt*ts/BY;u-=Math.round(u);v-=Math.round(v);mp[i*3]=u;mp[i*3+1]=v;
  const wx=airC[0]+u*BX,wy=Math.max(0.05,airC[1]+v*BY),wz=mp[i*3+2]*BZ-1.3;
  mv[i*6]=wx;mv[i*6+1]=wy;mv[i*6+2]=wz;mv[i*6+3]=wx-rx*k;mv[i*6+4]=wy-ry*k;mv[i*6+5]=wz}
 mg.setDrawRange(0,n*2);mg.attributes.position.needsUpdate=true};

// per airframe: a soft shadow straight below, a drop line to the ground, the flown path, and a tracking box with a tag when it is far away
const shadowTex=(()=>{const c=document.createElement('canvas');c.width=c.height=64;const g=c.getContext('2d'),gr=g.createRadialGradient(32,32,2,32,32,31);
 gr.addColorStop(0,'rgba(0,0,0,.8)');gr.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=gr;g.fillRect(0,0,64,64);return new T.CanvasTexture(c)})();
const boxTex=c=>{const cv2=document.createElement('canvas');cv2.width=cv2.height=64;const g=cv2.getContext('2d');g.strokeStyle=c;g.lineWidth=4;
 for(const[x,y,a,b]of[[8,8,1,1],[56,8,-1,1],[8,56,1,-1],[56,56,-1,-1]]){g.beginPath();g.moveTo(x+14*a,y);g.lineTo(x,y);g.lineTo(x,y+14*b);g.stroke()}const t=new T.CanvasTexture(cv2);t.encoding=T.sRGBEncoding;return t};
const NTR=900;
const track=(col,z)=>{const o={z,col,n:0,last:-1};
 o.sh=new T.Mesh(flat(new T.PlaneGeometry(1,1)),new T.MeshBasicMaterial({map:shadowTex,transparent:true,depthWrite:false,toneMapped:false}));o.sh.position.y=0.03;sc.add(o.sh);
 o.dropG=new T.BufferGeometry();o.dropG.setAttribute('position',new T.BufferAttribute(new Float32Array(6),3));
 o.drop=new T.Line(o.dropG,lineM(col,.4));o.drop.frustumCulled=false;sc.add(o.drop);
 o.pathA=new Float32Array(NTR*3);o.pathG=new T.BufferGeometry();o.pathG.setAttribute('position',new T.BufferAttribute(o.pathA,3));o.pathG.setDrawRange(0,0);
 o.path=new T.Line(o.pathG,lineM(col,.7));o.path.frustumCulled=false;sc.add(o.path);
 o.box=new T.Sprite(new T.SpriteMaterial({map:boxTex(col),transparent:true,depthTest:false,sizeAttenuation:false,fog:false,toneMapped:false}));o.box.scale.set(0.034,0.034,1);o.box.renderOrder=20;sc.add(o.box);
 o.tag=document.createElement('span');o.tag.style.setProperty('--c',col);o.tag.style.display='none';flD.appendChild(o.tag);return o};
// q is the physics state; the path gets a point every 0.04 s of flight
const follows=(o,q,on,far)=>{const y=q.y,oz=o.z+(q.z||0);o.sh.visible=o.drop.visible=o.path.visible=on;if(!on){o.box.visible=false;return}
 const k=0.9+y*0.06;o.sh.scale.set(k,k,k);o.sh.position.set(q.x,0.03,oz);o.sh.material.opacity=Math.max(0.12,0.5-y*0.03);
 const d=o.dropG.attributes.position.array;d[0]=d[3]=q.x;d[1]=y;d[2]=d[5]=oz;d[4]=0;o.dropG.attributes.position.needsUpdate=true;
 if(q.launched&&q.tl-o.last>=0.04){if(o.n===NTR){o.pathA.copyWithin(0,3);o.n--}o.pathA[o.n*3]=q.x;o.pathA[o.n*3+1]=y;o.pathA[o.n*3+2]=oz;o.n++;o.last=q.tl;
  o.pathG.setDrawRange(0,o.n);o.pathG.attributes.position.needsUpdate=true}
 o.box.visible=far>0;o.box.material.opacity=far;o.box.position.set(q.x,y,oz)};
const clearTrack=o=>{o.n=0;o.last=-1;o.pathG.setDrawRange(0,0)};
const ownT=track(BLUE,0);for(const r of RIV)r.tr=track(r.col,r.z);

// screen-space labels share one list of boxes so nothing is drawn over anything else
const tip=new T.Vector3(),boxes=[];let VW=1,VH=1,farCam=false;
const hit=(x,y,w,h)=>{for(const b of boxes)if(x<b[0]+b[2]+3&&x+w+3>b[0]&&y<b[1]+b[3]+2&&y+h+2>b[1])return true;return false};
const toPx=v=>{tip.copy(v).project(cam);return tip.z<1&&tip.z>-1};
const placeTag=(tag,x,y,z,txt,on)=>{tip.set(x,y,z).project(cam);const ok=on&&tip.z<1&&Math.abs(tip.x)<1&&Math.abs(tip.y)<1;tag.style.display=ok?'':'none';if(!ok)return;
 if(tag.textContent!==txt)tag.textContent=txt;const lw=tag.offsetWidth,px=(tip.x+1)/2*VW,py=(1-tip.y)/2*VH;
 const tx=px+lw+22>VW-(layR?350:0)?px-lw-18:px+18;let ty=clamp(py-10,4,VH-56);
 for(let i=0;i<4&&hit(tx,ty,lw,20);i++)ty+=22;
 boxes.push([tx,ty,lw,20]);tag.style.transform=`translate(${tx.toFixed(1)}px,${ty.toFixed(1)}px)`};
const rvB=el('rv');rvB.addEventListener('click',()=>{showRiv=!showRiv;rvB.setAttribute('aria-pressed',showRiv);poke()});
const farOf=p=>clamp((cam.position.distanceTo(p)-9)/8,0,1);
const kmh=q=>fmt(Math.hypot(q.vx,q.vy)*3.6)+' km/h';
const rivals=dt=>{for(const r of RIV){const q=r.s,g=r.f.att;g.visible=showRiv&&ex<0.2;g.position.set(q.x,q.y,r.z);orient(g,q);
  const spin=q.launched&&!q.dead&&!S.dead;for(const p of r.f.m.props){if(spin)p.g.rotation.x+=p.d*dt*ts*(reduce?4:38);p.disc.visible=spin&&!reduce}
  if(r.fl){r.fl.visible=q.Fb>1;flM.opacity=q.Fb>1?.5:0}
  follows(r.tr,q,showRiv,farOf(g.position));
  placeTag(r.tr.tag,q.x,q.y,r.z,r.name+'  '+kmh(q),showRiv&&(farCam||cam.position.distanceTo(g.position)>5))}
 follows(ownT,S,true,farOf(att.position));
 placeTag(ownT.tag,S.x,S.y,S.z,'Cronus  '+kmh(S),farCam)};

// force vectors, all to one linear scale: 10 N = 0.1 m. Weight, drag, lift and boost act at the centre of gravity;
// prop thrust is drawn at each rotor, so a thrust difference between the rotor pairs can be seen
const NSCALE=0.01,UP=new T.Vector3(0,1,0);
const shaftG=new T.CylinderGeometry(1,1,1,12).translate(0,0.5,0),headG=new T.ConeGeometry(1,1,18).translate(0,0.5,0);
const mkArrow=(col,parent,r)=>{const m=new T.MeshBasicMaterial({color:LC(col),toneMapped:false,depthTest:false,transparent:true,opacity:.95}),g=new T.Group(),s=new T.Mesh(shaftG,m),h=new T.Mesh(headG,m);
 s.renderOrder=h.renderOrder=12;g.add(s,h);g.visible=false;parent.add(g);return{g,s,h,r}};
const setLen=(a,L)=>{const r=a.r,hl=Math.min(r*8,L*0.45),hr=Math.min(r*2.9,hl*0.42),sr=Math.min(r,hr*0.5);a.s.scale.set(sr,Math.max(1e-6,L-hl),sr);a.h.position.y=L-hl;a.h.scale.set(hr,hl,hr)};
const FN={g:['Weight',INK],d:['Drag',INK],l:['Lift',INK],b:['Air boost',BLUE],t:['Prop thrust',BLUE2],bl:['Left boost',BLUE],br:['Right boost',BLUE]},AR={},FL={};
for(const k in FN){if(k!=='t'&&k[0]!=='b'||k==='b')AR[k]=mkArrow(FN[k][1],sc,0.0045);const s=document.createElement('span');s.style.setProperty('--c',FN[k][1]);s.style.display='none';flD.appendChild(s);FL[k]=s}
// each booster's thrust, drawn at its own nozzle along its own axis, so the thrust line and its offset from the centre line show
const BA=[1,-1].map(sg=>{const a=mkArrow(BLUE,body,3.6);a.g.position.set(507,0,sg*80);a.g.quaternion.setFromUnitVectors(UP,new T.Vector3(-1,0,0));return a});
const RA=Aero.ROT.map(p=>{const a=mkArrow(BLUE2,body,3.6);a.g.position.set(138,p[0]*1000,p[1]*1000);a.g.quaternion.setFromUnitVectors(UP,new T.Vector3(-1,0,0));return a});
let showF=true;const faB=el('fa');faB.addEventListener('click',()=>{showF=!showF;faB.setAttribute('aria-pressed',showF);poke()});
const dv=new T.Vector3(),v3=new T.Vector3(),v4=new T.Vector3();
const flabel=(k,F,wx,wy,wz,vis)=>{const lab=FL[k];tip.set(wx,wy,wz).project(cam);
 if(!vis||farCam||tip.z>1||Math.abs(tip.x)>1.05||Math.abs(tip.y)>1.05){lab.style.display='none';return}
 lab.style.display='';const txt=FN[k][0]+'  '+F.toFixed(F<10?1:0)+' N';if(lab.textContent!==txt)lab.textContent=txt;
 const lw=lab.offsetWidth,px=(tip.x+1)/2*VW,py=(1-tip.y)/2*VH;let x=clamp(px-lw/2,4,VW-lw-4),y=clamp(py-10,4,VH-50);
 for(let i=0;i<4&&hit(x,y,lw,20);i++)y+=22;boxes.push([x,y,lw,20]);
 lab.style.transform=`translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`};
const setA=(k,F,dx,dy,oz,vis)=>{const a=AR[k];vis=vis&&F>0.5&&Math.hypot(dx,dy)>1e-6;a.g.visible=vis;if(!vis){FL[k].style.display='none';return}
 dv.set(dx,dy,0).normalize();a.g.quaternion.setFromUnitVectors(UP,dv);a.g.position.set(att.position.x,att.position.y,att.position.z);const L=NSCALE*F;setLen(a,L);
 flabel(k,F,att.position.x+dv.x*(L+0.05),att.position.y+dv.y*(L+0.05),att.position.z,true)};
const arrows=vis=>{const sn=Math.sin(S.th),cs=Math.cos(S.th),sg=S.vax>=0?1:-1;
 // drag points along the airflow past the airframe, lift across it
 setA('g',S.m*9.81,0,-1,0,vis);setA('d',S.D,-S.vax,-S.vay,0,vis);setA('l',S.L,-S.vay*sg,S.vax*sg,0,vis);setA('b',0,sn,cs,0,false);
 S.B.forEach((b,i)=>{const a=BA[i],F=b.Fb,on=vis&&F>0.3;a.g.visible=on;const k=i?'br':'bl';if(!on){FL[k].style.display='none';return}setLen(a,F*10);
  body.localToWorld(v3.set(507-F*10-40,0,(i?-1:1)*80));flabel(k,F,v3.x,v3.y,v3.z,true)});
 const tv=vis&&S.Tp>0.5;let mx=0;
 RA.forEach((a,i)=>{const F=S.Tp*D.split[i];a.g.visible=tv&&F>0.2;if(a.g.visible){setLen(a,F*10);mx=Math.max(mx,F*10)}});
 if(tv){body.localToWorld(v3.set(138-mx-60,0,0));flabel('t',S.Tp,v3.x,v3.y,v3.z,true)}else FL.t.style.display='none'};

// ---------- booster response in the view ----------
// The path ahead is the flight model itself run forward from the present state for 5 s (4 ms steps). When a booster command
// changes, the path it was on is kept, dashed, so the two can be compared; the flown path is the solid line behind the airframe.
// At the centre of gravity: the heading it started with (dashed), the heading now and the arc between them, and the velocity and
// acceleration vectors. Velocity is not the heading: the gap between them is the sideslip.
const NPT=1300,tagOf=col=>{const t=document.createElement('span');t.style.setProperty('--c',col);t.style.display='none';flD.appendChild(t);return t};
const pathLine=(col,op,dashed)=>{const a=new Float32Array(NPT*3),g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(a,3));g.setDrawRange(0,0);
 const m=dashed?new T.LineDashedMaterial({color:LC(col),dashSize:0.6,gapSize:0.45,transparent:true,opacity:op,depthWrite:false,toneMapped:false}):lineM(col,op);
 const l=new T.Line(g,m);l.frustumCulled=false;l.visible=false;l.renderOrder=6;sc.add(l);return{a,g,l,n:0}};
const before=pathLine(INK,0.6,true),ahead=pathLine(BLUE2,0.95,false);
const predict=(q,o)=>{const g=Ph.clone(q),A=o.a,h=0.008;let n=0;
 for(let i=0;i<=625&&n<NPT;i++){if(i%4===0){A[n*3]=g.x;A[n*3+1]=g.y;A[n*3+2]=g.z;n++}if(g.dead)break;Ph.step(g,h,env)}
 o.n=n;o.g.setDrawRange(0,n);o.g.attributes.position.needsUpdate=true;o.g.computeBoundingSphere();if(o.l.material.isLineDashedMaterial)o.l.computeLineDistances()};
let beforeOn=false,aheadT=0;
onCmd=()=>{if(S.launched||S.fired){predict(S,before);beforeOn=true}aheadT=0};
const trjTags={b:tagOf(INK),a:tagOf(BLUE2),h:tagOf(BLUE2),v:tagOf(INK),c:tagOf(PALE)};
const segA=new Float32Array(80*3),segG=new T.BufferGeometry();segG.setAttribute('position',new T.BufferAttribute(segA,3));
const segL=new T.LineSegments(segG,new T.LineBasicMaterial({color:LC(BLUE2),transparent:true,opacity:.95,depthTest:false,depthWrite:false,toneMapped:false}));segL.renderOrder=13;segL.frustumCulled=false;sc.add(segL);
const refA=new Float32Array(6),refG=new T.BufferGeometry();refG.setAttribute('position',new T.BufferAttribute(refA,3));
const refL=new T.Line(refG,new T.LineDashedMaterial({color:LC(INK),dashSize:0.05,gapSize:0.035,transparent:true,opacity:.7,depthTest:false,depthWrite:false,toneMapped:false}));refL.renderOrder=13;refL.frustumCulled=false;sc.add(refL);
const VA=mkArrow(INK,sc,0.004),AA=mkArrow(PALE,sc,0.004);
const cgW=new T.Vector3(),h0=new T.Vector3(),zW=new T.Vector3(0,0,1),nW=new T.Vector3(),w5=new T.Vector3();
let showTrj=true;{const b=el('trj');b.addEventListener('click',()=>{showTrj=!showTrj;b.setAttribute('aria-pressed',showTrj);poke()})}
const clearTrj=()=>{beforeOn=false;before.n=0;before.g.setDrawRange(0,0);ahead.n=0;ahead.g.setDrawRange(0,0);aheadT=0};
const sgn=x=>(x>=0.05?'+':x<=-0.05?'−':'')+fmt(Math.abs(x)<0.05?0:Math.abs(x),1);
const trj=(dt,vis)=>{const on=vis&&showTrj&&boostSeen;
 before.l.visible=on&&beforeOn&&before.n>1;ahead.l.visible=on&&S.launched&&ahead.n>1;
 const dC=cam.position.distanceTo(att.position),ds=Math.max(0.12,dC*0.035);before.l.material.dashSize=ds;before.l.material.gapSize=ds*0.75;
 if(on&&S.launched&&!S.dead){aheadT-=dt;if(aheadT<=0){aheadT=0.2;predict(S,ahead)}}
 if(before.l.visible){const k=Math.round(before.n*0.6);placeTag(trjTags.b,before.a[k*3],before.a[k*3+1],before.a[k*3+2],'Path before the command',true)}else trjTags.b.style.display='none';
 if(ahead.l.visible){const k=Math.round(ahead.n*0.75);placeTag(trjTags.a,ahead.a[k*3],ahead.a[k*3+1],ahead.a[k*3+2],'Path now, next 5 s',true)}else trjTags.a.style.display='none';
 // angles and vectors at the centre of gravity
 const near=on&&S.launched&&!S.dead&&!farCam&&ex<0.1;segL.visible=refL.visible=near;VA.g.visible=AA.g.visible=near;
 if(!near){trjTags.h.style.display=trjTags.v.style.display=trjTags.c.style.display='none';return}
 cgS.getWorldPosition(cgW);h0.set(Math.sin(S.th),Math.cos(S.th),0);
 const cp=Math.cos(S.psi),sp=Math.sin(S.psi),R1=0.62,R2=0.44;nW.copy(h0).multiplyScalar(cp).addScaledVector(zW,sp);
 refA[0]=cgW.x;refA[1]=cgW.y;refA[2]=cgW.z;refA[3]=cgW.x+h0.x*R1;refA[4]=cgW.y+h0.y*R1;refA[5]=cgW.z;refG.attributes.position.needsUpdate=true;refL.computeLineDistances();
 let n=0;const P3=(x,y,z)=>{segA[n*3]=x;segA[n*3+1]=y;segA[n*3+2]=z;n++};
 P3(cgW.x,cgW.y,cgW.z);P3(cgW.x+nW.x*R1,cgW.y+nW.y*R1,cgW.z+nW.z*R1);
 const N=Math.min(36,Math.max(2,Math.ceil(Math.abs(S.psi)/0.04)));
 for(let i=0;i<N;i++){for(const j of[i,i+1]){const a=S.psi*j/N,c=Math.cos(a)*R2,q=Math.sin(a)*R2;P3(cgW.x+h0.x*c,cgW.y+h0.y*c,cgW.z+q)}}
 segG.setDrawRange(0,n);segG.attributes.position.needsUpdate=true;
 const am=S.psi/2;w5.set(cgW.x+h0.x*Math.cos(am)*(R2+0.05),cgW.y+h0.y*Math.cos(am)*(R2+0.05),cgW.z+Math.sin(am)*(R2+0.05));
 placeTag(trjTags.h,w5.x,w5.y,w5.z,(S.th>0.8?'Heading ':'Lean ')+sgn(S.psi*57.2958)+'°',true);
 const V=Math.hypot(S.vx,S.vy,S.vz);
 if(V>0.5){w5.set(S.vx,S.vy,S.vz).normalize();VA.g.quaternion.setFromUnitVectors(UP,w5);VA.g.position.copy(cgW);const Lv=clamp(V*0.004,0.12,0.6);setLen(VA,Lv);
  const tr=Math.atan2(S.vz,Math.max(1e-6,S.vx*h0.x+S.vy*h0.y))*57.2958;
  placeTag(trjTags.v,cgW.x+w5.x*(Lv+0.04),cgW.y+w5.y*(Lv+0.04),cgW.z+w5.z*(Lv+0.04),'Velocity '+fmt(V*3.6)+' km/h, travel '+sgn(tr)+'°',true)}else{VA.g.visible=false;trjTags.v.style.display='none'}
 const ay=S.ay||0,A=Math.hypot(S.ax,ay,S.az);
 if(A>0.3){w5.set(S.ax,ay,S.az).normalize();AA.g.quaternion.setFromUnitVectors(UP,w5);AA.g.position.copy(cgW);const La=clamp(A*0.02,0.06,0.5);setLen(AA,La);
  placeTag(trjTags.c,cgW.x+w5.x*(La+0.04),cgW.y+w5.y*(La+0.04),cgW.z+w5.z*(La+0.04),'Acceleration '+fmt(A,1)+' m/s²',true)}else{AA.g.visible=false;trjTags.c.style.display='none'}};

// ---------- flow layers, in CronusAero coordinates (metres in the body frame). All of them read the same analytical field ----------
const flowG=new T.Group();flowG.scale.setScalar(1000);body.add(flowG);
const STOPS=[[0,[9,34,72]],[0.35,[22,92,186]],[0.65,[61,149,255]],[0.86,[169,207,255]],[1,[255,255,255]]],LN=64,lutL=new Float32Array(LN*3),lutS=new Uint8Array(LN*3);
for(let i=0;i<LN;i++){const t=i/(LN-1);let k=1;while(k<STOPS.length-1&&t>STOPS[k][0])k++;const a=STOPS[k-1],b=STOPS[k],u=(t-a[0])/(b[0]-a[0]);
 for(let c=0;c<3;c++){const v=a[1][c]+(b[1][c]-a[1][c])*u;lutS[i*3+c]=v;lutL[i*3+c]=Math.pow(v/255,2.2)}}
el('lgb').style.background='linear-gradient(90deg,'+STOPS.map(s=>`rgb(${s[1].join(',')}) ${s[0]*100}%`).join(',')+')';
const lut=t=>3*Math.round(clamp(t,0,1)*(LN-1));
// contour layers use 16 bands of the same scale, like a banded contour plot
const NB=16,lutB=t=>lut((Math.min(NB-1,Math.floor(clamp(t,0,1)*NB))+0.5)/NB);
const bandTex=(()=>{const d=new Uint8Array(NB*4);for(let i=0;i<NB;i++){const c=lut((i+0.5)/NB);d[i*4]=lutS[c];d[i*4+1]=lutS[c+1];d[i*4+2]=lutS[c+2];d[i*4+3]=255}
 const t=new T.DataTexture(d,NB,1,T.RGBAFormat);t.encoding=T.sRGBEncoding;t.magFilter=t.minFilter=T.NearestFilter;t.needsUpdate=true;return t})();
let vScale=20;
// streamlines: 12 through the rotor discs (traced both ways from the disc), 12 from a ring upstream of the airframe, 4 at the wing tips
const NL=28,NP=120,SEGN=NP-1,slPos=new Float32Array(NL*SEGN*6),slCol=new Float32Array(NL*SEGN*6);
const slG=new T.BufferGeometry();slG.setAttribute('position',new T.BufferAttribute(slPos,3));slG.setAttribute('color',new T.BufferAttribute(slCol,3));
const slM=new T.LineSegments(slG,new T.LineBasicMaterial({vertexColors:true,transparent:true,blending:T.AdditiveBlending,depthWrite:false,toneMapped:false}));slM.frustumCulled=false;slM.visible=false;flowG.add(slM);
const LNS=[];for(let i=0;i<NL;i++)LNS.push({p:new Float32Array(NP*3),s:new Float32Array(NP),c:new Float32Array(NP+1),n:0,tau:i*0.37});
const tP=new Float32Array(NP*3),tS=new Float32Array(NP),tT=new Float32Array(NP);
const traceLine=i=>{const L=LNS[i];let n=0;
 const put=k=>{L.p[n*3]=tP[k*3];L.p[n*3+1]=tP[k*3+1];L.p[n*3+2]=tP[k*3+2];L.s[n]=tS[k];L.c[n+1]=L.c[n]+Math.min(0.05,tT[k]);n++};
 if(i<12){const k=(i/3)|0,a=(i%3)*2.094+k*0.9,y=Aero.ROT[k][0]+0.55*Aero.RR*Math.cos(a),z=Aero.ROT[k][1]+0.55*Aero.RR*Math.sin(a);
  if(AS.vi[k]>0.05||AS.V>1.5){const m=Aero.trace(AS,Aero.XH,y,z,44,0.01,-1,tP,tS,tT);for(let q=m-1;q>0;q--)put(q);
   const m2=Aero.trace(AS,Aero.XH,y,z,76,0.01,1,tP,tS,tT);for(let q=0;q<m2;q++)put(q)}}
 else if(i<24){if(AS.V>1.5){const j=i-12,ux=AS.Ua/AS.V,uy=AS.Uy/AS.V,rho=j<6?0.062:0.112,a=j*1.0472+(j<6?0.5236:0),c=rho*Math.cos(a),s=rho*Math.sin(a);
   const m=Aero.trace(AS,0.27-0.56*ux-uy*c,-0.56*uy+ux*c,s,NP,0.01,1,tP,tS,tT);for(let q=0;q<m;q++)put(q)}}
 else if(AS.G!==0){const j=i-24,m=Aero.trace(AS,Aero.XW+0.015,(j&1?1:-1)*0.014,(j&2?1:-1)*Aero.BW/2,104,0.01,1,tP,tS,tT);for(let q=0;q<m;q++)put(q)}
 L.n=n;
 const o=i*SEGN*6;
 for(let k=0;k<SEGN;k++){const q=o+k*6;
  if(k<n-1)for(let e=0;e<2;e++){const id=k+e,w=q+e*3,f=Math.min(1,id/10,(n-1-id)/10),c=lut(L.s[id]/vScale);
   slPos[w]=L.p[id*3];slPos[w+1]=L.p[id*3+1];slPos[w+2]=L.p[id*3+2];slCol[w]=lutL[c]*f;slCol[w+1]=lutL[c+1]*f;slCol[w+2]=lutL[c+2]*f}
  else for(let e=0;e<6;e++)slPos[q+e]=0}};
// tracers ride the streamlines at the local speed, all slowed by one common factor so they can be followed by eye
const NTP=NL*2,tpPos=new Float32Array(NTP*3),tpG=new T.BufferGeometry();tpG.setAttribute('position',new T.BufferAttribute(tpPos,3));
const dotTex=(()=>{const c=document.createElement('canvas');c.width=c.height=32;const g=c.getContext('2d'),r=g.createRadialGradient(16,16,0,16,16,16);r.addColorStop(0,'#fff');r.addColorStop(.45,'rgba(255,255,255,.9)');r.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=r;g.fillRect(0,0,32,32);return new T.CanvasTexture(c)})();
const tpM=new T.Points(tpG,new T.PointsMaterial({size:5,sizeAttenuation:false,map:dotTex,transparent:true,blending:T.AdditiveBlending,depthWrite:false,toneMapped:false,color:LC(0xdcebff)}));tpM.frustumCulled=false;tpM.visible=false;flowG.add(tpM);
const moveTracers=dt=>{const K=1.2/vScale/1.5;
 for(let i=0;i<NL;i++){const L=LNS[i],tot=L.c[L.n]||0;
  for(let e=0;e<2;e++){const w=(i*2+e)*3;if(L.n<3||tot<=0){tpPos[w]=tpPos[w+1]=tpPos[w+2]=1e6;continue}
   if(!e){L.tau=(L.tau+dt*K)%tot}
   const tau=(L.tau+e*tot/2)%tot;let k=0;while(k<L.n-2&&L.c[k+1]<=tau)k++;
   const u=clamp((tau-L.c[k])/Math.max(1e-9,L.c[k+1]-L.c[k]),0,1),a=k*3,b=a+3;
   tpPos[w]=L.p[a]+(L.p[b]-L.p[a])*u;tpPos[w+1]=L.p[a+1]+(L.p[b+1]-L.p[a+1])*u;tpPos[w+2]=L.p[a+2]+(L.p[b+2]-L.p[a+2])*u}}
 tpG.attributes.position.needsUpdate=true};
// surface pressure: a skin just outside the fuselage, coloured by the pressure coefficient from -1 (suction) to +1 (stagnation)
const CPX=60,CPA=36,cpXs=[],cpG=new T.BufferGeometry();
{const pos=[],idx=[];for(let i=0;i<=CPX;i++){const t=i/CPX,x=Aero.LB*(0.004+0.996*Math.pow(t,1.25)),r=Aero.Rb(x)*1.008+0.0005;cpXs.push(x);
  for(let j=0;j<=CPA;j++){const a=j/CPA*2*PI;pos.push(x,r*Math.cos(a),r*Math.sin(a))}}
 for(let i=0;i<CPX;i++)for(let j=0;j<CPA;j++){const a=i*(CPA+1)+j,b=a+CPA+1;idx.push(a,a+1,b,a+1,b+1,b)}
 cpG.setAttribute('position',new T.Float32BufferAttribute(pos,3));cpG.setAttribute('uv',new T.BufferAttribute(new Float32Array(pos.length/3*2).fill(0.5),2));cpG.setIndex(idx)}
const cpM=new T.Mesh(cpG,new T.MeshBasicMaterial({map:bandTex,toneMapped:false,transparent:true,opacity:.97}));cpM.visible=false;cpM.renderOrder=1;flowG.add(cpM);
let cpNext=0;
const cpCols=n=>{const uv=cpG.attributes.uv.array;for(let q=0;q<n;q++){const i=cpNext;cpNext=(cpNext+1)%(CPX+1);
  for(let j=0;j<=CPA;j++)uv[(i*(CPA+1)+j)*2]=clamp((Aero.cp(AS,cpXs[i],j/CPA*2*PI)+1)/2,0.01,0.99)}
 cpG.attributes.uv.needsUpdate=true};
// transition marker (estimate): the station where the flat-plate Reynolds number reaches 5 x 10^5
const trG=new T.BufferGeometry();{const p=[];for(let j=0;j<=64;j++){const a=j/64*2*PI;p.push(0,Math.cos(a),Math.sin(a))}trG.setAttribute('position',new T.Float32BufferAttribute(p,3))}
const trM=new T.Line(trG,new T.LineBasicMaterial({color:LC(0xE8DE9C),toneMapped:false,transparent:true}));trM.visible=false;flowG.add(trM);
const trTag=document.createElement('span');trTag.style.setProperty('--c',WARN);trTag.style.display='none';trTag.textContent='Transition · estimate';flD.appendChild(trTag);
// flow section: speed in a plane through the field, along the airframe through two rotors, or across it at a chosen station
const SW=112,SH=64,secD=new Uint8Array(SW*SH*4),secTex=new T.DataTexture(secD,SW,SH,T.RGBAFormat);secTex.encoding=T.sRGBEncoding;secTex.magFilter=secTex.minFilter=T.LinearFilter;secTex.needsUpdate=true;
const secM=new T.Mesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({map:secTex,transparent:true,side:T.DoubleSide,depthWrite:false,toneMapped:false}));secM.visible=false;secM.renderOrder=2;flowG.add(secM);
let secMode='long',secX=0.15,secRow=0;const fo=[0,0,0],S2=Math.SQRT1_2;
const secPose=()=>{if(secMode==='long'){secM.scale.set(1.2,0.68,1);secM.position.set(0.35,0,0);secM.rotation.set(PI/4,0,0)}else{secM.scale.set(0.6,0.6,1);secM.position.set(secX,0,0);secM.rotation.set(0,-PI/2,0)}secRow=0;secD.fill(0);secTex.needsUpdate=true};
const secRows=n=>{for(let q=0;q<n;q++){const r=secRow;secRow=(secRow+1)%SH;const v=(r+0.5)/SH;
  for(let c=0;c<SW;c++){const u=(c+0.5)/SW,w=(r*SW+c)*4;let x,y,z;
   if(secMode==='long'){x=-0.25+1.2*u;const s=-0.34+0.68*v;y=s*S2;z=s*S2}else{x=secX;z=-0.3+0.6*u;y=-0.3+0.6*v}
   const rb=Aero.Rb(x);if(y*y+z*z<rb*rb){secD[w+3]=0;continue}
   const sp=Aero.field(AS,x,y,z,fo),k=lutB(sp/vScale),ed=Math.min(1,u*8,(1-u)*8,v*7,(1-v)*7);
   secD[w]=lutS[k];secD[w+1]=lutS[k+1];secD[w+2]=lutS[k+2];secD[w+3]=168*ed}}
 secTex.needsUpdate=true};
// centre of gravity: the usual quartered disc, drawn through the skin at the station the mass table gives
const cgS=new T.Sprite(new T.SpriteMaterial({map:(()=>{const c=document.createElement('canvas');c.width=c.height=64;const g=c.getContext('2d');
 g.fillStyle='#050A12';g.beginPath();g.arc(32,32,27,0,6.283);g.fill();g.fillStyle='#F5F7FA';g.beginPath();g.moveTo(32,32);g.arc(32,32,27,-PI/2,0);g.closePath();g.fill();g.beginPath();g.moveTo(32,32);g.arc(32,32,27,PI/2,PI);g.closePath();g.fill();
 g.strokeStyle='#F5F7FA';g.lineWidth=3.5;g.beginPath();g.arc(32,32,27,0,6.283);g.stroke();const t=new T.CanvasTexture(c);t.encoding=T.sRGBEncoding;return t})(),depthTest:false,transparent:true,toneMapped:false}));
cgS.scale.set(26,26,1);cgS.renderOrder=30;body.add(cgS);
// layer switches
const L={dm:true,sl:true,cp:false,sec:false,cg:true,xray:false,ex:true};
const tog=(id,k,fn)=>{const b=el(id);b.addEventListener('click',()=>{L[k]=!L[k];b.setAttribute('aria-pressed',L[k]);if(fn)fn();poke()})};
tog('dm','dm');tog('sl','sl');tog('cpb','cp',()=>{cpNext=0});tog('sec','sec',()=>{el('seco').hidden=!L.sec;secPose()});tog('cgb','cg');tog('sh','xray');tog('exb','ex');
qa('[data-sec]').forEach(b=>b.addEventListener('click',()=>{secMode=b.dataset.sec;press('[data-sec]',b);el('secl').hidden=secMode!=='cross';secPose();poke()}));
el('secx').addEventListener('input',e=>{secX=+e.target.value/1000;text('secv',fmt(+e.target.value)+' mm');secPose();poke()});
let slNext=0,legendK='';
const flowLayers=(dt,fk)=>{
 const any=AS.V>0.5||AS.vi[0]>0.05||AS.vi[1]>0.05,want=Math.max(20,Math.ceil(Math.max(1.5*AS.V,1.12*(AS.Vax+2*Math.max(AS.vi[0],AS.vi[1])))/10)*10);
 if(want!==vScale){vScale=want;secRow=0}
 const sl=L.sl&&any&&fk>0.01;slM.visible=tpM.visible=sl;
 if(sl){slM.material.opacity=fk;tpM.material.opacity=fk;for(let q=0;q<7;q++){traceLine(slNext);slNext=(slNext+1)%NL}
  slG.attributes.position.needsUpdate=true;slG.attributes.color.needsUpdate=true;if(!reduce)moveTracers(dt);tpM.visible=!reduce}
 const cpOn=L.cp&&AS.V>1&&fk>0.01;cpM.visible=cpOn;if(cpOn){cpM.material.opacity=0.97*fk;cpCols(16)}
 const trOn=cpOn&&D.xtr>0.004&&D.xtr<Aero.LB;trM.visible=trOn;
 if(trOn){const r=Aero.Rb(D.xtr)*1.02+0.001;trM.position.x=D.xtr;trM.scale.set(1,r,r);trM.material.opacity=fk}
 if(trOn&&!farCam){flowG.localToWorld(v3.set(D.xtr,Aero.Rb(D.xtr)*1.02+0.001,0));placeTag(trTag,v3.x,v3.y,v3.z,'Transition · estimate',true)}else trTag.style.display='none';
 const secOn=L.sec&&any&&fk>0.01;secM.visible=secOn;if(secOn){secM.material.opacity=fk;secRows(16)}
 cgS.visible=L.cg&&fk>0.01;cgS.material.opacity=fk;cgS.position.x=D.cg;cgS.position.z=-S.zcg*1000;
 // legend: the scale of whichever field is drawn
 const lk=cpOn?'cp':sl||secOn?'v'+vScale:'';
 if(lk!==legendK){legendK=lk;el('lg').hidden=!lk;if(lk==='cp'){text('lg0','−1');text('lg1','+1');text('lgu','Cp')}else if(lk){text('lg0','0');text('lg1',String(vScale));text('lgu','m/s')}}};

// ---------- dimension lines: drawn over the view, anchored to points in the scene, so they follow every camera move ----------
const svg=el('dims'),SV='http://www.w3.org/2000/svg',DP=[];let dn=0;
const sv=(n,c)=>{const e=document.createElementNS(SV,n);if(c)e.setAttribute('class',c);return e};
const mkD=()=>{const g=sv('g'),e=sv('path','x'),l=sv('path'),a=sv('path','a'),t=sv('text');t.setAttribute('text-anchor','middle');t.setAttribute('dominant-baseline','central');g.append(e,l,a,t);svg.appendChild(g);return{g,e,l,a,t,on:true,k:''}};
const ldP=sv('path','ld'),dotP=sv('path','a');svg.append(ldP,dotP);
const NEAR=0.06,pA=new T.Vector3(),pB=new T.Vector3(),eA=new T.Vector3(),eB=new T.Vector3(),s0=[0,0],s1=[0,0],x0=[0,0],x1=[0,0];
const toView=v=>v.applyMatrix4(cam.matrixWorldInverse);
// clip a view-space segment at the near plane: bit 0 set if a is untouched, bit 1 if b is; 0 if all of it is behind the camera
const clipNear=(a,b)=>{const za=-a.z-NEAR,zb=-b.z-NEAR;if(za<0&&zb<0)return 0;if(za<0){a.lerp(b,za/(za-zb));return 2}if(zb<0){b.lerp(a,zb/(zb-za));return 1}return 3};
const scr=(v,o)=>{v.applyMatrix4(cam.projectionMatrix);o[0]=(v.x+1)/2*VW;o[1]=(1-v.y)/2*VH};
const n1=v=>v.toFixed(1);
const free=(x,y,w)=>x>w/2+4&&x<VW-w/2-4&&y>12&&y<VH-12&&!hit(x-w/2,y-8,w,16);
// A, B: the measured points. O: unit direction the dimension line is offset in, by len metres (null: on the points). exm: which ends get extension lines
const dim=(A,B,O,len,label,alpha,exm=3)=>{
 if(alpha<0.02)return;
 pA.copy(A);pB.copy(B);if(O){pA.addScaledVector(O,len);pB.addScaledVector(O,len)}
 toView(pA);toView(pB);const fl=clipNear(pA,pB);if(!fl)return;
 scr(pA,s0);scr(pB,s1);let cutA=!(fl&1),cutB=!(fl&2);
 const dx=s1[0]-s0[0],dy=s1[1]-s0[1],M=10;let t0=0,t1=1;
 for(const[p,q]of[[-dx,s0[0]-M],[dx,VW-M-s0[0]],[-dy,s0[1]-M],[dy,VH-M-s0[1]]]){if(p===0){if(q<0)return}else{const r=q/p;if(p<0){if(r>t1)return;if(r>t0)t0=r}else{if(r<t0)return;if(r<t1)t1=r}}}
 if(t0>0)cutA=true;if(t1<1)cutB=true;
 const ax=s0[0]+dx*t0,ay=s0[1]+dy*t0,bx=s0[0]+dx*t1,by=s0[1]+dy*t1,lx=bx-ax,ly=by-ay,ll=Math.hypot(lx,ly);if(ll<7)return;
 const ux=lx/ll,uy=ly/ll,tw=label.length*6.3+8,hg=Math.min((tw/2+5)/Math.max(1e-3,Math.abs(ux)),11/Math.max(1e-3,Math.abs(uy)));
 // the label sits in a gap in the line where there is room, otherwise just past one end
 let tx=0,ty=0,gap=0,ok=false;
 if(ll>2*hg+24){for(const f of[0.5,0.34,0.66,0.2,0.8]){if(f*ll<hg+10||(1-f)*ll<hg+10)continue;tx=ax+lx*f;ty=ay+ly*f;if(free(tx,ty,tw)){ok=true;gap=hg;break}}}
 else{const e=hg+7;tx=bx+ux*e;ty=by+uy*e;ok=free(tx,ty,tw);if(!ok){tx=ax-ux*e;ty=ay-uy*e;ok=free(tx,ty,tw)}}
 if(!ok)return;
 boxes.push([tx-tw/2,ty-8,tw,16]);
 let ld;if(gap){const f=(tx-ax)*ux+(ty-ay)*uy;ld=`M${n1(ax)} ${n1(ay)}L${n1(ax+ux*(f-gap))} ${n1(ay+uy*(f-gap))}M${n1(ax+ux*(f+gap))} ${n1(ay+uy*(f+gap))}L${n1(bx)} ${n1(by)}`}
 else ld=`M${n1(ax)} ${n1(ay)}L${n1(bx)} ${n1(by)}`;
 const hd=(x,y,s)=>`M${n1(x)} ${n1(y)}L${n1(x+s*ux*9-uy*2.7)} ${n1(y+s*uy*9+ux*2.7)}L${n1(x+s*ux*9+uy*2.7)} ${n1(y+s*uy*9-ux*2.7)}Z`;
 const ar=(cutA||ll<22?'':hd(ax,ay,1))+(cutB||ll<22?'':hd(bx,by,-1));
 let ex='';
 if(O&&len>0)for(const[P0,cut,bit]of[[A,cutA,1],[B,cutB,2]]){if(cut||!(exm&bit))continue;eA.copy(P0).addScaledVector(O,len*0.07);eB.copy(P0).addScaledVector(O,len+Math.min(0.03,len*0.08));
  toView(eA);toView(eB);if(clipNear(eA,eB)!==3)continue;scr(eA,x0);scr(eB,x1);ex+=`M${n1(x0[0])} ${n1(x0[1])}L${n1(x1[0])} ${n1(x1[1])}`}
 const d=DP[dn]||(DP[dn]=mkD());dn++;
 if(!d.on){d.g.style.display='';d.on=true}
 d.l.setAttribute('d',ld);d.a.setAttribute('d',ar);d.e.setAttribute('d',ex);d.t.setAttribute('x',n1(tx));d.t.setAttribute('y',n1(ty));if(d.k!==label){d.t.textContent=label;d.k=label}
 d.g.setAttribute('opacity',alpha.toFixed(2))};
const A3=new T.Vector3(),B3=new T.Vector3(),O3=new T.Vector3();
const bw=(x,y,z,o)=>body.localToWorld(o.set(x,y,z)),bdir=(x,y,z)=>O3.set(x,y,z).transformDirection(body.matrixWorld);
const mT=v=>v<1?fmt(v*1000)+' mm':v<100?fmt(v,v<10?2:1)+' m':fmt(v)+' m';
const dimsDraw=(ex,dC)=>{dn=0;
 if(L.dm){const ke=1-sstep(0.02,0.2,ex);
  // height of the centre of gravity above the ground
  dim(A3.set(S.x,0,0),B3.copy(att.position),O3.set(-1,0,0),Math.max(0.36,0.06*dC),mT(S.y),ke*sstep(0.36,0.5,S.y-P.y0+S.th));
  // gaps to the reference airframes along the flight line; before the launch, the spacing of the stands
  if(showRiv){let zp=0;for(const r of RIV){const g=S.x-r.s.x;
    if(!S.launched&&!r.s.launched)dim(A3.set(0,0,zp),B3.set(0,0,r.z),O3.set(1,0,0),0.62,mT(Math.abs(r.z-zp)),ke);
    else if(Math.abs(g)>0.3)dim(A3.set(S.x,S.y,0),B3.set(r.s.x,S.y,0),O3.set(0,0,-1),-r.z,mT(Math.abs(g)),ke,1);
    zp=r.z}}
  // range from the stand, drawn above the flown path
  if(S.launched&&S.x>2)dim(A3.set(0,S.y,0),B3.set(S.x,S.y,0),O3.set(0,1,0),Math.max(0.62,0.1*dC),mT(S.x),ke)}
 for(let i=dn;i<DP.length;i++)if(DP[i].on){DP[i].g.style.display='none';DP[i].on=false}};

// ---------- components: hover, selection, and the labels of the exploded view ----------
const pickS=el('pick'),ray=new T.Raycaster(),ptr=new T.Vector2();
let hov=null,sel=null,lookK='';
const LBL=model.comps.filter(c=>c.p&&c.p.fn).map(c=>{const b=document.createElement('button');b.type='button';b.textContent=c.p.name+(c.p.qty>1?' × '+c.p.qty:'');b.style.display='none';b.tabIndex=-1;flD.appendChild(b);
 const o={c,b,w:0,sx:0,sy:0,y:0};b.addEventListener('pointerenter',()=>setHov(c));b.addEventListener('pointerleave',()=>setHov(null));b.addEventListener('click',()=>select(c));return o});
const look=()=>{const fL=S.B[0].md>0.0005,fR=S.B[1].md>0.0005,k=(L.xray?1:0)+(fL?2:0)+(fR?4:0)+'|'+(hov?hov.id:'')+'|'+(sel?sel.id:'');if(k===lookK)return;lookK=k;
 model.setLook({xray:L.xray,flow:[fL,fR],hov,sel});
 for(const o of LBL){o.b.classList.toggle('on',o.c===hov);o.b.classList.toggle('sel',o.c===sel)}
 const c=hov||sel;pickS.hidden=!c;if(c){const p=c.p;pickS.innerHTML=`<b>${p.name}</b>${p.mat} · ${fmt(p.mass/p.qty,p.mass%p.qty?1:0)} g${p.qty>1?' each':''}`}
 cv.style.cursor=hov?'pointer':'';poke()};
const setHov=c=>{if(c!==hov){hov=c;look()}};
const partB=document.querySelector('[data-p=part]');
const select=c=>{sel=c===sel?null:c;partB.hidden=!sel;
 if(sel){const p=sel.p;text('pt-name',p.name);text('pt-fn',p.fn);text('pt-qty',String(p.qty));text('pt-m1',fmt(p.mass/p.qty,p.mass%p.qty?1:0));text('pt-m',fmt(p.mass));text('pt-x',fmt(p.x));text('pt-mat',p.mat);showP('part')}
 else if(ptab==='part')showP(pprev);look()};
el('pt-clr').addEventListener('click',()=>{if(sel)select(sel)});
let pmx=0,pmy=0,pdirty=false,down=null,drag=false;
const pickAt=(x,y)=>{ptr.set(x/VW*2-1,1-y/VH*2);ray.setFromCamera(ptr,cam);const h=ray.intersectObjects(model.pick,false);return h.length&&h[0].object.userData.comp.p.fn?h[0].object.userData.comp:null};
const local=e=>{const r=cv.getBoundingClientRect();pmx=e.clientX-r.left;pmy=e.clientY-r.top};
cv.addEventListener('pointermove',e=>{local(e);if(down&&Math.hypot(e.clientX-down[0],e.clientY-down[1])>5)drag=true;if(e.pointerType==='mouse'&&!down){pdirty=true;poke()}});
cv.addEventListener('pointerdown',e=>{down=[e.clientX,e.clientY,performance.now()];drag=false});
cv.addEventListener('pointerup',e=>{if(down&&!drag&&performance.now()-down[2]<600&&camMode==='free'){local(e);att.updateMatrixWorld(true);const c=pickAt(pmx,pmy);if(c||sel)select(c||sel)}down=null;drag=false});
cv.addEventListener('pointerleave',()=>{pdirty=false;setHov(null)});
let lbOn=false,lbMeasured=false;
const labels=ex=>{const a=sstep(0.55,0.9,ex);
 if(a<0.02){if(lbOn){lbOn=false;for(const o of LBL)o.b.style.display='none';ldP.setAttribute('d','');dotP.setAttribute('d','')}return}
 if(!lbOn){lbOn=true;for(const o of LBL)o.b.style.display=''}
 if(!lbMeasured||!LBL[0].w){for(const o of LBL)o.w=o.b.offsetWidth;lbMeasured=LBL[0].w>0}
 const desk=VW>1000-2*0,pw=parseFloat(getComputedStyle(stage).getPropertyValue('--pw'))||0,xl=pw?layR+14:6,xr=VW-pw-(pw?14:6);
 toPx(att.position);const cxm=(tip.x+1)/2*VW;
 const Lc=[],Rc=[];for(const o of LBL){model.root.localToWorld(v3.copy(o.c.apos));tip.copy(v3).project(cam);o.sx=(tip.x+1)/2*VW;o.sy=(1-tip.y)/2*VH;o.ok=tip.z<1;(o.sx<cxm?Lc:Rc).push(o)}
 // keep the two columns about the same length: the labels nearest the middle change sides
 const bal=(F,G,s)=>{F.sort((p,q)=>s*(q.sx-p.sx));while(F.length>G.length+1)G.push(F.shift())};bal(Lc,Rc,1);bal(Rc,Lc,-1);
 let ld='',dots='';
 const col=(C,left,top)=>{C.sort((p,q)=>p.sy-q.sy);const bot=VH-(pw?96:150),n=C.length,sp=Math.min(21,Math.max(15,(bot-top)/Math.max(1,n)));
  C.forEach((o,i)=>{o.y=clamp(o.sy,top,bot);if(i&&o.y<C[i-1].y+sp)o.y=C[i-1].y+sp});
  for(let i=n-1;i>=0;i--){const m=i===n-1?bot:C[i+1].y-sp;if(C[i].y>m)C[i].y=m}
  for(const o of C){const x=left?xl:xr-o.w,ex2=left?x+o.w+3:x-3;o.b.style.transform=`translate(${n1(x)}px,${n1(o.y-9)}px)`;o.b.style.opacity=a.toFixed(2);
   if(o.ok){ld+=`M${n1(ex2)} ${n1(o.y)}h${left?8:-8}L${n1(o.sx)} ${n1(o.sy)}`;dots+=`M${n1(o.sx-2)} ${n1(o.sy)}a2 2 0 1 0 4 0a2 2 0 1 0-4 0`}}};
 col(Lc,true,pw?196:128);col(Rc,false,pw?64:128);
 ldP.setAttribute('d',ld);dotP.setAttribute('d',dots);ldP.setAttribute('opacity',a.toFixed(2));dotP.setAttribute('opacity',a.toFixed(2))};

// ---------- cameras: Inspect is a free orbit about the airframe; the others track the flight. Any drag or zoom hands over to the orbit ----------
let camMode='free',homing=false,camD=5,zoomP=0,ex=0,layR=0;
const HOME=new T.Vector3(0.54,0.26,1.5),cpR=HOME.clone(),ctR=new T.Vector3(),focus=new T.Vector3(),lastF=new T.Vector3(),dP=new T.Vector3(),dT=new T.Vector3();
const OFF={chase:new T.Vector3(-1.5,0.45,0.95),side:new T.Vector3(0.2,0.7,2.6),top:new T.Vector3(-0.9,3.4,0.25)};
const handover=()=>{if(camMode!=='free'||homing){camMode='free';homing=false;press('[data-cam]',document.querySelector('[data-cam=free]'));ctl.target.copy(focus).add(ctR)}};
att.rotation.order='ZYX';att.position.set(S.x,S.y,0);focus.copy(att.position);lastF.copy(focus);cam.position.copy(focus).add(HOME);ctl.target.copy(focus);
ctl.addEventListener('start',handover);
onWheel=e=>{handover();zoomP=clamp(zoomP+e.deltaY*(e.deltaMode?0.04:0.0011),-0.7,0.7);poke()};
qa('[data-cam]').forEach(b=>b.addEventListener('click',()=>{camMode=b.dataset.cam;homing=camMode==='free';press('[data-cam]',b);if(camMode!=='free')setHov(null);poke()}));
const camera=dt=>{focus.copy(att.position);
 if(camMode==='free'&&!homing){v3.copy(focus).sub(lastF);cam.position.add(v3);ctl.target.add(v3);
  if(zoomP){const f=reduce?zoomP:zoomP*Math.min(1,dt*10);zoomP=Math.abs(zoomP-f)<1e-4?0:zoomP-f;v4.copy(cam.position).sub(ctl.target);v4.setLength(clamp(v4.length()*Math.exp(f),0.3,80));cam.position.copy(ctl.target).add(v4)}
  ctl.update();if(cam.position.y<0.04)cam.position.y=0.04;cpR.copy(cam.position).sub(focus);ctR.copy(ctl.target).sub(focus)}
 else{
  if(camMode==='race'){let xa=S.x,xb=S.x,ys=S.y;for(const r of RIV){xa=Math.min(xa,r.s.x);xb=Math.max(xb,r.s.x);ys+=r.s.y}
   const asp=Math.max(0.5,(VW-(layR?layR+336:0))/VH),w=Math.max(4.4,(xb-xa+0.6*Math.abs(S.vx-RIV[0].s.vx))*1.7/(0.728*asp)+3.5);camD+=(w-camD)*Math.min(1,dt*5);
   dT.set((xa+xb)/2,ys/3,-1.3).sub(focus);dP.set(-0.15*camD,0.24*camD,0.96*camD).add(dT)}
  else if(camMode==='free'){dP.copy(HOME);dT.set(0,0,0)}
  else{dP.copy(!S.launched&&camMode==='chase'?v4.set(-1.4,0.4,1.1):OFF[camMode]);dT.set(camMode==='chase'?0.4:0,0,0)}
  const k=reduce?1:1-Math.exp(-dt*3.4);cpR.lerp(dP,k);ctR.lerp(dT,k);
  cam.position.copy(focus).add(cpR);if(cam.position.y<0.12)cam.position.y=0.12;cam.lookAt(v3.copy(focus).add(ctR));
  if(homing&&cpR.distanceTo(dP)<0.004){homing=false;ctl.target.copy(focus).add(ctR)}}
 lastF.copy(focus)};
// size: the drawing buffer follows the element; the picture is centred in the area the floating panels leave free
const size=()=>{const w=view.clientWidth,h=view.clientHeight;if(!w||!h)return;VW=w;VH=h;R.setPixelRatio(pr);R.setSize(w,h,false);cam.aspect=w/h;
 const pw=parseFloat(getComputedStyle(stage).getPropertyValue('--pw'))||0;layR=pw?el('layers').getBoundingClientRect().right-view.getBoundingClientRect().left:0;
 if(pw)cam.setViewOffset(w,h,Math.round((pw-layR)/2),0,w,h);else cam.clearViewOffset();cam.updateProjectionMatrix();poke();
 // resizing clears the drawing buffer, and this runs after the frame's draw: draw again so no blank frame is shown
 if(lastSt>=0)R.render(sc,cam)};

// adaptive quality: step the pixel ratio down while frames come slower than 40 a second, and back up once there is room
let ftA=16.7,qN=0,ups=0;
const quality=ms=>{if(ms>250)return;ftA+=(ms-ftA)*0.06;if(++qN<50)return;
 if(ftA>25&&pr>0.75){pr=Math.max(0.75,pr-0.25);qN=0;size()}
 else if(ftA<17.4&&pr<PRMAX&&qN>300&&ups<2){pr=Math.min(PRMAX,pr+0.25);qN=0;ups++;size()}
 else if(ftA>33&&pr<=0.75&&key.castShadow){key.castShadow=false;qN=0}};

const lastCP=new T.Vector3(),lastCQ=new T.Quaternion();let lastSt=-1;
new ResizeObserver(size).observe(view);size();
render3d=(dt,ms)=>{
 if(!VW)return;
 const sf=clamp(1-(S.y-P.y0)/0.4,0,1),e0=ex;
 att.position.set(S.x,S.y+0.2*ex*sf,S.z);orient(att,S);
 camera(dt);
 // exploded view: zooming in on the airframe in Inspect separates the components; zooming out puts them back
 const dC=cam.position.distanceTo(att.position),eT=L.ex&&camMode==='free'&&!homing?1-sstep(1.05,1.45,dC):0;
 ex=reduce?eT:ex+(eT-ex)*(1-Math.exp(-dt*6));if(Math.abs(ex-eT)<0.002)ex=eT;
 const moving=S.t!==lastSt&&((S.launched&&!S.dead)||(S.valve>0&&S.valve<1)||Math.abs(S.w)>0.01);lastSt=S.t;
 if(!(moving||ex!==e0||kick>0||pdirty||!cam.position.equals(lastCP)||!cam.quaternion.equals(lastCQ)))return;
 if(kick>0)kick--;lastCP.copy(cam.position);lastCQ.copy(cam.quaternion);quality(ms);
 model.setExplode(ex);model.root.position.x=-58*ex;
 const fov=40+10*ex;if(Math.abs(cam.fov-fov)>1e-3){cam.fov=fov;cam.updateProjectionMatrix()}
 farCam=dC>11;
 // the range follows the airframe: the plane and the flight lines slide with it (the grid is fixed to the ground), boards step in 100 m
 for(const o of follow)o.position.x=S.x;groundM.uniforms.ctr.value.set(S.x,0.6);catcher.position.set(S.x,0.006,-1.3);
 const m0=Math.floor((S.x-250)/100)*100;marks.forEach((m,i)=>{const v=m0+i*100,on=v>0;m.sp.visible=m.st.visible=on;if(!on)return;m.sp.position.x=m.st.position.x=v;if(m.v!==v)drawMark(m,v)});
 // rotors turn at a rate that follows the rotor speed (slowed to be visible); the blur disc is illustrative
 const spin=S.launched&&!S.dead&&ex<0.05,rate=reduce?4:14+26*clamp(D.lam,0,1.2);
 for(const p of model.props){if(spin)p.g.rotation.x+=p.d*dt*ts*rate;p.disc.visible=spin&&!reduce}
 // air: the charge fades with the mass left, the line lights while there is flow, the jet scales with thrust
 // each booster: its tank charge, and its jet, whose length follows its own thrust and whose streaks run with the flow
 S.B.forEach((b,i)=>{const fr=b.mair/Ph.mair1,am=i?model.M.airR:model.M.airL;am.opacity=0.12+0.58*fr;am.emissiveIntensity=0.2+0.5*fr;
  const k=Math.min(1,b.Fb/26)*(ex<0.05?1:0),pl=model.plumes[i],fl=reduce?1:1+0.06*Math.sin(S.t*97+i*2.1);pl.material.opacity=0.42*k;pl.visible=k>0.01;
  const sx=(0.3+0.7*k)*fl;pl.scale.set(sx,0.45+0.55*k,0.45+0.55*k);pl.position.x=507+120*sx;if(pl.material.map&&!reduce)pl.material.map.offset.y=(pl.material.map.offset.y-dt*ts*b.ve*0.012)%1});look();
 key.position.copy(att.position).add(KEY);key.target.position.copy(att.position);setShadowBox(clamp(dC*0.75,0.9+0.6*ex,3.6));
 sky.position.copy(cam.position);
 if(camMode==='race'){airC[0]=att.position.x+ctR.x;airC[1]=att.position.y+ctR.y;airD=camD}else{airC[0]=S.x;airC[1]=S.y;airD=dC}
 att.updateMatrixWorld(true);cam.updateMatrixWorld();
 // areas the fixed controls occupy, so no label is put under them
 boxes.length=0;boxes.push([0,0,Math.min(300,VW*0.6),172],[VW/2-260,VH-66,520,66]);if(layR)boxes.push([0,VH-380,layR+6,380],[VW-350,0,350,VH]);
 const fk=(1-sstep(0.02,0.25,ex))*(1-sstep(7,11,dC));
 flowLayers(dt*ts,fk);moveMotes(dt);arrows(showF&&ex<0.1);rivals(dt);trj(dt,true);dimsDraw(ex,dC);labels(ex);
 if(pdirty){pdirty=false;if(camMode==='free'&&!down)setHov(pickAt(pmx,pmy))}
 R.render(sc,cam)};
onReset=()=>{clearTrack(ownT);clearTrj();for(const r of RIV)clearTrack(r.tr);camD=5};
window.addEventListener('dart-tab',()=>{if(tab==='flight'){size();drawChart()}});
}

// ---------- firmware in the loop ----------
// The boost script from the repository (dart_boost.lua), unmodified, runs in a Lua 5.3 virtual machine (Fengari) against this
// simulation. It is called on ArduPilot's schedule in simulated time and reaches the vehicle through stand-ins for the ArduPilot
// scripting calls it uses: the two radio switches, arming, flight mode, pitch, height above home and ground speed. Its servo output
// opens and closes the valve. The autopilot that flies the airframe is this page's own controller, not ArduPilot.
const FW={on:false,ok:false,src:'',L:null,due:Infinity,rc7:2,rc8:0,out:1000,log:[],lim:{alt:20,spd:25,pitch:30,ms:4000,modes:[5,6,7]},hud:null,hudT:0,err:''};
const FWPRE=`SIM={t=0,armed=false,valid=true,sw=2,fire=0,mode=18,pitch=0,down=0,speed=0,out=1000,msgs={}}
local function U32(v) return {toint=function() return v end} end
function millis() return U32(SIM.t) end
local function chan(k) return {get_aux_switch_pos=function() return SIM[k] end} end
rc={find_channel_for_option=function(_,o) if o==300 then return chan('sw') elseif o==301 then return chan('fire') end return nil end,
    has_valid_input=function() return SIM.valid end}
SRV_Channels={set_output_pwm=function(_,fn,p) if fn==94 then SIM.out=p end end}
gcs={send_text=function(_,sev,t) SIM.msgs[#SIM.msgs+1]=tostring(sev)..'|'..tostring(t) end}
arming={is_armed=function() return SIM.armed end}
vehicle={get_mode=function() return SIM.mode end}
ahrs={get_pitch=function() return SIM.pitch end,get_relative_position_D_home=function() return SIM.down end,
      groundspeed_vector=function() return {length=function() return SIM.speed end} end}
local fn,nx=nil,0
function __boot(src) local f,e=load(src,'=dart_boost.lua') if not f then error(e,0) end local a,d=f() fn=a nx=SIM.t+(d or 0) return nx end
function __run() if fn and SIM.t>=nx then local a,d=fn() fn=a nx=SIM.t+(d or 0) end return nx,SIM.out,#SIM.msgs end
function __drain() local m=table.concat(SIM.msgs,'\\n') SIM.msgs={} return m end`;
const MODES={5:'FBWA',6:'FBWB',7:'CRUISE',17:'QSTABILIZE',18:'QHOVER'};
// the flight phases of this controller as ArduPlane modes: hover and climb on the rotors, then plane flight once the airframe is over
const fwMode=()=>S.launched&&!S.dead&&S.th>1.2?7:18;
const fwPitch=()=>Math.PI/2-S.th;   // ArduPlane reports a tailsitter's pitch in the plane frame: 90 degrees standing, 0 in level flight
const FL=window.fengari,LS=FL?FL.to_luastring:null,K={};
const key=k=>K[k]||(K[k]=LS(k));
const fwErr=L=>{const m=FL.lua.lua_tojsstring(L,-1);FL.lua.lua_pop(L,1);FW.err=m;fwMsg(3,'Script error: '+m)};
const fwMsg=(sev,t)=>{FW.log.push({t:S.t,sev,txt:t});if(FW.log.length>40)FW.log.shift();FW.hud={sev,txt:t};FW.hudT=performance.now();fwLog=true};
let fwLog=true;
const fwSet=()=>{const lua=FL.lua,L=FW.L;lua.lua_getglobal(L,key('SIM'));
 const i=(k,v)=>{lua.lua_pushinteger(L,v);lua.lua_setfield(L,-2,key(k))},n=(k,v)=>{lua.lua_pushnumber(L,v);lua.lua_setfield(L,-2,key(k))};
 i('t',Math.floor(S.t*1000));lua.lua_pushboolean(L,S.launched&&!S.dead);lua.lua_setfield(L,-2,key('armed'));
 i('sw',FW.rc7);i('fire',FW.rc8);i('mode',fwMode());n('pitch',fwPitch());n('down',-(S.y-P.y0));n('speed',Math.abs(S.vx));lua.lua_pop(L,1)};
const fwDrain=()=>{const lua=FL.lua,L=FW.L;lua.lua_getglobal(L,key('__drain'));if(lua.lua_pcall(L,0,1,0)!==0){fwErr(L);return}
 const s=lua.lua_tojsstring(L,-1);lua.lua_pop(L,1);for(const l of s.split('\n')){if(!l)continue;const k=l.indexOf('|');fwMsg(+l.slice(0,k),l.slice(k+1))}};
// the valve follows the script's servo output; the first opening also fires the reference airframes, as the button does without firmware
const fwValve=open=>{onCmd();if(open&&S.tFire==null){S.tFire=S.t;for(const r of RIV){r.s.fired=true;r.s.launched=true}}S.fired=open;if(open)boostSeen=true};
const fwCall=()=>{const lua=FL.lua,L=FW.L;fwSet();lua.lua_getglobal(L,key('__run'));
 if(lua.lua_pcall(L,0,3,0)!==0){fwErr(L);FW.ok=false;return}
 FW.due=lua.lua_tonumber(L,-3);const out=lua.lua_tonumber(L,-2),nm=lua.lua_tonumber(L,-1);lua.lua_pop(L,3);
 if(out!==FW.out){FW.out=out;fwValve(out>=1500)}if(nm>0)fwDrain()};
// a fresh boot of the flight controller: new Lua state, the script loaded again, every switch where the pilot left it
const fwBoot=()=>{FW.ok=false;FW.L=null;FW.due=Infinity;FW.out=1000;FW.log=[];FW.hud=null;FW.err='';fwLog=true;
 if(!FL||!FW.src)return;const lua=FL.lua,L=FL.lauxlib.luaL_newstate();FL.lualib.luaL_openlibs(L);
 if(FL.lauxlib.luaL_loadstring(L,LS(FWPRE))!==0||lua.lua_pcall(L,0,0,0)!==0){fwErr(L);return}
 FW.L=L;fwSet();lua.lua_getglobal(L,key('__boot'));lua.lua_pushstring(L,LS(FW.src));
 if(lua.lua_pcall(L,1,1,0)!==0){fwErr(L);FW.L=null;return}FW.due=lua.lua_tonumber(L,-1);lua.lua_pop(L,1);FW.ok=true;fwDrain()};
// the limits shown beside each check are read from the script itself
const fwLimits=src=>{const g=(re,d)=>{const m=src.match(re);return m?+m[1]:d};
 FW.lim={alt:g(/MIN_ALT_M\s*=\s*([\d.]+)/,20),spd:g(/MIN_SPEED\s*=\s*([\d.]+)/,25),pitch:g(/MAX_PITCH\s*=\s*math\.rad\(([\d.]+)\)/,30),ms:g(/MAX_OPEN_MS\s*=\s*([\d.]+)/,4000),
  modes:((src.match(/PLANE_MODES\s*=\s*\{([^}]*)\}/)||[])[1]||'[5]=true,[6]=true,[7]=true').match(/\[(\d+)\]/g).map(s=>+s.slice(1,-1))}};

// controls: firmware or direct, the safe / arm switch, and the fire button held down while the firmware is in charge
const fwSetMode=on=>{FW.on=on&&!!FW.src&&!!FL;qa('[data-fwm]').forEach(b=>b.setAttribute('aria-pressed',(b.dataset.fwm==='1')===FW.on));
 fireB.textContent=FW.on?'Hold both':'Both';fireB.classList.toggle('hold',FW.on);if(FW.on&&!S.dead)fireB.disabled=false;bstUI();FW.rc8=0;fwLog=true};
qa('[data-fwm]').forEach(b=>b.addEventListener('click',()=>{reset();fwSetMode(b.dataset.fwm==='1')}));
qa('[data-rc7]').forEach(b=>b.addEventListener('click',()=>{FW.rc7=+b.dataset.rc7;qa('[data-rc7]').forEach(q=>q.setAttribute('aria-pressed',q===b))}));
const fwPress=v=>{if(!FW.on)return;FW.rc8=v?2:0;fireB.classList.toggle('held',v)};
fireB.addEventListener('pointerdown',e=>{if(!FW.on||e.button>0)return;e.preventDefault();try{fireB.setPointerCapture(e.pointerId)}catch(_){}fwPress(true)});
for(const t of['pointerup','pointercancel','lostpointercapture'])fireB.addEventListener(t,()=>fwPress(false));
fireB.addEventListener('keydown',e=>{if(FW.on&&(e.key===' '||e.key==='Enter')){e.preventDefault();if(!e.repeat)fwPress(true)}});
fireB.addEventListener('keyup',e=>{if(FW.on&&(e.key===' '||e.key==='Enter')){e.preventDefault();fwPress(false)}});
fireB.addEventListener('contextmenu',e=>{if(FW.on)e.preventDefault()});
{const r0=onReset;onReset=()=>{r0();fwBoot();fwSetMode(FW.on)}}

// readouts: what the script sees, against the limits in the script, in the order it checks them
const fwRow=(id,val,ok,frac)=>{text(id,val);const r=el(id).parentNode,b=r.querySelector('s span');r.classList.toggle('blk',!ok);if(b){b.style.width=(Math.max(0,Math.min(1,frac))*100).toFixed(1)+'%'}};
const fwUI=()=>{if(ptab!=='fw')return;const lim=FW.lim,arm=S.launched&&!S.dead,md=fwMode(),pd=fwPitch()*180/Math.PI,h=S.y-P.y0,gs=Math.abs(S.vx);
 fwRow('fw-arm',arm?'armed':'disarmed',arm,arm?1:0);fwRow('fw-sw',FW.rc7===2?'armed':'safe',FW.rc7===2,FW.rc7===2?1:0);
 fwRow('fw-mode',MODES[md]||md,lim.modes.includes(md),lim.modes.includes(md)?1:0);
 fwRow('fw-pitch',fmt(pd),Math.abs(pd)<=lim.pitch,Math.abs(pd)<=lim.pitch?1:lim.pitch/Math.abs(pd));
 fwRow('fw-alt',fmt(h,1),h>=lim.alt,h/lim.alt);fwRow('fw-spd',fmt(gs,1),gs>=lim.spd,gs/lim.spd);
 const why=!arm?'disarmed':FW.rc7!==2?'safe switch':!lim.modes.includes(md)?'not plane mode':Math.abs(pd)>lim.pitch?'pitch':h<lim.alt?'too low':gs<lim.spd?'too slow':'';
 text('fw-ready',why?'blocked: '+why:'clear to fire');el('fw-ready').classList.toggle('blk',!!why);
 text('fw-rc8',FW.rc8===2?'held':'released');text('fw-pwm',fmt(FW.out));text('fw-valve',S.valve>=1?'open':S.valve>0?fmt(S.valve*100)+' %':'closed');
 text('fw-state',!FL?'Lua VM not loaded':!FW.src?'script not loaded':FW.err?'stopped on an error':FW.ok?(FW.on?'running':'loaded, not in control'):'starting');
 if(fwLog){fwLog=false;const lg=el('fw-log');lg.innerHTML=FW.log.slice(-9).reverse().map(m=>`<div class="${m.sev<=4?'lw':/FIRE/.test(m.txt)?'lf':''}"><span>${fmt(m.t,2)} s</span>${m.txt.replace(/[&<]/g,c=>c==='&'?'&amp;':'&lt;')}</div>`).join('')||'<div><span></span>No messages yet</div>'}};
// the last message from the flight controller, under the flight phase, for a few seconds
const fwHud=()=>{const e=el('fwmsg'),m=FW.on&&FW.hud&&performance.now()-FW.hudT<4500?FW.hud:null;e.hidden=!m;if(m){text('fwmsg',m.txt);e.className='fwm'+(m.sev<=4?' lw':/FIRE/.test(m.txt)?' lf':'')};fwUI()};
// the script is fetched as a file next to this page, the same file that is in the repository
if(FL)fetch('dart_boost.lua').then(r=>r.ok?r.text():Promise.reject()).then(t=>{FW.src=t;fwLimits(t);text('fw-lp',fmt(FW.lim.pitch));text('fw-la',fmt(FW.lim.alt));text('fw-ls',fmt(FW.lim.spd));el('fw-src').textContent=t;fwBoot();fwSetMode(false)}).catch(()=>{fwSetMode(false);text('fw-state','script not loaded')});
else fwSetMode(false);

// ---------- main loop ----------
let last=performance.now(),chT=0;
const loop=now=>{requestAnimationFrame(loop);const ms=now-last,dt=Math.min(0.05,Math.max(0,ms/1000));last=now;
 if(tab!=='flight')return;
 tick(dt);ui(dt);render3d(dt,ms);chT+=dt;if(chT>0.1){chT=0;if(S.launched&&!S.dead)drawChart()}};
params();envOut();rwCap();fillAll();showP('air');
// first page: it is shown behind the veil, which then dissolves like any other page change
{const n=location.hash.slice(1);want=TABS.includes(n)?n:'cronus';apply(want);
 requestAnimationFrame(()=>requestAnimationFrame(()=>setTimeout(()=>veil.classList.remove('in','boot'),reduce?200:420)))}
requestAnimationFrame(loop);
// Model page: the OpenFOAM fuselage study, every number read from cfd.js (written from the runs by tools/cfd_table.py)
{const C=Ph.cfd,tx=(id,v)=>{const e=el(id);if(e)e.textContent=v},cda=()=>tx('cda250',fmt(Ph.dragBuild(250/3.6,[0,0],null)*1e4));
 cda();window.addEventListener('dart-env',cda);
 if(!C){tx('cfd-s','The OpenFOAM table (cfd.js) did not load, so the handbook value is in use.')}
 else{const G=C.gci,e=x=>{const k=Math.floor(Math.log10(x)),m=x/Math.pow(10,k);return fmt(m,1)+' × 10'+String(k).replace('-','⁻').replace(/\d/g,d=>'⁰¹²³⁴⁵⁶⁷⁸⁹'[d])};
  const row=(tb,cells)=>{const r=document.createElement('tr');cells.forEach(c=>{const d=document.createElement('td');d.textContent=c;r.appendChild(d)});el(tb).querySelector('tbody').appendChild(r)};
  G.cells.forEach((n,i)=>row('cfdg',[['Coarse','Medium','Fine'][i],n.toLocaleString('en-GB'),fmt(G.CdA[i]*1e4,2),fmt(G.Fp[i],3),fmt(G.Fv[i],3),e(G.res[i].p)]));
  // handbook value for the same body (fuselage friction item plus its base) at each table speed
  const hb=V=>{const o=P.fuseCfd;P.fuseCfd=0;const L=[];Ph.dragBuild(V,[0,0],L);P.fuseCfd=o;const b=L.find(x=>x[0]==='Base areas')[1];
   const M=V/P.aS,cdb=0.139+0.419*Math.pow(M-0.161,2),aP=Math.PI*0.0095*0.0095;return L[0][1]+b-cdb*2*aP};
  C.V.forEach((V,i)=>row('cfdv',[fmt(V),fmt(C.CdA[i]*1e4,2),fmt(hb(V)*1e4,2),fmt(C.Fp[i]/(C.Fp[i]+C.Fv[i])*100)+' %',fmt(C.yplus[i][1]),e(C.res[i].p)]));
  const pc=x=>fmt(x*100,1)+' %';
  tx('cfd-s',`At 70 m/s the drag area falls from ${fmt(G.CdA[0]*1e4,2)} to ${fmt(G.CdA[2]*1e4,2)} cm² over the three meshes`+
   (G.monotonic?`, converging monotonically with an observed order of ${fmt(G.p,2)}. Richardson extrapolation gives ${fmt(G.extrapolated*1e4,2)} cm², and the grid convergence index is ${pc(G.gciFine)} on the finest mesh, which the speed table uses, and ${pc(G.gciMedium)} on the medium one; the ratio of the two, ${fmt(G.asymptotic,2)}, ${Math.abs(G.asymptotic-1)<0.1?'is close to 1, so the meshes are in the asymptotic range':'is not close to 1, so the meshes may not yet be in the asymptotic range'}. `:
   ', not monotonically, so no order or extrapolation is claimed. ')+
   `${fmt((G.Fp[0]-G.Fp[2])/((G.Fp[0]+G.Fv[0])-(G.Fp[2]+G.Fv[2]))*100)} % of that change is in the pressure force; the friction changes by ${pc(Math.abs(G.Fv[2]-G.Fv[0])/G.Fv[2])}. Each run stopped when the residuals fell below 10⁻⁶ for pressure and 10⁻⁷ for the others, or at its iteration limit; over the last 200 iterations of any run the drag area moved by ${C.spread<0.0005?'under 0.05 %':'at most '+pc(C.spread)}. The base pressure coefficient averages ${C.cpBase>=0?'+':''}${fmt(C.cpBase,2)}.`);
  // Cp along the body: OpenFOAM points against the analytical model on the same x
  const sv=el('cfdcp'),W=640,H=205,x0=44,x1=628,y0=22,y1=150,cMin=-0.6,cMax=1,X=x=>x0+(x1-x0)*x/0.54,Y=c=>y0+(y1-y0)*(cMax-c)/(cMax-cMin);
  const st=Aero.mk();st.Ua=70;st.V=70;st.Vax=70;st.a=P.aS;st.rho=P.rho;st.nu=P.mu/P.rho;
  let h='';for(const c of[-0.5,0,0.5,1]){h+=`<line x1="${x0}" x2="${x1}" y1="${Y(c)}" y2="${Y(c)}" stroke="${c===0?'rgba(255,255,255,.22)':'rgba(255,255,255,.07)'}"/><text x="${x0-6}" y="${Y(c)+3.5}" text-anchor="end">${fmt(c,1)}</text>`}
  for(let x=0;x<=0.54001;x+=0.1)h+=`<text x="${X(x)}" y="${y1+14}" text-anchor="middle">${fmt(x*1000)}</text>`;
  h+=`<text class="ax" x="${x1}" y="${y1+14}" text-anchor="end" dy="11">mm from the nose</text><text class="ax" x="${x0-30}" y="9">C<tspan dy="2" font-size="8">p</tspan></text>`;
  let pa='';for(let i=0;i<=270;i++){const x=Math.min(0.5395,0.0005+i*0.002),c=Math.max(cMin,Math.min(cMax,Aero.cp(st,x,0)));pa+=(i?'L':'M')+X(x).toFixed(1)+' '+Y(c).toFixed(1)}
  let pb='';C.cp70.forEach((q,i)=>{pb+=(i?'L':'M')+X(q[0]).toFixed(1)+' '+Y(Math.max(cMin,Math.min(cMax,q[2]))).toFixed(1)});
  // body outline under the plot, x to scale, radius exaggerated 1.6 times
  const yb=y1+44;let pr='';for(let i=0;i<=108;i++){const x=i*0.005;pr+=(i?'L':'M')+X(x).toFixed(1)+' '+(yb-Aero.Rb(Math.min(x,0.5399))*1000*0.42).toFixed(1)}
  h+=`<path d="${pr}" fill="none" stroke="rgba(255,255,255,.35)"/><line x1="${X(0)}" x2="${X(0.54)}" y1="${yb}" y2="${yb}" stroke="rgba(255,255,255,.12)" stroke-dasharray="3 3"/>`;
  h+=`<path d="${pa}" fill="none" stroke="#F5F7FA" stroke-width="1.2" opacity=".8"/><path d="${pb}" fill="none" stroke="#397BFF" stroke-width="1.6"/>`;
  sv.innerHTML=h}}
}
