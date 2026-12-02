import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { carregarManifestoTrofeus, MATERIAIS_DE_METAL, MATERIAL_DE_REALCE, METAIS_TROFEU, PASTA_TROFEUS, PEDESTAIS_TROFEU } from '../data/trofeus';
import { CATEGORIAS, infoLiga, LIGAS_POR_CATEGORIA, nomeTrofeu, TOTAL_LIGAS } from '../data/ligas';
import { Assets, carregarGlb } from './Assets';

/** Full pack models, loaded on demand through the project's cached GLTFLoader. */
export async function montarTrofeu(indiceLiga: number): Promise<THREE.Group> {
  if (!Number.isInteger(indiceLiga) || indiceLiga < 0 || indiceLiga >= TOTAL_LIGAS) throw new Error('Liga de troféu inválida');
  const modelos = await carregarManifestoTrofeus();
  const referencia = modelos.get(indiceLiga)!;
  const caminho = `${PASTA_TROFEUS}${referencia.file}`;
  await carregarGlb(caminho);
  const raiz = new THREE.Group();
  raiz.name = `trofeu-${indiceLiga}`;
  raiz.userData.liga = indiceLiga;
  raiz.userData.indiceManifesto = referencia.index;
  raiz.userData.caminho = caminho;
  // The pack is already Y-up, height 1, grounded at zero and facing +Z.
  // Clones reuse the original GLB buffers; metal materials get the league finish (cached).
  const estatua = Assets.estatua(caminho);
  estatua.name = 'estatua';
  aplicarAcabamento(estatua, indiceLiga);
  // Pedestal da categoria embaixo; o conjunto continua com altura 1 (cabe na estante).
  const { categoria, numero } = infoLiga(indiceLiga);
  const indiceCategoria = CATEGORIAS.indexOf(categoria);
  const plinto = criarPlinto(indiceCategoria, raioDaBase(caminho, estatua), metalDaLiga(indiceLiga, false));
  const alturaPlinto = (plinto.userData.altura as number) ?? 0;
  estatua.position.y = alturaPlinto;
  const conjunto = new THREE.Group();
  conjunto.add(plinto, estatua);
  conjunto.scale.setScalar(1 / (1 + alturaPlinto));
  raiz.add(conjunto);
  raiz.userData.grau = numero;
  return raiz;
}

// ------------------------------------------------------------------ acabamento (metal + pedestal)

const _cor = new THREE.Color();
const BRANCO = new THREE.Color('#ffffff');
const materiaisAcabados = new Map<string, THREE.Material>();

/** Metal da liga: o da categoria, um pouco mais claro e liso a cada grau I–V. `realce` = detalhe polido. */
function metalDaLiga(indiceLiga: number, realce: boolean): { cor: THREE.Color; rugosidade: number; reflexo: number; brilho: THREE.Color | null; intensidade: number } {
  const { categoria, numero } = infoLiga(indiceLiga);
  const m = METAIS_TROFEU[categoria.metal];
  const t = (numero - 1) / (LIGAS_POR_CATEGORIA - 1);
  const subida = CATEGORIAS.indexOf(categoria) / (CATEGORIAS.length - 1);
  const cor = new THREE.Color(m.cor).lerp(BRANCO, 0.06 * t + (realce ? 0.1 : 0));
  // Rugosidade moderada: metal muito liso reflete o fundo escuro da sala e parece preto.
  const rugosidade = Math.max(0.2, m.rugosidade * (1 - 0.12 * t) * (realce ? 0.85 : 1));
  // O reflexo do ambiente cresce com a categoria (o troféu "acende" conforme o jogador sobe).
  const reflexo = 1.6 + 2.2 * subida + 0.4 * t;
  return { cor, rugosidade, reflexo, brilho: m.brilho ? new THREE.Color(m.brilho) : null, intensidade: 0.05 + 0.06 * t };
}

function aplicarAcabamento(objeto: THREE.Object3D, indiceLiga: number): void {
  const trocar = (original: THREE.Material): THREE.Material => {
    if (!MATERIAIS_DE_METAL.has(original.name) || !(original as THREE.MeshStandardMaterial).isMeshStandardMaterial) return original;
    const chave = `${indiceLiga}|${original.uuid}`;
    let m = materiaisAcabados.get(chave);
    if (!m) {
      const novo = (original as THREE.MeshStandardMaterial).clone();
      const acabamento = metalDaLiga(indiceLiga, original.name === MATERIAL_DE_REALCE);
      novo.color.copy(acabamento.cor);
      novo.roughness = acabamento.rugosidade;
      novo.metalness = 0.62;
      novo.envMapIntensity = acabamento.reflexo;
      if (acabamento.brilho) { novo.emissive.copy(acabamento.brilho); novo.emissiveIntensity = acabamento.intensidade; }
      materiaisAcabados.set(chave, (m = novo));
    }
    return m;
  };
  objeto.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map(trocar) : trocar(mesh.material);
  });
}

const raiosDaBase = new Map<string, number>();
/** Raio horizontal da base do modelo (vértices no pé do troféu), para o pedestal caber certinho. */
function raioDaBase(caminho: string, objeto: THREE.Object3D): number {
  const salvo = raiosDaBase.get(caminho);
  if (salvo) return salvo;
  objeto.updateMatrixWorld(true);
  const v = new THREE.Vector3();
  let raio = 0;
  objeto.traverse((o) => {
    const mesh = o as THREE.Mesh;
    const pos = mesh.isMesh ? (mesh.geometry.getAttribute('position') as THREE.BufferAttribute | undefined) : undefined;
    if (!pos) return;
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
      if (v.y < 0.06) raio = Math.max(raio, Math.hypot(v.x, v.z));
    }
  });
  raio = raio > 0.05 ? raio : 0.3;
  raiosDaBase.set(caminho, raio);
  return raio;
}

const geometriasPlinto = new Map<string, THREE.BufferGeometry>();
const materiaisPlinto = new Map<string, THREE.Material>();
function geometriaPlinto(raioTopo: number, raioBase: number, altura: number): THREE.BufferGeometry {
  const chave = `${raioTopo.toFixed(3)}|${raioBase.toFixed(3)}|${altura.toFixed(3)}`;
  let g = geometriasPlinto.get(chave);
  if (!g) geometriasPlinto.set(chave, (g = new THREE.CylinderGeometry(raioTopo, raioBase, altura, 8).translate(0, altura / 2, 0)));
  return g;
}

/** Pedestal octogonal da categoria: mais alto e nobre a cada categoria, com um friso no metal da liga. */
function criarPlinto(indiceCategoria: number, raio: number, metal: ReturnType<typeof metalDaLiga>): THREE.Group {
  const tipo = CATEGORIAS[indiceCategoria].pedestal;
  const p = PEDESTAIS_TROFEU[tipo];
  let pedra = materiaisPlinto.get(tipo);
  if (!pedra) {
    pedra = new THREE.MeshStandardMaterial({ name: `pedestal-${tipo}`, color: p.cor, roughness: p.rugosidade, metalness: p.metalico ?? 0 });
    materiaisPlinto.set(tipo, pedra);
  }
  const chaveFriso = `friso|${metal.cor.getHexString()}|${metal.rugosidade.toFixed(2)}|${metal.reflexo.toFixed(2)}`;
  let friso = materiaisPlinto.get(chaveFriso);
  if (!friso) {
    const f = new THREE.MeshStandardMaterial({ name: 'pedestal-friso', color: _cor.copy(metal.cor), roughness: metal.rugosidade, metalness: 0.62, envMapIntensity: metal.reflexo });
    if (metal.brilho) { f.emissive.copy(metal.brilho); f.emissiveIntensity = metal.intensidade; }
    materiaisPlinto.set(chaveFriso, (friso = f));
  }
  const altura = 0.05 + 0.006 * indiceCategoria;
  const r = raio * 1.1;
  const grupo = new THREE.Group();
  grupo.name = 'pedestal';
  const corpo = new THREE.Mesh(geometriaPlinto(r, r * 1.06, altura), pedra);
  const aro = new THREE.Mesh(geometriaPlinto(r * 1.015, r * 1.015, 0.012), friso);
  aro.position.y = altura * 0.62;
  grupo.add(corpo, aro);
  grupo.userData.altura = altura;
  return grupo;
}

/** Geometry, materials and textures belong to the asset cache, not the preview. */
export function descartarTrofeu(raiz: THREE.Object3D): void {
  raiz.removeFromParent(); raiz.clear();
}

type Vitrine = {
  renderer: THREE.WebGLRenderer; cena: THREE.Scene; camera: THREE.PerspectiveCamera;
  controles: OrbitControls; trofeu: THREE.Group | null; quadro: number;
};
let vitrine: Vitrine | null = null;
let pedidoAtual = 0;
let containerAtual: HTMLElement | null = null;

/** One reusable viewer for the collection and champion ceremony, never one per trophy. */
function obterVitrine(): Vitrine {
  if (vitrine) return vitrine;
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.75;
  renderer.setClearColor(0x000000, 0);
  renderer.domElement.className = 'trofeu-3d';
  renderer.domElement.tabIndex = 0;
  renderer.domElement.setAttribute('role', 'img');
  const cena = new THREE.Scene();
  const pm = new THREE.PMREMGenerator(renderer);
  cena.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  cena.environmentIntensity = 0.15;
  pm.dispose();
  const sol = new THREE.DirectionalLight('#fff1d6', 1.8); sol.position.set(2, 4, 3);
  const contra = new THREE.DirectionalLight('#9fc4ff', 0.8); contra.position.set(-3, 2, -2);
  cena.add(sol, contra, new THREE.HemisphereLight('#fff8ec', '#3a2c20', 0.55));
  const camera = new THREE.PerspectiveCamera(30, 1, 0.01, 50);
  const controles = new OrbitControls(camera, renderer.domElement);
  controles.enablePan = false; controles.enableDamping = true;
  controles.autoRotate = true; controles.autoRotateSpeed = 0.9;
  renderer.domElement.addEventListener('keydown', e => {
    if (!vitrine?.trofeu || !['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
    e.preventDefault(); vitrine.trofeu.rotation.y += e.key === 'ArrowLeft' ? -0.15 : 0.15;
  });
  vitrine = { renderer, cena, camera, controles, trofeu: null, quadro: 0 };
  return vitrine;
}

export function pararTrofeuGirando(): void {
  pedidoAtual++;
  containerAtual?.removeAttribute('aria-busy'); containerAtual = null;
  if (!vitrine) return;
  cancelAnimationFrame(vitrine.quadro);
  vitrine.renderer.domElement.remove();
  if (vitrine.trofeu) descartarTrofeu(vitrine.trofeu);
  vitrine.trofeu = null;
}

export function descartarVitrineTrofeus(): void {
  pararTrofeuGirando();
  if (!vitrine) return;
  vitrine.controles.dispose();
  vitrine.cena.environment?.dispose(); vitrine.renderer.dispose();
  vitrine = null;
}

export async function mostrarTrofeuGirando(container: HTMLElement, indiceLiga: number): Promise<void> {
  pararTrofeuGirando();
  const pedido = pedidoAtual;
  containerAtual = container;
  delete container.dataset.modeloTrofeu; container.removeAttribute('role');
  container.dataset.estado = 'carregando'; container.setAttribute('aria-busy', 'true');
  container.textContent = 'Carregando troféu…';
  try {
    const t = await montarTrofeu(indiceLiga);
    // Opening another trophy or leaving the screen invalidates pending loads.
    if (pedido !== pedidoAtual || !container.isConnected) { descartarTrofeu(t); return; }
    const v = obterVitrine();
    v.trofeu = t; v.cena.add(t); t.rotation.y = -0.35;
    container.replaceChildren(v.renderer.domElement);
    container.dataset.estado = 'pronto'; container.dataset.modeloTrofeu = String(indiceLiga + 1);
    container.removeAttribute('aria-busy');
    v.renderer.domElement.setAttribute('aria-label', `${nomeTrofeu(indiceLiga)} em 3D. Arraste ou use as setas para girar; roda do mouse para aproximar.`);
    const ajuda = document.createElement('span'); ajuda.className = 'trofeu-ajuda';
    ajuda.textContent = 'Arraste para girar · Role para aproximar'; container.appendChild(ajuda);
    const esfera = new THREE.Box3().setFromObject(t).getBoundingSphere(new THREE.Sphere());
    let proporcao = 0, anterior = performance.now();
    const passo = () => {
      if (pedido !== pedidoAtual) return;
      if (!container.isConnected) { pararTrofeuGirando(); return; }
      const w = Math.max(1, container.clientWidth), h = Math.max(1, container.clientHeight);
      const tela = v.renderer.domElement;
      if (tela.width !== Math.round(w * v.renderer.getPixelRatio()) || tela.height !== Math.round(h * v.renderer.getPixelRatio())) v.renderer.setSize(w, h, false);
      if (proporcao !== w / h) {
        proporcao = w / h; v.camera.aspect = proporcao; v.camera.updateProjectionMatrix();
        const abertura = Math.atan(Math.tan(THREE.MathUtils.degToRad(v.camera.fov / 2)) * Math.min(1, proporcao));
        const distancia = esfera.radius / Math.sin(abertura) * 1.12;
        v.camera.position.copy(esfera.center).add(new THREE.Vector3(0, distancia * 0.18, distancia));
        v.controles.target.copy(esfera.center); v.controles.minDistance = distancia * 0.6; v.controles.maxDistance = distancia * 2;
      }
      const agora = performance.now(); v.controles.update(Math.min(0.1, (agora - anterior) / 1000)); anterior = agora;
      v.renderer.render(v.cena, v.camera); v.quadro = requestAnimationFrame(passo);
    };
    passo();
  } catch {
    if (pedido !== pedidoAtual || !container.isConnected) return;
    container.dataset.estado = 'erro'; container.removeAttribute('aria-busy');
    container.textContent = 'Não foi possível carregar o troféu. Feche e abra novamente para tentar.';
    container.setAttribute('role', 'alert');
  }
}
