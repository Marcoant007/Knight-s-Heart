import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { clone as clonarComEsqueleto } from 'three/addons/utils/SkeletonUtils.js';
import type { EncaixeElmo, ModeloRef } from '../data/equipamentos';
import type { Heraldica } from '../data/oponentes';
import type { DefParte, Ragdoll } from '../entities/Ragdoll';
import { CORPOS } from '../data/corpos';
import { vestirCorpo } from './CorpoArticulado';
import { vestirInterior } from './CorpoInterno';
import { criarGolaArticulada, revestirCorpoHumano } from './ForroArmadura';
import { vestirMalha } from './MalhaArmadura';
import { MALHA } from '../data/malha';
import { criarEscudoMedieval } from './Escudos';
import { acabamentoArmadura } from './Armaduras';
import { ARMADURAS } from '../data/armaduras';
import { CABECAS, CABECA_PADRAO, type CabecaId } from '../data/cabecas';
import { AJUSTES_ELMOS_CORPO } from '../data/ajustesElmos';
import {
  CavaloPlaceholder,
  criarElmo,
  texturaHeraldica,
  criarParteCavaleiro,
  criarQuintain,
  criarTabardo,
  type LancaVisual,
  type ModeloCavalo,
  type QuintainVisual,
} from './Placeholders';
import { CavaloGLB } from './CavaloGLB';
import { criarLancaEstilo, criarLancaGlb, ESTILO_POR_VARIANTE } from './Lancas';
import { FORMAS } from '../data/catalogo';

/**
 * Único ponto de acesso a modelos. Gameplay pede "um elmo com este ModeloRef"
 * e recebe um Object3D; se é primitiva ou GLB otimizado, não importa para ela.
 * GLBs precisam ser pré-carregados (`precarregar`) antes de montar a cena.
 */
const loader = new GLTFLoader();
loader.setMeshoptDecoder(MeshoptDecoder);
const cacheGlb = new Map<string, THREE.Group>();
const pendentes = new Map<string, Promise<THREE.Group>>();
const residentes = new Map<string, number>();

/** Leases for scenery-only files; equipment resources remain owned by their existing cache. */
export async function reterCenario(caminhos: readonly string[]): Promise<() => void> {
  const unicos = [...new Set(caminhos)];
  for (const p of unicos) residentes.set(p, (residentes.get(p) ?? 0) + 1);
  let liberado = false;
  const liberar = () => {
    if (liberado) return; liberado = true;
    for (const p of unicos) {
      const n = (residentes.get(p) ?? 1) - 1;
      if (n > 0) { residentes.set(p, n); continue; }
      residentes.delete(p);
      if (!p.startsWith('models/arena/') && !p.startsWith('models/cenario/estatua_')) continue;
      const base = cacheGlb.get(p); cacheGlb.delete(p); pendentes.delete(p);
      const recursos = new Set<THREE.BufferGeometry | THREE.Material | THREE.Texture>();
      base?.traverse(o => {
        if (!(o instanceof THREE.Mesh)) return;
        recursos.add(o.geometry);
        for (const mat of Array.isArray(o.material) ? o.material : [o.material]) {
          recursos.add(mat);
          for (const value of Object.values(mat)) if (value instanceof THREE.Texture) recursos.add(value);
        }
      });
      for (const recurso of recursos) recurso.dispose();
    }
  };
  try { await Promise.all(unicos.map(carregarGlb)); return liberar; }
  catch (error) { liberar(); throw error; }
}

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
    }).catch((erro: unknown) => {
      // A transient asset failure must not poison future requests for this GLB.
      pendentes.delete(caminho);
      throw erro;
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
  if (ref.escalaXYZ) modelo.scale.multiply(new THREE.Vector3(...ref.escalaXYZ));
  if (ref.posicao) modelo.position.fromArray(ref.posicao);
  modelo.rotation.y = ref.rotY ?? 0;
  if (ref.encaixe) encaixar(modelo, ref.encaixe);
  g.add(modelo);
  return g;
}

/** Régua dos elmos: mede o modelo (já girado) e o põe na largura e altura padrão. */
function encaixar(modelo: THREE.Object3D, e: EncaixeElmo): void {
  modelo.scale.setScalar(1);
  modelo.position.set(0, 0, 0);
  modelo.updateMatrixWorld(true);
  const caixa = new THREE.Box3().setFromObject(modelo, true);
  const tamanho = caixa.getSize(new THREE.Vector3());
  const centro = caixa.getCenter(new THREE.Vector3());
  const k = e.largura / Math.max(tamanho.x, 1e-6);
  const ky = e.altura === undefined ? k : e.altura / Math.max(tamanho.y, 1e-6);
  const kz = e.profundidade === undefined ? k : e.profundidade / Math.max(tamanho.z, 1e-6);
  // Os limites já estão no referencial girado: a correção por eixo pertence ao
  // contêiner, não aos eixos originais de um GLB que pode estar virado de lado.
  const matriz = new THREE.Matrix4().makeScale(k, ky, kz).multiply(modelo.matrix);
  matriz.setPosition(-centro.x * k, e.base - caixa.min.y * ky, -centro.z * kz + (e.frente ?? 0));
  matriz.decompose(modelo.position, modelo.quaternion, modelo.scale);
}

export const Assets = {
  vestirInterior(ragdoll: Ragdoll, aberto: boolean, cabeca: CabecaId = CABECA_PADRAO): void {
    const base = cacheGlb.get(CORPOS.humano.caminho);
    vestirInterior(ragdoll, aberto, cacheGlb.get(CABECAS[cabeca].caminho), !!base);
    if (base) {
      for (const objeto of vestirCorpo(base, ragdoll, CORPOS.humano, '#ffffff')) {
        const mesh = objeto as THREE.SkinnedMesh;
        mesh.name = 'corpo_humano_completo';
        revestirCorpoHumano(mesh, ragdoll);
      }
      criarGolaArticulada(ragdoll);
      const camisa=cacheGlb.get(MALHA.camisa),partes=cacheGlb.get(MALHA.partes);
      if(camisa&&partes)vestirMalha(ragdoll,camisa,partes);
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
    if (ref.tipo === 'glb') {
      const base=instanciaGlb(ref.caminho);
      const modelo=ref.parte ? base.getObjectByName(ref.parte) : base;
      if(!modelo)throw new Error(`Componente de elmo inexistente: ${ref.parte}`);
      return ajustado(modelo,ref);
    }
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
      const perfil = ARMADURAS[forma];
      acabamentoArmadura(malhas, ragdoll, forma, tinta, 'paletaOriginal' in perfil && perfil.paletaOriginal);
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
    const ajuste = AJUSTES_ELMOS_CORPO[id];
    const altura = ragdoll.proporcao.altura;
    if (ajuste?.limiteX) {
      for (const filho of elmo.children) {
        const geo=(filho as THREE.Mesh).geometry, pos=geo.getAttribute('position'), manter:number[]=[];
        for(let i=0;i<pos.count;i+=3) {
          if([i,i+1,i+2].every(v=>pos.getX(v)>=ajuste.limiteX![0]*altura&&pos.getX(v)<=ajuste.limiteX![1]*altura)) manter.push(i,i+1,i+2);
        }
        geo.setIndex(manter);
      }
    }
    const caixa = new THREE.Box3().setFromObject(elmo);
    if (id === 'vagabundo' && !caixa.isEmpty()) {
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
    if (ajuste) {
      elmo.scale.multiply(new THREE.Vector3(...ajuste.escala));
      elmo.position.add(new THREE.Vector3(...ajuste.posicao).multiplyScalar(altura));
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
    if (ref.tipo === 'placeholder') {
      const estilo = (ref.formaLanca !== undefined ? FORMAS.lanca[ref.formaLanca]?.lanca : undefined) ?? ESTILO_POR_VARIANTE[ref.variante % 4];
      return criarLancaEstilo(estilo, ref.cor, ref.detalhe, comprimento, empunhadura);
    }
    const base = cacheGlb.get(ref.caminho);
    if (base) return criarLancaGlb(base, ref, comprimento, empunhadura);
    console.warn(`[assets] lança GLB não pré-carregada: ${ref.caminho}; usando a de madeira`);
    return criarLancaEstilo(ESTILO_POR_VARIANTE[0], ref.cor ?? '#c9a46a', '#6b4a2b', comprimento, empunhadura);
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
