import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { cfg } from '../config/balanceamento';
import { CORPOS, type DefCorpo } from '../data/corpos';
import { CORPO_JOGADOR, ELMO_DO_CORPO, ESCALA_ELMO_BLOCOS_TALOS, HERALDICA_JOGADOR, type Item } from '../data/equipamentos';
import { Assets } from './Assets';
import { Ragdoll, SELA_LOCAL } from '../entities/Ragdoll';
import { Physics } from '../systems/Physics';
import type { Heraldica } from '../data/oponentes';
import { chaveBrasao } from './Brasao';

/** Brasão do jogador nas fotos de escudo e cavalo (manta). */
let heraldica: Heraldica = HERALDICA_JOGADOR;
export function definirHeraldicaRetratos(h: Heraldica): void {
  heraldica = h;
}

/**
 * Fotos dos itens da loja: cada item é montado com o MESMO modelo usado na
 * justa e fotografado num renderizador pequeno à parte. Ficam em cache (data URL).
 *
 * Enquadramento: `dir` = de onde a câmera olha (+Z = frente do cavaleiro,
 * +X = esquerda dele). Ajustável aqui sem mexer no resto.
 */
const TAMANHO = 192;
const FOV = 28;

const DIRECAO: Record<Item['slot'], THREE.Vector3> = {
  elmo: new THREE.Vector3(0.55, 0.2, 1),
  armadura: new THREE.Vector3(0.45, 0.15, 1),
  escudo: new THREE.Vector3(1, 0.25, 0.35),
  lanca: new THREE.Vector3(1, 0.5, 0.15),
  cavalo: new THREE.Vector3(1, 0.3, 0.55),
};

const cache = new Map<string, Promise<string>>();
let fila: Promise<unknown> = Promise.resolve();
let palco: { renderer: THREE.WebGLRenderer; cena: THREE.Scene; camera: THREE.PerspectiveCamera } | null = null;

const _caixa = new THREE.Box3();
const _esfera = new THREE.Sphere();

/** Foto do item (PNG em data URL). Uma por quadro, para não travar a tela. */
export function retrato(it: Item): Promise<string> {
  const chave = it.slot === 'escudo' || it.slot === 'cavalo' ? `${it.id}@${chaveBrasao(heraldica)}` : it.id;
  let p = cache.get(chave);
  if (!p) {
    p = fila.then(() => new Promise<string>((ok) => requestAnimationFrame(() => ok(fotografar(it)))));
    fila = p.catch(() => undefined);
    cache.set(chave, p);
  }
  return p;
}

/**
 * Foto de um objeto qualquer (ex.: troféu), com o mesmo palco e a mesma fila.
 * `criar` monta o objeto; `descartar` libera depois da foto.
 */
export function fotoObjeto(chave: string, criar: () => { objeto: THREE.Object3D; descartar: () => void } | Promise<{ objeto: THREE.Object3D; descartar: () => void }>, direcao: THREE.Vector3, tamanho = TAMANHO, perfil: 'padrao' | 'trofeu' = 'padrao'): Promise<string> {
  let p = cache.get(chave);
  if (!p) {
    p = fila.then(async () => {
      const { objeto, descartar } = await criar();
      await new Promise<void>(ok => requestAnimationFrame(() => ok()));
      return fotografarObjeto({ objeto, foco: null, descartar }, direcao, tamanho, perfil);
    }).catch(error => { cache.delete(chave); throw error; });
    fila = p.catch(() => undefined);
    cache.set(chave, p);
  }
  return p;
}

/** Esquece fotos cuja chave começa com o prefixo (ex.: quando chega um modelo novo). */
export function esquecerFotos(prefixo: string): void {
  for (const k of [...cache.keys()]) if (k.startsWith(prefixo)) cache.delete(k);
}

function montarPalco(): NonNullable<typeof palco> {
  if (palco) return palco;
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  renderer.setSize(TAMANHO, TAMANHO, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;
  renderer.setClearColor(0x000000, 0);
  const cena = new THREE.Scene();
  cena.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
  const sol = new THREE.DirectionalLight('#fff4e0', 2.2);
  sol.position.set(2, 4, 3);
  cena.add(sol, new THREE.HemisphereLight('#dfe8ff', '#4a3b2a', 0.8));
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.01, 100);
  palco = { renderer, cena, camera };
  return palco;
}

function fotografar(it: Item): string {
  return fotografarObjeto(montar(it), DIRECAO[it.slot], TAMANHO);
}

function fotografarObjeto({ objeto, foco, descartar }: Montagem, direcao: THREE.Vector3, tamanho: number, perfil: 'padrao' | 'trofeu' = 'padrao'): string {
  const { renderer, cena, camera } = montarPalco();
  renderer.setSize(tamanho, tamanho, false);
  cena.add(objeto);
  objeto.updateMatrixWorld(true);
  if (foco) _esfera.copy(foco);
  else _caixa.setFromObject(objeto).getBoundingSphere(_esfera);
  const dist = (_esfera.radius / Math.sin(THREE.MathUtils.degToRad(FOV / 2))) * 1.02;
  camera.position.copy(_esfera.center).addScaledVector(direcao.clone().normalize(), dist);
  camera.near = dist / 50;
  camera.far = dist * 4;
  camera.updateProjectionMatrix();
  camera.lookAt(_esfera.center);
  const exposicao = renderer.toneMappingExposure, ambiente = cena.environmentIntensity;
  try {
    // The pack's PBR colors need softer reflections than the large armored characters.
    if (perfil === 'trofeu') { renderer.toneMappingExposure = 0.75; cena.environmentIntensity = 0.15; }
    renderer.render(cena, camera);
    return renderer.domElement.toDataURL('image/png');
  } finally {
    renderer.toneMappingExposure = exposicao; cena.environmentIntensity = ambiente;
    cena.remove(objeto); descartar();
  }
}

type Montagem = { objeto: THREE.Object3D; foco: THREE.Sphere | null; descartar: () => void };

function montar(it: Item): Montagem {
  const nada = () => {};
  switch (it.slot) {
    case 'elmo':
      // O elmo inicial é o da própria armadura: retrato do busto do cavaleiro.
      if (it.id === ELMO_DO_CORPO && CORPOS[CORPO_JOGADOR]?.elmoProprio) return corpoEmPe('#ffffff', 'cabeca');
      // elmo recortado de outro modelo: retrato da cabeça daquele modelo
      if (it.elmoDeCorpo && CORPOS[it.elmoDeCorpo]) return corpoEmPe('#ffffff', 'cabeca', it.elmoDeCorpo);
      return { objeto: Assets.elmo(it.modelo, ESCALA_ELMO_BLOCOS_TALOS), foco: null, descartar: nada };
    case 'armadura': {
      if (it.modelo.tipo === 'placeholder') {
        const physics = new Physics(10);
        const rig = new Ragdoll(physics, () => new THREE.Group());
        Assets.vestirInterior(rig, false);
        Assets.vestirCorpo(CORPO_JOGADOR, rig, it.modelo, 'loja');
        rig.sockets.get('socket_head')!.visible = false;
        rig.posicionar(SELA_LOCAL, new THREE.Quaternion());
        rig.sincronizarVisual();
        rig.raiz.updateMatrixWorld(true);
        return { objeto: rig.raiz, foco: new THREE.Sphere(new THREE.Vector3(0, 1.72, -0.03), 0.43), descartar: () => {
          const materiais = new Set<THREE.Material>();
          const esqueletos = new Set<THREE.Skeleton>();
          rig.raiz.traverse((o) => {
            if (!(o instanceof THREE.Mesh)) return;
            if (o.geometry.userData.propria) o.geometry.dispose();
            for (const mat of Array.isArray(o.material) ? o.material : [o.material]) if (mat.userData.propria) materiais.add(mat);
            if (o instanceof THREE.SkinnedMesh) esqueletos.add(o.skeleton);
          });
          for (const mat of materiais) mat.dispose();
          for (const esqueleto of esqueletos) esqueleto.dispose();
          rig.dispose(); physics.dispose();
        } };
      }
      const cor = it.modelo.cor ?? '#ffffff';
      return corpoEmPe(cor, 'tronco');
    }
    case 'escudo':
      {
        const objeto = Assets.escudo(it.modelo, heraldica);
        return { objeto, foco: null, descartar: () => {
          const materiais = new Set<THREE.Material>();
          objeto.traverse((o) => {
            if (!(o instanceof THREE.Mesh)) return;
            if (o.geometry.userData.propria) o.geometry.dispose();
            for (const m of Array.isArray(o.material) ? o.material : [o.material]) if (m.userData.propria) materiais.add(m);
          });
          for (const m of materiais) m.dispose();
        } };
      }
    case 'lanca': {
      const c = cfg().pista;
      return { objeto: Assets.lanca(it.modelo, c.comprimentoLanca, c.empunhaduraLanca).raiz, foco: null, descartar: nada };
    }
    case 'cavalo': {
      const cavalo = Assets.cavalo(it.modelo, heraldica);
      cavalo.atualizar(0.5, 0, cfg().cavalo.passadaMetros);
      return { objeto: cavalo.raiz, foco: null, descartar: () => cavalo.dispose() };
    }
  }
}

/**
 * O corpo do jogador de pé (como na estátua), sem a arma (caixas `remover`) e
 * com o metal tingido pela armadura, igual ao corpo vestido na justa.
 */
function corpoEmPe(cor: string, parte: 'cabeca' | 'tronco', corpo = CORPO_JOGADOR): Montagem {
  const def: DefCorpo = CORPOS[corpo];
  const base = Assets.estatua(def.caminho);
  const raiz = new THREE.Group();
  const normalizar = new THREE.Matrix4();
  if (def.normalizar) normalizar.makeTranslation(0, def.normalizar.y, 0).multiply(new THREE.Matrix4().makeScale(def.normalizar.escala, def.normalizar.escala, def.normalizar.escala));
  const caixas = (def.remover ?? []).map(([a, b]) => new THREE.Box3(new THREE.Vector3(...a), new THREE.Vector3(...b)));
  const tinta = def.tingir ? new THREE.Color('#ffffff').lerp(new THREE.Color(cor), 0.3) : new THREE.Color('#ffffff');
  const proprios: Array<{ dispose(): void }> = [];
  base.updateMatrixWorld(true);
  const centro = new THREE.Vector3();
  base.traverse((o) => {
    const fonte = o as THREE.Mesh;
    if (!fonte.isMesh) return;
    const geo = fonte.geometry.clone();
    geo.applyMatrix4(fonte.matrixWorld);
    geo.applyMatrix4(normalizar);
    if (caixas.length) {
      const pos = geo.getAttribute('position');
      const idx = geo.getIndex();
      const manter: number[] = [];
      const n = idx ? idx.count : pos.count;
      for (let t = 0; t < n; t += 3) {
        const i0 = idx ? idx.getX(t) : t;
        const i1 = idx ? idx.getX(t + 1) : t + 1;
        const i2 = idx ? idx.getX(t + 2) : t + 2;
        centro.fromBufferAttribute(pos, i0);
        centro.x += pos.getX(i1) + pos.getX(i2);
        centro.y += pos.getY(i1) + pos.getY(i2);
        centro.z += pos.getZ(i1) + pos.getZ(i2);
        centro.divideScalar(3);
        if (!caixas.some((c) => c.containsPoint(centro))) manter.push(i0, i1, i2);
      }
      geo.setIndex(manter);
    }
    const mat = (fonte.material as THREE.MeshStandardMaterial).clone();
    mat.color.copy(tinta).multiplyScalar(def.clarear);
    mat.envMapIntensity = def.reflexo;
    proprios.push(geo, mat);
    raiz.add(new THREE.Mesh(geo, mat));
  });
  const a = def.articulacoes[parte];
  const j = new THREE.Vector3(...a.junta);
  const f = a.fim ? new THREE.Vector3(...a.fim) : j.clone().add(new THREE.Vector3(0, 0.25, 0));
  const foco =
    parte === 'cabeca'
      ? new THREE.Sphere(j.clone().lerp(f, 0.45), 0.24)
      : new THREE.Sphere(j.clone().lerp(f, 0.55).add(new THREE.Vector3(0, 0, 0.02)), 0.52);
  return { objeto: raiz, foco, descartar: () => proprios.forEach((p) => p.dispose()) };
}
