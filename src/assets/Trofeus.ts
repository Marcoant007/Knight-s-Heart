import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { carregarManifestoTrofeus, PASTA_TROFEUS } from '../data/trofeus';
import { nomeTrofeu, TOTAL_LIGAS } from '../data/ligas';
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
  // Clones reuse the original GLB buffers and PBR materials without tinting.
  raiz.add(Assets.estatua(caminho));
  return raiz;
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
