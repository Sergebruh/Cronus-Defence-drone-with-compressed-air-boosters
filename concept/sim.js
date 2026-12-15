function simulate(p){
  const g=9.81,rho=1.2,R=287,ga=1.4,pa=101325;
  const Gam=Math.sqrt(ga)*Math.pow(2/(ga+1),(ga+1)/(2*(ga-1)));
  let t=0,dt=0.002,V=p.v0||0,x=0;
  // gas state
  const Vt=p.tankL/1000; let Pt=p.tankBar*1e5, Tt=293;
  let mair = Pt*Vt/(R*Tt)/1.08; // ~real-gas compressibility at 300 bar
  const mair0=mair; const n=1.25; // polytropic blowdown
  const At=Math.PI*Math.pow(p.throatMm/2000,2);
  let solidLeft=p.boost==='solid'?p.solidBurn:0, solidProp=p.boost==='solid'?p.solidProp:0;
  const out=[]; let boostOn=false, used=0, imp=0;
  const mDry=p.mDry+(p.boost==='air'?p.tankKg:0)+(p.boost==='solid'?p.solidCase:0);
  for(let i=0;t<=p.tEnd;i++){
    const m=mDry+(p.boost==='air'?mair:0)+solidProp;
    boostOn = t>=p.tBoost;
    let Fb=0;
    if(boostOn&&p.boost==='air'&&mair>0.0005){
      Pt = (mair/mair0)**n * p.tankBar*1e5; Tt=293*(mair/mair0)**(n-1);
      let Pc=Math.min(Pt,p.regBar*1e5);
      if(Pc>2*pa){
        const cstar=Math.sqrt(R*Tt)/Gam; const md=Pc*At/cstar;
        const ve=Math.sqrt(2*ga/(ga-1)*R*Tt*(1-Math.pow(pa/Pc,(ga-1)/ga)))*0.92;
        Fb=md*ve; mair-=md*dt; used+=md*dt;
      }
    }
    if(boostOn&&p.boost==='solid'&&solidLeft>0){ Fb=p.solidThrust; const md=p.solidProp/p.solidBurn; solidProp=Math.max(0,solidProp-md*dt); solidLeft-=dt; }
    imp+=Fb*dt;
    const W=m*g, q=0.5*rho*V*V;
    const L=Math.min(W,q*p.wingS*p.CL);
    const Tp=Math.max(0,p.T0*(1-V/p.Vp));
    const need=W-L; // vertical prop component needed
    let Th = Tp>need? Math.sqrt(Tp*Tp-need*need):0;
    const D=q*p.CdA + (L>0? (L*L)/(q*Math.PI*p.AR*0.8*p.wingS+1e-9):0);
    const a=(Th+Fb-D)/m;
    if(i%25===0) out.push({t,V,x,a:a/g,Fb,m,tilt:Math.atan2(Th,Math.max(need,0))*180/Math.PI});
    V=Math.max(0,V+a*dt); x+=V*dt; t+=dt;
  }
  return {out,mair0,imp,vmax:Math.max(...out.map(o=>o.V))};
}
if(typeof module!=='undefined') module.exports={simulate};
