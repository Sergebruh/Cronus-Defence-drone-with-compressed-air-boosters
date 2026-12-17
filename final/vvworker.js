// Verification page: runs the shared checks (test/checks.js) in the background against the same modules the pages use.
self.__studyLib=true;
importScripts('airprops.js','cfd.js','phys.js','lap.js','aero.js','model.js','study.js','test/checks.js');
self.onmessage=async()=>{let base=null;try{base=await fetch('test/baseline.json').then(r=>r.ok?r.json():null)}catch(e){}
  const t0=Date.now();let r;
  try{r=self.CronusChecks.runChecks({Ph:self.DartPhys,Lap:self.CronusLap,Aero:self.CronusAero||null,Model:self.CronusModel||null,Study:self.CronusStudy||null,baseline:base?base.cases:null})}
  catch(e){self.postMessage({err:String(e&&e.stack||e)});return}
  self.postMessage({out:r.out,pass:r.pass,fail:r.fail,ms:Date.now()-t0,recorded:base&&base.recorded,baseline:!!base})};
