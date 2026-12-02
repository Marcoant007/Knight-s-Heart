import fs from 'node:fs';
import crypto from 'node:crypto';
import * as THREE from 'three';
import sharp from 'sharp';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { prune, dedup, textureCompress } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';

await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.encoder':MeshoptEncoder});
const out='public/models/malha';fs.mkdirSync(out,{recursive:true});
const assets=[];
for(const [file,dest,selecionar,centro] of [
  ['hauberk.glb','hauberk.glb',()=>true,[0,0,0]],
  ['mughal_late_medieval_helmet.glb','mughal-partes.glb',name=>['helmet_Final_0','chainmail_Final_0'].includes(name),[0,1.775016,0]],
  ['medieval_great_helm__dark_fantasy_armor.glb','grande-elmo.glb',()=>true,[0,0,0]],
]){
  const source=`src/malha/${file}`,doc=await io.read(source),root=doc.getRoot();
  const scene=doc.createScene('componentes_medievais'),keep=new Set();let triangles=0;
  for(const node of [...root.listNodes()]){
    const mesh=node.getMesh();if(!mesh||!selecionar(mesh.getName()))continue;
    const matrix=new THREE.Matrix4().makeTranslation(...centro.map(n=>-n)).multiply(new THREE.Matrix4().fromArray(node.getWorldMatrix()));
    const normal=new THREE.Matrix3().getNormalMatrix(matrix),v=new THREE.Vector3();
    for(const prim of mesh.listPrimitives()){
      triangles+=(prim.getIndices()?.getCount()??prim.getAttribute('POSITION').getCount())/3;
      for(const semantic of ['POSITION','NORMAL','TANGENT']){
        const attr=prim.getAttribute(semantic);if(!attr)continue;
        for(let i=0;i<attr.getCount();i++){
          const values=attr.getElement(i,[]);v.fromArray(values);
          if(semantic==='POSITION')v.applyMatrix4(matrix);else v.applyMatrix3(normal).normalize();
          v.toArray(values);attr.setElement(i,values);
        }
      }
    }
    const fresh=doc.createNode(mesh.getName()).setMesh(mesh);keep.add(fresh);scene.addChild(fresh);
  }
  for(const node of [...root.listNodes()])if(!keep.has(node))node.dispose();
  for(const old of [...root.listScenes()])if(old!==scene)old.dispose();root.setDefaultScene(scene);
  // Full-resolution, lossless maps; compression retains topology, with no decimation.
  await doc.transform(prune(),dedup(),textureCompress({encoder:sharp,targetFormat:'webp',lossless:true}));
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({method:EXTMeshoptCompression.EncoderMethod.QUANTIZE});
  const target=`${out}/${dest}`;await io.write(target,doc);
  const bytes=fs.readFileSync(target);
  assets.push({file:`models/malha/${dest}`,bytes:bytes.length,sha256:crypto.createHash('sha256').update(bytes).digest('hex'),triangles,
    source:{file:source,...root.getAsset().extras},processing:'Selected components only; world transforms baked; original UV channels and PBR maps retained at original resolution; lossless WebP and meshopt compression; no mesh simplification.'});
}
const previous=fs.existsSync(`${out}/manifest.json`)?JSON.parse(fs.readFileSync(`${out}/manifest.json`,'utf8')):{};
fs.writeFileSync(`${out}/manifest.json`,JSON.stringify({...previous,assets},null,2));
console.log(JSON.stringify(assets,null,2));
