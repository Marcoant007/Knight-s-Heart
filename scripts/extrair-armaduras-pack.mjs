import {NodeIO} from '@gltf-transform/core';
import {ALL_EXTENSIONS, EXTMeshoptCompression} from '@gltf-transform/extensions';
import {compactPrimitive, getBounds, prune} from '@gltf-transform/functions';
import {MeshoptDecoder, MeshoptEncoder} from 'meshoptimizer';
import fs from 'node:fs';
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.decoder':MeshoptDecoder,'meshopt.encoder':MeshoptEncoder});
for(const [id,x0,x1] of [['peitoral',0.035,0.18],['couraça',0.185,0.32]]) {
 const doc=await io.read('public/models/cavaleiros/warrior_pack.glb');const root=doc.getRoot();
 for(const mesh of root.listMeshes())for(const p of mesh.listPrimitives()) {
  const pos=p.getAttribute('POSITION'), idx=p.getIndices(), manter=[];
  for(let i=0;i<idx.getCount();i+=3){const tri=[idx.getScalar(i),idx.getScalar(i+1),idx.getScalar(i+2)];if(tri.every(v=>{const a=pos.getElement(v,[]);return a[0]>=x0&&a[0]<=x1&&a[1]>.395&&a[1]<.56;}))manter.push(...tri);}
  idx.setArray(new Uint32Array(manter));compactPrimitive(p);
 }
 await doc.transform(prune());const b=getBounds(root.listScenes()[0]);const s=.43/(b.max[1]-b.min[1]);
 const cx=(b.min[0]+b.max[0])/2,cy=(b.min[1]+b.max[1])/2,cz=(b.min[2]+b.max[2])/2;
 for(const mesh of root.listMeshes())for(const p of mesh.listPrimitives()) {const pos=p.getAttribute('POSITION');for(let i=0;i<pos.getCount();i++){const a=pos.getElement(i,[]);pos.setElement(i,[(a[0]-cx)*s,(a[1]-cy)*s,(a[2]-cz)*s]);}}
 doc.createExtension(EXTMeshoptCompression).setRequired(true);
 fs.mkdirSync('public/models/armaduras',{recursive:true});await io.write(`public/models/armaduras/${id==='peitoral'?'peitoral':'couraca'}.glb`,doc);console.log(id,b);
}
