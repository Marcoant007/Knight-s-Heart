import * as THREE from 'three';
import { material } from '../assets/Placeholders';
import { ESTATUAS, GALERIA } from '../data/cenario';
import { createSeededRandom } from '../utils/random';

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
  dia: { ceuTopo: '#4f8fd6', ceuHorizonte: '#cfe3f2', neblina: [70, 190], sol: '#fff4dc', solIntensidade: 2.6, solDirecao: [-0.5, 1, 0.35], hemiCeu: '#dbe9ff', hemiChao: '#6b5a3a', hemiIntensidade: 1.3, exposicao: 1.0 },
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
    this.criarArquibancadas();
    this.criarDecoracao();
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
        void main() {
          float h = clamp(vDir.y, 0.0, 1.0);
          vec3 cor = mix(horizonte, topo, pow(h, 0.55));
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
      new THREE.MeshStandardMaterial({ map: texturaRuido('#5f7d3a', '#4d6a2e', 8), roughness: 0.95 }),
    );
    (grama.material.map as THREE.Texture).repeat.set(40, 40);
    grama.rotation.x = -Math.PI / 2;
    grama.receiveShadow = true;
    this.raiz.add(grama);

    const areia = new THREE.Mesh(
      new THREE.PlaneGeometry(12, this.comprimentoPista + 16),
      new THREE.MeshStandardMaterial({ map: texturaRuido('#b89a6c', '#9c7f55', 12), roughness: 1 }),
    );
    (areia.material.map as THREE.Texture).repeat.set(3, 26);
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
      g.fillStyle = i % 2 ? '#e8e1d0' : '#2f5d8a';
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

  private criarArquibancadas(): void {
    const rng = createSeededRandom(7);
    const comprimento = this.comprimentoPista * 0.7;
    const degraus = 6;
    const madeira = material('#7a5636', 0.85);
    const cores = ['#9e2a2b', '#2f5d8a', '#e8c547', '#6b8f3a', '#e8e1d0', '#5b3a6b', '#c96a2b', '#3a3a3a'];
    const pessoaGeo = new THREE.BoxGeometry(0.42, 0.7, 0.34);
    const cabecaGeo = new THREE.SphereGeometry(0.13, 8, 6);
    const porLado = Math.floor(comprimento / 0.55) * degraus;
    const publico = new THREE.InstancedMesh(pessoaGeo, new THREE.MeshStandardMaterial({ roughness: 0.9 }), porLado * 2);
    const cabecas = new THREE.InstancedMesh(cabecaGeo, material('#c9a184', 0.85), porLado * 2);
    const m = new THREE.Matrix4();
    const cor = new THREE.Color();
    let n = 0;

    for (const lado of [-1, 1]) {
      const xBase = lado * 10;
      for (let d = 0; d < degraus; d += 1) {
        const x = xBase + lado * d * 0.9;
        const y = 0.45 + d * 0.55;
        const degrau = new THREE.Mesh(new THREE.BoxGeometry(0.9, y, comprimento), madeira);
        degrau.position.set(x, y / 2, 0);
        degrau.castShadow = true;
        degrau.receiveShadow = true;
        this.raiz.add(degrau);
        for (let z = -comprimento / 2 + 0.4; z < comprimento / 2 - 0.3 && n < porLado * 2; z += 0.55) {
          if (rng() < 0.12) continue;
          const jitter = (rng() - 0.5) * 0.15;
          m.makeTranslation(x + jitter, y + 0.35, z + jitter);
          publico.setMatrixAt(n, m);
          publico.setColorAt(n, cor.set(cores[Math.floor(rng() * cores.length)]));
          m.makeTranslation(x + jitter, y + 0.82, z + jitter);
          cabecas.setMatrixAt(n, m);
          n += 1;
        }
      }
      // Toldo listrado
      const toldo = new THREE.Mesh(
        new THREE.BoxGeometry(degraus * 0.9 + 1.2, 0.08, comprimento + 1),
        new THREE.MeshStandardMaterial({ map: texturaListras(lado < 0 ? '#9e2a2b' : '#2f5d8a', '#e8e1d0'), roughness: 0.9 }),
      );
      (toldo.material.map as THREE.Texture).repeat.set(1, comprimento / 3);
      toldo.position.set(xBase + lado * (degraus * 0.9) / 2, 0.45 + degraus * 0.55 + 2.4, 0);
      toldo.rotation.z = -lado * 0.12;
      toldo.castShadow = true;
      this.raiz.add(toldo);
      for (let z = -comprimento / 2; z <= comprimento / 2; z += comprimento / 6) {
        for (const dx of [-0.2, degraus * 0.9 + 0.2]) {
          const poste = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 6.2, 6), madeira);
          poste.position.set(xBase + lado * dx, 3.1, z);
          poste.castShadow = true;
          this.raiz.add(poste);
        }
      }
    }
    publico.count = n;
    cabecas.count = n;
    publico.castShadow = true;
    this.raiz.add(publico, cabecas);
  }

  private criarDecoracao(): void {
    const rng = createSeededRandom(11);
    const meio = this.comprimentoPista / 2;
    // Tendas nas cabeceiras
    for (const zLado of [-1, 1]) {
      for (let i = -2; i <= 2; i += 1) {
        const cor = i % 2 === 0 ? '#e8e1d0' : zLado > 0 ? '#2f5d8a' : '#9e2a2b';
        const tenda = new THREE.Group();
        const corpo = new THREE.Mesh(new THREE.CylinderGeometry(2, 2, 2.4, 14), material(cor, 0.9));
        corpo.position.y = 1.2;
        const teto = new THREE.Mesh(new THREE.ConeGeometry(2.3, 2.2, 14), material(i % 2 === 0 ? '#9e2a2b' : '#e8e1d0', 0.9));
        teto.position.y = 3.5;
        tenda.add(corpo, teto);
        tenda.traverse((o) => ((o as THREE.Mesh).castShadow = true));
        tenda.position.set(i * 6 + (rng() - 0.5), 0, zLado * (meio + 14 + rng() * 3));
        this.raiz.add(tenda);
      }
    }
    // Estandartes ao longo das arquibancadas
    for (const lado of [-1, 1]) {
      for (let z = -meio * 0.7; z <= meio * 0.7; z += 9) {
        const mastro = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 9, 6), material('#4a3524', 0.8));
        mastro.position.set(lado * 8.4, 4.5, z);
        const flamula = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 2.2), new THREE.MeshStandardMaterial({ color: lado > 0 ? '#2f5d8a' : '#9e2a2b', side: THREE.DoubleSide, roughness: 0.9 }));
        flamula.position.set(lado * 8.4, 7.6, z + 0.48);
        flamula.rotation.y = Math.PI / 2;
        this.raiz.add(mastro, flamula);
      }
    }
    // Colinas distantes
    for (let i = 0; i < 14; i += 1) {
      const a = (i / 14) * Math.PI * 2;
      const colina = new THREE.Mesh(new THREE.SphereGeometry(30 + rng() * 25, 12, 8), material('#56703a', 1));
      colina.scale.y = 0.25 + rng() * 0.15;
      colina.position.set(Math.cos(a) * 150, -4, Math.sin(a) * 150);
      this.raiz.add(colina);
    }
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
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = a;
  g.fillRect(0, 0, 128, 128);
  g.fillStyle = b;
  for (let i = 0; i < 128 * escala; i += 1) {
    g.globalAlpha = 0.25 + rng() * 0.4;
    g.fillRect(rng() * 128, rng() * 128, 1 + rng() * 3, 1 + rng() * 3);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

function texturaListras(a: string, b: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 16;
  c.height = 64;
  const g = c.getContext('2d')!;
  g.fillStyle = a;
  g.fillRect(0, 0, 16, 64);
  g.fillStyle = b;
  g.fillRect(0, 32, 16, 32);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
