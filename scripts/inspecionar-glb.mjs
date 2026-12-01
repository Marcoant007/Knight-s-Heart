// Mostra hierarquia, limites (bounding box), malhas, materiais e texturas de um .glb.
// Uso: node scripts/inspecionar-glb.mjs caminho/arquivo.glb
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { getBounds } from '@gltf-transform/functions';
import { MeshoptDecoder } from 'meshoptimizer';
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const doc = await io.read(process.argv[2]);
const root = doc.getRoot();
const scene = root.listScenes()[0];
const f = (a) => a.map((v) => v.toFixed(2)).join(',');
const b = getBounds(scene);
console.log('limites min', f(b.min), 'max', f(b.max), 'tamanho', f(b.max.map((v, i) => v - b.min[i])));
const tris = (mesh) => mesh.listPrimitives().reduce((s, p) => s + (p.getIndices()?.getCount() ?? p.getAttribute('POSITION').getCount()) / 3, 0);
const walk = (n, d = 0) => {
  const m = n.getMesh();
  const nb = m ? getBounds(n) : null;
  console.log(`${'  '.repeat(d)}${n.getName()}${m ? ` [malha ${m.getName()} ${Math.round(tris(m))} tris; min ${f(nb.min)} max ${f(nb.max)}]` : ''}${n.getSkin() ? ' [skin]' : ''} t=${f(n.getTranslation())} r=${f(n.getRotation())} s=${f(n.getScale())}`);
  n.listChildren().forEach((c) => walk(c, d + 1));
};
scene.listChildren().forEach((n) => walk(n));
for (const m of root.listMaterials()) console.log('material', m.getName(), 'cor', f(m.getBaseColorFactor()), 'tex', m.getBaseColorTexture()?.getSize()?.join('x') ?? '-');
for (const t of root.listTextures()) console.log('textura', t.getName(), t.getMimeType(), t.getSize()?.join('x'), (t.getImage().byteLength / 1e6).toFixed(1) + 'MB');
for (const a of root.listAnimations()) console.log('animação', a.getName(), a.listChannels().length, 'canais');
