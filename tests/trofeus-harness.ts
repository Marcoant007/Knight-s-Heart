import * as THREE from 'three';
import { Assets } from '../src/assets/Assets';
import { MATERIAIS_DE_METAL } from '../src/data/trofeus';
import { montarTrofeu, descartarTrofeu, mostrarTrofeuGirando, pararTrofeuGirando } from '../src/assets/Trofeus';

export async function conferirModelo(liga: number) {
  const a = await montarTrofeu(liga), b = await montarTrofeu(liga);
  const source = Assets.estatua(a.userData.caminho);
  const meshes = (root: THREE.Object3D) => {
    const list: THREE.Mesh[] = []; root.traverse(o => { if (o instanceof THREE.Mesh) list.push(o); }); return list;
  };
  // O pedestal da categoria é extra; a estátua do pacote é o filho "estatua".
  const originals = meshes(source), clones = meshes(a.getObjectByName('estatua')!), repeated = meshes(b.getObjectByName('estatua')!);
  let disposed = 0;
  const resources = new Set<THREE.BufferGeometry | THREE.Material>();
  for (const m of originals) {
    resources.add(m.geometry);
    for (const mat of Array.isArray(m.material) ? m.material : [m.material]) resources.add(mat);
  }
  const listener = () => disposed++;
  for (const resource of resources) resource.addEventListener('dispose', listener);
  const box = new THREE.Box3().setFromObject(a);
  const result = {
    index: a.userData.indiceManifesto, path: a.userData.caminho,
    triangles: clones.reduce((n, m) => n + (m.geometry.index?.count ?? m.geometry.getAttribute('position').count) / 3, 0),
    height: box.max.y - box.min.y, minY: box.min.y,
    originalGeometry: clones.every((m, i) => m.geometry === originals[i].geometry),
    // Madeira, pedra, tinta e gemas continuam os materiais do GLB; só o metal ganha o acabamento da liga.
    originalMaterials: clones.every((m, i) => MATERIAIS_DE_METAL.has((m.material as THREE.Material).name) ? m.material !== originals[i].material : m.material === originals[i].material),
    sharedFinish: clones.every((m, i) => m.material === repeated[i].material),
    sharedCache: clones.every((m, i) => m.geometry === repeated[i].geometry),
  };
  descartarTrofeu(a); descartarTrofeu(b);
  for (const resource of resources) resource.removeEventListener('dispose', listener);
  return { ...result, disposed };
}

/** A delayed first load must never replace a later selection or reopen a closed preview. */
export async function conferirTrocaRapida() {
  const container = document.createElement('div');
  container.style.cssText = 'width:300px;height:300px;position:fixed;inset:0'; document.body.appendChild(container);
  const first = mostrarTrofeuGirando(container, 65);
  const second = mostrarTrofeuGirando(container, 79);
  await Promise.all([first, second]);
  const selected = container.dataset.modeloTrofeu;
  const canvas = container.querySelector('canvas');
  await mostrarTrofeuGirando(container, 0);
  const reused = canvas === container.querySelector('canvas');
  const pending = mostrarTrofeuGirando(container, 70);
  pararTrofeuGirando(); container.remove(); await pending;
  return { selected, reused, stopped: !canvas?.isConnected };
}
