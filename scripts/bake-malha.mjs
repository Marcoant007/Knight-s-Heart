import fs from 'node:fs';
import crypto from 'node:crypto';
import {NodeIO} from '@gltf-transform/core';
import {ALL_EXTENSIONS} from '@gltf-transform/extensions';
import {prune} from '@gltf-transform/functions';
import {chromium} from '@playwright/test';
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS),doc=await io.read('src/malha/mughal_late_medieval_helmet.glb');
for(const n of doc.getRoot().listNodes())if(n.getMesh()?.getName()!=='chainmail|Torus|Dupli|_Final_0')n.setMesh(null);
await doc.transform(prune());fs.mkdirSync('artifacts/captures/malha-fontes',{recursive:true});
await io.write('artifacts/captures/malha-fontes/anel.glb',doc);
const browser=await chromium.launch({channel:'chromium'});
try{
 const p=await browser.newPage();await p.goto('http://127.0.0.1:5188/ferramentas/bake-malha.html');
 await p.waitForFunction(()=>!!window.__maps);const maps=await p.evaluate(()=>window.__maps);
 fs.mkdirSync('public/textures/malha',{recursive:true});
 for(const [name,data]of Object.entries(maps))fs.writeFileSync(`public/textures/malha/${name}.png`,Buffer.from(data.split(',')[1],'base64'));
 const file='public/models/malha/manifest.json',manifest=JSON.parse(fs.readFileSync(file,'utf8'));
 manifest.detailBake={source:{file:'src/malha/mughal_late_medieval_helmet.glb',author:'D3xix',license:'CC-BY-4.0',url:'https://sketchfab.com/3d-models/mughal-late-medieval-helmet-6c666a2ba10040d88a78993a44091447'},
   component:'chainmail|Torus|Dupli|_Final_0',sourceTriangles:200,resolution:[512,512],
   processing:'Orthographic normal and color/alpha bake of repeated original rings. No ring geometry at runtime.',
   files:['color','normal'].map(name=>{const file=`textures/malha/${name}.png`,data=fs.readFileSync(`public/${file}`);return{file,bytes:data.length,sha256:crypto.createHash('sha256').update(data).digest('hex')};})};
 manifest.runtime='Player only: shirt fitted beneath plates, waist trimmed, sleeves bound to torso/arms; coif contour fitted and skinned between torso/head. UV0 keeps source ORM, UV1 carries repeated baked ring detail. Opponents retain their original shell, with dark reverse faces and no added human anatomy.';
 fs.writeFileSync(file,JSON.stringify(manifest,null,2));
 console.log('Baked 512px color/alpha and normal maps from the original 200-triangle Mughal ring.');
}finally{await browser.close();}
