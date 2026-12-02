// Crowd preparation: preserve UV seams, normals and original texture resolution.
// A triangle target is a preference; the appearance error limit takes precedence.
// Attribute error must include UVs: position-only permissive reduction corrupts textures.
// node --max-old-space-size=8000 scripts/preparar-plateia.mjs source.glb output.glb [triangles] [error]
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { compactPrimitive, dedup, flatten, join, prune, textureCompress, weld } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';

const [source, output, triangles = '60000', error = '0.001', mode = 'seams'] = process.argv.slice(2);
if (!source || !output) throw new Error('Expected source and output GLB paths');
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const doc = await io.read(source);
await doc.transform(flatten(), join({ keepNamed: false }), weld(), dedup(), prune());
const root = doc.getRoot();
const count = () => root.listMeshes().flatMap(m => m.listPrimitives()).reduce((n, p) => n + p.getIndices().getCount() / 3, 0);
const before = count();
let measuredError = 0;
for (const mesh of root.listMeshes()) for (const primitive of mesh.listPrimitives()) {
  const position = primitive.getAttribute('POSITION'), index = primitive.getIndices();
  const normal = primitive.getAttribute('NORMAL'), uv = primitive.getAttribute('TEXCOORD_0');
  const stride = (normal ? 3 : 0) + (uv ? 2 : 0);
  const attributes = new Float32Array(position.getCount() * stride);
  const weights = [...(normal ? [0.5, 0.5, 0.5] : []), ...(uv ? [2, 2] : [])];
  const v = [];
  for (let i = 0; i < position.getCount(); i++) {
    let offset = i * stride;
    for (const attribute of [normal, uv]) if (attribute) {
      attribute.getElement(i, v);
      for (let k = 0; k < attribute.getElementSize(); k++) attributes[offset++] = v[k];
    }
  }
  const target = Math.min(index.getCount(), Math.floor(index.getCount() * Number(triangles) / before / 3) * 3);
  const [indices, actualError] = MeshoptSimplifier.simplifyWithAttributes(
    new Uint32Array(index.getArray()), new Float32Array(position.getArray()), 3,
    attributes, stride, weights, null, target, Number(error), mode === 'attributes' ? ['Permissive', 'LockBorder'] : ['LockBorder'],
  );
  index.setArray(indices); compactPrimitive(primitive);
  measuredError = Math.max(measuredError, actualError);
}
const geometryOnly = process.argv.includes('--geometry-only');
if (geometryOnly) {
  for (const texture of root.listTextures()) texture.dispose();
} else await doc.transform(textureCompress({ encoder: sharp, targetFormat: 'webp', lossless: true }));
// LODs share maps at runtime, so their UVs and tangent data are still required.
await doc.transform(prune({ keepAttributes: true }), dedup());
doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
root.setExtras({ ...root.getExtras(), crowdPreparation: {
  source: source.replaceAll('\\', '/'), sourceTriangles: before, triangles: count(),
  algorithm: 'simplifyWithAttributes', flags: mode === 'attributes' ? ['Permissive', 'LockBorder'] : ['LockBorder'], attributeWeights: { normal: 0.5, uv: 2 },
  errorLimit: Number(error), measuredError, textures: geometryOnly ? 'shared with detailed model at runtime' : 'lossless, original resolution',
} });
fs.mkdirSync(path.dirname(output), { recursive: true });
await io.write(output, doc);
console.log(JSON.stringify({ output, before, after: count(), measuredError, bytes: fs.statSync(output).size }));
