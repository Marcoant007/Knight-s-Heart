import * as THREE from 'three';
import { reterCenario } from '../../assets/Assets';
import { ASSETS_ARENA, assetsDoAmbiente } from '../../data/arena';
import { ESTATUAS } from '../../data/cenario';
import type { ArenaProfile } from '../../data/ambientes';
import { CenarioTorneio } from '../CenarioTorneio';
import { EnvironmentKit } from './EnvironmentKit';

/** Visual world only: it never creates colliders or changes the protected jousting lanes. */
export class ArenaEnvironment {
  readonly root = new THREE.Group();
  readonly foreground: EnvironmentKit;
  readonly architecture: EnvironmentKit;
  readonly background: EnvironmentKit;
  readonly crowd: CenarioTorneio;
  readonly upperCrowds: CenarioTorneio[] = [];
  get stats(): { espectadores: number; setores: number } {
    return [this.crowd, ...this.upperCrowds].reduce((s, c) => ({ espectadores: s.espectadores + c.stats.espectadores, setores: s.setores + c.stats.setores }), { espectadores: 0, setores: 0 });
  }
  private readonly lease: () => void;

  static async load(profile: ArenaProfile, length: number): Promise<ArenaEnvironment> {
    const release = await reterCenario(assetsDoAmbiente(profile));
    try { return new ArenaEnvironment(profile, length, release); } catch (e) { release(); throw e; }
  }
  constructor(readonly profile: ArenaProfile, readonly length: number, release: () => void = () => {}) {
    this.foreground = new EnvironmentKit(profile); this.architecture = new EnvironmentKit(profile); this.background = new EnvironmentKit(profile);
    this.lease = release; this.root.name = `ArenaEnvironment:${profile.id}`;
    this.foreground.root.name = 'Foreground'; this.architecture.root.name = 'MidgroundArchitecture'; this.background.root.name = 'Background';
    this.root.add(this.foreground.root, this.architecture.root, this.background.root);
    this.crowd = new CenarioTorneio(length, profile); this.crowd.raiz.name = 'MidgroundSpectators'; this.root.add(this.crowd.raiz);
    this.terrain(); this.details();
    if (profile.id === 'RURAL') this.rural();
    else if (profile.id === 'VILLAGE' || profile.id === 'FAIR') this.village(profile.id === 'FAIR');
    else if (profile.id === 'MOUNTAIN_FORTRESS') this.mountain();
    else if (profile.id === 'COLOSSEUM') this.colosseum();
    else this.fortified(profile.id === 'ROYAL' || profile.id === 'IMPERIAL', profile.id === 'IMPERIAL');
    this.foreground.finish(); this.architecture.finish(); this.background.finish();
  }
  update(seconds: number): void { this.architecture.update(seconds); }
  dispose(): void {
    this.crowd.dispose(); this.foreground.dispose(); this.architecture.dispose(); this.background.dispose();
    for (const tier of this.upperCrowds) tier.dispose();
    this.root.removeFromParent(); this.lease();
  }
  /** Everything inside the combat rectangle remains perfectly flat. Hills begin outside the enclosure. */
  groundHeight(x: number, z: number): number {
    const dx = Math.max(0, Math.abs(x) - 33) / 27, dz = Math.max(0, Math.abs(z) - 90) / 40;
    const ramp = 1 - Math.exp(-(dx * dx + dz * dz));
    const height = this.profile.id === 'MOUNTAIN_FORTRESS' ? 39 : this.profile.id === 'RURAL' ? 17 : 23;
    return ramp * (height + Math.sin(x * 0.034 + z * 0.016) * height * 0.4 + Math.sin(z * 0.045) * 4);
  }
  private terrain(): void {
    const k = this.background, geo = new THREE.PlaneGeometry(390, 390, 95, 95).rotateX(-Math.PI / 2);
    const p = geo.getAttribute('position'), colors = new Float32Array(p.count * 3);
    const base = new THREE.Color(this.profile.grama);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i), y = this.groundHeight(x, z);
      p.setY(i, y - 0.025);
      const color = base.clone().multiplyScalar(0.85 + Math.sin(x * 0.08) * Math.cos(z * 0.11) * 0.08 + k.random() * 0.17);
      colors.set(color.toArray(), i * 3);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3)); geo.computeVertexNormals();
    const mat = k.material('plain', '#ffffff'); mat.vertexColors = true;
    const m = k.mesh(geo, mat); m.name = 'terreno_continuo'; m.castShadow = false;
    // Forest belts cover all bearings, with the terrain supplying the distant silhouette.
    const pine = this.profile.id === 'MOUNTAIN_FORTRESS';
    for (let i = 0; i < 135; i++) {
      const angle = i * 2.39996, radius = 73 + k.random() * 65;
      let x = Math.sin(angle) * radius, z = Math.cos(angle) * radius * 1.05;
      if (Math.abs(x) < 37 && Math.abs(z) < 93) x = Math.sign(x || 1) * (40 + k.random() * 16);
      k.tree(x, z, 0.8 + k.random() * 0.9, pine, this.groundHeight(x, z));
    }
    if (pine) for (let i = 0; i < 24; i++) {
      const x = (i % 2 ? 1 : -1) * (36 + k.random() * 20), z = -100 + k.random() * 200;
      k.rock(x, this.groundHeight(x, z), z, 2 + k.random() * 4);
    }
  }
  private details(): void {
    const k = this.foreground;
    for (const side of [-1, 1]) {
      k.fence(side * 7.6, 0, 106, Math.PI / 2);
      for (let i = 0; i < 180; i++) {
        const z = -55 + k.random() * 110, x = side * (6.25 + k.random() * 2.3);
        k.grass(x, 0.035, z, 0.25 + k.random() * 0.6);
        if (i % 7 === 0) k.rock(side * (6.3 + k.random() * 0.6), 0.01, z, 0.08 + k.random() * 0.09);
      }
      for (const z of [-44, -15, 15, 44]) {
        k.model(ASSETS_ARENA.barril, 0.85, side * 8.8, 0, z);
        k.flag(side * 8.8, 0, z + 3, 4.4);
      }
    }
  }
  private rural(): void {
    const k = this.architecture;
    k.house(-23, -68, 11, 13, 2, 0.2); k.house(24, -64, 6, 8, 1, -0.35);
    k.house(-22, 66, 8, 11, 1, Math.PI); k.windmill(29, -81); k.well(21, -48);
    for (const side of [-1, 1]) {
      k.fence(side * 29, 0, 132, Math.PI / 2); k.fence(side * 17, -64, 20);
      for (const z of [-29, 10, 38]) {
        k.hay(side * 20, z); k.hay(side * 21, z + 1.3);
        k.model(ASSETS_ARENA.carroca, 1.25, side * 20, 0, z + 4, side * 0.5);
        k.crate(side * 19, z + 2, 0.8);
      }
      for (const z of [-52, -20, 18, 48]) k.tree(side * 27, z, 1.05 + k.random() * 0.25);
      k.model(ASSETS_ARENA.tenda, 3.7, side * 19, 0, 55, Math.PI);
    }
    // Planted wheat strips, ropes and bales make the training field an inhabited farm.
    const wheat = k.material('hay', '#ae9a51');
    for (const side of [-1, 1]) for (let row = 0; row < 7; row++) {
      k.box(0.5, 0.3, 20, side * (32 + row * 0.6), 0.15, 18, wheat).castShadow = false;
    }
    // O torneio é do senhor do castelo no morro, ao fundo da liça.
    this.casteloNoMonte(-30, -150, 1.25);
    this.feiraDoTorneio(false);
    this.aldeiaNasEncostas([[-52, -30], [-58, 8], [-47, 40], [50, -42], [57, -6], [49, 30]]);
  }

  /**
   * Castelo do senhor que dá o torneio, no alto de um morro além da ponta da liça.
   * Nas primeiras arenas fica longe e pequeno; a partir da Cidade Murada o
   * jogador já justa dentro das muralhas.
   */
  private casteloNoMonte(x: number, z: number, escala: number, yaw = 0): void {
    const k = this.background;
    const g = k.group('castelo_no_monte', x, this.groundHeight(x, z) - 1.2, z);
    g.rotation.y = yaw; g.scale.setScalar(escala);
    const pedra = k.material('stone', this.profile.pedra);
    const pecas: THREE.Object3D[] = [];
    // Rocha/aterro sob o castelo: o morro é inclinado, então nada fica flutuando.
    pecas.push(k.box(36, 9, 28, 0, -4.2, 0, k.material('rock', '#7b7466')));
    const menagem = k.tower(0, -2, 25, false, false); menagem.scale.set(1.7, 1, 1.7); pecas.push(menagem);
    for (const [tx, tz] of [[-15, -11], [15, -11], [-15, 11], [15, 11]] as const) pecas.push(k.tower(tx, tz, 15, true, true));
    pecas.push(k.wall(30, 9, 0, 11), k.wall(30, 9, 0, -11), k.wall(22, 9, -15, 0, Math.PI / 2), k.wall(22, 9, 15, 0, Math.PI / 2));
    // Portão (arco escuro) na muralha virada para a liça.
    pecas.push(k.box(4.2, 5.6, 0.4, 0, 2.8, 11.75, k.material('plain', '#2a2420')));
    pecas.push(k.box(5.6, 1, 1.6, 0, 6.1, 11.5, pedra));
    pecas.push(k.flag(0, 25.5, -2, 6));
    for (const tx of [-15, 15]) pecas.push(k.flag(tx, 20.5, 11, 4));
    for (const peca of pecas) g.add(peca);
    g.traverse((o) => { o.castShadow = false; });
  }

  /** Tendas dos cavaleiros, povo em pé nos vãos das arquibancadas e bandeirolas: a liça vira festa. */
  private feiraDoTorneio(grande: boolean): void {
    const k = this.architecture;
    const passo = 6.5;
    for (const side of [-1, 1]) {
      // Povo em pé encostado na cerca, nos vãos entre as arquibancadas.
      for (let setor = -7; setor <= 7; setor++) {
        if (this.profile.setores.includes(setor)) continue;
        const z = setor * passo;
        // Só o modelo leve (plebeus, ~19 mil triângulos); a camponesa tem ~137 mil.
        k.model(ASSETS_ARENA.plebeus, 1.72, side * 9.3, 0, z - 1.3, -side * Math.PI / 2 - 0.2);
        k.model(ASSETS_ARENA.plebeus, 1.64, side * 9.7, 0, z + 1.3, -side * Math.PI / 2 + 0.35);
      }
      // Pavilhões dos cavaleiros atrás das arquibancadas, com o estandarte de cada um.
      for (const z of grande ? [-58, -38, -14, 8, 30, 52] : [-46, -8, 26]) {
        k.model(ASSETS_ARENA.tenda, grande ? 4.4 : 4, side * 16.5, 0, z, -side * Math.PI / 2);
        k.flag(side * 14.2, 0, z + 3.2, 5);
      }
      // Bandeirolas ao longo da liça, por cima das arquibancadas.
      for (let z = -52; z < 52; z += 26) k.bunting(new THREE.Vector3(side * 14, 6, z), new THREE.Vector3(side * 14, 6, z + 26));
    }
  }

  /** Casinhas espalhadas nas encostas em volta (no chão do morro, não no ar). */
  private aldeiaNasEncostas(pontos: Array<[number, number]>): void {
    const k = this.background;
    pontos.forEach(([x, z], i) => {
      const casa = k.house(x, z, 6 + (i % 3), 7 + (i % 2) * 2, 1 + (i % 2), Math.atan2(-x, -z) + (i % 2 ? 0.3 : -0.2));
      casa.position.y = this.groundHeight(x, z) - 0.4;
      casa.traverse((o) => { o.castShadow = false; });
    });
  }
  private village(fair: boolean): void {
    const k = this.architecture;
    for (const side of [-1, 1]) for (const z of [-64, -36, -8, 22, 53]) {
      k.house(side * (25 + k.random() * 3), z, 6 + k.random() * 3, 8 + k.random() * 3, z % 2 ? 2 : 1, -side * Math.PI / 2);
      if (fair || z === 22) {
        k.model(ASSETS_ARENA.tenda, 4.2, side * 19, 0, z + 6, -side * Math.PI / 2);
        k.crate(side * 18, z + 4, 0.8);
        if (fair) {
          k.model(z % 2 ? ASSETS_ARENA.camponesa : ASSETS_ARENA.plebeus, 1.3, side * 19, 0, z + 6, -side * Math.PI / 2);
          k.box(0.7, 0.85, 2.0, side * 17.7, 0.425, z + 6, k.material('wood', '#82613b'));
        }
      }
    }
    k.house(0, -85, 13, 10, 2); k.well(19, -55);
    this.casteloNoMonte(34, -142, fair ? 1.6 : 1.45);
    this.aldeiaNasEncostas([[-50, -60], [-56, -20], [52, -66], [58, -24], [-48, 58], [50, 60]]);
    for (const z of [-46, -8, 31]) {
      k.model(ASSETS_ARENA.carroca, 1.3, -20, 0, z);
      k.flag(-20, 0, z + 5, 4); k.flag(20, 0, z + 5, 4);
      if (fair) {
        k.bunting(new THREE.Vector3(-23, 8, z), new THREE.Vector3(23, 8, z));
      }
    }
  }
  private fortified(royal: boolean, imperial = false): void {
    const k = this.architecture, wallHeight = royal ? 10.5 : 8.5;
    for (const side of [-1, 1]) {
      k.wall(150, wallHeight, side * 28, 0, Math.PI / 2);
      for (const z of [-75, -25, 25, 75]) k.tower(side * 28, z, royal ? 17 : 13, z % 3 !== 0, royal);
      for (const z of [-75, 75]) k.wall(19, wallHeight, side * 19, z);
      for (const z of [-47, -13, 21, 52]) {
        k.flag(side * 25.8, 6.5, z, 4.6);
        k.model(ASSETS_ARENA.tenda, 4.0, side * 20, 0, z, -side * Math.PI / 2);
        k.model(ASSETS_ARENA.guarda, 1.9, side * 8.8, 0, z + 7, -side * Math.PI / 2);
        if (royal) {
          k.brazier(side * 21, z + 7);
        }
        if (imperial) k.pillar(side * 22.8, z + 9, 10);
      }
    }
    k.gate(0, -77, royal); const far = k.gate(0, 77, false); far.rotation.y = Math.PI;
    if (royal) {
      for (const statue of ESTATUAS) k.statue(statue.caminho, 2.5, statue.x, -62);
      const stone = k.material('stone', this.profile.pedra), trim = k.material('stone', '#d6cbb0');
      k.box(26, 22, 15, 0, 11, -104, stone);
      for (const y of [0.4, 8, 16, 22]) k.box(27, 0.5, 16, 0, y, -104, trim);
      for (let x = -12; x <= 12; x += 1.6) k.box(0.9, 1.1, 0.9, x, 22.6, -96.6, trim);
      for (const x of [-8, 0, 8]) k.box(0.7, 20, 0.6, x, 10, -96.1, trim);
      for (const x of [-13, 13]) for (const z of [-111, -97]) k.tower(x, z, 28, true, true);
      for (const x of [-7.5, 0, 7.5]) {
        k.flag(x, 9, -95.5, 5).scale.setScalar(1.55);
        const arch = k.arch(2, 2.8, 0.35, 0.4); arch.position.set(x, 7.7, -96.2);
        k.box(2, 3.5, 0.2, x, 9.6, -96.35, k.material('plain', '#38433c'));
      }
      k.flag(0, 12.9, -75.3, 3).scale.setScalar(1.5);
    } else {
      k.house(-12, -93, 8, 12, 2); k.house(12, -94, 9, 12, 2);
    }
    if (imperial) for (const side of [-1, 1]) for (const z of [-62, 62]) {
      k.pillar(side * 18, z, 14); k.brazier(side * 10, z);
    }
  }
  private mountain(): void {
    this.fortified(false);
    const k = this.architecture;
    for (const side of [-1, 1]) for (const z of [-60, -33, 5, 36, 64]) {
      k.tree(side * 33, z, 1.4, true); k.rock(side * 32, 0, z + 8, 2 + k.random() * 3);
    }
  }
  private colosseum(): void {
    this.fortified(true, true);
    const k = this.architecture;
    for (let tier = 1; tier <= 2; tier++) {
      const crowd = new CenarioTorneio(this.length, { ...this.profile, realeza: false, setores: [-6, -3, 0, 3, 6], filas: 2, recuo: 7 + tier * 1.4 });
      crowd.raiz.position.y = tier * 6.5; crowd.raiz.name = `arquibancada_nivel_${tier + 1}`;
      this.root.add(crowd.raiz); this.upperCrowds.push(crowd);
    }
    for (const side of [-1, 1]) for (let z = -65; z <= 65; z += 9) {
      for (const y of [0, 6.5, 13]) {
        const arch = k.arch(6, 3.3, 0.65, 2.2); arch.position.set(side * 24.5, y, z); arch.rotation.y = -side * Math.PI / 2;
        k.box(3, 0.4, 8.7, side * 25, y + 6.4, z, k.material('stone', this.profile.pedra));
      }
    }
  }
}
