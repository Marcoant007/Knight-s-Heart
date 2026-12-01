import * as THREE from 'three';
import { CenarioTorneio } from '../src/world/CenarioTorneio';
import { Assets } from '../src/assets/Assets';
import { ASSETS_ARENA } from '../src/data/arena';

export function verificarArena() {
  const cenario = new CenarioTorneio(100);
  const camera = new THREE.PerspectiveCamera(50, 1.7, 0.1, 300);
  cenario.raiz.updateMatrixWorld(true);
  const setor = cenario.publico[0];
  const centro = setor.getWorldPosition(new THREE.Vector3());
  camera.position.copy(centro).add(new THREE.Vector3(0, 3, 0)); camera.updateMatrixWorld(true);
  cenario.atualizar(camera); const perto = setor.getCurrentLevel();
  camera.position.copy(centro).add(new THREE.Vector3(0, 3, 80)); camera.updateMatrixWorld(true);
  cenario.atualizar(camera); const longe = setor.getCurrentLevel();
  const geos = new Set<THREE.BufferGeometry>();
  cenario.raiz.traverse((o) => { if (o instanceof THREE.InstancedMesh) geos.add(o.geometry); });
  let descartadas = 0, cacheDescartado = 0;
  for (const geo of geos) geo.addEventListener('dispose', () => descartadas++);
  const base = Assets.estatua(ASSETS_ARENA.plebeus);
  const fontes = new Set<THREE.BufferGeometry>();
  base.traverse((o) => { if (o instanceof THREE.Mesh) fontes.add(o.geometry); });
  const aoDescartar = () => cacheDescartado++;
  for (const geo of fontes) geo.addEventListener('dispose', aoDescartar);
  cenario.dispose();
  for (const geo of fontes) geo.removeEventListener('dispose', aoDescartar);
  return { perto, longe, descartadas, proprias: geos.size, cacheDescartado, espectadores: cenario.stats.espectadores };
}
