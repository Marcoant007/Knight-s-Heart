import { expect, test } from '@playwright/test';
import * as THREE from 'three';
import { vestirInterior } from '../src/assets/CorpoInterno';
import { Ragdoll, type Proporcao } from '../src/entities/Ragdoll';
import { iniciarRapier, Physics } from '../src/systems/Physics';

test.beforeAll(async () => { await iniciarRapier(); });

function montar(aberto: boolean, proporcao: Proporcao = { altura: 1, largura: 1 }) {
  const physics = new Physics(100);
  const ragdoll = new Ragdoll(physics, () => new THREE.Group(), proporcao);
  const corpos = physics.world.bodies.len();
  const colisores = physics.world.colliders.len();
  vestirInterior(ragdoll, aberto);
  // Filling the armor must not alter collisions or the rider's mass.
  expect(physics.world.bodies.len()).toBe(corpos);
  expect(physics.world.colliders.len()).toBe(colisores);
  ragdoll.posicionar(new THREE.Vector3(0, 1.38, -0.08), new THREE.Quaternion());
  ragdoll.sincronizarVisual();
  ragdoll.raiz.updateMatrixWorld(true);
  return { physics, ragdoll, dispose() { ragdoll.dispose(); physics.dispose(); } };
}

test('fallback de coifa e pescoço continua sólido se o GLB estiver indisponível', () => {
  const modelo = montar(true);
  try {
    const socket = modelo.ragdoll.sockets.get('socket_head')!;
    const rosto = socket.getObjectByName('corpo_interno_cabeca')!;
    // Sample both cheeks, the center of the face and the neck: no view through to the scenery.
    for (const [x, y] of [[-0.035, -0.04], [0.035, -0.04], [0, 0.035], [0, -0.105], [0, -0.17]]) {
      const origem = socket.localToWorld(new THREE.Vector3(x, y, 0.4));
      const direcao = new THREE.Vector3(0, 0, -1).transformDirection(socket.matrixWorld);
      const hits = new THREE.Raycaster(origem, direcao, 0, 0.5).intersectObject(rosto, true);
      expect(hits.length).toBeGreaterThan(0);
      expect(hits[0].distance).toBeLessThan(0.45);
    }
  } finally { modelo.dispose(); }
});

test('roupa cobre os membros e suas extremidades e acompanha cada osso na queda', () => {
  for (const proporcao of [{ altura: 0.92, largura: 0.8 }, { altura: 1.08, largura: 1.25 }]) {
    const modelo = montar(true, proporcao);
    try {
      for (const parte of modelo.ragdoll.partes.values()) {
        if (!parte.def.fim) continue;
        const roupa = parte.visual.getObjectByName(`acolchoado_${parte.def.id}`)!;
        const len = new THREE.Vector3(...parte.def.junta).distanceTo(new THREE.Vector3(...parte.def.fim));
        for (const y of [-len / 2, 0, len / 2]) {
          const origem = parte.visual.localToWorld(new THREE.Vector3(0, y, 0.5));
          const dir = new THREE.Vector3(0, 0, -1).transformDirection(parte.visual.matrixWorld);
          expect(new THREE.Raycaster(origem, dir).intersectObject(roupa).length).toBeGreaterThan(0);
        }
      }
      modelo.ragdoll.derrubar(new THREE.Vector3(2, 1, 0), new THREE.Vector3(0, 1.7, 0), 'tronco');
      for (let i = 0; i < 30; i++) modelo.physics.step(1 / 60);
      modelo.ragdoll.sincronizarVisual();
      modelo.ragdoll.raiz.updateMatrixWorld(true);
      const cabeca = modelo.ragdoll.raiz.getObjectByName('corpo_interno_cabeca')!;
      const socket = modelo.ragdoll.sockets.get('socket_head')!;
      expect(cabeca.getWorldPosition(new THREE.Vector3()).distanceTo(socket.getWorldPosition(new THREE.Vector3()))).toBeLessThan(1e-6);
      for (const parte of modelo.ragdoll.partes.values()) {
        const roupa = parte.visual.getObjectByName(`acolchoado_${parte.def.id}`);
        if (!roupa) continue;
        expect(roupa.getWorldPosition(new THREE.Vector3()).distanceTo(parte.visual.getWorldPosition(new THREE.Vector3()))).toBeLessThan(1e-6);
      }
    } finally { modelo.dispose(); }
  }
});

test('cabeça fica contida nos elmos fechados e cresce junto com a altura', () => {
  const limites: THREE.Vector3[] = [];
  for (const altura of [0.92, 1.08]) {
    const modelo = montar(false, { altura, largura: 1.25 });
    try {
      const cabeca = modelo.ragdoll.raiz.getObjectByName('corpo_interno_cabeca')!;
      // Measure in head space, independent of the rider's mounted pose.
      const copia = cabeca.clone();
      // The flared gorget rests over the breastplate, outside the helmet cavity.
      copia.getObjectByName('gola_acolchoada')?.removeFromParent();
      copia.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(copia);
      expect(box.max.x).toBeLessThan(0.09 * altura);
      expect(box.max.z).toBeLessThan(0.095 * altura);
      expect(box.max.y).toBeLessThan(0.105 * altura);
      limites.push(box.getSize(new THREE.Vector3()));
    } finally { modelo.dispose(); }
  }
  expect(limites[1].x / limites[0].x).toBeCloseTo(1.08 / 0.92, 5);
  expect(limites[1].y / limites[0].y).toBeCloseTo(1.08 / 0.92, 5);
});
