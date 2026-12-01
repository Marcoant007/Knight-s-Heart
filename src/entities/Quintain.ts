import * as THREE from 'three';
import { Assets } from '../assets/Assets';
import type { QuintainVisual } from '../assets/Placeholders';

/**
 * Alvo de treino: poste com braço giratório. Um lado tem o escudo-alvo, o
 * outro um saco de areia. Golpe forte gira o braço para longe; golpe fraco
 * faz o braço voltar e o saco acerta o cavaleiro.
 */
export class Quintain {
  readonly visual: QuintainVisual;
  private angulo = Math.PI / 2;
  private velocidadeAngular = 0;
  private golpeAgendado = -1;
  private aoGolpear: (() => void) | null = null;

  constructor(cena: THREE.Scene, x: number, z: number) {
    this.visual = Assets.quintain();
    this.visual.raiz.position.set(x, 0, z);
    this.visual.escudo.rotation.y = -Math.PI / 2;
    cena.add(this.visual.raiz);
    this.reiniciar();
  }

  reiniciar(): void {
    this.angulo = Math.PI / 2;
    this.velocidadeAngular = 0;
    this.golpeAgendado = -1;
    this.aoGolpear = null;
    this.visual.braco.rotation.y = this.angulo;
  }

  posicaoAlvo(out: THREE.Vector3): THREE.Vector3 {
    this.visual.escudo.updateWorldMatrix(true, false);
    return this.visual.escudo.getWorldPosition(out).add(new THREE.Vector3(0, 0.05, 0.03));
  }

  /** Golpe forte: gira para longe do cavaleiro. */
  girar(velocidadeAngular: number): void {
    this.velocidadeAngular = velocidadeAngular;
  }

  /** Golpe fraco: o braço volta e o saco acerta em `atraso` segundos. */
  revidar(atraso: number, aoGolpear: () => void): void {
    this.velocidadeAngular = -Math.PI / Math.max(0.1, atraso);
    this.golpeAgendado = atraso;
    this.aoGolpear = aoGolpear;
  }

  atualizar(dt: number): void {
    this.angulo += this.velocidadeAngular * dt;
    this.velocidadeAngular *= Math.exp(-0.6 * dt);
    this.visual.braco.rotation.y = this.angulo;
    if (this.golpeAgendado > 0) {
      this.golpeAgendado -= dt;
      if (this.golpeAgendado <= 0) {
        this.velocidadeAngular *= 0.2;
        this.aoGolpear?.();
        this.aoGolpear = null;
      }
    }
  }

  posicaoSaco(out: THREE.Vector3): THREE.Vector3 {
    this.visual.saco.updateWorldMatrix(true, false);
    return this.visual.saco.getWorldPosition(out);
  }
}
