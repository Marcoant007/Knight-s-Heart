// Prepara um corpo de cavaleiro (malha única, de pé) para o jogo:
// junta tudo numa malha, reduz para ~N triângulos, texturas → WebP 1k, meshopt.
// Mantém as coordenadas originais (as medidas das articulações ficam em src/data/corpos.ts).
// Uso: node --max-old-space-size=8000 scripts/preparar-corpo.mjs <bruto.glb> <saida.glb> [--tris 25000] [--remover-nos "regex"] [--erro 0.02] [--permissivo]
// --permissivo: deixa colapsar arestas nas costuras de UV (para malhas com muitas ilhas de textura).
// --centralizar: põe o centro do modelo em x=z=0 e os pés em y=0 (pacotes com vários modelos lado a lado).
// --altura 1.9: além de centralizar, redimensiona para essa altura em metros, com os pés em y = −altura/2.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { compactPrimitive, dedup, flatten, getBounds, join, prune, simplify, textureCompress, weld } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';

const [entrada, saida, ...resto] = process.argv.slice(2);
const opt = (nome, padrao) => {
  const i = resto.indexOf(`--${nome}`);
  return i >= 0 ? resto[i + 1] : padrao;
};
const alvo = Number(opt('tris', '25000'));
const erro = Number(opt('erro', '0.02'));
const reNos = opt('remover-nos') ? new RegExp(opt('remover-nos'), 'i') : null;

await MeshoptEncoder.ready;
await MeshoptDecoder.ready;
await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const doc = await io.read(entrada);
const root = doc.getRoot();
const contar = () => root.listMeshes().reduce((s, m) => s + m.listPrimitives().reduce((t, p) => t + (p.getIndices()?.getCount() ?? 0) / 3, 0), 0);

if (reNos) for (const no of root.listNodes()) if (no.getMesh() && reNos.test(no.getName())) no.setMesh(null);
await doc.transform(flatten(), join({ keepNamed: false }), weld(), dedup(), prune());
const alturaAlvo = opt('altura') ? Number(opt('altura')) : null;
if (resto.includes('--centralizar') || alturaAlvo) {
  const c = getBounds(root.listScenes()[0]);
  const d = [-(c.min[0] + c.max[0]) / 2, -c.min[1], -(c.min[2] + c.max[2]) / 2];
  const s = alturaAlvo ? alturaAlvo / (c.max[1] - c.min[1]) : 1;
  const pe = alturaAlvo ? -alturaAlvo / 2 : 0;
  for (const no of root.listNodes()) if (no.getMesh() && !no.getParentNode()) {
    const t = no.getTranslation(), e = no.getScale();
    no.setTranslation([s * (t[0] + d[0]), s * (t[1] + d[1]) + pe, s * (t[2] + d[2])]);
    no.setScale([e[0] * s, e[1] * s, e[2] * s]);
  }
}
const antes = contar();
if (antes > alvo && resto.includes('--permissivo')) {
  for (const malha of root.listMeshes()) for (const prim of malha.listPrimitives()) {
    const pos = prim.getAttribute('POSITION');
    const idx = prim.getIndices();
    const ind = new Uint32Array(idx.getArray());
    const posicoes = new Float32Array(pos.getArray());
    const alvoIdx = Math.floor((ind.length * alvo) / antes / 3) * 3;
    const [novos] = MeshoptSimplifier.simplify(ind, posicoes, 3, alvoIdx, erro, ['Permissive']);
    idx.setArray(novos.length > 65535 * 3 ? novos : new Uint32Array(novos));
    compactPrimitive(prim);
  }
} else if (antes > alvo) {
  // Erro alto o bastante para não travar a redução nas costuras de UV.
  await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio: alvo / antes, error: erro, lockBorder: false }));
}
await doc.transform(
  textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [1024, 1024], quality: 85 }),
  prune(),
  dedup(),
);
doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
fs.mkdirSync(path.dirname(saida), { recursive: true });
await io.write(saida, doc);
const b = getBounds(root.listScenes()[0]);
console.log(`${saida}: ${Math.round(antes)} → ${Math.round(contar())} triângulos, ${(fs.statSync(saida).size / 1e6).toFixed(2)} MB, ` +
  `min ${b.min.map((v) => v.toFixed(3))} max ${b.max.map((v) => v.toFixed(3))}`);
