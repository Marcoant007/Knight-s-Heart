// Copy the supplied pack byte for byte. No geometry or material processing.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const source = path.resolve(process.argv[2] ?? 'knights_heart_trofeus/knights_heart_trofeus');
const destination = path.resolve('public/models/trofeus');
const manifest = JSON.parse(fs.readFileSync(path.join(source, 'manifest.json'), 'utf8'));
if (manifest.trophies.length !== 80) throw new Error('Expected exactly 80 trophies');
const indexes = new Set();
const assets = [];
for (const trophy of manifest.trophies) {
  if (!Number.isInteger(trophy.index) || trophy.index < 1 || trophy.index > 80 || indexes.has(trophy.index)) throw new Error('Invalid trophy index');
  if (!/^models\/[\w-]+\.glb$/.test(trophy.file)) throw new Error('Invalid trophy filename');
  indexes.add(trophy.index);
  const bytes = fs.readFileSync(path.join(source, trophy.file));
  if (bytes.length !== trophy.bytes) throw new Error(`Size mismatch: ${trophy.file}`);
  const gltf = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString('utf8'));
  const triangles = gltf.meshes.flatMap(m => m.primitives).reduce((n, p) => n + gltf.accessors[p.indices ?? p.attributes.POSITION].count / 3, 0);
  if (triangles !== trophy.triangles) throw new Error(`Triangle count mismatch: ${trophy.file}`);
  const output = path.join(destination, trophy.file);
  fs.mkdirSync(path.dirname(output), { recursive: true });
  fs.writeFileSync(output, bytes);
  assets.push({ index: trophy.index, leagueIndex: trophy.index - 1, file: trophy.file, bytes: bytes.length, triangles, sha256: crypto.createHash('sha256').update(bytes).digest('hex') });
}
for (const file of ['manifest.json', 'README.md']) fs.copyFileSync(path.join(source, file), path.join(destination, file));
fs.writeFileSync(path.join(destination, 'provenance.json'), JSON.stringify({
  source: path.relative(process.cwd(), source).replaceAll('\\', '/'),
  attribution: 'Pack knights_heart_trofeus fornecido pelo autor do jogo; modelos procedurais conforme README',
  license: 'Licença não informada no pack fornecido',
  modifications: 'Nenhuma. Arquivos GLB e manifesto copiados integralmente; index 1–80 associado à liga 0–79.',
  assets,
}, null, 2) + '\n');
console.log(`${assets.length} trophies copied unchanged (${(assets.reduce((n, a) => n + a.bytes, 0) / 1e6).toFixed(2)} MB)`);
