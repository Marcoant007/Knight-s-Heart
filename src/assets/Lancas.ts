import * as THREE from 'three';
import type { EstiloLanca } from '../data/catalogo';
import type { AjusteLancaGlb, ModeloRef } from '../data/equipamentos';
import type { LancaVisual } from './Placeholders';

/**
 * Lanças da loja. Todas seguem o mesmo contrato (`LancaVisual`): pivô na mão,
 * apontando para +Z, ponta em `comprimento - empunhadura` e uma `frente` que
 * some quando a lança quebra, trocada por um `toco` lascado.
 *
 * - `criarLancaEstilo`: lança feita no código, com material de verdade
 *   (madeira, ferro, aço, ouro, gelo, trovão, fogo, obsidiana).
 * - `criarLancaGlb`: modelo 3D qualquer. Descobre sozinho o eixo, qual ponta é
 *   a da frente (a guarda larga fica atrás) e estica até o comprimento do jogo.
 */

/** Distância da mão (m) onde a lança parte. */
const CORTE = 0.75;
/** Onde fica a borda larga da guarda, logo à frente da mão. */
const GUARDA_Z = 0.05;
/** Raio máximo da guarda de um GLB (modelos "gordos" são afinados até aqui). */
const RAIO_GUARDA_MAX = 0.17;

type Std = THREE.MeshStandardMaterial;

function propria<T extends THREE.Material>(m: T): T {
  m.userData.propria = true;
  return m;
}

function peca(geo: THREE.BufferGeometry, mat: THREE.Material, deitar = true): THREE.Mesh {
  geo.userData.propria = true;
  if (deitar) geo.rotateX(Math.PI / 2); // eixo Y das primitivas → +Z da lança
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/** Cilindros: estica o V da textura pelo comprimento, para a repeti��o ser por metro. */
function porMetro<T extends THREE.BufferGeometry>(geo: T, metros: number): T {
  const uv = geo.getAttribute('uv');
  for (let i = 0; i < uv.count; i += 1) uv.setY(i, uv.getY(i) * metros);
  return geo;
}

function std(cor:THREE.ColorRepresentation, rugosidade: number, metal: number, extra: THREE.MeshStandardMaterialParameters = {}): Std {
  return propria(new THREE.MeshStandardMaterial({ color: cor, roughness: rugosidade, metalness: metal, ...extra }));
}

// ---------------------------------------------------------------- texturas

const texturas = new Map<string, THREE.CanvasTexture>();

/** Pseudoaleatório fixo por chave: a mesma lança sai sempre igual. */
function sorteio(chave: string): () => number {
  let h = 2166136261;
  for (let i = 0; i < chave.length; i += 1) h = Math.imul(h ^ chave.charCodeAt(i), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}

function textura(chave: string, repeticao: number, desenhar: (g: CanvasRenderingContext2D, r: () => number) => void, cor = true): THREE.CanvasTexture {
  let t = texturas.get(chave);
  if (t) return t;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 256;
  desenhar(c.getContext('2d')!, sorteio(chave));
  t = new THREE.CanvasTexture(c);
  if (cor) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(1, repeticao);
  t.anisotropy = 4;
  texturas.set(chave, t);
  return t;
}

/** Veios de madeira ao longo da haste. */
function texturaMadeira(cor: string): THREE.CanvasTexture {
  return textura(`madeira|${cor}`, 0.8, (g, r) => {
    const base = new THREE.Color(cor);
    g.fillStyle = cor;
    g.fillRect(0, 0, 64, 256);
    for (let i = 0; i < 34; i += 1) {
      const tom = base.clone().multiplyScalar(r() < 0.7 ? 0.62 + r() * 0.2 : 1.12 + r() * 0.12);
      g.strokeStyle = `#${tom.getHexString()}`;
      g.globalAlpha = 0.25 + r() * 0.35;
      g.lineWidth = 0.6 + r() * 1.8;
      let x = r() * 64;
      g.beginPath();
      g.moveTo(x, 0);
      for (let y = 0; y <= 256; y += 16) {
        x += (r() - 0.5) * 2.2;
        g.lineTo(x, y);
      }
      g.stroke();
    }
    // Nós da madeira.
    g.globalAlpha = 0.35;
    g.fillStyle = `#${base.clone().multiplyScalar(0.5).getHexString()}`;
    for (let i = 0; i < 3; i += 1) {
      g.beginPath();
      g.ellipse(r() * 64, r() * 256, 1.5 + r() * 2, 5 + r() * 6, 0, 0, Math.PI * 2);
      g.fill();
    }
    g.globalAlpha = 1;
  });
}

/** Espiral pintada (listras diagonais). */
function texturaListras(cor: string, detalhe: string, listras: number): THREE.CanvasTexture {
  return textura(`listras|${cor}|${detalhe}|${listras}`, 1.6, (g) => {
    g.fillStyle = cor;
    g.fillRect(0, 0, 64, 256);
    g.fillStyle = detalhe;
    const passo = 256 / listras;
    const largura = passo * 0.42;
    for (let i = -256; i < 512; i += passo) {
      g.beginPath();
      g.moveTo(0, i);
      g.lineTo(64, i + 40);
      g.lineTo(64, i + 40 + largura);
      g.lineTo(0, i + largura);
      g.fill();
    }
  });
}

/** Metal batido: manchas claras e escuras (vai no `map` multiplicando a cor). */
function texturaMartelado(): THREE.CanvasTexture {
  return textura('martelado', 1.2, (g, r) => {
    g.fillStyle = '#d0d0d0';
    g.fillRect(0, 0, 64, 256);
    for (let i = 0; i < 160; i += 1) {
      const v = Math.round(150 + r() * 105);
      g.fillStyle = `rgb(${v},${v},${v})`;
      g.globalAlpha = 0.5;
      g.beginPath();
      g.ellipse(r() * 64, r() * 256, 2 + r() * 4, 3 + r() * 6, 0, 0, Math.PI * 2);
      g.fill();
    }
    g.globalAlpha = 1;
  });
}

/**
 * Linhas que brilham (emissiveMap): fundo preto, rachaduras claras.
 * `quebrado` = zigue-zague de raio; senão rachaduras de brasa/gelo.
 */
function texturaVeios(tipo: 'brasa' | 'gelo' | 'raio' | 'runa'): THREE.CanvasTexture {
  return textura(`veios|${tipo}`, tipo === 'raio' ? 0.5 : 0.8, (g, r) => {
    g.fillStyle = '#000';
    g.fillRect(0, 0, 64, 256);
    g.strokeStyle = '#fff';
    g.lineCap = 'round';
    const linhas = tipo === 'raio' ? 3 : tipo === 'runa' ? 5 : 9;
    for (let i = 0; i < linhas; i += 1) {
      let x = r() * 64;
      let y = -10;
      g.lineWidth = tipo === 'raio' ? 2.2 : 0.8 + r() * 1.6;
      g.globalAlpha = 0.7 + r() * 0.3;
      g.beginPath();
      g.moveTo(x, y);
      while (y < 266) {
        y += tipo === 'raio' ? 8 + r() * 14 : 5 + r() * 10;
        x += (r() - 0.5) * (tipo === 'raio' ? 26 : 12);
        g.lineTo(x, y);
        // galhos curtos
        if (tipo !== 'runa' && r() < 0.12) {
          const bx = x + (r() - 0.5) * 18;
          const by = y + 4 + r() * 10;
          g.lineTo(bx, by);
          g.moveTo(x, y);
        }
      }
      g.stroke();
    }
    if (tipo === 'runa') {
      // Marcas retas, como runas gravadas.
      g.lineWidth = 1.4;
      for (let i = 0; i < 14; i += 1) {
        const x = 8 + r() * 48;
        const y = r() * 256;
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + (r() - 0.5) * 8, y + 6 + r() * 6);
        g.lineTo(x + (r() - 0.5) * 8, y + 12 + r() * 6);
        g.stroke();
      }
    }
    if (tipo === 'brasa' || tipo === 'gelo') {
      // Pontinhos: faíscas ou cristais.
      for (let i = 0; i < 40; i += 1) {
        g.fillStyle = '#fff';
        g.globalAlpha = 0.3 + r() * 0.5;
        g.fillRect(r() * 64, r() * 256, 1.2, 1.2);
      }
    }
    g.globalAlpha = 1;
  }, false);
}

// ---------------------------------------------------------------- brilho animado

type Pulso = { base: number; amplitude: number; velocidade: number; raio?: boolean };

/** Faz o brilho (emissive) respirar; `raio` dá estalos rápidos, como relâmpago. */
function pulsar(mesh: THREE.Mesh, mat: Std, p: Pulso): void {
  const fase = mesh.id * 1.7;
  mesh.onBeforeRender = () => {
    const t = performance.now() / 1000 + fase;
    let v = p.base + p.amplitude * (0.5 + 0.5 * Math.sin(t * p.velocidade)) * (0.75 + 0.25 * Math.sin(t * p.velocidade * 2.7));
    if (p.raio) v += 3.2 * Math.pow(Math.max(0, Math.sin(t * 5.3) * Math.sin(t * 2.1 + 1)), 10);
    mat.emissiveIntensity = v;
  };
}

// ---------------------------------------------------------------- lança feita no código

type Materiais = {
  haste: Std;
  cabo: Std;
  guarda: Std;
  ponta: Std;
  cinta: Std | null;
  cintas: number[];
  pulso?: Pulso;
};

const COURO = '#3b2a1e';
const FERRO = '#5b6066';
const OURO = '#d4a937';

function materiais(e: EstiloLanca, cor: string, detalhe: string, alcance: number): Materiais {
  const ao_longo = (passo: number, inicio = 0.55) => {
    const zs: number[] = [];
    for (let z = inicio; z < alcance - 0.5; z += passo) zs.push(z);
    return zs;
  };
  const couro = () => std(COURO, 0.85, 0, { map: texturaMartelado() });
  switch (e.material) {
    case 'madeira': {
      const haste = std('#ffffff', 0.78, 0, { map: texturaMadeira(cor) });
      return { haste, cabo: haste, guarda: std(detalhe, 0.42, 0.6), ponta: std(FERRO, 0.4, 0.8), cinta: null, cintas: [] };
    }
    case 'listrada':
    case 'pintada': {
      const haste = std('#ffffff', 0.55, 0.05, { map: texturaListras(cor, detalhe, e.material === 'listrada' ? 4 : 7) });
      return { haste, cabo: couro(), guarda: std(detalhe, 0.4, 0.55), ponta: std(FERRO, 0.4, 0.8), cinta: null, cintas: [] };
    }
    case 'cintada': {
      const haste = std('#ffffff', 0.8, 0, { map: texturaMadeira(cor) });
      const ferro = std(FERRO, 0.42, 0.85, { map: texturaMartelado() });
      return { haste, cabo: haste, guarda: ferro, ponta: ferro, cinta: ferro, cintas: ao_longo(0.42) };
    }
    case 'ferro': {
      const haste = std(cor, 0.5, 0.85, { map: texturaMartelado() });
      const escuro = std(new THREE.Color(cor).multiplyScalar(0.55), 0.45, 0.85, { map: texturaMartelado() });
      return { haste, cabo: couro(), guarda: escuro, ponta: std('#9aa0a6', 0.3, 0.9), cinta: escuro, cintas: ao_longo(0.6, 0.9) };
    }
    case 'aco': {
      const haste = std(cor, 0.2, 1);
      return { haste, cabo: couro(), guarda: std(new THREE.Color(cor).offsetHSL(0, 0, 0.08), 0.16, 1), ponta: std('#e8ecef', 0.12, 1), cinta: std(detalhe, 0.35, 0.6), cintas: [0.95, alcance * 0.55] };
    }
    case 'ouro': {
      const haste = std(cor, 0.38, 0.05, { map: texturaMadeira(cor) });
      const ouro = std(OURO, 0.28, 1);
      return { haste, cabo: std(detalhe, 0.7, 0.1), guarda: ouro, ponta: ouro, cinta: ouro, cintas: ao_longo(0.7, 0.7) };
    }
    case 'gelo': {
      const gelo = propria(new THREE.MeshPhysicalMaterial({
        color: cor, roughness: 0.08, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.05,
        emissive: '#5fc2ff', emissiveMap: texturaVeios('gelo'), emissiveIntensity: 0.9, flatShading: true,
      }));
      const cristal = propria(new THREE.MeshPhysicalMaterial({ color: '#9fd6f5', roughness: 0.05, clearcoat: 1, emissive: '#5fb8ec', emissiveIntensity: 0.3, flatShading: true, side: THREE.DoubleSide }));
      return { haste: gelo, cabo: std('#2d4a63', 0.7, 0.2), guarda: cristal, ponta: cristal, cinta: null, cintas: [], pulso: { base: 0.55, amplitude: 0.5, velocidade: 1.3 } };
    }
    case 'trovao': {
      const haste = std(cor, 0.32, 0.75, { emissive: '#8fd8ff', emissiveMap: texturaVeios('raio'), emissiveIntensity: 0.8 });
      const aco = std('#4a525c', 0.25, 0.95);
      return { haste, cabo: couro(), guarda: aco, ponta: std('#cfe8ff', 0.15, 1, { emissive: '#6cc6ff', emissiveIntensity: 0.6 }), cinta: std('#8fd8ff', 0.3, 0.6, { emissive: '#6cc6ff', emissiveIntensity: 1.2 }), cintas: ao_longo(0.9, 0.9), pulso: { base: 0.35, amplitude: 0.6, velocidade: 2.2, raio: true } };
    }
    case 'fogo': {
      const haste = std(cor, 0.92, 0, { emissive: '#ff5a14', emissiveMap: texturaVeios('brasa'), emissiveIntensity: 1.6 });
      return {
        haste, cabo: std('#1c120c', 0.9, 0),
        guarda: std('#2a2220', 0.55, 0.7, { emissive: '#ff4a10', emissiveMap: texturaVeios('brasa'), emissiveIntensity: 0.8 }),
        ponta: std('#ffb060', 0.35, 0.6, { emissive: '#ff7a20', emissiveIntensity: 2.2 }),
        cinta: null, cintas: [], pulso: { base: 1.1, amplitude: 1.2, velocidade: 3.1 },
      };
    }
    case 'imortal': {
      const brilho = new THREE.Color(detalhe).getHSL({ h: 0, s: 0, l: 0 }).l < 0.25 ? '#ff4a1f' : detalhe;
      const haste = std(cor, 0.14, 0.55, { emissive: brilho, emissiveMap: texturaVeios('runa'), emissiveIntensity: 1.2 });
      const ouro = std(OURO, 0.25, 1);
      return { haste, cabo: std('#0d0c10', 0.6, 0.3), guarda: std(cor, 0.12, 0.7), ponta: std('#0f0e12', 0.08, 0.6, { emissive: brilho, emissiveIntensity: 0.5 }), cinta: ouro, cintas: [0.62, alcance * 0.5], pulso: { base: 0.8, amplitude: 1.1, velocidade: 1.1 } };
    }
  }
}

function criarGuarda(tipo: NonNullable<EstiloLanca['guarda']>, mat: Std, g: number): THREE.Object3D {
  mat.side = THREE.DoubleSide;
  switch (tipo) {
    case 'cone': {
      const m = peca(new THREE.ConeGeometry(0.15, 0.42, 24, 1, true), mat);
      m.position.z = GUARDA_Z + 0.19;
      return m;
    }
    case 'sino': {
      // Curva de sino: larga atrás, abraça a haste na frente.
      const pts: THREE.Vector2[] = [];
      for (let i = 0; i <= 12; i += 1) {
        const t = i / 12;
        pts.push(new THREE.Vector2(0.052 * g + 0.125 * (1 - t) ** 2.2, t * 0.5));
      }
      pts.unshift(new THREE.Vector2(0.17, -0.012));
      const m = peca(new THREE.LatheGeometry(pts, 28), mat);
      m.position.z = GUARDA_Z;
      return m;
    }
    case 'disco': {
      const grupo = new THREE.Group();
      const disco = peca(new THREE.CylinderGeometry(0.19, 0.19, 0.028, 32), mat);
      disco.position.z = GUARDA_Z + 0.02;
      const aro = peca(new THREE.TorusGeometry(0.19, 0.014, 8, 32), mat, false);
      aro.position.z = GUARDA_Z + 0.02;
      const cone = peca(new THREE.ConeGeometry(0.11, 0.3, 20, 1, true), mat);
      cone.position.z = GUARDA_Z + 0.18;
      grupo.add(disco, aro, cone);
      return grupo;
    }
    case 'cristal': {
      const grupo = new THREE.Group();
      const frente = peca(new THREE.ConeGeometry(0.17, 0.46, 6, 1), mat);
      frente.position.z = GUARDA_Z + 0.25;
      const tras = peca(new THREE.ConeGeometry(0.17, 0.1, 6, 1), mat);
      tras.rotation.x = -Math.PI / 2;
      tras.position.z = GUARDA_Z - 0.03;
      grupo.add(frente, tras);
      return grupo;
    }
  }
}

/** Ponta na origem do grupo, crescendo para trás (−Z). Devolve o grupo e quanto ela ocupa. */
function criarPonta(tipo: NonNullable<EstiloLanca['ponta']>, mat: Std, raio: number): { obj: THREE.Object3D; comprimento: number } {
  const grupo = new THREE.Group();
  switch (tipo) {
    case 'coroa': {
      const anel = peca(new THREE.CylinderGeometry(raio * 1.9, raio * 1.2, 0.1, 10), mat);
      anel.position.z = -0.05;
      grupo.add(anel);
      for (let i = 0; i < 3; i += 1) {
        const a = (i / 3) * Math.PI * 2;
        const dente = peca(new THREE.ConeGeometry(0.013, 0.06, 6), mat);
        dente.position.set(Math.cos(a) * raio * 1.3, Math.sin(a) * raio * 1.3, 0.025);
        grupo.add(dente);
      }
      return { obj: grupo, comprimento: 0.1 };
    }
    case 'aguda': {
      const lamina = peca(new THREE.ConeGeometry(raio * 1.6, 0.3, 4), mat);
      lamina.position.z = -0.15;
      const colar = peca(new THREE.CylinderGeometry(raio * 1.5, raio * 1.3, 0.06, 10), mat);
      colar.position.z = -0.32;
      grupo.add(lamina, colar);
      return { obj: grupo, comprimento: 0.33 };
    }
    case 'bola': {
      const bola = peca(new THREE.SphereGeometry(raio * 1.8, 14, 10), mat, false);
      bola.position.z = -raio * 1.2;
      const colar = peca(new THREE.CylinderGeometry(raio * 1.4, raio * 1.2, 0.05, 10), mat);
      colar.position.z = -raio * 2.6;
      grupo.add(bola, colar);
      return { obj: grupo, comprimento: raio * 2.8 };
    }
    case 'cristal': {
      const ponta = peca(new THREE.ConeGeometry(raio * 2.2, 0.42, 6), mat);
      ponta.position.z = -0.21;
      const base = peca(new THREE.OctahedronGeometry(raio * 2.6), mat, false);
      base.scale.z = 1.6;
      base.position.z = -0.42;
      grupo.add(ponta, base);
      return { obj: grupo, comprimento: 0.4 };
    }
  }
}

/** Chamas na ponta (fogo): cones aditivos que tremulam. */
function criarChamas(): THREE.Object3D {
  const grupo = new THREE.Group();
  const camadas: Array<[string, number, number, number]> = [
    ['#ff4a10', 0.075, 0.5, 0.5],
    ['#ff9a2a', 0.055, 0.38, 0.6],
    ['#ffe08a', 0.03, 0.24, 0.7],
  ];
  for (const [cor, raio, altura, opacidade] of camadas) {
    const mat = propria(new THREE.MeshBasicMaterial({ color: cor, transparent: true, opacity: opacidade, blending: THREE.AdditiveBlending, depthWrite: false }));
    const geo = new THREE.ConeGeometry(raio, altura, 10, 1, true);
    geo.translate(0, altura / 2, 0);
    const m = peca(geo, mat);
    m.castShadow = false;
    m.receiveShadow = false;
    const fase = raio * 91;
    m.onBeforeRender = () => {
      const t = performance.now() / 1000;
      const s = 0.8 + 0.25 * Math.sin(t * 13 + fase) + 0.12 * Math.sin(t * 29 + fase * 2);
      m.scale.set(1 + 0.1 * Math.sin(t * 17 + fase), 1 + 0.1 * Math.sin(t * 11 + fase), s);
    };
    grupo.add(m);
  }
  grupo.position.z = -0.32;
  return grupo;
}

/** Lança feita no código, com o material e o desenho do estilo. */
export function criarLancaEstilo(e: EstiloLanca, cor: string, detalhe: string, comprimento: number, empunhadura: number): LancaVisual {
  const raiz = new THREE.Group();
  raiz.name = 'lanca';
  const alcance = comprimento - empunhadura;
  const g = e.grossura ?? 1;
  const m = materiais(e, cor, detalhe, alcance);
  const facetada = e.material === 'gelo' ? 6 : 14;
  const rBase = 0.055 * g;
  const rMeio = 0.05 * g;
  const rPonta = 0.022 * g;
  const comprimentoFrente = alcance - CORTE;
  /** Raio da haste a `z` metros da mão. */
  const raioEm = (z: number) => (z <= CORTE ? rBase + (rMeio - rBase) * (z / CORTE) : rMeio + (rPonta - rMeio) * ((z - CORTE) / comprimentoFrente));

  const cabo = peca(porMetro(new THREE.CylinderGeometry(0.036, 0.04, empunhadura, 12), empunhadura), m.cabo);
  cabo.position.z = -empunhadura / 2;
  const pomo = peca(new THREE.SphereGeometry(0.045, 12, 8), m.guarda, false);
  pomo.position.z = -empunhadura;
  raiz.add(cabo, pomo);

  raiz.add(criarGuarda(e.guarda ?? 'cone', m.guarda, g));

  const base = peca(porMetro(new THREE.CylinderGeometry(rMeio, rBase, CORTE, facetada), CORTE), m.haste);
  base.position.z = CORTE / 2;
  raiz.add(base);

  const frente = new THREE.Group();
  frente.position.z = CORTE;
  const ponta = criarPonta(e.ponta ?? 'coroa', m.ponta, rPonta);
  const comprimentoHaste = comprimentoFrente - ponta.comprimento;
  const haste = peca(porMetro(new THREE.CylinderGeometry(raioEm(alcance - ponta.comprimento), rMeio, comprimentoHaste, facetada), comprimentoHaste), m.haste);
  haste.position.z = comprimentoHaste / 2;
  frente.add(haste);
  ponta.obj.position.z = comprimentoFrente;
  frente.add(ponta.obj);
  if (e.material === 'fogo') {
    const chamas = criarChamas();
    chamas.position.z += comprimentoFrente;
    frente.add(chamas);
  }
  raiz.add(frente);

  if (m.cinta) {
    for (const z of m.cintas) {
      const r = raioEm(z) + 0.007;
      const cinta = peca(new THREE.CylinderGeometry(r, r, 0.045, 14), m.cinta);
      if (z > CORTE) {
        cinta.position.z = z - CORTE;
        frente.add(cinta);
      } else {
        cinta.position.z = z;
        raiz.add(cinta);
      }
    }
  }

  const toco = peca(porMetro(new THREE.ConeGeometry(rMeio, 0.28, 7), 0.28), m.haste);
  toco.position.z = CORTE + 0.12;
  toco.visible = false;
  raiz.add(toco);

  if (m.pulso) {
    raiz.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.isMesh && mesh.material === m.haste) pulsar(mesh, m.haste, m.pulso!);
    });
  }

  return { raiz, frente, toco, comprimentoFrente };
}

/** Estilo das lanças sem forma de catálogo (inicial e rivais), pelo `variante` 0–3. */
export const ESTILO_POR_VARIANTE: EstiloLanca[] = [
  { material: 'madeira', guarda: 'cone', ponta: 'coroa' },
  { material: 'listrada', guarda: 'cone', ponta: 'coroa' },
  { material: 'listrada', guarda: 'sino', ponta: 'coroa' },
  { material: 'pintada', guarda: 'disco', ponta: 'aguda' },
];

// ---------------------------------------------------------------- lança de um GLB

/** Medidas do modelo cru, lidas uma vez por GLB. */
type Medidas = {
  /** Eixo comprido do modelo (0 = x, 1 = y, 2 = z) e os dois outros. */
  eixo: number;
  lados: [number, number];
  centro: [number, number];
  min: number;
  max: number;
  /** Raio máximo em cada fatia ao longo do eixo. */
  raios: number[];
};

const medidas = new WeakMap<THREE.Object3D, Medidas>();
const _v = new THREE.Vector3();
const _m = new THREE.Matrix4();

function malhas(base: THREE.Object3D): Array<{ mesh: THREE.Mesh; matriz: THREE.Matrix4 }> {
  base.updateMatrixWorld(true);
  const inversa = base.matrixWorld.clone().invert();
  const lista: Array<{ mesh: THREE.Mesh; matriz: THREE.Matrix4 }> = [];
  base.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (mesh.isMesh) lista.push({ mesh, matriz: inversa.clone().multiply(mesh.matrixWorld) });
  });
  return lista;
}

function medir(base: THREE.Object3D): Medidas {
  const pronto = medidas.get(base);
  if (pronto) return pronto;
  const lista = malhas(base);
  const caixa = new THREE.Box3();
  for (const { mesh, matriz } of lista) {
    const pos = mesh.geometry.getAttribute('position');
    for (let i = 0; i < pos.count; i += 1) caixa.expandByPoint(_v.fromBufferAttribute(pos, i).applyMatrix4(matriz));
  }
  const tamanho = caixa.getSize(new THREE.Vector3()).toArray();
  const eixo = tamanho.indexOf(Math.max(...tamanho));
  const lados = [0, 1, 2].filter((i) => i !== eixo) as [number, number];
  const min = caixa.min.toArray();
  const max = caixa.max.toArray();
  const centro: [number, number] = [(min[lados[0]] + max[lados[0]]) / 2, (min[lados[1]] + max[lados[1]]) / 2];
  const raios = new Array<number>(64).fill(0);
  for (const { mesh, matriz } of lista) {
    const pos = mesh.geometry.getAttribute('position');
    for (let i = 0; i < pos.count; i += 1) {
      const p = _v.fromBufferAttribute(pos, i).applyMatrix4(matriz).toArray();
      const k = Math.min(raios.length - 1, Math.floor(((p[eixo] - min[eixo]) / tamanho[eixo]) * raios.length));
      raios[k] = Math.max(raios[k], Math.hypot(p[lados[0]] - centro[0], p[lados[1]] - centro[1]));
    }
  }
  const m: Medidas = { eixo, lados, centro, min: min[eixo], max: max[eixo], raios };
  medidas.set(base, m);
  return m;
}

/**
 * Onde ficam fundo, mão e ponta no eixo do modelo. Sem ajuste: a mão vai no
 * trecho mais largo (a guarda) e a ponta é a extremidade mais longe dela.
 */
function perfil(m: Medidas, ajuste: AjusteLancaGlb) {
  const N = m.raios.length;
  const largo = m.raios.indexOf(Math.max(...m.raios));
  let sinal: 1 | -1 = (largo + 0.5) / N < 0.5 ? 1 : -1;
  if (ajuste.inverter) sinal = sinal > 0 ? -1 : 1;
  const fundo = sinal > 0 ? m.min : m.max;
  const ponta = sinal > 0 ? m.max : m.min;
  let mao = m.min + ((largo + 0.5) / N) * (m.max - m.min);
  let raio = m.raios[largo];
  if (ajuste.mao !== undefined) {
    mao = fundo + (ponta - fundo) * ajuste.mao;
    const k = Math.min(N - 1, Math.floor(((mao - m.min) / (m.max - m.min)) * N));
    raio = Math.max(m.raios[k], m.raios[Math.min(N - 1, k + 1)], m.raios[Math.max(0, k - 1)]);
  }
  return { sinal, fundo, ponta, mao, raio: Math.max(raio, 1e-4) };
}

/** Tinta do metal: só o tom, como `tingir` em Assets.ts. */
function corDaTinta(tinta: string): THREE.Color {
  const pura = new THREE.Color(tinta);
  pura.multiplyScalar(1 / Math.max(pura.r, pura.g, pura.b, 0.001));
  return new THREE.Color('#ffffff').lerp(pura, 0.45);
}

/** Lança feita de um GLB já carregado, ajustada ao comprimento do jogo e partida em base/frente. */
export function criarLancaGlb(base: THREE.Object3D, ref: Extract<ModeloRef, { tipo: 'glb' }>, comprimento: number, empunhadura: number): LancaVisual {
  const ajuste = ref.lanca ?? {};
  const md = medir(base);
  const p = perfil(md, ajuste);
  const alcance = comprimento - empunhadura;
  const s = (alcance - GUARDA_Z) / Math.abs(p.ponta - p.mao);
  const sr = Math.min(s, (ajuste.raioGuarda ?? RAIO_GUARDA_MAX) / p.raio);
  // Linhas da matriz: x' = lado 0, y' = lado 1, z' = eixo (ponta para +Z).
  const linha = (indice: number, fator: number): [number, number, number] => {
    const l: [number, number, number] = [0, 0, 0];
    l[indice] = fator;
    return l;
  };
  // Mantém a matriz sem espelho (det > 0), senão as faces ficam do avesso.
  const permutacao = new THREE.Matrix3().set(...linha(md.lados[0], 1), ...linha(md.lados[1], 1), ...linha(md.eixo, p.sinal)).determinant();
  const flip = permutacao < 0 ? -1 : 1;
  const matrizAjuste = new THREE.Matrix4().set(
    ...linha(md.lados[0], sr), -sr * md.centro[0],
    ...linha(md.lados[1], sr * flip), -sr * flip * md.centro[1],
    ...linha(md.eixo, s * p.sinal), -s * p.sinal * p.mao + GUARDA_Z,
    0, 0, 0, 1,
  );
  // Cabo comprido demais atrás da mão é encolhido para caber na empunhadura.
  const fundoZ = GUARDA_Z - Math.abs(p.mao - p.fundo) * s;
  const limiteCabo = -empunhadura * 1.1;
  const encolher = fundoZ < limiteCabo ? limiteCabo / fundoZ : 1;

  const raiz = new THREE.Group();
  raiz.name = 'lanca';
  const frente = new THREE.Group();
  raiz.add(frente);
  const pintar = ajuste.pintar ? new RegExp(ajuste.pintar, 'i') : null;
  const tinta = ref.tinta ? corDaTinta(ref.tinta) : null;
  let raioCorte = 0;
  let materialToco: THREE.Material | null = null;
  let maisNoCorte = 0;

  for (const { mesh, matriz } of malhas(base)) {
    const geo = mesh.geometry.clone();
    _m.multiplyMatrices(matrizAjuste, matriz);
    geo.applyMatrix4(_m);
    const avesso = _m.determinant() < 0;
    const pos = geo.getAttribute('position');
    if (encolher < 1) for (let i = 0; i < pos.count; i += 1) if (pos.getZ(i) < 0) pos.setZ(i, pos.getZ(i) * encolher);
    const indice = geo.index ? Array.from(geo.index.array) : Array.from({ length: pos.count }, (_, i) => i);
    const naBase: number[] = [];
    const naFrente: number[] = [];
    let noCorte = 0;
    for (let i = 0; i + 2 < indice.length; i += 3) {
      const a = indice[i];
      const b = avesso ? indice[i + 2] : indice[i + 1];
      const c = avesso ? indice[i + 1] : indice[i + 2];
      const za = pos.getZ(a), zb = pos.getZ(b), zc = pos.getZ(c);
      ((za + zb + zc) / 3 > CORTE ? naFrente : naBase).push(a, b, c);
      if (Math.min(za, zb, zc) < CORTE + 0.15 && Math.max(za, zb, zc) > CORTE - 0.15) {
        noCorte += 1;
        for (const v of [a, b, c]) raioCorte = Math.max(raioCorte, Math.hypot(pos.getX(v), pos.getY(v)));
      }
    }
    const original = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    const mat = propria(original.clone()) as Std;
    if (pintar && pintar.test(original.name) && ref.cor) mat.color.set(ref.cor);
    else if (tinta && mat.color) mat.color.multiply(tinta);
    if (noCorte > maisNoCorte) {
      maisNoCorte = noCorte;
      materialToco = mat;
    }
    for (const [lista, destino] of [[naBase, raiz], [naFrente, frente]] as const) {
      if (!lista.length) continue;
      const parte = lista === naFrente ? geo.clone() : geo;
      parte.setIndex(lista);
      destino.add(peca(parte, mat, false));
    }
  }

  if (ajuste.guardaExtra) raiz.add(criarGuarda(ajuste.guardaExtra, std(ref.tinta ?? '#8b8f94', 0.35, 0.8), 1));

  // Modelos sem cabo atrás da guarda ganham um cabo de couro até a mão.
  const fundoFinal = fundoZ * encolher;
  if (fundoFinal > -empunhadura * 0.5) {
    const comprimentoCabo = empunhadura + Math.min(0, fundoFinal) + 0.05;
    const cabo = peca(new THREE.CylinderGeometry(0.034, 0.038, comprimentoCabo, 12), std(COURO, 0.85, 0));
    cabo.position.z = -empunhadura + comprimentoCabo / 2;
    raiz.add(cabo);
  }

  const toco = peca(new THREE.ConeGeometry(THREE.MathUtils.clamp(raioCorte, 0.03, 0.09), 0.28, 7), materialToco ?? std('#8a6a45', 0.8, 0));
  toco.position.z = CORTE + 0.12;
  toco.visible = false;
  raiz.add(toco);

  return { raiz, frente, toco, comprimentoFrente: alcance - CORTE };
}