import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { clone as clonarComEsqueleto } from 'three/addons/utils/SkeletonUtils.js';
import type { ModeloRef } from '../data/equipamentos';
import type { Heraldica } from '../data/oponentes';
import type { DefParte, Ragdoll } from '../entities/Ragdoll';
import { CORPOS } from '../data/corpos';
import { vestirCorpo } from './CorpoArticulado';
import { vestirInterior } from './CorpoInterno';
import { criarEscudoMedieval } from './Escudos';
import { acabamentoArmadura } from './Armaduras';
import { ARMADURAS } from '../data/armaduras';
import { CABECAS, CABECA_PADRAO, type CabecaId } from '../data/cabecas';
import {
  CavaloPlaceholder,
  criarElmo,
  texturaHeraldica,
  criarLanca,
  criarParteCavaleiro,
  criarQuintain,
  criarTabardo,
  type LancaVisual,
  type ModeloCavalo,
  type QuintainVisual,
} from './Placeholders';
import { CavaloGLB } from './CavaloGLB';

/**
 * Único ponto de acesso a modelos. Gameplay pede "um elmo com este ModeloRef"
 * e recebe um Object3D; se é primitiva ou GLB otimizado, não importa para ela.
 * GLBs precisam ser pré-carregados (`precarregar`) antes de montar a cena.
 */
const loader = new GLTFLoader();
loader.setMeshoptDecoder(MeshoptDecoder);
const cacheGlb = new Map<string, THREE.Group>();
const pendentes = new Map<string, Promise<THREE.Group>>();

export function carregarGlb(caminho: string): Promise<THREE.Group> {
  const pronto = cacheGlb.get(caminho);
  if (pronto) return Promise.resolve(pronto);
  let p = pendentes.get(caminho);
  if (!p) {
    p = loader.loadAsync(`${import.meta.env.BASE_URL}${caminho}`).then((gltf) => {
      gltf.scene.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) {
          o.castShadow = true;
          o.receiveShadow = true;
        }
      });
      gltf.scene.userData.animacoes = gltf.animations;
      cacheGlb.set(caminho, gltf.scene);
      return gltf.scene;
    });
    pendentes.set(caminho, p);
  }
  return p;
}

export async function precarregar(refs: ModeloRef[]): Promise<void> {
  await Promise.all(refs.filter((r) => r.tipo === 'glb').map((r) => carregarGlb((r as { caminho: string }).caminho)));
}

function instanciaGlb(caminho: string): THREE.Object3D {
  const base = cacheGlb.get(caminho);
  if (!base) {
    console.warn(`[assets] GLB não pré-carregado: ${caminho}; usando caixa provisória`);
    return new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 0.2), new THREE.MeshStandardMaterial({ color: '#ff00ff' }));
  }
  return clonarComEsqueleto(base);
}

/** Quanto a tinta do acabamento puxa a cor do material (0 = nada, 1 = cor pura). */
const FORCA_TINTA = 0.45;
const materiaisTingidos = new Map<string, THREE.Material>();

/** Troca os materiais por cópias tingidas (uma cópia por material + cor, reaproveitada). */
function tingir(modelo: THREE.Object3D, tinta: string): void {
  // Só o TOM da tinta: o canal mais forte vira 1, para bronze/ouro não escurecerem o aço.
  const pura = new THREE.Color(tinta);
  const maior = Math.max(pura.r, pura.g, pura.b, 0.001);
  pura.multiplyScalar(1 / maior);
  const cor = new THREE.Color('#ffffff').lerp(pura, FORCA_TINTA);
  modelo.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const trocar = (mat: THREE.Material): THREE.Material => {
      const chave = `${mat.uuid}@${tinta}`;
      let t = materiaisTingidos.get(chave);
      if (!t) {
        t = mat.clone();
        const std = t as THREE.MeshStandardMaterial;
        if (std.color) std.color.multiply(cor);
        materiaisTingidos.set(chave, t);
      }
      return t;
    };
    m.material = Array.isArray(m.material) ? m.material.map(trocar) : trocar(m.material);
  });
}

/** Aplica escala/posição/rotação declaradas na tabela de equipamentos. */
function ajustado(modelo: THREE.Object3D, ref: Extract<ModeloRef, { tipo: 'glb' }>): THREE.Object3D {
  if (ref.tinta) tingir(modelo, ref.tinta);
  const g = new THREE.Group();
  modelo.scale.setScalar(ref.escala ?? 1);
  if (ref.posicao) modelo.position.fromArray(ref.posicao);
  modelo.rotation.y = ref.rotY ?? 0;
  g.add(modelo);
  return g;
}

export const Assets = {
  vestirInterior(ragdoll: Ragdoll, aberto: boolean, cabeca: CabecaId = CABECA_PADRAO): void {
    const base = cacheGlb.get(CORPOS.humano.caminho);
    vestirInterior(ragdoll, aberto, cacheGlb.get(CABECAS[cabeca].caminho), !!base);
    if (base) {
      for (const objeto of vestirCorpo(base, ragdoll, CORPOS.humano, '#ffffff')) {
        const mesh = objeto as THREE.SkinnedMesh;
        mesh.name = 'corpo_humano_completo';
        const mat = mesh.material as THREE.MeshStandardMaterial;
        mat.map = mat.normalMap = mat.roughnessMap = mat.metalnessMap = null;
        mat.color.set('#544b3e'); mat.roughness = 1; mat.metalness = 0;
        const pos = mesh.geometry.getAttribute('position');
        const ossos = mesh.geometry.getAttribute('skinIndex'), pesos = mesh.geometry.getAttribute('skinWeight');
        const partes = [...ragdoll.partes.values()];
        const diretas = mesh.skeleton.boneInverses.map((m) => m.clone().invert());
        const ponto = new THREE.Vector3();
        const extremidadesCobertas = new Set<number>();
        for (let i = 0; i < pos.count; i++) {
          let k = 0;
          for (let j = 1; j < 4; j++) if (pesos.getComponent(i, j) > pesos.getComponent(i, k)) k = j;
          const osso = ossos.getComponent(i, k), def = partes[osso].def;
          if ((/^canela/.test(def.id) && pos.getY(i) < -0.86 * ragdoll.proporcao.altura)
            || (/^antebraco/.test(def.id) && Math.abs(pos.getX(i)) > 0.40 * ragdoll.proporcao.altura)) extremidadesCobertas.add(i);
          ponto.fromBufferAttribute(pos, i).applyMatrix4(mesh.skeleton.boneInverses[osso]);
          // A fitted underbody, with the armor's gloves and boots supplying the outer extremities.
          ponto.x *= 0.7; ponto.z *= 0.7;
          if (/^(antebraco|canela)/.test(def.id) && def.fim) {
            const comprimento = new THREE.Vector3(...def.fim).distanceTo(new THREE.Vector3(...def.junta));
            ponto.y = Math.min(ponto.y, comprimento / 2);
          }
          ponto.applyMatrix4(diretas[osso]); pos.setXYZ(i, ponto.x, ponto.y, ponto.z);
        }
        const idx = mesh.geometry.index!;
        const manter: number[] = [];
        for (let i = 0; i < idx.count; i += 3) {
          const tri = [idx.getX(i), idx.getX(i + 1), idx.getX(i + 2)];
          if (!tri.some((v) => extremidadesCobertas.has(v))) manter.push(...tri);
        }
        mesh.geometry.setIndex(manter);
        mesh.geometry.computeVertexNormals();
      }
    }
  },
  cabeca(id: CabecaId): THREE.Object3D {
    return instanciaGlb(CABECAS[id].caminho);
  },
  cavalo(ref: ModeloRef, heraldica: Heraldica): ModeloCavalo {
    const cor = ref.tipo === 'placeholder' ? ref.cor : (ref.cor ?? '#7a4a2c');
    if (ref.tipo === 'glb') {
      const base = cacheGlb.get(ref.caminho);
      if (base) return new CavaloGLB(base, cor, heraldica);
      console.warn(`[assets] cavalo GLB não pré-carregado: ${ref.caminho}; usando o de blocos`);
    }
    return new CavaloPlaceholder(cor, heraldica);
  },

  elmo(ref: ModeloRef, escalaBlocos = 1): THREE.Object3D {
    if (ref.tipo === 'glb') return ajustado(instanciaGlb(ref.caminho), ref);
    const elmo = criarElmo(ref.variante, ref.cor, ref.detalhe);
    elmo.scale.setScalar(escalaBlocos);
    return elmo;
  },

  /**
   * Veste o ragdoll com um corpo GLB (skinning nas cápsulas). Devolve null se
   * o modelo não estiver carregado — aí o chamador usa as cápsulas de blocos.
   * `cabeca`: 'propria' = elmo do modelo; 'loja' = tira a cabeça do modelo e
   * veste o elmo da loja por cima do corpo interno.
   */
  vestirCorpo(id: string, ragdoll: Ragdoll, armadura: ModeloRef, cabeca: 'propria' | 'loja' = 'propria'): { elmoProprio: boolean } | null {
    const forma = armadura.tipo === 'placeholder' ? armadura.formaArmadura : undefined;
    const origem = forma === undefined ? id : ARMADURAS[forma].corpo;
    const def = CORPOS[origem];
    const base = def && cacheGlb.get(def.caminho);
    if (!def || !base) {
      console.warn(`[assets] corpo "${id}" indisponível; usando cápsulas de blocos`);
      return null;
    }
    const tinta = armadura.tipo === 'placeholder' ? armadura.cor : (armadura.cor ?? '#ffffff');
    let elmoProprio = def.elmoProprio && cabeca === 'propria' && forma === undefined;
    const malhas = vestirCorpo(base, ragdoll, def, tinta, def.elmoProprio && !elmoProprio ? 'tirar' : 'manter');

    if (forma !== undefined) {
      acabamentoArmadura(malhas, ragdoll, forma, tinta);
      const perfil = ARMADURAS[forma];
      if ('torso' in perfil) {
        for (const objeto of malhas) {
          const geo = (objeto as THREE.Mesh).geometry;
          const ids = geo.getAttribute('skinIndex'), pesos = geo.getAttribute('skinWeight'), idx = geo.index!;
          const manter: number[] = [];
          for (let i = 0; i < idx.count; i += 3) {
            let tronco = 0;
            for (let j = 0; j < 3; j++) for (let k = 0; k < 4; k++) if (ids.getComponent(idx.getX(i + j), k) === 0) tronco += pesos.getComponent(idx.getX(i + j), k);
            if (tronco < 1.5) manter.push(idx.getX(i), idx.getX(i + 1), idx.getX(i + 2));
          }
          geo.setIndex(manter);
        }
        const modelo = instanciaGlb('models/cavaleiros/sentinel.glb');
        modelo.name = 'peitoral_sentinel';
        modelo.scale.set(0.34, 0.29, 0.50);
        modelo.position.y = 0.08;
        ragdoll.raiz.getObjectByName(`construcao_armadura_${forma}`)!.add(modelo);
      }
      if (cabeca === 'propria') elmoProprio = Assets.vestirElmoDeCorpo(id, ragdoll);
    }
    return { elmoProprio };
  },

  /**
   * Elmo tirado de outro corpo GLB: só os triângulos da cabeça daquele modelo,
   * presos à cápsula da cabeça deste ragdoll. false se o modelo não carregou.
   */
  vestirElmoDeCorpo(id: string, ragdoll: Ragdoll): boolean {
    const def = CORPOS[id];
    const base = def && cacheGlb.get(def.caminho);
    if (!def || !base) {
      console.warn(`[assets] elmo do corpo "${id}" indisponível`);
      return false;
    }
    const pecas = vestirCorpo(base, ragdoll, def, '#ffffff', 'so');
    // The Crusader has a tall crown and its own calibrated pivot. Its crest
    // must not be treated as the skull when fitting the Squire's rounded helmet.
    if (id !== 'vagabundo') return true;
    const elmo = new THREE.Group();
    elmo.name = `elmo_extraido_${id}`;
    const indiceCabeca = [...ragdoll.partes.keys()].indexOf('cabeca');
    const esqueletos = new Set<THREE.Skeleton>();
    for (const objeto of pecas) {
      const fonte = objeto as THREE.SkinnedMesh;
      // Bake only the retained helmet triangles into head space. The source
      // body's neck pivot is not the center of the player's new human head.
      const geo = fonte.geometry.toNonIndexed();
      geo.applyMatrix4(fonte.skeleton.boneInverses[indiceCabeca]);
      geo.deleteAttribute('skinIndex');
      geo.deleteAttribute('skinWeight');
      geo.userData.propria = true;
      const mesh = new THREE.Mesh(geo, fonte.material);
      mesh.castShadow = mesh.receiveShadow = true;
      elmo.add(mesh);
      fonte.geometry.dispose();
      esqueletos.add(fonte.skeleton);
      fonte.removeFromParent();
    }
    for (const esqueleto of esqueletos) esqueleto.dispose();
    const caixa = new THREE.Box3().setFromObject(elmo);
    if (!caixa.isEmpty()) {
      const altura = ragdoll.proporcao.altura;
      const cranio = new THREE.Box3();
      const ponto = new THREE.Vector3();
      for (const filho of elmo.children) {
        const pos = (filho as THREE.Mesh).geometry.getAttribute('position');
        for (let i = 0; i < pos.count; i++) {
          ponto.fromBufferAttribute(pos, i);
          if (ponto.y > caixa.max.y - 0.12 * altura && ponto.y < caixa.max.y - 0.025 * altura) cranio.expandByPoint(ponto);
        }
      }
      if (cranio.isEmpty()) cranio.copy(caixa);
      const tamanho = cranio.getSize(new THREE.Vector3());
      const centro = cranio.getCenter(new THREE.Vector3());
      const escala = Math.min(1.15, 0.18 * altura / tamanho.x, 0.225 * altura / tamanho.z);
      elmo.scale.setScalar(escala);
      elmo.position.set(-centro.x * escala, 0.105 * altura - caixa.max.y * escala, -centro.z * escala);
    }
    ragdoll.sockets.get('socket_head')!.add(elmo);
    return true;
  },

  /** Estátua da galeria (GLB já carregado com carregarGlb). */
  estatua(caminho: string): THREE.Object3D {
    return instanciaGlb(caminho);
  },

  temCorpo(id: string | undefined): boolean {
    return !!id && !!CORPOS[id] && cacheGlb.has(CORPOS[id].caminho);
  },

  escudo(ref: ModeloRef, heraldica: Heraldica): THREE.Object3D {
    if (ref.tipo === 'glb') return ajustado(instanciaGlb(ref.caminho), ref);
    return criarEscudoMedieval(ref.formaEscudo ?? [1, 2, 6, 8][ref.variante % 4], texturaHeraldica(heraldica), ref.cor);
  },

  lanca(ref: ModeloRef, comprimento: number, empunhadura: number): LancaVisual {
    if (ref.tipo === 'placeholder') return criarLanca(ref.variante, ref.cor, ref.detalhe, comprimento, empunhadura);
    return criarLanca(0, ref.cor ?? '#c9a46a', '#6b4a2b', comprimento, empunhadura);
  },

  parteCavaleiro(def: DefParte, armadura: ModeloRef): THREE.Object3D {
    const cor = armadura.tipo === 'placeholder' ? armadura.cor : (armadura.cor ?? '#b8bec4');
    return criarParteCavaleiro(def, cor);
  },

  tabardo(heraldica: Heraldica): THREE.Object3D {
    return criarTabardo(heraldica);
  },

  quintain(): QuintainVisual {
    return criarQuintain();
  },
};
