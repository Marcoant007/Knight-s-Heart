import * as THREE from 'three';
import { Assets } from '../assets/Assets';
import { montarEscudo } from '../assets/Escudos';
import { forrarArmaduraOponente } from '../assets/ForroArmaduraOponente';
import type { CabecaId } from '../data/cabecas';
import type { LancaVisual, ModeloCavalo } from '../assets/Placeholders';
import type { Lado } from '../core/Events';
import { ESCALA_ELMO_BLOCOS_TALOS, type ModeloRef } from '../data/equipamentos';
import type { Heraldica } from '../data/oponentes';
import type { Zona } from '../game/rules';
import { GRUPO, grupos, RAPIER, type Physics } from '../systems/Physics';
import { Ragdoll, type ParteId, type Proporcao } from './Ragdoll';

export type VisualCavaleiro = {
  cabeca?: CabecaId;
  /** Preview in character creation only; equipped helmet stays saved. */
  semElmo?: boolean;
  /** Id em CORPOS (src/data/corpos.ts); sem ele, cápsulas de blocos + tabardo. */
  corpo?: string;
  /** Elmo comprado na loja: substitui o elmo próprio do corpo GLB. */
  elmoDaLoja?: boolean;
  /** Elmo recortado de outro corpo GLB (id em CORPOS): a cabeça daquele modelo vai no lugar. */
  elmoDeCorpo?: string;
  /** Altura e largura do corpo (personagem do jogador). */
  proporcao?: Proporcao;
  /** Veste o corpo interno (cabeça e roupa sob a armadura) mesmo do lado do rival: amigo no duelo. */
  interior?: boolean;
  cavalo: ModeloRef;
  lanca: ModeloRef;
  armadura: ModeloRef;
  elmo: ModeloRef;
  escudo: ModeloRef;
  heraldica: Heraldica;
};

export const PARTE_DA_ZONA: Record<Zona, ParteId> = {
  cabeca: 'cabeca',
  peito: 'tronco',
  escudo: 'antebracoE',
};

/** Direção de descanso da lança (erguida) no espaço do conjunto. */
const LANCA_ERGUIDA = new THREE.Vector3(0.1, 0.55, 1).normalize();
/** Lança baixada (em riste) antes da mira. */
const LANCA_EM_RISTE = new THREE.Vector3(0.32, 0.02, 1).normalize();
const Z = new THREE.Vector3(0, 0, 1);

const _v = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();

/**
 * Conjunto cavalo + cavaleiro numa faixa da pista. O movimento é roteirizado
 * (z e velocidade vêm da lógica da justa); só o cavaleiro é físico (ragdoll).
 */
export class Cavaleiro {
  readonly conjunto = new THREE.Group();
  readonly cavalo: ModeloCavalo;
  readonly ragdoll: Ragdoll;
  readonly lanca: LancaVisual;
  /** +1 corre para +Z, -1 corre para -Z. */
  readonly sentido: 1 | -1;
  z = 0;
  velocidade = 0;
  galopando = true;
  lancaQuebrada = false;

  private readonly direcaoLanca = new THREE.Vector3();
  private lancaSolta: RAPIER.RigidBody | null = null;
  private readonly socketLanca: THREE.Object3D;

  constructor(
    private readonly physics: Physics,
    private readonly cena: THREE.Scene,
    visual: VisualCavaleiro,
    readonly lado: Lado,
    readonly x: number,
    private readonly passadaMetros: () => number,
    comprimentoLanca: number,
    empunhaduraLanca: number,
  ) {
    this.sentido = lado === 'jogador' ? -1 : 1;
    this.conjunto.name = `conjunto_${lado}`;
    this.conjunto.position.x = x;
    this.conjunto.rotation.y = this.sentido === -1 ? Math.PI : 0;
    cena.add(this.conjunto);

    this.cavalo = Assets.cavalo(visual.cavalo, visual.heraldica);
    this.conjunto.add(this.cavalo.raiz);

    // Corpo GLB (src/data/corpos.ts): as cápsulas ficam invisíveis e servem de "ossos".
    const temCorpo = Assets.temCorpo(visual.corpo);
    this.ragdoll = new Ragdoll(
      physics,
      (def) => (temCorpo || def.id === 'cabeca' ? new THREE.Group() : Assets.parteCavaleiro(def, visual.armadura)),
      visual.proporcao,
    );
    this.ragdoll.raiz.name = `ragdoll_${lado}`;
    cena.add(this.ragdoll.raiz);
    const trocaElmo = visual.semElmo || visual.elmoDaLoja || !!visual.elmoDeCorpo;
    const aberto = !!visual.semElmo || (!temCorpo && !visual.elmoDeCorpo && visual.elmo.tipo === 'placeholder' && visual.elmo.variante === 0)
      || (visual.elmo.tipo === 'glb' && visual.elmo.aberto === true);
    if (lado === 'jogador' || visual.interior) Assets.vestirInterior(this.ragdoll, aberto, visual.cabeca);
    const corpo = temCorpo ? Assets.vestirCorpo(visual.corpo!, this.ragdoll, visual.armadura, trocaElmo ? 'loja' : 'propria') : null;

    if (!visual.semElmo && visual.elmoDeCorpo && Assets.vestirElmoDeCorpo(visual.elmoDeCorpo, this.ragdoll)) {
      // elmo de outro modelo já vestido (segue a cápsula da cabeça)
    } else if (!visual.semElmo && !corpo?.elmoProprio) {
      const elmo = Assets.elmo(visual.elmo, corpo ? ESCALA_ELMO_BLOCOS_TALOS : 1);
      elmo.scale.multiplyScalar(this.ragdoll.proporcao.altura);
      this.ragdoll.sockets.get('socket_head')!.add(elmo);
    }
    if (lado === 'oponente') forrarArmaduraOponente(this.ragdoll);
    if (!corpo) this.ragdoll.sockets.get('socket_torso')!.add(Assets.tabardo(visual.heraldica));
    montarEscudo(this.ragdoll, Assets.escudo(visual.escudo, visual.heraldica));

    this.lanca = Assets.lanca(visual.lanca, comprimentoLanca, empunhaduraLanca);
    this.socketLanca = this.ragdoll.sockets.get('socket_lance')!;
    this.socketLanca.add(this.lanca.raiz);
  }

  reiniciar(z: number): void {
    this.z = z;
    this.velocidade = 0;
    this.galopando = true;
    this.lancaQuebrada = false;
    this.lanca.frente.visible = true;
    this.lanca.toco.visible = false;
    if (this.lancaSolta) {
      this.physics.world.removeRigidBody(this.lancaSolta);
      this.lancaSolta = null;
      this.lanca.raiz.position.set(0, 0, 0);
      this.socketLanca.add(this.lanca.raiz);
    }
    this.conjunto.position.z = z;
    this.cavalo.atualizar(0, 0, this.passadaMetros());
    this.conjunto.updateMatrixWorld(true);
    this.cavalo.sela.getWorldPosition(_v);
    this.cavalo.sela.getWorldQuaternion(_q);
    this.ragdoll.posicionar(_v, _q);
    this.direcaoLanca.copy(LANCA_ERGUIDA).applyQuaternion(this.conjunto.quaternion);
    this.aplicarDirecaoLanca();
  }

  /** Movimento roteirizado + alvo cinemático da sela. Antes do passo físico. */
  atualizar(dt: number): void {
    this.z += this.sentido * this.velocidade * dt;
    this.conjunto.position.z = this.z;
    this.cavalo.atualizar(dt, this.velocidade, this.passadaMetros());
    this.conjunto.updateMatrixWorld(true);
    this.cavalo.sela.getWorldPosition(_v);
    this.cavalo.sela.getWorldQuaternion(_q);
    this.ragdoll.definirAlvoSela(_v, _q);
  }

  /** Depois do passo físico: visual do ragdoll e da lança solta. */
  aposFisica(): void {
    this.ragdoll.sincronizarVisual();
    if (this.lancaSolta) {
      const t = this.lancaSolta.translation();
      const r = this.lancaSolta.rotation();
      this.lanca.raiz.position.set(t.x, t.y, t.z);
      this.lanca.raiz.quaternion.set(r.x, r.y, r.z, r.w);
    } else {
      this.aplicarDirecaoLanca();
    }
  }

  /**
   * Aponta a lança. `progresso` 0 = erguida, 1 = em riste; com `alvo`,
   * aponta para o ponto do mundo. `suavidade` em 1/s.
   */
  apontarLanca(dt: number, progresso: number, alvo: THREE.Vector3 | null, suavidade = 8): void {
    if (this.lancaSolta) return;
    if (alvo) {
      this.pivoLanca(_v2);
      _v.copy(alvo).sub(_v2).normalize();
    } else {
      _v.copy(LANCA_ERGUIDA).lerp(LANCA_EM_RISTE, THREE.MathUtils.clamp(progresso, 0, 1)).normalize();
      _v.applyQuaternion(this.conjunto.quaternion);
    }
    const k = 1 - Math.exp(-suavidade * dt);
    this.direcaoLanca.lerp(_v, k).normalize();
  }

  pivoLanca(out: THREE.Vector3): THREE.Vector3 {
    this.socketLanca.updateWorldMatrix(true, false);
    return this.socketLanca.getWorldPosition(out);
  }

  pontaLanca(out: THREE.Vector3, alcance: number): THREE.Vector3 {
    return this.pivoLanca(out).addScaledVector(this.direcaoLanca, alcance);
  }

  direcaoDaLanca(out: THREE.Vector3): THREE.Vector3 {
    return out.copy(this.direcaoLanca);
  }

  /** Ponto do mundo de cada zona de alvo deste cavaleiro. */
  posicaoZona(zona: Zona, out: THREE.Vector3): THREE.Vector3 {
    if (zona === 'cabeca') return this.ragdoll.posicaoParte('cabeca', out).add(_v.set(0, 0.02, 0));
    if (zona === 'peito') {
      this.ragdoll.posicaoParte('tronco', out);
      return out.add(_v.set(0, 0.06, 0.16 * this.sentido));
    }
    const escudo = this.ragdoll.sockets.get('socket_left_arm')!;
    escudo.updateWorldMatrix(true, false);
    return escudo.getWorldPosition(out).add(_v.set(0, 0.02, 0.04 * this.sentido));
  }

  quebrarLanca(): void {
    if (this.lancaQuebrada) return;
    this.lancaQuebrada = true;
    this.lanca.frente.visible = false;
    this.lanca.toco.visible = true;
  }

  derrubar(impulso: THREE.Vector3, ponto: THREE.Vector3, zona: Zona | null): void {
    if (!this.ragdoll.montado) return;
    this.ragdoll.derrubar(impulso, ponto, zona ? PARTE_DA_ZONA[zona] : 'tronco');
    this.soltarLanca();
  }

  sacudir(impulso: THREE.Vector3, ponto: THREE.Vector3, zona: Zona): void {
    this.ragdoll.sacudir(impulso, ponto, PARTE_DA_ZONA[zona]);
  }

  get montado(): boolean {
    return this.ragdoll.montado;
  }

  dispose(): void {
    if (this.lancaSolta) this.physics.world.removeRigidBody(this.lancaSolta);
    this.ragdoll.dispose();
    this.cavalo.dispose();
    this.conjunto.removeFromParent();
    this.lanca.raiz.removeFromParent();
    // Geometrias/materiais criados só para este cavaleiro (os do cache de GLB ficam).
    descartarProprios(this.ragdoll.raiz);
    descartarProprios(this.lanca.raiz);
  }

  private aplicarDirecaoLanca(): void {
    // rotação local = (rotação do socket)⁻¹ · rotação desejada no mundo
    this.socketLanca.updateWorldMatrix(true, false);
    this.socketLanca.getWorldQuaternion(_q2).invert();
    _q.setFromUnitVectors(Z, this.direcaoLanca);
    this.lanca.raiz.quaternion.copy(_q2.multiply(_q));
  }

  private soltarLanca(): void {
    if (this.lancaSolta) return;
    this.lanca.raiz.updateWorldMatrix(true, false);
    const pos = this.lanca.raiz.getWorldPosition(new THREE.Vector3());
    const quat = this.lanca.raiz.getWorldQuaternion(new THREE.Quaternion());
    const alcance = this.lancaQuebrada ? 1.1 : 3.3;
    const corpo = this.physics.world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic().setTranslation(pos.x, pos.y, pos.z).setRotation(quat).setAngularDamping(0.4),
    );
    this.physics.world.createCollider(
      RAPIER.ColliderDesc.cuboid(0.05, 0.05, alcance / 2)
        .setTranslation(0, 0, alcance / 2 - 0.5)
        .setDensity(300)
        .setCollisionGroups(grupos(GRUPO.DETRITO, GRUPO.CHAO)),
      corpo,
    );
    corpo.setLinvel({ x: 0, y: 1, z: this.sentido * this.velocidade * 0.8 }, true);
    corpo.setAngvel({ x: 2 * this.sentido, y: 0.5, z: 0 }, true);
    this.lancaSolta = corpo;
    this.cena.attach(this.lanca.raiz);
  }
}

function descartarProprios(raiz: THREE.Object3D): void {
  const geometrias = new Set<THREE.BufferGeometry>();
  const materiais = new Set<THREE.Material>();
  const esqueletos = new Set<THREE.Skeleton>();
  raiz.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    if (m instanceof THREE.SkinnedMesh && m.geometry.userData.propria) esqueletos.add(m.skeleton);
    if (m.geometry.userData.propria) geometrias.add(m.geometry);
    for (const mat of Array.isArray(m.material) ? m.material : [m.material]) {
      if (mat.userData.propria) materiais.add(mat);
    }
  });
  for (const geo of geometrias) geo.dispose();
  for (const mat of materiais) mat.dispose();
  for (const esqueleto of esqueletos) esqueleto.dispose();
}
