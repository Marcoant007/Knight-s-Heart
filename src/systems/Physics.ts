import RAPIER from '@dimforge/rapier3d-compat';

export { RAPIER };

/** Grupos de colisão (16 bits de pertença << 16 | 16 bits de filtro). */
export const GRUPO = {
  CHAO: 0x0001,
  CAVALEIRO: 0x0002,
  DETRITO: 0x0004,
} as const;

export function grupos(pertence: number, colideCom: number): number {
  return ((pertence & 0xffff) << 16) | (colideCom & 0xffff);
}

let inicializado: Promise<void> | null = null;

export function iniciarRapier(): Promise<void> {
  inicializado ??= RAPIER.init();
  return inicializado;
}

/**
 * Mundo físico só para efeitos: ragdoll dos cavaleiros e estilhaços de lança.
 * A carga em si é roteirizada; a física não decide quem vence.
 */
export class Physics {
  readonly world: RAPIER.World;
  private readonly maxSubstep = 1 / 60;
  private onBeforeStep: Array<(dt: number, fracao: number) => void> = [];

  constructor(comprimentoPista: number) {
    this.world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });

    const chao = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0, -0.5, 0));
    this.world.createCollider(
      RAPIER.ColliderDesc.cuboid(60, 0.5, comprimentoPista)
        .setFriction(0.9)
        .setRestitution(0.05)
        .setCollisionGroups(grupos(GRUPO.CHAO, GRUPO.CAVALEIRO | GRUPO.DETRITO)),
      chao,
    );
  }

  /** Colisor estático da barreira central (tilt). */
  adicionarBarreira(altura: number, espessura: number, comprimento: number): void {
    const corpo = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0, altura / 2, 0));
    this.world.createCollider(
      RAPIER.ColliderDesc.cuboid(espessura / 2, altura / 2, comprimento / 2)
        .setFriction(0.6)
        .setCollisionGroups(grupos(GRUPO.CHAO, GRUPO.CAVALEIRO | GRUPO.DETRITO)),
      corpo,
    );
  }

  /** `fracao` vai de 1/n a 1 entre os sub-passos do frame (para interpolar alvos cinemáticos). */
  antesDoPasso(fn: (dt: number, fracao: number) => void): () => void {
    this.onBeforeStep.push(fn);
    return () => {
      this.onBeforeStep = this.onBeforeStep.filter((f) => f !== fn);
    };
  }

  /** Avança a simulação por `dt` segundos de jogo (já com câmera lenta aplicada). */
  step(dt: number): void {
    if (dt <= 0) return;
    const passos = Math.max(1, Math.ceil(dt / this.maxSubstep));
    const sub = dt / passos;
    this.world.timestep = sub;
    for (let i = 0; i < passos; i += 1) {
      for (const fn of this.onBeforeStep) fn(sub, (i + 1) / passos);
      this.world.step();
    }
  }

  dispose(): void {
    this.world.free();
  }
}
