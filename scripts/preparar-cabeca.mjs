// Bake the source bind pose, extract the head and preserve its original UVs/materials.
// node scripts/preparar-cabeca.mjs masculino|feminino
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { compactPrimitive, dedup, getBounds, join, prune, simplify, textureCompress, weld } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import * as THREE from 'three';
import sharp from 'sharp';
import fs from 'node:fs';

const perfis = {
  corpo: {
    arquivo: 'realistic_male_character__survivor.glb',
    corte: -Infinity, teto: 1.72, escala: 1, centro: [0.004, 1.097, -0.012], rotY: 0, tris: 20000,
  },
  masculino: {
    arquivo: 'realistic_male_character__survivor.glb',
    corte: 1.70, escala: 0.78, centro: [0, 1.86, 0], rotY: 0, tris: 10000,
  },
  feminino: {
    arquivo: 'character_head_3d_model_free_female.glb',
    corte: -0.30, escala: 0.28, centro: [0, 0.1, 0], rotY: -Math.PI / 2, tris: 14000,
    // Tuck the loose hair inside the helmet instead of allowing it through the metal.
    cabelo: { x: 0.083, zMin: -0.088 },
  },
};
const id = process.argv[2];
const perfil = perfis[id];
if (!perfil) throw new Error('Uso: node scripts/preparar-cabeca.mjs masculino|feminino');
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
  'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder,
});
const origem = `assets-raw/models/more/${perfil.arquivo}`;
const destino = id === 'corpo' ? 'public/models/cavaleiros/corpo_humano.glb' : `public/models/cabecas/${id}.glb`;
const doc = await io.read(origem);
const root = doc.getRoot();
const cena = doc.createScene(`cabeca_${id}`);
const transformar = new THREE.Matrix4().makeRotationY(perfil.rotY)
  .multiply(new THREE.Matrix4().makeScale(perfil.escala, perfil.escala, perfil.escala))
  .multiply(new THREE.Matrix4().makeTranslation(...perfil.centro.map((n) => -n)));

for (const no of [...root.listNodes()]) {
  if (!no.getMesh()) continue;
  const skin = no.getSkin();
  const matrizes = skin?.listJoints().map((joint, i) => new THREE.Matrix4().fromArray(joint.getWorldMatrix())
    .multiply(new THREE.Matrix4().fromArray(skin.getInverseBindMatrices().getElement(i, []))));
  const mundo = new THREE.Matrix4().fromArray(no.getWorldMatrix());
  const malha = doc.createMesh(no.getName());
  for (const prim of no.getMesh().listPrimitives()) {
    const copia = prim.clone();
    const pos = prim.getAttribute('POSITION');
    const norm = prim.getAttribute('NORMAL');
    const joints = prim.getAttribute('JOINTS_0');
    const pesos = prim.getAttribute('WEIGHTS_0');
    const vertices = new Float32Array(pos.getCount() * 3);
    const normais = new Float32Array(pos.getCount() * 3);
    const ys = new Float32Array(pos.getCount());
    for (let i = 0; i < pos.getCount(); i++) {
      // A skinned source is not in world space until its joint matrices are applied.
      const matriz = skin ? new THREE.Matrix4().set(...new Array(16).fill(0)) : mundo;
      if (skin) {
        const js = joints.getElement(i, []);
        const ws = pesos.getElement(i, []);
        for (let k = 0; k < 4; k++) for (let c = 0; c < 16; c++) matriz.elements[c] += matrizes[js[k]].elements[c] * ws[k];
      }
      const p = new THREE.Vector3().fromArray(pos.getElement(i, [])).applyMatrix4(matriz);
      ys[i] = p.y;
      p.applyMatrix4(transformar).toArray(vertices, i * 3);
      if (norm) new THREE.Vector3().fromArray(norm.getElement(i, []))
        .applyNormalMatrix(new THREE.Matrix3().getNormalMatrix(transformar.clone().multiply(matriz))).toArray(normais, i * 3);
    }
    const idx = prim.getIndices();
    const indices = [];
    for (let i = 0; i < (idx?.getCount() ?? pos.getCount()); i += 3) {
      const tri = [0, 1, 2].map((k) => idx ? idx.getScalar(i + k) : i + k);
      // Keep the entire neck; its lower cut is concealed inside the padded collar.
      const dentro = (v) => ys[v] >= perfil.corte && ys[v] <= (perfil.teto ?? Infinity) && (!perfil.cabelo ||
        (Math.abs(vertices[v * 3]) <= perfil.cabelo.x && vertices[v * 3 + 2] >= perfil.cabelo.zMin));
      if (tri.every(dentro)) indices.push(...tri);
    }
    if (!indices.length) { copia.dispose(); continue; }
    const buffer = pos.getBuffer();
    copia.setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(vertices).setBuffer(buffer));
    if (norm) copia.setAttribute('NORMAL', doc.createAccessor().setType('VEC3').setArray(normais).setBuffer(buffer));
    for (const attr of copia.listSemantics()) if (/^(JOINTS|WEIGHTS)_/.test(attr)) copia.setAttribute(attr, null);
    if (id === 'corpo' && skin) {
      const ids = skin.listJoints().map((j) => {
        const nome = j.getName();
        if (/Neck|Head/.test(nome)) return 1;
        const esquerdo = /Left/.test(nome);
        if (/UpLeg/.test(nome)) return esquerdo ? 8 : 6;
        if (/Leg|Foot|Toe/.test(nome)) return esquerdo ? 9 : 7;
        if (/ForeArm|Hand/.test(nome)) return esquerdo ? 5 : 3;
        if (/Arm|Shoulder/.test(nome)) return esquerdo ? 4 : 2;
        return 0;
      });
      const indicesOriginais = new Uint16Array(pos.getCount() * 4);
      for (let i = 0; i < pos.getCount(); i++) {const js=joints.getElement(i,[]);for(let k=0;k<4;k++)indicesOriginais[i*4+k]=ids[js[k]];}
      copia.setAttribute('_RAGDOLL_JOINTS', doc.createAccessor().setType('VEC4').setArray(indicesOriginais).setBuffer(buffer));
      copia.setAttribute('_RAGDOLL_WEIGHTS', pesos);
    }
    copia.setIndices(doc.createAccessor().setType('SCALAR').setArray(new Uint32Array(indices)).setBuffer(buffer));
    compactPrimitive(copia);
    malha.addPrimitive(copia);
  }
  if (malha.listPrimitives().length) cena.addChild(doc.createNode(no.getName()).setMesh(malha));
}
for (const outra of [...root.listScenes()]) if (outra !== cena) outra.dispose();
root.setDefaultScene(cena);
await doc.transform(prune(), join({ keepNamed: false }), weld(), dedup());
const contar = () => root.listMeshes().reduce((n, m) => n + m.listPrimitives().reduce((t, p) => t + p.getIndices().getCount() / 3, 0), 0);
const antes = contar();
if (antes > perfil.tris) await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio: perfil.tris / antes, error: 0.003, lockBorder: false }));
await doc.transform(textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [1024, 1024], quality: 90 }), prune(), dedup());
doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
fs.mkdirSync('public/models/cabecas', { recursive: true });
await io.write(destino, doc);
console.log(JSON.stringify({ destino, tris: contar(), bytes: fs.statSync(destino).size, limites: getBounds(cena) }));
