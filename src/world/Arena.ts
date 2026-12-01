import * as THREE from 'three';
import { material } from '../assets/Placeholders';
import { ESTATUAS, GALERIA } from '../data/cenario';
import { createSeededRandom } from '../utils/random';
import { CenarioTorneio } from './CenarioTorneio';

export type Ambiente = 'dia' | 'tarde' | 'entardecer';

type Preset = {
  ceuTopo: string;
  ceuHorizonte: string;
  neblina: [number, number];
  sol: string;
  solIntensidade: number;
  solDirecao: [number, number, number];
  hemiCeu: string;
  hemiChao: string;
  hemiIntensidade: number;
  exposicao: number;
};

/**
 * Presets de horário/clima. Hoje: céu em gradiente + neblina. Depois dá para
 * trocar por HDRI (RGBELoader/EXRLoader) mantendo a mesma interface.
 */
const PRESETS: Record<Ambiente, Preset> = {
  dia: { ceuTopo: '#7496b0', ceuHorizonte: '#e2d2b7', neblina: [70, 190], sol: '#fff4dc', solIntensidade: 2.6, solDirecao: [-0.5, 1, 0.35], hemiCeu: '#dbe9ff', hemiChao: '#6b5a3a', hemiIntensidade: 1.0, exposicao: 1.0 },
  tarde: { ceuTopo: '#5b86c2', ceuHorizonte: '#f0dcb8', neblina: [60, 170], sol: '#ffe2b0', solIntensidade: 2.4, solDirecao: [-0.8, 0.6, 0.2], hemiCeu: '#f3e6cf', hemiChao: '#5e4b30', hemiIntensidade: 1.15, exposicao: 1.02 },
  entardecer: { ceuTopo: '#2e3c6e', ceuHorizonte: '#f39a5b', neblina: [45, 150], sol: '#ffb070', solIntensidade: 2.1, solDirecao: [-0.9, 0.28, -0.1], hemiCeu: '#f0b48a', hemiChao: '#3a2c24', hemiIntensidade: 0.95, exposicao: 1.08 },
};

export const BARREIRA = { altura: 1.2, espessura: 0.22 };

export class Arena {
  readonly raiz = new THREE.Group();
  readonly sol = new THREE.DirectionalLight('#ffffff', 2.5);
  readonly hemi = new THREE.HemisphereLight('#ffffff', '#444444', 1.2);
  /** Topo de cada pedestal da galeria (mesma ordem de ESTATUAS). */
  readonly pedestais: THREE.Object3D[] = [];
  /** Centro da galeria (alvo da câmera do menu). */
  readonly centroGaleria = new THREE.Vector3(0, GALERIA.alturaPedestal + 1.4, GALERIA.z);
  private readonly ceu: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>;
  private readonly solDirecao = new THREE.Vector3();
  exposicao = 1;
  readonly cenario: CenarioTorneio;

  constructor(
    private readonly cena: THREE.Scene,
    readonly comprimentoPista: number,
  ) {
    cena.add(this.raiz);
    this.ceu = this.criarCeu();
    this.raiz.add(this.ceu);

    this.sol.castShadow = true;
    this.sol.shadow.mapSize.set(2048, 2048);
    const s = this.sol.shadow.camera;
    s.near = 1;
    s.far = 80;
    s.left = -18;
    s.right = 18;
    s.top = 18;
    s.bottom = -18;
    this.sol.shadow.bias = -0.0004;
    this.sol.shadow.normalBias = 0.02;
    cena.add(this.sol, this.sol.target, this.hemi);

    this.criarChao();
    this.criarBarreira();
    this.cenario = new CenarioTorneio(comprimentoPista);
    this.raiz.add(this.cenario.raiz);
    this.criarGaleria();
    this.aplicarAmbiente('dia');
  }

  aplicarAmbiente(nome: Ambiente): void {
    const p = PRESETS[nome];
    const u = this.ceu.material.uniforms;
    (u.topo.value as THREE.Color).set(p.ceuTopo);
    (u.horizonte.value as THREE.Color).set(p.ceuHorizonte);
    this.cena.fog = new THREE.Fog(p.ceuHorizonte, p.neblina[0], p.neblina[1]);
    this.cena.background = new THREE.Color(p.ceuHorizonte);
    this.sol.color.set(p.sol);
    this.sol.intensity = p.solIntensidade;
    this.solDirecao.set(...p.solDirecao).normalize();
    (u.direcaoSol.value as THREE.Vector3).copy(this.solDirecao);
    (u.corSol.value as THREE.Color).set(p.sol);
    this.hemi.color.set(p.hemiCeu);
    this.hemi.groundColor.set(p.hemiChao);
    this.hemi.intensity = p.hemiIntensidade;
    this.exposicao = p.exposicao;
  }

  /** A sombra acompanha a ação (área de sombra pequena = sombra nítida). */
  seguir(foco: THREE.Vector3): void {
    this.sol.target.position.copy(foco);
    this.sol.position.copy(foco).addScaledVector(this.solDirecao, 40);
    this.ceu.position.set(foco.x, 0, foco.z);
  }

  dispose(): void {
    this.cenario.dispose();
    const geometrias = new Set<THREE.BufferGeometry>();
    const materiais = new Set<THREE.Material>();
    this.raiz.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      geometrias.add(o.geometry);
      for (const mat of Array.isArray(o.material) ? o.material : [o.material]) if (mat.userData.arena) materiais.add(mat);
    });
    for (const geo of geometrias) geo.dispose();
    for (const mat of materiais) {
      const mapa = (mat as THREE.MeshStandardMaterial).map;
      mapa?.dispose(); mat.dispose();
    }
    this.ceu.material.dispose();
    this.sol.shadow.dispose(); this.sol.removeFromParent(); this.sol.target.removeFromParent(); this.hemi.removeFromParent();
    this.raiz.removeFromParent();
  }

  private criarCeu(): THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial> {
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        topo: { value: new THREE.Color() },
        horizonte: { value: new THREE.Color() },
        direcaoSol: { value: new THREE.Vector3(0, 1, 0) },
        corSol: { value: new THREE.Color() },
      },
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 topo; uniform vec3 horizonte; uniform vec3 direcaoSol; uniform vec3 corSol;
        varying vec3 vDir;
        float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float noise(vec2 p) {
          vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
        }
        void main() {
          float h = clamp(vDir.y, 0.0, 1.0);
          vec3 cor = mix(horizonte, topo, pow(h, 0.55));
          vec2 uv = normalize(vDir).xz / (max(vDir.y, 0.0) + 0.18) * 2.2;
          float n = noise(uv) * 0.55 + noise(uv * 2.1) * 0.28 + noise(uv * 4.2) * 0.17;
          float nuvem = smoothstep(0.47, 0.70, n) * smoothstep(0.01, 0.16, h);
          cor = mix(cor, mix(horizonte, vec3(1.0), 0.5), nuvem * 0.65);
          float s = max(dot(normalize(vDir), normalize(direcaoSol)), 0.0);
          cor += corSol * (pow(s, 600.0) * 2.0 + pow(s, 12.0) * 0.18);
          gl_FragColor = vec4(cor, 1.0);
          #include <colorspace_fragment>
        }`,
    });
    const ceu = new THREE.Mesh(new THREE.SphereGeometry(240, 32, 16), mat);
    ceu.name = 'ceu';
    ceu.renderOrder = -1;
    return ceu;
  }

  private criarChao(): void {
    const grama = new THREE.Mesh(
      new THREE.PlaneGeometry(400, 400),
      new THREE.MeshStandardMaterial({ map: texturaRuido('#77755a', '#565b42', 8), roughness: 0.95 }),
    );
    (grama.material.map as THREE.Texture).repeat.set(40, 40);
    grama.material.userData.arena = true;
    grama.rotation.x = -Math.PI / 2;
    grama.receiveShadow = true;
    this.raiz.add(grama);

    const areia = new THREE.Mesh(
      new THREE.PlaneGeometry(12, this.comprimentoPista + 16),
      new THREE.MeshStandardMaterial({ map: texturaRuido('#a58b66', '#9c7f55', 12), roughness: 1 }),
    );
    (areia.material.map as THREE.Texture).repeat.set(1, 8);
    areia.material.userData.arena = true;
    areia.material.bumpMap = areia.material.map; areia.material.bumpScale = 0.035;
    areia.rotation.x = -Math.PI / 2;
    areia.position.y = 0.01;
    areia.receiveShadow = true;
    this.raiz.add(areia);
  }

  private criarBarreira(): void {
    const comprimento = this.comprimentoPista;
    const tinta = document.createElement('canvas');
    tinta.width = 256;
    tinta.height = 16;
    const g = tinta.getContext('2d')!;
    for (let i = 0; i < 8; i += 1) {
      g.fillStyle = i % 2 ? '#d0c1a0' : '#52636b';
      g.fillRect(i * 32, 0, 32, 16);
    }
    const tex = new THREE.CanvasTexture(tinta);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.repeat.set(comprimento / 8, 1);

    const tabuas = new THREE.Mesh(
      new THREE.BoxGeometry(BARREIRA.espessura, 0.7, comprimento),
      new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8 }),
    );
    // Box UV: as faces laterais usam a dimensão Z como U; gira a textura nelas.
    tabuas.position.y = BARREIRA.altura - 0.35;
    (tabuas.material as THREE.Material).userData.arena = true;
    tabuas.castShadow = true;
    tabuas.receiveShadow = true;
    this.raiz.add(tabuas);

    const corrimao = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.08, comprimento), material('#6b4a2b', 0.8));
    corrimao.position.y = BARREIRA.altura + 0.04;
    corrimao.castShadow = true;
    this.raiz.add(corrimao);

    const postes = new THREE.InstancedMesh(new THREE.BoxGeometry(0.16, BARREIRA.altura, 0.16), material('#5a3d24', 0.85), Math.floor(comprimento / 3) + 1);
    const m = new THREE.Matrix4();
    for (let i = 0; i < postes.count; i += 1) {
      m.makeTranslation(0, BARREIRA.altura / 2, -comprimento / 2 + i * 3);
      postes.setMatrixAt(i, m);
    }
    postes.castShadow = true;
    this.raiz.add(postes);
  }

  /**
   * Pedestais de pedra da galeria dos campeões. As estátuas (GLB) chegam
   * depois, carregadas em segundo plano: `colocarEstatua`.
   */
  private criarGaleria(): void {
    const pedra = material('#a39d92', 0.85);
    const pedraEscura = material('#7d776d', 0.9);
    const h = GALERIA.alturaPedestal;
    // calçada de pedra sob a fileira
    const piso = new THREE.Mesh(new THREE.BoxGeometry(16.5, 0.12, 6), pedraEscura);
    piso.position.set(0, 0.06, GALERIA.z);
    piso.receiveShadow = true;
    this.raiz.add(piso);
    for (const e of ESTATUAS) {
      const base = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.3, 3.2), pedraEscura);
      base.position.y = 0.15;
      const corpo = new THREE.Mesh(new THREE.BoxGeometry(2.7, h - 0.5, 2.7), pedra);
      corpo.position.y = 0.3 + (h - 0.5) / 2;
      const tampo = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.2, 3.0), pedraEscura);
      tampo.position.y = h - 0.1;
      const pedestal = new THREE.Group();
      pedestal.add(base, corpo, tampo);
      pedestal.traverse((o) => {
        o.castShadow = true;
        o.receiveShadow = true;
      });
      // placa de bronze com o nome, na face voltada para a pista
      const placa = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 0.42), new THREE.MeshStandardMaterial({ map: texturaPlaca(e.nome), roughness: 0.45, metalness: 0.6 }));
      placa.position.set(0, 0.3 + (h - 0.5) / 2, 1.351);
      placa.material.userData.arena = true;
      pedestal.add(placa);
      pedestal.position.set(e.x, 0, GALERIA.z);
      const topo = new THREE.Object3D();
      topo.position.y = h;
      pedestal.add(topo);
      this.raiz.add(pedestal);
      this.pedestais.push(topo);
    }
    // estandartes nas pontas da galeria
    for (const x of [-7.6, 7.6]) {
      const mastro = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 7, 8), material('#4a3524', 0.8));
      mastro.position.set(x, 3.5, GALERIA.z);
      const flamula = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 3), new THREE.MeshStandardMaterial({ color: '#c9a227', side: THREE.DoubleSide, roughness: 0.8 }));
      flamula.position.set(x, 5.2, GALERIA.z + 0.58);
      flamula.rotation.y = Math.PI / 2;
      mastro.castShadow = true;
      this.raiz.add(mastro, flamula);
    }
  }

  /** Põe a estátua no pedestal, com a base apoiada no tampo. */
  colocarEstatua(indice: number, modelo: THREE.Object3D): void {
    const def = ESTATUAS[indice];
    const topo = this.pedestais[indice];
    if (!def || !topo) return;
    modelo.scale.setScalar(def.escala);
    modelo.rotation.y = THREE.MathUtils.degToRad(def.rotY);
    modelo.position.set(0, 0, 0);
    modelo.updateMatrixWorld(true);
    const caixa = new THREE.Box3().setFromObject(modelo);
    modelo.position.set(-(caixa.min.x + caixa.max.x) / 2, -caixa.min.y, -(caixa.min.z + caixa.max.z) / 2);
    modelo.traverse((o) => {
      o.castShadow = true;
      o.receiveShadow = true;
    });
    topo.add(modelo);
  }
}

/** Placa de bronze com texto gravado (canvas → textura). */
function texturaPlaca(texto: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 102;
  const g = c.getContext('2d')!;
  const grad = g.createLinearGradient(0, 0, 0, c.height);
  grad.addColorStop(0, '#8a6a32');
  grad.addColorStop(1, '#5c4320');
  g.fillStyle = grad;
  g.fillRect(0, 0, c.width, c.height);
  g.strokeStyle = '#c9a24e';
  g.lineWidth = 6;
  g.strokeRect(6, 6, c.width - 12, c.height - 12);
  g.font = 'bold 44px Georgia, serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = '#2e2010';
  g.fillText(texto.toUpperCase(), c.width / 2 + 2, c.height / 2 + 3, c.width - 40);
  g.fillStyle = '#f0d48a';
  g.fillText(texto.toUpperCase(), c.width / 2, c.height / 2, c.width - 40);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function texturaRuido(a: string, b: string, escala: number): THREE.CanvasTexture {
  const rng = createSeededRandom(3);
  const c = document.createElement('canvas'); c.width = c.height = 1024;
  const g = c.getContext('2d')!;
  g.fillStyle = a; g.fillRect(0, 0, 1024, 1024);
  for (let i = 0; i < 1200; i++) {
    g.fillStyle = i % 2 ? b : '#d6bc8d'; g.globalAlpha = 0.02 + rng() * 0.045;
    g.beginPath(); g.ellipse(rng() * 1024, rng() * 1024, 10 + rng() * 90, 10 + rng() * 90, rng() * 6, 0, Math.PI * 2); g.fill();
  }
  for (let i = 0; i < 2000 * escala; i++) {
    g.fillStyle = i % 2 ? b : '#e3d1ac'; g.globalAlpha = 0.12 + rng() * 0.25;
    g.fillRect(rng() * 1024, rng() * 1024, 0.5 + rng() * 2, 0.5 + rng() * 2);
  }
  if (a === '#a58b66') {
    for (const faixa of [0.385, 0.615]) for (let i = 0; i < 350; i++) {
      const x = faixa * 1024 + (rng() - 0.5) * 75, y = rng() * 1024;
      g.globalAlpha = 0.08 + rng() * 0.15; g.strokeStyle = '#5d442d'; g.lineWidth = 1 + rng();
      g.beginPath(); g.ellipse(x, y, 2.5, 3.5, rng() * 0.5, 0.3, Math.PI * 1.8); g.stroke();
    }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t;
}
