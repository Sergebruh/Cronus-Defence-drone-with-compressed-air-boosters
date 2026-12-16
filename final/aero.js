// Cronus external flow: an analytical potential-flow model in the body frame (x from the nose toward the tail, metres).
// It superposes, on the free stream seen by the airframe:
//   - the fuselage: line sources on the axis, solved so that no flow crosses the surface (axial flow), and a
//     two-dimensional doublet in each cross-section (crossflow, slender-body theory);
//   - four actuator discs for the rotors (momentum theory): a contracting slipstream inside, a sink outside;
//   - one horseshoe vortex for the stub wing, with circulation from the lift the flight model computes.
// Streamlines are integrated through this field numerically. Nothing here is a CFD solution: there is no viscosity,
// no separation, no turbulence and no swirl. The same field colours the surface pressure and the flow section.
(function(root){
const PI=Math.PI;
// fuselage radius at station x: ogive nose to 70 mm, cylinder to 430 mm, cone to the nozzle at 540 mm
const LB=0.54,RB=0.0475;
const Rb=x=>x<=0?0:x<0.07?RB*Math.sqrt(1-Math.pow(1-x/0.07,2)):x<=0.43?RB:x<=LB?RB-(x-0.43)/0.11*0.0345:0;
const dRb=x=>(Rb(x+5e-4)-Rb(x-5e-4))/1e-3;
// Axial flow past the fuselage: line sources on the axis (von Karman's method). Their strengths are solved once, by least
// squares, so that no flow crosses the surface at 150 stations; they scale with the axial speed. The sources start at the
// focus of the nose ellipse, and the wake behind the 26 mm base is held as a cylinder of that diameter.
const NS=40,X0=0.0186,XE=new Float64Array(NS+1),SG=new Float64Array(NS);
for(let i=0;i<=NS;i++)XE[i]=X0+(LB-X0)*i/NS;
const Rw=x=>x>LB?Rb(LB):Rb(x);
(function solve(){
  const M=150,A=[],B=[];
  for(let j=0;j<M;j++){const t=(j+0.5)/M,x=0.68*(0.35*t+0.65*t*t)+2e-4*(1-t),r=Rw(x),d=x>LB?0:dRb(x),nl=Math.sqrt(1+d*d),nx=-d/nl,nr=1/nl,row=[];
    for(let i=0;i<NS;i++){const d1=Math.hypot(x-XE[i],r),d2=Math.hypot(x-XE[i+1],r);
      row.push(((1/d2-1/d1)*nx+((x-XE[i])/d1-(x-XE[i+1])/d2)/r*nr)/(4*PI))}
    A.push(row);B.push(-nx)}
  // normal equations with a little damping, then Gaussian elimination with pivoting
  const N=NS,G=[];
  for(let a=0;a<N;a++){G.push(new Float64Array(N+1));for(let b=0;b<N;b++){let s=0;for(let j=0;j<M;j++)s+=A[j][a]*A[j][b];G[a][b]=s+(a===b?1e-7:0)}
    let s=0;for(let j=0;j<M;j++)s+=A[j][a]*B[j];G[a][N]=s}
  for(let c=0;c<N;c++){let p=c;for(let r=c+1;r<N;r++)if(Math.abs(G[r][c])>Math.abs(G[p][c]))p=r;const t=G[c];G[c]=G[p];G[p]=t;
    for(let r=c+1;r<N;r++){const f=G[r][c]/G[c][c];if(f)for(let k=c;k<=N;k++)G[r][k]-=f*G[c][k]}}
  for(let r=N-1;r>=0;r--){let s=G[r][N];for(let k=r+1;k<N;k++)s-=G[r][k]*SG[k];SG[r]=s/G[r][r]}
})();
const DI=new Float64Array(NS+1);
// rotors: hubs 150 mm from the nose, 142 mm off the axis at 45 degrees, radius 88.9 mm, thrust toward the nose
const XH=0.150,RH=0.142,RR=0.0889,ROT=[];
for(let k=0;k<4;k++){const a=PI/4+k*PI/2;ROT.push([RH*Math.cos(a),RH*Math.sin(a)])}
// wing: bound vortex on the quarter-chord line, span reduced to pi/4 for an elliptic loading, legs trailing aft
const XW=0.282,BW=0.324*PI/4,XTE=6;
const sm=(a,b,x)=>{const t=x<=a?0:x>=b?1:(x-a)/(b-a);return t*t*(3-2*t)};

// state of the flow, filled from the flight state: free stream in the body frame, rotor inflow, wing circulation
const mk=()=>({Ua:0,Uy:0,Uz:0,V:0,vi:[0,0,0,0],Vax:0,G:0,rho:1.2,a:343,nu:1.5e-5});
// q: flight state (th, vax, vay, vi, L, Tp); P: physics parameters; split: thrust fraction of each rotor (sums to 1)
function fromFlight(st,q,P,split){
  const sn=Math.sin(q.th),cs=Math.cos(q.th);
  st.Ua=q.vax*sn+q.vay*cs;st.Uy=q.vax*cs-q.vay*sn;st.Uz=0;st.V=Math.hypot(st.Ua,st.Uy);
  st.rho=P.rho;st.a=P.aS;st.nu=P.mu/P.rho;st.Vax=Math.max(0,st.Ua);
  const A=PI*RR*RR;
  for(let k=0;k<4;k++){const T=Math.max(0,q.Tp*(split?split[k]:0.25));st.vi[k]=-st.Vax/2+Math.sqrt(st.Vax*st.Vax/4+T/(2*st.rho*A))}
  // lift acts across the relative wind, on the side the crossflow pushes toward
  st.G=st.V>3&&q.L>0.05?(st.Uy>=0?-1:1)*q.L/(st.rho*st.V*BW):0;
  return st}

// velocity induced by a straight vortex segment a -> b of unit circulation, with a small core
function seg(ax,ay,az,bx,by,bz,x,y,z,o){
  const r1x=x-ax,r1y=y-ay,r1z=z-az,r2x=x-bx,r2y=y-by,r2z=z-bz;
  const cx=r1y*r2z-r1z*r2y,cy=r1z*r2x-r1x*r2z,cz=r1x*r2y-r1y*r2x;
  const r0x=bx-ax,r0y=by-ay,r0z=bz-az,l0=r0x*r0x+r0y*r0y+r0z*r0z;
  const c2=cx*cx+cy*cy+cz*cz+64e-6*l0;                 // core radius 8 mm
  const n1=Math.sqrt(r1x*r1x+r1y*r1y+r1z*r1z)+1e-9,n2=Math.sqrt(r2x*r2x+r2y*r2y+r2z*r2z)+1e-9;
  const k=((r0x*r1x+r0y*r1y+r0z*r1z)/n1-(r0x*r2x+r0y*r2y+r0z*r2z)/n2)/(4*PI*c2);
  o[0]+=k*cx;o[1]+=k*cy;o[2]+=k*cz}

const tmp=[0,0,0];
// velocity of the air relative to the airframe at (x,y,z), written to o[0..2]; returns the speed
function field(st,x,y,z,o){
  let u=st.Ua,v=st.Uy,w=st.Uz;const r2=y*y+z*z;
  if(st.V>0.05){
    // fuselage, axial flow: line sources on the axis
    if(Math.abs(st.Ua)>1e-3&&x>-0.5&&x<1.2&&r2<0.25){const c=st.Ua/(4*PI),rr=r2+1e-8;let su=0,sr=0;
      for(let i=0;i<=NS;i++)DI[i]=1/Math.sqrt((x-XE[i])*(x-XE[i])+rr);
      for(let i=0;i<NS;i++){su+=SG[i]*(DI[i+1]-DI[i]);sr+=SG[i]*((x-XE[i])*DI[i]-(x-XE[i+1])*DI[i+1])}
      u+=c*su;const k=c*sr/rr;v+=k*y;w+=k*z}
    // fuselage, crossflow: doublet of the local radius
    const R=Rb(x);if(R>0){const R2=R*R,m=Math.max(r2,R2),k=R2/(m*m);v-=k*(st.Uy*(y*y-z*z)+2*y*z*st.Uz);w-=k*(2*y*z*st.Uy+st.Uz*(z*z-y*y))}
  }
  // rotors: inside the slipstream the on-axis actuator-disc velocity and the inflow that continuity needs; outside, a sink
  const s=x-XH,h=Math.sqrt(s*s+RR*RR),f=1+s/h,R2=RR*RR;
  for(let k=0;k<4;k++){const vi=st.vi[k];if(vi<0.02)continue;
    const dy=y-ROT[k][0],dz=z-ROT[k][1],q2=dy*dy+dz*dz,q=Math.sqrt(q2)+1e-9;
    const ua=vi*f,Rt=Math.min(3*RR,RR*Math.sqrt((st.Vax+vi)/(st.Vax+ua+1e-6)));
    const wo=sm(0.88*Rt,1.08*Rt,q),wi=1-wo;
    const d2=s*s+q2+0.04*R2,ko=-vi*R2/2/(d2*Math.sqrt(d2));
    const vr=wi*(-(q/2)*vi*R2/(h*h*h))+wo*ko*q;
    u+=wi*ua+wo*ko*s;v+=vr*dy/q;w+=vr*dz/q}
  // wing: bound vortex and two trailing legs
  if(st.G!==0){tmp[0]=tmp[1]=tmp[2]=0;const b=BW/2;
    seg(XW,0,-b,XW,0,b,x,y,z,tmp);seg(XW,0,b,XTE,0,b,x,y,z,tmp);seg(XTE,0,-b,XW,0,-b,x,y,z,tmp);
    u+=st.G*tmp[0];v+=st.G*tmp[1];w+=st.G*tmp[2]}
  o[0]=u;o[1]=v;o[2]=w;return Math.sqrt(u*u+v*v+w*w)}

const va=[0,0,0],vb=[0,0,0];
// one streamline from (x,y,z): arc-length steps ds with the midpoint rule, forward (dir 1) or upstream (dir -1).
// Writes positions to P (3 per point), speeds to S and travel time between points to T; returns the number of points.
// A point that the discretised body lets through is put back on the surface.
function trace(st,x,y,z,n,ds,dir,P,S,T){
  let c=0;
  for(let i=0;i<n;i++){
    const sp=field(st,x,y,z,va);P[c*3]=x;P[c*3+1]=y;P[c*3+2]=z;S[c]=sp;T[c]=sp>1e-3?ds/sp:1e3;c++;
    if(sp<0.25)break;
    const k=dir*ds/2/sp,mx=x+va[0]*k,my=y+va[1]*k,mz=z+va[2]*k;
    const s2=field(st,mx,my,mz,vb);if(s2<0.25)break;
    const k2=dir*ds/s2;x+=vb[0]*k2;y+=vb[1]*k2;z+=vb[2]*k2;
    const R=Rb(x);if(R>0){const r=Math.hypot(y,z);if(r<R*1.03){const g=R*1.03/(r+1e-9);y*=g;z*=g}}
    if(x<-0.6||x>1.5||y*y+z*z>0.5)break}
  return c}

// pressure coefficient on the fuselage at station x and angle phi (from +y toward +z): Bernoulli on the tangential
// velocity, with the Prandtl-Glauert factor for compressibility. Valid outside the rotor slipstreams.
function cp(st,x,phi){
  if(st.V<1)return 0;
  const R=Rb(x),c=Math.cos(phi),s=Math.sin(phi),r=R*1.002+2e-4;
  field(st,x,r*c,r*s,va);
  const dR=dRb(x),nl=Math.sqrt(1+dR*dR),nx=-dR/nl,ny=c/nl,nz=s/nl,vn=va[0]*nx+va[1]*ny+va[2]*nz;
  const vt2=va[0]*va[0]+va[1]*va[1]+va[2]*va[2]-vn*vn,M=Math.min(0.7,st.V/st.a);
  return Math.max(-3,Math.min(1,(1-vt2/(st.V*st.V))/Math.sqrt(1-M*M)))}

const api={LB,RB,XH,RH,RR,ROT,XW,BW,Rb,dRb,SG,mk,fromFlight,field,trace,cp};
if(typeof module!=='undefined')module.exports=api;else root.CronusAero=api;
})(this);
