import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { clone as clonarComEsqueleto } from 'three/addons/utils/SkeletonUtils.js';
import type { ModeloRef } from '../data/equipamentos';
import type { Heraldica } from '../data/oponentes';
import type { DefParte, Ragdoll } from '../entities/Ragdoll';
import { CORPOS } from '../data/corpos';
import { criarCapuz, vestirCorpo } from './CorpoArticulado';
import {
  CavaloPlaceholder,
  criarElmo,
  criarEscudo,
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

/** Aplica escala/posição/rotação declaradas na tabela de equipamentos. */
function ajustado(modelo: THREE.Object3D, ref: Extract<ModeloRef, { tipo: 'glb' }>): THREE.Object3D {
  const g = new THREE.Group();
  modelo.scale.setScalar(ref.escala ?? 1);
  if (ref.posicao) modelo.position.fromArray(ref.posicao);
  modelo.rotation.y = ref.rotY ?? 0;
  g.add(modelo);
  return g;
}

export const Assets = {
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
   * Veste o ragdoll com um corpo GLB (skinning nas cápsulas). Devolve false se
   * o modelo não estiver carregado — aí o chamador usa as cápsulas de blocos.
   */
  vestirCorpo(id: string, ragdoll: Ragdoll, armadura: ModeloRef, elmoDaLoja = false): { elmoProprio: boolean } | null {
    const def = CORPOS[id];
    const base = def && cacheGlb.get(def.caminho);
    if (!def || !base) {
      console.warn(`[assets] corpo "${id}" indisponível; usando cápsulas de blocos`);
      return null;
    }
    const tinta = armadura.tipo === 'placeholder' ? armadura.cor : (armadura.cor ?? '#ffffff');
    const elmoProprio = def.elmoProprio && !elmoDaLoja;
    vestirCorpo(base, ragdoll, def, tinta, def.elmoProprio && !elmoProprio);
    if (!elmoProprio) ragdoll.sockets.get('socket_head')!.add(criarCapuz());
    return { elmoProprio };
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
    return criarEscudo(ref.variante, heraldica);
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
