import * as THREE from 'three';
import { GRUPO, grupos, RAPIER, type Physics } from '../systems/Physics';

/**
 * Cavaleiro como ragdoll de verdade (Rapier): 10 cápsulas ligadas por juntas
 * esféricas. Montado, o tronco fica preso à SELA (corpo cinemático que segue o
 * cavalo) por uma junta esférica, e um controlador PD de velocidade angular
 * segura a pose de montaria. Na derrubada a junta da sela é removida e o
 * controlador passa a só respeitar limites de articulação (corpo mole).
 *
 * Espaço "do conjunto" (jouster): +Z para frente, +Y para cima, direita = -X.
 */
export type ParteId =
  | 'tronco'
  | 'cabeca'
  | 'bracoD'
  | 'antebracoD'
  | 'bracoE'
  | 'antebracoE'
  | 'coxaD'
  | 'canelaD'
  | 'coxaE'
  | 'canelaE';

type V3 = [number, number, number];

type DefParte = {
  id: ParteId;
  pai: ParteId | 'sela';
  /** Ponto da junta com o pai (espaço do conjunto). */
  junta: V3;
  /** Cápsula de `junta` até `fim`, ou esfera em `centro`. */
  fim?: V3;
  centro?: V3;
  raio: number;
  /** Desvio máximo da pose de repouso quando mole (rad). */
  limite: number;
};

/** Topo da sela no espaço do conjunto (o cavalo expõe um socket aqui). */
export const SELA_LOCAL = new THREE.Vector3(0, 1.38, -0.08);

export const PARTES: DefParte[] = [
  { id: 'tronco', pai: 'sela', junta: [0, 1.42, -0.1], fim: [0, 1.93, -0.04], raio: 0.17, limite: Math.PI },
  { id: 'cabeca', pai: 'tronco', junta: [0, 1.95, -0.03], centro: [0, 2.08, -0.01], raio: 0.12, limite: 0.7 },
  { id: 'bracoD', pai: 'tronco', junta: [-0.22, 1.85, -0.05], fim: [-0.28, 1.6, 0.08], raio: 0.065, limite: 1.6 },
  { id: 'antebracoD', pai: 'bracoD', junta: [-0.28, 1.6, 0.08], fim: [-0.18, 1.55, 0.36], raio: 0.055, limite: 1.3 },
  { id: 'bracoE', pai: 'tronco', junta: [0.22, 1.85, -0.05], fim: [0.3, 1.61, 0.06], raio: 0.065, limite: 1.6 },
  { id: 'antebracoE', pai: 'bracoE', junta: [0.3, 1.61, 0.06], fim: [0.17, 1.54, 0.32], raio: 0.055, limite: 1.3 },
  { id: 'coxaD', pai: 'tronco', junta: [-0.11, 1.39, -0.1], fim: [-0.41, 1.14, 0.2], raio: 0.085, limite: 1.4 },
  { id: 'canelaD', pai: 'coxaD', junta: [-0.41, 1.14, 0.2], fim: [-0.43, 0.72, 0.06], raio: 0.065, limite: 1.2 },
  { id: 'coxaE', pai: 'tronco', junta: [0.11, 1.39, -0.1], fim: [0.41, 1.14, 0.2], raio: 0.085, limite: 1.4 },
  { id: 'canelaE', pai: 'coxaE', junta: [0.41, 1.14, 0.2], fim: [0.43, 0.72, 0.06], raio: 0.065, limite: 1.2 },
];

/** Sockets de equipamento (espaço do conjunto) e a parte que os carrega. */
export const SOCKETS: Record<string, { parte: ParteId; pos: V3; rotY?: number }> = {
  socket_head: { parte: 'cabeca', pos: [0, 2.08, -0.01] },
  socket_torso: { parte: 'tronco', pos: [0, 1.68, -0.07] },
  socket_left_arm: { parte: 'antebracoE', pos: [0.31, 1.58, 0.2], rotY: 0.65 },
  socket_lance: { parte: 'tronco', pos: [-0.18, 1.55, 0.36] },
};

/** Altura (escala do corpo inteiro, a partir da sela) e largura (grossura dos membros). */
export type Proporcao = { altura: number; largura: number };
export const PROPORCAO_PADRAO: Proporcao = { altura: 1, largura: 1 };

const escalarPonto = (p: V3, k: number): V3 => [
  SELA_LOCAL.x + (p[0] - SELA_LOCAL.x) * k,
  SELA_LOCAL.y + (p[1] - SELA_LOCAL.y) * k,
  SELA_LOCAL.z + (p[2] - SELA_LOCAL.z) * k,
];

/** Partes com a proporção aplicada (a sela fica onde está; o resto cresce a partir dela). */
export function partesEscaladas(pr: Proporcao): DefParte[] {
  return PARTES.map((d) => ({
    ...d,
    junta: escalarPonto(d.junta, pr.altura),
    fim: d.fim && escalarPonto(d.fim, pr.altura),
    centro: d.centro && escalarPonto(d.centro, pr.altura),
    raio: d.raio * pr.altura * (d.id === 'cabeca' ? 1 : pr.largura),
  }));
}

const DENSIDADE = 650;
const GANHO_MONTADO = 18;
const GANHO_SACUDIDA = 3;
const TONUS_MOLE = 0.15;
const RIGIDEZ_LIMITE = 14;

type ParteRuntime = {
  def: DefParte;
  corpo: RAPIER.RigidBody;
  visual: THREE.Object3D;
  /** Pose de repouso relativa à sela. */
  repousoPos: THREE.Vector3;
  repousoQuat: THREE.Quaternion;
  /** Rotação de repouso relativa ao pai: qPai⁻¹ · qFilho. */
  qRel: THREE.Quaternion;
  junta: RAPIER.ImpulseJoint | null;
};

const _q = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _qE = new THREE.Quaternion();
const _v = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _w = new THREE.Vector3();
const _m = new THREE.Matrix4();
const _m2 = new THREE.Matrix4();
const _one = new THREE.Vector3(1, 1, 1);
const Y = new THREE.Vector3(0, 1, 0);

export class Ragdoll {
  /** Contêiner das partes visuais (ficam em espaço de mundo). */
  readonly raiz = new THREE.Group();
  readonly partes = new Map<ParteId, ParteRuntime>();
  readonly sockets = new Map<string, THREE.Object3D>();
  montado = true;

  private readonly sela: RAPIER.RigidBody;
  private readonly selaAnteriorPos = new THREE.Vector3();
  private readonly selaAnteriorQuat = new THREE.Quaternion();
  private readonly selaAlvoPos = new THREE.Vector3();
  private readonly selaAlvoQuat = new THREE.Quaternion();
  private sacudida = 0;
  private readonly remover: () => void;

  readonly proporcao: Proporcao;

  constructor(
    private readonly physics: Physics,
    criarVisual: (def: DefParte) => THREE.Object3D,
    proporcao: Proporcao = PROPORCAO_PADRAO,
  ) {
    this.proporcao = { ...proporcao };
    const world = physics.world;
    this.sela = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased());

    for (const def of partesEscaladas(proporcao)) {
      const { pos, quat } = repousoLocal(def);
      const desc = RAPIER.RigidBodyDesc.dynamic()
        .setLinearDamping(0.05)
        .setAngularDamping(0.6)
        .setCanSleep(false);
      const corpo = world.createRigidBody(desc);
      const altura = def.fim ? _v.fromArray(def.fim).distanceTo(_v2.fromArray(def.junta)) : 0;
      const colisor = def.fim
        ? RAPIER.ColliderDesc.capsule(Math.max(0.01, altura / 2 - def.raio), def.raio)
        : RAPIER.ColliderDesc.ball(def.raio);
      colisor
        .setDensity(DENSIDADE)
        .setFriction(0.8)
        .setRestitution(0.1)
        .setCollisionGroups(grupos(GRUPO.CAVALEIRO, GRUPO.CHAO));
      world.createCollider(colisor, corpo);

      const visual = criarVisual(def);
      visual.name = `parte_${def.id}`;
      this.raiz.add(visual);
      this.partes.set(def.id, {
        def,
        corpo,
        visual,
        repousoPos: pos,
        repousoQuat: quat,
        qRel: new THREE.Quaternion(),
        junta: null,
      });
    }

    for (const p of this.partes.values()) {
      const paiQuat = p.def.pai === 'sela' ? new THREE.Quaternion() : this.partes.get(p.def.pai)!.repousoQuat;
      p.qRel.copy(paiQuat).invert().multiply(p.repousoQuat);
    }

    for (const [nome, s] of Object.entries(SOCKETS)) {
      const parte = this.partes.get(s.parte)!;
      const socket = new THREE.Object3D();
      socket.name = nome;
      // socket no espaço da parte = repouso⁻¹ · socket(conjunto→sela)
      _m.compose(parte.repousoPos, parte.repousoQuat, _one).invert();
      _m2.compose(
        _v.fromArray(escalarPonto(s.pos, proporcao.altura)).sub(SELA_LOCAL),
        _q.setFromAxisAngle(Y, s.rotY ?? 0),
        _one,
      );
      _m.multiply(_m2).decompose(socket.position, socket.quaternion, socket.scale);
      parte.visual.add(socket);
      this.sockets.set(nome, socket);
    }

    this.remover = physics.antesDoPasso((dt, fracao) => this.antesDoPasso(dt, fracao));
  }

  /** Teleporta tudo para a pose de montaria sobre a sela e recria a junta. */
  posicionar(selaPos: THREE.Vector3, selaQuat: THREE.Quaternion): void {
    this.selaAnteriorPos.copy(selaPos);
    this.selaAlvoPos.copy(selaPos);
    this.selaAnteriorQuat.copy(selaQuat);
    this.selaAlvoQuat.copy(selaQuat);
    this.sela.setTranslation(selaPos, true);
    this.sela.setRotation(selaQuat, true);
    this.sela.setNextKinematicTranslation(selaPos);
    this.sela.setNextKinematicRotation(selaQuat);

    for (const p of this.partes.values()) {
      _v.copy(p.repousoPos).applyQuaternion(selaQuat).add(selaPos);
      _q.copy(selaQuat).multiply(p.repousoQuat);
      p.corpo.setTranslation(_v, true);
      p.corpo.setRotation(_q, true);
      p.corpo.setLinvel({ x: 0, y: 0, z: 0 }, true);
      p.corpo.setAngvel({ x: 0, y: 0, z: 0 }, true);
      p.corpo.resetForces(true);
      p.corpo.resetTorques(true);
    }

    for (const p of this.partes.values()) {
      if (p.junta) this.physics.world.removeImpulseJoint(p.junta, true);
      p.junta = null;
    }
    for (const p of this.partes.values()) {
      const pai = p.def.pai === 'sela' ? this.sela : this.partes.get(p.def.pai)!.corpo;
      const ponto = _v.fromArray(p.def.junta).sub(SELA_LOCAL).applyQuaternion(selaQuat).add(selaPos);
      const a1 = paraLocal(pai, ponto, new THREE.Vector3());
      const a2 = paraLocal(p.corpo, ponto, new THREE.Vector3());
      const dados = RAPIER.JointData.spherical(a1, a2);
      p.junta = this.physics.world.createImpulseJoint(dados, pai, p.corpo, true);
    }
    this.montado = true;
    this.sacudida = 0;
    this.sincronizarVisual();
  }

  /** Chamado a cada frame com a pose atual do socket da sela do cavalo. */
  definirAlvoSela(pos: THREE.Vector3, quat: THREE.Quaternion): void {
    this.selaAnteriorPos.copy(this.selaAlvoPos);
    this.selaAnteriorQuat.copy(this.selaAlvoQuat);
    this.selaAlvoPos.copy(pos);
    this.selaAlvoQuat.copy(quat);
  }

  /** Rompe a junta da sela e solta o corpo, aplicando o impulso do golpe. */
  derrubar(impulso: THREE.Vector3, ponto: THREE.Vector3, parte: ParteId): void {
    if (!this.montado) return;
    const tronco = this.partes.get('tronco')!;
    if (tronco.junta) {
      this.physics.world.removeImpulseJoint(tronco.junta, true);
      tronco.junta = null;
    }
    this.montado = false;
    this.aplicarImpulso(impulso, ponto, parte);
  }

  /** Golpe que não derruba: o corpo balança e o controlador o recompõe. */
  sacudir(impulso: THREE.Vector3, ponto: THREE.Vector3, parte: ParteId): void {
    this.sacudida = 0.45;
    this.aplicarImpulso(impulso, ponto, parte);
  }

  posicaoParte(id: ParteId, out: THREE.Vector3): THREE.Vector3 {
    const t = this.partes.get(id)!.corpo.translation();
    return out.set(t.x, t.y, t.z);
  }

  velocidadeTronco(out: THREE.Vector3): THREE.Vector3 {
    const v = this.partes.get('tronco')!.corpo.linvel();
    return out.set(v.x, v.y, v.z);
  }

  /** Copia as poses físicas para os visuais. Chamar depois do passo físico. */
  sincronizarVisual(): void {
    for (const p of this.partes.values()) {
      const t = p.corpo.translation();
      const r = p.corpo.rotation();
      p.visual.position.set(t.x, t.y, t.z);
      p.visual.quaternion.set(r.x, r.y, r.z, r.w);
    }
  }

  dispose(): void {
    this.remover();
    const world = this.physics.world;
    for (const p of this.partes.values()) {
      if (p.junta) world.removeImpulseJoint(p.junta, false);
      world.removeRigidBody(p.corpo);
    }
    world.removeRigidBody(this.sela);
    this.raiz.removeFromParent();
  }

  private aplicarImpulso(impulso: THREE.Vector3, ponto: THREE.Vector3, parte: ParteId): void {
    const corpo = this.partes.get(parte)!.corpo;
    corpo.applyImpulseAtPoint(impulso, ponto, true);
  }

  private antesDoPasso(dt: number, fracao: number): void {
    _v.lerpVectors(this.selaAnteriorPos, this.selaAlvoPos, fracao);
    _q.slerpQuaternions(this.selaAnteriorQuat, this.selaAlvoQuat, fracao);
    this.sela.setNextKinematicTranslation(_v);
    this.sela.setNextKinematicRotation(_q);
    if (fracao >= 1) {
      this.selaAnteriorPos.copy(this.selaAlvoPos);
      this.selaAnteriorQuat.copy(this.selaAlvoQuat);
    }

    if (this.sacudida > 0) this.sacudida -= dt;
    const ganho = this.montado ? (this.sacudida > 0 ? GANHO_SACUDIDA : GANHO_MONTADO) : TONUS_MOLE;
    const mistura = this.montado ? 0.5 : 1;

    for (const p of this.partes.values()) {
      const paiCorpo = p.def.pai === 'sela' ? (this.montado ? this.sela : null) : this.partes.get(p.def.pai)!.corpo;
      if (!paiCorpo) continue;
      const rp = paiCorpo.rotation();
      const rc = p.corpo.rotation();
      _q.set(rp.x, rp.y, rp.z, rp.w).multiply(p.qRel); // alvo em mundo
      _q2.set(rc.x, rc.y, rc.z, rc.w);
      _qE.copy(_q).multiply(_q2.invert()); // erro = alvo · atual⁻¹
      if (_qE.w < 0) _qE.set(-_qE.x, -_qE.y, -_qE.z, -_qE.w);
      const angulo = 2 * Math.acos(Math.min(1, _qE.w));
      if (angulo < 1e-4) continue;
      const s = Math.sin(angulo / 2);
      _v2.set(_qE.x / s, _qE.y / s, _qE.z / s);

      const wp = paiCorpo.angvel();
      const wc = p.corpo.angvel();
      if (this.montado) {
        _w.set(wp.x, wp.y, wp.z).addScaledVector(_v2, angulo * ganho);
        _w.set(wc.x + (_w.x - wc.x) * mistura, wc.y + (_w.y - wc.y) * mistura, wc.z + (_w.z - wc.z) * mistura);
      } else {
        const excesso = Math.max(0, angulo - p.def.limite);
        _w.set(wc.x + (wp.x - wc.x) * 0.04, wc.y + (wp.y - wc.y) * 0.04, wc.z + (wp.z - wc.z) * 0.04);
        _w.addScaledVector(_v2, (angulo * ganho + excesso * RIGIDEZ_LIMITE) * dt * 10);
      }
      p.corpo.setAngvel(_w, true);
    }
  }
}

function repousoLocal(def: DefParte): { pos: THREE.Vector3; quat: THREE.Quaternion } {
  if (def.fim) {
    const a = new THREE.Vector3().fromArray(def.junta);
    const b = new THREE.Vector3().fromArray(def.fim);
    const pos = a.clone().add(b).multiplyScalar(0.5).sub(SELA_LOCAL);
    const quat = new THREE.Quaternion().setFromUnitVectors(Y, b.sub(a).normalize());
    return { pos, quat };
  }
  return { pos: new THREE.Vector3().fromArray(def.centro!).sub(SELA_LOCAL), quat: new THREE.Quaternion() };
}

function paraLocal(corpo: RAPIER.RigidBody, pontoMundo: THREE.Vector3, out: THREE.Vector3): THREE.Vector3 {
  const t = corpo.translation();
  const r = corpo.rotation();
  _q2.set(r.x, r.y, r.z, r.w).invert();
  return out.set(pontoMundo.x - t.x, pontoMundo.y - t.y, pontoMundo.z - t.z).applyQuaternion(_q2);
}

export type { DefParte };
