// Alarga somente a faixa côncava nas têmporas/nuca, preservando o rosto,
// a calota, as UVs, as texturas e a topologia do Imortal original.
import * as THREE from 'three';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';

await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read('public/models/elmos/elmo-imortal.glb');
const encaixe = new THREE.Matrix4().compose(new THREE.Vector3(0, .02, -.005), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -Math.PI / 2), new THREE.Vector3(.28 * 1.2, .28, .28 * 1.05));
let ajustados = 0;
for (const node of doc.getRoot().listNodes()) for (const prim of node.getMesh()?.listPrimitives() ?? []) {
  const matrix = encaixe.clone().multiply(new THREE.Matrix4().fromArray(node.getWorldMatrix())), inverse = matrix.clone().invert();
  const positions = prim.getAttribute('POSITION'), weights = [], v = new THREE.Vector3();
  for (let i = 0; i < positions.getCount(); i++) {
    v.fromArray(positions.getElement(i, [])).applyMatrix4(matrix);
    const weight = (1 - THREE.MathUtils.smoothstep(Math.abs(v.y - .005), .018, .065)) * (1 - THREE.MathUtils.smoothstep(v.z, .02, .08));
    weights.push(weight);
    if (weight <= 0) continue;
    const r = Math.hypot(v.x, v.z);
    if (r < .04) continue;
    v.x += .014 * weight * v.x / r;
    v.z += .017 * weight * v.z / r;
    v.applyMatrix4(inverse); positions.setElement(i, v.toArray()); ajustados++;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(positions.getArray()), 3));
  if (prim.getIndices()) geo.setIndex(new THREE.BufferAttribute(new Uint32Array(prim.getIndices().getArray()), 1));
  geo.computeVertexNormals();
  const normals = prim.getAttribute('NORMAL'), fresh = geo.getAttribute('normal');
  for (let i = 0; i < normals.getCount(); i++) if (weights[i] > 0) normals.setElement(i, [fresh.getX(i), fresh.getY(i), fresh.getZ(i)]);
  prim.setAttribute('TANGENT', null); geo.dispose();
}
await io.write('public/models/elmos/elmo-imortal-ajustado.glb', doc);
console.log(`Imortal: ${ajustados} vértices ajustados; topologia e texturas preservadas.`);
