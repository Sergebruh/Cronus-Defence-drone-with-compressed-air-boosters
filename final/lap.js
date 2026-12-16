// Race course: the course geometry and a lap simulation that uses the airframe, prop, battery and air-system numbers of the
// flight model (DartPhys). The airframe is a point mass on the course line. At every step it needs a force across the line to
// follow the curve against gravity; the wing gives what it can (lift coefficient up to the flight model's 0.5), and the rest
// comes from tilting the thrust axis off the line, which costs forward thrust and adds broadside drag. Ahead of each corner it
// brakes by turning broadside to the air, as hard as the load limit allows. The booster fires once, at a chosen distance.
(function(root){
const Ph=root.DartPhys||require('./phys.js'),P=Ph.P,g=9.81,PI=Math.PI;
const NMAX=6;
const clamp=(v,a,b)=>v<a?a:v>b?b:v;                       // load limit in g (estimate: tank mounts and battery strap)

// ---------- course ----------
// control points in metres: x east, y up, z south. A closed centripetal Catmull-Rom curve through them, resampled every metre
// along its length and smoothed, so curvature changes gradually like a flown line.
const PTS=[[0,35,152],[-120,31,147],[-220,27,138],[-286,25,104],[-306,24,62],[-284,24,18],[-220,24,0],[-60,24,0],[120,24,0],[250,24,0],
 [300,25,8],[326,26,34],[322,27,64],[296,28,80],[256,29,78],[214,30,64],[176,33,78],[156,36,114],[128,38,146],[84,38,160],[40,37,158]];
function catmull(pts,per){const n=pts.length,out=[];
 for(let i=0;i<n;i++){const p0=pts[(i-1+n)%n],p1=pts[i],p2=pts[(i+1)%n],p3=pts[(i+2)%n];
  const d=(a,b)=>Math.pow(Math.hypot(b[0]-a[0],b[1]-a[1],b[2]-a[2]),0.5)||1e-6;
  const t0=0,t1=t0+d(p0,p1),t2=t1+d(p1,p2),t3=t2+d(p2,p3);
  for(let k=0;k<per;k++){const t=t1+(t2-t1)*k/per,q=[0,0,0];
   for(let c=0;c<3;c++){const A1=(t1-t)/(t1-t0)*p0[c]+(t-t0)/(t1-t0)*p1[c],A2=(t2-t)/(t2-t1)*p1[c]+(t-t1)/(t2-t1)*p2[c],A3=(t3-t)/(t3-t2)*p2[c]+(t-t2)/(t3-t2)*p3[c];
    const B1=(t2-t)/(t2-t0)*A1+(t-t0)/(t2-t0)*A2,B2=(t3-t)/(t3-t1)*A2+(t-t1)/(t3-t1)*A3;q[c]=(t2-t)/(t2-t1)*B1+(t-t1)/(t2-t1)*B2}
   out.push(q)}}
 return out}
function course(pts,o){o=o||{};const raw=catmull(pts||PTS,400),m=raw.length;
 // arc length of the dense curve, then points every ds metres
 const cum=new Float64Array(m+1);for(let i=0;i<m;i++){const a=raw[i],b=raw[(i+1)%m];cum[i+1]=cum[i]+Math.hypot(b[0]-a[0],b[1]-a[1],b[2]-a[2])}
 const L0=cum[m],n=Math.round(L0),ds=L0/n;let X=new Float64Array(n),Y=new Float64Array(n),Z=new Float64Array(n);
 for(let i=0,j=0;i<n;i++){const s=i*ds;while(cum[j+1]<s)j++;const f=(s-cum[j])/(cum[j+1]-cum[j]),a=raw[j],b=raw[(j+1)%m];
  X[i]=a[0]+(b[0]-a[0])*f;Y[i]=a[1]+(b[1]-a[1])*f;Z[i]=a[2]+(b[2]-a[2])*f}
 // Gaussian smoothing round the loop
 const sm=(A,sig)=>{const r=Math.ceil(3*sig),w=[];let sw=0;for(let k=-r;k<=r;k++){w.push(Math.exp(-k*k/(2*sig*sig)));sw+=w[w.length-1]}
  const B=new Float64Array(n);for(let i=0;i<n;i++){let s=0;for(let k=-r;k<=r;k++)s+=A[(i+k+n)%n]*w[k+r];B[i]=s/sw}return B};
 const sig=(o.smooth||12)/ds;X=sm(X,sig);Y=sm(Y,sig*2);Z=sm(Z,sig);
 // tangent and curvature vector from central differences over h points
 const tx=new Float32Array(n),ty=new Float32Array(n),tz=new Float32Array(n),kx=new Float32Array(n),ky=new Float32Array(n),kz=new Float32Array(n),kap=new Float32Array(n);
 let L=0;for(let i=0;i<n;i++){const j=(i+1)%n;L+=Math.hypot(X[j]-X[i],Y[j]-Y[i],Z[j]-Z[i])}
 const h=5;
 for(let i=0;i<n;i++){const a=(i-h+n)%n,b=(i+h)%n;let dx=X[b]-X[a],dy=Y[b]-Y[a],dz=Z[b]-Z[a];const l=Math.hypot(dx,dy,dz);tx[i]=dx/l;ty[i]=dy/l;tz[i]=dz/l}
 for(let i=0;i<n;i++){const a=(i-h+n)%n,b=(i+h)%n,l=2*h*L/n;let cx=(tx[b]-tx[a])/l,cy=(ty[b]-ty[a])/l,cz=(tz[b]-tz[a])/l;
  const d=cx*tx[i]+cy*ty[i]+cz*tz[i];cx-=d*tx[i];cy-=d*ty[i];cz-=d*tz[i];kx[i]=cx;ky[i]=cy;kz[i]=cz;kap[i]=Math.hypot(cx,cy,cz)}
 return{n,ds:L/n,L,x:Float32Array.from(X),y:Float32Array.from(Y),z:Float32Array.from(Z),tx,ty,tz,kx,ky,kz,kap}}

// ---------- airframes ----------
// kind 'air' is Cronus; 'none' and 'solid' carry ballast to the Cronus take-off mass, as in the default race on the Flight page
function airframe(kind){const m0air=P.tankKg+Ph.mair0,own=kind==='air'?m0air:kind==='solid'?P.solidCase+P.solidProp:0;
 return{kind,bal:m0air-own,m0:P.mDry+m0air}}
const massOf=(a,s)=>P.mDry+a.bal+(a.kind==='air'?P.tankKg+s.mair:a.kind==='solid'?P.solidCase+s.sprop:0);
// prop thrust with the thrust axis at alpha to the flight path (axial inflow v cos alpha), as in the flight model
const Tm=(v,al,kV,lim)=>P.T0*(P.rho/1.2)*kV*kV*Math.max(0,1-v*Math.cos(al)/(P.Vp*kV))*lim;
// force needed across the line, per unit mass: v^2 k minus the part of gravity across the line
function need(C,i,v,out){const tyi=C.ty[i],gpx=-(-g*tyi)*C.tx[i],gpy=-g-(-g*tyi)*tyi,gpz=-(-g*tyi)*C.tz[i];
 const nx=v*v*C.kx[i]-gpx,ny=v*v*C.ky[i]-gpy,nz=v*v*C.kz[i]-gpz,nn=Math.hypot(nx,ny,nz);
 if(out){out[0]=nx/nn;out[1]=ny/nn;out[2]=nz/nn}return nn}
// highest speed at which the airframe can hold the line at point i (wing at its lift limit, thrust axis broadside)
function vCorner(C,i,m){
 const ok=v=>{const N=need(C,i,v)*m,q=0.5*P.rho*v*v;return N<=NMAX*m*g&&N<=q*P.S*P.CL+Tm(v,PI/2,1,1)};
 let lo=5,hi=5;while(hi<200&&ok(hi+2))hi+=2;if(hi>=200)return 200;lo=hi;hi=hi+2;
 for(let k=0;k<12;k++){const mid=(lo+hi)/2;if(ok(mid))lo=mid;else hi=mid}return lo}
// hardest braking at point i and speed v: broadside to the air, props giving only the force across the line, capped by the load limit
function dMax(C,i,v,m){const N=need(C,i,v)*m,q=0.5*P.rho*v*v,Lx=q*P.S*P.CL,L=Math.min(N,Lx);
 const Di=L>0?L*L/(q*PI*P.AR*0.8*P.S+1e-9):0,D=q*P.CdAside+Di,cap=Math.sqrt(Math.max(0,(NMAX*m*g)**2-N*N));
 return Math.min(D,cap)/m+g*C.ty[i]}
// speed envelope: corner limits, then braking distance back from each, twice round the loop
function envelope(C,kind){const a=airframe(kind),m=a.m0,n=C.n,vc=new Float32Array(n),vb=new Float32Array(n);
 for(let i=0;i<n;i++)vc[i]=vCorner(C,i,m);vb.set(vc);
 for(let r=0;r<2;r++)for(let k=n-1;k>=0;k--){const i=k,j=(k+1)%n;const v2=vb[j]*vb[j]+2*Math.max(0.5,dMax(C,j,vb[j],m))*C.ds;vb[i]=Math.min(vc[i],Math.sqrt(v2))}
 return{vc,vb}}

// ---------- one flying lap ----------
// o: kind, fire (distance from the start gate where the booster is fired, or null), v0 (speed through the start gate),
// dt (s), trace (record every trace seconds), env (from envelope)
function run(C,o){const a=airframe(o.kind),dt=o.dt||0.002,n=C.n,ds=C.ds,E=o.env,u=[0,1,0];
 const st={mair:a.kind==='air'?Ph.mair0:0,valve:0,fired:false,imp:0,Pt:P.tankBar*1e5,Pc:0,Tt:293,md:0,ve:0,Fb:0,sprop:P.solidProp,sburn:P.solidBurn,
  soc:1,I:0,R0:P.Rpack,cap:P.capAh,lim:1};
 let s=0,v=o.v0,t=0,tr=o.trace?[]:null,nextT=0,tFire=null,peak=0,eB=0,tB=0;
 const rec=(al,mode,ld,Fb,Vb)=>{tr.push({t,s,v,al,ux:u[0],uy:u[1],uz:u[2],mode,ld,Fb,Pt:st.Pt/1e5,soc:st.soc,Vb});nextT+=o.trace};
 // the pack is already carrying the full-power current through the start gate
 for(let k=0;k<6;k++){const Vb=P.cells*4.2-st.I*st.R0,kV=Vb/P.Vref,T=Tm(v,0,kV,1),vi=-v/2+Math.sqrt(v*v/4+T/(2*P.rho*P.Aprop));st.I=(T*(v+vi)/P.etaP+P.Pidle)/Vb}
 while(s<C.L&&t<120){
  const i=Math.min(n-1,Math.floor(s/ds)),m=massOf(a,st),q=0.5*P.rho*v*v;
  // booster
  if(o.fire!=null&&!st.fired&&s>=o.fire&&(a.kind==='air'||a.kind==='solid')){st.fired=true;tFire=t}
  if(a.kind==='air')Ph.air(st,dt);
  else if(a.kind==='solid'){st.Fb=0;if(st.fired&&st.sburn>0){st.Fb=P.solidThrust;st.sprop=Math.max(0,st.sprop-P.solidProp/P.solidBurn*dt);st.sburn-=dt}}
  const Fb=st.Fb;
  // battery: open-circuit voltage less the drop at the last current
  const ocv=P.cells*Ph.ocvCell(st.soc),Rb=st.R0*(1+1.5*Math.pow(1-st.soc,4)),Vb=Math.max(1,ocv-st.I*Rb),kV=Vb/P.Vref;
  // force across the line: wing first, then the thrust axis tilts
  const N=need(C,i,v,u)*m,Lx=q*P.S*P.CL,L=Math.min(N,Lx),rem=N-L,Di=L>0?L*L/(q*PI*P.AR*0.8*P.S+1e-9):0;
  const A=al=>Tm(v,al,kV,st.lim)+Fb;
  let al=0;if(rem>0){let lo=0,hi=PI/2;if(A(hi)<=rem)al=hi;else{for(let k=0;k<14;k++){const mid=(lo+hi)/2;if(A(mid)*Math.sin(mid)<rem)lo=mid;else hi=mid}al=hi}}
  const gt=-g*C.ty[i],ca=Math.cos(al),sa=Math.sin(al);
  const Dr=al=>q*(P.CdA*Math.cos(al)**2+P.CdAside*Math.sin(al)**2)+Di;
  let acc=(A(al)*ca-Dr(al))/m+gt,mode=0,Tuse=A(al)-Fb;
  // the envelope a step ahead: if full thrust would take it past, follow the envelope instead
  const sN=s+v*dt,j=Math.min(n-1,Math.floor(sN/ds)),f=sN/ds-Math.floor(sN/ds),vbN=E.vb[j]+(E.vb[(j+1)%n]-E.vb[j])*f;
  if(v+acc*dt>vbN){const na=(vbN-v)/dt;
   if(na<0){mode=2;
    // braking: the thrust axis tilts further towards broadside and the props give only the force still needed across the line
    const res=x=>{const Tp=Tm(v,x,kV,st.lim),sx=Math.sin(x),tau=rem>0&&Tp>0?clamp((rem/Math.max(1e-6,sx)-Fb)/Tp,0,1):0;return[((tau*Tp+Fb)*Math.cos(x)-Dr(x))/m+gt,tau*Tp]};
    let lo=al,hi=PI/2;for(let k=0;k<12;k++){const mid=(lo+hi)/2;if(res(mid)[0]>na)lo=mid;else hi=mid}al=hi;Tuse=res(al)[1]}
   else{mode=1;Tuse=clamp((m*(na-gt)+Dr(al))/Math.max(0.05,ca)-Fb,0,Tuse)} // held at the envelope: throttled back
   acc=na}
  const ld=Math.hypot(acc-gt,N/m)/g;
  if(tr&&t>=nextT)rec(al,mode,ld,Fb,Vb);
  // battery drain: momentum-theory prop power over a fixed efficiency, as in the flight model
  const Vin=Math.max(0,v*Math.cos(al)),vi=-Vin/2+Math.sqrt(Vin*Vin/4+Math.max(0,Tuse)/(2*P.rho*P.Aprop));
  const Pel=Math.max(0,Tuse)*(Vin+vi)/P.etaP+P.Pidle;st.I+=(Pel/Vb-st.I)*Math.min(1,dt/0.03);st.soc=Math.max(0,st.soc-st.I*dt/3600/st.cap);
  if(Vb<P.cells*P.Vcut)st.lim=Math.max(0.15,st.lim-1.5*dt);else if(Vb>P.cells*P.Vcut+0.6)st.lim=Math.min(1,st.lim+0.2*dt);
  const v1=Math.max(1,v+acc*dt);s+=(v+v1)/2*dt;t+=dt;v=v1;if(v>peak)peak=v;if(Fb>0){eB+=Fb*dt;tB+=dt}}
 // time across the line
 const over=s-C.L,tl=t-over/Math.max(1,v);
 if(tr){tr.push({t:tl,s:C.L,v,al:0,ux:u[0],uy:u[1],uz:u[2],mode:0,ld:1,Fb:0,Pt:st.Pt/1e5,soc:st.soc,Vb:0})}
 return{lap:tl,vEnd:v,peak,tFire,imp:eB,burn:tB,trace:tr,soc:st.soc}}

// speed through the start gate: the props-only airframe's own speed at the end of its lap, so every lap is a flying lap
function flying(C,env){let v0=env.vb[0];for(let k=0;k<4;k++){v0=run(C,{kind:'none',v0,env,dt:0.004}).vEnd}return v0}

let C0=null;
const api={PTS,NMAX,course:(p,o)=>p||o?course(p,o):(C0||(C0=course())),envelope,run,flying,airframe,vCorner,cross:need};
if(typeof module!=='undefined')module.exports=api;else root.CronusLap=api;
})(this);
