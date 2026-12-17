// Cronus test runner (Node): runs test/checks.js against the modules and the recorded baseline. Exit code 0 when all pass.
// Run: node test/run.js            compare with test/baseline.json
//      node test/run.js --record   write a new baseline (only after a deliberate model change, and say why in the commit)
//      node test/run.js --json     also write test/report.json (every check with its kind, result and detail)
const fs=require('fs'),path=require('path'),vm=require('vm'),D=path.join(__dirname,'..');
const Ph=require(path.join(D,'phys.js'));let Aero=null,Model=null,Study=null;
try{Aero=require(path.join(D,'aero.js'))}catch(e){}try{Model=require(path.join(D,'model.js'))}catch(e){}
try{global.__studyLib=true;global.DartPhys=Ph;vm.runInThisContext(fs.readFileSync(path.join(D,'study.js'),'utf8'));Study=global.CronusStudy}catch(e){}
const rec=process.argv.includes('--record'),BF=path.join(__dirname,'baseline.json');
const r=require('./checks.js').runChecks({Ph,Lap:require(path.join(D,'lap.js')),Aero,Model,Study,baseline:rec?null:JSON.parse(fs.readFileSync(BF,'utf8')).cases});
if(rec){fs.writeFileSync(BF,JSON.stringify({recorded:new Date().toISOString(),note:'regression reference for the current model (each re-record is explained in its commit), not a validated result',cases:r.R},null,1));console.log('baseline written');process.exit(0)}
console.log(r.out.map(c=>(c.ok?'PASS ':'FAIL ')+'['+c.cat+'] '+c.name+(c.detail?'  '+c.detail:'')).join('\n'));console.log(`\n${r.pass} passed, ${r.fail} failed`);
if(process.argv.includes('--json'))fs.writeFileSync(path.join(__dirname,'report.json'),JSON.stringify({run:new Date().toISOString(),node:process.version,pass:r.pass,fail:r.fail,checks:r.out},null,1));
process.exit(r.fail?1:0);
