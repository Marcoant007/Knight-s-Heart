import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ESTATUA_TROFEU, ROMANO, trofeu, type Metal, type Pedestal } from '../data/ligas';
import { Assets, carregarGlb } from './Assets';

/**
 * Troféus das ligas: pedestal + estatueta. A estatueta é o GLB de
 * ESTATUA_TROFEU (se existir) com o metal trocado conforme a categoria;
 * sem ele, uma taça com lanças cruzadas feita de formas simples.
 * Altura total ≈ 1,3 unidades, base no y = 0.
 */

const METAIS: Record<Metal, { cor: string; rugosidade: number }> = {
  bronze: { cor: '#c07a3e', rugosidade: 0.38 },
  ferro: { cor: '#8e959c', rugosidade: 0.45 },
  prata: { cor: '#e3e7ec', rugosidade: 0.2 },
  ouro: { cor: '#f2c24a', rugosidade: 0.2 },
  ouroVelho: { cor: '#cf9a32', rugosidade: 0.3 },
  platina: { cor: '#eef3f6', rugosidade: 0.1 },
  lenda: { cor: '#ffcf5a', rugosidade: 0.12 },
};

const PEDESTAIS: Record<Pedestal, { cor: string; rugosidade: number; friso: Metal | null }> = {
  madeira: { cor: '#5e3f25', rugosidade: 0.75, friso: null },
  pedra: { cor: '#8a857c', rugosidade: 0.9, friso: null },
  pedraClara: { cor: '#cfc8b8', rugosidade: 0.8, friso: 'ferro' },
  marmore: { cor: '#ece8e0', rugosidade: 0.3, friso: 'ouro' },
  marmoreNegro: { cor: '#232127', rugosidade: 0.25, friso: 'ouro' },
  obsidiana: { cor: '#120f16', rugosidade: 0.08, friso: 'ouro' },
};

let estatuaPronta: 'sim' | 'nao' | 'carregando' = 'nao';
let tentativa: Promise<void> | null = null;

/** Tenta carregar a estatueta (uma vez). Sem o arquivo, fica o troféu provisório. */
export function carregarEstatuaTrofeu(): Promise<void> {
  tentativa ??= (estatuaPronta = 'carregando', carregarGlb(ESTATUA_TROFEU.caminho)
    .then(() => {
      estatuaPronta = 'sim';
    })
    .catch(() => {
      estatuaPronta = 'nao';
    }));
  return tentativa;
}

function metal(m: Metal): THREE.MeshStandardMaterial {
  const d = METAIS[m];
  return new THREE.MeshStandardMaterial({ color: d.cor, metalness: 1, roughness: d.rugosidade, envMapIntensity: 1.2 });
}

/** Monta o troféu da liga. Quem chama descarta com `descartarTrofeu`. */
export function montarTrofeu(indiceLiga: number): THREE.Group {
  const t = trofeu(indiceLiga);
  const raiz = new THREE.Group();
  raiz.name = `trofeu-${indiceLiga}`;
  const matMetal = metal(t.metal);

  // pedestal: base larga + corpo + tampo, com friso de metal nas ligas altas
  const p = PEDESTAIS[t.pedestal];
  const matPedra = new THREE.MeshStandardMaterial({ color: p.cor, roughness: p.rugosidade, metalness: 0 });
  const friso = p.friso ? metal(p.friso) : matMetal;
  const lados = t.pedestal === 'madeira' ? 8 : 48;
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.5, 0.08, lados), matPedra);
  base.position.y = 0.04;
  const corpo = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.42, 0.2, lados), matPedra);
  corpo.position.y = 0.18;
  const anel = new THREE.Mesh(new THREE.CylinderGeometry(0.43, 0.43, 0.025, lados), friso);
  anel.position.y = 0.29;
  const tampo = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.43, 0.04, lados), matPedra);
  tampo.position.y = 0.32;
  raiz.add(base, corpo, anel, tampo);

  // placa com o número da liga (I a V) na frente
  const placa = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.11), new THREE.MeshStandardMaterial({ map: texturaPlaca(ROMANO(t.numero)), metalness: 0.9, roughness: 0.3, color: METAIS[p.friso ?? t.metal].cor }));
  placa.position.set(0, 0.18, 0.402);
  raiz.add(placa);

  const topo = 0.34;
  const estatua = estatuaPronta === 'sim' ? estatuaGlb(matMetal) : taca(matMetal, t.indiceCategoria);
  estatua.position.y = topo;
  raiz.add(estatua);

  // pedras preciosas nas ligas mais altas
  if (t.metal === 'lenda' || t.metal === 'platina') {
    const gema = new THREE.MeshStandardMaterial({ color: t.metal === 'lenda' ? '#c0142a' : '#2a6bd1', metalness: 0.1, roughness: 0.05, emissive: t.metal === 'lenda' ? '#3a0008' : '#06163a' });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const g = new THREE.Mesh(new THREE.OctahedronGeometry(0.03), gema);
      g.position.set(Math.sin(a) * 0.43, 0.29, Math.cos(a) * 0.43);
      raiz.add(g);
    }
  }
  raiz.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) o.castShadow = true;
  });
  return raiz;
}

/** Libera o que é só deste troféu (a geometria do GLB é compartilhada e fica). */
export function descartarTrofeu(raiz: THREE.Object3D): void {
  raiz.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    if (!m.userData.geometriaCompartilhada) m.geometry.dispose();
    const mat = m.material as THREE.MeshStandardMaterial;
    mat.map?.dispose();
    mat.dispose();
  });
}

function estatuaGlb(mat: THREE.MeshStandardMaterial): THREE.Object3D {
  const modelo = Assets.estatua(ESTATUA_TROFEU.caminho);
  modelo.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const original = m.material as THREE.MeshStandardMaterial;
    const novo = mat.clone();
    // mantém o relevo do modelo; a cor vem do metal da categoria
    if (original.normalMap) novo.normalMap = original.normalMap;
    m.material = novo;
    m.userData.geometriaCompartilhada = true;
  });
  // normaliza: altura 0,95, centrada, base no y = 0
  const g = new THREE.Group();
  modelo.rotation.y = ESTATUA_TROFEU.rotY;
  g.add(modelo);
  const caixa = new THREE.Box3().setFromObject(g);
  const tam = caixa.getSize(new THREE.Vector3());
  const escala = 0.95 / Math.max(0.001, tam.y);
  modelo.scale.multiplyScalar(escala);
  caixa.setFromObject(g);
  const centro = caixa.getCenter(new THREE.Vector3());
  modelo.position.x -= centro.x;
  modelo.position.z -= centro.z;
  modelo.position.y -= caixa.min.y;
  return g;
}

/** Troféu provisório: taça sobre haste, duas lanças cruzadas atrás e um escudo na frente. */
function taca(mat: THREE.MeshStandardMaterial, categoria: number): THREE.Group {
  const g = new THREE.Group();
  const perfil = [
    [0.0, 0.0], [0.13, 0.0], [0.13, 0.02], [0.05, 0.05], [0.035, 0.1], [0.035, 0.26], [0.06, 0.29],
    [0.1, 0.31], [0.17, 0.37], [0.2, 0.46], [0.2, 0.55], [0.215, 0.57], [0.19, 0.57], [0.18, 0.47], [0.0, 0.4],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  const copo = new THREE.Mesh(new THREE.LatheGeometry(perfil, 40), mat);
  g.add(copo);
  // alças
  for (const lado of [-1, 1]) {
    const alca = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.014, 8, 20, Math.PI * 1.25), mat);
    alca.position.set(lado * 0.2, 0.47, 0);
    alca.rotation.z = lado > 0 ? -Math.PI * 0.6 : Math.PI * 0.35 + Math.PI;
    g.add(alca);
  }
  // lanças cruzadas atrás da taça
  for (const lado of [-1, 1]) {
    const lanca = new THREE.Group();
    const haste = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.02, 0.95, 10), mat);
    haste.position.y = 0.475;
    const ponta = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.12, 10), mat);
    ponta.position.y = 1.0;
    const guarda = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.1, 16, 1, true), mat);
    guarda.position.y = 0.2;
    guarda.rotation.x = Math.PI;
    lanca.add(haste, ponta, guarda);
    lanca.position.set(-lado * 0.24, 0.0, -0.1);
    lanca.rotation.z = lado * 0.48;
    g.add(lanca);
  }
  // escudinho na frente da haste
  const escudo = new THREE.Shape();
  escudo.moveTo(-0.07, 0.07);
  escudo.lineTo(0.07, 0.07);
  escudo.lineTo(0.07, 0.0);
  escudo.quadraticCurveTo(0.065, -0.06, 0, -0.09);
  escudo.quadraticCurveTo(-0.065, -0.06, -0.07, 0.0);
  escudo.closePath();
  const esc = new THREE.Mesh(new THREE.ExtrudeGeometry(escudo, { depth: 0.015, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.006, bevelSegments: 2 }), mat);
  esc.position.set(0, 0.17, 0.045);
  g.add(esc);
  // coroa por cima nas ligas altas
  if (categoria >= 9) {
    const coroa = new THREE.Group();
    const aro = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.05, 24, 1, true), mat);
    coroa.add(aro);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const pico = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.06, 6), mat);
      pico.position.set(Math.sin(a) * 0.1, 0.05, Math.cos(a) * 0.1);
      coroa.add(pico);
    }
    coroa.position.y = 0.62;
    g.add(coroa);
  }
  return g;
}

function texturaPlaca(texto: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 140;
  const g = c.getContext('2d')!;
  g.fillStyle = '#d8d8d8';
  g.fillRect(0, 0, c.width, c.height);
  g.strokeStyle = '#555';
  g.lineWidth = 10;
  g.strokeRect(8, 8, c.width - 16, c.height - 16);
  g.fillStyle = '#2a2a2a';
  g.font = 'bold 92px Georgia, serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(texto, c.width / 2, c.height / 2 + 6);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ------------------------------------------------------------------ vitrine giratória

/**
 * Um troféu girando dentro de um elemento da tela (cerimônia de campeão e
 * detalhe da galeria). Um só renderizador para o jogo todo: abrir outro
 * troféu move o canvas para o novo lugar. Para sozinho quando o elemento sai da tela.
 */
let vitrine: {
  renderer: THREE.WebGLRenderer;
  cena: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  trofeu: THREE.Group | null;
  quadro: number;
} | null = null;

export function mostrarTrofeuGirando(container: HTMLElement, indiceLiga: number): void {
  if (!vitrine) {
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.setClearColor(0x000000, 0);
    renderer.domElement.className = 'trofeu-3d';
    const cena = new THREE.Scene();
    const pm = new THREE.PMREMGenerator(renderer);
    cena.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    pm.dispose();
    const sol = new THREE.DirectionalLight('#fff1d6', 2.4);
    sol.position.set(2, 4, 3);
    const contra = new THREE.DirectionalLight('#9fc4ff', 1.2);
    contra.position.set(-3, 2, -2);
    cena.add(sol, contra, new THREE.HemisphereLight('#fff8ec', '#3a2c20', 0.6));
    const camera = new THREE.PerspectiveCamera(30, 1, 0.05, 50);
    vitrine = { renderer, cena, camera, trofeu: null, quadro: 0 };
  }
  const v = vitrine;
  cancelAnimationFrame(v.quadro);
  if (v.trofeu) {
    v.cena.remove(v.trofeu);
    descartarTrofeu(v.trofeu);
  }
  const t = montarTrofeu(indiceLiga);
  v.trofeu = t;
  v.cena.add(t);
  container.appendChild(v.renderer.domElement);
  const caixa = new THREE.Box3().setFromObject(t);
  const esfera = caixa.getBoundingSphere(new THREE.Sphere());
  const inicio = performance.now();
  const passo = () => {
    if (!v.renderer.domElement.isConnected) {
      if (v.trofeu) {
        v.cena.remove(v.trofeu);
        descartarTrofeu(v.trofeu);
        v.trofeu = null;
      }
      return;
    }
    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);
    const tela = v.renderer.domElement;
    if (tela.width !== Math.round(w * v.renderer.getPixelRatio()) || tela.height !== Math.round(h * v.renderer.getPixelRatio())) {
      v.renderer.setSize(w, h, false);
      v.camera.aspect = w / h;
      v.camera.updateProjectionMatrix();
    }
    const seg = (performance.now() - inicio) / 1000;
    t.rotation.y = -0.6 + seg * 0.7;
    const dist = (esfera.radius / Math.sin(THREE.MathUtils.degToRad(v.camera.fov / 2))) * (v.camera.aspect < 1 ? 1.25 / v.camera.aspect : 1.05);
    v.camera.position.set(0, esfera.center.y + dist * 0.18, dist);
    v.camera.lookAt(0, esfera.center.y, 0);
    v.renderer.render(v.cena, v.camera);
    v.quadro = requestAnimationFrame(passo);
  };
  passo();
}
