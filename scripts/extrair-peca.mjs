// Extrai peças de um .glb bruto (por nome de material ou de nó), centraliza,
// reduz texturas e comprime com meshopt para public/models/.
//
// Uso:
//   node scripts/extrair-peca.mjs <entrada.glb> <saida.glb> --materiais "helmet|hair" [--textura 1024] [--simplificar 0.5]
//   node scripts/extrair-peca.mjs <entrada.glb> <saida.glb> --nos "chest_low"
//   --sem-centralizar mantém as coordenadas originais (útil para o corpo inteiro).
//
// O pivô vai para o centro da caixa da peça. Escala/posição finais no
// cavaleiro ficam na tabela de equipamentos (src/data/equipamentos.ts).
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { dedup, flatten, getBounds, join, prune, simplify, textureCompress, weld } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';

const [entrada, saida, ...resto] = process.argv.slice(2);
if (!entrada || !saida) {
  console.error('uso: node scripts/extrair-peca.mjs <entrada.glb> <saida.glb> --materiais "a|b" | --nos "x|y" [--textura 1024] [--simplificar 0.5]');
  process.exit(1);
}
const opt = (nome, padrao) => {
  const i = resto.indexOf(`--${nome}`);
  return i >= 0 ? resto[i + 1] : padrao;
};
const reMateriais = opt('materiais') ? new RegExp(opt('materiais'), 'i') : null;
const reNos = opt('nos') ? new RegExp(opt('nos'), 'i') : null;
const tamanhoTextura = Number(opt('textura', '1024'));
const simplificar = Number(opt('simplificar', '1'));

await MeshoptEncoder.ready;
await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(entrada);
const root = doc.getRoot();

await doc.transform(flatten());

// Remove primitivas/nós que não batem com o filtro.
for (const no of root.listNodes()) {
  const malha = no.getMesh();
  if (!malha) continue;
  const manterNo = reNos ? reNos.test(no.getName()) : true;
  for (const prim of malha.listPrimitives()) {
    const mat = prim.getMaterial()?.getName() ?? '';
    const manter = manterNo && (reMateriais ? reMateriais.test(mat) : true);
    if (!manter) prim.dispose();
  }
  if (malha.listPrimitives().length === 0) no.setMesh(null);
}
await doc.transform(prune());

// Centraliza no meio da caixa.
const cena = root.listScenes()[0];
const b = getBounds(cena);
const centro = resto.includes('--sem-centralizar') ? [0, 0, 0] : b.min.map((v, i) => (v + b.max[i]) / 2);
const pivo = doc.createNode('pivo').setTranslation(centro.map((v) => -v));
for (const filho of cena.listChildren()) {
  cena.removeChild(filho);
  pivo.addChild(filho);
}
cena.addChild(pivo);
await doc.transform(flatten(), join(), weld(), dedup());

if (simplificar < 1) {
  await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio: simplificar, error: 0.001 }));
}

await doc.transform(
  textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [tamanhoTextura, tamanhoTextura], quality: 85 }),
  prune(),
  dedup(),
);
doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });

fs.mkdirSync(path.dirname(saida), { recursive: true });
await io.write(saida, doc);

const nb = getBounds(root.listScenes()[0]);
const tris = root.listMeshes().reduce((s, m) => s + m.listPrimitives().reduce((t, p) => t + (p.getIndices()?.getCount() ?? 0) / 3, 0), 0);
const tam = nb.max.map((v, i) => (v - nb.min[i]).toFixed(3));
console.log(`${saida}: ${(fs.statSync(saida).size / 1e6).toFixed(2)} MB, ${Math.round(tris)} triângulos, tamanho ${tam.join(' × ')} m (era centro ${centro.map((v) => v.toFixed(3)).join(', ')})`);
