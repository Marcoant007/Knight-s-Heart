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
        if (this.profile.id !== 'RURAL') k.flag(side * 8.8, 0, z + 3, 4.4);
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
