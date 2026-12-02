import * as THREE from 'three';
import { EnvironmentKit } from '../src/world/environments/EnvironmentKit';
import { ArenaEnvironment } from '../src/world/environments/ArenaEnvironment';
import { ARENA_PROFILES, ARENA_THEMES } from '../src/data/ambientes';
import { texturaHeraldica } from '../src/assets/Placeholders';

export function conferirBatchesDeslocados() {
  const parent = new THREE.Group(); parent.position.set(300, 4, -30);
  const kit = new EnvironmentKit(ARENA_PROFILES.ROYAL); parent.add(kit.root);
  const crest = { primaria: '#123456', secundaria: '#eeddbb', padrao: 'chefe' as const };
  const shared = texturaHeraldica(crest); let sharedDisposed = 0;
  const onDispose = () => sharedDisposed++; shared.addEventListener('dispose', onDispose);
  kit.house(3, -2, 7, 8, 2); kit.fence(-6, 4, 15); kit.tree(8, 3);
  kit.flag(1,0,4,4,crest);
  parent.updateMatrixWorld(true);
  const before = new THREE.Box3().setFromObject(kit.root); kit.finish(); parent.updateMatrixWorld(true);
  const after = new THREE.Box3().setFromObject(kit.root);
  const difference = before.min.distanceTo(after.min) + before.max.distanceTo(after.max);
  let batches = 0, disposed = 0;
  const geometry = new Set<THREE.BufferGeometry>();
  kit.root.traverse(o => { if (o instanceof THREE.Mesh) geometry.add(o.geometry); if (o instanceof THREE.InstancedMesh) batches++; });
  for (const geo of geometry) geo.addEventListener('dispose', () => disposed++);
  kit.dispose(); kit.dispose();
  shared.removeEventListener('dispose', onDispose);
  return { difference, batches, disposed, geometry: geometry.size, sharedDisposed };
}

export async function conferirTemas() {
  const results = [];
  for (const theme of ARENA_THEMES) {
    const environment = await ArenaEnvironment.load(ARENA_PROFILES[theme], 100);
    let instances = 0, invalid = 0;
    environment.root.traverse(o => {
      if (o instanceof THREE.InstancedMesh) instances++;
      if (!(o instanceof THREE.Mesh)) return;
      const pos = o.geometry.getAttribute('position');
      // Every buffer used by the render must contain finite coordinates.
      for (let i = 0; i < pos.count; i++) if (![pos.getX(i), pos.getY(i), pos.getZ(i)].every(Number.isFinite)) invalid++;
    });
    const protectedHeights = [-6, 0, 6].flatMap(x => [-50, 0, 50].map(z => environment.groundHeight(x, z)));
    const bounds = new THREE.Box3().setFromObject(environment.root).getSize(new THREE.Vector3());
    results.push({ theme, stats: environment.stats, modules: environment.architecture.modules, instances, invalid, protectedHeights, bounds: bounds.toArray(), tiers: environment.upperCrowds.length + 1 });
    environment.dispose();
  }
  return results;
}
