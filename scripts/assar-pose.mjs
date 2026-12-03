// "Assa" a pose de um GLB com esqueleto: aplica os ossos nos vértices e devolve
// malhas estáticas (sem skin), como o modelo aparece no Sketchfab. Os corpos do
// jogo precisam disso, porque o CorpoArticulado lê só a geometria parada.
// Uso: node scripts/assar-pose.mjs <entrada.glb> <saida.glb>
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';

const [entrada, saida] = process.argv.slice(2);
if (!entrada || !saida) { console.error('Uso: node scripts/assar-pose.mjs <entrada.glb> <saida.glb>'); process.exit(1); }
await MeshoptDecoder.ready; await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(entrada);
const root = doc.getRoot();
const cena = root.getDefaultScene() ?? root.listScenes()[0];

/** a·b, matrizes 4×4 em coluna (glTF). */
function mult(a, b) {
  const r = new Array(16).fill(0);
  for (let c = 0; c < 4; c++) for (let l = 0; l < 4; l++) for (let k = 0; k < 4; k++) r[c * 4 + l] += a[k * 4 + l] * b[c * 4 + k];
  return r;
}
const aplicar = (m, x, y, z, w) => [m[0] * x + m[4] * y + m[8] * z + m[12] * w, m[1] * x + m[5] * y + m[9] * z + m[13] * w, m[2] * x + m[6] * y + m[10] * z + m[14] * w];

let assadas = 0;
for (const no of root.listNodes()) {
  const malha = no.getMesh();
  if (!malha) continue;
  const skin = no.getSkin();
  const mundoNo = no.getWorldMatrix();
  let matrizes = null;
  if (skin) {
    const ibm = skin.getInverseBindMatrices();
    matrizes = skin.listJoints().map((j, i) => mult(j.getWorldMatrix(), ibm ? ibm.getElement(i, new Array(16)) : [1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]));
  }
  for (const prim of malha.listPrimitives()) {
    const pos = prim.getAttribute('POSITION');
    const nor = prim.getAttribute('NORMAL');
    const jts = prim.getAttribute('JOINTS_0');
    const pes = prim.getAttribute('WEIGHTS_0');
    const p = [0, 0, 0], n = [0, 0, 0], j = [0, 0, 0, 0], w = [0, 0, 0, 0];
    const novaPos = new Float32Array(pos.getCount() * 3);
    const novaNor = nor ? new Float32Array(nor.getCount() * 3) : null;
    for (let i = 0; i < pos.getCount(); i++) {
      pos.getElement(i, p);
      if (nor) nor.getElement(i, n);
      let m = mundoNo;
      if (matrizes && jts && pes) {
        jts.getElement(i, j); pes.getElement(i, w);
        m = new Array(16).fill(0);
        for (let k = 0; k < 4; k++) if (w[k]) for (let e = 0; e < 16; e++) m[e] += w[k] * matrizes[j[k]][e];
      }
      novaPos.set(aplicar(m, p[0], p[1], p[2], 1), i * 3);
      if (novaNor) {
        const v = aplicar(m, n[0], n[1], n[2], 0);
        const len = Math.hypot(...v) || 1;
        novaNor.set([v[0] / len, v[1] / len, v[2] / len], i * 3);
      }
    }
    // Atributos novos (o mesmo accessor pode ser usado por outra malha).
    prim.setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(novaPos).setBuffer(pos.getBuffer()));
    if (novaNor) prim.setAttribute('NORMAL', doc.createAccessor().setType('VEC3').setArray(novaNor).setBuffer(nor.getBuffer()));
    prim.setAttribute('JOINTS_0', null);
    prim.setAttribute('WEIGHTS_0', null);
    for (const alvo of prim.listTargets()) prim.removeTarget(alvo);
  }
  // A malha agora está em coordenadas do mundo: nó novo na raiz da cena.
  const solto = doc.createNode(no.getName()).setMesh(malha);
  cena.addChild(solto);
  no.setMesh(null).setSkin(null);
  if (skin) assadas++;
}
for (const s of root.listSkins()) s.dispose();
for (const a of root.listAnimations()) a.dispose();
// Remove os nós antigos (ossos e pais), ficam só as malhas soltas.
for (const filho of cena.listChildren()) if (!filho.getMesh()) filho.dispose();
await doc.transform(prune());
await io.write(saida, doc);
console.log(`${saida}: ${assadas} malha(s) com esqueleto assadas, ${root.listMeshes().length} malhas no total`);
