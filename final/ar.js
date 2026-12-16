/* AR model. The page frame cannot open the camera, so the model goes to the viewer's own AR app instead:
   the same airframe the Flight page draws (CronusModel), standing on its tail legs at full size, written in the
   browser as USDZ (AR Quick Look on iPhone and iPad) and glTF binary (Android AR viewers), and offered as one zip
   through the downloads capability. The button stays hidden where that capability is not available. */
(function(){
'use strict';
const $=id=>document.getElementById(id);
const btn=$('arb'),pane=$('arp'),save=$('ars'),msg=$('arm'),close=$('arx');
if(!btn||!pane||!window.THREE||!window.CronusModel)return;
const T=THREE,PI=Math.PI,LIB='https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/';
let dl=null,zip=null,job=null;

const say=t=>{msg.textContent=t};
const load=src=>new Promise((res,rej)=>{const s=document.createElement('script');s.src=src;s.onload=res;s.onerror=()=>rej(new Error('load '+src));document.head.appendChild(s)});
const libs=async()=>{
 if(!T.GLTFExporter)await load(LIB+'exporters/GLTFExporter.js');
 if(!T.BufferGeometryUtils)await load(LIB+'utils/BufferGeometryUtils.js');
 if(!window.fflate)await load(LIB+'libs/fflate.min.js');
 if(!T.USDZWriter)await load('usdz.js')};

// a fresh airframe, assembled, posed as it stands on the launch stand (metres, y up, legs on the floor)
const standing=()=>{
 const m=CronusModel.build(T,{throatMm:DartPhys.P.throatMm});m.setExplode(0);m.setLook({});
 const inst=[];m.root.traverse(o=>{if(o.isInstancedMesh)inst.push(o)});
 for(const o of inst){const gs=[],mt=new T.Matrix4();for(let i=0;i<o.count;i++){o.getMatrixAt(i,mt);gs.push(o.geometry.clone().applyMatrix4(mt))}
  const me=new T.Mesh(T.BufferGeometryUtils.mergeBufferGeometries(gs),o.material);me.name='screws';o.parent.add(me);o.parent.remove(o)}
 m.root.traverse(o=>{if(o.isMesh&&o.userData.comp&&o.userData.comp.p)o.name=(o.userData.comp.p.name||o.userData.comp.id).replace(/[^\w]+/g,'_')});
 m.root.traverse(o=>{o.userData={}});
 const att=new T.Group(),piv=new T.Group(),body=new T.Group();piv.scale.setScalar(0.001);piv.rotation.y=PI;body.position.x=-260;
 att.add(piv);piv.add(body);body.add(m.root);att.rotation.z=PI/2;att.position.y=0.334;att.name='Cronus';
 const sc=new T.Scene();sc.add(att);sc.updateMatrixWorld(true);return{sc,att}};

// The USDZ is the same airframe, split into its pieces, with AR Quick Look behaviours (tap triggers only; Quick Look keeps
// pinch for resizing and has no flick gesture). Tap the body: the pieces move apart, hold, and come back together.
// Tap the tail cone, nozzle or legs: it lifts off, pitches over, fires the air jet and flies ahead, then reappears on its legs.
const SCN='</Root/Scenes/Scene',CR=SCN+'/Cronus',LIFT=0.334,SPREAD=2; // pieces travel twice as far as on the page: at full size the page's spread is under 0.2 m
const f6=v=>(Math.abs(v)<1e-9?0:+v.toFixed(6));
const mat=(r0,r1,r2,t)=>`matrix4d xformOp:transform = ( (${r0.map(f6)}, 0), (${r1.map(f6)}, 0), (${r2.map(f6)}, 0), (${t.map(f6)}, 1) )\nuniform token[] xformOpOrder = ["xformOp:transform"]`;
const at=t=>mat([1,0,0],[0,1,0],[0,0,1],t);
// nose from +y (standing) to +x (cruise); the lift side of the wing ends up on top
const atLevel=t=>mat([0,-1,0],[1,0,0],[0,0,1],t);
const behaviours=(items,tail)=>{
 let n=0;const id=p=>p+'_'+(n++);
 const act=(nm,lines)=>{const i=id(nm);return{id:i,text:`def Preliminary_Action "${i}"\n{\n${lines.join('\n')}\n}\n`}};
 const wait=d=>act('Wait',[`double duration = ${f6(d)}`,'token info:id = "Wait"']);
 const move=(o,t,d,e)=>act('Move',[`rel affectedObjects = ${o}`,`double duration = ${f6(d)}`,`token easeType = "${e}"`,'token info:id = "Transform"','token type = "absolute"',`rel xformTarget = ${t}`]);
 const vis=(o,show,d)=>act(show?'Show':'Hide',[`rel affectedObjects = ${o}`,`double duration = ${f6(d)}`,'token easeType = "none"','token info:id = "Visibility"','token motionType = "none"','double moveDistance = 0','token style = "basic"',`token type = "${show?'show':'hide'}"`]);
 const grp=(type,acts,once)=>{const i=id('Group');return{id:i,text:`def Preliminary_Action "${i}"\n{\nrel actions = [ ${acts.map(a=>'<'+a.id+'>').join(', ')} ]\ntoken info:id = "Group"\nbool loops = 0\nint performCount = 1\ntoken type = "${type}"\n${once?'token multiplePerformOperation = "ignore"\n':''}\n${acts.map(a=>a.text).join('\n')}}\n`}};
 const after=(d,a)=>d>0.01?grp('serial',[wait(d),a]):a;
 const beh=(nm,targets,root)=>`def Preliminary_Behavior "${nm}"\n{\nrel triggers = <Tap>\nrel actions = <${root.id}>\nuniform bool exclusive = 0\n\ndef Preliminary_Trigger "Tap"\n{\nrel affectedObjects = [ ${targets.join(', ')} ]\ntoken info:id = "TapGesture"\n}\n\n${root.text}}\n`;
 // apart: furthest pieces leave first and come home last, as on the page
 const moving=items.filter(r=>r.d.length()>1e-4);
 const apart=grp('serial',[
  grp('parallel',[vis(CR+'/Screws>',false,0.25),...moving.map(r=>after(0.45*r.ord,move(`${CR}/${r.name}>`,`${CR}/Targets/E${r.k}>`,1.1,'inout')))]),
  wait(1.8),
  grp('parallel',moving.map(r=>after(0.45*(1-r.ord),move(`${CR}/${r.name}>`,`${CR}/Targets/Home>`,1.1,'inout')))),
  vis(CR+'/Screws>',true,0.3)],true);
 const fly=grp('serial',[
  move(CR+'>',SCN+'/Flight/Hover>',1.4,'inout'),
  move(CR+'>',SCN+'/Flight/Level>',0.9,'inout'),
  vis(CR+'/Plume>',true,0.12),
  grp('parallel',[move(CR+'>',SCN+'/Flight/Away>',2.2,'in'),after(1.4,vis(CR+'>',false,0.6))]),
  vis(CR+'/Plume>',false,0.01),
  move(CR+'>',SCN+'/Flight/Stand>',0.01,'none'),
  wait(0.5),
  vis(CR+'>',true,0.7)],true);
 const body=items.filter(r=>!tail.has(r.comp)).map(r=>`${CR}/${r.name}>`).concat([CR+'/Screws>']);
 const tails=items.filter(r=>tail.has(r.comp)).map(r=>`${CR}/${r.name}>`);
 return`def Scope "Behaviors"\n{\n${beh('TapBodyToTakeApart',body,apart)}\n${beh('TapTailToFly',tails,fly)}}\n`};

const interactive=async()=>{
 const m=CronusModel.build(T,{throatMm:DartPhys.P.throatMm});m.setExplode(0);m.setLook({});
 const items=[];for(const c of m.comps)for(const it of c.items)items.push({it,comp:c.id||(c.p&&c.p.id),ord:it.userData.ord||0,ex:it.userData.ex?it.userData.ex.clone():new T.Vector3()});
 const idx=new Map();items.forEach((r,k)=>{r.k=k;r.name='P'+k+'_'+String(r.comp||'part').replace(/[^\w]/g,'');idx.set(r.it,r)});
 const inst=[];m.root.traverse(o=>{if(o.isInstancedMesh)inst.push(o)});
 for(const o of inst){const gs=[],mt=new T.Matrix4();for(let i=0;i<o.count;i++){o.getMatrixAt(i,mt);gs.push(o.geometry.clone().applyMatrix4(mt))}
  const me=new T.Mesh(T.BufferGeometryUtils.mergeBufferGeometries(gs),o.material);me.name='screws';o.parent.add(me);o.parent.remove(o)}
 // the air jet, shown only while it boosts
 const jet=new T.Mesh(new T.ConeGeometry(30,480,32,1,true).rotateZ(PI/2),new T.MeshStandardMaterial({color:0xa9cfff,emissive:0x4f9dff,emissiveIntensity:1,roughness:1,metalness:0,transparent:true,opacity:.42,side:T.DoubleSide}));
 jet.position.x=780;jet.name='jet';m.root.add(jet);
 const att=new T.Group(),piv=new T.Group(),body=new T.Group();piv.scale.setScalar(0.001);piv.rotation.y=PI;body.position.x=-260;
 att.add(piv);piv.add(body);body.add(m.root);att.rotation.z=PI/2;
 const sc=new T.Scene();sc.add(att);sc.updateMatrixWorld(true);
 // each piece's travel in the AR frame (metres, centre of gravity at the origin)
 const o0=new T.Vector3(),o1=new T.Vector3();
 for(const r of items){const P=r.it.parent;o0.set(0,0,0);P.localToWorld(o0);o1.copy(r.ex).multiplyScalar(SPREAD);P.localToWorld(o1);r.d=o1.sub(o0).clone()}
 const groupOf=o=>{if(o===jet)return['Cronus','Plume'];if(o.name==='screws')return['Cronus','Screws'];
  for(let p=o;p;p=p.parent)if(idx.has(p))return['Cronus',idx.get(p).name];return['Cronus','Other']};
 // only pieces that are still their own prims (the instanced screws became one mesh)
 const used=new Set();sc.traverseVisible(o=>{if(o.isMesh&&o.material&&o.material.isMeshStandardMaterial)used.add(groupOf(o)[1])});
 for(let k=items.length-1;k>=0;k--)if(!used.has(items[k].name))items.splice(k,1);
 const tail=new Set(['tail','nozzle','legs']);
 const targets='def Xform "Targets"\n{\n'+at([0,0,0])+'\ndef Xform "Home"\n{\n'+at([0,0,0])+'\n}\n'+items.filter(r=>r.d.length()>1e-4).map(r=>`def Xform "E${r.k}"\n{\n${at([r.d.x,r.d.y,r.d.z])}\n}\n`).join('')+'}\n';
 const flight='def Xform "Flight"\n{\n'+at([0,0,0])+'\n'+
  `def Xform "Stand"\n{\n${at([0,LIFT,0])}\n}\ndef Xform "Hover"\n{\n${at([0,1.4,0])}\n}\ndef Xform "Level"\n{\n${atLevel([0.3,1.6,0])}\n}\ndef Xform "Away"\n{\n${atLevel([45,1.9,0])}\n}\n}\n`;
 const usdz=await new T.USDZWriter().parse(sc,{quickLookCompatible:true,groupOf,
  groups:{'Cronus':{head:at([0,LIFT,0]),tail:targets},'Cronus/Plume':{head:'token visibility = "invisible"'}},
  extra:flight+behaviours(items.filter(r=>r.d!==undefined),tail)});
 return usdz};

const README=`Cronus, AR model

Full size, standing on its tail legs: about 630 mm tall.
iPhone or iPad: open cronus.usdz (in Files, tap it). AR Quick Look places it on the floor.
  Tap the body: it comes apart into its pieces and goes back together.
  Tap the tail cone or the legs: it lifts off, pitches over, fires the air jet and flies ahead.
  Pinch resizes it (that gesture belongs to Quick Look).
Android: open cronus.glb in an AR viewer app that reads glTF (a still model, no taps).

This is the design model from the Cronus simulation pages. No airframe has been built or flown.
`;

const build=async()=>{
 await libs();
 const {sc,att}=standing();
 const glb=await new Promise((res,rej)=>{try{new T.GLTFExporter().parse(att,res,{binary:true,onlyVisible:true,maxTextureSize:1024})}catch(e){rej(e)}});
 const usdz=await interactive();
 const z=fflate.zipSync({'cronus.usdz':[usdz,{level:0}],'cronus.glb':[new Uint8Array(glb),{level:6}],'README.txt':fflate.strToU8(README)});
 return new Blob([z],{type:'application/zip'})};

const prepare=()=>{
 if(zip){ready();return}
 if(job)return;
 save.disabled=true;say('Preparing the model…');
 // let the panel paint before the export holds the main thread
 job=new Promise(r=>setTimeout(r,60)).then(build).then(b=>{zip=b;ready()}).catch(e=>{console.error(e);say('The model could not be prepared in this browser.')}).finally(()=>{job=null})};
const ready=()=>{save.disabled=false;say('cronus-ar.zip · '+(zip.size/1048576).toFixed(1)+' MB')};

const open=()=>{pane.hidden=false;btn.setAttribute('aria-expanded','true');prepare();(save.disabled?close:save).focus()};
const shut=()=>{pane.hidden=true;btn.setAttribute('aria-expanded','false');btn.focus()};
btn.addEventListener('click',()=>pane.hidden?open():shut());
close.addEventListener('click',shut);
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!pane.hidden)shut()});

const why={declined:'Not saved.',rate_limited:'A save is already waiting for an answer. Try again in a moment.',
 host_unavailable:'This app cannot save files. Open the page in a browser or on a computer to save the model.',
 too_large:'The file is too large for this view.'};
save.addEventListener('click',()=>{
 if(!zip||!dl)return;
 save.disabled=true;
 dl.save({filename:'cronus-ar.zip',data:zip}).then(r=>{say(r&&r.status==='delivered'?'Sent.':'Saved. Open cronus-ar.zip on your phone.')})
  .catch(e=>{const c=e&&e.code;say(why[c]||'Saving is not available in this view.');if(c==='host_unavailable'||!(c in why))btn.hidden=true})
  .finally(()=>{if(btn.hidden)return;save.disabled=false;if(document.activeElement===document.body)save.focus()})});

// the affordance appears only once the downloads capability answers
if(window.claude&&typeof claude.use==='function')claude.use('downloads').then(d=>{dl=d;if(d)btn.hidden=false}).catch(()=>{});
})();
