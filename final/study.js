// Parameter studies: headless flights of the same flight model, for the sweep and the Monte Carlo study on the Model page.
// Loaded as a Web Worker (it then loads the air tables, the OpenFOAM table and the flight model itself), or as a plain
// script when the browser does not allow workers, in which case the page runs the same function in short slices.
// Scenario of every case: lift-off, climb and cruise on the props, both boosters opened together at 10 s at the case's
// intensity and held until empty, run to 16 s, which is after the peak. 2 ms steps (the peak moves under 0.01 % against 1 ms).
(function(root){
  const inWorker=typeof importScripts==='function'&&typeof window==='undefined'&&!root.__studyLib;
  if(inWorker)importScripts('airprops.js','cfd.js','phys.js');
  const Ph=root.DartPhys,P=Ph.P;
  const T_FIRE=10,T_END=16,DT=0.002;
  let SNAP=null;
  // the page's settings (atmosphere, fuselage drag source) become the baseline every case starts from
  function base(b){if(SNAP)Object.assign(P,SNAP);Ph.set(b||{});SNAP=Object.assign({},P)}
  // one case: overrides of model parameters (set) and the booster intensity k (0.1 to 1)
  function run(c){Object.assign(P,SNAP);Ph.set(c.set||{});
    const s=Ph.init({kind:'air'}),k=c.k==null?1:c.k,env={w:0,gust:false};s.launched=true;s.B.forEach(b=>b.k=k);P.yawHold=true;
    const n=Math.round(T_END/DT),nf=Math.round(T_FIRE/DT);let pk=0,v0=0,ok=true;
    for(let i=0;i<n;i++){
      if(i===nf){v0=Math.hypot(s.vx,s.vy,s.vz);for(const b of s.B)b.fired=true}
      Ph.step(s,DT,env);
      for(const b of s.B)if(b.fired&&b.mair<=Ph.mair1*0.01)b.fired=false;
      const v=Math.hypot(s.vx,s.vy,s.vz);if(v>pk)pk=v;
      if(!Number.isFinite(v)||s.dead){ok=false;break}}
    const r={peak:pk*3.6,v0:v0*3.6,gain:(pk-v0)*3.6,imp:s.B[0].imp+s.B[1].imp,charge:Ph.mair0*1000,ok};
    Object.assign(P,SNAP);Ph.set({});return r}
  const api={run,base,T_FIRE,T_END,DT};
  if(inWorker){
    root.onmessage=e=>{const m=e.data;
      if(m.base)base(m.base);
      if(m.c){let r;try{r=run(m.c)}catch(err){r={ok:false,err:String(err)}}root.postMessage({i:m.i,r})}};
  }else root.CronusStudy=api;
})(this);
