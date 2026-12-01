import * as THREE from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import type { Heraldica } from '../data/oponentes';
import { material, texturaHeraldica, type ModeloCavalo } from './Placeholders';

/**
 * Cavalo de referência (horse_riggedgame_ready, CC-BY) com animação.
 * O GLB traz UM clipe de 60 s com várias ações em sequência; os trechos que
 * fazem loop limpo foram medidos com scripts/_loop.mjs (ver game-progress.md).
 * O clipe não tem galope de verdade: usamos o trote acelerado.
 */
const TRECHOS = {
  parado: { de: 1.133, ate: 5.133, velocidadeNatural: 0 },
  passo: { de: 30.8, ate: 32.083, velocidadeNatural: 1.6 },
  trote: { de: 34.6, ate: 35.333, velocidadeNatural: 4.2 },
} as const;
type Trecho = keyof typeof TRECHOS;

/** Altura do topo das costas medida uma vez por modelo base. */
const medidas = new WeakMap<THREE.Object3D, { costasY: number; osso: string }>();

const _v = new THREE.Vector3();
const PONTO_SELA_Z = -0.08;

export class CavaloGLB implements ModeloCavalo {
  readonly raiz = new THREE.Group();
  readonly sela = new THREE.Object3D();
  private readonly modelo: THREE.Object3D;
  private readonly mixer: THREE.AnimationMixer;
  private readonly acoes = new Map<Trecho, THREE.AnimationAction>();
  private readonly pesos: Record<Trecho, number> = { parado: 1, passo: 0, trote: 0 };

  constructor(base: THREE.Object3D, tinta: string, heraldica: Heraldica) {
    this.raiz.name = 'cavalo';
    this.modelo = clone(base);
    this.raiz.add(this.modelo);

    this.modelo.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      m.castShadow = true;
      m.frustumCulled = false; // a caixa do SkinnedMesh não acompanha a animação
      m.material = materialPelagem(m.material as THREE.MeshStandardMaterial, tinta);
    });

    const clipe = (base.userData.animacoes as THREE.AnimationClip[])[0];
    this.mixer = new THREE.AnimationMixer(this.modelo);
    for (const [nome, t] of Object.entries(TRECHOS) as Array<[Trecho, (typeof TRECHOS)[Trecho]]>) {
      const sub = THREE.AnimationUtils.subclip(clipe, nome, Math.round(t.de * 60), Math.round(t.ate * 60), 60);
      const acao = this.mixer.clipAction(sub);
      acao.setEffectiveWeight(nome === 'parado' ? 1 : 0);
      acao.play();
      this.acoes.set(nome, acao);
    }
    this.mixer.update(0);
    this.modelo.updateMatrixWorld(true);

    const { costasY, osso } = medir(base, this.modelo);
    // Sela: posição no espaço do cavalo, depois presa ao osso da coluna
    // (o cavaleiro sobe e desce junto com o galope).
    this.sela.name = 'socket_saddle';
    this.sela.position.set(0, costasY + 0.05, PONTO_SELA_Z);
    this.raiz.add(this.sela);
    this.raiz.updateMatrixWorld(true);
    const ossoColuna = this.modelo.getObjectByName(osso);
    ossoColuna?.attach(this.sela);

    // Sela e manta com a heráldica (identificam o cavaleiro de longe).
    const couro = material('#3b2417', 0.6);
    const assento = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.08, 0.5), couro);
    assento.position.y = -0.03;
    const espaldar = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.22, 0.05), couro);
    espaldar.position.set(0, 0.07, -0.27);
    const cantil = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.18, 0.05), couro);
    cantil.position.set(0, 0.05, 0.23);
    // Manta: arco de cilindro aberto deitado ao longo do cavalo, cobrindo o
    // lombo e caindo pelos flancos (θ = π fica no topo depois da rotação).
    const raioManta = 0.33;
    const abertura = 1.95;
    const geoManta = new THREE.CylinderGeometry(raioManta, raioManta * 1.08, 0.9, 24, 1, true, Math.PI - abertura, abertura * 2);
    const manta = new THREE.Mesh(
      geoManta,
      new THREE.MeshStandardMaterial({ map: texturaHeraldica(heraldica), roughness: 0.95, side: THREE.DoubleSide }),
    );
    manta.rotation.x = Math.PI / 2;
    manta.position.set(0, -0.07 - raioManta, 0.02);
    // franja dourada na barra
    const franja = new THREE.Mesh(
      new THREE.CylinderGeometry(raioManta + 0.006, raioManta * 1.08 + 0.006, 0.9, 24, 1, true, Math.PI - abertura, 0.12),
      material('#c9a227', 0.5),
    );
    const franja2 = franja.clone();
    franja2.geometry = new THREE.CylinderGeometry(raioManta + 0.006, raioManta * 1.08 + 0.006, 0.9, 24, 1, true, Math.PI + abertura - 0.12, 0.12);
    manta.add(franja, franja2);
    for (const m of [assento, espaldar, cantil, manta]) {
      m.castShadow = true;
      // os filhos herdam a rotação do osso; compensamos para ficar alinhado ao cavalo
      this.sela.add(m);
    }
    this.alinharSela();
  }

  atualizar(dt: number, v: number): void {
    const alvo: Trecho = v < 0.4 ? 'parado' : v < 3 ? 'passo' : 'trote';
    const k = 1 - Math.exp(-dt * 6);
    for (const nome of Object.keys(this.pesos) as Trecho[]) {
      this.pesos[nome] += ((nome === alvo ? 1 : 0) - this.pesos[nome]) * k;
      const acao = this.acoes.get(nome)!;
      acao.setEffectiveWeight(this.pesos[nome]);
      const natural = TRECHOS[nome].velocidadeNatural;
      acao.setEffectiveTimeScale(natural > 0 ? THREE.MathUtils.clamp(v / natural, 0.6, nome === 'trote' ? 2.6 : 1.8) : 1);
    }
    this.mixer.update(dt);
  }

  dispose(): void {
    this.mixer.stopAllAction();
    this.raiz.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh && !(m as THREE.SkinnedMesh).isSkinnedMesh) m.geometry.dispose();
    });
  }

  /** O socket herdou a rotação do osso; zera para ficar no eixo do cavalo. */
  private alinharSela(): void {
    const pai = this.sela.parent;
    if (!pai) return;
    this.raiz.updateMatrixWorld(true);
    const qPai = pai.getWorldQuaternion(new THREE.Quaternion());
    const qRaiz = this.raiz.getWorldQuaternion(new THREE.Quaternion());
    this.sela.quaternion.copy(qPai.invert().multiply(qRaiz));
  }
}

/**
 * Pelagem: a textura original vira tons de cinza (mantém pelos, sombras e
 * detalhes) e é multiplicada pela cor do item. Assim a mesma textura serve
 * para baio, alazão, tordilho e murzelo. Um material por cor (cache).
 */
const cachePelagem = new Map<string, THREE.MeshStandardMaterial>();
function materialPelagem(base: THREE.MeshStandardMaterial, tinta: string): THREE.MeshStandardMaterial {
  const chave = `${base.uuid}|${tinta}`;
  const pronto = cachePelagem.get(chave);
  if (pronto) return pronto;
  const mat = base.clone();
  mat.color.set('#ffffff');
  mat.roughness = 0.75;
  mat.metalness = 0;
  const cor = new THREE.Color(tinta);
  // Cores escuras precisam de mais ganho para não virarem silhueta preta.
  const ganho = 1.9;
  mat.onBeforeCompile = (s) => {
    s.uniforms.uPelagem = { value: cor };
    s.fragmentShader = s.fragmentShader
      .replace('void main() {', 'uniform vec3 uPelagem;\nvoid main() {')
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        float lumPelo = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
        diffuseColor.rgb = clamp(uPelagem * lumPelo * ${ganho.toFixed(2)}, 0.0, 1.0);`,
      );
  };
  mat.customProgramCacheKey = () => 'pelagem';
  cachePelagem.set(chave, mat);
  return mat;
}

function medir(base: THREE.Object3D, instancia: THREE.Object3D): { costasY: number; osso: string } {
  const pronto = medidas.get(base);
  if (pronto) return pronto;
  // Raio de cima para baixo no ponto da sela acha o topo das costas.
  const ray = new THREE.Raycaster(new THREE.Vector3(0, 4, PONTO_SELA_Z), new THREE.Vector3(0, -1, 0));
  const hits = ray.intersectObject(instancia, true);
  const costasY = hits[0]?.point.y ?? 1.3;
  // Osso da coluna mais perto desse ponto.
  let melhor = { nome: '', d: Infinity };
  instancia.traverse((o) => {
    if (!(o as THREE.Bone).isBone || !/spine|pelvis/i.test(o.name)) return;
    const d = o.getWorldPosition(_v).distanceTo(new THREE.Vector3(0, costasY, PONTO_SELA_Z));
    if (d < melhor.d) melhor = { nome: o.name, d };
  });
  const r = { costasY, osso: melhor.nome };
  medidas.set(base, r);
  console.info(`[cavalo] costas em y=${costasY.toFixed(3)} m, sela presa ao osso "${r.osso}"`);
  return r;
}
