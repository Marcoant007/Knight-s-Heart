import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const directory = 'src/malha';
const reports = [];
for (const file of fs.readdirSync(directory).filter(f => f.endsWith('.glb'))) {
  const fd = fs.openSync(path.join(directory, file), 'r');
  try {
    const header = Buffer.alloc(20); fs.readSync(fd, header, 0, 20, 0);
    const jsonBytes = Buffer.alloc(header.readUInt32LE(12)); fs.readSync(fd, jsonBytes, 0, jsonBytes.length, 20);
    const gltf = JSON.parse(jsonBytes.toString('utf8'));
    const binaryStart = 20 + jsonBytes.length + 8;
    const images = [];
    for (const image of gltf.images ?? []) {
      const view = gltf.bufferViews[image.bufferView];
      const bytes = Buffer.alloc(view.byteLength); fs.readSync(fd, bytes, 0, bytes.length, binaryStart + (view.byteOffset ?? 0));
      const metadata = await sharp(bytes).metadata().catch(() => ({}));
      images.push({ name: image.name, mimeType: image.mimeType, bytes: bytes.length, width: metadata.width, height: metadata.height });
    }
    reports.push({ file, bytes: fs.fstatSync(fd).size, asset: gltf.asset,
      nodes: gltf.nodes?.map(n => ({ name: n.name, mesh: n.mesh, skin: n.skin, translation: n.translation, scale: n.scale, rotation: n.rotation })),
      meshes: gltf.meshes?.map(m => ({ name: m.name, primitives: m.primitives.map(p => ({
        triangles: gltf.accessors[p.indices ?? p.attributes.POSITION].count / 3,
        attributes: Object.keys(p.attributes), material: p.material,
        bounds: [gltf.accessors[p.attributes.POSITION].min, gltf.accessors[p.attributes.POSITION].max],
      })) })),
      materials: gltf.materials, images, skins: gltf.skins?.map(s => ({ name: s.name, joints: s.joints.length })),
    });
  } finally { fs.closeSync(fd); }
}
fs.mkdirSync('artifacts/captures',{recursive:true});
fs.writeFileSync('artifacts/captures/analise-malha.json', JSON.stringify(reports, null, 2));
console.log(JSON.stringify(reports.map(r=>({file:r.file,bytes:r.bytes,nodes:r.nodes?.length,meshes:r.meshes?.length,
  triangles:r.meshes?.reduce((s,m)=>s+m.primitives.reduce((n,p)=>n+p.triangles,0),0),
  samples:r.meshes?.slice(0,6),materials:r.materials,images:r.images,skins:r.skins,source:r.asset.extras})),null,2));
