// Otimiza um .glb inteiro (mantém hierarquia, esqueleto e animações):
// texturas → WebP redimensionadas, remove keyframes redundantes, comprime com meshopt.
// Uso: node scripts/otimizar-modelo.mjs <entrada.glb> <saida.glb> [--textura 1024] [--simplificar 0.5]
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { dedup, getBounds, prune, resample, simplify, textureCompress, weld } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';

const [entrada, saida, ...resto] = process.argv.slice(2);
if (!entrada || !saida) {
  console.error('uso: node scripts/otimizar-modelo.mjs <entrada.glb> <saida.glb> [--textura 1024] [--simplificar 0.5]');
  process.exit(1);
}
const opt = (nome, padrao) => {
  const i = resto.indexOf(`--${nome}`);
  return i >= 0 ? resto[i + 1] : padrao;
};
const tamanho = Number(opt('textura', '1024'));
const razao = Number(opt('simplificar', '1'));

await MeshoptEncoder.ready;
await MeshoptDecoder.ready;
await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const doc = await io.read(entrada);
const antes = fs.statSync(entrada).size;

await doc.transform(dedup(), prune(), resample({ tolerance: 1e-4 }), weld());
if (razao < 1) await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio: razao, error: 0.001 }));
await doc.transform(textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [tamanho, tamanho], quality: 85 }), prune());
doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });

fs.mkdirSync(path.dirname(saida), { recursive: true });
await io.write(saida, doc);

const root = doc.getRoot();
const tris = root.listMeshes().reduce((s, m) => s + m.listPrimitives().reduce((t, p) => t + (p.getIndices()?.getCount() ?? 0) / 3, 0), 0);
const b = getBounds(root.listScenes()[0]);
console.log(
  `${saida}: ${(antes / 1e6).toFixed(1)} MB → ${(fs.statSync(saida).size / 1e6).toFixed(2)} MB · ${Math.round(tris)} triângulos · ` +
    `${root.listAnimations().length} animação(ões) · tamanho ${b.max.map((v, i) => (v - b.min[i]).toFixed(2)).join(' × ')} m`,
);
