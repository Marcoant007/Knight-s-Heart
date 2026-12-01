import * as THREE from 'three';
import type { Ragdoll } from '../entities/Ragdoll';

/** Fit metal to measured cross sections of the supplied human mesh, in each bone's bind space. */
export function ajustarSobreCorpo(malhas: THREE.Object3D[], ragdoll: Ragdoll): void {
  const humano = ragdoll.raiz.getObjectByName('corpo_humano_completo') as THREE.SkinnedMesh | undefined;
  if (!humano) return;
  const passo = 0.06 * ragdoll.proporcao.altura;
  const secoes = new Map<string, THREE.Box3>();
  const v = new THREE.Vector3();
  const principal = (geo: THREE.BufferGeometry, i: number) => {
    const pesos = geo.getAttribute('skinWeight'), ossos = geo.getAttribute('skinIndex');
    let k = 0;
    for (let j = 1; j < 4; j++) if (pesos.getComponent(i, j) > pesos.getComponent(i, k)) k = j;
    return ossos.getComponent(i, k);
  };
  const indices = new Set<number>(humano.geometry.index ? Array.from(humano.geometry.index.array) : []);
  for (const i of indices) {
    const osso = principal(humano.geometry, i);
    v.fromBufferAttribute(humano.geometry.getAttribute('position'), i).applyMatrix4(humano.skeleton.boneInverses[osso]);
    const chave = `${osso}:${Math.floor(v.y / passo)}`;
    const box = secoes.get(chave) ?? new THREE.Box3();
    box.expandByPoint(v); secoes.set(chave, box);
  }
  for (const objeto of malhas) {
    const mesh = objeto as THREE.SkinnedMesh;
    const pos = mesh.geometry.getAttribute('position');
    const inversas = mesh.skeleton.boneInverses;
    const diretas = inversas.map((m) => m.clone().invert());
    for (let i = 0; i < pos.count; i++) {
      const osso = principal(mesh.geometry, i);
      v.fromBufferAttribute(pos, i).applyMatrix4(inversas[osso]);
      const bin = Math.floor(v.y / passo);
      const box = secoes.get(`${osso}:${bin}`) ?? secoes.get(`${osso}:${bin - 1}`) ?? secoes.get(`${osso}:${bin + 1}`);
      if (!box) continue;
      const cx = (box.min.x + box.max.x) / 2, cz = (box.min.z + box.max.z) / 2;
      const rx = Math.max(0.015, (box.max.x - box.min.x) / 2) + 0.012 * ragdoll.proporcao.altura;
      const rz = Math.max(0.015, (box.max.z - box.min.z) / 2) + 0.012 * ragdoll.proporcao.altura;
      const dx = v.x - cx, dz = v.z - cz;
      const raio = Math.hypot(dx / rx, dz / rz);
      if (raio > 0.02 && raio < 1) {
        v.x = cx + dx / raio; v.z = cz + dz / raio;
        v.applyMatrix4(diretas[osso]); pos.setXYZ(i, v.x, v.y, v.z);
      }
    }
    mesh.geometry.computeVertexNormals();
  }
}
