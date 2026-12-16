// Booster deep dive: an animated cutaway of tank -> regulator -> ball valve -> nozzle -> jet.
// The numbers come from the same air model as the flight sim (DartPhys.air), run once as a full
// blow-down and then played back so the timeline can be scrubbed. The drawing is not to scale.
{
const el=id=>document.getElementById(id);
const Ph=window.DartPhys;
const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
const cv=el('bc'),bv=el('bv'),cx=cv.getContext('2d');
const ga=1.4,Rg=287;

// ---------- blow-down history, 5 ms samples, valve opens at t = 0 ----------
const DT=0.005,T0=-0.3,H=[];
{const s={mair:Ph.mair0,valve:0,fired:false,imp:0};let t=T0,tail=0;
 for(let i=0;i<3000;i++){if(t>=0)s.fired=true;
  for(let k=0;k<5;k++)Ph.air(s,0.001);
  H.push({t,Pt:s.Pt,Tt:s.Tt,Pc:s.Pc,md:s.md,ve:s.ve,Fb:s.Fb,m:s.mair,valve:s.valve,imp:s.imp});
  t+=DT;if(s.valve>=1&&s.md===0&&++tail>60)break}}
const TEND=H[H.length-1].t;
const at=t=>H[Math.max(0,Math.min(H.length-1,Math.round((t-T0)/DT)))];
const MD0=H.find(h=>h.valve>=1).md;
// the same blow-down flown by the flight physics: a 10 s cruise on the props, then the valve opens at t = 0
const FL=[];let X0=0;{const s=Ph.init({}),env={w:0,gust:false};s.launched=true;
 for(let k=0;k<Math.round((10+T0)*1000);k++)Ph.step(s,0.001,env);X0=s.x;
 for(let i=0;i<H.length;i++){if(H[i].t>=0)s.fired=true;for(let k=0;k<5;k++)Ph.step(s,0.001,env);FL.push(Math.hypot(s.vx,s.vy))}}
const V0=FL[0],vAt=t=>FL[Math.max(0,Math.min(FL.length-1,Math.round((t-T0)/DT)))];

// ---------- flow path: half-height of the passage along x (drawing units) ----------
const HT=[[282,10],[326,10],[330,28],[346,28],[351,4.5],[431,4.5],[434,30],[439,30],[444,10],[486,10],[487,9],[537,9],[538,10],[600,10],[645,5.5],[651,5.5],[740,12],[1000,34],[1100,40]];
const HIN=[[333,0],[337,7.5],[349,7.5],[351,0]];
const lerpT=(T,x)=>{if(x<=T[0][0])return T[0][1];for(let i=1;i<T.length;i++)if(x<=T[i][0]){const a=T[i-1],b=T[i];return a[1]+(b[1]-a[1])*(x-a[0])/(b[0]-a[0])}return T[T.length-1][1]};
const hAt=x=>lerpT(HT,x),hinAt=x=>(x<333||x>351)?0:lerpT(HIN,x);
// nozzle: Mach number from the area ratio (ideal gas, no losses)
const arOf=M=>Math.pow((1+0.2*M*M)/1.2,3)/M;
const machOf=(ar,sup)=>{let lo=sup?1:0.01,hi=sup?6:1;for(let i=0;i<40;i++){const m=(lo+hi)/2;((arOf(m)>ar)===sup)?hi=m:lo=m}return(lo+hi)/2};
const NZ=[];for(let x=600;x<=740;x++){const ar=Math.max(1,Math.pow(hAt(x)/5.5,2));const M=ar<=1.0001?1:machOf(ar,x>648);const Tr=1/(1+0.2*M*M);NZ.push({M,Tr,Pr:Math.pow(Tr,3.5),vr:M*Math.sqrt(Tr)})}
const nz=x=>NZ[Math.max(0,Math.min(140,Math.round(x-600)))];
const VR0=NZ[0].vr,EXIT=NZ[140];

// ---------- particles ----------
const N0=3600,ATANK=(274-108)*108+Math.PI*54*54,ULP=1000,F0=N0*MD0/Ph.mair0;
const tx=new Float32Array(N0),ty=new Float32Array(N0),tvx=new Float32Array(N0),tvy=new Float32Array(N0);let nT=0;
const MAXF=5000,fx=new Float32Array(MAXF),fe=new Float32Array(MAXF);let nF=0;
const inTank=(x,y)=>{if(x<8||x>282)return false;if(x<62){const d=x-62;return d*d+y*y<=2916}if(x>228){const d=x-228;return d*d+y*y<=2916}return Math.abs(y)<=54};
const addTank=()=>{if(nT>=N0)return;let x,y;do{x=8+Math.random()*274;y=(Math.random()*2-1)*54}while(!inTank(x,y));
 const a=Math.random()*6.283;tx[nT]=x;ty[nT]=y;tvx[nT]=Math.cos(a);tvy[nT]=Math.sin(a);nT++};
const addFlow=(x,e)=>{if(nF<MAXF){fx[nF]=x;fe[nF]=e;nF++}};
const fill=()=>{nT=0;nF=0;for(let i=0;i<N0;i++)addTank();
 const nu=N0/ATANK;let a=0;
 for(let x=282;x<351;x++){a+=nu*2*(hAt(x)-hinAt(x));while(a>=1){a--;addFlow(x+Math.random(),Math.random()*2-1)}}
 for(let x=351;x<485;x++){a+=F0/(ULP*10/hAt(x));while(a>=1){a--;addFlow(x+Math.random(),Math.random()*2-1)}}};

// ---------- playback state ----------
let tD=T0,playing=false,speed=0.2,stage='all',gap=0,flow=0;
// fly eases to 1 in the in-flight view; goff is metres flown
let fly=0,goff=X0,spin=0;
// film of the boost for the in-flight view: an AI render, 10 s. It opens inside the nozzle, pulls back past the hardware to the drone,
// and the jet lights at TIGN; from there film time = TIGN + simulation time. The drone is in view from TSEEN. The drawn plain below is the fallback
const clip=el('bclip'),TIGN=7.02,TSEEN=5.5;let clipOK=false,clipReq=false,seekT=-1,blocked=false;
// One press of the button runs the whole show. lead: the cutaway plays first, in slow motion, until TLEAD of simulated time has passed.
// intro: then the film plays from its first frame and intro is the film time (otherwise -1). The cutaway keeps running under the dissolve
// until TCUT, when the film covers it; the simulation then goes back to just before t = 0 and waits for the jet to light in the film
const TLEAD=0.5,TCUT=1.3;let intro=-1,lead=false;
// fetched whole and played from memory, so it can be stepped whatever the host does with range requests; loaded when this tab first opens
const loadClip=()=>{if(!clip||clipReq||window.DART_TAB!=='booster')return;clipReq=true;
 clip.addEventListener('loadeddata',()=>{clipOK=clip.videoWidth>0;fit()});clip.addEventListener('error',()=>{clipOK=false;fit()});
 fetch('cronus-film.mp4').then(r=>r.ok?r.blob():Promise.reject()).then(bl=>{clip.src=URL.createObjectURL(bl)}).catch(()=>{})};
const filmT=()=>intro>=0?intro:TIGN+tD;
// keep the film on the simulation clock: it plays by itself while the show runs and is stepped to the right frame when it does not.
// Its sound fades with the picture
const syncClip=(on,vol)=>{if(!clipOK)return;
 if(!on){if(!clip.paused)clip.pause();seekT=-1;return}
 // on the way out of the in-flight view the picture holds its last frame while it fades
 if(stage!=='flight'){if(!clip.paused)clip.pause();return}
 const d=clip.duration||10,tt=Math.max(0,Math.min(d-0.03,filmT())),live=playing&&tt<d-0.03;
 if(live){seekT=-1;if(clip.muted!==blocked)clip.muted=blocked;clip.volume=Math.max(0,Math.min(1,vol));
  if(clip.paused){clip.currentTime=tt;const pr=clip.play();
   // a browser that will not start sound here gets the film silent, until the next press
   if(pr)pr.catch(e=>{if(e&&e.name==='NotAllowedError'&&!clip.muted)blocked=true})}
  else if(Math.abs(clip.currentTime-tt)>0.25)clip.currentTime=tt}
 else{if(!clip.paused)clip.pause();if(Math.abs(seekT-tt)>0.015&&!clip.seeking){clip.currentTime=tt;seekT=tt}}};
// called inside a click: browsers let the film's sound start later only if the film was first started from a press
let unlocked=false;
const unlock=()=>{if(!clipOK||!clip.paused||(unlocked&&!blocked))return;blocked=false;unlocked=true;
 const t=clip.currentTime;clip.muted=false;const pr=clip.play();if(pr)pr.catch(()=>{});clip.pause();if(Math.abs(clip.currentTime-t)>0.01)clip.currentTime=t};
// true while the film is running on its own clock; the simulation then follows that clock so the two cannot drift apart
const clipLive=()=>clipOK&&stage==='flight'&&!clip.paused&&!clip.seeking&&clip.readyState>2;
const film=a=>{const sw=clip.videoWidth,sh=clip.videoHeight,k=Math.max(W/sw,Hh/sh),dw=sw*k,dh=sh*k;
 cx.globalAlpha=a;cx.imageSmoothingQuality='high';cx.drawImage(clip,(W-dw)/2,(Hh-dh)/2,dw,dh);cx.globalAlpha=1};
const fireB=el('bfire');
const setBtn=()=>{fireB.textContent=tD>=TEND?'Refill and fire again':'Open the valve';fireB.disabled=playing};
const refill=()=>{tD=T0;playing=false;intro=-1;lead=false;goff=X0;fill();setBtn()};
fireB.addEventListener('click',()=>{if(playing)return;unlock();if(tD>=TEND)refill();
 // from the film view, go back to the whole system and give the camera a moment before the valve turns
 if(stage==='flight'){setStage('all');tD=-0.24}else tD=0;
 playing=true;lead=true;setBtn()});
const setStage=s=>{stage=s;document.querySelectorAll('[data-st]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.st===s));
 if(s!=='flight')intro=-1;
 document.querySelectorAll('#bcap [data-c]').forEach(d=>d.hidden=d.dataset.c!==s);fit()};
// the film gets a taller stage than the cutaway: 16:9 across the panel, as far as the window allows
const fit=()=>{const big=stage==='flight'&&clipOK,base=Math.max(280,Math.min(400,innerHeight*0.42));
 bv.style.height=big?Math.round(Math.max(base,Math.min(bv.clientWidth*9/16,innerHeight-150)))+'px':'';
 if(big&&reduce)bv.scrollIntoView({block:'nearest'})};
addEventListener('resize',fit);
bv.addEventListener('transitionend',e=>{if(e.propertyName==='height'&&stage==='flight')bv.scrollIntoView({block:'nearest',behavior:'smooth'})});
// picking a view by hand stops the show from switching to the film by itself
document.querySelectorAll('[data-st]').forEach(b=>b.addEventListener('click',()=>{lead=false;unlock();setStage(b.dataset.st)}));

// ---------- camera ----------
// with the film, the in-flight view first dives into the nozzle, where the film opens
const VFILM=[694,0,104,46];
const VIEWS={flight:[400,110,2300,1000],all:[490,-6,1060,170],tank:[150,0,340,150],reg:[386,0,150,112],valve:[512,-16,140,130],nozzle:[672,0,190,84],jet:[850,-4,330,120]};
const cam={x:490,y:-6,s:1};let W=0,Hh=0,dpr=1;
// called at the start of every frame as well: setting a canvas size clears it, so it must happen before the drawing, not after
const size=()=>{const w=bv.clientWidth,h=bv.clientHeight,d=Math.min(devicePixelRatio||1,2);if(w===W&&h===Hh&&d===dpr)return;
 W=w;Hh=h;dpr=d;cv.width=Math.round(W*dpr);cv.height=Math.round(Hh*dpr)};
const ro=new ResizeObserver(size);ro.observe(bv);
const SX=x=>(x-cam.x)*cam.s+W/2,SY=y=>(y-cam.y)*cam.s+Hh/2;
cv.addEventListener('click',e=>{if(stage!=='all')return;const r=cv.getBoundingClientRect(),wx=(e.clientX-r.left-W/2)/cam.s+cam.x;
 lead=false;setStage(wx<310?'tank':wx<460?'reg':wx<565?'valve':wx<745?'nozzle':'jet')});

// ---------- colours ----------
const STOPS=[[80,[66,52,176]],[140,[52,96,222]],[200,[150,62,196]],[250,[204,66,84]],[300,[214,142,40]]];
const TC=[];for(let i=0;i<=44;i++){const T=80+i*5;let c=STOPS[STOPS.length-1][1];
 for(let k=1;k<STOPS.length;k++)if(T<=STOPS[k][0]){const a=STOPS[k-1],b=STOPS[k],f=(T-a[0])/(b[0]-a[0]);c=a[1].map((v,j)=>Math.round(v+(b[1][j]-v)*f));break}
 TC.push(`rgb(${c[0]},${c[1]},${c[2]})`)}
const tcol=T=>TC[Math.max(0,Math.min(44,Math.round((T-80)/5)))];
const C={cav:'#0b0e14',body:'#2a303d',steel:'#4f586a',dark:'#343b49',alu:'#565f72',brass:'#a8842f',seal:'#d93a20',ink:'#b5ab9b',mut:'#867e73',air:'#1f86d9',carbon:'#1e222b'};

// ---------- drawing the hardware (world units, after the camera transform) ----------
const rr=(x,y,w,h,r)=>{cx.beginPath();cx.moveTo(x+r,y);cx.arcTo(x+w,y,x+w,y+h,r);cx.arcTo(x+w,y+h,x,y+h,r);cx.arcTo(x,y+h,x,y,r);cx.arcTo(x,y,x+w,y,r);cx.closePath()};
const box=(x,y,w,h,f)=>{cx.fillStyle=f;cx.fillRect(x,y,w,h)};
const hardware=st=>{
 const k=Math.min(1,st.Fb/52);
 // jet
 if(k>0.01){const g=cx.createLinearGradient(740,0,1010,0);g.addColorStop(0,`rgba(31,134,217,${0.5*k})`);g.addColorStop(1,'rgba(31,134,217,0)');
  cx.fillStyle=g;cx.beginPath();cx.moveTo(740,-12);cx.lineTo(1010,-36);cx.lineTo(1010,36);cx.lineTo(740,12);cx.closePath();cx.fill();
  const pe=st.Pc*EXIT.Pr/1e5,mm=Math.min(1,0.3+Math.abs(pe-1.013)*1.4);
  for(let i=0;i<6;i++){const c=757+i*33,hl=13,hh=9*(1-i*0.11);cx.fillStyle=`rgba(86,160,235,${(0.6*k*mm*(1-i/7)).toFixed(3)})`;
   cx.beginPath();cx.moveTo(c-hl,0);cx.lineTo(c,-hh);cx.lineTo(c+hl,0);cx.lineTo(c,hh);cx.closePath();cx.fill()}}
 // tank
 rr(0,-62,290,124,62);cx.fillStyle=C.carbon;cx.fill();cx.strokeStyle='#4a5263';cx.lineWidth=1.5;cx.stroke();
 rr(8,-54,274,108,54);cx.fillStyle=C.cav;cx.fill();cx.fillStyle=`rgba(31,134,217,${(0.10*st.m/Ph.mair0).toFixed(3)})`;cx.fill();
 box(282,-17,42,34,C.alu);box(280,-10,46,20,C.cav);
 // regulator body and cavities
 rr(322,-46,124,92,6);cx.fillStyle=C.body;cx.fill();
 box(322,-10,8,20,C.cav);box(328,-28,22,56,C.cav);box(350,-9,8,18,C.cav);box(358,-36,82,72,C.cav);box(440,-10,8,20,C.cav);
 // seat seal on its carrier
 box(341.8,-28,2.4,56,C.dark);rr(338,-7.5,11.5,15,3);cx.fillStyle=C.seal;cx.fill();
 // springs between the body shoulder and the piston head
 const hx=412+gap;cx.strokeStyle=C.ink;cx.lineWidth=2;cx.lineJoin='round';
 for(const sy of[-1,1]){cx.beginPath();const n=10;for(let i=0;i<=n;i++){const px=359+(hx-359)*i/n,py=sy*(22+(i%2?7:-7));i?cx.lineTo(px,py):cx.moveTo(px,py)}cx.stroke()}
 // hollow piston: stem walls and head, bore left open
 for(const sy of[-1,1]){cx.fillStyle=C.alu;cx.fillRect(350+gap,sy>0?4.5:-9,62,4.5);cx.fillRect(hx,sy>0?4.5:-35,12,30.5);
  cx.fillStyle='#15171c';cx.beginPath();cx.arc(hx+6,sy*35,2.2,0,6.3);cx.fill()}
 // lines, valve body
 box(446,-15,32,30,C.steel);box(446,-10,32,20,C.cav);
 rr(478,-36,68,72,6);cx.fillStyle=C.body;cx.fill();box(478,-10,68,20,C.cav);
 box(546,-15,54,30,C.steel);box(546,-10,54,20,C.cav);
 // ball with its bore, stem and servo
 cx.fillStyle=C.brass;cx.beginPath();cx.arc(512,0,27,0,6.3);cx.fill();
 cx.save();cx.translate(512,0);cx.rotate((1-st.valve)*Math.PI/2);box(-27.5,-9,55,18,C.cav);cx.restore();
 box(509.5,-48,5,21,C.steel);rr(490,-76,44,28,3);cx.fillStyle='#15171c';cx.fill();cx.strokeStyle=C.dark;cx.lineWidth=1.2;cx.stroke();
 cx.save();cx.translate(512,-62);cx.rotate(-0.8+1.6*st.valve);box(-2,-12,4,24,C.alu);cx.restore();
 cx.fillStyle=C.alu;cx.beginPath();cx.arc(512,-62,4,0,6.3);cx.fill();
 // nozzle
 box(600,-26,140,52,C.alu);cx.fillStyle=C.cav;cx.beginPath();cx.moveTo(599,-10);
 for(let x=600;x<=740;x+=5)cx.lineTo(x,-hAt(x));for(let x=740;x>=600;x-=5)cx.lineTo(x,hAt(x));cx.lineTo(599,10);cx.closePath();cx.fill();
 // thrust arrow: the push on the hardware, opposite to the jet
 if(k>0.02&&(stage==='all'||stage==='jet')){const L=85*k,x0=stage==='jet'?842:736;cx.strokeStyle=C.air;cx.fillStyle=C.air;cx.lineWidth=4;
  cx.beginPath();cx.moveTo(x0,-40);cx.lineTo(x0-L+8,-40);cx.stroke();cx.beginPath();cx.moveTo(x0-L,-40);cx.lineTo(x0-L+12,-47);cx.lineTo(x0-L+12,-33);cx.closePath();cx.fill()}
};

const f0=v=>v.toFixed(0),f1=v=>v.toFixed(1);
// ---------- in flight: the open plain behind the drone (screen space) ----------
// A side-on chase view. The ground is a 5 m grid in perspective; posts stand every 50 m and signs every 100 m, as in the flight sim.
const STK=[];for(let i=0;i<70;i++)STK.push([Math.random(),Math.random(),0.3+0.7*Math.random()]);
const plain=(v,sdt)=>{const hz=Hh*0.6,G=Hh-hz,vx=W*0.5,z0=4,kb=Math.max(40,W/14);
 let g=cx.createLinearGradient(0,0,0,hz);g.addColorStop(0,'#05060a');g.addColorStop(1,'#0e1526');cx.fillStyle=g;cx.fillRect(0,0,W,hz);
 g=cx.createLinearGradient(0,hz,0,Hh);g.addColorStop(0,'#111829');g.addColorStop(1,'#07080d');cx.fillStyle=g;cx.fillRect(0,hz,W,G);
 cx.lineWidth=1;
 for(let k=0;k<14;k++){const y=hz+G*z0/(z0+5*k);cx.strokeStyle=`rgba(74,92,140,${(0.55*(1-k/14)).toFixed(2)})`;cx.beginPath();cx.moveTo(0,y);cx.lineTo(W,y);cx.stroke()}
 const ph=goff%5;
 for(let j=-31;j<=31;j++){const d=j*5+ph,a=0.5*(1-Math.abs(d)/160);if(a<=0)continue;const xb=vx+d*kb;
  cx.strokeStyle=`rgba(74,92,140,${a.toFixed(2)})`;cx.beginPath();cx.moveTo(vx+(xb-vx)*0.07,hz+G*0.07);cx.lineTo(xb,Hh);cx.stroke()}
 // posts every 50 m, 26 m away
 let sp=z0/26,by=hz+G*sp,km=kb*sp;cx.fillStyle='#b83a22';
 for(let m=-6;m<=6;m++){const gp=(Math.floor(goff/50)+m)*50+25,x=vx-(gp-goff)*km;if(x<-4||x>W+4)continue;cx.fillRect(x-1.5,by-3.2*km,3,3.2*km)}
 // distance signs every 100 m, 40 m away
 sp=z0/40;by=hz+G*sp;km=kb*sp;cx.font='600 13px Jost,system-ui,sans-serif';cx.textBaseline='middle';
 for(let m=-4;m<=4;m++){const gp=(Math.floor(goff/100)+m)*100,x=vx-(gp-goff)*km;if(gp<=0||x<-60||x>W+60)continue;
  const t=gp+' m',tw=cx.measureText(t).width+14;cx.fillStyle='#3d4352';cx.fillRect(x-0.75,by-22,1.5,22);
  cx.fillStyle='#070608e6';cx.fillRect(x-tw/2,by-44,tw,22);cx.fillStyle='#a67c33';cx.fillRect(x-tw/2,by-44,tw,2);cx.fillText(t,x-tw/2+7,by-32)}
 // air rushing past
 if(!reduce){cx.lineWidth=1.2;for(const q of STK){const pps=v*kb*0.35*q[2];q[0]+=pps*sdt/W;if(q[0]>1.15){q[0]-=1.3;q[1]=Math.random()}
  const L=Math.max(3,Math.min(170,pps*speed*0.07)),x=q[0]*W,y=q[1]*Hh;cx.strokeStyle=`rgba(63,134,208,${(0.55*q[2]).toFixed(2)})`;cx.beginPath();cx.moveTo(x,y);cx.lineTo(x-L,y);cx.stroke()}}};

// ---------- in flight: the outside of the drone, drawn over the cutaway (world units) ----------
const bodyPath=()=>{cx.beginPath();cx.moveTo(-190,0);cx.bezierCurveTo(-172,-54,-92,-86,-10,-86);cx.lineTo(520,-86);cx.bezierCurveTo(604,-86,662,-50,712,-30);
 cx.lineTo(712,30);cx.bezierCurveTo(662,50,604,86,520,86);cx.lineTo(-10,86);cx.bezierCurveTo(-92,86,-172,54,-190,0);cx.closePath()};
const exterior=(st,a)=>{const k=Math.min(1,st.Fb/52);cx.globalAlpha=a;
 // long plume behind the tail
 if(k>0.01){const g=cx.createLinearGradient(740,0,1750,0);g.addColorStop(0,`rgba(47,143,230,${(0.6*k).toFixed(3)})`);g.addColorStop(1,'rgba(47,143,230,0)');
  cx.fillStyle=g;cx.beginPath();cx.moveTo(740,-13);cx.lineTo(1750,-96);cx.lineTo(1750,96);cx.lineTo(740,13);cx.closePath();cx.fill()}
 // tail legs with their feet
 cx.lineCap='round';cx.strokeStyle='#1c212b';cx.lineWidth=9;
 for(const q of[-1,1]){cx.beginPath();cx.moveTo(585,q*52);cx.lineTo(800,q*118);cx.stroke()}
 cx.fillStyle='#b83a22';for(const q of[-1,1]){cx.beginPath();cx.arc(803,q*119,11,0,6.3);cx.fill()}
 // motor arms, motors and spinning props at the front
 for(const q of[-1,1]){cx.strokeStyle='#1c212b';cx.lineWidth=13;cx.beginPath();cx.moveTo(88,q*70);cx.lineTo(88,q*170);cx.stroke();
  box(60,q*170-17,58,34,'#2a303d');box(40,q*170-5,22,10,'#4f586a');
  cx.fillStyle='rgba(111,134,184,0.15)';cx.strokeStyle='rgba(111,134,184,0.4)';cx.lineWidth=1.5;cx.beginPath();cx.ellipse(34,q*170,11,150,0,0,6.3);cx.fill();cx.stroke();
  const bl=150*Math.abs(Math.cos(spin+q));cx.strokeStyle='#0c0e14';cx.lineWidth=6;cx.beginPath();cx.moveTo(34,q*170-bl);cx.lineTo(34,q*170+bl);cx.stroke()}
 cx.lineCap='butt';
 // body shell
 const g=cx.createLinearGradient(0,-86,0,86);g.addColorStop(0,'#3d4f78');g.addColorStop(0.45,'#2a3757');g.addColorStop(1,'#151c2e');
 bodyPath();cx.fillStyle=g;cx.fill();cx.strokeStyle='#52648f';cx.lineWidth=2;cx.stroke();
 cx.save();bodyPath();cx.clip();box(-74,-90,10,180,'#a82a1e');box(548,-90,10,180,'#a82a1e');cx.restore();
 box(236,-4,190,8,'#0e1220');box(236,-4,190,1.6,'#52648f');
 cx.fillStyle='#07080c';cx.strokeStyle='#a67c33';cx.lineWidth=2.5;cx.beginPath();cx.arc(-176,0,9,0,6.3);cx.fill();cx.stroke();
 cx.globalAlpha=1};
// speed readout in the corner of the in-flight view
const hud=(st,v,a,flm)=>{cx.globalAlpha=a;const big=W<640?38:Math.round(Math.max(54,Math.min(80,Hh*0.105))),sm=Math.max(14,Math.round(big*0.26)),y=18+big*0.8;cx.textBaseline='alphabetic';cx.fillStyle=C.ink;
 cx.font=`600 ${big}px "Bodoni Moda",Didot,Georgia,serif`;const t=f0(v*3.6);cx.fillText(t,16,y);const w=cx.measureText(t).width;
 cx.font=`500 ${Math.round(big*0.36)}px Jost,system-ui,sans-serif`;cx.fillStyle=C.mut;cx.fillText('km/h',16+w+7,y);
 const dv=(v-V0)*3.6;cx.font=`600 ${sm}px Jost,system-ui,sans-serif`;cx.fillStyle=C.air;
 cx.fillText(tD<=0||intro>=0?'Cruising on its props':(dv>=0?'+':'')+f0(dv)+' km/h from the boost',16,y+sm*1.6);
 if(flm&&st.Fb>1){cx.fillStyle=C.mut;cx.fillText('Thrust '+f0(st.Fb)+' N',16,y+sm*3)}cx.globalAlpha=1;
 if(!flm&&st.Fb>1)pill(736,-30,'Thrust '+f0(st.Fb)+' N',0,-34,C.air)};

// ---------- labels (screen space) ----------
const pill=(wx,wy,text,dx,dy,col)=>{const ax=SX(wx),ay=SY(wy);cx.font='600 13px Jost,system-ui,sans-serif';const tw=cx.measureText(text).width+12;
 let lx=Math.max(6,Math.min(W-tw-6,ax+dx-tw/2)),ly=Math.max(6,Math.min(Hh-28,ay+dy-11));
 if(dx||dy){cx.strokeStyle='#b5ab9b80';cx.lineWidth=1;cx.beginPath();cx.moveTo(ax,ay);cx.lineTo(lx+tw/2,ly+11);cx.stroke();cx.fillStyle='#b5ab9b';cx.beginPath();cx.arc(ax,ay,2.5,0,6.3);cx.fill()}
 cx.fillStyle='#070608e6';rr(lx,ly,tw,22,3);cx.fill();cx.fillStyle=col||C.ink;cx.textBaseline='middle';cx.fillText(text,lx+6,ly+11.5)};
const labels=st=>{const bar=st.Pt/1e5,pc=st.Pc/1e5,tC=st.Tt-273.15,small=W<640;
 const pe=pc*EXIT.Pr,ps=pc*0.528,us=Math.sqrt(ga*Rg*st.Tt/1.2),te=st.Tt*EXIT.Tr-273.15,on=st.md>0;
 if(stage==='all'){
  pill(145,-62,small?'1':'1 Tank · '+f0(bar)+' bar',0,-18);pill(384,-46,small?'2':'2 Regulator · '+f0(pc)+' bar out',0,-18);
  pill(512,-76,small?'3':'3 Valve · '+(st.valve>=1?'open':st.valve>0?'opening':'closed'),0,-18);
  pill(670,26,small?'4':'4 Nozzle',0,22);pill(880,-36,small?'5':'5 Jet · '+f0(st.ve)+' m/s',0,-18);
  if(st.Fb>1&&!small)pill(694,-52,'Thrust '+f0(st.Fb)+' N',0,-14,C.air)}
 else if(stage==='tank'){
  pill(150,0,f0(bar)+' bar · '+f0(tC)+' °C · '+f0(st.m*1000)+' g of air',0,0,C.air);
  pill(60,-58,'Carbon-wrapped bottle, 0.8 L',20,-22);pill(284,0,'Out to the regulator',-10,44)}
 else if(stage==='reg'){
  pill(343,0,'Seat seal',-14,-52);if(!small)pill(336,20,'Tank side · '+f0(bar)+' bar',-10,40);
  pill(380,-7,'Hollow piston',0,-58);pill(385,24,small?'Springs push it open':'Spring stack pushes it open',6,44);
  pill(436,-22,small?f0(pc)+' bar pushes it shut':'Outlet side · '+f0(pc)+' bar pushes it shut',-10,-50);
  pill(350+gap/2,0,gap<0.15?'Gap closed':'Gap '+f0(gap/7*100)+'% open',small?-30:0,74,C.air)}
 else if(stage==='valve'){
  pill(512,0,st.valve>=1?'Hole lined up: open':st.valve>0?'Turning':'Hole sideways: closed',0,58,C.air);
  pill(512,-62,'Servo, a quarter turn in 0.1 s',0,-34);pill(486,0,f0(pc)+' bar'+(on?'':' waiting'),-30,36);pill(512,-22,'Brass ball',50,-16)}
 else if(stage==='nozzle'){
  pill(620,-8,'Converging: speeds up',-6,-44);pill(648,0,'Throat · Mach 1 · '+f0(ps)+' bar'+(on?' · '+f0(us)+' m/s':''),0,48,C.air);
  pill(700,-9,'Diverging: supersonic, still speeding up',0,-50);
  pill(738,6,'Exit · Mach '+f1(EXIT.M)+' · '+f1(pe)+' bar · '+f0(te)+' °C',-40,74)}
 else if(stage==='jet'){
  pill(800,0,'Shock diamonds',0,-56);pill(900,10,on?'Jet · '+f0(st.ve)+' m/s · '+f0(te)+' °C':'No flow',0,52);
  if(st.Fb>1)pill(800,-52,'Thrust on the drone '+f0(st.Fb)+' N',0,-14,C.air)}
 if(stage==='flight')return;
 // temperature key
 const kx=10,ky=Hh-22,kw=Math.min(150,W*0.3);const g=cx.createLinearGradient(kx,0,kx+kw,0);TC.forEach((c,i)=>g.addColorStop(1-i/44,c));
 cx.fillStyle='#070608cc';cx.fillRect(kx-4,ky-16,kw+8,34);cx.fillStyle=g;cx.fillRect(kx,ky,kw,6);
 cx.fillStyle=C.mut;cx.font='12px Jost,system-ui,sans-serif';cx.textBaseline='alphabetic';cx.fillText('20 °C',kx,ky-4);const tt='-190 °C';cx.fillText(tt,kx+kw-cx.measureText(tt).width,ky-4)};

// ---------- small time charts ----------
const charts=[[el('g1'),[['Pt',1e-5,C.air],['Pc',1e-5,C.ink]],0,320,[0,100,200,300]],[el('g2'),[['Fb',1,C.air]],0,60,[0,20,40,60]],[el('g3'),[['Tt',1,'#c9781e',-273.15]],-180,40,[-150,-100,-50,0]]];
const drawCharts=()=>{for(const[c,series,y0,y1,ticks]of charts){const w=c.clientWidth,h=c.clientHeight;if(!w)continue;
 if(c.width!==Math.round(w*dpr)||c.height!==Math.round(h*dpr)){c.width=Math.round(w*dpr);c.height=Math.round(h*dpr)}
 const g=c.getContext('2d');g.setTransform(dpr,0,0,dpr,0,0);g.clearRect(0,0,w,h);g.font='12px Jost,system-ui,sans-serif';
 const L=34,B=18,T=6,R=8,X=t=>L+(w-L-R)*Math.max(0,t)/TEND,Y=v=>T+(h-T-B)*(1-(v-y0)/(y1-y0));
 g.strokeStyle='#231e29';g.fillStyle='#867e73';g.lineWidth=1;
 for(const v of ticks){g.beginPath();g.moveTo(L,Y(v));g.lineTo(w-R,Y(v));g.stroke();g.fillText(v,4,Y(v)+4)}
 for(let t=0;t<=TEND;t+=1)g.fillText(t+' s',X(t)-6,h-4);
 for(const[key,mul,col,off]of series){g.strokeStyle=col;g.lineWidth=2;g.beginPath();let st=false;
  for(let i=0;i<H.length;i+=2){const p=H[i];if(p.t<0)continue;const y=Y(p[key]*mul+(off||0));st?g.lineTo(X(p.t),y):g.moveTo(X(p.t),y);st=true}g.stroke()}
 g.strokeStyle='#b5ab9bb0';g.lineWidth=1.5;g.beginPath();g.moveTo(X(tD),T);g.lineTo(X(tD),h-B);g.stroke()}};

// ---------- readouts under the animation ----------
const text=(id,v)=>{const e=el(id);if(e.textContent!==v)e.textContent=v};
const readouts=st=>{const bar=st.Pt/1e5,pc=st.Pc/1e5,on=st.md>0;
 text('d1',f0(bar)+' bar');text('d2',f0(st.m*1000)+' g');text('d2b',f0(st.Tt-273.15)+' °C');text('d3',f0(pc)+' bar');
 text('d4',f0(st.md*1000)+' g/s');text('d5',f0(st.ve)+' m/s');text('d6',f1(st.Fb)+' N');text('d6b',f0(st.imp)+' N·s so far');
 [...el('bstg').children].forEach((d,i)=>d.classList.toggle('on',i>2&&on));
 text('c-tt',f0(st.Tt-273.15)+' °C');text('c-gap',gap<0.15?'closed':f0(gap/7*100)+'% open');
 text('c-md',f0((on?st.md:MD0)*1000)+' g/s');text('c-p0',f0(pc));text('c-pe',f1(pc*EXIT.Pr));text('c-te',f0(st.Tt*EXIT.Tr-273.15)+' °C');
 text('c-f',(st.md).toFixed(3)+' kg/s × '+f0(st.ve)+' m/s = '+f0(st.Fb)+' N');
 const vf=vAt(tD),dvf=(vf-V0)*3.6;text('c-v',f0(vf*3.6)+' km/h');text('c-dv',(dvf>=0?'+':'')+f0(dvf)+' km/h')};

// ---------- one frame ----------
let last=performance.now(),frame=0;
const loop=now=>{requestAnimationFrame(loop);
 const wdt=Math.min(0.05,(now-last)/1000);last=now;
 if(window.DART_TAB!=='booster')return;size();if(!W)return;
 // the cutaway runs in slow motion so the air can be followed; the flight runs in real time
 speed=intro>=0?(intro<TCUT?0.2:0):stage==='flight'?1:0.2;
 if(playing){const lv=clipLive();
  if(intro>=0){intro+=wdt;if(lv){const e=clip.currentTime-intro;if(Math.abs(e)<0.25)intro+=e*Math.min(1,wdt*6)}
   if(intro<TCUT)tD=Math.min(TEND,tD+wdt*speed);else if(tD!==-DT){tD=-DT;fill()}
   if(intro>=TIGN){tD=intro-TIGN;intro=-1}}
  else{tD+=wdt*speed;if(lv&&TIGN+tD<clip.duration-0.1){const e=clip.currentTime-TIGN-tD;if(Math.abs(e)<0.25)tD=Math.max(0,tD+e*Math.min(1,wdt*6))}
   if(lead&&stage!=='flight'&&tD>=TLEAD){lead=false;setStage('flight');if(clipOK)intro=0}
   if(tD>=TEND){tD=TEND;playing=false;lead=false;setBtn()}}}
 const st=at(tD),dts=playing?wdt*speed:0;
 // regulator opening and flow factor
 const gT=st.md>0?7*st.valve*Math.min(1,40e5/st.Pt):0;gap+=(gT-gap)*Math.min(1,wdt*10);
 flow+=((st.md>0?st.valve:0)-flow)*Math.min(1,wdt*12);
 // tank: keep the dot count in step with the air mass
 const target=Math.round(N0*st.m/Ph.mair0);let spawn=0;
 if(nT>target){let need=nT-target;
  for(let i=nT-1;i>=0&&need>0;i--){const dx=tx[i]-282,dy=ty[i];if(dx*dx+dy*dy<200){nT--;tx[i]=tx[nT];ty[i]=ty[nT];tvx[i]=tvx[nT];tvy[i]=tvy[nT];need--;spawn++}}
  while(need>0&&nT>0){const i=(Math.random()*nT)|0;nT--;tx[i]=tx[nT];ty[i]=ty[nT];tvx[i]=tvx[nT];tvy[i]=tvy[nT];need--;spawn++}}
 else while(nT<target)addTank();
 for(let i=Math.min(spawn,40);i>0;i--)addFlow(282+Math.random()*3,Math.random()*2-1);
 // tank dots: thermal jiggle plus a drift toward the outlet while air is leaving
 const nu=Math.max(nT,1)/ATANK,F=N0*st.md/Ph.mair0,vth=(reduce?4:22)*Math.sqrt(st.Tt/293)*wdt;
 for(let i=0;i<nT;i++){let x=tx[i]+tvx[i]*vth,y=ty[i]+tvy[i]*vth;
  if(dts>0&&F>0){const dx=282-x,dy=-y,r=Math.max(12,Math.hypot(dx,dy)),v=0.35*Math.min(600,F/(nu*Math.PI*r))*dts/r;x+=dx*v;y+=dy*v}
  if(!inTank(x,y)){const a=Math.random()*6.283;tvx[i]=Math.cos(a);tvy[i]=Math.sin(a);x=tx[i];y=ty[i]}
  tx[i]=x;ty[i]=y}
 // flow dots
 const base=ULP*Math.sqrt(st.Tt/293)*flow,relE=EXIT.vr/VR0,closed=st.valve<0.5;
 for(let i=nF-1;i>=0;i--){let x=fx[i],u;
  if(x<351)u=F>0?Math.min(3000,F/(nu*2*(hAt(x)-hinAt(x)))):0;
  else if(x<600)u=base*10/hAt(x);
  else if(x<=740)u=base*nz(x).vr/VR0;
  else u=Math.max(400,base*relE*(1-0.4*Math.min(1,(x-740)/260)));
  x+=u*dts;if(closed&&fx[i]<=486&&x>486)x=486-Math.random();
  if(!reduce)fe[i]=Math.max(-1,Math.min(1,fe[i]+(Math.random()-.5)*0.5*wdt*8));
  if(x>1060){nF--;fx[i]=fx[nF];fe[i]=fe[nF]}else fx[i]=x}

 // camera
 // the camera eases in log scale; it moves slower on the way out of the drone and back in
 const inF=stage==='flight';fly+=((inF?1:0)-fly)*(reduce?1:Math.min(1,wdt*2.6));if(fly<0.002&&!inF)fly=0;
 const V=inF&&clipOK?VFILM:VIEWS[stage],ts=Math.min(W/V[2],Hh/V[3]),kc=reduce?1:Math.min(1,wdt*(inF||fly>0.05?2.6:5));
 cam.x+=(V[0]-cam.x)*kc;cam.y+=(V[1]-cam.y)*kc;cam.s*=Math.pow(ts/cam.s,kc);
 const vF=vAt(tD),sdt=wdt*speed*(reduce?0.15:1),fa=fly*fly*(3-2*fly);
 if(fly>0){goff+=vF*sdt;spin+=wdt*(reduce?3:34)}
 // draw
 cx.setTransform(dpr,0,0,dpr,0,0);cx.fillStyle='#0a0d13';cx.fillRect(0,0,W,Hh);
 const flm=fa>0&&clipOK;syncClip(flm,fa);
 if(fa>0&&!flm){cx.globalAlpha=fa;plain(vF,sdt);cx.globalAlpha=1}
 cx.setTransform(dpr*cam.s,0,0,dpr*cam.s,dpr*(W/2-cam.x*cam.s),dpr*(Hh/2-cam.y*cam.s));
 hardware(st);
 cx.setTransform(dpr,0,0,dpr,0,0);
 const ps=Math.max(1.3,Math.min(4,0.9+0.55*cam.s)),hp=ps/2;
 cx.fillStyle=tcol(st.Tt);
 for(let i=0;i<nT;i++){const sx=SX(tx[i]);if(sx<-4||sx>W+4)continue;cx.fillRect(sx-hp,SY(ty[i])-hp,ps,ps)}
 let lastC='';const Te=st.Tt*EXIT.Tr,fdt=dts;
 for(let i=0;i<nF;i++){const x=fx[i],sx=SX(x);if(sx<-90||sx>W+90)continue;
  if(x>486&&x<538&&st.valve<0.6)continue;
  const h=hAt(x),hi=hinAt(x),e=fe[i],y=(e<0?-1:1)*(hi+Math.abs(e)*(h-hi));
  let T=st.Tt,u=0,al=1;
  if(x>=600&&x<=740){const n=nz(x);T=st.Tt*n.Tr;u=base*n.vr/VR0}else if(x>740){T=Te;u=base*relE;al=Math.max(0,1-(x-740)/300)}else if(x>=351)u=base*10/h;
  const c=tcol(T);if(c!==lastC){cx.fillStyle=c;lastC=c}
  if(al<1)cx.globalAlpha=al;
  const len=Math.min(70,u*fdt*cam.s);
  if(len>ps*1.5)cx.fillRect(sx-len,SY(y)-hp,len,ps);else cx.fillRect(sx-hp,SY(y)-hp,ps,ps);
  if(al<1)cx.globalAlpha=1}
 if(flm)film(fa);
 else if(fa>0){cx.setTransform(dpr*cam.s,0,0,dpr*cam.s,dpr*(W/2-cam.x*cam.s),dpr*(Hh/2-cam.y*cam.s));exterior(st,0.9*fa);cx.setTransform(dpr,0,0,dpr,0,0)}
 labels(st);
 // the readout waits until the film shows the drone
 const ha=flm?Math.max(0,Math.min(1,(filmT()-TSEEN)/0.8)):1;
 if(inF&&fly>0.5&&ha>0)hud(st,vF,(fly-0.5)*2*ha,flm);
 if(frame++%3===0){readouts(st);drawCharts()}
};
setStage('all');fill();setBtn();
window.addEventListener('dart-tab',()=>{size();last=performance.now();loadClip();if(window.DART_TAB!=='booster'&&clipOK)clip.pause()});loadClip();
document.addEventListener('visibilitychange',()=>{if(document.hidden&&clipOK)clip.pause()});
requestAnimationFrame(loop);
}
