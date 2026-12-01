import * as THREE from 'three';
import type { Heraldica } from '../data/oponentes';
import { aoCarregarFiguras, chaveBrasao, desenharBrasao, desenharManta } from './Brasao';
import type { DefParte } from '../entities/Ragdoll';
import { crossedContacts } from '../audio/hoofContacts';

/**
 * Modelos provisórios feitos de primitivas. Proporções seguem o cavalo de
 * referência `horse_riggedgame_ready.glb` (2,37 m × 1,92 m × 0,58 m).
 * Quando um GLB otimizado existir, `Assets.ts` passa a devolvê-lo no lugar.
 */

export interface ModeloCavalo {
  /** Hooves contacting the ground in the last animation update (0..3). */
  readonly contatosCascos: readonly number[];
  raiz: THREE.Object3D;
  /** Socket no topo da sela; o ragdoll segue este objeto. */
  sela: THREE.Object3D;
  atualizar(dt: number, velocidadeMs: number, passadaMetros: number): void;
  dispose(): void;
}

const materiais = new Map<string, THREE.MeshStandardMaterial>();

export function material(cor: string, rugosidade = 0.7, metal = 0): THREE.MeshStandardMaterial {
  const chave = `${cor}|${rugosidade}|${metal}`;
  let m = materiais.get(chave);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color: cor, roughness: rugosidade, metalness: metal });
    materiais.set(chave, m);
  }
  return m;
}

function malha(geo: THREE.BufferGeometry, mat: THREE.Material): THREE.Mesh {
  geo.userData.propria = true; // criada para este cavaleiro: liberar no dispose
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/** Cápsula entre dois pontos. */
function capsulaEntre(a: THREE.Vector3, b: THREE.Vector3, raio: number, mat: THREE.Material): THREE.Mesh {
  const dir = b.clone().sub(a);
  const len = dir.length();
  const m = malha(new THREE.CapsuleGeometry(raio, Math.max(0.001, len - raio * 2), 4, 10), mat);
  m.position.copy(a).add(b).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  return m;
}

// ---------------------------------------------------------------- heráldica

const texturasHeraldica = new Map<string, THREE.CanvasTexture>();

/**
 * Textura do brasão (desenho em src/assets/Brasao.ts). `manta` = arco sobre o
 * lombo do cavalo, com a figura repetida nos dois flancos.
 */
export function texturaHeraldica(h: Heraldica, uso: 'escudo' | 'manta' = 'escudo'): THREE.CanvasTexture {
  const chave = `${uso}:${chaveBrasao(h)}`;
  const existente = texturasHeraldica.get(chave);
  if (existente) return existente;
  const c = document.createElement('canvas');
  c.width = uso === 'manta' ? 512 : 256;
  c.height = uso === 'manta' ? 360 : 256;
  const g = c.getContext('2d')!;
  if (uso === 'manta') desenharManta(g, h, c.width, c.height);
  else desenharBrasao(g, h, c.width, c.height);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  texturasHeraldica.set(chave, t);
  return t;
}

/** Figuras em imagem chegaram depois: texturas antigas ficam sem elas; refaz no próximo pedido. */
aoCarregarFiguras(() => texturasHeraldica.clear());

// ---------------------------------------------------------------- cavalo

export class CavaloPlaceholder implements ModeloCavalo {
  readonly contatosCascos: number[] = [];
  readonly raiz = new THREE.Group();
  readonly sela = new THREE.Object3D();
  private readonly corpo = new THREE.Group();
  private readonly pernas: Array<{ coxa: THREE.Group; canela: THREE.Group; fase: number; frente: boolean }> = [];
  private readonly cauda: THREE.Object3D;
  private readonly pescoco: THREE.Group;
  private fase = 0;
  private intensidade = 0;

  constructor(corPelagem: string, heraldica: Heraldica) {
    this.raiz.name = 'cavalo';
    const pelo = material(corPelagem, 0.85);
    const crina = material('#2a1d14', 0.9);
    const casco = material('#2b2622', 0.6);
    const couro = material('#3b2417', 0.6);

    this.raiz.add(this.corpo);

    const barril = malha(new THREE.CapsuleGeometry(0.29, 0.78, 6, 14), pelo);
    barril.rotation.x = Math.PI / 2;
    barril.position.set(0, 1.08, -0.05);
    barril.scale.set(1, 1, 1.12);
    this.corpo.add(barril);

    this.pescoco = new THREE.Group();
    this.pescoco.position.set(0, 1.22, 0.52);
    this.corpo.add(this.pescoco);
    this.pescoco.add(capsulaEntre(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0.46, 0.38), 0.16, pelo));
    this.pescoco.add(capsulaEntre(new THREE.Vector3(0, 0.08, -0.05), new THREE.Vector3(0, 0.56, 0.32), 0.05, crina));
    const cabeca = capsulaEntre(new THREE.Vector3(0, 0.56, 0.44), new THREE.Vector3(0, 0.25, 0.74), 0.11, pelo);
    this.pescoco.add(cabeca);
    for (const lado of [-1, 1]) {
      const orelha = malha(new THREE.ConeGeometry(0.035, 0.12, 6), pelo);
      orelha.position.set(lado * 0.06, 0.68, 0.42);
      this.pescoco.add(orelha);
    }

    const caudaPivo = new THREE.Group();
    caudaPivo.position.set(0, 1.25, -0.98);
    caudaPivo.add(capsulaEntre(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, -0.55, -0.22), 0.06, crina));
    this.corpo.add(caudaPivo);
    this.cauda = caudaPivo;

    // Pernas: pivô no ombro/quadril, coxa + canela com joelho.
    const defs: Array<[number, number, boolean, number]> = [
      [0.17, 0.48, true, 0],
      [-0.17, 0.48, true, 0.12],
      [0.17, -0.62, false, 0.52],
      [-0.17, -0.62, false, 0.64],
    ];
    for (const [x, z, frente, fase] of defs) {
      const coxa = new THREE.Group();
      coxa.position.set(x, 1.0, z);
      coxa.add(capsulaEntre(new THREE.Vector3(0, 0.05, 0), new THREE.Vector3(0, -0.5, 0), frente ? 0.085 : 0.1, pelo));
      const canela = new THREE.Group();
      canela.position.set(0, -0.5, 0);
      canela.add(capsulaEntre(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, -0.42, 0), 0.05, pelo));
      const c = malha(new THREE.CylinderGeometry(0.06, 0.07, 0.08, 8), casco);
      c.position.y = -0.46;
      canela.add(c);
      coxa.add(canela);
      this.corpo.add(coxa);
      this.pernas.push({ coxa, canela, fase, frente });
    }

    // Caparazão (manta) com a heráldica + sela.
    const manta = malha(
      new THREE.CylinderGeometry(0.34, 0.4, 0.62, 18, 1, true),
      new THREE.MeshStandardMaterial({ map: texturaHeraldica(heraldica), roughness: 0.95, side: THREE.DoubleSide }),
    );
    manta.scale.set(1, 1, 2.35);
    manta.position.set(0, 0.98, -0.05);
    this.corpo.add(manta);

    const assento = malha(new THREE.BoxGeometry(0.42, 0.1, 0.5), couro);
    assento.position.set(0, 1.36, -0.08);
    this.corpo.add(assento);
    const cantil = malha(new THREE.BoxGeometry(0.4, 0.22, 0.06), couro);
    cantil.position.set(0, 1.45, 0.16);
    this.corpo.add(cantil);
    const espaldar = malha(new THREE.BoxGeometry(0.4, 0.26, 0.06), couro);
    espaldar.position.set(0, 1.47, -0.36);
    this.corpo.add(espaldar);

    this.sela.name = 'socket_saddle';
    this.sela.position.set(0, 1.38, -0.08);
    this.corpo.add(this.sela);
  }

  atualizar(dt: number, v: number, passada: number): void {
    this.contatosCascos.length = 0;
    const faseAntes = this.fase;
    const alvo = Math.min(1, v / 6);
    this.intensidade += (alvo - this.intensidade) * Math.min(1, dt * 6);
    this.fase = (this.fase + (v / Math.max(0.5, passada)) * dt + 0.25 * dt * (1 - this.intensidade)) % 1;
    if (v >= 0.4) {
      const avancar = (v / Math.max(0.5, passada) + 0.25 * (1 - this.intensidade)) * dt;
      this.contatosCascos.push(...crossedContacts(faseAntes, avancar, this.pernas.map((perna, hoof) => ({ hoof, phase: (0.5 - perna.fase + 1) % 1 }))));
    }
    const k = this.intensidade;
    const t = this.fase * Math.PI * 2;

    for (const perna of this.pernas) {
      const a = (this.fase + perna.fase) * Math.PI * 2;
      perna.coxa.rotation.x = Math.sin(a) * 0.65 * k;
      const dobra = Math.max(0, Math.sin(a + (perna.frente ? 1.2 : -1.0)));
      perna.canela.rotation.x = (perna.frente ? -1 : 1) * dobra * 1.1 * k;
    }
    this.corpo.position.y = Math.abs(Math.sin(t)) * 0.07 * k;
    this.corpo.rotation.x = Math.sin(t + 0.8) * 0.035 * k;
    this.pescoco.rotation.x = Math.sin(t + 1.6) * 0.12 * k;
    this.cauda.rotation.x = -0.4 * k + Math.sin(t * 2) * 0.1 * k;
  }

  dispose(): void {
    this.raiz.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).geometry.dispose();
    });
  }
}

// ---------------------------------------------------------------- cavaleiro

export function criarParteCavaleiro(def: DefParte, corArmadura: string): THREE.Object3D {
  const grupo = new THREE.Group();
  const aco = material(corArmadura, 0.38, 0.75);
  if (def.fim) {
    const a = new THREE.Vector3().fromArray(def.junta);
    const b = new THREE.Vector3().fromArray(def.fim);
    const len = a.distanceTo(b);
    grupo.add(malha(new THREE.CapsuleGeometry(def.raio, Math.max(0.001, len - def.raio * 2), 4, 12), aco));
  } else {
    grupo.add(malha(new THREE.SphereGeometry(def.raio, 16, 12), material('#c9a184', 0.8)));
  }
  return grupo;
}

export function criarTabardo(h: Heraldica): THREE.Object3D {
  const tabardo = malha(
    new THREE.CylinderGeometry(0.195, 0.23, 0.5, 16, 1, true),
    new THREE.MeshStandardMaterial({ map: texturaHeraldica(h), roughness: 0.9, side: THREE.DoubleSide }),
  );
  tabardo.position.y = -0.08;
  return tabardo;
}

// ---------------------------------------------------------------- elmos

export function criarElmo(variante: number, cor: string, detalhe: string): THREE.Object3D {
  const g = new THREE.Group();
  const aco = material(cor, 0.32, 0.8);
  const escuro = material('#111111', 0.9);
  const enfeite = material(detalhe, 0.5, 0.3);
  if (variante === 0) {
    const cupula = malha(new THREE.SphereGeometry(0.14, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.6), aco);
    g.add(cupula);
    const nasal = malha(new THREE.BoxGeometry(0.025, 0.12, 0.02), aco);
    nasal.position.set(0, -0.02, 0.135);
    g.add(nasal);
  } else if (variante === 1) {
    const cupula = malha(new THREE.SphereGeometry(0.145, 16, 12), aco);
    cupula.scale.set(1, 1.15, 1.05);
    g.add(cupula);
    const ponta = malha(new THREE.ConeGeometry(0.1, 0.16, 12), aco);
    ponta.position.y = 0.17;
    g.add(ponta);
    const viseira = malha(new THREE.ConeGeometry(0.08, 0.2, 10), aco);
    viseira.rotation.x = Math.PI / 2;
    viseira.position.set(0, -0.02, 0.17);
    g.add(viseira);
  } else {
    const corpo = malha(new THREE.CylinderGeometry(0.15, 0.16, 0.32, 16), aco);
    corpo.position.y = 0.02;
    g.add(corpo);
    const topo = malha(new THREE.SphereGeometry(0.15, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), aco);
    topo.position.y = 0.18;
    topo.scale.y = 0.5;
    g.add(topo);
    const fenda = malha(new THREE.BoxGeometry(0.2, 0.025, 0.05), escuro);
    fenda.position.set(0, 0.06, 0.14);
    g.add(fenda);
    if (variante === 3) {
      const coroa = malha(new THREE.TorusGeometry(0.15, 0.02, 6, 20), enfeite);
      coroa.rotation.x = Math.PI / 2;
      coroa.position.y = 0.2;
      g.add(coroa);
    }
    const penacho = malha(new THREE.ConeGeometry(0.04, 0.22, 8), enfeite);
    penacho.position.set(0, 0.32, -0.04);
    penacho.rotation.x = -0.4;
    g.add(penacho);
  }
  if (variante <= 1) {
    const fenda = malha(new THREE.BoxGeometry(0.16, 0.02, 0.04), escuro);
    fenda.position.set(0, 0.0, 0.135);
    if (variante === 0) g.add(fenda);
  }
  return g;
}

// ---------------------------------------------------------------- escudos

function formaEscudo(largura: number, altura: number): THREE.Shape {
  const w = largura / 2;
  const s = new THREE.Shape();
  s.moveTo(-w, altura * 0.5);
  s.lineTo(w, altura * 0.5);
  s.lineTo(w, 0);
  s.quadraticCurveTo(w * 0.9, -altura * 0.35, 0, -altura * 0.5);
  s.quadraticCurveTo(-w * 0.9, -altura * 0.35, -w, 0);
  s.closePath();
  return s;
}

/** `borda` = cor do metal em volta da frente (itens do catálogo); sem ela, escudo liso. */
export function criarEscudo(variante: number, h: Heraldica, borda?: string): THREE.Object3D {
  const g = new THREE.Group();
  const largura = 0.44 + variante * 0.03;
  const altura = 0.56 + variante * 0.03;
  if (borda) {
    const aro = 0.03;
    const fundo = malha(new THREE.ExtrudeGeometry(formaEscudo(largura + aro * 2, altura + aro * 2.2), { depth: 0.03, bevelEnabled: false }), material(borda, 0.4, 0.75));
    fundo.position.set(0, -aro * 0.1, -0.012);
    g.add(fundo);
  }
  const geo = new THREE.ExtrudeGeometry(formaEscudo(largura, altura), { depth: 0.03, bevelEnabled: false });
  geo.computeBoundingBox();
  // UV planar simples a partir de x/y para a textura heráldica.
  const pos = geo.getAttribute('position');
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i += 1) {
    uv[i * 2] = pos.getX(i) / largura + 0.5;
    uv[i * 2 + 1] = pos.getY(i) / altura + 0.5;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  const frente = malha(geo, new THREE.MeshStandardMaterial({ map: texturaHeraldica(h), roughness: 0.75, metalness: variante === 3 ? 0.5 : 0.05 }));
  g.add(frente);
  if (variante >= 2) {
    const bossa = malha(new THREE.SphereGeometry(0.05, 10, 8), material(borda ?? '#c9c2ae', 0.35, 0.8));
    bossa.position.set(0, 0.06, 0.03);
    bossa.scale.z = 0.5;
    g.add(bossa);
  }
  return g;
}

// ---------------------------------------------------------------- lanças

export type LancaVisual = {
  raiz: THREE.Group;
  /** Parte da frente que some quando a lança quebra. */
  frente: THREE.Object3D;
  /** Toco lascado que aparece no lugar. */
  toco: THREE.Object3D;
  comprimentoFrente: number;
};

function texturaListrada(cor: string, detalhe: string, listras: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = cor;
  g.fillRect(0, 0, 64, 256);
  if (listras > 0) {
    g.fillStyle = detalhe;
    for (let i = -256; i < 512; i += 256 / listras) {
      g.beginPath();
      g.moveTo(0, i);
      g.lineTo(64, i + 40);
      g.lineTo(64, i + 72);
      g.lineTo(0, i + 32);
      g.fill();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(1, 6);
  return t;
}

/** Lança com pivô na empunhadura, apontando para +Z. */
export function criarLanca(variante: number, cor: string, detalhe: string, comprimento: number, empunhadura: number): LancaVisual {
  const raiz = new THREE.Group();
  raiz.name = 'lanca';
  const madeira = new THREE.MeshStandardMaterial({ map: texturaListrada(cor, detalhe, variante === 0 ? 0 : 4), roughness: 0.7 });
  const ferro = material('#8b8f94', 0.35, 0.8);
  const alcance = comprimento - empunhadura;

  const cabo = malha(new THREE.CylinderGeometry(0.035, 0.04, empunhadura, 10), madeira);
  cabo.rotation.x = Math.PI / 2;
  cabo.position.z = -empunhadura / 2;
  raiz.add(cabo);

  const guarda = malha(new THREE.ConeGeometry(0.15 + variante * 0.01, 0.42, 16, 1, true), material(detalhe, 0.4, 0.6));
  guarda.rotation.x = Math.PI / 2;
  guarda.position.z = 0.24;
  raiz.add(guarda);

  const corteBase = 0.75;
  const base = malha(new THREE.CylinderGeometry(0.05, 0.055, corteBase, 10), madeira);
  base.rotation.x = Math.PI / 2;
  base.position.z = corteBase / 2;
  raiz.add(base);

  const comprimentoFrente = alcance - corteBase;
  const frente = new THREE.Group();
  frente.position.z = corteBase;
  const haste = malha(new THREE.CylinderGeometry(0.022, 0.05, comprimentoFrente - 0.1, 10), madeira);
  haste.rotation.x = Math.PI / 2;
  haste.position.z = (comprimentoFrente - 0.1) / 2;
  frente.add(haste);
  const coroa = malha(new THREE.CylinderGeometry(0.045, 0.025, 0.1, 8), ferro);
  coroa.rotation.x = Math.PI / 2;
  coroa.position.z = comprimentoFrente - 0.05;
  frente.add(coroa);
  raiz.add(frente);

  const toco = malha(new THREE.ConeGeometry(0.05, 0.28, 7), madeira);
  toco.rotation.x = Math.PI / 2;
  toco.position.z = corteBase + 0.12;
  toco.visible = false;
  raiz.add(toco);

  return { raiz, frente, toco, comprimentoFrente };
}

// ---------------------------------------------------------------- quintain

export type QuintainVisual = {
  raiz: THREE.Group;
  braco: THREE.Group;
  escudo: THREE.Object3D;
  saco: THREE.Object3D;
};

export function criarQuintain(): QuintainVisual {
  const raiz = new THREE.Group();
  const madeira = material('#6b4a2b', 0.85);
  const poste = malha(new THREE.CylinderGeometry(0.09, 0.11, 2.1, 10), madeira);
  poste.position.y = 1.05;
  raiz.add(poste);
  const base = malha(new THREE.BoxGeometry(0.9, 0.12, 0.9), madeira);
  base.position.y = 0.06;
  raiz.add(base);

  const braco = new THREE.Group();
  braco.position.y = 2.05;
  raiz.add(braco);
  const travessa = malha(new THREE.BoxGeometry(0.08, 0.08, 2.4), madeira);
  braco.add(travessa);

  const escudo = criarEscudo(2, { primaria: '#e8e1d0', secundaria: '#b33a2b', padrao: 'cruz' });
  escudo.position.set(0, -0.15, 1.2);
  escudo.scale.setScalar(1.25);
  braco.add(escudo);

  const corda = malha(new THREE.CylinderGeometry(0.01, 0.01, 0.4, 4), material('#bfa77a'));
  corda.position.set(0, -0.2, -1.15);
  braco.add(corda);
  const saco = malha(new THREE.SphereGeometry(0.2, 12, 10), material('#a88f62', 0.95));
  saco.scale.set(1, 1.3, 1);
  saco.position.set(0, -0.55, -1.15);
  braco.add(saco);

  return { raiz, braco, escudo, saco };
}
