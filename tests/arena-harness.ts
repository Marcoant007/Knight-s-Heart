import * as THREE from 'three';
import { ArenaEnvironment } from '../src/world/environments/ArenaEnvironment';
import { ARENA_PROFILES } from '../src/data/ambientes';
import { Assets } from '../src/assets/Assets';
import { ASSETS_ARENA } from '../src/data/arena';

export async function verificarArena() {
  const environment = await ArenaEnvironment.load(ARENA_PROFILES.ROYAL, 100);
  const cenario = environment.crowd;
  const camera = new THREE.PerspectiveCamera(50, 1.7, 0.1, 300);
  cenario.raiz.updateMatrixWorld(true);
  const instancias: THREE.InstancedMesh[] = [];
  let lods = 0;
  cenario.raiz.traverse((o) => {
    if (o instanceof THREE.InstancedMesh) instancias.push(o);
    if (o instanceof THREE.LOD) lods++;
  });
  const materiais = new Set<THREE.Material>();
  const geos = new Set<THREE.BufferGeometry>();
  let limitesInvalidos = 0, visiveisDescartados = 0, semUv = 0;
  const matriz = new THREE.Matrix4(), caixa = new THREE.Box3(), frustum = new THREE.Frustum();
  for (const mesh of instancias) {
    geos.add(mesh.geometry);
    for (const mat of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) materiais.add(mat);
    if (!mesh.geometry.getAttribute('uv')) semUv++;
    mesh.geometry.computeBoundingBox();
    const limite = mesh.boundingBox!.clone().expandByScalar(0.00001);
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, matriz);
      caixa.copy(mesh.geometry.boundingBox!).applyMatrix4(matriz);
      if (!limite.containsBox(caixa)) limitesInvalidos++;
    }
  }
  // Follow the whole track in both directions, including the former 26 m LOD boundary.
  for (const direcao of [-1, 1]) for (let z = -50; z <= 50; z += 2) {
    camera.position.set(2, 3, z); camera.lookAt(0, 2, z + direcao * 15); camera.updateMatrixWorld(true);
    frustum.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    for (const mesh of instancias) for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, matriz); matriz.premultiply(mesh.matrixWorld);
      caixa.copy(mesh.geometry.boundingBox!).applyMatrix4(matriz);
      if (frustum.intersectsBox(caixa) && !frustum.intersectsObject(mesh)) visiveisDescartados++;
    }
  }
  let descartadas = 0, cacheDescartado = 0;
  for (const geo of geos) geo.addEventListener('dispose', () => descartadas++);
  const base = Assets.estatua(ASSETS_ARENA.plebeus);
  const fontes = new Set<THREE.BufferGeometry>();
  base.traverse((o) => { if (o instanceof THREE.Mesh) fontes.add(o.geometry); });
  const aoDescartar = () => cacheDescartado++;
  for (const geo of fontes) geo.addEventListener('dispose', aoDescartar);
  environment.dispose();
  for (const geo of fontes) geo.removeEventListener('dispose', aoDescartar);
  return { lods, limitesInvalidos, visiveisDescartados, semUv, materiais: materiais.size, lotes: instancias.length, descartadas, proprias: geos.size, cacheDescartado, espectadores: cenario.stats.espectadores };
}
