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

const README=`Cronus, AR model

Full size, standing on its tail legs: about 630 mm tall.
iPhone or iPad: open cronus.usdz (in Files, tap it). AR Quick Look places it on the floor.
Android: open cronus.glb in an AR viewer app that reads glTF.

This is the design model from the Cronus simulation pages. No airframe has been built or flown.
`;

const build=async()=>{
 await libs();
 const {sc,att}=standing();
 const glb=await new Promise((res,rej)=>{try{new T.GLTFExporter().parse(att,res,{binary:true,onlyVisible:true,maxTextureSize:1024})}catch(e){rej(e)}});
 const usdz=await new T.USDZWriter().parse(sc,{quickLookCompatible:true});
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
