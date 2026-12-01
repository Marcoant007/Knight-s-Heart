import * as THREE from 'three';
import type { GameBus } from '../core/Events';
import { createSeededRandom } from '../utils/random';
import { GRUPO, grupos, RAPIER, type Physics } from './Physics';

const MAX_LASCAS = 48;
const LASCAS_POR_QUEBRA = 16;
const VIDA = 5;

type Lasca = { corpo: RAPIER.RigidBody; vida: number; escala: THREE.Vector3 };

const _m = new THREE.Matrix4();
const _p = new THREE.Vector3();
const _q = new THREE.Quaternion();

/**
 * Estilhaços da lança (física cosmética) e clarão do impacto. Reage aos
 * eventos `lance_break` e `lance_hit`; a lógica da justa não sabe que existe.
 */
export class Detritos {
  private readonly malha: THREE.InstancedMesh;
  private readonly lascas: Lasca[] = [];
  private readonly clarao: THREE.Sprite;
  private claraoVida = 0;
  private readonly rng = createSeededRandom(99);
  private readonly desinscrever: Array<() => void> = [];

  constructor(
    private readonly physics: Physics,
    cena: THREE.Scene,
    bus: GameBus,
  ) {
    this.malha = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshStandardMaterial({ color: '#d8b98a', roughness: 0.8 }),
      MAX_LASCAS,
    );
    this.malha.count = 0;
    this.malha.castShadow = true;
    this.malha.frustumCulled = false;
    cena.add(this.malha);

    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d')!;
    const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, 'rgba(255,255,240,1)');
    grad.addColorStop(0.35, 'rgba(255,220,140,0.8)');
    grad.addColorStop(1, 'rgba(255,180,80,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(c);
    this.clarao = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.clarao.visible = false;
    cena.add(this.clarao);

    this.desinscrever.push(
      bus.on('lance_break', (e) => this.estilhacar(e.ponto, e.direcao, e.forca)),
      bus.on('lance_hit', (e) => this.flash(e.ponto, 0.6 + Math.min(1, e.golpe.razao) * 0.8)),
    );
  }

  /** dt real (o clarão não deve congelar no hitstop); física já avançou. */
  atualizar(dtJogo: number, dtReal: number): void {
    for (let i = this.lascas.length - 1; i >= 0; i -= 1) {
      const l = this.lascas[i];
      l.vida -= dtJogo;
      if (l.vida <= 0) {
        this.physics.world.removeRigidBody(l.corpo);
        this.lascas.splice(i, 1);
      }
    }
    this.malha.count = this.lascas.length;
    this.lascas.forEach((l, i) => {
      const t = l.corpo.translation();
      const r = l.corpo.rotation();
      const encolhe = Math.min(1, l.vida / 0.6);
      _m.compose(_p.set(t.x, t.y, t.z), _q.set(r.x, r.y, r.z, r.w), l.escala.clone().multiplyScalar(encolhe));
      this.malha.setMatrixAt(i, _m);
    });
    this.malha.instanceMatrix.needsUpdate = true;

    if (this.claraoVida > 0) {
      this.claraoVida -= dtReal;
      const k = Math.max(0, this.claraoVida / 0.18);
      this.clarao.material.opacity = k;
      this.clarao.visible = k > 0;
    }
  }

  limpar(): void {
    for (const l of this.lascas) this.physics.world.removeRigidBody(l.corpo);
    this.lascas.length = 0;
    this.malha.count = 0;
  }

  dispose(): void {
    this.limpar();
    for (const d of this.desinscrever) d();
    this.malha.removeFromParent();
    this.clarao.removeFromParent();
  }

  private flash(p: { x: number; y: number; z: number }, tamanho: number): void {
    this.clarao.position.set(p.x, p.y, p.z);
    this.clarao.scale.setScalar(tamanho * 1.6);
    this.claraoVida = 0.18;
    this.clarao.visible = true;
  }

  private estilhacar(p: { x: number; y: number; z: number }, d: { x: number; y: number; z: number }, forca: number): void {
    const rng = this.rng;
    const n = LASCAS_POR_QUEBRA;
    for (let i = 0; i < n; i += 1) {
      if (this.lascas.length >= MAX_LASCAS) {
        const velha = this.lascas.shift()!;
        this.physics.world.removeRigidBody(velha.corpo);
      }
      const comprimento = 0.12 + rng() * 0.45;
      const esp = 0.015 + rng() * 0.025;
      const corpo = this.physics.world.createRigidBody(
        RAPIER.RigidBodyDesc.dynamic()
          .setTranslation(p.x - d.x * rng() * 0.8, p.y + (rng() - 0.5) * 0.1, p.z - d.z * rng() * 0.8)
          .setRotation(_q.setFromEuler(new THREE.Euler(rng() * 6, rng() * 6, rng() * 6)))
          .setLinearDamping(0.3)
          .setAngularDamping(0.2),
      );
      this.physics.world.createCollider(
        RAPIER.ColliderDesc.cuboid(esp / 2, esp / 2, comprimento / 2)
          .setDensity(500)
          .setRestitution(0.3)
          .setCollisionGroups(grupos(GRUPO.DETRITO, GRUPO.CHAO)),
        corpo,
      );
      const v = 3 + rng() * 5 * (0.6 + Math.min(1.5, forca));
      corpo.setLinvel({ x: -d.x * v * 0.6 + (rng() - 0.5) * 6, y: 1.5 + rng() * 4, z: -d.z * v * 0.6 + (rng() - 0.5) * 6 }, true);
      corpo.setAngvel({ x: (rng() - 0.5) * 30, y: (rng() - 0.5) * 30, z: (rng() - 0.5) * 30 }, true);
      this.lascas.push({ corpo, vida: VIDA * (0.6 + rng() * 0.4), escala: new THREE.Vector3(esp, esp, comprimento) });
    }
  }
}
