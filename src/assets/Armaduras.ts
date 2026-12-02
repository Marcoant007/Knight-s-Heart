import * as THREE from 'three';
import type { Ragdoll } from '../entities/Ragdoll';

/** Keep the real asset's original surfaces; construction comes from actual 3D meshes. */
export function acabamentoArmadura(malhas: THREE.Object3D[], ragdoll: Ragdoll, forma: number, cor: string, paletaOriginal=false): void {
  for (const objeto of malhas) {
    const mat = (objeto as THREE.SkinnedMesh).material as THREE.MeshStandardMaterial;
    if (!paletaOriginal) mat.color.lerp(new THREE.Color(cor), 0.08);
  }
  const grupo = new THREE.Group();
  grupo.name = `construcao_armadura_${forma}`;
  grupo.scale.set(ragdoll.proporcao.altura * ragdoll.proporcao.largura, ragdoll.proporcao.altura, ragdoll.proporcao.altura * ragdoll.proporcao.largura);
  ragdoll.partes.get('tronco')!.visual.add(grupo);
}
